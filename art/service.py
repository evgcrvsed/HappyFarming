"""Служба картинок: следит за папкой art/sheets, режет новые листы, собирает атласы для игры и гардероб.

Листы одежды (260 и дальше) режет dress.py: у них своя подпись, поэтому правка одежды не заставляет резать заново остальное, и наоборот.

python service.py bake <куда> [номера]          нарезать временные листы заранее (делается при сборке образа)
python service.py run <baked> <вход> <выход>    работать постоянно
python service.py once <baked> <вход> <выход>   собрать один раз и выйти
"""
import json
import os
import re
import shutil
import sys
import time
import traceback
from concurrent.futures import ProcessPoolExecutor

import dress
import flock
import garden
import loft
import smith
from atlas import CODE, blocks, look
from clothes import BLOCKS as WARDROBE, SHEETS as CLOTHES
from pictures import SHEETS
from slicer import process, restore, store, tone_ref

HERE = os.path.dirname(os.path.abspath(__file__))
NAME = re.compile(r"(?:лист|sheet)?[\s_-]*0*(\d{1,3})\s*(?:\(\d+\))?", re.I)
EXT = (".png", ".webp", ".jpg", ".jpeg")
DOLLS = re.compile(r"(mannequin|head|манекен|голова)\s*(?:\(\d+\))?", re.I)      # голубые куклы, поверх которых рисуют одежду: это не листы
ALL = SHEETS + CLOTHES + flock.SHEETS + garden.SHEETS + smith.SHEETS + loft.SHEETS
CORES = max(1, min(6, (os.cpu_count() or 2) - 1))


def slice_one(job):
    """Режет один лист и сохраняет результат. Работает в отдельном процессе."""
    if job[0] in dress.BY:                                     # лист одежды
        return dress.cut(job)
    if job[0] in flock.BY:                                     # птицы
        return flock.cut(job)
    if job[0] in garden.BY:                                    # новые растения
        return garden.cut(job)
    if job[0] in smith.BY:                                     # завод
        return smith.cut(job)
    n, src, dst, ref, sig, out, marks = job
    s = SHEETS[n - 1]
    try:
        r = process(s, src, soft=out is None, ref=ref, marks=marks)
    except Exception as e:                                     # битый файл не должен ронять службу
        traceback.print_exc()
        if isinstance(e, OSError) and e.errno is not None:     # файл держит другая программа: без подписи лист попробуем снова
            sig = ""
        r = dict(cells=[], images={}, state="bad", msgs=[f"файл не открывается: {type(e).__name__}"])
    store(r, dst, src=sig, look=look(s, r, out) if out else None)
    return n, r["state"], r["msgs"]


def bake(dst, only=()):
    os.makedirs(dst, exist_ok=True)
    here = {s["n"]: os.path.join(HERE, "placeholders", f"{s['n']:03d}.webp") for s in SHEETS if not only or s["n"] in only}
    try:
        with open(os.path.join(HERE, "placeholders", "frames.json"), encoding="utf-8") as f:
            marks = json.load(f)
    except OSError:
        marks = {}
    jobs = [(n, p, os.path.join(dst, f"{n:03d}"), None, "", None, marks.get(str(n))) for n, p in here.items() if os.path.exists(p)]
    with ProcessPoolExecutor(max_workers=CORES) as pool:
        for n, _, msgs in pool.map(slice_one, jobs):
            if msgs:
                print(f"временный лист {n:03d}:", "; ".join(msgs))
    print("нарезано временных листов:", len(jobs))


def shelf(folder):
    """Нарезанное раньше: {номер листа: результат}."""
    got = {}
    for n in (*range(1, len(SHEETS) + 1), *flock.BY, *garden.BY, *smith.BY):
        p = os.path.join(folder, f"{n:03d}")
        if os.path.exists(p + ".json") and os.path.exists(p + ".npz"):
            try:
                got[n] = restore(p)
            except (OSError, ValueError, KeyError):
                pass
    return got


def scan(folder):
    """{номер листа: (путь, время, размер)} и имена, которые не удалось понять."""
    found, odd = {}, []
    try:
        names = sorted(os.listdir(folder))
    except OSError:
        return found, odd
    for fn in names:
        stem, ext = os.path.splitext(fn)
        if ext.lower() not in EXT:
            continue
        m = NAME.fullmatch(stem.strip())
        n = int(m.group(1)) if m else 0
        if not (1 <= n <= len(SHEETS) or n in dress.BY or n in garden.BY or n in smith.BY or n in flock.BY and n not in flock.FACES):
            if not DOLLS.fullmatch(stem.strip()):
                odd.append(fn)
            continue
        p = os.path.join(folder, fn)
        try:
            st = os.stat(p)
        except OSError:
            continue
        if n not in found or st.st_mtime > found[n][1]:        # две картинки с одним номером: берём новую
            found[n] = (p, st.st_mtime, st.st_size)
    return found, odd


def run(baked, src, out, once=False):
    os.makedirs(out, exist_ok=True)
    made = os.path.join(baked, "out")
    if not os.path.exists(os.path.join(out, "manifest.json")) and os.path.exists(os.path.join(made, "manifest.json")):
        ready = [fn for fn in os.listdir(made) if os.path.isfile(os.path.join(made, fn))]
        for fn in sorted(ready, key=lambda f: f == "manifest.json"):      # собранное вместе с образом: игра готова сразу
            shutil.copy2(os.path.join(made, fn), os.path.join(out, fn))
    cells = os.path.join(out, "cells")
    os.makedirs(cells, exist_ok=True)
    book, rack = smith.Book(out), dress.Rack(out)
    book.temp, book.user = shelf(baked), shelf(cells)
    refs = {tone_ref(s) for s in SHEETS} - {0} | {*flock.REF.values()}
    have = lambda n: (rack.got if n in dress.BY else book.user).get(n)
    stamp = lambda n, f, like: [dress.mark(n) if n in dress.BY else flock.mark(n) if n in flock.BY else garden.mark(n) if n in garden.BY else smith.mark(n) if n in smith.BY else CODE, os.path.basename(f[0]), round(f[1], 3), f[2], like]
    waiting, last, first = {}, None, True
    locked = {}                                                # занятые другой программой: {номер: (файл, сколько раз пробовали, когда снова)}

    def report(odd):
        book.save("status.json", dict(sheets=[dict(n=s["n"], title=s["title"], file=s["file"], cells=len(s["cells"]), state=u["state"] if u else "none", msgs=u["msgs"] if u else [], look=u.get("look") if u else None)
                                              for s in ALL for u in [have(s["n"])]],
                                      odd=odd, blocks=blocks() + [dict(name=b[0], first=b[1], last=b[2]) for b in WARDROBE + flock.BLOCKS + garden.BLOCKS + smith.BLOCKS + loft.BLOCKS], total=len(ALL), at=int(time.time())))

    def want(found):
        """Листы, которые надо нарезать: новые, изменённые и те, у кого сменился образец персонажа."""
        todo = []
        for n, f in found.items():
            r, u = tone_ref(SHEETS[n - 1]) if n <= len(SHEETS) else flock.REF.get(n, 0), have(n)
            if u and u.get("src") == stamp(n, f, like(r, found)):
                continue
            if n in locked and locked[n][0] == f and time.monotonic() < locked[n][2]:
                continue
            if first or waiting.get(n) == f:                   # файл перестал меняться, значит дописан
                todo.append((n, f, r))
            waiting[n] = f
        now = {x[0] for x in todo}
        return [x for x in todo if x[2] in now or ready(x[2], found)]

    def hopeless(r):
        """Образец так и не открылся за несколько попыток (в once попытка одна): остальные листы режем без него, потом переделаем."""
        return r in locked and (once or locked[r][1] > 3)

    def like(r, found):
        """Время файла образца, по которому подгоняем оттенок. 0 - подгонять не по чему."""
        return found[r][1] if r in found and not hopeless(r) else 0

    def ready(r, found):
        """Образец персонажа уже нарезан из нынешнего файла, или его нет. Иначе остальные получили бы старый оттенок."""
        return r not in found or hopeless(r) or (book.user.get(r) or {}).get("src") == stamp(r, found[r], 0)

    def cut(part, pool):
        # подпись ставим здесь, а не заранее: образец мог не открыться уже в этом проходе, и она обещала бы оттенок, которого нет
        jobs = [(n, f[0], out, stamp(n, f, 0)) if n in dress.BY else
                (n, f[0], os.path.join(cells, f"{n:03d}"), (book.user.get(r) or {}).get("tone"), stamp(n, f, like(r, found)), out, None) for n, f, r in part]
        for n, state, msgs in pool.map(slice_one, jobs):
            if n in dress.BY:
                rack.take(n)
            else:
                book.user[n] = restore(os.path.join(cells, f"{n:03d}"))
            if (have(n) or {}).get("src"):
                locked.pop(n, None)
            else:
                k = locked[n][1] + 1 if n in locked and locked[n][0] == found[n] else 1
                locked[n] = (found[n], k, time.monotonic() + min(60, 5 * 3 ** (k - 1)))
            print(f"лист {n}: {state}", "; ".join(msgs), flush=True)

    while True:
        found, odd = scan(src)
        found |= flock.faces(found)
        gone = [n for n in (*book.user, *rack.got) if n not in found]
        for n in gone:
            (rack.got if n in dress.BY else book.user).pop(n)
            for ext in (".json", ".npz"):
                try:
                    os.remove(os.path.join(cells, f"{n:03d}{ext}"))
                except OSError:
                    pass
            print("лист убран:", n, flush=True)
        todo = want(found)
        if first or todo or gone:
            t = time.time()
            head = [x for x in todo if x[0] in refs]           # сначала образцы персонажей: остальные подгоняются под них
            rest = sorted((x for x in todo if x[0] not in refs), key=lambda x: x[0] in dress.BY)
            with ProcessPoolExecutor(max_workers=CORES) as pool:               # помощники живут, только пока есть работа: в простое память свободна
                if first or gone or not todo:
                    book.build(pool)
                    rack.build()
                    report(odd)
                while head or rest:
                    part = head or rest[:CORES * 2]
                    rest = rest if head else rest[CORES * 2:]
                    head = []
                    cut(part, pool)
                    rest = [x for x in rest if ready(x[2], found)]                 # образец не открылся: его листы подождут
                    if any(x[0] not in dress.BY for x in part):
                        book.build(pool)
                    if any(x[0] in dress.BY for x in part):
                        rack.build()
                    report(odd)
            print(f"картинки собраны за {time.time() - t:.1f} с", flush=True)
        key = (tuple(sorted((*book.user, *rack.got))), tuple(odd))
        if key != last:
            report(odd)
        first, last = False, key
        if once:
            return
        time.sleep(3)


if __name__ == "__main__":
    if sys.argv[1] == "bake":
        bake(sys.argv[2], {int(a) for a in sys.argv[3:]})
    else:
        run(*sys.argv[2:5], once=sys.argv[1] == "once")

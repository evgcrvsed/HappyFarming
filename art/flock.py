"""Птицы из birds.py: нарезка их листов, крупные портреты для альбома и общая книга картинок вместе с птицами.

Подпись у птиц своя: из-за новой птицы остальные листы заново не режутся, и наоборот.
Портрет album_<птица> это одна ячейка листа покрупнее. Воробей, снегирь и ворона нарисованы раньше, вместе с другими картинками,
поэтому их портреты снимаются отдельно: для службы это ещё один лист с номером после 900, в списке листов его нет.
"""
import os
import traceback

import atlas
from birds import BLOCKS, SHEETS                               # noqa: F401  (BLOCKS берёт служба)
from pictures import SHEETS as OLD
from slicer import process, sign, store

with open(os.path.abspath(__file__), "rb") as f:
    CODE = sign(atlas.CODE, f.read())
ROOM = (110, 80)                                               # место портрета: ширина и высота в единицах игры
POSE = {"firebird": "peck_f3"}                                 # жар-птица в альбоме с раскрытым хвостом, остальные просто стоят
EARLY = [next(s for s in OLD if any(c["name"] == f"{k}_sit_f1" for c in s["cells"])) for k in ("sparrow", "bullfinch", "crow")]
FACES = {901 + i: dict(s, n=901 + i, face=k) for i, (k, s) in enumerate(zip(("sparrow", "bullfinch", "crow"), EARLY))}
BY = {s["n"]: s for s in SHEETS} | FACES
REF = {s["n"]: EARLY[2]["n"] for s in SHEETS if s["cells"][0]["name"].startswith("crow_")}      # новые движения вороны подгоняем под оттенок прежней


def bird(s):
    """С какой птицы снять портрет на этом листе. У вороны он уже снят с прежнего листа."""
    return s.get("face") or (None if s["n"] in REF else s["cells"][0]["name"].split("_")[0])


atlas.SPEC.update((c["name"], c) for s in SHEETS for c in s["cells"])
atlas.SPEC.update((f"album_{k}", dict(atlas="album")) for k in map(bird, BY.values()) if k)


def mark(n):
    """Подпись листа: меняется, когда меняется нарезка или размеры птицы."""
    return sign(CODE, *((c["name"], c["h"], c["w"]) for c in BY[n]["cells"]))


def faces(found):
    """Листы, с которых снимаются портреты старых птиц, под их вторыми номерами."""
    return {n: found[s["n"]] for n, s in zip(FACES, EARLY) if s["n"] in found}


def portrait(s, k, src):
    pose = f"{k}_{POSE.get(k, 'sit_f1')}"
    big = process(dict(s, cells=[dict(c, w=ROOM[0], h=ROOM[1]) for c in s["cells"]]), src)
    for c in big["cells"]:
        if c.name == pose:
            c.name = f"album_{k}"
            return [c]
    return []


def cut(job):
    """Режет один лист и сохраняет результат. Работает в отдельном процессе."""
    n, src, dst, ref, sig, out, _ = job
    s, k = BY[n], bird(BY[n])
    try:
        r = dict(cells=[], images={}, state="ok", msgs=[]) if n in FACES else process(s, src, ref=ref)
        if k and r["state"] != "bad":
            r["cells"] += portrait(s, k, src)
    except Exception as e:                                     # битый файл не должен ронять службу
        traceback.print_exc()
        if isinstance(e, OSError) and e.errno is not None:     # файл держит другая программа: без подписи лист попробуем снова
            sig = ""
        r = dict(cells=[], images={}, state="bad", msgs=[f"файл не открывается: {type(e).__name__}"])
    store(r, dst, src=sig, look=atlas.look(s, r, out) if out and n not in FACES else None)
    return n, r["state"], r["msgs"]


class Book(atlas.Book):
    """Книга картинок, в которой после обычных листов идут птичьи."""

    def both(self):
        yield from super().both()
        for n in BY:
            u = self.user.get(n)
            yield None, u if u and u["state"] != "bad" else None

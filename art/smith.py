"""Завод из works.py: нарезка его листов и общая книга картинок вместе с ним.

Подпись у завода своя: из-за нового станка остальные листы заново не режутся, и наоборот.
Станок меряем по подставке: она у всех одинаковая и стоит ровно на своём месте цеха. А всё, что между кадрами не двигается, берём с первого кадра: художник рисует кадры отдельно, и без этого станок дрожал бы целиком.
"""
import os
import re
import traceback

import numpy as np
from scipy import ndimage as ndi

import atlas
import garden
import slicer
from slicer import cutout, groups, hsv, process, resize, rinse, sign, smooth, sprite, store
from works import BLOCKS, SHEETS                               # noqa: F401  (BLOCKS берёт служба)

with open(os.path.abspath(__file__), "rb") as f:
    CODE = sign(atlas.CODE, f.read())
BY = {s["n"]: s for s in SHEETS}
atlas.SPEC.update((c["name"], c) for s in SHEETS for c in s["cells"])
own_purple, do_anim, more = slicer.own_purple, slicer.do_anim, atlas.more


def mark(n):
    """Подпись листа: меняется, когда меняется нарезка или размеры на нём."""
    return sign(CODE, *((c["name"], c["h"], c["w"]) for c in BY[n]["cells"]))


def tips(c):
    """Откуда у здания идёт дым: самая высокая точка рисунка."""
    return dict(tip=c.tip) if c.name.startswith("works_house") and not c.name.endswith("!glow") else more(c)


atlas.more = tips

# мельница и вертушка одной картинкой, для магазина. Ось лопастей там же, где в игре: числа те же, что в client/views.ts.
# Лежит здесь, а не в atlas.py: из-за правки в atlas.py заново нарезались бы все листы.
WHOLE = {"pic_build_mill": ("mill_f", "mill_wings"), "pic_decor_pinwheel": ("decor_pinwheel", "decor_pinwheel_wings")}
AXLE = {"pic_build_mill": (-6, -131.3, 125.3, .75), "pic_decor_pinwheel": (0, -46, 8.7, .92)}


def axle(name, c, w):
    x, y, wide, rule = AXLE[name]
    if abs(c.size[0] - wide) > 1.5:                            # рисунок уже другой: берём общее правило
        x, y = 0, -c.size[1] * rule
    up = round(w.img.shape[0] * .8)
    img, q, (ax, ay) = atlas.pad(c, up, up)
    k = w.size[0] / w.img.shape[1] / q
    p = resize(w.img, w.img.shape[1] * k, w.img.shape[0] * k)
    atlas.over(img, p, (ax + x) / q - p.shape[1] / 2, (ay + y) / q - p.shape[0] / 2)
    return atlas.cut(name, img, q, (ax, ay))


atlas.HOW["axle"] = axle


def plate(m):
    """Подставка станка: левый край, правый край и низ. Она видна внизу и шире всего, что на ней стоит."""
    ys, xs = np.where(m.sum(1) > 2)[0], np.where(m.sum(0) > 2)[0]
    low, wide = ys[-1] + 1, xs[-1] + 1 - xs[0]
    xs = np.where(m[max(ys[0], low - round(wide * .42)):low].sum(0) > 2)[0]
    return xs[0], xs[-1] + 1, low


def settle(A, C):
    """Подвигает и чуть растягивает кадр C, чтобы он лёг на первый кадр A точнее пикселя. Двигающиеся части не мешают: большая разница считается одинаковой."""
    one = lambda v: ndi.gaussian_filter(v[..., :3].mean(-1) + v[..., 3] * .3, .8)
    want, have, mid = one(A), one(C), np.array(A.shape[:2]) / 2

    def move(v, p):
        z = 1 + p[0]
        return ndi.affine_transform(v, [1 / z, 1 / z], mid - (mid + p[1:]) / z, order=1)
    loss = lambda p: float(np.minimum(abs(move(have, p) - want), .12).mean())
    p, step = np.zeros(3), np.array([.012, 1.6, 1.6])
    best = loss(p)
    while step[1] > .08:
        tries = [p + step * d for d in np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]])]
        got = [loss(t) for t in tries]
        i = int(np.argmin(got))
        if got[i] < best - 1e-6:
            p, best = tries[i], got[i]
        else:
            step = step / 2
    return np.dstack([move(C[..., i], p) for i in range(4)])


def still(a, b):
    """Кадр b, в котором всё неподвижное взято с кадра a. Опора у обоих на середине подставки."""
    q = a.size[0] / a.img.shape[1]
    (ax, ay), (bx, by) = ((round(v / q) for v in c.anchor) for c in (a, b))
    L, T, R, B = (max(x) + 4 for x in ((ax, bx), (ay, by), (a.img.shape[1] - ax, b.img.shape[1] - bx), (a.img.shape[0] - ay, b.img.shape[0] - by)))

    def lay(img, x, y):
        out = np.zeros((T + B, L + R, 4), np.float32)
        out[T - y:T - y + img.shape[0], L - x:L - x + img.shape[1]] = img / np.float32(255)
        out[..., :3] *= out[..., 3:]
        return out
    A = lay(a.img, ax, ay)
    C = settle(A, lay(b.img, bx, by))
    soft = lambda v: ndi.gaussian_filter(v, (1.3, 1.3, 0))
    m = ndi.gaussian_filter(ndi.maximum_filter(smooth(abs(soft(A) - soft(C)).max(-1), .1, .2), 5), 1.6)
    if (m > .5).sum() > .62 * max(1, (A[..., 3] > .5).sum()):      # кадр нарисован заново: смесь была бы кашей
        m[:] = 1
    out = A * (1 - m[..., None]) + C * m[..., None]
    out[..., :3] /= np.maximum(out[..., 3:], 1e-3)
    return atlas.cut(b.name, (out * 255).round().clip(0, 255).astype(np.uint8), q, (L * q, T * q))


def rows(s, rgb, alpha, cells, msgs):
    """Каждый ряд это один станок. Масштаб и место берём по подставке."""
    out = []
    for i0, n in groups(s):
        first = k = None
        for i in range(i0, i0 + n):
            if cells[i] is None:
                continue
            img, (y0, _, x0, x1) = cutout(rgb, alpha, cells[i])
            l, r, low = plate(img[..., 3] > 128)
            if k is None:
                k, want = s["cells"][i]["w"] / (r - l), r - l
            f = want / (r - l)
            if not .92 < f < 1.09:                             # подставку закрыло или нарисовали другой: верим первому кадру
                f = 1
            if abs(f - 1) > .002:
                h, w = img.shape[:2]
                img = resize(img, w * f, h * f)
                fx, fy = img.shape[1] / w, img.shape[0] / h
                l, r, low, y0, x0, x1 = l * fx, r * fx, low * fy, y0 * fy, x0 * fx, x1 * fx
            c = sprite(s["cells"][i]["name"], img, (y0, low, x0, x1), k, (l + r) / 2)
            if first is None:
                first = c
                if c.size[1] > 1.9 * s["cells"][i]["w"]:
                    msgs.append(f"{s['cells'][i]['ru']}: станок слишком высокий")
            else:
                c = still(first, c)
            out.append(c)
    return out


GLASS = re.compile(r"works_(ferm|fill|press|still)_|item_%")     # у этих вещей есть стекло
EMPTY = {"item_%jar"}                                         # пустое стекло: своего цвета нет совсем, весь сиреневый оттенок от фона
THICK = .54                                                    # тоньше половины нельзя: tools/pack_sheets.py принимает такое за край рисунка


def clear(rgb, alpha, name):
    """Сквозь стекло и узкие щели на листе виден розовый фон. Вычитаем его: стекло становится прозрачным, а щель пустой.
    Свои розовые и сиреневые краски бледнее фона даже там, где он виден наполовину, поэтому их не трогаем."""
    m = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    h, _, _ = hsv(rgb)
    bare = name in EMPTY
    lab, k = ndi.label((m > (.05 if bare else .15)) & (h > (255 if bare else 284)) & (h < (335 if bare else 320)) & (alpha > .3), np.ones((3, 3)))
    if not k:
        return rgb, alpha
    ids = np.arange(1, k + 1)
    ok = (ndi.maximum(m, lab, ids) > (.12 if bare else .36)) & (ndi.sum(lab > 0, lab, ids) > 14)
    spot = np.concatenate([[False], ok])[lab]
    if not spot.any():
        return rgb, alpha
    zone = ndi.gaussian_filter(ndi.binary_dilation(spot, iterations=3).astype(np.float32), 1.2)
    if bare:                                                   # сиреневый уходит в серо-голубой, как у остального стекла
        t = (zone * .9)[..., None]
        rgb = (rgb * (1 - t) + (rgb.max(-1, keepdims=True) * np.array([.93, .98, 1], np.float32)) * t).astype(np.float32)
    rgb, out = rinse(rgb, alpha, .04, zone)
    if GLASS.match(name):                                      # где фон был совсем чистым, осталась дырка: затягиваем её тем же стеклом
        out = np.maximum(out, np.minimum(alpha, THICK * zone)).astype(np.float32)
        lab, k = ndi.label(alpha < .5)
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
        near, own = ndi.binary_dilation(spot, iterations=2), (spot & (out > .2)).astype(np.float32)
        mean, w = (rgb * own[..., None]).sum((0, 1)) / max(1, own.sum()), ndi.gaussian_filter(own, 9) + .02      # далеко от стекла берём его средний цвет
        col = np.dstack([(ndi.gaussian_filter(rgb[..., i] * own, 9) + .02 * mean[i]) / w for i in range(3)])
        for i in range(1, k + 1):
            hole = lab == i
            rim = ndi.binary_dilation(hole, iterations=2) & ~hole
            if i in edge or hole.sum() < 6 or (rim & near).sum() < .3 * rim.sum():
                continue
            hole = ndi.gaussian_filter(ndi.binary_dilation(hole, iterations=2).astype(np.float32), .8)
            t = np.clip(hole, 0, 1) * (out < THICK)
            rgb = (rgb * (1 - t[..., None]) + col * t[..., None]).astype(np.float32)
            out = np.maximum(out, THICK * t).astype(np.float32)
    return rgb, out


def by_cell(s):
    """Розовый отсвет чистим в каждой клетке отдельно: рядом с фиолетовым флаконом стоит белая соль."""
    def fix(rgb, alpha):
        for q, c in zip(list(garden.spots(s, alpha)), s["cells"]):
            rgb[q], alpha[q] = clear(rgb[q], alpha[q], c["name"])
            if not own_purple(rgb[q], alpha[q]):
                rgb[q], alpha[q] = rinse(rgb[q], alpha[q], .10)
        return True                                            # весь лист разом чистить уже не нужно
    return fix


def cut(job):
    """Режет один лист и сохраняет результат. Работает в отдельном процессе."""
    n, src, dst, _, sig, out, _ = job
    slicer.own_purple, slicer.do_anim = by_cell(BY[n]), rows
    try:
        r = process(BY[n], src)
    except Exception as e:                                     # битый файл не должен ронять службу
        traceback.print_exc()
        if isinstance(e, OSError) and e.errno is not None:     # файл держит другая программа: без подписи лист попробуем снова
            sig = ""
        r = dict(cells=[], images={}, state="bad", msgs=[f"файл не открывается: {type(e).__name__}"])
    finally:
        slicer.own_purple, slicer.do_anim = own_purple, do_anim
    store(r, dst, src=sig, look=atlas.look(BY[n], r, out) if out else None)
    return n, r["state"], r["msgs"]


class Book(garden.Book):
    """Книга картинок, в которой после новых растений идёт завод."""

    def both(self):
        yield from super().both()
        for n in BY:
            u = self.user.get(n)
            yield None, u if u and u["state"] != "bad" else None

    def sprites(self):
        cells = super().sprites()
        for n in [n for n in cells if re.fullmatch(r"works_house(!\w+)?!lit|works_house!lit", n)]:      # от освещённого здания нужны только окна
            lit, base = cells.pop(n), n.removesuffix("!lit")
            if base in cells:
                cells[base + "!glow"] = atlas.Made(base + "!glow", "glow", [cells[base], lit])
        cells.update((n, atlas.Made(n, "axle", [cells[p] for p in parts])) for n, parts in WHOLE.items() if all(p in cells for p in parts))
        return cells

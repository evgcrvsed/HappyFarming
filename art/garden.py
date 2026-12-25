"""Растения из plants.py: нарезка их листов, а пока лист не нарисован, размытое пятно того же цвета и роста.

Подпись у них своя: из-за нового растения остальные листы заново не режутся, и наоборот.
"""
import os
import traceback

import numpy as np
from scipy import ndimage as ndi

import atlas
import flock
import slicer
from plants import BLOCKS, PLANTS, SHEETS                      # noqa: F401  (BLOCKS берёт служба)
from slicer import Cell, cuts, hsv, process, rinse, sign, smooth, store

with open(os.path.abspath(__file__), "rb") as f:
    CODE = sign(atlas.CODE, f.read())
BY = {s["n"]: s for s in SHEETS}
atlas.SPEC.update((c["name"], c) for s in SHEETS for c in s["cells"])
GREEN, DRY = (134, 164, 96), (172, 138, 94)
WHITE = ("dandelion", "cotton")                              # белый пух ловит розовый отсвет фона, как снег на зимних рисунках
LEAFY = ("dill",)                                            # ничего розового своего нет, а кончики тонких листьев фон окрасил


def mark(n):
    """Подпись листа: меняется, когда меняется нарезка или размеры растения."""
    return sign(CODE, *((c["name"], c["h"], c["w"]) for c in BY[n]["cells"]))


own_purple = slicer.own_purple


def leafy(rgb, alpha, own, dry):
    """Просветы розового фона между листьями закрашивает соседней листвой. Их выдаёт цвет и место: они мельче и темнее лепестков, а вокруг зелень (у засохших солома).
    own - на рисунке есть свои лиловые цветы, тогда берём только то, что в листве со всех сторон."""
    m = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    h, _, _ = hsv(rgb)
    pink = (m > .09) & (h > 277) & (h < 334) & (alpha > 0)
    lab, k = ndi.label(pink, np.ones((3, 3)))
    if not k:
        return rgb
    solid = (alpha > .5) & (m < .03)
    leaf = (solid & (h > (14 if dry else 44)) & (h < 175) & (rgb[..., 1] > rgb[..., 2] + .04)).astype(np.float32)
    share = ndi.uniform_filter(leaf, 17) / np.maximum(ndi.uniform_filter(solid.astype(np.float32), 17), 1e-3)
    dark = ndi.uniform_filter(((alpha > .5) & (rgb.max(-1) < .5) & (h > 230) & (h < 330)).astype(np.float32), 17)       # блики на тёмных ягодах тоже лиловые
    ids = np.arange(1, k + 1)
    ok = (ndi.sum(pink, lab, ids) < (300 if own else 450)) & (ndi.mean(share, lab, ids) > (.5 if own else .25)) & (ndi.mean(rgb[..., 1], lab, ids) < .5) & (ndi.mean(dark, lab, ids) < .08)
    near = ndi.gaussian_filter(leaf, 4)
    col = np.dstack([ndi.gaussian_filter(rgb[..., i] * leaf, 4) for i in range(3)]) / np.maximum(near, 1e-4)[..., None]
    zone = ndi.gaussian_filter(ndi.binary_dilation(np.concatenate([[False], ok])[lab], iterations=5).astype(np.float32), 1.5)
    petal = ndi.gaussian_filter((pink & ~np.concatenate([[False], ok])[lab]).astype(np.float32), 1.5)                # лепесток рядом с просветом не трогаем
    t = (zone * smooth(m, -.09, .03) * (1 - smooth(rgb.min(-1), .5, .66)) * smooth(near, .003, .03) * (1 - smooth(petal, .1, .5)))[..., None]
    return (rgb * (1 - t) + col * .86 * t).astype(np.float32)


def green(rgb, alpha):
    """Розоватые кончики листьев получают цвет соседней зелени, а свет и тень остаются свои."""
    h, sat, _ = hsv(rgb)
    lum = rgb @ np.array([.3, .59, .11], np.float32)
    leaf = ((alpha > .5) & (h > 62) & (h < 150)).astype(np.float32)
    if not leaf.any():
        return rgb
    far = (rgb * leaf[..., None]).sum((0, 1)) / (lum * leaf).sum()                                 # где зелени рядом нет, берём среднюю по растению
    near = ndi.gaussian_filter(lum * leaf, 9) + .02
    tint = np.dstack([(ndi.gaussian_filter(rgb[..., i] * leaf, 9) + .02 * far[i]) / near for i in range(3)])
    bloom = ndi.gaussian_filter(((sat > .5) & (h > 20) & (h < 62) & (alpha > .5)).astype(np.float32), 2.5)   # жёлтые зонтики не трогаем
    t = (np.maximum(smooth(h, 200, 240), 1 - smooth(h, 40, 62)) * (1 - smooth(bloom, .15, .45)) * (alpha > 0))[..., None]
    return np.clip(rgb * (1 - t) + tint * lum[..., None] * t, 0, 1).astype(np.float32)


def spots(s, alpha):
    """Клетки листа по просветам между растениями: высокие цветы заходят за ровную сетку."""
    mask = alpha > .35
    ys, _ = cuts(mask.sum(1), s["rows"])
    for r in range(s["rows"]):
        xs, _ = cuts(mask[ys[r]:ys[r + 1]].sum(0), s["cols"])
        yield from (np.s_[ys[r]:ys[r + 1], xs[c]:xs[c + 1]] for c in range(s["cols"]))


def by_cell(s):
    """Розовый отсвет чистим в каждой клетке отдельно: на одном листе и зелёные ростки, и лиловые цветы."""
    def fix(rgb, alpha):
        for q, c in zip(list(spots(s, alpha)), s["cells"]):
            rgb[q] = leafy(rgb[q], alpha[q], own_purple(rgb[q], alpha[q]), c["name"].endswith("_dry"))
            if not own_purple(rgb[q], alpha[q]):
                rgb[q], alpha[q] = rinse(rgb[q], alpha[q], .10)
            if c["name"].startswith(tuple(f"crop_{k}_g" for k in LEAFY)):
                rgb[q] = green(rgb[q], alpha[q])
        return True                                            # весь лист разом чистить уже не нужно
    return fix


def cut(job):
    """Режет один лист и сохраняет результат. Работает в отдельном процессе."""
    n, src, dst, _, sig, out, _ = job
    slicer.own_purple = by_cell(BY[n])
    try:
        r = process(BY[n], src)
    except Exception as e:                                     # битый файл не должен ронять службу
        traceback.print_exc()
        if isinstance(e, OSError) and e.errno is not None:     # файл держит другая программа: без подписи лист попробуем снова
            sig = ""
        r = dict(cells=[], images={}, state="bad", msgs=[f"файл не открывается: {type(e).__name__}"])
    finally:
        slicer.own_purple = own_purple
    for c in r["cells"]:
        if any(k in c.name for k in WHITE):
            name, c.name = c.name, "!winter"
            slicer.snowy([c])
            c.name = name
    store(r, dst, src=sig, look=atlas.look(BY[n], r, out) if out else None)
    return n, r["state"], r["msgs"]


def blob(c):
    """Размытое пятно вместо рисунка: внизу зелень, вверху цвет урожая, и чем ближе к урожаю, тем его больше. Поэтому и белый цветок видно на светлом."""
    kind, _, k = c["name"].partition("_")
    k, _, step = k.rpartition("_") if kind == "crop" else (k, "", "")
    own, h = PLANTS[k]["color"], c["h"]
    ripe = max(0, int(step[1:]) - 11) / 5 if step[1:].isdigit() else 0
    top, low, w = (own, [(a + b) / 2 for a, b in zip(GREEN, own)], h) if kind == "item" else (DRY, DRY, h * 1.1) if step == "dry" else ([a + (b - a) * ripe for a, b in zip(GREEN, own)], GREEN, min(c["w"], h * 1.15 + 6))
    W = 28
    H = max(8, round(W * h / w))
    y, x = np.mgrid[0:H, 0:W]
    u, v = (x + .5) / W * 2 - 1, (y + .5) / H * 2 - 1
    down = np.clip(v * .9 + .45, 0, 1)[..., None]
    img = np.dstack([np.array(top) * (1 - down) + np.array(low) * down, np.clip((1 - u * u - v * v) * 1.6, 0, 1) * 235]).round().astype(np.uint8)
    return Cell(c["name"], img, (w, h), (w / 2, h), sign(img.tobytes(), w, h))


class Book(flock.Book):
    """Книга картинок, в которой после птиц идут новые растения."""

    def both(self):
        yield from super().both()
        for n in BY:
            u = self.user.get(n)
            yield None, u if u and u["state"] != "bad" else None

    def sprites(self):
        cells = super().sprites()
        cells.update((c["name"], blob(c)) for s in SHEETS for c in s["cells"] if c["name"] not in cells)
        return cells

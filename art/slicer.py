"""Нарезка листов: из картинки с сеткой получаются готовые спрайты.

Нейросеть не попадает в сетку точно и рисует неровный фон, поэтому порядок такой:
фон -> прозрачность и цвет на границе -> куски -> ячейки -> масштаб и совмещение кадров -> спрайты.
Все размеры «в игре» даны при масштабе 1, хранятся спрайты в HI раз крупнее.
"""
import hashlib
import json
import os
import re

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as ndi
from scipy.signal import fftconvolve

from pictures import num

HI, LO = 3.0, 1.5
ORD = ("первого", "второго", "третьего", "четвёртого")
ROWS = ("верхнем", "среднем", "нижнем")
PERSON = ("farmer_", "girl_")                 # у них перекрашивается одежда
STAY = re.compile(r"(farmer|girl|ivan)_(stand|water|sow|pick|reach|pet)_")        # стоят на месте; копающего ниже ног рисует лопата


class Cell:
    """Готовый спрайт. size - размер в игре; anchor - точка «ноги» от левого верхнего угла, в единицах игры.
    Картинка читается с диска, только когда понадобилась: всех спрайтов вместе слишком много для памяти."""

    def __init__(self, name, img, size, anchor, sig="", src=None):
        self.name, self._img, self.size, self.anchor, self.sig, self.src = name, img, size, anchor, sig, src

    @property
    def img(self):
        if self._img is not None:
            return self._img
        with np.load(self.src[0]) as z:
            return z[self.src[1]]

    @img.setter
    def img(self, v):
        self._img = v

    def get(self):
        return self

    @property
    def tip(self):
        """Самая высокая точка от точки опоры, в единицах игры: отсюда идёт дым из трубы."""
        on = self.img[..., 3] > 128
        rows = np.where(on.any(1))[0]
        if not len(rows):
            return None
        y = rows[0]
        band = on[y:y + max(2, on.shape[0] // 40)]
        x = (band.sum(0) * np.arange(on.shape[1])).sum() / band.sum()
        q = self.size[0] / on.shape[1]
        return [round(x * q - self.anchor[0], 1), round(y * q - self.anchor[1], 1)]


# ------------------------------------------------------------------ мелочи
def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def hsv(rgb):
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn + 1e-6
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, d / (mx + 1e-6), mx


def resize(img, w, h):
    """Уменьшение с учётом прозрачности: без тёмных и цветных краёв."""
    w, h = max(1, round(w)), max(1, round(h))
    im = Image.fromarray(img, "RGBA")
    if im.size == (w, h):
        return img
    out = im.convert("RGBa").resize((w, h), Image.LANCZOS if w < im.width else Image.BICUBIC).convert("RGBA")
    return bleed(np.asarray(out).copy())


def bleed(img, r=6):
    """Красит прозрачные пиксели вокруг фигуры цветом ближайшего края."""
    solid = img[..., 3] > 96
    if solid.any() and not solid.all():
        d, idx = ndi.distance_transform_edt(~solid, return_indices=True)
        z = (img[..., 3] < 40) & (d < r * 4)
        img[z, :3] = img[idx[0][z], idx[1][z], :3]
    return img


def load(path):
    with Image.open(path) as im:
        im = ImageOps.exif_transpose(im).convert("RGBA")
        if max(im.size) > 3072:
            im.thumbnail((3072, 3072), Image.LANCZOS)
        return np.asarray(im).astype(np.float32) / 255


# ------------------------------------------------------------------ фон
def drop_specks(mask, least, keep_edge=False):
    lab, n = ndi.label(mask)
    if not n:
        return mask
    size = np.bincount(lab.ravel())
    ok = size >= least
    ok[0] = False
    if keep_edge:
        ok[np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))] = True
        ok[0] = False
    return ok[lab]


def from_edge(mask):
    """Только те куски маски, что касаются края картинки."""
    lab, n = ndi.label(mask)
    ok = np.zeros(n + 1, bool)
    ok[np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))] = True
    ok[0] = False
    return ok[lab]


def matte(px, band=3.0):
    """Убирает фон. Возвращает цвет, прозрачность и название фона."""
    rgb, al = px[..., :3].copy(), px[..., 3]
    h, w = al.shape
    b = max(4, min(h, w) // 60)
    edge = np.zeros((h, w), bool)
    edge[:b] = edge[-b:] = True
    edge[:, :b] = edge[:, -b:] = True
    if (al[edge] < .1).mean() > .5:
        return rgb, np.clip((al - .04) / .92, 0, 1), "прозрачный"
    lo_rb = np.minimum(rgb[..., 0], rgb[..., 2])
    hi_rb = np.maximum(rgb[..., 0], rgb[..., 2])
    m = lo_rb - rgb[..., 1]                                    # «маджентность»
    magenta = (m > .52 * hi_rb) & (hi_rb > .34)
    _, sat, val = hsv(rgb)
    if magenta[edge].mean() > .5:
        kind = "маджента"
        strong = (m > .60 * hi_rb) & (hi_rb > .5)               # узкие просветы, например между ног
        bg = drop_specks(magenta, 24, True) | drop_specks(strong, 3)
    else:
        grey = sat[edge] < .08
        ev = val[edge]
        if grey.mean() > .8 and np.median(ev) > .6:
            top = np.percentile(ev, 90)
            low = ev[(ev < top - .035) & grey]
            if len(low) > .2 * len(ev):                        # фальшивая прозрачность в клеточку
                kind, lv = "шашечка", (top, np.median(low))
                near = (sat < .07) & ((abs(val - lv[0]) < .05) | (abs(val - lv[1]) < .05) | ((val < lv[0]) & (val > lv[1])))
                bg = from_edge(ndi.binary_opening(near, iterations=1) | (near & edge))
            else:
                kind = "белый" if top > .93 else "серый"
                key = np.median(rgb[edge], axis=0)
                bg = from_edge(np.abs(rgb - key).max(-1) < .055)
        else:
            kind = "цветной"
            key = np.median(rgb[edge], axis=0)
            bg = from_edge(np.sqrt(((rgb - key) ** 2).sum(-1)) < .2)
    fg = ~bg
    if not fg.any() or not bg.any():
        return rgb, fg.astype(np.float32), kind
    d_in = ndi.distance_transform_edt(fg)
    d_out = ndi.distance_transform_edt(bg)
    core = d_in > band
    deep = d_out > 2
    zone = ~core & ~deep
    d_core, ic = ndi.distance_transform_edt(~core, return_indices=True)
    ib = ndi.distance_transform_edt(~deep, return_distances=False, return_indices=True)
    near = rgb[ic[0], ic[1]]                                   # ближайший цвет внутри фигуры
    key = rgb[ib[0], ib[1]]                                    # ближайший чистый фон
    if kind == "маджента":
        mk = m[ib[0], ib[1]]
        mf = np.minimum(near[..., 0], near[..., 2]) - near[..., 1]
        mf = np.where(d_core < 12, np.clip(mf, -.2, .45), 0)
        a = (mk - m) / np.maximum(mk - mf, .15)
    else:
        v = near - key
        a = ((rgb - key) * v).sum(-1) / np.maximum((v * v).sum(-1), .02)
        a = np.where(d_core < 12, a, np.abs(rgb - key).max(-1) * 2.2)
        a = np.where(d_in > 1.5, np.maximum(a, .85), a)        # тёмная обводка на белом не должна таять
    a = np.clip((a - .07) / .86, 0, 1)
    alpha = np.where(core, 1, np.where(deep, 0, a)).astype(np.float32)
    est = (rgb - (1 - a)[..., None] * key) / np.maximum(a, .2)[..., None]
    t = smooth(a, .3, .8)[..., None]
    base = np.where((d_core < 12)[..., None], near, np.clip(est, 0, 1))
    col = np.clip(base * (1 - t) + np.clip(est, 0, 1) * t, 0, 1)
    if kind == "маджента":                                     # остатки розового отсвета
        over = np.clip(np.minimum(col[..., 0], col[..., 2]) - col[..., 1] - np.clip(mf, 0, 1), 0, 1)
        col[..., 0] -= over
        col[..., 2] -= over
    rgb[zone] = col[zone]
    return rgb, alpha, kind


def rinse(rgb, alpha, lim, where=None):
    """Смывает розовый отсвет фона внутри фигуры: просветы в кроне, тень между листьями, иней.
    Такой пиксель - смесь предмета с фоном, поэтому вычитаем фон и делаем его чуть прозрачнее. lim - сколько розового может быть своим."""
    m = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    h, _, _ = hsv(rgb)
    t = np.clip((m - lim) / (.97 - lim), 0, .92) * smooth(h, 262, 284) * (1 - smooth(h, 344, 356)) * (alpha > 0)
    if where is not None:
        t = t * where
    a = (1 - t)[..., None]
    key = np.array([.99, .01, .985], np.float32)
    return np.where(t[..., None] > .004, np.clip((rgb - t[..., None] * key) / a, 0, 1), rgb).astype(np.float32), (alpha * a[..., 0]).astype(np.float32)


def own_purple(rgb, alpha):
    """Есть ли на листе свои розовые и лиловые предметы: виноград, баклажан, цветы. Тогда отсвет не трогаем."""
    m = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    on = alpha > .95
    deep = ndi.binary_erosion(on, iterations=5)
    return ((m > .13) & deep).sum() > .012 * max(1, on.sum())


# ------------------------------------------------------------------ ячейки
def cuts(occ, n, tol=0):
    """Где проходят границы n полос. Возвращает (позиции, чисто ли)."""
    size = len(occ)
    out, clean = [0], True
    for k in range(1, n):
        c, r = size * k / n, size / n * .32
        a, b = int(c - r), int(c + r)
        run, best = 0, (0, None)
        for i in range(a, b + 1):
            if occ[i] <= tol:
                run += 1
                if run > best[0]:
                    best = (run, i - run // 2)
            else:
                run = 0
        if best[1] is None:
            clean = False
            seg = ndi.uniform_filter1d(occ[a:b + 1].astype(float), 5) + abs(np.arange(a, b + 1) - c) / size * occ.max() * .2
            out.append(a + int(seg.argmin()))
        else:
            out.append(best[1])
    return out + [size], clean


def where(i, cols, rows):
    r = i // cols
    row = "" if rows == 1 else f" в {ROWS[0] if r == 0 else ROWS[2] if r == rows - 1 else f'{r + 1}-м'} ряду"
    return f"{ORD[i % cols]} предмета{row}"


def fill_gaps(s, cells, msgs):
    """Нейросеть иногда теряет один-два кадра из шестнадцати: ставим вместо них соседний. Возвращает, сколько кадров не спасти."""
    lost = 0
    for i0, n in groups(s):
        have = [i for i in range(i0, i0 + n) if cells[i] is not None]
        gone = n - len(have)
        if gone and gone > max(1, n // 8):
            lost += gone
        elif gone:
            for i in range(i0, i0 + n):
                if cells[i] is None:
                    cells[i] = cells[min(have, key=lambda j: abs(j - i))]
    return lost


def find_cells(alpha, cols, rows, msgs, anim):
    """Раскладывает куски картинки по ячейкам. Возвращает список масок с рамками."""
    H, W = alpha.shape
    mask = drop_specks(alpha > .35, max(12, H * W * 6e-6))
    ys, _ = cuts(mask.sum(1), rows)
    xs = [cuts(mask[ys[r]:ys[r + 1]].sum(0), cols)[0] for r in range(rows)]
    join = ndi.binary_dilation(mask, iterations=max(1, round(min(W / cols, H / rows) * .006)))
    lab, n = ndi.label(join)
    lab *= mask
    cells = [np.zeros_like(mask) for _ in range(cols * rows)]
    boxes = ndi.find_objects(lab, n)
    com = ndi.center_of_mass(mask, lab, range(1, n + 1)) if n else []
    area = np.bincount(lab.ravel(), minlength=n + 1)
    glued, cut = False, set()
    for k in range(1, n + 1):
        if boxes[k - 1] is None or not area[k]:
            continue
        sy, sx = boxes[k - 1]
        cy, cx = com[k - 1]
        r = min(rows - 1, max(0, int(np.searchsorted(ys, cy, "right")) - 1))
        c = min(cols - 1, max(0, int(np.searchsorted(xs[r], cx, "right")) - 1))
        piece = lab[sy, sx] == k
        big = area[k] > W * H / cols / rows * .02
        if big and (sx.stop - sx.start > W / cols * 1.3 or sy.stop - sy.start > H / rows * 1.3):
            glued = True                                       # слиплись: режем по границе ячеек
            for r2 in range(rows):
                for c2 in range(cols):
                    y0, y1 = max(sy.start, ys[r2]), min(sy.stop, ys[r2 + 1])
                    x0, x1 = max(sx.start, xs[r2][c2]), min(sx.stop, xs[r2][c2 + 1])
                    if y1 > y0 and x1 > x0:
                        cells[r2 * cols + c2][y0:y1, x0:x1] |= piece[y0 - sy.start:y1 - sy.start, x0 - sx.start:x1 - sx.start]
            continue
        cells[r * cols + c][sy, sx] |= piece
        if big and (sx.start <= 1 or sy.start <= 1 or sx.stop >= W - 1 or sy.stop >= H - 1):
            cut.add(r * cols + c)
    if glued:
        msgs.append("предметы слиплись, лучше перерисовать с широкими промежутками")
    out, sizes = [], []
    for i, cm in enumerate(cells):
        yy, xx = np.where(cm.any(1))[0], np.where(cm.any(0))[0]
        if not len(yy) or cm.sum() < W * H / cols / rows * .0012:
            out.append(None)
            continue
        out.append((cm, yy[0], yy[-1] + 1, xx[0], xx[-1] + 1))
        sizes.append(cm.sum())
    for i, c in enumerate(out):
        if c is None:
            msgs.append(f"нет {where(i, cols, rows)}")
        elif i in cut:
            msgs.append(f"край картинки обрезает: {where(i, cols, rows)}")
    if anim and sizes:
        big = area[1:][area[1:] > np.median(sizes) * .45]
        if len(big) > cols * rows and not glued:
            msgs.append(f"похоже, предметов {len(big)}, а нужно {cols * rows}")
    return out


def cutout(rgb, alpha, cell, pad=3):
    """Фигура из ячейки отдельной картинкой. Чужие куски, попавшие в рамку, не берём."""
    cm, y0, y1, x0, x1 = cell
    H, W = alpha.shape
    a, b, c, d = max(0, y0 - pad), min(H, y1 + pad), max(0, x0 - pad), min(W, x1 + pad)
    own = ndi.binary_dilation(cm[a:b, c:d], iterations=3)
    img = np.zeros((b - a, d - c, 4), np.uint8)
    img[..., :3] = np.round(rgb[a:b, c:d] * 255)
    img[..., 3] = np.round(alpha[a:b, c:d] * own * 255)
    return bleed(img), (y0 - a, y1 - a, x0 - c, x1 - c)


def trim(img, ax, ay):
    """Обрезает пустые края и сдвигает точку опоры."""
    on = img[..., 3] > 6
    if not on.any():
        return img[:1, :1], 0, 0
    yy, xx = np.where(on.any(1))[0], np.where(on.any(0))[0]
    return img[yy[0]:yy[-1] + 1, xx[0]:xx[-1] + 1].copy(), ax - xx[0], ay - yy[0]


# ------------------------------------------------------------------ виды листов
def sprite(name, img, box, k, ax):
    """k - единиц игры на пиксель листа; ax - опора по x в пикселях вырезки."""
    st = min(k * HI, 1.0)                                      # увеличивать нечего, храним как есть
    out = resize(img, img.shape[1] * st, img.shape[0] * st)
    fx, fy = out.shape[1] / img.shape[1], out.shape[0] / img.shape[0]
    out, ox, oy = trim(out, ax * fx, box[1] * fy)
    q = k / st
    return Cell(name, out, (out.shape[1] * q, out.shape[0] * q), (ox * q, oy * q))


def align(ref, img, size=96):
    """На сколько сдвинуть кадр, чтобы силуэт лучше всего лёг на первый кадр. Оба: (маска, опора x, низ y), в пикселях листа."""
    k = size / max(8, ref[3])
    W, H, x0, y0 = size * 4, size * 2, size * 2, size + size // 2

    def put(mask, ax, ay):
        sm = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).resize((max(1, round(mask.shape[1] * k)), max(1, round(mask.shape[0] * k))), Image.BILINEAR)) / 255
        out = np.zeros((H, W), np.float32)
        x, y = round(x0 - ax * k), round(y0 - ay * k)
        sx, sy = max(0, -x), max(0, -y)
        h, w = min(sm.shape[0] - sy, H - max(0, y)), min(sm.shape[1] - sx, W - max(0, x))
        if h > 0 and w > 0:
            out[max(0, y):max(0, y) + h, max(0, x):max(0, x) + w] = sm[sy:sy + h, sx:sx + w]
        return out
    A, B = put(*ref[:3]), put(*img[:3])
    corr = fftconvolve(A, B[::-1, ::-1], mode="full")
    cy, cx = H - 1, W - 1
    ry, rx = round(size * .07), round(size * .42)
    win = corr[cy - ry:cy + ry + 1, cx - rx:cx + rx + 1]
    gy, gx = np.mgrid[-ry:ry + 1, -rx:rx + 1]
    score = win - (abs(gy) * .006 + abs(gx) * .0008) * max(1, A.sum())
    i, j = np.unravel_index(score.argmax(), score.shape)
    return gx[i, j] / k, gy[i, j] / k


def groups(s):
    """Движения листа подряд: [(первая ячейка, сколько кадров)]."""
    out, i = [], 0
    for n in s.get("seq") or [s["cols"]] * s["rows"]:
        out.append((i, n))
        i += n
    return out


def centre(m):
    return float((m.sum(0) * np.arange(m.shape[1])).sum() / max(1, m.sum()))


def by_marks(s, rgb, alpha, cells, marks):
    """Временные рисунки сделаны кодом, поэтому опора и масштаб каждой ячейки известны точно."""
    out = []
    for spec, c, (px, py, z) in zip(s["cells"], cells, marks):
        if c is not None:
            img, _ = cutout(rgb, alpha, c)
            out.append(sprite(spec["name"], img, (0, py - max(0, c[1] - 3), 0, 0), 1 / z, px - max(0, c[3] - 3)))
    return out


def do_anim(s, rgb, alpha, cells, msgs):
    """Кадры движения: масштаб по первому кадру, остальные ложатся на него силуэтом, чтобы персонаж не дрожал."""
    out, gs, k0 = [], groups(s), None
    for i0, n in gs:
        spec, ref, k, tall = s["cells"][i0], None, None, []
        for i in range(i0, i0 + n):
            if cells[i] is None:
                continue
            img, box = cutout(rgb, alpha, cells[i])
            y0, y1, x0, x1 = box
            m = img[..., 3] > 128
            mx, name = centre(m), s["cells"][i]["name"]
            if ref is None:
                k = spec["h"] / (y1 - y0)
                if spec.get("w"):
                    k = min(k, spec["w"] / (x1 - x0))
                if k0 is None:
                    k0 = k
                elif len(gs) > 2:                              # сидит, ест, спит: рост разный, масштаб один
                    k = k0
                else:                                          # лицом и со спины: рост одинаковый
                    k = float(np.clip(k, k0 * .88, k0 * 1.14))
                ref = (m, mx, y1, y1 - y0)
                out.append(sprite(name, img, box, k, mx))
            else:
                dx, dy = align(ref, (m, mx, y1))
                if STAY.match(name):                           # ноги нарисованы ровно, а присевшего силуэт тянет вверх
                    dy = 0
                out.append(sprite(name, img, (y0, y1 - dy, x0, x1), k, mx - dx))
            tall.append((y1 - y0) * k / spec["h"])
        if re.match(r"(farmer|girl|ivan|pet)_(stand|walk)_", spec["name"]) and tall and np.percentile(tall, 75) / min(tall) > 1.17:
            msgs.append(f"{spec['ru']}: в этом движении персонаж разного роста")
    return out


def to_left(cells):
    """Иван со спины сеет в сторону грядки, влево. На нарисованном листе рука идёт вправо: такой лист отражаем, правильный не трогаем."""
    mid = [c for c in cells if re.fullmatch(r"ivan_sow_b([7-9]|10|11)", c.name)]
    if sum(c.size[0] - 2 * c.anchor[0] for c in mid) > 0:
        for c in cells:
            c.img, c.anchor = c.img[:, ::-1].copy(), (c.size[0] - c.anchor[0], c.anchor[1])
    return cells


def do_year(s, rgb, alpha, cells, msgs):
    """Одно дерево в 16 состояниях: масштаб по летнему, ствол у всех на одном месте."""
    for i, c in enumerate(cells):                              # розовым дерево бывает только весной, когда цветёт
        if c is not None:
            y0, y1, x0, x1 = c[1:]
            box = np.s_[max(0, y0 - 4):y1 + 4, max(0, x0 - 4):x1 + 4]
            rgb[box], alpha[box] = rinse(rgb[box], alpha[box], .12 if 1 <= i <= 4 else .035, ndi.binary_dilation(c[0][box], iterations=4))
    cut = {i: cutout(rgb, alpha, c) for i, c in enumerate(cells) if c is not None}
    if not cut:
        return []
    main = 5 if 5 in cut else next(iter(cut))
    spec = s["cells"][main]
    y0, y1, x0, x1 = cut[main][1]
    k = min(spec["h"] / (y1 - y0), spec["w"] / (x1 - x0))
    low = max(6, round((y1 - y0) * .3))                        # низ ствола виден в любое время года

    def foot(img, box):
        m = img[..., 3] > 128
        band = m[max(0, box[1] - max(3, low // 5)):box[1]]
        return m[max(0, box[1] - low):box[1]], centre(band)
    ref, fx = foot(*cut[main])
    out = []
    for i, (img, box) in cut.items():
        dx = dy = 0
        m, x = foot(img, box)
        if i != main:
            dx, dy = align((ref, fx, ref.shape[0], ref.shape[0]), (m, x, m.shape[0]), 64)
            if abs(dx) > (x1 - x0) * .12:                      # не похоже на тот же ствол: верим подножию
                dx = 0
            tall = (box[1] - box[0]) / (y1 - y0)
            if not .72 < tall < 1.3:
                msgs.append(f"{s['cells'][i]['ru']}: дерево другого размера")
        out.append(sprite(s["cells"][i]["name"], img, (box[0], box[1] - dy, box[2], box[3]), k, x - dx))
    return out


def do_sprites(s, rgb, alpha, cells):
    out, same = [], {}
    if s["cells"][0]["atlas"] == "bugs":                       # взмахи крыльев: у всех кадров одного насекомого общий масштаб
        for spec, c in zip(s["cells"], cells):
            if c is not None:
                q, k = re.sub(r"(_f)?\d+$", "", spec["name"]).split("_")[0], min(spec["h"] / (c[2] - c[1]), spec["w"] / (c[4] - c[3]))
                same[q] = min(same.get(q, 9), k)
    for spec, cell in zip(s["cells"], cells):
        if cell is None:
            continue
        img, box = cutout(rgb, alpha, cell)
        y0, y1, x0, x1 = box
        k = spec["h"] / (y1 - y0)
        if spec.get("w"):
            k = min(k, spec["w"] / (x1 - x0))
        k = same.get(re.sub(r"(_f)?\d+$", "", spec["name"]).split("_")[0], k)
        if spec["name"].startswith("decor_fence"):
            kind = spec["name"].partition("!")[2]
            for c in fence(img, box, spec["h"] / (y1 - y0)):
                c.name += "!" + kind if kind else ""
                out.append(c)
        out.append(sprite(spec["name"], img, box, k, (x0 + x1) / 2))
    return out


def fence(img, box, k):
    """Плоская секция забора: отдельно столб и две половины досок, скошенные под изометрию."""
    y0, y1, x0, x1 = box
    a = img[..., 3] > 128
    top = np.where(a.any(0), a.argmax(0), 10 ** 6)[x0:x1].astype(float)
    hi_cols = np.where(top < np.median(top) - (y1 - y0) * .05)[0]     # столб выше досок
    mid = (x1 - x0) / 2
    hi_cols = hi_cols[abs(hi_cols - mid) < (x1 - x0) * .3]
    if len(hi_cols) > 2:
        cx, pw = x0 + (hi_cols[0] + hi_cols[-1] + 1) / 2, (hi_cols[-1] - hi_cols[0] + 1) / 2 + 1
    else:
        cx, pw = x0 + mid, (x1 - x0) * .11
    st = min(k * HI, 1.0)
    im = resize(img, img.shape[1] * st, img.shape[0] * st)
    q, cx, pw, base = k / st, cx * st, pw * st, box[1] * st
    need = 12.6 / q                                            # половина секции: 12 единиц игры и чуть внахлёст
    res = []
    lx, rx = max(1, round(cx - pw)), min(im.shape[1] - 1, round(cx + pw))
    post = im[:, lx:rx].copy()
    p, ox, oy = trim(post, cx - lx, base)
    res.append(Cell("fence_post", p, (p.shape[1] * q, p.shape[0] * q), (ox * q, oy * q)))
    for side, name in ((-1, "fence_l"), (1, "fence_r")):
        half = im[:, round(cx):] if side > 0 else im[:, :round(cx)]
        n = max(2, round(need))
        # берём доску рядом со столбом, без самого столба: его доски продолжаем до центра
        plank = half[:, round(pw):] if side > 0 else half[:, :max(1, half.shape[1] - round(pw))]
        if plank.shape[1] < 2:
            plank = half
        if plank.shape[1] >= n - 1:
            plank = plank[:, :n] if side > 0 else plank[:, -n:]
        plank = np.asarray(Image.fromarray(plank, "RGBA").convert("RGBa").resize((n, plank.shape[0]), Image.BILINEAR).convert("RGBA"))
        H = plank.shape[0]
        sh = int(np.ceil(n / 2)) + 1
        out = np.zeros((H + sh * 2, n, 4), np.uint8)
        for x in range(n):
            t = (x + .5) if side > 0 else (x + .5 - n)
            dy = t * .5
            i = int(np.floor(dy))
            f = dy - i
            col = plank[:, x].astype(np.float32)
            col[:, :3] *= col[:, 3:] / 255
            two = np.zeros((H + 1, 4), np.float32)
            two[:H] += col * (1 - f)
            two[1:] += col * f
            two[:, :3] /= np.maximum(two[:, 3:], 1) / 255
            out[sh + i:sh + i + H + 1, x] = np.clip(two, 0, 255).astype(np.uint8)
        p, ox, oy = trim(bleed(out), 0 if side > 0 else n, base + sh)
        res.append(Cell(name, p, (p.shape[1] * q, p.shape[0] * q), (ox * q, oy * q)))
    return res


# ------------------------------------------------------------------ земля
def seamless(tex, b=.16):
    """Делает квадратную текстуру бесшовной: плавно подмешивает противоположный край."""
    t = tex.astype(np.float32)
    for ax in (0, 1):
        t = np.moveaxis(t, ax, 0)
        n = t.shape[0]
        w = max(2, int(n * b))
        ramp = smooth(np.arange(w, dtype=np.float32), 0, w - 1).reshape(-1, *([1] * (t.ndim - 1)))
        head = t[:w] * ramp + t[n - w:] * (1 - ramp)
        t = np.concatenate([head, t[w:n - w]])
        t = np.moveaxis(t, 0, ax)
    return t


def even(tex, r=.18):
    """Убирает крупные пятна, оставляя мелкий рисунок: иначе повтор бросается в глаза."""
    s = tex.shape[0] * r
    low = ndi.gaussian_filter(tex, (s, s, 0), mode="wrap")
    return np.clip(tex - (low - tex.mean((0, 1))) * .8, 0, 255)


def noise(h, w, scale, seed):
    r = np.random.default_rng(seed)
    n = ndi.gaussian_filter(r.standard_normal((h, w)), scale, mode="wrap")
    return n / (abs(n).max() + 1e-6)


def iso_tile(tex, name, cw, ch, reach, feather, rough, seed):
    """Четыре варианта ромба cw x ch: рисунок непрерывно переходит между соседними клетками, край неровный и мягкий."""
    out, S = [], tex.shape[0]
    m = reach + 2
    W, H = int((cw + m * 2) * HI), int((ch + m * 2) * HI)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    X, Y = (xx + .5) / HI - cw / 2 - m, (yy + .5) / HI - m         # от верхнего угла ромба
    u, v = (X / (cw / 2) + Y / (ch / 2)) / 2, (Y / (ch / 2) - X / (cw / 2)) / 2
    far = np.maximum(np.maximum(-u, u - 1), np.maximum(-v, v - 1)) * (ch * .894)      # расстояние за край, примерно в единицах игры
    for i in range(2):
        for j in range(2):
            su, sv = ((u + i) / 2 * S) % S, ((v + j) / 2 * S) % S
            col = np.stack([ndi.map_coordinates(tex[..., c], [sv, su], order=1, mode="grid-wrap") for c in range(3)], -1)
            n = noise(H, W, 2.2 * HI, seed + i * 2 + j) * rough + noise(H, W, .9 * HI, seed + 9 + i * 2 + j) * rough * .5
            a = 1 - smooth(far + n * (far > -1), reach - feather - rough, reach - rough * .2)
            a = np.where(far <= 0, 1, a)
            img = np.dstack([col, a * 255]).clip(0, 255).astype(np.uint8)
            p, ox, oy = trim(img, (cw / 2 + m) * HI, m * HI)
            out.append(Cell(f"{name}_{i}{j}", p, (p.shape[1] / HI, p.shape[0] / HI), (ox / HI, oy / HI)))
    return out


EARTH = dict(soil_dry=(146, 106, 88), soil_wet=(110, 80, 73), soil_used=(168, 132, 110))       # цвет пашни на образце стиля


def earthy(tile, want):
    """Подгоняет землю под образец. Соломинки, листья и блики другого цвета, их не трогаем."""
    mid = np.median(tile.reshape(-1, 3), 0)
    lum = tile @ np.array([.3, .55, .15], np.float32)
    k = .72 * np.exp(-((tile / np.maximum(lum, 1)[..., None] - mid / (mid @ [.3, .55, .15])) ** 2).sum(-1) / .16)[..., None]
    calm = (lum / np.median(lum))[..., None] ** .9 * np.array(want, np.float32)
    return tile * (1 - k) + calm * k


def do_flat(s, rgb, alpha, cells, msgs):
    out = []
    for spec, cell in zip(s["cells"], cells):
        if cell is None:
            continue
        _, y0, y1, x0, x1 = cell
        if not .8 < (y1 - y0) / (x1 - x0) < 1.25:
            msgs.append(f"{spec['ru'].split(':')[0]}: не квадрат, земля должна быть нарисована строго сверху")
        d = int(max(6, min(y1 - y0, x1 - x0) * .04))
        tile = rgb[y0 + d:y1 - d, x0 + d:x1 - d] * 255
        n = 460
        tile = np.asarray(Image.fromarray(tile.clip(0, 255).astype(np.uint8)).resize((n, n), Image.LANCZOS)).astype(np.float32)
        tex = even(seamless(tile))
        nm, _, kind = spec["name"].partition("!")
        if nm in EARTH and kind != "winter":
            tex = earthy(tex, EARTH[nm])
        if nm == "path":
            new = iso_tile(tex, "path", 48, 24, 2.2, .8, 1.2, 40)
        elif nm == "soil_dry":
            new = iso_tile(tex, nm, 96, 48, 5, 1.6, 2.6, 10)
        else:                                                  # мокрое и собранное ложатся поверх сухого с мягким краем
            new = iso_tile(tex, nm, 96, 48, 5, 4.2, .8, 20 if nm == "soil_wet" else 30)
        for c in new if kind else ():
            c.name += "!" + kind
        out += new
    return out


# ------------------------------------------------------------------ перекраска одежды
class Kin:
    """Цвета одной ткани на всём листе против всего остального: помогает узнать кусок, отрезанный лямкой, лопатой или рукой."""

    def __init__(self):
        self.seen = np.zeros((2, 90, 15, 11), np.float32)

    def add(self, bins, sure, rest):
        for k, m in enumerate((sure, rest)):
            np.add.at(self.seen[k], tuple(b[m] for b in bins), 1)

    def table(self, edge=.8):
        a, b = (ndi.gaussian_filter(v, (1.1, 1, 1), mode=("wrap", "nearest", "nearest")) for v in self.seen)
        return a > b * edge

    @staticmethod
    def pieces(lab, like, least, part=.5):
        """Куски разметки, которые больше least точек и больше чем на part попадают в like."""
        ids, size = np.unique(lab[lab > 0], return_counts=True)
        return np.isin(lab, [i for i, k in zip(ids, size) if k > least and like[lab == i].mean() > part])


def layers(cells, msgs, person):
    """Отделяет рубашку, комбинезон и волосы в серые слои, которые игра красит в любой цвет."""
    data, areas = [], dict(shirt=0, pants=0)
    spare, cuffs, kin = [], [], dict(shirt=Kin(), pants=Kin(), hair=Kin())
    for c in cells:
        rgb = c.img[..., :3].astype(np.float32) / 255
        al = c.img[..., 3].astype(np.float32) / 255
        h, sat, val = hsv(rgb)
        on = al > .5
        total = max(1, on.sum())
        w = {}
        rows = np.where(on.any(1))[0]
        yy = (np.arange(on.shape[0])[:, None] - rows[0]) / max(1, rows[-1] - rows[0])
        cuff = np.zeros_like(on)
        if re.match(r"farmer_\w+_b\d", c.name):                # у фермера со спины светлые отвороты у ботинок в тени лиловые, как ткань: их не красим
            boot = ndi.binary_opening(on & ((h < 30) | (h > 340)) & (sat > .35) & (val < .62) & (yy > .72), iterations=2)
            if boot.any():
                pale = (val > .6) & (sat < .17) | (val > .45) & (sat < .27) & (h > 265)
                cuff = pale & (yy > .66) & (ndi.distance_transform_edt(~boot) < on.shape[0] * .10)
        for key in ("shirt", "pants"):                         # рубашка бывает и оливковой, комбинезон и пыльно-голубым
            if key == "shirt":                                 # девочку со спины по оттенку не подгоняем (tone_ref), и рубашка у неё бывает почти жёлтой
                core = (h > (44 if re.match(r"girl_\w+_b\d", c.name) else 47)) & (h < 170) & (sat > .16)
                soft = smooth(h, 29, 38) * (1 - smooth(h, 168, 178)) * np.where(h < 47, smooth(sat, .20, .28), smooth(sat, .09, .16))
            else:
                core = (h > 200) & (h < 291) & (sat > .15 + .04 * (h > 264)) & (val < .82)      # в тени ткань уходит в лиловый
                soft = smooth(h, 188, 200) * (1 - smooth(h, 292, 330)) * smooth(sat, .05, .10)
            low = np.broadcast_to(smooth(yy, .25, .31), on.shape)
            core = drop_specks(ndi.binary_opening(core & on & (val > .1) & (low > .5)), total * .0014)
            soft = soft * low * smooth(val, .06, .16) * on
            if key == "shirt":                                 # манжеты и освещённый рукав той же ткани, если касаются зелёного
                lab, _ = ndi.label((soft > .3) | core)
                mine = np.isin(lab, np.setdiff1d(np.unique(lab[core]), [0]))
                x = soft * mine
                bins = (h / 4).astype(int) % 90, (sat * 14.99).astype(int), (val * 10.99).astype(int)
                kin[key].add(bins, mine & (soft > .3), on & ~mine)
                spare.append((lab * ((lab > 0) & ~mine & (yy > .34) & (yy < .86)), soft, bins))
            else:                                              # у синего берём и бледные потёртые места, а белые отвороты не трогаем
                pale = (h > 192) & (h < 296 - 26 * smooth(val, .66, .76)) & (sat > .06) & (val < .86) & on & (low > .5) & ~cuff
                lab, _ = ndi.label(pale | core)
                pale = np.isin(lab, np.setdiff1d(np.unique(lab[core]), [0])) & (ndi.distance_transform_edt(~core) < on.shape[0] / 22)
                strap = drop_specks((h > 215) & (h < 292) & (sat > .16) & on & (yy > .34) & (yy < .62), total * .0008)
                core = ndi.binary_closing(core | pale | strap, iterations=max(1, round(on.shape[0] / 110))) & on & ((h > 180) & (h < 312) | (sat < .10) & (val < .7)) & ~cuff
                x = np.maximum(soft, core) * np.exp(-(ndi.distance_transform_edt(~core) / (on.shape[0] / 150)) ** 2)
            x = np.maximum(ndi.gaussian_filter(x, .7), ndi.binary_erosion(core)) * ndi.binary_dilation(core | (x > .1))
            w[key] = x
            areas[key] += (x > .5).sum() / total
        data.append((c, rgb, al, w, (h, sat, val, on, total, yy)))
        cuffs.append(cuff)
        kin["pants"].add(bins, w["pants"] > .5, on & (w["pants"] < .2))
    # рукав, который лямка отрезала от остальной рубашки, и штанина за черенком лопаты: берём, если таких цветов в ткани больше, чем вне её
    like = {k: kin[k].table() for k in ("shirt", "pants")}
    for (c, rgb, al, w, (h, sat, val, on, total, yy)), (lab, soft, bins), cuff in zip(data, spare, cuffs):
        m = Kin.pieces(lab, like["shirt"][bins], total * .002)
        if m.any():
            w["shirt"] = np.maximum(w["shirt"], ndi.gaussian_filter(soft * m, .7) * ndi.binary_dilation(m))
            w["pants"] = w["pants"] * (1 - w["shirt"])
        blue = (h > 200) & (h < 300) & (sat > .07) & (val < .84) & on & (yy > .33) & (w["shirt"] < .3) & ~cuff
        lab, _ = ndi.label(ndi.binary_opening(blue & (w["pants"] < .3) & like["pants"][bins]))
        m = Kin.pieces(lab, like["pants"][bins], total * .0025, .7)
        if m.any():
            m = ndi.binary_closing(m, iterations=2) | (ndi.binary_dilation(m, iterations=2) & blue)
            w["pants"] = np.maximum(w["pants"], ndi.gaussian_filter(m.astype(np.float32), .7) * ndi.binary_dilation(m))
    # волосы: крупные тёмно-русые или чёрные пятна под шляпой. Глаза и брови окружены кожей, лента шляпы лежит на соломе: их отсеиваем
    heads = []
    for (c, rgb, al, w, (h, sat, val, on, total, yy)), (_, _, bins) in zip(data, spare):
        H = on.shape[0]
        free = on & (w["shirt"] < .3) & (w["pants"] < .3) & (yy < .60)
        brown = (h < 40) | (h > 318) | (sat < .22)
        dark = (val < .40 + .20 * (brown & (sat < .62))) & brown & free
        r = max(1, round(H / 110))
        disk = np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r + .3
        lab, n = ndi.label(ndi.binary_opening(dark, disk))
        straw = on & (h > 17) & (h < 50) & (sat > .455) & (val > .55)            # солома насыщеннее кожи
        under = np.zeros_like(on)
        for k in (3 * r, 6 * r, 9 * r, 12 * r):
            under[:-k] |= straw[k:]
        keep = []
        floor = .50 if re.match(r"girl_\w+\d$", c.name) else .42                # ниже волосы не начинаются: только у присевшей девочки, а зимой там варежки цвета волос
        for i, where in enumerate(ndi.find_objects(lab), 1):
            m = np.zeros_like(on)
            m[where] = lab[where] == i
            size, top = m.sum(), yy[where[0].start, 0]
            foot = m & ~np.roll(m, -1, 0)
            ring = ndi.binary_dilation(m, iterations=2 * r) & ~ndi.binary_dilation(m, iterations=r)
            air = (ring & ~on).sum() / max(1, ring.sum())                          # прядь торчит наружу, а глаз и лента со всех сторон закрыты
            ribbon = under[foot].mean() > .8 and air < .12 and top < .30              # у ленты .93 и больше, но и под косой бывает .81: лента выше
            if not ribbon and (top < floor and size > total * .008 or top < .42 and size > total * .0018 and air > .02):
                keep.append(i)
        core = np.isin(lab, keep)
        heads.append((core, free, brown, r))
        kin["hair"].add(bins, core, free & ~ndi.binary_dilation(core, iterations=2 * r) & ~dark)
    like = kin["hair"].table(1.0)
    for (c, rgb, al, w, (h, sat, val, on, total, yy)), (_, _, bins), (core, free, brown, r) in zip(data, spare, heads):
        if c.name.startswith("girl_"):                         # косы светлее чёлки, а рука и блики режут их на крошки
            # берём всё цвета волос ниже лица, что висит в воздухе, а со спины и то, что лежит на одежде. Ниже .56 там бывает нутро лейки.
            # Куски, которые начинаются дальше .3 роста от волос, - это уже зимние варежки
            back = re.search(r"_b\d", c.name)
            lab, _ = ndi.label(ndi.binary_opening(free & like[bins] & (yy > .36) & (yy < (.56 if back else .60))))
            lab = lab * np.isin(lab, lab[ndi.distance_transform_edt(~core) < on.shape[0] * .3])
            core = core | Kin.pieces(lab, ndi.binary_dilation(~free if back else ~on, iterations=3 * r), total * .0012, .4)
        near = ndi.distance_transform_edt(~core)
        # светлые пряди и кончики: того же цвета, что волосы на этом листе, и растут прямо из них.
        # У фермера чёлка касается ресниц: летом далеко не идём, иначе красится глаз. Зимой у виска зажата мехом прядь, до неё иначе не дойти
        far = 45 if re.match(r"farmer_\w+_f\d+$", c.name) else 12
        lab, _ = ndi.label(core | free & like[bins] & (h < 24) & (val < .76) & (near < on.shape[0] / far))
        light = np.isin(lab, np.setdiff1d(np.unique(lab[core]), [0]))
        grown = light | ndi.binary_dilation(core | light, iterations=r + 1) & (val < .66) & free & (brown | (val < .4))
        w["hair"] = ndi.gaussian_filter(grown.astype(np.float32), .8) * ndi.binary_dilation(grown)
    if person and min(areas.values()) / max(1, len(cells)) < .008:
        msgs.append("рубашка должна быть зелёной, а комбинезон синим, иначе «Стилист» не сможет их перекрасить")
    out = []
    ref = {}
    for key in ("shirt", "pants", "hair"):
        lum = [(rgb @ np.array([.3, .55, .15], np.float32))[w[key] > .6] for _, rgb, _, w, _ in data]
        lum = np.concatenate(lum) if lum else np.zeros(0)
        ref[key] = max(.05, np.percentile(lum, 93)) if len(lum) > 30 else None
    for c, rgb, al, w, _ in data:
        base = rgb.copy()
        q = c.size[0] / c.img.shape[1]
        for key, r in ref.items():
            if r is None or (w[key] > .5).sum() < 12:
                continue
            g = np.clip((rgb @ np.array([.3, .55, .15], np.float32)) / r, 0, 1)
            if key == "hair":
                g = .35 + g * .65
            img = np.dstack([g * 255, g * 255, g * 255, w[key] * al * 255]).clip(0, 255).astype(np.uint8)
            p, ox, oy = trim(bleed(img), c.anchor[0] / q, c.anchor[1] / q)
            out.append(Cell(f"{c.name}~{key}", p, (p.shape[1] * q, p.shape[0] * q), (ox * q, oy * q)))
            if key != "hair":                                  # под слоем не должен просвечивать зелёный или синий
                grey = (rgb.mean(-1) * .55)[..., None]
                base = base * (1 - w[key][..., None]) + grey * w[key][..., None]
        c.img = np.dstack([base * 255, al * 255]).clip(0, 255).astype(np.uint8)
        out.append(c)
    return out


# ------------------------------------------------------------------ цельные картинки
def cover_fit(px, w, h):
    im = Image.fromarray((px[..., :3] * 255).astype(np.uint8))
    return ImageOps.fit(im, (w, h), Image.LANCZOS)


def do_whole(s, px):
    """Возвращает {имя: PIL-картинка}."""
    nm = s["cells"][0]["name"]
    if nm.startswith("cover"):                                 # cover, cover_eve, cover_winter, cover_winter_eve
        return {nm: cover_fit(px, 1536, 1024), nm + "_s": cover_fit(px, 900, 600)}
    if nm == "icon":
        return {f"icon_{n}": cover_fit(px, n, n) for n in (512, 192, 180, 48)}
    if nm.startswith("grass"):
        t = np.asarray(cover_fit(px, 700, 700)).astype(np.float32)
        t = Image.fromarray(even(seamless(t, .14)).clip(0, 255).astype(np.uint8))
        return {nm: t.resize((512, 512), Image.LANCZOS), nm + "_s": t.resize((256, 256), Image.LANCZOS)}
    return horizon(nm, px)


STOPS = 12                         # из скольких цветов складывается небо


def horizon(nm, px):
    """Горизонт повторяется вбок и внизу растворяется в траве. Небо вырезаем: его рисует сама игра, поэтому солнце одно
    и садится по часам, а облака плывут. Вместе с картинкой возвращаем цвета неба сверху вниз и цвет дальнего луга."""
    h, w = px.shape[:2]
    t = np.asarray(Image.fromarray((px[..., :3] * 255).astype(np.uint8)).resize((1536, round(h * 1536 / w)), Image.LANCZOS)).astype(np.float32)
    H, W = t.shape[:2]
    lum = np.array([.3, .55, .15], np.float32)
    soft = ndi.gaussian_filter(t, (1.2, 1.2, 0))
    right = soft[:, round(W * .3):]                            # слева солнце и лучи: чистое небо меряем правее
    row, spread = np.median(right, 1), (right @ lum).std(1)
    top = next((y for y in range(round(H * .1), round(H * .5)) if spread[y:y + 5].min() > 9), round(H * .3))
    y0 = max(8, top - 4)                                       # ниже небо только угадываем: его закрывает лес
    slope = (row[y0 - 1] - row[y0 - 7]) / 6
    sky = np.stack([row[y] if y < y0 else np.clip(row[y0 - 1] + slope * min(y - y0 + 1, 26), 0, 255) for y in range(H)])
    sky = ndi.gaussian_filter1d(sky, 5, axis=0, mode="nearest")
    dark = (sky @ lum)[:, None] - soft @ lum                    # лес и холмы темнее неба
    hue = np.abs((soft - soft.mean(-1, keepdims=True)) - (sky - sky.mean(-1, keepdims=True))[:, None]).max(-1)
    land = (dark > 13) | (hue > 40) & (dark > -6)
    land[:max(4, top - round(H * .09))] = False
    land[top + round(H * .10):] = True
    land = ndi.binary_opening(land, iterations=1)
    lab, _ = ndi.label(land)
    land = lab == lab[-1, W // 2]                              # только то, что растёт из земли
    lab, _ = ndi.label(~land)
    land = ~np.isin(lab, np.setdiff1d(np.unique(lab[0]), [0]))
    a = ndi.gaussian_filter(land.astype(np.float32), .9)
    a = smooth(a, .25, .95) * (1 - smooth(np.arange(H, dtype=np.float32), H * .6, H * .97))[:, None]
    near = ndi.distance_transform_edt(~ndi.binary_erosion(land, iterations=2), return_distances=False, return_indices=True)
    rim = ndi.binary_dilation(~land, iterations=3)
    t = np.where(rim[..., None], t[near[0], near[1]], t)        # у края леса не остаётся каймы от неба
    pic = np.dstack([t, a * 255])
    b = 190
    ramp = smooth(np.arange(b, dtype=np.float32), 0, b - 1)[None, :, None]
    pic = np.concatenate([pic[:, :b] * ramp + pic[:, -b:] * (1 - ramp), pic[:, b:-b]], 1)
    im = Image.fromarray(pic.clip(0, 255).astype(np.uint8), "RGBA")
    stops = [sky[min(H - 1, round(H * .36 * i / (STOPS - 1)))] for i in range(STOPS)]
    field = np.median(t[round(H * .72):round(H * .84)].reshape(-1, 3), 0)
    small = Image.fromarray(np.array([[*stops, field]]).clip(0, 255).astype(np.uint8), "RGB")
    return {nm: im, nm + "_s": im.resize((im.width // 2, im.height // 2), Image.LANCZOS), nm + "_sky": small}


# ------------------------------------------------------------------ нежный вид временных картинок
def soften(rgb, alpha=None, r=3, k=.8):
    """Тёмный тонкий контур становится мягким и цветным, краски чуть спокойнее. Для временных картинок: свои листы не трогаем."""
    x = rgb.astype(np.float32)
    on = np.ones(x.shape[:2], np.float32) if alpha is None else (alpha > .5).astype(np.float32)
    lum = x @ np.array([.3, .55, .15], np.float32)
    lum = np.where(on > 0, lum, 1)                             # фон светлый: наружный контур тоже считается тонкой линией
    disk = np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r + .3
    thin = np.clip((ndi.grey_closing(lum, footprint=disk) - lum) * 2.6 - .1, 0, 1)
    thin = ndi.gaussian_filter(thin, .7)[..., None] * k
    # цвет для линии берём у светлых соседей внутри фигуры и немного притемняем
    w = (np.exp(-(1 - lum) * 5) * on)[..., None] + 1e-4
    sg = (r * 1.5, r * 1.5, 0)
    fill = ndi.gaussian_filter(x * w, sg) / ndi.gaussian_filter(w, sg) * np.array([.74, .70, .72], np.float32)
    x = x * (1 - thin) + np.maximum(x, fill) * thin
    grey = (x @ np.array([.3, .55, .15], np.float32))[..., None]
    x = grey + (x - grey) * .93
    return np.clip(x + (1 - x) * .035, 0, 1)


# ------------------------------------------------------------------ один персонаж на разных листах
SAME = {k: num(f"{k}_{m}_f1") for k, m in (("farmer", "stand"), ("girl", "stand"), ("ivan", "stand"), ("pet", "walk"))}          # по какому листу подгоняем оттенок


def tone_ref(s):
    """Номер листа-образца для этого персонажа или 0."""
    if re.match(r"(ivan|girl)_\w+_b\d", s["cells"][0]["name"]):       # со спины у Ивана одни тёмные волосы, у девочки шляпа и косы: со светлым лицом их не сравнить
        return 0
    n = SAME.get(s["cells"][0]["name"].split("_")[0], 0) if s["mode"] == "anim" else 0
    return 0 if n == s["n"] or "!" in s["cells"][0]["name"] else n


def tone(rgb, alpha, cells):
    """Средний цвет и разброс головы: шляпа, волосы и лицо одинаковы на всех листах персонажа."""
    px = []
    for c in cells:
        if c is None:
            continue
        cm, y0, y1, x0, x1 = c
        y1 = y0 + int((y1 - y0) * .42)
        m = cm[y0:y1, x0:x1] & (alpha[y0:y1, x0:x1] > .95)
        px.append(rgb[y0:y1, x0:x1][m])
    px = np.concatenate(px) if px else np.zeros((0, 3))
    return (px.mean(0), px.std(0)) if len(px) > 500 else None


def retone(rgb, here, want):
    """Мягко подгоняет оттенок листа к образцу. Большие отличия не исправляем: значит, нарисовано другое."""
    (m, d), (wm, wd) = here, want
    k = np.clip(wd / np.maximum(d, .02), .88, 1.13)
    out = (rgb - m) * k + m + np.clip(wm - m, -.12, .12)
    return np.clip(out, 0, 1).astype(np.float32)


# ------------------------------------------------------------------ лист целиком
def snowy(cells):
    """Снег и иней на зимних рисунках ловят розовый отсвет фона листа. В игре снег белый, с холодной тенью."""
    for c in cells:
        if not re.search(r"_y1[3-6]$|!winter", c.name):
            continue
        img = c.img.copy()
        rgb = img[..., :3].astype(np.float32)
        lum = rgb @ np.array([.3, .55, .15], np.float32)
        w = smooth(lum, 150, 200) * (1 - smooth(rgb.max(-1) - rgb.min(-1), 40, 85))
        cold = np.array([.985, .998, 1.02], np.float32) + (1 - lum / 255)[..., None] * np.array([-.14, -.04, .14], np.float32)
        img[..., :3] = np.clip(rgb * (1 - w[..., None]) + (lum * 1.02)[..., None] * cold * w[..., None] + .5, 0, 255).astype(np.uint8)
        c.img = img


def process(s, path, soft=False, ref=None, marks=None):
    """Обрабатывает лист. soft - смягчить временный рисунок, marks - его точные опоры, ref - оттенок образца персонажа. Возвращает dict(cells, images, msgs, state, tone)."""
    px = load(path)
    msgs, info = [], []
    H, W = px.shape[:2]
    want = {"3:2": 1.5, "2:3": 2 / 3, "1:1": 1}[s["fmt"]]
    if not .85 < W / H / want < 1.18:
        info.append(f"формат не {s['fmt']}")
    if s["mode"] == "whole":
        if soft and s["cells"][0]["name"].startswith("horizon"):
            px = np.dstack([soften(px[..., :3]), px[..., 3:]])
        return dict(cells=[], images=do_whole(s, px), msgs=info, state="warn" if info else "ok")
    rgb, alpha, kind = matte(px)
    if kind == "цветной" and (alpha < .1).mean() < .3:              # вместо листа положили обычную картинку
        return dict(cells=[], images={}, msgs=["это не лист: предметы должны стоять по отдельности на ровном розовом фоне"], state="bad", tone=None)
    if soft and s["mode"] != "flat":
        rgb = soften(rgb, alpha)
    if kind not in ("маджента", "прозрачный") and not soft:
        info.append(f"фон {kind} вместо розового #FF00FF, края могут быть неровными")
    film = s["mode"] in ("anim", "year")
    if kind == "маджента" and s["mode"] in ("anim", "sprites") and not own_purple(rgb, alpha):
        rgb, alpha = rinse(rgb, alpha, .10)
    cells = find_cells(alpha, s["cols"], s["rows"], msgs, film)
    hue = tone(rgb, alpha, cells) if s["mode"] == "anim" else None
    if ref is not None and hue is not None:
        rgb = retone(rgb, hue, ref)
    grow = s["mode"] in ("anim", "year") or s["cells"][0]["name"].endswith("_g1")
    missing = fill_gaps(s, cells, msgs) if grow else sum(c is None for c in cells)
    images = {}
    if s["mode"] == "flat":
        out = do_flat(s, rgb, alpha, cells, msgs)
    elif s["mode"] == "year":
        out = by_marks(s, rgb, alpha, cells, marks) if marks else do_year(s, rgb, alpha, cells, msgs)
    elif s["mode"] == "anim":
        out = by_marks(s, rgb, alpha, cells, marks) if marks else to_left(do_anim(s, rgb, alpha, cells, msgs))
        if s["cells"][0]["name"].startswith(PERSON):
            out = layers(out, msgs, True)
    else:
        out = do_sprites(s, rgb, alpha, cells)
        me = [c for c in out if c.name in ("face_boy", "face_girl")]
        if me:
            out = [c for c in out if c not in me] + layers(me, msgs, False)
    snowy(out)
    # движение без части кадров бесполезно; в остальных листах берём то, что есть
    bad = missing > 0 if s["mode"] in ("anim", "flat") else missing > s["cols"] * s["rows"] / 2
    return dict(cells=out, images=images, msgs=msgs + info, state="bad" if bad else "warn" if msgs else "ok", tone=hue)


# ------------------------------------------------------------------ сохранение нарезанного между запусками
def sign(*parts):
    h = hashlib.sha1()
    for p in parts:
        h.update(p if isinstance(p, bytes) else str(p).encode())
    return h.hexdigest()[:12]


def store(res, path, **more):
    """path без расширения: рядом ложатся картинки (.npz) и описание (.json)."""
    pics = {n: np.asarray(im) for n, im in res["images"].items()}
    tmp = path + ".tmp.npz"
    np.savez_compressed(tmp, **{f"c{i}": c.img for i, c in enumerate(res["cells"])}, **{f"i{i}": a for i, a in enumerate(pics.values())})
    os.replace(tmp, path + ".npz")
    meta = dict(cells=[[c.name, *(round(float(v), 3) for v in (*c.size, *c.anchor)), sign(c.img.tobytes(), c.size, c.anchor)] for c in res["cells"]],
                images=[[n, sign(a.tobytes())] for n, a in pics.items()], msgs=res["msgs"], state=res["state"], tone=res.get("tone") and [list(map(float, v)) for v in res["tone"]], **more)
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False)
    os.replace(path + ".tmp", path + ".json")


def restore(path):
    with open(path + ".json", encoding="utf-8") as f:
        m = json.load(f)
    f = path + ".npz"
    m["cells"] = [Cell(c[0], None, (c[1], c[2]), (c[3], c[4]), c[5], (f, f"c{i}")) for i, c in enumerate(m["cells"])]
    m["images"] = {n: Cell(n, None, (0, 0), (0, 0), sig, (f, f"i{i}")) for i, (n, sig) in enumerate(m["images"])}
    m["tone"] = m.get("tone") and tuple(np.array(v) for v in m["tone"])
    return m

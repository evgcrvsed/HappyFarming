"""Собирает из нарезанных спрайтов атласы, превью и manifest.json для игры.

Кроме нарисованного здесь получаются и производные спрайты: дерево с плодами для магазина, снег на крышах, свет в окнах.
Всё, что уже собрано, запоминается в cache.json: после перезапуска ничего не собирается заново.
"""
import base64
import hashlib
import io
import json
import os
import re
import time

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

from pictures import BLOCKS, SHEETS
from slicer import HI, Cell, bleed, resize, sign, smooth, trim

HERE = os.path.dirname(os.path.abspath(__file__))
CODE = sign(*(open(os.path.join(HERE, f), "rb").read() for f in ("slicer.py", "atlas.py", "pictures.py")))
SPEC = {c["name"]: c for s in SHEETS for c in s["cells"]}
EXTRA = {"fence_l": "decor2", "fence_r": "decor2", "fence_post": "decor2"}
LIMIT = 2048                       # больше не берут старые телефоны
PV = 14                            # размер крошечного превью


def atlas_of(name):
    """В какой атлас идёт спрайт. Сезонные варианты лежат отдельно, чтобы летом не качать зиму."""
    full = name.partition("~")[0]
    if full.startswith("pic_tractor_"):                      # кнопки на экране: нужны сразу, а большие листы с тракторами нет
        return "ui"
    if full.startswith("pic_"):
        return "shop"
    if full.endswith("!glow"):
        return "glow"
    base, _, kind = full.partition("!")
    if base.startswith(("soil_", "path_")):
        return f"soil_{kind}" if kind else "soil"
    if full in SPEC:
        return SPEC[full]["atlas"]
    if base in EXTRA:
        return EXTRA[base] + (f"_{kind}" if kind else "")
    return f"{SPEC[base]['atlas']}_{kind}"


# ------------------------------------------------------------------ производные спрайты
def pad(c, up, side):
    """Тот же спрайт с пустым запасом сверху и по бокам, в пикселях."""
    q = c.size[0] / c.img.shape[1]
    img = np.pad(c.img, ((up, 0), (side, side), (0, 0)))
    return img, q, (c.anchor[0] + side * q, c.anchor[1] + up * q)


def cut(name, img, q, anchor):
    p, ox, oy = trim(bleed(img), anchor[0] / q, anchor[1] / q)
    return Cell(name, p, (p.shape[1] * q, p.shape[0] * q), (ox * q, oy * q))


def over(img, top, x, y):
    """Кладёт картинку top поверх img левым верхним углом в (x, y)."""
    h, w = top.shape[:2]
    x, y = round(x), round(y)
    a, b, c, d = max(0, y), min(img.shape[0], y + h), max(0, x), min(img.shape[1], x + w)
    if b <= a or d <= c:
        return
    t = top[a - y:b - y, c - x:d - x].astype(np.float32) / 255
    u = img[a:b, c:d].astype(np.float32) / 255
    al = t[..., 3:] + u[..., 3:] * (1 - t[..., 3:])
    col = (t[..., :3] * t[..., 3:] + u[..., :3] * u[..., 3:] * (1 - t[..., 3:])) / np.maximum(al, 1e-4)
    img[a:b, c:d] = np.clip(np.concatenate([col, al], -1) * 255 + .5, 0, 255).astype(np.uint8)


def same(name, c):
    return Cell(name, c.img, c.size, c.anchor)


def crown(c):
    """Где у дерева начинается крона: высота над землёй, в единицах игры. Ниже ветер ничего не качает."""
    wide = (c.img[..., 3] > 128).sum(1)
    q = c.size[1] / len(wide)
    rows = np.where(wide > wide.max() * .45)[0]
    return round(max(0, c.anchor[1] - (rows[-1] + 1) * q), 1) if len(rows) else 0


def spots(c, size):
    """Места для плодов в кроне: внутри листвы, подальше друг от друга, всегда одни и те же."""
    on = c.img[..., 3] > 128
    q = c.size[0] / on.shape[1]
    wide = on.sum(1)
    rows = np.where(wide > wide.max() * .4)[0]
    if not len(rows):
        return []
    room = ndi.distance_transform_edt(np.pad(on, 1))[1:-1, 1:-1] * q
    ok = room > size * .62
    a, b = rows[0], rows[-1]
    ok[:round(a + (b - a) * .16)] = False
    ok[b + 1:] = False
    yy, xx = np.where(ok)
    if not len(yy):
        return []
    n = int(np.clip(round(len(yy) * q * q / (size * size * 4.2)), 5, 12))
    r = np.random.default_rng(len(yy))
    take = r.permutation(len(yy))[:1500]
    pts = np.stack([xx[take], yy[take]], 1) * q
    got = [int(np.argmin(np.hypot(*(pts - [pts[:, 0].mean() - size * .7, pts[:, 1].mean()]).T)))]
    far = np.hypot(*(pts - pts[got[0]]).T)
    while len(got) < n:
        i = int(np.argmax(far * (.8 + .4 * r.random(len(pts)))))
        if far[i] < size * .95:
            break
        got.append(i)
        far = np.minimum(far, np.hypot(*(pts - pts[i]).T))
    return [[round(float(pts[i][0] - c.anchor[0]), 1), round(float(pts[i][1] - c.anchor[1]), 1)] for i in got]


def fruits(name, tree, fruit):
    """Дерево с урожаем одной картинкой: для магазина и подарков."""
    img, q = tree.img.copy(), tree.size[0] / tree.img.shape[1]
    f = resize(fruit.img, fruit.size[0] / q, fruit.size[1] / q)
    for x, y in spots(tree, SPEC[fruit.name]["h"]):
        over(img, f, (x + tree.anchor[0]) / q - f.shape[1] / 2, (y + tree.anchor[1]) / q - f.shape[0] / 2)
    return Cell(name, img, tree.size, tree.anchor)


def wings(name, c, w):
    """Мельница и вертушка вместе с крыльями."""
    mill = name.endswith("mill")
    up = round(w.img.shape[0] * .8)
    img, q, (ax, ay) = pad(c, up, up)
    k = w.size[0] / w.img.shape[1] / q
    p = resize(w.img, w.img.shape[1] * k, w.img.shape[0] * k)
    x, y = ax, ay - c.size[1] * (.75 if mill else 1) + (0 if mill else w.size[1] * .4)
    over(img, p, x / q - p.shape[1] / 2, y / q - p.shape[0] / 2)
    return cut(name, img, q, (ax, ay))


def bumps(n, scale, seed):
    r = np.random.default_rng(seed)
    v = ndi.gaussian_filter1d(r.standard_normal(n), scale, mode="wrap")
    return v / (abs(v).max() + 1e-6)


SNOW, SHADE = np.array([252, 253, 255], np.float32), np.array([196, 206, 236], np.float32)


def snow(name, c):
    """Снежные шапки на всём, что смотрит вверх. Нужны, пока нет настоящего зимнего рисунка."""
    q = c.size[0] / c.img.shape[1]
    home = c.name.startswith(("house_", "mill_", "kitchen_", "juicer_"))
    deep = min(7.5, 1.7 + c.size[1] * (.03 if home else .05)) / q                     # толщина снега в пикселях
    img, q, anchor = pad(c, int(deep) + 2, 2)
    H, W = img.shape[:2]
    rgb, al = img[..., :3].astype(np.float32), img[..., 3].astype(np.float32) / 255
    on = al > .5
    s = 1.3 / q
    g = ndi.gaussian_filter(al, s)
    gy, gx = np.gradient(g)
    face = np.clip(gy / np.maximum(np.hypot(gx, gy), 1e-4), 0, 1)                     # 1 - поверхность смотрит прямо вверх
    run, edge = np.zeros(W), np.zeros(W)
    depth, up = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    for y in range(H):
        start = on[y] & (run == 0)
        edge = np.where(start, face[y], edge)
        run = np.where(on[y], run + 1, 0)
        depth[y], up[y] = run, edge
    wave = 1 + .30 * bumps(W, 2.6 / q, 7) + .16 * bumps(W, .9 / q, 8)
    thick = ndi.gaussian_filter(np.where(on, deep * smooth(up, .22, .72), 0), (0, .9 / q)) * wave[None, :]
    cap = np.clip(thick - depth + 1, 0, 1) * on
    if home:                                                                          # крыша засыпана целиком: снег ползёт вниз по её цвету
        flat = np.maximum(ndi.gaussian_filter(rgb, (1.3 / q, 1.3 / q, 0)), 1)
        tint = np.dstack([flat[..., 1] / flat[..., 0], flat[..., 2] / flat[..., 0], flat[..., 0] / 255])
        band = on & (depth < deep * 2.6) & (up > .3) & (np.arange(H)[:, None] > H * .1)
        key = np.median(tint[band], axis=0) if band.any() else np.ones(3)
        like = on & (abs(tint[..., 0] - key[0]) < .075) & (abs(tint[..., 1] - key[1]) < .12) & (abs(tint[..., 2] - key[2]) < .27)
        low = dict(house=.60, mill=.42, kitchen=.60, juicer=.40)[c.name.split("_")[0]] * H + 2.4 / q * bumps(W, 5 / q, 3)
        like &= np.arange(H)[:, None] < low[None, :]
        lab, n = ndi.label(ndi.binary_opening(like, iterations=max(1, round(.7 / q))) | (cap > .5))
        keep = np.unique(lab[(cap > .5)])
        roof = ndi.binary_closing(np.isin(lab, keep[keep > 0]), iterations=max(1, round(1.4 / q))) & on
        roof = ndi.binary_fill_holes(roof) & on
        cap = np.maximum(cap, ndi.gaussian_filter(roof.astype(np.float32), .5 / q) * .94)
    grow = ndi.gaussian_filter(cap, (.35 / q, .35 / q))                               # снег чуть выступает над краем
    above = np.zeros((H, W), np.float32)
    lift = max(1, round(deep * .34))
    for k in range(1, lift + 1):
        above[:-k] = np.maximum(above[:-k], cap[k:] * (1 - (k / (lift + 1)) ** 2))
    body = np.clip(np.maximum(cap, above * ~on) + 0 * grow, 0, 1)
    body = np.where(on, np.maximum(cap, ndi.gaussian_filter(cap, .3 / q) * (cap > 0)), ndi.gaussian_filter(above, .3 / q))
    lum = (rgb @ np.array([.3, .55, .15], np.float32)) / 255
    t = np.clip(depth / np.maximum(thick, 1), 0, 1) ** 1.4 * .75
    if home:
        t = np.maximum(t * (depth < deep * 1.2), np.clip(.62 - (lum - ndi.gaussian_filter(lum, 3 / q)) * 2.2 - .3, 0, .8))
    white = SNOW * (1 - t[..., None]) + SHADE * t[..., None]
    under = np.zeros((H, W), np.float32)                                              # мягкая тень под шапкой
    k = max(1, round(1.3 / q))
    under[k:] = body[:-k]
    under = ndi.gaussian_filter(under, .7 / q) * on
    cold = rgb * np.array([.95, .975, 1.03], np.float32)
    cold = cold * (1 - .24 * under[..., None])
    a = np.clip(al + body * (1 - al), 0, 1)
    out = cold * (1 - body[..., None]) + white * body[..., None]
    return cut(name, np.dstack([out, a * 255]).clip(0, 255).astype(np.uint8), q, anchor)


def frost(name, c):
    """Земля, припорошённая снегом."""
    h, w = c.img.shape[:2]
    r = np.random.default_rng(int(sign(c.name[:-3]), 16) % 2 ** 32)
    n = ndi.gaussian_filter(r.standard_normal((h, w)), 9) + .5 * ndi.gaussian_filter(r.standard_normal((h, w)), 3.4) / 2.6
    n = n / (abs(n).max() + 1e-6)
    rgb = c.img[..., :3].astype(np.float32)
    lum = (rgb @ np.array([.3, .55, .15], np.float32)) / 255
    lum = lum - ndi.gaussian_filter(lum, 6)
    m = smooth(n + lum * 1.8, -.34, .46)[..., None] * (.34 if "wet" in c.name else .58)
    img = c.img.copy()
    img[..., :3] = np.clip(rgb * [.93, .95, 1] * (1 - m) + np.array([238, 242, 252]) * m, 0, 255)
    return Cell(name, img, c.size, c.anchor)


def glow(name, base, lit):
    """Только светящиеся окна: игра кладёт их поверх домика в любое время года."""
    q = base.size[0] / base.img.shape[1]
    a = base.img.astype(np.float32) / 255
    b = resize(lit.img, lit.size[0] / q, lit.size[1] / q).astype(np.float32) / 255
    dx, dy = round((base.anchor[0] - lit.anchor[0]) / q), round((base.anchor[1] - lit.anchor[1]) / q)
    full = np.zeros_like(a)
    y0, y1, x0, x1 = max(0, dy), min(a.shape[0], dy + b.shape[0]), max(0, dx), min(a.shape[1], dx + b.shape[1])
    full[y0:y1, x0:x1] = b[y0 - dy:y1 - dy, x0 - dx:x1 - dx]
    # днём стекло голубое или серое, вечером тёплое; солома и брёвна тёплые всегда, поэтому смотрим, насколько цвет потеплел
    soft = [ndi.gaussian_filter(v, (.8, .8, 0)) for v in (a[..., :3], full[..., :3])]
    warm = [v[..., :2].mean(-1) - v[..., 2] for v in soft]
    m = smooth(warm[1] - warm[0], .09, .2) * smooth(warm[1], .03, .12) * smooth(soft[1].mean(-1) - soft[0].mean(-1), -.16, -.04) * smooth(soft[1].max(-1), .55, .75) * full[..., 3] * a[..., 3]
    m = ndi.gaussian_filter(np.where(ndi.binary_opening(m > .4, iterations=2), m, 0), 1)
    m[:round(a.shape[0] * .12)] = 0
    img = np.dstack([full[..., :3] * 255, m * 255]).clip(0, 255).astype(np.uint8)
    return cut(name, img, q, base.anchor) if m.max() > .3 else Cell(name, img[:2, :2] * 0, (1, 1), (0, 0))


HOW = dict(same=same, fruits=fruits, wings=wings, snow=snow, frost=frost, glow=glow)


class Made:
    """Производный спрайт: рисуется, только если его атлас надо пересобрать."""

    def __init__(self, name, how, parts):
        self.name, self.how, self.parts = name, how, parts
        self.sig = sign(how, *(p.sig for p in parts))

    def get(self):
        return HOW[self.how](self.name, *(p.get() for p in self.parts))


def derive(cells):
    """Чего не хватает в списке листов, но легко получить из нарисованного."""
    out = {}

    def add(name, how, *parts):
        if name not in cells and all(p in cells for p in parts):
            out[name] = Made(name, how, [cells[p] for p in parts])
    for n in list(cells):
        if "~" in n:
            continue
        if m := re.fullmatch(r"tree_(\w+)_y6", n):
            add(f"pic_tree_{m[1]}", "fruits", n, f"fruit_{m[1]}_4")
        elif m := re.fullmatch(r"animal_(\w+)_idle_f1", n):
            add(f"pic_animal_{m[1]}", "same", n)
        elif n == "hive_f":
            add("pic_animal_bee", "same", n)
        elif m := re.fullmatch(r"decor_(\w+?)(_f)?", n):
            if not m[1].endswith(("_b", "_wings")):
                add(f"pic_decor_{m[1]}", *(("wings", n, n + "_wings") if n + "_wings" in cells else ("same", n)))
        elif m := re.fullmatch(r"tractor_(\w+)_drive_f1", n):
            add(f"pic_tractor_{m[1]}", "same", n)
        elif m := re.fullmatch(r"(mill|kitchen|juicer)_f", n):
            add(f"pic_build_{m[1]}", *(("wings", n, "mill_wings") if m[1] == "mill" and "mill_wings" in cells else ("same", n)))
        if m := re.fullmatch(r"(house_\d)((?:!winter|!autumn|!spring)?)", n):
            add(f"{n}!glow", "glow", n, n + "!lit")
        if "!" in n:
            continue
        if n.startswith(("soil_", "path_")):
            add(n + "!winter", "frost", n)
        elif n.startswith(("decor_", "house_", "fence_", "kitchen_", "juicer_")) or n in ("mill_f", "mill_b"):
            if not n.endswith("_wings"):
                add(n + "!winter", "snow", n)
    return out


# ------------------------------------------------------------------ атлас
def pack(sizes, pad):
    """Раскладывает прямоугольники полками. Возвращает (ширина, высота, [(x, y)]) или None, если не влезли."""
    order = sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0]))
    best = None
    for W in (64, 128, 256, 384, 512, 768, 1024, 1280, 1536, 2048):
        if max(s[0] for s in sizes) + pad * 2 > W:
            continue
        x = y = pad
        line, pos = 0, [None] * len(sizes)
        for i in order:
            w, h = sizes[i]
            if x + w + pad > W:
                x, y, line = pad, y + line + pad, 0
            pos[i] = (x, y)
            x += (w + pad + 1) // 2 * 2                        # чётные места: уменьшенный вдвое атлас совпадает точно
            line = max(line, h)
            line += line % 2
        H = (y + line + pad + 1) // 2 * 2
        if H <= LIMIT and (best is None or W * H < best[0] * best[1] or W * H == best[0] * best[1] and max(W, H) < max(best[:2])):
            best = (W, H, pos)
    return best


def write(im, name, out, png=False, q=88):
    """Пишет картинку с хешем в имени и возвращает её адрес."""
    buf = io.BytesIO()
    if png:
        im.save(buf, "PNG", optimize=True)
    else:
        im.save(buf, "WEBP", quality=q, alpha_quality=95, method=4, exact=True)
    fn = f"{name.replace('!', '-')}-{hashlib.sha1(buf.getvalue()).hexdigest()[:10]}.{'png' if png else 'webp'}"
    p = os.path.join(out, fn)
    if not os.path.exists(p):
        with open(f"{p}.{os.getpid()}.tmp", "wb") as f:
            f.write(buf.getvalue())
        os.replace(f"{p}.{os.getpid()}.tmp", p)
    return fn


def more(c):
    """Дополнительные сведения о спрайте для игры."""
    n = c.name
    if re.fullmatch(r"house_\d(!\w+)?", n) and not n.endswith("!glow"):
        return dict(tip=c.tip)
    if m := re.fullmatch(r"(tree|env)_(\w+)_y6", n):
        x = dict(crown=crown(c))
        if m[1] == "tree":
            x["spots"] = spots(c, SPEC[f"fruit_{m[2]}_4"]["h"])
        return x
    return None


def build_atlas(job):
    """job: (имя, список спрайтов, папка). Возвращает страницы [[файл, файл вдвое меньше, ширина, высота]] и записи спрайтов."""
    name, refs, out = job
    pages, recs, todo = [], {}, [[r.get() for r in refs]]
    while todo:
        part = todo.pop(0)
        imgs = [c.img for c in part]
        got = pack([(i.shape[1], i.shape[0]) for i in imgs], 8)
        if got is None:
            half = len(part) // 2
            todo[:0] = [part[:half], part[half:]]
            continue
        W, H, pos = got
        sheet = np.zeros((H, W, 4), np.uint8)
        for c, im, (x, y) in zip(part, imgs, pos):
            sheet[y:y + im.shape[0], x:x + im.shape[1]] = im
            rec = [len(pages), *(round(float(v), 2) for v in (*c.size, *c.anchor)), x, y, im.shape[1], im.shape[0]]
            x_ = more(c)
            recs[c.name] = [*rec, x_] if x_ else rec
        im = Image.fromarray(sheet, "RGBA")
        low = Image.fromarray(bleed(np.asarray(im.convert("RGBa").resize((W // 2, H // 2), Image.BOX).convert("RGBA")).copy()), "RGBA")
        tag = f"{name}{len(pages) or ''}"
        pages.append([write(im, tag + "-hi", out), write(low, tag + "-lo", out), W, H])
    return pages, recs


# ------------------------------------------------------------------ превью
def pv_key(name):
    """Какое превью показывать, пока грузится настоящая картинка: одно на всё движение, одно на четыре шага роста."""
    base, _, kind = name.partition("~")[0].partition("!")
    if m := re.fullmatch(r"(crop_\w+_g|tree_\w+_y|env_\w+_y)(\d+)", base):
        return f"{m[1]}{(int(m[2]) - 1) // 4 * 4 + 3}"
    if m := re.fullmatch(r"(\w+_[fb]|flame_|butterfly\d_|bee_|dragonfly_)(\d+)", base):
        return m[1] + "1" + (f"!{kind}" if kind else "")
    return name.partition("~")[0]


def previews(refs, out):
    """Крошечные размытые копии одной картинкой: их видно, пока грузятся настоящие."""
    n = max(1, int(np.ceil(np.sqrt(len(refs)))))
    sheet = np.zeros((n * PV, n * PV, 4), np.uint8)
    spot = {}
    for i, r in enumerate(refs):
        img = r.get().img
        h, w = img.shape[:2]
        k = (PV - 2) / max(h, w)
        pw, ph = max(2, round(w * k)), max(2, round(h * k))
        im = np.asarray(Image.fromarray(img, "RGBA").convert("RGBa").resize((pw, ph), Image.BOX).convert("RGBA"))
        x, y = i % n * PV + 1, i // n * PV + 1
        sheet[y:y + ph, x:x + pw] = im
        spot[r.name] = [x, y, pw, ph]
    return write(Image.fromarray(sheet, "RGBA"), "preview", out, q=80), n * PV, spot


def data_uri(im, w=36):
    buf = io.BytesIO()
    im.convert("RGB").resize((w, round(w * im.height / im.width)), Image.BOX).save(buf, "WEBP", quality=60)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


# ------------------------------------------------------------------ вся книга картинок
class Book:
    """Все нарезанные листы. Свой лист важнее временного, а чего на нём нет, берётся из временного."""

    def __init__(self, out):
        self.out = out
        self.temp, self.user = {}, {}
        os.makedirs(out, exist_ok=True)
        try:
            with open(os.path.join(out, "cache.json"), encoding="utf-8") as f:
                self.cache = json.load(f)
        except (OSError, ValueError):
            self.cache = {}

    def both(self):
        """Листы по порядку: временный, поверх него свой."""
        for s in SHEETS:
            t, u = self.temp.get(s["n"]), self.user.get(s["n"])
            yield t, u if u and u["state"] != "bad" else None

    def sprites(self):
        cells = {}
        for t, u in self.both():
            for c in t["cells"] if t else ():
                cells[c.name] = c
            if u:
                for c in u["cells"]:
                    if "~" not in c.name:                      # слои старой картинки к новой не подходят
                        for k in ("shirt", "pants", "hair"):
                            cells.pop(f"{c.name}~{k}", None)
                cells.update((c.name, c) for c in u["cells"])
        cells.update(derive(cells))
        return cells

    def images(self):
        return {k: v for pair in self.both() for src in pair if src for k, v in src["images"].items()}

    def ready(self, key, sig):
        got = self.cache.get(key)
        return got[1:] if got and got[0] == sig else None

    def build(self, pool=None):
        cells, groups = self.sprites(), {}
        for c in cells.values():
            groups.setdefault(atlas_of(c.name), []).append(c)
        jobs, sigs = [], {}
        for name, part in sorted(groups.items()):
            sigs[name] = sign(CODE, *(f"{c.name}:{c.sig}," for c in part))
            if not self.ready("atlas:" + name, sigs[name]):
                jobs.append((name, part, self.out))
        run = pool.map if pool and len(jobs) > 1 else map
        for (name, _, _), (pages, recs) in zip(jobs, run(build_atlas, jobs)):
            self.cache["atlas:" + name] = [sigs[name], pages, recs]
        pages, recs = [], {}
        for name in sorted(groups):
            pp, rr = self.ready("atlas:" + name, sigs[name])
            for k, r in rr.items():
                recs[k] = [r[0] + len(pages), *r[1:]]
            pages += pp
        keys = {n: k if (k := pv_key(n)) in cells else n.partition("~")[0] for n in recs}
        want = sorted(set(keys.values()))
        sig = sign(CODE, *(f"{n}:{cells[n].sig}," for n in want))
        if not self.ready("preview", sig):
            self.cache["preview"] = [sig, *previews([cells[n] for n in want], self.out)]
        file, side, spot = self.ready("preview", sig)
        place = {n: i for i, n in enumerate(spot)}
        for n, r in recs.items():
            r.insert(9, place[keys[n]])
        images, look = {}, {}
        skies, lands = {}, {}
        for k, c in self.images().items():
            if k.endswith("_sky"):                             # цвета неба и дальнего луга уходят прямо в описание
                name = k[7:-4].strip("_") or "summer"
                *up, field = ["#%02x%02x%02x" % tuple(int(v) for v in p) for p in c.img[0]]
                skies[name], lands[name] = up, field
                continue
            got = self.ready("img:" + k, c.sig)
            if not got or not os.path.exists(os.path.join(self.out, got[0])):
                im = Image.fromarray(c.img)
                avg = [round(float(v)) for v in np.asarray(im.convert("RGB")).mean((0, 1))]
                got = [write(im, k, self.out, png=k.startswith("icon_"), q=84), im.width, im.height, "#%02x%02x%02x" % tuple(avg), data_uri(im) if k.startswith("cover") and not k.endswith("_s") else ""]
                self.cache["img:" + k] = [c.sig, *got]
            images[k], look[k] = got[:3], got[3:]
        man = dict(hi=HI, pages=pages, sprites=recs, preview=[file, side, side, list(spot.values())], images=images)
        if "cover" in look:
            man["cover"] = look["cover"][1]
        man["covers"] = {k: v[1] for k, v in look.items() if k.startswith("cover_") and v[1]}
        man["lawns"] = {k[6:] or "summer": v[0] for k, v in look.items() if k.startswith("grass") and not k.endswith("_s")}
        man["skies"], man["lands"] = skies, lands
        man["v"] = sign(json.dumps(man, ensure_ascii=False, separators=(",", ":")))
        self.save("cache.json", self.cache)
        self.save("manifest.json", man)
        self.sweep(man)
        return man

    def save(self, name, obj):
        p = os.path.join(self.out, name)
        with open(p + ".tmp", "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        os.replace(p + ".tmp", p)

    def sweep(self, man, keep_days=7):
        """Старые версии картинок живут неделю: их ещё могут докачивать открытые вкладки."""
        live = {f for p in man["pages"] for f in p[:2]} | {v[0] for v in man["images"].values()} | {man["preview"][0]}
        for fn in os.listdir(self.out):
            p = os.path.join(self.out, fn)
            if fn.endswith((".webp", ".png")) and not fn.startswith("look-"):
                if fn in live:
                    os.utime(p)
                elif time.time() - os.path.getmtime(p) > keep_days * 86400:
                    os.remove(p)


def look(s, res, out):
    """Как лист выглядит в игре: все его спрайты на траве. Для страницы /art."""
    name, grass = f"look-{s['n']:03d}", "#aeb97a"
    if s["mode"] == "whole":
        if not res["images"]:
            return None
        im = Image.fromarray(np.asarray(next(iter(res["images"].values())))).convert("RGBA")
        im.thumbnail((480, 480))
        bg = Image.new("RGBA", im.size, grass)
        bg.alpha_composite(im)
        return write(bg.convert("RGB"), name, out, q=80)
    by, cols, rows = {c.name: c for c in res["cells"]}, s["cols"], s["rows"]
    if not by:
        return None
    cw = 640 // cols
    ch = int(min(260, max(cw * .6, max(c.size[1] for c in by.values()) * 1.4 + 16)))
    bg = Image.new("RGBA", (cw * cols, ch * rows), grass)
    for i, spec in enumerate(s["cells"]):
        nm, x, y = spec["name"], i % cols * cw, i // cols * ch
        main = by.get(nm) or by.get(nm.replace("!", "_00!") if "!" in nm else nm + "_00")
        if not main:
            continue
        k = min(1.4, (cw - 8) / max(1, main.size[0]), (ch - 8) / max(1, main.size[1]))
        for lay, col in ((main, None), (by.get(nm + "~shirt"), (92, 158, 84)), (by.get(nm + "~pants"), (84, 122, 190)), (by.get(nm + "~hair"), (74, 48, 34))):
            if lay is None:
                continue
            img = resize(lay.img, lay.size[0] * k, lay.size[1] * k).copy()
            if col:
                img[..., :3] = (img[..., :3] * np.array(col) / 255).astype(np.uint8)
            box = Image.new("RGBA", bg.size)
            box.paste(Image.fromarray(img, "RGBA"), (round(x + cw / 2 - main.size[0] * k / 2 + (main.anchor[0] - lay.anchor[0]) * k), round(y + ch - 5 - (main.size[1] - main.anchor[1]) * k - lay.anchor[1] * k)))
            bg.alpha_composite(box)
    return write(bg.convert("RGB"), name, out, q=82)


def blocks():
    return [dict(name=b[0], first=b[1], last=b[2]) for b in BLOCKS]

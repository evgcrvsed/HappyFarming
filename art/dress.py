"""Снимает одежду с манекена: из листа, где ChatGPT одел голубую куклу, получаются отдельные вещи для игры.

Порядок такой: фон -> где стоит каждый манекен -> что на нём голубое, а что вещь -> вещи по одной, спереди и сзади.
Каждый пиксель на границе это смесь: розового фона, голубой куклы и вещи. Поэтому край считается как доля вещи в смеси,
а его цвет берётся от самой вещи: тогда не остаётся ни голубой, ни розовой, ни синей каймы (синее это голубое пополам с розовым).

python dress.py <лист> <куда>    нарезать один лист и посмотреть, что вышло
"""
import json
import os
import re
import sys
import time
import traceback

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")             # до numpy: листы и так режут несколько помощников сразу, лишние нитки только мешают друг другу
import numpy as np                                             # noqa: E402
from PIL import Image                                          # noqa: E402
from scipy import ndimage as ndi                               # noqa: E402
from scipy.fft import irfft2, rfft2                            # noqa: E402

from atlas import write                                        # noqa: E402
from clothes import SHEETS, WEAR                               # noqa: E402
from slicer import bleed, drop_specks, load, matte, sign, smooth             # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = os.path.join(HERE, "..", "shared", "doll.json")
with open(PLAN, encoding="utf-8") as _f:
    DOLL = json.load(_f)
CELL, CLOSE = DOLL["cell"], DOLL["close"]
SIDE = CELL * 4
MID = (CELL / 2, 190.0)                # вокруг этой точки клетки меняем масштаб: середина куклы
CODE = sign(*(open(p, "rb").read() for p in (os.path.abspath(__file__), *(os.path.join(HERE, "doll", f"{v}.png") for v in "fbh"), PLAN)))
BY = {s["n"]: s for s in SHEETS}
LONG = ("shovel", "hoe", "rake", "fork", "axe", "rod")                      # длинные инструменты меряем по высоте, остальное в руках по ширине
WIDE = dict(can=46, full=40, basket=40, bag=26, apple=15, shears=26, brush=22, lamp=24, bouquet=30, mug=18)
FINE = ("beard", "mus", "brow", "paint")                                     # тут бывают тонкие волоски и точки
LIDS = re.compile(r"half closed|bags")                                       # у этих глаз веки обычные, без своего цвета
DROP = re.compile(r"\bdrop\b")                                               # а у этих слёзы
LAMPS = re.compile(r"light bulbs|flames")                                    # а эти вещи светятся
BEHIND = ("back", "tail", "belt")                                            # спереди такую вещь может быть и не видно
PAINT = {(k, x["id"]): (x["paint"], x["en"]) for k, v in WEAR.items() for x in v[1]}
NAMED = re.compile(r"\b(red|pink|pads|cream|golden|brass|brown|rope|rings|crumbs|nest|daisies|buttons?|clasp)\b")      # цветная отделка серых вещей
PALE = re.compile(r"\b(cream|nest|daisies)\b")                               # а эта отделка ещё и бледная
LUM = np.array([.3, .55, .15], np.float32)
FACE = (86, 163, 98, 189), (158, 170, 174, 194), (123, 198, 130, 204), (113, 218, 144, 225)      # где у крупной головы нарисованы глаза, нос и рот: x, y, x, y
GREY = 200 / 255                       # каким серым просим рисовать то, что красит игра: #C8C8C8


# ------------------------------------------------------------------ цвет
def tone(rgb):
    """Насколько пиксель голубой, как манекен: у куклы и у тени на ней почти 1, у вещей мало. Синее и небесное это свой цвет вещи."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    top = np.maximum(g, b)
    c = (np.minimum(g, b) - r) / (top + .08)
    return np.where(c > 0, c * (1 - smooth((b - g) / np.maximum(top - r, .02), .27, .44)), c)


def raw(rgb):
    """Голубизна как разность каналов и яркость: из них точно считается доля в смеси."""
    top = np.maximum(rgb[..., 1], rgb[..., 2])
    return np.minimum(rgb[..., 1], rgb[..., 2]) - rgb[..., 0], top + .08


def pinky(rgb):
    return np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]


def usual(c, on):
    """Голубизна манекена на этом листе: ChatGPT чуть меняет оттенок. 0 - манекена нет."""
    x = c[on & (c > .35)]
    return float(np.median(x[x > .75 * np.percentile(x, 90)])) if len(x) > on.size * .004 else 0.


def near(mask):
    """Расстояние до маски и адрес её ближайшей точки."""
    if not mask.any():
        return np.full(mask.shape, 1e3), np.zeros((2, *mask.shape), np.int32)
    return ndi.distance_transform_edt(~mask, return_indices=True)


def dot(a, b):
    return (a * b).sum(-1)


def two(p, a, b):
    """Из скольких частей a и b сложен цвет p (сумма любая: тень не мешает) и насколько не сошлось."""
    aa, ab, bb, pa, pb = dot(a, a), dot(a, b), dot(b, b), dot(p, a), dot(p, b)
    det = np.maximum(aa * bb - ab * ab, 1e-4)
    x, y = np.maximum((pa * bb - pb * ab) / det, 0), np.maximum((pb * aa - pa * ab) / det, 0)
    return x, y, np.sqrt(((p - x[:, None] * a - y[:, None] * b) ** 2).sum(-1))


def lit(col, like, lo=.4, hi=1.2):
    """Оттенок от like, яркость от col: так на краю не остаётся чужого цвета."""
    return np.clip(like * np.clip((col @ LUM) / np.maximum(like @ LUM, .03), lo, hi)[..., None], 0, 1)


def own_pink(m, on, deep, H, W):
    """Сколько розового у вещи своего: в каждой клетке отдельно. Всё, что розовее, - отсвет фона."""
    lim = np.full((H, W), .08, np.float32)
    for r in range(4):
        for c in range(4):
            box = np.s_[H * r // 4:H * (r + 1) // 4, W * c // 4:W * (c + 1) // 4]
            x = m[box][deep[box]]
            if len(x) > 150:
                lim[box] = max(.07, np.percentile(x, 97) + .03)
            else:
                x = m[box][on[box]]
                lim[box] = max(.08, np.percentile(x, 70) + .05) if len(x) > 8 else .08
    return lim


def disk(r):
    return np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r + .3


def unlit(rgb, bg, d_in, c, c0, close):
    """Гасит свет на голой кукле, иначе он вырежется как белая вещь. Это широкий блик: белое переходит в голубое плавно, а у вещи край резкий.
    И это тонкий ободок со стороны света: полоска между голубым и фоном."""
    r = 5 if close else 3
    low, s = np.minimum(rgb[..., 1], rgb[..., 2]), ndi.gaussian_filter(rgb[..., 0], .7)
    soft = ~bg & (low > .86) & (rgb[..., 0] <= low + .03) & (np.abs(rgb[..., 1] - rgb[..., 2]) < .14) & (c < .9 * c0) & (np.hypot(ndi.sobel(s, 0), ndi.sobel(s, 1)) < 1.2)
    if close:                                                  # на лице свет лежит сверху, а белое внизу это мука, пена или молоко
        soft[np.arange(len(soft)) % (len(soft) / 4) > len(soft) * .105] = False
    soft = ndi.binary_opening(soft, np.ones((3, 3)))
    bare = (c > .8 * c0) & ~bg
    shine = ndi.binary_propagation(bare, mask=bare | soft) & soft & (c < .8 * c0)
    pale = ~bg & (low > .88) & (rgb[..., 0] <= low + .035) & (c < .62 * c0)
    item = ndi.binary_dilation(~bg & ~pale & (c < .4 * c0), np.ones((3, 3)))
    pale &= ~ndi.binary_opening(pale, disk(r))
    lab, n = ndi.label(pale, np.ones((3, 3)))
    sure = bare & (d_in > 2)
    dD, iD = near(sure)
    _, iB = near(ndi.binary_erosion(bg, iterations=2))
    y, x = np.nonzero(pale)
    k = lab[y, x]
    size = np.bincount(k, minlength=n + 1)
    mean = lambda v: np.bincount(k, v, n + 1) / np.maximum(size, 1)
    up = mean((iB[0][y, x] - y) + (iB[1][y, x] - x) + 0.)      # фон от полоски вверх и влево: там свет
    ok = (size > 2) & (mean(d_in[y, x]) < r * 1.7) & (mean(dD[y, x]) < r * 3.4) & (up < 0) & (mean(item[y, x] + 0.) < .3)
    ok[0] = False
    halo = ok[lab] | shine
    halo |= ndi.binary_dilation(halo, np.ones((3, 3)), 2) & ~bg & (d_in <= 2) & (rgb[..., 2] > .85) & (c < .8 * c0)      # смесь ободка с фоном
    y, x = np.nonzero(halo)
    K, D, p = rgb[iB[0][y, x], iB[1][y, x]], rgb[iD[0][y, x], iD[1][y, x]], rgb[y, x]
    b, w, _ = two(p, K, np.ones_like(p))
    b = np.where(d_in[y, x] <= 2, b / np.maximum(b + w, .05), 0)[:, None]
    rgb = rgb.copy()
    rgb[y, x] = K * b + D * (1 - b)
    return rgb


def clear(px, close=False):
    """Убирает фон. Возвращает цвет без розового, прозрачность и название фона. На краю куклы остаётся чистое голубое."""
    rgb, al = px[..., :3].copy(), px[..., 3]
    H, W = al.shape
    edge = np.ones((H, W), bool)
    edge[W // 60:-(W // 60), W // 60:-(W // 60)] = False
    if (al[edge] < .1).mean() > .5:
        return rgb, np.clip((al - .04) / .92, 0, 1), "прозрачный"
    m, hi = pinky(rgb), np.maximum(rgb[..., 0], rgb[..., 2])
    least = .52 + .5 * np.maximum(1 - hi, 0)                   # тёмное это фон, только если оттенок чистый: иначе тень на фиолетовой ткани станет дыркой
    pink = (m > least * hi) & (hi > .34)
    if pink[edge].mean() < .5:
        return matte(px)
    bg = drop_specks(pink, 24, True) | drop_specks((m > np.maximum(.6, least) * hi) & (hi > .5), 3)
    d_in, d_out = ndi.distance_transform_edt(~bg), ndi.distance_transform_edt(bg)
    c = tone(rgb)
    c0 = usual(c, d_in > 3) or 1.
    if c0 < 1:
        rgb = unlit(rgb, bg, d_in, c, c0, close)
        c, m = tone(rgb), pinky(rgb)
    fat = d_in > 2
    thin = (d_in >= ndi.maximum_filter(d_in, 5)) & (d_in > 0)                 # середина тонкой линии: чище там нигде нет
    doll = fat & (c > .62 * c0)
    # фон светится сквозь сетку, пружинку или кружево: таким ярко-розовым вещь не бывает, и всё розовое вокруг таких мест тоже от него
    leak = (rgb[..., 0] > .9) & (rgb[..., 2] > .76) & (rgb[..., 2] < rgb[..., 0] - .06) & (m > .28) & (d_in > 2)
    mesh = near(ndi.uniform_filter(leak.astype(np.float32), 15) * 225 > 5)[0] < 10
    own = (fat | thin) & (c < .4 * c0) & (near((c > .5 * c0) & fat)[0] > 1.5) & ~leak
    lim = np.where(leak | mesh, .1, own_pink(m, own, own & (d_in > 5) & ~mesh, H, W))
    own &= m <= lim
    y, x = np.nonzero(((d_in <= 3) | ((d_in <= 14) | mesh) & (m > lim) | leak) & (d_out <= 2))
    p, lim = rgb[y, x], lim[y, x]

    def take(mask):
        d, i = near(mask)
        i = i[:, y, x]
        return d[y, x], rgb[i[0], i[1]]
    K = take(d_out > 2)[1]
    dD, D = take(doll)
    dI, I = take(own)
    mk, mp, mf = m[y, x], pinky(K), np.minimum(np.where(dI < 14, np.maximum(pinky(I), -.5), 0), lim)
    F = np.where((dI < 14)[:, None], I, p)
    a = (mp - mk) / np.maximum(mp - mf, .15)                                  # вещь на фоне
    # рядом кукла: её край это голубое пополам с розовым, то есть сине-фиолетовое, и на вещь его списывать нельзя
    kb, kd, miss = two(p, K, D)
    _, _, other = two(p, K, I)
    rim = (dD < 5) & (miss < .13) & (kb + kd > .55) & ((dI >= 5) | (miss < .8 * other) & (miss < .1) & (dD < dI + 2))
    three = (dD < 5) & (dI < 5) & ~rim & ~((other < .5 * miss) & (dI < dD))
    a = np.where(rim, 1 - kb, a)
    F[rim] = D[rim] * np.clip(kd / np.maximum(1 - kb, .05), .55, 1.05)[rim, None]
    e1, e2, q = I - K, D - K, p - K                                           # стык: фон, кукла и вещь
    s11, s12, s22, b1, b2 = dot(e1, e1), dot(e1, e2), dot(e2, e2), dot(e1, q), dot(e2, q)
    det = np.maximum(s11 * s22 - s12 * s12, 1e-4)
    ki, kd = (b1 * s22 - b2 * s12) / det, (b2 * s11 - b1 * s12) / det
    ki, kd = np.where(kd < 0, b1 / np.maximum(s11, 1e-4), np.maximum(ki, 0)), np.where(ki < 0, b2 / np.maximum(s22, 1e-4), np.maximum(kd, 0))
    v = I - D
    t = np.where(ki + kd > 1, np.clip(dot(p - D, v) / np.maximum(dot(v, v), 1e-4), 0, 1), -1)
    ki, kd = np.clip(np.where(t < 0, ki, t), 0, 1), np.clip(np.where(t < 0, kd, 1 - t), 0, 1)
    a = np.where(three, ki + kd, a)
    F[three] = ((I * ki[:, None] + D * kd[:, None]) / np.maximum(ki + kd, .05)[:, None])[three]
    a = np.clip((np.clip(a, 0, 1) - .07) / .86, 0, 1)
    est = np.clip((p - (1 - a)[:, None] * K) / np.maximum(a, .2)[:, None], 0, 1)
    t = np.where(rim | three | (mk > lim) & (dI < 14), 0, smooth(a, .75, .98))[:, None]
    col = np.where((rim | three)[:, None], F, lit(est, F)) * (1 - t) + est * t
    out = (d_out == 0).astype(np.float32)
    out[y, x] = a
    rgb[y, x] = col
    return rgb, out, "маджента"


def sky(rgb, al):
    """Объектив, экран, глазок на пере: небесное пятно, со всех сторон закрытое вещью. От куклы, видной в прорезь, его отличает синева.
    Делаем его ещё чуть синее: дальше его с куклой уже не спутать, и дырки на этом месте не будет."""
    c, b = tone(rgb), rgb[..., 2]
    c0 = usual(c, al > .95)
    if not c0:
        return rgb
    far = b - rgb[..., 0]
    blue = (b - rgb[..., 1]) / np.maximum(far, .05)
    like = c > .2 * c0
    lab, n = ndi.label((like | (c > 0) & (blue > .25) & (far > .15)) & (al > .5))
    mean = lambda v: np.bincount(lab.ravel(), (v * c).ravel(), n + 1) / np.maximum(np.bincount(lab.ravel(), c.ravel(), n + 1), 1e-3)
    ok = (np.bincount(lab[like], minlength=n + 1) >= 12) & (mean(ndi.minimum_filter(al, 7) < .9) < .03) & (mean(c) < .75 * c0)
    ok &= mean(blue) > .15
    ok[0] = False
    rgb = rgb.copy()
    rgb[..., 1] = np.where(ok[lab], np.minimum(rgb[..., 1], b - .46 * far), rgb[..., 1])
    return rgb


def purge(col, a, free=True):
    """Край вещи не бывает розовее, голубее или синее её середины: это след фона и куклы. И бирюзового у вещей нет совсем:
    лямки под цвет куклы красит сам ChatGPT."""
    H, W = a.shape
    on = a > .3
    deep, t, m, b = ndi.distance_transform_edt(a > .95), tone(col), pinky(col), col[..., 2] - np.maximum(col[..., 0], col[..., 1])
    far, i = near((deep > 2.5) & (t < .04))
    y, x = np.nonzero(on & ((deep < 3.5) | (t > .04)) & (far < 45) & free)
    i = i[:, y, x]
    ok = (i[0] * 4 // H == y * 4 // H) & (i[1] * 4 // W == x * 4 // W)
    y, x, i = y[ok], x[ok], i[:, ok]
    extra = lambda v, lo, hi: smooth(v[y, x] - np.maximum(v[i[0], i[1]], 0), lo, hi)
    w = np.maximum(np.maximum(extra(t, .03, .09), extra(m, .05, .12)), extra(b, .06, .14))
    kd, kj, off = two(col[y, x], np.full((len(y), 3), (.02, .96, .97), np.float32), col[i[0], i[1]])
    mint = smooth(kd / np.maximum(kd + kj, .05), .05, .12) * (1 - smooth(off, .04, .08)) * (kj > .3) * smooth(col[y, x, 1] - col[y, x, 0], 0, .05)
    w = np.maximum(w, mint)                                    # кремовое пополам с голубым выглядит мятным
    col = col.copy()
    col[y, x] += (lit(col[y, x], col[i[0], i[1]]) - col[y, x]) * w[:, None]
    return col


def deepest(c, on, r=2, times=5):
    """Для каждого пикселя вещи адрес самого чистого места рядом: спускаемся туда, где голубого меньше."""
    H, W = c.shape
    best, at = np.where(on, ndi.gaussian_filter(c, .8), 9.), np.arange(H * W).reshape(H, W)
    low, to = best, at
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            v = np.roll(best, (dy, dx), (0, 1))
            less = v < low
            low, to = np.where(less, v, low), np.where(less, np.roll(at, (dy, dx), (0, 1)), to)
    to = to.ravel()
    for _ in range(times):
        to = to[to]
    return np.unravel_index(to.reshape(H, W), (H, W))


def blend(rgb, c, D, own, col, a, slope):
    """Краска на лице ложится мягко: у румянца широкий размытый край, веснушка меньше самого размытия. Чистый цвет берём из середины пятна,
    а у крошечных пятен из самого чистого места на этом лице. Всё, что складывается из него и голубого, - это просвет, а не серая краска."""
    H, W = a.shape
    on = a > .05
    lab, n = ndi.label(a > .2, np.ones((3, 3)))
    i = deepest(c, on)
    J = ndi.uniform_filter(own, (3, 3, 0))[i[0], i[1]]
    size, best = np.bincount(lab.ravel(), minlength=n + 1), np.full(n + 1, 9.)
    np.minimum.at(best, lab.ravel(), c.ravel())
    for r in range(4):
        for q in range(4):
            box = np.s_[H * r // 4:H * (r + 1) // 4, W * q // 4:W * (q + 1) // 4]
            v = c[box][on[box]]
            if len(v) > 20:
                pure = on[box] & (c[box] <= np.percentile(v, 5))
                small = on[box] & (size[lab[box]] < 160) & (best[lab[box]] > np.median(c[box][pure]) + .06)
                J[box][small] = own[box][pure].mean(0)
    y, x = np.nonzero(on)
    p, d, j = rgb[y, x], D[y, x], J[y, x]
    kd, kj, off = two(p, d, j)
    e = kj / np.maximum(kd + kj, .05)
    w = (1 - smooth(off, .07, .14)) * (1 - smooth(np.abs(kd + kj - 1), .3, .45)) * (e < .96) * np.maximum(smooth(slope[y, x], .015, .04), size[lab[y, x]] < 160)
    a, col = a.copy(), col.copy()
    col[y, x] += (lit(col[y, x], j, .75, 1.2) - col[y, x]) * w[:, None]
    a[y, x] += (np.clip((e - .06) / .88, 0, 1) - a[y, x]) * w
    return a, col


def peel(rgb, al, fine=False, soft=False, calm=None, lamp=None):
    """Отделяет вещь от куклы. Возвращает цвет вещи, её прозрачность и долю видимой куклы.
    fine - искать и тонкие штрихи: щетину, веснушки. soft - края бывают размытые: румянец, пыльца. calm - где бирюзовое не трогать: веки разбираем отдельно.
    lamp - где вещь светится."""
    on = al > .3
    c = tone(rgb)
    c0 = usual(c, al > .95)
    if not c0:
        return rgb, al, np.zeros_like(al)
    # как выглядит голая кукла в этом месте: на ней есть блики и тени, поэтому мерка у каждого участка своя
    sure = on & (al > .9) & (c > .5 * c0) & (near(on & (c < .4 * c0))[0] > 3)
    w = ndi.gaussian_filter(sure.astype(np.float32), 6)
    u = c / np.clip(np.where(w > .02, ndi.gaussian_filter(c * sure, 6) / np.maximum(w, .02), c0), .5 * c0, 1.2 * c0)
    w = ndi.gaussian_filter(sure.astype(np.float32), 2)[..., None]
    i = near(sure)[1]
    D = (ndi.gaussian_filter(rgb * sure[..., None], (2, 2, 0)) / np.maximum(w, 1e-3))[i[0], i[1]]
    mine = on & (u < .5)
    d_in, d_out = near(on & ~mine)[0], near(mine)[0]           # внутри вещи: сколько до голого места; на голом месте: сколько до вещи
    core = mine & ((d_in > 2) | (d_in >= ndi.maximum_filter(d_in * mine, 5)))
    # образец цвета вещи берём там, где цвет ровный: на плавном переходе в куклу он уже с примесью
    j = near(on)[1]
    s = c[j[0], j[1]]
    slope = ndi.gaussian_gradient_magnitude(s, 1)
    good = core & (al > .8) & (u < .2)
    d1, i = near(good & ((slope < .045) | (s <= ndi.minimum_filter(s, 5) + .01)))
    d2, j = near(good if good.any() else core)
    i = np.where(d1 < d2 + 12, i, j)
    # вещь и сама бывает полупрозрачной: веки, румянец, кружево. А лёгкий голубой отсвет дыркой не считаем
    a = np.clip(1 - u * smooth(u, .14, .30), 0, 1)
    own = np.clip((rgb - (1 - a)[..., None] * D) / np.maximum(a, .3)[..., None], 0, 1)
    k, v = raw(own)                                            # свой голубой цвет промпты запрещают: это отсвет куклы
    more = np.clip(np.minimum(k, tone(own) * v) - .01, 0, 1)[..., None]
    own = own + more * np.array([.45, -.55, -.55], np.float32)
    I = own[i[0], i[1]]
    kp, vp = raw(rgb)
    kd, vd = raw(D)
    ki, vi = raw(I)
    q = kp / vp
    up = kd - q * vd
    e = np.clip(up / np.maximum(up - ki + q * vi, .05), 0, 1)
    e = np.clip((e - .06) / .88, 0, 1) * (1 - smooth(d_out, 1.5, 3.5))
    edge = on & (d_in <= 3) & (d_out <= 3.5)
    a = np.where(edge, e, a * mine)
    est = np.clip((rgb - (1 - a)[..., None] * D) / np.maximum(a, .2)[..., None], 0, 1)
    t = smooth(a, .75, .98)[..., None]
    col = np.where(edge[..., None], lit(est, I) * (1 - t) + np.minimum(est, own + .02) * t, own)
    free = True if calm is None else ~calm
    top = deepest(-s, on, 1, 4)                                # вверх по склону: к кукле он ведёт или к пятнышку на самой вещи
    slope = slope * (s[top[0], top[1]] > .6 * c0)
    y, x = np.nonzero(mine & ~edge & (d_in < 14) & ((u > .14) | (slope > .04)) & free)      # тень от вещи и плавный переход в куклу: это та же вещь, но с просветом
    p, d, j = rgb[y, x], D[y, x], I[y, x]
    kd, kj, off = two(p, d, j)
    w = np.maximum(smooth(u[y, x], .14, .28), smooth(slope[y, x], .04, .08)) * (1 - smooth(off, .09, .16)) * (1 - smooth(np.abs(kd + kj - 1), .3, .5))
    a[y, x] += (np.clip((kj / np.maximum(kd + kj, .05) - .06) / .88, 0, 1) - a[y, x]) * w
    col[y, x] += (lit(col[y, x], j) - col[y, x]) * w[:, None]
    if lamp is not None and lamp.any():                        # лампочки светят на куклу: цвет плавно, без края, уходит в голубое. Это отсвет, он остаётся лёгким
        j = deepest(c, on)
        J = ndi.uniform_filter(own, (3, 3, 0))[j[0], j[1]]
        y, x = np.nonzero(on & lamp & (u > .03) & (al > .9))
        kd, kj, off = two(rgb[y, x], D[y, x], J[y, x])
        kd = kd / np.maximum(kd + kj, .05)
        steep = np.maximum(*(np.hypot(ndi.sobel(v, 0), ndi.sobel(v, 1)) for v in (ndi.gaussian_filter(rgb[..., q], .7) for q in (0, 1)))) / 8
        glow, much = np.zeros_like(on), np.zeros_like(a)
        glow[y, x], much[y, x] = (kd > .15) & (off < .05), kd
        glow = ndi.binary_propagation((u > .8) & on, mask=(u > .8) & on | glow & (steep < .07)) & glow & mine
        a = np.where(glow, np.clip((1 - much - .06) / .88, 0, 1), a)
        col = np.where(glow[..., None], lit(col, J), col)
    if fine:
        U = np.clip(ndi.grey_closing(np.where(on, u, 1), footprint=disk(4)), .4, 1.1)
        e = np.clip((1 - u / U - .1) / .75, 0, 1) * (al > .9)
        w = e > a
        a, col = np.maximum(a, e), np.where(w[..., None], lit(np.clip((rgb - (1 - e)[..., None] * D) / np.maximum(e, .3)[..., None], 0, 1), I), col)
    if soft:
        a, col = blend(rgb, c, D, own, col, a, slope)
    if fine:                                                   # мука, пена и седина белые, а зеленоватые они от куклы
        top = col.max(-1)
        w = (1 - smooth((top - col.min(-1)) / np.maximum(top, .05), .1, .2)) * smooth(top - col[..., 0], 0, .02)
        col = col + ((col @ LUM)[..., None] * np.array([1.01, 1, .98], np.float32) - col) * w[..., None]
    return np.where((a > 0)[..., None], np.clip(col, 0, 1), rgb), (a * al).astype(np.float32), ((1 - a) * al).astype(np.float32)


# ------------------------------------------------------------------ где стоит манекен
SCALES = np.arange(.92, 1.0801, .01)
PAD, N = 16, CELL // 2 + 32                                                   # грубый поиск идёт вдвое мельче, с запасом по краям
VIEWS = {}


def shape(v):
    """Эталон одного вида: маска, точки контура, нормали наружу и готовые образы для поиска во всех масштабах."""
    if v not in VIEWS:
        with Image.open(os.path.join(HERE, "doll", f"{v}.png")) as im:
            e = np.asarray(im.convert("LA"))[..., 1].astype(np.float32) / 255
        s = ndi.gaussian_filter(e, .8)
        gy, gx = np.gradient(s)
        y, x = np.nonzero((e > .5) & ~ndi.binary_erosion(e > .5))
        n = -np.stack([gx, gy], -1)[y, x]
        g = np.maximum(np.hypot(*n.T), 1e-3)
        n /= g[:, None]
        far, at = [], (np.arange(N) + .5 - PAD) * 2
        for k in SCALES:
            q = np.meshgrid(MID[1] + (at - MID[1]) / k - .5, MID[0] + (at - MID[0]) / k - .5, indexing="ij")
            far.append(np.conj(rfft2(ndi.map_coordinates(ndi.uniform_filter(e, 2), q, order=1))))
        VIEWS[v] = e, np.stack([x, y], 1) + .5 + n * ((s[y, x] - .5) / g)[:, None], n, np.stack(far)
    return VIEWS[v]


def spot(T, i, p):
    """Точка клетки -> точка листа в единицах 1280 на 1280. T: сдвиг вправо, сдвиг вниз, масштаб."""
    return np.stack([CELL * (i % 4) + MID[0] + T[0] + T[2] * (p[..., 0] - MID[0]), CELL * (i // 4) + MID[1] + T[1] + T[2] * (p[..., 1] - MID[1])], -1)


def seek(al, doll, views):
    """Грубо, но издалека: голубое должно лечь внутрь силуэта, а силуэт не должен попасть на фон. Возвращает места и функцию оценки."""
    small = lambda v, out: np.pad(np.asarray(Image.fromarray(v.astype(np.float32)).resize((SIDE // 2, SIDE // 2), Image.BOX)), PAD, constant_values=out)
    A, V = small(al, 0), small(doll, 0)
    out, maps = [], []
    for i, v in enumerate(views):
        y, x = i // 4 * CELL // 2, i % 4 * CELL // 2
        see, back = V[y:y + N, x:x + N], 1 - A[y:y + N, x:x + N]
        s = irfft2(rfft2(2 * see - back)[None] * shape(v)[3], s=(N, N))
        r = 14
        s = np.concatenate([s[:, -r:], s[:, :r + 1]], 1)
        s = np.concatenate([s[:, :, -r:], s[:, :, :r + 1]], 2) / max(see.sum(), 1) - 1
        j = np.unravel_index(s.argmax(), s.shape)
        out.append(np.array([(j[2] - r) * 2., (j[1] - r) * 2., SCALES[j[0]]]))
        maps.append((s, see.sum()))

    def score(i, T):
        a, b, c = np.clip([(T[2] - SCALES[0]) * 100, T[1] / 2 + r, T[0] / 2 + r], 0, (len(SCALES) - 1, 2 * r, 2 * r)).round().astype(int)
        return maps[i][0][a, b, c]
    return out, [m[1] * 4 for m in maps], score


def pull(al, doll, k, i, v, T, want=None):
    """Точно, но вблизи: вдоль нормалей эталона смотрим, где кукла на листе кончается и начинается фон.
    want - где кукле стоять по соседям: чем меньше её видно, тем больше верим им. Возвращает место, сколько точек контура нашлось и их промахи."""
    pts, n = shape(v)[1:3]
    o = np.arange(-6, 6.01, .5)
    T, row = T.copy(), np.arange(len(pts))
    for lim in (7, 5, 3.5, 2.5, 2.5, 2.5):
        q = (spot(T, i, pts)[:, None] + n[:, None] * o[None, :, None]) * k - .5
        a, d = (ndi.map_coordinates(m, [q[..., 1], q[..., 0]], order=1, mode="nearest") for m in (al, doll))
        far = np.where((a[:, :-1] >= .5) & (a[:, 1:] < .5), abs(o[:-1] + .25), 99)
        far[:, :3] = 99
        j = far.argmin(1)
        a0, a1 = a[row, j], a[row, j + 1]
        miss = o[j] + .5 * (a0 - .5) / np.maximum(a0 - a1, 1e-3)
        ok = (far[row, j] < 99) & (d[row, j - 3] > .7) & (d[row, j - 2] > .6)
        J = np.stack([n[:, 0], n[:, 1], (n * (pts - MID)).sum(1) * T[2]], 1)[ok]
        w = np.clip(1 - (miss[ok] / lim) ** 2, 0, None) ** 2
        S, b = (J * w[:, None]).T @ J, (J * w[:, None]).T @ miss[ok]
        S += np.diag([.05, .05, 60.])
        if want is not None:
            back = np.diag([1.5, 1.5, 2e4])
            S, b = S + back, b + back @ np.array([want[0] - T[0], want[1] - T[1], want[2] / T[2] - 1])
        t = np.linalg.solve(S, b)
        T = np.array([T[0] + t[0], T[1] + t[1], np.clip(T[2] * (1 + t[2]), .85, 1.15)])
    return T, int(ok.sum()), np.where(ok, miss, np.nan)


def settle(al, doll, views, k):
    """Где стоит каждый из 16 манекенов. Возвращает [(место, уверенность, промахи контура)] и номера сдвинутых."""
    rough, area, score = seek(al, doll, views)
    first = [pull(al, doll, k, i, v, T) for i, (v, T) in enumerate(zip(views, rough))]
    x = np.array([[1, i % 4 - 1.5, i // 4 - 1.5] for i in range(16)])
    Y, w = np.array([f[0] for f in first]), np.array([min(f[1], 200) for f in first], float)
    w *= np.array(area) > 300
    for lim in (12, 5, 3):                                     # ChatGPT рисует весь лист разом: сетка целая, чуть растянута
        mid = np.median(Y[w > 0], 0) if (w > 0).any() else np.array([0, 0, 1.])
        S = (x * w[:, None]).T @ x + np.diag([1e-3, 60, 60])
        fit = np.linalg.solve(S, (x * w[:, None]).T @ (Y - mid))
        want = x @ fit + mid
        w = np.where(np.abs((Y - want) * (1, 1, 100)).max(1) > lim, 0, w)
    out, moved = [], []
    for i, v in enumerate(views):
        T, n, miss = pull(al, doll, k, i, v, want[i], want[i])
        own = first[i][0]
        if np.abs((own - want[i]) * (1, 1, 100)).max() > 5 and first[i][1] > 60 and score(i, own) > score(i, T) + .04:
            T, n, miss = pull(al, doll, k, i, v, own)          # эта кукла и правда стоит не там, где соседи
            moved.append(i)
        out.append((T, n, miss))
    return out, moved, area


def astray(al, doll, k, i, v, T):
    """Сетка сбилась: много голубого видно мимо силуэта эталона или под самим силуэтом фон. У хороших листов такого не больше двенадцатой части."""
    e = shape(v)[0][1::2, 1::2] > .5
    y, x = np.mgrid[1:CELL:2, 1:CELL:2] + .5
    q = spot(T, i, np.stack([x, y], -1)) * k - .5
    a, d = (ndi.map_coordinates(m, [q[..., 1], q[..., 0]], order=1) > .5 for m in (al, doll))
    inner = ndi.binary_erosion(e, iterations=2)
    return (d & ~ndi.binary_dilation(e, iterations=2)).sum() > .2 * d.sum() or (inner & ~a).sum() > .12 * inner.sum()


# ------------------------------------------------------------------ подгонка вещи под куклу игры
# ChatGPT держит тело на месте, а голову под шляпой или причёской рисует больше, стопу в сандалии длиннее, руку в перчатке ниже.
# На кукле игры такая вещь висела бы в воздухе. Поэтому вещь плавно сдвигается туда, где эта же часть тела у эталона.
STEP = 20                              # узлы поля сдвигов стоят через столько пикселей
NODES = CELL // STEP + 3
RAYS = np.arange(-14, 31.1, .5)        # вдоль нормали к контуру эталона: сколько смотрим внутрь и наружу
COVER = dict(hair=12, hat=12, gloves=14, shoes=14, socks=8, top=7, bottom=7, full=7, under=7, outer=7, belt=4, neck=4)      # насколько кукла может вылезти из-под вещи, которая её закрывает
GUIDES = {}


def guide(v):
    """Про точки контура эталона: сколько тела под каждой, сколько пустого места перед ней, как поле сдвигов отвечает на толчок в ней и как от него сдвинутся остальные точки."""
    if v not in GUIDES:
        e, pts, n = shape(v)[0], shape(v)[1][::2], shape(v)[2][::2]
        o = np.arange(0, 40, .5)
        look = lambda m, k: ndi.map_coordinates(m, [pts[:, None, 1] + k * n[:, None, 1] * o - .5, pts[:, None, 0] + k * n[:, None, 0] * o - .5], order=1)
        thick, wall = look(ndi.distance_transform_edt(e > .5), -1) < o - 1.2, look(e, 1) > .5
        wall[:, :4] = False
        deep = np.where(thick.any(1), o[thick.argmax(1)], 40)
        room = np.minimum(np.where(wall.any(1), o[wall.argmax(1)] - 3, 99), np.where(pts[:, 1] < 160.5, 30, 14))       # голову ChatGPT меняет сильнее всего
        g = pts / STEP + 1
        i = g.astype(int)
        f = (g - i)[..., None]
        w = np.concatenate([(1 - f) ** 3, 3 * f ** 3 - 6 * f ** 2 + 4, -3 * f ** 3 + 3 * f ** 2 + 3 * f + 1, f ** 3], -1) / 6
        B, j = np.zeros((len(pts), NODES, NODES)), np.arange(4)
        B[np.arange(len(pts))[:, None, None], i[:, 1, None, None] - 1 + j[:, None], i[:, 0, None, None] - 1 + j] = w[:, 1, :, None] * w[:, 0, None, :]
        B = B.reshape(len(pts), -1)
        E = np.eye(NODES ** 2).reshape(NODES, NODES, -1)
        rows = [d.reshape(-1, NODES ** 2) for a in (0, 1) for d in (np.diff(E, 1, a), np.diff(E, 2, a))]
        R = np.linalg.solve(sum(d.T @ d for d in rows) + np.eye(NODES ** 2) * .002, B.T)
        GUIDES[v] = pts, n, deep, room, np.stack([R * n[:, 0], R * n[:, 1]]), (B @ R) * (n @ n.T)
    return GUIDES[v]


def gaze(a, al, doll, k, i, v, T, cover):
    """Где на листе край куклы, если смотреть вдоль нормалей эталона. Возвращает сдвиги и что про них известно:
    1 - край виден, 2 - кукла тянется хотя бы дотуда, а дальше вещь, 3 - вещь кончилась раньше, чем кукла."""
    pts, n, deep, room = guide(v)[:4]
    q = (spot(T, i, pts)[:, None] + n[:, None] * RAYS[None, :, None] * T[2]) * k - .5
    y, x = max(0, int(q[..., 1].min()) - 1), max(0, int(q[..., 0].min()) - 1)
    box = np.s_[y:int(q[..., 1].max()) + 3, x:int(q[..., 0].max()) + 3]
    A, D, I = (ndi.map_coordinates(m[box], [q[..., 1] - y, q[..., 0] - x], order=1, mode="nearest") for m in (al, doll, a))
    row, j = np.arange(len(pts)), np.arange(len(RAYS))
    first = 28 - (np.minimum(deep, 14) * 2).astype(int)
    here = j >= first[:, None]
    bg = (A < .5) & here
    end = np.where(bg.any(1), bg.argmax(1), len(RAYS) - 1)
    p, r = A[row, np.maximum(end - 1, 0)], A[row, end]
    s = RAYS[end] - .5 + .5 * (p - .5) / np.maximum(p - r, 1e-3)
    whole, before = A[row, first] > .6, lambda m, c: m[row, np.maximum(end - c, 0)]
    edge = bg.any(1) & whole & (np.minimum(before(D, 3), before(D, 4)) > .6) & (np.abs(s) < 13) & (s < room)
    far = (D > .55) & here & (j < end[:, None]) & (RAYS > 0) & (RAYS < room[:, None])
    more = far.any(1) & whole & ~edge
    short = bg.any(1) & whole & ~edge & ~more & (before(I, 3) > .5) & (s < -.2) & (s > -cover)
    s = np.where(more, RAYS[len(RAYS) - 1 - far[:, ::-1].argmax(1)] + .25, s)
    return s, np.where(edge, 1, np.where(more, 2, np.where(short, 3, 0)))


def flex(v, s, kind):
    """Плавное поле сдвигов по тому, что известно о крае куклы: соседние места двигаются вместе."""
    R, G = guide(v)[4:]
    w = (kind > 0) + 0.
    for _ in range(6):
        on = np.nonzero(w)[0]
        push = np.linalg.solve(G[np.ix_(on, on)] + np.diag(1 / w[on]), s[on])
        miss = G[:, on] @ push - s
        w = np.select([kind == 1, kind == 2, kind == 3], [1 / (1 + (miss / 3) ** 2), miss < .05, miss > -.05], 0)
    return (R[:, :, on] @ push).reshape(2, NODES, NODES)


def hug(col, b, part, doll, al, k, i, v, T, cover):
    """Переносит вещь с листа на куклу игры. Возвращает цвет, прозрачность и угол картинки на клетке. Точек на пиксель клетки столько же, сколько на листе."""
    a = np.zeros(al.shape, np.float32)
    a[part] = b
    z, q = flex(v, *gaze(a, al, doll, k, i, v, T, cover)), k * T[2]
    lo, hi = ((np.array([s.start, s.stop]) / k - CELL * c - m - t) / T[2] + m for s, c, m, t in zip(part[::-1], (i % 4, i // 4), MID, T))
    move = np.abs(z).max() + 3
    x0, y0, x1, y1 = np.floor((lo[0] - move) * q), np.floor((hi[0] - move) * q), np.ceil((lo[1] + move) * q), np.ceil((hi[1] + move) * q)
    y, x = np.mgrid[y0:y1, x0:x1]
    p = np.stack([x + .5, y + .5], -1) / q
    u = [ndi.map_coordinates(c, [p[..., 1] / STEP + 1, p[..., 0] / STEP + 1], order=3, prefilter=False, mode="nearest") for c in z]
    at = spot(T, i, p + np.stack(u, -1)) * k - .5
    t, l = part[0].start, part[1].start
    get = lambda m, order: ndi.map_coordinates(m, [at[..., 1] - t, at[..., 0] - l], order=order)
    out = np.clip(get(b, 3), 0, 1).astype(np.float32)
    rgb = np.clip(np.stack([get(col[..., c] * b, 3) for c in range(3)], -1) / np.maximum(out, .02)[..., None], 0, 1).astype(np.float32)
    own = (np.abs(p - CELL / 2) < CELL / 2 + 8).all(-1)        # чужая кукла в соседней клетке ни при чём
    D, L = (ndi.map_coordinates(m, [at[..., 1], at[..., 0]], order=1) for m in (doll, al))
    e = ndi.map_coordinates(shape(v)[0], [p[..., 1] - .5, p[..., 0] - .5], order=1)
    return *seal(rgb, out, D * own, np.where(own, L, 1), e, q, cover), (x0 / q, y0 / q)


def seal(rgb, a, doll, al, e, q, cover):
    """Закрывает то, что осталось: щель между вещью и куклой и полоску кожи вдоль края вещи. Цвет продолжается от самой вещи."""
    on, body = a > .5, e > .5
    if not on.any() or not body.any():
        return rgb, a
    dI, dB, dO = near(on)[0], near(body)[0], near(~body)[0]
    d = ndi.gaussian_filter(dB - dO, 1)                        # до края куклы: снаружи больше нуля, внутри меньше
    go = np.stack(np.gradient(ndi.gaussian_filter(d, 1)))      # куда идти от куклы наружу
    go /= np.maximum(np.hypot(*go), 1e-3)
    skin = (doll > .5) & ~on

    def meets(m, way, stop, far):
        """Точки m, из которых в сторону way сначала встретится вещь, а уже потом stop."""
        y, x = np.nonzero(m)
        t = np.arange(0, far + .1, .5)[:, None]
        r, c = (np.clip((p + d[y, x] * way * t).round().astype(int), 0, n - 1) for p, d, n in zip((y, x), go, a.shape))
        first = lambda m: np.where(m[r, c].any(0), m[r, c].argmax(0), 99)
        got = np.zeros(a.shape, bool)
        got[y, x] = first(on) < first(stop & ~on)
        lab, n = ndi.label(got | on, np.ones((3, 3)))
        got &= np.r_[False, np.bincount(lab[on], minlength=n + 1)[1:] > 0][lab]       # крошки в стороне от вещи не нужны
        return got & (ndi.uniform_filter((got | on).astype(np.float32), 3) > .4)
    slit = meets((doll > .03) & (al > .5) & (a < .97) & ~body, 1, al < .5, 12 * q)
    by = near(slit)[0] < 4                                     # заплатка чуть заходит под куклу, и край у неё идёт по силуэту
    slit |= by & (on | body & (near((on | slit) & ~body)[0] < 1.6))
    fill = al * np.clip(1.3 * ndi.gaussian_filter(slit.astype(np.float32), .7), 0, 1) * np.clip(1.8 + d, 0, 1)
    if cover:
        bare = meets((doll < .5) & (a < .97) & body, -1, skin, 5 * q) * np.clip((4.5 * q - dI - dO) / 1.5, 0, 1)
        fill = np.maximum(fill, e * (al < .98) * np.clip(1.25 * ndi.gaussian_filter(ndi.maximum_filter(bare, 3), .7), 0, 1))
    new = np.maximum(a, np.minimum(fill, 1))
    core = ndi.distance_transform_edt(a > .9) > 1.5
    dI, i = near(core if core.any() else on)
    dark = 1 - .2 * smooth(np.where(skin, dI - 1.5, 0) / q, 0, 4)
    ink = ndi.gaussian_filter(rgb[i[0], i[1]] * dark[..., None], (1.2, 1.2, 0))
    return np.where((new > a)[..., None], (rgb * a[..., None] + ink * (new - a)[..., None]) / np.maximum(new, .02)[..., None], rgb), new


# ------------------------------------------------------------------ вещи по клеткам
def tidy(a, al, doll):
    """Убирает нитки на стыке куклы с фоном: вещь толщиной в пиксель-два вдоль самого края - это дрожание рисунка."""
    side = (near(doll > .5)[0] < 3) & (near(al < .5)[0] < 3)
    for on in (a > .3, a > .04):
        a[on & side & ~ndi.binary_dilation(ndi.binary_opening(on, np.ones((3, 3))))] = 0
    return a


def share(a, least, floor=1.):
    """Раскладывает куски по клеткам. Возвращает карту (номер клетки с единицы, 0 - пусто) и клетки, где вещи слиплись.
    Куски мельче least пикселей и те, что целиком ниже floor (доля высоты клетки), - это мусор."""
    H, W = a.shape
    on = a > .25
    lab, n = ndi.label(ndi.binary_dilation(on, np.ones((3, 3))))
    lab *= on
    y, x = np.nonzero(on)
    k, cell = lab[y, x], np.minimum(y * 4 // H, 3) * 4 + np.minimum(x * 4 // W, 3)
    at = np.bincount(k * 16 + cell, a[y, x], (n + 1) * 16).reshape(-1, 16)
    size, main, top, high = at.sum(1), at.argmax(1), np.zeros(n + 1), np.ones(n + 1)
    np.maximum.at(top, k, a[y, x])
    np.minimum.at(high, k, y * 4 / H % 1)
    whole = (at.max(1) > .72 * size) | (size - at.max(1) < 40)
    big = np.zeros(16)
    np.maximum.at(big, main, size)
    ok = (size >= np.maximum(least, np.minimum(big[main] * .005, 25))) & (top > .45) & (high < floor)
    to = np.where(ok[k], np.where(whole[k], main[k], cell) + 1, 0)
    out = np.zeros((H, W), np.int32)
    out[y, x] = to
    return out, sorted({int(c) for j in np.nonzero(ok & ~whole)[0] for c in np.nonzero(at[j] > .1 * size[j])[0]})


def veil(rgb, al, col, a, lid, drop):
    """Веки, мешки под глазами и слёзы ChatGPT рисует прозрачными: сквозь них видно голубое. Кожа бывает любая, поэтому веко становится лёгкой тенью,
    а слеза - белой прозрачной каплей: под ними видно саму кожу. lid и drop - где это искать."""
    c = tone(rgb)
    k, lum = c / (usual(c, al > .95) or 1), rgb @ LUM
    dull = (rgb[..., 0] < rgb[..., 1] + .02) & (rgb[..., 2] > .8 * rgb[..., 1]) & (drop | (lum < .93))       # белок глаза тёплый, радужка зелёная, а веко сероватое
    low = np.arange(len(a)) % (len(a) / 4) > len(a) * .14      # слёзы ниже глаз
    pale = (al > .95) & (lum > .45) & (k < .85) & ((k > .1) | dull) & (lid | drop & low[:, None])
    pale = ndi.binary_opening(pale, disk(2))
    pale = ndi.binary_fill_holes(ndi.binary_closing(pale, disk(3)))
    lab, n = ndi.label(pale)
    pale = (np.bincount(lab.ravel(), minlength=n + 1) > 60)[lab] & pale
    w = ndi.gaussian_filter(ndi.binary_dilation(pale, disk(1)).astype(np.float32), .8)[..., None]
    white = np.clip(1.15 * (rgb[..., 0] - .06), .3, 1)
    b = np.where(drop, white, .27)[..., None]
    ink = np.where(drop[..., None], np.array([.93, .97, 1], np.float32), np.array([.36, .2, .16], np.float32))
    new = a[..., None] * (1 - w) + b * w
    return (col * a[..., None] * (1 - w) + ink * b * w) / np.maximum(new, 1e-3), new[..., 0]


def unmark(rgb, col, a, k, i, T):
    """Глаза, нос и рот манекена просвечивают сквозь краску на лице тёмными пятнами. Если вокруг пятна краска, продолжаем её и на него."""
    col, a = col.copy(), a.copy()
    for x0, y0, x1, y1 in FACE:
        x, y = (spot(T, i, np.array([[x0 - 9., y0 - 9], [x1 + 10, y1 + 10]])) * k).round().astype(int).T
        box = np.s_[y[0]:y[1], x[0]:x[1]]
        c, lum, ok = tone(rgb[box]), rgb[box] @ LUM, a[box] > .95
        if ok.mean() < .15:
            continue
        doll = c > .55
        light = np.median(lum[c > .97 * c.max()]) if doll.any() else 9.
        yy, xx = np.mgrid[-1:1:len(c) * 1j, -1:1:len(c[0]) * 1j]
        usual_c, usual_l = np.median(c[ok]), np.median(lum[ok])
        spots = np.where(doll, lum < .955 * light, (c > .5 * min(usual_c, -.1)) & ((lum < usual_l - .03) | (c > usual_c + .07))) & (np.hypot(xx, yy) < 1)
        spots = ndi.binary_dilation(ndi.binary_opening(spots), disk(2))
        ring = ndi.binary_dilation(spots, disk(3)) & ~spots
        if not spots.any() or (a[box][ring] > .5).mean() < .4:
            continue
        soft = lambda v: ndi.gaussian_filter(v * ~spots, 4) / np.maximum(ndi.gaussian_filter(1. - spots, 4), 1e-3)
        b = soft(a[box])
        fill = np.stack([soft(col[box][..., q] * a[box]) for q in range(3)], -1) / np.maximum(b, .05)[..., None]
        w = ndi.gaussian_filter(spots.astype(np.float32), .8)
        col[box] += (fill - col[box]) * w[..., None]
        a[box] += np.maximum(smooth(b, .3, .7) - a[box], 0) * w
    return col, a


def colours(rgb):
    """Оттенок, насыщенность и яркость."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    top = rgb.max(-1)
    return np.arctan2(1.732 * (g - b), 2 * r - g - b), (top - rgb.min(-1)) / np.maximum(top, .05), rgb @ LUM


def wash(views, paint, en=""):
    """Серое игра красит сама, поэтому делает его ровно серым: без тёплых бликов и цветных отсветов, у всех вещей одной яркости.
    Цветная отделка остаётся: бледная, если она названа в задании, а яркая всегда. views - виды одной вещи [(цвет, прозрачность)].
    Возвращает новые цвета и была ли вещь цветной."""
    if paint not in tuple("*sh") or not views:
        return [v[0] for v in views], False
    told, pale = bool(NAMED.search(en)), bool(PALE.search(en))
    alien = lambda h: np.abs(np.angle(np.exp(1j * (h - 4.31)))) < 1.53       # от голубого до малинового: это отсветы куклы и фона
    rosy = bool(re.search(r"\b(red|pink)\b", en))
    vivid = lambda h, s, d: ((s > (.3 if told else .36)) & (d > .12) | told & (d > .15) & (rosy | (h > .15))) & ~alien(h)
    every = [(*colours(c), c.max(-1) - c.min(-1)) for c, _ in views]
    hue, sat, lum, own = [np.concatenate([q[j][a > .6] for q, (_, a) in zip(every, views)]) for j in range(4)]
    if not len(hue):
        return [v[0] for v in views], False
    bright = (sat > .3) & (own > .12) & ~alien(hue)
    loud = bool(np.median(sat) > .30 or not told and bright.mean() > .2)
    main = np.angle((np.exp(1j * hue) * sat * (bright | (not loud))).sum())
    away = lambda h: np.abs(np.angle(np.exp(1j * (h - main))))
    mine = away(hue) < .3 if loud else sat < .25
    base = float(np.clip(np.median(lum[mine]) if mine.sum() > 50 else .75, .3, .95))
    power = np.clip(np.log(GREY) / np.log(base), .4, 1.6)      # середина становится #C8C8C8, чёрное и белое остаются на местах
    out = []
    for (hue, sat, lum, own), (rgb, a) in zip(every, views):
        grey = np.clip(lum, 0, 1)[..., None] ** power
        trim = np.zeros(a.shape, bool)
        if loud and told:                                      # серую вещь нарисовали цветной: снимаем главный цвет, а отделку, например ленту, оставляем
            trim = ndi.binary_opening((away(hue) > .16) & (sat > .2) & (lum < .82 * base) & (a > .5), disk(1))
            trim = ndi.binary_closing(drop_specks(trim, 60), disk(3)) & (a > .3)
        elif not loud and (told or paint == "*"):              # отделка - это сплошное яркое пятно, а цветные крошки остались от фона и куклы
            seed = vivid(hue, sat, own) & (a > .5)
            lab, n = ndi.label(seed, np.ones((3, 3)))
            seed = (np.bincount(lab[ndi.binary_erosion(seed, disk(1))], minlength=n + 1) >= 5)[lab] & seed
            if seed.any():
                i = near(seed)[1]
                j = np.exp(1j * hue)
                same = (a > .3) & ~alien(hue) & (np.abs(np.angle(j / j[i[0], i[1]])) < .6)
                deep = ndi.gaussian_filter(sat * seed, 2) / np.maximum(ndi.gaussian_filter(seed + 0., 2), 1e-3)
                trim = ndi.binary_dilation(seed, np.ones((3, 3)), 5, mask=seed | same & (sat > np.maximum(.2, .5 * deep[i[0], i[1]])))
                blik = ndi.binary_closing(np.pad(trim | (a < .3), 4, constant_values=True), disk(3))[4:-4, 4:-4]                    # блики на золоте почти белые
                trim |= blik & same & (lum > max(base + .1, .85)) & (near(trim)[0] < 5)
                if pale:                                       # лепестки, яйцо, светлая изнанка ушей
                    trim = ndi.binary_dilation(trim, np.ones((3, 3)), 14, mask=trim | (a > .5) & (lum > base + .13) & (rgb[..., 0] >= rgb[..., 2]))
                trim = ~drop_specks(~trim, 40) & (a > .3)
        if trim.any():
            top = rgb.max(-1, keepdims=True)                   # бледное игра тоже перекрасила бы, поэтому отделка чуть ярче, а край у неё чистый
            kept = np.where((rgb + np.float32([.01, .005, 0])).argmin(-1)[..., None] == np.arange(3), np.minimum(rgb, .77 * top), rgb)
            inner = ndi.distance_transform_edt(np.pad(trim, 1))[1:-1, 1:-1]
            i = near(inner > min(1.5, inner.max() - .1))[1]
            kept = np.where((inner <= 1.5)[..., None], lit(kept, kept[i[0], i[1]], hi=1), kept)
            grey = np.where(trim[..., None], kept, grey)
        out.append(np.clip(np.broadcast_to(grey, rgb.shape), 0, 1).astype(np.float32))
    return out, loud


def soot(rgb):
    """На листе с глазами всё цветное просят рисовать зелёным, поэтому чёрные бусинки и спиральки тоже выходят зелёными. Возвращаем им чёрный."""
    green = np.clip((rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])) / .12, 0, 1)[..., None]
    return rgb + green * ((rgb @ LUM)[..., None] * np.float32([.46, .4, .42]) - rgb)


def crop(rgb, a):
    """Картинка без пустых краёв и сколько срезано слева и сверху."""
    y, x = np.nonzero(a.max(1) > .02)[0], np.nonzero(a.max(0) > .02)[0]
    t, d, l, r = max(0, y[0] - 1), y[-1] + 2, max(0, x[0] - 1), x[-1] + 2
    return np.clip(np.dstack([rgb[t:d, l:r], a[t:d, l:r]]) * 255 + .5, 0, 255).astype(np.uint8), (l, t)


def reskin(rgb, al, k, i, v, T, miss, fur=False):
    """Кожа ложится точно на силуэт эталона: рисунок плавно подтягивается к нему, край берётся у самого эталона. А мех торчит наружу."""
    e, pts, n = shape(v)[:3]
    ok = np.abs(np.nan_to_num(miss, nan=99)) < 6
    y, x = pts[ok].astype(int).T[::-1].clip(0, CELL - 1)
    tug = np.zeros((3, CELL, CELL))
    for c, q in enumerate((n[ok, 0] * miss[ok], n[ok, 1] * miss[ok], 1.)):
        np.add.at(tug[c], (y, x), q)
    tug = ndi.gaussian_filter(tug, (0, 9, 9))
    move = tug[:2] / np.maximum(tug[2], tug[2].max() * .01) * (not fur)
    yy, xx = np.mgrid[0:CELL, 0:CELL] + .5
    q = spot(T, i, np.stack([xx + move[0], yy + move[1]], -1)) * k - .5
    t, l = max(0, int(q[..., 1].min()) - 8), max(0, int(q[..., 0].min()) - 8)
    part = np.s_[t:t + int(CELL * k) + 24, l:l + int(CELL * k) + 24]
    own, at = near(al[part] > .97)[1], [q[..., 1] - t, q[..., 0] - l]
    fill = rgb[part][own[0], own[1]]                           # цвет продолжается за край: там, где эталон чуть шире рисунка
    col = np.stack([ndi.map_coordinates(fill[..., j], at, order=3, mode="nearest") for j in range(3)], -1).clip(0, 1)
    if fur:
        e = np.maximum(e, ndi.map_coordinates(al[part], at, order=1) * (1 - smooth(near(e > .5)[0], 5, 8)))
    return col.astype(np.float32), e


def sheet(pics, under, k, back=(214, 205, 186)):
    """Картинка для страницы /art: вырезанные вещи на спокойном фоне, на бледных куклах. pics - [((клетка, x, y, ширина, высота), картинка)]."""
    im = Image.new("RGBA", (SIDE, SIDE), (*back, 255))
    if under:
        im.alpha_composite(under)
    for (i, x, y, w, h), pic in pics:
        l, t = round(CELL * (i % 4) + x / k), round(CELL * (i // 4) + y / k)
        p = Image.fromarray(pic, "RGBA").convert("RGBa").resize((max(1, round(w / k)), max(1, round(h / k))), Image.BILINEAR).convert("RGBA")
        im.alpha_composite(p, (max(l, 0), max(t, 0)), (max(-l, 0), max(-t, 0)))
    return im.convert("RGB").resize((SIDE // 2, SIDE // 2), Image.BOX)


def ghosts(views):
    """Бледные силуэты кукол под вещами."""
    a = np.zeros((SIDE, SIDE), np.float32)
    for i, v in enumerate(views):
        a[i // 4 * CELL:(i // 4 + 1) * CELL, i % 4 * CELL:(i % 4 + 1) * CELL] = shape(v)[0]
    return Image.fromarray((np.dstack([np.full((SIDE, SIDE, 3), (.76, .72, .64)), a]) * 255).astype(np.uint8), "RGBA")


def bad(*msgs):
    return dict(items={}, msgs=list(msgs), state="bad", look=None)


def piece(col, a, where, i):
    """Вещь из одной клетки вместе с мягким краем: цвет, прозрачность и место на листе."""
    mine = where == i + 1
    if not mine.any():
        return None
    y, x = np.nonzero(mine)
    part = np.s_[max(0, y.min() - 4):y.max() + 5, max(0, x.min() - 4):x.max() + 5]
    b = a[part] * (ndi.binary_dilation(mine[part], np.ones((3, 3)), 2) & (mine[part] | (where[part] == 0)))
    return col[part], b, part


def join(f, b=None, gap=4):
    """Вид спереди и вид сзади рядом в одной картинке. Если спереди вещь не видна совсем, там пустая точка."""
    if f is None:
        f = np.zeros((2, 2, 4), np.uint8), [b[1][0] + b[1][2] / 2, b[1][1] + b[1][3] / 2, 1, 1]
    both = [f, b] if b else [f]
    out, x, rects = np.zeros((max(v[0].shape[0] for v in both), sum(v[0].shape[1] + gap for v in both) - gap, 4), np.uint8), 0, []
    for img, rect in both:
        h, w = img.shape[:2]
        out[:h, x:x + w] = img
        rects.append([x, 0, w, h, *(round(float(v), 2) for v in rect)])
        x += w + gap
    return bleed(out), rects[0], rects[1] if b else None


def hang(slot, t, img):
    """Рамка вещи без манекена относительно точки привязки: серьга висит за крючок, остальное меряем от середины."""
    on = img[..., 3] > 96
    y, x = np.nonzero(on.any(1))[0], np.nonzero(on.any(0))[0]
    h, w = y[-1] + 1 - y[0], x[-1] + 1 - x[0]
    if slot == "earring":
        hook = np.nonzero(on[y[0]:y[0] + max(2, round(h * .05))].any(0))[0]
        u, ax, ay = 16 / h, (hook[0] + hook[-1] + 1) / 2, y[0]
    else:
        u, ax, ay = 17 / w if slot == "wrist" else 118 / h if t in LONG else WIDE[t] / w, x[0] + w / 2, y[0] + h / 2
    return [-ax * u, -ay * u, img.shape[1] * u, img.shape[0] * u]


def fit(path):
    """Читает лист. Чужой размер приводит к 1280 на 1280, а свой не трогает: лишняя пересборка только мылит. Не квадрат - None."""
    px = load(path)
    H, W = px.shape[:2]
    if not .9 < W / H < 1.11:
        return None
    if W != H or not 1100 <= W <= 1500:
        im = Image.fromarray((px * 255 + .5).astype(np.uint8), "RGBA").convert("RGBa").resize((SIDE, SIDE), Image.LANCZOS).convert("RGBA")
        px = np.asarray(im).astype(np.float32) / 255
    return px


def process(s, path):
    """Режет лист. Возвращает dict(items={ключ: (картинка, рамка спереди, рамка сзади)}, msgs, state, look)."""
    px = fit(path)
    if px is None:
        return bad("лист должен быть квадратным")
    H, W = px.shape[:2]
    k, slot, kind, cells = W / SIDE, s["slot"], s["kind"], s["cells"]
    rgb, al, ground = clear(px, kind == "face")
    if ground == "цветной" and (al < .1).mean() < .3:
        return bad("это не лист: рисунки должны стоять на ровном розовом фоне")
    msgs, info = [], [] if ground in ("маджента", "прозрачный") else [f"фон {ground} вместо розового #FF00FF, края могут быть неровными"]
    order = list(dict.fromkeys(c["item"] for c in cells))
    ru = {c["item"]: c["ru"].removesuffix(", со спины") for c in cells}
    who = lambda items: ", ".join(f"вещь {order.index(t) + 1} ({ru[t]})" for t in items)
    nth = lambda cells: ", ".join(f"{i + 1}-м" for i in cells) + " рисунке"
    views = [] if kind == "loose" else ["h"] * 16 if kind == "face" else [c["view"] for c in cells]
    col, a, got, lost = rgb, al, [], set()
    if views:
        doll = al
        if slot == "skin":
            y, x = np.nonzero(tone(rgb) * al > .5)
            left = np.bincount(y * 4 // H * 4 + x * 4 // W, minlength=16) / k ** 2
            if (left > 200).any():
                msgs.append(f"манекен закрашен не весь: голубое осталось на {nth(np.nonzero(left > 200)[0])}")
            lost |= set(np.nonzero(left > 4000)[0].tolist())
            if len(lost) > 8:
                return bad("манекен не закрашен: на этом листе он весь должен быть цвета кожи")
        else:
            told = lambda word: np.array([bool(word.search(PAINT.get((slot, c["item"]), "  ")[1])) for c in cells]).reshape(4, 4)[np.arange(H) * 4 // H][:, np.arange(W) * 4 // W]
            calm = told(LIDS) & (slot == "eyes")
            rgb = sky(rgb, al)
            col, a, doll = peel(rgb, al, slot in FINE, slot == "paint", calm, told(LAMPS))
            wet = told(DROP) & (slot == "eyes")
            if calm.any() or wet.any():
                col, a = veil(rgb, al, col, a, calm, wet)
            if not doll.any():
                return bad("на листе нет голубого манекена: вещи надо рисовать прямо на нём")
            a = tidy(a, al, doll)
            col = purge(col, a, ~calm)
        got, moved, area = settle(al, doll, views, k)
        empty = {i for i in range(16) if area[i] < 600}
        if len(empty) > 8:
            return bad("голубых манекенов на листе почти не видно")
        if empty:
            msgs.append(f"нет манекена на {nth(sorted(empty))}")
        off = {i for i, v in enumerate(views) if i not in lost | empty and astray(al, doll, k, i, v, got[i][0])}
        if len(off) > 8:
            return bad("сетка сбилась: куклы должны стоять 4 на 4, точно как на манекене")
        if off:
            msgs.append(f"кукла стоит не на своём месте на {nth(sorted(off))}")
        lost |= empty | off
        moved = [i for i in moved if i not in lost]
        if slot == "paint" and doll.any():
            for i in set(range(16)) - lost:
                col, a = unmark(rgb, col, a, k, i, got[i][0])
        if moved:
            info.append(f"манекен сдвинут на {nth(moved)}, программа поправила")
    elif usual(tone(rgb), al > .95):
        return bad("на листе голубые манекены, а здесь нужны 16 отдельных предметов без них")
    else:
        col = purge(col, a)
    where, glued = share(a, 5 if kind == "face" else 9, .47 if slot == "ears" else 1)         # у ушей всё, что ниже шеи, - это блик на плече
    if glued:
        msgs.append(f"вещи касаются друг друга на {nth(glued)}")
    items, none, half, loud, pics = {}, [], [], [], []
    for t in order:
        mine = [(i, c["view"]) for i, c in enumerate(cells) if c["item"] == t and i not in lost]
        if slot == "skin":
            cut = [(*reskin(rgb, al, k, i, v, got[i][0], got[i][2], " fur" in PAINT[slot, t][1]), None) for i, v in mine]
        else:
            cut = [piece(col, a, where, i) for i, _ in mine]
        mine, cut = [m for m, q in zip(mine, cut) if q], [q for q in cut if q]
        if kind == "pair" and slot != "skin":
            cut = [hug(*c, doll, al, k, i, v, got[i][0], COVER.get(slot, 0)) for c, (i, v) in zip(cut, mine)]
        paint = PAINT.get((slot, t), ("=", ""))
        if slot == "eyes" and paint[0] == "=" and " black " in paint[1]:
            cut = [(soot(q[0]), *q[1:]) for q in cut]
        new, odd = wash([q[:2] for q in cut], *paint)
        loud += [t] if odd else []
        side = {}
        for (i, v), (_, b, part), q in zip(mine, cut, new):
            img, (l, u) = crop(q, b)
            if not views:
                side[v] = img, hang(slot, t, img)
            else:
                T = got[i][0]
                zoom, (x, y) = (1, (0, 0)) if slot == "skin" else (k * T[2], part) if kind == "pair" else (k * T[2], (MID[c] + (part[1 - c].start / k - CELL * (i % 4, i // 4)[c] - MID[c] - T[c]) / T[2] for c in (0, 1)))
                x, y, w, h = x + l / zoom, y + u / zoom, img.shape[1] / zoom, img.shape[0] / zoom
                side[v] = img, [CLOSE["x"] + x / CLOSE["k"], CLOSE["y"] + y / CLOSE["k"], w / CLOSE["k"], h / CLOSE["k"]] if kind == "face" else [x, y, w, h]      # голова нарисована крупнее, чем на кукле
            pics.append(((i, x, y, w, h) if views else (0, part[1].start + l, part[0].start + u, img.shape[1], img.shape[0]), img))
        gone = any(cells[i]["item"] == t and cells[i]["view"] == "f" for i in lost)
        if "f" not in side and (gone or "b" not in side or slot not in BEHIND):
            none.append(t)
            continue
        half += [t] if kind == "pair" and "b" not in side else []
        items[f"{slot}/{t}"] = join(side.get("f"), side.get("b"))
    if none:
        msgs.append(f"не вырезалось: {who(none)}" if items else "на листе не нашлось ни одной вещи")
    if half:
        (info if slot in (*BEHIND, "neck", "ears") else msgs).append(f"не видно сзади: {who(half)}")
    if loud:
        info.append(f"нарисовано цветным вместо серого, цвет снят: {who(loud)}")
    return dict(items=items, msgs=msgs + info, state="bad" if len(items) * 2 < len(order) else "warn" if msgs else "ok", look=sheet(pics, views and slot != "skin" and ghosts(views), 1 if views else k))


# ------------------------------------------------------------------ гардероб для игры
def mark(n):
    """Подпись листа: от неё зависит, резать ли его заново. Правка обычных листов сюда не попадает."""
    s = BY[n]
    return sign(CODE, *((c["name"], c["view"], PAINT.get((s["slot"], c["item"]))) for c in s["cells"]))


def cut(job):
    """Режет один лист и сохраняет картинки. Работает в отдельном процессе."""
    n, src, out, sig = job
    try:
        r = process(BY[n], src)
    except Exception as e:                                     # битый файл не должен ронять службу
        traceback.print_exc()
        if isinstance(e, OSError) and e.errno is not None:     # файл держит другая программа: без подписи лист попробуем снова
            sig = ""
        r = bad(f"{'файл не открывается' if isinstance(e, (OSError, SyntaxError, EOFError)) else 'лист не получилось нарезать'}: {type(e).__name__}")
    wear = os.path.join(out, "wear")
    os.makedirs(wear, exist_ok=True)
    items = {k: [write(Image.fromarray(img, "RGBA"), k.replace("/", "_"), wear), f, b] for k, (img, f, b) in r["items"].items()}
    save(os.path.join(out, "cells", f"{n:03d}.json"), dict(src=sig, state=r["state"], msgs=r["msgs"], look=r["look"] and write(r["look"], f"look-{n:03d}", out, q=82), items=items))
    return n, r["state"], r["msgs"]


def save(path, obj):
    """Пишет файл целиком или никак: игра не должна увидеть половину."""
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(path + ".tmp", path)


class Rack:
    """Всё, что снято с листов одежды. Собирает из этого wear.json."""

    def __init__(self, out):
        self.out, self.got = out, {}
        for n in BY:
            self.take(n)

    def take(self, n):
        """Читает нарезанное. Если какой-то картинки уже нет, лист придётся резать заново."""
        try:
            with open(os.path.join(self.out, "cells", f"{n:03d}.json"), encoding="utf-8") as f:
                m = json.load(f)
            if all(os.path.exists(os.path.join(self.out, "wear", v[0])) for v in m["items"].values()):
                self.got[n] = m
        except (OSError, ValueError, KeyError):
            pass

    def build(self):
        """Описание для игры и уборка: картинки, которых в нём больше нет, живут ещё неделю."""
        items = {k: v for n in sorted(self.got) for k, v in self.got[n]["items"].items()}
        save(os.path.join(self.out, "wear.json"), dict(v=sign(json.dumps(items)), cell=CELL, items=items))
        wear, live = os.path.join(self.out, "wear"), {v[0] for v in items.values()}
        for fn in os.listdir(wear) if os.path.isdir(wear) else ():
            p = os.path.join(wear, fn)
            if fn in live:
                os.utime(p)
            elif time.time() - os.path.getmtime(p) > 7 * 86400:
                os.remove(p)


if __name__ == "__main__":
    res = process(BY[int(re.search(r"(\d+)\D*$", os.path.basename(sys.argv[1]))[1])], sys.argv[1])
    print(res["state"], *res["msgs"], sep="\n")
    os.makedirs(sys.argv[2], exist_ok=True)
    for name, (pic, *_) in res["items"].items():
        Image.fromarray(pic, "RGBA").save(os.path.join(sys.argv[2], name.replace("/", "_") + ".png"))
    if res["look"]:
        res["look"].save(os.path.join(sys.argv[2], "look.png"))

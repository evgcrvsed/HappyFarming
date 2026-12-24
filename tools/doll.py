"""Делает манекен, на который ChatGPT надевает вещи, и чертёж куклы для игры.

Запуск из корня проекта:  python tools/doll.py
Получаются: art/sheets/mannequin.png, art/sheets/head.png, art/doll/*.png и shared/doll.json.

Манекен слеплен из шаров и капсул в трёх измерениях, поэтому игра точно знает, где у него плечи, локти и колени,
а вид спереди и вид сзади совпадают. Числа в пикселях клетки 320 на 320. Оси: x к левой руке куклы, y вверх, z вперёд.
"""
import json
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
CELL, SHEET = 320, 1280
FOOT = (160, 300)                      # куда в клетке приходится точка между стопами
PITCH = np.radians(12)
VIEW = dict(f=(np.radians(-35), np.radians(-20)), b=(np.radians(-145), np.radians(-150)))        # поворот тела и головы
HEAD_K = 2.2                           # во сколько раз голова на листах лица крупнее, чем на листах одежды

J = dict(pelvis=(0, 88, 0), chest=(0, 119, 0), neck=(0, 141, 0), head=(0, 190, 2))
for s, k in (("l", 1), ("r", -1)):     # l - левая сторона куклы, она всегда ближе к зрителю
    J |= {f"shoulder_{s}": (k * 22, 129, 0), f"elbow_{s}": (k * 45, 110, 1), f"wrist_{s}": (k * 66, 93, 3), f"hand_{s}": (k * 76, 85, 4),
          f"hip_{s}": (k * 17, 80, 0), f"knee_{s}": (k * 27, 48, 2), f"ankle_{s}": (k * 34, 16, 0), f"toe_{s}": (k * 39, 8, 24)}
J = {k: np.array(v, float) for k, v in J.items()}
NECK = J["neck"]


def capsule(p, a, b, ra, rb):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)


def ball(p, c, r):
    r = np.array(r, float)
    q = (p - c) / r
    k0 = np.linalg.norm(q, axis=1)
    return k0 * (k0 - 1) / np.maximum(np.linalg.norm(q / r, axis=1), 1e-6)


def melt(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def head_sdf(p):
    d = ball(p, J["head"], (45, 45, 44))
    return melt(d, ball(p, J["head"] + (0, -16, 5), (42, 29, 37)), 8)                      # щёки


def body_sdf(p, only=None):
    v = lambda *a: np.array(a, float)
    d = ball(p, v(0, 117, 0), (26, 22, 18))
    d = melt(d, ball(p, v(0, 99, 2), (27, 22, 21)), 9)
    d = melt(d, ball(p, v(0, 85, 0), (28, 16, 20)), 8)
    d = melt(d, capsule(p, v(0, 134, 0), v(0, 152, 1), 9, 9), 6)
    for s in "lr":
        k = 1 if s == "l" else -1
        arm = capsule(p, J[f"shoulder_{s}"], J[f"elbow_{s}"], 12, 11)
        arm = np.minimum(arm, capsule(p, J[f"elbow_{s}"], J[f"wrist_{s}"], 11, 9.5))
        arm = melt(arm, ball(p, J[f"hand_{s}"], (12.5, 12, 10.5)), 5)
        arm = melt(arm, capsule(p, J[f"wrist_{s}"] + (0, 2, 6), J[f"hand_{s}"] + (-k * 2, 3, 13), 4.4, 4), 3)     # большой палец
        d = melt(d, arm, 7)
        leg = capsule(p, J[f"hip_{s}"], J[f"knee_{s}"], 15, 13)
        leg = np.minimum(leg, capsule(p, J[f"knee_{s}"], J[f"ankle_{s}"], 13, 11))
        foot = ball(p, J[f"ankle_{s}"] + (k * 3, -6, 10), (12.5, 10.5, 21))
        d = melt(d, melt(leg, np.maximum(foot, -p[:, 1]), 5), 5)
    return d


def turn(p, a, back=False):
    """Поворот вокруг вертикальной оси на угол a (или обратно)."""
    c, s = np.cos(a), np.sin(-a if back else a)
    q = p.copy()
    q[:, 0], q[:, 2] = p[:, 0] * c + p[:, 2] * s, -p[:, 0] * s + p[:, 2] * c
    return q


def tilt(p, back=False):
    c, s = np.cos(PITCH), np.sin(-PITCH if back else PITCH)
    q = p.copy()
    q[:, 1], q[:, 2] = p[:, 1] * c - p[:, 2] * s, p[:, 1] * s + p[:, 2] * c
    return q


def flat(p, view, head=False):
    """Точка куклы -> клетка: x вправо, y вниз, и глубина (больше - ближе к зрителю)."""
    q = tilt(turn(np.atleast_2d(np.array(p, float)), VIEW[view][1 if head else 0]))
    return FOOT[0] + q[:, 0], FOOT[1] - q[:, 1], q[:, 2]


def render(view, w, h, ox, oy, k=1.0, body=True, ss=3):
    """Картинка w на h пикселей: точка клетки (ox, oy) в левом верхнем углу, масштаб k. Отдаёт RGBA и глубину."""
    yy, xx = np.mgrid[0:h * ss, 0:w * ss]
    sx, sy = (xx.ravel() + .5) / ss / k + ox - FOOT[0], FOOT[1] - ((yy.ravel() + .5) / ss / k + oy)
    ba, ha = VIEW[view]

    def sdf(p, which=False):                       # p в осях экрана
        q = tilt(p, True)
        a = head_sdf(turn(q, ha, True))
        if not body:
            c = capsule(q, np.array((0, 128., 0)), np.array((0, 152., 1)), 9, 9)
            return melt(a, c, 4)
        return melt(a, body_sdf(turn(q, ba, True)), 4)

    z = np.full(sx.shape, 90.0)
    alive = np.ones(sx.shape, bool)
    for _ in range(70):
        i = np.nonzero(alive)[0]
        if not len(i):
            break
        d = sdf(np.stack([sx[i], sy[i], z[i]], 1))
        z[i] -= d * .9
        alive[i[(d < .02) | (z[i] < -110)]] = False
    hit = z > -109
    p = np.stack([sx, sy, z], 1)[hit]
    e = .35
    n = np.stack([sdf(p + v) - sdf(p - v) for v in np.eye(3) * e], 1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    light = np.array((-.5, .72, .55))
    light /= np.linalg.norm(light)
    lam = np.clip(n @ light * .5 + .5, 0, 1)
    v = .66 + .34 * lam ** 1.2
    v *= .93 + .07 * np.clip(n[:, 2], 0, 1)
    full = np.zeros(sx.shape)
    full[hit] = v
    if view == "f":                                # еле заметные метки: куда смотрит лицо
        q = turn(tilt(p, True), ha, True) - J["head"]
        r = np.linalg.norm(q, axis=1)
        az, el = np.degrees(np.arctan2(q[:, 0], q[:, 2])), np.degrees(np.arcsin(np.clip(q[:, 1] / np.maximum(r, 1), -1, 1)))
        on = q[:, 1] > -48
        dark = np.zeros(len(p))
        for a in (-24, 24):
            dark = np.maximum(dark, np.clip(1.6 - np.hypot((az - a) / 7.5, (el + 5) / 10.5) * 1.6, 0, 1))
        dark = np.maximum(dark, np.clip(1.4 - np.hypot(az / 3.4, (el + 17) / 2.6) * 1.4, 0, 1))
        dark = np.maximum(dark, np.clip(2.2 - np.hypot(az / 13, (el + 30 - (az / 13) ** 2 * 3) / 2.2) * 2.2, 0, 1))
        full[hit] = v * (1 - .16 * dark * on * (r > 30))
    im = full.reshape(h, ss, w, ss)
    al = hit.reshape(h, ss, w, ss)
    a = al.mean((1, 3))
    val = im.sum((1, 3)) / np.maximum(al.sum((1, 3)), 1)
    zz = np.where(al, z.reshape(h, ss, w, ss), -999).max((1, 3))
    return val, a, zz


def colour(val, a):
    """Голубой манекен на ровном розовом фоне."""
    c = np.stack([np.zeros_like(val), val, val], -1)
    m = np.array((1.0, 0, 1.0))
    return c * a[..., None] + m * (1 - a[..., None])


def main():
    os.makedirs(os.path.join(HERE, "..", "art", "doll"), exist_ok=True)
    out = lambda *p: os.path.join(ROOT, *p)
    save = lambda rgb, p: Image.fromarray(np.uint8(np.clip(rgb, 0, 1) * 255 + .5)).save(p, optimize=True)
    big = np.zeros((SHEET, SHEET, 3))
    for v, rows in (("f", (0, 2)), ("b", (1, 3))):
        val, a, z = render(v, CELL, CELL, 0, 0)
        Image.fromarray(np.uint8(np.stack([val * 255, a * 255], -1) + .5), "LA").save(out("web", "art", "doll", f"{v}.png"), optimize=True)
        for r in rows:
            for c in range(4):
                big[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = colour(val, a)
    save(big, out("art", "sheets", "mannequin.png"))
    hx, hy, _ = flat(J["head"], "f", True)
    ox, oy = hx[0] - CELL / 2 / HEAD_K, hy[0] - (CELL / 2 - 6) / HEAD_K
    val, a, _ = render("f", CELL, CELL, ox, oy, HEAD_K, body=False)
    Image.fromarray(np.uint8(np.stack([val * 255, a * 255], -1) + .5), "LA").save(out("web", "art", "doll", "h.png"), optimize=True)
    save(np.tile(colour(val, a), (4, 4, 1)), out("art", "sheets", "head.png"))

    on = lambda az, el, r=45: J["head"] + r * np.array((np.sin(np.radians(az)) * np.cos(np.radians(el)), np.sin(np.radians(el)), np.cos(np.radians(az)) * np.cos(np.radians(el))))
    spots = dict(eye_r=on(-24, -5), eye_l=on(24, -5), nose=on(0, -19, 47), mouth=on(0, -30), ear_l=on(97, -9, 44), ear_r=on(-97, -9, 44), crown=J["head"] + (0, 45, 0), chin=on(0, -62))
    r1 = lambda a: [round(float(x), 2) for x in a]
    plan = dict(cell=CELL, foot=FOOT, pitch=12, view={v: [round(float(np.degrees(x)), 1) for x in a] for v, a in VIEW.items()},
                close=dict(k=HEAD_K, x=round(float(ox), 2), y=round(float(oy), 2)), joints={k: r1(p) for k, p in J.items()}, spots={k: r1(p) for k, p in spots.items()})
    with open(out("web", "shared", "doll.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(plan, ensure_ascii=False, separators=(",", ":")).replace('},"', '},\n"').replace('],"', '], "') + "\n")
    print("манекен готов")


if __name__ == "__main__":
    main()

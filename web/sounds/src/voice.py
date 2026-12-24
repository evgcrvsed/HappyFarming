"""Голоса зверей и птиц для рецептов (слой "type": "voice").

В genny есть только мычание, кряканье и рычание, остальные голоса собираются здесь.
Способ простой: складываем обертоны голоса (высота меняется по кривой), усиливаем те,
что попали в "форманты" (резонансы рта и носа), и добавляем шум дыхания.

Кривая - это число или список точек [[секунда, значение], ...].

Поля слоя:
  dur       длина одного крика, с
  pitch     высота голоса, Гц (кривая)
  amp       громкость 0..1 (кривая)
  formants  [[частота, ширина, сила], ...], частота и сила могут быть кривыми, ширина - число
  tilt      насколько глуше верхние обертоны: 0.5 резко, 1 обычно, 2 мягко
  harm      сколько обертонов брать (2-3 = почти свист)
  top       выше этой частоты голос плавно гаснет, Гц
  noise     шум дыхания 0..1 (кривая)
  ntop      выше этой частоты гаснет шум, Гц
  nform     свои форманты для шума (если не заданы, берутся formants, но шире)
  hoarse    0..1: шум идёт толчками вместе с голосом (хрипотца), а не ровным шипением
  rough     0..1: дрожь высоты и громкости, живой неровный голос
  sub       0..1: примесь "половинной" высоты, хрип
  wob       дрожание: {"rate": Гц, "fm": доля высоты, "am": 0..1, "phase": 0..1,
            "sharp": 1 плавно .. 6 резкими толчками, "jit": неровность 0..1}
  flutter   второе дрожание с теми же полями (например, губы у фырканья)
  drive     лёгкая перегрузка: 0 нет, 2-3 рык
  calls     повторы крика: [[секунда, высота x, длина x, громкость x], ...]
  seed      номер варианта случайностей
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.signal import lfilter

SR = 44100
STEP = 64            # как часто пересчитывать форманты, отсчётов


def curve(v, t, log=False):
    """Число или точки -> значения в моменты t (плавно, без выбросов)."""
    if np.isscalar(v):
        return np.full(len(t), float(v))
    x = np.array([p[0] for p in v], float)
    y = np.array([p[1] for p in v], float)
    if log:
        y = np.log(np.maximum(y, 1e-3))
    if len(x) == 1:
        out = np.full(len(t), y[0])
    else:
        out = PchipInterpolator(x, y, extrapolate=False)(np.clip(t, x[0], x[-1]))
    return np.exp(out) if log else out


def slow(n, hz, rng):
    """Плавная случайная кривая со средним размахом 1."""
    a = np.exp(-2 * np.pi * hz / SR)
    pad = int(SR / hz)
    x = rng.standard_normal(n + pad)
    for _ in range(2):
        x = lfilter([1 - a], [1, -a], x)
    x = x[pad:]
    return x / (np.std(x) + 1e-12)


def shape(f, forms, t):
    """Усиление формантами. f - частоты [обертон, время] или [частота, 1]."""
    g = np.zeros(np.broadcast_shapes(f.shape, (1, len(t))))
    for item in forms:
        fc, bw, amp = (list(item) + [1.0])[:3]
        fc, bw, amp = curve(fc, t, True), curve(bw, t), curve(amp, t)
        g = g + amp / np.sqrt(1 + ((f * f - fc * fc) / (np.maximum(f, 1) * bw)) ** 2)
    return g


def wobble(w, t, rng):
    """Дрожание: (отклонение -1..1, глубина высоты, множитель громкости)."""
    if not w:
        return np.zeros(len(t)), 0.0, 1.0
    rate = curve(w.get("rate", 7), t)
    if w.get("jit"):
        rate = rate * (1 + 0.25 * w["jit"] * slow(len(t), 6, rng))
    ph = np.cumsum(rate) / SR + w.get("phase", 0)
    s = np.sin(2 * np.pi * ph)
    k = w.get("sharp", 1)
    pulse = (0.5 + 0.5 * s) ** k                 # чем больше k, тем короче толчок
    am = np.clip(curve(w.get("am", 0), t), 0, 1)
    return s, curve(w.get("fm", 0), t), 1 - am + am * pulse


def one(v, rng):
    dur = float(v["dur"])
    n = int(dur * SR)
    t = np.arange(n) / SR
    tc = t[::STEP]
    rough = v.get("rough", 0.15)
    f0 = curve(v.get("pitch", 200), t, True)
    s1, fm1, am1 = wobble(v.get("wob"), t, rng)
    s2, fm2, am2 = wobble(v.get("flutter"), t, rng)
    f0 = f0 * (1 + fm1 * s1) * (1 + fm2 * s2)
    f0 = f0 * (1 + rough * (0.022 * slow(n, 30, rng) + 0.012 * slow(n, 5, rng)))
    phase = 2 * np.pi * np.cumsum(f0) / SR
    amp = curve(v.get("amp", 1), t) * am1 * am2
    forms = v.get("formants") or [[1000, 4000, 1]]
    tilt, top = float(v.get("tilt", 1.0)), curve(v.get("top", 6000), tc)

    # обертоны
    fc = f0[::STEP]
    count = int(min(v.get("harm", 140), max(1, 11000 // max(40, fc.min()))))
    k = np.arange(1, count + 1)[:, None]
    fr = k * fc[None, :]
    def gains(freq, num):
        g = num ** -tilt * shape(freq, forms, tc)
        return g / (1 + (freq / top) ** 6) * (freq < 15000)
    G = gains(fr, k.astype(float))
    y = np.zeros(n)
    for i in range(count):
        if G[i].max() > 1e-4:
            y += np.interp(t, tc, G[i]) * np.sin((i + 1) * phase)
    sub = v.get("sub", 0)
    if sub:
        kh = k - 0.5
        S = gains(kh * fc[None, :], np.maximum(kh, 1.0))
        z = np.zeros(n)
        for i in range(count):
            if S[i].max() > 1e-4:
                z += np.interp(t, tc, S[i]) * np.sin((i + 0.5) * phase + 0.7 * i)
        y += z * curve(sub, t)
    if rough:
        y *= np.clip(1 + rough * (0.28 * slow(n, 60, rng) + 0.12 * slow(n, 9, rng)), 0.1, 2.2)
    y /= np.sqrt(np.mean(y ** 2)) + 1e-12

    # шум дыхания: белый шум красим формантами по кускам
    nz = v.get("noise", 0)
    if nz:
        size, hop = 1024, 256
        w = np.hanning(size + 1)[:-1]
        src = rng.standard_normal(n + 2 * size)
        out = np.zeros(n + 3 * size)
        starts = np.arange(0, n + size, hop)
        tm = np.clip((starts - size / 2) / SR, 0, dur)
        fq = np.fft.rfftfreq(size, 1 / SR)[:, None]
        nf = v.get("nform") or [[f[0], f[1] * 2, (list(f) + [1.0])[2]] for f in forms]
        H = shape(fq, nf, tm) / (1 + (fq / v.get("ntop", 6000)) ** 6)
        for j, s0 in enumerate(starts):
            out[s0:s0 + size] += np.fft.irfft(np.fft.rfft(src[s0:s0 + size] * w) * H[:, j], size) * w
        z = out[size // 2 + size // 2:][:n]
        z = z / (np.sqrt(np.mean(z ** 2)) + 1e-12)
        h = v.get("hoarse", 0.5)
        if h:
            z = z * (1 - h + h * 2.2 * (0.5 + 0.5 * np.cos(phase)) ** 3)
        y = y * (1 - np.clip(curve(nz, t), 0, 1)) + z * curve(nz, t)
    y = y * amp
    if v.get("drive"):
        d = v["drive"]
        y = np.tanh(d * y / (np.max(np.abs(y)) + 1e-12)) / np.tanh(d)
    return y / (np.max(np.abs(y)) + 1e-12)


def render(v):
    """Весь слой: один крик или серия (calls). Возвращает моно-массив."""
    rng = np.random.default_rng(1000 + int(v.get("seed", 0)))
    calls = v.get("calls") or [[0, 1, 1, 1]]
    parts = []
    for at, p, d, g in calls:
        c = dict(v)
        def scale(q):
            return q if np.isscalar(q) else [[x[0] * d, x[1]] for x in q]
        c["dur"] = v["dur"] * d
        for key in ("pitch", "amp", "noise", "sub", "top"):
            if key in v and not np.isscalar(v[key]):
                c[key] = scale(v[key])
        for key in ("formants", "nform"):
            if key in v:
                c[key] = [[scale(q) for q in f] for f in v[key]]
        for key in ("wob", "flutter"):
            if key in v:
                c[key] = {a: scale(b) for a, b in v[key].items()}
        pt = c.get("pitch", 200)
        c["pitch"] = pt * p if np.isscalar(pt) else [[x[0], x[1] * p] for x in pt]
        parts.append((int(at * SR), one(c, rng) * g))
    y = np.zeros(max(s + len(x) for s, x in parts) + 1)
    for s, x in parts:
        y[s:s + len(x)] += x
    return y

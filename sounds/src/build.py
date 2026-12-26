"""Сборка всех звуков и музыки игры.

  python build.py --genny <папка genny>                 собрать всё
  python build.py --genny <папка genny> --only step,hen только эти звуки (хватит части имени)
  python build.py --check                               ничего не собирать, только проверить mp3

Нужны Python с numpy и scipy и программа ffmpeg. Сам genny в проект не кладём: у него нет лицензии,
берём только готовые звуки. Проверенная версия: https://github.com/ogomez92/genny,
коммит c611aa6198664459aa88c310592d2f81db1b7291.

Рецепты лежат в recipes/*.json, один файл на группу. У звука есть:
  id, title, vol, loop   попадают в list.json
  loud      нужная громкость, LUFS: у коротких звуков самые громкие 0,4 с, у фона и музыки средняя
  fade      затухание в конце, с
  base      общий рецепт для всех вариантов (необязательно)
  words     куски текста, которые можно вставлять в рецепт как {имя} (удобно для нот)
  variants  варианты. Если есть base, то вариант - это значения для мест вида "$имя"
Сам рецепт - обычная запись genny (слои, эффекты) и ещё один свой вид слоя "voice", см. voice.py.
Музыка записана нотами в поле "song", см. music.py.
"""
import argparse
import copy
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.signal import lfilter, resample_poly

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
SR = 44100
GROUPS = ("farmer", "animals", "nature", "ui", "snake", "ambience", "music")
PEAK = -1.5          # выше этого пика (дБ) не поднимаемся: mp3 ещё немного добавит


# ---------- рецепты
def recipes():
    for name in GROUPS:
        path = HERE / "recipes" / f"{name}.json"
        if path.exists():
            data = json.loads(path.read_text(encoding="utf-8"))
            for s in data["sounds"]:
                yield {"group": name, **data.get("defaults", {}), **s}


def fill(x, values, words):
    """Подставляет "$имя" (значение целиком) и {имя} (кусок текста)."""
    if isinstance(x, dict):
        return {k: fill(v, values, words) for k, v in x.items() if not k.startswith("//")}
    if isinstance(x, list):
        return [fill(v, values, words) for v in x]
    if isinstance(x, str):
        if x.startswith("$"):
            return copy.deepcopy(values[x[1:]])
        while "{" in x:
            x = re.sub(r"\{(\w+)\}", lambda m: words[m.group(1)], x)
    return x


def specs(sound):
    words = sound.get("words", {})
    for v in sound["variants"]:
        yield fill(sound["base"], v, words) if "base" in sound else fill(v, {}, words)


# ---------- звук
def make(spec, genny, tmp):
    """Рецепт -> массив. Слои voice считаем сами и отдаём genny готовыми файлами."""
    import music
    import voice
    if "song" in spec:
        spec = music.song(spec["song"])

    def walk(layer):
        if layer.get("type") == "voice":
            path = tmp / f"v{len(list(tmp.iterdir()))}.wav"
            keep = {k: layer[k] for k in ("at", "gain", "fx", "repeat", "every") if k in layer}
            genny.core.write_wav(path, voice.render(layer) * 0.9, SR, 24)
            return {"type": "file", "path": str(path), **keep}
        if "layers" in layer:
            layer["layers"] = [walk(x) for x in layer["layers"]]
        return layer
    spec = walk(dict(spec))
    spec.setdefault("max_loudness", None)
    y, _ = genny.spec.render_spec(spec, SR)
    return y


def k_filter(x):
    """Поправка на слух из BS.1770 (по ней меряют LUFS)."""
    def biquad(x, f, q, vh=None):
        k = math.tan(math.pi * f / SR)
        a0 = 1 + k / q + k * k
        a = [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]
        if vh is None:
            return lfilter([1, -2, 1], a, x, axis=0)
        vb = vh ** 0.4996667741545416
        return lfilter([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0], a, x, axis=0)
    x = biquad(x, 1681.974450955533, 0.7071752369554196, 10 ** (3.999843853973347 / 20))
    return biquad(x, 38.13547087602444, 0.5003270373238773)


def loudness(x, mean=False):
    """LUFS. mean=False: самые громкие 0,4 с; mean=True: средняя громкость с порогами."""
    x = x if x.ndim == 2 else x[:, None]
    n = int(0.4 * SR)
    pad = np.zeros((n, x.shape[1]))
    p = (k_filter(np.concatenate([pad, x, pad])) ** 2).sum(axis=1)
    c = np.concatenate([[0], np.cumsum(p)])
    if not mean:
        return -0.691 + 10 * math.log10((c[n:] - c[:-n]).max() / n + 1e-12)
    s = np.arange(n, len(p) - 2 * n, n // 4)
    z = (c[s + n] - c[s]) / n
    db = -0.691 + 10 * np.log10(z + 1e-12)
    z, db = z[db > -70], db[db > -70]
    gate = -0.691 + 10 * math.log10(z.mean()) - 10
    return -0.691 + 10 * math.log10(z[db > gate].mean())


def true_peak(x):
    return 20 * math.log10(np.abs(resample_poly(x, 4, 1, axis=0)).max() + 1e-9)


def soften(x, ceiling):
    """Мягко прижимает редкие пики выше потолка (дБ), остальное не трогает."""
    c = 10 ** (ceiling / 20)
    a = np.abs(x) if x.ndim == 1 else np.abs(x).max(axis=1)
    need = np.minimum(1, c / np.maximum(a, 1e-9))
    w = int(0.003 * SR)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = uniform_filter1d(minimum_filter1d(need, 2 * w + 1), 2 * w + 1)
    return x * (g if x.ndim == 1 else g[:, None])


def finish(y, sound):
    """Моно или стерео, обрезка тишины, затухание, нужная громкость."""
    wide = sound["group"] in ("ambience", "music")
    loop = sound.get("loop", False)
    if wide:
        y = y if y.ndim == 2 else np.stack([y, y], axis=1)
    else:
        y = y if y.ndim == 1 else y.mean(axis=1)
    if not loop:
        a = np.abs(y) if y.ndim == 1 else np.abs(y).max(axis=1)
        top = a.max()
        lead = np.nonzero(a > top * 10 ** (-sound.get("lead", 40) / 20))[0][0]
        last = np.nonzero(a > top * 10 ** (-50 / 20))[0][-1]
        y = y[max(0, lead - int(0.001 * SR)):last + 1].copy()
        for n, end in ((int(0.001 * SR), False), (min(int(sound.get("fade", 0.03) * SR), len(y) // 2), True)):
            ramp = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))
            ramp = ramp if y.ndim == 1 else ramp[:, None]
            if end:
                y[-n:] *= ramp[::-1]
            else:
                y[:n] *= ramp
    for _ in range(4):
        y = y * 10 ** ((sound["loud"] - loudness(y, wide)) / 20)
        if true_peak(y) <= PEAK:
            break
        y = soften(y, PEAK - 0.3)
    return y


def encode(y, path, loud, genny, tmp):
    """Пишет mp3. Кодировщик делает звук чуть тише, поэтому второй раз пишем с поправкой."""
    wide = y.ndim == 2
    wav = tmp / "out.wav"
    for again in (True, False):
        genny.core.write_wav(wav, y, SR, 24)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "128k" if wide else "96k",
                        "-ac", "2" if wide else "1", "-ar", str(SR), "-map_metadata", "-1", "-id3v2_version", "0", str(path)], check=True)
        if again:
            y = y * 10 ** (min(1, loud - loudness(decode(path, wide), wide)) / 20)


def decode(path, wide):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, "<f4").astype(float)
    return x.reshape(-1, 2) if wide else x


# ---------- запуск
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--genny", help="папка с genny")
    ap.add_argument("--only", default="", help="части имён через запятую")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    want = [w for w in a.only.split(",") if w]
    genny = None
    if not a.check:
        if not a.genny:
            ap.error("укажи --genny <папка genny>")
        sys.path[:0] = [str(HERE), a.genny]
        import genny
        import genny.spec
    listing = []
    for s in recipes():
        wide = s["group"] in ("ambience", "music")
        files = [f"{s['id']}_{i + 1}.mp3" for i in range(len(s["variants"]))]
        listing.append({"id": s["id"], "title": s["title"], "group": s["group"], "files": files,
                        "loop": bool(s.get("loop", False)), "vol": s["vol"]})
        if want and not any(w in s["id"] + "_" for w in want):
            continue
        for name, spec in zip(files, specs(s)):
            if not a.check:
                tmp = Path(tempfile.mkdtemp(prefix="farm_"))
                try:
                    encode(finish(make(spec, genny, tmp), s), OUT / name, s["loud"], genny, tmp)
                finally:
                    shutil.rmtree(tmp, ignore_errors=True)
            y = decode(OUT / name, wide)
            tp = true_peak(y)
            print(f"{name:22} {len(y) / SR:6.2f} с  {loudness(y, wide):6.1f} LUFS  пик {tp:5.1f} дБ" + ("  СЛИШКОМ ГРОМКИЙ ПИК" if tp > -1 else ""))
    if not a.check:
        rows = ",\n".join(json.dumps(x, ensure_ascii=False) for x in listing)
        (OUT / "list.json").write_text(f"[\n{rows}\n]\n", encoding="utf-8")


if __name__ == "__main__":
    main()

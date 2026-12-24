"""Переводит короткую запись мелодии ("song" в recipes/music.json) в слои genny.

Поля песни:
  bpm, bar      темп и число долей в такте
  swing         0 ровно, 0.08 лёгкая раскачка (вторая восьмая чуть позже)
  form          порядок частей, например "I A A2 B A3"
  chords        аккорды по тактам для каждой части; "Am7,D7" - два аккорда в одном такте
  shapes        какие ноты берёт инструмент в аккорде: {"guitar": {"G": "G3 B3 D4 G4"}, "bass": {...}}
  patterns      короткие рисунки, которые повторяются, пока не кончится часть
  level         громкость частей, 1 = обычная
  tracks        инструменты
Дорожка: inst или drum, gain, pan (-1 слева .. 1 справа), step (длина ноты без указания),
  long (во сколько раз дольше звучит нота; "ring" - струна звенит, пока её не тронут снова
  или не сменится аккорд), strum (задержка между струнами), params, fx, human (неточность руки, с),
  from (откуда брать ноты аккорда: guitar, bass...), play: {часть: ноты}.
Ноты: "B4:1" нота на одну долю, "[C4,E4]:2" вместе, "-:1" пауза, "0" "12" "210" - номера нот
  аккорда (несколько цифр = удар по струнам в этом порядке), "!" сильнее, "?" тише,
  "@0.5" сила, "*имя" рисунок из patterns, "*имя*3" три раза. "|" просто для красоты.
Ударные: "x" удар, "X" сильный, "o" тихий, "." пауза.
"""
import re

import numpy as np


def length(chords, bar):
    return len(chords.split()) * bar


def chord_at(chords, bar, t):
    """Аккорд в долю t и доля, на которой он начался."""
    bars = chords.split()
    i = min(int(t // bar), len(bars) - 1)
    names = bars[i].split(",")
    w = bar / len(names)
    k = min(int((t - i * bar) / w + 1e-6), len(names) - 1)
    start = i * bar + k * w
    # тот же аккорд уже звучал перед этим местом?
    fresh = k > 0 or i == 0 or bars[i - 1].split(",")[-1] != names[k]
    return names[k], start, fresh


def chord_end(chords, bar, t):
    """Доля, на которой аккорд сменится."""
    total, name = length(chords, bar), chord_at(chords, bar, t)[0]
    step = bar / 4
    x = (int(t / step + 1e-6) + 1) * step
    while x < total - 1e-6 and chord_at(chords, bar, x)[0] == name:
        x += step
    return min(x, total)


def tokens(text, patterns):
    out = []
    for tok in text.split():
        if tok == "|":
            continue
        if tok.startswith("*"):
            name, _, times = tok[1:].partition("*")
            out += tokens(patterns[name], patterns) * int(times or 1)
        else:
            out.append(tok)
    return out


def notes(text, song, part, track):
    """Ноты одной части: [(доля, длина, [ноты], сила)]."""
    ring = track.get("long") == "ring"
    bar, chords = song["bar"], song["chords"][part]
    total = length(chords, bar)
    toks = tokens(text, song.get("patterns", {}))
    out, t, i = [], 0.0, 0
    repeats = text.lstrip().startswith("*") or len(toks) == 1       # рисунок играем, пока не кончится часть
    while t < total - 1e-6:
        if i == len(toks):
            if not repeats:
                raise ValueError(f"{track.get('name')}: часть {part} короче, чем нужно: {t} из {total} долей")
            i = 0
        tok = toks[i]
        i += 1
        vel = 1.0
        if "@" in tok:
            tok, v = tok.split("@")
            vel = float(v)
        m = re.match(r"(.*?)([!?]?)(?::([\d.]+))?$", tok)
        what, mark, dur = m.group(1), m.group(2), float(m.group(3) or track.get("step", 0.5))
        vel *= {"!": 1.25, "?": 0.65, "": 1.0}[mark]
        if what != "-":
            strings, stop = "", 0
            if what.isdigit():
                strings, stop = what, chord_end(chords, bar, t)
                name, start, fresh = chord_at(chords, bar, t)
                shape = song["shapes"][track["from"]][name].split()
                if track["from"] == "bass" and what == "1" and fresh and abs(t - start) < 1e-6:
                    what = "0"                      # на смене аккорда бас всегда берёт основную ноту
                pitch = [shape[min(int(c), len(shape) - 1)] for c in what]
            else:
                pitch = what.strip("[]").split(",")
                vel *= 1.08 if t % bar < 1e-6 else 0.92 if t % 1 > 1e-6 else 1      # сильная доля чуть заметнее
            out.append([t, dur, pitch, vel, strings, stop])
        t += dur
    if t > total + 1e-6 and not repeats:
        raise ValueError(f"{track.get('name')}: часть {part} длиннее, чем нужно: {t} из {total} долей")
    if ring:
        for i, a in enumerate(out):
            again = [b[0] for b in out[i + 1:] if set(a[4]) & set(b[4])]
            a[1] = max(0.25, min(again[:1] + [a[5]]) - a[0])
    return [a[:4] for a in out]


def song(s):
    """Песня -> рецепт genny, который повторяется по кругу без шва."""
    beat, swing = 60.0 / s["bpm"], s.get("swing", 0)

    def sec(t):
        whole, f = divmod(t + 1e-9, 1)
        if swing:
            f = f * (0.5 + swing) / 0.5 if f < 0.5 else 0.5 + swing + (f - 0.5) * (0.5 - swing) / 0.5
        return (whole + f) * beat

    form = s["form"].split()
    begins = np.cumsum([0] + [length(s["chords"][p], s["bar"]) for p in form])
    layers = []
    for num, tr in enumerate(s["tracks"]):
        rng = np.random.default_rng(100 + num)
        hand = tr.get("human", 0.006)
        items = []
        for part, start in zip(form, begins):
            text = tr["play"].get(part)
            if not text:
                continue
            level = s.get("level", {}).get(part, 1)
            if "drum" in tr:
                step = tr.get("step", 0.5)
                grid = text.replace(" ", "").replace("|", "")
                for i in range(int(round(length(s["chords"][part], s["bar"]) / step))):
                    c = grid[i % len(grid)]
                    if c == ".":
                        continue
                    kinds = tr["params"] if isinstance(tr.get("params"), list) else [tr.get("params", {})]
                    v = {"X": 1.0, "x": 0.7, "o": 0.42}[c] * level * rng.uniform(0.88, 1.08)
                    items.append({"type": "drum", "kind": tr["drum"], "at": max(0, sec(start + i * step) + rng.normal(0, hand)),
                                  "vel": round(min(1, 0.4 + 0.6 * v), 3), "gain": round(v, 3), "params": kinds[rng.integers(len(kinds))]})
            else:
                for t, dur, pitch, vel in notes(text, s, part, tr):
                    a = sec(start + t)
                    d = (sec(start + t + dur) - a) * (1 if tr.get("long") == "ring" else tr.get("long", 1))
                    v = min(1, 0.72 * vel * level * rng.uniform(0.93, 1.07))
                    items.append({"type": "synth", "inst": tr["inst"], "notes": pitch, "at": max(0, a + rng.normal(0, hand)), "dur": round(d, 4),
                                  "vel": round(v, 3), "gain": round(v / 0.72, 3), "strum": tr.get("strum", 0), "params": tr.get("params", {})})
        fx = list(tr.get("fx", [])) + [{"type": "pan", "pos": tr.get("pan", 0)}]
        layers.append({"type": "group", "layers": items, "gain": tr["gain"], "fx": fx})
    return {"layers": layers, "duration": float(begins[-1] * beat), "loop": "fold", "fx": s.get("fx", [])}

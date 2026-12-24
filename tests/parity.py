"""Прогоняет одинаковые сценарии через старую игру на pygame (model.py и main.py) и печатает JSON с ответами.

Сравнение с новым кодом:  python tests/parity.py [save.json] | node tests/parity.ts -
Старая игра нужна только здесь, она лежит в папке legacy, в репозитории её нет. Её ответы уже лежат в old-rules.json.gz, поэтому для проверки хватает node tests/parity.ts
"""
import json
import os
import random
import sys
import tempfile
import time

os.environ.update(SDL_VIDEODRIVER="dummy", SDL_AUDIODRIVER="dummy", PYGAME_HIDE_SUPPORT_PROMPT="1")
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "legacy")
sys.path.insert(0, ROOT)
sys.dont_write_bytecode = True
import data as D  # noqa: E402
from model import Farm  # noqa: E402

R = random.Random(20261224)
out = {}


def snap(o):
    return dict(row=o.dump(), hours=o.hours, growing=o.growing, withered=o.withered, ready=bool(o.ready), stage=o.stage if o.kind == "plot" and o.state == "crop" else None, left=o.left())


# 1. рост, полив, удобрение, вредители, засыхание: случайные истории каждой культуры
stories = []
for crop in D.CROPS:
    for _ in range(12):
        f = Farm(8)
        o = f.plot(2, 2, "crop", crop, 0.0)
        steps = []
        for _ in range(R.randint(3, 14)):
            what = R.choice(("time", "time", "time", "water", "fert", "pest", "shoo"))
            if what == "time":
                dh, safe = round(R.choice((.01, .5, 2, 10, 40, 200)) * R.random(), 4), R.random() < .3
                f.advance(dh, safe)
                steps.append(["time", dh, safe, snap(o)])
                continue
            if what == "water" and o.growing and o.wet <= 0:
                f.water(o)
            elif what == "fert" and o.growing and not o.fert:
                f.fertilize(o)
            elif what == "pest" and o.growing:
                o.pest = "crow"
            elif what == "shoo":
                o.pest = ""
            else:
                continue
            steps.append([what, 0, False, snap(o)])
        stories.append([crop, steps])
out["stories"] = stories

# 2. деревья, животные, здания
f = Farm(18)
x = 0
for k in D.TREES:
    f.place("tree", k, x, 0)
    x += 1
x = 0
for k in D.ANIMALS:
    f.place("animal", k, x, 4)
    x += 2
for i, (k, r) in enumerate(D.RECIPES.items()):
    if i < 9:
        f.place("build", r["build"], i * 4, 10).state = k
steps = []
for _ in range(30):
    dh, safe = round(R.random() * 9, 4), R.random() < .5
    f.advance(dh, safe)
    steps.append([dh, safe, [snap(o) for o in f.objs]])
out["others"] = steps

# 3. долгое отсутствие на сохранённой ферме, все три скорости
import main as M  # noqa: E402

now = 1_800_000_000.0
M.time.time = lambda: now
away = []
tmp = os.path.join(tempfile.mkdtemp(), "s.json")


def game(save=None):
    if os.path.exists(tmp):
        os.remove(tmp)
    if save:
        json.dump(save, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
    g = M.Game(tmp)
    g.sound.play = lambda *a: None
    return g


def sample():
    """Ферма, на которой уже поиграли: растёт всё подряд, есть склад, деревья и животные."""
    g = game()
    g.level, g.gold = 12, 9000
    for i, (kind, k) in enumerate((("tree", "apple"), ("tree", "cherry"), ("animal", "cow"), ("animal", "hen"), ("animal", "goat"), ("decor", "bench"))):
        for x, y in ((x, y) for y in range(0, 14, 2) for x in range(0, 14, 2)):
            w, h = D.info(kind, k)["size"]
            if g.home.free(x, y, w, h):
                g.home.place(kind, k, x, y).age = i * 3.5
                break
    for i, o in enumerate([o for o in g.home.objs if o.kind == "plot" and o.state == "crop"]):
        o.age, o.wet, o.fert = o.hours * (.2 + i * .3), 2.0 * (i % 2), i == 1
    g.items = {"radish": 5, "corn": 12, "@hen": 3, "#apple": 2}
    g.save()
    return json.load(open(tmp, encoding="utf-8"))


real = json.load(open(sys.argv[1], encoding="utf-8")) if len(sys.argv) > 1 else sample()
for speed, _ in D.SPEEDS:
    for gone in (0, 45, 119, 700, 3600, 5 * 3600, 26 * 3600, 9 * 86400):
        d = json.loads(json.dumps(real))
        d["opts"]["speed"], d["time"], d["fuel"] = speed, now - gone, 17
        g = game(d)
        away.append([d, now, dict(farm=g.home.dump(), hours=g.hours, fuel=g.fuel)])
out["away"] = away

# 4. действия и деньги: одинаковая череда дел в старой и новой игре
runs = []
for seed in range(14):
    r = random.Random(seed)
    g = game(real if seed % 2 else None)
    g.window = None
    g.level = r.choice((1, 4, 9, 20, 36))
    g.gold = r.choice((40, 700, 30000))
    start = dict(level=g.level, gold=g.gold, save=real if seed % 2 else None)
    log = []
    crops = list(D.CROPS)
    for _ in range(160):
        roll = r.random()
        if roll < .2:
            dh = r.choice((.2, 1, 4, 13))
            g.home.advance(dh)
            log.append(["time", dh])
        elif roll < .3:
            x, y = r.randrange(0, 8) * 2, r.randrange(0, 8) * 2
            kind, k = r.choice([("tree", r.choice(list(D.TREES))), ("animal", r.choice(list(D.ANIMALS))), ("decor", r.choice(list(D.DECOR)))])
            w, h = D.info(kind, k)["size"]
            ok = g.home.free(x, y, w, h)
            if ok:
                g.zoom, g.cam = 1.0, [0, 0]
                g.arg, g.tool = (kind, k, "shop"), "place"
                g.ghost = lambda pos, a=(x, y, w, h): a
                ok = bool(g.place_click((0, 0)))
            log.append(["place", kind, k, x, y, ok])
        elif roll < .36:
            items = [k for k, n in g.items.items() if n > 0]
            if items:
                k = r.choice(items)
                g.sell(k, g.items[k])
                log.append(["sell", k])
        else:
            o = r.choice(g.home.objs)
            act = g.smart(o) if r.random() < .6 else r.choice(("dig", "sow", "water", "fert", "harvest", "collect", "care", "shoo"))
            arg = r.choice(crops)
            if r.random() < .08 and o.kind == "plot" and o.growing:
                o.pest = "toad"
                log.append(["pest", o.x, o.y])
            ok = bool(act and g.perform(act, o.x, o.y, arg))
            log.append(["do", act, o.x, o.y, arg, ok])
        log[-1:] = [log[-1] + [dict(gold=g.gold, gems=g.gems, xp=g.xp, level=g.level)]] if log else []
    runs.append([start, log, dict(farm=g.home.dump(), stats=dict(g.stats), items={k: v for k, v in g.items.items() if v}, awards=g.awards, tut=g.tut, gold=g.gold, gems=g.gems, xp=g.xp, level=g.level)])
out["runs"] = runs
out["xp"] = [D.xp_need(i) for i in range(1, 80)]
out["nb"] = [D.neighbour_count(i) for i in range(1, 80)]
sys.stdout.reconfigure(encoding="utf-8")
json.dump(out, sys.stdout, ensure_ascii=False)

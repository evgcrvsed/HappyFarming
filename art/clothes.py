"""Листы с одеждой, причёсками и лицами: читает wear.txt и составляет промпты. Номера идут сразу за листами из pictures.py.

ChatGPT не рисует человека заново, а одевает готового манекена (art/sheets/mannequin.png, art/sheets/head.png):
поэтому каждая вещь лежит там, где она лежит на кукле в игре. Нарезает эти листы dress.py.

python clothes.py [номер]    показать, сколько листов, или промпт одного листа
"""
import json
import os
import sys

from pictures import BACKGROUND, DAYLIGHT, FMT, SHEETS as OLD, _style, num

HERE = os.path.dirname(os.path.abspath(__file__))
BODY, HEAD = "mannequin.png", "head.png"
LIKE = f"{num('farmer_stand_f1'):02d}.png"                     # по нему держим стиль

GREY = ("neutral light grey #C8C8C8 with soft grey shading, without any colour tint")
STYLE = ("STYLE: " + _style + f" The picture {LIKE} shows the wanted style: match its brushwork, softness and level of detail, but copy nothing from it.")

# вид листа, что надевают (en), правила места (en), заголовок
SLOTS = dict(
    skin=("pair", "skins", "Repaint the WHOLE doll in every cell, from the crown to the feet: nothing cyan is left anywhere. The body stays the same simple smooth toy body without any anatomical details. "
          "The head is round and bald, without a face, hair and ears: only smooth skin. The outline of the doll does not change.", "кожа"),
    hair=("pair", "hairstyles", "The hair grows on the bald head like real hair and covers the back of the head. The face stays empty and cyan: no eyes, no eyebrows, no nose, no mouth, no ears. Long hair lies on the shoulders and behind the back.", "причёски"),
    ears=("pair", "ears and horns", "The doll has no ears of its own, attach the new ones to the bare head. Human ears sit at the sides of the head at the level of the eyes: from the front mostly the ear on the right side of the picture is visible, from behind the one on the left side. "
          "The head stays bald, the face stays empty and cyan.", "уши"),
    hat=("pair", "hats and hair decorations", "Each one sits firmly on the bald head, low on the forehead but above the eye marks. No hair, no face.", "головные уборы"),
    under=("pair", "cozy homewear sets", "Modest funny family-friendly toy clothes that always cover the chest, the belly and the hips. Head, hands and feet stay bare and cyan.", "домашняя одежда"),
    socks=("pair", "pairs of socks", "Socks are put on both feet and follow the shape of the legs. No shoes. Everything above the socks stays bare and cyan.", "носки"),
    top=("pair", "tops", "The sleeves follow the spread arms. Every top ends at the hips. The head, the neck, the hands and the legs stay bare and cyan.", "верх"),
    bottom=("pair", "bottoms", "They start at the waist. Trousers have two separate legs that follow the spread legs of the doll, with the magenta background visible between them; skirts hang freely. Everything above the waist and the feet stay bare and cyan.", "низ"),
    full=("pair", "whole outfits", "Each outfit covers the body from the shoulders down. The sleeves follow the spread arms, the trouser legs follow the spread legs, skirts hang freely. No hats, no hoods, no gloves, no shoes: the head, the hands and the feet stay bare and cyan.", "комбинезоны, платья, костюмы"),
    outer=("pair", "outerwear", "Each one is put directly on the bare doll. If it is worn open, the bare cyan body is visible between its two sides. The sleeves follow the spread arms. The head, the hands and the legs stay bare and cyan.", "верхняя одежда"),
    shoes=("pair", "pairs of shoes", "The shoes are put on both feet and point where the feet point, the soles stand at the level of the feet of the doll. The legs above the shoes stay bare and cyan.", "обувь"),
    gloves=("pair", "pairs of gloves", "They are put on both hands and follow the pose of the hands. Everything else stays bare and cyan.", "перчатки"),
    neck=("pair", "things worn around the neck", "Each one is put around the bare neck and lies on the chest and the shoulders. Everything else stays bare and cyan.", "на шею"),
    belt=("pair", "belts and aprons", "Each one is worn around the waist of the bare doll. Everything else stays bare and cyan.", "пояса и фартуки"),
    back=("pair", "things carried on the back", "In rows 1 and 3 the doll stands IN FRONT of the thing: only the parts that stick out from behind the doll and the straps on the shoulders are visible, the body of the doll is never covered. "
          "In rows 2 and 4 the thing is fully visible on the back.", "на спину"),
    tail=("pair", "tails", "Each tail grows from the lower back. In rows 1 and 3 the doll stands IN FRONT of the tail, the tail sticks out on the right side of the picture. In rows 2 and 4 the whole tail is visible.", "хвосты"),
    eyes=("face", "pairs of eyes", "Both eyes sit exactly on the two eye marks; each eye is about one fifth of the head wide, the left one looks a little narrower because the head is turned. No eyebrows, no nose, no mouth, no skin around the eyes.", "глаза"),
    brow=("face", "pairs of eyebrows", "They sit above the two eye marks at a small distance. No eyes, no nose, no mouth.", "брови"),
    nose=("face", "noses", "Each nose sits exactly on the nose mark. It is a small soft shape with its own light and shade and a clear edge, without any skin around it. No eyes, no eyebrows, no mouth.", "носы"),
    mouth=("face", "mouths", "Each mouth sits exactly on the mouth mark and is about one quarter of the head wide. No eyes, no eyebrows, no nose, no skin around the mouth.", "рты"),
    mus=("face", "moustaches", "Each one sits between the nose mark and the mouth mark. No eyes, no eyebrows, no nose, no mouth.", "усы"),
    beard=("face", "beards", "Each one grows on the chin and the cheeks, the mouth mark stays free and visible through a gap. No eyes, no eyebrows, no nose, no mouth, no hair on the top of the head.", "бороды"),
    paint=("face", "face paintings and small marks", "They are painted right on the bare cyan face with solid opaque paint and clean edges, never half-transparent. No eyes, no eyebrows, no nose, no mouth.", "щёки и грим"),
    glasses=("face", "glasses and masks", "They sit on the nose mark in front of the eye marks and follow the turn of the head. Clear lenses are empty: the bare cyan head is visible through them, without reflections. Dark lenses are solid and opaque. No eyes, no eyebrows, no nose, no mouth.", "очки и маски"),
    earring=("loose", "earrings", "One single earring in each cell, not a pair. It hangs straight down from its small golden hook at the top and is seen from the front. No ear, no head, no person.", "серьги"),
    wrist=("loose", "bracelets and watches", "Each one looks as if it was worn on an invisible vertical arm: a horizontal band, only its front half is visible, a little curved down. All bands have the same width. No arm, no hand.", "браслеты и часы"),
    hold=("loose", "things that a farmer holds in the hands", "Long tools stand straight upright with the handle at the top. Everything is seen from the side. No hands, no person.", "вещи в руках"))

HOLD = [("shovel", "лопата", "a shovel: a long wooden handle, a steel blade at the bottom"), ("can", "лейка", "a shiny orange copper watering can, the spout points to the left, the handle is at the top; never blue or green"),
        ("full", "полная корзинка", "a small wicker basket with a handle, full of red tomatoes, no green leaves"), ("basket", "пустая корзинка", "the same small wicker basket, empty"),
        ("bag", "сумка с семенами", "a small canvas seed bag with an open top full of seeds"), ("apple", "яблоко", "one red apple"), ("hoe", "мотыга", "a garden hoe"), ("rake", "грабли", "a garden rake with steel teeth at the bottom"),
        ("fork", "вилы", "a pitchfork with steel teeth at the bottom"), ("axe", "топор", "an axe with a wooden handle, the blade is at the bottom"), ("rod", "удочка", "a fishing rod with a reel, no line"), ("shears", "секатор", "garden pruning shears"),
        ("brush", "щётка", "a soft wooden animal brush"), ("lamp", "фонарь", "a metal lantern with warm yellow glass"), ("bouquet", "букет", "a bouquet of wild flowers"), ("mug", "кружка", "a cream mug with cocoa")]

# по каким очередям рисуем: сначала то, без чего человека не собрать, потом остальные места, потом больше выбора
PAIR = [k for k, v in SLOTS.items() if v[0] == "pair" and k != "skin"]
FACE = [k for k, v in SLOTS.items() if v[0] != "pair" and k != "hold"]
FIRST = "skin hair full top shoes eyes mouth hat hold ears brow nose under".split()
WAVES = [("одежда-начало", "Одежда: начало", "свой человек: кожа, лицо, причёски и первые вещи", [(k, 0) for k in FIRST]),
         ("одежда-места", "Одежда: все места", "низ, куртки, очки, усы, перчатки, рюкзаки, серьги и остальное", [(k, 0) for k in "bottom outer glasses gloves neck back socks mus beard paint belt earring wrist tail".split()]),
         ("одежда-ещё", "Одежда: вдвое больше", "ещё столько же вещей на каждое место", [(k, 1) for k in "hair hat top bottom full outer shoes eyes mouth brow nose ears glasses mus beard paint under gloves neck back socks belt tail earring wrist".split()]),
         ("одежда-много", "Одежда: много", "по 24 вида каждой вещи", [(k, 2) for k in "hair hat full top bottom outer shoes back ears neck gloves belt under socks tail".split()]),
         ("одежда-всё", "Одежда: всё", "по 32 вида каждой вещи", [(k, 3) for k in "hair hat full top bottom outer shoes back ears neck gloves belt under socks tail".split()])]


def read():
    """{место: (название, [вещи])}. Вещь: id, ru, en, paint, colour, tier."""
    out, cur = {}, None
    with open(os.path.join(HERE, "wear.txt"), encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if not line or line[0] == "#":
                continue
            if line[0] == "[":
                cur, name = line[1:].split("] ")
                out[cur] = (name, [])
                continue
            i, ru, en, paint, tier = line.split("|")
            out[cur][1].append(dict(id=i, ru=ru, en=en, paint=paint[0], colour=paint[1:], tier=int(tier)))
    return out


WEAR = read()
SHEETS, BLOCKS, STAGES = [], [], []


def line(i, x):
    return f"{i}) {'(grey) ' if x['paint'] in '*sh' else ''}{x['en']}"


def rows(items, per):
    return [items[i:i + per] for i in range(0, len(items), per)]


def colours(slot, items):
    grey = any(x["paint"] in "*sh" for x in items)
    t = "COLOURS: "
    if slot == "eyes":
        t += "the iris is pure bright green #00C000 in every cell, because the game recolours it. The white of the eye, the black pupil, the highlights and the dark brown lashes keep their own colours. "
    elif grey and all(x["paint"] in "*sh" for x in items):
        t += f"the game recolours these things later, so paint them in {GREY}. Only small details that are named with a colour keep that colour. "
    elif grey:
        t += f"things marked (grey) are recoloured by the game later, so paint their material in {GREY}; only small details that are named with a colour keep that colour. All the other things are painted in their own natural colours. "
    return t + "Never use cyan, turquoise, aqua or magenta inside the things."


def prompt(slot, part, items):
    kind, noun, rule, _ = SLOTS[slot]
    n = len(items)
    if kind == "pair":
        a, b = rows(items, 4)
        say = lambda r, k: "; ".join(line(k + i, x) for i, x in enumerate(r)) + "."
        head = (f"Dress-up sheet for a cozy farm game: {n} different {noun}, each one shown from the front and from behind on the same smooth cyan doll.",
                f"EDIT THE ATTACHED PICTURE {BODY}. It is a strict grid of 4 columns x 4 rows with 16 copies of one smooth cyan #00FFFF doll on a flat magenta background. In rows 1 and 3 the doll is seen from the front and faces the lower-left corner, "
                "in rows 2 and 4 the same doll is seen from behind and faces the upper-left corner. Keep every doll exactly where it is: the same place, size, proportions and pose with spread arms and legs, the same smooth cyan colour. Only add the things listed below.",
                f"WHAT TO ADD: {noun}.\nRow 1, from the front: {say(a, 1)}\nRow 2, from behind: the same four things in the same order, on the dolls right below.\nRow 3, from the front: {say(b, 5)}\nRow 4, from behind: the same four things in the same order, on the dolls right below.",
                "RULES: every doll gets only its one thing and nothing else. " + rule + ("" if slot == "skin" else " The dark marks on the face only show where the doll looks: do not turn them into a face."))
    elif kind == "face":
        say = "\n".join(f"Row {r + 1}: " + "; ".join(line(r * 4 + i + 1, x) for i, x in enumerate(q)) + "." for r, q in enumerate(rows(items, 4)))
        head = (f"Face parts sheet for a cozy farm game: {n} different {noun}, each one on the same smooth cyan head.",
                f"EDIT THE ATTACHED PICTURE {HEAD}. It is a strict grid of 4 columns x 4 rows with 16 copies of one smooth bald cyan #00FFFF head on a flat magenta background, turned a little to the left. Faint darker marks on it show the places of the two eyes, the tip of the nose and the mouth. "
                "Keep every head exactly where it is: the same place, size, shape and turn, the same smooth cyan colour. Only add the things listed below, one on each head.",
                f"WHAT TO ADD: {noun}.\n{say}",
                "RULES: every head gets only its one thing and nothing else, the rest of the head stays bare, smooth and cyan. " + rule)
    else:
        say = "\n".join(f"Row {r + 1}: " + "; ".join(line(r * 4 + i + 1, x) for i, x in enumerate(q)) + "." for r, q in enumerate(rows(items, 4)))
        head = (f"Game sprite sheet for a cozy farm game: {n} different {noun}.", f"SPRITES:\n{say}", "RULES: " + rule)
    sheet = ("SHEET: exactly 16 separate {} in a strict grid of 4 columns x 4 rows with equal cells, one in the middle of each cell, wide empty space around every one. They never touch each other or the picture edges.").format("sprites" if kind == "loose" else "dolls" if kind == "pair" else "heads")
    if kind != "loose":
        sheet = sheet.replace(", one in the middle of each cell, wide empty space around every one", ", exactly like in the attached picture")
    return "\n\n".join([*head, colours(slot, items), STYLE, DAYLIGHT, sheet, BACKGROUND, FMT["1:1"]])


def build():
    n = len(OLD)
    for name, title, gives, parts in WAVES:
        first = n + 1
        for slot, part in parts:
            n += 1
            kind, _, _, ru = SLOTS[slot]
            if slot == "hold":
                items = [dict(id=i, ru=r, en=e, paint="=", colour="", tier=0) for i, r, e in HOLD]
            else:
                per = 8 if kind == "pair" else 16
                items = WEAR[slot][1][part * per:(part + 1) * per]
            if kind == "pair":
                a, b = rows(items, 4)
                cells = [dict(name=f"{slot}_{x['id']}_{v}", ru=x["ru"] + (", со спины" if v == "b" else ""), item=x["id"], view=v) for r in (a, b) for v in "fb" for x in r]
            else:
                cells = [dict(name=f"{slot}_{x['id']}", ru=x["ru"], item=x["id"], view="f") for x in items]
            show = [BODY, LIKE] if kind == "pair" else [HEAD, LIKE] if kind == "face" else [LIKE]
            SHEETS.append(dict(n=n, file=f"{n:02d}.png", title=f"одежда: {ru}" + (f", часть {part + 1}" if len(WEAR.get(slot, (0, []))[1]) > (8 if kind == "pair" else 16) else ""), slot=slot, part=part, kind=kind, mode="wear", fmt="1:1", cols=4, rows=4, cells=cells,
                               refs=show, show="", note={"pair": "Ряды 1 и 3 спереди, ряды 2 и 4 те же вещи со спины.", "face": "На каждой голове одна вещь.", "loose": "Отдельные предметы, без манекена."}[kind], prompt=prompt(slot, part, items)))
        BLOCKS.append((name, first, n, f"{BODY}, {HEAD}, {LIKE}"))
        STAGES.append((title, first, n, gives))


build()


def game():
    """Список вещей для самой игры: shared/wear.json."""
    at = {(s["slot"], c["item"]): s["n"] for s in SHEETS for c in s["cells"]}
    return {k: dict(name=v[0], kind=SLOTS[k][0], items=[[x["id"], x["ru"], x["paint"], x["colour"], x["tier"], at[k, x["id"]]] for x in v[1]]) for k, v in WEAR.items()}


def save_game():
    with open(os.path.join(HERE, "..", "shared", "wear.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(game(), ensure_ascii=False, separators=(",", ":")).replace("]],", "]],\n").replace(']},"', ']},\n"').replace('],["', '],\n["') + "\n")


if __name__ == "__main__":
    print(len(SHEETS), "листов:", SHEETS[0]["n"], "-", SHEETS[-1]["n"], "вещей:", sum(len(v[1]) for v in WEAR.values()))
    for x in sys.argv[1:]:
        print(next(s for s in SHEETS if s["n"] == int(x))["prompt"])

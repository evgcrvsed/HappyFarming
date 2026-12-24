"""Листы, которые рисует ChatGPT. Единственное описание: отсюда берут имена файл для ChatGPT (tools/build_docs.py), нарезка (slicer.py) и игра (manifest.json).

Ячейка: (имя спрайта, что нарисовано по-русски, что нарисовано по-английски).
Кадры движения: farmer_walk_f1..f16 лицом, farmer_walk_b1..b16 со спины. Рост растения: crop_radish_g1..g16. Дерево за год: tree_apple_y1..y16.
Восклицательный знак - вариант: house_1!winter. Нет такого рисунка, игра берёт обычный, а нет и его, временный.
"""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
_BAL = os.path.join(HERE, "balance.json")          # в Docker
if not os.path.exists(_BAL):
    _BAL = os.path.join(HERE, "..", "shared", "balance.json")
with open(_BAL, encoding="utf-8") as _f:
    BAL = json.load(_f)
CROPS, TREES, ANIMALS, RECIPES, NEIGHBOURS = (BAL[k] for k in ("CROPS", "TREES", "ANIMALS", "RECIPES", "NEIGHBOURS"))

# ------------------------------------------------------------------ общие части промпта
# буква: (название, чем нравится, рисунок - идёт во все листы, свет и воздух - только в цельные картинки)
STYLES = {
    "А": ("Нежный свет", "мягкая гуашь без контуров, пастельные цвета, лёгкое свечение",
          "soft hand-painted game art that looks like gentle gouache. No outlines and no dark contour lines: shapes are separated only by soft light and colour. "
          "Tender pastel palette: spring and sage greens, cream, peach, powder pink, light sky blue; nothing neon, no pure black. Warm diffused sunlight from the upper left, "
          "light lilac shading instead of dark shadows, softly glowing sunlit edges. Smooth rounded friendly shapes, large clear forms, few tiny details. "
          "Not flat vector, not 3D render, not pixel art, not photo.",
          "a quiet tender morning, thin bluish haze in the distance, soft light rays, tiny sparkles of dust in the air."),
    "Г": ("Золотой вечер", "низкое солнце, тёплая дымка, светлячки",
          "soft hand-painted game art without outlines, lit by a low golden sun from the upper left. Palette: honey, apricot, dusty rose, warm olive greens, muted violet in the shading; "
          "nothing neon, no pure black. Glowing backlit edges, smooth rounded friendly shapes, large clear forms, few tiny details. Not flat vector, not 3D render, not pixel art, not photo.",
          "golden hour, long soft violet shadows, grass tips lit from behind, warm light in the windows, thin golden mist and a few fireflies."),
}


_style, _air = STYLES["А"][2:]      # выбор заказчика: днём «Нежный свет», вечером «Золотой вечер»
REF = " If a reference picture is attached, match its brushwork, softness, colours and proportions exactly."
STYLE = "STYLE: " + _style + REF
AIR = "LIGHT AND MOOD: " + _air
# Вечер: только для цельных картинок. Предметы всегда рисуются при дневном свете, вечер на них накладывает сама игра.
EVE_STYLE = "STYLE: " + STYLES["Г"][2] + REF
EVE_AIR = "LIGHT AND MOOD: " + STYLES["Г"][3]
DAYLIGHT = ("LIGHT: the same neutral soft daylight from the upper left on every sprite. No sunset tint, no orange or blue light, no darkness: the game adds evening, "
            "rain and snowfall by itself.")
CAMERA = ("CAMERA: classic 2:1 isometric game view, the camera looks down at about 30 degrees, parallel projection, no perspective distortion.")
BACKGROUND = ("BACKGROUND: perfectly flat solid magenta #FF00FF everywhere between the sprites. No ground, no grass, no cast shadows, no glow, "
              "no gradient, no grid lines, no frames, no text, no numbers, no watermark. Never use magenta inside the sprites. Every sprite is fully opaque and has a clean "
              "sharp silhouette edge: softness stays inside the shape, nothing glows or fades out over the background.")
FILM = ("ANIMATION: 16 frames of one smooth continuous movement, read like text: left to right, then the next row. Every frame differs from the previous one only a little, like neighbouring frames of a film: "
        "no jumps, no repeated and no missing frames. The character has exactly the same size, proportions, face, colours and clothes in all 16 frames. The head keeps its size and stays almost at the same place of its cell; "
        "only the pose changes. The feet stand on the same level within a row.")
ROWS4 = ("ANIMATION: every row is one short smooth movement of four frames, left to right; neighbouring frames differ only a little. The character has exactly the same size, proportions, colours and details in all 16 frames; "
         "only the pose changes. The feet stand on the same level within a row.")
FRONT = "VIEW: front three-quarter view in all frames, facing the lower-left corner, the face is visible."
BACK = "VIEW: from behind in all frames, back three-quarter view, facing the upper-left corner. Only the back and the back of the head are visible: no face, no eyes, no mouth."
FARMER = ("A friendly young farmer, about 2.5 heads tall: big head, compact body, short dark hair, big brown eyes, rosy cheeks, straw hat, "
          "plain solid green shirt with rolled-up sleeves, plain solid blue denim overalls, brown boots.")
GIRL = ("A friendly young farm girl, about 2.5 heads tall: big head, compact body, two short dark braids, big brown eyes, rosy cheeks, straw hat, "
        "plain solid green shirt with rolled-up sleeves, plain solid blue denim overall dress, brown boots.")
IVAN = ("Ivan, a friendly young man who helps on the farm, about 2.5 heads tall: big head with a soft round face, warm closed-mouth smile with dimples, rosy cheeks, "
        "grey-green eyes, short dark-brown hair with a long fringe swept to one side, big fluffy black cat ears on a headband, no hat, sturdy build, open black zip-up "
        "hoodie with the hood down and rolled-up sleeves over a plain light-grey T-shirt, black trousers, chunky white slip-on shoes. The black clothes are drawn in dark "
        "charcoal with clear soft highlights, so that folds, the zipper and the hood stay readable.")
PET = ("Kukusik, a small fluffy ginger pet creature the size of a cat: round fluffy body, very big soft ears with cream insides, cream muzzle "
       "and belly, big shiny dark eyes, short legs, fluffy tail.")

DEMO = ("One finished picture for a cozy farm game.\n\n"
        "SCENE: a small farm on a green meadow, seen from above at an isometric angle, the camera looks down at about 30 degrees. In the middle a diamond-shaped bed of dug soil with neat "
        "rows of tomatoes, corn, pumpkins, carrots and strawberries. Behind it a little house with a thatched roof and a smoking chimney, and a wooden windmill. Round apple trees, "
        "a small pond with reeds, a low wooden fence. A cow and two white hens graze nearby. Tall thin grass with small wild flowers covers the foreground and bends in the wind, all in one "
        "direction, as if a gust is running over the meadow.\n\n"
        "CHARACTERS: in the foreground a cheerful young farmer waters the plants from a small copper watering can. " + FARMER + " Next to him his friend carries a basket of vegetables. " + IVAN +
        " Beside them sits their pet. " + PET)

FMT = {"3:2": "Landscape picture, aspect ratio 3:2 (1536x1024).", "2:3": "Portrait picture, aspect ratio 2:3 (1024x1536).",
       "1:1": "Square picture, aspect ratio 1:1, the largest size you can make."}

SHEETS = []

# сезон: (по-русски, прилагательное, абзац промпта)
SEASON = {
    "spring": ("весна", "весенний", "SEASON: early spring. Young leaves are small, light and translucent, yellow-green #C9D488 to #A9BE6E. Blossom is white, powder pink #F3D3D6 and lilac #CDBCE0, buds and first "
               "flowers everywhere, moist dark bark. Everything looks fresh, light and airy. No snow, no yellow or dry leaves."),
    "autumn": ("осень", "осенний", "SEASON: golden autumn. Leaves are honey yellow #E3B85A, soft orange #D98F4E, dusty red #B9604A with a little olive green left; dry grass is straw coloured #CDB67C. A few "
               "fallen leaves lie on upper surfaces. Warm, calm and cosy, never brown and gloomy. No snow."),
    "winter": ("зима", "зимний", "SEASON: soft fairy-tale winter. Thick rounded caps of clean snow lie on all upper surfaces, smooth like whipped cream; the snow is warm white #FBF7F2 with pale blue #CFDDF0 and "
               "lilac #D9D0E8 shading, never grey. Here and there tiny icicles and light hoarfrost. Colours under the snow stay warm and alive. No falling snowflakes in the picture."),
}


def sheet(title, fmt, cols, rows, cells, head, *, mode="sprites", camera=True, anim="", extra="", atlas=None, h=None, wmax=None, seq=None, note="", air=False, eve=False, season="", show="", steps=False):
    """mode: whole - цельная картинка; flat - квадраты земли в ромб; anim - кадры, seq - длины движений по порядку; year - одно дерево в 16 состояниях; sprites - отдельные предметы.
    eve - цельная картинка в вечернем стиле, season - время года, show - имена спрайтов, чьи листы приложить образцом, steps - ячейки идут по порядку и нумеруются подряд."""
    n = len(SHEETS) + 1
    assert mode == "whole" or len(cells) == cols * rows, (n, title, len(cells), cols * rows)
    s = dict(n=n, file=f"{n:02d}.png", title=title, fmt=fmt, cols=cols, rows=rows, mode="anim" if seq else mode, note=note, season=season,
             cells=[dict(name=c[0], ru=c[1], atlas=(atlas(c[0]) if callable(atlas) else atlas) or f"s{n:02d}",
                         h=(h.get(c[0]) if isinstance(h, dict) else h), w=(wmax.get(c[0]) if isinstance(wmax, dict) else wmax)) for c in cells])
    if seq:
        assert sum(seq) == cols * rows, (title, seq)
        s["seq"] = seq
    s["show"] = " ".join(dict.fromkeys(f"{num(x):02d}" for x in show.split() if num(x) != n))
    p = [head]
    if mode != "whole":
        p[0] = "Game sprite sheet: " + head
        if extra:
            p.append(extra)
        if cells and cells[0][2]:
            run = seq or steps or mode == "year"
            k = iter(range(1, 999))
            p.append(("FRAMES:\n" if seq else "STATES:\n" if mode == "year" else "STEPS:\n" if steps else "CONTENTS:\n") + "\n".join(
                f"Row {r + 1}{'' if run else ', left to right'}: " + "; ".join(f"{next(k) if run else i + 1}) {cells[r * cols + i][2]}" for i in range(cols)) + "." for r in range(rows)))
        if anim:
            p.append(anim)
    elif extra:
        p.append(extra)
    if season:
        p.append(SEASON[season][2])
    p.append(EVE_STYLE if eve else STYLE)
    if air or eve:
        p.append(EVE_AIR if eve else AIR)
    if mode != "whole":
        p.append(DAYLIGHT)
    if camera:
        p.append(CAMERA)
    if mode != "whole":
        p.append(f"SHEET: exactly {cols * rows} separate sprites in a strict grid of {cols} columns x {rows} rows with equal cells, one sprite in the middle "
                 "of each cell, wide empty space around every sprite. Sprites never touch each other or the picture edges.")
        p.append(BACKGROUND)
    p.append(FMT[fmt])
    s["prompt"] = "\n\n".join(p)
    SHEETS.append(s)


def num(name):
    """Номер листа, на котором нарисован этот спрайт."""
    return next(s["n"] for s in SHEETS if any(c["name"] == name for c in s["cells"]))


BLOCKS, STAGES, _from = [], [], [1, 1]


def block(name, chat=""):
    """Закрывает часть: листы с прошлой границы. chat - что ещё приложить к новому чату."""
    BLOCKS.append((name, _from[0], len(SHEETS), chat))
    _from[0] = len(SHEETS) + 1


def stage(name, gives):
    STAGES.append((name, _from[1], len(SHEETS), gives))
    _from[1] = len(SHEETS) + 1

pic = lambda name: f"{num(name):02d}.png"

# ================================================================== основа
sheet("заставка и образец стиля, день", "3:2", 1, 1, [("cover", "вся ферма целиком: фермер, Иван, питомец, без текста", "")],
      "Key art for a cozy farm game, one complete scene.", mode="whole", camera=False, extra=DEMO.split("\n\n", 1)[1] + " No text, no letters, no logo, no interface, no frame.", air=True)
sheet("заставка, вечер", "3:2", 1, 1, [("cover_eve", "та же ферма на закате", "")],
      "Key art for a cozy farm game, one complete scene.", mode="whole", camera=False, extra=DEMO.split("\n\n", 1)[1] + " No text, no letters, no logo, no interface, no frame.", eve=True)
sheet("трава", "1:1", 1, 1, [("grass", "бесшовная текстура травы, вид сверху", "")],
      "Seamless tileable grass texture for a farm game.", mode="whole", camera=False,
      extra="VIEW: strictly from directly above, flat lighting. A soft short lawn in one calm spring green, close to #AEB97A, with very subtle painted blades and "
      "tiny tone variations. Perfectly even: no big spots, no flowers, no stones, no paths, no shadows, no vignette, no darker or lighter areas. The left edge continues "
      "the right edge and the top edge continues the bottom edge, so that copies placed side by side show no seams. The texture fills the whole picture.")
sheet("земля", "1:1", 2, 2, [
    ("soil_dry", "сухая вскопанная пашня", "freshly dug dry field soil, rich dark brown, soft crumbly clods"),
    ("soil_wet", "мокрая пашня", "the same soil just watered, much darker, moist, with tiny soft glints"),
    ("soil_used", "грядка после сбора: примятая, с остатками стеблей", "the same soil after the harvest, trampled and paler, with a few dry stubs and bits of straw"),
    ("path", "каменная дорожка", "a garden path of rounded beige flat stones with short grass in the joints")],
      "four square ground tiles seen from directly above.", mode="flat", camera=False,
      extra="VIEW: strictly top-down, looking straight at the ground, flat even lighting. Every tile is a perfect square with straight sharp edges, filled edge to edge with an "
      "even texture of small details; no border, no rim, no perspective, no isometric tilt.")
sheet("горизонт, день", "3:2", 1, 1, [("horizon", "небо, лес, озеро, холмы, внизу луг", "")],
      "Wide horizon background for a cozy farm game, one complete scene.", mode="whole", camera=False, air=True,
      extra="SCENE, from top to bottom: the upper third is a clear light-blue sky without any clouds, paler near the horizon. Then a thin even strip of distant bluish pine forest. "
      "In the middle a small calm blue lake between low soft green hills with round bushes and a few pines. The lower half is an empty flat meadow that gradually becomes one "
      "even spring green, close to #AEB97A, with no details at the very bottom. The left and right edges look alike, so the picture can be repeated sideways. "
      "No buildings, no animals, no people, no text, no frame.")
_scene = ("SCENE: exactly the same farm, the same characters and the same composition as in the attached picture 01.png: a bed of vegetables in the middle, a cottage with a thatched roof, a windmill, "
          "apple trees, a pond with reeds, a wooden fence, a cow and hens, the farmer with a copper watering can, his friend Ivan with cat ears and a basket, the ginger pet. ")
_cov = {"": "", "spring": "Everything is in spring: apple trees in full white-pink blossom, young grass, tulips and daffodils, puddles of melted snow, starlings.",
        "autumn": "Everything is in autumn: golden and orange trees, fallen leaves on the grass, pumpkins and baskets of apples, chrysanthemums by the house, thin mist over the pond.",
        "winter": "Everything is in winter: a thick soft snow cover, snow on the roof, fence and trees, a frozen pond, little fairy lights on the house. The friends wear warm winter clothes, Ivan still wears his cat ears. "
        "The vegetables look out of the snow, strong and fresh."}
_hor = {"": "", "spring": "Early spring: light yellow-green forest, blossoming bushes, a full shining lake, a fresh green meadow, close to #B9C77C.",
        "autumn": "Golden autumn: honey-yellow, orange and dusty-red forest, a calm lake with reflections, straw-coloured meadow, close to #C6B679.",
        "winter": "Winter: snowy blue-lilac forest, a frozen pale lake, white round hills with snowy pines, an even snow field, close to #EEF0F5, instead of the meadow."}
_night = "Late evening light right after sunset: a peach, rose and lilac sky, the low sun near the left edge, warm light in all windows. "

def scene(key, season, eve):
    """Заставка или горизонт сезона, днём или вечером."""
    ru, t, cover = SEASON[season][0] if season else "лето", "вечер" if eve else "день", key == "cover"
    sheet(f"{'заставка' if cover else 'горизонт'}: {ru}, {t}", "3:2", 1, 1, [("_".join([key] + [x for x in (season, "eve" if eve else "") if x]), "та же ферма, что на листе 01" if cover else "то же место, что на дневном горизонте", "")],
          "Key art for a cozy farm game, one complete scene." if cover else "Wide horizon background for a cozy farm game, one complete scene.", mode="whole", camera=cover, air=True, eve=eve, season=season, show=key + (" cover_eve" if eve else ""),
          extra=(_scene + _cov[season] + (" " + _night if eve else "") + " No text, no letters, no logo, no interface, no frame.") if cover else
          (f"SCENE: exactly the same place, the same composition and the same height of the horizon, forest, lake and hills as in the attached picture {pic('horizon')}. " + _hor[season] + (" " + _night.replace(", warm light in all windows", "") if eve else "") +
           " The upper third is a clear sky without clouds. The lower part is an empty even field without details at the very bottom. The left and right edges look alike, so the picture can be repeated "
           "sideways. No buildings, no animals, no people, no text, no frame."))


scene("horizon", "", True)
sheet("облака", "3:2", 2, 2, [(f"cloud{i + 1}", ru, en) for i, (ru, en) in enumerate((
    ("пышное круглое", "a round puffy cloud"), ("длинное низкое", "a long low cloud"), ("маленькое", "a small light cloud"), ("большое многоярусное", "a big cloud with several puffs")))],
      "four different fluffy white summer clouds with soft light-blue undersides.", camera=False, extra="The clouds have clean solid edges, not transparent mist.",
      h={"cloud1": 70, "cloud2": 46, "cloud3": 40, "cloud4": 84}, atlas="sky")
sheet("иконка игры", "1:1", 1, 1, [("icon", "лицо фермера в шляпе, рядом морковка", "")],
      "App icon for a cozy farm game, one picture that fills the whole square.", mode="whole", camera=False,
      extra="CONTENTS: a close-up of the smiling farmer's face in a straw hat, holding a big ripe carrot with green leaves next to his cheek, on a simple sunny "
      f"light-green background with soft light rays. CHARACTER: {FARMER} Big simple shapes that stay readable at 48 pixels. Square corners, the background fills "
      "the picture to the edges. No text, no letters, no frame.")
block("основа")

# ================================================================== люди: 8 движений, на каждое лист лицом и лист со спины
# кадр: (по-русски, по-английски[, иначе для вида со спины])
_leg = lambda a, b, ra, rb: [
    (f"{ra} пятка коснулась земли", f"contact: the {a} heel touches the ground far in front, the {b} leg is far behind on its toe"), (f"{ra} стопа опустилась", f"the {a} foot goes flat on the ground"),
    ("вес вниз, колено согнуто", f"the weight sinks onto the bent {a} leg, the body is at its lowest"), (f"{rb} стопа отрывается", f"the {b} foot leaves the ground behind"),
    (f"{rb} нога проходит рядом", f"the {b} foot passes close beside the {a} ankle, the {a} leg is straight"), (f"{rb} колено вперёд", f"the {b} knee swings forward, the body rises"),
    ("тело выше всего", f"the {b} leg reaches forward, the body is at its highest"), (f"{rb} нога почти на земле", f"the {b} leg is almost straight in front, its heel is about to land")]
MOVES = {
    "stand": ("стоит, дышит, оглядывается, машет", "standing, looking around and waving", [
        ("стоит", "standing calmly, arms down"), ("вдохнул", "the same pose, breathing in, the shoulders are slightly higher"),
        ("веки опускаются", "the same pose, eyes half closed", "the same pose, the weight is shifted a little to the left foot"), ("моргнул", "the same pose, eyes closed, blinking", "the same pose, the weight is shifted a little to the right foot"),
        ("смотрит влево", "the head is turned to the left"), ("смотрит на небо", "looking up at the sky"), ("смотрит вправо", "the head is turned to the right"), ("руки за спиной", "resting, both hands behind the back"),
        ("рука идёт ко лбу", "one hand goes up to the forehead"), ("вытирает лоб", "wiping the forehead with the back of the hand"), ("провёл рукой", "the hand has moved to the side of the head"), ("рука опускается", "the hand goes down again"),
        ("машет, ладонь прямо", "waving hello, one hand raised beside the head, palm open"), ("машет, ладонь влево", "waving, the raised hand is tilted to the left"), ("машет, ладонь вправо", "waving, the raised hand is tilted to the right"), ("рука наполовину внизу", "the waving hand is halfway down")],
        "Empty hands."),
    "walk": ("идёт", "one full walk cycle", _leg("left", "right", "левая", "правая") + _leg("right", "left", "правая", "левая"), "Both arms swing softly, opposite to the legs. Frame 16 leads back to frame 1, so the walk can be repeated without a jump. Empty hands."),
    "dig": ("копает", "digging with a shovel", [
        ("стоит с лопатой", "standing upright, holding the shovel vertically in front, its handle well below the hat"), ("приподнял", "lifting the shovel a little with both hands"), ("лопата у груди", "the shovel is at chest height, the blade points down"), ("ведёт вниз", "the shovel moves down"),
        ("коснулась земли", "the blade touches the ground"), ("нога на лопате", "one foot steps on the blade"), ("нажимает", "pressing the shovel down, the body bends forward"), ("лопата глубоко", "the blade is deep in the ground, the body is bent the most"),
        ("тянет на себя", "pulling the handle back"), ("земля поднимается", "the blade comes up with a clump of earth"), ("поднимает", "lifting the clump, the knees straighten"), ("ком у колен", "the shovel with the clump is at knee height"),
        ("поворачивает", "turning the shovel to the side"), ("ком соскользнул", "the clump slides off the blade"), ("лопата пустая", "the empty shovel returns to the front"), ("почти выпрямился", "almost upright, the shovel is nearly vertical again")],
        "The shovel has a wooden handle and a steel blade and looks the same in all frames."),
    "water": ("поливает", "watering with a watering can", [
        ("держит лейку внизу", "standing upright, holding the watering can low in front with both hands"), ("лейка у бёдер", "the watering can is at the hips"), ("лейка у пояса", "the watering can is at the waist"), ("лейка у груди", "the watering can is at the chest"),
        ("начал наклонять", "the watering can begins to tilt"), ("наклон на треть", "the watering can is tilted by a third"), ("наклон наполовину", "the watering can is tilted halfway"), ("носик вниз", "the spout points down, pouring"),
        ("ведёт чуть влево", "pouring, the can is moved a little to the left"), ("левее", "pouring, the can is farther to the left"), ("назад к середине", "pouring, the can is back in the middle"), ("чуть вправо", "pouring, the can is moved a little to the right"),
        ("правее", "pouring, the can is farther to the right"), ("выравнивает", "the watering can is level again"), ("опускает к поясу", "the watering can goes down to the waist"), ("почти внизу", "the watering can is almost at the start position")],
        "The watering can is shiny orange copper, never blue or green, and looks the same in all frames. Do not draw any water."),
    "sow": ("сеет", "sowing seeds by hand", [
        ("рука в сумке", "standing upright, one hand inside the seed bag on the hip"), ("достал горсть", "the hand comes out of the bag in a fist"), ("кулак у пояса", "the fist is at the waist"), ("замах", "the fist is pulled back to the side"),
        ("рука пошла вперёд", "the arm starts to swing forward"), ("рука перед собой", "the arm is in front at waist height"), ("пальцы раскрылись", "the fingers open, throwing"), ("ладонь далеко впереди", "the open hand is far in front"),
        ("ведёт в сторону", "the arm sweeps to the side"), ("рука вытянута", "the arm is stretched out to the side, the palm is open"), ("чуть повернулся", "the arm is still stretched out, the body has turned a little after it"), ("рука опускается", "the arm goes down"),
        ("рука внизу", "the arm hangs down"), ("рука к сумке", "the hand moves towards the bag"), ("у края сумки", "the hand is at the edge of the bag"), ("снова в сумке", "the hand is inside the bag again")],
        "A small canvas seed bag hangs on a strap across the shoulder in all frames. Do not draw flying seeds."),
    "pick": ("собирает с грядки", "picking the harvest from the ground", [
        ("смотрит на землю", "standing, arms down, looking at the ground"), ("чуть наклонился", "leaning forward slightly"), ("тянется вниз", "the knees begin to bend, both hands reach down"), ("полуприсел", "half squatting"),
        ("присел", "squatting, both hands near the ground"), ("руки у земли", "squatting, both hands at the ground"), ("ухватил", "squatting, gripping with both hands"), ("тянет", "squatting, pulling back with effort"),
        ("вытащил", "leaning back, it came loose"), ("кладёт в корзинку", "putting it into a small wicker basket at the feet"), ("взял корзинку", "both hands take the basket"), ("поднимается", "rising, the basket is held low"),
        ("корзинка у колен", "half standing, the basket is at the knees"), ("корзинка у пояса", "nearly upright, the basket is at the waist"), ("корзинка у груди", "upright, the basket is at the chest"), ("стоит с корзинкой", "standing upright and showing the basket at the chest, pleased")],
        "The small wicker basket is full of red tomatoes, without green leaves, and appears only in frames 10-16. In frames 1-9 the hands are empty."),
    "reach": ("тянется к дереву", "picking fruit from a tree", [
        ("смотрит вверх", "standing and looking up, arms down"), ("руки поднимаются", "both arms rise to the waist"), ("руки у плеч", "both hands are at the shoulders"), ("руки над головой", "both hands are above the head"),
        ("на носках", "the heels lift, standing on tiptoe"), ("вытянулся", "on tiptoe, stretched as high as possible"), ("пальцы у плода", "the fingers close around one red fruit high above the head"), ("поворачивает", "twisting the red fruit"),
        ("плод сорван", "the red fruit is loose, the arms are a little lower"), ("плод над шляпой", "the red fruit is just above the head"), ("плод у лица", "the red fruit is at the height of the face"), ("встал на пятки", "the heels are on the ground, the red fruit is at the shoulders"),
        ("плод у груди", "the red fruit is held at the chest"), ("смотрит на плод", "looking down at the red fruit in both hands"), ("радуется", "holding the red fruit at the chest, happy"), ("опускает к поясу", "the red fruit is held at the waist")],
        "Do not draw the tree. The red fruit appears only in frames 7-16."),
    "pet": ("гладит зверя", "petting an animal", [
        ("стоит", "standing, arms down, looking down in front"), ("рука вперёд", "one hand is stretched forward at waist height"), ("колени сгибаются", "the knees begin to bend, the hand is still in front"), ("на полпути вниз", "halfway down"),
        ("на колене", "kneeling on one knee, one hand stretched forward"), ("рука выше", "kneeling, the hand is a little higher"), ("рука на макушке", "kneeling, the hand is at the highest point of the stroke"), ("гладит вперёд", "kneeling, the hand moves forward"),
        ("рука ниже", "kneeling, the hand is lower"), ("рука внизу", "kneeling, the hand is at the lowest point"), ("ведёт назад", "kneeling, the hand returns"), ("снова выше", "kneeling, the hand is higher again"),
        ("рука посередине", "kneeling, the hand is in the middle, pleased"), ("убирает руку", "kneeling, the hand is pulled back"), ("поднимается", "rising from the knee"), ("почти встал", "almost standing")],
        "Empty hands. Do not draw the animal."),
}
FIRST = dict(farmer="farmer_stand_f1", girl="girl_stand_f1", ivan="ivan_stand_f1")
_whom = dict(farmer="the farmer", girl="the farm girl", ivan="the helper Ivan")


def person(prefix, char, who):
    """16 листов: каждое движение лицом и со спины, по 16 кадров."""
    for act, (ru, en, frames, extra) in MOVES.items():
        for d in "fb":
            me = FIRST[prefix]
            new = f"{prefix}_{act}_{d}1" == me
            same = "" if new else f" Exactly the same character as in the attached picture {pic(me)}: the same face, hair, clothes, colours and proportions."
            if d == "b":
                same += f" The poses are the same as in the attached picture {pic(f'{prefix}_{act}_f1')}, seen from behind."
            if (prefix, act, d) == ("ivan", "sow", "b"):       # на первом рисунке он сеял вправо, мимо грядки
                same += (" The bag hangs on the LEFT side of the picture and the throwing arm is also on the LEFT side: in frames 4-13 it reaches to the left, towards the upper-left corner, where he is facing. "
                         "The other arm hangs calmly down on the right side, there is no bag on that side.")
            show = "farmer_stand_f1" if new and prefix == "girl" else "" if new else me + (f" {prefix}_{act}_f1" if d == "b" else "")
            sheet(f"{who}: {ru}, {'лицом' if d == 'f' else 'со спины'}", "1:1", 4, 4, [(f"{prefix}_{act}_{d}{i + 1}", f[0], f[2] if d == "b" and len(f) > 2 else f[1]) for i, f in enumerate(frames)],
                  f"{en}, 16 frames of animation of {_whom[prefix]}.", seq=[16], anim=(FRONT if d == "f" else BACK) + "\n\n" + FILM, h=62, atlas=f"{prefix}_{act}_{d}", show=show,
                  extra=f"CHARACTER: {char}{same} {extra}", note="Кадры читаются как текст: слева направо, потом следующий ряд.")


def dressed(prefix, char, who, season):
    """Одежда сезона: 8 листов, на каждом 8 кадров лицом и 8 со спины."""
    for act, (ru, en, frames, extra) in MOVES.items():
        me, eight = FIRST[prefix], frames[::2]
        first = f"{prefix}_stand_f1!{season}"
        here = act != "stand"
        sheet(f"{who}: {ru}", "1:1", 4, 4, [(f"{prefix}_{act}_{d}{i + 1}!{season}", f[0] + ("" if d == "f" else ", со спины"), ("from behind: " if d == "b" else "") + (f[2] if d == "b" and len(f) > 2 else f[1])) for d in "fb" for i, f in enumerate(eight)],
              f"{en}, animation of {_whom[prefix]} in {season} clothes.", seq=[8, 8], h=62, atlas=f"{prefix}_{act}_{season}", show=me + (f" {first}" if here else ""),
              anim="ANIMATION: two smooth movements of 8 frames. Rows 1 and 2 are one movement seen from the front: front three-quarter view, facing the lower-left corner, the face is visible. Rows 3 and 4 are the same movement from behind: back three-quarter "
              "view, facing the upper-left corner, only the back and the back of the head are visible, no face. Neighbouring frames differ only a little. The character has exactly the same size, proportions and clothes in all 16 frames; only the pose changes.",
              extra=f"CHARACTER: {char} The face, hair and proportions are exactly the same as in the attached picture {pic(me)}, only the clothes are different." + (f" The clothes are the same as in {pic(first)}." if here else "") + f" {extra}".replace("7-16", "4-8").replace("10-16", "6-8").replace("1-9", "1-5"),
              note="Ряды 1–2 лицом, ряды 3–4 со спины.")


person("farmer", FARMER, "фермер")
block("фермер", "после первого листа ещё {farmer_stand_f1}")

# ================================================================== растения: рост в 16 шагов
CROP_EN = {
    "radish": ("radish plant with a big rosette of lobed leaves", "bright pink-red round radish tops showing at the base of the leaves"),
    "potato": ("potato bush with dark green leaves and small white flowers", "several golden-brown potatoes at the base of the bush"),
    "tomato": ("tomato bush tied to a short stake, green leaves, tiny yellow flowers", "many big shiny red tomatoes"),
    "pepper": ("sweet pepper bush with glossy leaves", "big shiny yellow bell peppers"),
    "corn": ("tall corn stalks with long arching leaves", "ripe yellow corn cobs with half-open husks"),
    "carrot": ("carrot plant with feathery green tops", "thick bright orange carrot tops showing at the base"),
    "cabbage": ("cabbage plant with wide open blue-green leaves", "a big round light-green cabbage head in the middle"),
    "pea": ("pea vine climbing on short sticks, with small white flowers", "many plump bright green pea pods, some open with round peas"),
    "strawberry": ("low strawberry bush with white flowers", "many shiny red strawberries"),
    "zucchini": ("zucchini plant with large leaves and yellow flowers", "several long dark-green zucchini"),
    "chili": ("chili pepper bush with narrow leaves", "many thin pointed bright red chili peppers"),
    "cucumber": ("cucumber vine on short sticks with yellow flowers", "many green bumpy cucumbers"),
    "broccoli": ("broccoli plant with big blue-green leaves", "a big dense dark-green broccoli head"),
    "raspberry": ("tall raspberry bush with toothed leaves", "many ripe raspberry-red berries"),
    "pumpkin": ("pumpkin plant with huge round leaves and an orange flower", "one big ribbed orange pumpkin"),
    "onion": ("onion plant with tall tubular green leaves", "big golden-brown onion bulbs at the base"),
    "melon": ("melon plant with round leaves and small yellow flowers", "one big yellow oval melon with a fine net pattern"),
    "beet": ("beetroot plant with green leaves and dark red stems", "round dark burgundy beets at the base"),
    "daisy": ("daisy bush with many green buds", "a lush bush of big white daisies with yellow centers"),
    "watermelon": ("watermelon plant with carved leaves and small yellow flowers", "one big round striped green watermelon"),
    "eggplant": ("eggplant bush with wide leaves and pale violet flowers", "several shiny dark purple eggplants"),
    "violet": ("violet bush with heart-shaped leaves and buds", "a lush cushion of blue-violet flowers"),
    "sunflower": ("tall sunflower plant with big leaves and a closed green bud", "a huge open sunflower with golden petals"),
    "grape": ("grape vine on a short wooden trellis", "heavy bunches of blue-purple grapes"),
    "blackberry": ("blackberry bush with arching stems and pale flowers", "many shiny black-purple blackberries"),
    "tea": ("dense round tea bush with dark leaves", "the same bush covered with fresh bright light-green top leaves and small white flowers"),
    "blueberry": ("low blueberry bush with small oval leaves", "many dusty blue blueberries"),
    "wheat": ("a thick sheaf of tall green wheat", "ripe golden wheat with heavy ears"),
    "orchid": ("orchid plant with wide leaves and a stem with buds", "arching stems with big soft pastel-pink orchid flowers"),
    "cane": ("thick green sugar cane stalks with long leaves", "tall ripe yellow-green sugar cane stalks with clear joints and feathery tops"),
    "rice": ("a dense tuft of tall green rice", "ripe rice with drooping cream-golden ears"),
    "asparagus": ("asparagus plant with airy feathery branches", "a bunch of thick straight green asparagus spears with violet tips"),
    "rose": ("rose bush with dark glossy leaves and tight buds", "a lush bush of big red roses"),
    "bean": ("bean vine climbing on sticks with pale flowers", "many long red-speckled bean pods"),
    "red_onion": ("onion plant with tall blue-green tubular leaves", "big shiny dark red-violet onion bulbs at the base"),
    "tulip": ("tulip leaves with closed green buds", "a bunch of big open yellow tulips"),
    "gerbera": ("gerbera plant with long leaves and buds", "a bunch of big bright orange gerbera flowers"),
}
KIND_H = {"root": 38, "bush": 48, "tall": 72, "ball": 42, "vine": 56, "berry": 42, "flower": 48, "sun": 76, "grain": 64}
assert set(CROP_EN) == set(CROPS)
GROW = (0, .05, .11, .18, .26, .35, .45, .56, .67, .78, .87, .92, .95, .97, .99, 1)
_early = [("три ростка", "three tiny sprouts close together, just out of the ground"), ("первые листики", "the sprouts have two small round leaves each"), ("ростки сомкнулись", "the sprouts have their first real leaves and touch each other"), ("маленький кустик", "they have grown into one small leafy seedling"),
          ("четверть роста", "a young plant, about a quarter of the final size"), ("чуть больше", "a little bigger, more leaves"), ("почти половина", "almost half of the final size, only leaves"), ("больше половины", "more than half of the final size, fresh dense leaves"),
          ("три четверти", "three quarters of the final size"), ("почти взрослое", "almost full-grown, only leaves, no harvest")]
LATE = {
    "root": [("листья во всю силу", "full-grown: {a}, only leaves, nothing at the base"), ("показался корешок", "the very first small pale tops of the roots show at the base"), ("корнеплоды с треть", "the roots are a third of their size, still pale"), ("наполовину", "the roots are half of their size"), ("почти готово", "the roots are almost full size, the colour is coming")],
    "ball": [("взрослое", "full-grown: {a}, no harvest yet"), ("завязь", "a tiny pale beginning of the harvest is in the middle"), ("с треть", "the harvest is a third of its size, still pale green"), ("наполовину", "the harvest is half of its size"), ("почти готово", "the harvest is almost full size, the colour is coming")],
    "grain": [("взрослое", "full-grown: {a}, no ears yet"), ("появились колосья", "thin green ears appear"), ("зелёные колосья", "full green ears"), ("желтеет", "the ears and stalks turn yellow-green"), ("почти золотое", "pale golden, the ears begin to droop")],
    "flower": [("взрослое", "full-grown: {a}, small green buds"), ("бутоны", "fat closed buds"), ("цвет в бутонах", "the buds show their colour"), ("первые цветы", "a few flowers are half open"), ("почти всё цветёт", "most flowers are open")],
}
LATE["sun"] = LATE["flower"]
for _x in ("bush", "vine", "berry", "tall"):
    LATE[_x] = [("бутоны", "full-grown, small buds appear"), ("цветёт", "full-grown and in bloom: {a}"), ("крошечная завязь", "the flowers are gone, tiny pale unripe harvest has set"), ("наполовину, зелёное", "the harvest is half of its size and still green"), ("наливается цветом", "the harvest is almost full size and turns its colour")]
for _k, _v in CROPS.items():
    _a, _r = CROP_EN[_k]
    _en, _h = _k.replace("_", " "), KIND_H[_v["kind"]]
    _steps = _early + [(ru, en.format(a=_a)) for ru, en in LATE[_v["kind"]]] + [("созрело", f"fully ripe: {_r}")]
    sheet(f"растение: {_v['name'].lower()}, рост в 16 шагов", "1:1", 4, 4, [(f"crop_{_k}_g{i + 1}", ru, en) for i, (ru, en) in enumerate(_steps)], f"16 growth steps of one farm plant: {_en}.",
          extra=f"PLANT: one and the same {_en} plant grows from sprouts to the harvest, read like text: left to right, then the next row. Every step is only a little bigger and fuller than the one before, without jumps. From step 5 on it is one lush plant that "
          "grows from a single spot and keeps the same shape. The ripe harvest of step 16 is big, bright and easy to see from afar; before step 12 there is no harvest at all. Draw every step large in its cell, even the small sprouts: the game sets the final size. "
          "Draw only the plant: no soil, no pot, no ground.", h={f"crop_{_k}_g{i + 1}": round(12 + (_h - 12) * g, 1) for i, g in enumerate(GROW)}, wmax=84, atlas=f"crop_{_k}", steps=True,
          show="" if _k == "radish" else "crop_radish_g1", note="Читается как текст: от ростка в левом верхнем углу до урожая в правом нижнем.")
_dry = [(f"crop_{k}_dry", f"{v['name'].lower()}, засохло", k.replace("_", " ")) for k, v in CROPS.items()] + [("withered_low", "пучок сухой травы", "a small tuft of dead dry grass")]
for _i, (_c, _w, _f) in enumerate(((5, 4, "1:1"), (6, 3, "3:2"))):
    _part = _dry[_i * 20:_i * 20 + _c * _w]
    sheet(f"засохшие растения, часть {_i + 1}", _f, _c, _w, _part, "dead dried-up farm plants.", extra="Every sprite is one farm plant that was not harvested in time: the same plant as when it was ripe, but dead and dried up, drooping, brown and straw-coloured, with a few shriveled "
          "remains of the harvest. Sad but still cute. Every plant grows from a single spot. Draw only the plant: no soil, no pot, no ground.",
          h={n: 26 if n == "withered_low" else round(KIND_H[CROPS[n[5:-4]]["kind"]] * .8) for n, *_ in _part}, wmax=72, atlas="crop_dry", show="crop_radish_g1")
block("растения", "после первого листа ещё {crop_radish_g1}")

# ================================================================== деревья: 16 состояний за год, плоды отдельно
TREE_EN = {
    "cherry": ("round cherry tree", "white-pink blossom", "bunches of shiny dark-red cherries"), "pomegranate": ("round pomegranate tree", "orange-red flowers", "big red pomegranates"),
    "pear": ("pear tree with a slightly tall crown", "white blossom", "yellow-green pears"), "apple": ("round spreading apple tree", "white blossom with a pink tint", "big red apples"),
    "plum": ("round plum tree", "white blossom", "blue-violet plums"), "buckthorn": ("sea buckthorn tree with narrow silvery leaves", "tiny yellow flowers", "branches covered with bright orange berries"),
    "lemon": ("round lemon tree with glossy leaves", "white flowers", "bright yellow lemons"), "lime": ("round lime tree with glossy leaves", "small white flowers", "bright green limes, lighter than the leaves"),
    "gooseberry": ("round gooseberry shrub without a trunk", "tiny greenish-white flowers", "translucent light-green striped berries"),
    "spruce": ("fluffy cone-shaped spruce", "fresh light-green tips on all branches", "many brown cones"), "apricot": ("round apricot tree", "pale pink blossom", "orange apricots with a blush"),
    "hazel": ("wide hazel bush-tree with several stems", "long yellow catkins", "bunches of brown hazelnuts in green cups"),
    "grapefruit": ("round grapefruit tree with glossy leaves", "white flowers", "big orange-pink grapefruits"),
    "honey_fungus": ("old mossy tree stump with a few green shoots", "the same stump with tiny mushroom buttons", "the same stump covered with a big family of honey mushrooms"),
    "oak": ("mighty round oak with a thick trunk", "small yellow-green catkins", "many brown acorns"), "passion": ("passion fruit vine on a wooden post, shaped like a small tree", "white and violet passion flowers", "round dark purple passion fruits"),
    "orange": ("round orange tree with glossy leaves", "white flowers", "bright oranges"), "olive": ("olive tree with a twisted trunk and silvery leaves", "tiny cream flowers", "dark green and black olives"),
    "avocado": ("round avocado tree with big dark leaves", "small yellow-green flowers", "dark green pear-shaped avocados"),
    "banana": ("banana palm with huge leaves", "one hanging dark-red banana flower", "big bunches of yellow bananas")}
assert set(TREE_EN) == set(TREES)
EVERGREEN = {"lemon", "lime", "spruce", "grapefruit", "passion", "orange", "olive", "avocado", "banana"}
TREE_H = {k: {"shrub": 56, "stump": 48}.get(v["shape"], 96) for k, v in TREES.items()}
YEAR = {
    "leaf": lambda bloom: [
        ("весна: почки", "SPRING: the snow has just melted: bare branches with swelling buds"), ("весна: первые листики", "tiny light yellow-green leaves"), ("весна: цветёт", f"covered with blossom: {bloom}"), ("весна: цвет облетает", "the last flowers among many young light-green leaves"),
        ("лето: свежая листва", "SUMMER: a fresh light green crown"), ("лето: густая крона", "a full dense green crown"), ("лето: тёмная зелень", "a full crown, deeper calm green"), ("конец лета", "a slightly tired green crown with the first few yellow leaves"),
        ("осень: треть жёлтая", "AUTUMN: about a third of the leaves is golden"), ("осень: вся золотая", "the whole crown is golden, orange and dusty red"), ("осень: половина облетела", "half of the leaves have fallen, the branches can be seen"), ("осень: последние листья", "only a few last leaves on the bare branches"),
        ("зима: иней", "WINTER: bare branches with light hoarfrost"), ("зима: первый снег", "thin snow lies on the branches"), ("зима: снежные шапки", "thick soft snow caps on all branches"), ("зима: снег тает", "the snow has half melted, wet dark bark shows between small snow caps")],
    "ever": lambda bloom: [
        ("весна: после зимы", "SPRING: dark green leaves, wet and a little tired"), ("весна: светлые кончики", "small light-green tips on the branches"), ("весна: цветёт", f"in bloom: {bloom}"), ("весна: молодая листва", "many fresh light leaves, the last flowers"),
        ("лето: свежая крона", "SUMMER: a fresh light green crown"), ("лето: густая крона", "a full dense green crown"), ("лето: тёмная зелень", "a full crown, deeper calm green"), ("конец лета", "a slightly tired green with warm tints"),
        ("осень: золотистый отлив", "AUTUMN: the green gets a golden tint"), ("осень: немного жёлтых", "golden light on the crown and a few yellow leaves"), ("осень: приглушённая зелень", "a calm olive green, some leaves are gone"), ("поздняя осень", "a dark olive green, a little thinner"),
        ("зима: иней", "WINTER: light hoarfrost on the leaves"), ("зима: первый снег", "thin snow lies on the crown"), ("зима: снежные шапки", "thick soft snow caps on the whole crown, green shows below"), ("зима: снег тает", "the snow has half melted, wet green leaves between small snow caps")],
    "stump": lambda bloom: [
        ("весна: мокрый пень", "SPRING: a wet dark stump, the snow has just melted"), ("весна: первый мох", "the first bright moss"), ("весна: фиалки", "moss, one green shoot and three small violets at the foot"), ("весна: побеги", "thick fresh moss and two green shoots"),
        ("лето: мох", "SUMMER: soft fresh green moss and shoots"), ("лето: густой мох", "thick green moss, a few round leaves"), ("лето: тёмный мох", "deeper calm green moss"), ("конец лета", "moss with warm tints and one yellow leaf"),
        ("осень: первые листья", "AUTUMN: golden moss, two fallen leaves on top"), ("осень: листья", "golden moss, many fallen maple and birch leaves"), ("осень: бурые листья", "a few brown leaves, the moss is darker"), ("поздняя осень", "a dark wet stump with thin moss"),
        ("зима: иней", "WINTER: hoarfrost on the moss"), ("зима: первый снег", "thin snow on top"), ("зима: снежная шапка", "a tall thick round snow cap"), ("зима: снег тает", "the snow cap has half melted")],
}


def year(name, ru, en, bloom, kind, h, w, show="", more=""):
    """Одно дерево или куст: 16 состояний за год, по четыре на сезон."""
    stump = kind == "stump"
    sheet(f"{ru}, весь год в 16 состояниях", "1:1", 4, 4, [(f"{name}_y{i + 1}", r, e) for i, (r, e) in enumerate(YEAR[kind](bloom))], f"one {'stump' if stump else 'plant'} through the whole year, 16 states.", mode="year", h=h, wmax=w, show=show,
          extra=f"PLANT: {en}. All 16 sprites show one and the same {'stump' if stump else 'plant'} with exactly the same {'wood, height and outline' if stump else 'trunk, branches, height and crown outline'}: put one state over another and nothing jumps. Only "
          f"{'moss, leaves and snow' if stump else 'leaves, blossom and snow'} change, little by little, read like text: left to right, then the next row. {more}Snow is warm white with pale blue and lilac shading, thick and rounded. "
          "Draw only the plant itself: no ground, no grass, no fallen leaves and no snowdrift under it.",
          atlas=lambda nm: f"{name}_" + ("spring", "summer", "autumn", "winter")[(int(nm.rsplit("_y", 1)[1]) - 1) // 4], note="Ряды: весна, лето, осень, зима.")


for _k, _v in TREES.items():
    _a, _b, _c = TREE_EN[_k]
    _stump = _v["shape"] == "stump"
    year(f"tree_{_k}", f"дерево {_v['name'].lower()}", _a, _b, "stump" if _stump else "ever" if _k in EVERGREEN else "leaf", TREE_H[_k], 92, "" if _k == list(TREES)[0] else f"tree_{list(TREES)[0]}_y1",
         "There are no mushrooms: the game adds them. " if _stump else "There is no fruit in any state: the game adds it. ")
# плод на ветке: (цветок, незрелый, зрелый, высота зрелого)
FRUIT = {"cherry": ("a small round cluster of white-pink blossom", "a pair of tiny green cherries", "a pair of shiny dark-red cherries", 15), "pomegranate": ("one orange-red flower", "a small green pomegranate", "one big red pomegranate", 17),
         "pear": ("a small round cluster of white blossom", "a small green pear", "one yellow-green pear with a blush", 17), "apple": ("a small round cluster of white-pink blossom", "a small green apple", "one big red apple", 16),
         "plum": ("a small round cluster of white blossom", "a small green plum", "one blue-violet plum", 14), "buckthorn": ("a twig tip with tiny yellow flowers", "a twig tip with pale green berries", "a twig tip thickly covered with bright orange berries", 17),
         "lemon": ("one white flower", "a small green lemon", "one bright yellow lemon", 15), "lime": ("one small white flower", "a tiny dark green lime", "one bright yellow-green lime", 14),
         "gooseberry": ("two tiny greenish-white flowers", "two tiny green berries", "three translucent light-green striped gooseberries", 13), "spruce": ("one fresh light-green tip", "a small green cone", "one hanging brown cone", 17),
         "apricot": ("a small cluster of pale pink blossom", "a small green apricot", "one orange apricot with a blush", 14), "hazel": ("two long yellow catkins", "two small green nuts in green cups", "three brown hazelnuts in green cups", 15),
         "grapefruit": ("one white flower", "a small green grapefruit", "one big orange-pink grapefruit", 18), "honey_fungus": ("a few tiny mushroom buttons", "a small bunch of young honey mushrooms", "a big bunch of honey mushrooms", 21),
         "oak": ("a small yellow-green catkin", "a small green acorn", "a pair of brown acorns", 15), "passion": ("one white and violet passion flower", "a small green passion fruit", "one round dark purple passion fruit", 15),
         "orange": ("one white flower", "a small green orange", "one bright orange", 16), "olive": ("a twig tip with tiny cream flowers", "two small light-green olives", "three dark olives on a twig", 14),
         "avocado": ("a twig tip with small yellow-green flowers", "a small light-green avocado", "one dark green pear-shaped avocado", 17), "banana": ("one hanging dark-red banana flower", "a small bunch of green bananas", "a big bunch of yellow bananas", 27)}
assert set(FRUIT) == set(TREES)
_tl = list(TREES)
for _i in range(0, len(_tl), 4):
    _cells, _hh = [], {}
    for _k in _tl[_i:_i + 4]:
        _f, _g, _r, _z = FRUIT[_k]
        for _j, (_ru, _en, _q) in enumerate((("цветок", _f, .85), ("завязь", _g, .62), ("незрелый", f"{_r}, but not ripe yet: a little smaller and still greenish", .86), ("зрелый", _r, 1))):
            _cells.append((f"fruit_{_k}_{_j + 1}", f"{TREES[_k]['name'].lower()}: {_ru}", _en))
            _hh[f"fruit_{_k}_{_j + 1}"] = round(_z * _q, 1)
    sheet("плоды: " + ", ".join(TREES[k]["name"].lower() for k in _tl[_i:_i + 4]), "1:1", 4, 4, _cells, "blossoms and fruit that the game hangs on tree crowns.",
          extra="Every row belongs to one tree: a blossom, a tiny unripe fruit, a fruit that is not ripe yet, a ripe fruit. Every sprite hangs from a short thin stem at its top, with one or two small green leaves at the stem. Big simple shapes with soft light from the upper left; "
          "they stay readable at 20 pixels. No branches.", h=_hh, wmax=24, atlas="fruit", show=f"tree_{_tl[_i]}_y6")
_grow = {"gooseberry": ("a tiny gooseberry cutting with three leaves", "a small low shrub"), "spruce": ("a tiny knee-high spruce seedling", "a small spruce"), "honey_fungus": ("a fresh low tree stump without moss", "the stump with the first moss"),
         "passion": ("a short thin vine at the foot of its wooden post", "the vine has climbed a third of its post"), "banana": ("a small banana shoot with two rolled leaves", "a small banana palm with four leaves"), "hazel": ("three thin hazel twigs with a few leaves", "a small hazel bush")}
for _i in range(0, len(_tl), 4):
    _cells, _hh = [], {}
    for _k in _tl[_i:_i + 4]:
        _s, _y = _grow.get(_k, ("a just planted sapling with a few leaves, tied to a short wooden stake", "a small thin tree with a little crown"))
        _stump = TREES[_k]["shape"] == "stump"
        for _j, (_ru, _en, _q) in enumerate((("саженец", _s, .8 if _stump else .36), ("подросло", _y, .86 if _stump else .52), ("молодое", "the same plant, half grown, light crown", .93 if _stump else .7), ("почти взрослое", "the same plant, almost full-grown, the crown is still a little thin", .97 if _stump else .87))):
            _cells.append((f"tree_{_k}_a{_j + 1}", f"{TREES[_k]['name'].lower()}: {_ru}", f"{_k.replace('_', ' ')}: {_en}"))
            _hh[f"tree_{_k}_a{_j + 1}"] = round(TREE_H[_k] * _q)
    sheet("как растут деревья: " + ", ".join(TREES[k]["name"].lower() for k in _tl[_i:_i + 4]), "1:1", 4, 4, _cells, "young garden trees growing up.", show=" ".join(f"tree_{k}_y6" for k in _tl[_i:_i + 4]), h=_hh, wmax=86, atlas="tree_young",
          extra="Every row is one tree growing from left to right in summer; when it is full-grown it looks like the tree of the same kind in the attached pictures (second row, second sprite there). No blossom, no fruit. Draw every step large in its cell: the game sets the size. "
          "Draw only the tree: no ground, no grass under it.")
block("деревья", "после первого листа ещё {tree_cherry_y1}")

# ================================================================== окрестности и дома, все сезоны окрестностей сразу
year("env_birch", "берёза", "a tall slender birch tree with a white trunk", "long yellow-green catkins and tiny leaves", "leaf", 150, 110, "tree_cherry_y1")
year("env_pine", "сосна", "a tall fluffy pine tree", "light-green candles on the tips", "ever", 165, 110, "tree_cherry_y1")
year("env_bush1", "круглый куст", "a round leafy bush without a trunk", "pink blossom", "leaf", 50, 70, "tree_cherry_y1")
year("env_bush2", "куст с ягодами", "a wide low leafy bush without a trunk", "small white flowers", "leaf", 38, 74, "tree_cherry_y1", "From the end of summer until the end of winter it carries small bright red berries. ")
MEADOW_H = {"deco_tuft1": 16, "deco_tuft2": 13, "deco_tuft3": 26, "deco_daisy": 18, "deco_yellow": 18, "deco_clover": 14, "deco_pebbles": 11, "deco_mushroom": 15}
ENV_H = {"env_bush1": 50, "env_bush2": 38, "env_rock": 40, "env_stump": 34, "env_birch": 150, "env_pine": 165, "env_sign": 56, "env_reeds": 56}
_hs = lambda d, season: {f"{k}!{season}": v for k, v in d.items()}
MEADOW = {
    "spring": [("deco_tuft1", "молодая травка", "a small tuft of very fresh light grass"), ("deco_tuft2", "трава с росой", "a low wide tuft of young grass with dew drops"), ("deco_tuft3", "завитки папоротника", "a few curled young fern shoots"),
               ("deco_daisy", "подснежники", "a little cluster of white snowdrops"), ("deco_yellow", "одуванчики", "a little cluster of yellow dandelions and primroses"), ("deco_clover", "крокусы", "a patch of lilac crocuses"),
               ("deco_pebbles", "камешки со мхом", "three small pebbles with fresh green moss"), ("deco_mushroom", "сморчки", "two little spring morel mushrooms")],
    "autumn": [("deco_tuft1", "сухая травка", "a small tuft of dry straw-coloured grass"), ("deco_tuft2", "трава с листьями", "a low wide tuft of golden grass with two fallen leaves"), ("deco_tuft3", "высокие сухие колоски", "a few tall dry grass blades with fluffy seed heads"),
               ("deco_daisy", "астры", "a little cluster of lilac asters"), ("deco_yellow", "пижма", "a little cluster of dark-yellow tansy flowers"), ("deco_clover", "горка листьев", "a small pile of red, orange and yellow leaves"),
               ("deco_pebbles", "камешки и жёлуди", "three small pebbles, two acorns and a leaf"), ("deco_mushroom", "мухоморы", "two little red fly agarics with white dots")],
    "winter": [("deco_tuft1", "травинки из снега", "a few dry golden grass blades sticking out of a small snow mound"), ("deco_tuft2", "низкий сугробик", "a very low soft snow mound with two grass tips"), ("deco_tuft3", "сухие стебли в инее", "a few tall dry stems with seed heads covered with hoarfrost"),
               ("deco_daisy", "веточка рябины", "a rowan twig with red berries lying on a small snow mound"), ("deco_yellow", "сухоцветы в снегу", "dry flower heads with round snow caps"), ("deco_clover", "замёрзшие листья", "a patch of frosted green leaves in the snow"),
               ("deco_pebbles", "камешки под снегом", "three small stones with snow caps"), ("deco_mushroom", "шишки на снегу", "two pine cones on a small snow mound")]}
ENVS = {
    "spring": [("env_bush1", "цветущий куст", "a round bush with young leaves and pink blossom"), ("env_bush2", "куст с почками", "a wide low bush with light leaves and white flowers"), ("env_rock", "валун с первоцветами", "a big grey mossy boulder with primroses at its foot"),
               ("env_stump", "пень с побегом", "an old tree stump with a fresh green shoot and violets"), ("env_birch", "берёза весной", "a slender birch with a white trunk, small light leaves and catkins"), ("env_pine", "сосна весной", "a tall fluffy pine with light-green young tips"),
               ("env_sign", "указатель с птичкой", "a wooden signpost with one blank arrow board and a small bird on it"), ("env_reeds", "молодые камыши", "a clump of fresh green reeds with yellow irises")],
    "autumn": [("env_bush1", "оранжевый куст", "a round bush with orange and red leaves"), ("env_bush2", "куст с ягодами", "a wide low yellow-olive bush full of dark red berries"), ("env_rock", "валун с листьями", "a big grey mossy boulder with fallen leaves on top"),
               ("env_stump", "пень с опятами", "an old tree stump with honey mushrooms and leaves"), ("env_birch", "золотая берёза", "a slender birch with a white trunk and golden leaves"), ("env_pine", "сосна осенью", "a tall fluffy pine, slightly golden, with cones"),
               ("env_sign", "указатель с листьями", "a wooden signpost with one blank arrow board and a garland of autumn leaves"), ("env_reeds", "сухие камыши", "a clump of dry golden reeds with fluffy brown cattails")],
    "winter": [("env_bush1", "куст под снегом", "a round bush covered with a thick snow cap, some green leaves visible"), ("env_bush2", "куст с ягодами в снегу", "a wide low snowy bush with bright red berries"), ("env_rock", "валун под снегом", "a big grey boulder with a thick snow cap"),
               ("env_stump", "пень под снегом", "an old tree stump with a tall round snow cap"), ("env_birch", "берёза в инее", "a slender birch with a white trunk, bare branches covered with hoarfrost"), ("env_pine", "сосна в снегу", "a tall fluffy pine with heavy snow on every branch"),
               ("env_sign", "указатель под снегом", "a wooden signpost with one blank arrow board and snow on top"), ("env_reeds", "камыши в снегу", "a clump of dry reeds with snow caps on the cattails")]}
HOUSE = {"spring": "tulips and daffodils in the flower boxes, blossoming climbing roses, a birdhouse on the wall", "autumn": "pumpkins and baskets of apples on the porch, red ivy on the wall, fallen leaves on the roof",
         "winter": "a thick rounded layer of snow on the roof, the porch and the window sills, small icicles, a fir wreath on the door, tiny fairy lights along the roof"}
BUILD = {"spring": "blossoming vines, fresh flowers in pots", "autumn": "pumpkins, corn sheaves, fallen leaves on the roof", "winter": "thick rounded snow on the roof, sills and sacks, small icicles, a fir garland"}
SOIL = {"autumn": [("soil_dry", "пашня с опавшими листьями", "freshly dug dry field soil, warm brown, crumbly clods, a few small yellow leaves"), ("soil_wet", "мокрая пашня осенью", "the same soil just watered, much darker, moist, a few wet leaves"),
                   ("soil_used", "после сбора, осень", "the same soil after the harvest, trampled, with dry stubs, straw and leaves"), ("path", "дорожка с листьями", "a garden path of rounded beige flat stones, golden leaves in the joints")],
        "winter": [("soil_dry", "пашня, припорошенная снегом", "dug dark brown soil lightly dusted with snow, the clods are still visible"), ("soil_wet", "оттаявшая мокрая пашня", "the same soil thawed and just watered, dark and moist, tiny remains of snow"),
                   ("soil_used", "после сбора, снег", "the same soil after the harvest, half covered with snow, dry stubs stick out"), ("path", "расчищенная дорожка", "a garden path of rounded beige flat stones cleared of snow, white snow in the joints")]}
_four = (("", "лето"), ("!autumn", "осень"), ("!winter", "зима"), ("!spring", "весна"))
_env = {"env_rock": ("валун", "a big grey mossy boulder"), "env_stump": ("пень", "an old tree stump with a mushroom on its side"), "env_sign": ("деревянный указатель без надписи", "a wooden signpost with one blank arrow board"), "env_reeds": ("камыши", "a clump of reeds with brown cattails")}
sheet("окрестности: валун, пень, указатель, камыши", "1:1", 4, 4, [(n + s, f"{ru}, {t}", ("" if not s else s[1:] + ": ") + (en if not s else next(e for x, _, e in ENVS[s[1:]] if x == n))) for n, (ru, en) in _env.items() for s, t in _four], "scenery around a farm in four seasons.",
      extra="Every row is one and the same object with the same shape and size: summer, autumn, winter, spring.", h={n + s: ENV_H[n] for n in _env for s, _ in _four}, wmax=74, atlas=lambda nm: "env" + ("_" + nm.split("!")[1] if "!" in nm else ""), note="Столбцы: лето, осень, зима, весна.")
MEADOW["summer"] = [("deco_tuft1", "пучок травы", "a small tuft of grass"), ("deco_tuft2", "пучок травы, шире", "a wider low tuft of grass"), ("deco_tuft3", "высокая травинка с колоском", "a few tall thin grass blades with seed heads"), ("deco_daisy", "ромашки", "a little cluster of white daisies"),
                    ("deco_yellow", "жёлтые цветы", "a little cluster of yellow buttercups"), ("deco_clover", "клевер", "a patch of clover with pale lilac flowers"), ("deco_pebbles", "камешки", "three small grey pebbles"), ("deco_mushroom", "грибы", "two little brown-capped mushrooms")]
for _a, _b, _ra, _rb in (("summer", "spring", "лето", "весна"), ("autumn", "winter", "осень", "зима")):
    _suf = lambda s: "" if s == "summer" else "!" + s
    sheet(f"мелочи на лугу: {_ra} и {_rb}", "1:1", 4, 4, [(n + _suf(s), f"{ru} ({t})", en) for s, t in ((_a, _ra), (_b, _rb)) for n, ru, en in MEADOW[s]], "tiny details that are scattered over a meadow.",
          extra=f"Rows 1 and 2 are {_a}, rows 3 and 4 are {_b}. Every sprite is one small thing that stands on the ground, drawn large in its cell. No ground under it" + (", except the little snow mounds that are named." if _b == "winter" else "."),
          h={n + _suf(s): MEADOW_H[n] for s in (_a, _b) for n in MEADOW_H}, wmax=34, atlas=lambda nm: "meadow" + ("_" + nm.split("!")[1] if "!" in nm else ""), note=f"Ряды 1–2: {_ra}, ряды 3–4: {_rb}.")
sheet("домик фермера", "3:2", 3, 1, [
    ("house_1", "маленький домик, уровни 1-9", "level 1: a tiny one-room log cottage with a thick straw roof, one window, a small wooden porch and a stone chimney"),
    ("house_2", "домик побольше, уровни 10-19", "level 2: the same cottage grown bigger, with an attic window, flower boxes, a wider porch and a neat straw roof"),
    ("house_3", "большой дом, уровни 20 и выше", "level 3: the same house, now big and beautiful, two floors, a thick layered straw roof, carved shutters, a balcony with flowers and a lantern")],
      "three upgrade levels of the farmer's house.", extra="Every house stands on a diamond-shaped 2:1 isometric footprint, the porch and the door are on the lower-left wall. The chimney has no smoke.",
      h={"house_1": 158, "house_2": 180, "house_3": 200}, wmax=220, atlas=lambda nm: nm)
sheet("мельница", "3:2", 3, 1, [
    ("mill_f", "мельница спереди, без крыльев", "the windmill from the front, facing the lower-left corner, with a small door and window, WITHOUT any blades; a round wooden hub for the blades sits exactly in the horizontal middle of the tower, one quarter of its height below the top"),
    ("mill_b", "мельница сзади", "the same windmill from behind, facing the upper-left corner, without blades and without a door, with a small back window"),
    ("mill_wings", "отдельно крылья, прямо спереди", "only the four windmill blades with the hub, a symmetrical cross seen exactly from the front, wooden lattice with cream canvas, not attached to anything")],
      "a wooden windmill in separate parts.", extra="The CAMERA rule does not apply to the third sprite: the blades are flat and seen exactly from the front. The windmill is a cozy round wooden tower on a stone base with a small straw cap; it stands on a square isometric footprint. Sacks of flour stand beside the door.",
      h={"mill_f": 172, "mill_b": 172, "mill_wings": 120}, wmax=184, atlas="mill")
sheet("кухня и соковыжималка", "1:1", 2, 2, [
    ("kitchen_f", "летняя кухня спереди", "an open summer kitchen from the front, facing the lower-left corner: brick stove with a pot, a wooden table with vegetables, a tiled red roof on posts"),
    ("kitchen_b", "кухня сзади", "the same summer kitchen from behind, facing the upper-left corner: the brick back wall with a chimney and stacked firewood"),
    ("juicer_f", "соковыжималка спереди", "a juice workshop from the front, facing the lower-left corner: a big wooden fruit press with a barrel and a row of juice bottles, a striped awning, crates of fruit"),
    ("juicer_b", "соковыжималка сзади", "the same juice workshop from behind, facing the upper-left corner: the plank back wall with barrels and empty crates")],
      "two farm buildings, each from the front and from behind.", extra="Every building stands on the same square 2:1 isometric footprint and has the same height. No smoke.",
      h=168, wmax=184, atlas=lambda nm: nm[:-2])
_lit = "the same house with exactly the same shape, size and colours, only the windows and the porch lantern glow warm yellow, as if the lamps inside are on"
sheet("домик фермера: горят окна", "3:2", 3, 1, [(f"house_{i}!lit", f"{ru}, в окнах свет", f"the house of level {i} from the attached picture {pic('house_1')}: {_lit}") for i, ru in
      ((1, "маленький домик"), (2, "домик побольше"), (3, "большой дом"))], "three upgrade levels of the farmer's house with lit windows.", h={"house_1!lit": 158, "house_2!lit": 180, "house_3!lit": 200}, wmax=220, atlas="house_lit",
      extra="The houses are painted in ordinary daylight colours, only the glass and the lantern are bright. No light rays and no glow around the house. The chimney has no smoke.", show="house_1")
_work = [("mill", "мельница", "the windmill without blades, flour dust at the open door, open sacks full of white flour, a small lit window"), ("kitchen", "кухня", "the summer kitchen while cooking: fire in the stove, a bubbling pot, chopped vegetables, a loaf of bread"),
         ("juicer", "соковыжималка", "the juice workshop while working: the press is lowered, juice runs into the barrel, the crates are full of fruit")]
sheet("здания за работой", "3:2", 3, 2, [(f"{k}_{d}!work", f"{ru} за работой, {'спереди' if d == 'f' else 'сзади'}", (f"{e}, front view, facing the lower-left corner" if d == "f" else
      f"the same building from behind, facing the upper-left corner, a little {dict(mill='flour dust', kitchen='firelight in the gaps', juicer='juice on the barrels')[k]}")) for d in "fb" for k, ru, e in _work],
      "farm buildings at work.", extra=f"The buildings are exactly the same as in the attached pictures {pic('mill_f')} and {pic('kitchen_f')}: the same shape, size and colours. The windmill has a round wooden hub for the blades exactly in the "
      "horizontal middle of the tower, one quarter of its height below the top. No smoke, no steam clouds: the game adds them.", h={f"{k}_{d}!work": {"mill_f": 172, "mill_b": 172, "kitchen_f": 175}.get(f"{k}_{d}", 168) for k, *_ in _work for d in "fb"}, wmax=184, atlas="work", show="mill_f kitchen_f")
block("окрестности-и-дома", "{tree_cherry_y1}")

# ================================================================== Иван
person("ivan", IVAN, "Иван")
sheet("Иван: лицо для разговоров", "1:1", 4, 4, [
    ("ivan_face_smile", "улыбается", "calm warm closed-mouth smile, looking at the viewer"), ("ivan_face_blink", "моргнул", "the same calm smile, eyes closed"), ("ivan_face_talk", "говорит", "the same pose, talking, the mouth is a little open"), ("ivan_face_talk2", "говорит, рот шире", "the same pose, talking, the mouth is wide open"),
    ("ivan_face_point", "совет, палец вверх", "giving advice, one finger pointing up, closed-mouth smile"), ("ivan_face_point2", "совет, говорит", "the same finger pointing up, talking"), ("ivan_face_show", "показывает рукой", "one open hand shows something to the side"), ("ivan_face_wink", "подмигнул, большой палец", "winking, thumbs up"),
    ("ivan_face_happy", "смеётся", "laughing with joy, eyes closed"), ("ivan_face_yes", "ура, кулаки вверх", "cheering, both fists raised"), ("ivan_face_think", "задумался", "thinking, a hand at the chin, looking up"), ("ivan_face_idea", "придумал", "a bright idea, wide eyes, a finger raised"),
    ("ivan_face_wow", "удивился", "pleasantly surprised, wide open eyes, the mouth is a small circle"), ("ivan_face_sad", "сочувствует", "a little worried, raised inner eyebrows"), ("ivan_face_sleepy", "зевает", "yawning, a hand near the mouth, sleepy eyes"), ("ivan_face_bye", "машет", "waving goodbye with an open palm")],
      "emotions of the helper Ivan, waist-up portraits for dialogues.", camera=False, h=128, atlas="ivan_faces", show="ivan_stand_f1",
      extra=f"CHARACTER: {IVAN} Exactly the same character as in the attached picture {pic('ivan_stand_f1')}. Every portrait shows him from the waist up, slightly turned to the right, with the same size and place of the head and the same clothes. "
      "The cat ears are fully visible. The body is cut by a clean straight line at the bottom. The first four portraits differ only in the eyes and the mouth.")
block("иван", "{ivan_stand_f1}")

# ================================================================== Кукусик, ворона, жаба
_pet_leg = lambda a, b, ra, rb: [(f"{ra} передняя впереди", f"the {a} front paw and the {b} hind paw are far in front"), ("лапы на земле", "these paws are flat on the ground"), ("тело ниже", "the body is at its lowest, the ears swing down"), (f"{rb} отрывается", f"the {b} front paw leaves the ground"),
                                 ("лапы рядом", "the paws pass each other"), ("тело выше", "the body rises, the ears swing up"), (f"{rb} тянется вперёд", f"the {b} front paw reaches forward"), (f"{rb} почти на земле", f"the {b} front paw is about to land")]
for _d in "fb":
    sheet(f"Кукусик: идёт, {'лицом' if _d == 'f' else 'со спины'}", "1:1", 4, 4, [(f"pet_walk_{_d}{i + 1}", ru, en) for i, (ru, en) in enumerate(_pet_leg("left", "right", "левая", "правая") + _pet_leg("right", "left", "правая", "левая"))],
          "one full walk cycle of a small pet, 16 frames of animation.", seq=[16], anim=(FRONT if _d == "f" else BACK) + "\n\n" + FILM, h=40, atlas=f"pet_walk_{_d}", show="" if _d == "f" else "pet_walk_f1",
          extra=f"CHARACTER: {PET}" + ("" if _d == "f" else f" Exactly the same pet as in the attached picture {pic('pet_walk_f1')}.") + " The pet walks on four legs, the fluffy tail and the ears swing softly. Frame 16 leads back to frame 1.", note="Кадры читаются как текст.")


def rows4(title, en, char, prefix, rows, h, atlas, show="", extra="", view="", wmax=None):
    """Четыре коротких движения по четыре кадра. rows: (имя, вид, по-русски, четыре кадра по-английски)."""
    cells = [(f"{prefix}_{act}_{d}{i + 1}", f"{ru}, кадр {i + 1}" + ("" if d == "f" else ", со спины"), ("from behind: " if d == "b" else "") + e) for act, d, ru, fr in rows for i, e in enumerate(fr)]
    sheet(title, "1:1", 4, 4, cells, en, seq=[4, 4, 4, 4], h=h, wmax=wmax, atlas=atlas, show=show, anim=(view or "VIEW: front three-quarter view, facing the lower-left corner, the face is visible.") + "\n\n" + ROWS4, extra=f"CHARACTER: {char} {extra}".strip(),
          note="В каждом ряду одно движение.")


_same = f"Exactly the same pet as in the attached picture {pic('pet_walk_f1')}."
rows4("Кукусик: сидит, ест, радуется, спит", "life of a small pet, four movements.", PET, "pet", [
    ("sit", "f", "сидит", ("sitting upright and calm", "the same, eyes closed, blinking", "the same, one ear flicks and the head tilts", "the same, the tail is swished to the other side")),
    ("eat", "f", "ест", ("the head goes down to a small wooden bowl", "eating from the bowl", "eating, the head is moved a little", "the head is up, licking the lips")),
    ("happy", "f", "радуется", ("crouching before a jump, big smile", "jumping, all paws are off the ground, ears up", "at the top of the jump, eyes closed with joy", "landing softly, the ears fall down")),
    ("sleep", "f", "спит", ("curled up, falling asleep, eyes half closed", "sleeping, breathing in", "sleeping, breathing out, a little flatter", "sleeping, one ear twitches"))], 40, "pet", "pet_walk_f1", _same)
rows4("Кукусик: умывается, тянется, играет, сидит спиной", "life of a small pet, four movements.", PET, "pet", [
    ("wash", "f", "умывается", ("sitting, one front paw is lifted to the mouth", "licking the paw", "rubbing the ear with the paw", "the ear springs back, pleased face")),
    ("stretch", "f", "потягивается", ("standing on four paws", "the front paws slide forward, the back goes down", "a long stretch, the bottom is up, yawning", "standing up again")),
    ("play", "f", "играет", ("crouching, looking up at something in the air", "wiggling, ready to jump", "jumping up on the hind legs, front paws in the air", "sitting and looking around, puzzled and cute")),
    ("sit", "b", "сидит спиной", ("sitting", "the tail is swished to the left", "the tail is swished to the right", "one ear flicks"))], 40, "pet", "pet_walk_f1", _same,
      view="VIEW: rows 1, 2 and 3 are front three-quarter view, facing the lower-left corner, the face is visible. Row 4 is seen from behind, facing the upper-left corner, no face.")
_fly = ("flying, wings raised high", "flying, wings spread level", "flying, wings down", "flying, wings halfway up")
_mix = "VIEW: rows 1, 2 and 3 are front three-quarter view, facing the lower-left corner, the face is visible. Row 4 is seen from behind, facing the upper-left corner, no face."
rows4("ворона", "a cheeky crow, four movements.", "a small round cheeky crow, dark blue-grey feathers, strong grey beak, one messy tuft on the head, naughty eyes.", "crow", [
    ("sit", "f", "сидит", ("sitting with folded wings", "the same, eyes closed", "the head is tilted, looking naughty", "ruffling the feathers")),
    ("peck", "f", "клюёт", ("the head goes down", "pecking at the ground", "pecking, the tail is up", "the head is up, a tiny leaf in the beak")),
    ("fly", "f", "летит", _fly), ("fly", "b", "улетает", _fly)], 34, "crow", view=_mix)
rows4("жаба", "a funny toad, four movements.", "a small fat green toad with a lighter belly, big round eyes on top of the head and a wide mouth.", "toad", [
    ("sit", "f", "сидит", ("sitting calmly", "the same, eyes closed", "looking to the side", "the throat moves a little")),
    ("croak", "f", "квакает", ("the throat begins to swell", "croaking with a big inflated throat", "the throat is the biggest, mouth open", "the throat gets smaller")),
    ("jump", "f", "прыгает", ("crouching low before a jump", "taking off, hind legs push", "in the air, legs stretched out", "landing on the front legs")),
    ("jump", "b", "упрыгивает", ("crouching low before a jump", "taking off, hind legs push", "in the air, legs stretched out", "landing on the front legs"))], 26, "toad", view=_mix)
block("кукусик-ворона-жаба", "после первого листа ещё {pet_walk_f1}")

# ================================================================== животные: по 32 кадра на каждого
ANIMAL_EN = {
    "foal": ("a small chestnut-brown foal with a short fluffy ginger mane and long legs", 50), "hen": ("a plump white hen with a red comb", 36),
    "cow": ("a friendly white cow with black spots, short horns, a pink muzzle and a small bell", 58), "goat": ("a small cream-white goat with little horns and a beard", 44),
    "mouse": ("a chubby grey mouse with huge round ears that always holds a small piece of yellow cheese", 34), "parrot": ("a bright red parrot with yellow and blue wings standing on the ground", 38),
    "goose": ("a grey goose with a long neck and an orange beak", 46), "swan": ("a graceful white swan with a curved neck and an orange beak, standing on short legs", 46),
    "peacock": ("a bright blue peacock with a big open green-blue fan tail", 62), "turtle": ("a big friendly turtle with a patterned brown shell", 42),
    "raccoon": ("a chubby grey raccoon with a dark eye mask and a striped ring tail", 46), "dapple": ("a strong light-grey dappled horse with a dark-grey mane", 70),
    "lion": ("a kind lion with a big fluffy brown mane", 60), "turkey": ("a plump brown turkey with a fan tail and a red wattle", 50),
    "pig": ("a round pale peach-pink pig with floppy ears and a curly tail", 42), "ostrich": ("an ostrich with fluffy black feathers, white wing tips and a long neck", 78),
    "horse": ("a strong dark-brown horse with a black mane and a white blaze", 70)}
assert set(ANIMAL_EN) == set(ANIMALS)
_step = (("ноги врозь", "the legs are far apart, one front leg reaches forward"), ("вес вниз", "the weight goes down onto the front leg"), ("ноги сходятся", "the legs pass each other"), ("тело выше", "the body is at its highest, the other front leg swings forward"),
         ("ноги врозь, другая впереди", "the legs are far apart, the other front leg reaches forward"), ("вес вниз", "the weight goes down onto that leg"), ("ноги сходятся", "the legs pass each other"), ("тело выше", "the body is at its highest, the first leg swings forward again"))
for _k, _v in ANIMALS.items():
    _d, _h = ANIMAL_EN[_k]
    _n = _v["name"].lower()
    _bird = _k in ("hen", "parrot", "goose", "swan", "peacock", "turkey", "ostrich")
    sheet(f"животное: {_n}, идёт", "1:1", 4, 4, [(f"animal_{_k}_walk_{d}{i + 1}", ru + ("" if d == "f" else ", со спины"), ("from behind: " if d == "b" else "") + (en.replace("one front leg", "one leg").replace("the other front leg", "the other leg").replace("the front leg", "that leg") if _bird else en)) for d in "fb" for i, (ru, en) in enumerate(_step)],
          "walk cycle of one farm animal.", seq=[8, 8], h=_h, atlas=f"animal_{_k}", extra=f"CHARACTER: {_d}. The same animal in all cells.", note="Ряды 1–2 лицом, ряды 3–4 со спины.",
          anim="ANIMATION: two smooth walk cycles of 8 frames, read like text. Rows 1 and 2 are seen from the front: front three-quarter view, facing the lower-left corner, the face is visible. Rows 3 and 4 are seen from behind: back three-quarter view, facing the upper-left "
          "corner, only the back, the tail and the back of the head are visible, no face. Neighbouring frames differ only a little, frame 8 leads back to frame 1. The animal has exactly the same size, proportions and colours in all 16 frames; the feet stand on the same level within a row.")
    rows4(f"животное: {_n}, живёт", "life of one farm animal, four movements.", f"{_d}.", f"animal_{_k}", [
        ("idle", "f", "стоит", ("standing calmly", "the same, eyes closed, blinking", "the head is turned to the side, looking around", "the tail is swished and " + ("the feathers are ruffled" if _bird else "one ear flicks"))),
        ("eat", "f", "ест", ("the head goes down", "the head is at the ground, eating", "eating, the head is moved a little", "the head is halfway up, chewing with a happy look")),
        ("happy", "f", "радуется", ("crouching a little before a jump, happy face", "jumping, all feet are off the ground", "at the top of the jump, eyes closed with joy", "landing softly")),
        ("sleep", "f", "спит", ("lying down, eyes half closed", "lying and sleeping, breathing in", "lying and sleeping, breathing out, a little flatter", "lying and sleeping, " + ("one feather moves" if _bird else "one ear twitches")))],
          _h, f"animal_{_k}", f"animal_{_k}_walk_f1", f"Exactly the same animal as in the attached picture {pic(f'animal_{_k}_walk_f1')}. Do not draw any food on the ground.")
block("животные")

# ================================================================== значки
UI = [("shop", "магазин", "a shop: green sprouts next to a stack of gold coins"), ("store", "склад", "a wooden storage chest"), ("bank", "банк", "a big gold coin with a wheat ear"),
      ("coin", "монета", "one simple gold coin"), ("stylist", "стилист", "a mannequin head with dark hair and a red scarf"), ("quest", "квесты", "a green notebook with a list"),
      ("gift", "подарок", "a red gift box with a white bow"), ("award", "награды", "a golden trophy cup"), ("gem", "бриллиант", "a sparkling light-blue diamond"), ("heart", "сердце", "a glossy red heart"),
      ("fuel", "канистра топлива", "a red fuel can"), ("hand", "рука", "an open cartoon hand pointing up with one finger"), ("shovel", "лопата", "a shovel with a wooden handle"),
      ("water", "лейка", "a shiny orange copper watering can"), ("fert", "удобрение", "a canvas sack with a green leaf mark"), ("move", "переставить", "a brown four-way arrow cross"),
      ("remove", "убрать", "a cardboard box with a red arrow pointing down into it"), ("people", "соседи", "three smiling heads side by side"), ("save", "сохранить", "a red floppy disk"),
      ("home", "домой", "a small house with a red roof"), ("plus", "ближе", "a magnifying glass with a plus"), ("minus", "дальше", "a magnifying glass with a minus"),
      ("gear", "настройки", "a brown gear"), ("eye", "спрятать интерфейс", "an open cartoon eye"), ("lock", "замок", "a golden padlock"), ("drop", "капля", "a blue water drop"),
      ("rotate", "повернуть", "a green circular arrow"), ("helper", "Помощник", "a straw hat above two crossed garden tools"), ("frame", "рамка выделения", "a dashed square selection frame with a cursor arrow"),
      ("cancel", "отменить очередь", "a checklist with a red cross over it"), ("sound", "звук", "a loudspeaker with sound waves"), ("music", "музыка", "two golden musical notes")]
for _i in (0, 16):
    sheet(f"значки интерфейса, часть {_i // 16 + 1}", "1:1", 4, 4, [(f"ui_{k}", ru, en) for k, ru, en in UI[_i:_i + 16]], "interface icons.", camera=False,
          extra="Every icon is one simple bold object seen from the front, clearly readable at 32 pixels, all icons have the same visual size.", h=40, wmax=40, atlas="ui")
CROP_ITEM = {"radish": "a bunch of pink-red radishes", "potato": "three potatoes", "tomato": "two red tomatoes", "pepper": "a yellow bell pepper", "corn": "a corn cob", "carrot": "two orange carrots",
             "cabbage": "a cabbage head", "pea": "an open pea pod", "strawberry": "two strawberries", "zucchini": "two zucchini", "chili": "three red chili peppers", "cucumber": "two cucumbers",
             "broccoli": "a broccoli head", "raspberry": "three raspberries", "pumpkin": "an orange pumpkin", "onion": "two golden onions", "melon": "a yellow melon with a slice", "beet": "two burgundy beets with leaves",
             "daisy": "a white daisy", "watermelon": "a watermelon with a red slice", "eggplant": "an eggplant", "violet": "a little bunch of violets", "sunflower": "a sunflower head", "grape": "a bunch of purple grapes",
             "blackberry": "three blackberries", "tea": "a sprig of fresh tea leaves", "blueberry": "a handful of blueberries", "wheat": "a small sheaf of wheat", "orchid": "a pastel-pink orchid flower",
             "cane": "three pieces of sugar cane", "rice": "a small wooden bowl of white rice", "asparagus": "a tied bunch of asparagus", "rose": "a red rose", "bean": "red speckled beans with a pod",
             "red_onion": "two dark-red onions", "tulip": "a yellow tulip", "gerbera": "an orange gerbera flower"}
TREE_ITEM = {"cherry": "a pair of cherries with a leaf", "pomegranate": "a pomegranate cut open", "pear": "a pear", "apple": "a red apple", "plum": "two plums", "buckthorn": "a twig with orange sea buckthorn berries",
             "lemon": "a lemon with a half", "lime": "a lime with a half", "gooseberry": "three gooseberries", "spruce": "two brown spruce cones", "apricot": "two apricots", "hazel": "three hazelnuts",
             "grapefruit": "a grapefruit with a pink half", "honey_fungus": "a bunch of honey mushrooms", "oak": "two acorns with an oak leaf", "passion": "a passion fruit cut open", "orange": "an orange with a slice",
             "olive": "three olives with a twig", "avocado": "an avocado cut in half", "banana": "a bunch of bananas"}
ANIMAL_ITEM = {"foal": "a small shiny steel horseshoe", "hen": "three white eggs", "cow": "a glass bottle of milk", "goat": "a wheel of white goat cheese", "mouse": "a pile of yellow cheese crumbs", "parrot": "a bright red-yellow-blue feather",
               "goose": "a fluffy pile of grey down", "swan": "a fluffy pile of snow-white down", "peacock": "a peacock feather with an eye", "turtle": "a pearl in an open shell", "raccoon": "a little treasure: a shiny key and a button",
               "dapple": "a golden horseshoe", "lion": "a lock of golden-brown lion mane tied with a ribbon", "turkey": "two speckled eggs", "pig": "three dark truffles", "ostrich": "one huge cream ostrich egg", "horse": "a big iron horseshoe"}
RECIPE_ITEM = {"cornmeal": "a small sack of yellow cornmeal", "flour": "a sack of white wheat flour with an ear of wheat", "rice_flour": "a small bag of rice flour with rice grains", "sugar": "a bowl of brown cane sugar cubes",
               "soup": "a clay bowl of hot vegetable soup", "jam": "a jar of strawberry jam", "pickles": "a glass jar of pickled cucumbers", "ragout": "a clay pot of vegetable stew", "tomato_juice": "a glass of tomato juice",
               "kefir": "a white bottle of kefir", "pumpkin_juice": "a glass of orange pumpkin juice", "melon_juice": "a glass of red watermelon juice", "grape_juice": "a glass of dark purple grape juice"}
_items = [(f"item_{k}", CROPS[k]["name"], CROP_ITEM[k]) for k in CROPS] + [(f"item_#{k}", TREES[k]["product"], TREE_ITEM[k]) for k in TREES] + \
         [(f"item_@{k}", ANIMALS[k]["product"], ANIMAL_ITEM[k]) for k in ANIMALS] + [(f"item_${k}", RECIPES[k]["name"], RECIPE_ITEM[k]) for k in RECIPES] + \
         [("item_basket", "пустая корзина", "an empty wicker basket")]
for _i in range(0, len(_items), 16):
    _part = _items[_i:_i + 16]
    sheet(f"значки продуктов, часть {_i // 16 + 1}", "1:1" if len(_part) == 16 else "3:2", 4, len(_part) // 4, _part, "icons of farm products.", camera=False,
          extra="Every icon is one appetizing product seen from the front and slightly from above, clearly readable at 40 pixels, all icons have the same visual size.", h=56, wmax=56, atlas=f"items{_i // 16 + 1}")
sheet("значки: сезоны и погода", "3:2", 4, 3, [("ui_spring", "весна", "a pink apple blossom"), ("ui_summer", "лето", "a smiling yellow sunflower"), ("ui_autumn", "осень", "a red-orange maple leaf"), ("ui_winter", "зима", "a light-blue snowflake"), ("ui_sun", "ясно", "a golden sun"), ("ui_cloud", "облачно", "a fluffy white cloud"),
    ("ui_rain", "дождь", "a blue-grey cloud with rain drops"), ("ui_snow", "снег", "a white cloud with snowflakes"), ("ui_wind", "ветер", "two curled wind lines with a flying leaf"), ("ui_moon", "ночь", "a crescent moon with two stars"), ("ui_sunset", "вечер", "an orange sun setting behind a green hill"), ("ui_calendar", "по календарю", "a tear-off calendar page without any text")],
      "interface icons.", camera=False, extra="Every icon is one simple bold object seen from the front, clearly readable at 32 pixels, all icons have the same visual size.", h=40, wmax=40, atlas="ui_season")
block("значки", "после первого листа ещё {ui_shop}")

# ================================================================== техника, украшения, живность, эффекты, портреты
TR = {"dig": ("Трактор-плуг", "a small red tractor with a steel plough at the back", "the plough is lowered"), "sow": ("Сеялка", "a small blue tractor with a wooden seed hopper at the back", "the seeder is lowered"),
      "water": ("Поливалка", "a small turquoise tractor with a water barrel and a spray bar at the back", "the spray bar is unfolded, no water drawn"), "harvest": ("Комбайн", "a small green combine harvester with a yellow reel in front", "the reel is lowered and turned")}
for _k, (_ru, _e, _w) in TR.items():
    _roll = ("rolling, the wheels are turned a little", "rolling, the wheels are turned further, the body bounces up", "rolling, the wheels are turned further still", "rolling, the wheels are almost back, the body bounces down")
    rows4(f"{_ru.lower()}: едет и работает", "one toy-like cute farm machine without a driver, four movements.", f"{_e}. The same machine in all cells.", f"tractor_{_k}", [
        ("drive", "f", "едет", _roll), ("work", "f", "работает", tuple(f"working: {_w}; {x}" for x in _roll)), ("drive", "b", "едет", _roll), ("work", "b", "работает", tuple(f"working: {_w}; {x}" for x in _roll))], 62, f"tractor_{_k}", "" if _k == "dig" else "tractor_dig_drive_f1",
          view="VIEW: rows 1 and 2 are front three-quarter view, driving towards the lower-left corner. Rows 3 and 4 are seen from behind, back three-quarter view, driving towards the upper-left corner.")
sheet("украшения, часть 1", "3:2", 4, 2, [
    ("decor_flowers", "клумба", "a small round flower bed with mixed bright flowers and a stone rim"), ("decor_hay", "стог сена", "a big round golden haystack"), ("decor_bush", "кустик", "a neatly trimmed round green bush with small flowers"),
    ("decor_lamp", "фонарь", "an old-fashioned garden lantern on a post"), ("decor_pond", "прудик", "a small round pond with stones around it, a water lily and a duck toy"), ("decor_well", "колодец", "a stone well with a wooden roof and a bucket"),
    ("decor_balloons", "воздушные шары", "a bunch of colorful balloons tied to a small peg"), ("decor_fountain", "фонтан без струй", "a round two-tier stone fountain with calm water, without any water jets")],
      "garden decorations.", h={"decor_flowers": 36, "decor_hay": 66, "decor_bush": 38, "decor_lamp": 88, "decor_pond": 48, "decor_well": 84, "decor_balloons": 92, "decor_fountain": 78},
      wmax={"decor_flowers": 46, "decor_pond": 92, "decor_fountain": 88, "decor_hay": 84}, atlas="decor1")
sheet("украшения, часть 2", "3:2", 4, 2, [
    ("decor_bench_f", "скамейка спереди", "a wooden garden bench from the front, facing the lower-left corner"), ("decor_bench_b", "скамейка сзади", "the same bench from behind, facing the upper-left corner"),
    ("decor_scarecrow_f", "пугало спереди", "a funny friendly scarecrow with a pumpkin head and a patched coat, facing the lower-left corner"), ("decor_scarecrow_b", "пугало сзади", "the same scarecrow from behind"),
    ("decor_gnome_f", "гном спереди", "a garden gnome with a red hat and a white beard, facing the lower-left corner"), ("decor_gnome_b", "гном сзади", "the same garden gnome from behind"),
    ("decor_fence", "секция забора, прямо спереди, плоская", "one fence section, flat and seen EXACTLY from the front, not isometric: one wooden post in the middle and two horizontal planks that go to the left and right ends at the same height"),
    ("decor_barrel", "бочка", "a wooden rain barrel full of water with iron hoops")],
      "garden decorations, some from the front and from behind.", extra="The CAMERA rule does not apply to the fence section: it is flat, strictly horizontal and seen exactly from the front.", h={"decor_bench_f": 42, "decor_bench_b": 42, "decor_scarecrow_f": 76, "decor_scarecrow_b": 76, "decor_gnome_f": 50, "decor_gnome_b": 50, "decor_fence": 36, "decor_barrel": 40},
      wmax={"decor_bench_f": 66, "decor_bench_b": 66}, atlas="decor2")
sheet("украшения, часть 3", "3:2", 4, 2, [
    ("decor_pinwheel", "вертушка: столбик без крыльев", "the post of a garden pinwheel with two leaves painted on it, WITHOUT the wheel"), ("decor_pinwheel_wings", "отдельно крылья вертушки, прямо спереди", "only the colorful eight-petal pinwheel wheel, a symmetrical circle seen exactly from the front"),
    ("decor_campfire", "костёр без огня", "a campfire place: logs in a ring of stones, WITHOUT any fire or smoke"), ("decor_birdhouse", "скворечник", "a cute wooden birdhouse on a tall post"),
    ("decor_cart_f", "тележка с цветами спереди", "a small wooden cart full of flowers, facing the lower-left corner"), ("decor_cart_b", "тележка сзади", "the same flower cart from behind, facing the upper-left corner"),
    ("decor_snowman_f", "снеговик спереди", "a cheerful snowman with a carrot nose, a red scarf and a bucket on the head, facing the lower-left corner"), ("decor_snowman_b", "снеговик сзади", "the same snowman from behind")],
      "garden decorations.", extra="The CAMERA rule does not apply to the pinwheel wheel: it is flat and seen exactly from the front.", h={"decor_pinwheel": 50, "decor_pinwheel_wings": 34, "decor_campfire": 28, "decor_birdhouse": 84, "decor_cart_f": 50, "decor_cart_b": 50, "decor_snowman_f": 62, "decor_snowman_b": 62},
      wmax={"decor_cart_f": 70, "decor_cart_b": 70}, atlas="decor3")
_b = [("оранжевая", "an orange"), ("голубая", "a light-blue"), ("жёлтая", "a yellow"), ("белая", "a white")]
sheet("бабочки", "1:1", 4, 4, [(f"butterfly{i + 1}_{s + 1}", f"{ru} бабочка, {r}", f"{en} butterfly, {e}") for i, (ru, en) in enumerate(_b) for s, (r, e) in enumerate((("крылья раскрыты", "wings wide open"), ("крылья приподняты", "wings half raised"), ("крылья сложены вверху", "wings closed above the body"),
      ("крылья опускаются", "wings half lowered")))], "small butterflies, four frames of the wing beat each.", extra="Every row is one and the same butterfly with the same size of the body.", h=16, wmax=18, atlas="bugs", note="В ряду одна бабочка.")
sheet("пчела, стрекоза, воробей", "1:1", 4, 4, [(f"bee_{i + 1}", f"пчела, {r}", f"a round cute bee, {e}") for i, (r, e) in enumerate((("крылья вверху", "wings up"), ("крылья в стороны", "wings level"), ("крылья внизу", "wings down"), ("крылья в стороны", "wings level, the body is tilted a little")))] +
      [(f"dragonfly_{i + 1}", f"стрекоза, {r}", f"a turquoise dragonfly, {e}") for i, (r, e) in enumerate((("крылья вверху", "wings up"), ("крылья в стороны", "wings level"), ("крылья внизу", "wings down"), ("крылья в стороны", "wings level, the tail is bent a little")))] +
      [("sparrow_sit_f1", "воробей сидит", "a tiny round brown sparrow with a cream belly, sitting"), ("sparrow_sit_f2", "воробей смотрит вбок", "the same sparrow, the head is turned"), ("sparrow_peck_f1", "воробей клюёт", "the same sparrow, the head is down, pecking"), ("sparrow_peck_f2", "воробей поднял зерно", "the same sparrow with a seed in the beak")] +
      [(f"sparrow_fly_f{i + 1}", "воробей летит", f"the same sparrow {e}") for i, e in enumerate(_fly)], "small flying creatures.", h=16, wmax=20, atlas="bugs", extra="Every row belongs to one creature with the same size of the body.")
FX = [("drop", "капля", "one water drop", 12), ("splash1", "брызги, начало", "a small water splash", 16), ("splash2", "брызги, шире", "a wider water splash crown", 20), ("dust1", "пыль", "a small beige dust puff", 20),
      ("dust2", "пыль, больше", "a bigger beige dust puff", 28), ("smoke1", "дым", "a small round pale-grey smoke puff", 22), ("smoke2", "дым, больше", "a bigger pale-grey smoke puff", 32), ("heart", "сердечко", "a small red heart", 16),
      ("star", "звёздочка", "a golden star", 18), ("spark", "искра", "a white-yellow four-pointed sparkle", 16), ("leaf1", "листик", "a green leaf", 12), ("leaf2", "жёлтый листик", "a yellow leaf", 12),
      ("petal1", "розовый лепесток", "a pale pink petal", 9), ("petal2", "белый лепесток", "a white petal", 9), ("feather", "пёрышко", "a dark-grey feather", 16), ("clod1", "комок земли", "a small clod of brown soil", 10),
      ("clod2", "два комка земли", "two tiny clods of brown soil", 10), ("ripple1", "круг на воде, малый", "a small flat oval water ripple ring", 10), ("ripple2", "круг на воде, большой", "a larger flat oval water ripple ring", 16), ("zzz", "сон", "three small light-blue letters Z rising up", 22),
      ("confetti1", "красное конфетти", "a curled red confetti ribbon", 12), ("confetti2", "жёлтое конфетти", "a small yellow paper confetti piece", 10), ("confetti3", "голубое конфетти", "a small light-blue paper confetti piece", 10), ("coin1", "монета анфас", "a gold coin from the front", 16),
      ("coin2", "монета вполоборота", "the same gold coin turned halfway", 16), ("coin3", "монета ребром", "the same gold coin seen from its edge", 16), ("seed", "семечко", "one light-brown seed", 7), ("flame1", "огонь, кадр 1", "a small campfire flame", 34),
      ("flame2", "огонь, кадр 2", "the same flame leaning left", 34), ("flame3", "огонь, кадр 3", "the same flame leaning right", 34), ("jet", "струя фонтана", "a fountain water jet that rises and falls to both sides like a small umbrella", 34), ("note", "нота", "one golden musical note", 16)]
for _i in (0, 16):
    sheet(f"эффекты, часть {_i // 16 + 1}", "1:1", 4, 4, [(f"fx_{k}", ru, en) for k, ru, en, _ in FX[_i:_i + 16]], "small effect sprites.", camera=False,
          extra="Every sprite is one simple shape with clean solid edges, big in its cell, not blurry.",
          h={f"fx_{k}": h for k, _, _, h in FX}, atlas="fx")
SHEETS[-1]["prompt"] = SHEETS[-1]["prompt"].replace("no text, no numbers,", "no text except the letters Z in the cell where they are requested, no numbers,")
sheet("огонь: 16 кадров", "1:1", 4, 4, [(f"flame_{i + 1}", f"кадр {i + 1}", f"the flame {e}") for i, e in enumerate((
    "is low and wide", "grows in the middle", "is taller, the tip leans a little left", "is tall, the tip leans left", "is tall and thin, two tongues", "leans left, a small tongue on the right", "straightens up", "is wide, three tongues",
    "is lower, the tip leans a little right", "grows, the tip leans right", "is tall, leans right", "is tall and thin, a small tongue on the left", "straightens up, wide", "is lower, two tongues", "is low, three small tongues", "is low and wide again"))],
      "one small campfire flame, 16 frames of animation.", camera=False, extra="It is one and the same cosy fire burning without a break, read like text; frame 16 leads back to frame 1. Orange outside, golden inside, cream in the middle. Solid clean edges. No logs, no smoke, no sparks, no glow around it.", seq=[16],
      anim="ANIMATION: neighbouring frames differ only a little, the width of the bottom stays the same.", h=30, wmax=26, atlas="flame", note="Кадры читаются как текст.")
_faces = {"Баба Нюра": "a kind old woman in a flowered headscarf", "Дядя Коля": "a cheerful middle-aged man with a moustache and a flat cap", "Анечка": "a little girl with two blond pigtails and ribbons", "Фермер Гоша": "a sturdy farmer with a red beard and a straw hat",
          "Тётя Люда": "a plump smiling woman with curly red hair", "Серёга": "a young man with short blond hair and a tracksuit jacket", "Маришка": "a young woman with a long dark braid", "Дед Матвей": "an old man with a long white beard and a fur-flap hat",
          "Оксана": "a black-haired woman with a flower wreath", "Петрович": "a grey-haired man with glasses and a checked shirt", "Леночка": "a young woman with a blond bob and a blue hairband", "Валентин": "an elegant man with dark hair and a bow tie",
          "Тётя Зина": "a woman with a high bun, big earrings and an apron", "Стасик": "a freckled boy with messy ginger hair", "Ирина К.": "a business-like woman with glasses and brown hair", "Толик": "a round-faced man in a blue baseball cap",
          "Бабушка Вера": "an old woman with white hair in a bun and round glasses", "Юлька": "a teenage girl with short violet hair and headphones", "Михалыч": "a tanned man with grey stubble and a sailor-striped shirt", "Светлана": "a woman with long wavy blond hair",
          "Артёмка": "a little boy in a green cap with a missing tooth", "Дядя Женя": "a bald man with a big smile and a neckerchief"}
assert set(_faces) == set(NEIGHBOURS)
_por = [(f"face_{i}", n, _faces[n]) for i, n in enumerate(NEIGHBOURS)] + [("face_boy", "портрет игрока, фермер", "the main farmer: short dark hair, straw hat, green shirt, blue denim overalls"),
                                                                         ("face_girl", "портрет игрока, фермерша", "the farm girl: two short dark braids, straw hat, green shirt, blue denim overall dress")]
for _i in (0, 12):
    sheet(f"портреты, часть {_i // 12 + 1}", "3:2", 4, 3, _por[_i:_i + 12], "head-and-shoulders portraits of friendly villagers.", camera=False,
          extra="Every portrait shows the head and shoulders from the front, slightly turned to the left, a warm friendly smile, big head in the same cartoon proportions. The shoulders are cut by a clean smooth curve at the bottom.", h=64, wmax=64, atlas="faces")
block("техника-украшения-эффекты-портреты")

# ================================================================== фермерша
person("girl", GIRL, "фермерша")
block("фермерша", "{farmer_stand_f1}, после первого листа ещё {girl_stand_f1}")
stage("Лето и весь год деревьев", "полностью нарисованная игра: плавные движения, рост растений в 16 шагов, деревья, которые меняются круглый год, вечер")
SUMMER = len(SHEETS)


# ================================================================== другие сезоны
def variant(cells, season):
    return [(f"{n}!{season}", ru, en) for n, ru, en in cells]


def season_nature(season):
    ru, adj, _ = SEASON[season]
    for key in ("cover", "horizon"):
        for eve in (False, True):
            scene(key, season, eve)
    col = {"spring": "#B9C77C", "autumn": "#C6B679", "winter": "#EEF0F5"}[season]
    what = {"spring": "A soft short young lawn in one fresh light spring green", "autumn": "A soft short autumn lawn in one calm straw-olive colour", "winter": "Smooth soft fresh snow with very gentle pale blue waves, one calm warm white"}[season]
    sheet(f"{'снег' if season == 'winter' else 'трава'}: {ru}", "1:1", 1, 1, [(f"grass_{season}", "бесшовная текстура, вид сверху", "")], f"Seamless tileable {'snow' if season == 'winter' else 'grass'} texture for a farm game.", mode="whole", camera=False, season=season, show="grass",
          extra=f"VIEW: strictly from directly above, flat lighting. {what}, close to {col}, with very subtle painted details and tiny tone variations. Perfectly even: no big spots, no flowers, no leaves, no stones, no paths, no tracks, no shadows, "
          "no vignette, no darker or lighter areas. The left edge continues the right edge and the top edge continues the bottom edge, so that copies placed side by side show no seams. The texture fills the whole picture.")
    if season in SOIL:
        sheet(f"земля: {ru}", "1:1", 2, 2, variant(SOIL[season], season), "four square ground tiles seen from directly above.", mode="flat", camera=False, season=season, show="soil_dry",
              extra="VIEW: strictly top-down, looking straight at the ground, flat even lighting. Every tile is a perfect square with straight sharp edges, filled edge to edge with an even texture; no border, no rim, no perspective, no isometric tilt. "
              f"The soil has the same grain and the same size of clods as in the attached picture {pic('soil_dry')}.")
    sheet(f"домик фермера: {ru}, днём и с горящими окнами", "3:2", 3, 2, [(f"house_{i}!{season}{'!lit' if lit else ''}", f"уровень {i}{', в окнах свет' if lit else ''}", (f"the house of level {i}, daytime" if not lit else f"the house of level {i}: {_lit}")) for lit in (0, 1) for i in (1, 2, 3)],
          "three upgrade levels of the farmer's house.", season=season, show="house_1", wmax=220, atlas=f"house_{season}", h={f"house_{i}!{season}{x}": v for i, v in ((1, 158), (2, 180), (3, 200)) for x in ("", "!lit")},
          extra=f"The houses are exactly the same as in the attached picture {pic('house_1')}: the same shape, size and view. Season decoration: {HOUSE[season]}. The second row repeats the first one, only the lamps are on. The chimney has no smoke.",
          note="Верхний ряд днём, нижний с горящими окнами.")
    sheet(f"мельница, кухня, соковыжималка: {ru}", "3:2", 3, 2, [(f"{k}_{d}!{season}", f"{r}, {'спереди' if d == 'f' else 'сзади'}", f"{e}, {'front view, facing the lower-left corner' if d == 'f' else 'from behind, facing the upper-left corner'}") for d in "fb"
          for k, r, e in (("mill", "мельница без крыльев", "the windmill without blades"), ("kitchen", "кухня", "the summer kitchen"), ("juicer", "соковыжималка", "the juice workshop"))], "three farm buildings, from the front and from behind.", season=season, show="mill_f kitchen_f",
          extra=f"The buildings are exactly the same as in the attached pictures {pic('mill_f')} and {pic('kitchen_f')}: the same shape, size and view. Season decoration: {BUILD[season]}. The windmill has a round wooden hub for the blades exactly in the horizontal middle of the "
          "tower, one quarter of its height below the top. No smoke.", h={f"{k}_{d}!{season}": 172 if k == "mill" else 168 for k in ("mill", "kitchen", "juicer") for d in "fb"}, wmax=184, atlas=f"build_{season}")


DEC_H = {"decor_flowers": 36, "decor_hay": 66, "decor_bush": 38, "decor_lamp": 88, "decor_pond": 48, "decor_well": 84, "decor_balloons": 92, "decor_fountain": 78, "decor_bench_f": 42, "decor_bench_b": 42, "decor_scarecrow_f": 76, "decor_scarecrow_b": 76,
         "decor_gnome_f": 50, "decor_gnome_b": 50, "decor_fence": 36, "decor_barrel": 40, "decor_pinwheel": 50, "decor_pinwheel_wings": 34, "decor_campfire": 28, "decor_birdhouse": 84, "decor_cart_f": 50, "decor_cart_b": 50, "decor_snowman_f": 62, "decor_snowman_b": 62}
DEC_W = {"decor_flowers": 46, "decor_pond": 92, "decor_fountain": 88, "decor_hay": 84, "decor_bench_f": 66, "decor_bench_b": 66, "decor_cart_f": 70, "decor_cart_b": 70}
_flat = " The CAMERA rule does not apply to the fence section and the pinwheel wheel: they are flat, strictly horizontal and seen exactly from the front."


def season_decor(season, part, cells, show):
    sheet(f"украшения: {SEASON[season][0]}, часть {part}", "3:2", 4, 2, variant(cells, season), "garden decorations.", season=season, show=show, h=_hs({n: DEC_H[n] for n, *_ in cells}, season), wmax=_hs(DEC_W, season), atlas=f"decor_{season}{part}",
          extra="The objects are the same as in the attached pictures " + " and ".join(pic(x) for x in show.split()) + ", with the same shape, size and view, only the season has changed." + _flat)


season_nature("winter")
season_decor("winter", 1, [("decor_flowers", "клумба с еловыми ветками", "the round stone flower bed with fir branches, red berries and cones instead of flowers, snow on the rim"), ("decor_hay", "стог под снегом", "the haystack with a thick snow cap"),
    ("decor_bush", "кустик под снегом", "the trimmed round bush under a snow cap"), ("decor_lamp", "фонарь в снегу", "the garden lantern with a snow cap and a small fir garland"), ("decor_pond", "замёрзший прудик", "the pond frozen to light-blue ice, snow on the stones"),
    ("decor_well", "колодец в снегу", "the stone well with a thick layer of snow on its roof and a frozen bucket"), ("decor_balloons", "праздничные шары", "a bunch of red, white and golden balloons with snowflake ornaments"), ("decor_fountain", "замёрзший фонтан", "the fountain with frozen water, icicles and snow")], "decor_flowers")
season_decor("winter", 2, [("decor_bench_f", "скамейка в снегу спереди", "the bench with a snow cushion, facing the lower-left corner"), ("decor_bench_b", "скамейка в снегу сзади", "the same snowy bench from behind"), ("decor_scarecrow_f", "пугало в ушанке спереди", "the scarecrow in a fur hat and a red scarf, snow on the arms"),
    ("decor_scarecrow_b", "пугало в ушанке сзади", "the same scarecrow from behind"), ("decor_gnome_f", "гном с фонариком спереди", "the garden gnome holding a small lantern, snow on his hat"), ("decor_gnome_b", "гном сзади", "the same gnome from behind"),
    ("decor_fence", "секция забора в снегу, прямо спереди, плоская", "one fence section seen EXACTLY from the front: a wooden post in the middle and two horizontal planks to the left and right ends, thin even snow on the planks and the post"), ("decor_barrel", "бочка со льдом", "the rain barrel with ice inside and snow on the rim")], "decor_bench_f")
season_decor("winter", 3, [("decor_pinwheel", "вертушка: столбик в снегу", "the pinwheel post without the wheel, snow at its foot"), ("decor_pinwheel_wings", "крылья вертушки, прямо спереди", "only the eight-petal pinwheel wheel in white, light blue and silver, seen exactly from the front"),
    ("decor_campfire", "костёр в снегу, без огня", "the campfire place without fire, snow around the stones"), ("decor_birdhouse", "скворечник в снегу", "the birdhouse with a snow cap and a bird feeder"), ("decor_cart_f", "тележка с ёлкой спереди", "the wooden cart carrying a small decorated fir tree and gift boxes"),
    ("decor_cart_b", "тележка с ёлкой сзади", "the same cart with the fir tree from behind"), ("decor_snowman_f", "снеговик с гирляндой спереди", "the snowman with fairy lights and mittens"), ("decor_snowman_b", "снеговик сзади", "the same snowman from behind")], "decor_pinwheel")
rows4("снегирь", "a small bullfinch, four movements.", "a tiny round bullfinch with a rosy-red breast, a black cap and grey-blue wings.", "bullfinch", [
    ("sit", "f", "сидит", ("sitting with folded wings", "the same, eyes closed", "the head is turned", "ruffling the feathers, round as a ball")), ("peck", "f", "клюёт", ("the head goes down", "pecking", "pecking, the tail is up", "the head is up, a red berry in the beak")),
    ("fly", "f", "летит", _fly), ("fly", "b", "улетает", _fly)], 16, "bullfinch", view=_mix, wmax=20)
sheet("погода: эффекты", "3:2", 4, 3, [("fx_raindrop", "капля дождя", "one long thin slanted raindrop"), ("fx_rainsplash1", "брызги дождя, начало", "a tiny flat raindrop splash"), ("fx_rainsplash2", "брызги дождя, шире", "a slightly wider flat raindrop splash ring"), ("fx_fluff", "пушинка", "one white dandelion fluff"),
    *[(f"fx_flake{i}", f"снежинка {i}", e) for i, e in ((1, "a soft round snowflake"), (2, "a six-pointed star snowflake"), (3, "a lacy snowflake"), (4, "two tiny stuck-together snowflakes"))],
    ("fx_leaf_maple", "кленовый лист", "a red maple leaf"), ("fx_leaf_oak", "дубовый лист", "a brown-orange oak leaf"), ("fx_leaf_birch", "берёзовый лист", "a small golden birch leaf"), ("fx_leaf_rowan", "рябиновый лист", "a small orange rowan leaf")],
      "small weather effect sprites.", camera=False, extra="Every sprite is one simple shape with clean solid edges, big in its cell, not blurry.", h=12, wmax=14, atlas="weather")
sheet("погода: на земле", "3:2", 4, 2, [("ground_leaves1", "горстка листьев", "a few fallen autumn leaves lying flat on the ground"), ("ground_leaves2", "большая куча листьев", "a big fluffy pile of fallen autumn leaves"), ("ground_drift1", "маленький сугроб", "a small rounded snowdrift"), ("ground_drift2", "большой сугроб", "a big smooth snowdrift"),
    ("ground_puddle1", "лужица", "a small flat oval puddle with a sky reflection"), ("ground_puddle2", "лужа", "a bigger flat irregular puddle with a sky reflection"), ("ground_ice", "лёд", "a flat frozen puddle with white cracks and snow at the edges"), ("ground_twigs", "веточки", "a few thin fallen twigs with buds")],
      "things that lie on the ground in different weather.", h={"ground_leaves1": 10, "ground_leaves2": 24, "ground_drift1": 14, "ground_drift2": 26, "ground_puddle1": 14, "ground_puddle2": 22, "ground_ice": 20, "ground_twigs": 10}, atlas="weather2")
block("зима-природа-и-дома", "{house_1}, {mill_f}, {decor_flowers}")
FARMER_W = ("The same friendly young farmer in winter clothes, about 2.5 heads tall: brown fur hat with ear flaps, short dark hair visible at the forehead, plain solid green quilted jacket with a cream fur collar, "
            "plain solid blue warm trousers, a cream knitted scarf, brown mittens, tall brown felt boots.")
GIRL_W = ("The same friendly young farm girl in winter clothes, about 2.5 heads tall: cream knitted hat with a pompom, two short dark braids, plain solid green quilted jacket with a cream fur collar, "
          "plain solid blue warm skirt over blue leggings, brown mittens, tall brown felt boots.")
IVAN_W = ("Ivan in winter clothes, about 2.5 heads tall: the same soft round face with a warm smile and dimples, rosy cheeks, grey-green eyes, short dark-brown hair with a long fringe swept to one side, big fluffy black cat ears "
          "on a headband, no hat, sturdy build, open black puffer jacket with a fluffy hood over a light-grey knitted sweater, black trousers, chunky white winter boots. The black clothes are drawn in dark charcoal with clear soft highlights.")
dressed("farmer", FARMER_W, "фермер зимой", "winter")
dressed("girl", GIRL_W, "фермерша зимой", "winter")
dressed("ivan", IVAN_W, "Иван зимой", "winter")
block("зима-одежда", "{farmer_stand_f1}, {girl_stand_f1}, {ivan_stand_f1}")
stage("Зима", "снег на всём, замёрзший пруд, тёплая одежда, снегири")
season_nature("autumn")
season_decor("autumn", 1, [("decor_flowers", "клумба с астрами", "the round stone flower bed with asters and chrysanthemums"), ("decor_hay", "стог с тыквами", "the haystack with two pumpkins beside it"), ("decor_bush", "осенний кустик", "the trimmed round bush with orange-red leaves"),
    ("decor_lamp", "фонарь с листьями", "the garden lantern with a garland of autumn leaves"), ("decor_pond", "прудик с листьями", "the pond with fallen leaves on the water"), ("decor_well", "колодец осенью", "the stone well with leaves on its roof and a pumpkin beside it"),
    ("decor_fountain", "фонтан с листьями", "the fountain without water jets, a few leaves on the water"), ("decor_barrel", "бочка с яблоками", "the barrel full of red apples")], "decor_flowers decor_bench_f")
season_decor("autumn", 2, [("decor_bench_f", "скамейка с листьями спереди", "the bench with fallen leaves and a plaid blanket, facing the lower-left corner"), ("decor_bench_b", "скамейка с листьями сзади", "the same bench from behind"), ("decor_cart_f", "тележка с тыквами спереди", "the wooden cart full of pumpkins and chrysanthemums, facing the lower-left corner"),
    ("decor_cart_b", "тележка с тыквами сзади", "the same cart from behind"), ("decor_scarecrow_f", "пугало осенью спереди", "the scarecrow with corn sheaves and a wreath of leaves"), ("decor_scarecrow_b", "пугало осенью сзади", "the same scarecrow from behind"),
    ("decor_fence", "секция забора с плющом, прямо спереди, плоская", "one fence section seen EXACTLY from the front: a wooden post in the middle and two horizontal planks to the left and right ends, a little red ivy on the post"), ("decor_birdhouse", "скворечник осенью", "the birdhouse with a few golden leaves")], "decor_bench_f decor_pinwheel")
sheet("дождевые тучи", "3:2", 2, 2, [(f"cloud{i + 1}!rain", ru, en) for i, (ru, en) in enumerate((("круглая туча", "a round heavy rain cloud"), ("длинная туча", "a long low rain cloud"), ("маленькая тучка", "a small rain cloud"), ("большая туча", "a big rain cloud with several puffs")))],
      "four different soft rain clouds, blue-grey with lilac undersides, gentle, not scary.", camera=False, extra="The clouds have clean solid edges, not transparent mist. No rain drops.", h={"cloud1!rain": 70, "cloud2!rain": 46, "cloud3!rain": 40, "cloud4!rain": 84}, atlas="sky_rain", show="cloud1")
block("осень", "{house_1}, {mill_f}, {decor_flowers}")
stage("Осень", "золотой лес, тыквы, листопад, дождевые тучи")
season_nature("spring")
season_decor("spring", 1, [("decor_flowers", "клумба с тюльпанами", "the round stone flower bed with tulips and daffodils"), ("decor_bush", "цветущий кустик", "the trimmed round bush in white blossom"), ("decor_pond", "прудик с утятами", "the pond with fresh lily pads and two ducklings"),
    ("decor_birdhouse", "скворечник со скворцом", "the birdhouse with a starling and a twig with young leaves"), ("decor_cart_f", "тележка с тюльпанами спереди", "the wooden cart full of tulips, facing the lower-left corner"), ("decor_cart_b", "тележка с тюльпанами сзади", "the same cart from behind"),
    ("decor_fence", "секция забора с вьюнком, прямо спереди, плоская", "one fence section seen EXACTLY from the front: a wooden post in the middle and two horizontal planks to the left and right ends, a thin flowering vine on the post"), ("decor_barrel", "бочка с цветами", "the barrel planted with spring flowers")], "decor_flowers decor_bench_f decor_pinwheel")
block("весна", "{house_1}, {mill_f}, {decor_flowers}")
stage("Весна", "цветение, тюльпаны, подснежники")
_hive = "round domed beehive woven of golden straw rope (a skep), on a low round wooden stand with three short legs"
sheet("улей и мёд", "3:2", 4, 2, [
    ("hive_f", "улей спереди", f"a cozy {_hive}; a small round dark entrance with a landing board faces the lower-left corner, a tiny drop of honey at the entrance, two little bunches of flowers at its foot"),
    ("hive_b", "улей сзади", "the same beehive from behind: the woven dome without any entrance, the same flowers at its foot"),
    ("hive_f!autumn", "улей осенью спереди", "the same beehive from the front in autumn: a wreath of red and golden leaves around the dome, a small pumpkin at its foot instead of the flowers"),
    ("hive_b!autumn", "улей осенью сзади", "the same autumn beehive with the wreath from behind"),
    ("hive_f!winter", "улей зимой спереди", "the same beehive from the front in winter: a thick soft snow cap on top, a red knitted scarf with a cream stripe around the dome, small snowdrifts at its foot, the entrance stays open"),
    ("hive_b!winter", "улей зимой сзади", "the same winter beehive with the snow cap and the scarf from behind"),
    ("item_@bee", "мёд", "a glass jar of golden honey with a cloth lid, a wooden honey dipper leaning on it"),
    ("fx_pollen", "облачко пыльцы", "a tiny puff of golden pollen: a few round soft dots of different sizes")],
      "a beehive and honey.", h={"hive_f": 47, "hive_b": 47, "hive_f!autumn": 47, "hive_b!autumn": 47, "hive_f!winter": 50, "hive_b!winter": 50, "item_@bee": 56, "fx_pollen": 22}, wmax={"item_@bee": 56, "fx_pollen": 26},
      extra="All six beehives are the same object with the same shape and size, only the season and the side change. No bees in the picture.", show="decor_flowers decor_birdhouse",
      atlas=lambda n: "hive_" + n.split("!")[1] if "!" in n else "hive")
block("улей", "{decor_flowers}")
stage("Добавка: улей", "улей с мёдом на все времена года")

for _s in SHEETS:                                               # в подписях частей имена превращаем в номера
    _s.setdefault("seq", [])
BLOCKS = [(a, b, c, d.format_map({n: f"{num(n):02d}" for n in ("farmer_stand_f1", "crop_radish_g1", "tree_cherry_y1", "ivan_stand_f1", "pet_walk_f1", "ui_shop", "girl_stand_f1", "house_1", "mill_f", "decor_flowers")})) for a, b, c, d in BLOCKS]
TRY = [num(n) for n in ("farmer_stand_f1", "farmer_walk_f1", "crop_radish_g1", "tree_cherry_y1")]      # с них начинаем: сразу видно, получается ли

if __name__ == "__main__":
    n = sum(len(s["cells"]) for s in SHEETS)
    names = [c["name"] for s in SHEETS for c in s["cells"]]
    dup = {x for x in names if names.count(x) > 1}
    print(len(SHEETS), "листов,", n, "картинок", "повторы: " + str(dup) if dup else "")
    if len(sys.argv) > 1:
        print(SHEETS[int(sys.argv[1]) - 1]["prompt"])

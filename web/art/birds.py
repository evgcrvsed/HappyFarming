"""Птицы, которые живут на ферме: листы после одежды. Отдельно от pictures.py, чтобы из-за новой птицы не резать заново остальные картинки.

Каждая птица это один лист 4 на 4: сидит, клюёт (или своё занятие), ходит или прыгает, летит. Когда, где и как часто она бывает и что о ней написано в альбоме,
лежит в web/shared/birds.ts. Имена спрайтов: pigeon_sit_f1..4, pigeon_peck_f1..4, pigeon_walk_f1..4, pigeon_fly_f1..4.
"""
import pictures as P
from clothes import SHEETS as CLOTHES

LIKE = "bullfinch_sit_f1"                       # образец размера головы, кисти и мягкости
_like = P.pic(LIKE)

_step = ("walking, the left foot steps forward", "walking, both feet are under the body, the head is pushed forward", "walking, the right foot steps forward", "walking, both feet are under the body, the head is pulled back")
_hop = ("crouching before a hop, both feet together", "hopping, both feet have just left the ground", "at the top of the hop, the wings open a little", "landing softly on both feet")
_sit = ("standing calmly with folded wings", "the same, the eyes are closed", "the head is turned to look around", "ruffling the feathers, a little rounder")
_all = "VIEW: front three-quarter view in all 16 frames, facing the lower-left corner, the face is visible."


def _peck(food):
    return ("the head goes down to the ground", "pecking at the ground", "pecking, the tail is up", f"the head is up again, {food} in the beak")


# имя: (по-русски, рост стоя, самая большая ширина, какая она, чем занята, как ходит, [что вместо «клюёт», кадры])
BIRDS = {
    "pigeon": ("голубь", 23, 34, "a plump rock pigeon: soft blue-grey body, two dark bars on the folded wing, a darker head, a green and violet shimmer on the neck, orange eyes, pink-red feet, a small beak with a white spot on it", _peck("a tiny golden seed"), _step),
    "tit": ("синица", 14, 24, "a tiny great tit: a bright lemon-yellow breast with a dark stripe down the middle, a black cap, big white cheeks, a moss-green back, blue-grey wings", _peck("a tiny golden seed"), _hop),
    "magpie": ("сорока", 23, 46, "a slender magpie: a black head, back and breast, a snow-white belly and shoulders, a very long dark tail with a blue and green shimmer, a strong dark beak. The black is painted as dark blue charcoal with soft highlights", _peck("a small shiny berry"), _step),
    "starling": ("скворец", 18, 28, "a common starling: dark glossy plumage with a green and violet shimmer, covered with many small cream dots, a short tail, a long pointed yellow beak, pinkish legs", _peck("a small green caterpillar"), _step),
    "wagtail": ("трясогузка", 15, 28, "a slim white wagtail: a white face and belly, a black cap and bib, a light grey back, thin black legs, a long narrow black tail with white edges",
                ("the long tail is up", "the long tail is level", "the long tail is down, touching the ground", "the long tail is halfway up, a tiny midge in the beak"), _step, "качает хвостом"),
    "swallow": ("ласточка", 14, 34, "a barn swallow: a shiny deep blue back and head, a brick-red forehead and throat, a cream belly, very long pointed wings, a deeply forked tail with two long thin streamers, tiny legs", ("the head goes down, a small lump of wet clay on the ground", "taking the lump of clay with the beak", "the head goes up with the lump of clay in the beak", "standing upright, holding the lump of clay in the beak"), _hop, "собирает глину"),
    "robin": ("зарянка", 14, 23, "a tiny round European robin: a warm orange face and breast, a pale belly, an olive-brown back and wings, very big dark eyes, thin legs", ("the head is lifted, ready to sing", "singing, the beak is open", "singing louder, the beak is wide open, the throat feathers are puffed", "the beak is closed, a pleased look"), _hop, "поёт"),
    "goldfinch": ("щегол", 14, 25, "a colourful European goldfinch: a crimson-red face, white cheeks, a black cap, a light brown back, black wings with a wide golden-yellow band, a short pale cone beak", _peck("a fluffy thistle seed"), _hop),
    "waxwing": ("свиристель", 17, 28, "a plump waxwing: silky pinkish-beige plumage, a tall soft crest on the head that is swept back, a black mask over the eyes and a black throat, wings with yellow and white marks and tiny red drops, a grey tail with a yellow tip", _peck("a red rowan berry"), _hop),
    "jay": ("сойка", 23, 36, "a sturdy Eurasian jay: a soft pinkish-brown body, a streaked crown, a black moustache, a bright sky-blue checked patch on each wing, black and white flight feathers, a black tail, a white rump", _peck("a brown acorn"), _hop),
    "crossbill": ("клёст", 16, 26, "a chunky male red crossbill: brick-red and coral plumage, dark brown wings and tail, a big head, a strong grey beak whose two tips cross each other", ("holding a small brown fir cone on the ground with one foot, looking at it", "the head goes down, pulling a seed out of the fir cone", "the head is a little higher, the crossed beak is open over the cone", "the head is up again, a tiny winged seed in the crossed beak"), _hop, "лущит шишку"),
    "hoopoe": ("удод", 22, 38, "a hoopoe: a peach-orange head, neck and breast, a big crest of orange feathers with black tips, broad wings and tail in bold black and white stripes, a very long thin beak that curves down",
               ("the crest is folded back on the head", "the crest begins to open", "the crest is wide open like a fan", "the crest is half closed again"), _step, "раскрывает хохолок"),
    "oriole": ("иволга", 19, 31, "a male golden oriole: brilliant sunny yellow plumage, black wings, a black tail with yellow corners, a thin black line through the eye, a coral-pink beak", _peck("a dark red cherry"), _hop),
    "greenpecker": ("зелёный дятел", 23, 38, "a green woodpecker: an apple-green back and wings, a pale grey-green belly, a bright crimson-red cap, a black mask around a pale eye, a yellow rump, a long strong pointed grey beak",
                    ("the long beak points at the ground", "pecking hard into the ground", "the head is a little higher, a very long thin pink tongue reaches for tiny ants", "the head is up again, a pleased look"), _hop, "ищет муравьёв"),
    "stork": ("белый аист", 52, 74, "a tall white stork: a snow-white body and long neck, black flight feathers on the folded wings, a very long straight orange-red beak, very long thin orange-red legs", ("the head is thrown back onto the back, the beak points up", "the beak is open, clapping it", "the beak is closed, clapping it", "the head comes back to the front, the neck is long"), _step, "щёлкает клювом"),
    "crane": ("журавль", 52, 78, "a tall common crane: a soft ash-grey body, a long black neck with a white stripe behind the eye, a small red spot on the crown, a bushy drooping tail of dark plumes, long thin dark legs, a straight beak of middle length",
              ("bowing, the long neck goes down, the wings are half open", "the wings are spread wide, the neck stretches up", "jumping, both feet are off the ground, the wings are spread", "landing, the wings are half folded, the head is held high"), _step, "танцует"),
    "pheasant": ("фазан", 26, 62, "a splendid male pheasant: a glossy green-blue head and neck, a red face, a narrow white collar, a copper-golden body with neat dark scales, a very long pointed striped tail stretched far behind", _peck("a golden grain of wheat"), _step),
    "kingfisher": ("зимородок", 16, 27, "a tiny kingfisher: a brilliant turquoise-blue back and wings, a warm orange breast, orange and white patches behind the eye, a big head, a long straight dark beak, a very short tail, tiny red feet",
                   ("the head is tilted, looking down with interest", "bending forward, the long beak points down", "straightening up with a tiny silver fish in the beak", "holding the tiny silver fish in the beak, looking proud"), _hop, "с рыбкой"),
    "beeeater": ("золотистая щурка", 20, 35, "a European bee-eater, a rainbow of colours: a chestnut crown and back that turn golden on the shoulders, a bright yellow throat with a thin black collar, a turquoise-blue breast and belly, a black eye stripe, red eyes, a long thin beak that curves down, two longer feathers in the middle of the tail", _peck("a small dragonfly"), _hop),
    "owl": ("ушастая сова", 26, 50, "a long-eared owl: soft brown and buff mottled plumage, two long upright feather tufts that look like ears, a round face disc of warm orange-buff, big glowing orange eyes, a tiny dark beak, feathered feet",
            ("the head is turned to the left", "the head is turned far over the shoulder", "the head is tilted to one side, very curious", "one eye is winking"), _hop, "вертит головой"),
    "snowowl": ("полярная сова", 32, 62, "a big fluffy snowy owl: pure soft white plumage with a few small grey-brown spots, a round smooth head without ear tufts, big golden-yellow eyes, a tiny black beak hidden in white feathers, thick feathered feet like felt boots",
                ("the head is turned to the left", "the head is turned far over the shoulder", "the head is tilted to one side, very curious", "the eyes are narrowed to two happy lines"), _step, "вертит головой"),
    "mandarin": ("мандаринка", 21, 34, "a male mandarin duck, one of the most beautiful birds: a small red beak, a big white stripe over the eye, a crest of copper, green and purple, a fan of long orange feathers on the cheeks, a purple breast with two white stripes, golden sides, two big upright orange feathers on the back like little sails", ("preening the feathers on the breast", "the beak is under one wing", "shaking the head, the crest is fluffy", "standing proud, the orange sails are raised"), _step, "чистит перья"),
    "flamingo": ("фламинго", 56, 60, "a tall pink flamingo: soft peach-pink and coral plumage, an extremely long thin curved neck, very long thin pink legs, a big bent beak with a black tip",
                 ("the long neck goes down", "the head is upside down close to the ground, the beak is looking for food", "the neck is halfway up", "the neck is a big letter S again, the beak is closed"), _step, "ищет еду"),
    "firebird": ("жар-птица", 40, 74, "the Firebird of Russian fairy tales, noble and kind: golden, orange and crimson feathers, a crown of three thin golden plumes on the head, a long lavish tail of many curved feathers with a bright eye-shaped spot on every tip, golden beak and feet, wise dark eyes. The feathers are painted in glowing warm colours but have clean solid edges, without any glow or sparks around the bird",
                 ("the long tail lies on the ground", "the tail begins to open", "the tail is wide open like a huge fan", "the tail is half closed again"), _step, "раскрывает хвост"),
}
ACT = {"sit": "сидит", "walk": "ходит", "fly": "летит"}
STANDS = {"flamingo": ("standing on one leg, the other leg is tucked up", "the same, the eyes are closed", "standing on one leg, the head is turned", "standing on both legs, ruffling the feathers")}

SHEETS, BLOCKS, STAGES = [], [], []


def take():
    """Лист собран общими словами из pictures.py, а номер у него свой: сразу после одежды."""
    s = P.SHEETS.pop()
    s["n"] = CLOTHES[-1]["n"] + len(SHEETS) + 1
    s["file"] = f"{s['n']}.png"
    SHEETS.append(s)


def build():
    first = CLOTHES[-1]["n"] + 1
    for k, (ru, h, w, looks, busy, move, *what) in BIRDS.items():
        rows = [("sit", "f", "стоит", STANDS.get(k, _sit)), ("peck", "f", what[0] if what else "клюёт", busy), ("walk", "f", "прыгает" if move is _hop else "ходит", move), ("fly", "f", "летит", P._fly)]
        P.rows4(f"птица: {ru}", f"one bird for a cozy farm game, {looks.split(':')[0].removeprefix('a ').removeprefix('an ')}, four movements.", looks + ".", k, rows, h, "bird_" + k, LIKE,
                f"It must be easy to recognise as this real bird by its shape and markings, but it is drawn in the same friendly soft way as the bullfinch in the attached picture {_like}: a rather big head, a rounded body, clear big eyes, only a few large feathers instead of many tiny ones."
                if k != "firebird" else f"It is drawn in the same friendly soft way as the bullfinch in the attached picture {_like}.", _all, w)
        take()
    P.rows4("птица: ворона ходит и каркает", "a friendly crow that lives on the farm, four movements.", f"exactly the same crow as in the attached picture {P.pic('crow_sit_f1')}: a small round cheeky crow, dark blue-grey feathers, strong grey beak, one messy tuft on the head.", "crow", [
        ("walk", "f", "ходит", _step), ("hop", "f", "прыгает", _hop),
        ("caw", "f", "каркает", ("the head is lifted, the beak is closed", "cawing, the beak is open, the neck is stretched forward", "cawing louder, the beak is wide open, the wings are lifted a little", "the beak is closed again, looking around")),
        ("preen", "f", "чистит перья", ("the head is turned back to the wing", "the beak is in the wing feathers", "the beak pulls one feather straight", "the head comes back, a pleased look"))], 34, "bird_crow", "crow_sit_f1", "", _all)
    take()
    BLOCKS.append(("птицы", first, SHEETS[-1]["n"], f"{_like}"))
    STAGES.append(("Птицы", first, SHEETS[-1]["n"], "голуби, синицы, скворцы и редкие гости для альбома птиц"))


build()

if __name__ == "__main__":
    import sys
    print(len(SHEETS), "листов:", SHEETS[0]["n"], "-", SHEETS[-1]["n"])
    for x in sys.argv[1:]:
        print(next(s for s in SHEETS if s["n"] == int(x))["prompt"])

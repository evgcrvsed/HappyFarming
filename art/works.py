"""Завод: станки за работой, склад и грузовики, здание на ферме, значки всех товаров. Листы идут после растений.
Лежат отдельно от pictures.py, чтобы из-за нового товара не резать заново остальные картинки.

Товары и станки берутся из shared/works.json. Имена спрайтов: works_mill_f1..f4 (станок стоит и три кадра работы), works_out, works_house!winter, item_%mayo, ui_works_book.
Новый товар: строка в shared/works.json и описание в GOODS. Новый станок: описание в MACHINES. Номера листов идут подряд, поэтому новое дописывайте в конец.
"""
import json
import os

import pictures as P
from plants import SHEETS as PLANTS

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shared", "works.json"), encoding="utf-8") as _f:
    DATA = json.load(_f)
PLATE = 122                                                    # ширина подставки станка в игре: место 2 на 2 клетки цеха
FIRST = PLANTS[-1]["n"] + 1

# станок: (что это и что в нём движется, [четыре кадра])
MACHINES = {
    "mill": ("a flour mill: a big round grey millstone in a round wooden tub on a cream enamel body, above it a square wooden hopper full of yellow corn on a brass bracket, a brass gear on the right side, a small spout with a cloth sack of flour",
             ["at rest", "the millstone and the gear have turned by 20 degrees, the hopper leans slightly to the left", "turned by 40 degrees, the hopper is straight", "turned by 60 degrees, the hopper leans slightly to the right"]),
    "press": ("an oil and juice press: a strong dark-red frame of two posts and a beam, a thick brass screw with a hand wheel on top, a round steel press plate above a glass tub with golden oil and a small tap",
              ["the press plate is up", "the plate is halfway down, the wheel has turned", "the plate is fully down, the oil splashes a little in the tub", "the plate is halfway up, the wheel has turned further"]),
    "evap": ("a sea water evaporator: a wide shallow copper pan with light-blue water on a low brick firebox with a small arched fire door, a crust of white salt on the rim of the pan, a bent copper pipe with a brass valve behind it",
             ["calm water, a low fire", "a few bubbles, the flames lean to the left", "many bubbles, high flames", "bubbles in other places, the flames lean to the right"]),
    "stove": ("a factory stove: a square cream and orange body with a wide glowing fire window, two round hot plates, a black frying pan with a golden pancake on the front one, a copper pot with a lid on the back one, a short chimney pipe",
              ["everything lies still", "the lid of the pot is lifted a little, the pancake slides", "the pancake is in the air right above the pan, the lid is down", "the pancake lands on its other side, the lid is lifted a little"]),
    "mixer": ("a giant kitchen mixer: a mint-green enamel column with a strong arm, a big steel bowl full of thick cream, one big wire whisk in it, a row of three round brass buttons",
              ["the whisk stands in the middle of the bowl", "the whisk is at the left side of the bowl, the cream makes a wave", "the whisk is at the front of the bowl", "the whisk is at the right side of the bowl"]),
    "oven": ("a big domed brick bakery oven with a wide arched mouth that glows warm orange, a steel tray with four golden loaves in the mouth, an iron door slid up above it, a round brick chimney at the back",
             ["the tray is deep inside, the fire glows calmly", "the tray has come out by a quarter", "the tray is halfway out, the flames are high", "the tray has gone back by a quarter"]),
    "pot": ("a big round turquoise boiling kettle with brass bands and a domed lid on a low firebox, a pressure gauge with a red needle, a safety valve and a copper pipe",
            ["the lid is closed, the needle points to the left", "the lid is lifted a little on its left side, the needle goes up", "the lid is lifted evenly, white foam looks out, the needle points up", "the lid is lifted a little on its right side, the needle goes down"]),
    "steam": ("a small steam engine: a lying dark-red boiler with three brass bands, a round front with a fire door full of glowing coals, a short black chimney, a big spoked flywheel on the right side and a steel piston rod",
              ["the piston rod is at the back", "the flywheel has turned by 20 degrees, the rod is in the middle", "turned by 40 degrees, the rod is at the front", "turned by 60 degrees, the rod is in the middle again"]),
    "sep": ("a cream separator: a tall round steel drum with blue slanting stripes and a brass funnel on top, two curved spouts over two small milk cans, a hand wheel on the side",
            ["at rest", "the stripes have moved around the drum by a quarter of a step, a thin white stream runs from the left spout", "by a half of a step, thin streams run from both spouts", "by three quarters of a step, a thin stream runs from the right spout"]),
    "ferm": ("a fermentation unit: two round oak barrels with steel hoops, an upright glass tube with golden liquid and round bubbles between them, copper pipes that join them",
             ["the bubbles are at the bottom of the tube", "the bubbles are a third of the way up, the lid of the left barrel is lifted a little", "the bubbles are two thirds of the way up, both lids are closed", "the bubbles are at the top, the lid of the right barrel is lifted a little"]),
    "cutter": ("a vegetable cutter: a solid green steel table with a round toothed steel blade that stands upright and is half sunk in the table, a wooden pusher with three potatoes behind it, a small chute with slices at the front",
               ["at rest", "the blade has turned by 15 degrees, the pusher is a little nearer to the blade", "the blade has turned by 30 degrees, the pusher touches the blade", "the blade has turned by 45 degrees, the pusher goes back"]),
    "glass": ("a glass furnace: a round orange brick dome with steel bands and a round glowing mouth, in front of it a steel stand with a blowpipe and a glowing bubble of molten glass at its end",
              ["a small round bubble", "the bubble is bigger, the mouth is brighter", "the bubble is big and pear-shaped, the mouth is very bright", "the bubble is middle-sized again"]),
    "paper": ("a cardboard machine: three big rollers with cream paper between two blue steel side walls, a flat table in front of them with a sheet of cardboard, a brass gear on the right side",
              ["the sheet of cardboard lies flat", "the rollers and the gear have turned, the edges of the sheet rise", "turned further, the sheet has become an open box", "turned further, the walls of the box are half down again"]),
    "fill": ("a filling machine: a round steel turntable with three glass bottles, a column in the middle that carries three brass nozzles, a red tank on top",
             ["the nozzles are up", "the turntable has turned by a third of a step, the nozzles are up", "turned by two thirds of a step, the nozzles go down", "the bottles stand right under the nozzles, the nozzles are inside the bottles"]),
    "dryer": ("a tall drying cabinet of light wood and cream enamel with a big round fan behind a brass grille on the front, four mesh trays with pasta and tea leaves on the right side, a bent pipe on the roof",
              ["at rest", "the fan has turned by 25 degrees", "the fan has turned by 50 degrees, the trays are pulled out a little", "the fan has turned by 75 degrees"]),
    "freezer": ("a freezing cabinet: a light-blue enamel cupboard with rounded corners, white hoarfrost on its edges and small icicles, a big round window with ice cream cones behind it, a cooling fan on the roof",
                ["at rest", "the fan has turned by 25 degrees, the window is a little brighter", "the fan has turned by 50 degrees, the cones behind the window have moved", "the fan has turned by 75 degrees"]),
    "robot": ("an assembly table: a steel table with an open cardboard box at its left end and a row of jars at its right end, behind it one strong yellow robot arm with brown joints and a soft two-finger gripper; it is a machine without a face",
              ["the arm stands upright above the middle of the table", "the arm bends to the right, over the jars", "the arm holds one jar high above the middle", "the arm lowers the jar into the box on the left"]),
    "still": ("a distillery: an onion-shaped copper still on a small brick firebox, a long swan-neck pipe that leads to a tall glass cylinder with a lilac spiral tube inside, a small round bottle below its tap",
              ["at rest", "the lilac liquid is a third of the way down the spiral", "the liquid is two thirds of the way down, a drop hangs from the tap", "the liquid is at the bottom, the drop falls into the bottle"]),
    "loom": ("a weaving loom: a strong wooden frame with cream threads stretched over it, a roll of finished light-blue cloth at the front, a wooden shuttle on the threads and a brass gear on the side",
             ["the shuttle is at the left edge", "the shuttle flies through the middle, the wooden bar is pushed back", "the shuttle is at the right edge, the bar is in front", "the shuttle flies back through the middle, the bar is pushed back"]),
    "ship": ("a loading dock: a red open booth with a cream roof edge and a grey roller shutter, a short roller conveyor that leads into it with one cardboard box on it, a small round signal lamp on the side",
             ["the shutter is closed, the box lies at the beginning of the rollers", "the shutter is half open, the box has moved a little", "the shutter is open, the box is halfway inside, the lamp is green", "the box is gone, the shutter is half closed"]),
}
ROWS = ["mill press evap stove", "mixer oven pot steam", "sep ferm cutter glass", "paper fill dryer freezer", "robot still loom ship"]
LOOK = ("MACHINES: friendly storybook factory machines, sturdy and a little toy-like: rounded enamel bodies, copper pipes, brass bands, rivets and dials, a little warm wood. Real mechanisms, not characters: no faces, no eyes, no people, no animals. "
        "Every machine stands on one and the same low square dark-grey metal base plate with a thin yellow-and-brown safety stripe along its two visible front edges. The plate is seen as a flat 2:1 diamond, it has the same size in every cell and it is the widest part "
        "of the picture: nothing sticks out sideways over the plate. The whole machine is about as tall as the plate is wide. The front side with doors, dials and controls looks to the lower-left corner. No floor around the plate, no smoke and no steam clouds: the game adds them.")
FOUR = ("ANIMATION: every row is ONE machine in four frames, left to right. Frame 1 is the machine at rest, frames 2, 3 and 4 show it at work; after the fourth frame comes the first one again, so the four frames repeat forever without a jump. "
        "Only the moving parts named for this machine change, by one small clear step from frame to frame. Everything else is exactly the same picture in all four frames: the same plate, body, pipes, dials, colours, size and place in the cell, as if a camera on a tripod had filmed it.")

# что стоит в цеху и во дворе: (по-русски, по-английски, ширина, высота)
THINGS = {
    "out": ("подача: кладёт сырьё на ленту", "a slim feeding tower on a small square blue metal base with a yellow-and-brown safety stripe: one upright round light-blue pipe with three brass rings and a round brass funnel at the bottom that opens to the front", 56, 400),
    "in": ("склад: принимает с ленты", "a small low square green metal box with a yellow-and-brown safety stripe and a wide round steel funnel sunk into its top", 56, 400),
    "bunker": ("бункер", "a big round cream silo with brass bands and a cone-shaped bottom on four short dark legs, on a low square dark-grey metal plate with a yellow-and-brown safety stripe, a small ladder on its side", PLATE, 400),
    "chimney": ("труба завода", "a very tall round red-brick factory chimney, a little thinner at the top, with two cream bands and a cream crown", 70, 214),
    "truck_supply": ("грузовик привёз сырьё", "a small round-cornered blue delivery truck with a cream box body, it drives to the lower-right corner: the cab is at the lower right, the long left side of the truck faces the viewer, three visible wheels", 150, 400),
    "truck_ship": ("грузовик за товаром", "the same truck with a dark-red cab and an open cream body loaded with neat cardboard boxes, it also drives to the lower-right corner", 150, 400),
    "tank": ("стальной бак", "a tall round steel tank with a domed top, two brass bands, a pressure gauge and a short copper pipe on top", 46, 112),
    "copper": ("медный котёл", "a round copper boiler on a low brick base, a domed lid and a bent copper pipe", 52, 104),
    "barrels": ("бочки", "three wooden barrels with steel hoops standing close together", 66, 56),
    "crates": ("ящики", "three wooden crates, two on the floor and one on top", 62, 68),
    "cabinet": ("щит управления", "a grey-green metal control cabinet with two dials, a row of round red, yellow and green lamps and a brass handle", 50, 84),
    "sacks": ("мешки", "a neat pile of four full cream cloth sacks tied with string", 64, 50),
    "cans": ("бидоны", "three shiny steel milk cans with round lids", 56, 46),
    "spools": ("катушка", "a big wooden cable reel with blue cable, standing on its edge, and a coil of copper wire beside it", 58, 50),
    "tools": ("тележка с инструментом", "a small red tool cabinet on wheels, a wrench, an oil can and a rag on its top", 48, 54),
    "pallet": ("поддон с коробками", "a wooden pallet with neatly stacked cardboard boxes tied with a strap", 66, 62),
}
HOUSE = {"": ("лето", "summer: small flower boxes under the windows"), "autumn": ("осень", "autumn: red ivy on the wall, a few yellow leaves on the roof, two pumpkins beside the gate"),
         "winter": ("зима", "winter: thick rounded clean snow on the roof, the chimneys and the window sills, small icicles, a fir garland above the gate"), "spring": ("весна", "spring: young light-green ivy on the wall, tulips beside the gate")}

GOODS = {
    # закупка
    "water": "a big round glass jug of clear blue water", "sea": "a wooden bucket of blue-green sea water with a small white shell on its rim", "sand": "a heap of pale golden sand with a small wooden scoop", "wood": "three short birch logs",
    "coal": "a heap of coal pieces, dark charcoal with soft blue-grey highlights", "soda": "a small open white paper packet of white soda powder", "cocoa": "a handful of brown cocoa beans in front of half a cocoa pod", "coffee": "a handful of dark roasted coffee beans",
    # основа
    "salt": "a small wooden bowl with a high heap of white salt", "flour": "a small open cloth sack of cream-white flour with a corn cob", "starch": "a small open paper bag of snow-white powder with half a potato", "sugar": "a heap of white sugar with two sugar cubes",
    "oil": "a slim glass bottle of golden vegetable oil with a cork", "vinegar": "a round-bellied glass bottle of pale apple vinegar with a cork and a slice of apple", "yeast": "a cube of beige fresh yeast with one crumbled corner", "spice": "a small clay bowl of orange-red ground spice with a bay leaf",
    "syrup": "a glass jug of thick amber syrup, a drop runs down its side", "caramel": "two soft shiny golden-brown caramel cubes", "tomato_paste": "a small white bowl of thick dark-red tomato paste", "yolk": "a small bowl with two round bright yellow egg yolks",
    "white": "a glass bowl of clear egg white with a little white foam", "dough": "a smooth round ball of cream-coloured dough", "yeast_dough": "a big puffy risen ball of dough that looks out of a wooden bowl", "puff": "a folded sheet of puff pastry dough, its many thin layers can be seen at the edge",
    "batter": "a bowl of smooth liquid cream-yellow batter with a small whisk", "crumbs": "a heap of golden bread crumbs with one rusk", "noodles": "a round nest of raw cream-yellow noodles", "pasta": "a heap of dry golden pasta shells",
    "slices": "a fan of thin raw pale-yellow potato slices", "shreds": "a heap of shredded pale-green cabbage with a few orange carrot strips", "apple_puree": "a small bowl of pale golden apple puree with a slice of apple", "nut_paste": "a small bowl of smooth light-brown nut paste with two hazelnuts",
    "cocoa_powder": "a heap of dark brown cocoa powder on a small wooden scoop", "coffee_powder": "a round tin lid full of dark ground coffee with two coffee beans on top", "chocolate": "a thick block of dark chocolate with one broken corner", "co2": "a small light-blue steel gas bottle with a red valve wheel",
    "tea_leaf": "a heap of dried curled dark-green tea leaves", "patty": "a round golden-brown vegetable patty with orange carrot bits", "raw_pizza": "an unbaked pizza: pale dough, red sauce, white cheese", "dumpling": "three raw half-moon dumplings with pinched edges, white with flour",
    "biscuit": "one thick round golden sponge cake layer",
    # молочное
    "cream": "a small white ceramic jug of thick cream", "skim": "a glass of thin bluish-white milk", "butter": "a yellow block of butter with one curl, on a small wooden board", "curd": "a bowl of white cottage cheese", "cheese": "a big yellow wedge of cheese with round holes",
    "sourcream": "a clay pot of white sour cream with a wooden spoon", "yogurt": "a small glass of pink yogurt with a strawberry on top", "condensed": "a small open blue-and-white tin of thick cream-coloured condensed milk",
    # соусы
    "sauce": "a gravy boat of bright red tomato sauce with a sprig of dill", "ketchup": "a small round bowl of glossy red ketchup with a tomato slice", "mayo": "a small round bowl of pale-yellow mayonnaise with a soft swirl", "horseradish": "a small bowl of grated cream-white horseradish with a white root",
    "tartar": "a small bowl of pale-green sauce with tiny cucumber pieces",
    # выпечка
    "bread": "a round-topped golden loaf of bread with three cuts", "bun": "two round shiny golden buns", "crackers": "a heap of square golden crackers with tiny holes", "cabbage_pie": "two long golden baked pies, one is broken and shows a green cabbage filling", "meringue": "a white swirled meringue with a pointed tip",
    "waffle": "a stack of three golden waffles", "croissant": "one big golden croissant", "cookies": "three round cookies with dark raisins", "apple_pie": "a round golden pie with a lattice top, apple slices look out", "pizza": "a whole baked pizza with melted cheese, tomato slices and basil",
    # горячее
    "corncake": "a stack of thick round yellow corn flatbreads", "mashed": "a bowl of creamy mashed potatoes with a piece of melting butter", "veg_soup": "a clay bowl of golden soup with carrot and potato pieces", "pea_soup": "a clay bowl of thick green pea soup with whole peas", "borsch": "a bowl of deep red beetroot soup with a spoon of white sour cream and dill",
    "omelette": "a plate with a folded yellow omelette", "pancakes": "a high stack of thin golden pancakes with a piece of butter", "syrniki": "three thick round golden cheese pancakes with a drop of sour cream", "pasta_dish": "a bowl of pasta shells in melted yellow cheese", "dumplings": "a bowl of boiled half-moon dumplings with a spoon of sour cream",
    "burger": "a tall burger: a sesame bun, a patty, a tomato slice, a green leaf",
    # закуски
    "popcorn": "a red-and-white striped paper cup full of popcorn", "fries": "a yellow paper cup of golden french fries", "chips": "a heap of wavy golden potato chips", "sauerkraut": "a wooden bowl of pale sauerkraut with a few cranberries", "pickles": "a plate with two green pickled cucumbers and dill",
    "vinaigrette": "a bowl of purple-red beetroot salad with green peas", "olivier": "a bowl of cream-white potato salad with green peas and orange carrot cubes", "greek": "a bowl of salad: tomato, cucumber, white cheese cubes, olives", "sandwich": "a thick triangular sandwich with cheese and cucumber",
    # сладкое
    "lollipop": "two round red lollipops on sticks", "jam": "a small glass bowl of bright red strawberry jam with a strawberry", "cherry_jam": "a small glass bowl of dark-red cherry jam with two cherries", "raisins": "a heap of dark raisins", "marmalade": "three orange jelly sweets covered with sugar",
    "zefir": "two pale-pink swirled marshmallow halves", "icecream": "a waffle cone with a big ball of creamy white ice cream", "fruit_ice": "a pink-red fruit ice on a stick", "choc_ice": "a chocolate-covered ice cream on a stick with one bite taken, white inside", "choc_spread": "a small bowl of glossy chocolate spread with a hazelnut",
    "candy": "three round chocolate sweets, one is cut open and shows a golden filling", "cake": "a round white cream cake with strawberries on top", "choc_cake": "a round chocolate cake with cherries on top",
    # напитки
    "tomato_juice": "a tall glass of tomato juice with a green celery stick", "apple_juice": "a tall glass of golden apple juice with an apple slice on the rim", "compote": "a glass jug of ruby-red compote with cherries and apple pieces", "mint_tea": "a white tea cup of green tea with a mint leaf",
    "cocoa_drink": "a big round cream mug of hot cocoa with three small marshmallows", "coffee_drink": "a small white cup of black coffee on a saucer", "milkshake": "a tall glass of pink milkshake with whipped cream and a straw", "lemonade": "a glass of pale-yellow lemonade with a lemon slice and ice cubes",
    "cola": "a glass of dark brown cola with bubbles, ice cubes and a straw", "kvass": "a wooden mug of amber-brown kvass with foam",
    # тара
    "glass": "a thick square sheet of light blue-green glass", "jar": "an empty clear glass jar with an open metal lid beside it", "bottle": "an empty light-green glass bottle", "paper": "a big roll of cream paper", "bag": "an empty brown paper bag, open at the top", "box": "an open empty cardboard box",
    # в упаковке
    "mayo_jar": "a closed glass jar of pale-yellow mayonnaise with a white lid and a blank cream label", "ketchup_bottle": "a closed red ketchup bottle with a green cap and a blank label with a painted tomato", "salt_box": "a small light-blue cardboard box with a painted white crystal, no letters", "chips_bag": "a shiny puffy yellow bag with a painted potato, no letters",
    "popcorn_bag": "a shiny puffy red-and-white striped bag with painted popcorn, no letters", "juice_bottle": "a closed glass bottle of tomato juice with a blank label with a painted tomato", "apple_bottle": "a closed glass bottle of golden apple juice with a blank label with a painted apple", "jam_jar": "a closed glass jar of red strawberry jam with a checked cloth on the lid",
    "pickles_jar": "a closed glass jar with whole green cucumbers and dill inside", "honey_jar": "a closed round glass jar of golden honey with a wooden honey dipper beside it", "pasta_box": "an orange cardboard box with a round window, pasta shells can be seen in it, no letters", "tea_box": "a small green box with a painted tea leaf, no letters",
    "coffee_jar": "a closed dark-brown glass jar of ground coffee with a golden lid", "choc_bar": "a chocolate bar in a violet wrapper, half open, the brown squares can be seen", "spread_jar": "a closed glass jar of chocolate spread with a white lid and a painted hazelnut on the label", "lemonade_bottle": "a closed clear bottle of yellow lemonade with a painted lemon on the label",
    "cola_bottle": "a closed bottle of dark brown cola with a red blank label", "kvass_bottle": "a closed amber-brown bottle with a painted ear of wheat on the label", "frozen_pizza": "a flat light-blue square box with a painted pizza and frost on its corners, no letters", "cookies_box": "an open brown cardboard box with three cookies in it", "candy_box": "an open heart-shaped pink-red box of chocolate sweets",
    # для дома
    "essence": "a tiny round glass vial of lilac oil with a cork and a rose petal", "soap": "a pale-green bar of soap with a few white bubbles", "wax": "a yellow block of beeswax with a honeycomb pattern", "candle": "three cream candles of different height with small flames", "thread": "a wooden spool of pink thread with a needle",
    "cloth": "a roll of light-blue cloth", "apron": "a folded terracotta kitchen apron with a pocket", "toy": "a plush toy of a small fluffy ginger pet with very big round ears and a cream muzzle, with a seam on its belly", "perfume": "a round pink perfume bottle with a golden cap and a small bow",
    # наборы
    "breakfast": "an open cardboard box with a croissant, a small yogurt and a cup of coffee in it", "picnic": "a wicker picnic basket with a white cloth, a bottle and a sandwich look out", "tea_set": "a flat basket with a green tea box, cookies and a jar of jam, tied with a ribbon", "beauty_set": "a round pink gift box with a perfume bottle, a soap and a candle in it",
    "gift_box": "a red New Year gift box with a golden ribbon and a fir twig", "feast": "a round festive table with a white cloth, a pizza, a cake, a bowl of salad and a bottle on it",
}
ORDER = ["supply", "base", "dairy", "sauce", "bake", "hot", "snack", "sweet", "drink", "pack", "packed", "home", "set"]
ICONS = [("ui_works", "завод", "a small red-brick factory with a saw-tooth roof and one chimney"), ("ui_works_book", "рецепты", "an open recipe book with a painted jar on its page, no letters"), ("ui_works_deals", "заказы", "a clipboard with a sheet of paper and three green ticks, no letters"),
         ("ui_works_plans", "чертежи", "a half-unrolled blue blueprint with a white drawing of a gear"), ("ui_works_hall", "цех", "a wide factory gate with a round roof, seen from the front"), ("ui_works_bolt", "энергия", "a bold golden lightning bolt"),
         ("ui_works_move", "передвинуть", "four bold brown arrows that point up, down, left and right from one centre"), ("ui_works_copy", "копировать", "two overlapping cream sheets of paper with a small gear on the front one"), ("ui_works_cut", "разобрать", "a crossed wrench and hammer"),
         ("ui_works_undo", "отменить", "one bold brown arrow that curves back to the left"), ("ui_works_rot", "повернуть", "one bold brown arrow bent into an almost closed circle, clockwise")]

SHEETS, BLOCKS, STAGES = [], [], []


def take(*also):
    """Лист собран общими словами из pictures.py, а номер у него свой: сразу после растений. also - какие листы завода приложить ещё."""
    s = P.SHEETS.pop()
    s["n"] = FIRST + len(SHEETS)
    s["file"] = f"{s['n']}.png"
    s["show"] = " ".join([*s["show"].split(), *map(str, also)])
    SHEETS.append(s)


def rows(keys):
    """Четыре станка по четыре кадра."""
    name = lambda k: DATA["MACHINES"][k]["name"].lower()
    more = f"\n\nREFERENCE: the attached picture {FIRST}.png shows the first four machines of the same factory. Take its brushwork, softness, base plate, sizes, metals and colours." if SHEETS else ""
    P.sheet(f"станки: {', '.join(map(name, keys))}", "1:1", 4, 4, [(f"works_{k}_f{i + 1}", f"{name(k)}: {'стоит' if not i else f'работает, кадр {i}'}", (f"{MACHINES[k][0]}; " if not i else f"the same {k_en(k)}, ") + t) for k in keys for i, t in enumerate(MACHINES[k][1])],
            "four machines of a cozy storybook food factory, every one in four frames of its work.", anim=FOUR, extra=LOOK + more, h=150, wmax=PLATE, seq=[4] * 4, show="mill_f kitchen_f", atlas=f"works{len(SHEETS) + 1}",
            note="Каждый ряд это один станок: сначала он стоит, потом три кадра работы. Двигается только то, что названо, остальное совпадает точь-в-точь.")
    take(*([FIRST] if SHEETS else []))


def k_en(k):
    return MACHINES[k][0].split(":")[0].removeprefix("a big ").removeprefix("a giant ").removeprefix("a small ").removeprefix("an ").removeprefix("a ").split(" with ")[0]


def things():
    P.sheet("завод: склад, грузовики и утварь", "1:1", 4, 4, [(f"works_{k}", ru, en) for k, (ru, en, *_) in THINGS.items()], "things that stand inside and around a cozy storybook food factory.",
            extra=f"Every thing stands on its own, drawn large in its cell; the game sets the final size. Sturdy, rounded, a little toy-like: enamel, copper, brass, warm wood. No people, no letters. No smoke.\n\nREFERENCE: the attached picture {FIRST}.png shows the machines of the same factory. Take its brushwork, softness, metals and colours.",
            h={f"works_{k}": v[3] for k, v in THINGS.items()}, wmax={f"works_{k}": v[2] for k, v in THINGS.items()}, atlas="works_things", show="kitchen_f")
    take(FIRST)


def house():
    """Здание на ферме: четыре времени года, днём и с горящими окнами."""
    name = lambda k, lit: "works_house" + (f"!{k}" if k else "") + ("!lit" if lit else "")
    for part in (("", "autumn"), ("winter", "spring")):
        P.sheet(f"завод на ферме: {' и '.join(HOUSE[k][0] for k in part)}, днём и с горящими окнами", "1:1", 2, 2, [(name(k, lit), HOUSE[k][0] + (", в окнах свет" if lit else ""), HOUSE[k][1] if not lit else f"{HOUSE[k][1].split(':')[0]}, exactly the same picture as the one above it, only all windows glow warm yellow, as if the lamps inside are on") for lit in (0, 1) for k in part],
            "one small food factory building in two seasons.", extra="BUILDING: a cozy storybook food factory that belongs to a little farm: a long low red-brick building with a saw-tooth roof of three skylights, two round brick chimneys with cream bands at the back, one a little taller than the other, a big wooden gate in a cream frame in the "
            "middle of the lower-left wall, a big paned window on each side of it, a few wooden crates at the right corner. It stands on a rectangular 2:1 isometric footprint, the long side with the gate faces the lower-left corner. No sign, no letters, no smoke. It is one and the same building in all four cells: the same shape, size and view, only the "
            "decoration of the season and the light in the windows change. The building is painted in ordinary daylight colours, only the glass is bright in the second row. No light rays and no glow around it." + (f"\n\nREFERENCE: the attached picture {SHEETS[-1]['n']}.png shows exactly this building in other seasons. Repeat its shape, size, view and colours." if part[0] else ""),
            h=176, wmax=166, atlas=lambda n: "works_house" + "".join(f"_{k}" for k in HOUSE if k and k in n), show="house_1 mill_f")
        take(*([SHEETS[-1]["n"]] if part[0] else []))


def goods():
    """Значки товаров по шестнадцать на лист, на последнем ещё кнопки завода."""
    ru, kind = {k: v[0] for k, v in DATA["GOODS"].items()}, {k: v[1] for k, v in DATA["GOODS"].items()}
    assert set(GOODS) == set(ru), ("у каждого товара должно быть описание", set(GOODS) ^ set(ru))
    cells = [(f"item_%{k}", ru[k], GOODS[k]) for c in ORDER for k in GOODS if kind[k] == c] + ICONS
    assert len(cells) % 16 == 0, len(cells)
    for i in range(0, len(cells), 16):
        part = cells[i:i + 16]
        P.sheet(f"товары завода, часть {i // 16 + 1}", "1:1", 4, 4, part, "icons of products for a cozy food factory game.", camera=False,
                extra="Every icon is one appetizing product seen from the front and slightly from above, big, simple and clearly readable at 24 pixels: one clear silhouette, few details, strong soft colours. All icons have the same visual size. Labels and boxes are blank or carry only the small painted picture that is named: no letters, no logos.",
                h={c[0]: 40 if c[0].startswith("ui_") else 56 for c in part}, wmax={c[0]: 40 if c[0].startswith("ui_") else 56 for c in part}, atlas=lambda n: "ui_works" if n.startswith("ui_") else "works_goods", show="item_radish item_$soup")
        take()


for _keys in ROWS:
    rows(_keys.split())
assert sorted(" ".join(ROWS).split()) == sorted(MACHINES)
BLOCKS.append(("завод-станки", FIRST, FIRST + len(SHEETS) - 1, f"{P.num('mill_f'):02d}, {P.num('kitchen_f'):02d}, потом ещё {FIRST}"))
_a = FIRST + len(SHEETS)
things()
house()
BLOCKS.append(("завод-склад-и-здание", _a, FIRST + len(SHEETS) - 1, f"{P.num('house_1'):02d}, {P.num('mill_f'):02d}, {P.num('kitchen_f'):02d}, {FIRST}"))
_a = FIRST + len(SHEETS)
goods()
BLOCKS.append(("завод-товары", _a, FIRST + len(SHEETS) - 1, f"{P.num('item_radish'):02d}, {P.num('item_$soup'):02d}"))
STAGES.append(("Завод", FIRST, FIRST + len(SHEETS) - 1, "двадцать станков за работой, склад, грузовики, утварь цеха, здание на ферме, значки всех товаров и кнопок"))

if __name__ == "__main__":
    import sys
    print(len(SHEETS), "листов", *(f"{a}: {b}-{c}" for a, b, c, _ in BLOCKS), sep="\n")
    for x in sys.argv[1:]:
        print("\n" + next(s for s in SHEETS if s["n"] == int(x))["prompt"])

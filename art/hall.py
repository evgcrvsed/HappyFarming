"""Цех сверху: те же станки, что в works.py, но смотрим на них почти отвесно, как в игре про большой завод. Листы идут сразу после завода.
Лежат отдельно, чтобы из-за них не резать заново прежние листы. Режет их loft.py.

Имена спрайтов: hall_mill_f1..f4 (станок стоит и три кадра работы), hall_port, hall_truck_ship, hall_yard_forklift. Пока листа нет, игра рисует эти вещи сама, кодом (client/forge.ts).
Новый станок: строка в MACHINES и место в works.ROWS. Номера листов идут подряд, поэтому новое дописывайте в конец.
"""
import pictures as P
import works as W

FIRST = W.SHEETS[-1]["n"] + 1
PLATE = 186                                                    # ширина подставки станка в точках игры: место у него три на три клетки по 64

VIEW = ("VIEW: a factory building game seen from above. The camera looks straight from the front and steeply down, about 60 degrees, parallel projection, no perspective. Everything stands square to the viewer: a square base is an upright SQUARE with horizontal and vertical edges, "
        "its front edge is at the bottom. Never a diamond, never isometric, never turned to a corner. Mostly the tops of things are seen and under them a low strip of their front sides. Round lids, wheels and bowls look like almost round, slightly flattened circles.")
LOOK = ("MACHINES: friendly storybook factory machines, sturdy and a little toy-like: rounded enamel bodies, copper pipes, brass bands, rivets and dials, a little warm wood. Real mechanisms, not characters: no faces, no eyes, no people, no animals, no flowers. "
        "Every machine stands on one and the same low square dark-grey metal base plate with rounded corners and a yellow-and-brown safety stripe along its front edge, the bottom one. The plate has the same size in every cell and it is the widest part of the picture: nothing sticks out sideways over it. "
        "The machine fills the plate almost completely and may rise over its back edge by a quarter of its height, not more. No floor around the plate, no smoke and no steam clouds: the game adds them.")
# станок: (что видно сверху и что в нём движется, [четыре кадра])
MACHINES = {
    "mill": ("a flour mill: a big round grey millstone in a round wooden tub in the middle of a cream enamel body, a small square hopper with yellow corn at the back edge of the stone, a brass gear on the right side of the body, a small cloth sack of flour in front",
             ["at rest", "the millstone and the gear have turned by 20 degrees", "turned by 40 degrees", "turned by 60 degrees"]),
    "press": ("an oil and juice press: a strong dark-red frame, a big round steel press plate with a brass hand wheel with four spokes in the middle, a glass tub with golden oil in front of the plate",
              ["at rest", "the hand wheel has turned by 20 degrees, the plate is a little lower", "the wheel has turned by 45 degrees, the oil splashes a little in the tub", "the wheel has turned by 70 degrees, the plate is a little higher"]),
    "evap": ("a sea water evaporator: a very wide round copper pan with light-blue water that takes almost the whole plate, a crust of white salt on its rim, a low pink brick firebox with a small glowing door in front, a bent copper pipe with a brass valve at the back",
             ["calm water", "a few round bubbles", "many bubbles", "bubbles in other places"]),
    "stove": ("a factory stove: a square cream and orange body, on its top a black frying pan with a golden pancake at the front left and a copper pot with a round lid at the back right, two hot plates glow orange, a long fire window in the front side, a short chimney pipe at the back left",
              ["everything lies still", "the lid of the pot has moved a little to the left", "the pancake has slid to the edge of the pan, the lid is back", "the pancake lies on its other side, the lid has moved a little to the right"]),
    "mixer": ("a giant kitchen mixer: a mint-green enamel column and arm at the back, in front of it a big round steel bowl full of thick cream with one wire whisk in it",
              ["the whisk stands in the middle of the bowl", "the whisk is at the left side of the bowl, the cream makes a wave", "the whisk is at the front of the bowl", "the whisk is at the right side of the bowl"]),
    "oven": ("a bakery oven: a big round dome of pink bricks seen from above, a square brick chimney at its back right corner, in front an arched mouth that glows warm orange and a steel tray with four golden loaves",
             ["the tray is deep inside, the fire glows calmly", "the tray has come out by a quarter", "the tray is halfway out, the fire is bright", "the tray has gone back by a quarter"]),
    "pot": ("a big round turquoise boiling kettle with brass bands, its round copper lid with a knob in the middle is the biggest thing in the picture, a pressure gauge with a red needle on the left, a copper pipe with a valve on the right, a low firebox with a glowing door in front",
            ["the lid is closed", "the lid has moved a little to the left, a narrow strip of hot soup can be seen", "the lid has moved a little to the back, white foam looks out", "the lid has moved a little to the right"]),
    "steam": ("a steam engine: a long dark-red boiler with three brass bands lies from left to right, a round front with a fire door full of glowing coals at its left end, a short black chimney near it, a big spoked flywheel at the right end and a steel piston rod in front of the boiler",
              ["the piston rod is at the left", "the flywheel has turned by 20 degrees, the rod is in the middle", "turned by 40 degrees, the rod is at the right", "turned by 60 degrees, the rod is in the middle again"]),
    "sep": ("a cream separator: a tall round steel drum with blue slanting stripes, a brass funnel in the middle of its top, two curved copper spouts over two small open milk cans in front, a hand wheel on the right side",
            ["at rest", "the stripes and the wheel have turned a little, a thin white stream runs from the left spout", "turned further, thin streams run from both spouts", "turned further, a thin stream runs from the right spout"]),
    "ferm": ("a fermentation unit: two big round oak barrels with steel hoops and round lids stand side by side, between them an upright glass tube with golden liquid, copper pipes join them at the back",
             ["both lids are closed", "the lid of the left barrel is open a little, foam looks out", "both lids are closed, bubbles in the tube", "the lid of the right barrel is open a little, foam looks out"]),
    "cutter": ("a vegetable cutter: a solid green steel table, a big round toothed steel blade lies flat in the middle of its top, behind it a wooden pusher with three potatoes, in front a small chute with slices",
               ["at rest", "the blade has turned by 15 degrees, the pusher is a little nearer to the blade", "the blade has turned by 30 degrees, the pusher touches the blade", "the blade has turned by 45 degrees, the pusher goes back"]),
    "glass": ("a glass furnace: a round orange brick dome with steel bands and a short round chimney in its middle, in front a round glowing mouth and a steel stand with a blowpipe and a glowing bubble of molten glass at its end",
              ["a small round bubble", "the bubble is bigger, the mouth is brighter", "the bubble is big and pear-shaped, the mouth is very bright", "the bubble is middle-sized again"]),
    "paper": ("a cardboard machine: three big rollers with cream paper lie from left to right between two blue steel side walls, in front of them a flat table with a sheet of cardboard, a brass gear on the right side",
              ["the sheet of cardboard lies flat", "the rollers and the gear have turned, the edges of the sheet rise", "turned further, the sheet has become an open box", "turned further, the walls of the box are half down again"]),
    "fill": ("a filling machine: a big round steel turntable with six glass bottles that stand in a ring, behind it a round red tank with a copper pipe that ends in a brass nozzle over the ring",
             ["at rest", "the turntable with the bottles has turned by 15 degrees", "turned by 30 degrees", "turned by 45 degrees, the nozzle is lowered"]),
    "dryer": ("a drying cabinet: a big square box of cream enamel and light wood, a large round fan behind a brass grille takes almost its whole top, in front a strip with two mesh trays with pasta and tea leaves, a bent pipe at the back",
              ["at rest", "the fan has turned by 25 degrees", "the fan has turned by 50 degrees", "the fan has turned by 75 degrees"]),
    "freezer": ("a freezing cabinet: a square light-blue enamel box with rounded corners and white hoarfrost on its edges, a round cooling fan on its top, in front a wide window with ice cream cones behind it and small icicles",
                ["at rest", "the fan has turned by 25 degrees", "the fan has turned by 50 degrees, the window is a little brighter", "the fan has turned by 75 degrees"]),
    "robot": ("an assembly table: a wide steel table with an open cardboard box at its left end and a row of small jars at its right end, behind it in the middle one strong yellow robot arm with brown joints and a soft two-finger gripper that reaches over the table; it is a machine without a face",
              ["the gripper is above the middle of the table", "the arm has turned to the right, the gripper is over the jars", "the gripper holds one jar above the middle", "the arm has turned to the left and lowers the jar into the box"]),
    "still": ("a distillery: a big round onion-shaped copper still on a low brick firebox at the left, a swan-neck pipe leads from its top to a tall glass cylinder with a lilac spiral tube at the right, a small round bottle in front of the cylinder",
              ["at rest", "the lilac liquid is a third of the way down the spiral", "the liquid is two thirds of the way down", "the liquid is at the bottom, a drop falls into the bottle"]),
    "loom": ("a weaving loom: a strong square wooden frame, cream threads are stretched over it from the back to the front, a roll of finished light-blue cloth in front, a wooden shuttle on the threads, a brass gear on the right side",
             ["the shuttle is at the left edge", "the shuttle is in the middle, the wooden bar is pushed back", "the shuttle is at the right edge, the bar is in front", "the shuttle is in the middle again, the bar is pushed back"]),
    "ship": ("a loading dock: a flat steel platform with rollers leads from the front to a red open booth with a cream awning and a grey roller shutter at the back, two low red side walls, one cardboard box on the rollers",
             ["the shutter is closed, the box lies in front", "the shutter is half open, the box has moved a little to the back", "the shutter is open, the box is halfway inside", "the box is gone, the shutter is half closed"]),
}
# что ещё стоит в цеху и во дворе: (по-русски, по-английски, ширина, высота)
THINGS = {
    "port": ("дронопорт", "a drone port: a square light-blue metal platform with rounded corners and a yellow-and-brown stripe along its front edge, on it a big round landing mark of blue, cream and brass rings, a small lamp in every corner, a small control box with an antenna at the back", PLATE, 400),
    "bunker": ("большой ящик", "a big steel storage bin: a square grey-blue body with brass corners, a large round closed hatch in the middle of its top, a yellow-and-brown stripe along its front edge", PLATE, 400),
    "box": ("ящик", "a square wooden chest with brass corners and a flat closed lid", 56, 400),
    "out": ("люк со склада", "a floor hatch that gives goods out: a low square blue metal box with rounded corners, in its top a round steel ring around a dark empty hole", 60, 400),
    "in": ("люк на склад", "a floor hatch that takes goods in: a low square amber metal box with rounded corners, in its top a square dark opening behind four steel bars", 60, 400),
    "truck_supply": ("грузовик привёз сырьё", "a small round-cornered delivery truck with a blue cab and a closed cream box body, it drives exactly to the right: its long side and its roof are seen, three wheels, no letters", 290, 400),
    "truck_ship": ("грузовик за товаром", "the same truck with a dark-red cab and an open cream body full of neat cardboard boxes, it also drives exactly to the right", 290, 400),
    "yard_container": ("синий контейнер", "a long blue steel shipping container with ribs, its narrow side with two doors is in front, so it goes from the front to the back", 96, 260),
    "yard_container2": ("рыжий контейнер", "the same container in warm orange with a rolled tarpaulin on its roof", 96, 260),
    "yard_forklift": ("погрузчик", "a small yellow forklift with an empty seat and a wooden pallet on its fork, it looks to the front", 100, 170),
    "yard_pipes": ("трубы", "a neat pile of six copper and steel pipes that lie from left to right between two wooden wedges", 108, 120),
    "yard_gas": ("баллоны", "four light-blue and red gas bottles in a steel rack", 84, 120),
    "yard_tank": ("бак", "a big round steel tank with brass bands, a hatch in the middle of its top and a short copper pipe", 104, 170),
    "yard_pallets": ("пустые поддоны", "a stack of five empty wooden pallets, slightly uneven", 98, 110),
    "yard_bins": ("баки для мусора", "three closed bins with wheels side by side: green, blue and yellow, no letters", 108, 110),
    "yard_cart": ("тележка", "a steel hand cart with two cardboard boxes on it", 74, 130),
}
SHEETS, BLOCKS, STAGES = [], [], []


def take(*also):
    """Лист собран общими словами из pictures.py, а номер у него свой: сразу после завода. also - какие листы приложить образцом."""
    s = P.SHEETS.pop()
    s["n"] = FIRST + len(SHEETS)
    s["file"] = f"{s['n']}.png"
    s["show"] = " ".join(str(n) for n in also)
    SHEETS.append(s)


def rows(keys, old):
    """Четыре станка по четыре кадра. old - лист, где те же станки нарисованы наискосок."""
    name, short = lambda k: W.DATA["MACHINES"][k]["name"].lower(), lambda k: MACHINES[k][0].split(":")[0].removeprefix("a big ").removeprefix("a giant ").removeprefix("an ").removeprefix("a ")
    more = (f"\n\nREFERENCE: the attached picture {old}.png shows exactly these four machines in the same order, but from a corner. Keep their design, materials and colours, and turn them: now they are seen from above and from the front, as written in VIEW."
            + (f" The attached picture {FIRST}.png shows the right view, plate and size: repeat them." if SHEETS else ""))
    P.sheet(f"цех сверху: {', '.join(map(name, keys))}", "1:1", 4, 4, [(f"hall_{k}_f{i + 1}", f"{name(k)}: {'стоит' if not i else f'работает, кадр {i}'}", (f"{MACHINES[k][0]}; " if not i else f"the same {short(k)}, ") + t) for k in keys for i, t in enumerate(MACHINES[k][1])],
            "four machines of a cozy storybook food factory seen from above, every one in four frames of its work.", camera=False, anim=W.FOUR, extra=VIEW + "\n\n" + LOOK + more, h=300, wmax=PLATE, seq=[4] * 4, atlas=f"hall{len(SHEETS) + 1}",
            note="Вид сверху, а не наискосок: подставка это ровный квадрат. Каждый ряд один станок: сначала он стоит, потом три кадра работы.")
    take(old, *([FIRST] if SHEETS else []))


def things():
    P.sheet("цех сверху: склад, дронопорт, грузовики и двор", "1:1", 4, 4, [(f"hall_{k}", ru, en) for k, (ru, en, *_) in THINGS.items()], "things of a cozy storybook food factory seen from above.", camera=False,
            extra=VIEW + "\n\nEvery thing stands on its own, drawn large in its cell; the game sets the final size. Sturdy, rounded, a little toy-like: enamel, steel, copper, brass, warm wood. No people, no letters, no smoke.\n\n"
            f"REFERENCE: the attached picture {FIRST}.png shows the machines of the same factory from the same height. Take its view, brushwork, softness, metals and colours.",
            h={f"hall_{k}": v[3] for k, v in THINGS.items()}, wmax={f"hall_{k}": v[2] for k, v in THINGS.items()}, atlas="hall_things", note="Вид сверху, а не наискосок: квадратное остаётся квадратным.")
    take(FIRST)


assert sorted(MACHINES) == sorted(W.MACHINES)
for _i, _keys in enumerate(W.ROWS):
    rows(_keys.split(), W.FIRST + _i)
things()
BLOCKS.append(("цех-сверху", FIRST, FIRST + len(SHEETS) - 1, f"{W.FIRST}–{W.FIRST + len(W.ROWS) - 1}, потом ещё {FIRST}"))
STAGES.append(("Цех", FIRST, FIRST + len(SHEETS) - 1, "станки, дронопорт, люки, грузовики и двор сверху, как их видно в самом цеху"))

if __name__ == "__main__":
    import sys
    print(len(SHEETS), "листов", *(f"{a}: {b}-{c}" for a, b, c, _ in BLOCKS), sep="\n")
    for x in sys.argv[1:]:
        print("\n" + next(s for s in SHEETS if s["n"] == int(x))["prompt"])

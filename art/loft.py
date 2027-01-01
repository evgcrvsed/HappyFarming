"""Нарезка листов из hall.py: цех сверху. Режет их та же кузница (smith.py), что и остальной завод: станок и здесь меряется по подставке, а неподвижное берётся с первого кадра.
Здесь листы только добавлены в её список. Отдельно от smith.py это лежит потому, что подпись прежних листов считается по нему: правка там заставила бы резать их заново.
"""
import re

import atlas
import smith
from hall import BLOCKS, SHEETS                                # noqa: F401  (BLOCKS берёт служба)

smith.BY.update((s["n"], s) for s in SHEETS)
atlas.SPEC.update((c["name"], c) for s in SHEETS for c in s["cells"])
smith.GLASS = re.compile(r"(works|hall)_(ferm|fill|press|still)_|item_%")

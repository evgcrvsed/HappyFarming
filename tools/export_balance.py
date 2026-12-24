"""Переносит баланс из старого data.py в shared/balance.json (1 в 1).

Запуск из корня проекта:  python tools/export_balance.py    Старая игра лежит в папке legacy, в репозитории её нет.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "legacy"))
import data as D  # noqa: E402

KEYS = ("DIG_COST FERT_COST START_GOLD START_DIAMONDS FUEL_MAX FUEL_REGEN_SEC WET_BONUS FERT_BONUS SPEEDS CROPS TREES ANIMALS DECOR BUILDS "
        "RECIPES TRACTORS FUEL_CAN EXPAND START_SIZE NEIGHBOURS GIFTS AWARDS TUTORIAL").split()
out = {k: getattr(D, k) for k in KEYS}
# украшения, которых в старой игре не было (листы 86 и 87)
NEW_DECOR = {"barrel": ("Бочка", 3, 90, (1, 1)), "pinwheel": ("Вертушка", 2, 60, (1, 1)), "birdhouse": ("Скворечник", 4, 180, (1, 1)),
             "campfire": ("Костёр", 6, 250, (1, 1)), "cart": ("Тележка с цветами", 7, 450, (2, 1)), "snowman": ("Снеговик", 9, 500, (1, 1))}
for k, (name, lvl, cost, size) in NEW_DECOR.items():
    out["DECOR"][k] = dict(name=name, lvl=lvl, cost=cost, dia=False, size=size, xp=max(1, cost // 10))
with open(os.path.join(HERE, "..", "shared", "balance.json"), "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
print({k: len(v) for k, v in out.items() if hasattr(v, "__len__")})

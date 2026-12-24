"""Готовые картинки для сервера: берёт то, что нарезала служба art, и оставляет только нужные игре файлы.

docker compose cp art:/out нарезано
python web/tools/pack_ready.py нарезано web/art/ready
"""
import json
import os
import shutil
import sys


def names(v):
    """Все строки внутри описания картинок."""
    if isinstance(v, str):
        yield v
    elif isinstance(v, (list, dict)):
        for x in v.values() if isinstance(v, dict) else v:
            yield from names(x)


if __name__ == "__main__":
    src, dst = sys.argv[1:3]
    here = set(os.listdir(src))
    with open(os.path.join(src, "manifest.json"), encoding="utf-8") as f:
        need = {n for n in names(json.load(f)) if n in here} | {"manifest.json", "status.json"}
    os.makedirs(dst, exist_ok=True)
    for n in set(os.listdir(dst)) - need:                      # прошлые версии листов
        os.remove(os.path.join(dst, n))
    for n in need:
        shutil.copyfile(os.path.join(src, n), os.path.join(dst, n))
    print(f"файлов: {len(need)}, вместе {sum(os.path.getsize(os.path.join(dst, n)) for n in need) / 1e6:.1f} МБ")

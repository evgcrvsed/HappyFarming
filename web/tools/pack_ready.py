"""Готовые картинки для сервера: берёт то, что нарезала служба art, и оставляет только нужные игре файлы.

docker compose cp art:/out нарезано
python web/tools/pack_ready.py нарезано web/art/ready
"""
import json
import os
import shutil
import sys


def wardrobe(folder):
    """Описание одежды и картинки, которые в нём названы."""
    try:
        with open(os.path.join(folder, "wear.json"), encoding="utf-8") as f:
            return {"wear.json"} | {"wear/" + v[0] for v in json.load(f)["items"].values()}
    except FileNotFoundError:
        return set()


def files(folder):
    """Всё, что лежит в папке, вместе с подпапкой wear."""
    return {os.path.relpath(os.path.join(d, n), folder).replace(os.sep, "/") for d in (folder, os.path.join(folder, "wear")) if os.path.isdir(d) for n in os.listdir(d) if os.path.isfile(os.path.join(d, n))}


def names(v):
    """Все строки внутри описания картинок."""
    if isinstance(v, str):
        yield v
    elif isinstance(v, (list, dict)):
        for x in v.values() if isinstance(v, dict) else v:
            yield from names(x)


if __name__ == "__main__":
    src, dst = sys.argv[1:3]
    here = files(src)
    with open(os.path.join(src, "manifest.json"), encoding="utf-8") as f:
        need = {n for n in names(json.load(f)) if n in here} | {"manifest.json", "status.json"} | wardrobe(src)
    os.makedirs(os.path.join(dst, "wear"), exist_ok=True)
    for n in files(dst) - need:                                # прошлые версии листов
        os.remove(os.path.join(dst, n))
    for n in need:
        shutil.copyfile(os.path.join(src, n), os.path.join(dst, n))
    print(f"файлов: {len(need)}, вместе {sum(os.path.getsize(os.path.join(dst, n)) for n in need) / 1e6:.1f} МБ")

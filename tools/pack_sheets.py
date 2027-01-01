"""Делает из больших листов лёгкие, чтобы хранить их в репозитории: фон убран, прозрачность настоящая, вес раз в десять меньше.
Служба картинок понимает их так же, как исходные. Листы 1 и 2 остаются в PNG: их прикладывают к промптам как образец стиля.
Манекен и голова тоже остаются в PNG, а с листов одежды убирается только розовый фон: голубая кукла нужна, по ней вещи вырезают.

python tools/pack_sheets.py <папка с листами> <куда> [номера]
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art"))
import dress                                                   # noqa: E402
import flock                                                   # noqa: E402
import garden                                                  # noqa: E402
import loft                                                    # noqa: E402, F401  (добавляет листы цеха сверху)
import smith                                                   # noqa: E402
from pictures import SHEETS                                    # noqa: E402
from service import scan                                       # noqa: E402
from slicer import load, matte, own_purple, rinse              # noqa: E402


def fold(n, src, dst):
    """Лист одежды. Сжатие без потерь: иначе поплывёт граница голубого. Цвет округляем на единицу-другую, этого не видно."""
    px = dress.fit(src)
    if px is None:
        raise ValueError(f"лист {n} не квадратный")
    rgb, a, _ = dress.clear(px, dress.BY[n]["kind"] == "face")
    c = dress.tone(rgb)
    bare = (a > .97) & (c > .6 * (dress.usual(c, a > .95) or 9))
    calm = ndi.gaussian_filter(rgb * bare[..., None], (3, 3, 0)) / np.maximum(ndi.gaussian_filter(bare.astype(np.float32), 3), .01)[..., None]
    rgb = np.where((ndi.distance_transform_edt(bare) > 8)[..., None], calm, rgb)       # кукла вдали от вещей ни на что не влияет: ровная она почти ничего не весит
    al = np.where(a <= 0, 0, np.where(a >= 1, 255, (a * .92 + .04) * 255))
    out = np.dstack([(rgb * 85).round() * 3 * (a > 0)[..., None], al])
    Image.fromarray(out.clip(0, 255).round().astype(np.uint8), "RGBA").save(dst, "WEBP", lossless=True, quality=100, method=6, exact=True)
    return n, os.path.getsize(dst)


def pack(job):
    n, src, dst = job
    if n in dress.BY:
        return fold(n, src, dst)
    if n < 3:
        Image.open(src).convert("RGB").save(dst, "PNG", optimize=True)      # точка в точку, но без служебных пометок внутри файла
        return n, os.path.getsize(dst)
    s, px = flock.BY.get(n) or garden.BY.get(n) or smith.BY.get(n) or SHEETS[n - 1], load(src)
    if s["mode"] == "whole":
        Image.fromarray((px[..., :3] * 255).round().astype(np.uint8)).save(dst, "WEBP", quality=92, method=6, use_sharp_yuv=True)
        return n, os.path.getsize(dst)
    rgb, a, kind = matte(px)
    own = garden.by_cell(s) if n in garden.BY else smith.by_cell(s) if n in smith.BY else own_purple      # новые растения и завод чистятся по клеткам, как в самой службе
    if kind == "маджента" and s["mode"] in ("anim", "sprites") and not own(rgb, a):
        rgb, a = rinse(rgb, a, .10)
    # цвет продолжается за край рисунка: тогда при сжатии фон не подкрашивает кромку
    far, near = ndi.distance_transform_edt(a < .5, return_indices=True)
    rgb = np.where((a < .5)[..., None], rgb[near[0], near[1]], rgb)
    rgb[far > 24] = rgb[a > .5].mean(0) if (a > .5).any() else 0
    al = np.where(a <= 0, 0, np.where(a >= 1, 1, a * .92 + .04))
    out = np.dstack([rgb, al])
    Image.fromarray((np.clip(out, 0, 1) * 255).round().astype(np.uint8), "RGBA").save(dst, "WEBP", quality=90, alpha_quality=100, method=6, exact=True, use_sharp_yuv=True)
    return n, os.path.getsize(dst)


if __name__ == "__main__":
    src, dst, only = sys.argv[1], sys.argv[2], {int(v) for v in sys.argv[3:]}
    os.makedirs(dst, exist_ok=True)
    found, _ = scan(src)
    jobs = [(n, f[0], os.path.join(dst, f"{n:02d}" + (".png" if n < 3 else ".webp"))) for n, f in sorted(found.items()) if not only or n in only]
    jobs += [(0, os.path.join(src, f), os.path.join(dst, f)) for f in ("mannequin.png", "head.png") if not only and os.path.exists(os.path.join(src, f))]
    jobs = [j for j in jobs if not os.path.exists(j[2]) or os.path.getmtime(j[2]) < os.path.getmtime(j[1])]
    with ProcessPoolExecutor(max(1, min(6, (os.cpu_count() or 2) - 1))) as pool:
        total = sum(size for _, size in pool.map(pack, jobs))
    print(f"листов: {len(jobs)}, вместе {total / 1e6:.1f} МБ")

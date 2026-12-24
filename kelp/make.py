"""Makes the three pictures kelp.js uses, from the KelpCheck banner's own script and photo:

    "PATH_TO_KELPCHECK/.venv/bin/python" -B kelp/make.py "PATH_TO_KELPCHECK"

Needs numpy, scipy and Pillow. The photo, (c) Ralph Pace, is not in that repository's git.
For another photo, also put the numbers this prints into kelp.js.
"""
import importlib.util
import os
import sys

import numpy as np
from PIL import Image

repo, out = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("hero", repo + "/docs/figures/readme/source/hero_from_photo.py")
hero = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hero)

photo = Image.open(repo + "/data/raw/readme/kelp_monterey_ralph_pace.webp").convert("RGB")
photo = photo.resize((hero.W, round(photo.height * hero.W / photo.width)), Image.LANCZOS)
view = photo.crop((0, 200 - hero.MARGIN, hero.W, 200 + hero.H + hero.MARGIN))
f = hero.fields(view)

# the same values the banner takes at its cell centers
row, col = np.mgrid[0:hero.H // hero.CH + 1, 0:hero.W // hero.CW]
spot = [row * hero.CH + hero.CH / 2 + hero.MARGIN, col * hero.CW + hero.CW / 2]
big, lum = (hero.map_coordinates(f[k], spot, order=1, mode="nearest") for k in ("big", "lum"))
print("mean direction", f["c2"].mean().round(5), f["s2"].mean().round(5), "stroke widths change at", np.quantile(lum, [.25, .5, .75]).round(3))


def small(a, w, h):
    """a field as bytes, averaged down to w x h"""
    a = np.asarray(Image.fromarray(a.astype("f4")).resize((w, h), Image.BOX))
    return (np.clip(a, 0, 1) * 255 + .5).astype("u1")


# about one color per stroke: enough to draw from, too small to pass for a copy of the photo
Image.fromarray(np.stack([small(f[k], 240, 112) for k in "rgb"], -1)).save(out + "/color.webp", quality=80, method=6)

# top half: the strands' direction (two numbers) and how much is kelp; bottom half: when the swell reaches each patch
top = np.stack([small(f["c2"] / 2 + .5, 240, 112), small(f["s2"] / 2 + .5, 240, 112), small(f["kelp"], 240, 112)], -1)
late = small((f["big"] - big.mean()) / np.ptp(big) / 2 + .5, 240, 112)
Image.fromarray(np.concatenate([top, np.repeat(late[..., None], 3, -1)])).save(out + "/field.webp", lossless=True, method=6)

# the still picture is the first frame of the banner's kelp, before the title and the dimming
Image.fromarray((next(hero.frames(view)) * 255 + .5).astype("u1")).save(out + "/still.webp", quality=38, method=6)

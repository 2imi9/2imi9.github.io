"""The pictures of the film. sheets.webp: one piece of Boston, 400 m wide, seen by three satellites on four dates (6 across, 4 down). boston.webp: the whole 10.24 km in summer.
scans.webp: the same 10.24 km as the other satellites see it, in gray; film.js colors it like the sheets. Across: Landsat heat in summer (its picture ends in the southwest; the middle value fills the corner, and film.js fades it out) | Sentinel-1 radar, mean of the four dates, which calms its speckle | land.
Across: Sentinel-1 radar | Sentinel-2 colors | Sentinel-2 infrared | Sentinel-2 haze band | Landsat gray band | Landsat heat. Down: winter, spring, summer, autumn.
Usage: python pictures.py FOLDER OUT_FOLDER      (FOLDER: the scenes from scenes.py)"""
import sys
import numpy as np
from PIL import Image, ImageFilter
ROW, COL, SIDE, ZOOM = 544, 328, 40, 4      # upper left corner in the 10.24 km picture, 10 m pixels
folder, out = sys.argv[1:3]; seasons = ("winter", "spring", "summer", "autumn"); load = lambda n: np.load(f"{folder}/{n}.npz")
A = 8      # a little ground around the piece, so that the enlargement has no false edge
def piece(a, how=Image.LANCZOS):
    """cut the piece (plus a margin) out of a band of any resolution and enlarge it"""
    k = a.shape[0] / 1024; box = [(COL - A) * k, (ROW - A) * k, (COL + SIDE + A) * k, (ROW + SIDE + A) * k]; n = (SIDE + 2 * A) * ZOOM
    return np.asarray(Image.fromarray(a.astype("f4")).resize((n, n), how if k >= 1 else Image.BICUBIC, box=box))[A * ZOOM:-A * ZOOM, A * ZOOM:-A * ZOOM]
tone = lambda x, low, high, gamma=1.0: np.clip((x - low) / (high - low), 0, 1) ** gamma
def ramp(v, *colors):
    c = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in colors], "f4"); x = np.clip(v, 0, 1) * (len(colors) - 1); i = np.minimum(x.astype(int), len(colors) - 2); f = (x - i)[..., None]; return c[i] * (1 - f) + c[i + 1] * f
rows = []
for s in seasons:
    two, one, land = load("s2_" + s), load("s1_" + s), load("ls_" + s); ice = s == "winter"      # in winter the river is frozen and white: another scale
    radar = 10 * np.log10(np.maximum(piece(one["vv"]), 1e-4)); heat = piece(land["lwir11"]) * .00341802 + 149 - 273.15; surface = lambda b: piece(land[b]) * .275 - 2000
    light = np.dstack([piece(two[b]) for b in ("B04", "B03", "B02")]); color = tone(light, 0, np.percentile(light, 99.5 if ice else 95) * (1 if ice else 1.25), .42 if ice else .62) * 255; color = color.mean(-1, keepdims=True) + (color - color.mean(-1, keepdims=True)) * .92
    rows.append(np.hstack([
        ramp(tone(radar, -19, 4), "#1c3338", "#7b9497", "#f1f1ec"), color,
        ramp(tone(piece(two["B8A"]), 150, 6500 if ice else 4400, .85), "#143a40", "#4f8c7a", "#e8ecda"),
        ramp(tone(piece(two["B01"]), 150, 6500 if ice else 1500), "#355962", "#a3b9bc", "#f4efe9"),
        ramp(tone((surface("red") + surface("green")) / 2, 0, 7600 if ice else 2300, .7), "#26292b", "#8f9293", "#f5f2ee"),
        ramp(tone(heat, *np.percentile(heat, [1, 99])), "#4a3227", "#b9703d", "#f5dcae")]))
sheet = np.vstack(rows).clip(0, 255).astype("u1"); Image.fromarray(sheet).save(out + "/sheets.webp", quality=84, method=6)

city = np.dstack([tone(load("s2_summer")[b].astype("f4"), 0, 2700, .62) for b in ("B04", "B03", "B02")]) * 255; gray = city.mean(-1, keepdims=True)
Image.fromarray((gray + (city - gray) * .92).clip(0, 255).astype("u1")).resize((768, 768), Image.LANCZOS).save(out + "/boston.webp", quality=62, method=6)

half = lambda a: np.asarray(Image.fromarray(a.astype("f4")).resize((512, 512), Image.BOX if a.shape[0] == 1024 else Image.BICUBIC)); land = load("ls_summer")["lwir11"]; known = np.clip(half(land > 0), 0, 1); heat = half(land) / np.maximum(known, .2) * .00341802 + 149 - 273.15
radar = 10 * np.log10(np.maximum(half(np.mean([load("s1_" + s)["vv"] for s in seasons], 0)), 1e-4)); two = load("s2_summer"); green, infra = (two[b].astype("f4") for b in ("B03", "B08")); dry = Image.fromarray(((green - infra) / np.maximum(green + infra, 1) < .02).astype("u1") * 255).filter(ImageFilter.GaussianBlur(4))      # water is brighter in green than in infrared
scans = np.hstack([np.where(known > .9, tone(heat, *np.percentile(heat[known > .99], [1, 99])), .6), tone(radar, -19, 4), half(np.asarray(dry)) / 255])
r, c = np.nonzero((known <= .9) & (np.arange(512)[:, None] > 256)); print("Landsat ends at row %.1f + %.3f x column, in squares of 80 m" % tuple(np.polyfit(np.unique(c) / 4, [r[c == x].min() / 4 for x in np.unique(c)], 1)[::-1]))
Image.fromarray((scans * 255).round().clip(0, 255).astype("u1")).convert("RGB").save(out + "/scans.webp", quality=22, method=6)

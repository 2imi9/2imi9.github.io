"""Draw the sea floor off Boston for the color view: lines.svg (depth lines) and relief.webp (light and shadow in gray, blended into the page color).
Usage: python make.py DEPTHS.nc OUT_FOLDER
Depths: ETOPO 2022, 15 arc-seconds, NOAA National Centers for Environmental Information, public domain. The part used here (15 MB) is
https://coastwatch.pfeg.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.nc?z[(36.5):1:(43.5)][(-73.5):1:(-64.5)]"""
import sys
import numpy as np, contourpy
from PIL import Image
NORTH, SOUTH, WEST, EAST = 42.78, 36.62, -72.75, -66.05      # the part of the sea that is drawn, in degrees
W, FINE = 1500, 2                                          # the drawing is W wide; the lines are written in 1/FINE steps
H = round(W * (NORTH - SOUTH) / ((EAST - WEST) * np.cos(np.radians((NORTH + SOUTH) / 2))))
FAINT = [20, 40, 60, 80, 120, 140, 160, 180, *range(400, 5000, 200)]
STRONG = [100, 200, *range(1000, 5000, 1000)]              # metres

raw = open(sys.argv[1], "rb").read(); ny, nx = 1681, 2161; at = len(raw) - ny * nx * 4      # the file ends with the depths, right after the latitudes and longitudes
deg = np.frombuffer(raw[at - (ny + nx) * 8:at], ">f8"); lat, lon = deg[:ny], deg[ny:]; z = np.frombuffer(raw[at:], ">f4").reshape(ny, nx).astype(float)

def blur(a, s):
    r = max(1, int(3 * s)); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    for ax in (0, 1):
        pad = [(0, 0), (0, 0)]; pad[ax] = (r, r); q = np.pad(a, pad, mode="edge"); a = sum(w * np.take(q, np.arange(i, i + a.shape[ax]), axis=ax) for i, w in enumerate(k))
    return a

def heights(w, h):                                         # the depths on a w x h grid of the drawing
    y = (NORTH - (np.arange(h) + .5) / h * (NORTH - SOUTH) - lat[0]) / (lat[1] - lat[0]); x = (WEST + (np.arange(w) + .5) / w * (EAST - WEST) - lon[0]) / (lon[1] - lon[0])
    i, j = y.astype(int), x.astype(int); u, v = (y - i)[:, None], x - j
    return (g[i][:, j] * (1 - v) + g[i][:, j + 1] * v) * (1 - u) + (g[i + 1][:, j] * (1 - v) + g[i + 1][:, j + 1] * v) * u

# the deep sea was measured coarsely and shows the tracks of the ships: smooth it more, the deeper it is
a, b = np.clip((-z - 300) / 1500, 0, 1), np.clip((-z - 2600) / 900, 0, 1); g = (blur(z, .8) * (1 - a) + blur(z, 1.8) * a) * (1 - b) + blur(z, 4) * b

# relief, lit from the upper left. Depths are squeezed first, so that the low banks of the shelf show beside the canyons
d = heights(W, H); s = np.where(d < 0, -np.log1p(np.maximum(-d, 0) / 60) * 420, 12); sy, sx = np.gradient(s); k = .0825
light = np.tanh(1.1 * ((sx * k * .55 + sy * k * .6 + .58) / np.sqrt((sx * k) ** 2 + (sy * k) ** 2 + 1) / .58 - 1)); light[d >= 0] = 0; light = np.sign(light) * np.maximum(np.abs(light) - .035, 0)      # the almost flat deep sea becomes quite flat: its last faint slopes would only show up as square blocks after compression
Image.fromarray((128 + light * 118).round().astype("u1")).save(sys.argv[2] + "/relief.webp", quality=52, method=6)      # middle gray changes nothing, lighter and darker spots lighten and darken the page color

def simplify(p, slack):                                    # drop every point that lies closer than `slack` to the line between its neighbours
    keep = np.zeros(len(p), bool); keep[[0, -1]] = True; todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2: continue
        q, e = p[a + 1:b] - p[a], p[b] - p[a]; n = np.hypot(*e); off = np.abs(q[:, 0] * e[1] - q[:, 1] * e[0]) / n if n > 1e-9 else np.hypot(*q.T); i = int(off.argmax())
        if off[i] > slack: keep[a + 1 + i] = True; todo += [(a, a + 1 + i), (a + 1 + i, b)]
    return p[keep]

lines = contourpy.contour_generator(np.arange(W) + .5, np.arange(H) + .5, d)
def path(levels, least):                                   # all lines of these depths; loops shorter than `least` are left out
    out = ""
    for line in (l for m in levels for l in lines.lines(-m)):
        if np.hypot(*np.diff(line, axis=0).T).sum() < least: continue
        p = np.round(simplify(line, .35) * FINE).astype(int); step = np.diff(p, axis=0); step = step[step.any(1)]; loop = np.allclose(line[0], line[-1])
        out += f"M{p[0][0]} {p[0][1]}l" + " ".join(f"{x} {y}" for x, y in step[:-1 if loop else None]).replace(" -", "-") + "z" * loop
    return out
open(sys.argv[2] + "/lines.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W * FINE} {H * FINE}" fill="none" stroke="currentColor"><path class="faint" d="{path(FAINT, 60)}"/><path class="strong" d="{path(STRONG, 60)}"/><path class="coast" d="{path([0], 14)}"/></svg>\n')
print("drawing", W, "x", H, "-", round((NORTH - SOUTH) * 111.2e3 / H), "m per unit")

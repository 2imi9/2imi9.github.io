"""Draw the cut-out shapes on the colour page. Each one is a square map tile cut by the same stepped line that separates the sections.
The pieces show one place in different ways: satellite photo, OlmoEarth embedding, infrared.
Usage: python shapes.py BOSTON.npz BOSTON_COLORS.png CLEVELAND.npz CLEVELAND_COLORS.png OUT_FOLDER"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
SIZE, FINE, GAP, ROUND = 480, 4, 26, 26          # output pixels, drawing oversampling, channel width, corner softness

def views(npz, colors):                          # the three ways to show one city, all 1024 x 1024
    z = np.load(npz); n = np.clip((z["B08"].astype(float) - 200) / 3600, 0, 1) ** .8 * 235 + 10
    return {"sat": Image.fromarray((255 * (z["TCI"] / 255.) ** .86).astype("u1")), "emb": Image.open(colors).convert("RGB"), "nir": Image.fromarray(n.astype("u1")).convert("RGB")}

def pieces(cuts):                                # cut a rounded square along the lines, soften every corner, return one mask per piece
    n = SIZE * FINE; m = Image.new("L", (n, n), 0); d = ImageDraw.Draw(m); pad = 6 * FINE
    d.rectangle((pad, pad, n - pad, n - pad), fill=255)
    for line in cuts: d.line([(x * FINE, y * FINE) for x, y in line], fill=0, width=GAP * FINE, joint="curve")
    m = m.filter(ImageFilter.GaussianBlur(ROUND * FINE / 2.6)).point(lambda v: 255 if v > 127 else 0); out = []
    while len(left := np.argwhere(np.asarray(m) == 255)):
        y, x = left[0]; ImageDraw.floodfill(m, (int(x), int(y)), 128)
        one = m.point(lambda v: 255 if v == 128 else 0); m = m.point(lambda v: 0 if v == 128 else v); out.append(one.resize((SIZE, SIZE), Image.LANCZOS))
    return sorted(out, key=lambda p: (p.getbbox()[1] // 60, p.getbbox()[0]))

def draw(cuts, fills, path):                     # fills: one (city view, left, top, width in map pixels) per piece
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0)); ps = pieces(cuts); assert len(ps) == len(fills), (len(ps), len(fills))
    for mask, (kind, img, x, y, w) in zip(ps, fills):
        pic = img.crop((x, y, x + w, y + w)).resize((SIZE, SIZE), Image.NEAREST if kind == "emb" else Image.BICUBIC).convert("RGBA"); pic.putalpha(mask); out.alpha_composite(pic)
    out.save(path, quality=86, method=6); print(path.split("/")[-1], [round(np.asarray(p).mean() / 255, 2) for p in ps])

if __name__ == "__main__":
    B, C, to = views(*sys.argv[1:3]), views(*sys.argv[3:5]), sys.argv[5]
    b = lambda k, x=640, y=560, w=240: (k, B[k], x, y, w)
    c = lambda k, x=560, y=170, w=240: (k, C[k], x, y, w)
    # building blocks: two stepped cuts that cross
    draw([[(-20, 310), (170, 310), (300, 180), (500, 180)], [(170, -20), (170, 120), (300, 250), (300, 500)]], [c("sat"), c("emb"), c("nir"), c("emb")], to + "/projects.webp")
    # two pieces that hook into each other: Cleveland above, Boston below
    draw([[(-20, 170), (320, 170), (160, 330), (500, 330)]], [c("emb"), b("emb")], to + "/contact.webp")

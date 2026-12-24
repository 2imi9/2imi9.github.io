"""Lay the satellite view and its embedding out as one collage of square tiles, all in their true places on the map.
Usage: python compose.py CITY.npz colors.png OUT.webp"""
import sys
import numpy as np
from PIL import Image
from layout import tiles
z = np.load(sys.argv[1]); sat = z["TCI"].astype(float); sat = 255 * (np.clip(sat / 255, 0, 1) ** .86)
emb = np.asarray(Image.open(sys.argv[2]).resize((1024, 1024), 0)).astype(float)
nir = z["B08"].astype(float); g = np.clip((nir - 200) / 3600, 0, 1) ** .8; nir = np.stack([245 * g, 239 * g, 235 * g], -1) + 14 * (1 - g[..., None])
M, S, T = 96, 1200, 64; out = np.zeros((S, S, 4))
def put(img, i, j, dx=0, dy=0):              # tile (column i, row j), optionally slid sideways
    y, x = M + j * T + dy, M + i * T + dx; out[y:y + T, x:x + T, :3] = img[j * T:j * T + T, i * T:i * T + T]; out[y:y + T, x:x + T, 3] = 255
pics = {"nir": nir, "sat": sat, "emb": emb}
for i, j, dx, dy, kind in tiles():
    if kind == "nir" and np.median(z["B08"][j * T:j * T + T, i * T:i * T + T]) < 700: kind = "sat"      # water is black in infrared and would look like a hole
    put(pics[kind], i, j, dx, dy)
Image.fromarray(out.round().astype("u1"), "RGBA").save(sys.argv[3], quality=84, method=6)

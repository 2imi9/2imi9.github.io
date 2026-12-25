"""Make the three pictures that give the satellites their surfaces: foil.webp (creases), light.webp (what the metal mirrors) and cells.webp (solar cells).
Usage: python make.py FOLDER   it reads four free files in FOLDER and writes the pictures beside this script
  Paper003_1K-JPG_NormalGL.jpg   photographed folded paper, CC0, from https://ambientcg.com/a/Paper003 (in Paper003_1K-JPG.zip)
  Foil002_1K-JPG_NormalGL.jpg    fine wrinkles, CC0, from https://ambientcg.com/a/Foil002 (in Foil002_1K-JPG.zip)
  studio_small_09_1k.hdr         a photo studio, all around, by Sergej Majboroda, CC0, from https://polyhaven.com/a/studio_small_09
  KSC-2011-3227.jpg              solar cells of the satellite SAC-D, which carried NASA's Aquarius, NASA/VAFB, from https://images.nasa.gov/details/KSC-2011-3227 (the largest size)"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
IN, OUT = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
def photo(name): return Image.open(os.path.join(IN, name)).convert("RGB")
def save(a, name, quality): Image.fromarray(np.uint8(np.clip(a, 0, 255))).save(os.path.join(OUT, name), quality=quality, method=6)

# foil.webp: the slopes of the folds, five times as steep as in the paper, plus some of the fine wrinkles; left half: sideways, right half: up and down
SIZE, FOLDS, FINE = 768, 5, .25
def slopes(name): n = np.asarray(photo(name)).astype("f4") / 127.5 - 1; return -n[..., 0] / n[..., 2], -n[..., 1] / n[..., 2]
def small(g): return np.asarray(Image.fromarray(np.tile(g, (3, 3)).astype("f4")).resize((3 * SIZE, 3 * SIZE), Image.LANCZOS))[SIZE:2 * SIZE, SIZE:2 * SIZE]      # it repeats without a seam
x, y = [small(FOLDS * a + FINE * b) for a, b in zip(slopes("Paper003_1K-JPG_NormalGL.jpg"), slopes("Foil002_1K-JPG_NormalGL.jpg"))]; s = 1 / np.sqrt(1 + x ** 2 + y ** 2)
save(np.concatenate([-x * s, -y * s], 1) * 127.5 + 128, "foil.webp", 80)

# light.webp: the studio, small, turned, with paler colors and more contrast, a light ceiling and a darker floor; stored as brightness / 12
TURN, CEILING, FLOOR, COLOR, HARD, MEAN = .54, 1.1, .6, .5, 1.5, .8
def panorama(name):      # a Radiance picture: four run-length coded channels in every row
    b = open(os.path.join(IN, name), "rb").read(); i = b.index(b"\n\n") + 2; j = b.index(b"\n", i); size = b[i:j].split(); h, w = int(size[1]), int(size[3]); k = j + 1; a = np.zeros((h, w, 4), "u1")
    for row in a:
        k += 4
        for c in range(4):
            x = 0
            while x < w:
                n = b[k]; k += 1
                if n > 128: row[x:x + n - 128, c] = b[k]; x += n - 128; k += 1
                else: row[x:x + n, c] = np.frombuffer(b, "u1", n, k); x += n; k += n
    e = a[..., 3].astype(int); return ((a[..., :3] + .5) * np.where(e > 0, 2. ** (e - 136), 0)[..., None]).astype("f4").astype("f8")
def gray(a): return (a @ [.2126, .7152, .0722])[..., None]
def soft(t): t = np.clip(t, 0, 1)[:, None, None]; return t * t * (3 - 2 * t)
a = panorama("studio_small_09_1k.hdr"); h, w = a.shape[0] // 2, a.shape[1] // 2; a = a.reshape(h, 2, w, 2, 3).mean((1, 3)); a = gray(a) + (a - gray(a)) * COLOR; down = (np.arange(h) + .5) / h * 180
a = np.maximum(a, CEILING * soft(1 - down / 70)); a *= 1 - (1 - FLOOR) * soft((down - 96) / 50); a = np.minimum(np.roll(a * np.maximum(gray(a), 1e-4) ** (HARD - 1), round(TURN * w), 1), 12)
part = np.sin(np.radians(down))[:, None, None]; v = np.minimum(a * MEAN / ((a * part).sum() / (part.sum() * w * 3)), 12) / 12
save(np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055) * 255 + .5, "light.webp", 88)

# cells.webp: 4 x 6 cells cut out of the photo and straightened; the noise in their dark glass is smoothed, wires and contacts stay as photographed
GRID = np.array([[142.1625639, 21.71731479, 2333.193844], [18.67551613, 303.3371902, 56.02339124], [-.004905493978, .007990498793, 1]])      # from cells to pixels of the photo, fitted to the silver contacts of 24 cells
ROWS = np.cumsum([0, 1.000576576, 1.001436501, .9951692562, .995530018, 1.007190115, 1])
W, H = 128, 256
def cubic(t): t = np.abs(t); return np.where(t < 1, 1.5 * t ** 3 - 2.5 * t ** 2 + 1, np.where(t < 2, -.5 * t ** 3 + 2.5 * t ** 2 - 4 * t + 2, 0))
def cell(a, c, r):
    u, v = [t.ravel() for t in np.meshgrid((np.arange(W) + .5) / W + c, (np.arange(H) + .5) / H)]; p = GRID @ np.stack([u, ROWS[r] + v * (ROWS[r + 1] - ROWS[r]), np.ones_like(u)]); x, y = p[0] / p[2], p[1] / p[2]; i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    return sum(a[np.clip(j + n, 0, a.shape[0] - 1), np.clip(i + m, 0, a.shape[1] - 1)] * (cubic(x - i - m) * cubic(y - j - n))[:, None] for n in range(-1, 3) for m in range(-1, 3)).reshape(H, W, 3)
a = np.asarray(photo("KSC-2011-3227.jpg")).astype("f8"); im = Image.fromarray(np.uint8(np.clip(np.concatenate([np.concatenate([cell(a, c, r) for c in range(4)], 1) for r in range(6)]), 0, 255)))
def blur(r): return im.filter(ImageFilter.GaussianBlur(r))
a, calm = [np.asarray(i).astype("f4") for i in (im, blur(5))]; k = np.clip((np.asarray(blur(1.2).convert("L")).astype("f4") - 22) / 26, 0, 1)[..., None]      # k: 0 in the glass, 1 on wires and contacts
near = np.asarray(Image.fromarray(np.uint8(k[..., 0] * 255)).filter(ImageFilter.MaxFilter(9)))[..., None] > 0; a = np.where(near, np.minimum(a, np.maximum(calm * .35, a * .7)), calm) * (1 - k) + a * k
save(np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 255))).resize((W * 2, H * 3), Image.LANCZOS)), "cells.webp", 80)

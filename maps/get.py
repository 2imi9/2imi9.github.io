"""Fetch a 10.24 km square Sentinel-2 image of one city listed in places.json, reading only the parts it needs.
Usage: python get.py CITY OUT.npz      Contains modified Copernicus Sentinel data."""
import json, math, os, struct, sys, urllib.request, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
PLACE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "places.json")))[sys.argv[1]]
BASE = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/" + PLACE["scene"] + "/"
E, N, SIZE = PLACE["east"], PLACE["north"], 10240      # city centre in metres, in the UTM zone the scene name starts with
SZ = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8, 16: 8}; FMT = {3: "H", 4: "I", 12: "d", 16: "Q"}

def part(url, a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"}), timeout=40).read()

def tags(url):
    d = part(url, 0, 65535); e = "<" if d[:2] == b"II" else ">"
    o = struct.unpack(e + "I", d[4:8])[0]; t = {}
    for i in range(struct.unpack(e + "H", d[o:o + 2])[0]):
        q = o + 2 + 12 * i; tag, ty, c = struct.unpack(e + "HHI", d[q:q + 8]); k = c * SZ.get(ty, 1); v = d[q + 8:q + 12]
        if k <= 4: raw = v[:k]
        else:
            p = struct.unpack(e + "I", v)[0]; raw = d[p:p + k] if p + k <= len(d) else part(url, p, p + k - 1)
        t[tag] = struct.unpack(f"{e}{c}{FMT[ty]}", raw) if ty in FMT else raw
    return e, t

def crop(name):
    url = BASE + name + ".tif"; e, t = tags(url)
    px, x0, y0 = t[33550][0], t[33922][3], t[33922][4]; tw, W = t[322][0], t[256][0]; nx = math.ceil(W / tw)
    spp = t.get(277, (1,))[0]; dt = np.dtype(e + ("u1" if t[258][0] == 8 else "u2")); n = round(SIZE / px + .49)
    col, row = int((E - SIZE / 2 - x0) / px), int((y0 - N - SIZE / 2) / px)
    c0, c1, r0, r1 = col // tw, (col + n - 1) // tw, row // tw, (row + n - 1) // tw
    out = np.zeros(((r1 - r0 + 1) * tw, (c1 - c0 + 1) * tw, spp), dt)
    assert t[259][0] in (8, 32946) and t.get(284, (1,))[0] == 1
    for r in range(r0, r1 + 1):
        for c in range(c0, c1 + 1):
            i = r * nx + c; a = np.frombuffer(zlib.decompress(part(url, t[324][i], t[324][i] + t[325][i] - 1)), dt).reshape(tw, tw, spp)
            if t.get(317, (1,))[0] == 2: a = np.cumsum(a, axis=1, dtype=dt.newbyteorder("="))
            out[(r - r0) * tw:(r - r0 + 1) * tw, (c - c0) * tw:(c - c0 + 1) * tw] = a
    y, x = row - r0 * tw, col - c0 * tw
    return name, out[y:y + n, x:x + n].squeeze().astype("u1" if spp == 3 else "u2")

if __name__ == "__main__":
    names = ["TCI", "B01", "B02", "B03", "B04", "B05", "B06", "B07", "B08", "B8A", "B09", "B11", "B12"]
    got = dict(ThreadPoolExecutor(5).map(crop, names))
    for k, v in got.items(): print(k, v.shape, v.dtype, int(v.min()), int(np.median(v)), int(v.max()))
    np.savez_compressed(sys.argv[2], date=[int(v) for v in (lambda d: (d[6:], d[4:6], d[:4]))(PLACE["scene"].split("_")[-3])], **got)

"""Real pictures of Boston: the same 10.24 km square in four seasons of 2026 from Sentinel-2, Sentinel-1 and Landsat 8/9, reading only the parts needed (about 210 MB in all).
Usage: python scenes.py FOLDER      Contains modified Copernicus Sentinel data 2026. Landsat courtesy of the U.S. Geological Survey."""
import json, math, struct, sys, urllib.request, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
E, N, SIZE = 330448, 4691812, 10240
SZ = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8}; FMT = {3: "H", 4: "I", 12: "d", 16: "Q"}
S2 = {"winter": "19/T/CG/2026/3/S2C_19TCG_20260304_0_L2A", "spring": "19/T/CH/2026/6/S2A_19TCH_20260604_0_L2A", "summer": "19/T/CG/2026/7/S2B_19TCG_20260727_0_L2A", "autumn": "19/T/CG/2026/10/S2B_19TCG_20261025_0_L2A"}
S1 = {"winter": "S1A_IW_GRDH_1SDV_20260304T223500_20260304T223525_063484_07F9F5_rtc", "spring": "S1A_IW_GRDH_1SDV_20260527T223458_20260527T223523_064709_0826FD_rtc", "summer": "S1D_IW_GRDH_1SDV_20260721T223418_20260721T223443_003778_006C8C_rtc", "autumn": "S1D_IW_GRDH_1SDV_20261025T223421_20261025T223446_005178_009D3D_rtc"}
LS = {"winter": "LC08_L2SP_012030_20260215_02_T1", "spring": "LC09_L2SP_012030_20260428_02_T1", "summer": "LC08_L2SP_012030_20260725_02_T1", "autumn": "LC08_L2SP_012030_20261029_02_T1"}
def part(u, a, b):
    for k in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={"Range": f"bytes={a}-{b}", "User-Agent": "curl/8"}), timeout=40).read()
        except Exception as e: err = e
    raise err
def tags(u):
    d = part(u, 0, 65535); e = "<" if d[:2] == b"II" else ">"; big = struct.unpack(e + "H", d[2:4])[0] == 43; t = {}; w = 20 if big else 12
    o = struct.unpack(e + ("Q" if big else "I"), d[8:16] if big else d[4:8])[0]; h = 8 if big else 2; n = struct.unpack(e + ("Q" if big else "H"), d[o:o + h])[0]
    for i in range(n):
        q = o + h + w * i; tag, ty = struct.unpack(e + "HH", d[q:q + 4]); c = struct.unpack(e + ("Q" if big else "I"), d[q + 4:q + (12 if big else 8)])[0]; k = c * SZ.get(ty, 1); v = d[q + (12 if big else 8):q + w]
        if k <= len(v): raw = v[:k]
        else: p = struct.unpack(e + ("Q" if big else "I"), v)[0]; raw = d[p:p + k] if p + k <= len(d) else part(u, p, p + k - 1)
        t[tag] = struct.unpack(f"{e}{c}{FMT[ty]}", raw) if ty in FMT else raw
    return e, t
def crop(job):
    name, u = job; e, t = tags(u); px, x0, y0 = t[33550][0], t[33922][3], t[33922][4]; tw, th, W, H = t[322][0], t[323][0], t[256][0], t[257][0]; nx = math.ceil(W / tw)
    spp = t.get(277, (1,))[0]; bits = t[258][0]; dt = np.dtype({8: "u1", 16: e + "u2", 32: e + "f4"}[bits]); n = round(SIZE / px + .49); pred = t.get(317, (1,))[0]
    col, row = int(round((E - SIZE / 2 - x0) / px)), int(round((y0 - N - SIZE / 2) / px)); r0, r1, c0, c1 = row // th, (row + n - 1) // th, col // tw, (col + n - 1) // tw
    out = np.zeros(((r1 - r0 + 1) * th, (c1 - c0 + 1) * tw, spp), dt.newbyteorder("=")); got = 0
    for r in range(max(r0, 0), min(r1, math.ceil(H / th) - 1) + 1):
        for c in range(max(c0, 0), min(c1, nx - 1) + 1):
            i = r * nx + c
            if not t[325][i]: continue
            raw = part(u, t[324][i], t[324][i] + t[325][i] - 1); got += len(raw); raw = zlib.decompress(raw)
            if pred == 3:      # floating point predictor: byte planes, each row a running sum
                b = np.cumsum(np.frombuffer(raw, "u1").reshape(th, tw * 4), axis=1, dtype="u1").reshape(th, 4, tw); a = np.ascontiguousarray(b.transpose(0, 2, 1)).view(">f4").reshape(th, tw, 1)
            else:
                a = np.frombuffer(raw, dt).reshape(th, tw, spp)
                if pred == 2: a = np.cumsum(a, axis=1, dtype=dt.newbyteorder("="))
            out[(r - r0) * th:(r - r0 + 1) * th, (c - c0) * tw:(c - c0 + 1) * tw] = a
    y, x = row - r0 * th, col - c0 * tw; return name, out[y:y + n, x:x + n].squeeze(), got
def pc(coll, item):
    tok = json.load(urllib.request.urlopen(f"https://planetarycomputer.microsoft.com/api/sas/v1/token/{coll}", timeout=30))["token"]
    j = json.load(urllib.request.urlopen(f"https://planetarycomputer.microsoft.com/api/stac/v1/collections/{coll}/items/{item}", timeout=30)); print(item, j["properties"].get("proj:epsg") or j["properties"].get("proj:code"), j["properties"]["datetime"])
    return {k: v["href"] + "?" + tok for k, v in j["assets"].items()}
def files(kind, season):
    if kind == "s2": return [(b, f"https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/{S2[season]}/{b}.tif") for b in ("B01", "B02", "B03", "B04", "B05", "B06", "B07", "B08", "B8A", "B09", "B11", "B12")]
    a = pc("sentinel-1-rtc", S1[season]) if kind == "s1" else pc("landsat-c2-l2", LS[season]); return [(k, a[k]) for k in (("vv", "vh") if kind == "s1" else ("coastal", "blue", "green", "red", "nir08", "swir16", "swir22", "lwir11"))]
for kind in ("s2", "s1", "ls"):
    for season in S1:
        res = list(ThreadPoolExecutor(6).map(crop, files(kind, season))); np.savez(f"{sys.argv[1]}/{kind}_{season}.npz", **{k: v for k, v, _ in res}); print(kind, season, round(sum(g for *_, g in res) / 1e6, 1), "MB", flush=True)

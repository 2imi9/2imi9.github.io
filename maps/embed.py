"""Embed one city with OlmoEarth-v1-Base at full Sentinel-2 detail: one 768-number vector per 10 m pixel.
Only the map tiles the figure shows are computed (about 7 minutes on an Apple laptop); other pixels stay zero.
Usage: python embed.py CITY.npz MODEL_FOLDER OUT.npy   (needs olmoearth-pretrain-minimal)"""
import sys, time
import numpy as np, torch
from layout import tiles
from olmoearth_pretrain_minimal import Normalizer, load_model_from_path
from olmoearth_pretrain_minimal.olmoearth_pretrain_v1.utils.constants import Modality
from olmoearth_pretrain_minimal.olmoearth_pretrain_v1.utils.datatypes import MaskedOlmoEarthSample

WIN, STEP, SIDE, TILE, BATCH = 24, 16, 1024, 64, 8         # 24-pixel windows; the middle 16 pixels of each are kept
z = np.load(sys.argv[1]); day, month, year = (int(v) for v in z["date"]); order = Modality.SENTINEL2_L2A.band_order
up = lambda a: a[(np.arange(SIDE) * a.shape[0] // SIDE)[:, None], np.arange(SIDE) * a.shape[1] // SIDE]
x = np.stack([up(z[b]) for b in order], -1).astype("float32")
n = Normalizer(std_multiplier=2.0, model_type="v1").normalize(Modality.SENTINEL2_L2A, x[None, :, :, None])[0].astype("float16")
m = (WIN - STEP) // 2; n = np.pad(n, ((m, m), (m, m), (0, 0), (0, 0)), mode="reflect")
dev = "mps" if torch.backends.mps.is_available() else "cpu"; enc = load_model_from_path(sys.argv[2]).encoder.eval().to(dev).half()
want = sorted({(j, i) for i, j, _, _, kind in tiles() if kind == "emb"}); spots = [(j * TILE + a, i * TILE + b) for j, i in want for a in range(0, TILE, STEP) for b in range(0, TILE, STEP)]
out = np.lib.format.open_memmap(sys.argv[3], "w+", "float16", (SIDE, SIDE, 768)); t0 = time.time(); print(len(want), "tiles,", len(spots), "windows", flush=True)
with torch.inference_mode():
    for s in range(0, len(spots), BATCH):
        b = spots[s:s + BATCH]; d = torch.from_numpy(np.stack([n[i:i + WIN, j:j + WIN] for i, j in b])).to(dev)
        ts = torch.tensor([[[day, month - 1, year]]] * len(b), device=dev)     # the model counts months from 0
        o = enc(MaskedOlmoEarthSample(timestamps=ts, sentinel2_l2a=d, sentinel2_l2a_mask=torch.zeros(d.shape[:4] + (3,), device=dev)), patch_size=1, fast_pass=True)
        f = o["tokens_and_masks"].sentinel2_l2a.float().mean((3, 4)).cpu().numpy(); assert np.isfinite(f).all()
        for (i, j), g in zip(b, f): out[i:i + STEP, j:j + STEP] = g[m:m + STEP, m:m + STEP]
        if s % 400 == 0: print(s, round(time.time() - t0), "s", flush=True)
out.flush(); print("done", round(time.time() - t0), "s")

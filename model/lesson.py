"""One training example of OlmoEarth-v1-Base on one piece of Boston, played with the real model → lesson.json and, beside it, weights.webp: everything film.js shows.
Usage: python lesson.py FOLDER MODEL_FOLDER KINDS.npy OUT.json      (about 4 minutes on an Apple laptop; needs olmoearth-pretrain-minimal)
FOLDER holds the pictures from scenes.py; KINDS.npy is the 10 m map of Boston in color groups that maps/color.py makes.

What is real: the images, which tokens were masked (the released masking rule), what the model attended to, what it predicted before and after pretraining, the weights at both ends of it, and the embeddings.
What is simplified: four timesteps of up to twelve, and the six derived maps that pretraining also asks for (such as land cover and elevation) are left out. Landsat comes as Level-2 and is turned back into the scale of Level-1, which the model expects; its gray band is the mean of green and red.
Lines: the six tokens a token attends to most, averaged over heads and layers (for visible tokens the encoder's middle layers, 3 to 9 of 12). Mosaics: the sixteen directions in which the targets, lists of 768 numbers, differ most.
Weights: 96 of the 768 filters that project a patch of Sentinel-2 colors into a token, as the model started and as it was released; see weights() below.
In the code: READ = visible to the encoder, ASKED = masked, a target for the decoder, UNUSED = ignored. A square is a token, a kind of picture a bandset, a guess a prediction."""
import base64, json, os, sys
import numpy as np, torch
from PIL import Image
from olmoearth_pretrain_minimal import Normalizer, load_model_from_path
from olmoearth_pretrain_minimal.olmoearth_pretrain_v1.nn import attention, flexi_vit
from olmoearth_pretrain_minimal.olmoearth_pretrain_v1.utils.constants import Modality
from olmoearth_pretrain_minimal.olmoearth_pretrain_v1.utils.datatypes import MaskedOlmoEarthSample
FOLDER, MODEL, KINDS, OUT = sys.argv[1:5]
ROW, COL, G, SEED = 544, 328, 5, 865      # where the lesson takes place (10 m pixels), squares a side, and the draw: an ordinary one (34% right; 60 draws at this place gave 32%, and 1.2% before training)
READ_STARS, GUESS_STARS = [199, 487, 305, 434, 371], [65, 213, 336]      # the squares the film follows
SEASONS = ("winter", "spring", "summer", "autumn"); DATES = [(4, 2, 2026), (4, 5, 2026), (27, 6, 2026), (25, 9, 2026)]      # day, month counted from 0, year
SUN = dict(winter=30.0, spring=57.0, summer=62.0, autumn=32.0)      # height of the sun when Landsat passes, in degrees
READ, UNUSED, ASKED, MISSING = 0, 1, 2, 3; SIXTEEN = 16
SHEETS = [("sentinel1", 0), ("sentinel2_l2a", 0), ("sentinel2_l2a", 1), ("sentinel2_l2a", 2), ("landsat", 0), ("landsat", 1)]; ONE = ([0], [1, 2, 3], [4, 5])      # six kinds of pictures; which belong to one satellite
dev = "mps" if torch.backends.mps.is_available() else "cpu"
if dev == "mps": torch.mps.set_per_process_memory_fraction(.4)

# ---------- pictures ----------
near = lambda a, n=1024: a[(np.arange(n) * a.shape[0] // n)[:, None], np.arange(n) * a.shape[1] // n].astype("f4")
smooth = lambda a, n=1024: np.asarray(Image.fromarray(a.astype("f4")).resize((n, n), Image.BILINEAR))
def patch(f, reach=4):
    """close small holes in a Landsat file with the values next to them; big ones (outside the picture) stay empty"""
    f = {k: f[k].astype("f4") for k in f.files if k != "qa_pixel"}
    for k, v in f.items():
        for _ in range(reach):
            hole = v == 0
            if not hole.any(): break
            p = np.pad(v, 1, mode="edge"); around = np.stack([p[1 + i:p.shape[0] - 1 + i, 1 + j:p.shape[1] - 1 + j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); n = (around > 0).sum(0); v = np.where(hole & (n > 0), around.sum(0) / np.maximum(n, 1), v)
        f[k] = v
    return f
def landsat(f, s):
    """Level-2 (surface) back to the scale of Level-1: light at the top of the air, with a typical clear-sky haze; heat through Planck's law"""
    h = np.sin(np.radians(SUN[s])); r = {k: smooth(f[k]) * 2.75e-5 - .2 for k in ("coastal", "blue", "green", "red", "nir08", "swir16", "swir22")}
    haze = dict(coastal=.095, blue=.07, green=.04, red=.022, nir08=.009, swir16=.002, swir22=.001); dn = {k: ((r[k] * (1 - 1.6 * haze[k]) + haze[k]) * h + .1) / 2e-5 for k in r}
    t = smooth(f["lwir11"]) * .00341802 + 149 - 2; heat = lambda k1, k2: (k1 / (np.exp(k2 / t) - 1) - .1) / 3.342e-4
    out = dict(B8=(dn["green"] + dn["red"]) / 2, B1=dn["coastal"], B2=dn["blue"], B3=dn["green"], B4=dn["red"], B5=dn["nir08"], B6=dn["swir16"], B7=dn["swir22"], B9=np.full((1024, 1024), 5100, "f4"), B10=heat(774.8853, 1321.0789), B11=heat(480.8883, 1201.1442))
    return np.stack([out[b] for b in Modality.LANDSAT.band_order], -1).clip(0, 65535)
def scene():
    """{satellite: (1024, 1024, 4 dates, bands)}, normalized as in training, and where there is no picture"""
    s1, s2, ls = [[np.load(f"{FOLDER}/{k}_{s}.npz") for s in SEASONS] for k in ("s1", "s2", "ls")]; ls = [patch(f) for f in ls]; n = Normalizer(std_multiplier=2.0, model_type="v1")
    raw = dict(sentinel1=[np.stack([10 * np.log10(np.maximum(f[b], 1e-5)) for b in Modality.SENTINEL1.band_order], -1) for f in s1], sentinel2_l2a=[np.stack([near(f[b]) for b in Modality.SENTINEL2_L2A.band_order], -1) for f in s2], landsat=[landsat(f, s) for f, s in zip(ls, SEASONS)])
    gone = dict(sentinel1=np.zeros((1024, 1024, 4), bool), sentinel2_l2a=np.stack([near(f["B02"]) == 0 for f in s2], 2), landsat=np.stack([near(f["red"]) == 0 for f in ls], 2))
    return {k: n.normalize(m, np.stack(raw[k], 2)[None])[0].astype("f4") for k, m in (("sentinel1", Modality.SENTINEL1), ("sentinel2_l2a", Modality.SENTINEL2_L2A), ("landsat", Modality.LANDSAT))}, gone

# ---------- the lesson ----------
def rule(rng, g, t=4):
    """how training masks tokens ("modality_cross_random" of the released settings) → (6 kinds, t dates, g, g) of READ, UNUSED, ASKED"""
    out = np.zeros((6, t, g, g), int)
    for lay in ONE: n = len(lay) * t * g * g; v = np.full(n, ASKED); v[rng.permutation(n)[:n // 2]] = READ; out[lay] = v.reshape(len(lay), t, g, g)      # half of each satellite's squares may be read, half may be asked for
    read = rng.choice(6, rng.integers(2, 7), replace=False); asked = rng.choice(12, rng.integers(1, 13), replace=False)      # then whole kinds are left out (6 to 11 are the maps that are only ever asked for)
    for l in range(6):
        if l not in read: out[l][out[l] == READ] = UNUSED
        elif l not in asked: out[l][out[l] == ASKED] = UNUSED
    return out
def batch(x, mask, ps=8):
    kw = {}
    for k in x: m = np.stack([mask[i] for i, (q, _) in enumerate(SHEETS) if q == k], -1).transpose(1, 2, 0, 3).repeat(ps, 0).repeat(ps, 1); kw[k] = torch.from_numpy(x[k][ROW:ROW + G * ps, COL:COL + G * ps].copy())[None].to(dev); kw[k + "_mask"] = torch.from_numpy(m.copy())[None].to(dev)
    return MaskedOlmoEarthSample(timestamps=torch.tensor([DATES], device=dev), **kw)
six = lambda o: torch.stack([getattr(o, k)[0, :, :, :, i] for k, i in SHEETS]).permute(0, 3, 1, 2, 4).float().cpu().numpy()      # (6, 4, G, G, 768)
unit = lambda a: a / np.linalg.norm(a, axis=-1, keepdims=True)
even = lambda q: .5 + q / np.sqrt((q ** 2).mean(1, keepdims=True)) / 4.2      # every mosaic is equally strong in color: the check compares directions of lists, not their lengths
shades = lambda a: (a.clip(0, 1) * 15).round().astype("u1")      # sixteen shades are enough for a cell
BOOK = []
flexi_vit.get_modalities_to_process = lambda have, known: [m for m in ("sentinel1", "sentinel2_l2a", "landsat") if m in have and m in known]      # the package keeps them in a set, whose order changes from run to run; names() needs a fixed one
def spy(self, q, k, v, n, attn_mask=None, **kw):      # the same attention, written down
    s = (q @ k.transpose(-2, -1)) * self.scale
    if attn_mask is not None: m = attn_mask[:, None, None] if attn_mask.dim() == 2 else attn_mask; s = s.masked_fill(~m, float("-inf"))
    a = s.softmax(-1); BOOK.append(a.mean(1)[0].float().cpu().numpy()); return a @ v
def names(mask, which):
    """the order of the squares inside the model: satellite by satellite; within one: row, column, date, kind → (kind, date, row, column)"""
    return np.array([(lay[l], t, r, c) for lay in ONE for r, c, t, l in np.argwhere(mask[lay].transpose(2, 3, 1, 0) == which)]).reshape(-1, 4)
def check(guess, true, mask):
    """modality patch discrimination: a prediction is right when it is closer to its own target than to every other target of the same modality"""
    right = {}
    for lay in ONE:
        i = np.argwhere(mask[lay] == ASKED); i[:, 0] = np.array(lay)[i[:, 0]]
        if len(i): best = (unit(guess[tuple(i.T)]) @ unit(true[tuple(i.T)]).T).argmax(1); right |= {tuple(a): bool(k == n) for n, (a, k) in enumerate(zip(i, best))}
    return right
number = lambda P: P[:, 1] * 6 * G * G + P[:, 0] * G * G + P[:, 2] * G + P[:, 3]      # the film's number of a card
@torch.inference_mode()
def lesson(x):
    m = load_model_from_path(MODEL).eval(); torch.manual_seed(0); z = load_model_from_path(MODEL, load_weights=False).eval(); z.encoder.load_state_dict(m.target_encoder.state_dict())      # z: before training. The frozen copy that turns true squares into answers is the encoder as it started
    m.to(dev); z.to(dev); attention.Attention.sdpa = spy; mask = rule(np.random.default_rng(SEED), G); everything = batch(x, np.zeros_like(mask))
    true = six(m.target_encoder(everything, patch_size=8, token_exit_cfg={k: 0 for k in m.target_encoder.supported_modality_names})["tokens_and_masks"]); told = six(m.encoder(everything, patch_size=8, fast_pass=True)["tokens_and_masks"])
    BOOK.clear(); after = six(m(batch(x, mask), 8)[1]); enc, dec = np.stack(BOOK[:12]), np.stack(BOOK[12:]); first = six(z(batch(x, mask), 8)[1]); ra, rb = check(after, true, mask), check(first, true, mask)
    R, Q, N = names(mask, READ), names(mask, ASKED), mask.size; print("read", len(R), "asked", len(Q), "right after training", sum(ra.values()), "before", sum(rb.values()))
    links, force = np.zeros((N, 6), "u2"), np.zeros((N, 6), "u1")      # what a token attends to. Visible ones: the middle layers of the encoder, without itself; masked ones: the decoder
    for P, W in ((R, np.where(np.eye(len(R), dtype=bool), 0, enc[2:9].mean(0))), (Q, dec.mean(0))): top = np.argsort(-W, 1)[:, :6]; w = np.take_along_axis(W, top, 1); links[number(P)] = number(R)[top]; force[number(P)] = (255 * w / w.max(1, keepdims=True)).astype("u1")
    code = np.full((N, 4, SIXTEEN), .5)      # mosaics: guess before, guess after, final description, true answer. The middle of the scale is the average square
    for lay in ONE:
        q = Q[np.isin(Q[:, 0], lay)]
        if len(q) > 8:
            i = tuple(q.T); T = unit(true[i]); mu = T.mean(0); V = np.linalg.svd(T - mu, full_matrices=False)[2][:SIXTEEN]; sd = ((T - mu) @ V.T).std(0)
            for k, a in ((0, first), (1, after), (3, true)): code[number(q), k] = even((unit(a[i]) - mu) @ V.T / sd)
    every = np.argwhere(np.ones_like(mask)); F = unit(told[tuple(every.T)]); mu = F.mean(0); q = (F - mu) @ np.linalg.svd(F - mu, full_matrices=False)[2][:SIXTEEN].T; code[number(every), 2] = even(q / q.std(0))
    flag = lambda d: "".join("1" if d.get((l, t, i, j)) else "0" for t in range(4) for l in range(6) for i in range(G) for j in range(G)); b64 = lambda a: base64.b64encode(a.tobytes()).decode()
    return dict(mask="".join(map(str, mask.transpose(1, 0, 2, 3).ravel())), first=flag(rb), after=flag(ra), links=b64(links), force=b64(force), codes=b64(shades(code)[..., ::2] * 16 + shades(code)[..., 1::2]))      # two numbers in a byte

# ---------- the weights: the filters that project patches into tokens ----------
def weights(out):
    """The first layer projects a patch of 8 x 8 pixels into a token with 768 filters: weights that say how much each pixel counts, in each of four colors (blue, green, red, infrared).
    Shown are the 96 filters that are strongest after training (largest sum of squares), in the model's own order, each in the color that counts most in it after training. Raw weights, one scale for all, the same filters and colors before and after.
    → 16 filters across; the upper 6 rows as the model started, the lower 6 as released. Both are real: the release contains a frozen copy of the model as it started (the finished weights still resemble it, r = .48; those of any other start, r = 0)."""
    m = load_model_from_path(MODEL); start, end = (part.patch_embeddings.per_modality_embeddings["sentinel2_l2a"]["sentinel2_l2a__0"].proj.weight.detach().numpy() for part in (m.target_encoder, m.encoder))
    best = np.sort(np.argsort(-(end ** 2).sum((1, 2, 3)))[:96]); band = (end[best] ** 2).sum((2, 3)).argmax(1); both = np.stack([w[best, band] for w in (start, end)]); full = np.percentile(np.abs(both[1]), 98)
    tiles = both.reshape(2, 6, 16, 8, 8).transpose(0, 1, 3, 2, 4).reshape(96, 128); Image.fromarray(((.5 + .5 * tiles / full).clip(0, 1) * 255).round().astype("u1")).convert("RGB").save(out, lossless=True, quality=100, method=6)
    rough = lambda f: np.median(((np.diff(f, axis=1) ** 2).mean((1, 2)) + (np.diff(f, axis=2) ** 2).mean((1, 2))) / 2 / f.var((1, 2))); print("weights: difference between neighbors, 2 = noise: %.2f before, %.2f after; size %.3f, %.3f" % (*map(rough, both), *(np.median(w.std((1, 2))) for w in both)))

# ---------- the map: the whole picture as the released encoder embeds it, nothing masked, patches of 80 m ----------
@torch.inference_mode()
def city(x, gone):
    """windows of 8 x 8 squares, the middle 6 x 6 kept → (128, 128, 768). A picture that does not cover a window is left out there"""
    enc = load_model_from_path(MODEL).encoder.eval().to(dev).half(); P = 8; x = {k: np.pad(v, ((P, P), (P, P), (0, 0), (0, 0)), mode="reflect").astype("f2") for k, v in x.items()}; gone = {k: np.pad(v, ((P, P), (P, P), (0, 0)), mode="reflect") for k, v in gone.items()}
    row = [min(i, 1024 - 48) for i in range(0, 1024, 48)]; out = np.zeros((128, 128, 768), "f4"); by = {}
    for i in row:
        for j in row: by.setdefault(tuple((k, d) for k in x for d in range(4) if gone[k][i:i + 64, j:j + 64, d].any()), []).append((i, j))
    for off, spots in by.items():
        for i, j in spots:
            kw = {}
            for k in x: kw[k] = torch.from_numpy(x[k][i:i + 64, j:j + 64].copy())[None].to(dev); m = kw[k + "_mask"] = torch.zeros(1, 64, 64, 4, sum(q == k for q, _ in SHEETS), dtype=torch.long, device=dev); m[:, :, :, [d for q, d in off if q == k]] = MISSING
            o = enc(MaskedOlmoEarthSample(timestamps=torch.tensor([DATES], device=dev), **kw), patch_size=8, fast_pass=not off)["tokens_and_masks"]
            f = sum(getattr(o, k).float()[0, :, :, [d for d in range(4) if (k, d) not in off]].mean((2, 3)) for k in x) / 3; out[i // 8:i // 8 + 6, j // 8:j // 8 + 6] = f[1:7, 1:7].cpu().numpy()
        if dev == "mps": torch.mps.empty_cache()
    return out
def colors(e):
    """each square joins one of the color groups of the page's Places map: the one whose clear squares it resembles most"""
    kind = np.load(KINDS).copy(); kind[kind == 4] = 0; inside = kind.reshape(128, 8, 128, 8).transpose(0, 2, 1, 3).reshape(-1, 64); n = np.stack([(inside == i).sum(1) for i in range(8)], 1); main = n.argmax(1); known = (inside >= 0).all(1); clear = known & (n.max(1) > .55 * 64)
    f = e.reshape(-1, 768) - e.reshape(-1, 768).mean(0); p = unit(f @ np.linalg.svd(f[::3], full_matrices=False)[2][:24].T); C = np.zeros((8, 24))
    for i in range(8):
        m = clear & (main == i); m = m if m.sum() > 7 else known & (main == i)
        if m.any(): C[i] = p[m].mean(0)
    best = (p @ (C / np.maximum(np.linalg.norm(C, axis=1, keepdims=True), 1e-9)).T).argmax(1); print("agrees with the map in Places on", round(float((best == main)[clear].mean()), 3), "of the clear squares"); return best

if __name__ == "__main__":
    weights(os.path.join(os.path.dirname(os.path.abspath(OUT)), "weights.webp")); x, gone = scene(); data = lesson(x); kept = f"{FOLDER}/city.npy"
    if not os.path.exists(kept): np.save(kept, city(x, gone))
    data |= dict(city="".join(map(str, colors(np.load(kept)))), stars=dict(read=READ_STARS, guess=GUESS_STARS)); json.dump(data, open(OUT, "w"), separators=(",", ":"))

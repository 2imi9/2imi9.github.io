"""Turn a city's embedding into colours: 10 m pixels with similar embeddings fall in the same group and get the same colour.
1. The model leaves a faint imprint of where a pixel sat inside its window. It is measured, separately for each rough kind of ground,
   as the average over all windows, and taken out. Without this a false grid covers the map.
2. 768 numbers are reduced to the 12 strongest directions, then sorted into 8 groups (k-means), blending only at the borders.
Usage: python color.py emb.npy OUT.png KIND.npy GROUPS.npz
Boston defines the 8 groups and saves them in GROUPS.npz. Every other city reuses that file, so a colour means the same thing everywhere."""
import os, sys
import numpy as np
from PIL import Image
P, K, KEEP = 16, 8, 12
E = np.load(sys.argv[1], mmap_mode="r"); H, W, c = E.shape; have = np.asarray(E[:, :, 0]) != 0
rows, cols = np.nonzero(have); X = np.asarray(E[rows, cols], "float32"); pos = rows % P * P + cols % P; print("pixels", len(X))

def groups(Q, k, seed=3, tries=4):           # k-means on a sample, then every pixel joins its nearest centre
    rng = np.random.default_rng(seed); S = Q[rng.choice(len(Q), min(40000, len(Q)), replace=False)]; best = None
    dist = lambda A, C: (A ** 2).sum(1)[:, None] - 2 * A @ C.T + (C ** 2).sum(1)
    for _ in range(tries):
        C = S[rng.integers(len(S), size=1)]
        while len(C) < k: d = dist(S, C).min(1).clip(0); C = np.vstack([C, S[rng.choice(len(S), p=d / d.sum())]])
        for _ in range(40): a = dist(S, C).argmin(1); C = np.stack([S[a == i].mean(0) if (a == i).any() else C[i] for i in range(k)])
        t = dist(S, C).min(1).sum(); best = (t, C) if best is None or t < best[0] else best
    return dist(Q, best[1]).clip(0), best[1]

def strongest(X, k):
    m = X.mean(0); S = X[::5] - m; val, vec = np.linalg.eigh((S.T @ S).astype("float64") / len(S)); V = vec[:, ::-1][:, :k].astype("float32"); return (X - m) @ V, val[::-1][:k].sum() / val.sum(), m, V

def imprint(X, kind):
    for i in np.unique(kind):
        m = np.nonzero(kind == i)[0]; Y = X[m]; p = pos[m]; n = np.bincount(p, minlength=P * P); o = np.argsort(p, kind="stable")
        S = np.zeros((P * P, c), "float32"); at = np.concatenate([[0], np.cumsum(n)]); avg = Y.mean(0)
        for q in np.nonzero(n)[0]: S[q] = (Y[o[at[q]:at[q + 1]]].mean(0) - avg) * (n[q] / (n[q] + 20))
        X[m] = Y - S[p]
    return X

X = imprint(X, np.zeros(len(X), int))
for k in (2, 4): X = imprint(X, groups(strongest(X, KEEP)[0], k)[0].argmin(1))
if os.path.exists(sys.argv[4]):
    f = np.load(sys.argv[4]); Q = (X - f["mean"]) @ f["axes"]; D = ((Q ** 2).sum(1)[:, None] - 2 * Q @ f["centres"].T + (f["centres"] ** 2).sum(1)).clip(0)
else:
    Q, share, mean, axes = strongest(X, KEEP); print("share of variation kept", round(float(share), 3)); D, C = groups(Q, K)
    o = np.argsort(-np.bincount(D.argmin(1), minlength=K)); D = D[:, o]; np.savez(sys.argv[4], mean=mean, axes=axes, centres=C[o])
a = D.argmin(1); print("pixels per group", np.bincount(a, minlength=K).tolist())
kind = np.full((H, W), -1); kind[rows, cols] = a; np.save(sys.argv[3], kind)
PAL = np.array([[int(p[i:i + 2], 16) for i in (0, 2, 4)] for p in "1d3d47,e89781,3b7354,dccbbf,1d3d47,aab6bb,c9d7c9,e6c36c".split(",")], float)
near = D.min(1); s = np.exp(-(D - near[:, None]) / (.12 * np.median(near))); s /= s.sum(1, keepdims=True)
out = np.zeros((H, W, 3), "u1"); out[rows, cols] = (s @ PAL).round(); Image.fromarray(out).save(sys.argv[2])

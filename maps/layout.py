"""Which kind of picture each of the 16 x 16 map tiles shows: "nir" (infrared), "sat" (true colour) or "emb" (embedding)."""
import numpy as np
INFRA = {(0, 0), (1, 0), (2, 0), (0, 1), (1, 1), (2, 1), (3, 1), (1, 2), (2, 2), (0, 13), (0, 14), (1, 14), (0, 15), (1, 15), (2, 15)}
GONE = {(15, 0), (14, 0), (13, 0), (15, 1), (15, 2), (0, 12), (15, 15), (14, 15), (13, 15), (15, 14), (6, 15)}
SLID = [(14, 0, 48, -64), (15, 2, 32, 0), (15, 14, 32, 16), (13, 15, 0, 32), (6, 15, 0, 32), (0, 12, -48, 0)]   # column, row, shift x, shift y

def tiles():
    rng = np.random.default_rng(11); out = []
    for j in range(16):
        for i in range(16):
            if (i, j) in GONE: continue
            t = i * .8 + j * .28 + rng.normal(0, 1.1)
            out.append((i, j, 0, 0, "nir" if (i, j) in INFRA else "sat" if t < 7.4 else "emb"))
    return out + [(i, j, dx, dy, "emb" if i > 5 else "nir") for i, j, dx, dy in SLID]

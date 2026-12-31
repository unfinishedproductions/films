# Packs the four pictures of a land grid (NAME_height, _ground, _water, _zone .png) into one file, NAME.grid, without losing anything: 35 percent less to
# download, and the page reads it without holding eight pictures in memory. Run it again after changing one of the pictures:  python3 pack-land.py
# js/land.js compares the pictures' sizes with those written here and reads the pictures themselves when they have changed since.
# Layout: 4 bytes length of the head, the head as JSON, then every part as gzip. A part holds what is left after guessing each cell from its neighbors.
import json, os, struct, sys
from concurrent.futures import ThreadPoolExecutor
import gzip, numpy as np
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)) if len(sys.argv) < 2 else sys.argv[1]
def near(a):
    U = np.zeros_like(a); L = np.zeros_like(a); D = np.zeros_like(a); U[1:] = a[:-1]; L[:, 1:] = a[:, :-1]; D[1:, 1:] = a[:-1, :-1]; return L, U, D
def zip_(b): return gzip.compress(b.astype(np.uint8).tobytes(), 9, mtime=0)
def wide(a):      # 16 bits: guessed from the slope, the rest folded (0 -1 1 -2 ...) and cut into low and high bytes
    L, U, D = near(a); r = (a - (L + U - D)) & 65535; r = np.where(r > 32767, r - 65536, r); z = (r << 1 ^ r >> 63) & 65535; return 'slope', [zip_(z & 255), zip_(z >> 8)]
def slim(a):      # 8 bits: the best of four guesses
    L, U, D = near(a); T = {'none': a, 'left': a - L, 'mean': a - (L + U >> 1), 'slope': a - np.clip(L + U - D, 0, 255)}; return min(((k, [zip_(v & 255)]) for k, v in T.items()), key=lambda q: len(q[1][0]))
for name in ('world', 'town'):
    P = {k: np.array(Image.open(f'{here}/{name}_{k}.png').convert('RGB')).astype(np.int64) for k in ('height', 'ground', 'water', 'zone')}; h, g, w, z = (P[k] for k in ('height', 'ground', 'water', 'zone'))
    A = {'H': h[..., 0] << 8 | h[..., 1], 'F': h[..., 2], 'W': g[..., 0], 'S': g[..., 1], 'E': g[..., 2], 'D': w[..., 0], 'L': w[..., 1] << 8 | w[..., 2], 'R': z[..., 0], 'B': z[..., 1], 'Q': z[..., 2]}
    with ThreadPoolExecutor(4) as T: R = list(T.map(lambda k: (wide if k in 'HL' else slim)(A[k]), A))
    head = json.dumps({'w': h.shape[1], 'h': h.shape[0], 'from': {f'{name}_{k}.png': os.path.getsize(f'{here}/{name}_{k}.png') for k in P}, 'parts': [[k, how, *map(len, b)] for k, (how, b) in zip(A, R)]}).encode()
    with open(f'{here}/{name}.grid', 'wb') as f: f.write(struct.pack('<I', len(head)) + head); [f.write(x) for _, b in R for x in b]
    print(name, sum(os.path.getsize(f'{here}/{name}_{k}.png') for k in P), '->', os.path.getsize(f'{here}/{name}.grid'), head.decode()[-420:])

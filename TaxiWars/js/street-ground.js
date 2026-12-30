// What feet, wheels and rain do to the ground along the streets, worked out for one 1800 ft piece at a time (see createStreetGround in js/city.js).
// The same file is the module city.js uses and the worker it starts, so that these sums run beside the picture and not in its way.
const { floor, min, max, hypot } = Math;
const CELLStreetsGround = 2; const ssStreetsGround = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const DIRT = 4;      // code 3 + 1: a road without paving is the ground itself, worn bare
const WALK = new Uint8Array(64), ROAD = new Uint8Array(64), SOIL = new Uint8Array(64); for (const k of [2, 20, 21, 22, 23, 24]) WALK[k] = 1; for (const k of [0, 1, 3, 7, 8, 10, 11, 12, 13, 14, 15]) ROAD[k + 1] = 1; for (const k of [5, 30, 31]) SOIL[k + 1] = 1;
const h2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - floor(s); }, vn = (x, y) => { const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; }, tuft = (x, y) => vn(x / 23 + 40, y / 23) * .6 + vn(x / 6, y / 6) * .4;      // where a strip of turf is left to grow
export { CELLStreetsGround, ssStreetsGround, DIRT, WALK, ROAD, SOIL, h2, vn, tuft };

const PAD = 16;
function* blur(A, r, M) { let any = false; for (let q = 0; q < A.length; q++) if (A[q]) { any = true; break; } if (!any) return;      /* nothing in it, nothing to spread */ const B = new Float32Array(M * M), n = 2 * r + 1, S = new Float64Array(M);
    for (let p = 0; p < 2; p++) { yield; for (let y = 0, o = 0; y < M; y++, o += M) { if (!(y & 255)) yield; let s = 0; for (let x = 0; x < r; x++) s += A[o + x]; for (let x = 0; x <= r; x++) { s += A[o + x + r]; B[o + x] = s / n; } for (let x = r + 1; x < M - r; x++) { s += A[o + x + r]; s -= A[o + x - r - 1]; B[o + x] = s / n; } for (let x = M - r; x < M; x++) { s -= A[o + x - r - 1]; B[o + x] = s / n; } }
      S.fill(0); for (let y = -r; y < M; y++) { if (!(y & 127)) yield; if (y + r < M) for (let x = 0, o = (y + r) * M; x < M; x++, o++) S[x] += B[o]; if (y - r - 1 >= 0) for (let x = 0, o = (y - r - 1) * M; x < M; x++, o++) S[x] -= B[o]; if (y >= 0) for (let x = 0, o = y * M; x < M; x++, o++) A[o] = S[x] / n; } } }

/** wear, soil washed on to the pavement, feet, roots: 4 bytes a cell; and how near the pavement is (near). C, V: codes and covering of the piece with its rim; trees, paths: those that touch it */
export function* finishPiece({ i, j, ch, C, V, trees, paths }) { const N = ch / CELLStreetsGround, M = N + 2 * PAD;
    const F = new Float32Array(M * M), D = new Float32Array(M * M), K = new Float32Array(M * M), W = new Float32Array(M * M), R = new Float32Array(M * M); for (let q = 0; q < C.length; q++) { if (!(q & 262143)) yield; const k = C[q] - 1; if (k < 0) continue; F[q] = WALK[k] ? 1 : 0; D[q] = k === 3 ? 1 : 0; K[q] = k === 4 || k === 40 ? 1 : 0; }
    yield* blur(F, 3, M); yield* blur(D, 3, M); yield* blur(K, 1, M); yield;
    const X = i * ch - PAD * CELLStreetsGround, Y = j * ch - PAD * CELLStreetsGround, each = (x, y, r, f) => { const a0 = max(0, floor((x - r - X) / CELLStreetsGround)), a1 = min(M - 1, floor((x + r - X) / CELLStreetsGround)), b0 = max(0, floor((y - r - Y) / CELLStreetsGround)), b1 = min(M - 1, floor((y + r - Y) / CELLStreetsGround)); for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) f(b * M + a, X + (a + .5) * CELLStreetsGround, Y + (b + .5) * CELLStreetsGround); };
    for (let q = 0; q < C.length; q++) { if (!(q & 65535)) yield; const c = C[q], k = c - 1; const v = V[q] === 15 ? 1 : ((V[q] & 1) + (V[q] >> 1 & 1) + (V[q] >> 2 & 1) + (V[q] >> 3)) / 4; if (c && !SOIL[c]) { W[q] = .08 + .92 * v; continue; }      // exactly as much as the slab covers: the grass module finds the slab's edge from this
      let w = k === 30 ? .60 : k === 5 ? .06 : k === 31 ? .10 : 0;
      w = max(w, .85 * ssStreetsGround(.38, .56, F[q]));                       // between two walks: everybody cuts the corner
      if (k === 5 || k === 30) w += .30 * ssStreetsGround(.10, .34, K[q]);     // stepping down from carriages and cars
      if (WALK[C[q - 1] - 1] || WALK[C[q + 1] - 1] || WALK[C[q - M] - 1] || WALK[C[q + M] - 1]) w = max(w, .08 + .92 * v);      // turf stands full right up to the slab and creeps an inch or so over it (the grass module draws that)
      
      w = max(w, .80 * ssStreetsGround(.10, .52, D[q])); W[q] = min(.95, w); } // wheels and feet along a drive that has no kerb; more inside a bend, because there is more road around it
    for (const [x, y, h] of trees) { const r = 1.6 + h * .035; each(x, y, 13, (q, px, py) => { const d = hypot(px - x, py - y); R[q] = max(R[q], 1 - ssStreetsGround(r, 4 + h * .13, d)); if (!C[q] || SOIL[C[q]]) W[q] = max(W[q], .78 * (1 - ssStreetsGround(r, r + 2.6, d))); }); }   // bare ring at the foot of a street tree
    for (const [ax, ay, bx, by, w, v] of paths) { const l = hypot(bx - ax, by - ay) || 1; each((ax + bx) / 2, (ay + by) / 2, l / 2 + 6, (q, px, py) => { if (C[q] && !SOIL[C[q]]) return; const t = max(0, min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l / l)), d = hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay)); W[q] = max(W[q], v * (1 - ssStreetsGround(w * .4, w * 1.5 + 1, d))); }); }
    // rain carries bare soil on to the pavement beside it, and dust gathers in the gutter
    const E = new Float32Array(M * M); for (let q = 0; q < C.length; q++) { if (!(q & 262143)) yield; const c = C[q]; E[q] = !c || SOIL[c] ? max(0, W[q] - .25) * 1.5 : 0; } yield* blur(E, 1, M);
    const A = new Float32Array(M * M), Q = new Uint8Array(N * N); for (let q = 0; q < C.length; q++) A[q] = C[q] && C[q] !== DIRT ? 1 : 0; yield* blur(A, 7, M); yield;      // how near the pavement is
    const O = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) { if (!(y & 63)) yield; for (let x = 0; x < N; x++) { const q = (y + PAD) * M + x + PAD, o = (y * N + x) * 4, c = C[q]; O[o] = 255 * W[q]; O[o + 1] = 255 * min(1, E[q] * 1.3 + (ROAD[c] ? K[q] * .8 : 0)); O[o + 2] = 255 * min(1, F[q]); O[o + 3] = 255 * R[q]; Q[y * N + x] = 255 * min(1, A[q]); } }
    O.near = Q; return O; }

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data: { k, n, G } }) => { const g = finishPiece(G); let r; while (!(r = g.next()).done); const O = r.value, Q = O.near; delete O.near; self.postMessage({ k, n, O, Q }, [O.buffer, Q.buffer]); };

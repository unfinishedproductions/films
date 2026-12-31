// Animals, birds and cattle: where they live, how they behave and move, and the trails they wear.
// Sections (search for the name): Making animal trails | Animal trails | Drawing animals far away | Farm cattle | Drawing animals close up | Finding a way | How animals behave | Bird bodies | Bird poses | Pigeons | Birds | Animals, all together

import { loadModel, modelFile, textureFile, mapFile } from './files.js';
import * as THREE from 'three';

/* ============ Making animal trails ========================================================================================== */
// Animal trails from the land itself. No dependencies; same code in node (bake.mjs) and in the browser (T.chunk).
// Everything about chunk (cx,cy) depends only on the land of that chunk, its four neighbours and the coarse grid
// around it, so chunks can be made in any order and always meet. See NOTES.md for the reasoning.
const CHUNK = 4000, H = 20, N = CHUNK / H + 1;            // chunk side ft, grid step ft, nodes per side
const MC = 12000, MH = 200;                                     // cell of the long bison roads, their grid
const DEEP = 3.2;                                               // ft; deeper water is crossed only at fords
const TRACE_MARGIN = 60;

// ---------- small maths
const clampTrailsGen = (v, a, b) => v < a ? a : v > b ? b : v;
const ssTrailsGen = (v, a, b) => { v = clampTrailsGen((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const hashTrailsGen = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647 - 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 15, 2246822519); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const vnoise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const a = hashTrailsGen(i, j, s), b = hashTrailsGen(i + 1, j, s), c = hashTrailsGen(i, j + 1, s), d = hashTrailsGen(i + 1, j + 1, s); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; };
const rnd = seed => { let s = (seed * 4294967296) >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

/** the 5-50 ft wander of real feet: a shift that depends only on place, so joins and chunk borders stay closed */
function wander(x, y) {
  const m = .55 + .55 * vnoise(x / 410, y / 410, 61), q = .6 + .6 * vnoise(x / 190, y / 190, 62);
  return [m * 15 * vnoise(x / 128, y / 128, 63) + q * 5.5 * vnoise(x / 51, y / 51, 64) + 1.3 * vnoise(x / 21, y / 21, 65),
    m * 15 * vnoise(x / 128, y / 128, 73) + q * 5.5 * vnoise(x / 51, y / 51, 74) + 1.3 * vnoise(x / 21, y / 21, 75)];
}
// ---------- who walks. g0: grade at which a slope doubles the effort (steeper -> contour or zigzag). Add 'human' here.
const GUILDS = {
  bison: { g0: .15, wet: 3.2, wood: .9, edge: 0, ridge: .28, wade: 3, width: 1.5, depth: .5, users: ['bison', 'elk', 'gray_wolf'] },
  elk: { g0: .17, wet: 1.9, wood: .1, edge: .15, ridge: .22, wade: 3, width: 1.5, depth: .3, users: ['elk', 'white_tailed_deer', 'gray_wolf'] },
  deer: { g0: .20, wet: 1.3, wood: -.12, edge: .3, ridge: .05, wade: 2.2, width: 1.05, depth: .15, users: ['white_tailed_deer', 'coyote', 'red_fox'] },
  small: { g0: .3, wet: .3, wood: -.15, edge: .2, ridge: 0, wade: 5, width: .5, depth: .05, users: ['raccoon', 'red_fox', 'muskrat'] },
  human: { g0: .16, wet: 3.5, wood: .15, edge: .25, ridge: .35, wade: 4, width: 1.3, depth: .25, users: ['human'] },
};
const GK = Object.keys(GUILDS);
const RULES = [['bison', 'graze', 'drink', 1, 1], ['bison', 'wallow', 'graze', .6, 1], ['bison', 'lick', 'graze', .6, 1], ['bison', 'ford', 'graze', .6, 1],
  ['elk', 'bed', 'graze', .5, 1], ['elk', 'lick', 'bed', .4, 1],
  ['deer', 'bed', 'drink', .5, 1], ['deer', 'bed', 'graze', .3, 1], ['deer', 'ford', 'bed', .4, 1], ['deer', 'lookout', 'bed', .15, 1],
  ['small', 'den', 'drink', .2, 1], ['small', 'drink', 'drink', .15, 1]];

/** cost per foot of walking a spot, for one guild */
function spotCost(g, wet, cover, tpi, dp, d, n) {
  const G = GUILDS[g];
  if (d < 0 && dp > DEEP) return 60;
  let c = 1 + G.wet * ssTrailsGen(wet, .66, .95) + G.wood * cover + .12 * (G.edge > .2 ? 1 - cover : 0);
  c *= (1 - G.edge * 4 * cover * (1 - cover)) * (1 - G.ridge * ssTrailsGen(tpi, .3, 5));
  if (d < 6) c += d < 0 ? G.wade * (.5 + Math.max(dp, 0)) : .8;
  return c * Math.exp(n);
}

// ---------- least-effort walking on a grid, with trails that attract (active walker)
const NBTrailsGen = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]];
function walker(nx, ny, h, z) {
  const n = nx * ny, gs = new Float32Array(n), from = new Int32Array(n), st = new Int32Array(n), done = new Int32Array(n); let gen = 0;
  let hp = new Float64Array(4096), hv = new Int32Array(4096), hn = 0;
  const push = (p, v) => { if (hn === hp.length) { const a = new Float64Array(hn * 2), b = new Int32Array(hn * 2); a.set(hp); b.set(hv); hp = a; hv = b; } let i = hn++; while (i) { const q = i - 1 >> 1; if (hp[q] <= p) break; hp[i] = hp[q]; hv[i] = hv[q]; i = q; } hp[i] = p; hv[i] = v; };
  const pop = () => { const r = hv[0], p = hp[--hn], v = hv[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hp[c + 1] < hp[c]) c++; if (hp[c] >= p) break; hp[i] = hp[c]; hv[i] = hv[c]; i = c; } hp[i] = p; hv[i] = v; return r; };
  const L = NBTrailsGen.map(([a, b]) => Math.hypot(a, b) * h), O = NBTrailsGen.map(([a, b]) => b * nx + a);
  /** cost: per-node cost, trail: 0..1 pull of worn ground. Returns node list a->b and its cost per foot. */
  return function (a, b, cost, trail, g0) {
    gen++; hn = 0; gs[a] = 0; st[a] = gen; from[a] = -1; push(0, a); const bx = b % nx, by = (b / nx) | 0, inv = 1 / (g0 * g0);
    while (hn) {
      const i = pop(); if (done[i] === gen) continue; done[i] = gen; if (i === b) break;
      const x = i % nx, y = (i / nx) | 0, ci = cost[i];
      for (let k = 0; k < 16; k++) {
        const u = x + NBTrailsGen[k][0], v = y + NBTrailsGen[k][1]; if (u < 0 || v < 0 || u >= nx || v >= ny) continue;
        const j = i + O[k]; if (done[j] === gen) continue; const l = L[k];
        let m = (ci + cost[j]) * .5; if (k > 7) { const mid = cost[(y + (NBTrailsGen[k][1] / 2 | 0)) * nx + x + (NBTrailsGen[k][0] / 2 | 0)]; m = mid >= 35 ? mid : (m * 2 + mid) / 3; }
        const g = (z[j] - z[i]) / l, c = gs[i] + l * m * (1 + g * g * inv) * (1 - .7 * Math.min(trail[i], trail[j]));
        if (st[j] !== gen || c < gs[j]) { st[j] = gen; gs[j] = c; from[j] = i; push(c + .45 * Math.hypot(u - bx, v - by) * h, j); }
      }
    }
    if (done[b] !== gen) return null;
    const r = []; for (let i = b; i >= 0; i = from[i]) r.push(i); r.reverse(); r.cost = gs[b]; return r;
  };
}

/** Active-walker solve. demands: [{a:[nodes], b:[nodes], g, w}] -> adds .routes to each. fan: 0..1 per node, 1 = trails do not bundle here. */
function solve({ nx, ny, h, z, cost, fan, prior }, demands, rounds = 3) {
  const go = walker(nx, ny, h, z), G = new Float32Array(nx * ny), P = new Float32Array(nx * ny);
  const pull = i => { const v = G[i]; P[i] = Math.max(P[i], v / (v + .9) * (1 - .85 * fan[i])); };
  if (prior) { G.set(prior); for (let i = 0; i < G.length; i++) if (G[i]) pull(i); }
  const lay = (r, w) => { for (const i of r) { G[i] += w * (1 - G[i] / 14); pull(i); const v = G[i] / (G[i] + .9) * .45 * (1 - .85 * fan[i]); for (const o of [1, -1, nx, -nx]) { const j = i + o; if (j >= 0 && j < P.length && P[j] < v) P[j] = v; } } };
  const jobs = []; for (const d of demands) { d.routes = []; const n = Math.max(d.a.length, d.b.length); for (let k = 0; k < n; k++) jobs.push({ d, k, a: d.a[k % d.a.length], b: d.b[k % d.b.length], w: d.w / Math.sqrt(n), o: d.w / n * (.6 + .8 * hashTrailsGen(d.a[0], d.b[0], k)) }); }
  jobs.sort((p, q) => q.o - p.o);
  for (let r = 0; r < rounds; r++) {
    for (const j of jobs) { if (j.dead) continue; const p = go(j.a, j.b, cost[j.d.g], P, GUILDS[j.d.g].g0); const len = Math.hypot(j.a % nx - j.b % nx, (j.a / nx | 0) - (j.b / nx | 0)) * h; if (!p || p.some(i => cost[j.d.g][i] >= 35) || p.cost > 5 * len + 1500) { j.dead = 1; continue; } j.p = p; lay(p, j.w); }
    if (r < rounds - 1) { P.fill(0); for (let i = 0; i < G.length; i++) { G[i] = prior ? Math.max(prior[i], G[i] * .4) : G[i] * .4; if (G[i] > .02) pull(i); } }
  }
  for (const j of jobs) if (!j.dead) j.d.routes.push(Object.assign(j.p, { w: j.w }));
  return G;
}

/** one-off routes over any window, e.g. people between camps. pairs: [{ a:[x,y], b:[x,y], w }], trails: a T from trails.js whose worn ground attracts.
 *  -> [{ pts, w }] smoothed game-feet lines (they share ground where they bundle) */
function walk(land, [x0, y0, x1, y1], pairs, { species = 'human', step = 40, trails = null, rounds = 3 } = {}) {
  const nx = Math.round((x1 - x0) / step) + 1, ny = Math.round((y1 - y0) / step) + 1, n = nx * ny, z = new Float32Array(n), c = new Float32Array(n), prior = new Float32Array(n), o = {};
  for (let j = 0, i = 0; j < ny; j++) for (let k = 0; k < nx; k++, i++) { const x = x0 + k * step, y = y0 + j * step, w = land.water(x, y), g = land.ground(x, y); z[i] = land.height(x, y); c[i] = spotCost(species, g.wet, ssTrailsGen(g.shelter, .3, .62), 0, w.d < 0 ? w.level - z[i] : 0, w.d, .5 * vnoise(x / 260, y / 260, 12) + .3 * vnoise(x / 105, y / 105, 13)); if (trails) { const t = trails.at(x, y, o); if (t.d < step) prior[i] = 2.5 * t.wear; } }
  const id = p => clampTrailsGen(Math.round((p[1] - y0) / step), 0, ny - 1) * nx + clampTrailsGen(Math.round((p[0] - x0) / step), 0, nx - 1), D = pairs.map(p => ({ a: [id(p.a)], b: [id(p.b)], g: species, w: p.w || 1, p })); solve({ nx, ny, h: step, z, cost: { [species]: c }, fan: new Float32Array(n), prior }, D, rounds);
  return D.filter(d => d.routes.length).map(d => { let q = d.routes[0].map(i => [x0 + (i % nx) * step, y0 + (i / nx | 0) * step]); q[0] = d.p.a; q[q.length - 1] = d.p.b; for (let k = 0; k < 6; k++) q = q.map((v, i) => i && i < q.length - 1 ? [(q[i - 1][0] + q[i + 1][0]) / 4 + v[0] / 2, (q[i - 1][1] + q[i + 1][1]) / 4 + v[1] / 2] : v); return { pts: simplify(q, 2).map(p => p.map(Math.round)), w: d.w }; });
}

/** routes on a grid -> clean graph of chains: merge near-parallels, thin, trace. anchors: Map node -> tag */
function network(nx, ny, routes, anchors) {
  const n = nx * ny, M = new Uint8Array(n);
  for (const r of routes) for (let k = 0; k < r.length; k++) { M[r[k]] = 1; if (k) { const a = r[k - 1], b = r[k], dx = b % nx - a % nx, dy = (b / nx | 0) - (a / nx | 0); if (Math.abs(dx) + Math.abs(dy) === 3) { const m1 = a + (dx / 2 | 0) + (dy / 2 | 0) * nx, m2 = b - (dx / 2 | 0) - (dy / 2 | 0) * nx; M[M[m2] ? m2 : m1] = 1; } } }
  const add = []; for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const i = y * nx + x; if (!M[i] && ((M[i - 1] && M[i + 1]) || (M[i - nx] && M[i + nx]) || (M[i - nx - 1] && M[i + nx + 1]) || (M[i - nx + 1] && M[i + nx - 1]))) add.push(i); } for (const i of add) M[i] = 1;
  const at = (x, y) => x >= 0 && y >= 0 && x < nx && y < ny ? M[y * nx + x] : 0;
  for (let ch = 1, it = 0; ch && it < 40; it++) { ch = 0; for (const s of [0, 1]) { const del = [];
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * nx + x; if (!M[i] || anchors.has(i)) continue;
      const p = [at(x, y + 1), at(x + 1, y + 1), at(x + 1, y), at(x + 1, y - 1), at(x, y - 1), at(x - 1, y - 1), at(x - 1, y), at(x - 1, y + 1)]; let b = 0, t = 0; for (let k = 0; k < 8; k++) { b += p[k]; if (!p[k] && p[(k + 1) % 8]) t++; }
      if (b < 2 || b > 6 || t !== 1) continue; if (s ? (p[0] * p[2] * p[6] || p[0] * p[4] * p[6]) : (p[0] * p[2] * p[4] || p[2] * p[4] * p[6])) continue; del.push(i); }
    for (const i of del) { M[i] = 0; ch = 1; } } }
  // how much each skeleton cell is used, by guild
  const use = {}, off = []; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) off.push([x, y, x * x + y * y]); off.sort((a, b) => a[2] - b[2]);
  for (const r of routes) { const seen = new Set(), U = use[r.g] ||= new Float32Array(n); for (const i of r) { const x = i % nx, y = i / nx | 0; for (const [a, b] of off) if (at(x + a, y + b)) { const j = i + a + b * nx; if (!seen.has(j)) { seen.add(j); U[j] += r.w; } break; } } }
  const nb = i => { const x = i % nx, y = i / nx | 0, o = []; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (at(x + a, y + b)) o.push(i + a + b * nx); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) if (at(x + a, y + b) && !at(x + a, y) && !at(x, y + b)) o.push(i + a + b * nx); return o; };
  const A = new Map(); for (let i = 0; i < n; i++) if (M[i]) A.set(i, nb(i));
  const isN = i => A.get(i).length !== 2 || anchors.has(i), chains = [], vis = new Set();
  const walk = (a, b) => { const c = [a]; let p = a, q = b; for (;;) { c.push(q); vis.add(p * n + q); vis.add(q * n + p); if (isN(q)) break; const e = A.get(q), r = e[0] === p ? e[1] : e[0]; if (vis.has(q * n + r)) break; p = q; q = r; } return c; };
  for (const [i, e] of A) if (isN(i)) for (const j of e) if (!vis.has(i * n + j)) chains.push(walk(i, j));
  return { chains, use };
}

// ---------- the generator
// land.js can answer everything in one call (land.sample); use it, without the inch-scale relief
const probe = L => { if (!L.sample) return L; let X, Y, S = L.sample(0, 0, H); const at = (x, y) => { if (x !== X || y !== Y) { S = L.sample(x, y, H, S); X = x; Y = y; } return S; }; return { height: (x, y) => at(x, y).h, water: (x, y) => { const s = at(x, y); return { d: s.d, level: s.level }; }, ground: (x, y) => { const s = at(x, y); return { wet: s.wet, sand: s.sand, shelter: s.shelter, flow: s.flow, slope: Math.hypot(s.gx, s.gy) }; } }; };
function createGen(land0, opts = {}) {
  const land = probe(land0);
  const seed = opts.seed | 0, lru = new Map(), cap = opts.cache || 64;
  const memo = (k, f) => { if (lru.has(k)) { const v = lru.get(k); lru.delete(k); lru.set(k, v); return v; } const v = f(); lru.set(k, v); if (lru.size > cap) lru.delete(lru.keys().next().value); return v; };
  const edge = opts.edge || {};                                 // baked portals on the rim of the world map
  const rough = (x, y) => .5 * vnoise(x / 610, y / 610, 11 + seed) + .8 * vnoise(x / 260, y / 260, 12 + seed) + .55 * vnoise(x / 105, y / 105, 13 + seed);

  const field = (cx, cy) => memo(`f${cx},${cy}`, () => {
    const n = N * N, F = { cx, cy, x0: cx * CHUNK, y0: cy * CHUNK, z: new Float32Array(n), d: new Float32Array(n), dp: new Float32Array(n), wet: new Float32Array(n), sand: new Float32Array(n), cover: new Float32Array(n), slope: new Float32Array(n), flow: new Float32Array(n), tpi: new Float32Array(n), cost: {}, land: 0 };
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
      const x = F.x0 + k * H, y = F.y0 + j * H, w = land.water(x, y), g = land.ground(x, y); F.z[i] = land.height(x, y); F.d[i] = w.d; F.dp[i] = w.d < 0 ? w.level - F.z[i] : 0;
      F.wet[i] = g.wet; F.sand[i] = g.sand; F.slope[i] = g.slope; F.flow[i] = g.flow; F.cover[i] = opts.cover ? opts.cover(x, y) : ssTrailsGen(g.shelter + .25 * vnoise(x / 420, y / 420, 7), .3, .62) * (1 - ssTrailsGen(g.wet, .7, .85)); if (w.d > 0) F.land++;
    }
    F.land /= n; const B = blur(F.z, 14); for (let i = 0; i < n; i++) F.tpi[i] = F.z[i] - B[i];
    for (const g of GK) { const c = F.cost[g] = new Float32Array(n); for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) { const e = Math.min(j, k, N - 1 - j, N - 1 - k), v = spotCost(g, F.wet[i], F.cover[i], F.tpi[i], F.dp[i], F.d[i], rough(F.x0 + k * H, F.y0 + j * H)); c[i] = e < 14 && v < 35 ? Math.min(34, v * (1 + 1.3 * (1 - e / 14))) : v; } }      // nobody follows a chunk border
    // fords: on the mid line of a stream, where it is narrow and shallow and the banks are gentle. Feet go through here whatever the depth;
    // lift = feet of gravel bar the river bed needs for a wading depth of 1.5 ft
    F.fords = []; const { d, dp, slope, flow } = F, mid = i => { for (const o of [1, N, N + 1, N - 1]) if (d[i - o] < d[i] - 1.5 || d[i + o] < d[i] - 1.5) return false; return true; };
    picker(F, rnd(hashTrailsGen(cx, cy, 93 + seed)), F.fords)('ford', i => { if (d[i] > -12 || d[i] < -145 || flow[i] < .25 || !mid(i)) return 0; const k = 3 - Math.round(d[i] / H); let sl = 0; for (const o of [k, -k, k * N, -k * N]) sl = Math.max(sl, slope[clampTrailsGen(i + o, 0, n - 1)]); return (1.15 - Math.min(1, sl * 4)) * 4 / (2 + dp[i]) * (1.4 + d[i] / 150); }, 1700, 2, 30, i => ({ r: Math.round(24 - d[i]), lift: +Math.max(0, dp[i] - 1.5).toFixed(1) }));
    for (const p of F.fords) { const x = p.i % N, y = p.i / N | 0, k = Math.ceil((p.r + 20) / H); for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) { const u = x + a, v = y + b; if (u < 0 || v < 0 || u >= N || v >= N || Math.hypot(a, b) * H > p.r + 20) continue; const i = v * N + u; if (d[i] < 8) for (const g of GK) F.cost[g][i] = Math.min(F.cost[g][i], 4 + dp[i] * .5); } }
    return F;
  });
  const blur = (a, r) => { let s = a; for (const [st, ot] of [[1, N], [N, 1]]) { const o = new Float32Array(N * N); for (let l = 0; l < N; l++) { let sum = 0, c = 0; for (let k = 0; k < r; k++) { sum += s[l * ot + k * st]; c++; } for (let k = 0; k < N; k++) { if (k + r < N) { sum += s[l * ot + (k + r) * st]; c++; } if (k - r - 1 >= 0) { sum -= s[l * ot + (k - r - 1) * st]; c--; } o[l * ot + k * st] = sum / c; } } s = o; } return s; };

  const picker = (F, R, out) => { const { cx, cy } = F;
    const X = i => F.x0 + (i % N) * H, Y = i => F.y0 + (i / N | 0) * H, m = 5;
    const pick = (kind, score, gap, max, r, extra) => { const c = []; for (let y = m; y < N - m; y += 2) for (let x = m; x < N - m; x += 2) { const i = y * N + x, s = score(i); if (s > 0) c.push([s * (.55 + .9 * hashTrailsGen(cx * N + x, cy * N + y, kind.length * 7 + kind.charCodeAt(0))), i]); }
      c.sort((a, b) => b[0] - a[0]); const got = []; for (const [s, i] of c) { if (got.length >= max) break; const x = X(i) + (R() - .5) * 16, y = Y(i) + (R() - .5) * 16, gg = gap * (.6 + .8 * R()); if (got.some(p => Math.hypot(p.x - x, p.y - y) < gg)) continue; const p = { id: `${cx},${cy}${kind}${got.length}`, kind, x: Math.round(x), y: Math.round(y), i, r: r * (.8 + .5 * R()), s, ...(extra ? extra(i) : 0) }; got.push(p); out.push(p); } return got; };
    return pick; };

  // ---- places animals want, read from the land
  const places = (cx, cy) => memo(`p${cx},${cy}`, () => {
    const F = field(cx, cy), R = rnd(hashTrailsGen(cx, cy, 91 + seed)), out = []; if (F.land < .02) return out;
    const pick = picker(F, R, out);
    const { d, dp, wet, sand, slope, cover, tpi, flow, z } = F, open = i => 1 - cover[i];
    const aspect = i => { const gx = (z[i + 2] - z[i - 2]), gy = (z[i + 2 * N] - z[i - 2 * N]), q = Math.hypot(gx, gy) + 1e-3; return (-gx * .8 + gy * .6) / q; };   // >0 faces south-east: out of the winter wind
    let prairie = 0, wood = 0; for (let i = 0; i < N * N; i += 7) { if (d[i] > 0) { prairie += open(i) * (wet[i] < .62); wood += cover[i]; } } prairie /= N * N / 7; wood /= N * N / 7; F.prairie = prairie; F.wood = wood;
    out.push(...F.fords.map(p => ({ ...p })));
    pick('drink', i => d[i] > 0 && d[i] < 26 && slope[i] < .22 ? (1.2 - wet[i]) * (1 - slope[i] * 4) * (.4 + Math.min(1, flow[i] * 2)) : 0, 1300, 3, 14);
    pick('graze', i => d[i] > 60 && wet[i] > .2 && wet[i] < .8 ? open(i) * (1.1 - Math.abs(wet[i] - .45)) * (1.1 - Math.min(1, slope[i] * 5)) : 0, 1400, 1 + Math.round(2.4 * prairie), 260);
    if (hashTrailsGen(cx, cy, 5) < prairie * 1.1) { const w = pick('wallow', i => d[i] > 120 && wet[i] > .22 && wet[i] < .56 && slope[i] < .06 && sand[i] < .6 ? open(i) * (.4 + ssTrailsGen(tpi[i], -.3, 1.5)) : 0, 900, 1 + (R() < .45), 6.2); for (const p of w) { const k = 2 + (R() * 7 | 0); for (let q = 0; q < k; q++) { const a = R() * 6.283, l = 22 + R() * 130; out.push({ id: p.id + 'abcdefghi'[q], kind: 'wallow', x: Math.round(p.x + Math.cos(a) * l), y: Math.round(p.y + Math.sin(a) * l * .8), i: p.i, r: 4.5 + R() * 3.5, minor: 1 }); } } }
    if (hashTrailsGen(cx, cy, 6) < .3) pick('lick', i => d[i] > 30 && d[i] < 700 && wet[i] > .4 && wet[i] < .75 && tpi[i] < -.5 ? (.3 + ssTrailsGen(slope[i], .01, .06)) * (1 - sand[i]) : 0, 1500, 1, 22);
    pick('bed', i => d[i] > 50 && wet[i] < .55 ? (cover[i] > .15 ? cover[i] : .12 * open(i)) * (.5 + .7 * Math.max(0, aspect(i))) * (.4 + ssTrailsGen(slope[i], .01, .08)) * (1 - ssTrailsGen(slope[i], .18, .4)) : 0, 1000, 1 + Math.round(3 * Math.min(1, wood * 2)), 16);
    pick('lookout', i => tpi[i] > 5 && d[i] > 0 && slope[i] < .12 ? tpi[i] / 12 : 0, 1800, 1, 12);
    pick('den', i => d[i] > 60 && wet[i] < .4 && slope[i] > .05 && slope[i] < .45 ? (.4 + sand[i]) * (.5 + Math.max(0, aspect(i))) : 0, 1800, 1 + (R() < .3), 5);
    if (hashTrailsGen(cx, cy, 8) < prairie * .5) pick('lek', i => d[i] > 300 && wet[i] < .5 && slope[i] < .04 && tpi[i] > .2 ? open(i) * tpi[i] : 0, 2500, 1, 60);
    const small = i => d[i] > -11 && d[i] < 4 && flow[i] > .1 && flow[i] < .5 && slope[i] < .12;
    if (hashTrailsGen(cx, cy, 9) < .45) for (const p of pick('dam', i => small(i) ? 1 - slope[i] * 4 : 0, 1600, 1, 24)) { const a = R() * 6.283; out.push({ id: p.id + 'L', kind: 'lodge', x: p.x + Math.round(Math.cos(a) * 45), y: p.y + Math.round(Math.sin(a) * 45), i: p.i, r: 9, minor: 1 }); }
    if (hashTrailsGen(cx, cy, 10) < .4) pick('slide', i => d[i] > 2 && d[i] < 18 && slope[i] > .08 ? slope[i] : 0, 900, 2, 5);
    if (hashTrailsGen(cx, cy, 14) < .35) pick('roost', i => d[i] > 10 && d[i] < 160 ? cover[i] : 0, 1500, 1, 45);
    return out;
  });

  // ---- long bison roads on a coarse grid: upland to ford to upland, from cell to cell
  const hub = (mx, my) => memo(`h${mx},${my}`, () => { let best = null, bs = 0; for (let k = 0; k < 40; k++) { const x = (mx + .12 + .76 * hashTrailsGen(mx, my, 200 + k)) * MC, y = (my + .12 + .76 * hashTrailsGen(mx, my, 300 + k)) * MC, w = land.water(x, y); if (w.d < 120) continue; const g = land.ground(x, y), s = (1.2 - g.wet) * (1.1 - Math.min(1, g.slope * 6)) * (1.2 - .7 * g.shelter) * (.7 + .5 * hashTrailsGen(mx, my, 400 + k)); if (s > bs) { bs = s; best = [x, y]; } } return best; });
  const MN = MC / MH, coarse = (mx, my) => memo(`c${mx},${my}`, () => { const z = new Float32Array(MN * MN), c = new Float32Array(MN * MN); for (let j = 0, i = 0; j < MN; j++) for (let q = 0; q < MN; q++, i++) { const x = mx * MC + q * MH, y = my * MC + j * MH, w = land.water(x, y), g = land.ground(x, y); z[i] = land.height(x, y); c[i] = w.d < -160 ? 80 : (1 + 3 * ssTrailsGen(g.wet, .6, .92) + .7 * g.shelter + 2 * Math.min(.3, g.slope)) * Math.exp(.9 * rough(x, y)) + (w.d < 80 ? 3 + 3 * Math.max(0, w.d < 0 ? w.level - z[i] : 1) : 0); } return { z, c }; });
  const ends = (mx, my, k) => { if (hashTrailsGen(mx, my, 50 + k) > [.66, .66, .16, .16][k]) return null; const [ax, ay] = [[1, 0], [0, 1], [1, 1], [-1, 1]][k], a = hub(mx, my), b = a && hub(mx + ax, my + ay); return b ? [a, b] : null; }, PAD = 1800;
  const road = (mx, my, k) => memo(`m${mx},${my},${k}`, () => {
    const e = ends(mx, my, k); if (!e) return null; const [a, b] = e, i0 = Math.floor((Math.min(a[0], b[0]) - PAD) / MH), j0 = Math.floor((Math.min(a[1], b[1]) - PAD) / MH), x0 = i0 * MH, y0 = j0 * MH, nx = Math.ceil((Math.max(a[0], b[0]) + PAD) / MH) - i0 + 1, ny = Math.ceil((Math.max(a[1], b[1]) + PAD) / MH) - j0 + 1, n = nx * ny, z = new Float32Array(n), c = new Float32Array(n);
    for (let j = 0, i = 0; j < ny; j++) for (let q = 0; q < nx; q++, i++) { const u = i0 + q, v = j0 + j, A = Math.floor(u / MN), B = Math.floor(v / MN), C = coarse(A, B), k = (v - B * MN) * MN + u - A * MN; z[i] = C.z[k]; c[i] = C.c[k]; }
    const id = p => clampTrailsGen(Math.round((p[1] - y0) / MH), 0, ny - 1) * nx + clampTrailsGen(Math.round((p[0] - x0) / MH), 0, nx - 1), r = walker(nx, ny, MH, z)(id(a), id(b), c, new Float32Array(n), .15); if (!r || r.some(i => c[i] >= 80)) return null;
    let p = r.map(i => [x0 + (i % nx) * MH, y0 + (i / nx | 0) * MH]); p[0] = a; p[p.length - 1] = b;
    const q = []; for (let i = 1; i < p.length; i++) for (let t = 0; t < 4; t++) q.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t / 4, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t / 4]); q.push(b); p = q;
    for (let it = 0; it < 24; it++) p = p.map((v, i) => i && i < p.length - 1 ? [(p[i - 1][0] + p[i + 1][0]) / 4 + v[0] / 2, (p[i - 1][1] + p[i + 1][1]) / 4 + v[1] / 2] : v);
    return p; });
  const roads = (cx, cy) => { const o = [], a = Math.floor(cx * CHUNK / MC), b = Math.floor(cy * CHUNK / MC); for (let y = b - 2; y <= b + 1; y++) for (let x = a - 2; x <= a + 2; x++) for (let k = 0; k < 4; k++) { const e = ends(x, y, k); if (!e || Math.max(e[0][0], e[1][0]) + PAD < cx * CHUNK || Math.min(e[0][0], e[1][0]) - PAD > (cx + 1) * CHUNK || Math.max(e[0][1], e[1][1]) + PAD < cy * CHUNK || Math.min(e[0][1], e[1][1]) - PAD > (cy + 1) * CHUNK) continue; const r = road(x, y, k); if (r) o.push([`${x},${y},${k}`, r]); } return o; };

  // ---- portals: where trails cross the line between two chunks. A function of the line only, so both sides agree.
  const portals = (v, cx, cy) => memo(`b${v}${cx},${cy}`, () => {
    const key = `${v}${cx},${cy}`; if (edge[key]) return edge[key].map((e, k) => ({ id: key + ':' + k, t: e[0], dx: e[1], dy: e[2], use: e[3], trace: e[4], links: [], w: Object.values(e[3]).reduce((a, b) => a + b, 0) }));
    const A = v === 'v' ? [cx - 1, cy] : [cx, cy - 1], B = [cx, cy], fa = field(...A), fb = field(...B), c = [], X = cx * CHUNK, Y = cy * CHUNK;
    if (fa.land < .02 || fb.land < .02) return [];
    for (const [id, p] of roads(...B)) for (let i = 1; i < p.length; i++) { const [q, r] = [p[i - 1], p[i]], s = v === 'v' ? [q[0] - X, r[0] - X] : [q[1] - Y, r[1] - Y]; if (s[0] < 0 === s[1] < 0) continue; const f = s[0] / (s[0] - s[1]), t = v === 'v' ? q[1] + (r[1] - q[1]) * f - Y : q[0] + (r[0] - q[0]) * f - X; if (t < 0 || t >= CHUNK) continue; const a = p[Math.max(0, i - 4)], b = p[Math.min(p.length - 1, i + 3)]; c.push({ t, dx: b[0] - a[0], dy: b[1] - a[1], w: 5, g: 'bison', key: id + ':' + i, trace: 1 }); }
    // a road that only brushes the line stays on its side
    const skip = new Set(); for (let i = 0; i + 1 < c.length;) { const a = c[i], b = c[i + 1]; if (a.key.split(':')[0] === b.key.split(':')[0] && Math.abs(a.t - b.t) < 1500) { skip.add(a.key).add(b.key); c.splice(i, 2); i = Math.max(0, i - 1); } else i++; }
    // errands across the line, walked on a 40 ft grid over both chunks
    const pa = places(...A).filter(p => !p.minor), pb = places(...B).filter(p => !p.minor), L = []; 
    for (const [g, ka, kb, w] of RULES) for (const [P, Q, sw] of [[pa, pb, 0], [pb, pa, 1]]) for (const a of P) if (a.kind === ka) for (const b of Q) if (b.kind === kb) { const l = Math.hypot(a.x - b.x, a.y - b.y); if (l < 3600) L.push({ a: sw ? b : a, b: sw ? a : b, g, w: w * share(g, fa, fb), v: w * share(g, fa, fb) * Math.exp(-l / 1500) * (.5 + hashTrailsGen(a.x, b.y, a.y)) }); }
    L.sort((p, q) => q.v - p.v); const used = {}, take = []; for (const l of L) { if (take.length >= 4) break; if ((used[l.a.id] || 0) + (used[l.b.id] || 0) > 1) continue; used[l.a.id] = (used[l.a.id] || 0) + 1; used[l.b.id] = (used[l.b.id] || 0) + 1; take.push(l); }
    if (take.length) {
      const n = (N - 1) / 2, nx = v === 'v' ? 2 * n + 1 : n + 1, ny = v === 'v' ? n + 1 : 2 * n + 1, z = new Float32Array(nx * ny), cost = {}, map = [];
      for (let j = 0, i = 0; j < ny; j++) for (let q = 0; q < nx; q++, i++) { const two = v === 'v' ? q >= n : j >= n, F = two ? fb : fa, k = v === 'v' ? 2 * j * N + 2 * (q - (two ? n : 0)) : 2 * (j - (two ? n : 0)) * N + 2 * q; map.push([F, k]); z[i] = F.z[k]; }
      const go = walker(nx, ny, 40, z), flat = new Float32Array(nx * ny), id = (p, s) => { const x = Math.round((p.x - A[0] * CHUNK) / 40), y = Math.round((p.y - A[1] * CHUNK) / 40); return clampTrailsGen(y, 0, ny - 1) * nx + clampTrailsGen(x, 0, nx - 1); };
      for (const l of take) { const C = cost[l.g] ||= Float32Array.from(map, ([F, k]) => F.cost[l.g][k]), r = go(id(l.a), id(l.b), C, flat, GUILDS[l.g].g0); if (!r || r.some(i => C[i] >= 35)) continue;
        for (let k = 1; k < r.length; k++) { const c0 = v === 'v' ? r[k - 1] % nx : r[k - 1] / nx | 0, c1 = v === 'v' ? r[k] % nx : r[k] / nx | 0; if (c0 < n && c1 >= n) { const i = r[k], a = r[Math.max(0, k - 5)], b = r[Math.min(r.length - 1, k + 4)]; c.push({ t: (v === 'v' ? i / nx | 0 : i % nx) * 40, dx: b % nx - a % nx, dy: (b / nx | 0) - (a / nx | 0), w: l.w, g: l.g, l }); break; } } }
    }
    c.sort((a, b) => b.w - a.w); const out = [];
    for (const e of c) { let p = out.find(p => Math.abs(p.t - e.t) < 480);
      if (!p) { if (out.length >= 4) continue; let bi = -1, bs = 1e9; const i0 = Math.round(e.t / H); for (let i = Math.max(4, i0 - 25); i <= Math.min(N - 5, i0 + 25); i++) { const k = v === 'v' ? i * N : i, wv = v === 'v' ? [X, Y + i * H] : [X + i * H, Y], wo = wander(...wv), wt = land.water(wv[0] + wo[0], wv[1] + wo[1]), bad = wt.d < 0 && wt.level - land.height(wv[0] + wo[0], wv[1] + wo[1]) > DEEP, s = fb.cost.bison[k] + Math.abs(i - i0) * .12; if (!bad && fb.cost.bison[k] < 35 && s < bs) { bs = s; bi = i; } } if (bi < 0) continue;
        const l = Math.hypot(e.dx, e.dy) || 1; let dx = e.dx / l, dy = e.dy / l; if (v === 'v' ? Math.abs(dx) < .45 : Math.abs(dy) < .45) { if (v === 'v') { dx = .45 * (dx < 0 ? -1 : 1); dy = Math.sign(dy) * .893; } else { dy = .45 * (dy < 0 ? -1 : 1); dx = Math.sign(dx) * .893; } }
        p = { id: key + ':' + out.length, t: Math.round(bi * H + (hashTrailsGen(cx * 97 + bi, cy, 77) - .5) * 16), dx: +dx.toFixed(3), dy: +dy.toFixed(3), use: {}, trace: 0, links: [], keys: [] }; if (out.some(q => Math.abs(q.t - p.t) < 120)) continue; out.push(p); }
      p.use[e.g] = +((p.use[e.g] || 0) + e.w).toFixed(2); if (e.trace) { p.trace = 1; p.keys.push(e.key); } else p.links.push(e.l); }
    for (const p of out) p.w = Object.values(p.use).reduce((a, b) => a + b, 0);
    out.skip = skip; return out; });
  const share = (g, ...F) => { let p = 0, w = 0; for (const f of F) { p += f.prairie || 0; w += f.wood || 0; } p /= F.length; w /= F.length; return g === 'bison' ? .15 + .85 * p : g === 'elk' ? .5 + .4 * p : g === 'deer' ? .4 + 1.2 * Math.min(.5, w) : .6; };

  // ---- one chunk
  function chunk(cx, cy) {
    const F = field(cx, cy), PL = places(cx, cy); if (F.land < .02) return { paths: [], places: [] };
    const R = rnd(hashTrailsGen(cx, cy, 17 + seed)), main = PL.filter(p => !p.minor), S = share, ok = i => F.cost.bison[i] < 35;
    const sides = [['v', cx, cy, 0], ['v', cx + 1, cy, 1], ['h', cx, cy, 2], ['h', cx, cy + 1, 3]], ports = [], skip = new Set(sides.flatMap(([v, a, b]) => [...portals(v, a, b).skip || []]));
    for (const [v, a, b, s] of sides) for (const p of portals(v, a, b)) { const u = Math.round(p.t / H), i = s === 0 ? u * N : s === 1 ? u * N + N - 1 : s === 2 ? u : (N - 1) * N + u; ports.push({ ...p, s, i, x: s === 0 ? F.x0 : s === 1 ? F.x0 + CHUNK : F.x0 + p.t, y: s < 2 ? F.y0 + p.t : s === 2 ? F.y0 : F.y0 + CHUNK, kind: 'portal', n: 0, inx: s < 2 ? (s ? -1 : 1) : 0, iny: s > 1 ? (s === 3 ? -1 : 1) : 0 }); }
    // where feet spread out: several ends to each watering place and pasture
    const fan = new Float32Array(N * N), disc = (p, r, v) => { const c = Math.ceil(r / H), x = p.i % N, y = p.i / N | 0; for (let j = -c; j <= c; j++) for (let k = -c; k <= c; k++) { const u = x + k, w = y + j; if (u < 0 || w < 0 || u >= N || w >= N) continue; const q = v * (1 - ssTrailsGen(Math.hypot(j, k) * H, r * .35, r)); if (q > fan[w * N + u]) fan[w * N + u] = q; } };
    for (const p of main) { p.ends = [p.i]; const x = p.i % N, y = p.i / N | 0; if (p.kind === 'drink') { p.nsp = 3 + (R() * 4 | 0); disc(p, 260, .8); for (let k = 0; k < 60 && p.ends.length < p.nsp; k++) { const i = clampTrailsGen(y + Math.round((R() - .5) * 26), 1, N - 2) * N + clampTrailsGen(x + Math.round((R() - .5) * 26), 1, N - 2); if (F.d[i] > 0 && F.d[i] < 24 && ok(i) && p.ends.every(e => Math.hypot(e % N - i % N, (e / N | 0) - (i / N | 0)) > 3)) p.ends.push(i); } }
      if (p.kind === 'graze') { p.nsp = 2 + (R() * 5 | 0); disc(p, 420, .9); for (let k = 0; k < 40 && p.ends.length < p.nsp; k++) { const a = R() * 6.283, l = 6 + R() * R() * 34, i = clampTrailsGen(y + Math.round(Math.sin(a) * l), 1, N - 2) * N + clampTrailsGen(x + Math.round(Math.cos(a) * l), 1, N - 2); if (F.d[i] > 25 && F.wet[i] < .8 && p.ends.every(e => Math.hypot(e % N - i % N, (e / N | 0) - (i / N | 0)) > 5)) p.ends.push(i); } }
      if (p.kind === 'wallow') disc(p, 180, .4); p.spurs = p.ends.slice(1); p.ends = [p.i]; }
    const D = [], add = (a, b, g, w, trace) => { if (a.n !== undefined) a.n++; if (b.n !== undefined) b.n++; D.push({ a: a.ends || [a.i], b: b.ends || [b.i], g, w, trace, pa: a, pb: b }); };
    for (const [g, ka, kb, w, near] of RULES) { const sh = S(g, F); if (g === 'bison' && F.prairie < .08) continue; const Q = main.filter(p => p.kind === kb); for (const a of main) if (a.kind === ka) Q.filter(q => q !== a).map(q => [Math.hypot(q.x - a.x, q.y - a.y), q]).sort((p, q) => p[0] - q[0]).slice(0, near).forEach(([l, q], k) => { if (l < 3000 && !(ka === kb && q.x < a.x)) add(a, q, g, w * sh * (k ? .55 : 1) * (.7 + .6 * R())); }); }
    for (const p of ports) for (const l of p.links) { const me = main.find(q => q.id === l.a.id || q.id === l.b.id); if (me) add(me, p, l.g, l.w); }
    // long roads through this chunk
    const tr = (id, i) => ports.find(p => p.keys?.includes(id + ':' + i)), nearT = (x, y) => { let b = null, bd = 1600; for (const p of ports) if (p.trace) { const l = Math.hypot(p.x - x, p.y - y); if (l < bd) { bd = l; b = p; } } return b; };
    for (const [id, p] of roads(cx, cy)) { let cur = null, inside = false, away = 0; const into = q => q[0] >= F.x0 && q[0] < F.x0 + CHUNK && q[1] >= F.y0 && q[1] < F.y0 + CHUNK, node = q => ({ i: clampTrailsGen(Math.round((q[1] - F.y0) / H), 1, N - 2) * N + clampTrailsGen(Math.round((q[0] - F.x0) / H), 1, N - 2), hub: 1 });
      for (let i = 0; i < p.length; i++) { const now = into(p[i]), k = skip.has(id + ':' + i); if (now && !inside && !(k && away)) cur = !i ? node(p[0]) : k ? null : tr(id, i) || nearT(...p[i]); if (now) away = 0;
        if (inside && !now) { if (k) away = 1; else { const e = tr(id, i) || nearT(...p[i]); if (cur && e && cur !== e) add(cur, e, 'bison', 5, 1); cur = null; } } inside = now; }
      if (inside && cur) add(cur, node(p[p.length - 1]), 'bison', 5, 1); }
    // strangers passing through: each crossing heads for the one most nearly straight on
    for (const p of ports) { let b = null, bs = .35; for (const q of ports) if (q.s !== p.s) { const l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 500) continue; const f = p.dx * p.inx + p.dy * p.iny < 0 ? -1 : 1, s = ((q.x - p.x) * p.dx * f + (q.y - p.y) * p.dy * f) / l * (.8 + .4 * hashTrailsGen(p.x, q.y, 3)); if (s > bs) { bs = s; b = q; } } const g = p.use.bison && F.prairie > .2 ? 'bison' : p.use.elk ? 'elk' : 'deer'; if (b && (p.n < 1 || hashTrailsGen(p.x, p.y, 31) < .5)) add(p, b, g, .5 * Math.min(p.w, b.w, 2) + .2); if (!p.n) { const q = main.filter(q => ['graze', 'bed', 'drink'].includes(q.kind)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]; if (q) add(p, q, g, .5); } }
    for (const p of main) for (const e of p.spurs) D.push({ a: [p.i], b: [e], g: p.kind === 'graze' && F.prairie > .2 ? 'bison' : 'deer', w: .16 + .2 * R(), pa: p, pb: { kind: p.kind === 'graze' ? 'graze' : 'bank' }, spur: 1 });
    if (opts.demands) opts.demands({ cx, cy, F, main, ports, add, N, H });     // hook: human errands, see NOTES.md

    solve({ nx: N, ny: N, h: H, z: F.z, cost: F.cost, fan }, D);
    const routes = [], anchors = new Map(); for (const p of ports) anchors.set(p.i, p);
    for (const d of D) for (const r of d.routes) { r.g = d.g; r.trace = d.trace; routes.push(r); for (const [e, p] of [[r[0], d.pa], [r[r.length - 1], d.pb]]) if (!anchors.has(e)) anchors.set(e, p); }
    if (!routes.length) return finish(cx, cy, F, [], PL);
    const net = network(N, N, routes, anchors), T0 = new Uint8Array(N * N); for (const r of routes) if (r.trace) for (const i of r) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) T0[clampTrailsGen(i + a + b * N, 0, N * N - 1)] = 1;
    // chains -> shared points, so smoothing pulls junctions into Y shapes instead of T shapes
    const pos = new Map(), uf = new Map(), find = i => { while (uf.has(i)) i = uf.get(i); return i; }, deg = new Map(); let ch = net.chains;
    const cnt = () => { deg.clear(); for (const c of ch) for (const i of [c[0], c[c.length - 1]]) { const k = find(i); deg.set(k, (deg.get(k) || 0) + 1); } };
    cnt(); ch = ch.filter(c => !(c.length < 5 && [c[0], c[c.length - 1]].some((e, k) => deg.get(e) === 1 && !anchors.has(e)))); cnt();
    for (const c of ch) if (c.length <= 4 && !anchors.has(c[0]) && !anchors.has(c[c.length - 1])) { const a = find(c[0]), b = find(c[c.length - 1]); if (a !== b) uf.set(a, b); c.dead = 1; }
    ch = ch.filter(c => !c.dead && find(c[0]) !== find(c[c.length - 1]) || c.length > 12 && !c.dead);
    for (const c of ch) { c[0] = find(c[0]); c[c.length - 1] = find(c[c.length - 1]); c.use = {}; for (const g in net.use) { const v = c.map(i => net.use[g][i]).sort((a, b) => a - b); c.use[g] = v[c.length < 7 ? v.length - 1 : Math.floor(v.length * .7)]; } c.U = 0; for (const g in c.use) c.U += c.use[g]; c.trace = c.filter(i => T0[i]).length > c.length * .8 && c.use.bison > 3; }
    // two chains between the same two nodes, nearly the same way: keep the busier
    const pair = new Map(); for (const c of ch) { const k = [c[0], c[c.length - 1]].sort().join(), o = pair.get(k); if (o) { const m = c[c.length >> 1], q = o[o.length >> 1]; if (Math.hypot(m % N - q % N, (m / N | 0) - (q / N | 0)) < 4) { const lose = c.U > o.U ? o : c; lose.dead = 1; if (lose === o) pair.set(k, c); continue; } } pair.set(k, c); } ch = ch.filter(c => !c.dead);
    ch = tidy(ch, anchors, hashTrailsGen(cx, cy, 41)); for (let k = 0; k < 3; k++) { cnt(); ch = ch.filter(c => c.length > (c.trace ? 16 : 9) || ![c[0], c[c.length - 1]].some(e => deg.get(e) === 1 && !anchors.has(e))); }
    const nbs = new Map(); for (const c of ch) for (let k = 0; k < c.length; k++) { const i = c[k]; if (!pos.has(i)) pos.set(i, [F.x0 + (i % N) * H, F.y0 + (i / N | 0) * H]); const l = nbs.get(i) || nbs.set(i, []).get(i); if (k) l.push([c[k - 1], c.U + .05]); if (k < c.length - 1) l.push([c[k + 1], c.U + .05]); }
    const pin = new Set(); for (const p of ports) if (pos.has(p.i)) { pos.set(p.i, [p.x, p.y]); pin.add(p.i); } for (const p of main) if (pos.has(p.i) && p.kind !== 'graze') { pos.set(p.i, [p.x, p.y]); pin.add(p.i); }
    const deep = (x, y) => { const k = clampTrailsGen(Math.round((y - F.y0) / H), 0, N - 1) * N + clampTrailsGen(Math.round((x - F.x0) / H), 0, N - 1); return F.cost.bison[k] >= 35; };
    for (let it = 0; it < 14; it++) { const nw = []; for (const [i, l] of nbs) { if (pin.has(i) || l.length < 2) continue; let x = 0, y = 0, w = 0; for (const [j, u] of l) { const q = pos.get(j); x += q[0] * u; y += q[1] * u; w += u; } const p = pos.get(i), k = .55, X = p[0] + (x / w - p[0]) * k, Y = p[1] + (y / w - p[1]) * k; if (!deep(X, Y) || deep(p[0], p[1])) nw.push([i, X, Y]); } for (const [i, x, y] of nw) pos.set(i, [x, y]); }
    // leave through the crossing in the agreed direction
    const pb = new Map(ports.map(p => [p.i, p])); const pts = ch.map(c => { const q = c.map(i => pos.get(i).slice()); for (const [k0, st] of [[0, 1], [c.length - 1, -1]]) { const p = pb.get(c[k0]); if (!p) continue; const f = p.dx * p.inx + p.dy * p.iny < 0 ? -1 : 1; for (let k = 1; k <= 4 && k < c.length - 1; k++) { const v = q[k0 + st * k], w = [0, .85, .6, .35, .15][k], l = Math.hypot(v[0] - p.x, v[1] - p.y); v[0] += (p.x + p.dx * f * l - v[0]) * w; v[1] += (p.y + p.dy * f * l - v[1]) * w; } } return q; });
    cnt(); const paths = []; let id = 0;
    ch.forEach((c, k) => { if (c.U < .12) return; const ln = simplify(pts[k], 1.6), hold = [c[0], c[c.length - 1]].map(i => !pb.has(i) && pin.has(i)), P = ln.map((p, i) => { if (!i && pb.has(c[0]) || i === ln.length - 1 && pb.has(c[c.length - 1])) return p.map(Math.round); const n = ln.length - 1, l = Math.min(hold[0] ? Math.hypot(p[0] - ln[0][0], p[1] - ln[0][1]) : 1e9, hold[1] ? Math.hypot(p[0] - ln[n][0], p[1] - ln[n][1]) : 1e9), q = !i || i === n ? 1e9 : l; return still(p, Math.max(hold[0] && !i || hold[1] && i === n ? 1 : 1 - ssTrailsGen(q, 0, 130), 1 - ssTrailsGen(Math.abs(land.water(p[0], p[1]).d), 25, 90))); }); if (P.length < 2) return;
      const e = c.length >> 1, mid = c[e], g = c.use.human > .4 * c.U ? 'human' : c.use.bison > .25 * c.U ? 'bison' : c.use.elk > .3 * c.U ? 'elk' : c.use.deer > .15 * c.U ? 'deer' : 'small', G = GUILDS[g]; let wet = 0, sand = 0, sl = 0; for (const i of c) { wet += F.wet[i]; sand += F.sand[i]; const v = pos.get(i); sl += F.slope[i]; } wet /= c.length; sand /= c.length; sl /= c.length;
      let wear = clampTrailsGen((.1 + .85 * (1 - Math.exp(-c.U / 2.6))) * (1 + .15 * ssTrailsGen(wet, .5, .8) - .1 * sand), .08, 1); const kind = c.trace ? 'trace' : wear > .62 ? 'main' : wear > .34 ? 'branch' : 'faint'; if (c.trace) wear = clampTrailsGen(wear, .72, .97);
      const soil = (1 + .9 * ssTrailsGen(wet, .45, .8)) * (1 - .45 * sand) * (1 + 1.5 * Math.min(sl, .3)), width = c.trace ? 11 + 13 * hashTrailsGen(mid, cx, cy) * (.5 + .5 * F.prairie) : G.width * (.75 + 1.1 * wear * wear) * (1 + .5 * sand + .5 * ssTrailsGen(wet, .55, .85)), depth = G.depth * (c.trace ? 1.2 : 1) * Math.pow(wear, 1.4) * 1.5 * soil;
      const tag = i => { const a = anchors.get(i); return a?.id || (a?.hub ? 'hub' : 'j' + i); }, end = i => { const a = anchors.get(i); if (a?.kind === 'portal') return clampTrailsGen(.1 + .85 * (1 - Math.exp(-a.w / 2.6)), .1, .95); if (deg.get(i) > 1) return null; if (a?.kind === 'graze' || a?.hub || !a) return .05; if (['wallow', 'lick', 'drink'].includes(a?.kind)) return .6; return null; };
      const us = new Set(); for (const q of GK) if (c.use[q] > .12 * c.U) for (const s of GUILDS[q].users) us.add(s); const e0 = end(c[0]), e1 = end(c[c.length - 1]);
      paths.push({ id: `${cx},${cy},${id++}`, kind, users: [...us], pts: P, width: +width.toFixed(1), depth: +depth.toFixed(2), wear: +wear.toFixed(2), class: { trace: 4, main: 3, branch: 2, faint: 1 }[kind], purpose: purpose(c, anchors), from: tag(c[0]), to: tag(c[c.length - 1]), ...(e0 != null || e1 != null ? { ends: [+(e0 ?? wear).toFixed(2), +(e1 ?? wear).toFixed(2)] } : {}), ...(c.trace ? { ruts: clampTrailsGen(Math.round(width / 5 + hashTrailsGen(mid, cy, 5) * 1.6), 2, 6) } : {}) }); });
    return finish(cx, cy, F, paths, PL);
  }
  // a stored point that ends up at p after the runtime's wander (k = 1), or part of the way there
  const still = ([x, y], k) => { let u = x, v = y; if (k > 0) for (let i = 0; i < 4; i++) { const w = wander(u, v); u = x - w[0] * k; v = y - w[1] * k; } return [Math.round(u), Math.round(v)]; };
  const purpose = (c, A) => { const a = A.get(c[0])?.kind, b = A.get(c[c.length - 1])?.kind; return c.trace ? 'road' : [a, b].includes('drink') ? 'water' : [a, b].includes('graze') ? 'graze' : [a, b].includes('bed') ? 'bed' : [a, b].includes('wallow') ? 'wallow' : 'travel'; };
  function finish(cx, cy, F, paths, PL) {
    const out = [], R = rnd(hashTrailsGen(cx, cy, 23)), nd = p => clampTrailsGen(Math.round((p.y - F.y0) / H), 1, N - 2) * N + clampTrailsGen(Math.round((p.x - F.x0) / H), 1, N - 2); let id = paths.length;
    const down = i => { const x = F.d[i + 1] - F.d[i - 1], y = F.d[i + N] - F.d[i - N], l = Math.hypot(x, y) || 1; return [-x / l, -y / l]; };
    const NOTE = { slide: 'wet mud chute', lick: 'small muddy mineral seep, invented: no lick recorded at Chicago', dam: 'beaver dam', drink: 'trampled bank' };
    for (const p of PL) { const o = { id: p.id, kind: p.kind, x: p.x, y: p.y, r: +p.r.toFixed(1), users: { ford: ['bison', 'elk', 'white_tailed_deer', 'gray_wolf'], drink: ['bison', 'elk', 'white_tailed_deer', 'raccoon'], graze: ['bison', 'elk'], wallow: ['bison'], lick: ['bison', 'elk', 'white_tailed_deer'], bed: F.cover[p.i] > .3 ? ['white_tailed_deer'] : ['elk'], lookout: ['elk', 'gray_wolf', 'white_tailed_deer'], den: ['gray_wolf', 'coyote', 'red_fox'], lek: ['greater_prairie_chicken'], dam: ['beaver'], lodge: ['beaver'], slide: ['river_otter'], roost: ['wild_turkey', 'passenger_pigeon'] }[p.kind] };
      if (p.lift) { o.lift = p.lift; o.note = 'gravel bar wanted'; } if (NOTE[p.kind]) o.note = NOTE[p.kind]; const i = nd(p), [a, b] = down(i), th = Math.atan2(b, a);
      const run = (l, turn, w, dep, wear, users, x = p.x, y = p.y) => { const c = Math.cos(th + turn), s = Math.sin(th + turn), q = []; const n = Math.max(2, Math.round(l / 16)); for (let k = 0; k <= n; k++) { const t = k / n, bend = Math.sin(t * 2.2 + p.x) * l * .09 * t; q.push(still([x - c * l * t - s * bend, y - s * l * t + c * bend], 1)); } if (q.every(v => v[0] > F.x0 && v[0] < F.x0 + CHUNK && v[1] > F.y0 && v[1] < F.y0 + CHUNK)) paths.push({ id: `${cx},${cy},${id++}`, kind: wear > .6 ? 'branch' : 'faint', users, pts: q, width: w, depth: dep, wear, class: 1, purpose: p.kind, from: p.id, to: 'end', ends: [wear, .05] }); };
      if (p.kind === 'slide') { o.h = +th.toFixed(2); run(14 + 16 * R(), (R() - .5) * .5, 1, .25, .85, ['river_otter']); run(40 + 50 * R(), .8 * (R() - .5), .8, .08, .3, ['river_otter']); }
      if (p.kind === 'dam') for (let k = 0; k < 4; k++) run(50 + 90 * R(), (R() - .5) * 2 + (k & 1) * Math.PI, 1.5, .5, .6, ['beaver'], p.x + (R() - .5) * 90, p.y + (R() - .5) * 90);
      if (p.kind === 'drink' && F.wet[p.i] > .7) for (let k = 0; k < 3; k++) run(20 + 35 * R(), (R() - .5) * 1.8, .4, .25, .55, ['muskrat'], p.x + (R() - .5) * 50, p.y + (R() - .5) * 50);
      out.push(o); }
    // rubs and scrapes stand along deer trails in cover
    for (const p of paths) if (p.users.includes('white_tailed_deer') && p.pts.length > 5 && R() < .3) { const k = 2 + (R() * (p.pts.length - 4) | 0), q = p.pts[k], a = p.pts[k - 1], l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, s = R() < .5 ? 4 : -4, o = { x: q[0], y: q[1] }; if (F.cover[nd(o)] < .35) continue; const kk = R() < .6 ? 'rub' : 'scrape'; out.push({ id: `${cx},${cy}${kk}${out.length}`, kind: kk, x: Math.round(q[0] - (q[1] - a[1]) / l * s), y: Math.round(q[1] + (q[0] - a[0]) / l * s), r: kk === 'rub' ? .5 : 1.5, users: ['white_tailed_deer'] }); }
    return { paths, places: out };
  }
  return { chunk, portals, field, places, roads };
}

// drop weak loops that hardly shorten the way (their feet move to the way round), then join chains end to end
function tidy(ch, anchors, h0) {
  const inc = new Map(), link = c => { for (const e of [c[0], c[c.length - 1]]) (inc.get(e) || inc.set(e, new Set()).get(e)).add(c); }, cut = c => { for (const e of [c[0], c[c.length - 1]]) inc.get(e).delete(c); }; ch.forEach(link); const live = new Set(ch);
  const round = (c, max) => { const a = c[0], b = c[c.length - 1], D = new Map([[a, 0]]), via = new Map(), open = [a], done = new Set();
    while (open.length) { let m = 0; for (let i = 1; i < open.length; i++) if (D.get(open[i]) < D.get(open[m])) m = i; const i = open.splice(m, 1)[0]; if (done.has(i)) continue; done.add(i);
      if (i === b) { const r = []; for (let j = b; j !== a;) { const e = via.get(j); r.push(e); j = e[0] === j ? e[e.length - 1] : e[0]; } return r; }
      for (const e of inc.get(i)) { if (e === c) continue; const j = e[0] === i ? e[e.length - 1] : e[0], d = D.get(i) + e.length; if (d < max && !(D.get(j) <= d)) { D.set(j, d); via.set(j, e); open.push(j); } } }
    return null; };
  for (const c of [...ch].sort((p, q) => p.U - q.U)) {
    if (c[0] === c[c.length - 1]) { cut(c); live.delete(c); continue; } if (c.trace) continue;
    const r = round(c, c.length * 1.9 + 8); if (!r || c.length > 14 && r.some(e => e.U < c.U * .8) || hashTrailsGen(c[0], c[1], h0 * 1e6) < .1) continue;
    cut(c); live.delete(c); for (const e of r) { for (const g in c.use) e.use[g] = (e.use[g] || 0) + c.use[g]; e.U += c.U; } }
  for (let go = 1; go;) { go = 0; for (const [i, s] of inc) if (s.size === 2 && !anchors.has(i)) { const [a, b] = s; if (!!a.trace !== !!b.trace || a[0] === a[a.length - 1] || b[0] === b[b.length - 1] || Math.max(a.U, b.U) > 3 * Math.min(a.U, b.U) + .3) continue;
    const p = a[a.length - 1] === i ? a : a.slice().reverse(), q = b[0] === i ? b : b.slice().reverse(), c = [...p, ...q.slice(1)], f = a.length / (a.length + b.length); c.use = {}; for (const g of new Set([...Object.keys(a.use), ...Object.keys(b.use)])) c.use[g] = (a.use[g] || 0) * f + (b.use[g] || 0) * (1 - f);
    c.U = a.U * f + b.U * (1 - f); c.trace = a.trace; cut(a); cut(b); live.delete(a); live.delete(b); link(c); live.add(c); go = 1; } }
  return [...live];
}

function simplify(p, tol) { const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, k = -1; const dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], l2 = dx * dx + dy * dy || 1; for (let i = a + 1; i < b; i++) { const t = clampTrailsGen(((p[i][0] - p[a][0]) * dx + (p[i][1] - p[a][1]) * dy) / l2, 0, 1), d = Math.hypot(p[i][0] - p[a][0] - dx * t, p[i][1] - p[a][1] - dy * t); if (d > m) { m = d; k = i; } } if (m > tol || b - a > 9) { if (k < 0 || m < tol) k = a + b >> 1; keep[k] = 1; st.push([a, k], [k, b]); } } return p.filter((_, i) => keep[i]); }

// ---------- file: contract fields, packed to rows per chunk. unpack() gives back { paths, places } exactly as in CONTRACT.md
const PK = ['faint', 'branch', 'main', 'trace'], PP = ['road', 'water', 'graze', 'bed', 'wallow', 'travel', 'slide', 'dam', 'drink'], QK = ['ford', 'wallow', 'lick', 'bed', 'rub', 'lek', 'den', 'lodge', 'dam', 'slide', 'roost', 'scrape', 'lookout', 'drink', 'graze'];
function pack({ paths, places }, edge) {
  const sets = [], ix = new Map(), us = u => { const k = u.join(); if (!ix.has(k)) { ix.set(k, sets.length); sets.push(u); } return ix.get(k); }, C = {}, slot = {};
  for (const p of places) { const k = p.id.match(/^-?\d+,-?\d+/)[0], [x, y] = k.split(','), c = C[k] ||= [[], []]; slot[p.id] = c[0].length + 1; c[0].push([QK.indexOf(p.kind), p.x - x * CHUNK, p.y - y * CHUNK, p.r, us(p.users || []), ...(p.h != null ? [p.h] : p.lift ? [p.lift] : [])]); }
  const ref = e => slot[e] || (e === 'hub' ? -2 : e === 'end' ? -3 : e[0] === 'j' ? 0 : -1);
  for (const p of paths) { const k = p.id.match(/^-?\d+,-?\d+/)[0], [x, y] = k.split(','), q = []; p.pts.forEach((v, i) => i ? q.push(v[0] - p.pts[i - 1][0], v[1] - p.pts[i - 1][1]) : q.push(v[0] - x * CHUNK, v[1] - y * CHUNK)); const h = v => Math.round(v * 100); (C[k] ||= [[], []])[1].push([PK.indexOf(p.kind) + (p.class === 1 && p.kind === 'branch' ? 8 : 0), us(p.users), Math.round(p.width * 10), h(p.depth), h(p.wear), p.ends ? h(p.ends[0]) : -1, p.ends ? h(p.ends[1]) : -1, p.ruts || 0, PP.indexOf(p.purpose), ref(p.from), ref(p.to), ...q]); }
  return { version: 1, units: 'feet', packed: 'read with unpack() in gen.js or loadTrails() in trails.js', chunk: CHUNK, userSets: sets, chunks: C, edge }; }
function unpack(f) {
  if (!f.packed) return f; const paths = [], places = [], S = f.userSets, NOTE = { slide: 'wet mud chute', lick: 'small muddy mineral seep, invented: no lick recorded at Chicago', dam: 'beaver dam', drink: 'trampled bank' };
  for (const k in f.chunks) { const [x, y] = k.split(',').map(v => v * CHUNK), [P, L] = f.chunks[k], ids = [];
    P.forEach((p, i) => { const kind = QK[p[0]]; ids.push(`${k}${kind}${i}`); places.push({ id: ids[i], kind, x: p[1] + x, y: p[2] + y, r: p[3], users: S[p[4]], ...(p.length > 5 ? kind === 'ford' ? { lift: p[5], note: 'gravel bar wanted' } : { h: p[5] } : {}), ...(NOTE[kind] ? { note: NOTE[kind] } : {}) }); });
    const ref = v => v > 0 ? ids[v - 1] : v === -1 ? 'border' : v === -2 ? 'hub' : v === -3 ? 'end' : 'junction';
    L.forEach((p, i) => { const pts = []; let u = x, v = y; for (let a = 11; a < p.length; a += 2) pts.push([u += p[a], v += p[a + 1]]); const c = p[0] & 7; paths.push({ id: `${k},${i}`, kind: PK[c], users: S[p[1]], pts, width: p[2] / 10, depth: p[3] / 100, wear: p[4] / 100, class: p[0] > 7 ? 1 : c + 1, purpose: PP[p[8]], from: ref(p[9]), to: ref(p[10]), ...(p[5] >= 0 ? { ends: [p[5] / 100, p[6] / 100] } : {}), ...(p[7] ? { ruts: p[7] } : {}) }); }); }
  return { ...f, chunks: undefined, paths, places }; }

/** the whole baked map: chunks cx0..cx1, cy0..cy1 inclusive */
function bake(land, [cx0, cy0, cx1, cy1], opts = {}, tick) {
  const g = createGen(land, { cache: 400, ...opts }), paths = [], places = [], edge = {};
  const rim = (v, a, b) => { const p = g.portals(v, a, b); if (p.length) edge[`${v}${a},${b}`] = p.map(q => [q.t, q.dx, q.dy, q.use, q.trace]); else edge[`${v}${a},${b}`] = []; };
  for (let y = cy0; y <= cy1; y++) { for (let x = cx0; x <= cx1; x++) { const c = g.chunk(x, y); paths.push(...c.paths); places.push(...c.places); if (x === cx0) rim('v', x, y); if (x === cx1) rim('v', x + 1, y); if (y === cy0) rim('h', x, y); if (y === cy1) rim('h', x, y + 1); } tick?.(y); }
  return { paths, places, edge };
}

/* ============ Animal trails ================================================================================================= */
// Runtime for the animal trails: nearest trail, ground carving, routes, endless chunks. See CONTRACT.md and NOTES.md.
const TILE = 1000, CELLTrails = 25, TN = TILE / CELLTrails, REACH = 26;     // distances are exact up to REACH ft past a trail's edge
const clampTrails = (v, a, b) => v < a ? a : v > b ? b : v;

/** stored control points -> the walked line, a point every ~7 ft */
function refine(p, own = 1) {
  const P = p.pts, o = [], n = P.length, sd = hashTrailsGen(P[0][0], P[0][1], n) * 999, bend = own * (p.kind === 'trace' ? .4 : 1);
  let L = 0; const S = [0]; for (let i = 1; i < n; i++) S.push(L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  for (let i = 0; i < n - 1; i++) {
    const a = P[i], b = P[i + 1], l = S[i + 1] - S[i] || 1, z = P[i - 1] || [2 * a[0] - b[0], 2 * a[1] - b[1]], c = P[i + 2] || [2 * b[0] - a[0], 2 * b[1] - a[1]];
    const la = Math.hypot(a[0] - z[0], a[1] - z[1]) || 1, lb = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;   // tangents weighted by spacing: no overshoot
    const T = (u, v, w, h0, h1) => ((v - u) / h0 * h1 + (w - v) / h1 * h0) / (h0 + h1);
    const ax = T(z[0], a[0], b[0], la, l) * l, ay = T(z[1], a[1], b[1], la, l) * l, bx = T(a[0], b[0], c[0], l, lb) * l, by = T(a[1], b[1], c[1], l, lb) * l, k = Math.max(1, Math.round(l / 7));
    for (let j = i ? 1 : 0; j <= k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t, h = 2 * t3 - 3 * t2 + 1, e = t3 - 2 * t2 + t, f = 3 * t2 - 2 * t3, g = t3 - t2, x = h * a[0] + e * ax + f * b[0] + g * bx, y = h * a[1] + e * ay + f * b[1] + g * by, s = S[i] + t * l, w = wander(x, y);
      const q = bend * ssTrailsGen(Math.min(s, L - s), 8, 90) * (3.2 * vnoise(s / 41, sd, 81) + 1.1 * vnoise(s / 15, sd, 82)), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, near = p.short ? .3 : 1; o.push([x + w[0] * near + nx * q, y + w[1] * near + ny * q]); }
  }
  return o;
}

async function loadTrails(url, opts) { const f = typeof url === 'string' || url instanceof URL ? await (await fetch(url)).json() : url; return createTrails(f, opts); }

function createTrails(file, { land = null, seed = 0 } = {}) {
  const f = unpack(file || { paths: [], places: [] }), T = { paths: [], places: [], chunkSize: CHUNK }, tiles = new Map(), byTile = new Map(), plTile = new Map(), chunks = new Map(), baked = new Set(); let gen = null, genLand = null, genNo = 0;
  const key = (a, b) => (a + 4096) * 8192 + b + 4096, half = p => p.width * .5;
  if (f.edge) for (const k in f.edge) baked.add(k);
  const R0 = file?.bounds || null;                                                 // [cx0,cy0,cx1,cy1] of the baked map
  const box = p => { if (p.box) return p.box; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p.pts) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } const m = REACH + half(p) + 34; return p.box = [a - m, b - m, c + m, d + m]; };
  const put = (map, b, v) => { for (let y = Math.floor(b[1] / TILE); y <= Math.floor(b[3] / TILE); y++) for (let x = Math.floor(b[0] / TILE); x <= Math.floor(b[2] / TILE); x++) { const k = key(x, y), l = map.get(k); if (l) l.push(v); else map.set(k, [v]); tiles.delete(k); } last = -1; };
  const take = (map, b, v) => { for (let y = Math.floor(b[1] / TILE); y <= Math.floor(b[3] / TILE); y++) for (let x = Math.floor(b[0] / TILE); x <= Math.floor(b[2] / TILE); x++) { const k = key(x, y), l = map.get(k); if (l) l.splice(l.indexOf(v), 1); tiles.delete(k); } last = -1; };
  const pbox = p => [p.x - p.r - 30, p.y - p.r - 30, p.x + p.r + 30, p.y + p.r + 30];
  const addPath = p => { T.paths.push(p); put(byTile, box(p), p); graph = null; }, addPlace = p => { T.places.push(p); put(plTile, pbox(p), p); };
  let last = -1, lt = null, graph = null;

  /** the walked line of a path: [[x,y],...] every ~7 ft */
  T.points = p => { let q = p.fine?.deref ? p.fine.deref() : p.fine; if (!q) { q = refine(p.pts.length < 4 && p.class === 1 ? { ...p, short: 1 } : p); p.fine = typeof WeakRef === 'function' ? new WeakRef(q) : q; } return q; };

  // one 1000 ft tile: segments sorted by path, listed per 25 ft cell
  function build(k, tx, ty) {
    const L = byTile.get(k) || [], seg = [], own = [], X = tx * TILE, Y = ty * TILE, cells = Array.from({ length: TN * TN }, () => null), PL = plTile.get(k) || [];
    L.forEach((p, pi) => { const q = T.points(p), m = REACH + half(p) + (p.kind === 'trace' ? 0 : 2), n = q.length, fd = p.cum || (p.cum = (() => { const c = new Float32Array(n); for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); return c; })());
      for (let i = 1; i < n; i++) { const a = q[i - 1], b = q[i], x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - m - X) / CELLTrails)), x1 = Math.min(TN - 1, Math.floor((Math.max(a[0], b[0]) + m - X) / CELLTrails)), y0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - m - Y) / CELLTrails)), y1 = Math.min(TN - 1, Math.floor((Math.max(a[1], b[1]) + m - Y) / CELLTrails)); if (x0 > x1 || y0 > y1) continue;
        const id = own.length, dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1e-6; own.push(pi); seg.push(a[0], a[1], dx, dy, 1 / l2, fd[i - 1], Math.sqrt(l2), 0);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const cxm = X + (x + .5) * CELLTrails, cym = Y + (y + .5) * CELLTrails, t = clampTrails(((cxm - a[0]) * dx + (cym - a[1]) * dy) / l2, 0, 1), ex = cxm - a[0] - dx * t, ey = cym - a[1] - dy * t; if (ex * ex + ey * ey > (m + CELLTrails * .71) ** 2) continue; const c = y * TN + x; (cells[c] ||= []).push(id); } } });
    const st = new Int32Array(TN * TN + 1); let n = 0; for (let c = 0; c < TN * TN; c++) { st[c] = n; if (cells[c]) n += cells[c].length; } st[TN * TN] = n; const ls = new Int32Array(n); n = 0; for (const c of cells) if (c) for (const s of c) ls[n++] = s;
    const pc = Array(TN * TN).fill(null); for (const p of PL) if (BOWL[p.kind]) { const m = p.r * 1.6 + 4; for (let y = Math.max(0, Math.floor((p.y - m - Y) / CELLTrails)); y <= Math.min(TN - 1, Math.floor((p.y + m - Y) / CELLTrails)); y++) for (let x = Math.max(0, Math.floor((p.x - m - X) / CELLTrails)); x <= Math.min(TN - 1, Math.floor((p.x + m - X) / CELLTrails)); x++) (pc[y * TN + x] ||= []).push(p); }
    return { X, Y, L, st, ls, seg: Float64Array.from(seg), own: Int32Array.from(own), pc };
  }
  const tile = (x, y) => { const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), k = key(tx, ty); if (k === last) return lt; let t = tiles.get(k); if (!t) { t = build(k, tx, ty); tiles.set(k, t); if (tiles.size > 700) tiles.delete(tiles.keys().next().value); } last = k; return lt = t; };

  // trampled hollows at places: [depth ft, share of r that is flat bottom, wear]
  const BOWL = { wallow: [.75, .45, .95], lick: [.9, .5, .9], drink: [.35, .3, .8], bed: [.12, .4, .3], lek: [0, .8, .35], ford: [0, .6, .8], slide: [.2, .3, .9], den: [.5, .3, .8], dam: [0, .5, .3], lodge: [0, 0, 0] };
  const bowl = (p, x, y) => { const dx = x - p.x, dy = y - p.y, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), R = p.r * (1 + .22 * Math.sin(a * 2 + p.x) + .13 * Math.sin(a * 3 + p.y) + .16 * vnoise(x / 6, y / 6, 91)); return r / R; };

  const wearAt = (p, s) => { if (!p.ends) return p.wear; const L = p.cum[p.cum.length - 1], e = Math.min(L * .5, 260); return s < e ? p.ends[0] + (p.wear - p.ends[0]) * ssTrailsGen(s, 0, e) : s > L - e ? p.ends[1] + (p.wear - p.ends[1]) * ssTrailsGen(L - s, 0, e) : p.wear; };
  // several ruts that wander, join and part along a bison road. u: feet left of the middle, s: feet along. -> strength 0..1 of rut at u
  const RUT = 1.9; let berm = 0;
  // the great roads, walked by whole herds every year: their ruts are wider, never quite grow over, and run on for miles
  const great = p => p.big ??= p.kind === 'trace' && p.class >= 4 && p.wear >= .83 ? 1 : 0;
  const ruts = (p, u, s) => { const G = great(p), n = Math.max(3, (p.ruts || 4) - G), w = p.width - RUT, sd = p.sd ??= hashTrailsGen(p.pts[0][0], p.pts[0][1], 7) * 500; let best = 0; berm = 0; const pinch = ssTrailsGen(Math.min(s, p.cum[p.cum.length - 1] - s), 0, 110);
    for (let i = 0; i < n; i++) { const c = pinch * ((i + .5) / n - .5) * w + pinch * w * .55 * vnoise(s / 135, i * 7.3 + sd, 83) + pinch * 1.3 * vnoise(s / 33, i * 3.1 + sd, 84) + ssTrailsGen(pinch, 0, .1) * (.4 * vnoise(s / 6.5, i * 2.3 + sd, 97) + .24 * vnoise(s / 2.7, i * 4.7 + sd, 98)), on = clampTrails((G ? .95 : .62) + (G ? .75 : 1.1) * vnoise(s / 210, i * 5.7 + sd, 85) + (i === n >> 1 ? .5 : 0), G ? .5 : .3, 1); const d = Math.abs(u - c), hw = RUT * (.42 + .22 * on) * (G ? 1.22 : 1) * (1 + .3 * vnoise(s / 9, i * 6.1 + sd, 99)); const v = d < hw * 1.7 ? on * (1 - ssTrailsGen(d, hw * .35, hw * 1.7)) : 0; if (v > best) best = v; if (d > hw * 1.5 && d < hw * 3) berm = Math.max(berm, on * (1 - Math.abs(d / hw - 2.25) / .75)); }
    const e = 1 - ssTrailsGen(Math.abs(u), p.width * .5 + .5, p.width * .5 + 3.5); berm *= e; return best * e; };

  // feet wear unevenly: patches of grass, bare spots, scuffed widenings. s along, k path salt
  const salt = p => p.sd ??= hashTrailsGen(p.pts[0][0], p.pts[0][1], 7) * 500;
  const patch = (p, s) => { const k = salt(p), a = vnoise(s / 37, k, 86) * .6 + vnoise(s / 11, k, 87) * .4; return clampTrails(1 + (great(p) ? .12 : p.wear > .6 ? .22 : .5) * a * 1.5 + (great(p) ? .08 : 0), .1, 1.25); };
  const swell = (p, s) => 1 + .38 * vnoise(s / 29, salt(p), 89);
  // small side steps round tussocks, 2-6 ft long, within the trail's own width
  const step = (p, s, u) => Math.abs(u - (.42 * vnoise(s / 5.5, salt(p), 95) + .3 * vnoise(s / 2.6, salt(p), 96)) * Math.min(1, p.width) * ssTrailsGen(Math.min(s, p.cum[p.cum.length - 1] - s), 0, 6));
  // where trails are busy, animals walk abreast or dodge mud: one side strand, its offset in feet, and its strength
  let so = 0, sw = 0; const strand = (p, s) => { if (p.kind === 'trace' || p.class < 2 || p.wear < .4) return sw = 0; const k = salt(p), n = vnoise(s / 150, k, 92); so = (9 * n + 1.6 * vnoise(s / 26, k, 93)) * ssTrailsGen(Math.min(s, p.cum[p.cum.length - 1] - s), 0, 70); sw = ssTrailsGen(vnoise(s / 330, k, 94) + (p.wear - .55) * .7, -.05, .4) * ssTrailsGen(Math.abs(n), .1, .3); };

  // bare soil at one spot from one path: d2 squared distance to its middle, q its nearest segment, s feet along
  const local = (p, S, q, d2, s, x, y) => { const hw = p.width * .5, d = Math.sqrt(d2), w = wearAt(p, s);
    if (p.kind === 'trace') { if (d > hw + 3.5) return 0; const u = side(S, q, x, y) * d; return w * Math.max(.3 * (1 - ssTrailsGen(d, hw * .5, hw + 3)), ruts(p, u, s) * patch(p, s)); }
    if (d > 13) return 0; const u = side(S, q, x, y) * d, h1 = hw * swell(p, s), pw = w * patch(p, s), e1 = step(p, s, u); let h = e1 < h1 * 1.8 + .5 ? pw * (1 - ssTrailsGen(e1, h1 * .55, h1 * 1.8 + .5)) : 0;
    strand(p, s); if (sw > 0) { const e = Math.abs(u - so), v = e < hw * 1.6 + .4 ? pw * .8 * sw * (1 - ssTrailsGen(e, hw * .4, hw * 1.6 + .4)) : 0; if (v > h) h = v; } return h; };

  /** nearest trail. { d ft from its middle, wear, width, depth, dir (heading, 0=north, clockwise), kind, here (bare soil 0..1 at this very spot, all trails and wallows), path }.
   *  d = Infinity when nothing is within ~26 ft of a trail's edge. Pass an object as third argument to avoid garbage. */
  T.at = (x, y, o) => {
    const t = tile(x, y), c = ((y - t.Y) / CELLTrails | 0) * TN + ((x - t.X) / CELLTrails | 0), a = t.st[c], b = t.st[c + 1], S = t.seg, pl = t.pc[c]; let here = pl ? plWear(pl, x, y) : 0, best = Infinity, bq = -1, bd = 0, bs = 0, bp = null, cur = -1, m = 1e9, q0 = 0, f0 = 0;
    o ||= { d: Infinity, wear: 0, width: 0, depth: 0, dir: 0, kind: '', here: 0, path: null };
    for (let i = a; i <= b; i++) { const j = i < b ? t.ls[i] : -1, own = j < 0 ? -2 : t.own[j];
      if (own !== cur) { if (cur >= 0) { const p = t.L[cur], s = S[q0 + 5] + f0 * S[q0 + 6], v = m < 1600 ? local(p, S, q0, m, s, x, y) : 0, e = Math.sqrt(m) - p.width * .5; if (v > here) here = v; if (e < best) { best = e; bq = q0; bd = m; bs = s; bp = p; } } cur = own; m = 1e9; if (j < 0) break; }
      const q = j * 8, ex = x - S[q], ey = y - S[q + 1], dx = S[q + 2], dy = S[q + 3]; let f = (ex * dx + ey * dy) * S[q + 4]; f = f < 0 ? 0 : f > 1 ? 1 : f; const gx = ex - dx * f, gy = ey - dy * f, d2 = gx * gx + gy * gy; if (d2 < m) { m = d2; q0 = q; f0 = f; } }
    o.here = here; if (!bp) { o.d = Infinity; o.wear = o.width = o.depth = o.dir = 0; o.kind = ''; o.path = null; return o; }
    const w = wearAt(bp, bs), h = Math.atan2(S[bq + 2], S[bq + 3]); o.d = Math.sqrt(bd); o.wear = w; o.width = bp.width; o.depth = bp.depth * (bp.ends ? w / bp.wear : 1); o.kind = bp.kind; o.path = bp; o.dir = h < 0 ? h + 6.283185307 : h; return o;
  };
  const side = (S, q, x, y) => S[q + 2] * (y - S[q + 1]) - S[q + 3] * (x - S[q]) < 0 ? -1 : 1;
  const plWear = (pl, x, y) => { let v = 0; for (const p of pl) { const B = BOWL[p.kind], r = bowl(p, x, y); if (r < 1.5) v = Math.max(v, B[2] * (1 - ssTrailsGen(r, .55, 1.4))); } return v; };

  /** feet to take off the ground here (negative on the low rim beside a rut). Continuous everywhere. */
  T.carve = (x, y) => {
    const t = tile(x, y), c = ((y - t.Y) / CELLTrails | 0) * TN + ((x - t.X) / CELLTrails | 0), a = t.st[c], b = t.st[c + 1], pl = t.pc[c]; if (a === b && !pl) return 0; const S = t.seg; let up = 0, dn = 0, cur = -1, m = 1e9, q0 = 0, f0 = 0, cut = 1, wide = 1;
    if (pl) for (const p of pl) { const B = BOWL[p.kind]; if (p.kind === 'ford' || p.kind === 'drink') { const k = 1 - ssTrailsGen(Math.hypot(x - p.x, y - p.y), p.r * .5, p.r * 1.6); cut = Math.max(cut, 1 + 2 * k); wide = Math.max(wide, 1 + 1.3 * k); } if (B[0]) { const r = bowl(p, x, y); dn = Math.max(dn, B[0] * (1 - ssTrailsGen(r, B[1], 1.05))); if (p.kind === 'wallow' && r > .95 && r < 1.55) up = Math.max(up, .12 * (1 - Math.abs(r - 1.25) / .3)); } }
    const end = () => { if (cur < 0) return; const p = t.L[cur], d = Math.sqrt(m), s = S[q0 + 5] + f0 * S[q0 + 6], w = wearAt(p, s), dep = Math.min(1.25, p.depth * (p.ends ? w / p.wear : 1) * cut * (.8 + .4 * vnoise(s / 23, salt(p), 88)));
      if (p.kind === 'trace') { const hw = p.width * .5; if (d > hw + 4) return; const r = ruts(p, side(S, q0, x, y) * d, s), sh = 1 - ssTrailsGen(d, hw * .6, hw + 4); dn = Math.max(dn, dep * (r * .8 + .2 * sh)); if (r === 0) up = Math.max(up, .1 * dep * berm); }
      else if (d < 14) { const hw = Math.max(dep * 1.2, p.width * .5 * wide * swell(p, s)), r = step(p, s, side(S, q0, x, y) * d) / hw; strand(p, s); if (sw > 0) { const e = Math.abs(side(S, q0, x, y) * d - so) / (hw * 1.2); if (e < 1) dn = Math.max(dn, dep * .65 * sw * (1 - e * e) * (1 - e * e)); } if (r < 1.35) { const e = r / 1.35; dn = Math.max(dn, dep * (1 - e * e) * (1 - e * e)); } else if (r < 2.4) up = Math.max(up, .09 * dep * Math.sin((r - 1.35) / 1.05 * Math.PI)); } };
    for (let i = a; i < b; i++) { const j = t.ls[i], q = j * 8, o = t.own[j]; if (o !== cur) { end(); cur = o; m = 1e9; } const ex = x - S[q], ey = y - S[q + 1], dx = S[q + 2], dy = S[q + 3]; let f = (ex * dx + ey * dy) * S[q + 4]; f = f < 0 ? 0 : f > 1 ? 1 : f; const gx = ex - dx * f, gy = ey - dy * f, d2 = gx * gx + gy * gy; if (d2 < m) { m = d2; q0 = q; f0 = f; } }
    end(); return dn - up * (1 - ssTrailsGen(dn, 0, .05));
  };

  /** paths and places near a spot: { paths:[{path, d, i}], places:[...] }, nearest first */
  T.near = (x, y, r) => { const P = new Set(), Q = new Set(); for (let ty = Math.floor((y - r) / TILE); ty <= Math.floor((y + r) / TILE); ty++) for (let tx = Math.floor((x - r) / TILE); tx <= Math.floor((x + r) / TILE); tx++) { const k = key(tx, ty); byTile.get(k)?.forEach(p => P.add(p)); plTile.get(k)?.forEach(p => Q.add(p)); }
    const paths = []; for (const p of P) { const b = box(p); if (x < b[0] - r || y < b[1] - r || x > b[2] + r || y > b[3] + r) continue; const e = closest(T.points(p), x, y); if (e.d <= r) paths.push({ path: p, d: e.d, i: e.i }); } paths.sort((a, b) => a.d - b.d);
    return { paths, places: [...Q].filter(p => Math.hypot(p.x - x, p.y - y) <= r + p.r).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)) }; };
  const closest = (q, x, y) => { let d = 1e18, i = 0; for (let k = 0; k < q.length; k++) { const e = (q[k][0] - x) ** 2 + (q[k][1] - y) ** 2; if (e < d) { d = e; i = k; } } return { d: Math.sqrt(d), i }; };

  // ---- walking the network
  const ek = p => p[0] * 1048576 + p[1];
  const net = () => { if (graph) return graph; graph = new Map(); const link = (k, e) => (graph.get(k) || graph.set(k, []).get(k)).push(e); for (const p of T.paths) { let l = 0; for (let i = 1; i < p.pts.length; i++) l += Math.hypot(p.pts[i][0] - p.pts[i - 1][0], p.pts[i][1] - p.pts[i - 1][1]); p.len = l; const a = p.pts[0], b = p.pts[p.pts.length - 1]; link(ek(a), { p, to: ek(b), q: b, r: 0 }); link(ek(b), { p, to: ek(a), q: a, r: 1 }); } return graph; };
  const LIKE = { bison: { trace: .55, main: .8, branch: 1, faint: 1.6 }, elk: { trace: .7, main: .7, branch: .9, faint: 1.2 }, human: { trace: .6, main: .65, branch: 1, faint: 1.8 } }, LK = { trace: .9, main: .75, branch: .8, faint: 1 };
  /** a way to walk from [x,y] to [x,y] along the trails: [[x,y],...] ~7 ft apart; short cross-country legs at both ends. */
  T.route = (from, to, species) => {
    const L = LIKE[species] || LK, far = Math.hypot(to[0] - from[0], to[1] - from[1]), snap = p => { for (const r of [120, 500, 1600]) { const n = T.near(p[0], p[1], r).paths; if (n.length) return n.slice(0, 3); } return []; }, A = snap(from), B = snap(to), direct = () => leg(from, to); if (!A.length || !B.length || far < 60) return direct();
    const G = net(), D = new Map(), via = new Map(), H = []; const push = (c, k, q) => { const e = [c + Math.hypot(q[0] - to[0], q[1] - to[1]) * .55, k, c, q]; let i = H.length; H.push(e); while (i) { const j = i - 1 >> 1; if (H[j][0] <= e[0]) break; H[i] = H[j]; i = j; } H[i] = e; }, pop = () => { const r = H[0], e = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return r; };
    const relax = (c, k, q, v) => { if (!(D.get(k) <= c)) { D.set(k, c); via.set(k, v); push(c, k, q); } }; let best = far * 1.7, goal = null; 
    net(); for (const a of A) { const p = a.path, u = L[p.kind], f = a.i / Math.max(1, T.points(p).length - 1), s = p.pts[0], e = p.pts[p.pts.length - 1]; relax(a.d * 1.5 + f * p.len * u, ek(s), s, { a, r: 1 }); relax(a.d * 1.5 + (1 - f) * p.len * u, ek(e), e, { a, r: 0 }); for (const b of B) if (b.path === p) { const c = (a.d + b.d) * 1.5 + Math.abs(a.i - b.i) / T.points(p).length * p.len * u; if (c < best) { best = c; goal = { same: a, b }; } } }
    const at = new Map(); for (const b of B) { const p = b.path, u = L[p.kind], f = b.i / Math.max(1, T.points(p).length - 1); for (const [q, c, r] of [[p.pts[0], f, 0], [p.pts[p.pts.length - 1], 1 - f, 1]]) { const k = ek(q); (at.get(k) || at.set(k, []).get(k)).push([c * p.len * u + b.d * 1.5, b, r]); } }
    let steps = 0; while (H.length && steps++ < 30000) { const [e, k, c] = pop(); if (e >= best) break; if (c > D.get(k)) continue; for (const [x, b, r] of at.get(k) || []) if (c + x < best) { best = c + x; goal = { k, b, r }; } for (const l of G.get(k) || []) relax(c + l.p.len * L[l.p.kind], l.to, l.q, { l, k }); }
    if (!goal) return direct(); const parts = [], cutp = (p, i, j) => { const q = T.points(p); return i <= j ? q.slice(i, j + 1) : q.slice(j, i + 1).reverse(); };
    if (goal.same) parts.push(cutp(goal.same.path, goal.same.i, goal.b.i)); else { const n = T.points(goal.b.path).length - 1; parts.push(cutp(goal.b.path, goal.r ? n : 0, goal.b.i)); for (let k = goal.k; ;) { const v = via.get(k); if (v.l) { const q = T.points(v.l.p); parts.push(v.l.r ? q.slice().reverse() : q); k = v.k; } else { parts.push(cutp(v.a.path, v.a.i, v.r ? 0 : T.points(v.a.path).length - 1)); break; } } parts.reverse(); }
    const mid = parts.flat(); return [...leg(from, mid[0]), ...mid, ...leg(mid[mid.length - 1], to)]; };
  const leg = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 8)), o = []; for (let i = 0; i <= n; i++) { const t = i / n, e = Math.sin(Math.PI * t), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; o.push([x + e * 1.6 * vnoise(x / 60, y / 60, 5) * Math.min(12, l * .06), y + e * 1.6 * vnoise(x / 60, y / 60, 6) * Math.min(12, l * .06)]); } return o; };

  // ---- endless country
  T.inBake = (cx, cy) => !!R0 && cx >= R0[0] && cy >= R0[1] && cx <= R0[2] && cy <= R0[3];
  /** trails of one 4000 ft square (cx = floor(x/4000)). Made on first call, then part of T until T.drop(cx, cy). Slow: run in a worker or while idle. */
  T.chunk = (cx, cy, ld = land) => { const k = cx + ',' + cy; if (chunks.has(k)) return chunks.get(k); let r;
    if (T.inBake(cx, cy)) { const a = cx * CHUNK, b = cy * CHUNK, i = p => p.x >= a && p.x < a + CHUNK && p.y >= b && p.y < b + CHUNK; r = { baked: true, paths: T.paths.filter(p => i({ x: (p.pts[0][0] + p.pts[1][0]) / 2, y: (p.pts[0][1] + p.pts[1][1]) / 2 })), places: T.places.filter(i) }; }
    else { if (!gen || genLand !== ld) { gen = createGen(ld, { seed, edge: f.edge }); genLand = ld; } const cv = ld.carve; ld.carve = null; try { r = gen.chunk(cx, cy); } finally { if (cv !== undefined) ld.carve = cv; else delete ld.carve; } T.add(r); }
    chunks.set(k, r); return r; };
  /** put paths and places made elsewhere (a worker, the human trails) into T */
  T.add = r => { r.paths.forEach(addPath); r.places.forEach(addPlace); return r; };
  T.drop = (cx, cy) => { const k = cx + ',' + cy, r = chunks.get(k); chunks.delete(k); if (!r || r.baked) return; const P = new Set(r.paths), Q = new Set(r.places); for (const p of P) take(byTile, box(p), p); for (const p of Q) take(plTile, pbox(p), p); T.paths = T.paths.filter(p => !P.has(p)); T.places = T.places.filter(p => !Q.has(p)); graph = null; };
  T.add(f); return T;
}

/* ============ Drawing animals far away ====================================================================================== */
// Far animals as flat pictures: two triangles each, any number of them, lit by the page like the real ones. One draw per kind.
// createFlats({ THREE, scene, base, unit }) -> { load(key), has(key), begin(), push(key, item, tint), end(), stats, dispose() }
const POSE = { idle: [0], alert: [0], call: [0], drink: [1], graze: [1, 2], gnaw: [0], walk: [3, 4, 5, 6], trot: [3, 4, 5, 6], run: [3, 4, 5, 6], swim: [0], lie: [7] }, TIME = { graze: 6, walk: 1.27, trot: .7, run: .4 };
async function createFlats({ THREE, scene, base, unit = 3.28084, max = 420 }) {
  const J = await fetch(base + 'flat.json').then(r => r.json()), kinds = new Map(), group = new THREE.Group(), stats = { drawn: 0, calls: 0, kinds: 0 }, busy = new Map(); group.name = 'wildlife:flat'; scene.add(group);
  const quad = new THREE.PlaneGeometry(2, 2), DU = 1 / J.dirs, DV = 1 / (J.poses * 4);
  function material(map) {
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: .42, side: THREE.DoubleSide }); m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aAt, aPose; attribute vec3 aTone; varying vec3 vTone; varying vec2 vN, vCell;   // aAt: middle of the animal, size; aPose: heading, picture row, half width, half height`)
        .replace('#include <uv_vertex>', `
vec4 mid=modelMatrix*vec4(aAt.xyz,1.); vec3 toCam=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]), D=(isOrthographic?toCam:normalize(cameraPosition-mid.xyz));
float side=mod(floor((aPose.x-atan(D.x,-D.z))/${(Math.PI * 2 / J.dirs).toFixed(6)}+.5),${J.dirs}.), high=step(.29,D.y); vCell=vec2(side,aPose.y+high*${J.poses}.);
vec2 cell=clamp(uv,.012,.988); vMapUv=(vec2(vCell.x+cell.x,vCell.y+1.-cell.y))*vec2(${DU},${DV}); vN=vMapUv+vec2(0.,.5); vTone=aTone;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,0.,1.);').replace('#include <begin_vertex>', 'vec3 transformed=aAt.xyz;')
        .replace('#include <project_vertex>', 'vec4 mvPosition=modelViewMatrix*vec4(aAt.xyz,1.); mvPosition.xy+=position.xy*aPose.zw*aAt.w; gl_Position=projectionMatrix*mvPosition;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone; varying vec2 vN;').replace('#include <map_fragment>', `
{ vec4 t=texture2D(map,vMapUv); vec2 px=fwidth(vMapUv)*vec2(${J.dirs * J.cw}.,${J.poses * J.ch * 4}.); t.a*=1.+.35*max(0.,log2(max(px.x,px.y))); diffuseColor.rgb*=pow(t.rgb,vec3(2.2))*vTone; diffuseColor.a=t.a; }`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(texture2D(map,vN).xyz*2.-1.); vec3 nonPerturbedNormal=normal;'); };
    m.customProgramCacheKey = () => 'wildlife-flat'; m.name = 'wildlife:flat'; return m; }
  const api = { stats, group, has: k => kinds.has(k), known: k => J.kinds[k],
    load(key) { if (kinds.has(key) || !J.kinds[key]) return null; if (busy.has(key)) return busy.get(key); const p = fetch(`${base}${key}.webp`).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => { const u = URL.createObjectURL(b); return new THREE.TextureLoader().loadAsync(u).finally(() => URL.revokeObjectURL(u)); }).then(map => {      // by fetch, so the page may keep it in a pack
      map.colorSpace = THREE.NoColorSpace; map.flipY = false; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = 2; const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; for (const n of ['position', 'normal', 'uv']) g.setAttribute(n, quad.attributes[n]);
      const mk = (n, z) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * z), z); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }, k = { ...J.kinds[key], A: mk('aAt', 4), P: mk('aPose', 4), T: mk('aTone', 3), n: 0, map }; g.instanceCount = 0; k.mesh = new THREE.Mesh(g, material(map)); k.mesh.frustumCulled = false; k.mesh.visible = false; k.mesh.name = 'wildlife:flat:' + key; k.mesh.matrixAutoUpdate = false; group.add(k.mesh); kinds.set(key, k); busy.delete(key); }).catch(e => { console.warn('wildlife: no far picture of', key, e); busy.delete(key); delete J.kinds[key]; }); busy.set(key, p); return p; },
    begin(cam) { group.position.set(Math.round(cam.x / 64) * 64, Math.round(cam.y / 64) * 64, Math.round(cam.z / 64) * 64); group.updateMatrixWorld(true); for (const k of kinds.values()) { k.n = 0; k.mesh.matrixWorld.copy(group.matrixWorld); } stats.drawn = 0; },
    /** it: the same items the model view takes; h is the heading, clockwise from north */
    push(key, it, r, g, b) { const k = kinds.get(key); if (!k || k.n >= max) return false; const i = k.n++, q = group.position, s = (it.scale ?? 1) * unit, row = POSE[it.clip] || POSE.idle, T = TIME[it.clip], f = row.length > 1 && T ? row[Math.floor((((it.t || 0) / T % 1) + 1) % 1 * row.length)] : row[0];
      k.A.setXYZW(i, it.x - q.x, it.z + k.cy * s - q.y, -it.y - q.z, s); k.P.setXYZW(i, it.h || 0, f, k.half, k.hh); k.T.setXYZ(i, r, g, b); stats.drawn++; return true; },
    end() { stats.calls = 0; for (const k of kinds.values()) { k.mesh.visible = k.n > 0; k.mesh.geometry.instanceCount = k.n; if (!k.n) continue; stats.calls++; for (const a of [k.A, k.P, k.T]) { a.clearUpdateRanges?.(); a.addUpdateRange ? a.addUpdateRange(0, k.n * a.itemSize) : 0; a.needsUpdate = true; } } stats.kinds = kinds.size; },
    dispose() { scene.remove(group); for (const k of kinds.values()) { k.map.dispose(); k.mesh.material.dispose(); k.mesh.geometry.dispose(); } kinds.clear(); quad.dispose(); } };
  return api;
}

/* ============ Farm cattle =================================================================================================== */
// Cattle on the farms round Chicago, 1833 to 1928: which breed, how many, where they are at this hour, how they move, and the ground they wear.
// createCattle({ land, farms, year, month, seed, max, range, covers }) -> { list, update(dt, me), wear(x, y), carve(x, y), pasture(x, y), setYear(y), herds }
// Farms, fields, gates, barnyards and troughs come from the farm list (city-join/farms/farms.json). Sources and guesses: research/YEARS.md
const { hypot: hypotCattle, sin: sinCattle, cos: cosCattle, atan2: atan2Cattle, min: minCattle, max: maxCattle, floor: floorCattle, abs: absCattle, PI: PICattle, sqrt: sqrtCattle } = Math, TAUCattle = PICattle * 2, FTCattle = 3.28084, clampCattle = (v, a, b) => v < a ? a : v > b ? b : v, ssCattle = (a, b, x) => { const t = clampCattle((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrapCattle = a => atan2Cattle(sinCattle(a), cosCattle(a));
const rngCattle = s => { let q = s >>> 0; return () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, hashCattle = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const SIZE = { red: 1.04, roan: 1.1, holstein: 1.16, jersey: 1, calf_red: .56, calf_holstein: .58 }, WALK = 1.15 * FTCattle * .8, DUR = { graze: 6, idle: 5, alert: 3, lie: 5, drink: 4, call: 3, walk: 1.2667, trot: .7 };
/** share of each breed: [year, red, roan, holstein, jersey] */
const BREED = [[1833, 1, 0, 0, 0], [1845, .85, .15, 0, 0], [1860, .6, .4, 0, 0], [1875, .5, .42, .05, .03], [1890, .27, .28, .33, .12], [1910, .1, .12, .66, .12], [1928, .05, .06, .78, .11]], HERD = [[1833, 2, 4], [1845, 3, 6], [1860, 4, 7], [1880, 5, 9], [1928, 5, 9]];
const at = (T, y) => { let i = 0; while (i < T.length - 2 && y > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], k = clampCattle((y - a[0]) / (b[0] - a[0]), 0, 1); return a.slice(1).map((v, q) => v + (b[q + 1] - v) * k); };
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const segD = (x, y, a, b) => { const u = b[0] - a[0], v = b[1] - a[1], t = clampCattle(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1), 0, 1); return hypotCattle(x - a[0] - u * t, y - a[1] - v * t); }, edgeD = (P, x, y) => { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) d = minCattle(d, segD(x, y, P[j], P[i])); return d; };
const mid = P => { let x = 0, y = 0; for (const p of P) { x += p[0] / P.length; y += p[1] / P.length; } return [x, y]; }, area = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += P[j][0] * P[i][1] - P[i][0] * P[j][1]; return absCattle(s / 2); };
const cross = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
const lives = (o, y) => (o.from ?? 0) <= y && (!o.to || y < o.to);

function createCattle({ land, farms, year = 1851, month = 6, seed = 1833, max: MAX = 60, range = 1500, covers = null }) {
  const list = [], H = new Map(), api = { list, herds: H, year }; let now = 0, scanIn = 0, F = [], first = true;

  /* ---- the farm in this year: which pastures, which way the cattle walk ---- */
  function layout(f) { const R = rngCattle(hashCattle(f.id + seed)), y = api.year, past = f.fields.filter(q => q.kind === 'pasture' && lives(q, y)), others = f.fields.filter(q => !past.includes(q) && lives(q, y)), B = f.buildings.filter(b => lives(b, y)), yard = f.barnyard && (f.barnyard.from ?? 0) <= y ? f.barnyard : null, trough = (Array.isArray(f.water) ? f.water : f.water ? [f.water] : []).find(w => w.kind === 'trough' && lives(w, y));
    const solid = [...past, ...others].map(q => q.poly), boxes = B.map(b => { const c = cosCattle(b.yaw), s = sinCattle(b.yaw), w = b.w / 2 + 2, d = b.d / 2 + 2; return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([i, j]) => [b.x + c * i + s * j, b.y - s * i + c * j]); });
    const blocked = (a, b, skip = []) => { for (const P of [...solid, ...boxes, ...(yard ? [yard.poly] : [])]) { if (skip.includes(P)) continue; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (cross(a, b, P[j], P[i])) return true; if (inside(P, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) return true; } return false; };
    const step = (P, g, k) => { const m = mid(P), d = hypotCattle(g[0] - m[0], g[1] - m[1]) || 1; return [g[0] + (g[0] - m[0]) / d * k, g[1] + (g[1] - m[1]) / d * k]; };      // a few feet outside (or inside) a gate
    const route = (a, b) => { if (!blocked(a, b)) return [a, b]; const N = [a, b]; for (const P of [...solid, ...boxes, ...(yard ? [yard.poly] : [])]) { const m = mid(P); for (const p of P) { const d = hypotCattle(p[0] - m[0], p[1] - m[1]) || 1, q = [p[0] + (p[0] - m[0]) / d * 7, p[1] + (p[1] - m[1]) / d * 7]; if (![...solid, ...boxes].some(Z => inside(Z, q[0], q[1]))) N.push(q); } } const D = N.map(() => 1e9), from = [], done = new Set(); D[0] = 0;
      for (;;) { let u = -1; for (let i = 0; i < N.length; i++) if (!done.has(i) && D[i] < 1e9 && (u < 0 || D[i] < D[u])) u = i; if (u < 0) return null; if (u === 1) break; done.add(u); for (let i = 0; i < N.length; i++) if (!done.has(i)) { const d = D[u] + hypotCattle(N[u][0] - N[i][0], N[u][1] - N[i][1]); if (d < D[i] && !blocked(N[u], N[i])) { D[i] = d; from[i] = u; } } } const o = []; for (let i = 1; i !== undefined; i = from[i]) o.unshift(N[i]); return o; };
    const waysOf = () => past.map(p => { const g = p.gates?.[0]; if (!g || !yard?.gate) return null; const w = route(step(yard.poly, yard.gate, 9), step(p.poly, g, 9)); return w && [step(yard.poly, yard.gate, -10), yard.gate, ...w, g, step(p.poly, g, -14)]; });
    const loose = !past.length || y < 1840 && R() < .6, use = floorCattle(R() * past.length), acres = past[use] ? area(past[use].poly) / 43560 : 3, [h0, h1] = at(HERD, y), n = clampCattle(Math.round(h0 + R() * (h1 - h0)), 2, maxCattle(2, Math.ceil(acres * 11)));
    let W = null; return { get ways() { return W ||= waysOf(); }, f, id: f.id, x: f.x, y: f.y, past, others, yard, trough, use: loose ? -1 : use, n, solid, boxes, age: y - (f.from || y), B }; }

  /* ---- worn ground: lines and round spots in 64 ft squares, so that a question costs next to nothing ---- */
  let grown = false, cells = new Map(), fieldCells = new Map(); const C = 64, put = (M, x0, y0, x1, y1, o) => { for (let i = floorCattle(x0 / C); i <= floorCattle(x1 / C); i++) for (let j = floorCattle(y0 / C); j <= floorCattle(y1 / C); j++) { const k = i * 65536 + j; (M.get(k) || M.set(k, []).get(k)).push(o); } };
  const n2 = (x, y) => { const i = floorCattle(x), j = floorCattle(y), u = x - i, v = y - j, h = (a, b) => { let q = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); q = Math.imul(q ^ q >>> 13, 1274126177); return ((q ^ q >>> 16) >>> 0) / 4294967296; }, f = t => t * t * (3 - 2 * t); return (h(i, j) * (1 - f(u)) + h(i + 1, j) * f(u)) * (1 - f(v)) + (h(i, j + 1) * (1 - f(u)) + h(i + 1, j + 1) * f(u)) * f(v); };
  function ground() { if (grown) return; grown = true; cells = new Map(); fieldCells = new Map(); for (const { L } of F) { const k = clampCattle(.45 + L.age * .14, .45, 1), line = (P, w, s, wob = 2.2) => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], e = w + 5; put(cells, minCattle(a[0], b[0]) - e, minCattle(a[1], b[1]) - e, maxCattle(a[0], b[0]) + e, maxCattle(a[1], b[1]) + e, { a, b, w, s, wob }); } }, spot = (p, r, s) => put(cells, p[0] - r * 1.5, p[1] - r * 1.5, p[0] + r * 1.5, p[1] + r * 1.5, { p, r, s });
      L.ways.forEach((w, i) => { if (!w) return; const u = i === L.use ? 1 : .8; line(w, 1.5, .95 * k * u); if (i === L.use) line(w.map(([x, y], q) => q && q < w.length - 1 ? [x + 5, y - 4] : [x, y]), 1, .7 * k, 3); spot(L.past[i].gates[0], 11, .95 * k * u); });
      if (L.yard) { const P = L.yard.poly, b = P.reduce((a, p) => [minCattle(a[0], p[0]), minCattle(a[1], p[1]), maxCattle(a[2], p[0]), maxCattle(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]); put(cells, b[0] - 14, b[1] - 14, b[2] + 14, b[3] + 14, { P, s: .92 * k }); if (L.yard.gate) spot(L.yard.gate, 12, k); if (L.yard.door) line([L.yard.door, L.yard.gate || mid(P)], 2.5, k); }
      if (L.trough) spot([L.trough.x, L.trough.y], 13, k);
      L.past.forEach((q, i) => { const P = q.poly, m = mid(P), b = P.reduce((a, p) => [minCattle(a[0], p[0]), minCattle(a[1], p[1]), maxCattle(a[2], p[0]), maxCattle(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]); put(fieldCells, ...b, P); if (i === L.use) line([...P, P[0]].map(p => { const d = hypotCattle(p[0] - m[0], p[1] - m[1]) || 1, r = maxCattle(.6, (d - 9) / d); return [m[0] + (p[0] - m[0]) * r, m[1] + (p[1] - m[1]) * r]; }), 1, .5 * k, 5); }); } }
  function mark(x, y, o) { if (o.P) { const d = edgeD(o.P, x, y) * (inside(o.P, x, y) ? 1 : -1) + (n2(x * .11, y * .11) - .5) * 14; return o.s * ssCattle(-5, 7, d) * (.8 + .2 * n2(x * .3, y * .3)); } if (o.p) { const d = hypotCattle(x - o.p[0], y - o.p[1]) * (.75 + .5 * n2(x * .16, y * .16)); return o.s * (1 - ssCattle(o.r * .45, o.r * 1.1, d)); }
    const X = x + (n2(x * .045, y * .045) - .5) * 2 * o.wob, Y = y + (n2(x * .045 + 40, y * .045) - .5) * 2 * o.wob, d = segD(X, Y, o.a, o.b), w = o.w * (.75 + .6 * n2(x * .08, y * .08 + 9)); return d > w + 3 ? 0 : o.s * (1 - ssCattle(w * .5, w + 1.6, d)); }
  api.wear = (x, y) => { ground(); const c = cells.get(floorCattle(x / C) * 65536 + floorCattle(y / C)); if (!c) return 0; let w = 0; for (const o of c) { const v = mark(x, y, o); if (v > w) w = v; } return w; };
  api.carve = (x, y) => { const w = api.wear(x, y); return w > .5 ? (w - .5) * .3 : 0; };
  api.pasture = (x, y) => { ground(); const c = fieldCells.get(floorCattle(x / C) * 65536 + floorCattle(y / C)); if (!c) return 0; for (const P of c) if (inside(P, x, y)) return .7; return 0; };

  /* ---- a herd ---- */
  const zone = L => L.use < 0 ? 'loose' : (P => P)(api.hour > 4.8 && api.hour < 6.4 || api.hour > 16.9 && api.hour < 18.4) && L.yard && L.ways[L.use] ? 'yard' : 'field';
  const spotIn = (h, a, tries = 14) => { const L = h.L; for (let q = 0; q < tries; q++) { let x, y; if (h.zone === 'loose') { const t = a.r() * TAUCattle, d = h.R * sqrtCattle(a.r()); x = h.cx + sinCattle(t) * d; y = h.cy + cosCattle(t) * d; if (L.solid.some(P => inside(P, x, y)) || L.boxes.some(P => inside(P, x, y)) || L.yard && inside(L.yard.poly, x, y)) continue; } else { const P = h.zone === 'yard' ? L.yard.poly : L.past[L.use].poly, m = mid(P), p = P[floorCattle(a.r() * P.length)], p2 = P[floorCattle(a.r() * P.length)], u = a.r(), v = a.r(); x = m[0] + (p[0] - m[0]) * u * .85 + (p2[0] - m[0]) * v * .6; y = m[1] + (p[1] - m[1]) * u * .85 + (p2[1] - m[1]) * v * .6; if (!inside(P, x, y) || edgeD(P, x, y) < (h.zone === 'yard' ? 5 : 7)) continue; }
      if (land.water(x, y).d < 6 || h.m.some(o => o !== a && hypotCattle((o.go ? o.gx : o.x) - x, (o.go ? o.gy : o.y) - y) < 8.5)) continue; if (land.trunks && [...land.trunks(x, y, 4)].length) continue; return [x, y]; } return null; };
  function born(L) { const r = rngCattle(hashCattle(L.id + ':' + seed)), h = { L, m: [], r, zone: '', R: 46 + L.n * 5 }; h.zone = zone(L);
    if (h.zone === 'loose') { for (let q = 0; q < 30; q++) { const t = r() * TAUCattle, d = 230 + r() * 260; h.cx = L.x + sinCattle(t) * d; h.cy = L.y + cosCattle(t) * d; if (land.water(h.cx, h.cy).d > 60 && !(land.canopy && land.canopy(h.cx, h.cy) > .6)) break; } }
    const mix = at(BREED, api.year), pickB = () => { let u = r() * mix.reduce((a, b) => a + b, 0); for (let i = 0; i < 4; i++) if ((u -= mix[i]) <= 0) return ['red', 'roan', 'holstein', 'jersey'][i]; return 'red'; }, main = pickB();      // most of a farm's cows are of one kind
    const calves = month >= 3 && month <= 10 ? Math.round(L.n * (api.year < 1880 ? .4 : .15) * r()) : 0; for (let i = 0; i < L.n + calves; i++) { const calf = i >= L.n, v = calf ? /holstein/.test(main) ? 'calf_holstein' : 'calf_red' : r() < .72 ? main : pickB(), b = v === 'red' ? .72 + r() * .55 : v === 'holstein' ? .92 + r() * .14 : .88 + r() * .24, warm = v === 'red' || v === 'calf_red' ? (r() - .4) * .3 : (r() - .5) * .06;
      const a = { sp: 'cow', variant: v, id: `cow:${L.id}:${i}`, farm: L.id, scale: SIZE[v] * (.95 + r() * .1), r: rngCattle(hashCattle(L.id + i)), tone: [b * (1 + warm * .4), b, b * (1 - warm * .6)], x: L.x, y: L.y, z: 0, h: r() * TAUCattle, clip: 'graze', t: r() * 6, v: 0, until: 0, go: false, look: 0, mom: calf ? h.m[i - L.n] : null };
      const p = calf && a.mom ? [a.mom.x + 6 * sinCattle(r() * TAUCattle), a.mom.y + 6 * cosCattle(r() * TAUCattle)] : spotIn(h, a, 60); if (!p) continue; [a.x, a.y] = p; a.z = land.height(a.x, a.y); a.pose = 'graze'; choose(h, a); a.clip = a.pose; a.until = now + r() * 25; h.m.push(a); } return h; }
  function choose(h, a) { const night = api.hour < 5 || api.hour > 20.5, noon = api.hour > 11 && api.hour < 15, lie = h.zone === 'yard' ? .05 : night ? .8 : noon ? .45 : .14, u = a.r(); a.pose = u < lie ? 'lie' : u < lie + (h.zone === 'yard' ? .75 : .16) ? 'idle' : u < lie + .19 ? 'alert' : h.zone === 'yard' ? 'idle' : 'graze'; a.until = now + (a.pose === 'lie' ? 200 + a.r() * 500 : a.pose === 'graze' ? 10 + a.r() * 28 : a.pose === 'alert' ? 4 + a.r() * 6 : 14 + a.r() * 45); }
  function set(a, clip, fade = .6) { if (a.clip === clip) return; a.blendClip = a.clip; a.blendT = a.t; a.blend = 1; a.fade = 1 / fade; a.clip = clip; a.t = clip === 'walk' ? 0 : a.r() * DUR[clip]; }
  function go(a, x, y, v = WALK) { a.go = true; a.gx = x; a.gy = y; a.want = v; if (a.clip === 'lie') { a.wait = now + 1.9; set(a, 'idle', 1.8); } }
  function live(h, dt, me) { const z = zone(h.L); if (z !== h.zone && h.zone !== 'loose' && z !== 'loose') { const w = h.L.ways[h.L.use]; h.zone = z; const P = z === 'yard' ? [...w].reverse() : w; h.m.forEach((a, i) => { a.path = P.map(p => [p[0] + (a.r() - .5) * 2, p[1] + (a.r() - .5) * 2]); a.wait = now + i * 3.5; a.until = 1e9; }); }
    for (const a of h.m) { if (a.blend > 0) { a.blend = maxCattle(0, a.blend - dt * a.fade); a.blendT += dt; if (!a.blend) a.blendClip = null; }
      const px = a.x - me.x, py = a.y - me.y, d = hypotCattle(px, py), sp = hypotCattle(me.vx || 0, me.vy || 0), shy = me.up > 40 ? 0 : sp > 22 ? 50 : 11; if (d < shy && !a.path && !(a.flee > now)) { for (const k of [0, .7, -.7, 1.5, -1.5]) { const A = atan2Cattle(px, py) + k, x = a.x + sinCattle(A) * 22, y = a.y + cosCattle(A) * 22; if (ok(h, x, y)) { go(a, x, y, sp > 22 ? WALK * 2.4 : WALK * 1.3); a.flee = now + 4; break; } } }
      const near = d < 75 && me.up < 40, want = near && (a.clip === 'idle' || a.clip === 'alert' || a.clip === 'lie') ? clampCattle(wrapCattle(atan2Cattle(-px, -py) - a.h), -1.1, 1.1) * (absCattle(wrapCattle(atan2Cattle(-px, -py) - a.h)) < 2 ? 1 : 0) : 0; a.look += clampCattle(want - a.look, -dt * .8, dt * .8); if (near && a.clip === 'graze' && a.r() < dt * .05) { a.pose = 'alert'; a.until = now + 5 + a.r() * 6; }
      if (a.path && !a.go && now > (a.wait || 0)) { const p = a.path.shift(); if (p) go(a, p[0], p[1]); else { a.path = null; a.until = 0; } if (a.path && !a.path.length) { const s = spotIn(h, a); if (s) a.path.push(s); a.path.length || (a.path = null, a.until = 0); } }
      if (!a.go && now > a.until) { if (a.pose === 'graze' && a.r() < .8 || a.pose === 'idle' && a.r() < .4) { let p = null; if (a.mom && hypotCattle(a.mom.x - a.x, a.mom.y - a.y) > 22) { const t = a.r() * TAUCattle; p = [a.mom.x + sinCattle(t) * 7, a.mom.y + cosCattle(t) * 7]; if (!ok(h, ...p)) p = null; } for (let q = 0; !p && q < 7; q++) { const t = a.h + (a.r() - .5) * (1 + q * .8), l = 3 + a.r() * 9, x = a.x + sinCattle(t) * l, y = a.y + cosCattle(t) * l; if (ok(h, x, y) && !h.m.some(o => o !== a && hypotCattle(o.x - x, o.y - y) < 7.5)) p = [x, y]; } if (p) go(a, p[0], p[1], WALK * .55); else if (a.r() < .5) { const s = spotIn(h, a); if (s) go(a, s[0], s[1]); } a.until = now + 8 + a.r() * 25; if (a.pose !== 'graze') choose(h, a); } else choose(h, a); if (!a.go && a.pose === 'idle' && a.r() < .02) { a.pose = 'call'; a.until = now + 3; } }
      if (a.go && now > (a.wait || 0)) { const x = a.gx - a.x, y = a.gy - a.y, l = hypotCattle(x, y), H1 = atan2Cattle(x, y), e = wrapCattle(H1 - a.h), slow = absCattle(e) > 1 ? .25 : 1; a.v += clampCattle(a.want * slow * minCattle(1, l / 3 + .25) - a.v, -4 * dt, 2.5 * dt); a.h = wrapCattle(a.h + clampCattle(e, -dt * (.35 + a.v * .28), dt * (.35 + a.v * .28))); let vx = sinCattle(a.h) * a.v * dt, vy = cosCattle(a.h) * a.v * dt; for (const o of h.m) if (o !== a) { const q = hypotCattle(o.x - a.x, o.y - a.y); if (q < 5.5 && (o.x - a.x) * vx + (o.y - a.y) * vy > 0) { vx *= .1; vy *= .1; a.stuck = (a.stuck || 0) + dt; } } a.x += vx; a.y += vy; const c = a.v > WALK * 1.8 ? 'trot' : 'walk'; if (a.v > .25) set(a, c, .4); a.t += dt * a.v / FTCattle / ((c === 'trot' ? 3.03 : 1.15) * a.scale); if (l < 1.2 + a.v * .3 || (a.stuck || 0) > 3) { a.go = false; a.stuck = 0; if (!a.path) { a.v = 0; set(a, a.pose === 'lie' ? 'idle' : a.pose, .7); } } }
      else { a.v = 0; a.t += dt; if (!a.go && a.clip !== a.pose) set(a, a.pose, a.pose === 'lie' || a.clip === 'lie' ? 1.9 : .8); }
      const z0 = land.height(a.x, a.y); if (a.v > 0 || !a.seen) { a.seen = 1; const q = 3.5 * a.scale; a.pitch = atan2Cattle(land.height(a.x + sinCattle(a.h) * q, a.y + cosCattle(a.h) * q) - land.height(a.x - sinCattle(a.h) * q, a.y - cosCattle(a.h) * q), 2 * q); } a.z = z0; } }
  const ok = (h, x, y) => { const L = h.L; if (land.water(x, y).d < 5) return false; if (h.zone === 'loose') return hypotCattle(x - h.cx, y - h.cy) < h.R * 1.6 && !L.solid.some(P => inside(P, x, y)) && !L.boxes.some(P => inside(P, x, y)); const P = h.zone === 'yard' ? L.yard.poly : L.past[L.use].poly; return inside(P, x, y) && edgeD(P, x, y) > 6 && !L.boxes.some(Q => inside(Q, x, y)); };

  api.hour = 9;
  api.setYear = y => { api.year = y; list.length = 0; H.clear(); first = true; scanIn = 0; F = (y >= 1833 && y <= 1932 ? farms : []).filter(f => lives(f, y) && !(covers && covers(f.x, f.y))).map(f => Object.assign(Object.create({ get L() { return this._ ||= layout(f); } }), { x: f.x, y: f.y, id: f.id })); grown = false; };
  api.farms = () => F.map(q => q.L);
  api.update = (dt, me) => { now += dt; api.hour = me.hour ?? api.hour; if ((scanIn -= dt) <= 0 || first) { scanIn = 1; first = false; const near = F.map(q => [hypotCattle(q.x - me.x, q.y - me.y), q]).filter(q => q[0] < range).sort((a, b) => a[0] - b[0]).map(q => [q[0], q[1].L]); let n = 0; const keep = new Set(); for (const [, L] of near) { if (n + L.n > MAX) break; n += L.n; keep.add(L.id); if (!H.has(L.id)) H.set(L.id, born(L)); } for (const [k, h] of H) if (!keep.has(k) && hypotCattle(h.L.x - me.x, h.L.y - me.y) > range * 1.15) H.delete(k); list.length = 0; for (const h of H.values()) list.push(...h.m); }
    for (const h of H.values()) { const far = hypotCattle(h.L.x - me.x, h.L.y - me.y) > 500; h.acc = (h.acc || 0) + dt; if (far && h.acc < .25) continue; live(h, minCattle(h.acc, .3), me); h.acc = 0; } };
  api.setYear(year); return api;
}

/* ============ Drawing animals close up ====================================================================================== */
// Draws the wildlife: instanced skinning from a bone-matrix texture, shell fur up close, LOD by screen size, shadows.
// See NOTES.md for the API. three.js r185, WebGL2 (WebGLRenderer). ES module; THREE is handed in, only the glTF loader is imported.
const comp = (a, i, k) => k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i);   // interleaved attributes have no getComponent before r163
const FTFauna = 3.28084, FPS = 30, STRIDE = 64 * 3 /* texels per pose: 64 bones x 3 rows */, INST_W = 12, MAXSHELL = 24;

// ------------------------------------------------------------------ GLSL
const VERT_PARS = /* glsl */`
attribute vec4 aJ, aW, aFur, aTint; attribute vec3 aComb; attribute vec4 aI;   // aI: slot, shell height 0..1, fade, fur scale
#ifdef FAUNA_ANT
attribute float aAnt;
#endif
uniform highp sampler2D uPose, uInst; uniform float uFurMax, uShrink, uSink, uBody; uniform vec4 uAntBase; uniform vec2 uLie;
varying vec3 vRoot, vCombV, vRestView, vRestN, vRestC; varying vec4 vFurA, vTintA, vVar; varying vec4 vShell; varying vec3 vMisc; varying vec2 vHA; varying float vSunZ;
mat4 fPose(int b, int s){ vec4 a=texelFetch(uPose,ivec2(b*3,s),0),c=texelFetch(uPose,ivec2(b*3+1,s),0),d=texelFetch(uPose,ivec2(b*3+2,s),0);
  return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.); }
vec3 fPos, fNor;
void faunaVertex(vec3 pos, vec3 nor){
  int s=int(aI.x+.5); vec4 r0=texelFetch(uInst,ivec2(0,s),0), r1=texelFetch(uInst,ivec2(1,s),0), r2=texelFetch(uInst,ivec2(2,s),0), par=texelFetch(uInst,ivec2(3,s),0);
  vVar=texelFetch(uInst,ivec2(7,s),0);
  float h=aI.y, ant=0.;
  #ifdef FAUNA_ANT
  ant=aAnt; if(ant>.5){ vec3 b=vec3(uAntBase.x*sign(pos.x),uAntBase.yz); pos=mix(b,pos,par.y); }
  #endif
  vec3 c=aComb-nor*dot(aComb,nor); float cl=length(c); c=cl>1e-4?c/cl:vec3(0.);
  float L=aFur.r*uFurMax*aI.w, wade=smoothstep(.01,.12,par.x)*(1.-smoothstep(par.x*1.02-.03,par.x*1.02+.09,pos.y*uAntBase.w)); L*=1.-.55*wade; if(ant>.5) L=0.;
  float wool=aFur.g*aFur.g*(1.-smoothstep(.09,.17,L)); float H=L*uLie.x*(1.+.45*wool), A=L*uLie.y*(1.-.6*wool);
  vec3 off=nor*(H*h-uShrink*(1.-ant)-uSink*step(h,0.)*min(H*.5,.006))+c*(A*pow(h,1.35));
  mat4 m=fPose(int(aJ.x+.5),s)*aW.x; if(aW.y>0.)m+=fPose(int(aJ.y+.5),s)*aW.y; if(aW.z>0.)m+=fPose(int(aJ.z+.5),s)*aW.z; if(aW.w>0.)m+=fPose(int(aJ.w+.5),s)*aW.w;
  vec4 p=m*vec4(pos+off,1.); vec3 n=mat3(m)*nor, t=mat3(m)*(nor*(uLie.x+.05)+c*uLie.y*(.35+.65*h));
  p.w=1.; fPos=vec3(dot(r0,p),dot(r1,p),dot(r2,p)); mat3 R=transpose(mat3(r0.xyz,r1.xyz,r2.xyz)); fNor=normalize(R*n); vec3 T=R*t;
  vRoot=pos; vCombV=(modelViewMatrix*vec4(T,0.)).xyz; vFurA=aFur; vTintA=aTint; vShell=vec4(h,aI.z,aI.w,L); vMisc=vec3(wade,ant,par.y); vHA=vec2(H,A);
  #ifdef FAUNA_NEAR
  vec3 camO=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-fPos; vRestView=(camO*R)*mat3(m); vRestN=nor; vRestC=c;
  #endif
  if(ant>.5&&(h>0.||par.y<.02)) fPos=vec3(0./0.);
}`;
const FRAG_PARS = /* glsl */`
uniform highp sampler3D uHair, uClump; uniform vec4 uFreq; uniform vec2 uLie; uniform vec4 uLook;   // uFreq: fine, coarse, clump, step; uLook: gloss, back, root occlusion
varying vec3 vRoot, vCombV, vRestView, vRestN, vRestC; varying vec4 vFurA, vTintA, vVar; varying vec4 vShell; varying vec3 vMisc; varying vec2 vHA; varying float vSunZ;
float gH, gId, gWet, gOcc, gRim, gSk; vec3 gT;
vec2 hairAt(vec3 p){ vec2 a=texture(uHair,p*uFreq.x).rg,b=texture(uHair,p*uFreq.y+.37).rg; float k=smoothstep(.15,.85,vFurA.g); return mix(a,b,k); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;
// replaces map_fragment
const FRAG_COL = /* glsl */`
float fh=vShell.x; gWet=vFurA.b; gId=.5; gH=1.; gSk=0.;
{ float f=vShell.y; if(f<1.){ float d=ign(gl_FragCoord.xy); if(f>=0.){ if(d>=f) discard; } else if(d<-f) discard; } }
float hairA=1., clump=.5; vec3 toC=vec3(0.); float cr=0., G=vFurA.g;
#if FAUNA_FUR
  float furry=smoothstep(.0006,.0022,vShell.w)*(1.-gWet);
  { vec4 c=texture(uClump,vRoot*uFreq.z); toC=(c.xyz-.502)*2.; cr=clamp(length(toC)*1.25,0.,1.); clump=c.a; toC/=16.*uFreq.z; }
  if(fh>0.){
    #ifdef DOUBLE_SIDED
    if(!gl_FrontFacing) discard;
    #endif
    if(furry<.02) discard;
    float cut=.72+cr*cr*(.12+.75*G)-(clump-.5)*(.1+.35*G), kk=(.12+.55*G);   // tufts: hairs lean together toward the tip, long in the middle
    vec3 spin=cross(vRestN,toC)*G*1.5;
    #define PULL(h) (toC*(kk*(h)/(1.-kk*(h)))+spin*(h))
    vec2 t=hairAt(vRoot-PULL(fh)); float hh=fh*cut, a=(t.r-hh)/(.05+.2*min(fwidth(t.r),.35))+.5;
    #ifdef FAUNA_NEAR
    if(a<.5){ // look into the gap below this shell, so rows of dots become strands at the outline
      vec3 V=normalize(vRestView); float vn=max(dot(V,vRestN),.12), dh=uFreq.w*vShell.z, H=vHA.x, A=vHA.y;
      for(int i=1;i<=3;i++){ float k=dh*float(i)*.3, h2=fh-k; if(h2<=0.) break;
        vec3 q=vRoot-V*(k*H/vn)+vRestN*(k*H)+vRestC*(A*(pow(fh,1.35)-pow(h2,1.35)));
        vec2 t2=hairAt(q-PULL(h2)); float a2=(t2.r-h2*cut)/.08+.5; if(a2>a){ a=a2; t=t2; hh=h2*cut; if(a>.6) break; } }
    }
    #endif
    a*=furry;
    #ifdef FAUNA_MSAA
    float ew=max(fwidth(a),.1); a=clamp((a-.45)/ew+.5,0.,1.); if(a<.06) discard; hairA=a;
    #else
    if(a<.12+.76*ign(gl_FragCoord.xy+fh*211.)) discard;
    #endif
    gId=t.g; gH=clamp(hh/cut,0.,1.);
  } else { vec2 t=hairAt(vRoot); gId=t.g;
    #ifdef FAUNA_FINE
    gH=mix(1.,.3,furry*vShell.z); }
    #else
    gH=mix(1.,.2,furry*vShell.z); }
    #endif
  gOcc=mix(uLook.z,1.24,smoothstep(0.,.75,gH)); gOcc*=1.-.62*cr*cr*smoothstep(.2,.9,G); gOcc=mix(1.,gOcc,furry*vShell.z);
#else
  gOcc=1.; float furry=0.;
#endif
#ifdef USE_MAP
  vec4 tx=texture2D(map,vMapUv); diffuseColor.rgb*=mix(tx.rgb,vTintA.rgb,vTintA.a);
  #ifdef USE_ALPHATEST
  diffuseColor.a=mix(tx.a,1.,vTintA.a);
  #endif
#else
  diffuseColor.rgb*=vTintA.rgb;
#endif
if(gWet<.5){ diffuseColor.rgb*=vVar.rgb;
  #if FAUNA_FUR
  diffuseColor.rgb*=1.+(gId-.5)*.32*furry*vShell.z+(clump-.5)*(.12+.16*G);
  #endif
}
if(vMisc.y>.5&&vMisc.z<.97){ diffuseColor.rgb=mix(vec3(.115,.075,.05),diffuseColor.rgb,smoothstep(.9,.97,vMisc.z)); gWet=0.; }   // antlers in velvet
{ float dark=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb*=mix(1.,mix(.3,.45,dark),vMisc.x); }
gRim=pow(clamp(gH,0.,1.),1.5);
#ifdef FAUNA_MSAA
diffuseColor.a=hairA;
#endif
`;
const FRAG_ROUGH = /* glsl */`
float roughnessFactor=mix(.92,.3,gWet); roughnessFactor=mix(roughnessFactor,.45,vMisc.x*.8);`;
const FRAG_NORMAL = /* glsl */`
{ vec3 T=vCombV+(gId-.5)*.5*length(vCombV)*normalize(cross(normal,vCombV)+1e-5); gT=normalize(T-normal*0.); }`;
const FRAG_LIGHT = /* glsl */`
#undef RE_Direct
#define RE_Direct RE_Direct_Fur
void RE_Direct_Fur(const in IncidentLight L,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 cN,const in PhysicalMaterial m,inout ReflectedLight r){
  float nl=dot(N,L.direction), skin=1.-gWet, wrap=.22*skin; float d=clamp((nl+wrap)/(1.+wrap),0.,1.); d=mix(d,d*d*(1.6-.6*d),skin*.35);
  float tl=dot(gT,L.direction), sinTL=sqrt(max(0.,1.-tl*tl)); float hair=mix(1.,.35+.75*sinTL,skin*.55);
  float occ=mix(1.,gOcc,1.); vec3 E=L.color*occ;
  r.directDiffuse+=E*d*hair*BRDF_Lambert(m.diffuseContribution);
  // two shifted highlights along the hair (after Kajiya-Kay / Marschner): a pale one off the surface, a coat-coloured one through it
  vec3 H=normalize(L.direction+V); float th1=dot(normalize(gT+N*.12),H), th2=dot(normalize(gT-N*.18),H);
  float s1=pow(max(0.,1.-th1*th1),45.), s2=pow(max(0.,1.-th2*th2),9.); float lit=smoothstep(-.15,.45,nl);
  float dampS=1.+vMisc.x*1.2; r.directSpecular+=E*lit*skin*uLook.x*dampS*(s1*(.0015+.05*m.diffuseContribution)+s2*.10*m.diffuseContribution)*(.55+.9*gId);
  if(gWet>.01) r.directSpecular+=gWet*clamp(nl,0.,1.)*L.color*BRDF_GGX(L.direction,V,N,m);
}
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse RE_IndirectDiffuse_Fur
void RE_IndirectDiffuse_Fur(const in vec3 irr,const in vec3 P,const in vec3 N,const in vec3 V,const in vec3 cN,const in PhysicalMaterial m,inout ReflectedLight r){
  r.indirectDiffuse+=irr*min(gOcc,1.12)*BRDF_Lambert(m.diffuseContribution);
  if(gWet>.01||vMisc.x>.01){ vec3 R=reflect(-V,N); float f=.035+.6*pow(1.-clamp(dot(N,V),0.,1.),5.); r.indirectSpecular+=(gWet+.25*vMisc.x)*f*irr*RECIPROCAL_PI*mix(.35,1.7,smoothstep(-.1,.35,(vec4(R,0.)*viewMatrix).y)); }
}`;
// light coming through the hair at the outline when the sun is behind the animal. Its own shadow must not kill it, so the shadow is read one body-width nearer to the sun.
const FRAG_RIM = /* glsl */`
#if NUM_DIR_LIGHTS > 0 && FAUNA_FUR
{ vec3 sd=directionalLights[0].direction; float g=1.-clamp(dot(geometryNormal,geometryViewDir),0.,1.), b=clamp(dot(-geometryViewDir,sd)*.75+.35,0.,1.), k=g*g*g*b*b*smoothstep(-.6,.1,dot(geometryNormal,sd))*(1.-gWet)*uLook.y*furry*vShell.z*mix(.25,1.,gRim);
  if(k>.004){ float sh=1.;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vec4 sc=vDirectionalShadowCoord[0]; sc.z-=vSunZ*sc.w; DirectionalLightShadow dls=directionalLightShadows[0]; sh=receiveShadow?getShadow(directionalShadowMap[0],dls.shadowMapSize,dls.shadowIntensity,dls.shadowBias,dls.shadowRadius,sc):1.;
    #endif
    reflectedLight.directDiffuse+=directionalLights[0].color*sh*k*(material.diffuseContribution*1.1+.012); } }
#endif`;
const POSE_FRAG = /* glsl */`
precision highp float; precision highp int; uniform highp sampler2D uClips, uInst; out vec4 o;
vec4 at(vec4 c,int x){ float f=clamp(c.z,0.,c.w), i=floor(f); int j=int(i), k=min(j+1,int(c.w)); ivec2 p=ivec2(int(c.x)+x,int(c.y)); return mix(texelFetch(uClips,p+ivec2(0,j),0),texelFetch(uClips,p+ivec2(0,k),0),f-i); }
void main(){ int s=int(gl_FragCoord.y), x=int(gl_FragCoord.x); vec4 a=texelFetch(uInst,ivec2(4,s),0), b=texelFetch(uInst,ivec2(5,s),0); vec4 g=texelFetch(uInst,ivec2(6,s),0); float w=g.x;
  o=at(a,x); if(w>0.) o=mix(o,at(b,x),w);
  if(g.y>.5){ int bone=x/3, r=x-bone*3, c=int(texelFetch(uClips,ivec2(int(g.z)+bone,int(g.w)),0).x+.5);   // head and neck turned toward what the animal looks at
    if(c>0&&r!=1){ vec4 q=texelFetch(uInst,ivec2(7+c,s),0); int y=x+(r==0?2:-2); vec4 p=at(a,y); if(w>0.) p=mix(p,at(b,y),w); o=r==0?q.x*o+q.y*p:q.x*o-q.y*p; o.w+=r==0?q.z:q.w; } } }`;

// ------------------------------------------------------------------ hair field: R = height of the hair standing here, G = that hair's random number
function hairTexture(THREE, seed = 7, small = false) {
  const N = small ? 8 : 128, C = small ? 2 : 32, S = N / C, d = new Uint8Array(N * N * N * 2); let r = seed; const rnd = () => ((r = Math.imul(r ^ r >>> 15, r | 1), r ^= r + Math.imul(r ^ r >>> 7, r | 61), (r ^ r >>> 14) >>> 0) / 4294967296);
  let q = seed * 2654435761 >>> 0; const R = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; void rnd;
  const rad = S * 1.1, r2 = rad * rad, W = Math.ceil(rad), M = N - 1;
  for (let c = 0; c < C * C * C; c++) {
    const x = (c % C + R()) * S, y = ((c / C | 0) % C + R()) * S, z = ((c / C / C | 0) + R()) * S, len = .45 + .55 * R(), id = R() * 255 | 0, X = x | 0, Y = y | 0, Z = z | 0;
    for (let k = -W; k <= W; k++) for (let j = -W; j <= W; j++) for (let i = -W; i <= W; i++) {
      const u = X + i + .5 - x, v = Y + j + .5 - y, w = Z + k + .5 - z, e = 1 - (u * u + v * v + w * w) / r2; if (e <= 0) continue;
      const o = (((Z + k & M) * N + (Y + j & M)) * N + (X + i & M)) * 2, h = 255 * len * (1 - Math.sqrt(1 - e)) | 0; if (h > d[o]) { d[o] = h; d[o + 1] = id; }
    }
  }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// clump field: RGB = way to the middle of the tuft this point belongs to (in tuft sizes, .5 = 0), A = the tuft's random number
function clumpTexture(THREE, seed = 21, small = false) {
  const N = small ? 8 : 64, C = small ? 2 : 16, S = N / C, d = new Uint8Array(N * N * N * 4), P = new Float32Array(C * C * C * 4); let q = seed; const R = () => { q = q + 0x6D2B79F5 | 0; let t = Math.imul(q ^ q >>> 15, 1 | q); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; for (let i = 0; i < P.length; i++) P[i] = R();
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) { const X = (x + .5) / S, Y = (y + .5) / S, Z = (z + .5) / S, a = X | 0, b = Y | 0, c = Z | 0; let m = 9, u = 0, v = 0, w = 0, id = 0; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const e = (((c + k & C - 1) * C + (b + j & C - 1)) * C + (a + i & C - 1)) * 4, f = a + i + P[e] - X, g = b + j + P[e + 1] - Y, h = c + k + P[e + 2] - Z, D = f * f + g * g + h * h; if (D < m) { m = D; u = f; v = g; w = h; id = P[e + 3]; } } d[o] = 127.5 + u * 127; d[o + 1] = 127.5 + v * 127; d[o + 2] = 127.5 + w * 127; d[o + 3] = id * 255; }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const hashFauna = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return (h ^ h >>> 15) >>> 0; };
const rand = (h, k) => { h = Math.imul(h ^ k * 0x9E3779B1, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

// month (1..12, fractions allowed) -> antler size 0..1.  Dates: see NOTES.md
const ANTLER = { elk: [4.0, 4.3, 8.1], deer: [3.0, 4.3, 9.0] };    // shed, regrowth starts, full (fraction of the month in the decimals)
function antlerSize(sp, m) { const [shed, start, full] = ANTLER[sp] || ANTLER.deer; m = ((m - 1) % 12 + 12) % 12 + 1; if (m < shed || m >= full) return 1; if (m < start) return 0; const k = (m - start) / (full - start); return Math.max(.03, .96 * k * k * (3 - 2 * k)); }

// ------------------------------------------------------------------
async function createFaunaView({ THREE, renderer, scene, base = modelFile('animals/light/'), quality = 'high', unit = FTFauna, shadows = true, month = 10, maxTriangles = 580000, msaa = renderer.getContextAttributes?.().antialias ?? false, max = 512, GLTFLoader = null, loader = null, flats = null }) {
  if (!loader) { GLTFLoader = GLTFLoader || (await import('three/addons/loaders/GLTFLoader.js')).GLTFLoader; loader = new GLTFLoader(); }
  if (!base.endsWith('/')) base += '/';
  const gl = renderer.getContext(), isFloatRT = !!gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
  const kinds = new Map(), group = new THREE.Group(); group.name = 'fauna'; scene.add(group);
  const atlas = { cols: [], tex: null, H: 0 };           // clip atlas: columns of STRIDE texels
  const inst = new Float32Array(max * INST_W * 4), instTex = new THREE.DataTexture(inst, INST_W, max, THREE.RGBAFormat, THREE.FloatType); instTex.needsUpdate = true;
  const pose = new THREE.WebGLRenderTarget(STRIDE, max, { type: isFloatRT ? THREE.FloatType : THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
  const U = { uPose: { value: pose.texture }, uInst: { value: instTex }, uHair: { value: hairTexture(THREE, 7, quality === 'low') }, uClump: { value: clumpTexture(THREE, 21, quality === 'low') } };      // without fur nothing reads them: two crumbs instead of 5 MB
  const poseMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 position; void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: POSE_FRAG, uniforms: { uClips: { value: null }, uInst: U.uInst }, depthTest: false, depthWrite: false });
  const poseScene = new THREE.Scene(), poseCam = new THREE.Camera(), tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const poseMesh = new THREE.Mesh(tri, poseMat); poseMesh.frustumCulled = false; poseScene.add(poseMesh); poseScene.matrixWorldAutoUpdate = false;

  // -------------------------------------------------------------- clips
  async function bake(kind, gltf) {   // hands the page back every few milliseconds, so loading an animal does not stall the picture
    const mixer = new THREE.AnimationMixer(gltf.scene), sk = kind.skeleton, m = new THREE.Matrix4(), clips = {}; let rows = 0, t0 = performance.now(); const parts = [];
    const list = gltf.animations.length ? gltf.animations : [new THREE.AnimationClip('idle', 1 / FPS, [])];
    for (const c of list) {
      const n = Math.max(1, Math.round(c.duration * FPS)), a = new Uint16Array((n + 1) * STRIDE * 4), act = mixer.clipAction(c); act.reset().play(); act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true;
      for (let f = 0; f <= n; f++) {
        if (performance.now() - t0 > 6) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
        mixer.setTime(Math.min(c.duration, f / n * c.duration)); gltf.scene.updateMatrixWorld(true);
        sk.bones.forEach((b, i) => { m.multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).multiply(kind.bind); const e = m.elements, o = (f * STRIDE + i * 3) * 4; for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) a[o + r * 4 + k] = THREE.DataUtils.toHalfFloat(e[k * 4 + r]); });
      }
      act.stop(); mixer.uncacheAction(c); const meta = kind.meta.clips?.[c.name] || {};
      if (meta.loop !== false && n > 3) {   // a loop whose last frame is not its first would jump: ease the second half into the first frame
        const H = THREE.DataUtils.fromHalfFloat, W = THREE.DataUtils.toHalfFloat, L = sk.bones.length * 12, e = n * STRIDE * 4, dif = new Float32Array(L); let big = 0; for (let i = 0; i < L; i++) { dif[i] = H(a[i]) - H(a[e + i]); big = Math.max(big, Math.abs(dif[i])); }
        if (big > .004) for (let f = n >> 1; f <= n; f++) { let w = (f / n - .5) * 2; w = w * w * (3 - 2 * w); const o = f * STRIDE * 4; for (let i = 0; i < L; i++) a[o + i] = W(H(a[o + i]) + dif[i] * w); }
      }
      clips[c.name] = { n, duration: n / FPS, loop: meta.loop !== false, speed: meta.speed, y: rows, a }; rows += n + 1;
    }
    gltf.scene.traverse(o => { if (o.isBone) { /* leave in last pose; never drawn */ } }); void parts; kind.clips = clips;
    const nk = ['neck1', 'neck2', 'neck3', 'head'], cls = new Uint16Array(STRIDE * 4 * 2), names = sk.bones.map(b => b.name); kind.neck = nk.map(n => names.indexOf(n)); sk.bones.forEach((b, i) => { let c = 0; for (let p = b; p && !c; p = p.parent) c = nk.indexOf(p.name) + 1; cls[i * 4] = THREE.DataUtils.toHalfFloat(c); }); kind.lookRow = { n: 0, a: cls }; kind.rest = sk.boneInverses.map(m => m.clone().invert()).map(m => [m.elements[12], m.elements[13], m.elements[14]]); kind.rows = rows;
  }
  function buildAtlas() {
    const maxH = Math.min(4096, renderer.capabilities.maxTextureSize), cols = [0]; const all = [];
    for (const k of kinds.values()) all.push(k.lookRow, ...Object.values(k.clips));
    for (const c of all) { let i = cols.findIndex(h => h + c.n + 1 <= maxH); if (i < 0) { cols.push(0); i = cols.length - 1; } c.ax = i * STRIDE; c.ay = cols[i]; cols[i] += c.n + 1; }
    const W = cols.length * STRIDE, H = Math.max(...cols), d = new Uint16Array(W * H * 4);
    for (const c of all) for (let f = 0; f <= c.n; f++) d.set(c.a.subarray(f * STRIDE * 4, (f + 1) * STRIDE * 4), ((c.ay + f) * W + c.ax) * 4);
    atlas.tex?.dispose(); atlas.tex = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); atlas.tex.needsUpdate = true; poseMat.uniforms.uClips.value = atlas.tex; stats.clipMB = d.byteLength / 1048576;
  }

  // -------------------------------------------------------------- geometry: every primitive of one LOD (skin, eyes, antlers) joined in one draw
  function join(meshes, kind) {
    let nv = 0, ni = 0; for (const m of meshes) { nv += m.geometry.attributes.position.count; ni += (m.geometry.index || m.geometry.attributes.position).count; }
    const g = new THREE.InstancedBufferGeometry(), P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), T = new Float32Array(nv * 2), F = new Float32Array(nv * 4), C = new Float32Array(nv * 3), W = new Float32Array(nv * 4), J = new Uint8Array(nv * 4), K = new Float32Array(nv * 4), A = new Float32Array(nv), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
    let v = 0, i = 0; const p = new THREE.Vector3();
    for (const m of meshes) outward(m.geometry);
    for (const m of meshes) {
      const G = m.geometry, a = G.attributes, n = a.position.count, col = a.color_1 && a.color && [0, 1, 2, 3].every(q => [0, .3, .6, .9].every(f => comp(a.color, f * n | 0, Math.min(q, a.color.itemSize - 1)) > .99)) ? a.color_1 : a.color || a.color_0, cb = a._comb || a._COMB, ant = /^ANTLER/i.test(m.name) || /^ANTLER/i.test(m.parent?.name || ''), mat = m.material, flat = mat.map !== kind.map || !mat.map, sameColour = mat.color; let swap = false;
      if (cb) { let s0 = 0, s1 = 0; for (let k = 0; k < n; k += 7) { const x = cb.getX(k), y = cb.getY(k), z = cb.getZ(k), nx = a.normal.getX(k), ny = a.normal.getY(k), nz = a.normal.getZ(k); s0 += Math.abs(x * nx + y * ny + z * nz); s1 += Math.abs(x * nx + z * ny - y * nz); } swap = s1 < s0 * .6; if (swap) console.warn(`fauna: ${kind.key}/${m.name} _comb is in Blender axes; converting`); }
      for (let k = 0; k < n; k++, v++) {
        P[v * 3] = a.position.getX(k); P[v * 3 + 1] = a.position.getY(k); P[v * 3 + 2] = a.position.getZ(k); const nx = N[v * 3] = a.normal.getX(k), ny = N[v * 3 + 1] = a.normal.getY(k), nz = N[v * 3 + 2] = a.normal.getZ(k); void nx; void ny; void nz;
        if (a.uv) { T[v * 2] = a.uv.getX(k); T[v * 2 + 1] = a.uv.getY(k); }
        const eye = /eye/i.test(mat.name || '') && !col;
        if (col) { F[v * 4] = col.getX(k); F[v * 4 + 1] = col.getY(k); F[v * 4 + 2] = col.getZ(k); F[v * 4 + 3] = 1; }
        else { const y = P[v * 3 + 1] / kind.shoulder; F[v * 4] = eye || ant ? 0 : .12 + .5 * Math.min(1, Math.max(0, (y - .28) * 2.2)); F[v * 4 + 1] = eye || ant ? 0 : .3; F[v * 4 + 2] = eye ? 1 : ant ? .5 : y < .055 ? 1 : 0; F[v * 4 + 3] = 1; if (F[v * 4 + 2] > .9) F[v * 4] = 0; }
        if (cb) { C[v * 3] = cb.getX(k); C[v * 3 + 1] = swap ? cb.getZ(k) : cb.getY(k); C[v * 3 + 2] = swap ? -cb.getY(k) : cb.getZ(k); }
        else { const leg = Math.min(1, Math.max(0, 1.6 - 2.2 * P[v * 3 + 1] / kind.shoulder)); p.set(0, -.45 - 2 * leg, -1 + .8 * leg).normalize(); C[v * 3] = p.x; C[v * 3 + 1] = p.y; C[v * 3 + 2] = p.z; }
        for (let q = 0; q < 4; q++) { J[v * 4 + q] = comp(a.skinIndex, k, q); W[v * 4 + q] = comp(a.skinWeight, k, q); }
        const sw = W[v * 4] + W[v * 4 + 1] + W[v * 4 + 2] + W[v * 4 + 3] || 1; for (let q = 0; q < 4; q++) W[v * 4 + q] /= sw;
        if (flat) { K[v * 4] = eye ? .012 : sameColour.r; K[v * 4 + 1] = eye ? .008 : sameColour.g; K[v * 4 + 2] = eye ? .006 : sameColour.b; K[v * 4 + 3] = 1; } else { K[v * 4] = sameColour.r; K[v * 4 + 1] = sameColour.g; K[v * 4 + 2] = sameColour.b; }
        A[v] = ant ? 1 : 0;
      }
      const off = v - n, idx = G.index; for (let k = 0, c = (idx || a.position).count; k < c; k += 3) {
        const A0 = off + (idx ? idx.getX(k) : k), B0 = off + (idx ? idx.getX(k + 1) : k + 1), C0 = off + (idx ? idx.getX(k + 2) : k + 2), e = (p, q, r) => P[p * 3 + r] - P[q * 3 + r], ux = e(B0, A0, 0), uy = e(B0, A0, 1), uz = e(B0, A0, 2), wx = e(C0, A0, 0), wy = e(C0, A0, 1), wz = e(C0, A0, 2), s = r => N[A0 * 3 + r] + N[B0 * 3 + r] + N[C0 * 3 + r];
        const bad = (uy * wz - uz * wy) * s(0) + (uz * wx - ux * wz) * s(1) + (ux * wy - uy * wx) * s(2) < 0; I[i++] = A0; I[i++] = bad ? C0 : B0; I[i++] = bad ? B0 : C0;   // a face turned the wrong way would leave a bald patch
      }
    }
    const B = (n, a, s, z) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z)); B('position', P, 3); B('normal', N, 3); B('uv', T, 2); B('aFur', F, 4); B('aComb', C, 3); B('aW', W, 4); B('aJ', J, 4); B('aTint', K, 4); if (kind.antlers) B('aAnt', A, 1); g.setIndex(new THREE.BufferAttribute(I, 1)); g.userData.tris = ni / 3; return g;
  }
  function coarse(src, cells) {   // a few hundred triangles for animals under ~24 px: corners that share a small box of the rest pose become one
    const A = src.attributes, P = A.position.array, J = A.aJ.array, W = A.aW.array, n = P.length / 3, h = 1 / cells, id = new Map(), own = new Uint32Array(n), rep = []; let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { lo = Math.min(lo, P[i * 3 + 1]); hi = Math.max(hi, P[i * 3 + 1]); } const c = (hi - lo) * h;
    for (let i = 0; i < n; i++) { let b = 0; for (let q = 1; q < 4; q++) if (W[i * 4 + q] > W[i * 4 + b]) b = q; const y = P[i * 3 + 1] - lo, fine = y < (hi - lo) * .45 ? .62 : 1, k = `${Math.round(P[i * 3] / c / fine)},${Math.round(y / c)},${Math.round(P[i * 3 + 2] / c / fine)}`; let v = id.get(k); if (v === undefined) { id.set(k, v = rep.length); rep.push([i, 0, 0, 0, 0]); } own[i] = v; const o = rep[v]; o[1]++; o[2] += P[i * 3]; o[3] += P[i * 3 + 1]; o[4] += P[i * 3 + 2]; }
    const g = new THREE.InstancedBufferGeometry(), I = [], X = src.index.array, seen = new Set(); for (let t = 0; t < X.length; t += 3) { const a = own[X[t]], b = own[X[t + 1]], d = own[X[t + 2]]; if (a === b || b === d || a === d) continue; const k = [a, b, d].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); I.push(a, b, d); }
    for (const nme in A) { if (nme === 'aI') continue; const a = A[nme], z = a.itemSize, o = new a.array.constructor(rep.length * z); rep.forEach((e, v) => { for (let q = 0; q < z; q++) o[v * z + q] = nme === 'position' ? e[2 + q] / e[1] : a.array[e[0] * z + q]; }); g.setAttribute(nme, new THREE.BufferAttribute(o, z, a.normalized)); }
    g.setIndex(I); g.userData.tris = I.length / 3; return g;
  }
  function outward(g) {   // single faces whose normals point into the body: agree with the neighbours that share the corner
    const p = g.attributes.position, n = g.attributes.normal, S = new Map(), key = i => `${Math.round(p.getX(i) * 5000)},${Math.round(p.getY(i) * 5000)},${Math.round(p.getZ(i) * 5000)}`; if (g.userData.out) return; g.userData.out = 1;
    for (let i = 0; i < p.count; i++) { const k = key(i), s = S.get(k) || [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); S.set(k, s); }
    for (let i = 0; i < p.count; i++) { const s = S.get(key(i)); if (s[0] * n.getX(i) + s[1] * n.getY(i) + s[2] * n.getZ(i) < -.2) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
  }
  function material(kind, near, fur, fine) {
    const m = new THREE.MeshStandardMaterial({ map: kind.map, normalMap: kind.normalMap, roughness: .92, metalness: 0, side: kind.double ? THREE.DoubleSide : THREE.FrontSide, alphaTest: kind.alphaTest || 0 }); if (kind.normalScale) m.normalScale.copy(kind.normalScale); m.name = 'fauna:' + kind.key; if (kind.normalMap && !near && !fur) m.normalMap = null;
    m.defines = { ...m.defines, FAUNA_FUR: fur ? 1 : 0 }; if (kind.antlers) m.defines.FAUNA_ANT = 1; if (near && fur) m.defines.FAUNA_NEAR = 1; if (msaa && fur) { m.alphaToCoverage = true; Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }); m.defines.FAUNA_MSAA = 1; } if (fine) m.defines.FAUNA_FINE = 1;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, kind.uniforms, { uShrink: { value: 0 }, uSink: { value: fine ? 1 : 0 } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <beginnormal_vertex>', 'faunaVertex(position,normal); vec3 objectNormal=fNor;').replace('#include <begin_vertex>', 'vec3 transformed=fPos;').replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\nvSunZ=0.;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\nvSunZ=length(vec3(directionalShadowMatrix[0][0].z,directionalShadowMatrix[0][1].z,directionalShadowMatrix[0][2].z))*uBody;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <map_fragment>', FRAG_COL).replace('#include <roughnessmap_fragment>', FRAG_ROUGH).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_NORMAL).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FRAG_RIM).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FRAG_LIGHT);
      if (+THREE.REVISION < 182) s.fragmentShader = s.fragmentShader.replace(/\.diffuseContribution/g, ".diffuseColor").replace('dls.shadowIntensity,', ''); };
    m.customProgramCacheKey = () => 'fauna1'; return m;
  }
  function depthMaterial(kind, distance) {
    const m = distance ? new THREE.MeshDistanceMaterial() : new THREE.MeshDepthMaterial(); m.defines = kind.antlers ? { FAUNA_ANT: 1 } : {}; m.side = THREE.DoubleSide;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, kind.uniforms, { uShrink: { value: .004 * kind.shoulder }, uSink: { value: 0 } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', 'faunaVertex(position,vec3(normal)); vec3 transformed=fPos;'); };
    m.customProgramCacheKey = () => 'fauna1d'; return m;
  }

  async function add(url, key, meta) {
    if (kinds.has(key)) return kinds.get(key);
    const gltf = await loadModel(loader, url); if (!meta) meta = await fetch(url.replace(/\.glb(\?.*)?$/, '.json')).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    gltf.scene.updateMatrixWorld(true); const lods = [[], [], []]; let first = null;
    gltf.scene.traverse(o => { if (!o.isSkinnedMesh) return; let n = o.name; if (!/^(LOD|ANTLERS)\d/i.test(n)) n = o.parent?.name || n; const d = /^(?:LOD|ANTLERS)_?(\d)/i.exec(n); if (!d) { console.warn('fauna: ignored mesh', n, 'in', key); return; } o.userData.part = n; if (n !== o.name) o.name = n; first = first || o; lods[Math.min(2, +d[1])].push(o); });
    if (!first) throw new Error(`fauna: no skinned LOD meshes in ${url}`);
    const top = lods[0].length ? 0 : 1, main = [...lods[top]].sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count).find(m => m.material.map) || lods[top][0], mat = main.material;
    main.geometry.computeBoundingBox(); const bb = main.geometry.boundingBox; const sp = key.split('_')[0];
    const kind = { key, sp, meta, top, skeleton: first.skeleton, bind: first.bindMatrix.clone(), map: mat.map, normalMap: mat.normalMap, normalScale: mat.normalScale, double: mat.side === THREE.DoubleSide, alphaTest: mat.alphaTest, box: bb.clone(), shoulder: meta.shoulder || (bb.max.y - bb.min.y) * .92, furMax: meta.furMax ?? .02, antlers: lods.some(l => l.some(m => /^ANTLER/i.test(m.name))) };
    if (kind.skeleton.bones.length > 64) throw new Error(`fauna: ${key} has ${kind.skeleton.bones.length} bones (64 at most)`);
    if (kind.map) kind.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    kind.height = bb.max.y - bb.min.y; kind.radius = Math.hypot(bb.max.x, Math.max(bb.max.z, -bb.min.z), bb.max.y) * .75 + .2 * kind.height; kind.mid = (bb.max.y + bb.min.y) / 2;
    const antBase = new THREE.Vector4(0, 0, 0, 1 / kind.shoulder);
    if (kind.antlers) { const am = lods.flat().filter(m => /^ANTLER/i.test(m.name)).sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0], a = am.geometry.attributes.position, hd = kind.skeleton.bones.findIndex(b => b.name === 'head'), hp = new THREE.Vector3().setFromMatrixPosition(kind.skeleton.boneInverses[Math.max(0, hd)].clone().invert()); const o = []; for (let i = 0; i < a.count; i++) o.push([Math.hypot(a.getX(i) * .5, a.getY(i) - hp.y, a.getZ(i) - hp.z), i]); o.sort((x, y) => x[0] - y[0]); const n = Math.max(3, o.length * .03 | 0); for (let i = 0; i < n; i++) { const j = o[i][1]; antBase.x += Math.abs(a.getX(j)) / n; antBase.y += a.getY(j) / n; antBase.z += a.getZ(j) / n; } }
    const s = Math.min(.0030, Math.max(.0011, kind.furMax * .055)) * (meta.strand || 1);       // metres between hairs in the noise tile (32 hairs per tile)
    const lie = meta.lie || [.44, .82];
    kind.uniforms = { uFurMax: { value: kind.furMax }, uBody: { value: Math.max(bb.max.z - bb.min.z, kind.height) * unit * 1.15 }, uAntBase: { value: antBase }, uLie: { value: new THREE.Vector2(...lie) }, uFreq: { value: new THREE.Vector4(1 / (32 * s), 1 / (32 * s * 1.7), 1 / (16 * s * 7.3), 1 / 16) }, uLook: { value: new THREE.Vector4(meta.gloss ?? 1, meta.backlight ?? 1, meta.rootShade ?? .42, 0) } };
    await bake(kind, gltf);
    let last = null; const rest = () => new Promise(r => setTimeout(r, 0)); kind.draws = []; for (const l of [0, 1, 2, 3]) {
      if (l < top) { kind.draws.push(null); continue; } await rest(); const src = lods[l]?.length ? lods[l] : lods[l - 1]?.length ? lods[l - 1] : lods[0], g = l === 3 ? coarse(last, 13) : join(src, kind), buf = new THREE.InstancedBufferAttribute(new Float32Array(4 * (max + (l === 1 ? 2048 : 0))), 4); buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aI', buf); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, null); mesh.name = `fauna:${key}:LOD${l}`; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = shadows; mesh.matrixAutoUpdate = false; mesh.visible = false;
      const D = { mesh, g, n: 0, nBase: 0, shells: [], lod: l }; last = g; group.add(mesh); kind.draws.push(D);
    } kind.draws[0] ??= kind.draws[1];
    // shadows are cast by the next coarser mesh, with its own list of animals (some of them outside the picture)
    kind.casts = shadows ? [1, 2, 3].map(l => {
      const src = kind.draws[l].g, g = new THREE.InstancedBufferGeometry(); for (const n in src.attributes) if (n !== 'aI') g.setAttribute(n, src.attributes[n]); g.setIndex(src.index); g.userData.tris = src.userData.tris; const buf = new THREE.InstancedBufferAttribute(new Float32Array(4 * max), 4); buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aI', buf);
      const mesh = new THREE.Mesh(g, null), D = { mesh, g, n: 0 }; mesh.name = `fauna:${key}:shadow${l}`; mesh.frustumCulled = false; mesh.castShadow = true; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.customDepthMaterial = depthMaterial(kind, false); mesh.customDistanceMaterial = depthMaterial(kind, true);
      mesh.onBeforeRender = () => { g.instanceCount = 0; }; mesh.onBeforeShadow = () => { g.instanceCount = D.n; stats.shadowDraws++; stats.shadowTriangles += D.n * g.userData.tris; }; group.add(mesh); return D;
    }) : [];
    kinds.set(key, kind); setMaterials(kind); buildAtlas(); return kind;
  }
  function setMaterials(k) { k.draws.forEach((d, l) => { if (l < k.top) return; if (l === 3) { d.mesh.material = k.draws[2].mesh.material; return; } d.mesh.material?.dispose(); d.mesh.material = material(k, l < 2, V.quality !== 'low' && l < 2, l === 0); }); k.casts.forEach(d => { d.mesh.material = k.draws[2].mesh.material; }); }

  // -------------------------------------------------------------- every frame
  const stats = { visible: 0, casters: 0, drawCalls: 0, triangles: 0, shellTriangles: 0, shadowDraws: 0, shadowTriangles: 0, missing: new Set(), cpuMs: 0, clipMB: 0 };
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(), M = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector2(), camP = new THREE.Vector3(), items = [];
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  function clipParams(kind, name, t, o) {
    const c = kind.clips[name] || kind.clips[ALIAS[name]] || kind.clips.idle || Object.values(kind.clips)[0]; t = t || 0; if (c.loop) t = ((t % c.duration) + c.duration) % c.duration; else t = clamp(t, 0, c.duration);
    inst[o] = c.ax; inst[o + 1] = c.ay; inst[o + 2] = t * FPS; inst[o + 3] = c.n;
  }
  let bias = 0; const ALIAS = { run: 'trot', trot: 'walk', walk: 'idle', graze: 'idle', drink: 'graze', alert: 'idle', lie: 'idle', call: 'alert', wallow: 'lie', swim: 'walk' };
  function pick(it) { const v = it.variant; return (v != null && kinds.get(`${it.sp}_${v}`)) || kinds.get(it.sp) || firstOf(it.sp) || (V.fallback && kinds.get(V.fallback)); }
  // neck and head yaw: each neck joint takes a share, turning about its own place in the current pose
  function lookParams(kind, c, t, look, o) {
    const f = Math.min(c.n, Math.round((c.loop ? ((t || 0) % c.duration + c.duration) % c.duration : clamp(t || 0, 0, c.duration)) * FPS)), H = THREE.DataUtils.fromHalfFloat, n = kind.neck.filter(i => i >= 0).length; let cs = 1, sn = 0, tx = 0, tz = 0, k = 0;
    for (let q = 0; q < 4; q++) {
      const i = kind.neck[q]; if (i >= 0) { k++; const e = (f * STRIDE + i * 3) * 4, a = c.a, p = kind.rest[i], x = H(a[e]) * p[0] + H(a[e + 1]) * p[1] + H(a[e + 2]) * p[2] + H(a[e + 3]), z = H(a[e + 8]) * p[0] + H(a[e + 9]) * p[1] + H(a[e + 10]) * p[2] + H(a[e + 11]), px = cs * x + sn * z + tx, pz = -sn * x + cs * z + tz, an = -look / n, C = Math.cos(an), S = Math.sin(an);
        const c2 = C * cs - S * sn, s2 = C * sn + S * cs, dx = tx - px, dz = tz - pz; tx = px + C * dx + S * dz; tz = pz - S * dx + C * dz; cs = c2; sn = s2; }
      inst[o + q * 4] = cs; inst[o + q * 4 + 1] = sn; inst[o + q * 4 + 2] = tx; inst[o + q * 4 + 3] = tz;
    }
  }
  // far away an animal is a flat picture of exactly its own kind ("Drawing animals far away"): below V.flatPx pixels tall, past V.limit animals, or while its model is not here
  const flatKey = it => { const v = it.variant != null ? `${it.sp}_${it.variant}` : it.sp; return flats?.known(v) ? v : flats?.known(it.sp) ? it.sp : null; };
  const tone = (it, hsh, key, out) => { const br = (it.tint?.length ? 1 : 1 + (rand(hsh, 3) - .5) * .3), wm = (rand(hsh, 4) - .5) * .12, tn = it.tint || [1, 1, 1], al = V.albedo[key] || V.albedo[it.sp] || V.albedo.all || V.albedo; out[0] = br * (1 + wm) * tn[0] * al[0]; out[1] = br * tn[1] * al[1]; out[2] = br * (1 - wm) * tn[2] * al[2]; return out; }, TN = [1, 1, 1];
  const flat = (it, key) => { if (!flats.has(key)) { flats.load(key); return false; } const c = tone(it, hashFauna(it.id ?? 0), key, TN), g = V.flatTone[key]; if (g) for (let i = 0; i < 3; i++) c[i] *= g[i]; it.flat = flats.push(key, it, c[0], c[1], c[2]); return it.flat; };
  const firstOf = sp => { for (const k of kinds.values()) if (k.sp === sp) return k; return null; };
  function push(D, slot, h, fade, fur) { const a = D.g.attributes.aI.array, o = D.n * 4; if (o >= a.length) return; D.n++; a[o] = slot; a[o + 1] = h; a[o + 2] = fade; a[o + 3] = fur; }   // fixed size: growing would mean freeing buffers that the shadow mesh shares

  const V = {
    group, stats, kinds, quality, month, maxTriangles, limit: max, fallback: null, flats, flatPx: 0, /** the pictures carry the light of the fur, which the plain near models lack: [r, g, b] per kind */ flatTone: {}, /** coat brightness, to sit right beside the ground and grass of the page: [r, g, b] or { all: [..], wolf: [..] } */ albedo: [1, 1, 1], antlerSize,
    /** species names ('deer' loads deer.glb and every deer_<variant>.glb it finds) or exact file names ('elk_bull') */
    async load(list) { const out = []; for (const e of [].concat(list)) { const sp = e.split('_')[0], names = e.includes('_') ? [e] : [e, ...VARIANTS.map(v => `${e}_${v}`)]; let got = 0; await Promise.all(names.map(async n => { const j = await fetch(`${base}${sp}/${n}.json`).then(r => r.ok ? r.json() : null).catch(() => null); if (!j || (!j.clips && !j.furMax)) return; got++; out.push(await add(`${base}${sp}/${n}.glb`, n, j)); })); if (!got) console.warn('fauna: nothing found for', e); } return out.map(k => k.key); },
    add,
    setQuality(q) { if (q !== 'low' && U.uHair.value.image.width < 128) { U.uHair.value.dispose(); U.uClump.value.dispose(); U.uHair.value = hairTexture(THREE); U.uClump.value = clumpTexture(THREE); } V.quality = q; for (const k of kinds.values()) setMaterials(k); },
    /** object-space (metres) position of a joint at a time of a clip */
    joint(key, clip, t, bone, out = new THREE.Vector3()) { const k = kinds.get(key), c = k.clips[clip] || Object.values(k.clips)[0], i = k.skeleton.bones.findIndex(b => b.name === bone); if (i < 0) return null; const f = Math.round(((t || 0) % c.duration) * FPS), o = (f * STRIDE + i * 3) * 4, r = out.setFromMatrixPosition(k.skeleton.boneInverses[i].clone().invert()), H = THREE.DataUtils.fromHalfFloat, a = c.a, x = r.x, y = r.y, z = r.z, q = j => H(a[o + j]) * x + H(a[o + j + 1]) * y + H(a[o + j + 2]) * z + H(a[o + j + 3]); return out.set(q(0), q(4), q(8)); },
    update(list, camera, dt = 0) {
      const t0 = performance.now(); camera.updateMatrixWorld(); camP.setFromMatrixPosition(camera.matrixWorld); group.position.set(Math.round(camP.x / 64) * 64, Math.round(camP.y / 64) * 64, Math.round(camP.z / 64) * 64); group.updateMatrixWorld(true);   // small numbers in the shader however far from the map origin
      fr.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); renderer.getDrawingBufferSize(size); const px = size.y * .5 * camera.projectionMatrix.elements[5];
      for (const k of kinds.values()) { for (const D of k.draws) { D.n = 0; D.shells.length = 0; } for (const D of k.casts) D.n = 0; } stats.visible = stats.casters = 0; stats.missing.clear(); items.length = 0; flats?.begin(camP);
      const low = V.quality === 'low', persp = camera.isPerspectiveCamera !== false;
      for (const it of list) {
        if (it.hidden) continue; const fk = flats ? flatKey(it) : null, own = fk && kinds.get(fk);
        if (fk) { const f = flats.known(fk), sc = (it.scale ?? 1) * unit, X = it.x, Y = it.z + f.cy * sc, Z = -it.y, d = Math.max(.5, Math.hypot(X - camP.x, Y - camP.y, Z - camP.z)), sh = f.hh * 1.55 * sc / (persp ? d : 1) * px; if (sh < 1.2) continue;      // hh * 1.55: about the animal's own height in its frame
          if (!own || sh < V.flatPx * (it.flat ? 1.12 : 1)) { sph.center.set(X, Y, Z); sph.radius = f.half * sc * 1.3; if (!fr.intersectsSphere(sph)) continue; if (flat(it, fk) || !own) continue; } it.flat = false; }
        const k = own || pick(it); if (!k) { stats.missing.add(it.sp); continue; }
        const sc = (it.scale ?? 1) * unit, X = it.x, Y = it.z, Z = -it.y; sph.center.set(X, Y + k.mid * sc, Z); sph.radius = k.radius * sc; const d = Math.max(.5, Math.hypot(X - camP.x, Y + k.mid * sc - camP.y, Z - camP.z)), sh = k.height * sc / (persp ? d : 1) * px; if (sh < 1.5) continue;
        let vis = fr.intersectsSphere(sph); if (!vis) { if (!shadows || d > 90 + sph.radius) continue; sph.radius *= 3.2; if (!fr.intersectsSphere(sph)) continue; }
        items.push({ it, k, sc, X, Y, Z, d, sh, vis });
      }
      items.sort((a, b) => a.d - b.d); if (items.length > V.limit) { if (flats) for (let i = V.limit; i < items.length; i++) { const e = items[i], fk = e.vis && flatKey(e.it); if (fk) flat(e.it, fk); } items.length = V.limit; } flats?.end();
      // hair layers: one per ~1.1 pixels of coat thickness, within the triangle budget, nearest animals first
      const cost = b => { let t = 0; for (const e of items) if (e.vis) { const g = e.k.draws, s = e.sh; t += s > 300 * b && e.k.top ? g[1].g.userData.tris : s > 420 * b ? g[0].g.userData.tris : s > 300 * b ? g[0].g.userData.tris + g[1].g.userData.tris : s > 66 * b ? g[1].g.userData.tris : s > 46 * b ? g[1].g.userData.tris + g[2].g.userData.tris : s > 24 * b ? g[2].g.userData.tris : g[3].g.userData.tris; } return t; };
      let want = 1; while (want < 9 && cost(want) > V.maxTriangles * (low ? .95 : .55)) want *= 1.07; bias = bias ? bias + clamp(want - bias, -.6 * (dt || .016), 1.5 * (dt || .016)) : want; if (dt === 0) bias = want;   // crowded view: coarser meshes start nearer
      let left = low ? 0 : V.maxTriangles - cost(bias);
      items.forEach((e, slot) => {
        const { it, k, sc, X, Y, Z, d, sh, vis } = e, hsh = hashFauna(it.id ?? slot), o = slot * INST_W * 4, own = it.scale == null ? 1 + (rand(hsh, 1) - .5) * .09 : 1, S = sc * own, girth = 1 + (rand(hsh, 2) - .5) * .07;
        E.set(-(it.pitch || 0), Math.PI - (it.h || 0), it.roll || 0); M.makeRotationFromEuler(E); const m = M.elements, gx = group.position;
        inst[o] = m[0] * S * girth; inst[o + 1] = m[4] * S; inst[o + 2] = m[8] * S; inst[o + 3] = X - gx.x; inst[o + 4] = m[1] * S * girth; inst[o + 5] = m[5] * S; inst[o + 6] = m[9] * S; inst[o + 7] = Y - gx.y; inst[o + 8] = m[2] * S * girth; inst[o + 9] = m[6] * S; inst[o + 10] = m[10] * S; inst[o + 11] = Z - gx.z;
        inst[o + 12] = clamp(+it.wet || 0, 0, 1); inst[o + 13] = it.antlers ?? antlerSize(k.sp, V.month); clipParams(k, it.clip, it.t, o + 16); const w = it.blendClip ? clamp(it.blend || 0, 0, 1) : 0; if (w) clipParams(k, it.blendClip, it.blendT, o + 20); inst[o + 24] = w; { const lk = clamp(it.look || 0, -1.5, 1.5), L = k.lookRow; inst[o + 25] = Math.abs(lk) > .01 && k.neck[3] >= 0 ? 1 : 0; inst[o + 26] = L.ax; inst[o + 27] = L.ay; if (inst[o + 25]) lookParams(k, k.clips[it.clip] || k.clips.idle || Object.values(k.clips)[0], it.t, lk, o + 32); }
        { const c = tone(it, hsh, k.key, TN); inst[o + 28] = c[0]; inst[o + 29] = c[1]; inst[o + 30] = c[2]; }
        const pxFur = k.furMax * k.uniforms.uLie.value.x * sc * px / (persp ? d : 1), f0 = k.top ? 0 : ss(300 * bias, 420 * bias, sh), f1 = ss(46 * bias, 66 * bias, sh); let N = 0, fur = 0; e.lod = f0 > .5 ? 0 : f1 > .5 ? 1 : sh > 24 * bias ? 2 : 3;
        if (left > 0 && f1 >= 1) { fur = ss(.7, 1.8, pxFur); if (fur > 0) { const tr = k.draws[1].g.userData.tris; N = clamp(Math.ceil(pxFur * 1.0 + 4), 6, MAXSHELL); N = Math.min(N, Math.floor(left / tr)); if (N < 4) { N = 0; fur = 0; } left -= N * tr; } }
        if (shadows && sh > 14) push(k.casts[sh > 300 * bias ? 0 : sh > 60 * bias ? 1 : 2], slot, 0, 1, 0); if (!vis) { stats.casters++; return; } stats.visible++;
        if (f1 < 1) push(k.draws[f1 > 0 || sh > 24 * bias ? 2 : 3], slot, 0, f1 > 0 ? -f1 : 1, 0);
        if (f1 > 0 && f0 < 1) push(k.draws[1], slot, 0, f0 > 0 ? -f0 : f1, fur);
        if (f0 > 0) push(k.draws[0], slot, 0, f0, fur);
        if (N) k.draws[1].shells.push(slot, N, fur);
      });
      stats.triangles = stats.shellTriangles = stats.drawCalls = 0;
      for (const k of kinds.values()) for (const D of new Set(k.draws)) {
        D.nBase = D.n; let mn = 0; for (let i = 0; i < D.shells.length; i += 3) { const N = D.shells[i + 1]; mn = Math.max(mn, N); for (let j = 1; j <= N; j++) push(D, D.shells[i], j / N, 1, D.shells[i + 2]); }
        if (D.lod === 1 && mn) k.uniforms.uFreq.value.w = 1 / mn; D.mesh.visible = D.n > 0; D.g.instanceCount = D.n; if (!D.n) continue; const a = D.g.attributes.aI; a.clearUpdateRanges(); a.addUpdateRange(0, D.n * 4); a.needsUpdate = true;
        stats.drawCalls++; stats.triangles += D.n * D.g.userData.tris; stats.shellTriangles += (D.n - D.nBase) * D.g.userData.tris;
      }
      for (const k of kinds.values()) for (const D of k.casts) { D.mesh.visible = D.n > 0; D.g.instanceCount = 0; if (D.n) { const a = D.g.attributes.aI; a.clearUpdateRanges(); a.addUpdateRange(0, D.n * 4); a.needsUpdate = true; } }
      if (items.length) {   // pose pass: one small draw writes the blended bones of every animal
        instTex.needsUpdate = true; const rt = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), au = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled, ac = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.xr.enabled = false; renderer.autoClear = false;
        pose.scissorTest = true; pose.scissor.set(0, 0, STRIDE, items.length); pose.viewport.set(0, 0, STRIDE, max); renderer.setRenderTarget(pose); renderer.render(poseScene, poseCam); renderer.setRenderTarget(rt, face, mip); renderer.shadowMap.autoUpdate = au; renderer.xr.enabled = xr; renderer.autoClear = ac;
      }
      stats.shadowDraws = 0; stats.shadowTriangles = 0; stats.cpuMs = performance.now() - t0; return stats;
    },
    dispose() { scene.remove(group); flats?.dispose(); for (const k of kinds.values()) [...k.draws, ...k.casts].forEach(d => { d.g.dispose(); d.mesh.material.dispose(); }); pose.dispose(); instTex.dispose(); atlas.tex?.dispose(); U.uHair.value.dispose(); kinds.clear(); },
  };
  return V;
}
const VARIANTS = ['m', 'f', 'male', 'female', 'bull', 'cow', 'buck', 'doe', 'calf', 'fawn', 'young'];

/* ============ Finding a way ================================================================================================= */
// Finding a way over the land: a cheap cached cost grid, a time-sliced A*, and evenly spaced paths to walk along.
const STEP = 8; // feet between path points
const C = 40, KEY = 65536;

/** even spacing + corner rounding. in: [[x,y]...] or [{x,y}...]; out: {x:Float32Array,y,n,len} */
function makePath(pts, round = 2) {
  let P = pts.map(p => Array.isArray(p) || ArrayBuffer.isView(p) ? [p[0], p[1]] : [p.x, p.y]).filter((p, i, A) => !i || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > .5);
  if (P.length < 2) return null;
  for (let r = 0; r < round && P.length > 2; r++) { const Q = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; Q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } Q.push(P[P.length - 1]); P = Q; }
  const X = [P[0][0]], Y = [P[0][1]]; let left = STEP;
  for (let i = 1; i < P.length; i++) { let ax = P[i - 1][0], ay = P[i - 1][1]; const bx = P[i][0], by = P[i][1]; let l = Math.hypot(bx - ax, by - ay); while (l >= left) { const k = left / l; ax += (bx - ax) * k; ay += (by - ay) * k; l -= left; X.push(ax); Y.push(ay); left = STEP; } left -= l; }
  if (X.length < 2) { X.push(P[P.length - 1][0]); Y.push(P[P.length - 1][1]); }
  return { x: Float32Array.from(X), y: Float32Array.from(Y), n: X.length, len: (X.length - 1) * STEP };
}

function createNav(land, trails) {
  let fords = (trails?.places || []).filter(p => p.kind === 'ford'), cells = new Map();
  /** keep only the fords and watering places around the visitor; the trail network grows as the country does */
  const refresh = (x, y, r = 6000) => { fords = (trails?.places || []).filter(p => p.kind === 'ford' && Math.abs(p.x - x) < r && Math.abs(p.y - y) < r); drinks = (trails?.places || []).filter(p => p.kind === 'drink' && Math.abs(p.x - x) < r && Math.abs(p.y - y) < r); }; let drinks = [];
  const depth = (x, y) => { const w = land.water(x, y); return w.d >= 0 ? 0 : Math.max(0, w.level - land.height(x, y)); };
  const nearFord = (x, y) => { for (const f of fords) if (Math.abs(f.x - x) < f.r + 20 && Math.abs(f.y - y) < f.r + 20) return true; return false; };
  // cost to cross one cell: a worn trail is cheapest, deep water is a last resort (animals can swim it)
  const cost = (i, j) => { const k = i * KEY + j; let c = cells.get(k); if (c !== undefined) return c; if (cells.size > 60000) cells = new Map();
    const x = (i + .5) * C, y = (j + .5) * C, w = land.water(x, y); c = 1;
    if (w.d < 4) { const e = Math.max(0, w.level - land.height(x, y)); c = nearFord(x, y) ? 1.1 : e > 2.4 ? 14 : 3 + e; }
    else { const e = 12, u = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, s = Math.abs(land.height(x + e, y) - land.height(x - e, y)) + Math.abs(land.height(x, y + e) - land.height(x, y - e)); c = .92 + .16 * (u - Math.floor(u)) + Math.min(4, s / 24 * 3.5); if (trails) { const t = trails.at(x, y); if (t && t.d < C * .7) c *= 1 - .5 * Math.min(1, (t.wear || .4) + .2); } }
    cells.set(k, c); return c; };
  const jobs = [];
  /** time-sliced route search; cb(path|null) */
  function find(ax, ay, bx, by, cb) { const ai = Math.floor(ax / C), aj = Math.floor(ay / C), bi = Math.floor(bx / C), bj = Math.floor(by / C); jobs.push({ ax, ay, bx, by, bi, bj, cb, n: 0, open: [[0, ai, aj, 0, null]], best: new Map([[ai * KEY + aj, 0]]), from: new Map(), done: new Set() }); }
  const push = (H, e) => { let i = H.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= e[0]) break; H[i] = H[p]; i = p; } H[i] = e; };
  const pop = H => { const r = H[0], e = H.pop(); if (H.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return r; };
  function work(budget) {
    while (budget > 0 && jobs.length) { const J = jobs[0]; let end;
      while (budget-- > 0) { if (!J.open.length || J.n++ > 9000) { end = 'fail'; break; }
        const [, i, j, g] = pop(J.open), k = i * KEY + j; if (J.done.has(k)) continue; J.done.add(k); if (i === J.bi && j === J.bj) { end = k; break; }
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { if (!a && !b) continue; const ni = i + a, nj = j + b, nk = ni * KEY + nj; if (J.done.has(nk)) continue; const ng = g + cost(ni, nj) * (a && b ? 1.414 : 1); const o = J.best.get(nk); if (o !== undefined && o <= ng) continue; J.best.set(nk, ng); J.from.set(nk, k); const dx = Math.abs(ni - J.bi), dy = Math.abs(nj - J.bj); push(J.open, [ng + (Math.max(dx, dy) + .414 * Math.min(dx, dy)) * .62, ni, nj, ng]); } }
      if (end === undefined) return; jobs.shift(); if (end === 'fail') { J.cb(null); continue; }
      const P = [[J.bx, J.by]]; let k = J.from.get(end); while (k !== undefined) { const n = J.from.get(k); if (n === undefined) break; const j = ((k % KEY) + KEY) % KEY, jj = j > KEY / 2 ? j - KEY : j; P.push([((k - jj) / KEY + .5) * C, (jj + .5) * C]); k = n; }
      P.push([J.ax, J.ay]); P.reverse(); if (trails) snap(P); J.cb(wander(makePath(pull(P), 3))); }
  }
  // price of a straight line, and shortcuts across the grid's staircase where they cost no more
  const line = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 26)); let c = 0; for (let i = 0; i <= n; i++) { const t = i / n; c += cost(Math.floor((a[0] + (b[0] - a[0]) * t) / C), Math.floor((a[1] + (b[1] - a[1]) * t) / C)) * (i && i < n ? 1 : .5); } return c * l / n; };
  function pull(P) { const Q = [P[0]]; let i = 0; while (i < P.length - 1) { let best = i + 1, sum = 0; const top = Math.min(P.length - 1, i + 22); for (let j = i + 1; j <= top; j++) { sum += line(P[j - 1], P[j]); if (j > i + 1 && line(P[i], P[j]) <= sum * 1.03) best = j; } Q.push(P[best]); i = best; } return Q; }
  // nobody walks a ruler line over open ground: a slow sway, none on a worn tread or near water
  function wander(p) { if (!p) return p; const A = Math.min(20, p.len * .022), k1 = p.x[0] * .013 + p.y[0] * .007, X = p.x.slice(), Y = p.y.slice(); let g = 1; for (let i = 1; i < p.n - 1; i++) { const s = i * STEP, end = Math.min(1, s / 120, (p.len - s) / 120); if (i % 4 === 1) { const t = trails && trails.at(X[i], Y[i]); g += ((t && t.d < 34 || land.water(X[i], Y[i]).d < 50 ? 0 : 1) - g) * .45; } const o = A * end * g * (Math.sin(s / 71 + k1) * .6 + Math.sin(s / 31 + k1 * 3) * .22 + Math.sin(s / 173 + k1 * 7)); const tx = X[i + 1] - X[i - 1], ty = Y[i + 1] - Y[i - 1], l = Math.hypot(tx, ty) || 1; p.x[i] = X[i] - ty / l * o; p.y[i] = Y[i] + tx / l * o; } return p; }
  // pull points that lie close to a trail onto the tread itself
  function snap(P) { for (let i = 1; i < P.length - 1; i++) { const [x, y] = P[i], t = trails.at(x, y); if (!t || t.d > C || t.d < .5 || t.dir === undefined) continue; const nx = Math.cos(t.dir) * t.d, ny = -Math.sin(t.dir) * t.d, a = trails.at(x + nx, y + ny), b = trails.at(x - nx, y - ny); if (a && (!b || a.d <= b.d) && a.d < t.d) P[i] = [x + nx, y + ny]; else if (b && b.d < t.d) P[i] = [x - nx, y - ny]; } }
  /** a route from the trail network is only trusted when it does not wade deep water away from a ford */
  function checkRoute(r, ax, ay, bx, by) { let P = r && (r.pts || r.points || r); if (!P || !P.length || P.length < 2) return null; P = Array.from(P, p => Array.isArray(p) ? [p[0], p[1]] : [p.x, p.y]); if (P.some(p => !(isFinite(p[0]) && isFinite(p[1])))) return null;
    if (Math.hypot(P[0][0] - ax, P[0][1] - ay) > 1) P.unshift([ax, ay]); const l = P[P.length - 1]; if (Math.hypot(l[0] - bx, l[1] - by) > 600) return null; if (Math.hypot(l[0] - bx, l[1] - by) > 1) P.push([bx, by]);
    const q = makePath(P, 1); if (!q) return null; if (q.len > 2.6 * Math.hypot(ax - bx, ay - by) + 600) return null; let deep = 0; for (let i = 0; i < q.n; i += 2) { if (nearFord(q.x[i], q.y[i])) continue; if (depth(q.x[i], q.y[i]) > 2.6) deep += 2 * STEP; } return deep > 48 ? null : q; }
  return { depth, nearFord, find, work, checkRoute, cost, get waiting() { return jobs.length; }, clear() { jobs.length = 0; }, refresh, get fords() { return fords; }, get drinks() { return drinks; } };
}

/* ============ How animals behave ============================================================================================ */
// Living behaviour for the big animals of pre-settlement Chicago. No rendering, no dependencies.
// createFauna({ land, trails, species, seed, obstacles }) -> F;  F.update(dt, player);  F.list.  See NOTES.md.

const FTBehaviour = 3.28084, PI = Math.PI, TAUBehaviour = PI * 2, { sin, cos, abs, min, max, hypot, atan2, sqrt, floor, exp } = Math;
const clampBehaviour = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { a = (a + PI) % TAUBehaviour; return a < 0 ? a + PI : a - PI; }, mix = (a, b, t) => a + (b - a) * t;
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (a, b, c, d = 0) => { let h = 2166136261; for (const v of [a, b, c, d]) { h = Math.imul(h ^ v, 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); } return h ^ h >>> 15; };

// L body length ft, sh shoulder ft, wid body width ft, acc/dec ft/s2, lat sideways grip ft/s2, fid flight distance ft (sources in NOTES.md),
// gap nose-to-nose in single file, sp grazing spacing, dens groups per 2000 ft cell of the best habitat, stay seconds with the head down
const SPECIES = {
  bison: { key: 'bison', L: 9, sh: 5.2, wid: 3, acc: 7, dec: 9, lat: 15, fid: 253, gap: 12, sp: 24, dens: .3, stay: [22, 70], walk: 1.2, trot: 3.3, run: 12, cud: 2.6, water: 20 },
  elk: { key: 'elk', L: 7.2, sh: 4.5, wid: 2, acc: 11, dec: 12, lat: 18, fid: 330, gap: 11, sp: 25, dens: .28, stay: [15, 50], walk: 1.4, trot: 4, run: 14, cud: 2.2, water: 16 },
  deer: { key: 'white_tailed_deer', L: 5.2, sh: 3, wid: 1.3, acc: 16, dec: 16, lat: 22, fid: 200, gap: 12, sp: 26, dens: .8, stay: [8, 32], walk: 1.2, trot: 3.6, run: 13, cud: 1.8, water: 18 },
  wolf: { key: 'gray_wolf', L: 4.3, sh: 2.6, wid: 1.1, acc: 16, dec: 16, lat: 24, fid: 600, gap: 9, sp: 14, dens: .05, stay: [10, 40], walk: 1.5, trot: 2.5, run: 14.4, cud: 0, water: 24 },
  bear: { key: 'black_bear', L: 5, sh: 2.9, wid: 2, acc: 10, dec: 12, lat: 16, fid: 250, gap: 9, sp: 10, dens: .12, stay: [40, 170], walk: 1.1, trot: 2.5, run: 10, cud: 4, water: 20 },
  beaver: { key: 'beaver', L: 2.6, sh: 1, wid: 1, acc: 4, dec: 6, lat: 8, fid: 110, gap: 6, sp: 8, dens: .3, stay: [40, 120], walk: .6, trot: 1, run: 1.9, cud: 0, water: 24 },
};
const ALIAS = { gray_wolf: 'wolf', white_tailed_deer: 'deer', black_bear: 'bear', american_beaver: 'beaver' };
const HABITAT = {
  bison: { prairie: 1, wet_prairie: .7, savanna: .5, forest: .1, marsh: .3, river: .4, dune: .05, beach: .02 }, elk: { prairie: .8, wet_prairie: .6, savanna: 1, forest: .5, marsh: .4, river: .4, dune: .1, beach: .05 },
  deer: { prairie: .3, wet_prairie: .3, savanna: 1, forest: .8, marsh: .4, river: .6, dune: .3, beach: .1 }, wolf: { prairie: .8, wet_prairie: .5, savanna: .8, forest: .6, marsh: .3, river: .5, dune: .4, beach: .3 },
  bear: { prairie: .1, wet_prairie: .2, savanna: .7, forest: 1, marsh: .4, river: .6, dune: .2, beach: .1 }, beaver: { river: 1 } };
const SWIM = { bison: 1.1, elk: 1.5, deer: 1.6, wolf: 1.2, bear: 1.2, beaver: .9 }; // m/s
const CONTRACT_CLIPS = ['idle', 'graze', 'drink', 'walk', 'trot', 'run', 'alert', 'lie', 'call', 'swim', 'wallow'];
const FALL = { fish: ['fish', 'drink', 'alert'], gnaw: ['gnaw', 'graze'], slap: ['slap', 'swim'], dive: ['dive', 'swim'], stamp: ['stamp', 'alert'], lie: ['lie', 'idle'], call: ['call', 'alert'], wallow: ['wallow', 'lie', 'idle'], eat: ['eat', 'graze'], swim: ['swim', 'walk'], dead: ['dead', 'lie', 'idle'] };
const NAMES = { bison: { m: 'bull', f: 'cow', y: 'calf' }, elk: { m: 'bull', f: 'cow', y: 'calf' }, deer: { m: 'buck', f: 'doe', y: 'fawn' } }; // file names: deer_doe.glb
/** herds with a place of their own are there to be met: used to people, so they graze on until someone is about 60 ft away (a wild herd bolts at 160 ft and more). A choice for the game, not a record */
const CALM = .9;
const CELL = 2000, NEAR = 700, MID = 1700;

/** sunrise and sunset, local solar time, latitude 41.9 */
function sun(month) { const dec = -.4093 * cos(TAUBehaviour * ((month - .5) * 30.4 + 10) / 365), H = Math.acos(clampBehaviour(-Math.tan(.7313) * Math.tan(dec), -1, 1)) * 12 / PI; return { rise: 12 - H, set: 12 + H }; }

function createFauna({ land, trails = null, species = null, seed = 1690, obstacles = null, maxActive = 200, spawnRadius = 3200, hideRadius = 2200, abundance = 1, harmony = 0, only = null, carve = true, crowd = 1, herds = [] }) {
  const list = [], bands = [], events = [], seen = new Map(), memory = new Map(), nav = createNav(land, trails), rnd = rng(hash(seed, 7, 7));
  const S = {}, raw = species?.species || species || {};
  const build = (k, j, cl, tall) => { const b = SPECIES[k], sp = j.speeds || {}, f = tall ? tall * FTBehaviour / b.sh : 1, s = { ...b, L: b.L * f, sh: b.sh * f, wid: b.wid * f, name: k, hab: j.habitat || HABITAT[k], clips: {}, has: new Set(Object.keys(cl).length ? Object.keys(cl) : CONTRACT_CLIPS), swim: SWIM[k] * FTBehaviour };
    for (const c of ['walk', 'trot', 'run']) { const v = cl[c]?.speed || sp[c] || b[c]; s[c] = min(v, b[c] * 1.6) * FTBehaviour; s.clips[c] = { speed: v * FTBehaviour, dur: cl[c]?.duration || ({ walk: 1.25, trot: .8, run: .6 })[c] * sqrt(b.sh / 4) }; }
    if (s.trot < s.walk * 1.5) s.trot = s.walk * 1.5; if (s.run < s.trot * 1.6) s.run = s.trot * 1.6;
    for (const c in cl) if (!s.clips[c]) s.clips[c] = { speed: (cl[c].speed || 0) * FTBehaviour, dur: cl[c].duration || 2 };
    s.names = {}; s.pick = n => s.names[n] ??= (FALL[n] || [n]).find(q => s.has.has(q)) || 'idle';
    s.Rw = s.L * .62; s.Rt = s.L * 1.6; s.chest = s.sh * .62; return s; };
  for (const k in SPECIES) { const j = raw[k] || raw[SPECIES[k].key] || {}, V = j.variants || {}, y = NAMES[k]?.y, first = V[NAMES[k]?.f] || V[NAMES[k]?.m] || Object.values(V)[0]; S[k] = build(k, j, j.clips || first?.clips || {}); S[k].variants = Object.fromEntries(Object.entries(V).map(([v, q]) => [v, build(k, j, q.clips || {}, q.shoulder)])); if (V[y]) S[k].variants[y].run = S[k].run * .95; }
  // which model stands for this animal: its own, else the nearest one there is, resized
  const model = a => { const V = a.s.variants, N = NAMES[a.sp] || { m: 'm', f: 'f', y: 'f' }, young = a.age !== 'adult' && a.age !== 'young', want = young ? N.y : N[a.sex]; a.variant = want; if (!Object.keys(V).length) return; const got = V[want] ? want : young && V[N.f] ? N.f : (V[N.m] ? N.m : Object.keys(V)[0]); if (got !== want && !young && a.sex === 'f' && got === N.m) a.scale *= .86; if (got !== want && young && got === N.m) a.scale *= .86; if (got === want && young) a.scale = clampBehaviour(a.scale / .5, .9, 1.4); a.variant = got; a.s = V[got]; };
  let now = 0, hour = 12, month = 6, days = 0, ids = 0, frame = 0, P = { x: 0, y: 0, vx: 0, vy: 0, noise: 0 }, pv = 0, wind = { x: 8, y: 3 }, day = sun(6), started = false, scanIn = 0, stats = { steers: 0, plans: 0, kills: 0, hunts: 0, drinks: 0, spawned: 0, forgotten: 0, stuck: 0 };
  const G = { head: new Int32Array(1024), next: new Int32Array(maxActive + 260), n: 0 }, NB = [];
  // ground under the feet: the land less what the trails have worn away
  const ht = carve && trails?.carve ? (x, y) => land.carve ? land.height(x, y) : land.height(x, y) - trails.carve(x, y) : (x, y) => land.height(x, y);
  const emit = (type, a, x) => { if (events.length < 64) events.push({ type, sp: a.sp, id: a.id, x: a.x, y: a.y, z: a.z, ...x }); };
  const isNight = () => hour < day.rise - .6 || hour > day.set + .6, since = (h, t) => ((h - t) % 24 + 24) % 24, near24 = (a, b) => { const d = abs(a - b) % 24; return min(d, 24 - d); };

  // ---------------------------------------------------------------- land questions
  function habitat(s, x, y) { const w = land.water(x, y); if (w.d < 1) return s.name === 'beaver' ? 1 : 0; const g = land.ground(x, y), H = s.hab; let v;
    if (g.sand > .6 && g.wet < .2) v = g.shelter > .5 ? H.savanna * .7 : H.dune; else if (g.wet > .76) v = H.marsh; else { const open = g.wet > .55 ? H.wet_prairie : H.prairie; v = g.shelter > .55 ? mix(H.savanna, H.forest, clampBehaviour((g.shelter - .55) / .3, 0, 1)) : mix(open, H.savanna, clampBehaviour((g.shelter - .15) / .4, 0, 1)); }
    if (w.d < 60) v = max(v || 0, (H.river || 0) * .8); return (v || 0) * (g.slope > .5 ? .3 : 1); }
  const deepFor = (s, x, y) => nav.depth(x, y) > s.chest;
  /** closest water's edge, walking down the distance field */
  function shoreNear(x, y, reach = 3200) { const down = (px, py) => { for (let i = 0; i < 46; i++) { const d = land.water(px, py).d; if (d < 3 && d > -9) return { x: px, y: py, d }; const e = min(30, max(4, abs(d) * .3)), gx = land.water(px + e, py).d - land.water(px - e, py).d, gy = land.water(px, py + e).d - land.water(px, py - e).d, l = hypot(gx, gy); if (l < 1e-3) return null; const k = clampBehaviour(d - 1, -60, 220) * (i > 30 ? .5 : .9); px -= gx / l * k; py -= gy / l * k; if (hypot(px - x, py - y) > reach) return null; } return null; };
    const a = down(x, y); if (a) return a; let b = null, bd = 1e9; for (let r = 700; r <= reach && !b; r += 600) for (let q = 0; q < 10; q++) { const t = down(x + sin(q * .628) * r, y + cos(q * .628) * r); if (t && hypot(t.x - x, t.y - y) < bd) { bd = hypot(t.x - x, t.y - y); b = t; } } return b; }
  const gradD = (x, y, e = 6) => { const gx = land.water(x + e, y).d - land.water(x - e, y).d, gy = land.water(x, y + e).d - land.water(x, y - e).d, l = hypot(gx, gy) || 1; return [gx / l, gy / l]; };
  /** a place to drink near (x,y): gentle bank, a ford or trail end when there is one. trueish result also carries the direction inland */
  function drinkPlace(b) { const s = b.s; let best = null, bs = 1e9; const sh = shoreNear(b.x, b.y); const C = []; if (sh) for (const o of [0, 120, -120, 260, -260]) { const g = gradD(sh.x, sh.y); const p = o ? shoreNear(sh.x - g[1] * o, sh.y + g[0] * o, 400) : sh; if (p) C.push([p, abs(o) * .4]); }
    for (const f of nav.fords) if (hypot(f.x - b.x, f.y - b.y) < 3000) { const p = shoreNear(f.x + (b.x - f.x) * .1, f.y + (b.y - f.y) * .1, 500); if (p) C.push([p, -350]); }
    for (const q of nav.drinks) if (hypot(q.x - b.x, q.y - b.y) < 2600 && (!q.users || q.users.includes(s.key))) { const p = shoreNear(q.x, q.y, 300); if (p) C.push([p, -500]); }
    for (const [p, bonus] of C) { const g = gradD(p.x, p.y), k = s.L + 14, rise = abs(land.height(p.x + g[0] * k, p.y + g[1] * k) - land.height(p.x, p.y)) / k, c = hypot(p.x - b.x, p.y - b.y) + bonus + rise * 900 + (hypot(p.x - P.x, p.y - P.y) < s.fid ? 1500 : 0); if (c < bs) { bs = c; best = { x: p.x, y: p.y, gx: g[0], gy: g[1] }; } }
    return best; }

  // ---------------------------------------------------------------- clips
  /** change clip with a cross fade; a fade already under way is allowed to settle first unless `now` */
  function setClip(a, name, fade = .5, urgent = false) { const c = a.s.pick(name); if (c === a.clip) return true; if (a.blend > .45 && !urgent) return false;
    const from = a.s.clips[a.clip], to = a.s.clips[c], gait = from?.speed && to?.speed; a.blendClip = a.clip; a.blendT = a.t; a.t = gait ? (a.t / from.dur % 1) * to.dur : name === 'dead' ? 0 : a.rng() * (to?.dur || 3) * (to?.speed ? 1 : .5);
    if (['lie', 'wallow', 'drink', 'dive', 'slap', 'call'].includes(c)) a.t = 0; a.clip = c; a.blend = 1; a.fade = 1 / fade; return true; }
  function animate(a, dt) { if (a.blend > 0) { a.blend = max(0, a.blend - dt * a.fade); const c = a.s.clips[a.blendClip]; a.blendT += c?.speed ? dt * a.v / (c.speed * a.scale) : dt; if (!a.blend) a.blendClip = null; }
    if (a.dead) { a.t = min(a.t + dt, a.s.clips[a.clip]?.dur || 2); return; }
    if (a.v > .3 && a.act !== 'wallow') { const s = a.s; let g;
      if (a.swimming) g = 'swim'; else { const v = a.v / a.scale ** .5, c = a.gait, up = 1.08, dn = .92, m1 = s.walk + (s.trot - s.walk) * .42, m2 = s.trot + (s.run - s.trot) * .33; g = v > m2 * (c === 'run' ? dn : up) ? 'run' : v > m1 * (c === 'walk' ? up : c === 'trot' ? dn : 1) ? 'trot' : 'walk'; a.gait = g; }
      setClip(a, g, g === 'run' ? .28 : .4, a.clip === 'lie' || !a.s.clips[a.clip]?.speed); const c = s.clips[a.clip]; a.t += c?.speed ? dt * a.v / (c.speed * a.scale) : dt; }
    else { a.gait = 'walk'; a.t += dt; if (a.pose) setClip(a, a.swimming && a.pose !== 'dive' && a.pose !== 'slap' ? 'swim' : a.pose, a.pose === 'lie' || a.clip === 'lie' ? 1.7 : a.pose === 'alert' ? .4 : .75); } }

  // ---------------------------------------------------------------- moving one body
  function go(a, x, y, v, arr = 0) { a.go = true; a.gx = x; a.gy = y; a.want = v; a.arr = arr || a.s.L * .35; a.path = null; a.best = 1e9; a.bestAt = now; if (a.clip === 'lie' || a.pose === 'lie') { a.lock = max(a.lock, now + (v > a.s.trot ? .8 : 1.8)); a.pose = 'idle'; if (a.clip === 'lie') setClip(a, 'idle', v > a.s.trot ? .8 : 1.7, true); } }
  function halt(a, pose) { a.go = false; a.path = null; if (pose) a.pose = pose; }
  function follow(a, path, lat = 0) { a.go = true; a.pAt = now; a.path = path; a.lat = lat; a.want = a.s.walk; if (a.clip === 'lie' || a.pose === 'lie') { a.lock = now + 1.8; a.pose = 'idle'; if (a.clip === 'lie') setClip(a, 'idle', 1.7, true); } }
  const gridKey = (i, j) => ((i * 73856093) ^ (j * 19349663)) & 1023;
  function buildGrid() { G.head.fill(-1); const n = min(list.length, G.next.length); for (let i = 0; i < n; i++) { const a = list[i], k = gridKey(floor(a.x / 32), floor(a.y / 32)); G.next[i] = G.head[k]; G.head[k] = i; } G.n = n; }
  function neighbours(a, r) { NB.length = 0; const i0 = floor((a.x - r) / 32), i1 = floor((a.x + r) / 32), j0 = floor((a.y - r) / 32), j1 = floor((a.y + r) / 32); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = G.head[gridKey(i, j)]; k >= 0 && k < G.n; k = G.next[k]) { const o = list[k]; if (!o || o === a || o.hidden) continue; const dx = o.x - a.x, dy = o.y - a.y; if (dx * dx + dy * dy < r * r && floor(o.x / 32) === i && floor(o.y / 32) === j) NB.push(o); } return NB; }
  const blocked = (a, x, y) => { if (a.wade) return false; const w = land.water(x, y); if (a.aqua) return w.d > -1.2; if (w.d > -2) return false; return w.level - land.height(x, y) > a.s.chest * a.scale * .9; };

  function steer(a, dt, tier) {
    stats.steers++; const s = a.s, fx = sin(a.h), fy = cos(a.h); let vT = 0, wT = 0;
    if (a.go && now >= a.lock) {
      let gx = a.gx, gy = a.gy, v = a.want, last = true;
      if (a.path) { const p = a.path; let i = clampBehaviour(floor(a.fs / STEP), 0, p.n - 1), bd = 1e9, bi = i; for (let k = max(0, i - 2); k <= min(p.n - 1, i + 5); k++) { const d = (p.x[k] - a.x) ** 2 + (p.y[k] - a.y) ** 2; if (d < bd) { bd = d; bi = k; } } a.off = sqrt(bd); if (a.off < 40 && bi * STEP > a.fs) { a.fs = bi * STEP; a.pAt = now; } if (a.v > .5 && now - (a.pAt || 0) > 9 + STEP * 2 / max(.6, a.v)) { a.fs = min(p.len, a.fs + STEP * 2); a.pAt = now; stats.stuck++; } const look = clampBehaviour(a.v * 1.3, max(13, s.L * 1.1), 40), j = min(p.n - 1, bi + max(1, Math.round(look / STEP))), q = min(p.n - 1, j + 1), tx = p.x[q] - p.x[max(0, q - 2)], ty = p.y[q] - p.y[max(0, q - 2)], tl = hypot(tx, ty) || 1; gx = p.x[j] + ty / tl * a.lat; gy = p.y[j] - tx / tl * a.lat; last = j >= p.n - 1; if (last && bi >= p.n - 2) { a.go = false; a.done = true; } }
      let dx = gx - a.x, dy = gy - a.y, d = hypot(dx, dy) || 1e-3;
      if (last && d < a.arr) { a.go = false; a.done = true; }
      else {
        if (last && !a.keep) v = min(v, max(s.walk * .45, sqrt(2 * s.dec * .3 * max(0, d - a.arr * .6))));
        let ux = dx / d, uy = dy / d, brake = 1;
        if (tier < 2) { const R = s.L * 1.5 + a.v * .5; for (const o of neighbours(a, R)) { const ox = o.x - a.x, oy = o.y - a.y, od = hypot(ox, oy) || .1, ahead = (ox * fx + oy * fy) / od, side = (ox * fy - oy * fx) / od, clear = (s.L + o.s.L) * .5; if (o === a.prey) continue;
            if (ahead > .3) { const k = clampBehaviour(1 - (od - clear * .5) / R, 0, 1) * (a.aqua ? .25 : o.band !== a.band ? 2.2 : o.v > .5 ? .6 : 1.3), sg = side > -.08 ? 1 : -1; ux -= fy * sg * k * ahead; uy += fx * sg * k * ahead; if (od < clear * 1.15 && abs(side) < .55) brake = min(brake, o.v > .4 ? clampBehaviour(o.v / max(.5, a.v) * .85, .15, 1) : a.id < o.id || !o.go ? .45 : .25); }
            else if (od < clear * .8) { ux -= ox / od * .4; uy -= oy / od * .4; } } }
        if (obstacles && tier < 2) { const R = 10 + a.v * 1.2, hits = obstacles(a.x + fx * R * .5, a.y + fy * R * .5, R * .7); if (hits) for (const o of hits) { const X = o.x ?? o[0], Y = o.y ?? o[1], r = (o.r ?? o[2] ?? 1) + s.wid * .75, ox = X - a.x, oy = Y - a.y, al = ox * ux + oy * uy, sd = ox * uy - oy * ux; if (al > -r && al < R && abs(sd) < r) { const k = (r - abs(sd)) / r * 1.6 * (1 - max(0, al) / R) + .3, sg = sd >= 0 ? 1 : -1; const px = ux, py = uy; ux += -py * sg * k; uy += px * sg * k; if (al < r + 3 && al > 0) brake = min(brake, .55); } } }
        // keep clear of the visitor's own body
        { const ox = P.x - a.x, oy = P.y - a.y, od = hypot(ox, oy); if (od < 16 + s.L && !a.charge && od > .1) { ux -= ox / od * 1.5; uy -= oy / od * 1.5; } }
        let des = atan2(ux, uy);
        if (a.path && a.off < 25 || a.wade) a.side = 0; else { const L = max(s.L * 1.2, a.v * 1.1); if (blocked(a, a.x + sin(des) * L, a.y + cos(des) * L) || a.side && now < a.sideT) { let free = null; const sg = a.side || (blocked(a, a.x + sin(des + .7) * L, a.y + cos(des + .7) * L) ? -1 : 1); for (let k = 1; k < 8 && free === null; k++) for (const q of [sg, -sg]) { const t = des + q * k * .42; if (!blocked(a, a.x + sin(t) * L, a.y + cos(t) * L)) { if (!a.side || q === a.side || k > 5) { free = t; if (now > a.sideT) { a.side = q; a.sideT = now + 5; } break; } } } if (free !== null) des = free; else a.wade = nav.depth(a.x, a.y) > s.chest; } else if (now > a.sideT) a.side = 0; }
        const err = wrap(des - a.h), ae = abs(err), R = a.v > s.trot ? max(s.Rt, a.v * a.v / s.lat) : s.Rw; wT = clampBehaviour(err * 2.6, -3, 3);
        // a goal inside the turning circle cannot be reached by turning harder: carry on straight, then come round
        if (d < 2.2 * R && ae > .7) { const cx = a.x + fy * R * (err > 0 ? 1 : -1), cy = a.y - fx * R * (err > 0 ? 1 : -1); if (hypot(gx - cx, gy - cy) < R * .92) { wT = 0; v = min(v, s.walk); } }
        vT = max(v * (1 - .72 * clampBehaviour((ae - .35) / 1.8, 0, 1)), min(v, s.walk * .55)) * brake; if (a.swimming) vT = min(vT, s.swim); else { const e = nav.depth(a.x, a.y); if (e > .8) vT = min(vT, mix(s.run, s.walk, clampBehaviour(e / s.chest, 0, 1))); }
        // nobody stands and pushes: if no nearer for a while, step aside, then give the errand up
        if (!a.path || a.off > 40) { if (d < a.best - 2) { a.best = d; a.bestAt = now; } else if (now - a.bestAt > (a.keep ? 10 : 12) + 40 / max(1, v)) { stats.stuck++; a.bestAt = now; a.best = 1e9; if (a.path) { a.fs = min(a.path.len, a.fs + 24); a.tries = (a.tries || 0) + 1; } else { a.go = false; a.done = true; a.gave = true; } } } } }
    a.vT = a.go ? vT : 0; a.wT = a.go ? wT : 0;
    // body on the ground, or afloat
    const w = land.water(a.x, a.y); let e = 0; a.wd = w.d;
    if (tier === 0) { const k = s.L * .3 * a.scale, hf = ht(a.x + fx * k, a.y + fy * k), hb = ht(a.x - fx * k, a.y - fy * k), m = s.wid * .5 * a.scale, hr = ht(a.x + fy * m, a.y - fx * m), hl = ht(a.x - fy * m, a.y + fx * m); a.zT = (hf + hb) / 2; a.pT = clampBehaviour(Math.atan((hf - hb) / (2 * k)), -.55, .55); a.rT = clampBehaviour(Math.atan((hl - hr) / (2 * m)) * .55, -.3, .3); }
    else { a.zT = ht(a.x, a.y); if (tier === 1) { const n = land.normal(a.x, a.y); a.pT = clampBehaviour(-(n[0] * fx + n[1] * fy) / n[2], -.5, .5); a.rT = clampBehaviour((n[0] * fy - n[1] * fx) / n[2] * .55, -.3, .3); } else a.pT = a.rT = 0; }
    if (w.d < 0) { e = w.level - a.zT; const fl = w.level - s.chest * a.scale * (s.name === 'beaver' ? .55 : 1.12); if (s.name === 'beaver' ? e > .55 * s.sh * a.scale : e > s.chest * a.scale) { a.swimming = true; a.zT = max(a.zT, fl); a.pT = .06; a.rT = 0; } else if (e < s.chest * a.scale * .9) a.swimming = false; a.wet = max(a.wet, clampBehaviour(e / (s.sh * a.scale), 0, 1)); } else a.swimming = false;
    a.dep = max(0, e); if (a.under) a.zT = max(a.zT + .4, w.level - 3.5 * a.under - .6); const lean = a.v > s.walk ? Math.atan(a.v * a.w / 32.2) * .5 : 0; a.rT += clampBehaviour(lean, -.25, .25);
    // the slope under the body, so z can be carried between looks
    a.slope = a.swimming ? 0 : Math.tan(a.pT); if (tier < 2) apart(a, dt); }

  /** bodies never pass through each other: two circles a body, only a walking animal gives way */
  function apart(a, dt) { if (a.v < .2 || a.dead) return; const s = a.s, k = .25 * s.L * a.scale, r = s.wid * .55 * a.scale, fx = sin(a.h) * k, fy = cos(a.h) * k; for (const o of neighbours(a, s.L + 6)) { if (o === a.prey) continue; const ok = .25 * o.s.L * o.scale, or = o.s.wid * .55 * o.scale, gx = sin(o.h) * ok, gy = cos(o.h) * ok; for (const p of [1, -1]) for (const q of [1, -1]) { const dx = a.x + p * fx - o.x - q * gx, dy = a.y + p * fy - o.y - q * gy, d = hypot(dx, dy) || .01, pen = r + or - d; if (pen > 0) { const m = min(pen, max(1.2, a.v * .45) * dt); a.x += dx / d * m; a.y += dy / d * m; if ((dx * fx + dy * fy) * p < 0 || p > 0) a.v *= 1 - min(.5, dt * 3); } } } }

  function integrate(a, dt) { const s = a.s; if (a.dead) return; const dv = a.vT - a.v; a.v += clampBehaviour(dv, -s.dec * dt, s.acc * dt); if (a.v < .05 && !a.vT) { a.v = 0; a.w = 0; }
    const R = a.v <= s.walk ? s.Rw : mix(s.Rw, s.Rt, min(1, (a.v - s.walk) / (s.trot - s.walk))), wm = a.v < .05 ? 0 : min(a.v / R, s.lat / a.v); a.w += clampBehaviour(a.wT - a.w, -5 * dt, 5 * dt); a.w = clampBehaviour(a.w, -wm, wm); a.h += a.w * dt; if (a.h > PI) a.h -= TAUBehaviour; else if (a.h < -PI) a.h += TAUBehaviour;
    if (a.v) { const l = a.v * dt; a.x += sin(a.h) * l; a.y += cos(a.h) * l; a.z += a.slope * l; a.zT += a.slope * l; a.odo += l; }
    const k = min(1, dt * 7); a.z += (a.zT - a.z) * k; a.pitch += (a.pT - a.pitch) * k * .8; a.roll += (a.rT - a.roll) * k * .6; if (a.wet > 0 && !a.dep) a.wet = max(0, a.wet - dt / 900); }

  // ---------------------------------------------------------------- bands
  const SEASON = () => month === 12 || month < 3 ? 0 : month < 6 ? 1 : month < 9 ? 2 : 3;
  function newAnimal(b, o) { const s = b.s, r = b.rng; const a = { id: ++ids, sp: s.name, variant: o.sex || 'f', x: b.x, y: b.y, z: 0, h: r() * TAUBehaviour - PI, pitch: 0, roll: 0, clip: 'idle', t: r() * 2, blendClip: null, blendT: 0, blend: 0, scale: 1, wet: 0, look: 0, age: 'adult', antlers: 0, dead: false, hidden: false, carry: false,
      s, band: b, rng: r, v: 0, w: 0, vT: 0, wT: 0, zT: 0, pT: 0, rT: 0, slope: 0, go: false, gx: 0, gy: 0, want: 0, arr: 3, path: null, fs: 0, lat: 0, off: 0, lock: 0, side: 0, sideT: 0, best: 1e9, bestAt: 0, wade: false, act: '', until: 0, pose: 'idle', gait: 'walk', fade: 2, dep: 0, wd: 99, odo: 0, under: 0, steerIn: r() * .1, thinkIn: r() * .5, mom: null, calves: 0, ...o }; list.push(a); b.m.push(a); return a; }

  function populate(b) { const n = b.s.name, r = b.rng, F = (k, o) => { for (let i = 0; i < k; i++) newAnimal(b, typeof o === 'function' ? o(i) : { ...o }); };
    const adult = (sex, base) => ({ sex, scale: base * (.95 + r() * .1) });
    if (n === 'bison') { const rut = month === 7 || month === 8; if (b.bulls) { F(1 + floor(r() * 3), () => adult('m', 1)); } else { const c = b.size ? max(2, Math.round(b.size * .58)) : floor((5 + r() * r() * 17) * crowd); if (b.size && !rut) F(1 + floor(c * .08), () => adult('m', 1)); F(c, () => adult('f', 1)); F(1 + floor(c * .2), () => ({ ...adult('m', .9), age: 'young' })); if (rut) F(1 + floor(c / 6), () => adult('m', 1)); const born = month >= 5 ? month - 4.5 : month + 7.5; for (const m of b.m.filter(a => a.sex === 'f')) if (r() < .55) { m.calves = 1; newAnimal(b, { sex: r() < .5 ? 'm' : 'f', variant: 'f', age: 'calf', mom: m, scale: clampBehaviour(.42 + born * .035, .42, .8) }); } } }
    else if (n === 'elk') { const rut = month === 9 || month === 10, ant = month >= 8 || month <= 3 ? 1 : month === 4 ? 0 : (month - 4) / 4; if (b.bulls) F(1 + floor(r() * 4), () => ({ ...adult('m', 1), antlers: ant })); else { const c = 4 + floor(r() * r() * 13); F(c, () => adult('f', 1)); if (rut || r() < .25) F(1, () => ({ ...adult('m', 1), antlers: ant, lord: rut })); for (const m of b.m.filter(a => a.sex === 'f')) if (r() < .5 && month !== 6) newAnimal(b, { sex: 'f', age: 'calf', mom: m, scale: clampBehaviour(.5 + (month >= 7 ? month - 6 : month + 6) * .04, .5, .88) }); } }
    else if (n === 'deer') { const ant = month >= 8 || month === 1 ? 1 : month < 4 ? 0 : (month - 3) / 5; if (b.bulls) F(1 + floor(r() * 2.6), () => ({ ...adult('m', 1), antlers: ant })); else { F(1 + floor(r() * r() * 4 + (month === 12 || month < 4 ? 2 : 0)), () => adult('f', 1)); if (month === 11) F(1, () => ({ ...adult('m', 1), antlers: ant, lord: true })); if (month >= 7 || month < 4) for (const m of b.m.filter(a => a.sex === 'f')) for (let i = 0; i < 2; i++) if (r() < .55) newAnimal(b, { sex: 'f', age: 'fawn', mom: m, scale: clampBehaviour(.5 + (month >= 7 ? month - 6 : month + 6) * .045, .5, .9) }); } }
    else if (n === 'wolf') { F(4 + floor(r() * 5), i => ({ ...adult(i % 2 ? 'f' : 'm', i < 2 ? 1 : .93) })); b.hunger = .3 + r() * .7; }
    else if (n === 'bear') { const sow = month !== 6 && r() < .35; F(1, adult(sow || r() < .5 ? 'f' : 'm', 1)); if (sow) F(1 + floor(r() * 2), { sex: 'f', age: 'cub', mom: b.m[0], scale: month < 7 ? .42 : .55 }); }
    else if (n === 'beaver') F(2 + floor(r() * 4), i => ({ sex: i % 2 ? 'f' : 'm', scale: i < 2 ? 1 : .75 }));
    if (b.lost) for (let i = 0; i < b.lost && b.m.length > 2; i++) { const a = b.m.pop(); list.splice(list.indexOf(a), 1); }
    for (const a of b.m) { if (!a.sex) a.sex = 'f'; model(a); a.base = a.scale; } b.lead = b.m.find(a => a.sex === 'f' && a.age === 'adult') || b.m[0]; if (n === 'elk' && b.lead) b.lead = b.m[0]; }

  const homes = new Map(); let scanN = 0; const visibleGround = (x, y) => { const dx = x - P.x, dy = y - P.y, z0 = land.height(P.x, P.y) + 5.5, z1 = land.height(x, y) + 5; for (let i = 1; i < 12; i++) { const t = i / 12; if (land.height(P.x + dx * t, P.y + dy * t) > mix(z0, z1, t)) return false; } return true; };
  function scan() { if (!started || (scanN++ & 7) === 0) nav.refresh(P.x, P.y);
    // herds with a place of their own (herds.json); they come before the scattered ones
    herds.forEach((q, i) => { const key = 'herd' + i; if (seen.get(key) || only && !only.includes(q.kind) || !S[q.kind]) return; const mem = memory.get(key), at = mem && now - mem.at < 900 ? mem : { x: q.at[0], y: q.at[1] }, d = hypot(at.x - P.x, at.y - P.y); if (d > spawnRadius || started && d < 500) return; seen.set(key, spawnBand(key, q.kind, { x: at.x, y: at.y, bulls: false, size: q.size }, i + 7001, 11, SEASON(), mem)); });
    const c0 = floor((P.x - spawnRadius) / CELL), c1 = floor((P.x + spawnRadius) / CELL), r0 = floor((P.y - spawnRadius) / CELL), r1 = floor((P.y + spawnRadius) / CELL), se = SEASON();
    for (let i = c0; i <= c1; i++) for (let j = r0; j <= r1; j++) for (const k in S) { if (only && !only.includes(k)) continue; const key = i + ',' + j + ',' + k; if (seen.has(key)) continue;
      const hk = key + ',' + month; let c = homes.get(hk); if (c === undefined) { if (homes.size > 1500) homes.clear(); c = cellHome(i, j, k, se); homes.set(hk, c); } if (!c) { seen.set(key, 0); continue; } const mem = memory.get(key); if (mem && now - mem.at < 900) { c = { ...c, x: mem.x, y: mem.y }; }
      const d = hypot(c.x - P.x, c.y - P.y); if (d > spawnRadius) continue; if (mem?.gone) { seen.set(key, 0); continue; } if (started ? d < hideRadius && visibleGround(c.x, c.y) || d < 500 : d < 320) continue; if (list.length > maxActive - 14) return;
      seen.set(key, spawnBand(key, k, c, i, j, se, mem)); }
    for (const [k, b] of seen) if (!b && k[0] !== 'h') { const [i, j] = k.split(','); if (abs((+i + .5) * CELL - P.x) > spawnRadius + 2 * CELL || abs((+j + .5) * CELL - P.y) > spawnRadius + 2 * CELL) seen.delete(k); } }
  /** same place, same season, same animals */
  function cellHome(i, j, k, se) { const s = S[k], r = rng(hash(seed, i * 7919, j * 104729, Object.keys(SPECIES).indexOf(k) * 31 + se)); if (k === 'bear' && (month === 12 || month < 4)) return null;
    if (k === 'beaver') { const L = trails?.places?.filter(p => (p.kind === 'lodge' || p.kind === 'dam') && floor(p.x / CELL) === i && floor(p.y / CELL) === j); if (L?.length) { const p = L.find(q => q.kind === 'lodge') || L[0]; return { x: p.x, y: p.y, r }; } if (r() > s.dens * abundance) return null; const p = shoreNear((i + r()) * CELL, (j + r()) * CELL, CELL * .7); if (!p) return null; const w = land.water(p.x, p.y), g = gradD(p.x, p.y); if (land.water(p.x - g[0] * 12, p.y - g[1] * 12).d > -8) return null; const lv = w.level, e = lv - land.height(p.x - g[0] * 14, p.y - g[1] * 14); return e > 1.8 && lv > 1 ? { x: p.x, y: p.y, r } : null; }
    const roll = r(); let best = 0, bx = 0, by = 0, sum = 0; if (roll > s.dens * abundance) return null; for (let q = 0; q < 6; q++) { const x = (i + r()) * CELL, y = (j + r()) * CELL, h = habitat(s, x, y); sum += h / 6; if (h > best && land.water(x, y).d > 40) { best = h; bx = x; by = y; } }
    return best && roll < s.dens * abundance * (sum * .5 + best * .5) ? { x: bx, y: by, r, bulls: r() < (k === 'bison' ? .35 : k === 'elk' ? .3 : k === 'deer' ? .4 : 0) && !(k === 'elk' && (month === 9 || month === 10)) } : null; }

  function spawnBand(key, k, c, i, j, se, mem) { const s = S[k], r = rng(hash(seed, i, j * 17, k.length * 101 + k.charCodeAt(2) + se)); const b = { key, s, sp: k, rng: r, m: [], x: c.x, y: c.y, hx: c.x, hy: c.y, bulls: c.bulls, size: c.size, state: 'graze', since: now, until: 0, gh: r() * TAUBehaviour, cx: c.x, cy: c.y, lost: mem?.lost || 0, hab: mem?.hab ?? (c.size ? CALM : 0), rumen: r(), thirst: .2 + r() * .4, tired: 0, hunger: 0, thinkIn: r() * .5, sentry: null, sentryT: 0, threat: 0, plan: 0, watch: 0, kills: 0 };
    populate(b); if (!b.m.length) return 0; bands.push(b); stats.spawned++; b.R = s.sp * .75 * sqrt(b.m.length) + 4; if (k === 'beaver') { startBeaver(b); return b; }
    const rest = k === 'wolf' ? !(hour > day.set - 1 || hour < day.rise + 1.5) : restless() < .35 && r() < .75 && !c.size; b.state = rest ? 'bed' : 'graze'; if (c.size) b.rumen *= .15; if (rest) b.rumen = .5 + r() * .5; b.until = now + 60;
    const put = []; for (const a of b.m) { for (let q = 0; q < 40; q++) { const R = (a.mom ? 9 : b.R * (rest ? .7 : 1)) * sqrt(r()) + (a.mom ? 7 : q * .8), t = r() * TAUBehaviour, x = (a.mom ? a.mom.x : b.x) + sin(t) * R, y = (a.mom ? a.mom.y : b.y) + cos(t) * R; if (land.water(x, y).d < 8 || put.some(o => hypot(o[0] - x, o[1] - y) < s.L * 1.15) || obstacles && hitObstacle(x, y, s.wid)) continue; a.x = x; a.y = y; break; } put.push([a.x, a.y]); a.zT = a.z = ht(a.x, a.y); a.h = b.gh + (r() - .5) * 2.4; a.h = wrap(a.h); if (rest && r() < .8) { a.act = 'lie'; a.pose = 'lie'; a.clip = s.pick('lie'); a.until = now + 100 + r() * 600; } else { a.act = 'graze'; a.pose = k === 'wolf' ? 'idle' : 'graze'; a.clip = s.pick(a.pose); a.until = now + r() * s.stay[1]; } a.gx = a.x; a.gy = a.y; }
    return b; }
  const hitObstacle = (x, y, r) => { const h = obstacles(x, y, r + 1); if (h) for (const o of h) if (hypot((o.x ?? o[0]) - x, (o.y ?? o[1]) - y) < (o.r ?? o[2] ?? 1) + r) return true; return false; };
  function dropBand(b, gone) { const i = bands.indexOf(b); if (i < 0) return; bands.splice(i, 1); if (memory.size > 300) memory.delete(memory.keys().next().value); memory.set(b.key, { x: b.x, y: b.y, at: now, hab: b.hab, lost: b.lost, gone }); for (const a of b.m) { const k = list.indexOf(a); if (k >= 0) list.splice(k, 1); } seen.delete(b.key); if (gone) seen.set(b.key, 0); stats.forgotten++; }

  /** how ready animals are to be up and about, 0..1: peaks around sunrise and sunset, damped by heat and storms */
  function restless() { const a = exp(-((near24(hour, day.rise + .7) / 1.9) ** 2)), b = exp(-((near24(hour, day.set - .6) / 2.1) ** 2)), hot = (month >= 6 && month <= 8) && hour > 11 && hour < 16 ? .15 : 0; return clampBehaviour(max(a, b) + (isNight() ? .1 : .28 - hot) - (P.storm || 0) * .4, 0, 1); }

  const centre = b => { let x = 0, y = 0, n = 0, far = 0; for (const a of b.m) if (!a.dead) { x += a.x; y += a.y; n++; } if (n) { b.x = x / n; b.y = y / n; } for (const a of b.m) if (!a.dead) far = max(far, hypot(a.x - b.x, a.y - b.y)); b.far = far; b.n = n; };

  /** send the band along the trails to (x,y); `then` names the state on arrival. Animals leave one after another and fall into line. */
  function travel(b, x, y, then, gait = 'walk') { if (b.plan) return; b.plan = 1; stats.plans++; const L = b.lead, sx = L.x, sy = L.y, ready = p => { b.plan = 0; if (!p || b.state === 'flee' || b.state === 'stand' || !bands.includes(b)) { b.next = null; b.failT = now + 30; return; } const s = b.s, seenA = new Set(), O = []; const trace = b.sp === 'bison' && b.n > 9 ? 3 : 1;
        const proj = a => { let bd = 1e9, bi = 0; for (let i = 0; i < min(p.n, 50); i += 2) { const d = hypot(p.x[i] - a.x, p.y[i] - a.y); if (d < bd) { bd = d; bi = i; } } a.join = bi * STEP; a.jd = bd; }; for (const a of b.m) proj(a);
        const own = b.m.filter(a => !a.dead && !a.mom && a !== L).sort((a, c) => (a.sex === 'm' ? 1 : 0) * 60 - (c.sex === 'm' ? 1 : 0) * 60 + (a.jd - a.join) - (c.jd - c.join)); for (const a of [L, ...own]) { if (seenA.has(a)) continue; O.push(a); for (const c of b.m) if (c.mom === a && !c.dead) O.push(c); } for (const a of b.m) if (!a.dead && !O.includes(a)) O.push(a);
        b.path = p; b.order = O; b.gait = gait; b.state = 'travel'; b.then = then; b.since = now; b.next = null; O.forEach((a, i) => { a.rank = i; a.fs = 0; a.done = false; a.act = i ? 'wait' : 'file'; a.until = now + 1e9; a.lat = trace > 1 ? (i % 3 - 1) * 5.5 + (a.rng() - .5) * 1.2 : (a.rng() - .5) * .8; a.col = trace; }); if (b.lead.act === 'file') follow(b.lead, p, trace > 1 ? 0 : b.lead.lat); };
    if (hypot(x - sx, y - sy) < 60) { ready(makePath([[sx, sy], [x, y]], 0)); return; }
    let r = null; if (trails?.route) { try { r = nav.checkRoute(trails.route([sx, sy], [x, y], b.s.key), sx, sy, x, y); } catch { r = null; } } if (r && trails.at) { let on = 0, n = 0; for (let i = 0; i < r.n; i += 5, n++) { const t = trails.at(r.x[i], r.y[i]); if (t && t.d < t.width / 2 + 8) on++; } if (on < n * .3 && n > 9) r = null; } if (r) ready(r); else nav.find(sx, sy, x, y, ready); }

  function thinkTravel(b) { const s = b.s, p = b.path, O = b.order, gap = (s.gap * (O[0].col || 1) / ((O[0].col || 1) > 1 ? 2.6 : 1)), base = b.gait === 'trot' ? s.trot : s.walk; let prev = null, done = 0, alive = 0;
    for (const a of O) { if (a.dead) continue; alive++; if (a.act === 'there') { done++; prev = null; continue; } const lim = prev ? prev.fs - gap * (a.mom ? .6 : 1) : 1e9;
      if (a.act === 'wait') { a.fs = 0; if (!prev || lim > a.join) { a.act = 'file'; a.fs = a.join; a.tries = 0; follow(a, p, a.lat); } else if (!a.go && a.pose === 'lie' && lim > a.join - 90) { a.pose = 'idle'; a.lock = now + 1.8; } }
      else { const lag = prev ? lim - a.fs : 0; a.want = !prev ? base * (b.stretch > gap * O.length * 1.9 ? .72 : 1) : clampBehaviour(base * (1 + lag * .035), base * .3, lag > 90 ? s.trot : base * 1.16); if (prev && lag < -gap * .6) a.want = min(a.want, max(0, prev.v * .6)); if (a.done || a.fs > p.len - 10 - min(140, a.rank * gap * .32) * (b.then === 'graze' || b.then === 'bed' ? 1 : .55)) { a.act = 'there'; halt(a, 'idle'); a.until = now; done++; } }
      if (a.act === 'file') prev = a; }
    const last = O.filter(a => !a.dead).at(-1); b.stretch = O[0].fs - (last?.act === 'file' ? last.fs : 0); if (done === alive || done > alive * .6 && now - b.since > p.len / base * 1.6 + 120 || now - b.since > p.len / base * 3 + 400) arrive(b); }

  function arrive(b) { const t = b.then; b.path = null; centre(b); b.cx = b.x; b.cy = b.y; if (t === 'water') { if (!b.site || hypot(b.site.x - b.lead.x, b.site.y - b.lead.y) > 700) return setState(b, 'graze'); startWater(b); } else { if (b.goalC) { b.cx = b.goalC[0]; b.cy = b.goalC[1]; b.goalC = null; } setState(b, t); } }
  function setState(b, st) { b.state = st; b.since = now; b.path = null; for (const a of b.m) if (!a.dead && a.act !== 'graze') { a.until = min(a.until, now + a.rng() * 3); if (!a.go) a.act = ''; a.keep = false; a.charge = 0; } if (st === 'graze' || st === 'bed') { b.R = b.s.sp * (st === 'bed' ? .5 : .78) * sqrt(b.n || b.m.length) + 4; } }

  function startWater(b) { const s = b.s, W = b.site, n = min(14, b.m.length), sp = s.wid * 2.4 + 2.5, sites = []; for (let k = 0; k < n * 2 && sites.length < n; k++) { const o = (k % 2 ? 1 : -1) * ceil2(k) * sp; let x = W.x - W.gy * o, y = W.y + W.gx * o; for (let i = 0; i < 3; i++) { const g = gradD(x, y), d = land.water(x, y).d - s.L * .42; x -= g[0] * d; y -= g[1] * d; } if (land.water(x, y).d < 0 || sites.some(q => hypot(q.x - x, q.y - y) < sp * .8) || abs(land.height(x, y) - land.water(x, y).level) > 3.5 || obstacles && hitObstacle(x, y, s.wid)) continue; const g = gradD(x, y); sites.push({ x, y, gx: g[0], gy: g[1], a: null }); }
    if (!sites.length) { b.thirst = .3; return setState(b, 'graze'); } b.sites = sites; b.state = 'water'; b.since = now; for (const a of b.m) { a.act = 'thirsty'; a.drunk = false; a.until = now; a.phase = 0; } }

  function thinkWater(b) { let left = 0; for (const a of b.m) { if (a.dead) continue; if (!a.drunk) left++; if (a.act === 'thirsty') { if (a.go) continue; const q = b.sites.filter(q => !q.a).sort((u, v) => hypot(u.x - a.x, u.y - a.y) - hypot(v.x - a.x, v.y - a.y))[0]; if (q) { q.a = a; a.site = q; a.act = 'toShore'; go(a, q.x + q.gx * (a.s.L * 1.5), q.y + q.gy * (a.s.L * 1.5), a.s.walk, a.s.L * .5); } else if (now > a.until) { a.pose = a.rng() < .3 ? 'alert' : 'idle'; a.until = now + 5 + a.rng() * 9; } }
        else if (a.act === 'toShore' && !a.go) { a.act = 'edge'; go(a, a.site.x, a.site.y, a.s.walk * .7, a.s.L * .3); } else if (a.act === 'edge' && !a.go) { if (a.wd > a.s.L * .9 && (a.phase = (a.phase || 0) + 1) < 3) { go(a, a.site.x - a.site.gx * 2, a.site.y - a.site.gy * 2, a.s.walk * .6, a.s.L * .25); } else { a.act = 'drink'; a.pose = 'drink'; a.until = now + 35 + a.rng() * 70; stats.drinks++; } }
        else if (a.act === 'drink') { if (now > a.until) { a.drunk = true; a.site.a = null; a.act = 'loiter'; const t = 45 + a.rng() * 80, g = a.site, o = (a.rng() - .5) * 90; go(a, g.x + g.gx * t - g.gy * o, g.y + g.gy * t + g.gx * o, a.s.walk * .85, 6); } else if (a.pose === 'drink' && a.rng() < .02) a.pose = 'alert'; else if (a.pose === 'alert' && a.rng() < .2) a.pose = 'drink'; }
        else if (a.act === 'loiter' && !a.go && now > a.until) { a.pose = a.rng() < .5 ? 'graze' : 'idle'; a.until = now + 8 + a.rng() * 25; } }
    if (!left && b.m.every(a => !a.go || a.dead) || now - b.since > 900) { b.thirst = 0; b.sites = null; centre(b); b.cx = b.x; b.cy = b.y; roam(b); } }

  /** pick new ground: good forage, near home range, not on top of the visitor */
  function roam(b, then = 'graze', lo = 350, hi = 1300) { let best = -1, bx = 0, by = 0; const beds = then === 'bed' && trails?.places ? trails.places.filter(p => p.kind === 'bed' && abs(p.x - b.x) < hi && abs(p.y - b.y) < hi && (!p.users || p.users.includes(b.s.key))) : []; const tr = trails?.near && trails.points ? trails.near(b.x, b.y, 700).paths : []; for (let q = 0; q < 8 + min(6, beds.length); q++) { const t = b.rng() * TAUBehaviour, d = mix(lo, hi, b.rng()), B = beds[q - 8]; let x = B ? B.x : b.x + sin(t) * d, y = B ? B.y : b.y + cos(t) * d;
      // most moves lead along a path they already know, to ground beside it
      if (tr.length && !B && q > 1) { const L = trails.points(tr[floor(b.rng() * min(4, tr.length))].path), p = L[floor(b.rng() * L.length)], f = hypot(p[0] - b.x, p[1] - b.y); if (f > lo && f < hi * 1.4) { x = p[0] + sin(t) * (25 + d * .08); y = p[1] + cos(t) * (25 + d * .08); } } let v = habitat(b.s, x, y) * (.7 + b.rng() * .6) - hypot(x - b.hx, y - b.hy) / 9000; if (hypot(x - P.x, y - P.y) < b.s.fid) v -= .5; if (then === 'bed') { const g = land.ground(x, y); v += (b.sp === 'bison' ? 0 : g.shelter * .7) + (B ? .5 : 0); } if (land.water(x, y).d < 60) v -= 1; else if (v > best - .45 && trails?.near) { const q = trails.near(x, y, 170); if ((q.paths || q).length) v += .4; } if (v > best) { best = v; bx = x; by = y; } } if (best < 0) return setState(b, then); b.goalC = [bx, by]; travel(b, bx, by, then); if (b.state === 'water') b.state = 'graze'; }

  // ---- alarm
  /** 0..1+: how close the visitor feels. 1 = time to go. Fast, loud, upwind and straight at you all count; a slow quiet familiar visitor hardly does. */
  function alarm(b, x, y) { const s = b.s, dx = x - P.x, dy = y - P.y, flat = hypot(dx, dy), d = hypot(flat, (P.up || 0) * 1.5); if (d > s.fid * 5) return 0; const u = dx / (flat || 1), v = dy / (flat || 1), app = (P.vx || 0) * u + (P.vy || 0) * v, ws = hypot(wind.x, wind.y) || 1e-3, down = (wind.x * u + wind.y * v) / ws, sp = pv < .5 ? .5 : pv < 5.5 ? .72 : pv < 12 ? 1.05 : 1.45;
    let f = s.fid * sp * (1 + .8 * clampBehaviour(P.noise || 0, 0, 1)) * (app > 1 ? 1.12 : app < -1 ? .82 : 1) * (1 + (down > 0 ? .45 * down : .2 * down) * min(1, ws / 7)); if (b.bulls) f *= .8; if (b.shelter > .5) f *= .76; f *= 1 - .78 * max(b.hab, harmony * .6, b.size ? CALM : 0); return f / max(8, d); }
  function flee(b, fx, fy, k = 1) { const s = b.s; centre(b); let best = -1e9, bt = 0; const away = atan2(b.x - fx, b.y - fy); for (let q = -4; q <= 4; q++) { const t = away + q * .36; let v = cos(q * .36) * 1.4; for (const d of [120, 280, 480]) { const x = b.x + sin(t) * d, y = b.y + cos(t) * d; if (deepFor(s, x, y)) v -= .9; else if (d > 200 && b.sp !== 'bison') v += land.ground(x, y).shelter * .5; } if (v > best) { best = v; bt = t; } }
    const D = (b.sp === 'elk' ? 1050 : b.sp === 'deer' ? 520 : b.sp === 'bison' ? 750 : 700) * k * (1 - .45 * b.hab) * (.8 + b.rng() * .4); if (b.state !== 'flee') { b.hab = max(0, b.hab - .08); if (b.sites) b.sites = null; emit('flee', b.lead); } b.state = 'flee'; b.since = now; b.plan = 0; b.path = null; b.fx = b.x + sin(bt) * D; b.fy = b.y + cos(bt) * D; b.ft = bt; b.from = [fx, fy];
    for (const a of b.m) { if (a.dead || a.charge) continue; const ox = a.x - b.x, oy = a.y - b.y, near = hypot(a.x - fx, a.y - fy); a.act = 'bolt'; a.boltAt = now + (near - 60) / 900 + a.rng() * .5; a.until = now + 1e9; a.keep = true; a.fox = clampBehaviour(ox * .55, -90, 90); a.foy = clampBehaviour(oy * .55, -90, 90); a.pace = .8 + a.rng() * .14 + (a.mom ? .02 : 0); a.site = null; } }
  function thinkFlee(b) { let there = 0, n = 0; const age = now - b.since; for (const a of b.m) { if (a.dead || a.charge) continue; n++; if (a.act !== 'bolt') { there++; continue; } if (now < a.boltAt) continue; const d = hypot(b.fx + a.fox - a.x, b.fy + a.foy - a.y), dt = hypot(a.x - b.from[0], a.y - b.from[1]); const v = d > 420 || dt < b.s.fid * .8 && age < 9 ? a.s.run * a.pace : d > 150 ? a.s.trot : a.s.walk * 1.1; if (!a.go) { if (a.done && !a.gave && a.started) { a.act = 'look'; a.keep = false; a.started = false; halt(a, 'alert'); there++; continue; } go(a, b.fx + a.fox, b.fy + a.foy, v, 14); a.done = false; a.gave = false; a.started = true; } else a.want = v; }
    const r = alarm(b, b.x, b.y); if (b.hunted) { if (age > 2 && !(b.hunted.state === 'chase')) b.hunted = null; else if (hypot(b.fx - b.x, b.fy - b.y) < 260) { const h = b.hunted; flee(b, h.x, h.y); } return; } if (r > 1.05 && age > 5 && hypot(b.fx - b.x, b.fy - b.y) < 300) return flee(b, P.x, P.y);
    if (there >= n * .8 || age > 90) { b.cx = b.x; b.cy = b.y; for (const a of b.m) { a.keep = false; a.started = false; if (!a.dead) { a.act = 'look'; halt(a, 'alert'); a.until = now + 6 + a.rng() * 16; } } b.state = 'regroup'; b.since = now; b.watchFrom = b.from; } }
  /** walk away without panic */
  function drift(b, k = 1) { centre(b); const away = atan2(b.x - P.x, b.y - P.y); let bt = away, bv = -9; for (let q = -3; q <= 3; q++) { const t = away + q * .4; let v = cos(q * .4) + habitat(b.s, b.x + sin(t) * 300, b.y + cos(t) * 300) * .5; if (deepFor(b.s, b.x + sin(t) * 160, b.y + cos(t) * 160)) v -= 2; if (v > bv) { bv = v; bt = t; } } const D = (180 + b.rng() * 170) * k; b.state = 'drift'; b.since = now; b.path = null; b.plan = 0; b.cx = b.x + sin(bt) * D; b.cy = b.y + cos(bt) * D; b.gh = bt; for (const a of b.m) if (!a.dead) { a.act = 'drift'; a.wait = now + a.rng() * 5; a.until = now + 1e9; a.done = false; } }
  function thinkDrift(b) { let there = 0; for (const a of b.m) { if (a.dead) { there++; continue; } if (a.act === 'drift') { if (now < a.wait) continue; const t = a.rng() * TAUBehaviour, R = b.R * sqrt(a.rng()); if (a.mom && !a.mom.dead) go(a, a.mom.gx + 8, a.mom.gy + 6, a.s.walk, 6); else go(a, b.cx + sin(t) * R, b.cy + cos(t) * R, a.s.walk * (.9 + a.rng() * .2), 8); a.act = 'drifting'; } else if (!a.go) { there++; if (now > (a.nx || 0)) { a.pose = a.rng() < .5 ? 'graze' : 'idle'; a.nx = now + 6 + a.rng() * 15; } } } if (there > b.m.length * .75 || now - b.since > 180) { centre(b); setState(b, 'graze'); } }

  // ---- the ordinary day
  function pose(a, name, sec) { a.pose = name; a.act = 'graze'; a.until = now + sec; }
  function patch(a, b) { const s = a.s, m = a.mom && !a.mom.dead ? a.mom : null, r = a.rng, tx = m ? m.x : b.cx, ty = m ? m.y : b.cy, R = m ? 16 : b.R, off = hypot(a.x - tx, a.y - ty), step = b.sp === 'bear' && !m ? 40 + r() * 100 : (a.age === 'adult' ? 5 : 4) + r() * s.L * 1.3;
    for (let q = 0; q < 5; q++) { let x, y; if (off > R) { const t = r() * TAUBehaviour, k = R * .8 * sqrt(r()); x = tx + sin(t) * k + (m ? sin(t) * 7 : 0); y = ty + cos(t) * k + (m ? cos(t) * 7 : 0); const d = hypot(x - a.x, y - a.y), l = min(1, (24 + r() * 14) / d); if (off < R * 2.2 && b.sp !== 'bear') { x = a.x + (x - a.x) * l; y = a.y + (y - a.y) * l; } } else { const t = a.h + wrap(b.gh - a.h) * .3 + (r() - .5) * (1.1 + q * .6); x = a.x + sin(t) * step; y = a.y + cos(t) * step; }
      if (land.water(x, y).d < 5) continue; let ok = true; for (const o of neighbours(a, 70)) if (o.band === b && (hypot(o.gx - x, o.gy - y) < s.L * 1.35 || hypot(o.x - x, o.y - y) < s.L * 1.35)) { ok = false; break; } if (!ok || obstacles && hitObstacle(x, y, s.wid)) continue; const far = hypot(x - a.x, y - a.y); if (far < s.Rw * 2.8 && abs(wrap(atan2(x - a.x, y - a.y) - a.h)) > 1.3) continue; a.act = 'step'; go(a, x, y, far > 60 ? s.walk : s.walk * (.62 + r() * .2), max(2, s.L * .42)); return true; } return false; }

  /** left behind across a bend or a river: find the way back alone, at a trot */
  function rejoin(b, a) { if (a.go || a.lost || nav.waiting > 6) return a.lost; a.lost = true; nav.find(a.x, a.y, b.cx, b.cy, p => { a.lost = false; if (!p || a.dead || a.charge || b.state === 'flee' || !bands.includes(b)) return; a.act = 'step'; a.fs = 0; a.done = false; a.tries = 0; p.len -= min(p.len * .5, b.R * .6); p.n = floor(p.len / STEP) + 1; follow(a, p, 0); a.want = a.s.trot; }); return true; }
  function thinkGraze(b, a) { const r = a.rng, s = a.s; if (a.go) return; if (hypot(a.x - b.cx, a.y - b.cy) > b.R * 2.2 + 60 && !(a.sex === 'm' && a.lord) && rejoin(b, a)) return; if (a.act === 'step' && (a.crowd = (a.crowd || 0) + 1) < 4 && neighbours(a, s.L * .62).length && patch(a, b)) return; a.crowd = 0; if (a.act === 'step') { pose(a, b.sp === 'wolf' ? 'idle' : 'graze', mix(s.stay[0], s.stay[1], r())); if (b.sp === 'bear' && b.fish && a.wd < 14 && !a.mom) { a.pose = 'fish'; a.until = now + 60 + r() * 150; } } if (now < a.until) { if (a.pose === 'graze' && r() < .012) { a.back = a.until; pose(a, 'alert', 3 + r() * 6); } return; }
    if (a.back > now + 2) { const k = a.back - now; a.back = 0; pose(a, 'graze', k); return; } a.back = 0; if (rutThings(b, a)) return; if (a.act === 'wallowGo') { a.act = 'wallow'; a.pose = 'wallow'; a.until = now + 12 + r() * 14; emit('wallow', a); return; } if (a.act === 'wallow') { pose(a, 'idle', 4); a.dust = 1; return; }
    if (b.sp === 'bison' && !a.mom && a.age !== 'calf' && month > 4 && month < 10 && hour > day.rise + 2 && r() < (a.sex === 'm' ? .03 : .012)) { const w = wallowNear(b); if (w && !b.m.some(o => o.act === 'wallow' || o.act === 'wallowGo')) { a.act = 'wallowGo'; go(a, w.x, w.y, s.walk, 5); return; } }
    if (a.age !== 'adult' && a.age !== 'young' && r() < .04 && b.sp !== 'bear') { const t = r() * TAUBehaviour; a.act = 'step'; const x = a.mom.x + sin(t) * 40, y = a.mom.y + cos(t) * 40; if (land.water(x, y).d > 20) { go(a, x, y, s.trot * 1.1, 8); return; } }
    if (!patch(a, b)) pose(a, 'graze', 6 + r() * 10); }
  function wallowNear(b) { if (b.wal === undefined || hypot(b.wal?.x - b.cx, b.wal?.y - b.cy) > 500) { b.wal = trails?.places?.find(p => p.kind === 'wallow' && hypot(p.x - b.cx, p.y - b.cy) < 90 + b.R); if (!b.wal) { const t = b.rng() * TAUBehaviour, x = b.cx + sin(t) * b.R * .7, y = b.cy + cos(t) * b.R * .7; const g = land.ground(x, y); b.wal = g.slope < .12 && land.water(x, y).d > 60 ? { x, y } : null; } } return b.wal; }
  /** the rut: bison bulls Jul-Aug, elk Sep-Oct, deer Nov */
  function rutThings(b, a) { if (a.sex !== 'm' || a.age !== 'adult') return false; const r = a.rng, k = b.sp; if (k === 'bison' && (month === 7 || month === 8) && !b.bulls) { const q = r(); if (q < .16) { pose(a, 'call', 5 + r() * 4); emit('bellow', a); return true; } if (q < .5) { if (!a.tend || a.tend.dead || r() < .08) a.tend = b.m[floor(r() * b.m.length)]; const c = a.tend; if (c && c !== a && c.sex === 'f' && c.age === 'adult') { a.act = 'step'; const g = hypot(c.x - a.x, c.y - a.y); if (g > 16) go(a, c.x + cos(c.h) * 9 - sin(c.h) * 3, c.y - sin(c.h) * 9 - cos(c.h) * 3, a.s.walk, 5); else pose(a, 'alert', 6 + r() * 14); return true; } a.tend = null; } return false; }
    if (k === 'elk' && a.lord && restless() > .3) { const q = r(); if (q < .35) { pose(a, 'call', 4 + r() * 3); emit('bugle', a); return true; } if (q < .75) { let f = null, fd = 0; for (const o of b.m) { const d = hypot(o.x - b.cx, o.y - b.cy); if (o !== a && !o.dead && d > fd) { fd = d; f = o; } } if (f) { a.act = 'step'; const l = max(1, fd); go(a, f.x + (f.x - b.cx) / l * 26, f.y + (f.y - b.cy) / l * 26, a.s.walk * 1.15, 9); return true; } } return false; }
    if (k === 'deer' && a.lord && r() < .5) { const d = b.m.find(o => o.sex === 'f' && o.age === 'adult' && !o.dead); if (d) { a.act = 'step'; go(a, d.x - sin(d.h) * 14, d.y - cos(d.h) * 14, a.s.trot * .8, 9); if (r() < .3 && !d.go) { const t = atan2(d.x - a.x, d.y - a.y) + (r() - .5), D = 90 + r() * 120, x = d.x + sin(t) * D, y = d.y + cos(t) * D; if (land.water(x, y).d > 25) { d.act = 'step'; go(d, x, y, d.s.trot * 1.3, 10); b.cx = x; b.cy = y; } } return true; } } return false; }

  function thinkBed(b, a) { if (a.go) return; const r = a.rng; const room = () => { for (const o of neighbours(a, a.s.L * 1.15)) if (o.v < .2) return false; return true; }; if (a.act === 'toBed') { if (hypot(a.x - a.gx, a.y - a.gy) < 12 && room()) { a.act = 'lie'; a.pose = 'idle'; a.lieAt = now + 2 + r() * 14; a.until = now + 300 + r() * 1500; } else a.act = ''; }
    if (a.act === 'lie') { if (now < a.until) { if (now > a.lieAt || !a.lieAt) a.pose = 'lie'; return; } a.act = 'stretch'; a.pose = 'idle'; a.until = now + 15 + r() * 40; return; } if (a.act === 'stretch' && now < a.until) return;
    if (now < (a.nx || 0)) return; a.nx = now + 4; if (hypot(a.x - b.cx, a.y - b.cy) > b.R * 2.2 + 60 && rejoin(b, a)) return; const m = a.mom && !a.mom.dead ? a.mom : null, off = hypot(a.x - b.cx, a.y - b.cy); if (off < b.R * .9 && land.water(a.x, a.y).d > 12 && room()) { a.act = 'lie'; a.lieAt = now + r() * 25; a.pose = 'idle'; a.until = now + 300 + r() * 1500; return; }
    for (let q = 0; q < 8; q++) { const t = r() * TAUBehaviour, R = (m ? 11 : b.R * .85 * sqrt(r()) + q), x = (m ? m.gx : b.cx) + sin(t) * R, y = (m ? m.gy : b.cy) + cos(t) * R; if (land.water(x, y).d < 12 || b.m.some(o => o !== a && (hypot(o.x - x, o.y - y) < a.s.L * 1.3 || o.go && hypot(o.gx - x, o.gy - y) < a.s.L * 1.3)) || obstacles && hitObstacle(x, y, a.s.wid)) continue; a.act = 'toBed'; go(a, x, y, a.s.walk * .9, a.s.L * .35); return; } }

  /** turn to face the visitor by stepping round, never on the spot */
  function face(a, x, y) { const e = wrap(atan2(x - a.x, y - a.y) - a.h); a.look = clampBehaviour(e, -1.4, 1.4); if (abs(e) > 1.7 && !a.go && a.pose !== 'lie') { const t = a.h + (e > 0 ? 1.5 : -1.5), R = a.s.Rw * 1.7; const X = a.x + sin(t) * R, Y = a.y + cos(t) * R; if (land.water(X, Y).d > 3) go(a, X, Y, a.s.walk * .7, 2); } }

  function reactPlayer(b, dt) { // -> true when the band's day is interrupted
    const s = b.s, d = hypot(b.x - P.x, b.y - P.y); if (d > s.fid * 4 + b.far || b.sp === 'beaver') { if (b.hab > 0) b.hab = max(0, b.hab - dt / 40000); return false; } let r = 0, close = null, cd = 1e9; for (const a of b.m) if (!a.dead) { const q = hypot(a.x - P.x, a.y - P.y); if (q < cd) { cd = q; close = a; } } if (!close) return false; r = alarm(b, close.x, close.y); b.threat = r;
    if (r < 1 && cd < s.fid * 2 && pv < 5.5 && (P.noise || 0) < .3) { const k = dt / 420 * (1 - b.hab) * clampBehaviour(s.fid / cd, .3, 2); b.hab += k; harmony = min(1, harmony + k * .05); }
    if (b.state === 'flee') return false; const wolf = b.sp === 'wolf';
    // a bull's bluff, or a sow with cubs
    if (cd < 72 && (b.sp === 'bison' || b.sp === 'bear' && b.m.length > 1) && !b.m.some(a => a.charge) && b.rng() < dt * (month === 7 || month === 8 ? .16 : .06) * (pv > 6 ? 3 : 1) * (1 - .7 * b.hab) && now > (b.calm || 0)) { const c = b.m.filter(a => !a.dead && !a.mom && (a.sex === 'm' || a.calves || b.sp === 'bear') && hypot(a.x - P.x, a.y - P.y) < 130).sort((u, v) => hypot(u.x - P.x, u.y - P.y) - hypot(v.x - P.x, v.y - P.y))[0]; if (c) { c.charge = 1; c.act = 'charge'; c.pose = 'alert'; c.lock = now + (c.pose === 'lie' ? 1.8 : 1.1); c.until = now + 14; emit('snort', c); return true; } }
    if (r > 1) { if (r < 1.25 && b.hab > .25 || b.size && pv < 6 && !(P.noise > .3) || b.bulls && r < 1.2) { if (b.state !== 'drift') drift(b); return true; } flee(b, P.x, P.y); if (b.sp === 'deer') emit('snort', close); return true; }
    if (r > .84) { b.watch += dt; if (b.watch > 7 && b.state !== 'drift' && b.state !== 'travel') { b.watch = 0; drift(b, .8); return true; } } else b.watch = max(0, b.watch - dt * .5);
    if (r > .62 && !wolf) for (const a of b.m) { if (a.dead || a.charge || a.mom && a.rng() < .5) continue; const q = alarm(b, a.x, a.y); if (q > .6 && a.act !== 'stare' && (a.act === 'graze' || a.act === 'lie' || a.act === 'loiter' || a.act === 'drink') && a.rng() < dt * 1.6 * (q - .45)) { if (a.pose !== 'lie') { if (a.act === 'drink') { a.pose = 'alert'; continue; } a.act = 'stare'; a.pose = 'alert'; a.until = now + 4 + a.rng() * 9; } face(a, P.x, P.y); } else if (a.act === 'stare') { face(a, P.x, P.y); if (q > .78 && !a.go && a.rng() < dt * .12) { a.pose = a.pose === 'stamp' ? 'alert' : 'stamp'; emit('stamp', a); } if (now > a.until && q < .8) { a.act = 'graze'; a.until = now; } } }
    return false; }

  function thinkCharge(b) { for (const a of b.m) { if (!a.charge) continue; const d = hypot(a.x - P.x, a.y - P.y); if (a.charge === 1) { if (now < a.lock) { face(a, P.x, P.y); continue; } a.charge = 2; a.sx = a.x; a.sy = a.y; a.keep = true; emit('charge', a); } if (a.charge === 2) { const L = d || 1, stop = 20 + a.s.L * .5; if (d < stop + a.v * a.v / (2 * a.s.dec) || now > a.until) { a.charge = 3; halt(a, 'alert'); a.until = now + 4 + a.rng() * 4; emit('stamp', a); } else go(a, P.x + (a.x - P.x) / L * stop * .8, P.y + (a.y - P.y) / L * stop * .8, a.s.run * .72, 4); } else if (a.charge === 3 && now > a.until) { a.charge = 0; a.keep = false; a.act = 'step'; b.calm = now + 40; go(a, b.x, b.y, a.s.trot * .8, 20); } } }

  function thinkBand(b, dt, dh) { centre(b); if (!b.n) return dropBand(b, true); const s = b.s, act = restless(); b.shelter = land.ground(b.x, b.y).shelter; b.thirst += dh / s.water * (month > 5 && month < 10 ? 1.25 : .8); if (b.state === 'graze') b.rumen = min(1.1, b.rumen + dh / 1.9 * (.6 + act * .7)); else if (b.state === 'bed') b.rumen = max(0, b.rumen - dh / s.cud);
    if (b.lead.dead) b.lead = b.m.find(a => !a.dead && !a.mom) || b.m.find(a => !a.dead); if (b.m.some(a => a.charge)) thinkCharge(b); if (reactPlayer(b, dt)) return;
    if (b.sp === 'wolf') return thinkWolves(b, dt, dh); if (b.sp === 'bear') bearDay(b); switch (b.state) {
      case 'flee': return thinkFlee(b); case 'drift': return thinkDrift(b); case 'travel': return thinkTravel(b); case 'water': return thinkWater(b); case 'stand': return thinkStand(b);
      case 'regroup': for (const a of b.m) if (!a.dead && !a.go && a.act === 'look') { if (b.watchFrom) face(a, b.watchFrom[0], b.watchFrom[1]); if (now > a.until) { a.act = ''; if (hypot(a.x - b.x, a.y - b.y) > b.R) { a.act = 'back'; go(a, b.x + (a.rng() - .5) * b.R, b.y + (a.rng() - .5) * b.R, s.walk, 10); } } } if (now - b.since > 40) setState(b, 'graze'); return; }
    // sentries: a few heads up, taking turns
    if (now > b.sentryT) { const up = b.m.filter(a => !a.dead && a.act === 'graze' && a.pose === 'graze'); if (up.length) { const a = up[floor(b.rng() * up.length)], k = 5 + b.rng() * 9; a.pose = 'alert'; a.until = max(a.until, now + k); a.look = (b.rng() - .5) * 2; b.sentry = a; b.sentryT = now + k * (b.n > 14 ? .5 : 1) + (b.sp === 'bear' ? 45 : b.n < 4 ? 11 : 1); a.backAt = now + k; } }
    for (const a of b.m) if (a.pose === 'alert' && a.act === 'graze' && a.backAt && now > a.backAt) { a.pose = 'graze'; a.backAt = 0; a.look = 0; }
    if (b.plan || now < (b.failT || 0)) return; const dusk = near24(hour, day.set - .4) < 1.5, dawn = near24(hour, day.rise + .8) < 1.6;
    if (b.thirst > .5 && (dawn || dusk) || b.thirst > 1) { const w = drinkPlace(b); if (w) { b.site = w; const k = s.L * 1.2 + 12; travel(b, w.x + w.gx * k, w.y + w.gy * k, 'water'); return; } b.thirst = .2; }
    if (b.state === 'graze') { b.gh = wrap(b.gh + (b.rng() - .5) * .25 * sqrt(dt)); const v = .13 * dt * (b.sp === 'bear' ? 3 : 1), x = b.cx + sin(b.gh) * v, y = b.cy + cos(b.gh) * v, k = b.R * .8 + 30; if (land.water(b.cx + sin(b.gh) * k, b.cy + cos(b.gh) * k).d < 15 || hypot(x - b.hx, y - b.hy) > 2600 && cos(b.gh - atan2(b.hx - x, b.hy - y)) < 0) b.gh += .5; else if (b.far < b.R * 2.4) { b.cx = x; b.cy = y; }
      if (b.rumen >= 1 && act < .75 || act < .22 && b.rumen > .45) { b.since = now; if (b.sp !== 'bison' && b.shelter < .4 && hour > day.rise && hour < day.set && b.rng() < .7) return roam(b, 'bed', 200, 1100); return setState(b, 'bed'); } if (now - b.since > 3000 && b.rng() < dt / 6000) { b.since = now; return roam(b); } }
    else if (b.state === 'bed') { if (b.rumen < .12 || act > .62 && b.rumen < .75) { setState(b, 'graze'); if (act > .5 && b.rng() < .45) roam(b); } } }
  function bearDay(b) { b.fish = ((month >= 4 && month <= 6) || month === 9 || month === 10) && restless() > .35; if (b.fish && b.state === 'graze' && now > (b.fishT || 0) && !b.plan) { b.fishT = now + 900; const w = drinkPlace(b); if (w && hypot(w.x - b.x, w.y - b.y) < 2200) { b.site = w; b.goalC = [w.x + w.gx * 10, w.y + w.gy * 10]; travel(b, w.x + w.gx * 9, w.y + w.gy * 9, 'graze'); } } }

  // ---------------------------------------------------------------- wolves
  const HARD = { deer: .07, elk: .042, bison: .013 }; // chance that one close grab ends it (tuned to published hunt success, see NOTES.md)
  function thinkWolves(b, dt, dh) { const s = b.s, awake = hour > day.set - 1.2 || hour < day.rise + 1.8; b.hunger = min(1.2, b.hunger + dh / 40); const n = b.n;
    switch (b.state) {
      case 'graze': case 'bed': { for (const a of b.m) if (now < a.until - 1e8) a.until = now; if (!awake || b.hunger < .35) { if (b.state !== 'bed') setState(b, 'bed'); return; } if (b.state === 'bed') { setState(b, 'rally'); b.until = now + 25 + b.rng() * 30; return; }
        if (b.plan || now < (b.failT || 0)) return; if (b.thirst > .7) { const w = drinkPlace(b); if (w) { b.site = w; return travel(b, w.x + w.gx * 16, w.y + w.gy * 16, 'water', 'trot'); } b.thirst = .2; }
        let best = null, bs = 1e9; if (b.hunger > .5 && now > (b.restT || 0)) for (const q of bands) { if (!HARD[q.sp] || q.n < 1 || q.state === 'flee' || now < (q.spared || 0)) continue; const c = hypot(q.x - b.x, q.y - b.y) * (q.sp === 'bison' ? 1.8 : q.sp === 'elk' ? 1 : .9) * (q.lost > 1 ? 3 : 1); if (c < bs) { bs = c; best = q; } } if (best && bs < 6000) { b.prey = best; b.path = null; const d = hypot(best.x - b.x, best.y - b.y), k = clampBehaviour(1 - 420 / d, 0, 1); if (d < 650) { setState(b, 'trail'); b.trailT = now + 60 + b.rng() * 240; } else travel(b, b.x + (best.x - b.x) * k, b.y + (best.y - b.y) * k, 'trail', 'trot'); b.trailT = now + 90 + b.rng() * 300 + d / s.trot; } else roam2(b); return; }
      case 'rally': for (const a of b.m) { if (a.go || now < a.until) continue; if (a.pose !== 'call' && a.rng() < .5) { a.pose = 'call'; a.until = now + 5 + a.rng() * 5; if (!b.howl || now - b.howl > 8) { b.howl = now; emit('howl', a); } } else { a.pose = 'idle'; a.until = now + 3 + a.rng() * 4; if (hypot(a.x - b.x, a.y - b.y) > 22) { a.act = 'step'; go(a, b.x + (a.rng() - .5) * 18, b.y + (a.rng() - .5) * 18, s.walk, 5); } } } if (now > b.until) setState(b, 'graze'); return;
      case 'travel': return thinkTravel(b); case 'water': return thinkWater(b); case 'flee': return thinkFlee(b); case 'drift': return thinkDrift(b); case 'regroup': if (now - b.since > 30) setState(b, 'graze'); return;
      case 'trail': { const q = b.prey; if (!q || !q.n || !bands.includes(q) || !awake) { b.prey = null; return setState(b, 'graze'); } const d = hypot(q.x - b.x, q.y - b.y), want = 300 + q.far; let i = 0; if (d > 1600) return setState(b, 'graze'); for (const a of b.m) { if (a.dead) continue; const ang = atan2(b.x - q.x, b.y - q.y) + (i - (n - 1) / 2) * .07, X = q.x + sin(ang) * (want + (i % 3) * 14), Y = q.y + cos(ang) * (want + (i % 3) * 14); i++; const e = hypot(X - a.x, Y - a.y); if (e > 70 && !a.go && now > (a.nx || 0)) { a.act = 'step'; go(a, X, Y, e > 200 ? s.trot : s.walk, 18); a.nx = now + 2 + a.rng() * 7; } else if (!a.go && now > a.until) { a.act = 'graze'; a.pose = a.rng() < .5 ? 'alert' : 'idle'; a.until = now + 4 + a.rng() * 10; a.look = clampBehaviour(wrap(atan2(q.x - a.x, q.y - a.y) - a.h), -1.4, 1.4); } }
        if (d < want * 1.6 && now > b.trailT && q.state !== 'water' && q.state !== 'flee') { b.state = 'test'; b.since = now; stats.hunts++; b.tries = 0; q.standT = now + 25 + b.rng() * 60; } return; }
      case 'test': { const q = b.prey; if (!q || !q.n || !bands.includes(q)) return setState(b, 'graze'); const age = now - b.since; let i = 0, near = 1e9; for (const a of b.m) { if (a.dead) continue; const ang = atan2(b.x - q.x, b.y - q.y) + (i - (n - 1) / 2) * .5, R = q.far * .9 + (q.state === 'stand' ? 38 : 24); i++; const c = hypot(a.x - q.x, a.y - q.y); near = min(near, c - q.far); if (!a.go || a.want > s.walk) { if (now > (a.nx || 0)) { a.act = 'step'; go(a, q.x + sin(ang) * R, q.y + cos(ang) * R, c > R + 120 ? s.trot : s.walk, 10); a.nx = now + 1.5 + a.rng() * 5; } } }
        if (near < 130 && q.state !== 'stand' && q.state !== 'flee' && q.state !== 'drift') { const st = q.sp === 'bison' ? .8 : q.sp === 'elk' ? .35 : 0; if (b.rng() < st) startStand(q, b); else startChase(b, q); return; } if (q.state === 'stand' && now > q.standT) { if (b.rng() < (q.sp === 'bison' ? .3 : .4)) startChase(b, q); else quit(b, q); return; } if (age > 240) quit(b, q); return; }
      case 'chase': return thinkChase(b);
      case 'feed': { const c = b.carcass; let i = 0; for (const a of b.m) { if (a.dead || a.go) { i++; continue; } const ang = i++ * TAUBehaviour / n, d = hypot(a.x - c.x, a.y - c.y), R = c.s.L * .5 + 3; if (d > R + 7) { if (now > (a.nx || 0)) { a.act = 'step'; go(a, c.x + sin(ang) * R, c.y + cos(ang) * R, d > 60 ? s.trot : s.walk, 4); a.nx = now + 5; } } else if (now > a.until) { a.act = 'eat'; a.pose = a.rng() < .8 ? 'eat' : 'alert'; a.until = now + 8 + a.rng() * 20; } } b.hunger = max(0, b.hunger - dh * .5 - dt / 1500); if (b.hunger <= .02 || !c.dead || !list.includes(c)) { b.hunger = 0; setState(b, 'bed'); centre(b); b.cx = b.x + 90 * (b.rng() < .5 ? -1 : 1); b.cy = b.y + 60; } return; } } }
  function roam2(b) { if (b.plan) return; roam(b, 'graze', 900, 2400); b.gait = 'trot'; }
  function quit(b, q) { for (const a of b.m) { a.prey = null; a.keep = false; a.go = false; } b.prey = null; b.restT = now + 600 + b.rng() * 900; if (q) { q.hunted = null; q.spared = now + 1500; if (q.state === 'stand') setState(q, 'graze'); } setState(b, 'graze'); centre(b); b.cx = b.x; b.cy = b.y; for (const a of b.m) { a.act = ''; a.until = now + a.rng() * 4; } b.failT = now + 40 + b.rng() * 90; }
  function startStand(q, w) { q.state = 'stand'; q.since = now; q.path = null; q.plan = 0; q.sites = null; q.by = w; centre(q); q.cx = q.x; q.cy = q.y; const O = q.m.filter(a => !a.dead).sort((a, b) => (a.mom ? 0 : 1) - (b.mom ? 0 : 1)); const calves = O.filter(a => a.mom).length; O.forEach((a, i) => { const inner = a.mom, k = inner ? i : i - calves, m = inner ? calves : O.length - calves, R = inner ? max(6, m * a.s.L * .8 / TAUBehaviour) : max(a.s.L * 1.5, calves * a.s.L * .8 / TAUBehaviour + a.s.L * 1.3, m * a.s.wid * 2.2 / TAUBehaviour), t = k / m * TAUBehaviour; a.act = 'ring'; a.ra = t; a.until = now + 1e9; a.keep = false; go(a, q.x + sin(t) * R, q.y + cos(t) * R, a.s.trot, 5); emit('snort', a); }); }
  function thinkStand(b) { const w = b.by; for (const a of b.m) if (!a.go && a.act === 'ring') { a.pose = 'alert'; if (a.rng() < .02) emit('stamp', a); if (w) { a.look = clampBehaviour(wrap(atan2(w.x - a.x, w.y - a.y) - a.h), -1.4, 1.4); } } if (!w || !bands.includes(w) || w.prey !== b || now - b.since > 260) setState(b, 'graze'); }
  function startChase(b, q) { let t = null, ts = -1; for (const a of q.m) { if (a.dead) continue; const d = hypot(a.x - b.x, a.y - b.y), v = (a.mom ? 1.2 : 0) + b.rng() * .8 - d / 500; if (v > ts || !t) { ts = v; t = a; } } if (!t) return quit(b, q); b.state = 'chase'; b.since = now; b.target = t; b.chaseT = 26 + b.rng() * 60; b.grabs = 0; b.grabT = 0; flee(q, b.x, b.y, 1.2); q.hunted = b; t.pace = .8 + b.rng() * .16; t.frail = 1; for (const a of b.m) { a.act = 'chase'; a.keep = true; a.prey = t; a.pace = .86 + a.rng() * .1; a.fl = (a.rng() - .5) * 30; a.nx = 0; } }
  function thinkChase(b) { const t = b.target, q = t.band, s = b.s, age = now - b.since; if (t.dead || !bands.includes(q)) return quit(b, q); let near = 0, nd = 1e9; for (const a of b.m) { if (a.dead) continue; const d = hypot(t.x - a.x, t.y - a.y); nd = min(nd, d); if (d < 13) near++; const lead = clampBehaviour(d / 60, 0, 1.6), nx = cos(t.h), ny = -sin(t.h), f = d > 50 ? a.fl : 0; go(a, t.x + sin(t.h) * t.v * lead + nx * f, t.y + cos(t.h) * t.v * lead + ny * f, d < 12 ? max(s.walk, t.v) : s.run * a.pace * (d > 260 ? .9 : 1), 3); }
    if (near && now > b.grabT) { b.grabT = now + 2.2; b.grabs++; emit('grab', t); const p = HARD[q.sp] * (t.mom ? 1.6 : 1) * clampBehaviour(b.n / (q.sp === 'bison' ? 10 : 4), .3, 1) * (near > 1 ? 1.2 : .6); if (b.rng() < p) return kill(b, t); t.pace = min(.95, t.pace + .05); }
    if (age > b.chaseT || nd > 420 || b.grabs > 2 || t.swimming) quit(b, q); }
  function kill(b, t) { t.dead = true; t.go = false; t.v = t.vT = t.w = 0; t.act = 'dead'; t.deadAt = now; setClip(t, 'dead', 1.1, true); t.band.lost++; stats.kills++; emit('kill', t); const q = t.band; q.hunted = null; q.spared = now + 9000; for (const a of b.m) { a.prey = null; a.keep = false; a.go = false; a.nx = 0; a.until = now; } b.carcass = t; b.prey = null; b.kills++; b.state = 'feed'; b.since = now; for (const c of q.m) if (c.mom === t) c.mom = null; }

  // ---------------------------------------------------------------- beavers
  /** the colony's highway: a line 6 ft off the bank, both ways from the lodge; beavers travel along the shoreline */
  function startBeaver(b) { const g0 = gradD(b.x, b.y); b.state = 'colony'; const arm = sg => { const Q = []; let x = b.x - g0[0] * 8, y = b.y - g0[1] * 8, tx = -g0[1] * sg, ty = g0[0] * sg; for (let i = 0; i < 48; i++) { x += tx * 10; y += ty * 10; let d = 0; for (let k = 0; k < 3; k++) { d = land.water(x, y).d; const g = gradD(x, y, 3); x -= g[0] * clampBehaviour(d + 7, -5, 5); y -= g[1] * clampBehaviour(d + 7, -5, 5); } if (land.water(x, y).d > -3) break; const p = Q.at(-1); if (p) { const l = hypot(x - p[0], y - p[1]); if (l < 3) break; tx = (x - p[0]) / l; ty = (y - p[1]) / l; } Q.push([x, y]); } return Q; };
    const A = arm(-1), B = arm(1), mid = [b.x - g0[0] * 9, b.y - g0[1] * 9]; b.way = makePath([...A.reverse(), mid, ...B], 1); b.lodge = mid; b.g0 = g0; if (!b.way || b.way.n < 4) { b.m.forEach(a => a.hidden = true); b.way = null; return; } let bd = 1e9; for (let i = 0; i < b.way.n; i++) { const d = hypot(b.way.x[i] - mid[0], b.way.y[i] - mid[1]); if (d < bd) { bd = d; b.home = i; } } b.R = 60;
    // the same few haul-outs get used night after night and wear into slides
    b.landings = []; const near = (trails?.places || []).filter(q => q.kind === 'slide' && hypot(q.x - b.x, q.y - b.y) < 450); const span = min(b.way.n - 1, 60); for (let i = 0; i < 4 + floor(b.rng() * 3); i++) { let w = clampBehaviour(b.home + floor((b.rng() - .5) * span * 1.5), 1, b.way.n - 2); const q = near[i]; if (q) { let bd = 1e9; for (let k = 0; k < b.way.n; k++) { const d = hypot(b.way.x[k] - q.x, b.way.y[k] - q.y); if (d < bd) { bd = d; w = k; } } } const g = gradD(b.way.x[w], b.way.y[w], 3); b.landings.push({ w, x: b.way.x[w] + g[0] * 9, y: b.way.y[w] + g[1] * 9, t: atan2(g[0], g[1]) + (b.rng() - .5) * .9, reach: 14 + b.rng() ** 2 * 80 }); }
    for (const a of b.m) { a.x = mid[0]; a.y = mid[1]; a.hidden = true; a.under = 1; a.act = 'home'; a.aqua = true; a.until = now + a.rng() * 40; a.ws = b.home; a.zT = a.z = land.water(a.x, a.y).level - 3; } if (hour > day.set - 1 || hour < day.rise + .5) for (const a of b.m) if (a.rng() < .6) { a.until = now + a.rng() * 8; } }
  function swimTo(a, b, i, v) { const w = b.way, i0 = clampBehaviour(a.ws, 0, w.n - 1), P2 = [[a.x, a.y]]; for (let k = i0; k !== i; k += i > i0 ? 1 : -1) if (hypot(w.x[k] - a.x, w.y[k] - a.y) > 14) P2.push([w.x[k], w.y[k]]); if (hypot(w.x[i] - a.x, w.y[i] - a.y) > 6) P2.push([w.x[i], w.y[i]]); a.ws = i; a.aqua = true; if (P2.length < 2) { a.go = false; return; } a.fs = 0; a.done = false; const p = makePath(P2, 1); if (!p) { go(a, w.x[i], w.y[i], v, 3); return; } follow(a, p, (a.rng() - .5) * 2); a.want = v; }
  function thinkBeavers(b, dt) { if (!b.way) return; centre(b); const s = b.s, up = hour > day.set - .9 || hour < day.rise + .4; for (const a of b.m) { const d = hypot(a.x - P.x, a.y - P.y), r = alarm(b, a.x, a.y), rr = a.rng; if (a.act !== 'home' && a.act !== 'dive' && r > 1) { scare(b, a); continue; } if (r < 1 && d < 250 && pv < 5.5) b.hab = min(1, b.hab + dt / 500 * (1 - b.hab) / b.m.length);
      if (a.act === 'dive') { a.under = min(1, a.under + dt * .8); a.pose = 'dive'; if (now > a.until && r < .9) { a.act = 'float'; a.until = now + 6 + rr() * 10; } else if (!a.go) { swimTo(a, b, clampBehaviour(b.home + floor((rr() - .5) * 8), 0, b.way.n - 1), s.swim * 1.25); if (now > a.until + 40) { a.act = 'homing'; swimTo(a, b, b.home, s.swim); } } continue; }
      if (a.act !== 'home' && a.act !== 'homing' && a.act !== 'emerge') a.under = max(0, a.under - dt * .7);
      if (a.go || now < a.until) { if (a.act === 'emerge') a.under = max(0, a.under - dt * .5); if (a.act === 'homing' && !a.go) a.under = min(1, a.under + dt * .6); continue; }
      switch (a.act) { case 'home': if (up && r < .7) { a.hidden = false; a.act = 'emerge'; a.under = 1; a.until = now + 3; } else a.until = now + 5 + rr() * 30; break;
        case 'homing': a.under = 1; a.hidden = true; a.act = 'home'; a.until = now + 60 + rr() * 300; a.carry = false; break;
        case 'emerge': case 'float': case 'rest': { if (!up) { a.act = 'homing'; swimTo(a, b, b.home, s.swim); a.until = now + 5; break; } const q = rr(), span = min(b.way.n - 1, 40); if (q < .3) { a.act = 'float'; swimTo(a, b, clampBehaviour(b.home + floor((rr() - .5) * span * 1.6), 0, b.way.n - 1), s.swim * .8); a.until = now + 60 + rr() * 120; } else { a.act = 'toLand'; a.spot = b.landings[floor(rr() * rr() * b.landings.length)]; swimTo(a, b, a.spot.w, s.swim * .85); } break; }
        case 'toLand': { const L = a.spot, k = L.reach * (.5 + rr() * .5), t = L.t + (rr() - .5) * .5, x = L.x + sin(t) * k, y = L.y + cos(t) * k, w = land.water(x, y); if (w.d < 1.5 || land.height(x, y) - w.level > 6 || obstacles && hitObstacle(x, y, 1)) { a.act = 'float'; a.until = now + 2; break; } a.aqua = false; a.wade = true; a.act = 'haul'; go(a, x, y, s.walk, 2.5); a.bx = b.way.x[a.ws]; a.by = b.way.y[a.ws]; break; }
        case 'haul': a.act = 'gnaw'; a.pose = rr() < .8 ? 'gnaw' : 'idle'; a.until = now + 120 + rr() * 420; emit('gnaw', a); break;
        case 'gnaw': a.act = 'return'; a.carry = rr() < .7; go(a, a.bx, a.by, s.walk * .9, 3); break;
        case 'return': a.aqua = true; a.wade = false; a.act = a.carry ? 'deliver' : 'float'; swimTo(a, b, clampBehaviour(b.home + (rr() < .5 ? 1 : -1), 0, b.way.n - 1), s.swim * .75); break;
        case 'deliver': a.act = 'float'; a.pose = 'gnaw'; a.carry = false; a.until = now + 40 + rr() * 90; emit('build', a); break; default: a.act = 'float'; a.until = now + 3; } } }
  function scare(b, a) { const land0 = a.wd > -2; if (land0 && a.act !== 'plunge') { a.act = 'plunge'; a.wade = true; a.aqua = false; const w = b.way; let bi = a.ws, bd = 1e9; for (let i = 0; i < w.n; i++) { const d = hypot(w.x[i] - a.x, w.y[i] - a.y); if (d < bd) { bd = d; bi = i; } } a.ws = bi; a.carry = false; go(a, w.x[bi], w.y[bi], a.s.run, 3); a.until = now; return; } if (land0) { if (!a.go) a.act = 'float'; return; } if (now > (b.slapT || 0)) { b.slapT = now + 12; emit('slap', a, { loud: 1 }); a.pose = 'slap'; for (const o of b.m) if (o !== a && !['home', 'dive', 'homing', 'gnaw', 'haul'].includes(o.act)) { o.act = 'dive'; o.aqua = true; o.wade = false; o.until = now + 15 + o.rng() * 30; o.go = false; } } a.wade = false; a.aqua = true; a.act = 'dive'; a.until = now + 15 + a.rng() * 40; a.go = false; b.hab = max(0, b.hab - .04); }

  // ---------------------------------------------------------------- the clock
  function update(dt, p) { P = p; pv = hypot(p.vx || 0, p.vy || 0); events.length = 0; if (!(dt > 0)) return; const m = p.month ?? month; let dh = p.hour !== undefined ? ((p.hour - hour) % 24 + 24) % 24 : dt / 3600; if (!started) dh = 0; if (p.hour !== undefined) hour = p.hour; else hour = (hour + dh) % 24; if (dh > 23.5) dh = 0; if (m !== month || !started) { month = clampBehaviour(floor(m), 1, 12); day = sun(month); }
    if (started && (dh > 2 || hypot(p.x - (F.px ?? p.x), p.y - (F.py ?? p.y)) > 1500 && !list.some(a => !a.dead && hypot(a.x - p.x, a.y - p.y) < 900))) reset(); /* a jump to an animal keeps that animal */ F.px = p.x; F.py = p.y; if (p.wind) wind = p.wind; else { const t = (days * 24 + hour) * .35; wind = { x: 9 * sin(t * .7 + 1.2) + 5, y: 7 * cos(t * .43) + 1 }; } if (dh) days += dh / 24; dt = min(dt, 1); frame++;
    let left = dt; while (left > 1e-6) { const st = min(left, .1); tick(st, dh * st / dt); left -= st; } }
  let gridIn = 0; function tick(dt, dh) { now += dt; if ((scanIn -= dt) <= 0) { scan(); scanIn = .5; if (!started) { started = true; } for (let i = bands.length - 1; i >= 0; i--) { const b = bands[i]; let near = 1e9; for (const a of b.m) near = min(near, hypot(a.x - P.x, a.y - P.y)); if (near > spawnRadius + 700) dropBand(b); } for (let i = list.length - 1; i >= 0; i--) { const a = list[i]; if (a.dead && now - a.deadAt > 1200 && hypot(a.x - P.x, a.y - P.y) > 900) { list.splice(i, 1); const b = a.band; b.m.splice(b.m.indexOf(a), 1); } } }
    if ((gridIn -= dt) <= 0) { buildGrid(); gridIn = .1; } if (nav.waiting) nav.work(120);
    for (let i = bands.length - 1; i >= 0; i--) { const b = bands[i]; b.dh = (b.dh || 0) + dh; if ((b.thinkIn -= dt) > 0) continue; const fast = b.state === 'chase' || b.state === 'flee' || b.m.some(a => a.charge), el = b.el || .5; b.el = b.thinkIn = fast ? .2 : b.sp === 'beaver' ? .25 : .5; const h = b.dh; b.dh = 0; if (b.sp === 'beaver') thinkBeavers(b, el); else thinkBand(b, el, h); }
    for (let i = 0; i < list.length; i++) { const a = list[i]; if (a.hidden) continue; const d = max(abs(a.x - P.x), abs(a.y - P.y)), tier = d < NEAR ? 0 : d < MID ? 1 : 2; if (a.dead) { animate(a, dt); continue; }
      if ((a.thinkIn -= dt) <= 0) { a.thinkIn = tier === 2 ? 1.1 : .45; const b = a.band; if (b.state === 'graze' && b.sp !== 'beaver' && !a.charge && a.act !== 'stare') { if (b.sp === 'wolf' && a.act === 'graze' && now >= a.until) pose(a, a.rng() < .3 ? 'alert' : 'idle', 5 + a.rng() * 12); else if (b.sp !== 'wolf') thinkGraze(b, a); } else if (b.state === 'graze' && a.act === 'stare' && b.threat < .5 && now > a.until && !a.go) a.act = 'graze'; else if (b.state === 'bed' && !a.charge) { if (a.act === 'stare') { if (now > a.until) a.act = ''; } else thinkBed(b, a); } }
      if ((a.steerIn -= dt) <= 0) { const el = a.steerEl || .1; const mv = a.go || a.v > 0; a.steerEl = a.steerIn = !mv ? tier === 0 ? .3 : 1.2 : tier === 0 ? .06 : tier === 1 ? .15 : a.v > 12 ? .3 : .5; if (mv || a.zT !== a.lastZ || !a.settled) { steer(a, min(el, .3), tier); a.lastZ = a.zT; a.settled = true; } }
      integrate(a, dt); animate(a, dt); if (a.look && a.pose !== 'alert' && a.pose !== 'stamp') a.look *= 1 - min(1, dt * 2); } }
  function reset(forget) { while (bands.length) dropBand(bands[0]); if (forget) memory.clear(); list.length = 0; seen.clear(); nav.clear(); started = false; scanIn = 0; }
  // the trail network builds its graph on the first question (about 0.2 s for the whole map): ask while loading, not in play
  try { const q = trails?.route && trails.places?.[0]; if (q) trails.route([q.x, q.y], [q.x + 300, q.y + 300], 'bison'); } catch { /* the network may still be empty */ }
  const F = { update, get only() { return only; }, set only(v) { only = v; }, list, events, bands, stats, nav, species: S, reset, habitat: (k, x, y) => habitat(S[ALIAS[k] || k], x, y), ground: ht, get harmony() { return harmony; }, set harmony(v) { harmony = clampBehaviour(v, 0, 1); }, get wind() { return wind; }, debug: b => ({ sp: b.sp, state: b.state, n: b.n }) };
  return F;
}
const ceil2 = k => Math.ceil(k / 2);
/** join the research table with the animals' own json files (clip lengths, speeds, which models exist).
 *  jsons keyed by file name: { wolf: {...}, deer_buck: {...}, deer_doe: {...} } */
function mergeSpecies(research, jsons = {}) { const R = research?.species || research || {}, out = {}; for (const k in SPECIES) { const o = out[k] = { ...(R[SPECIES[k].key] || R[k] || {}) }; for (const f in jsons) { const [sp, v] = f.split('_'); if (sp !== k || !jsons[f]?.clips) continue; if (v) (o.variants ||= {})[v] = jsons[f]; else o.clips = jsons[f].clips; } } return out; }

/* ============ Bird bodies =================================================================================================== */
// Bird meshes: loads build/species.py output, skins it from a bone texture, one instanced draw per species and LOD.
// Model space metres, nose +Z, up +Y, left +X. World is three.js feet. See NOTES.md.
const FT = 3.28084, NB = 21, TW = 64;
const SK = `
attribute vec4 fold; attribute vec4 fnrm; attribute vec4 bone; attribute float aRow;
uniform highp sampler2D uBones; uniform float uScale; varying float vTint;
vec3 bskP, bskN;
void birdSkin(){
  int r=int(aRow+.5); vec4 A=texelFetch(uBones,ivec2(63,r),0); float t=(bone.x>6.5&&bone.x<7.5||bone.y>6.5&&bone.y<7.5)?A.y:A.x;
  vec3 p=mix(position,fold.xyz,t)*uScale, n=mix(normal,fnrm.xyz,t); int a=int(bone.x+.5)*3,b=int(bone.y+.5)*3; float w=bone.z/255.;
  vec4 m0=mix(texelFetch(uBones,ivec2(b,r),0),texelFetch(uBones,ivec2(a,r),0),w),m1=mix(texelFetch(uBones,ivec2(b+1,r),0),texelFetch(uBones,ivec2(a+1,r),0),w),m2=mix(texelFetch(uBones,ivec2(b+2,r),0),texelFetch(uBones,ivec2(a+2,r),0),w);
  bskP=vec3(dot(m0,vec4(p,1.)),dot(m1,vec4(p,1.)),dot(m2,vec4(p,1.)))+vec3(m0.y,m1.y,m2.y)*fold.w*uScale*A.z*(1.-t);
  bskN=normalize(vec3(dot(m0.xyz,n),dot(m1.xyz,n),dot(m2.xyz,n))); vTint=(1.+fnrm.w*.5)*A.w;
}`;
function patchBird(mat, uniforms, depth) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SK).replace(depth ? '#include <begin_vertex>' : '#include <beginnormal_vertex>', depth ? 'birdSkin(); vec3 transformed=bskP;' : 'birdSkin(); vec3 objectNormal=bskN;');
    if (!depth) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=bskP;');
    const mapf = `vec2 bUv=vMapUv; if(!gl_FrontFacing&&bUv.x>.5&&bUv.y<.39) bUv.y+=.390625; vec4 sampledDiffuseColor=texture2D(map,bUv); diffuseColor*=sampledDiffuseColor;`;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTint; uniform sampler2D uAux;').replace('#include <map_fragment>', mapf + (depth ? '' : 'diffuseColor.rgb*=vTint; vec3 aux=texture2D(uAux,bUv).rgb;'));
    if (depth) return;
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(aux.g,.05,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float h0=aux.r; vec2 dH=vec2(dFdx(h0),dFdy(h0)); vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 R1=cross(sy,normal),R2=cross(normal,sx); float det=dot(sx,R1); float lim=length(sx); vec3 g=sign(det)*(dH.x*R1+dH.y*R2)*uBump; normal=normalize(abs(det)*normal-g); }
      if(aux.b>.02){ float f=clamp(dot(normal,normalize(vViewPosition)),0.,1.); vec3 ir=mix(uIrA,uIrB,smoothstep(.25,.95,f)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.35+ir*(.25+.75*f),aux.b*.8); }`)
      .replace('#include <common>', '#include <common>\nuniform float uBump; uniform vec3 uIrA,uIrB; uniform float uTrans;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS>0
      { vec3 L=directionalLights[0].direction; float fw=step(.5,vMapUv.x)*step(vMapUv.y,.79);
        float wrap=clamp((dot(normal,L)+.35)/1.35,0.,1.)-clamp(dot(normal,L),0.,1.);
        reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*RECIPROCAL_PI*(fw*uTrans*max(-dot(normal,L),0.)+ (1.-fw)*wrap*.35); }
      #endif`);
  };
  mat.customProgramCacheKey = () => 'bird' + (depth ? 'd' : 'c');
}
async function loadRig(THREE, name) {
  const [js, bin] = await Promise.all([fetch(modelFile(`birds/${name}.json`)).then(r => r.json()), fetch(modelFile(`birds/${name}.mesh`)).then(r => r.arrayBuffer())]);
  const TL = new THREE.TextureLoader(), tex = async f => { const t = await TL.loadAsync(textureFile(`birds/${f}`)); t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; return t; };
  const [map, aux] = await Promise.all([tex(name + '.webp'), tex(name + '_x.webp')]); map.colorSpace = THREE.SRGBColorSpace;
  js.map = map; js.aux = aux;
  js.geo = js.lods.map(l => {
    const A = (k, T, n, norm) => new THREE.BufferAttribute(new T(bin, l.at[k][0], l.at[k][1]), n, norm);
    return { position: A('position', Int16Array, 4, true), fold: A('fold', Int16Array, 4, true), normal: A('nrm', Int8Array, 4, true), fnrm: A('fnrm', Int8Array, 4, true), uv: A('uv', Uint16Array, 2, true), bone: A('bone', Uint8Array, 4, false), index: new THREE.BufferAttribute(new Uint16Array(bin, l.at.index[0], l.at.index[1]), 1) };
  });
  js.geo.push(coarse(THREE, js.geo[2])); return js;
}
/** birds under about 26 pixels: same corners, but only triangles between boxes of the body survive (both wing poses are looked at, so nothing tears) */
function coarse(THREE, g, cells = 11) {
  const P = g.position.array, Q = g.fold.array, B = g.bone.array, n = P.length / 4, h = 65535 / cells * .5, id = new Map(), own = new Uint16Array(n), X = g.index.array, I = [], seen = new Set();
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(q => Math.round(P[i * 4 + q] / h) + ',' + Math.round(Q[i * 4 + q] / h / 1.5)).join() + ',' + B[i * 4]; if (!id.has(k)) id.set(k, i); own[i] = id.get(k); }
  for (let t = 0; t < X.length; t += 3) { const a = own[X[t]], b = own[X[t + 1]], c = own[X[t + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); I.push(a, b, c); }
  return { ...g, index: new THREE.BufferAttribute(new Uint16Array(I), 1) };
}
/** One species: up to `max` birds. set rows with writePose(), then draw(lists) */
class Flock {
  constructor(THREE, rig, max, scene) {
    this.rig = rig; this.max = max; this.data = new Float32Array(TW * max * 4); const t = this.tex = new THREE.DataTexture(this.data, TW, max, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
    const u = this.uniforms = { uBones: { value: t }, uScale: { value: rig.scale }, uAux: { value: rig.aux }, uBump: { value: (rig.bump || .004) * FT }, uTrans: { value: rig.trans ?? .35 }, uIrA: { value: new THREE.Color(...(rig.irA || [.1, .1, .3])) }, uIrB: { value: new THREE.Color(...(rig.irB || [.05, .3, .1])) } };
    this.mat = new THREE.MeshStandardMaterial({ map: rig.map, alphaTest: .5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .8, metalness: 0 }); patchBird(this.mat, u, false);
    this.dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: rig.map, alphaTest: .5, side: THREE.DoubleSide }); patchBird(this.dep, u, true);
    this.origin = new THREE.Vector3(); this.mesh = rig.geo.map((g, i) => {
      const G = new THREE.InstancedBufferGeometry(); for (const k in g) if (k !== 'index') G.setAttribute(k, g[k]); G.setIndex(g.index); const a = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute('aRow', a); G.instanceCount = 0;
      const m = new THREE.Mesh(G, this.mat); m.customDepthMaterial = this.dep; m.frustumCulled = false; m.castShadow = i < 2; m.receiveShadow = true; m.visible = false; m.name = `birds:${rig.name}:lod${i}`; scene.add(m); return m;
    });
  }
  setLists(L) { for (let i = 0; i < 4; i++) { const m = this.mesh[i], a = m.geometry.attributes.aRow, n = L[i].length; m.visible = n > 0; m.geometry.instanceCount = n; m.position.copy(this.origin); if (n) { a.array.set(L[i]); a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; } } this.tex.needsUpdate = true; }
  dispose() { for (const m of this.mesh) { m.removeFromParent(); m.geometry.dispose(); } this.mat.dispose(); this.dep.dispose(); this.tex.dispose(); }
}
// ---- pose -> bones -----------------------------------------------------------------------------------------------
const B9 = new Float64Array(NB * 12);
function rx(c, s) { return [1, 0, 0, 0, c, -s, 0, s, c]; } function ry(c, s) { return [c, 0, s, 0, 1, 0, -s, 0, c]; } function rz(c, s) { return [c, -s, 0, s, c, 0, 0, 0, 1]; }
const X = a => rx(Math.cos(a), Math.sin(a)), Y = a => ry(Math.cos(a), Math.sin(a)), Z = a => rz(Math.cos(a), Math.sin(a));
function mm(a, b) { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; }
function mv(m, v) { return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]; }
function put(i, R, P, J) { const k = i * 12, q = mv(R, J); for (let r = 0; r < 3; r++) { B9[k + r * 4] = R[r * 3]; B9[k + r * 4 + 1] = R[r * 3 + 1]; B9[k + r * 4 + 2] = R[r * 3 + 2]; B9[k + r * 4 + 3] = P[r] - q[r]; } }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
function newPose(rig) { const r = rig.leg; return { neck: rig.neckRest.slice(0, 5), head: rig.neckRest[5], nyaw: 0, hyaw: 0, hroll: 0, tail: 0, tailYaw: 0, fold: 1, tailFold: 1, flex: 0, arm: 0, hand: 0, twist: 0, sweep: 0, sac: .001, puff: 0, tibL: r.restTib, tarL: r.restTar, toeL: 0, tibR: r.restTib, tarR: r.restTar, toeR: 0, tint: 1 }; }
/** body-space joint chain of the neck: returns the bill tip in body space (used to solve feeding) */
function billTip(rig, p) { const J = rig.joints; let P = J[1]; for (let i = 0; i < 5; i++) P = add(P, mv(X(-(p.neck[i] - rig.neckRest[i])), sub(J[i + 2], J[i + 1]))); const L = rig.tip || .2; return [P[0], P[1] + Math.sin(p.head) * L, P[2] + Math.cos(p.head) * L]; }
/** write one bird. root = {x,y,z (three feet, y = height of the knee pivot or body), h heading, pitch, roll, scale} */
function writePose(F, row, root, p) {
  const rig = F.rig, J = rig.joints; const pf = p.puff || 0, PF = [1 + .30 * pf, 0, 0, 0, 1 + .20 * pf, 0, 0, 0, 1 + .04 * pf], cB = [0, J[1][1] - .06, J[14][2]]; put(0, pf ? PF : I3, cB, cB); // puffed body feathers (strutting turkey) 
  let P = J[1]; for (let i = 0; i < 6; i++) { const t = (i + 1) / 6, last = i === 5; let R = X(-((last ? p.head : p.neck[i]) - rig.neckRest[i])); const yw = p.nyaw * t + (last ? p.hyaw : 0); if (yw) R = mm(Y(yw), R); if (last && p.hroll) R = mm(R, Z(p.hroll)); put(1 + i, R, P, J[1 + i]); if (!last) P = add(P, mv(R, sub(J[i + 2], J[i + 1]))); }
  { const k = 3 * 12, R = [0, 1, 2, 4, 5, 6, 8, 9, 10].map(i => B9[k + i]), T = [B9[k + 3], B9[k + 7], B9[k + 11]]; put(20, R.map(v => v * p.sac), add(mv(R, J[20]), T), J[20]); } // air sacs and pinnae ride on the neck, sized by p.sac
  let RT = X(p.tail); if (p.tailYaw) RT = mm(RT, Y(p.tailYaw)); put(7, RT, J[7], J[7]);
  const k = 1 - p.fold; for (const s of [1, -1]) { const b = s > 0 ? 8 : 11; let R = k > .001 ? mm(Z(s * p.arm * k), mm(Y(s * p.sweep * k), X(-p.twist * k))) : I3; put(b, R, J[b], J[b]); let Q = add(J[b], mv(R, sub(J[b + 1], J[b]))); if (pf) { const M = mm(R, PF), t = add(cB, mv(PF, sub(J[b], cB))); put(b, M, t, J[b]); put(b + 1, M, add(t, mv(M, sub(J[b + 1], J[b]))), J[b + 1]); put(b + 2, M, add(t, mv(M, sub(J[b + 2], J[b]))), J[b + 2]); continue; } const R1 = k > .001 ? mm(R, Z(s * p.hand * .35 * k)) : I3; put(b + 1, R1, Q, J[b + 1]); Q = add(Q, mv(R1, sub(J[b + 2], J[b + 1]))); put(b + 2, k > .001 ? mm(R1, mm(Y(s * p.sweep * 1.4 * k), Z(s * p.hand * .65 * k))) : I3, Q, J[b + 2]); }
  for (const s of [0, 1]) { const b = 14 + s * 3, R = X(-((s ? p.tibR : p.tibL) - rig.leg.restTib)), R2 = X(-((s ? p.tarR : p.tarL) - rig.leg.restTar)); put(b, R, J[b], J[b]); let Q = add(J[b], mv(R, sub(J[b + 1], J[b]))); put(b + 1, R2, Q, J[b + 1]); Q = add(Q, mv(R2, sub(J[b + 2], J[b + 1]))); put(b + 2, X(-(s ? p.toeR : p.toeL)), Q, J[b + 2]); }
  // body frame: columns left, up, forward
  const sh = Math.sin(root.h), ch = Math.cos(root.h), cp = Math.cos(root.pitch || 0), sp = Math.sin(root.pitch || 0), cr = Math.cos(root.roll || 0), sr = Math.sin(root.roll || 0);
  const f = [sh * cp, sp, -ch * cp], l0 = [-ch, 0, -sh], u0 = [-sh * sp, cp, ch * sp]; // roll>0 = right wing down
  const l = [l0[0] * cr + u0[0] * sr, l0[1] * cr + u0[1] * sr, l0[2] * cr + u0[2] * sr], u = [u0[0] * cr - l0[0] * sr, u0[1] * cr - l0[1] * sr, u0[2] * cr - l0[2] * sr];
  const S = FT * (root.scale || 1), K = [0, J[14][1], J[14][2]], T = [root.x - F.origin.x, root.y - F.origin.y, root.z - F.origin.z], D = F.data, o = row * TW * 4;
  for (let a = 0; a < 3; a++) { const A = l[a] * S, Bq = u[a] * S, C = f[a] * S, t = T[a] - (Bq * K[1] + C * K[2]); for (let i = 0; i < NB; i++) { const q = i * 12, w = o + (i * 3 + a) * 4; D[w] = A * B9[q] + Bq * B9[q + 4] + C * B9[q + 8]; D[w + 1] = A * B9[q + 1] + Bq * B9[q + 5] + C * B9[q + 9]; D[w + 2] = A * B9[q + 2] + Bq * B9[q + 6] + C * B9[q + 10]; D[w + 3] = A * B9[q + 3] + Bq * B9[q + 7] + C * B9[q + 11] + t; } }
  const w = o + 63 * 4; D[w] = p.fold; D[w + 1] = p.tailFold; D[w + 2] = p.flex; D[w + 3] = p.tint;
}
/** leg IK in the body frame, sagittal plane. foot = [fwd, up] relative to the knee (metres, world-level axes), pitch = body pitch. Sets tib/tar angles; the ankle bends backwards. */
function legIK(rig, p, side, fz, fy, pitch) {
  const a = rig.leg.tib, b = rig.leg.tar; let d = Math.hypot(fz, fy); d = Math.min(d, (a + b) * .9995); d = Math.max(d, Math.abs(a - b) + .001); const dir = Math.atan2(fy, fz), c = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))), t = dir - c, ex = Math.cos(t) * a, ey = Math.sin(t) * a, m = Math.atan2(Math.sin(dir) * d - ey, Math.cos(dir) * d - ex);
  if (side) { p.tibR = t - pitch; p.tarR = m - pitch; } else { p.tibL = t - pitch; p.tarL = m - pitch; }
}

/* ============ Bird poses ==================================================================================================== */
// Named poses. Angles in degrees: neck = absolute pitch of the five neck segments in the body frame (0 = level forward, 90 = straight up).
const DPoses = Math.PI / 180;
const POSES = {
  // tip = skull joint to bill tip (m); hz, amp = wingbeats per second and half-stroke in degrees; speed m/s; walk m/s; sources in NOTES.md
  pigeon: { tip: .054, stand: { neck: [35, 52, 62, 60, 48], head: -4, body: 8 }, alert: { neck: [45, 66, 78, 78, 60], head: 2, body: 20 }, feed: { neck: [-10, -34, -56, -62, -58], head: -72, body: -24 }, fly: { neck: [10, 12, 14, 12, 8], head: -2, tib: 160, tar: 172, toe: 0, arm: 4 }, hz: 6, amp: 48, speed: 26.8, walk: .5 },
  goose: { tip: .135, stand: { neck: [35, 66, 84, 84, 66], head: -4, body: 4 }, alert: { neck: [56, 82, 90, 90, 80], head: 2, body: 10 }, feed: { neck: [-18, -40, -56, -62, -60], head: -66, body: -14 }, swim: { neck: [32, 70, 92, 90, 66], head: -4, body: 0, swim: -.032 }, fly: { neck: [8, 5, 3, 2, 0], head: -3, tib: 150, tar: 178, toe: -40, arm: 4 }, hz: 4.2, amp: 36, speed: 17, walk: .7 },
  mallard: { tip: .118, stand: { neck: [34, 62, 80, 82, 58], head: -4, body: 12 }, alert: { neck: [50, 82, 92, 90, 74], head: 0, body: 18 }, feed: { neck: [-20, -44, -56, -58, -52], head: -60, body: -16 }, swim: { neck: [22, 64, 122, 100, 34], head: -8, body: 0, swim: -.017 }, fly: { neck: [12, 10, 8, 5, 2], head: -4, tib: 150, tar: 178, toe: -40, arm: 4 }, hz: 7.5, amp: 42, speed: 19, walk: .45 },
  crane: { tip: .235, stand: { neck: [22, 38, 56, 66, 62], head: -28, body: 23 }, alert: { neck: [26, 44, 58, 64, 62], head: -32, body: 32 }, feed: { neck: [-8, -30, -52, -66, -72], head: -78, body: -16 }, fly: { neck: [4, 2, 1, 0, 0], head: -1, tib: 176, tar: 180, toe: -78, arm: 6 }, dance: { neck: [30, 60, 80, 92, 96], head: 40, body: 24, open: 1, fan: .4, arm: 30, hand: 12 }, bow: { neck: [0, -20, -40, -50, -50], head: -60, body: -8, open: 1, fan: .4, arm: 24, hand: 10 }, hz: 2.6, amp: 34, speed: 15, walk: .8 },
  heron: { tip: .26, stand: { neck: [21, 52, 74, 46, 40], head: -38, body: 32 }, alert: { neck: [20, 42, 54, 48, 44], head: -42, body: 42 }, rest: { neck: [22, 66, 112, 30, -14], head: -58, body: 54 }, stalk: { neck: [4, 28, 74, 40, 28], head: -22, body: 2 }, feed: { neck: [-16, -34, -44, -56, -62], head: -66, body: -12 }, fly: { neck: [34, 100, 166, 176, 30], head: -2, tib: 177, tar: 180, toe: -78, arm: 2 }, hz: 2.55, amp: 38, speed: 10, walk: .35 },
  chicken: { tip: .066, stand: { neck: [38, 60, 74, 72, 54], head: -2, body: 6 }, alert: { neck: [52, 80, 90, 88, 70], head: 4, body: 18 }, feed: { neck: [-16, -38, -52, -56, -52], head: -66, body: -16 }, boom: { neck: [14, 26, 30, 22, 8], head: -14, body: -10, tail: 74, fan: .95, sac: 1, crouch: .24 }, fly: { neck: [14, 12, 10, 8, 4], head: -2, tib: 155, tar: 178, toe: -30, arm: 4 }, hz: 8, amp: 42, speed: 16, walk: .5, glideArm: -8, glideHand: -10 },
  turkey: { tip: .102, stand: { neck: [36, 62, 82, 84, 66], head: -4, body: 8 }, alert: { neck: [52, 78, 92, 92, 80], head: 0, body: 20 }, feed: { neck: [-26, -46, -60, -64, -62], head: -66, body: -26 }, strut: { neck: [58, 112, 138, 70, -8], head: -26, body: -4, tail: 84, fan: 1, crouch: .12, puff: 1 }, fly: { neck: [18, 14, 10, 6, 2], head: -4, tib: 160, tar: 178, toe: -40, arm: 6 }, hz: 5, amp: 44, speed: 17, walk: .9, glideArm: -4, glideHand: -8 },
  eagle: { tip: .155, stand: { neck: [16, 22, 20, 4, -24], head: -50, body: 46 }, alert: { neck: [18, 28, 28, 14, -16], head: -48, body: 50 }, feed: { neck: [-10, -30, -44, -46, -42], head: -70, body: 6 }, fly: { neck: [8, 6, 4, 0, -6], head: -8, tib: 165, tar: 178, toe: -30, arm: 2 }, hz: 2.72, amp: 32, speed: 13, walk: .3, glideArm: 1, glideHand: 2, glideTail: .1 },
  gull: { tip: .086, stand: { neck: [34, 54, 64, 58, 40], head: -4, body: 6 }, alert: { neck: [44, 72, 84, 78, 56], head: 0, body: 12 }, feed: { neck: [-14, -36, -50, -52, -46], head: -60, body: -18 }, swim: { neck: [34, 60, 72, 62, 40], head: -4, body: 2, swim: -.008 }, fly: { neck: [10, 8, 6, 2, -4], head: -10, tib: 165, tar: 178, toe: -40, arm: 6 }, hz: 3.1, amp: 34, speed: 11, walk: .4, glideArm: 7, glideHand: -8, glideTail: .5 },
  swan: { tip: .235, stand: { neck: [32, 68, 92, 92, 80], head: -8, body: 4 }, alert: { neck: [48, 80, 92, 90, 86], head: -4, body: 8 }, feed: { neck: [-10, -36, -56, -66, -64], head: -72, body: -8 }, swim: { neck: [28, 78, 104, 94, 78], head: -10, body: 0, swim: -.055 }, fly: { neck: [6, 4, 2, 1, 0], head: -3, tib: 152, tar: 178, toe: -40, arm: 3 }, hz: 3.4, amp: 34, speed: 18, walk: .5 },
};
function sp(rig) { return POSES[rig.pose || rig.name]; }
const lerp = (a, b, t) => a + (b - a) * t;
function setNeck(p, a, k = 1) { for (let i = 0; i < 5; i++) p.neck[i] = lerp(p.neck[i], a.neck[i] * DPoses, k); p.head = lerp(p.head, a.head * DPoses, k); }
/** static standing leg set-up; returns knee height (m) */
function standLegs(rig, p, pitch, crouch = 0) { const l = rig.leg, h = (l.tib + l.tar) * (rig.legK || .955) * (1 - crouch); legIK(rig, p, 0, .012, -h, pitch); legIK(rig, p, 1, -.02, -h, pitch); p.toeL = p.toeR = -pitch; return h + l.sole; }
function flyLegs(p, a) { p.tibL = p.tibR = (a.tib ?? 178) * DPoses - 2 * Math.PI; p.tarL = p.tarR = (a.tar ?? 180) * DPoses - 2 * Math.PI; p.toeL = p.toeR = (a.toe ?? -80) * DPoses; }
/** wingbeat: phase 0..1; downstroke 0-.5. Hand folds and lags on the upstroke, primaries bend against the air. */
function flap(p, ph, amp, bias, power = 1) { const w = 2 * Math.PI * ph, s = Math.cos(w); p.arm = bias * DPoses + amp * DPoses * s; p.hand = (.35 * amp * Math.cos(w - 1.05) - .30 * amp * Math.max(0, -Math.sin(w - .3))) * DPoses * power; const down = Math.sin(w); p.flex = .16 + .20 * down * power; p.twist = -.16 * down * power; p.sweep = .10 * Math.max(0, -down) * power; }
function applyPose(rig, p, root, name, t) {
  const a = sp(rig), n = name.split(':')[0]; rig.tip = a.tip;
  if (n === 'fly' || n === 'glide') { p.fold = 0; p.tailFold = .55; setNeck(p, a.fly); flyLegs(p, a.fly); n === 'fly' ? flap(p, t, a.amp, a.fly.arm ?? 5) : (p.arm = (a.glideArm ?? 4) * DPoses, p.hand = (a.glideHand ?? 3) * DPoses, p.flex = .30, p.tailFold = a.glideTail ?? .3); root.y = 0; root.pitch = 0; return; }
  const q = a[n] || a.stand; root.pitch = (q.body || 0) * DPoses; setNeck(p, q); if (q.open) { p.fold = 1 - q.open; p.tailFold = 1 - (q.fan || q.open); p.arm = (q.arm || 0) * DPoses; p.hand = (q.hand || 0) * DPoses; p.flex = .1; } if (q.fan !== undefined) p.tailFold = 1 - q.fan; p.tail = (q.tail || 0) * DPoses; if (q.sac) p.sac = q.sac; p.puff = q.puff || 0;
  root.y = q.swim ? q.swim * FT : standLegs(rig, p, root.pitch, q.crouch || 0) * FT; if (q.swim) flyLegs(p, { tib: 200, tar: 200, toe: -40 });
}

/* ============ Pigeons ======================================================================================================= */
// Passenger pigeon passage: a river of birds fixed in the air, the birds flow through it (Audubon: each group repeats the
// "angles, curves and undulations" of the one before at the same spot). Positions are a function of (bird, time) in the vertex shader.
// Units: three.js feet. One instanced draw per level of detail (3), one for the far smoke-like ends, one optional ground shade.
const PATH = `
uniform float uT,uL,uV,uW,uHt,uEnd,uAlt; uniform vec4 uO; uniform vec4 uPh; uniform vec4 uDip[3]; uniform float uG[17]; uniform vec4 uRoost; uniform vec3 uCam;
float gnd(float s){ float k=clamp(s/uL,0.,.9999)*16.; int i=int(k); return mix(uG[i],uG[i+1],k-float(i)); }
vec2 mid(float s){ return vec2(150.*sin(s*.00115+uPh.x)+55.*sin(s*.0029+uPh.y+uT*.012), uW*(.62+.38*sin(s*.0019+uPh.z-uT*.02))); }
vec3 slz(float s,float u,float v,float r){ vec2 m=mid(s); float st=floor((u+1.)*3.5); float q=u+.13*sin(s*.0043+st*2.4+uT*.09);
  float lat=m.x+q*m.y, h=gnd(s)+uAlt+34.*sin(s*.0016+uPh.w)+v*uHt*(.55+.45*sin(s*.0026+uPh.y))+q*uHt*1.5*sin(s*.0013+uPh.z)+9.*sin(s*.0068+q*2.+uPh.x);
  for(int i=0;i<3;i++){ float d=(s-uDip[i].x)/uDip[i].y; if(abs(d)<3.){ float e=exp(-d*d); h-=uDip[i].z*e; lat+=uDip[i].w*sin(d*3.1+q*.5)*e; } }
  h=max(h,gnd(s)+12.+6.*v+10.*r); return vec3(s,lat,h); }
vec3 wpos(float s,float u,float v,float r){ vec3 a=slz(min(s,uL),u,v,r); a.x=s; vec2 F=vec2(sin(uO.z),-cos(uO.z)),R=vec2(cos(uO.z),sin(uO.z)); vec3 p=vec3(uO.x+F.x*(s-uL*.5)+R.x*a.y,a.z,uO.y+F.y*(s-uL*.5)+R.y*a.y);
  if(uRoost.w>.5){ float q=s-uL*.5; if(q>0.){ float g=q/(330.+90.*u), rr=(330.+90.*u)*(1.+.22*v)*exp(-q/2600.)+25.; vec3 c=vec3(uRoost.x+rr*cos(g+uO.z+3.1416),mix(a.z,uRoost.z+18.*(r-.5),smoothstep(300.,3600.,q))+22.*v*exp(-q/2000.)*smoothstep(0.,500.,q),uRoost.y+rr*sin(g+uO.z+3.1416)); p=mix(p,c,smoothstep(0.,500.,q)); } }
  return p; }`;
const VERT = `
attribute float aId; attribute float aSub; uniform highp sampler2D uB; varying float vA; varying float vMot;
vec3 pP,pN; 
void pigeon(vec3 p,vec3 n,float far){ int id=int(aId+.5); vec4 b=texelFetch(uB,ivec2(id&255,id>>8),0); if(aSub>.5){ vec4 h=fract(sin(vec4(b.w+aSub*.37,b.y*3.1+aSub*.71,b.z*1.7+aSub*.53,b.w*2.3+aSub*.19)*vec4(127.1,311.7,74.7,269.5))*43758.5453); b=vec4(b.x+(h.x-.5)*110.,clamp(b.y+(h.y-.5)*.5,-1.1,1.1),h.z*2.-1.,h.w); } float abs_=uV*uT-b.x, s=mod(abs_,uL), enter=abs_-s; vA=(abs_<0.||enter>uEnd)?0.:1.;
  if(uRoost.w>.5&&s>uL*.5+3500.+600.*b.w) vA=0.;
  vA*=smoothstep(0.,900.,s)*smoothstep(uL,uL-900.,s);
  vec3 P=wpos(s,b.y,b.z,b.w), Q=wpos(s+9.,b.y,b.z,b.w); float w1=uT*1.3+b.w*61.,w2=uT*1.9+b.w*97.; P+=vec3(2.6*sin(w1),1.5*sin(w2),2.6*cos(w1*.8)); vec3 f=normalize(Q-P+.0001+vec3(2.6*sin(w1),1.5*sin(w2),2.6*cos(w1*.8)));
  vec3 l=normalize(cross(vec3(0.,1.,0.),f)); float roll=.18*sin(w2)+.10*sin(w1);
  if(far<.5){ vec3 Q2=wpos(s+40.,b.y,b.z,b.w); vec3 f2=normalize(Q2-Q); roll-=clamp(dot(f2-f,l)*2.6,-1.1,1.1); }
  vec3 u=cross(f,l); vec3 l1=l*cos(roll)+u*sin(roll); u=cross(f,l1); l=l1;
  // wingbeat
  float gl=smoothstep(.75,.95,sin(uT*.7+b.w*43.)-3.*max(f.y,0.)), hz=5.6+1.2*b.w, ph=6.28318*(uT*hz+b.w*17.), A=(.80-.62*gl), a1=.06+A*cos(ph), a2=.42*A*cos(ph-1.1)-.55*A*max(0.,-sin(ph-.3)); float ax=abs(p.x), sg=sign(p.x), x0=.026,xw=.112;
  if(ax>x0){ float d1=min(ax,xw)-x0,d2=max(ax-xw,0.); vec2 e1=vec2(cos(a1),sin(a1)),e2=vec2(cos(a1+a2),sin(a1+a2)); float y=p.y-.112; p.x=sg*(x0+e1.x*d1+e2.x*d2-e1.y*y); p.y=.112+e1.y*d1+e2.y*d2+e1.x*y; p.z-=.35*A*max(0.,-sin(ph))*d2; float c=ax>xw?a1+a2:a1; n=vec3(n.x*cos(c)-sg*n.y*sin(c),sg*n.x*sin(c)+n.y*cos(c),n.z); }
  p.y-=.10; p.z+=.03; float sc=3.28084*(.93+.12*b.w); 
  if(far>.5){ float px=2.03*uPx/max(distance(P,uCam),1.); float k=max(1.,1.7/px); sc*=k; vA*=min(1.,1.25/(k*k)); }
  pP=P+(l*p.x+u*p.y+f*p.z)*sc*step(.001,vA); pN=l*n.x+u*n.y+f*n.z; vMot=b.w; }`;
const js = (p, t) => { // CPU copy of the path, for level-of-detail bins and queries
  const { L, W, H, ph, dips, G, alt } = p; const gnd = s => { const k = Math.min(Math.max(s / L, 0), .9999) * 16, i = k | 0; return G[i] + (G[i + 1] - G[i]) * (k - i); }; const mid = s => [150 * Math.sin(s * .00115 + ph[0]) + 55 * Math.sin(s * .0029 + ph[1] + t * .012), W * (.62 + .38 * Math.sin(s * .0019 + ph[2] - t * .02))];
  return (s, u, v, r) => { const m = mid(s), st = Math.floor((u + 1) * 3.5), q = u + .13 * Math.sin(s * .0043 + st * 2.4 + t * .09); let lat = m[0] + q * m[1], h = gnd(s) + alt + 34 * Math.sin(s * .0016 + ph[3]) + v * H * (.55 + .45 * Math.sin(s * .0026 + ph[1])) + q * H * 1.5 * Math.sin(s * .0013 + ph[2]) + 9 * Math.sin(s * .0068 + q * 2 + ph[0]); for (const d of dips) { const e0 = (s - d.x) / d.y; if (Math.abs(e0) < 3) { const e = Math.exp(-e0 * e0); h -= d.z * e; lat += d.w * Math.sin(e0 * 3.1 + q * .5) * e; } } h = Math.max(h, gnd(s) + 12 + 6 * v + 10 * r); const a = p.head, S = Math.sin(a), C = Math.cos(a), P = [p.x + S * (s - L / 2) + C * lat, h, p.y - C * (s - L / 2) + S * lat], R = p.roost, q0 = s - L / 2; if (R && q0 > 0) { const g = q0 / (330 + 90 * u) + a + Math.PI, rr = (330 + 90 * u) * (1 + .22 * v) * Math.exp(-q0 / 2600) + 25, sm = (a, b) => { const t = Math.min(1, Math.max(0, (q0 - a) / (b - a))); return t * t * (3 - 2 * t); }, z = h + (R.z - h) * sm(300, 3600) + 22 * v * Math.exp(-q0 / 2000) * sm(0, 500), k = sm(0, 500), T = [R.x + rr * Math.cos(g), z, -R.y + rr * Math.sin(g)]; return P.map((e, i) => e + (T[i] - e) * k); } return P; };
};
// flock geometry: real outline (swept pointed wing, small head, long graduated tail), colours sampled from the painted model
function birdGeo(THREE, level) {
  const P = [], N = [], C = [], I = [], col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, back = col('#62686d'), belly = col('#bd9480'), breast = col('#8f5f47'), head = col('#5a6167'), vent = col('#e4dcd4'), up = col('#696e73'), un = col('#8f959b'), dark = col('#3d3c41'), tl = col('#c9cac9'), tc = col('#3a3532');
  const v = (p, n, c) => { P.push(...p); const l = Math.hypot(...n) || 1; N.push(n[0] / l, n[1] / l, n[2] / l); C.push(...c); return P.length / 3 - 1; };
  const R = level === 2 ? [[-.27, .092, .012, 'v'], [.02, .10, .040, 'b'], [.135, .116, .004, 'h']] : level ? [[-.085, .094, .010, 'v'], [-.02, .098, .036, 'b'], [.045, .106, .036, 'r'], [.125, .116, .004, 'h']] : [[-.095, .092, .010, 'v'], [-.01, .097, .035, 'b'], [.035, .101, .037, 'r'], [.070, .109, .026, 'r'], [.095, .115, .0165, 'h'], [.133, .116, .0055, 'h'], [.148, .115, .001, 'h']], na = level === 2 ? 2 : level ? 4 : 6, base = P.length / 3;
  R.forEach(([z, y, r, k]) => { for (let j = 0; j < na; j++) { const a = j / na * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a), low = c < -.2; v([r * s, y + r * c * 1.02, z], [s, c, 0], k === 'h' ? head : low ? (k === 'v' ? vent : k === 'b' ? belly : breast) : Math.abs(s) > .9 && k === 'r' ? breast : back); } });
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < (na === 2 ? 1 : na); j++) { const a = i * na + j, b = i * na + (j + 1) % na; I.push(a, b, a + na, b, b + na, a + na); }
  // wings: stations from shoulder to tip: x, leading z, trailing z
  const w = level === 2 ? [[.015, .06, -.05], [.315, -.03, -.055]] : level ? [[.022, .055, -.045], [.112, .070, -.030], [.315, -.035, -.050]] : [[.020, .052, -.048], [.112, .072, -.036], [.205, .055, -.030], [.270, .014, -.033], [.315, -.036, -.052]];
  for (const s of [1, -1]) for (const side of level ? [1] : [1, -1]) { const o = P.length / 3; w.forEach(([x, a, b], i) => { const t = i / (w.length - 1); for (const [z, e] of level ? [[a, 0], [b, 1]] : [[a, 0], [a + (b - a) * .45, .5], [b, 1]]) { const c0 = side > 0 ? up : un, k = side > 0 ? Math.min(1, Math.max(t * 1.5 - .45, (e - .5) * .9)) : Math.max(0, (t - .5) * .9) + (e > .9 ? .25 : 0); v([s * x, .112 + (e === .5 ? .006 : 0) + side * .0006, z], [0, side, 0], c0.map((q, i) => q + (dark[i] - q) * Math.max(0, k))); } }); const n = level ? 2 : 3; for (let i = 0; i < w.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = o + i * n + j, q = [a, a + n, a + 1, a + 1, a + n, a + n + 1]; if (s * side < 0) q.reverse(); I.push(...q); } }
  // tail: long wedge
  for (const side of level === 2 ? [] : level ? [1] : [1, -1]) { const o = P.length / 3, T = level ? [[0, -.07, 0], [.028, -.17, 1], [0, -.295, 0], [-.028, -.17, 1]] : [[0, -.07, 0], [.018, -.09, 1], [.031, -.165, 1], [.020, -.240, 1], [0, -.305, 0], [-.020, -.240, 1], [-.031, -.165, 1], [-.018, -.09, 1]]; const c = v([0, .094 + side * .0006, -.17], [0, side, 0], side > 0 ? tc : tl); T.forEach(([x, z, k]) => v([x, .092 + side * .0006, z], [0, side, 0], k ? tl : side > 0 ? tc : tl)); for (let i = 0; i < T.length; i++) { const a = o + 1 + i, b = o + 1 + (i + 1) % T.length; I.push(...(side > 0 ? [c, a, b] : [c, b, a])); } }
  return { P: new Float32Array(P), N: new Float32Array(N), C: new Float32Array(C), I: new Uint16Array(I) };
}
/** every instance is a knot of `k` birds: repeat the mesh, numbered in aSub */
function knot(THREE, G, k) { const n = G.attributes.position.count, sub = new Float32Array(n * k), out = {}; for (const a in G.attributes) { const A = G.attributes[a]; if (A.isInstancedBufferAttribute) continue; const T = new A.array.constructor(A.array.length * k); for (let i = 0; i < k; i++) T.set(A.array, i * A.array.length); out[a] = new THREE.BufferAttribute(T, A.itemSize, A.normalized); } const I = G.index.array, J = new (n * k > 65535 ? Uint32Array : Uint16Array)(I.length * k); for (let i = 0; i < k; i++) { sub.fill(i, i * n, i * n + n); for (let j = 0; j < I.length; j++) J[i * I.length + j] = I[j] + i * n; } for (const a in out) G.setAttribute(a, out[a]); G.setAttribute('aSub', new THREE.BufferAttribute(sub, 1)); G.setIndex(new THREE.BufferAttribute(J, 1)); }
function createPigeons({ THREE, scene, land, rig, count = 160000, seed = 1, shade = true }) {
  let S = seed * 9301 + 49297; const rnd = () => ((S = (S * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 5; i++) rnd();
  const SUB = 4, L = 6400, V = 88, n = Math.ceil(count / SUB / 256) * 256, data = new Float32Array(n * 4), K = 2 * Math.PI / L;
  const dens = s => 1 + .45 * Math.sin(s * K * 3 + 1) + .30 * Math.sin(s * K * 7 + 2) + .22 * Math.sin(s * K * 17 + .5), cdf = [0]; for (let i = 0; i < 2000; i++) cdf.push(cdf[i] + dens((i + .5) / 2000 * L));
  // birds binned by place in the stream (96 ft x a quarter of its width) so that a bin shares one level of detail
  const B = []; for (let i = 0; i < n; i++) { const q = rnd() * cdf[2000]; let a = 0, b = 2000; while (b - a > 1) { const m = a + b >> 1; cdf[m] <= q ? a = m : b = m; } const g = (rnd() + rnd() + rnd()) / 1.5 - 1, u = Math.max(-1, Math.min(1, g * .75 + (rnd() * 2 - 1) * .4)); B.push([(a + rnd()) / 2000 * L, u, rnd() * 2 - 1, rnd()]); }
  const key = b => (b[0] / 96 | 0) * 4 + Math.min(3, (b[1] + 1) * 2 | 0); B.sort((a, b) => key(a) - key(b)); const bins = []; B.forEach((b, i) => { data.set(b, i * 4); const k = key(b); if (!bins.length || bins.at(-1).k !== k) bins.push({ k, a: i, b: i, s: ((k >> 2) + .5) * 96, u: ((k & 3) + .5) / 2 - 1 }); bins.at(-1).b = i + 1; });
  const tex = new THREE.DataTexture(data, 256, n / 256, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const st = { on: false, t: 0, L, W: 160, H: 38, V, ph: [0, 0, 0, 0], dips: [0, 1, 2].map(() => new THREE.Vector4(0, 400, 0, 0)), G: new Float32Array(17), alt: 135, x: 0, y: 0, head: 0, end: 0 };
  const U = { uB: { value: tex }, uT: { value: 0 }, uL: { value: L }, uV: { value: V }, uW: { value: st.W }, uHt: { value: st.H }, uAlt: { value: st.alt }, uEnd: { value: 0 }, uO: { value: new THREE.Vector4() }, uPh: { value: new THREE.Vector4() }, uDip: { value: st.dips }, uG: { value: st.G }, uRoost: { value: new THREE.Vector4() }, uCam: { value: new THREE.Vector3() }, uPx: { value: 1000 }, uShade: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) } };
  const patch = (mat, far) => { mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uPx;\n' + PATH + VERT).replace('#include <beginnormal_vertex>', `pigeon(position,normal,${far}.); vec3 objectNormal=pN;`).replace('#include <begin_vertex>', 'vec3 transformed=pP;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA; varying float vMot;').replace('#include <color_fragment>', `#include <color_fragment>\n if(vA<.004) discard; diffuseColor.rgb*=.86+.28*vMot; ${far ? 'diffuseColor.a*=vA;' : 'if(vA<.5) discard;'}`); }; mat.customProgramCacheKey = () => 'pig' + far + (mat.map ? 't' : 'v'); return mat; };
  const mk = (src, mat, name) => { const G = new THREE.InstancedBufferGeometry(); if (src.P) { G.setAttribute('position', new THREE.BufferAttribute(src.P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(src.N, 3)); G.setAttribute('color', new THREE.BufferAttribute(src.C, 3)); G.setIndex(new THREE.BufferAttribute(src.I, 1)); } const a = new THREE.InstancedBufferAttribute(new Float32Array({ near: 300, mid: 2600, far: 9000, dots: n }[name]), 1); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute('aId', a); G.instanceCount = 0; const m = new THREE.Mesh(G, mat); m.frustumCulled = false; m.visible = false; m.name = 'pigeons:' + name; scene.add(m); return m; };
  // near: the modelled bird (level 2 of the rig, real feather atlas)
  let near = null; if (rig) { const g = rig.geo[2], P0 = g.position.array, nv = P0.length / 4, P = new Float32Array(nv * 3), k = rig.scale / 32767; for (let i = 0; i < nv; i++) for (let j = 0; j < 3; j++) P[i * 3 + j] = P0[i * 4 + j] * k; const mat = patch(new THREE.MeshStandardMaterial({ map: rig.map, alphaTest: .5, side: THREE.DoubleSide, roughness: .75 }), 0); near = mk({}, mat, 'near'); const G = near.geometry; G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', g.normal); G.setAttribute('uv', g.uv); G.setIndex(g.index); }
  const lam = f => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: !!f, depthWrite: !f }), f), mid = mk(birdGeo(THREE, 0), lam(0), 'mid'), far = mk(birdGeo(THREE, 1), lam(0), 'far'), dots = mk(birdGeo(THREE, 2), lam(1), 'dots'); dots.renderOrder = 5; const LV = [near, mid, far, dots]; for (const m of LV) if (m) knot(THREE, m.geometry, SUB);
  // beyond the drawn birds the river goes on as smoke to the skyline
  const RB = 3, rs = 60, rp = [], ri = []; for (let e = 0; e < 2; e++) for (let i = 0; i <= rs; i++) for (let j = 0; j <= RB; j++) rp.push(e ? L - 900 + i * 300 : 900 - i * 300, j / RB * 2 - 1, 0); for (let e = 0; e < 2; e++) for (let i = 0; i < rs; i++) for (let j = 0; j < RB; j++) { const a = (e * (rs + 1) + i) * (RB + 1) + j; ri.push(a, a + 1, a + RB + 1, a + 1, a + RB + 2, a + RB + 1); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri);
  const smoke = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: { ...U, uCol: { value: new THREE.Color('#4a4d52') } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: PATH + `varying vec3 vP; void main(){ float s=position.x; vec3 p=slz(clamp(s,-1e6,1e6),position.y*1.15,0.,.5); float d=abs(s-uL*.5); vec2 F=vec2(sin(uO.z),-cos(uO.z)),R=vec2(cos(uO.z),sin(uO.z)); vec3 w=vec3(uO.x+F.x*(s-uL*.5)+R.x*p.y,p.z+position.y*uHt,uO.y+F.y*(s-uL*.5)+R.y*p.y); vP=vec3(s,position.y,d); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float uT,uV,uL,uEnd; uniform vec3 uCol; uniform float uAmt; varying vec3 vP; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float x=vP.x-uV*uT; float q=n(vec2(x*.004,vP.y*2.))*.6+n(vec2(x*.013,vP.y*5.))*.4; float head=step(vP.x,uV*uT)*step(uV*uT-uEnd,vP.x+uL); float a=smoothstep(.22,.75,q)*(1.-vP.y*vP.y)*.42*head*smoothstep(uL*.5-900.,uL*.5,vP.z)*exp(-max(vP.z-uL*.5,0.)/6500.); if(a<.004) discard; gl_FragColor=vec4(uCol,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); smoke.frustumCulled = false; smoke.visible = false; smoke.renderOrder = 4; scene.add(smoke);
  // ground shade -----------------------------------------------------------------------------------------------------
  const SHADE = `
  float pgH(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float pgN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(pgH(i),pgH(i+vec2(1,0)),f.x),mix(pgH(i+vec2(0,1)),pgH(i+vec2(1,1)),f.x),f.y); }
  /* 0..1 of the direct sun taken away at a world point */
  float pigeonShade(vec3 w){ if(uShade<=0.||uRoost.w>.5) return 0.; float s=0.,la=0.; vec2 F=vec2(sin(uO.z),-cos(uO.z)),R=vec2(cos(uO.z),sin(uO.z)); vec3 q=w; vec3 g; for(int i=0;i<3;i++){ vec2 d=q.xz-uO.xy; s=dot(d,F)+uL*.5; la=dot(d,R); g=slz(clamp(s,0.,uL),0.,0.,.5); q=w+uSun*((g.z-w.y)/max(uSun.y,.12)); }
    vec2 d=q.xz-uO.xy; s=dot(d,F)+uL*.5; la=dot(d,R); if(s<0.||s>uL) return 0.; vec2 m=mid(s); float e=abs(la-g.y)/(m.y*1.05); float ab=uV*uT-s; if(ab<-400.) return 0.; float x=s-uV*uT; float k=6.2831853/uL; float den=1.-.45*sin(x*k*3.-1.)-.30*sin(x*k*7.-2.)-.22*sin(x*k*17.-.5); den=max(den,.15);
    float mott=.45+.55*smoothstep(.25,.8,pgN(vec2(x,la)*.30)*.6+pgN(vec2(x+uT*3.,la)*.11)*.4); return uShade*clamp((1.-smoothstep(.35,1.15,e))*den*mott*.62,0.,.62)*smoothstep(-400.,300.,ab); }`;
  const shUni = 'uniform float uShade; uniform vec3 uSun;\n';
  /** darken the sun on any lit three.js material (ground, grass, trunks) under the birds */
  const shadePatch = mat => { const old = mat.onBeforeCompile, ok = mat.customProgramCacheKey?.bind(mat); mat.onBeforeCompile = (s, r) => { old?.call(mat, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPgW;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvPgW=(modelMatrix*q).xyz; }'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPgW;\n' + shUni + PATH + SHADE).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float k=1.-pigeonShade(vPgW); reflectedLight.directDiffuse*=k; reflectedLight.directSpecular*=k; }'); }; mat.customProgramCacheKey = () => (ok ? ok() : '') + 'pgs'; mat.needsUpdate = true; };
  let drape = null, dc = [1e9, 1e9]; if (shade) { const g = new THREE.PlaneGeometry(1600, 1600, 48, 48); g.rotateX(-Math.PI / 2); drape = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'varying vec3 vW; varying float vR; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; vR=length(position.xz)/800.; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }', fragmentShader: shUni + PATH + SHADE + 'varying vec3 vW; varying float vR; void main(){ float a=pigeonShade(vW)*.8*smoothstep(1.,.75,vR); if(a<.004) discard; gl_FragColor=vec4(.015,.02,.03,a); }' })); drape.frustumCulled = false; drape.visible = false; drape.renderOrder = 1; scene.add(drape); }
  const api = {
    state: st, uniforms: U, /** ceiling for the nearer shapes; the small far ones come on top */ maxTriangles: 1e9, triangles: 0, shadePatch, get active() { return st.on; }, count: n * SUB, meshes: { near, mid, far, dots, smoke, drape },
    /** start a passage over (x, y) [game feet]. dir = heading in radians, seconds = how long birds keep coming, roost = {x,y,z} grove to pour into */
    start({ x, y, dir = .3, seconds = 180, offset = 60, roost = null, already = 0 }) {
      const R = [Math.cos(dir), Math.sin(dir)]; st.ph = [0, 1, 2, 3].map(() => rnd() * 6.28); st.roost = roost; offset -= 150 * Math.sin(L / 2 * .00115 + st.ph[0]) + 55 * Math.sin(L / 2 * .0029 + st.ph[1]); st.x = x + R[0] * offset; st.y = -y + R[1] * offset; st.head = dir; st.on = true; st.t = already; st.end = seconds * V; st.w = [0, 1, 2].map(() => rnd());
      for (let i = 0; i < 17; i++) { const s = (i / 16 - .5) * L; st.G[i] = land.height(st.x + Math.sin(dir) * s, -(st.y - Math.cos(dir) * s)); } const g = [...st.G]; for (let i = 0; i < 17; i++) st.G[i] = Math.max(g[i], ((g[i - 1] ?? g[i]) + g[i] + (g[i + 1] ?? g[i])) / 3);
      U.uO.value.set(st.x, st.y, dir, 0); U.uPh.value.set(...st.ph); U.uEnd.value = st.end; U.uRoost.value.set(roost ? roost.x : 0, roost ? -roost.y : 0, roost ? roost.z : 0, roost ? 1 : 0); this.dips();
    },
    dips() { // undulations where a hawk struck; they stay in place, then others form
      st.dips.forEach((d, i) => { const T = 47 + i * 13, q = st.t / T + st.w[i], k = Math.floor(q), f = q - k, h = a => { const v = Math.sin(a * 127.1 + i * 311.7 + st.ph[0]) * 43758.5453; return v - Math.floor(v); }, e = Math.sin(Math.PI * f) ** .6; d.set(L * (.5 + (h(k) - .5) * .5), 330 + 260 * h(k + 9), (70 + 75 * h(k + 3)) * e, (h(k + 5) > .5 ? 1 : -1) * (50 + 80 * h(k + 7)) * e); });
    },
    stop() { st.on = false; for (const m of [near, mid, far, dots, smoke, drape]) if (m) m.visible = false; U.uShade.value = 0; },
    /** true height etc. of a sample bird, for sound and for placing the player's first look */
    sample(s = L / 2) { return js(st, st.t)(s, 0, 0, .5); },
    update(dt, camera, sunDir) {
      if (!st.on) return; st.t += dt; if (st.t * V > st.end + L * 1.0 + 4000) return this.stop(); U.uT.value = st.t; this.dips(); const c = camera.getWorldPosition(U.uCam.value); if (sunDir) U.uSun.value.copy(sunDir).normalize(); U.uPx.value = (api.viewH || 900) / (2 * Math.tan(camera.fov * Math.PI / 360)) * camera.zoom;
      const f = js(st, st.t), M = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), fr = new THREE.Frustum().setFromProjectionMatrix(M), sp = new THREE.Sphere(new THREE.Vector3(), 130), nn = [0, 0, 0, 0], share = [.25, .3, .45], cap = LV.map((m, k) => !m ? 0 : k > 2 ? m.geometry.attributes.aId.count : Math.min(m.geometry.attributes.aId.count, api.maxTriangles * share[k] / (m.geometry.index.count / 3) | 0)); let seen = 0;
      const arr = LV.map(m => m?.geometry.attributes.aId.array);
      for (const b of bins) { const ab = V * st.t - b.s; if (ab < -96 || ab - ((ab % L) + L) % L > st.end) continue; const s = ((ab % L) + L) % L; let d = 0; if (st.roost && s > L / 2 + 4100) continue; { const p = f(s, b.u, 0, .5); sp.center.set(...p); if (!fr.intersectsSphere(sp)) continue; d = Math.hypot(p[0] - c.x, p[1] - c.y, p[2] - c.z); } const m = b.b - b.a; let k = d < 95 ? 0 : d < 250 ? 1 : d < 620 ? 2 : 3; while (k < 3 && nn[k] + m > cap[k]) k++; const A = arr[k]; let q = nn[k]; for (let i = b.a; i < b.b; i++) A[q++] = i; nn[k] = q; seen += m; }
      LV.forEach((m, k) => { if (!m) return; m.visible = nn[k] > 0; m.geometry.instanceCount = nn[k]; const a = m.geometry.attributes.aId; if (nn[k]) { a.clearUpdateRanges(); a.addUpdateRange(0, nn[k]); a.needsUpdate = true; } }); api.drawn = nn.map(v => v * SUB); api.triangles = nn.reduce((t, v, k) => t + (v ? v * LV[k].geometry.index.count / 3 : 0), 0); smoke.visible = U.uRoost.value.w < .5;
      U.uShade.value = 1; if (drape) { drape.visible = !api.patched; const x = Math.round(c.x / 60) * 60, z = Math.round(c.z / 60) * 60; if (x !== dc[0] || z !== dc[1]) { dc = [x, z]; const p = drape.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, land.height(x + p.getX(i), -(z + p.getZ(i))) + .15); p.needsUpdate = true; drape.position.set(x, 0, z); } }
    },
    dispose() { for (const m of [near, mid, far, dots, smoke, drape]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } tex.dispose(); },
  }; return api;
}

/* ============ Birds ========================================================================================================= */
// Birds of pre-settlement Chicago. createBirds({THREE, scene, land, trails, seed}) -> { ready, update(dt, camera, player, hour, month), ... }
// Game feet: x east, y north, z up; three.js point (x, z, -y). Heading 0 = north, clockwise.
const D = Math.PI / 180, TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const wrapA = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
// month windows are presence 0..1 for Jan..Dec; flush = feet; n = group size; cell = chance that a 700 ft cell of the right habitat holds a group
const KIND = {
  crane: { max: 48, flush: 210, gap: 9, months: [0, .1, 1, .8, .6, .6, .6, .6, .7, 1, 1, .1], n: m => m >= 4 && m <= 9 ? [2, 3] : [7, 18], cell: .30, shore: [30, 260], fit: g => !g.w && (g.wet > .42 || g.d < 120) && g.shelter < .45, bigTurn: 1 },
  goose: { max: 60, flush: 95, gap: 5, months: [.1, .4, 1, 1, .7, .6, .6, .6, .8, 1, 1, .5], n: m => m >= 4 && m <= 9 ? [2, 5] : [8, 22], cell: .42, shore: [-60, 40], fit: g => g.w ? g.depth > .3 && g.d > -260 : g.wet > .5 && g.d < 160 && g.shelter < .4 },
  mallard: { max: 40, flush: 110, gap: 3.5, months: [.1, .4, 1, 1, .8, .7, .7, .7, .9, 1, 1, .4], n: () => [3, 9], cell: .45, shore: [-40, -8], fit: g => g.w && g.d > -120 && g.depth > .25 },
  heron: { max: 8, flush: 150, gap: 60, months: [0, 0, .6, 1, 1, 1, 1, 1, 1, .8, .2, 0], n: () => [1, 1], cell: .35, shore: [-5, 3], fit: g => g.w ? g.depth < .9 : g.d < 5 },
  chicken: { max: 40, flush: 60, gap: 9, months: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], n: () => [6, 13], cell: .10, fit: g => !g.w && g.wet < .5 && g.shelter < .3 && g.slope < .12 && g.d > 150 },
  turkey: { max: 24, flush: 60, wary: 170, gap: 7, months: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], n: () => [3, 7], cell: .30, fit: g => !g.w && g.shelter > .5 && g.wet < .75 },
  eagle: { max: 4, flush: 260, gap: 90, months: [.8, .9, 1, .8, .6, .5, .5, .5, .7, 1, 1, .9], n: () => [1, 1], cell: .10, shore: [0, 160], soar: true, fit: g => g.d < 200 },
  gull: { max: 40, flush: 55, gap: 5, months: [.8, .9, 1, 1, 1, 1, 1, 1, 1, 1, 1, .9], n: () => [5, 12], cell: .35, shore: [-20, 60], soar: true, fit: g => g.d < 90 && g.sand > .4 },
  swan: { max: 10, flush: 170, gap: 12, months: [0, .1, .9, 1, 1, 1, 1, 1, 1, 1, .6, 0], n: m => m >= 3 && m <= 8 ? [2, 2] : [2, 5], cell: .14, shore: [-90, -14], fit: g => g.w && g.depth > 1 },
  pigeon: { max: 110, flush: 45, gap: 1.6, months: [0, 0, 1, 1, .5, .3, .3, .5, 1, 1, .1, 0], n: () => [35, 90], cell: .20, fit: g => !g.w && g.shelter > .55 && g.wet < .7 },
};
function createBirds({ THREE, scene, land, trails = null, seed = 1, pigeons: pcount = 160000, species = Object.keys(KIND), range = 1500, shade = true, auto = true }) {
  let S = (seed * 48271) % 2147483647 || 1; const rnd = () => ((S = (S * 48271) % 2147483647) / 2147483647), rr = (a, b) => a + (b - a) * rnd();
  const hash = (a, b, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul((c + seed) | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const F = {}, groups = new Map(), bySp = {}; let now = 0, hour = 9, month = 4, pig = null, ready = false, wake = null, skeinT = 25, passT = 40, sun = null; const P = { x: 0, y: 0, vx: 0, vy: 0 };
  const site = (x, y) => { const w = land.water(x, y), g = land.ground(x, y), h = land.height(x, y); return { ...g, d: w.d, w: w.d < 0, level: w.level, depth: w.d < 0 ? w.level - h : 0, h }; };
  const surf = (x, y) => { const w = land.water(x, y), h = land.height(x, y); return w.d < 0 ? { h, lev: w.level, dep: Math.max(0, w.level - h) } : { h, lev: h, dep: 0 }; };
  /** walk from (x, y) down the distance-to-water field to `d` feet from the edge (negative = in the water) */
  const toShore = (x, y, d) => { const ox = x, oy = y; for (let k = 0; k < 5; k++) { const w = land.water(x, y).d, e = w - d; if (Math.abs(e) < 4) return [x, y]; const gx = land.water(x + 6, y).d - w, gy = land.water(x, y + 6).d - w, l = Math.hypot(gx, gy); if (l < .3) return [null, 0]; x -= gx / l * e; y -= gy / l * e; if (Math.hypot(x - ox, y - oy) > 700) return [null, 0]; } return Math.abs(land.water(x, y).d - d) < 12 ? [x, y] : [null, 0]; };
  // ---- loading --------------------------------------------------------------------------------
  const loading = Promise.all(species.map(async k => { const rig = await loadRig(THREE, k); solveFeed(rig); F[k] = new Flock(THREE, rig, KIND[k].max, scene); F[k].free = [...Array(KIND[k].max).keys()].reverse(); bySp[k] = []; })).then(() => { if (pcount) { pig = createPigeons({ THREE, scene, land, rig: F.pigeon?.rig, count: pcount, seed, shade }); } wake = makeWakes(); ready = true; return api; });
  function solveFeed(rig) { // how far into the feeding pose the bill meets the ground
    const a = sp(rig), st = a.stand, fe = a.feed, l = rig.leg, K = rig.joints[14]; rig.tip = a.tip; let best = 1, bd = 9; for (let k = .5; k <= 1.35; k += .025) { const p = newPose(rig); for (let i = 0; i < 5; i++) p.neck[i] = (st.neck[i] + (fe.neck[i] - st.neck[i]) * k) * D; p.head = (st.head + (fe.head - st.head) * k) * D; const b = (st.body + (fe.body - st.body) * k) * D, t = billTip(rig, p), y = (l.tib + l.tar) * (rig.legK || .955) + l.sole + (t[1] - K[1]) * Math.cos(b) + (t[2] - K[2]) * Math.sin(b), e = Math.abs(y - .004); if (e < bd) { bd = e; best = k; } } rig.feedK = best; rig.feedErr = bd; }
  // ---- birds ----------------------------------------------------------------------------------
  function bird(k, x, y, st, g) {
    const f = F[k]; if (!f || !f.free.length) return null; const s = surf(x, y), b = { k, row: f.free.pop(), g, x, y, z: s.h, h: rnd() * TAU, pitch: 0, roll: 0, st, t: rnd() * 9, next: rr(0, 4), act: 'stand', v: 0, vz: 0, ph: rnd(), gait: rnd(), r: rnd(), size: rr(.94, 1.05), p: newPose(f.rig), sac: .001, hy: 0, open: 0, delay: 0, sx: x, sy: y, bow: 0 };
    b.p.tint = rr(.92, 1.06); bySp[k].push(b); return b;
  }
  function drop(b) { const a = bySp[b.k], i = a.indexOf(b); if (i >= 0) a.splice(i, 1); F[b.k].free.push(b.row); }
  function group(k, id, cx, cy, n, st) { const G = { id, k, x: cx, y: cy, st, birds: [], t: 0, lek: false }; const gap = KIND[k].gap; for (let i = 0; i < n; i++) { let x = cx, y = cy, ok = false; for (let q = 0; q < 8 && !ok; q++) { const a = rnd() * TAU, r = gap * Math.sqrt(i + .3) * rr(.7, 1.3); x = cx + Math.cos(a) * r; y = cy + Math.sin(a) * r; const e = surf(x, y); ok = st === 'ground' ? e.dep < .8 : st === 'swim' ? e.dep > .35 : true; } if (!ok) continue; const b = bird(k, x, y, st, G); if (!b) break; if (st === 'swim') b.z = land.water(x, y).level; b.i = G.birds.length; G.birds.push(b); } if (G.birds.length) groups.set(id, G); return G; }
  function release(G) { G.birds.forEach(drop); groups.delete(G.id); }
  // ---- what lives where -----------------------------------------------------------------------
  const CELL = 700; const tried = new Map();
  function populate() {
    const ci = Math.floor(P.x / CELL), cj = Math.floor(P.y / CELL), R = Math.ceil(range / CELL), day = Math.floor(now / 1400); let cells = 0;
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) { const key = i + ',' + j; if (tried.has(key)) continue; const mx = (i + .5) * CELL - P.x, my = (j + .5) * CELL - P.y; if (Math.hypot(mx, my) > range + 300) continue; if (++cells > 3) { api._t = .03; return; } tried.set(key, now); let made = 0; const mid = land.ground((i + .5) * CELL, (j + .5) * CELL), rich = mid.wet > .7 ? 2 : 1;   // marsh holds far more water birds than a plain bank
      const order = species.map((k, q) => [hash(i, j, q * 31 + day * 7 + 5), k, q]).sort((a, b) => a[0] - b[0]); for (const [h, k, q] of order) { const K = KIND[k]; if (h > K.cell * K.months[month - 1] * (K.shore ? rich : 1) || made >= 1 + rich || !F[k]) continue; for (let a = 0; a < 7; a++) { const p0 = [(i + hash(i, j, q * 97 + a * 13)) * CELL, (j + hash(j, i, q * 89 + a * 17)) * CELL], sh = K.shore ? toShore(p0[0], p0[1], K.shore[0] + (K.shore[1] - K.shore[0]) * hash(i, a, q + 3)) : p0, [x, y] = sh[0] === null && rich > 1 && k === 'crane' ? p0 : sh; if (x === null) continue; const g = site(x, y); if (!K.fit(g)) continue; if (Math.hypot(x - P.x, y - P.y) < K.flush * 1.1 && now > 1) continue; if ([...groups.values()].some(G => Math.hypot(G.x - x, G.y - y) < 60)) continue; const [lo, hi] = K.n(month), n = Math.round(lo + (hi - lo) * hash(i, j, q + 51)); const G = group(k, key + k, x, y, n, K.soar && (k === 'eagle' || hash(i, j, 77) > .5) ? 'soar' : g.w && g.depth > .9 ? 'swim' : 'ground'); if (G.st === 'soar') { G.r = k === 'eagle' ? rr(140, 240) : rr(60, 120); G.alt = k === 'eagle' ? rr(220, 420) : rr(50, 120); for (const b of G.birds) { b.a = rnd() * TAU; b.rr = rr(.6, 1.3); b.ra = rr(-20, 25); b.p.fold = 0; b.p.tailFold = .3; } } made++; break; } } }
    for (const [k] of tried) { const [i, j] = k.split(',').map(Number); if (Math.hypot((i + .5) * CELL - P.x, (j + .5) * CELL - P.y) > range + 1400) tried.delete(k); }
    for (const G of groups.values()) { if (G.st === 'skein') { const l = G.birds[0]; if (Math.hypot(l.x - P.x, l.y - P.y) > 6500) release(G); continue; } if (Math.hypot(G.x - P.x, G.y - P.y) > range + 900) release(G); }
  }
  /** a migrating line or V crossing overhead */
  function skein(k = null, near = false) {
    k ??= rnd() < .5 && KIND.crane.months[month - 1] > .7 ? 'crane' : 'goose'; if (!F[k]) return null; const north = month >= 2 && month <= 6, h = (north ? 0 : Math.PI) + rr(-.35, .35), n = Math.min(F[k].free.length, Math.round(rr(9, 26))); if (n < 4) return null; const dist = near ? 500 : 3800, off = rr(-500, 500), x = P.x - Math.sin(h) * dist + Math.cos(h) * off, y = P.y - Math.cos(h) * dist - Math.sin(h) * off, G = { id: 'sk' + (now * 1000 | 0) + k, k, st: 'skein', birds: [], x, y, h, alt: rr(180, 380), side: rnd() < .5 ? 1 : -1 }; const ratio = rr(.25, .75);
    for (let i = 0; i < n; i++) { const b = bird(k, x, y, 'skein', G); if (!b) break; const left = i && (hash(i, 7, 3) < ratio); b.i = i; b.slot = i ? [(left ? -1 : 1), 0] : [0, 0]; G.birds.push(b); b.p.fold = 0; b.p.tailFold = .7; } let a = 0, c = 0; const w = k === 'crane' ? 6.4 : 5; for (const b of G.birds) if (b.i) { const s = b.slot[0]; const q = s < 0 ? ++a : ++c; b.slot = [s * q * w * rr(.92, 1.08), -q * w * rr(1.05, 1.35)]; } const gz = land.height(P.x, P.y); for (const b of G.birds) { b.h = h; b.x = x + Math.cos(h) * b.slot[0] + Math.sin(h) * b.slot[1]; b.y = y - Math.sin(h) * b.slot[0] + Math.cos(h) * b.slot[1]; b.z = gz + G.alt; } groups.set(G.id, G); return G;
  }
  function flush(G, fx = P.x, fy = P.y) {
    if (G.st === 'air' || G.st === 'skein') return; const K = KIND[G.k], away = Math.atan2(G.x - fx, G.y - fy); let best = null; for (let i = 0; i < 40; i++) { const a = away + rr(-1.3, 1.3) * (1 + i / 40), r = rr(420, 1150 + i * 14); let x = G.x + Math.sin(a) * r, y = G.y + Math.cos(a) * r; if (K.shore) { [x, y] = toShore(x, y, rr(...K.shore)); if (x === null) continue; } const g = site(x, y); if (K.fit(g) && Math.hypot(x - fx, y - fy) > K.flush * 2.2) { best = [x, y, g.w && g.depth > .9 ? 'swim' : 'ground']; break; } } best ??= [G.x + Math.sin(away) * 1500, G.y + Math.cos(away) * 1500, 'gone'];
    G.st = 'air'; G.t = 0; G.goal = best; G.away = away; G.loops = rr(.25, .9); G.alt = { crane: 95, goose: 85, mallard: 75, heron: 45, chicken: 22, turkey: 30, gull: 60, swan: 60, pigeon: 60, eagle: 200 }[G.k]; G.spin = rnd() < .5 ? 1 : -1; for (const b of G.birds) { b.delay = (Math.hypot(b.x - fx, b.y - fy) - Math.hypot(G.x - fx, G.y - fy)) * .02 + rr(0, 1.1) + .4; if (b.st === 'soar') { b.st = 'fly'; b.delay = 0; } }
  }
  // ---- one bird, one step ----------------------------------------------------------------------
  function ground(b, dt, G, K, a, alarm) {
    const f = F[b.k], leg = f.rig.leg, p = b.p, swim = b.st === 'swim', d2 = Math.hypot(b.x - P.x, b.y - P.y); b.next -= dt; let q = a.stand, goal = 0, kf = 1; const morn = hour > 4.5 && hour < 9.5;
    if (alarm && b.act !== 'alert' && !b.disp) { b.act = 'alert'; b.next = rr(1.5, 4); }
    if (b.next <= 0) { const r = rnd(); b.disp = 0;
      if (b.k === 'chicken' && G.lek) { b.act = r < .62 ? 'boom' : r < .8 ? 'dash' : 'stand'; b.next = b.act === 'boom' ? 6.5 : rr(1, 2.4); b.t = 0; b.th = b.h + rr(-1.5, 1.5); }
      else if (b.k === 'turkey' && (month === 3 || month === 4 || month === 5) && b.r < .4) { b.act = r < .75 ? 'strut' : 'walk'; b.next = rr(5, 12); b.th = b.h + rr(-1, 1); }
      else if (b.k === 'heron') { b.act = r < .45 ? 'stalk' : r < .8 ? 'alert' : r < .9 ? 'feed' : 'rest'; b.next = b.act === 'feed' ? 1.1 : rr(6, 16); b.th = b.h + rr(-.7, .7); }
      else if (b.k === 'crane' && r < (month <= 4 ? .16 : .05) && !alarm) { b.act = 'dance'; b.t = 0; b.next = 5.2; const o = G.birds.find(o => o !== b && o.act !== 'dance' && Math.hypot(o.x - b.x, o.y - b.y) < 22); if (o) { o.act = 'dance'; o.t = -.6; o.next = 6; b.h = Math.atan2(o.x - b.x, o.y - b.y); o.h = b.h + Math.PI; } }
      else if (swim) { b.act = r < .55 ? 'swim' : 'float'; b.next = rr(4, 12); b.th = b.h + rr(-1.2, 1.2); }
      else { b.act = r < .55 ? 'feed' : r < .8 ? 'walk' : r < .92 ? 'alert' : 'stand'; b.next = b.act === 'feed' ? rr(3, 9) : rr(1.5, 5); b.th = b.h + rr(-1.1, 1.1); }
      const ho = Math.hypot(b.x - G.x, b.y - G.y); if (ho > K.gap * 2.2 * Math.sqrt(G.birds.length) + 12) b.th = Math.atan2(G.x - b.x, G.y - b.y) + rr(-.3, .3); b.gl = rr(-.8, .8); }
    b.t += dt; const run = K.wary && d2 < K.wary; if (run) { b.act = 'walk'; b.th = Math.atan2(b.x - P.x, b.y - P.y); b.next = 1; }
    let lift = 0, open = 0, fan = null, tail = 0, arm = 0, hand = 0, sac = .001, crouch = 0, stamp = 0, body = null;
    switch (b.act) {
      case 'walk': goal = run ? a.walk * 4.2 : a.walk; q = run ? a.alert : a.stand; break; case 'swim': goal = .32 + .2 * b.r; q = a.swim; break; case 'float': q = a.swim; goal = .03; break;
      case 'feed': q = a.feed; kf = f.rig.feedK; { const c = (b.t * .55 + b.r) % 1, k = b.k === 'heron' ? ss(0, .12, b.t % 1.1) * (1 - ss(.5, .9, b.t % 1.1)) : 1 - .22 * (Math.sin(b.t * 7) > .2 ? 1 : 0) * (c < .7 ? 1 : 0); kf *= k; } goal = b.k === 'heron' ? 0 : a.walk * .22 * (Math.sin(b.t * .9 + b.r * 9) > .3 ? 1 : 0); break;
      case 'alert': q = a.alert || a.stand; break; case 'stalk': q = a.stalk; goal = a.walk * .5 * (Math.sin(b.t * .8) > -.2 ? 1 : 0); break; case 'rest': q = a.rest; break;
      case 'strut': q = a.strut; goal = a.walk * .3; fan = 1; tail = 84; crouch = .12; open = .10; arm = -34; break; case 'dash': goal = 1.6; q = a.alert; break;
      case 'boom': { const t = b.t; q = a.boom; const k = ss(.2, .9, t) * (1 - ss(5.6, 6.3, t)); tail = 74 * k; fan = .95 * k; stamp = t > .8 && t < 2.6 ? 1 : 0; sac = Math.max(.001, ss(2.6, 3.4, t) * (1 - ss(5.0, 5.6, t))); crouch = .24 * k; open = .10 * k; arm = -30; kf = k; break; }
      case 'dance': { const t = b.t, bow = ss(0, .5, t) * (1 - ss(.8, 1.2, t)) + ss(3.4, 3.8, t) * (1 - ss(4.2, 4.6, t)), j = ((t - 1.2) / 1.1); let up = 0; for (const o of [0, 1.05]) { const u = j - o; if (u > 0 && u < 1) up = 4 * u * (1 - u); } lift = up * 2.6 * (.7 + .5 * b.r); open = ss(-.1, .5, t) * (1 - ss(4.5, 5.1, t)); q = bow > .3 ? a.bow : a.dance; arm = 18 + 34 * Math.sin(t * 7.2) * (up > 0 ? 1 : .35); hand = 8; fan = .4 * open; break; }
    }
    if (swim) { q = a.swim; if (b.act === 'feed') b.act = 'float'; if (alarm) { goal = .7; b.th = Math.atan2(b.x - P.x, b.y - P.y); } } if (b.k === 'heron' && surf(b.x, b.y).dep > .05 && goal > .2) goal = .2;
    if (b.th !== undefined) b.h += clamp(wrapA(b.th - b.h), -1, 1) * Math.min(1, dt * (goal > 1 ? 4 : 1.6)); b.v += (goal * FT - b.v) * Math.min(1, dt * 3);
    if (b.v > .02) { const nx = b.x + Math.sin(b.h) * b.v * dt, ny = b.y + Math.cos(b.h) * b.v * dt, e = surf(nx, ny); if (swim ? e.dep > .35 : e.dep < (b.k === 'heron' || b.k === 'crane' ? 1.1 : .25)) { b.x = nx; b.y = ny; } else { b.th = b.h + 2.2; b.v = 0; } }
    const s = surf(b.x, b.y), kk = 1 - Math.exp(-dt * 7), kn = 1 - Math.exp(-dt * (b.k === 'heron' && b.act === 'feed' ? 22 : 6)), bodyT = ((body ?? (a.stand.body + ((q.body ?? a.stand.body) - a.stand.body) * kf)) || 0) * D; b.pitch += (bodyT - b.pitch) * kk; b.roll += (0 - b.roll) * kk;
    // walking: the foot on the ground stays there. dip = head held still, then thrown forward
    const hk = (leg.tib + leg.tar) * ((f.rig.legK || .955) - crouch), step = (leg.tib + leg.tar) * (run ? 1.5 : .95) * FT, moving = b.v > .06; if (moving && !swim) b.gait = (b.gait + b.v * dt / (step * 2)) % 1; const bob = moving && !swim ? .5 + .5 * Math.sin(b.gait * 2 * TAU) : 0;
    const nk = a.stand.neck, tN = i => (nk[i] + (q.neck[i] - nk[i]) * kf + (i < 3 ? -7 : 5) * bob) * D; for (let i = 0; i < 5; i++) p.neck[i] += (tN(i) - p.neck[i]) * kn; p.head += ((a.stand.head + (q.head - a.stand.head) * kf) * D - p.head) * kn; const look = b.act === 'alert' || b.act === 'stand' ? b.gl : 0; p.nyaw += (look * .9 - p.nyaw) * kk * .5; p.hyaw += (look * .5 - p.hyaw) * kk;
    if (swim) { const lev = land.water(b.x, b.y).level; b.z = lev + (a.swim.swim - .0) * FT + .03 * Math.sin(now * 1.7 + b.r * 40); b.roll = .025 * Math.sin(now * 1.3 + b.r * 30); p.tibL = p.tibR = -112 * D; p.tarL = p.tarR = -165 * D; p.toeL = p.toeR = .9 + .5 * Math.sin(b.gait * TAU); b.gait = (b.gait + dt * (.4 + b.v)) % 1; }
    else { const base = hk + leg.sole; b.z = s.h + base * FT + lift; for (const e of [0, 1]) { const c = (b.gait + e * .5) % 1, st = .6; let fz, fy = -base + leg.sole; const half = step * st / FT; if (!moving) { fz = e ? -.02 : .015; if (stamp) fy += .012 * Math.max(0, Math.sin(now * 125 + e * Math.PI)); } else if (c < st) fz = half * (.5 - c / st); else { const u = (c - st) / (1 - st); fz = half * (ss(0, 1, u) - .5); fy += (leg.tar * .55 + .01) * Math.sin(Math.PI * u); } if (lift > .05) { fy = -hk * .93; fz = -.05; } legIK(f.rig, p, e, fz, fy, b.pitch); const toe = moving && c >= st ? -1.1 * Math.sin(Math.PI * (c - st) / (1 - st)) : lift > .05 ? -.9 : 0; if (e) p.toeR = toe - b.pitch; else p.toeL = toe - b.pitch; } }
    p.fold += (1 - open - p.fold) * kk; p.tailFold += ((fan === null ? 1 : 1 - fan) - p.tailFold) * kk; p.tail += (tail * D - p.tail) * kk; p.arm += (arm * D - p.arm) * Math.min(1, dt * 14); p.hand += (hand * D - p.hand) * kk; p.flex += (.08 * open - p.flex) * kk; p.twist = p.sweep = 0; p.sac = sac; p.puff += ((q.puff || 0) - p.puff) * kk * .4; if (p.puff < .01) p.puff = 0;
  }
  function fly(b, dt, G, K, a) {
    const p = b.p, cruise = a.speed * FT * .92; b.t += dt; let tx, ty, tz, sp = cruise, power = 1, landK = 0, gl = 0; const gh = surf(b.x, b.y).lev;
    if (b.st === 'skein') { const l = G.birds[0]; if (b === l) { G.h += Math.sin(now * .13 + b.r * 9) * .012 * dt; b.h = G.h; b.x += Math.sin(b.h) * cruise * dt; b.y += Math.cos(b.h) * cruise * dt; b.roll = 0; } else { const w = [Math.sin(now * .5 + b.r * 40) * 1.4, Math.sin(now * .37 + b.r * 70) * 1.8], ch = Math.cos(l.h), sh = Math.sin(l.h), wob = Math.sin(now * .21 - Math.abs(b.slot[1]) * .02) * 5 * Math.min(1, Math.abs(b.slot[1]) / 40), X = b.slot[0] + w[0] + wob, Y = b.slot[1] + w[1]; const nx = l.x + ch * X + sh * Y, ny = l.y - sh * X + ch * Y, k = dt > .5 ? 1 : 1 - Math.exp(-dt * 1.4); b.x += Math.sin(l.h) * cruise * dt; b.y += Math.cos(l.h) * cruise * dt; b.x += (nx - b.x) * k; b.y += (ny - b.y) * k; b.h = l.h; } b.z += (land.height(P.x, P.y) * .4 + G.alt + 3 * Math.sin(now * .4 + b.r * 50) - b.z) * Math.min(1, dt * .5); b.pitch = 0; G.x = l.x; G.y = l.y; }
    else if (b.st === 'soar') { const w = cruise * (b.k === 'eagle' ? .85 : 1) / (G.r * b.rr); b.a += w * dt; const c = Math.cos(b.a), s = Math.sin(b.a); b.x = G.x + c * G.r * b.rr; b.y = G.y + s * G.r * b.rr; b.z = gh * .3 + G.h0 + G.alt + b.ra + 12 * Math.sin(now * .11 + b.r * 9); b.h = Math.atan2(-s, c); b.roll = -Math.atan(cruise * w / 32.2); b.pitch = .03; G.x += Math.sin(now * .02 + G.birds.length) * 3 * dt; gl = b.k === 'eagle' ? 1 : ss(-.2, .3, Math.sin(now * .5 + b.r * 20)); b.v = cruise; }
    else { const land1 = G.phase === 'land' && G.goal[2] !== 'gone'; b.v ||= 1; if (b.st === 'up') { b.up += dt; }
      const ox = Math.sin(b.r * 91) * (8 + 5 * Math.sqrt(b.i)) * (K.gap / 5 + .4), oy = Math.cos(b.r * 57) * (8 + 5 * Math.sqrt(b.i)) * (K.gap / 5 + .4); if (land1) { tx = b.lx; ty = b.ly; } else { tx = G.fx + ox; ty = G.fy + oy; }
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy); tz = land1 ? surf(b.lx, b.ly).lev + clamp((d - 6) * .22, 0, G.alt) : gh + G.alt * (.8 + .4 * b.r); if (land1) { const Ld = Math.max(130, cruise * 3); landK = 1 - ss(12, Ld, d); sp = Math.max(14, cruise * (1 - .8 * landK)); if (d > Ld) gl = b.r > .3 ? .8 : 0; } else { sp = clamp(cruise * (.8 + d / 260), cruise * .7, cruise * 1.25); if (b.up < 3) power = 1.4; }
      const want = Math.atan2(dx, dy), rate = land1 ? 1.4 + 2.5 * landK : K.bigTurn ? .55 : .8, dh = clamp(wrapA(want - b.h), -rate, rate), k = Math.min(1, dt * 1.6); b.tr = (b.tr || 0) + (dh - (b.tr || 0)) * k; b.h += b.tr * dt * (b.up < 1 ? .4 : 1); b.v += (sp - b.v) * Math.min(1, dt * (landK ? 2.4 : .9)); b.x += Math.sin(b.h) * b.v * dt; b.y += Math.cos(b.h) * b.v * dt; const vz = clamp((tz - b.z) * .9, -b.v * .34, b.v * .30 + (b.k === 'mallard' || b.k === 'pigeon' || b.k === 'turkey' ? 7 : 2)); b.vz += (vz - b.vz) * Math.min(1, dt * 2.2); b.z += b.vz * dt; if (b.z < gh + (landK ? .8 : 2.5)) b.z = gh + (landK ? .8 : 2.5);
      b.roll += (Math.atan(b.tr * b.v / 32.2) - b.roll) * Math.min(1, dt * 4); const aoa = .06 + .55 * landK + (b.up < 1.6 ? .28 : 0); b.pitch += (Math.atan2(b.vz, Math.max(b.v, 10)) * .8 + aoa * (landK || b.up < 1.6 ? 1 : .6) - b.pitch) * Math.min(1, dt * 4);
      if (land1 && (d < 4 + b.v * dt || (d < 34 && Math.abs(wrapA(want - b.h)) > 1.3))) { b.st = G.goal[2] === 'swim' ? 'swim' : 'ground'; b.act = 'stand'; b.next = rr(2, 5); b.v = Math.min(b.v, 4); b.vz = 0; b.th = b.h; b.pitch = 0; return; } }
    if (b.k === 'chicken' || b.k === 'turkey') gl = Math.max(gl, ss(.1, .4, Math.sin(b.t * 1.5 + b.r * 6)) * (b.up > 2.2 ? 1 : 0)); if (b.k === 'heron' || b.k === 'swan' || b.k === 'goose') gl *= .6;
    b.gl2 = (b.gl2 ?? gl) + (gl - (b.gl2 ?? gl)) * Math.min(1, dt * 3); gl = b.gl2; const hz = a.hz * (1 + .35 * (power - 1) + .25 * landK) * (.96 + .08 * b.r); b.ph = (b.ph + hz * dt) % 1; flap(p, b.ph, a.amp * power * (1 - gl) * (1 + .25 * landK), (a.fly.arm || 0) * (1 - gl) + (a.glideArm ?? 4) * gl + 10 * landK); if (gl > 0) { p.hand += (a.glideHand ?? 3) * D * gl; p.flex = p.flex * (1 - gl) + .28 * gl; }
    if (b.k === 'crane') p.arm += 5 * D * Math.sin(b.ph * TAU * 2) * (1 - gl); // quick upstroke, slower downstroke
    const k5 = 1 - Math.exp(-dt * 5), fl = a.fly, low = landK; for (let i = 0; i < 5; i++) p.neck[i] += ((fl.neck[i] + (a.stand.neck[i] - fl.neck[i]) * low * .5) * D - p.neck[i]) * k5; p.head += (fl.head * D - p.head) * k5; p.nyaw += -p.nyaw * k5; p.hyaw += -p.hyaw * k5; const tb = ((fl.tib - 360) * (1 - low) + -115 * low) * D, ta = ((fl.tar - 360) * (1 - low) + -80 * low) * D; for (const e of ['tibL', 'tibR']) p[e] += (tb - p[e]) * k5; for (const e of ['tarL', 'tarR']) p[e] += (ta - p[e]) * k5; for (const e of ['toeL', 'toeR']) p[e] += (fl.toe * D * (1 - low) - p[e]) * k5;
    p.fold += (0 - p.fold) * (1 - Math.exp(-dt * 12)); p.tailFold += (.62 - .45 * Math.max(gl * .7, landK, b.up < 1 ? .8 : 0) - p.tailFold) * k5; p.tail += (-.35 * landK - p.tail) * k5; p.sac = .001; p.puff = 0;
  }
  function step(dt) {
    const sp$1 = Math.hypot(P.vx, P.vy);
    const DT = dt; for (const G of groups.values()) { G.acc = (G.acc || 0) + DT; if (G.acc < .19 && (G.st === 'ground' || G.st === 'swim') && Math.hypot(G.x - P.x, G.y - P.y) > 650) continue; dt = G.acc; G.acc = 0; const K = KIND[G.k], a = sp(F[G.k].rig); G.t += dt; const l = G.birds[0]; if (!l) { groups.delete(G.id); continue; } G.h0 ??= land.height(G.x, G.y) * .7;
      if (G.k === 'chicken') G.lek = month >= 3 && month <= 5 && hour > 4.5 && hour < 9.5 && G.st !== 'air';
      let dm = 1e9; if (G.st === 'ground' || G.st === 'swim') for (const b of G.birds) dm = Math.min(dm, Math.hypot(b.x - P.x, b.y - P.y, (P.up || 0) * .8)); const fr = K.flush * (.65 + Math.min(1.1, sp$1 / 14)) * (G.lek ? .8 : 1), alarm = dm < fr * 1.8; if (dm < fr) flush(G);
      if (G.st === 'air') { // the point the flock follows: out, round in a wide turn, then down on the new ground
        const [gx, gy, m] = G.goal, R = { crane: 420, goose: 380, swan: 380, mallard: 260, pigeon: 200, heron: 200 }[G.k] || 0; if (G.fx === undefined) { G.fx = G.x; G.fy = G.y; } const v = a.speed * FT * .92; if (G.t < 4 || m === 'gone') { G.fx = G.x + Math.sin(G.away) * (60 + v * G.t); G.fy = G.y + Math.cos(G.away) * (60 + v * G.t); G.ang = undefined; if (m === 'gone' && G.t > 40) { release(G); continue; } } else if (R && G.phase !== 'land') { if (G.ang === undefined) { G.ang = Math.atan2(G.fy - gy, G.fx - gx); G.rad = Math.max(R, Math.hypot(G.fy - gy, G.fx - gx)); G.a0 = G.ang; } G.rad += (R - G.rad) * Math.min(1, dt * .25); G.ang += G.spin * v / G.rad * dt; G.fx = gx + Math.cos(G.ang) * G.rad; G.fy = gy + Math.sin(G.ang) * G.rad; if (Math.abs(G.ang - G.a0) > TAU * G.loops) G.phase = 'land'; } else G.phase = 'land';
        if (G.phase === 'land' && !G.set) { G.set = 1; for (const b of G.birds) { let x = gx, y = gy; for (let q = 0; q < 10; q++) { const an = rnd() * TAU, r = K.gap * Math.sqrt(b.i + .3) * rr(.8, 1.4); x = gx + Math.cos(an) * r; y = gy + Math.sin(an) * r; const e = surf(x, y); if (m === 'swim' ? e.dep > .4 : e.dep < .6) break; } b.lx = x; b.ly = y; } }
        if (G.birds.every(b => b.st === 'ground' || b.st === 'swim') && G.phase === 'land') { G.st = m; G.x = gx; G.y = gy; G.phase = G.set = undefined; G.fx = G.fy = undefined; } }
      for (const b of G.birds) { if (G.st === 'air' && (b.st === 'ground' || b.st === 'swim') && G.phase !== 'land') { b.delay -= dt; if (b.delay <= 0) { b.st = 'fly'; b.up = 0; b.v = Math.max(b.v, 9); b.vz = 5; b.h += wrapA(G.away - b.h) * .8; b.disp = 0; } }
        if (b.st === 'ground' || b.st === 'swim') ground(b, dt, G, K, a, alarm || G.st === 'air'); else fly(b, dt, G, K, a); } }
  }
  // ---- wakes ------------------------------------------------------------------------------------
  function makeWakes() { const n = 48, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1, 1, 1); q.rotateX(-Math.PI / 2); g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index); const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aA', a); g.setAttribute('aB', b); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, uniforms: { uT: { value: 0 }, uSky: { value: new THREE.Color('#c8d6e0') } }, vertexShader: 'attribute vec4 aA,aB; varying vec2 vP; varying vec4 vB; void main(){ float L=aB.y; vec2 p=vec2(position.x*L*.9,position.z*L); p.y+=L*.42; vP=p; vB=aB; float s=sin(aA.w),c=cos(aA.w); vec2 q=vec2(c*p.x-s*p.y,s*p.x+c*p.y); gl_Position=projectionMatrix*viewMatrix*vec4(aA.x+q.x,aA.y+.03,aA.z+q.y,1.); }',
      fragmentShader: `uniform float uT; uniform vec3 uSky; varying vec2 vP; varying vec4 vB; void main(){ float v=vB.x, L=vB.y, w=vB.z; float y=vP.y, x=abs(vP.x); float lam=.55+.16*v*v; float sl=.36; float d=x-(w*.45+max(y+w*.5,0.)*sl); float aw=.10+.06*max(y,0.); float arm=(exp(-pow(d/aw,2.))-.8*exp(-pow((d+aw*1.7)/aw,2.)))*(.72+.18*sin(y*1.13+sign(vP.x)*1.7+uT*.6)+.10*sin(y*2.71-uT*.9));   /* one lit ridge and its trough, uneven along its length */ float tr=(x<w*.45+y*sl&&y>0.)?.07*sin(y/lam*6.2831)*exp(-y*.45):0.; float r=length(vP); float ring=.35*sin(r/.30*6.2831-uT*9.)*exp(-max(r-w*.6,0.)*1.7)*(1.-min(1.,v*1.2)); float h=(arm*exp(-max(y,0.)*.24)*step(-w,y)+tr)*min(1.,v*1.4)+ring; h*=smoothstep(L*.92,L*.5,y)*smoothstep(-w*1.4,-w*.6,y); float a=abs(h)*.26; if(a<.01) discard; gl_FragColor=vec4(h>0.?uSky:uSky*.12,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.visible = false; m.renderOrder = 3; m.name = 'birds:wakes'; scene.add(m); return { m, a, b, n }; }
  const list = [];
  function draw(camera, viewH) {
    const c = camera.getWorldPosition(new THREE.Vector3()), k = viewH / (2 * Math.tan(camera.fov * Math.PI / 360)) * camera.zoom, fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), s = new THREE.Sphere(); let nw = 0, drawn = 0;
    const near = [], lists = {}; let left = api.maxTriangles; api.lod = [0, 0, 0, 0]; api.triangles = 0;
    for (const kd in F) { const f = F[kd], len = f.rig.scale * FT; lists[kd] = [[], [], [], []]; f.origin.set(Math.round(c.x / 256) * 256, 0, Math.round(c.z / 256) * 256);
      for (const b of bySp[kd]) { const x = b.x, y = b.z, z = -b.y, d = Math.hypot(x - c.x, y - c.y, z - c.z), px = len * 1.2 * k / d; s.center.set(x, y, z); s.radius = len * 1.3 + (d < 260 ? 14 : 0); if (px < 1.4 || !fr.intersectsSphere(s)) continue; near.push([px, d, b, kd]); } }
    near.sort((p, q) => q[0] - p[0]);       // the biggest on the screen first; when the triangles run short the rest get plainer shapes
    near.forEach(([px, d, b, kd], i) => { const f = F[kd], len = f.rig.scale * FT, tris = f.mesh.map((m, l) => m.geometry.index.count / 3), x = b.x, y = b.z, z = -b.y, share = left - (near.length - i - 1) * tris[3]; let l = px > api.lodPx[0] ? 0 : px > api.lodPx[1] ? 1 : px > api.lodPx[2] ? 2 : 3; while (l < 3 && tris[l] > share) l++; if (tris[l] > left) return; left -= tris[l]; api.triangles += tris[l];
      writePose(f, b.row, { x, y, z, h: b.h, pitch: b.pitch, roll: b.roll, scale: b.size }, b.p); lists[kd][l].push(b.row); api.lod[l]++; drawn++; if (b.st === 'swim' && d < 420 && nw < wake.n) { const w = len * .25; wake.a.setXYZW(nw, x, land.water(b.x, b.y).level, z, b.h); wake.b.setXYZW(nw, b.v / FT, w * 4 + b.v * 5 + 2, w, b.r); nw++; } });
    for (const kd in F) F[kd].setLists(lists[kd]);
    wake.m.visible = nw > 0; wake.m.geometry.instanceCount = nw; wake.a.needsUpdate = wake.b.needsUpdate = true; wake.m.material.uniforms.uT.value = now; api.drawn = drawn;
  }
  const api = {
    /** pixels a bird must fill for the full, the middle and the light model, and a ceiling for all of them together */ lodPx: [190, 46, 26], maxTriangles: 1e9,
    ready: loading, F, groups, by: bySp, get pigeons() { return pig; }, KIND, group: (k, x, y, n, st = 'ground', id = 'user' + rnd()) => group(k, id, x, y, n, st), skein, flush, release, list,
    /** call when a shot, dog or fire should put everything up within r feet */
    startle(x, y, r = 600) { for (const G of groups.values()) if (Math.hypot(G.x - x, G.y - y) < r) flush(G, x, y); },
    /** passenger pigeon passage now; see pigeons.js start() */
    passage(o = {}) { if (!pig) return; const north = month >= 2 && month <= 6; pig.start({ x: P.x, y: P.y, dir: north ? .25 : Math.PI + .25, ...o }); },
    /** every lit material patched with this darkens under the pigeons; then the draped ground shade is switched off */
    shadePatch(m) { if (pig) { pig.shadePatch(m); pig.patched = true; } },
    update(dt, camera, player, h = 9, mo = 4, sunDir = null) { if (!ready) return; hour = h; month = clamp(Math.round(mo), 1, 12); Object.assign(P, player); now += dt; if (auto) { api._t = (api._t ?? 0) - dt; if (api._t <= 0) { api._t = 1.5; populate(); } const day = hour > 5 && hour < 19.5; skeinT -= dt; if (skeinT < 0 && day) { skeinT = rr(70, 160) / Math.max(.15, Math.max(KIND.goose.months[month - 1], KIND.crane.months[month - 1]) - .5); if (KIND.goose.months[month - 1] > .75) skein(); } passT -= dt; if (pig && passT < 0 && day) { const p = KIND.pigeon.months[month - 1]; passT = rr(500, 1100); if (p > .8 && !pig.active) api.passage({ seconds: rr(150, 420), offset: rr(-220, 220) }); } }
      let left = Math.min(dt, 10); while (left > 1e-6) { const q = Math.min(left, .05); step(q); left -= q; } const vh = api.viewH || (typeof innerHeight === 'undefined' ? 900 : innerHeight); draw(camera, vh); if (pig) { pig.viewH = vh; if (api.flockTriangles) pig.maxTriangles = api.flockTriangles; pig.update(dt, camera, sunDir); } },
    dispose() { for (const k in F) F[k].dispose(); pig?.dispose(); wake?.m.removeFromParent(); },
  };
  return api;
}

/* ============ Animals, all together ========================================================================================= */
// Animals, birds and the trails they wear, for the walkable land page.
//   await prepareWildlife(land)                     before the ground is shaped: gives land.wear and land.carve
//   const W = await mountWildlife(scene, land, camera, options)     -> { update(dt, time), dispose(), ... }
// Everything it needs is in ./wildlife/ . Animals load one at a time, only the kinds that are near.
// options: { level: 0|1|2 (default land.quality), phone, light (after a load that stopped half way), year (default land.year), covers(x, y) true where the city stands,
//            hour, month, seed, animals: true, birds: true }.   setYear(y) may be called at any time.
// Wild herds with a place of their own: wildlife/herds.json. Farm cattle: wildlife/farm/cattle.js, from the farm list wildlife/farm/farms.json.
// Far animals are flat pictures (wildlife/runtime/flat.js), so every level shows every herd; the levels only differ in how many of the near ones are real models.

const models = (files, sp) => modelFile(`animals/${files}/${sp}/`);
/** triangles are for animals and birds together, shadow pass included. models: most animals drawn as models; flatPx: below this height on the screen (pixels) an animal is a picture */
const NEARBIRDS = ['crane', 'goose', 'mallard', 'heron', 'gull', 'pigeon'];
const LEVELS = {
  light: { animals: 9000, birds: 0, active: 60, spawn: 2300, models: 4, flatPx: 80, crowd: 1, count: 'phone', cows: 26, cowRange: 1100, shadows: false, files: 'light', fur: false },
  phone: { animals: 14000, birds: 6000, active: 80, spawn: 2400, models: 7, flatPx: 64, crowd: 1, count: 'phone', cows: 36, cowRange: 1300, shadows: false, files: 'light', fur: false, flock: 2400, near: 3000, birdRange: 1000, birdPx: [1e9, 190, 56], kinds: ['crane', 'goose', 'mallard', 'pigeon'] },
  0: { animals: 24000, birds: 10000, active: 130, spawn: 2800, models: 14, flatPx: 46, crowd: 1.3, count: 'fast', cows: 70, cowRange: 1700, shadows: false, files: 'light', fur: false, flock: 4800, near: 5000, birdRange: 1200, birdPx: [1e9, 150, 44], kinds: NEARBIRDS },
  1: { animals: 95000, birds: 45000, active: 200, spawn: 3200, models: 90, flatPx: 34, crowd: 1.6, count: 'good', cows: 120, cowRange: 2200, shadows: true, files: 'full', fur: true, flock: 24000, near: 50000, birdRange: 1300, birdPx: [260, 60, 28] },
  2: { animals: 420000, birds: 200000, active: 240, spawn: 3400, models: 240, flatPx: 26, crowd: 1.6, count: 'good', cows: 160, cowRange: 2600, shadows: true, files: 'full', fur: true, flock: 160000, near: 400000, birdRange: 1500, birdPx: [190, 46, 26] } };
const MODELS = { bison: ['bull', 'cow', 'calf'], elk: ['bull', 'cow'], deer: ['buck', 'doe', 'fawn'], wolf: [''], bear: [''], beaver: [''], cow: ['red', 'roan', 'holstein', 'jersey', 'calf_red', 'calf_holstein'] };
/** last year each wild kind is met here. Bison: last kill on record in Illinois 1808, the page's rule says about 1800; elk: gone by the early 1800s; bear: by 1870. Beaver, wolf and deer: our guess (research/YEARS.md) */
const LAST = { bison: 1800, elk: 1812, beaver: 1825, wolf: 1855, bear: 1845, deer: 1880 }, COWS = [1833, 1932], BIRDS = 1885;
const key = (sp, v) => v ? `${sp}_${v}` : sp, wildIn = y => Object.keys(LAST).filter(k => y <= LAST[k]);

/** left(x, y), if given: how much of a trail is still there, 0..1 */
async function prepareWildlife(land, left = null) {
  if (land.animalTrails) return land.animalTrails;
  const T = await loadTrails(mapFile('animals/trails/trails.json')); T.land = land; land.animalTrails = T;
  if (left) { const at = T.at, cut = T.carve; T.at = (x, y, o) => { const q = at.call(T, x, y, o); if (q.here > 0) { const k = left(x, y); q.here *= k; q.wear *= k; if (k < .02) q.d = Infinity; } return q; }; T.carve = (x, y, ...a) => { const c = cut.call(T, x, y, ...a); return c ? c * left(x, y) : c; }; }
  // other people's trails can be there already: the more worn one wins, the deeper one cuts
  const spot = {}, wear = land.wear, carve = land.carve;
  land.wear = wear ? (x, y) => Math.max(wear(x, y), T.at(x, y, spot).here) : (x, y) => T.at(x, y, spot).here;
  land.carve = (x, y, cell = 0) => { const a = carve ? carve(x, y, cell) : 0; if (cell > 8) return a; const b = T.carve(x, y); return Math.abs(a) > Math.abs(b) ? a : b; };      // nobody sees a path's depth on a wide grid, and asking for it there costs thirty times the rest
  // land.trail: where the ground needs its finest picture for feet and hooves (cover2/roads/window.js)
  const boxes = new Map(), o = {}, wide = (x, y, r) => { const s = r > 60 ? 512 : 64, i = Math.floor(x / s), j = Math.floor(y / s), k = (s > 64 ? 'a' : '') + i + ',' + j; let b = boxes.get(k); if (!b) { b = T.near((i + .5) * s, (j + .5) * s, s > 64 ? 1000 : 75); if (boxes.size > 4000) boxes.clear(); boxes.set(k, b = { any: b.paths.length + b.places.length > 0, places: b.places }); } return b; };
  land.trail = { any: (x, y, r = 5) => { const b = wide(x, y, r); if (r > 60 || !b.any) return b.any; if (T.at(x, y, o).d - o.width * .5 - 4 < r) return true; for (const p of b.places) if (Math.hypot(p.x - x, p.y - y) < p.r * 1.7 + r) return true; return false; }, wear: (x, y) => land.wear(x, y), height: (x, y) => land.height(x, y) };
  return T;
}

/** hour of the day that fits where the sun stands (land.sun, three.js axes: x east, z south) */
const hourOf = (sun, month) => { const el = Math.asin(Math.max(-1, Math.min(1, sun.y))), top = (71.5 - 23.4 * (1 - Math.cos((month - 6.7) / 6 * Math.PI)) ) * Math.PI / 180, half = 6 + 1.6 * Math.cos((month - 6.7) / 6 * Math.PI), k = Math.acos(Math.max(-1, Math.min(1, Math.sin(el) / Math.sin(top)))) / (Math.PI / 2) * half; return 12 + (sun.x > 0 ? -k : k); };

async function mountWildlife(scene, land, camera, options = {}) {
  const level = options.level ?? land.quality ?? 1, phone = options.phone ?? globalThis.matchMedia?.('(pointer:coarse)').matches ?? false, L = LEVELS[options.light ? 'light' : phone && !level ? 'phone' : level], covers = options.covers || null; let year = options.year ?? land.year ?? 1790; const month = options.month ?? land.month ?? 9, renderer = options.renderer || land.renderer, seed = options.seed ?? 1690;
  const T = land.animalTrails || (wildIn(year).length ? await prepareWildlife(land) : null), group = new THREE.Group(); group.name = 'wildlife'; scene.add(group);
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');

  /* ---- animals ---- */
  let F = null, V = null, cattle = null; const metas = {}, state = {}, all = [], json = f => fetch(f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }); let busy = false, look = 0;
  if (options.animals !== false) {
    const [species, placed, list] = await Promise.all([json(mapFile('animals/research/species.json')), json(mapFile('animals/herds.json')).catch(() => []), json(mapFile('animals/farm/farms.json')).catch(e => { console.warn('wildlife: no farm list', e); return null; }), ...Object.entries(MODELS).flatMap(([sp, vs]) => vs.map(async v => { metas[key(sp, v)] = await json(`${models(L.files, sp)}${key(sp, v)}.json`); }))]);
    if (T && wildIn(year).length) F = createFauna({ land, trails: T, species: mergeSpecies(species, metas), seed, maxActive: L.active, spawnRadius: L.spawn, hideRadius: Math.min(2200, L.spawn * .7), obstacles: (x, y, r) => land.trunks ? land.trunks(x, y, r) : [], carve: false, crowd: L.crowd, only: wildIn(year), herds: placed.map(h => ({ ...h, size: h.count[L.count] })) });
    if (list) cattle = createCattle({ land, farms: list.farms, year, month, seed, max: L.cows, range: L.cowRange, covers });
    const flats = await createFlats({ THREE, scene: group, base: textureFile('animals/') });
    V = await createFaunaView({ THREE, renderer, scene: group, base: modelFile('animals/light/'), quality: L.fur ? 'high' : 'low', shadows: L.shadows, month, max: L.fur ? 256 + (level > 1 ? 128 : 0) : 24, loader: new GLTFLoader(), flats }); V.limit = L.models; V.flatPx = L.flatPx; if (!L.fur) V.flatTone = { bison_bull: [.66, .58, .56], bison_cow: [.85, .78, .75] }; V.albedo = options.albedo ?? { all: [.5, .53, .57], bison: [.45, .53, .65], deer: [.44, .46, .49], elk: [.38, .4, .43], bison_calf: [.27, .43, .55], wolf: [.4, .42, .45], cow_red: [.35, .48, .54], cow_calf_red: [.35, .48, .54], cow_roan: [.41, .51, .56], cow_jersey: [.43, .53, .6] };
  }
  const gather = () => { all.length = 0; if (F) for (const a of F.list) all.push(a); if (cattle) for (const a of cattle.list) all.push(a); return all; };
  // load the nearest kind that is still missing, one at a time, so memory and stalls stay small; what is still far stays a picture and needs no model
  const fetchNear = async () => {
    if (busy) return; const x = camera.position.x, y = -camera.position.z, reach = 7 * renderer.domElement.height * .5 * camera.projectionMatrix.elements[5] / L.flatPx * 1.7; let best = null, bd = reach;
    for (const a of all) { const v = MODELS[a.sp]?.includes(a.variant) ? a.variant : MODELS[a.sp]?.[0], k = key(a.sp, v); if (!MODELS[a.sp] || V.kinds.has(k) || state[k] === 'bad') continue; const d = Math.hypot(a.x - x, a.y - y, me.up); if (d < bd) { bd = d; best = k; } }
    if (!best) return; busy = true; try { await V.add(`${models(L.files, best.split('_')[0])}${best}.glb`, best, metas[best]); } catch (e) { state[best] = 'bad'; console.warn('wildlife: could not load', best, e); } busy = false;
  };

  /* ---- birds ---- */
  let B = null; if (options.birds !== false && L.birds && T && year <= BIRDS) {
    B = createBirds({ THREE, scene: group, land, trails: T, seed, pigeons: L.flock, range: L.birdRange, shade: level > 0, ...(L.kinds ? { species: L.kinds } : {}) }); B.lodPx = L.birdPx; B.maxTriangles = L.birds; B.flockTriangles = L.near;
    B.ready.then(() => group.traverse(o => {        // own shaders (wakes, the far end of a pigeon flight) take the page's air and film curve
      const m = o.material; if (!m?.isShaderMaterial || m.userData.air || !land.gpu) return; m.userData.air = 1; for (const [k, u] of Object.entries({ ...THREE.UniformsLib.fog, ...land.gpu.uniforms })) m.uniforms[k] ??= u;
      if (/tonemapping_fragment/.test(m.fragmentShader) && !/fog_pars/.test(m.fragmentShader)) { m.fog = true; m.vertexShader = m.vertexShader.replace(/void main\(\)\s*\{/, '\n#include <fog_pars_vertex>\nvoid main(){').replace(/gl_Position\s*=\s*projectionMatrix\s*\*\s*viewMatrix\s*\*\s*vec4\((\w+),\s*1\.\);/, 'vec4 mvPosition=viewMatrix*vec4($1,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n'); m.fragmentShader = '#include <common>\n#include <fog_pars_fragment>\n' + m.fragmentShader; }
      m.needsUpdate = true; })).catch(e => console.warn('wildlife: birds were skipped:', e));
  }

  /* ---- without a shadow map every animal still needs one, or it floats: a soft dark patch under it, drawn out away from the sun ---- */
  let under = null; if (V) {
    const n = 64, D = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot((i % n + .5) / n * 2 - 1, ((i / n | 0) + .5) / n * 2 - 1); D[i * 4 + 3] = 255 * Math.max(0, 1 - r) ** 1.4; }
    const t = new THREE.DataTexture(D, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    under = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: t, color: 0x000000, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), 48); under.frustumCulled = false; under.renderOrder = 1; under.name = 'wildlife:under'; group.add(under);
  }
  const mA = new THREE.Matrix4(), vX = new THREE.Vector3(), vY = new THREE.Vector3(), vZ = new THREE.Vector3(), bodies = { bison: [9, 4], elk: [7.5, 3], deer: [5, 2], wolf: [4.4, 1.7], bear: [5, 2.6], beaver: [3, 1.6], cow: [7, 2.8] };
  const patches = () => { let n = 0; const sx = land.sun?.x || 0, sz = land.sun?.z || 0, sl = Math.hypot(sx, sz) || 1, away = Math.min(1.1, .35 * sl / Math.max(.15, land.sun?.y || 1));
    for (const a of all) { if (n >= 48) break; if (a.hidden || a.wet > .35 || L.shadows && !a.flat) continue; const d = Math.hypot(a.x - me.x, a.y - me.y); if (d > 420) continue; const [l, w] = bodies[a.sp] || [5, 2], s = (a.scale ?? 1) * (a.sp !== 'cow' && (a.variant === 'calf' || a.variant === 'fawn') ? .62 : 1), H = l * .45 * away * s, ux = -sx / sl, uy = sz / sl, N = land.normal(a.x, a.y), sn = Math.sin(a.h), cs = Math.cos(a.h), x = a.x + ux * H, y = a.y + uy * H, grow = Math.abs(ux * sn + uy * cs), L1 = (l * 1.25 + 2 * H * grow) * s, W1 = (w * 1.7 + 2 * H * (1 - grow)) * s;
      vY.set(N[0], N[2], -N[1]); vZ.set(sn, 0, -cs); vX.crossVectors(vY, vZ).normalize(); vZ.crossVectors(vX, vY).normalize(); mA.makeBasis(vX.multiplyScalar(W1), vY, vZ.multiplyScalar(L1)); mA.setPosition(x, land.height(x, y) + .12, -y); under.setMatrixAt(n++, mA); }
    under.count = n; under.instanceMatrix.needsUpdate = true; };

  /* ---- every frame ---- */
  const last = new THREE.Vector3().copy(camera.position), me = { x: 0, y: 0, vx: 0, vy: 0, up: 0, hour: 9, month, noise: 0 };
  const api = {
    group, trails: T, fauna: F, cattle, view: V, year, birds: B, level, budget: L, hour: options.hour ?? null, month, passenger: () => B?.passage(),
    get stats() { return { animals: V?.stats, listed: all.length, flats: V?.flats?.stats, birds: B?.drawn, ms: api.ms }; }, ms: 0,
    update(dt, time) {
      const t0 = performance.now(), p = camera.position, h = land.height(p.x, -p.z), k = dt > 0 ? 1 / dt : 0, jump = last.distanceTo(p) > 400;
      const tx = jump ? 0 : (p.x - last.x) * k, ty = jump ? 0 : -(p.z - last.z) * k, s = Math.min(1, dt * 8); me.vx += (tx - me.vx) * s; me.vy += (ty - me.vy) * s; last.copy(p); me.x = p.x; me.y = -p.z; me.up = Math.max(0, p.y - h - 7); me.month = api.month;
      me.hour = api.hour ?? (land.sun ? hourOf(land.sun, api.month) : 9); const w = land.wind; if (w) me.wind = w;
      const d = Math.min(dt, .1);
      // without a shadow map, crowns overhead still darken an animal (tint, below)
      if (V) { if (F && F.only?.length) F.update(d, me); cattle?.update(d, me); gather(); if ((look -= d) <= 0) { look = .5; fetchNear(); if (!L.shadows && land.canopy) for (const a of all) { const c = 1 - .3 * Math.min(1, land.canopy(a.x, a.y)); a.tint = [c, c, c * 1.03]; } } const flight = B?.pigeons?.active; V.maxTriangles = L.animals * (flight && !level ? .6 : 1) * (L.shadows ? .75 : 1); V.month = api.month; V.update(all, camera, d); if (under) patches(); }
      if (B) { B.viewH = renderer.domElement.height; B.update(d, camera, me, me.hour, api.month, land.sun); }
      api.ms = performance.now() - t0;
    },
    /** a good spot to look at the nearest animal or bird of a kind ('bison', 'goose'): { x, y, yaw in degrees }, or null. Put the camera in the area first. */
    meet(kind, dist = 80) {
      for (let i = 0; i < 60; i++) api.update(.05, 0); const list = (B?.by[kind] || all.filter(a => a.sp === kind && !a.hidden)), x = camera.position.x, y = -camera.position.z; if (!list.length) return null;
      const mates = a => list.reduce((n, b) => n + (Math.hypot(a.x - b.x, a.y - b.y) < 130), 0), near = [...list].sort((a, b) => Math.hypot(a.x - x, a.y - y) - mates(a) * 60 - Math.hypot(b.x - x, b.y - y) + mates(b) * 60)[0]; let best = null, bs = -1e9;
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, px = near.x - Math.sin(a) * dist, py = near.y - Math.cos(a) * dist, w = land.water(px, py), sun = land.sun ? -(Math.sin(a) * land.sun.x - Math.cos(a) * land.sun.z) : 0; let c = sun * 1.2 + Math.min(4, (land.height(px, py) - near.z)) * .5 - (w.d < 4 ? 4 : 0);
        if (land.trunks) for (let q = .1; q < 1; q += .15) { const tx = px + (near.x - px) * q, ty = py + (near.y - py) * q; if ([...land.trunks(tx, ty, 7)].length) c -= 1.5; if (land.canopy) c -= land.canopy(tx, ty) * .6; }
        if (c > bs) { bs = c; best = { x: px, y: py, yaw: a * 180 / Math.PI, animal: near }; } }
      return best;
    },
    /** resolves once every kind now in the neighbourhood is drawn (for tests and pictures) */
    async settled() { await B?.ready; for (let i = 0; i < 40; i++) { if (!all.length) api.update(1 / 60, 0); let n = V ? V.kinds.size : 0; if (V) { while (busy) await new Promise(r => setTimeout(r, 20)); await fetchNear(); if (V.kinds.size === n) break; } } },
    /** the animals of another year: wild ones leave one kind after the other, cattle come with the farms */
    setYear(y) { if (y === year) return; year = api.year = y; if (F) { F.only = wildIn(y); F.reset(true); } cattle?.setYear(y); gather(); look = 0; },
    dispose() { V?.dispose(); B?.dispose?.(); scene.remove(group); }
  };
  return api;
}

export { mountWildlife, prepareWildlife };

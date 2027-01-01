// The shape of the land: heights, rivers, shore and what each year changed in them.
// Sections (search for the name): Heights, rivers and shore | Changes in the land by year

import { mapFile } from './files.js';

/* ============ Heights, rivers and shore ===================================================================================== */
// The land: heights, water and soil for any point, in game feet (x east, y north, z up).
// Format and coordinates: README.md of the land folder. Nothing here depends on three.js.

const GRIDS = {
  world: { x0: -60000, x1: 28000, y0: -60000, y1: 56000, cell: 40 },
  town: { x0: -5200, x1: 6200, y0: -14200, y1: 8900, cell: 10 },
};
const TOWN_FADE = 600, STRIP = 3000, SOFT = 1500, LAKE_CELL = 200;

const ss = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

/* ---------- noise: integer hashes, so every machine gets the same land ---------- */
const hash = (i, j, s) => {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(s, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0;
};
const GX = new Float64Array(64), GY = new Float64Array(64);
for (let i = 0; i < 64; i++) { GX[i] = Math.cos(i * Math.PI / 32); GY[i] = Math.sin(i * Math.PI / 32); }
/** smooth gradient noise, about -0.7..0.7, features about `wl` feet across */
function noise(x, y, wl, seed) {
  x /= wl; y /= wl; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = hash(i, j, seed) & 63, b = hash(i + 1, j, seed) & 63, c = hash(i, j + 1, seed) & 63, d = hash(i + 1, j + 1, seed) & 63;
  const p = u * u * u * (u * (u * 6 - 15) + 10), q = v * v * v * (v * (v * 6 - 15) + 10);
  const A = GX[a] * u + GY[a] * v, B = GX[b] * (u - 1) + GY[b] * v, C = GX[c] * u + GY[c] * (v - 1), D = GX[d] * (u - 1) + GY[d] * (v - 1);
  const e = A + (B - A) * p; return e + (C + (D - C) * p - e) * q;
}

/* Stripes that run down the slope. Each cell of a jittered grid carries a wave whose crests follow the
   downhill direction (px,py is the unit vector ACROSS the slope); overlapping cells blend, so stripes
   split and join the way rills do. eC, eS = height wave and its derivative. */
let eC = 0, eS = 0;
function stripes(x, y, size, px, py, seed) {
  const X = x / size, Y = y / size, ci = Math.floor(X), cj = Math.floor(Y); let W = 0, C = 0, S = 0;
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const h = hash(i, j, seed), rx = X - i - 0.15 - (h & 1023) * 0.00068, ry = Y - j - 0.15 - (h >>> 10 & 1023) * 0.00068, w = 1.3225 - rx * rx - ry * ry;
    if (w <= 0) continue;
    const w2 = w * w, f = (rx * px + ry * py) * 10.6 + (h >>> 20) * 0.00153; W += w2; C += w2 * Math.cos(f); S += w2 * Math.sin(f);
  }
  eC = C / W; eS = S / W;
}
const lod = (wl, cell) => cell <= 0 ? 1 : ss(1.6, 4, wl / cell);

/** Fine relief in feet, not in the PNGs. slopeX, slopeY: the smooth ground's gradient (rise over run).
 *  wet 0..1 as in ground(). Optional: sand 0..1 (guessed from wet when left out), cell = spacing you sample at
 *  (features too small for it fade out; 0 = everything). */
function reliefLand(x, y, slopeX, slopeY, wet, sand = 1 - ss(0.05, 0.22, wet), cell = 0) {
  const slope = Math.sqrt(slopeX * slopeX + slopeY * slopeY), flat = 1 - ss(0.08, 0.3, slope); let r = 0, l;
  // broad swell of old glacial ground
  if ((l = lod(130, cell)) > 0) r += noise(x, y, 130, 11) * 1.1 * l;
  if ((l = lod(46, cell)) > 0) r += noise(x, y, 46, 12) * 0.42 * l;
  if ((l = lod(12, cell)) > 0) r += noise(x, y, 12, 13) * 0.13 * l;
  // gullies, rills
  const g = ss(0.07, 0.42, slope) * (1 - 0.85 * sand);
  if (g > 0.002) {
    let px = -slopeY / slope, py = slopeX / slope, gx = slopeX, gy = slopeY;
    const w = noise(x, y, 60, 15) * 0.7; px += w * gx / slope; py += w * gy / slope; l = 1 / Math.hypot(px, py); px *= l; py *= l;
    let v, A = 2.6, size = 78;
    for (let o = 0; o < 3; o++) {
      if ((l = lod(size * 0.55, cell)) <= 0) break;
      stripes(x, y, size, px, py, 21 + o); v = 0.5 + 0.5 * eC; r -= A * g * l * v * v * v;
      const k = A * 1.5 * v * v * eS * 10.6 / size * 1.1; gx += k * px; gy += k * py;    // side rills drain into the bigger one
      const q = 1 / (Math.hypot(gx, gy) + 1e-6); px = -gy * q; py = gx * q; A *= 0.42; size *= 0.4;
    }
  }
  // wet ground: sedge hummocks and frost heave
  const marsh = ss(0.6, 0.8, wet) * (1 - ss(0.94, 1, wet));
  if (marsh > 0) {
    if ((l = lod(8, cell)) > 0) { const n = Math.max(0, noise(x, y, 8, 31) + 0.12); r += n * n * 1.9 * marsh * l; }
    if ((l = lod(3.4, cell)) > 0) { const n = Math.max(0, noise(x, y, 3.4, 32) + 0.08); r += n * n * 1.3 * marsh * l; }
  }
  const frost = ss(0.35, 0.55, wet) * (1 - sand) * flat * (1 - ss(0.94, 1, wet));
  if (frost > 0 && (l = lod(4.6, cell)) > 0) r += noise(x, y, 4.6, 33) * 0.1 * frost * l;
  // dry flats: ant and gopher mounds, a few old buffalo wallows
  const dry = flat * (1 - sand) * (1 - ss(0.5, 0.65, wet));
  if (dry > 0) {
    if ((l = lod(6, cell)) > 0) {
      const i = Math.floor(x / 44), j = Math.floor(y / 44), h = hash(i, j, 41);
      if ((h & 255) < 95) { const R = 1.7 + (h >>> 8 & 63) * 0.028, cx = (i + 0.2 + (h >>> 14 & 255) * 0.00235) * 44, cy = (j + 0.2 + (h >>> 22 & 255) * 0.00235) * 44, q = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (R * R); if (q > 0) r += q * q * (0.4 + R * 0.13) * dry * l; }
    }
    if ((l = lod(24, cell)) > 0) {
      const i = Math.floor(x / 360), j = Math.floor(y / 360), h = hash(i, j, 42);
      if ((h & 255) < 120) { const R = 9 + (h >>> 8 & 63) * 0.1, cx = (i + 0.2 + (h >>> 14 & 255) * 0.00235) * 360, cy = (j + 0.2 + (h >>> 22 & 255) * 0.00235) * 360, e = ((x - cx) ** 2 + (y - cy) ** 2) / (R * R), q = 1 - e / 2.2; if (q > 0) r += q * q * (e * 1.1 - 0.95) * dry * l; }
    }
  }
  // sand: blowouts scooped by the west wind, small ridges
  if (sand > 0) {
    if ((l = lod(80, cell)) > 0) { const n = Math.max(0, noise(x, y * 0.7, 84, 51) - 0.08); r -= n * n * 13 * sand * l; }
    if ((l = lod(20, cell)) > 0) r += noise(x * 1.25, y * 0.75, 20, 52) * 0.6 * sand * l;
    if ((l = lod(5, cell)) > 0) r += noise(x * 1.5, y * 0.6, 5, 53) * 0.12 * sand * l;
  }
  return r;
}

/* ---------- reading the grids ---------- */
async function pixels(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(b.width, b.height) : Object.assign(document.createElement('canvas'), { width: b.width, height: b.height });
  const g = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); g.drawImage(b, 0, 0); const o = { w: b.width, h: b.height, d: g.getImageData(0, 0, b.width, b.height).data }; b.close?.(); return o;
}
/** turn the three decoded RGBA images of a grid into compact arrays */
function makeGrid(spec, height, ground, water, zone) {
  const n = height.w * height.h, g = { ...spec, w: height.w, h: height.h, H: new Uint16Array(n), L: new Uint16Array(n), D: new Uint8Array(n), F: new Uint8Array(n), W: new Uint8Array(n), S: new Uint8Array(n), E: new Uint8Array(n), R: new Uint8Array(n), B: new Uint8Array(n), Q: new Uint8Array(n).fill(255) };
  for (let i = 0, k = 0; i < n; i++, k += 4) {
    g.H[i] = height.d[k] << 8 | height.d[k + 1]; g.F[i] = height.d[k + 2]; g.W[i] = ground.d[k]; g.S[i] = ground.d[k + 1]; g.E[i] = ground.d[k + 2]; g.D[i] = water.d[k]; g.L[i] = water.d[k + 1] << 8 | water.d[k + 2];
    if (zone) { g.R[i] = zone.d[k]; g.B[i] = zone.d[k + 1]; g.Q[i] = zone.d[k + 2]; }
  }
  return g;
}
/** a grid packed by map-data/land/pack-land.py: the same numbers as in its four pictures, a third less to download, and never more than one of its ten layers unpacked twice.
    Gives null when it is missing or one of the pictures has changed since; then the pictures themselves are read */
async function packedGrid(spec, base, name, tell) {
  const r = await fetch(`${base}${name}.grid`); if (!r.ok) return null; const file = await r.arrayBuffer(), size = new DataView(file).getUint32(0, true), { w, h, from, parts } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))); let at = 4 + size;
  const same = Promise.all(Object.entries(from).map(([f, n]) => fetch(base + f, { method: 'HEAD' }).then(q => { const v = q.headers.get('content-length'); return !q.ok || !v || +v === n; }).catch(() => true))), g = { ...spec, w, h };
  for (const [k, how, ...n] of parts) {
    const [a, high] = await Promise.all(n.map(v => { const b = new Blob([new Uint8Array(file, at, v)]); at += v; return new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().then(q => new Uint8Array(q)); }));
    if (high) { const A = g[k] = new Uint16Array(a.length); for (let j = 0, i = 0; j < h; j++) for (let x = 0, L = 0, D = 0; x < w; x++, i++) { const z = high[i] << 8 | a[i], U = j ? A[i - w] : 0; A[i] = L + U - D + (z >> 1 ^ -(z & 1)); L = A[i]; D = U; } }
    else { g[k] = a; if (how !== 'none') for (let j = 0, i = 0; j < h; j++) for (let x = 0, L = 0, D = 0; x < w; x++, i++) { const U = j ? a[i - w] : 0; let v = L; if (how === 'mean') v = L + U >> 1; else if (how === 'slope') { v = L + U - D; v = v < 0 ? 0 : v > 255 ? 255 : v; } L = a[i] = a[i] + v & 255; D = U; } }
    tell(); }
  return (await same).every(Boolean) ? g : (console.warn(`${name}.grid is older than its pictures`), null);
}
const raw = () => ({ h: 0, gx: 0, gy: 0, wet: 0, sand: 0, shelter: 0, flow: 0, d: 0, level: 0, lake: 0, fine: 0, roll: 0, deep: 0, still: 0, half: 60, bend: 0, riv: 0, mud: 0, cut: 0, man: 0 });
function read(g, x, y, o) {
  const w = g.w, m = w - 1, n = g.h - 1, H = g.H;
  let c = (x - g.x0) / g.cell - 0.5, r = (g.y1 - y) / g.cell - 0.5; c = c < 0 ? 0 : c > m ? m : c; r = r < 0 ? 0 : r > n ? n : r;
  let i = c | 0, j = r | 0; if (i > m - 1) i = m - 1; if (j > n - 1) j = n - 1; const u = c - i, v = r - j;
  const a = j * w + i, b = a + 1, e = a + w, f = e + 1, A = (1 - u) * (1 - v), B = u * (1 - v), E = (1 - u) * v, F = u * v;
  const l = i > 0 ? 1 : 0, R = i < m - 1 ? 1 : 0, T = j > 0 ? w : 0, Q = j < n - 1 ? w : 0;
  o.h = (H[a] * A + H[b] * B + H[e] * E + H[f] * F) / 64 - 200;
  // gradient: central differences at the samples, blended between them, so light has no creases at cell edges
  const k = 1 / (128 * g.cell);
  o.gx = ((H[b] - H[a - l]) * A + (H[b + R] - H[a]) * B + (H[f] - H[e - l]) * E + (H[f + R] - H[e]) * F) * k;
  o.gy = -((H[e] - H[a - T]) * A + (H[f] - H[b - T]) * B + (H[e + Q] - H[a]) * E + (H[f + Q] - H[b]) * F) * k;
  const q = 1 / 255; let z; o.man = g.M ? (g.M[a] * A + g.M[b] * B + g.M[e] * E + g.M[f] * F) * q : 0;
  z = g.W; o.wet = (z[a] * A + z[b] * B + z[e] * E + z[f] * F) * q; z = g.S; o.sand = (z[a] * A + z[b] * B + z[e] * E + z[f] * F) * q;
  z = g.E; o.shelter = (z[a] * A + z[b] * B + z[e] * E + z[f] * F) * q; z = g.F; o.flow = (z[a] * A + z[b] * B + z[e] * E + z[f] * F) * q;
  z = g.D; o.d = (z[a] * A + z[b] * B + z[e] * E + z[f] * F - 128) * 4; z = g.L; o.level = (z[a] * A + z[b] * B + z[e] * E + z[f] * F) / 64 - 200;
  z = g.R; o.roll = (z[a] * A + z[b] * B + z[e] * E + z[f] * F) * q; z = g.B; o.deep = (z[a] * A + z[b] * B + z[e] * E + z[f] * F) * q; z = g.Q; o.still = (z[a] * A + z[b] * B + z[e] * E + z[f] * F - 128) * 4;
}
const FIELDS = ['man', 'wet', 'sand', 'shelter', 'flow', 'd', 'level', 'roll', 'deep', 'still'];

/* ---------- rivers and creeks as lines, so a 15 ft creek is as sharp as a 300 ft river ---------- */
/** what belongs to one year only: js/years.js keeps these apart for every year */
const YEARLY = ['wear', 'carve', 'rut', 'bar', 'shape', 'pasture', 'crop', 'gravel', 'work', 'trail', 'roads', 'ruts', 'city', 'trails', 'firstRoads', 'country', 'beyond', 'year', 'keepOut', 'cleared', 'woods'];
const REACH = 130, BIN = 200;
/** list = streams.json: [{ name, p: [x, y, half width, water level, bend, ...] }] in downstream order. bend: + turns left */
function makeStreams(list) {
  const seg = [], bins = new Map();
  for (const { name, p, from } of list) for (let i = 0; i + 9 < p.length; i += 5) {
    const n = seg.length; seg.push(p[i], p[i + 1], p[i + 5], p[i + 6], p[i + 2], p[i + 7], p[i + 3], p[i + 8], p[i + 4], p[i + 9], /Mud Lake/.test(name) ? 1 : 0, from ? 1 : 0);      // Mud Lake is wading depth; only canals people dug carry a year
    const m = REACH + Math.max(p[i + 2], p[i + 7]), x0 = Math.floor((Math.min(p[i], p[i + 5]) - m) / BIN), x1 = Math.floor((Math.max(p[i], p[i + 5]) + m) / BIN), y0 = Math.floor((Math.min(p[i + 1], p[i + 6]) - m) / BIN), y1 = Math.floor((Math.max(p[i + 1], p[i + 6]) + m) / BIN);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * 65536 + x; let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(n); }
  }
  const S = Float64Array.from(seg), hit = { d: 1e9, level: 0, half: 0, bend: 0, mud: 0, cut: 0 };
  /** nearest stream within REACH feet of its bank; d is feet to that bank, negative in the water; bend: + outer bank, - inner bank */
  return (x, y) => {
    hit.d = 1e9; const b = bins.get(Math.floor(y / BIN) * 65536 + Math.floor(x / BIN)); if (!b) return hit;
    for (let i = 0; i < b.length; i++) {
      const n = b[i], ax = S[n], ay = S[n + 1], ux = S[n + 2] - ax, uy = S[n + 3] - ay, px = x - ax, py = y - ay; let t = (px * ux + py * uy) / (ux * ux + uy * uy + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const w = S[n + 4] + (S[n + 5] - S[n + 4]) * t, d = Math.sqrt((px - ux * t) ** 2 + (py - uy * t) ** 2) - w;
      if (d < hit.d) { hit.d = d; hit.half = w; hit.mud = S[n + 10]; hit.cut = S[n + 11]; hit.level = S[n + 6] + (S[n + 7] - S[n + 6]) * t; const side = (ux * py - uy * px) / Math.sqrt(ux * ux + uy * uy + 1e-9) / w; hit.bend = -(S[n + 8] + (S[n + 9] - S[n + 8]) * t) * (side < -1 ? -1 : side > 1 ? 1 : side); }
    }
    return hit;
  };
}

/** common: what every year's land may share (canopy, sun, wheel tracks ...); land.twin(common) gives a second land over the same grids, for another year (js/years.js) */
function makeLand({ world, town, streams = [], patches = [], falls = null }, common = null) {
  let near = makeStreams(streams);
  // where the wide water is: anything more than 400 ft from a bank, spread to its shores
  const LW = Math.ceil((world.x1 - world.x0) / LAKE_CELL), LH = Math.ceil((world.y1 - world.y0) / LAKE_CELL), k = LAKE_CELL / world.cell; let M = new Float32Array(LW * LH);
  for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) { const a = Math.min(world.h - 1, (j + 0.5) * k | 0) * world.w + Math.min(world.w - 1, (i + 0.5) * k | 0); if (world.D[a] < 28) M[j * LW + i] = 1; }
  const pass = (A, r, max) => { for (const [sx, sy] of [[1, 0], [0, 1]]) { const B = new Float32Array(A.length); for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) { let v = 0, n = 0; for (let t = -r; t <= r; t++) { const a = i + sx * t, b = j + sy * t; if (a < 0 || b < 0 || a >= LW || b >= LH) continue; const q = A[b * LW + a]; v = max ? Math.max(v, q) : v + q; n++; } B[j * LW + i] = max ? v : v / n; } A = B; } return A; };
  M = pass(pass(M, 6, true), 3, false);
  const lakeAt = (x, y) => { let c = (x - world.x0) / LAKE_CELL - 0.5, r = (world.y1 - y) / LAKE_CELL - 0.5; c = Math.min(LW - 1.001, Math.max(0, c)); r = Math.min(LH - 1.001, Math.max(0, r)); const i = c | 0, j = r | 0, u = c - i, v = r - j, a = j * LW + i; return (M[a] * (1 - u) + M[a + 1] * u) * (1 - v) + (M[a + LW] * (1 - u) + M[a + LW + 1] * u) * v; };

  function make(common) {
  const T = raw(), Z = raw(), P = raw();
  // small sheets of changed ground (made land, ponds, a moved shore), each with its own weight, laid over the grids
  // a sheet that says itself how far older things go up with it (lift 3: NAME_lift_1928.png; blue = here what stands as low as the tracks stays there)
  const sheetLift = (p, x, y) => { const u = Math.min(p.w - 1.001, Math.max(0, (x - p.x0) / p.cell - .5)), v = Math.min(p.h - 1.001, Math.max(0, (p.y1 - y) / p.cell - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * p.w + i, U = p.U; return (U[k] * (1 - a) + U[k + 1] * a) * (1 - b) + (U[k + p.w] * (1 - a) + U[k + p.w + 1] * a) * b; };
  function inside(x, y, o) {
    grids(x, y, o); o.calm = 0; o.lift = 0; for (const p of patches) { if (x < p.x0 || y < p.y0 || x > p.x1 || y > p.y1) continue; read(p, x, y, T); const w = T.sand; if (w <= 0) continue; const m = T.man; if (p.lift) o.lift += p.U ? sheetLift(p, x, y) : (T.h - o.h) * w;
      o.h += (T.h - o.h) * w; o.gx += (T.gx - o.gx) * w; o.gy += (T.gy - o.gy) * w; o.d += (T.d - o.d) * w; o.level += (T.level - o.level) * w; o.still += (T.still - o.still) * w; o.wet += (T.wet - o.wet) * w; o.sand *= 1 - m; o.deep *= 1 - w; o.man = Math.max(o.man, m); if (T.level > 1) o.calm = w; }
    if (falls) { const d = falls.drop(x, y); if (d > .02) o.h = Math.min(o.h, falls.street(x, y) - 2.6 * Math.min(1, d / 2)); }      // the ground lies under the streets that fall
  }
  // both grids, town over world
  function grids(x, y, o) {
    const e = town ? Math.min(x - town.x0, town.x1 - x, y - town.y0, town.y1 - y) : 0; if (e >= TOWN_FADE) { read(town, x, y, o); o.fine = 1; return stream(x, y, o); }
    read(world, x, y, o); o.fine = 0; if (e <= 0) return stream(x, y, o);
    const t = Math.min(1, e / TOWN_FADE), w = t * t * (3 - 2 * t); read(town, x, y, T);
    let wx = 0, wy = 0; if (t < 1) { const s = 6 * t * (1 - t) / TOWN_FADE; if (e === x - town.x0) wx = s; else if (e === town.x1 - x) wx = -s; else if (e === y - town.y0) wy = s; else wy = -s; }
    const dh = T.h - o.h; o.gx += (T.gx - o.gx) * w + dh * wx; o.gy += (T.gy - o.gy) * w + dh * wy; o.h += dh * w; o.man += (T.man - o.man) * w; o.wet += (T.wet - o.wet) * w; o.sand += (T.sand - o.sand) * w; o.shelter += (T.shelter - o.shelter) * w; o.flow += (T.flow - o.flow) * w; o.d += (T.d - o.d) * w; o.level += (T.level - o.level) * w; o.roll += (T.roll - o.roll) * w; o.deep += (T.deep - o.deep) * w; o.still += (T.still - o.still) * w; o.fine = w; stream(x, y, o);
  }
  function stream(x, y, o) {
    o.half = 60; o.bend = 0; o.riv = 0; o.mud = 0; o.cut = 0; const s = near(x, y); if (s.d >= REACH) return;
    const k = (1 - ss(80, REACH, s.d)) * (1 - o.man), mine = ss(-8, 8, o.still - s.d), d = Math.min(o.still, s.d); o.d += (d - o.d) * k; o.level += (s.level - o.level) * mine * k; o.half += (s.half - o.half) * mine * k; o.bend = s.bend * mine * k; o.mud = s.mud * mine * k; o.cut = s.cut * mine * k; o.riv = 1 - ss(0, 110, s.d);
  }
  // distance to the edge of the world grid (negative outside)
  const edge = (x, y) => Math.min(x - world.x0, world.x1 - x, y - world.y0, world.y1 - y);
  let cd = 1; const soft = (v, a, b) => { let t = (v - (b - SOFT)) / SOFT; if (t > 0) { cd = 1 / ((1 + t) * (1 + t)); return b - SOFT + SOFT * t / (1 + t); } t = (a + SOFT - v) / SOFT; if (t > 0) { cd = 1 / ((1 + t) * (1 + t)); return a + SOFT - SOFT * t / (1 + t); } cd = 1; return v; };
  // default country past the edge: the edge's own values carried outward, spreading out as they go
  function outside(x, y, o) {
    const X = soft(x, world.x0, world.x1), kx = cd, Y = soft(y, world.y0, world.y1), ky = cd;
    const far = Math.max(0, -edge(x, y)), sx = Math.abs(x - X) < Math.abs(y - Y), R = far * 0.22; inside(X, Y, o); o.gx *= kx; o.gy *= ky; if (R <= 0) return;
    let n = 1; for (const [t, w] of [[-1, 0.5], [-0.5, 0.8], [0.5, 0.8], [1, 0.5]]) { inside(sx ? soft(x + t * R, world.x0, world.x1) : X, sx ? Y : soft(y + t * R, world.y0, world.y1), Z); for (const f of FIELDS) o[f] += Z[f] * w; o.h += Z.h * w; o.gx += Z.gx * kx * w; o.gy += Z.gy * ky * w; n += w; }
    for (const f of FIELDS) o[f] /= n; o.h /= n; o.gx /= n; o.gy /= n;
  }
  // relief and the water's edge
  function finish(x, y, o, cell, early) {
    const city = land.city; if (city) city.settle(x, y, o); o.own = 0; if (land.shape) land.shape(x, y, o); const own = o.own;      // own: 1 where a measured sheet (relief.js) already holds the shape of the bank
    o.base = o.h; o.lake = lakeAt(x, y) * (1 - o.riv) * (1 - (o.calm || 0)); let d = o.d; const size = Math.min(1, o.half / 40);
    if (Math.abs(d) < 90) { const k = (1 - ss(50, 90, Math.abs(d))) * (1 - 0.6 * o.sand) * size * (1 - (o.man || 0)) * (1 - own); d += (noise(x, y, 58, 61) * 5 + noise(x, y, 17, 62) * 2.6 + (cell < 3 ? noise(x, y, 5, 63) * 0.8 : 0)) * k; }
    o.d = d; if (early) return o; const under = d < 0, out = o.bend > 0 ? o.bend : 0, inn = o.bend < 0 ? -o.bend : 0;
    if (inn > 0 && d > 0 && own < 1) { const bar = inn * (1 - ss(0.25, 0.8, d / o.half)); o.sand = Math.max(o.sand, 0.75 * bar * (1 - own)); }                       // point bar inside the bend
    o.rel = reliefLand(x, y, o.gx, o.gy, o.wet, o.sand, cell) * (1 - (o.road || 0)); let z = o.h + o.rel * (under ? 0.35 : 1);
    if (d < 70) {                                     // the shore line is exactly d = 0, whatever the cells say
      const m = (0.24 - 0.15 * o.sand) * (1 + 1.3 * out - 0.62 * inn), B = (26 - 15 * o.fine) * (0.45 + 0.55 * size), e = z - o.level, t = ss(0, B, Math.abs(d));
      if (under) { const M = (1.6 + o.half * 0.085) * (1 - (o.mud || 0)) + 0.9 * (o.mud || 0), f = -M * (1 - Math.exp(m * d / M)); z = o.level + f + (smin(e, f, 0.3) - f) * t; } else { const f = Math.max(0.05 * d, m * d - 0.004 * d * d), q = smax(e, f * (1 - ss(30, 70, d)), 0.3); z = o.level + m * d * (1 - t) + q * t; }
    }
    if (own > 0) { let v = o.base + o.rel * (under ? 0.3 : 0.5 * ss(0, 12, d)); if (!under) v = Math.max(v, o.level + Math.min(0.3, 0.05 * d)); z += (v - z) * own; }
    if (o.man > 0) z += (o.base - z) * o.man;      // surveyed 1928 ground: no relief, no shaped shore, dock walls stay upright
    if (d > 90 && o.level > z - 2) o.level = z - 2;       // far from water its level means nothing; keep it below the ground
    if (under && d < -60) z -= o.lake * Math.min(900, -d - 60) * 0.06;      // the measured cells stop at a flat bed; the lake goes on getting deeper, so gale troughs never reach the bottom
    if (under) { o.wet = Math.max(o.wet, ss(0, -3, d)); if (land.bar) z = land.bar(x, y, z, o.level); } else { if (land.carve) z -= land.carve(x, y, cell); if (land.rut && cell < 9) z += land.rut(x, y); } if (land.lid) z = land.lid(x, y, z); /* under a bridge, canal-bridges.js */
    o.h = city ? city.under(x, y, z, o, cell) : z; return o;
  }
  const land = {
    __proto__: common || Object.prototype, world, town, edge, lake: lakeAt, twin: make,
    /** everything at once; `cell` is the spacing you sample at. Fields: h, base, gx, gy (gradient of base), rel, d, level, wet, sand, shelter, flow, lake */
    sample(x, y, cell = 0, o = raw(), early = false /* only d, man, wet and sand are wanted: no heights, ruts, streets */) {
      const e = edge(x, y);
      o.road = 0; if (e >= STRIP) { inside(x, y, o); return finish(x, y, o, cell, early); }
      const w = 1 - ss(0, STRIP, e), by = land.beyond;
      if (by === fallback) outside(x, y, P);
      else {                                          // smooth ground from the endless country; relief goes on afterwards, the same on both sides
        const h = by.height(x, y), k = cell > 24 && x % 256 === 0 && y % 256 === 0 ? 256 : 24 /* far land answers for these points without working out a whole tile */, a = by.water(x, y), dw = a.d, lv = a.level; P.h = h; P.gx = (by.height(x + k, y) - h) / k; P.gy = (by.height(x, y + k) - h) / k; P.d = P.still = dw; P.level = lv;
        const g = by.ground(x, y); P.wet = g.wet; P.sand = g.sand; P.shelter = g.shelter; P.flow = g.flow; P.roll = g.roll ?? 0.4; P.deep = g.deep ?? 0; P.half = 60; P.bend = P.riv = P.mud = P.cut = 0;
      }
      if (e <= 0) { o.road = by.road ? by.road(x, y) : 0; o.gx = P.gx; o.gy = P.gy; o.h = P.h; o.half = P.half; o.bend = 0; o.riv = P.riv; o.fine = 0; for (const f of FIELDS) o[f] = P[f]; return finish(x, y, o, cell, early); }
      inside(x, y, o); o.gx += (P.gx - o.gx) * w; o.gy += (P.gy - o.gy) * w; o.h += (P.h - o.h) * w; o.half += (P.half - o.half) * w; o.bend *= 1 - w; o.riv += (P.riv - o.riv) * w; o.fine *= 1 - w; o.man += (P.man - o.man) * w; o.wet += (P.wet - o.wet) * w; o.sand += (P.sand - o.sand) * w; o.shelter += (P.shelter - o.shelter) * w; o.flow += (P.flow - o.flow) * w; o.d += (P.d - o.d) * w; o.level += (P.level - o.level) * w; o.roll += (P.roll - o.roll) * w; o.deep += (P.deep - o.deep) * w; o.still += (P.still - o.still) * w; return finish(x, y, o, cell, early);
    },
    height: (x, y) => land.sample(x, y, 0, A).h,
    /** upward unit vector of the finished ground */
    normal(x, y) {
      const e = 0.75, q = (p, r) => { const o = land.sample(p, r, 0, A); return o.h - o.base; }, a = q(x + e, y) - q(x - e, y), b = q(x, y + e) - q(x, y - e); land.sample(x, y, 0, A);
      const gx = A.gx + a / (2 * e), gy = A.gy + b / (2 * e), l = 1 / Math.hypot(gx, gy, 1); return [-gx * l, -gy * l, l];
    },
    water(x, y) { land.sample(x, y, 16, A); return { d: A.d, level: A.level, lake: A.lake }; },
    ground(x, y) { land.sample(x, y, 16, A); return { wet: A.wet, sand: A.sand, shelter: A.shelter, flow: A.flow, slope: Math.hypot(A.gx, A.gy), roll: A.roll, deep: A.deep }; },
    /** other rivers from now on: [{ name, p }] as in streams.json. land.dig(year) uses it */ setStreams(list) { land.streams = list; near = makeStreams(list); },
    /** 0..1 how worn the ground is (trails); set by the animals and roads work */ wear: null,
    /** feet to take off the ground (ruts, wallows, hollow ways); same owners */ carve: null, /** feet to add: the ruts of dirt roads (country.js) */ rut: null,
    ...Object.fromEntries(YEARLY.filter(k => k !== 'wear' && k !== 'carve' && k !== 'rut' && k !== 'beyond').map(k => [k, null])),      // each year's own, never taken from another year
    beyond: null, raw: null,
  };
  const A = raw(), O = raw(), fallback = {};
  /** The map's own smooth numbers: no fine relief, no endless country. Outside the grid: its edge, held. */
  const rawAt = (x, y) => { inside(Math.min(world.x1, Math.max(world.x0, x)), Math.min(world.y1, Math.max(world.y0, y)), O); return O; };
  land.raw = {
    height: (x, y) => rawAt(x, y).h, water(x, y) { rawAt(x, y); return { d: O.d, level: O.level }; },
    ground(x, y) { rawAt(x, y); return { wet: O.wet, sand: O.sand, shelter: O.shelter, flow: O.flow, slope: Math.hypot(O.gx, O.gy), roll: O.roll, deep: O.deep }; },
  };
  /** feet by which the sheets marked `lift` raise or lower the ground: the streets, lamps and walks that older files hold go along with it (downtown.js) */
  land.shaped = patches.some(p => p.U) ? patches.filter(p => p.U).map(p => [p.x0 + 24, p.y0, p.x1, p.y1]) : null;      // here the ground has its measured shape
  land.lifts = patches.filter(p => p.lift).map(p => [p.x0, p.y0, p.x1, p.y1]); land.lift = (x, y, z = 1e9) => { if (!land.lifts.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3])) return 0;
    if (z < 8.5) for (const p of patches) if (p.low && x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1 && p.low[Math.min(p.h - 1, (p.y1 - y) / p.cell | 0) * p.w + Math.min(p.w - 1, (x - p.x0) / p.cell | 0)]) return 0;      // feet of bridges and walls down by the tracks
    return rawAt(x, y).lift; };
  /** the streets that fall from Wacker Drive to Lake Street: drop(x, y) feet below the ground the downtown files were made for, street(x, y) height of the street, box (city/shore/wacker_drop_1928.png) */ land.falls = falls;
  land.beyond = fallback;
  return land;
  }
  const first = make(common); first.riversOut = []; first.shoreOut = [];
  return first;
}

/** the rivers of one year. canals.json: what people dug, `from` the year it first held water. dry: [river, first point, last point] of the natural lines that fell dry by it; instead: it takes the place of the first of them */
function riversOf(year, wild, dug) {
  const now = dug.filter(c => c.from <= year), cuts = new Map(), dry = [], streams = []; for (const c of now) (c.dry || []).forEach(([n, a, b], i) => (cuts.get(n) || cuts.set(n, []).get(n)).push([a, b, c.instead && !i ? c.p : []]));
  for (const w of wild) { const L = cuts.get(w.name); if (!L) { streams.push(w); continue; } const p = w.p.slice(); for (const [a, b, put] of L.sort((q, r) => r[0] - q[0])) dry.push(p.splice(a * 5, (b - a + 1) * 5, ...put)); if (p.length > 9) streams.push({ ...w, p }); }
  for (const c of now) if (!c.instead) streams.push(c.natural ? { name: c.name, p: c.p } : c); return { streams, dry, canals: now };
}
/** along a river that fell dry the grids' distance to water is measured anew, from the rivers that are left; the low wet ground it ran through stays. Gives back a way to undo it */
function dryUp(grids, dry, streams) {
  const C = 512, bins = new Map(), was = []; if (dry.length) for (const { p } of streams) for (let i = 0; i < p.length; i += 5) { const k = Math.floor(p[i] / C) * 65536 + Math.floor(p[i + 1] / C); (bins.get(k) || bins.set(k, []).get(k)).push(p[i], p[i + 1], p[i + 2]); }
  for (const g of grids) { const seen = new Set(), r = Math.ceil(520 / g.cell); for (const p of dry) for (let n = 0, x = 1e9, y = 0; n < p.length; n += 5) { if (Math.hypot(p[n] - x, p[n + 1] - y) < 90) continue; x = p[n]; y = p[n + 1]; const a = Math.round((x - g.x0) / g.cell), b = Math.round((g.y1 - y) / g.cell); for (let j = Math.max(0, b - r); j <= Math.min(g.h - 1, b + r); j++) for (let i = Math.max(0, a - r); i <= Math.min(g.w - 1, a + r); i++) seen.add(j * g.w + i); }
    for (const k of seen) { const x = g.x0 + (k % g.w + .5) * g.cell, y = g.y1 - (Math.floor(k / g.w) + .5) * g.cell, I = Math.floor(x / C), J = Math.floor(y / C); let d = (g.Q[k] - 128) * 4; for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) { const b = bins.get(i * 65536 + j); if (b) for (let q = 0; q < b.length; q += 3) d = Math.min(d, Math.hypot(b[q] - x, b[q + 1] - y) - b[q + 2]); } was.push([g, k, g.D[k]]); g.D[k] = Math.max(0, Math.min(255, Math.round(d / 4 + 128))); } }
  return () => { for (const [g, k, v] of was.reverse()) g.D[k] = v; };
}
/** year: canals.json lists the canals people dug, each with the year it first held water; from then on it is a river like any other */
async function loadLand(base = './', onProgress = () => {}, city = '', year = 0) {
  if (!base.endsWith('/')) base += '/'; let n = 0; const tell = (v = 1) => onProgress(Math.min(1, (n += v) / 20)), get = f => pixels(base + f).then(p => (tell(2), p)), json = f => fetch(base + f).then(r => r.ok ? r.json() : null).catch(() => null);
  const grid = async name => await packedGrid(GRIDS[name], base, name, tell).catch(e => (console.warn(name, e), null)) || makeGrid(GRIDS[name], ...await Promise.all(['height', 'ground', 'water', 'zone'].map(k => get(`${name}_${k}.png`))));
  const [world, town, wild, out, dug] = await Promise.all([grid('world'), grid('town'), json('streams.json'), json('rivers_out.json'), json('canals.json')]), { streams, dry, canals } = riversOf(year, wild || [], dug || []);
  if (city) {      // surveyed 1928 ground, river and shore, blended in by the city's own mask
    const [h, w, m] = await Promise.all(['height', 'water', 'mask'].map(k => pixels(`${city}${k}_1928.png`))); town.M = new Uint8Array(town.H.length);
    for (let i = 0, k = 0; i < town.H.length; i++, k += 4) { const a = m.d[k] / 255; if (!a) continue; town.M[i] = m.d[k]; town.H[i] += ((h.d[k] << 8 | h.d[k + 1]) - town.H[i]) * a; town.D[i] += (w.d[k] - town.D[i]) * a; town.L[i] += ((w.d[k + 1] << 8 | w.d[k + 2]) - town.L[i]) * a; town.B[i] *= 1 - a; town.Q[i] = town.D[i]; }
  }
  // the made ground of 1926 along the lake, one sheet north and one south of downtown (city/shore, baked by shore28.py); S carries a sheet's weight
  const sheets = city ? await fetch(mapFile('city/shore/patches.json')).then(r => r.json()) : [], patches = await Promise.all(sheets.filter(q => q.lift !== 2).map(async q => { const [h, w, m] = await Promise.all(['height', 'water', 'mask'].map(k => pixels(mapFile(`city/shore/${q.name}_${k}_1928.png`)))), n = h.w * h.h, B = () => new Uint8Array(n), g = { x0: q.x0, x1: q.x0 + h.w * q.cell, y0: q.y1 - h.h * q.cell, y1: q.y1, cell: q.cell, lift: q.lift, w: h.w, h: h.h, H: new Uint16Array(n), L: new Uint16Array(n), M: B(), D: B(), W: B(), S: B() }; g.F = g.E = g.R = g.B = B(); g.Q = g.D;
    for (let i = 0, k = 0; i < n; i++, k += 4) { g.H[i] = h.d[k] << 8 | h.d[k + 1]; g.W[i] = h.d[k + 2]; g.D[i] = w.d[k]; g.L[i] = w.d[k + 1] << 8 | w.d[k + 2]; g.S[i] = m.d[k]; g.M[i] = m.d[k + 1]; }
    if (q.lift === 3) { const u = await pixels(mapFile(`city/shore/${q.name}_lift_1928.png`)); g.U = new Float32Array(n); g.low = new Uint8Array(n); for (let i = 0, k = 0; i < n; i++, k += 4) { g.U[i] = (u.d[k] << 8 | u.d[k + 1]) / 64 - 200; g.low[i] = u.d[k + 2] >> 7; } }
    return g; }));
  const fq = sheets.find(q => q.lift === 2), falls = fq && await pixels(mapFile(`city/shore/${fq.name}_1928.png`)).then(p => { const n = p.w * p.h, S = new Float32Array(n), D = new Float32Array(n); for (let i = 0, k = 0; i < n; i++, k += 4) { S[i] = p.d[k] + p.d[k + 1] / 256; D[i] = p.d[k + 2] / 16; }
    const box = [fq.x0, fq.y1 - p.h * fq.cell, fq.x0 + p.w * fq.cell, fq.y1], at = (A, x, y) => { const u = Math.min(p.w - 1.001, Math.max(0, (x - fq.x0) / fq.cell - .5)), v = Math.min(p.h - 1.001, Math.max(0, (fq.y1 - y) / fq.cell - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * p.w + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + p.w] * (1 - a) + A[k + p.w + 1] * a) * b; };
    return { box, drop: (x, y) => (x > box[0] && x < box[2] && y > box[1] && y < box[3] ? at(D, x, y) : 0), street: (x, y) => at(S, x, y) }; });
  const land = makeLand({ world, town, streams: streams || [], patches, falls }); land.streams = streams; land.sheets = patches;
  const list = L => L.map(({ p, ...c }) => ({ ...c, line: Array.from({ length: p.length / 5 }, (_, i) => p.slice(i * 5, i * 5 + 4)) })); land.canals = list(canals); let undo = dryUp([world, town], dry, streams);
  /** the rivers and canals of another year, without loading again; then ask water.layRivers() to lay the rivers anew */
  land.dig = y => { undo(); const now = riversOf(y, wild || [], dug || []); undo = dryUp([world, town], now.dry, now.streams); land.canals = list(now.canals); land.setStreams(now.streams); };
  land.riversOut = out?.rivers || []; land.shoreOut = out?.shore || [];
  return land;
}

/* ============ Changes in the land by year =================================================================================== */
// The real rises, dips, banks and ridges of the ground, measured from old surveys, maps and prints: sheets of numbers laid over the land before its fine relief.
// A sheet is listed as { file, x0, y1, step, w, h, from, to, why, source } under "hills" of one of the SOURCES. Rows run from north to south.
// The file holds, one after the other: height (int16, 1/100 ft), distance to the water's edge (int16, 1/50 ft, minus = in the water), sand, damp, and how far the sheet counts (each uint8, 255 = all). With `calm`: one more, 255 where the water is the river's or a pool's, 0 where it is the lake's.
// kind 'add': height to add (int16, 1/100 ft), sand (uint8, 255 = pure sand), damp to add (int8, 1/127). With `wear`: also how bare the earth is (uint8), which goes to land.wear.
// kind 'cut': no file, a ditch or channel through dry ground: { line: [[x, y], …] from the river to the lake, over: [[year, width, depth], …], slope: how steep its sides are, heap: height of the dug-out sand beside it, 0 where water broke through by itself }; a side branch: [x, y, width] in the line, end: depth at its far end
// Everything made later (roads, ruts, streets, made land) goes on top, so an old hill is still felt under a younger road.
const SOURCES = ['relief/sheets.json', 'early-days/first-people/ground.json', 'relief/fort.json', 'relief/cuts.json'];      // the later one lies on top
const { min, max } = Math;
const spline = (t, f, g) => { const u = 1 - t; f[0] = u * u * u / 6; f[1] = (3 * t * t * t - 6 * t * t + 4) / 6; f[2] = (3 * u * u * u - 6 * u * u + 4) / 6; f[3] = t * t * t / 6; g[0] = -u * u / 2; g[1] = (3 * t * t - 4 * t) / 2; g[2] = (4 * u - 3 * u * u) / 2; g[3] = t * t / 2; };

/** sand seldom ends at a line: the sheet's edge is spread over some 15 ft here, and noise breaks it into tongues of grass and blown sand below */
function soft(A, w, h) { let F = Float32Array.from(A); for (let n = 0; n < 3; n++) for (const [d, end] of [[1, (i, j) => i === 0 || i === w - 1], [w, (i, j) => j === 0 || j === h - 1]]) { const G = F.slice(); for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) if (!end(i, j)) F[k] = (G[k - d] + 2 * G[k] + G[k + d]) / 4; } return F; }

function added(q, b) {
  const n = q.w * q.h, H = new Int16Array(b, 0, n), S = new Uint8Array(b, n * 2, n), M = new Int8Array(b, n * 3, n), E = q.wear ? new Uint8Array(b, n * 4, n) : null, x1 = q.x0 + (q.w - 1) * q.step, y0 = q.y1 - (q.h - 1) * q.step, a = new Float64Array(4), da = new Float64Array(4), c = new Float64Array(4), dc = new Float64Array(4);
  const B = 8, bw = Math.ceil(q.w / B), busy = new Uint8Array(bw * Math.ceil(q.h / B)); for (let j = 0, k = 0; j < q.h; j++) for (let i = 0; i < q.w; i++, k++) if (H[k] || S[k] || M[k] || E?.[k]) for (const u of [i - 2, i + 1]) for (const v of [j - 2, j + 1]) if (u >= 0 && v >= 0) busy[(v / B | 0) * bw + (u / B | 0)] = 1;      // most of a sheet is empty: skip it at once
  const bare = (x, y) => { if (x <= q.x0 || x >= x1 || y <= y0 || y >= q.y1) return 0; const fx = (x - q.x0) / q.step, fy = (q.y1 - y) / q.step, i = fx | 0, j = fy | 0; if (!busy[(j / B | 0) * bw + (i / B | 0)]) return 0; const u = fx - i, v = fy - j, k = j * q.w + i; return ((E[k] * (1 - u) + E[k + 1] * u) * (1 - v) + (E[k + q.w] * (1 - u) + E[k + q.w + 1] * u) * v) / 255; };
  return { x0: q.x0, y0, x1, y1: q.y1, trod: q.trod, wear: E && ((x, y, c) => { if (c <= q.step) return bare(x, y); const r = c / 4; return (bare(x - r, y - r) + bare(x + r, y - r) + bare(x - r, y + r) + bare(x + r, y + r)) / 4; }), lay(x, y, s) {
    const fx = (x - q.x0) / q.step, fy = (q.y1 - y) / q.step, i = fx | 0, j = fy | 0; if (!busy[(j / B | 0) * bw + (i / B | 0)]) return; const u = fx - i, v = fy - j, k = j * q.w + i, mix = A => (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + q.w] * (1 - u) + A[k + q.w + 1] * u) * v;
    spline(u, a, da); spline(v, c, dc); let h = 0, gx = 0, gy = 0;
    for (let n = 0; n < 4; n++) { const J = min(q.h - 1, max(0, j + n - 1)) * q.w; let p = 0, o = 0; for (let m = 0; m < 4; m++) { const z = H[J + min(q.w - 1, max(0, i + m - 1))]; p += z * a[m]; o += z * da[m]; } h += p * c[n]; gx += o * c[n]; gy += p * dc[n]; }
    s.h += h / 100; s.gx += gx / 100 / q.step; s.gy -= gy / 100 / q.step; let sand = mix(S) / 255; const edge = sand * (1 - sand) * 4; if (edge > .01) sand = min(1, max(0, sand + edge * (.34 * noise(x, y, 31, 404) + .28 * noise(x, y, 9, 405)))); if (E) { let e = mix(E) / 255; e = min(1, max(0, (e - .12) / .3)); s.sand = max(s.sand, sand) * (1 - e) + sand * e; /* trodden ground has the earth of its own sheet */ } else s.sand = max(s.sand, sand); s.wet = min(1, max(0, s.wet + mix(M) / 127)); } };
}

/* Low swells and wet swales of the lake plain. The plain is the old floor of a larger lake that shrank step by step; every shore it left lies parallel to today's, so the swells do too.
   They are 1 to 3 ft high and 150 to 500 ft apart. The rule and the direction follow the geology; single swells are not on any survey. */
const CX = 45000, CY = 15000, swell = (x, y) => { const X = x - CX, Y = y - CY, r = Math.sqrt(X * X + Y * Y), t = Math.atan2(Y, -X) * 62000, b = noise(x, y, 900, 421) * 160; return noise(r + b, t * .34, 330, 422) * 2.7 + noise(r + b, t * .5, 120, 423) * .9; };
function plain(x, y, s) {
  const flat = (1 - s.roll) * (1 - s.deep) * (1 - min(1, max(0, (s.h - 32) / 16))) * (1 - s.own) * (1 - s.sand * .7), t = min(1, max(0, (s.d - 25) / 110)), k = flat * t * t * (3 - 2 * t); if (k < .02) return;
  const h = swell(x, y), e = 8; s.gx += (swell(x + e, y) - h) / e * k; s.gy += (swell(x, y + e) - h) / e * k; s.h += h * k; s.wet = min(.97, max(.05, s.wet - .13 * h * k));
}

function sheet(q, b) {
  const n = q.w * q.h, H = new Int16Array(b, 0, n), D = new Int16Array(b, n * 2, n), S = soft(new Uint8Array(b, n * 4, n), q.w, q.h), M = new Uint8Array(b, n * 5, n), W = new Uint8Array(b, n * 6, n), C = q.calm ? new Uint8Array(b, n * 7, n) : null, x1 = q.x0 + (q.w - 1) * q.step, y0 = q.y1 - (q.h - 1) * q.step, a = new Float64Array(4), da = new Float64Array(4), c = new Float64Array(4), dc = new Float64Array(4);
  return { x0: q.x0, y0, x1, y1: q.y1, lay(x, y, s) {
    const fx = (x - q.x0) / q.step, fy = (q.y1 - y) / q.step, i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * q.w + i, mix = A => (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + q.w] * (1 - u) + A[k + q.w + 1] * u) * v, w = mix(W) / 255; if (C) { const c = mix(C) / 255, k = max(w, c); s.riv += (c - s.riv) * k; s.calm = (s.calm || 0) * (1 - k) + c * k; } if (w <= 0) return;
    spline(u, a, da); spline(v, c, dc); let h = 0, gx = 0, gy = 0;      // a smooth surface through the numbers: light shows no cells on it
    for (let n = 0; n < 4; n++) { const J = min(q.h - 1, max(0, j + n - 1)) * q.w; let p = 0, o = 0; for (let m = 0; m < 4; m++) { const z = H[J + min(q.w - 1, max(0, i + m - 1))]; p += z * a[m]; o += z * da[m]; } h += p * c[n]; gx += o * c[n]; gy += p * dc[n]; }
    s.h += (h / 100 - s.h) * w; s.gx += (gx / 100 / q.step - s.gx) * w; s.gy += (-gy / 100 / q.step - s.gy) * w; s.d += (mix(D) / 50 - s.d) * w; s.still = s.d; s.level -= s.level * w; let sand = mix(S) / 255; const edge = sand * (1 - sand) * 4; if (edge > .01) sand = min(1, max(0, sand + edge * (.30 * noise(x, y, 26, 401) + .26 * noise(x, y, 9, 402) + .20 * noise(x, y, 3.2, 403)))); s.sand += (sand - s.sand) * w; s.wet += (mix(M) / 255 - s.wet) * w; s.own = 1 - (1 - s.own) * (1 - w); } };
}

/** A channel through the sandbar. Its edge wanders, its bed is deepest in the middle, the sand from it lies beside it in uneven heaps that the wind takes down again.
    With a third number at every point of the line (the width there) it is a side branch of the river running up into the prairie: muddy banks, no sand, ever narrower and shallower; `over` then holds shares of that width */
function channel(q, year) {
  const O = q.over; let n = 1; while (n < O.length - 1 && year > O[n][0]) n++; const [y0, w0, z0] = O[n - 1], [y1, w1, z1] = O[n] || O[n - 1], k = y1 > y0 ? min(1, max(0, (year - y0) / (y1 - y0))) : 0, half = (w0 + (w1 - w0) * k) / 2, depth = z0 + (z1 - z0) * k, heap = q.heap || 0, slope = q.slope, L = q.line, branch = L[0].length > 2, B = (branch ? half * max(...L.map(p => p[2])) : half) + 75;
  const len = [0]; for (let i = 1; i < L.length; i++) len.push(len[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); const all = len[len.length - 1], r = { d: 0, t: 0, side: 1, half };
  const near = (x, y) => { let best = 1e9; for (let i = 1; i < L.length; i++) { const [ax, ay] = L[i - 1], bx = L[i][0] - ax, by = L[i][1] - ay, l = len[i] - len[i - 1], u = min(1, max(0, ((x - ax) * bx + (y - ay) * by) / (l * l))), dx = x - ax - bx * u, dy = y - ay - by * u, d = Math.hypot(dx, dy); if (d < best) { best = d; r.t = (len[i - 1] + l * u) / all; r.side = bx * dy - by * dx > 0 ? 1 : -1; if (branch) r.half = half * (L[i - 1][2] + (L[i][2] - L[i - 1][2]) * u); } }
    r.d = best + (noise(x, y, 62, 431) * 15 + noise(x, y, 19, 432) * 6) * min(1, r.half / 40) * (heap ? .5 : 1) - r.half * (heap || branch ? 1 : .8 + .5 * r.t); };
  /** height of the ground at a point whose old height is h; r is set */
  const shape = (x, y, h, dry) => { near(x, y); const d = r.d; if (d <= 0) return -smax(-h, (branch ? depth + ((q.end ?? depth) - depth) * r.t : depth * (1 - .35 * ss(.86, 1, r.t))) * (1 - Math.exp(2.4 * d / r.half)), branch ? .2 : .5);      // a sill of sand lies where it meets the lake
    const e = d + noise(x, y, 14, 433) * 3, sit = heap * dry * ss(1, 9, e) * (1 - ss(11, 27, e)) * (.75 + .9 * noise(x, y, 27, 434) + .5 * noise(x + r.side * 90, y, 9, 435)); return smin(h, slope * d + .02 * d * d, .6) + max(0, sit) * (1 - ss(.9, 1, r.t)); };
  const xs = L.map(p => p[0]), ys = L.map(p => p[1]);
  return { x0: min(...xs) - B, x1: max(...xs) + B, y0: min(...ys) - B, y1: max(...ys) + B, lay(x, y, s) {
    near(x, y); const d = r.d, t = r.t; if (d > 60) return; const was = s.d, dry = ss(2, 14, was), h0 = s.h, gx = s.gx, gy = s.gy, f = (a, b) => shape(x + a, y + b, h0 + gx * a + gy * b, dry); s.h = f(0, 0); s.gx = (f(.8, 0) - f(-.8, 0)) / 1.6; s.gy = (f(0, .8) - f(0, -.8)) / 1.6;
    const own = 1 - ss(28, 58, d); if (d < was) { s.d = d > 0 ? smin(was, d, 10) : d; s.still = s.d; } s.own = 1 - (1 - s.own) * (1 - own); s.level *= 1 - own; if (branch) { s.sand *= 1 - own; s.wet = max(s.wet, .85 - .6 * ss(4, 48, d + 10 * noise(x, y, 33, 436))); } else { s.sand = max(s.sand, 1 - ss(heap ? 22 : 14, heap ? 40 : 46, d + 9 * noise(x, y, 21, 436))); s.wet += ((d < 3 ? .7 : .12) - s.wet) * own; }
    if (was > 0) { const river = branch ? 1 : 1 - ss(.62, .92, t), k = 1 - ss(0, 40, d); s.riv += (river - s.riv) * k; s.calm = (s.calm || 0) * (1 - k) + river * k; } } };
}

/** land.shape is asked in land.js before the fine relief. s.own tells it how far the shape of the shore is already in the numbers */
async function joinRelief(land, year) {
  const L = (await Promise.all(SOURCES.map(async src => { const at = mapFile(src), J = await fetch(at).then(r => r.ok ? r.json() : null).catch(() => null); if (src.startsWith('relief/') && J?.ruts) (land.ruts ||= []).push(...J.ruts);      // ages.js cuts them with all the other wagon roads
    return Promise.all((J?.hills || []).filter(q => (q.from === undefined || year >= q.from) && (q.to === undefined || year < q.to)).map(async q => q.kind === 'cut' ? channel(q, year) : (q.kind === 'add' ? added : sheet)(q, await (await fetch(new URL(q.file, at))).arrayBuffer()))); }))).flat();
  const before = land.shape; land.shape = (x, y, s) => { if (before) before(x, y, s); plain(x, y, s); for (let i = 0; i < L.length; i++) { const q = L[i]; if (x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1) q.lay(x, y, s); } return s; };
  const E = L.filter(q => q.wear); if (E.length) { const w0 = land.wear; land.wear = (x, y, c = 0) => { let r = w0 ? w0(x, y, c) : 0; if (c <= 32) for (const q of E) if (x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1) r = max(r, q.wear(x, y, c)); return r; }; }
  const T = E.filter(q => q.trod); if (T.length) { const p0 = land.pasture; land.pasture = (x, y, c = 0) => { let r = p0 ? p0(x, y, c) : 0; if (c <= 32) for (const q of T) if (x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1) { let w = min(1, max(0, (q.wear(x, y, c) - .4) / .25)); if (w > 0) r = max(r, .85 * w * w * (3 - 2 * w)); } return r; }; }      // where people tread daily no stones lie and nothing grows tall
}

const relief = {
__proto__: null,
joinRelief
};

export { YEARLY, loadLand, relief };

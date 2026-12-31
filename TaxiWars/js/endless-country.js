// The land without end past the edge of the map, and its roads.
// Sections (search for the name): Noise for the endless land | Finding a road's route | Endless land | Endless roads, laid out | Endless roads, drawn | Country roads joined to the land | Plants of the endless land | Trees and plants of Past Cary

import { createDirtRoads, createVerges, vergeMaterial, vergeMesh } from './roads.js';
import { branchTree } from './lib/tree-branching.js';

/* ============ Noise for the endless land ==================================================================================== */
// Deterministic noise on integer lattices. Works to about 1e9 feet: lattice indices are reduced with Math.imul, positions stay doubles.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function ihash(ix, iy, seed) {
  let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0;
}
const hash = (ix, iy, seed) => ihash(ix, iy, seed) / 4294967296;
function noise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return ((a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v) * 2 - 1;
}
const C = Math.cos(0.61), SBeyondNoise = Math.sin(0.61);
function fbm(x, y, seed, oct = 4, gain = 0.5) {
  let a = 1, s = 0, t = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y, seed + i * 101); t += a; a *= gain; const X = (x * C - y * SBeyondNoise) * 2.03 + 17.3; y = (x * SBeyondNoise + y * C) * 2.03 - 9.1; x = X; }
  return s / t;
}
function rng(ix, iy, seed) {
  let a = ihash(ix, iy, seed);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ============ Finding a road's route ======================================================================================== */
// The old canoe route out of Chicago, past the hand-built map: Des Plaines, Illinois River, Mississippi. Also the Kankakee, which joins where the Illinois begins.
// Real places, at the country's 1/5 scale (place below). Courses run through the river towns; positions are good to about a mile in life, the bends between towns are our own.
// Levels are real feet against Lake Michigan, about as before the dams; beyond.js multiplies them by HIGH. Widths are game feet. All three are round figures, not surveys.
// [latitude, longitude, level, width]
const ILLINOIS = [
  [41.397, -88.262, -60, 215], [41.357, -88.421, -84, 230], [41.308, -88.61, -93, 240], [41.327, -88.708, -103, 240], [41.343, -88.842, -122, 285], [41.322, -88.99, -132, 300], [41.323, -89.10, -136, 310], [41.312, -89.21, -137, 320],
  [41.300, -89.305, -138, 330], [41.256, -89.345, -138.5, 340], [41.112, -89.354, -139.5, 360], [41.025, -89.41, -140, 380], [40.92, -89.48, -140.6, 560], [40.80, -89.55, -141, 900], [40.735, -89.545, -141.3, 780], [40.69, -89.585, -141.8, 380],
  [40.567, -89.655, -143, 380], [40.50, -89.80, -144, 380], [40.39, -90.00, -145.5, 390], [40.30, -90.065, -146.5, 400], [40.19, -90.20, -147.5, 400], [40.02, -90.435, -149, 410], [39.94, -90.535, -150, 420], [39.83, -90.56, -151.5, 420],
  [39.753, -90.607, -152.5, 430], [39.63, -90.607, -154, 440], [39.456, -90.61, -156.5, 450], [39.298, -90.61, -159, 460], [39.155, -90.615, -161, 470], [39.03, -90.55, -163.5, 480], [38.967, -90.43, -165, 490]];
const KANKAKEE = [[41.28, -86.95, 62, 30], [41.20, -87.25, 52, 70], [41.17, -87.45, 46, 100], [41.16, -87.66, 38, 120], [41.12, -87.86, 14, 135], [41.21, -88.02, -22, 145], [41.31, -88.15, -46, 150], [41.397, -88.262, -60, 155]];
const MISSISSIPPI = [[44.95, -93.09, 104, 330], [44.44, -92.27, 92, 430], [44.05, -91.64, 66, 520], [43.80, -91.25, 52, 560], [43.05, -91.15, 32, 620], [42.50, -90.65, 14, 660], [42.09, -90.16, 0, 700], [41.84, -90.18, -11, 720], [41.52, -90.57, -34, 640], [41.42, -91.04, -48, 720],
  [41.10, -90.94, -56, 740], [40.81, -91.10, -64, 760], [40.63, -91.31, -72, 760], [40.395, -91.38, -98, 740], [39.93, -91.415, -118, 780], [39.71, -91.355, -127, 780], [39.45, -91.05, -140, 800], [39.37, -90.90, -145, 800], [39.05, -90.72, -161, 820],
  [38.95, -90.43, -166, 900], [38.89, -90.18, -172, 940], [38.63, -90.18, -186, 900], [37.91, -89.83, -212, 940], [37.30, -89.52, -226, 980]];
const LAT0 = 41.8838, LON0 = -87.6278, CX = 500, CY = -2650, R0 = 11700, A = 0.54, W = 0.22, EDGE = 64000, FAR = 0.2;      // the land thread's shrinking (warp.js): the same in every direction from downtown
/** what heights are multiplied by out here: the map's own height_scale where it ends, held steady from there on */
const HIGH = 0.47;
const shrink = r => { const u = Math.log(Math.max(r / R0, 1)); return R0 * Math.exp(A * u + (1 - A) * W * (1 - Math.exp(-u / W))) * Math.min(1, r / R0); };
let RE = R0; while (shrink(RE) < EDGE) RE += 500;      // real feet from downtown to where the map ends; past it the country keeps one steady scale
/** real place -> game feet, right out in the country */
function place(lat, lon) { const y = (lat - LAT0) * 364560 - CY, x = (lon - LON0) * 365220 * Math.cos((lat + LAT0) / 2 * Math.PI / 180) - CX, d = Math.hypot(x, y) || 1, k = (d < RE ? shrink(d) : EDGE + FAR * (d - RE)) / d; return [CX + x * k, CY + y * k]; }
/** a smooth line through points [x, y, level, width], about `step` ft between points */
function curveThrough(P, step) {
  const o = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], L = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.round(L / step));
    const tan = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l * L * 0.85, (q[1] - p[1]) / l * L * 0.85]; }, m0 = tan(a, c), m1 = tan(b, d);
    for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2; o.push([b[0] * (1 - h2) + h1 * m0[0] + h2 * c[0] + h3 * m1[0], b[1] * (1 - h2) + h1 * m0[1] + h2 * c[1] + h3 * m1[1], b[2] + (c[2] - b[2]) * t, b[3] + (c[3] - b[3]) * h2]); } }
  return o;
}

/* ============ Endless land ================================================================================================== */
// The land past the hand-built map: hills, valleys, rivers, ponds and the lake shore, for ever, as a pure function of position.
//
// How it works
//  1. Rivers come first. Big rivers ("trunks") are endless curves; the ones that cross the map's edge start exactly where the map leaves off.
//     Between them a jittered lattice of points each drains to its lowest neighbour, a trunk or the lake, so every creek runs downhill
//     and joins another. A point with no lower neighbour is a kettle pond or marsh, as in the real moraine country round Cary.
//  2. The ground is then the lower envelope of the valley sides of everything that drains it (floodplain, bluff, long slope), plus
//     north-south moraine ridges and knobs. That is the shape long erosion leaves: ridges are exactly the divides.
//  3. At the map's edge the land continues with the same height and slope (an odd reflection of the map's own ground), and what
//     differs further out is let go gradually, small shapes first.
// Nothing is stored except small bounded caches. Positions are doubles and may be 1e8 feet out.

const RECT = [-60000, -60000, 28000, 56000];
const G = 3400, TILEBeyond = 2048, CELLBeyond = 64, N = TILEBeyond / CELLBeyond, REACH = 6500, FAMILY = 26000;

class Cache { constructor(n) { this.n = n; this.m = new Map(); } get(k) { return this.m.get(k); } set(k, v) { if (this.m.size >= this.n) this.m.delete(this.m.keys().next().value); this.m.set(k, v); return v; } }

/** Small gullies and hummocks. Used until the land thread's own relief() is passed in. sx, sy = slope of the ground (rise/run). */
function defaultRelief(x, y, sx, sy, wet) {
  const s = Math.hypot(sx, sy), a = smooth(0.03, 0.22, s); let h = 0.55 * fbm(x / 46, y / 46, 901, 3) * (1 - 0.5 * a);
  if (a > 0) { const w = noise(x / 170, y / 170, 903) * 34, g = noise(x / 62 + w * 0.03, y / 62, 905), r = 1 - Math.abs(noise(x / 95, y / 95, 907)) * 2; h += a * (-2.6 * smooth(0.35, 0.95, r) + 0.9 * g); }
  return h * (1 - 0.8 * smooth(0.7, 0.9, wet));
}

function createBeyond({ world = null, riversOut = [], shore = null, seed = 1833, relief = defaultRelief, fine = true } = {}) {
  const [RX0, RY0, RX1, RY1] = RECT, sd = seed | 0; if (!fine) relief = () => 0;      // fine: false when the caller adds the shared relief() itself
  const edge = (x, y) => Math.hypot(Math.max(RX0 - x, 0, x - RX1), Math.max(RY0 - y, 0, y - RY1));
  const inside = (x, y) => x >= RX0 && x <= RX1 && y >= RY0 && y <= RY1;
  shore = shore || { n: { x: -27640, y: RY1, dx: -0.12, dy: 1 }, e: { x: RX1, y: -39480, dx: 1, dy: 0.1 } };

  // ---------------------------------------------------------------- the lake shore: north of the map x = shoreN(y), east of it y = shoreE(x)
  const wander = (u, start, slope, k, amp) => { const r = smooth(0, 9000, u); return start + slope * u * Math.exp(-u / 12000) + slope * 12000 * (1 - Math.exp(-u / 12000)) * 0.5 + r * amp * (noise(u / 26000, k, sd + 3) - noise(0, k, sd + 3)) + r * amp * 0.16 * noise(u / 4300, k + 5, sd + 4); };
  const sN = shore.n.dx / shore.n.dy, sE = shore.e.dy / shore.e.dx;
  const shoreN = y => wander(Math.max(0, y - RY1), shore.n.x, sN, 1.5, 2600), shoreE = x => wander(Math.max(0, x - RX1), shore.e.x === undefined ? 0 : shore.e.y, sE, 7.5, 3800);
  /** about the distance to the shore: positive on land */
  function lakeDist(x, y) {
    const a = shoreN(y) - x, b = shoreE(x) - y;
    if (y >= RY1 && x < RX1) return a * 0.99; if (x >= RX1 && y < RY1) return b * 0.99;
    if (x >= RX1) return Math.max(a, b); if (y < RY1 && x > RX0) return 1e5; return Math.max(a, 1e5 * (y < RY1 ? 1 : 0));
  }

  // ---------------------------------------------------------------- trunk rivers, all as x = f(y)
  // where rivers cross the map's edge, put exactly on it (the list is up to about 20 ft off)
  const exits = riversOut.map(r => { const o = [RX1 - r.x, r.x - RX0, RY1 - r.y, r.y - RY0].map(Math.abs), s = o.indexOf(Math.min(...o)); return { ...r, side: 'ewns'[s], x: s === 0 ? RX1 : s === 1 ? RX0 : r.x, y: s === 2 ? RY1 : s === 3 ? RY0 : r.y, out: r.flows ? r.flows === 'out' : !(s === 2) }; });
  // V: the country's heights are shrunk like the map's own at its edge. Hills, valley sides and river levels are written in real feet and multiplied by it; banks and channels are not.
  // the Illinois (or Des Plaines) leaving to the south-west is the old canoe route: it follows its real course to the Mississippi (route.js), not a made-up one
  const start = exits.find(r => r.out && r.side !== 'n' && r.side !== 'e' && /illinois|des plaines/i.test(r.name) && r.width >= 60) || null, kank = start && exits.find(r => !r.out && r.side === 's' && /kankakee/i.test(r.name)) || null;
  // a wide river that only swings out over the edge and back: out and in again close by
  const loops = []; for (const a of exits) if (a.out && a.width >= 60 && a !== start) { const b = exits.find(q => !q.out && q.width >= 60 && q.name === a.name && q.side === a.side && q !== kank && Math.hypot(q.x - a.x, q.y - a.y) < 1600 && !loops.some(l => l[1] === q)); if (b) loops.push([a, b]); }
  const looped = r => loops.some(l => l.includes(r));
  const T = [];
  for (const r of exits) {
    const north = r.side === 'n', south = r.side === 's'; if (!north && !south || r.width < 60 || r === start || r === kank || looped(r)) continue;
    const s = clamp(r.dx / Math.abs(r.dy || 1e-3), -0.8, 0.8), k = 20 + T.length * 9.7, sg = north ? 1 : -1, u = y => sg * (y - r.y);
    T.push({ name: r.name, from: r.y, sg,
      x: y => { const v = Math.max(0, u(y)), e = smooth(0, 7000, v); return r.x + s * 2600 * (1 - Math.exp(-v / 2600)) + e * (520 * noise(v / 2300, k, sd) + 1500 * noise(v / 8000, k + 1, sd) + (north ? 1600 : 4200) * noise(v / 34000, k + 2, sd)); },
      level: y => r.level + HIGH * (north ? 62 : -38) * (1 - Math.exp(-Math.max(0, u(y)) / 70000)),
      width: y => r.width * (0.86 + 0.3 * noise(y / 1700, k + 3, sd)), has: y => u(y) >= 0, k });
  }
  // the rivers beyond them, side by side for ever. West of the map they run the whole way, elsewhere from a spring line.
  const tilt = y => -90 * smooth(-150000, -420000, y);      // the whole country falls away southwards along the Mississippi
  const famLevel = y => HIGH * (32 + 108 * Math.tanh(y / 62000) + tilt(y));
  const fam = new Map(), idx = x => Math.round((x - RX0) / FAMILY - 0.45);
  function familyLine(i) {      // i < 0 west, i >= 0 south and east
    const xc = i < 0 ? RX0 + (i + 0.45) * FAMILY : -22000 + i * FAMILY, k = 100.5 + (i % 100003) * 3.3, W = 95 + 150 * hash(i, 5, sd), top = i < 0 ? 1e12 : RY0 - 9000 - 7000 * hash(i, 9, sd);
    const spring = i < 0 ? 0 : region(xc, top) + lowEdge(xc, top, edge(xc, top)) - 4, fall = Math.min(-150 * HIGH, spring - 24 * HIGH);      // south of the map a river starts at the height the land there has
    return { xc, top, k, W, x: y => xc + (i < 0 ? Math.min(3, -i - 1) * 4200 * noise(y / 71000, 0.5, sd + 6) : 0) + 4600 * noise(y / 34000, k, sd) + 1700 * noise(y / 8000, k + 1, sd) + 540 * noise(y / 2300, k + 2, sd),
      level: y => i < 0 ? famLevel(y) + HIGH * 14 * noise(i * 1.7, 3.3, sd) : fall + (spring - fall) * Math.exp(Math.min(0, y - top) / 250000) };
  }
  // The Mississippi: its real course for 500 miles, then on for ever in place of one of the parallel rivers
  let big = null, off = [0, 0];
  if (start) {
    let b = 1e9; for (const q of curveThrough([place(41.525, -88.083), place(41.43, -88.19), ...ILLINOIS.slice(0, 6).map(q => place(q[0], q[1]))].map(q => [...q, 0, 0]), 100)) { const d = Math.hypot(q[0] - start.x, q[1] - start.y); if (d < b) { b = d; off = [start.x - q[0], start.y - q[1]]; } }
    const D = curveThrough(MISSISSIPPI.map(q => { const g = place(q[0], q[1]); return [g[0] + off[0], g[1] + off[1], q[2] * HIGH, q[3]]; }), 150), Yn = D[0][1], Ys = D[D.length - 1][1], n = Math.ceil((Yn - Ys) / 200), tab = new Float64Array((n + 1) * 3); let q = 0;
    for (let i = 0; i <= n; i++) { const y = Yn - i * 200; while (q < D.length - 2 && D[q + 1][1] > y) q++; const a = D[q], c = D[q + 1], t = clamp((a[1] - y) / (a[1] - c[1] || 1), 0, 1); tab[i * 3] = lerp(a[0], c[0], t); tab[i * 3 + 1] = lerp(a[2], c[2], t); tab[i * 3 + 2] = lerp(a[3], c[3], t); }
    const at = (y, c) => { const u = clamp((Yn - y) / 200, 0, n - 1e-6), i = Math.floor(u), f = u - i; return tab[i * 3 + c] * (1 - f) + tab[i * 3 + 3 + c] * f; }, up = familyLine(Math.min(-2, idx(tab[0]))), dn = familyLine(Math.min(-2, idx(tab[n * 3])));
    const x = y => { const w1 = smooth(Yn - 40000, Yn + 60000, y), w2 = smooth(Ys + 40000, Ys - 60000, y), m = 900 * noise(y / 9000, 311.5, sd) + 260 * noise(y / 2600, 312.5, sd); let v = at(y, 0) + m * (1 - w1) * (1 - w2); if (w1) v = lerp(v, up.x(y), w1); if (w2) v = lerp(v, dn.x(y), w2); return v; };
    big = { name: 'Mississippi River', sg: -1, from: 1e12, to: -1e12, x, slope: y => (x(y + 60) - x(y - 60)) / 120, level: y => at(y, 1) + HIGH * 24 * (1 - Math.exp(-Math.max(0, y - Yn) / 90000)) - HIGH * 14 * (1 - Math.exp(-Math.max(0, Ys - y) / 90000)), width: y => at(y, 2) * (0.92 + 0.16 * noise(y / 3100, 313.5, sd)), has: () => true, Yn, Ys };
  }
  const span = big && (() => { let a = 1e9, b = -1e9; for (let y = big.Ys - 70000; y < big.Yn + 70000; y += 1000) { const v = big.x(y); a = Math.min(a, v); b = Math.max(b, v); } return [a, b]; })();
  /** feet across to a long river, allowing for the way it runs there */
  const across = (t, x, y) => { const d = Math.abs(x - t.x(y)); if (!t.slope || d < 40) return d; const n = bigNear(x, y); return n ? n.d : d; };
  let bigLine = null; const bigNear = (x, y) => { // the Mississippi runs east for whole stretches, so the way straight across the map is not the way to the water
    if (y > big.Yn + 60000 || y < big.Ys - 60000) return null; if (!bigLine) { const pts = []; let py = big.Yn + 66000, px = big.x(py); pts.push([px, py]); for (let y = py - 20; y > big.Ys - 66000; y -= 20) { const x = big.x(y); if (Math.hypot(x - px, y - py) > 130) { pts.push([x, y]); px = x; py = y; } } bigLine = { pts }; cut(bigLine); }
    const n = nearIn([bigLine], x, y, 45000); if (!n) return null; const P = bigLine.pts, p = P[n.q]; let d = n.d; for (const e of [P[n.q - 1], P[n.q + 1]]) if (e) { const ux = e[0] - p[0], uy = e[1] - p[1], t = clamp(((x - p[0]) * ux + (y - p[1]) * uy) / (ux * ux + uy * uy), 0, 1); d = Math.min(d, Math.hypot(x - p[0] - ux * t, y - p[1] - uy * t)); } return { d, q: n.q }; };
  /** The parallel rivers never cross the Mississippi, Illinois or Kankakee: each stops where it meets one, as its tributary, and another springs up beyond. -> the pieces of river i */
  function family(i) {
    let o = fam.get(i); if (o) return o; if (fam.size > 400) fam.clear(); const l = familyLine(i), piece = (from, to, end) => {
      const fed = from < 1e11, L0 = end ? end.level : -1e9, Lt = to, drop = end ? Math.max(0, l.level(to) - L0) : 0;
      return { xc: l.xc, k: l.k, sg: -1, from, to, end, x: l.x, has: y => y <= from && y >= to, width: y => l.W * (0.85 + 0.3 * noise(y / 1900, l.k + 3, sd)) * (fed ? 0.12 + 0.88 * smooth(0, 42000, from - y) : 1),
        level: end ? y => Math.max(l.level(y) - drop * smooth(34000, 0, y - Lt), L0 + 0.0004 * Math.max(0, y - Lt)) : l.level };
    };
    o = []; const lines = joins.filter(j => j.route);
    if (!big || (!lines.length && !big) || l.xc < span[0] - 45000 || (l.xc > span[1] + 45000 && l.xc > 90000)) { o.push(piece(l.top, -1e12, null)); fam.set(i, o); return o; }
    const Y1 = Math.min(l.top, big.Yn + 70000), Y0 = big.Ys - 70000, gap = y => { const x = l.x(y); let d = across(big, x, y), e = { x: big.x(y - 300), y: y - 300, level: big.level(y - 300) }; const n = routeNear(x, y); if (n && n.d < d) { d = n.d; const p = n.j.pts[Math.min(n.j.pts.length - 1, n.q + 3)]; e = { x: p[0], y: p[1], level: p[3] }; } return { d, e }; };
    let from = null, g = gap(Y1); if (g.d > 9000) from = l.top; for (let y = Y1; y > Y0; y -= 250) { g = gap(y); if (from !== null && g.d < 700) { if (from - y > 9000) o.push(piece(from, y, g.e)); from = null; } else if (from === null && g.d > 9000) from = y; }
    if (from !== null) o.push(piece(from, -1e12, null)); fam.set(i, o); return o;
  }
  const trunksNear = x => {
    const o = T.slice(); if (big && x > span[0] - 30000 && x < span[1] + 30000) o.push(big);
    if (x < RX0 + 22000) { const i = idx(x); for (let j = i - 1; j <= Math.min(-1, i + 1); j++) o.push(...family(j)); }
    if (x > -22000 - FAMILY * 1.5) { const i = Math.round((x + 22000) / FAMILY); for (let j = Math.max(0, i - 1); j <= i + 1; j++) o.push(...family(j)); }
    return o;
  };
  const joins = [];      // short rivers from the map's west edge to the first long river beyond it
  function makeJoins() {
    joins.length = 0; layRoute(); for (const r of exits) {
    if (r.side !== 'w' || !r.out || r.width < 60) continue; if (r === start || looped(r)) continue; const y1 = r.y - 9500, t = family(-1).find(q => q.has(y1)) || family(-1)[0], ex = t.x(y1), a = 9000, pts = [], end = Math.min(t.level(y1), r.level - 2), q0 = Math.hypot(r.dx, r.dy);
    for (let q = 0; q <= 90; q++) { const v = q / 90, v2 = v * v, v3 = v2 * v, h1 = v3 - 2 * v2 + v, h2 = 3 * v2 - 2 * v3, h3 = v3 - v2, o = 4 * v * (1 - v) * 420 * noise(v * 6, 77.7, sd); pts.push([r.x * (1 - h2) + h1 * a * r.dx / q0 + h2 * ex + h3 * a * (t.x(y1 - 60) - ex) / 60 + o * 0.4, r.y * (1 - h2) + h1 * a * r.dy / q0 + h2 * y1 - h3 * a + o, r.width, lerp(r.level, end, v)]); }
    joins.push({ pts, wet: true, order: 5, trunk: true, name: r.name });
  }
    // east of the map: a river leaving runs to the lake, a river arriving comes from far off, south of the shore
    for (const r of exits) {
      if (r.side !== 'e' || r.width < 60 || looped(r)) continue; const s = clamp(r.dy / Math.abs(r.dx || 1e-3), -0.8, 0.8), k = 61.3 + r.y / 1000, pts = [];
      const path = u => r.y + s * 1800 * (1 - Math.exp(-u / 1800)) + smooth(0, 5000, u) * (420 * noise(u / 2300, k, sd) + 1300 * noise(u / 9000, k + 1, sd));
      if (r.out) { let end = 14000; for (let u = 200; u < end; u += 50) if (shoreE(RX1 + u) < path(u)) end = u; for (let u = 0; u < end + 120; u += 120) { const v = Math.min(1, u / end); pts.push([RX1 + Math.min(u, end), path(Math.min(u, end)), r.width, lerp(r.level, 0.2, v)]); } }
      else for (let u = 42000; u >= 0; u -= 150) pts.push([RX1 + u, Math.min(path(u), shoreE(RX1 + u) - 2600 * smooth(0, 6000, u) - 300), r.width * (1 - 0.92 * u / 42000), r.level + HIGH * 34 * (1 - Math.exp(-u / 30000))]);
      joins.push({ pts, wet: true, order: 5, trunk: true, name: r.name });
    }
    for (const j of joins) { const a = j.pts.map(p => p[0]), b = j.pts.map(p => p[1]); j.box = [Math.min(...a), Math.min(...b), Math.max(...a), Math.max(...b)]; if (!j.cut) cut(j); }
  }
  function layRoute() {
    if (!start) return; const go = P => P.map(q => { const g = place(q[0], q[1]); return [g[0] + off[0], g[1] + off[1], q[2] * HIGH, q[3]]; }), q0 = Math.hypot(start.dx, start.dy), sx = start.dx / q0, sy = start.dy / q0;
    const bend = (P, k, a) => { let s = 0, all = 0; for (let i = 1; i < P.length; i++) all += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return P.map((p, i) => { const u = P[Math.max(0, i - 1)], v = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; if (i) s += Math.hypot(p[0] - u[0], p[1] - u[1]); const w = smooth(0, 5000, s) * smooth(0, 5000, all - s) * a, m = w * (520 * noise(s / 5200, k, sd) + 210 * noise(s / 1900, k + 1, sd)); return [p[0] - (v[1] - u[1]) / l * m, p[1] + (v[0] - u[0]) / l * m, p[3] * (0.94 + 0.12 * noise(s / 2100, k + 2, sd)), p[2]]; }); };
    // from the map's edge: the exit itself, a stretch in the direction the river leaves with, then the towns still ahead of it
    let I = go(ILLINOIS); const ahead = I.findIndex(p => Math.hypot(p[0] - start.x, p[1] - start.y) > 5500 && (p[0] - start.x) * sx + (p[1] - start.y) * sy > 1500 && !inside(p[0], p[1])), meet = [start.x + sx * 2600, start.y + sy * 2600, start.level - 1.5, start.width * 1.05];
    I = I.slice(ahead); const M = I[I.length - 1], my = M[1]; I[I.length - 1] = [big.x(my), my, big.level(my) + 0.2, M[3]];
    const fall = curveThrough([[start.x - sx * 1500, start.y - sy * 1500, start.level, start.width], [start.x, start.y, start.level, start.width], meet, ...I], 110), k0 = fall.findIndex(p => Math.hypot(p[0] - start.x, p[1] - start.y) < 1); const A = bend(fall.slice(k0), 401.5, 1);
    let top = start.level; for (const p of A) { p[3] = Math.min(p[3], top); top = p[3]; }      // never uphill, whatever level the map hands over
    const line = (pts, name) => { const j = { pts, wet: true, order: 5, trunk: true, route: true, name }; cut(j); joins.push(j); return j; }; line(A, 'Illinois River');
    // the Kankakee comes in from the south-east just below the edge
    if (kank) { // it enters the map from the south: its real course, ending exactly where the map takes over
      const q = Math.hypot(kank.dx, kank.dy), ex = kank.dx / q, ey = kank.dy / q, dm = place(41.31, -88.15), o2 = [kank.x - dm[0], kank.y - dm[1]], P = KANKAKEE.map(q => { const g = place(q[0], q[1]); return [g[0] + o2[0], g[1] + o2[1], q[2] * HIGH, q[3]]; }).filter(p => edge(p[0], p[1]) > 5000 && p[1] < RY0 - 3000); P.push([kank.x + ex * 2600, kank.y + ey * 2600, kank.level + 0.8, kank.width * 0.95], [kank.x, kank.y, kank.level, kank.width], [kank.x - ex * 1500, kank.y - ey * 1500, kank.level, kank.width]);
      const f = curveThrough(P, 110), k1 = f.findIndex(p => Math.hypot(p[0] - kank.x, p[1] - kank.y) < 1), B = bend(f.slice(0, k1 + 1), 431.5, 1); top = kank.level; for (let i = B.length - 1; i >= 0; i--) { B[i][3] = Math.max(B[i][3], top); top = B[i][3]; } line(B, 'Kankakee River'); return; }
    const n = A.findIndex(p => Math.hypot(p[0] - start.x, p[1] - start.y) > 3800), E = A[n], Kk = go(KANKAKEE).filter(p => p[1] < RY0 - 5000 && Math.hypot(p[0] - E[0], p[1] - E[1]) > 5000); Kk.push([E[0], E[1], E[3] + 0.1, 155]); const B = bend(curveThrough(Kk, 110), 431.5, 1); top = B[0][3]; for (const p of B) { p[3] = Math.min(top, Math.max(p[3], E[3] + 0.1)); top = p[3]; } line(B, 'Kankakee River');
  }
  function cut(j) { j.cut = []; for (let a = 0; a < j.pts.length; a += 48) { const e = Math.min(j.pts.length, a + 49), P = j.pts.slice(a, e), x = P.map(p => p[0]), y = P.map(p => p[1]); j.cut.push([Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y), a, e]); } }
  function nearIn(list, x, y, far) { let b = null; for (const j of list) for (const c of j.cut) { const o = Math.hypot(Math.max(c[0] - x, 0, x - c[2]), Math.max(c[1] - y, 0, y - c[3])); if (o > far || (b && o >= b.d)) continue; for (let q = c[4]; q < c[5]; q++) { const p = j.pts[q], d = Math.hypot(p[0] - x, p[1] - y); if (!b || d < b.d) b = { d, j, q }; } } return b; }
  const joinNear = (x, y) => nearIn(joins, x, y, 20000), routeNear = (x, y) => nearIn(joins.filter(j => j.route), x, y, 20000);
  const STEP = 128;
  function trunkPoints(t, y0, y1) {       // downstream order (south)
    const p = [], a = t.sg > 0 ? Math.max(y0, t.from) : y0, b = t.sg < 0 ? Math.min(y1, t.from) : y1, lo = Math.max(a, t.to ?? -1e15), S = t.slope ? 32 : STEP; if (lo >= b) return p;
    for (let j = Math.ceil(b / S); j >= Math.floor(lo / S); j--) { const y = clamp(j * S, t.sg > 0 ? t.from : t.to ?? -1e15, t.sg < 0 ? t.from : 1e15); if (p.length && p[p.length - 1][1] === y) continue; p.push([t.x(y), y, t.width(y), t.level(y)]); } if (t.end && lo === t.to) p.push([t.end.x, t.end.y, t.width(t.to), t.end.level]); return p;
  }

  // ---------------------------------------------------------------- the edge of the hand-built map, as a ring
  const PER = [RX1 - RX0, RY1 - RY0], LEN = 2 * (PER[0] + PER[1]), RS = 100, RN = Math.round(LEN / RS);
  const ringPos = t => { t = ((t % LEN) + LEN) % LEN; if (t < PER[0]) return [RX0 + t, RY1]; t -= PER[0]; if (t < PER[1]) return [RX1, RY1 - t]; t -= PER[1]; if (t < PER[0]) return [RX1 - t, RY0]; return [RX0, RY0 + t - PER[0]]; };
  const ringAt = (qx, qy) => qy >= RY1 ? qx - RX0 : qx >= RX1 ? PER[0] + RY1 - qy : qy <= RY0 ? PER[0] + PER[1] + RX1 - qx : 2 * PER[0] + PER[1] + qy - RY0;
  function pyramid(a) { const L = [Float64Array.from(a)]; while (L.length < 11) { const p = L[L.length - 1], n = p.length, s = 1 << (L.length - 1), q = new Float64Array(n); for (let i = 0; i < n; i++) q[i] = 0.5 * p[i] + 0.25 * (p[(i + s) % n] + p[(i - s + n) % n]); L.push(q); } return L; }
  function ringSample(L, t, width) { const l = clamp(Math.log2(Math.max(width, RS) / RS), 0, L.length - 1.001), k = Math.floor(l), f = l - k, u = ((t / RS) % RN + RN) % RN, i = Math.floor(u) % RN, j = (i + 1) % RN, g = u - Math.floor(u), s = q => q[i] + (q[j] - q[i]) * g; return s(L[k]) * (1 - f) + s(L[k + 1]) * f; }
  let low = null, resid = null, lump = null, lift = null;

  // ---------------------------------------------------------------- regional ground: how high the valley floors sit
  const region = (x, y) => HIGH * (92 + 104 * Math.tanh(y / 66000) + tilt(y) + 26 * noise(x / 41000, y / 41000, sd + 11));
  function lowEdge(x, y, d) { if (!low || d > 95000) return 0; return ringSample(low, ringAt(clamp(x, RX0, RX1), clamp(y, RY0, RY1)), 6000 + d) * (1 - smooth(16000, 95000, d)); }
  /** what the map's own edge has that the regional ground lacks. It goes into the levels of the streams, so water and ground move together. */
  const carried = (x, y, d) => !lift || d > 14000 ? 0 : ringSample(lift, ringAt(clamp(x, RX0, RX1), clamp(y, RY0, RY1)), 900 + 1.6 * d) * (1 - smooth(1500, 14000, d));
  const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };
  function floorLevel(x, y) {
    const d0 = edge(x, y); let v = region(x, y) + lowEdge(x, y, d0) + carried(x, y, d0) + HIGH * 34 * noise(x / 7600, y / 7600, sd + 13);
    for (const t of trunksNear(x)) { if (!t.has(y)) continue; const d = across(t, x, y); v = smin(v, t.level(y) + 3 + HIGH * 0.0085 * d, 14 * HIGH); v = Math.max(v, t.level(y) + 2 - HIGH * 0.012 * d); }
    const jn = joinNear(x, y); if (jn && jn.d < 20000) { const L = jn.j.pts[jn.q][3]; v = Math.max(L + 2 - HIGH * 0.012 * jn.d, smin(v, L + 3 + HIGH * 0.0085 * jn.d, 14 * HIGH)); }
    const l = lakeDist(x, y); if (l < 40000) v = Math.max(3, smin(v, 4 + HIGH * 0.016 * Math.max(0, l), 10 * HIGH));
    return v;
  }

  // ---------------------------------------------------------------- the drainage lattice
  const key = (i, j) => i + '_' + j, nodes = new Cache(6000), links = new Cache(6000), flows = new Cache(6000), curves = new Cache(3000);
  function node(i, j) {
    const k = key(i, j), c = nodes.get(k); if (c !== undefined) return c;
    const x = (i + 0.5 + 0.62 * (hash(i, j, sd + 21) - 0.5)) * G, y = (j + 0.5 + 0.62 * (hash(i, j, sd + 22) - 0.5)) * G;
    if (edge(x, y) < 2600 || lakeDist(x, y) < 700) return nodes.set(k, null);
    let near = null; for (const t of trunksNear(x)) if (t.has(y)) { const d = across(t, x, y); if (!near || d < near.d) near = { t, d }; }
    const jn = joinNear(x, y); if ((near && near.d < 620) || (jn && jn.d < 620)) return nodes.set(k, null);
    return nodes.set(k, { i, j, x, y, p: floorLevel(x, y) + HIGH * 7 * hash(i, j, sd + 23), near, jn });
  }
  // small creeks that cross the map's edge: one coming in is fed by a node out here, one going out runs on to a node, one that only loops out comes back
  const feed = new Map(), gain = new Map(), extra = [];
  function hermite(ax, ay, adx, ady, bx, by, bdx, bdy, m, w0, w1, L0, L1, s0, wob, M) {
    const pts = []; for (let q = 0; q <= M; q++) { const t = q / M, t2 = t * t, t3 = t2 * t, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2, o = 4 * t * (1 - t) * wob * noise(t * 4, s0, sd + 45); pts.push([ax * (1 - h2) + h1 * m * adx + h2 * bx + h3 * m * bdx - (by - ay) * o, ay * (1 - h2) + h1 * m * ady + h2 * by + h3 * m * bdy + (bx - ax) * o, lerp(w0, w1, t), lerp(L0, L1, t)]); } return pts;
  }
  function hookUp() {
    feed.clear(); gain.clear(); extra.length = 0; const small = exits.filter(r => r.width < 60), used = new Set(), done = new Set();
    const add = (pts, r) => extra.push({ pts, wet: true, order: 1, name: r.name });
    for (const [a, b] of loops) { const n = { w: [-1, 0], e: [1, 0], n: [0, 1], s: [0, -1] }[a.side], d = Math.hypot(b.x - a.x, b.y - a.y); add(hermite(a.x, a.y, a.dx + 0.3 * n[0], a.dy + 0.3 * n[1], b.x, b.y, -b.dx - 0.3 * n[0], -b.dy - 0.3 * n[1], 1.5 * d, a.width, b.width, a.level, b.level, a.y / 100, 0.05, 30), a); }
    for (const a of small.filter(r => r.out)) { let b = null; for (const q of small) if (!q.out && !done.has(q) && q.name === a.name && q.side === a.side && q.level <= a.level && Math.hypot(q.x - a.x, q.y - a.y) < 1600 && (!b || q.level > b.level)) b = q;
      if (b) { done.add(a); done.add(b); const m = 1.5 * Math.hypot(b.x - a.x, b.y - a.y), o = Math.abs(a.side === 'w' || a.side === 'e' ? a.dx : a.dy) < 0.5 ? 0.5 : 0, n = { w: [-1, 0], e: [1, 0], n: [0, 1], s: [0, -1] }[a.side]; add(hermite(a.x, a.y, a.dx + o * n[0], a.dy + o * n[1], b.x, b.y, -b.dx - o * n[0], -b.dy - o * n[1], m, a.width, b.width, a.level, b.level, a.y / 100, 0.05, 24), a); } }
    for (const r of small) {
      if (done.has(r)) continue; let b = null; const I = Math.floor(r.x / G), J = Math.floor(r.y / G);
      for (let i = I - 3; i <= I + 3; i++) for (let j = J - 3; j <= J + 3; j++) { const n = node(i, j); if (!n || used.has(n) || (r.out ? n.p > r.level - 1 : n.p < r.level + 1)) continue; const X = n.x - r.x, Y = n.y - r.y, d = Math.hypot(X, Y), c = d * (1.6 - 0.6 * (X * r.dx + Y * r.dy) / d); if (d < 9500 && (!b || c < b.c)) b = { n, c, d }; }
      if (!b) { const L = 1500, e = [r.x + r.dx * L, r.y + r.dy * L]; add(r.out ? hermite(r.x, r.y, r.dx, r.dy, ...e, r.dx, r.dy, L, r.width, r.width * 0.2, r.level, r.level - 1, 3, 0.1, 20) : hermite(...e, -r.dx, -r.dy, r.x, r.y, -r.dx, -r.dy, L, 2, r.width, r.level + 6, r.level, 3, 0.1, 20), r); continue; }
      const n = b.n, k = key(n.i, n.j); used.add(n);
      if (r.out) { gain.set(k, (r.width / 4.2) ** 2); links.m.clear(); flows.m.clear(); const e = dirOf(n.i, n.j) || [r.dx, r.dy]; add(hermite(r.x, r.y, r.dx, r.dy, n.x, n.y, e[0], e[1], 0.8 * b.d, r.width, r.width, r.level, n.p, r.x / 100 + r.y / 170, 0.16, 44), r); }
      else feed.set(k, { x: r.x, y: r.y, p: r.level, dx: -r.dx, dy: -r.dy, end: 'exit', width: r.width });
    }
    links.m.clear(); flows.m.clear(); curves.m.clear(); packs.m.clear();
  }
  /** a stream between two nodes must not cut the corner of the hand-built map, nor cross a river */
  const sideOf = n => { const P = n.jn.j.pts, q = Math.min(P.length - 2, Math.max(1, n.jn.q)), a = P[q - 1], b = P[q + 1]; return (b[0] - a[0]) * (n.y - a[1]) > (b[1] - a[1]) * (n.x - a[0]); };
  const clearOf = (a, b) => !(a.jn && b.jn && a.jn.j === b.jn.j && a.jn.d < 9000 && sideOf(a) !== sideOf(b)) && [0.25, 0.5, 0.75].every(t => edge(lerp(a.x, b.x, t), lerp(a.y, b.y, t)) > 1500);
  function link(i, j) {       // where a node drains: another node, a trunk, the lake, or nowhere (a pond)
    const k = key(i, j), c = links.get(k); if (c !== undefined) return c; const n = node(i, j); if (!n) return links.set(k, null); if (feed.has(k)) return links.set(k, feed.get(k));
    if (n.jn && n.jn.d < 1.45 * G && (!n.near || n.jn.d < n.near.d)) { const P = n.jn.j.pts, q = Math.min(P.length - 2, n.jn.q + 6), a = P[q], b = P[q + 1]; if (a[3] < n.p) return links.set(k, { x: a[0], y: a[1], p: a[3], dx: b[0] - a[0], dy: b[1] - a[1], end: 'river' }); }
    const toTrunk = () => { const t = n.near.t, bn = t === big ? bigNear(n.x, n.y) : null, y = bn ? bigLine.pts[Math.min(bigLine.pts.length - 1, bn.q + 6)][1] : Math.max(n.y - 0.5 * n.near.d, t.sg > 0 ? t.from + 1500 : (t.to ?? -1e15) + 100), x = t.x(y), L = t.level(y); return t.has(y) && L < n.p ? links.set(k, { x, y, p: L, dx: (t.x(y - 6) - x) / 6, dy: -1, end: 'river' }) : null; };
    if (n.near && n.near.d < (0.8 + 0.5 * hash(i, j, sd + 24)) * G) { const q = toTrunk(); if (q) return q; }
    const l = lakeDist(n.x, n.y); if (l < 1.3 * G) { const north = n.y > RY1, x = north ? shoreN(n.y) + 60 : n.x, y = north ? n.y : shoreE(n.x) + 60; return links.set(k, { x, y, p: 0, dx: north ? 1 : 0, dy: north ? 0 : 1, end: 'lake' }); }
    let b = null; for (let a = -1; a < 2; a++) for (let e = -1; e < 2; e++) { if (!a && !e) continue; const m = node(i + a, j + e); if (m && m.p < n.p && clearOf(n, m) && !(n.near && m.near && n.near.t === m.near.t && (n.x > n.near.t.x(n.y)) !== (m.x > m.near.t.x(m.y))) && (!b || m.p < b.p)) b = m; }
    if (!b && edge(n.x, n.y) < 14000) for (let a = -2; a < 3; a++) for (let e = -2; e < 3; e++) { if (Math.max(Math.abs(a), Math.abs(e)) < 2) continue; const m = node(i + a, j + e); if (m && m.p < n.p - 1 && !(n.near && m.near && n.near.t === m.near.t && (n.x > n.near.t.x(n.y)) !== (m.x > m.near.t.x(m.y))) && clearOf(n, m) && (!b || m.p < b.p)) b = m; }      // beside the map there are no nodes on one side: look further before calling it a pond
    if (!b && n.near && n.near.d < 1.7 * G) { const q = toTrunk(); if (q) return q; }
    return links.set(k, b ? { x: b.x, y: b.y, p: b.p, i: b.i, j: b.j, end: 'node' } : { end: 'pond' });
  }
  function flow(i, j, depth = 0) {
    const k = key(i, j), c = flows.get(k); if (c !== undefined) return c; let s = 1 + (gain.get(k) || 0);
    const n0 = node(i, j), far = n0 && edge(n0.x, n0.y) < 22000 ? 2 : 1; if (depth < 40) for (let a = -far; a <= far; a++) for (let e = -far; e <= far; e++) { if (!a && !e) continue; const l = link(i + a, j + e); if (l && l.end === 'node' && l.i === i && l.j === j) s += flow(i + a, j + e, depth + 1); }
    return flows.set(k, s);
  }
  const dirOf = (i, j) => { const n = node(i, j), l = link(i, j); if (!l || l.end === 'pond') return null; const x = l.x - n.x, y = l.y - n.y, d = Math.hypot(x, y) || 1; return [x / d, y / d]; };
  /** the stream from node (i,j) down to what it joins: {pts:[[x,y,width,level]], wet, order} */
  function curve(i, j) {
    const k = key(i, j), c = curves.get(k); if (c !== undefined) return c; const n = node(i, j), l = link(i, j); if (!l) return curves.set(k, null);
    const f = flow(i, j);
    if (l.end === 'pond') { const r = (f > 1 ? 170 : 90) + 330 * hash(i, j, sd + 31) ** 2, wet = f > 1 || hash(i, j, sd + 32) < 0.55; return curves.set(k, { pond: { x: n.x, y: n.y, r, level: n.p, wet }, pts: [], order: 0 }); }
    const d = Math.hypot(l.x - n.x, l.y - n.y), a = dirOf(i, j), e = l.end === 'node' ? dirOf(l.i, l.j) || a : (() => { const q = Math.hypot(l.dx, l.dy); return l.end === 'exit' ? [l.dx, l.dy] : l.end === 'river' ? [(a[0] + l.dx / q) / 2, (a[1] + l.dy / q) / 2] : [l.dx, l.dy]; })();
    const wet = f >= 2 || l.end === 'exit', w0 = wet ? 4.2 * Math.sqrt(f) : 0, M = wet ? 40 : 14, pts = [], nx = -a[1], ny = a[0], m = 0.8 * d, s0 = i * 7.31 + j * 3.17;
    for (let q = 0; q <= M; q++) {
      const t = q / M, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 1 - h0, h3 = t3 - t2, env = 4 * t * (1 - t);
      const o = env * (330 * noise(t * 2.6, s0, sd + 41) + 120 * noise(t * d / 420, s0 + 3, sd + 42) + (wet ? 34 * noise(t * d / 130, s0 + 5, sd + 43) : 0));
      pts.push([h0 * n.x + h1 * m * a[0] + h2 * l.x + h3 * m * e[0] + nx * o, h0 * n.y + h1 * m * a[1] + h2 * l.y + h3 * m * e[1] + ny * o, l.end === 'exit' ? lerp(w0, l.width, t) : w0 * (0.85 + 0.35 * noise(t * 9, s0, sd + 44)), lerp(n.p, l.p, t)]);
    }
    return curves.set(k, { pts, wet, order: wet ? Math.min(3, 1 + Math.floor(Math.log2(f))) : 0 });
  }
  function lines(x0, y0, x1, y1) {
    const o = []; for (const t of new Set([...trunksNear(x0), ...trunksNear((x0 + x1) / 2), ...trunksNear(x1)])) { const p = trunkPoints(t, y0 - 300, y1 + 300).filter(q => q[0] > x0 - 4000 && q[0] < x1 + 4000); if (p.length > 1) o.push({ pts: p, wet: true, order: 5, trunk: true, name: t.name }); }
    for (const j of extra) if (j.pts.some(p => p[0] > x0 - 300 && p[0] < x1 + 300 && p[1] > y0 - 300 && p[1] < y1 + 300)) o.push(j);
    for (const j of joins) if (j.pts.some(p => p[0] > x0 - 300 && p[0] < x1 + 300 && p[1] > y0 - 300 && p[1] < y1 + 300)) o.push(j);
    for (let i = Math.floor(x0 / G) - 2; i <= Math.floor(x1 / G) + 2; i++) for (let j = Math.floor(y0 / G) - 2; j <= Math.floor(y1 / G) + 2; j++) { const c = curve(i, j); if (c) o.push(c); }
    return o;
  }

  // ---------------------------------------------------------------- one tile's worth of what drains it, then the ground
  const packs = new Cache(700);
  function pack(i, j) {
    const k = key(i, j), c = packs.get(k); if (c) return c;
    const X = i * TILEBeyond, Y = j * TILEBeyond, L = lines(X - REACH, Y - REACH, X + TILEBeyond + REACH, Y + TILEBeyond + REACH), S = [], ponds = [];
    for (const l of L) {
      if (l.pond) { if (Math.hypot(l.pond.x - X - TILEBeyond / 2, l.pond.y - Y - TILEBeyond / 2) < REACH + TILEBeyond) ponds.push(l.pond); continue; }
      const s = []; for (let q = 1; q < l.pts.length; q++) { const a = l.pts[q - 1], b = l.pts[q]; if (Math.max(a[0], b[0]) < X - REACH || Math.min(a[0], b[0]) > X + TILEBeyond + REACH || Math.max(a[1], b[1]) < Y - REACH || Math.min(a[1], b[1]) > Y + TILEBeyond + REACH) continue; const dx = b[0] - a[0], dy = b[1] - a[1]; s.push(a[0] - X, a[1] - Y, dx, dy, 1 / (dx * dx + dy * dy + 1e-9), a[2], b[2] - a[2], a[3], b[3] - a[3]); }
      if (s.length) { let a = 1e9, b = 1e9, c = -1e9, e = -1e9, w = 0, lo = 1e9, hi = -1e9; for (let q = 0; q < s.length; q += 9) { a = Math.min(a, s[q], s[q] + s[q + 2]); c = Math.max(c, s[q], s[q] + s[q + 2]); b = Math.min(b, s[q + 1], s[q + 1] + s[q + 3]); e = Math.max(e, s[q + 1], s[q + 1] + s[q + 3]); w = Math.max(w, s[q + 5], s[q + 5] + s[q + 6]); lo = Math.min(lo, s[q + 7], s[q + 7] + s[q + 8]); hi = Math.max(hi, s[q + 7], s[q + 7] + s[q + 8]); } S.push({ s: Float64Array.from(s), n: Float64Array.from({ length: s.length / 9 }, (_, q) => 1 / Math.sqrt(s[q * 9 + 4])), wet: l.wet, trunk: !!l.trunk, a, b, c, e, w, lo, hi }); }
    }
    const H = TILEBeyond / 2, far = l => Math.hypot(Math.max(l.a - H, 0, H - l.c), Math.max(l.b - H, 0, H - l.e)); for (const l of S) l.o = far(l); S.sort((a, b) => a.o - b.o);
    return packs.set(k, { X, Y, S, ponds });
  }
  const hit = { d: 0, w: 0, L: 0, west: 0 };
  function nearest(l, x, y) { const s = l.s; let b = 1e18, at = 0, t0 = 0; for (let q = 0; q < s.length; q += 9) { const px = x - s[q], py = y - s[q + 1], t = clamp((px * s[q + 2] + py * s[q + 3]) * s[q + 4], 0, 1), ex = px - s[q + 2] * t, ey = py - s[q + 3] * t, d = ex * ex + ey * ey; if (d < b) { b = d; at = q; t0 = t; hit.west = ex; } } hit.d = Math.sqrt(b); hit.w = s[at + 5] + s[at + 6] * t0; hit.L = s[at + 7] + s[at + 8] * t0; }
  /** the same, with level and width averaged over the stretch of stream around the nearest point. On the inside of a bend the nearest point jumps; this does not, so the hillside has no scar there. */
  const D2 = new Float64Array(4096), LT = new Float64Array(4096);
  function around(l, x, y) {
    const s = l.s; let b = 1e18, n = 0; for (let q = 0; q < s.length; q += 9) { const px = x - s[q], py = y - s[q + 1], t = clamp((px * s[q + 2] + py * s[q + 3]) * s[q + 4], 0, 1), ex = px - s[q + 2] * t, ey = py - s[q + 3] * t, d = ex * ex + ey * ey; D2[n] = d; LT[n++] = t; if (d < b) b = d; }
    let W = 0, w = 0, L = 0; for (let i = 0, q = 0; i < n; i++, q += 9) { let k = (b + 4) / (D2[i] + 4); if (k < 0.3) continue; k *= k; k *= k; k *= k; k = Math.max(0, k - 0.0001) * l.n[i]; W += k; w += k * (s[q + 5] + s[q + 6] * LT[i]); L += k * (s[q + 7] + s[q + 8] * LT[i]); }
    hit.d = Math.sqrt(b); hit.w = w / W; hit.L = L / W;
  }
  const pondDist = (p, x, y) => Math.hypot(x - p.x, (y - p.y) * 0.86) - p.r * (1 + 0.42 * noise(x / (p.r * 1.1) + 3, y / (p.r * 1.1), sd + 51) + 0.09 * noise(x / 70, y / 70, sd + 52));
  /** exact nearest water. d = feet to the water's edge, negative in it */
  function waterAt(x, y) {
    const k = pack(Math.floor(x / TILEBeyond), Math.floor(y / TILEBeyond)), u = x - k.X, v = y - k.Y; let d = 4000, level = 0, width = 0, lake = false, west = 0;
    for (const l of k.S) if (l.wet && Math.hypot(Math.max(l.a - u, 0, u - l.c), Math.max(l.b - v, 0, v - l.e)) - l.w / 2 < d) { nearest(l, u, v); const e = hit.d - hit.w / 2; if (e < d) { d = e; level = hit.L; width = hit.w; west = hit.west; } }
    for (const p of k.ponds) if (p.wet) { const e = pondDist(p, x, y); if (e < d) { d = e; level = p.level; width = p.r * 2; lake = true; west = x - p.x; } }
    const l = lakeDist(x, y); if (l < d) { d = l; level = 0; width = 1e6; lake = true; west = -1; }
    if (width === 0) level = floorLevel(x, y);
    return { d, level, width, lake, west };
  }
  const rough = (x, y) => 0.42 + 0.58 * smooth(-0.35, 0.45, fbm(x / 17000, y / 21000, sd + 61, 2));
  const buf = new Float64Array(400);
  /** how lumpy the small landforms are, in feet: carried on from the stretch of map edge you left by, settling to a country average far out */
  function rugged(x, y) { const M = rough(x, y), a = HIGH * (3 + 7 * M); if (!lump) return a; const d = edge(x, y); return lerp(clamp(ringSample(lump, ringAt(clamp(x, RX0, RX1), clamp(y, RY0, RY1)), 5000 + d), 1, 13), a, smooth(30000, 200000, d)); }
  // What the water nearby allows the ground to be: a bank never climbs steeper than 3 in 10 from the water, and never falls away from it faster
  // than 1 in 10. Cones, so they are continuous however many streams are near and however far apart their levels are.
  const bed = { lo: -1e9, hi: 1e9, dn: 1e9 };
  const cone = (L, d) => { const a = L + 0.6 + 0.02 * Math.min(d, 60) - 0.1 * Math.max(0, d - 60), b = L + 4 + 0.3 * d; if (a > bed.lo) bed.lo = a; if (b < bed.hi) bed.hi = b; if (d < bed.dn) bed.dn = d; };
  const hold = (h, w) => { const q = Math.max(bed.lo, Math.min(bed.hi, h)); return h + (q - h) * w; };
  /** valley shape before gullies and channels */
  function shape(x, y, k = pack(Math.floor(x / TILEBeyond), Math.floor(y / TILEBeyond))) {
    const u = x - k.X, v = y - k.Y, M = rough(x, y), K = 5, A = rugged(x, y); let c = 0, dn = 1e9, lo = 1e9; bed.lo = -1e9; bed.hi = 1e9; bed.dn = 1e9;
    const add = (h, d) => { buf[c++] = h; if (h < lo) lo = h; if (d < dn) dn = d; };
    const fp = 0.5 + 0.5 * noise(x / 2600, y / 2600, sd + 63);
    for (const l of k.S) {
      // skip a line that is neither the nearest nor low enough to count (its weight would be under e^-30)
      const a = Math.hypot(Math.max(l.a - u, 0, u - l.c), Math.max(l.b - v, 0, v - l.e)) - l.w / 2; if (a > dn) { const e = Math.max(0, a - (l.trunk ? 2.5 * l.w + 40 : 14 + 5 * l.w)); if (l.lo + HIGH * ((0.016 + 0.018 * M) * e + 22 * (e / 3200) ** 2) > lo + 151 && (!l.wet || l.hi - 0.1 * a < bed.lo)) continue; }
      around(l, u, v); const w = hit.w, d = Math.max(0, hit.d - w / 2), f = l.trunk ? (0.4 + 2.1 * fp) * w + 40 : 14 + w * 5 * fp, e = Math.max(0, d - f), D = l.trunk ? 420 : 620, bl = HIGH * (l.trunk ? 24 + 40 * M : (l.wet ? 14 : 8) + 26 * M);
      if (l.wet) cone(hit.L, d); add(hit.L + 1.6 * smooth(0, 25, d) + 0.012 * Math.min(d, f) + bl * (1 - Math.exp(-e * e / (D * D))) + HIGH * ((0.016 + 0.018 * M) * e + 22 * (e / 3200) ** 2), d);
    }
    for (const p of k.ponds) { const d = Math.max(0, pondDist(p, x, y)), e = Math.max(0, d - 60); if (p.wet) cone(p.level, d); add(p.level + 1.2 * smooth(0, 30, d) + 0.014 * Math.min(d, 60) + HIGH * (12 + 26 * M) * (1 - Math.exp(-e * e / 360000)) + HIGH * ((0.016 + 0.018 * M) * e + 22 * (e / 3200) ** 2), d); }
    const l = lakeDist(x, y); if (l < REACH * 2) { const d = Math.max(0, l), east = x > RX1 ? 1 : 0; cone(0, d * 4); add(0.03 * Math.min(d, 90) + HIGH * (east ? 16 + 34 * smooth(-0.3, 0.7, fbm(x / 1100 + 0.5 * noise(x / 900, y / 900, sd + 66), y / 900 + 0.5 * noise(x / 800, y / 800, sd + 67), sd + 65, 3)) : 52) * smooth(east ? 90 : 70, east ? 520 : 260, d) + HIGH * (0.014 * d + 22 * (d / 4200) ** 2), d); }
    let h; if (!c) h = floorLevel(x, y) + 50 * HIGH; else { let sum = 0; for (let q = 0; q < c; q++) { const e = (lo - buf[q]) / K; if (e > -30) sum += Math.exp(e); } h = lo - K * Math.log(sum); }
    const far = smooth(120, 1500, dn);
    h += far * M * HIGH * (24 * (0.6 - Math.abs(noise(x / 2100 + 0.4 * noise(x / 5000, y / 5000, sd + 71), y / 8200, sd + 72)) * 2) + 15 * fbm(x / 1250, y / 1250, sd + 73, 3)) + smooth(50, 760, dn) * A * (0.35 + 0.95 * smooth(-0.4, 0.5, noise(x / 2700, y / 3300, sd + 76))) * (1.3 * fbm(x / 560, y / 760, sd + 74, 2) + 0.9 * (1 - Math.exp(-((3.1 * fbm(x / 1050 + 0.25 * noise(x / 330, y / 330, sd + 78), y / 1300, sd + 75, 2)) ** 2))) - 0.45);
    return h;
  }
  /** The point of the map's edge that (x, y) continues. Beside a river crossing it slides along with the river, so the channel runs on in its own direction. */
  const back = [0, 0]; const slant = exits.filter(r => r.width >= 60 || Math.abs('we'.includes(r.side) ? r.dx : r.dy) > 0.5).map(r => { const v = 'we'.includes(r.side), s = clamp((v ? r.dy : r.dx) / Math.max(0.3, Math.abs(v ? r.dx : r.dy)), -2, 2); return { side: r.side, at: v ? r.y : r.x, s, R: 250 + 3 * r.width }; });
  function trace(x, y, d) {
    let qx = clamp(x, RX0, RX1), qy = clamp(y, RY0, RY1); const side = y >= RY1 && x > RX0 && x < RX1 ? 'n' : y <= RY0 && x > RX0 && x < RX1 ? 's' : x <= RX0 && y > RY0 && y < RY1 ? 'w' : x >= RX1 && y > RY0 && y < RY1 ? 'e' : ''; let o = 0;
    if (side) for (const r of slant) if (r.side === side) { const t = 'we'.includes(side) ? y : x, m = r.s * 700 * (1 - Math.exp(-d / 700)), w = smooth(r.R + Math.abs(m) * 2, r.R * 0.4, Math.abs(t - r.at - m)); o -= m * w; }
    if ('we'.includes(side) && side) qy = clamp(qy + o, RY0, RY1); else if (side) qx = clamp(qx + o, RX0, RX1); back[0] = qx; back[1] = qy; return back;
  }
  const mirrorH = (x, y) => { const d = edge(x, y), sx = x < RX0 ? RX0 - x : x > RX1 ? RX1 - x : 0, sy = y < RY0 ? RY0 - y : y > RY1 ? RY1 - y : 0, [qx, qy] = trace(x, y, d), a = world.height(qx, qy), m = world.height(qx + sx, qy + sy); return lerp(a + 7 * Math.tanh((a - m) / 7), m, smooth(0, 240, d)); };
  function macro(x, y, k) {
    const d = edge(x, y); if (d === 0) return world ? world.height(x, y) : hold(shape(x, y, k), 1);
    let h = shape(x, y, k); if (resid && d < 14000) h += ringSample(resid, ringAt(clamp(x, RX0, RX1), clamp(y, RY0, RY1)), 500 + 2.2 * d) * (1 - smooth(1500, 14000, d)) * smooth(0, 1500, bed.dn);
    if (world && d < 2400) h = lerp(mirrorH(x, y), h, smooth(0, 2400, d)); return hold(h, world ? smooth(0, 260, d) : 1);
  }

  /** nearest water, with the map's own water carried a little way out: a lake or creek that only touches the edge tapers off instead of stopping on it */
  function waterNear(x, y) {
    const w = waterAt(x, y); if (!world) return w; const e = edge(x, y); if (e > 1400) return w;
    const sx = x < RX0 ? RX0 - x : x > RX1 ? RX1 - x : 0, sy = y < RY0 ? RY0 - y : y > RY1 ? RY1 - y : 0, q = trace(x, y, e), m = world.water(q[0] + sx * 0.5, q[1] + sy * 0.5); if (m.d > 400 && w.d > 400) return w;
    const own = w.d <= m.d + 0.6 * e, t = smooth(0, 250, e), d = lerp(m.d, own ? w.d : m.d + 0.6 * e, t), level = m.d > 400 ? w.level : own ? lerp(m.level, w.level, t) : m.level;
    return { d, level, width: own ? w.width : Math.max(30, -2 * m.d), lake: own ? w.lake : !!m.lake, west: w.west };
  }

  // ---------------------------------------------------------------- smooth ground on a 64 ft grid, everything finer computed exactly
  const tiles = new Cache(900);
  function tile(i, j) {
    const k = key(i, j), c = tiles.get(k); if (c) return c; // filled in as it is asked for (NaN: not yet): the far woods and the far ground read a few points of every tile only
    return tiles.set(k, { i, j, H: new Float32Array((N + 3) ** 2).fill(NaN), D: new Float32Array((N / 2 + 1) ** 2).fill(NaN), pk: pack(i, j) });
  }
  const gridH = (t, o) => { const W = N + 3, a = o % W, b = (o - a) / W; t.H[o] = macro(t.i * TILEBeyond + (a - 1) * CELLBeyond, t.j * TILEBeyond + (b - 1) * CELLBeyond, t.pk); };
  const gridD = (t, o) => { let d = t.D[o]; if (d !== d) { const W = N / 2 + 1, a = o % W, b = (o - a) / W; t.D[o] = waterNear(t.i * TILEBeyond + a * 2 * CELLBeyond, t.j * TILEBeyond + b * 2 * CELLBeyond).d; d = t.D[o]; } return d; };
  const g = [0, 0, 0];
  const cub = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))), dcub = (a, b, c, d, t) => 0.5 * (c - a + t * (2 * (2 * a - 5 * b + 4 * c - d) + 3 * t * (3 * (b - c) + d - a)));
  function smoothGround(x, y) {      // -> g = [height, slope x, slope y]
    const i = Math.floor(x / TILEBeyond), j = Math.floor(y / TILEBeyond);
    // far land is asked for only every 256 ft or more: read those few grid points directly (same numbers) instead of filling whole tiles
    if (x % 256 === 0 && y % 256 === 0 && !tiles.get(key(i, j))) { const f = Math.fround, k = pack(i, j); g[0] = f(macro(x, y, k)); g[1] = 0.5 * (f(macro(x + CELLBeyond, y, k)) - f(macro(x - CELLBeyond, y, k))) / CELLBeyond; g[2] = 0.5 * (f(macro(x, y + CELLBeyond, k)) - f(macro(x, y - CELLBeyond, k))) / CELLBeyond; return null; }
    const t = tile(i, j), u = (x - i * TILEBeyond) / CELLBeyond, v = (y - j * TILEBeyond) / CELLBeyond, a = Math.min(N - 1, Math.floor(u)), b = Math.min(N - 1, Math.floor(v)), fu = u - a, fv = v - b, W = N + 3, H = t.H; const r = [], e = [];
    for (let q = 0; q < 4; q++) { const o = (b + q) * W + a; for (let p = o; p < o + 4; p++) if (H[p] !== H[p]) gridH(t, p); r.push(cub(H[o], H[o + 1], H[o + 2], H[o + 3], fu)); e.push(dcub(H[o], H[o + 1], H[o + 2], H[o + 3], fu)); }
    g[0] = cub(r[0], r[1], r[2], r[3], fv); g[1] = cub(e[0], e[1], e[2], e[3], fv) / CELLBeyond; g[2] = dcub(r[0], r[1], r[2], r[3], fv) / CELLBeyond; return t;
  }
  function coarseWater(t, x, y) { const n = N / 2, u = (x / TILEBeyond - Math.floor(x / TILEBeyond)) * n, v = (y / TILEBeyond - Math.floor(y / TILEBeyond)) * n, a = Math.min(n - 1, Math.floor(u)), b = Math.min(n - 1, Math.floor(v)), f = u - a, h = v - b, o = b * (n + 1) + a; return lerp(lerp(gridD(t, o), gridD(t, o + 1), f), lerp(gridD(t, o + n + 1), gridD(t, o + n + 2), f), h); }
  function height(x, y) {
    if (inside(x, y) && world) return world.height(x, y);
    const d = edge(x, y), t = smoothGround(x, y); let h = g[0]; const sx = g[1], sy = g[2];
    if (world && d < 260) h = lerp(macro(x, y), h, smooth(60, 260, d));
    let w = null; if (!t || coarseWater(t, x, y) < 420) w = waterNear(x, y);
    const e = w ? w.d : 999, fine = relief(x, y, sx, sy, w && e < 40 ? 0.85 : 0.35) * smooth(0, 90, e) * smooth(0, 500, d); h += fine;
    if (w && e < 200) {
      const L = w.level, big = Math.min(1, w.width / 120), bank = L + 0.25 + (1.6 + 2.2 * big) * smooth(0, 10 + 26 * big, e) + 0.08 * e;
      if (e < 0) { const dep = w.width > 5e5 ? Math.min(60, -e * 0.022) : Math.min(1.1 + 0.055 * Math.min(w.width, 190), -e * (w.lake ? 0.16 : 0.42)); h = L - 0.05 - dep; }
      else h = Math.max(lerp(L + 0.02, lerp(Math.min(h, bank), h, smooth(24, 190, e)), smooth(0, 12, e)), L + 0.02 + 0.03 * Math.min(e, 20) - 0.1 * Math.max(0, e - 60));
      const F = 90 + 310 * big; if (world && d < F) { const q = trace(x, y, d); h = lerp(world.height(q[0], q[1]), h, smooth(0, F, d)); }
    }
    return h;
  }
  function water(x, y) {
    if (inside(x, y) && world) return world.water(x, y);
    return waterNear(x, y);
  }
  function ground(x, y) {
    if (inside(x, y) && world) return world.ground(x, y);
    const w = water(x, y); smoothGround(x, y); const slope = Math.hypot(g[1], g[2]), hand = Math.max(0, g[0] - w.level) / HIGH, M = rough(x, y), n = fbm(x / 620, y / 620, sd + 81, 3), lakeSide = w.width > 5e5;
    const dune = lakeSide ? smooth(2600, 500, w.d) * (x > RX1 ? 1 : 0.25) : 0, beach = lakeSide ? smooth(130, 60, w.d) : 0;
    let sand = clamp(0.16 + 0.34 * smooth(0.1, 0.75, fbm(x / 5200, y / 5200, sd + 82, 2)) + 0.25 * smooth(0.09, 0.25, slope) * M, 0, 1); sand = Math.max(sand, dune * 0.9, beach);
    const hollow = smooth(0.15, 0.6, n) * smooth(0.05, 0.012, slope) * (1 - 0.6 * M);
    let wet = 0.34 + 0.05 * n + 0.3 * hollow + 0.5 * Math.exp(-hand / 5) * Math.exp(-Math.max(0, w.d) / 700) - 0.2 * smooth(0.05, 0.2, slope) - 0.1 * smooth(35, 90, hand) * M; wet = clamp(wet * (1 - 0.75 * sand * smooth(4, 14, hand)), 0.02, 0.92); if (beach) wet = lerp(wet, 0.12, beach); if (w.d < 0) wet = 1;
    const big = smooth(8, 90, w.width) * (w.width > 5e5 ? 0 : 1), east = w.west > 0 ? 1 : 0.28, ravine = smooth(0.1, 0.24, slope) * smooth(1300, 200, w.d);
    const M2 = smooth(0.72, 1, M), o = { wet, sand, shelter: clamp(Math.max(big * east * smooth(1500, 250, w.d), 0.75 * ravine), 0, 1), flow: clamp(smooth(420, 0, w.d) * 0.7, 0, 1), slope: Math.min(1, slope), roll: clamp(0.25 + 0.55 * M, 0, 1), deep: clamp(M2 * (0.35 + 0.65 * ravine), 0, 1) };
    // the map's own soil runs on past the edge: dampness, sand and shelter for a few hundred feet, open rolling hills and deep wooded hills (used by land.js) for miles
    const de = edge(x, y); if (world && de < 20000) { const q = world.ground(clamp(x, RX0, RX1), clamp(y, RY0, RY1)), t = smooth(0, 900, de), t2 = smooth(0, 20000, de); for (const f of ['wet', 'sand', 'shelter', 'flow']) o[f] = lerp(q[f], o[f], t); if (q.roll !== undefined) for (const f of ['roll', 'deep']) o[f] = lerp(q[f], o[f], t2); }
    return o;
  }
  function normal(x, y) { const e = 2, a = (height(x - e, y) - height(x + e, y)) / (2 * e), b = (height(x, y - e) - height(x, y + e)) / (2 * e), l = Math.hypot(a, b, 1); return [a / l, b / l, 1 / l]; }
  const streams = (x0, y0, x1, y1) => lines(x0 - 300, y0 - 300, x1 + 300, y1 + 300).filter(l => l.wet && l.pts.some((p, q) => q && Math.max(p[0], l.pts[q - 1][0]) >= x0 && Math.min(p[0], l.pts[q - 1][0]) <= x1 && Math.max(p[1], l.pts[q - 1][1]) >= y0 && Math.min(p[1], l.pts[q - 1][1]) <= y1)).map(l => ({ pts: l.pts, order: l.order, name: l.name }));
  const lakes = (x0, y0, x1, y1) => lines(x0 - 800, y0 - 800, x1 + 800, y1 + 800).filter(l => l.pond && l.pond.wet && l.pond.x > x0 - 600 && l.pond.x < x1 + 600 && l.pond.y > y0 - 600 && l.pond.y < y1 + 600).map(l => l.pond);

  // ---------------------------------------------------------------- learn the map's edge: first how high the country is, then exactly
  if (world) {
    const raw = new Float64Array(RN); for (let i = 0; i < RN; i++) { const p = ringPos(i * RS); raw[i] = world.height(p[0], p[1]); }
    low = pyramid(raw.map((v, i) => { const p = ringPos(i * RS), l = lakeDist(p[0], p[1]); return l < 300 ? 0 : v - 52 * HIGH - region(p[0], p[1]); }));
    lump = pyramid(raw.map((v, i) => { const p = ringPos(i * RS); if (lakeDist(p[0], p[1]) < 300) return 4; let a = 0, b = 0; for (const q of [-4, -2, 0, 2, 4]) { const w = raw[(i + q + RN) % RN]; a += w; b += w * w; } return Math.sqrt(Math.max(0, b / 5 - a * a / 25)) * 1.5; }));
    const forget = () => { for (const c of [nodes, links, flows, curves, packs, tiles]) c.m.clear(); fam.clear(); };
    const left = () => pyramid(raw.map((v, i) => { const p = ringPos(i * RS); return lakeDist(p[0], p[1]) < 0 ? 0 : clamp(v - shape(p[0], p[1]), -90, 90); }));
    forget(); makeJoins(); const l = left(); lift = l; forget(); makeJoins(); resid = left(); forget(); makeJoins();
  } else makeJoins();
  hookUp();
  return { RECT, edge, height, water, ground, normal, streams, lakes, lakeDist, shoreN, shoreE, debug: { node, link, flow, region, floorLevel, rough, shape, trunksNear, joins, extra, feed, big, family } };
}

/* ============ Endless roads, laid out ======================================================================================= */
// Endless 1920s highways and the old survey-grid side roads. Pure function of place: any query order gives the same answer.
//  highway  = polyline of tangents with rounded bends, parametric in its outward coordinate u (feet past the map edge)
//  side road = one finite edge between two jittered survey-grid nodes
// Both end up as "strips": arrays of stations ~20 ft apart, shared by physics, terrain and mesh so they agree exactly.

const RECT0 = [-60000, -60000, 28000, 56000];
const P = 2600, ST = 20, BN = 64, BL = ST * BN;            // bend spacing, station step, block of stations
const GS = 40, GN = BL / GS, ENV = 3600, GRADE = 0.062;     // ground sample step, envelope window, design grade
const MILE = 1056, CELL = 5 * MILE;
const TILE = 256, PAD = 100;
const DIMS = { slab: { half: 9, sh: 5, ditch: 2.3, crown: 0.12, rank: 3 }, gravel: { half: 7, sh: 2, ditch: 1.4, crown: 0.2, rank: 2 }, dirt: { half: 4.5, sh: 1.5, ditch: 0.55, crown: 0.06, rank: 1 } };

let LRUBeyondRoads = class LRU {
  constructor(cap) { this.cap = cap; this.m = new Map(); }
  get(k) { return this.m.get(k); }
  set(k, v) { if (this.m.size >= this.cap) { let n = this.cap >> 3; for (const q of this.m.keys()) { this.m.delete(q); if (--n <= 0) break; } } this.m.set(k, v); return v; }
};

// Finds water along a path. at(q) -> [x,y] with q in stations (ST ft). Lattice-aligned, so the answer never depends on the asker.
function scanWater(B, at, n) {
  const d = new Float64Array(n + 1).fill(1e9), out = []; let cur = null;
  for (let j = 0; j <= n;) { const p = at(j), w = B.water(p[0], p[1]); d[j] = w ? w.d : 4000; j += Math.max(1, Math.min(5, Math.floor((d[j] * 0.6 - 24) / ST))); }
  for (let j = 0; j < n; j++) {
    if (d[j] > 32 && d[j + 1] > 32) { cur = null; continue; }
    for (let e = 0; e < 8; e++) {
      const q = j + e / 8, p = at(q), w = B.water(p[0], p[1]);
      if (!w || w.d >= 10) { cur = null; continue; }
      if (!cur) out.push(cur = { n0: q, n1: q, w0: NaN, w1: NaN, level: w.level, width: w.width, lake: !!w.lake });
      cur.n1 = q + 0.125; cur.level = Math.max(cur.level, w.level);
      if (w.d < 0) { if (!(cur.w0 <= q)) { cur.w0 = q; cur.width = w.width; cur.lake = !!w.lake; } cur.w1 = q + 0.125; cur.width = Math.max(cur.width, w.width); }
    }
  }
  return out;
}
// list of raw wet intervals (in feet of s) -> structures; pieces closer than 70 ft belong to one bridge
function structures(raw, seedKey) {
  const o = [];
  for (const r of raw) {
    const l = o[o.length - 1];
    if (l && (r.n0 - l.n1 < 1 || r.n0 - l.n1 < 70)) {
      l.n1 = r.n1; l.level = Math.max(l.level, r.level); l.width = Math.max(l.width, r.width); l.lake = l.lake || r.lake;
      if (r.w0 === r.w0) { if (!(l.w0 === l.w0)) l.w0 = r.w0; l.w1 = r.w1; }
    } else o.push({ ...r });
  }
  for (const b of o) {
    b.wet = b.w0 === b.w0; const len = b.wet ? b.w1 - b.w0 : 0;
    b.type = !b.wet ? 'none' : (!b.lake && b.width < 14 && len < 40) ? 'culvert' : (len > 120 && hash(Math.floor((b.w0 + b.w1) / 128), 77, seedKey) < 0.6) ? 'truss' : 'concrete';
    b.clr = b.type === 'culvert' || b.type === 'none' ? 8.6 : 11;
  }
  return o;
}
const finishStructure = (b, z) => { b.ext = b.type === 'culvert' ? 0 : 8 + clamp(1.2 * (z - b.level - 7), 0, 34); b.s0 = b.w0 - b.ext; b.s1 = b.w1 + b.ext; };

function createRoads({ B, roadsOut = [], seed = 1, era = 1926, zone = null }) {
  const RECT = B.RECT || RECT0;
  const inRect = (x, y, m = 0) => x > RECT[0] - m && x < RECT[2] + m && y > RECT[1] - m && y < RECT[3] + m;

  // ------------------------------------------------------------------ highways
  const hws = roadsOut.map((r, id) => {
    const ds = [Math.abs(r.x - RECT[0]), Math.abs(r.x - RECT[2]), Math.abs(r.y - RECT[1]), Math.abs(r.y - RECT[3])], e = ds.indexOf(Math.min(...ds));
    const ax = e < 2, sg = e === 0 || e === 2 ? -1 : 1, out = Math.max(0.2, (ax ? r.dx : r.dy) * sg), m0 = (ax ? r.dy : r.dx) / out;
    let kind = r.kind || 'slab'; if (kind === 'slab' && era < 1914) kind = 'gravel';
    return { id, name: r.name, src: r, edge: e, ax, sg, a0: ax ? r.x : r.y, l0: ax ? r.y : r.x, m0, mi: clamp(m0, -0.85, 0.85), amp: 0.024, kind, dim: { ...DIMS[kind], half: (r.width || DIMS[kind].half * 2) / 2 }, seed: (seed * 131 + id * 7919) | 0, V: new LRUBeyondRoads(600), G: new LRUBeyondRoads(400), W: new LRUBeyondRoads(400), Z: new LRUBeyondRoads(240), S: new LRUBeyondRoads(240) };
  });
  for (let e = 0; e < 4; e++) {                              // roads leaving by the same edge must fan out, and wander less where they fan slowly
    const g = hws.filter(h => h.edge === e).sort((a, b) => a.l0 - b.l0);
    for (let i = 1; i < g.length; i++) g[i].mi = Math.max(g[i].mi, g[i - 1].mi + 0.06);
    for (let i = 1; i < g.length; i++) { const k = 0.024 * clamp((g[i].mi - g[i - 1].mi) / 0.28, 0.12, 1); g[i].amp = Math.min(g[i].amp, k); g[i - 1].amp = Math.min(g[i - 1].amp, k); }
  }
  const T = 9000;
  const trend = (h, u) => {
    let v = h.l0 + h.mi * u + (h.m0 - h.mi) * T * (1 - Math.exp(-u / T));
    for (let o = 0, L = 21000; o < 9; o++, L *= 3.1) v += h.amp * L * noise(u / L + 0.37 * o, 5.3 * o, h.seed) * smooth(0, L, u);
    const sh = h.edge === 3 ? B.shoreN : h.edge === 1 ? B.shoreE : null;      // stay on the land side of Lake Michigan, however far
    if (sh) { const c = sh(h.a0 + u) - 2000 - 500 * noise(u / 15000, 9.1, h.seed), k = 1500, q = Math.max(0, k - Math.abs(c - v)) / k; const w = smooth(0, 12000, u); v = lerp(v, Math.min(v, c) - q * q * k * 0.25, w); }
    return v;
  };
  const uk = (h, k) => k <= 0 ? k * P : (k + 0.5 * (hash(k, 3, h.seed) - 0.5)) * P;
  const world = (h, u, l) => h.ax ? [h.a0 + h.sg * u, l] : [l, h.a0 + h.sg * u];
  const wd = (h, u, l) => { const w = h.ax ? B.water(h.a0 + h.sg * u, l) : B.water(l, h.a0 + h.sg * u); return w ? w.d : 4000; };
  function vert(h, k) {
    if (k <= 1) return h.l0 + h.m0 * uk(h, k);
    const c = h.V.get(k); if (c !== undefined) return c;
    const u = uk(h, k); let best = 1e9, v = 0;
    if (!(k & 1)) {                                         // free vertex: near the trend, off the water
      const b = trend(h, u) + 260 * (hash(k, 5, h.seed) * 2 - 1);
      for (let i = 0; i < 46; i++) {
        const m = (i + 1) >> 1, off = (i & 1 ? 1 : -1) * (m < 7 ? m * 260 : 1560 + (m - 6) * (m - 6) * 110), c0 = Math.abs(off) / 700;
        if (c0 > best) break;
        const d = wd(h, u, b + off), c = c0 + 5 * smooth(600, 40, d) + (d < 0 ? 40 + Math.min(40, -d / 50) : 0) + (inRect(...world(h, u, b + off), 300) ? 200 : 0);
        if (c < best) { best = c; v = b + off; }
      }
    } else {                                                // routed vertex: try a few bends between its fixed neighbours, count feet in or beside water
      const ua = uk(h, k - 1), ub = uk(h, k + 1), a = vert(h, k - 1), b = vert(h, k + 1), mid = a + (b - a) * (u - ua) / (ub - ua);
      const pref = hash(k, 9, h.seed) < 0.38 ? 0 : (hash(k, 10, h.seed) * 2 - 1) * 520;
      for (const off of [pref, 0, -200, 200, -420, 420, -700, 700, -1000, 1000]) {
        const l = mid + off, bend = Math.abs((b - l) / (ub - u) - (l - a) / (u - ua)); let c = Math.abs(off - pref) / 420 + 4 * smooth(0.55, 1.1, bend) + 3 * smooth(500, 40, wd(h, u, l));
        if (c >= best) continue;
        for (let s = 0; s < 2 && c < best; s++) { const n = 14, u0 = s ? u : ua, l0 = s ? l : a, u1 = s ? ub : u, l1 = s ? b : l; for (let i = 1; i < n; i++) { const d = wd(h, lerp(u0, u1, i / n), lerp(l0, l1, i / n)); if (d < 260) c += d < 0 ? 0.9 + Math.min(3, -d / 60) : 0.5 * (1 - d / 260); } }
        if (c < best) { best = c; v = l; }
      }
    }
    return h.V.set(k, v);
  }
  // bend k: slope change dl spread over width w with curvature 1.5(1-4t^2), i.e. eased in and out like a surveyed curve
  function bend(h, k) {
    const key = k + 0.5, c = h.V.get(key); if (c) return c;
    const u = uk(h, k), a = uk(h, k - 1), b = uk(h, k + 1), l = vert(h, k), m1 = (l - vert(h, k - 1)) / (u - a), m2 = (vert(h, k + 1) - l) / (b - u);
    return h.V.set(key, { u, l, m1, m2, dl: m2 - m1, w: clamp(Math.abs(m2 - m1) * 1.5 * (1000 + 1500 * hash(k, 11, h.seed)), 160, Math.min(u - a, b - u)) });
  }
  function lat(h, u, out) {                                 // out[0] = lateral position, out[1] = slope
    if (u <= 0) { out[0] = h.l0 + h.m0 * u; out[1] = h.m0; return out; }
    let k = Math.round(u / P); const x = uk(h, k); if (k > 0 && u < x && x - u > u - uk(h, k - 1)) k--; else if (u > x && u - x > uk(h, k + 1) - u) k++;
    if (k <= 0) { out[0] = h.l0 + h.m0 * u; out[1] = h.m0; return out; }
    const b = bend(h, k), d = u - b.u, m = d < 0 ? b.m1 : b.m2, t = d / b.w;
    out[0] = b.l + m * d; out[1] = m;
    if (t > -0.5 && t < 0.5) { out[0] += b.dl * b.w * (0.75 * t * t - 0.5 * t * t * t * t - Math.abs(t) / 2 + 0.09375); out[1] += b.dl * (1.5 * t - 2 * t * t * t - (t < 0 ? -0.5 : 0.5)); }
    return out;
  }
  const L2 = [0, 0];
  const hp = (h, u) => world(h, u, lat(h, u, L2)[0]);
  const groundBlk = (h, k) => { let g = h.G.get(k); if (g) return g; g = new Float64Array(GN); for (let i = 0; i < GN; i++) { const p = hp(h, k * BL + i * GS); g[i] = B.height(p[0], p[1]); } return h.G.set(k, g); };
  const waterBlk = (h, k) => { let g = h.W.get(k); if (g) return g; const u0 = k * BL; g = scanWater(B, q => hp(h, u0 + q * ST), BN); for (const w of g) for (const f of ['n0', 'n1', 'w0', 'w1']) w[f] = u0 + w[f] * ST; return h.W.set(k, g); };
  function hwStructs(h, k) { const r = []; for (let j = k - 3; j <= k + 3; j++) for (const w of waterBlk(h, j)) r.push(w); return structures(r, h.seed); }
  // finished level on the GS lattice of block k
  function zBlk(h, k) {
    const c = h.Z.get(k); if (c) return c;
    const ks = 6, kf = 3, ke = ENV / GS, m = ks + kf + ke, blk = Math.ceil(m / GN), n = GN + 2 * m, g = new Float64Array(n);
    for (let b = -blk; b <= blk; b++) { const G = groundBlk(h, k + b); for (let i = 0; i < GN; i++) { const q = b * GN + i + m; if (q >= 0 && q < n) g[q] = G[i]; } }
    const wf = (r, i) => 1 + Math.cos(Math.PI * i / (r + 1)), sm = new Float64Array(n);
    let t = 0; for (let i = -ks; i <= ks; i++) t += wf(ks, i);
    for (let q = ks; q < n - ks; q++) { let s = 0; for (let i = -ks; i <= ks; i++) s += wf(ks, i) * g[q + i]; sm[q] = s / t; }
    const st = hwStructs(h, k), mid = new Float64Array(GN + 2 * kf), z = new Float64Array(GN), dg = GRADE * GS;
    for (let q = 0; q < mid.length; q++) {
      const c = q + m - kf; let hi = -1e9, lo = 1e9;
      for (let i = -ke; i <= ke; i++) { const v = sm[c + i], a = Math.abs(i) * dg; if (v - a > hi) hi = v - a; if (v + a < lo) lo = v + a; }
      let v = (hi + lo) / 2; const u = k * BL + (q - kf) * GS;
      for (const b of st) { const d = Math.max(0, b.n0 - 165 - u, u - b.n1 - 165), r = b.level + b.clr - 0.052 * d; if (r > v) v = r; }
      mid[q] = v;
    }
    t = 0; for (let i = -kf; i <= kf; i++) t += wf(kf, i);
    for (let q = 0; q < GN; q++) { let s = 0; for (let i = -kf; i <= kf; i++) s += wf(kf, i) * mid[q + kf + i]; z[q] = s / t; }
    return h.Z.set(k, z);
  }
  const zLat = (h, q) => { const k = Math.floor(q / GN); return zBlk(h, k)[q - k * GN]; };
  function hwZ(h, u) {                                      // Catmull-Rom over the lattice
    const q = Math.floor(u / GS), t = u / GS - q, a = zLat(h, q - 1), b = zLat(h, q), c = zLat(h, q + 1), d = zLat(h, q + 2);
    let z = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    if (h.src.z !== undefined && u < 700) z += (h.src.z - zLat(h, 0)) * smooth(700, 0, u);
    return z;
  }
  const mkStrip = (o, n) => Object.assign(o, { n, X: new Float64Array(n + 1), Y: new Float64Array(n + 1), Z: new Float64Array(n + 1), S: new Float64Array(n + 1), BR: new Uint8Array(n + 1), x0: 1e12, y0: 1e12, x1: -1e12, y1: -1e12, br: [], hits: [] });
  const bbox = s => { for (let i = 0; i <= s.n; i++) { const x = s.X[i], y = s.Y[i]; if (x < s.x0) s.x0 = x; if (x > s.x1) s.x1 = x; if (y < s.y0) s.y0 = y; if (y > s.y1) s.y1 = y; } return s; };
  const markBr = (s) => { for (const b of s.br) if (b.type !== 'culvert') for (let i = 0; i <= s.n; i++) if (s.S[i] >= b.s0 && s.S[i] <= b.s1) s.BR[i] = 1; };
  function hwStrip(h, k) {                                  // block k of highway h; k=-1 is a 60 ft lead-in that fades inside the map
    const c = h.S.get(k); if (c) return c;
    const n = k < 0 ? 3 : BN, u0 = k < 0 ? -60 : k * BL, s = mkStrip({ road: h.name, gid: 'h' + h.id, hw: h, k, kind: h.kind, dim: h.dim, lead: k < 0 }, n);
    for (let i = 0; i <= n; i++) { const u = u0 + i * ST, p = hp(h, u); s.X[i] = p[0]; s.Y[i] = p[1]; s.S[i] = u; s.Z[i] = hwZ(h, u); }
    if (k >= 0) for (const b of hwStructs(h, k)) if (b.wet) { finishStructure(b, hwZ(h, (b.w0 + b.w1) / 2)); if (b.s1 > u0 - 80 && b.s0 < u0 + BL + 80) { b.id = h.name + '@' + b.w0; b.at = u => hwAt(h, u); b.kind = h.kind; b.dim = h.dim; s.br.push(b); } }
    s.nb = i => { const a = hp(h, u0 + i * ST - ST), b = hp(h, u0 + i * ST + ST); return [b[0] - a[0], b[1] - a[1]]; };   // chord across a block end, so normals agree on both sides
    markBr(s); return h.S.set(k, bbox(s));
  }
  function hwAt(h, u) { const k = Math.max(0, Math.floor(u / BL)), s = hwStrip(h, k), q = clamp(u / ST - k * BN, 0, BN), i = Math.min(BN - 1, Math.floor(q)), t = q - i, x = s.X[i + 1] - s.X[i], y = s.Y[i + 1] - s.Y[i], l = Math.hypot(x, y); return [s.X[i] + x * t, s.Y[i] + y * t, lerp(s.Z[i], s.Z[i + 1], t), x / l, y / l]; }
  // distance (approx, signed) from highway, for planning side roads
  const LT = [0, 0];
  const hwSide = (h, x, y) => { const u = ((h.ax ? x : y) - h.a0) * h.sg; if (u < -400) return NaN; lat(h, u, LT); return ((h.ax ? y : x) - LT[0]) / Math.sqrt(1 + LT[1] * LT[1]); };
  function hwFoot(h, x, y) { let u = ((h.ax ? x : y) - h.a0) * h.sg; for (let i = 0; i < 3; i++) { lat(h, u, LT); u += (((h.ax ? y : x) - LT[0]) * LT[1]) / (1 + LT[1] * LT[1]); } return u; }

  // ------------------------------------------------------------------ survey-grid side roads
  const gs = (seed * 977 + 13) | 0, nodes = new LRUBeyondRoads(4000), plans = new LRUBeyondRoads(2500), edges = new LRUBeyondRoads(500);
  const gl = (i, a) => (5 * i + Math.floor(hash(i, a, gs) * 3) - 1) * MILE;
  const nkey = (i, j) => (i + 33554432) * 67108864 + j + 33554432;
  function node(i, j) {
    const k = nkey(i, j), c = nodes.get(k); if (c) return c;
    const bx = gl(i, 1), by = gl(j, 2), n = { i, j, x: bx + 230 * noise(bx / 17000, by / 17000, gs + 1), y: by + 230 * noise(bx / 17000, by / 17000, gs + 2), ok: true, hw: null, z: NaN };
    const wet = (x, y) => { const w = B.water(x, y); return w ? w.d : 4000; };
    if (wet(n.x, n.y) < 260) { let b = -1e9, X = n.x, Y = n.y; for (let r = 1; r <= 3; r++) for (let q = 0; q < 8; q++) { const x = n.x + r * 350 * Math.cos(q * Math.PI / 4), y = n.y + r * 350 * Math.sin(q * Math.PI / 4), v = Math.min(wet(x, y), 320) - r * 60; if (v > b) { b = v; X = x; Y = y; } } n.x = X; n.y = Y; n.ok = wet(X, Y) > 180; }
    for (const h of hws) { const d = hwSide(h, n.x, n.y); if (Math.abs(d) < 480) { const u = hwFoot(h, n.x, n.y); if (u < 500) { n.ok = false; break; } const p = hp(h, u); n.x = p[0]; n.y = p[1]; n.hw = h; n.u = u; if (wet(p[0], p[1]) < 240) n.ok = false; break; } }
    if (inRect(n.x, n.y, 500) || (zone && !zone(n.x, n.y))) n.ok = false;
    return nodes.set(k, n);
  }
  const nodeZ = n => { if (n.z === n.z) return n.z; if (n.hw) return n.z = hwAt(n.hw, n.u)[2]; let s = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) s += B.height(n.x + a * 70, n.y + b * 70); return n.z = s / 9 + 0.6; };
  const raw = (dir, i, j) => hash(i * 2 + dir, j, gs + 5) < 0.76;
  const ends = (i, j, dir, i2, j2) => (raw(0, i, j) && !(dir === 0 && i2 === i && j2 === j)) || (raw(0, i - 1, j) && !(dir === 0 && i2 === i - 1 && j2 === j)) || (raw(1, i, j) && !(dir === 1 && i2 === i && j2 === j)) || (raw(1, i, j - 1) && !(dir === 1 && i2 === i && j2 === j - 1));
  const lineKind = (dir, i, j) => { const l = dir ? i : j, r = Math.floor((dir ? j : i) / 5); return hash(l, r * 2 + dir, gs + 6) < 0.42 ? 'gravel' : 'dirt'; };
  function plan(dir, i, j) {                                // horizontal course, or null when the segment was never built
    const key = nkey(i * 2 + dir, j), c = plans.get(key); if (c !== undefined) return c;
    return plans.set(key, makePlan(dir, i, j));
  }
  function makePlan(dir, i, j) {
    if (!raw(dir, i, j)) return null;
    const di = dir ? 0 : 1, a = node(i, j), b = node(i + di, j + 1 - di); if (!a.ok || !b.ok) return null;
    if ((!ends(i, j, dir, i, j) || !ends(i + di, j + 1 - di, dir, i, j)) && hash(i * 2 + dir, j, gs + 7) > 0.25) return null;
    const p0 = node(i - di, j - 1 + di), p3 = node(i + 2 * di, j + 2 * (1 - di)), cx = b.x - a.x, cy = b.y - a.y, len = Math.hypot(cx, cy);
    const tan = (p, q, end) => { let x = q.x - p.x, y = q.y - p.y, l = Math.hypot(x, y); x /= l; y /= l; if (end) { x = cx / len * 0.8 + x * 0.2; y = cy / len * 0.8 + y * 0.2; l = Math.hypot(x, y); x /= l; y /= l; } return [x * len, y * len]; };
    const ta = tan(p0, b, a.hw), tb = tan(a, p3, b.hw), nx = -cy / len, ny = cx / len, sd = (gs + i * 31 + j * 1009 + dir * 7) | 0, n = Math.max(8, Math.round(len / ST));
    const X = new Float64Array(n + 1), Y = new Float64Array(n + 1), S = new Float64Array(n + 1);
    const lay = (amp, at, wid) => {
      for (let q = 0; q <= n; q++) {
        const t = q / n, t2 = t * t, t3 = t2 * t, win = smooth(0, 0.16, t) * smooth(1, 0.84, t); let o = win * (20 * noise(t * len / 640, 1.5, sd) + 4 * noise(t * len / 190, 2.5, sd));
        if (amp) o += amp * smooth(at - wid * 1.0, at - wid * 0.12, t) * smooth(at + wid * 1.0, at + wid * 0.12, t);
        X[q] = (2 * t3 - 3 * t2 + 1) * a.x + (t3 - 2 * t2 + t) * ta[0] + (3 * t2 - 2 * t3) * b.x + (t3 - t2) * tb[0] + o * nx;
        Y[q] = (2 * t3 - 3 * t2 + 1) * a.y + (t3 - 2 * t2 + t) * ta[1] + (3 * t2 - 2 * t3) * b.y + (t3 - t2) * tb[1] + o * ny;
      }
    };
    const at = q => { const k = Math.min(n - 1, Math.floor(q)), t = q - k; return [lerp(X[k], X[k + 1], t), lerp(Y[k], Y[k + 1], t)]; };
    const bad = w => { let c = 0; for (const r of w) { const l = r.w0 === r.w0 ? (r.w1 - r.w0) * ST : 0; c += 0.3 * (r.n1 - r.n0) + (r.lake && l ? 50 + l : l > 190 || l > 60 + 1.9 * r.width ? 50 + l / 10 : l / 40); } return c; };
    lay(0); let wat = scanWater(B, at, n);
    if (bad(wat) > 20) {                                    // go round the pond (or find a squarer place to cross)
      const w = wat.reduce((m, r) => (r.n1 - r.n0 > m.n1 - m.n0 ? r : m)), c = clamp((w.n0 + w.n1) / 2 / n, 0.2, 0.8), room = Math.min(c, 1 - c) * 0.95; let best = bad(wat), pick = 0;
      for (const o of [160, -160, 320, -320, 520, -520, 760, -760]) { if (Math.abs(o) > room * len * 0.42) continue; lay(o, c, room); const v = bad(scanWater(B, at, n)) + Math.abs(o) / 100; if (v < best) { best = v; pick = o; } }
      lay(pick, c, room); wat = scanWater(B, at, n); if (bad(wat) > 20) return null;
    }
    S[0] = 0; for (let q = 1; q <= n; q++) S[q] = S[q - 1] + Math.hypot(X[q] - X[q - 1], Y[q] - Y[q - 1]);
    for (let q = 0; q <= n; q += 2) if (inRect(X[q], Y[q], 260)) return null;
    // meeting the highways: cross them fairly square or not at all
    const fix = [];
    for (const h of hws) {
      const m = hwSide(h, X[n >> 1], Y[n >> 1]); if (m !== m || Math.abs(m) > len + 1500) continue;
      const hit = []; let pr = NaN; const dd = new Float64Array(n + 1);
      for (let q = 0; q <= n; q++) { const d = dd[q] = hwSide(h, X[q], Y[q]); if (q && (d > 0) !== (pr > 0) && d === d && pr === pr && !(q === 1 && a.hw === h) && !(q === n && b.hw === h)) hit.push(q - 1 + pr / (pr - d)); pr = d; }
      if (a.hw === h) hit.unshift(0); if (b.hw === h) hit.push(n);
      for (const q of hit) { const k = Math.min(n - 1, Math.floor(q)), u = hwFoot(h, ...at(q)); lat(h, u, LT); const tl = Math.hypot(1, LT[1]), hx = (h.ax ? h.sg : LT[1]) / tl, hy = (h.ax ? LT[1] : h.sg) / tl, ex = X[k + 1] - X[k], ey = Y[k + 1] - Y[k], sn = Math.abs(hx * ey - hy * ex) / Math.hypot(ex, ey); if (sn < 0.6 || u < 200) return null; fix.push({ q, h, u, sn }); }
      for (let q = 0; q <= n; q++) if (Math.abs(dd[q]) < 150 && !hit.some(e => Math.abs(e - q) * ST < 300)) return null;
    }
    fix.sort((p, q) => p.q - q.q);
    for (let q = 1; q < fix.length; q++) if ((fix[q].q - fix[q - 1].q) * ST < 500) return null;
    const near = (q) => wat.some(w => w.n0 - 18 < q && w.n1 + 18 > q);
    if (near(0) || near(n) || fix.some(f => near(f.q))) return null;
    if (wat.some(w => w.width > 110) && hash(i, j, gs + 8) < 0.4) return null;      // most big rivers had few bridges
    let x0 = 1e12, y0 = 1e12, x1 = -1e12, y1 = -1e12; for (let q = 0; q <= n; q++) { x0 = Math.min(x0, X[q]); x1 = Math.max(x1, X[q]); y0 = Math.min(y0, Y[q]); y1 = Math.max(y1, Y[q]); }
    return { dir, i, j, a, b, n, X, Y, S, wat, fix, sd, x0, y0, x1, y1, len: S[n], kind: lineKind(dir, i, j) };
  }
  function edgeStrip(p) {
    const id = 'g' + p.dir + ':' + p.i + ':' + p.j, c = edges.get(id); if (c) return c;
    const n = p.n, dim = DIMS[p.kind], s = mkStrip({ road: id, gid: id, kind: p.kind, dim, plan: p }, n), S = p.S, L = S[n];
    s.X = p.X; s.Y = p.Y; s.S = S;
    const toS = q => { const k = Math.min(n - 1, Math.floor(q)); return lerp(S[k], S[k + 1], q - k); };
    const g = new Float64Array(n + 1), z = s.Z, tmp = new Float64Array(n + 1), G = 0.07; for (let q = 0; q <= n; q++) g[q] = B.height(s.X[q], s.Y[q]);
    const blur = (src, dst, r) => { for (let q = 0; q <= n; q++) { const m = Math.min(r, q, n - q); let a = 0, t = 0; for (let k = -m; k <= m; k++) { const w = 1 + Math.cos(Math.PI * k / (m + 1)); a += w * src[q + k]; t += w; } dst[q] = a / t; } };
    blur(g, tmp, 6);
    const hi = Float64Array.from(tmp), lo = Float64Array.from(tmp);
    for (let q = 1; q <= n; q++) { const d = G * (S[q] - S[q - 1]); hi[q] = Math.max(hi[q], hi[q - 1] - d); lo[q] = Math.min(lo[q], lo[q - 1] + d); }
    for (let q = n - 1; q >= 0; q--) { const d = G * (S[q + 1] - S[q]); hi[q] = Math.max(hi[q], hi[q + 1] - d); lo[q] = Math.min(lo[q], lo[q + 1] + d); }
    for (let q = 0; q <= n; q++) z[q] = (hi[q] + lo[q]) / 2;
    const st = structures(p.wat.map(w => ({ ...w, n0: toS(w.n0), n1: toS(w.n1), w0: w.w0 === w.w0 ? toS(w.w0) : NaN, w1: w.w1 === w.w1 ? toS(w.w1) : NaN })), p.sd);
    // pins: end nodes and highway crossings
    const pins = []; if (!p.fix.length || p.fix[0].q > 0) pins.push({ s: 0, z: nodeZ(p.a) }); for (const f of p.fix) { const e = hwAt(f.h, f.u); pins.push({ s: toS(f.q), z: e[2], hw: f.h, u: f.u, sn: f.sn }); } if (!p.fix.length || p.fix[p.fix.length - 1].q < n) pins.push({ s: L, z: nodeZ(p.b) });
    const zi = v => { let k = 0; while (k < n - 1 && S[k + 1] < v) k++; return lerp(z[k], z[k + 1], (v - S[k]) / (S[k + 1] - S[k])); };
    for (const q of pins) { q.d = q.z - zi(q.s); q.L = Math.max(160, Math.abs(q.d) * 40); }
    for (let q = 0; q <= n; q++) { let k = 0; while (k < pins.length - 2 && pins[k + 1].s < S[q]) k++; const a = pins[k], b = pins[k + 1], w = b.s - a.s; tmp[q] = z[q] + a.d * smooth(Math.min(w, a.L), 14, S[q] - a.s) + b.d * smooth(Math.min(w, b.L), 14, b.s - S[q]); }
    for (let q = 0; q <= n; q++) for (const b of st) { const d = Math.max(0, b.n0 - 70 - S[q], S[q] - b.n1 - 70), r = b.level + b.clr - 0.06 * d; if (r > tmp[q]) tmp[q] = r; }
    blur(tmp, z, 3);
    for (const q of pins) { const e = q.z - zi(q.s); for (let k = 0; k <= n; k++) { const d = Math.abs(S[k] - q.s); if (d < 160) z[k] += e * smooth(160, 14, d); } }
    for (const q of pins) if (q.hw) for (let k = 0; k <= n; k++) if (Math.abs(S[k] - q.s) < 120) { const f = hwSide(q.hw, s.X[k], s.Y[k]), w = smooth(q.hw.dim.half + 34, q.hw.dim.half + 12, Math.abs(f)); if (w) z[k] = lerp(z[k], hwAt(q.hw, hwFoot(q.hw, s.X[k], s.Y[k]))[2] - 0.1, w); }
    for (const q of pins) s.hits.push({ s: q.s, r: q.hw ? (q.hw.dim.half - 0.5) / q.sn : 0, f: q.hw ? 13 : 5, hw: !!q.hw });
    s.at = v => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m] <= v) lo = m; else hi = m - 1; } const t = clamp((v - S[lo]) / (S[lo + 1] - S[lo]), -1, 2), x = s.X[lo + 1] - s.X[lo], y = s.Y[lo + 1] - s.Y[lo], l = Math.hypot(x, y); return [s.X[lo] + x * t, s.Y[lo] + y * t, lerp(z[lo], z[lo + 1], t), x / l, y / l]; };
    for (const b of st) if (b.wet) { finishStructure(b, s.at((b.w0 + b.w1) / 2)[2]); b.s0 = Math.max(4, b.s0); b.s1 = Math.min(L - 4, b.s1); b.id = id + '@' + b.w0; b.at = s.at; b.kind = p.kind; b.dim = dim; s.br.push(b); }
    markBr(s); return edges.set(id, bbox(s));
  }
  function plansIn(x0, y0, x1, y1) {
    const o = [], M = 1600, i0 = Math.floor((x0 - M) / CELL) - 1, i1 = Math.floor((x1 + M) / CELL) + 1, j0 = Math.floor((y0 - M) / CELL) - 1, j1 = Math.floor((y1 + M) / CELL) + 1;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let d = 0; d < 2; d++) {
      const ax = gl(i, 1), ay = gl(j, 2), bx = d ? ax : gl(i + 1, 1), by = d ? gl(j + 1, 2) : ay;    // cheap reject before planning
      if (ax - M > x1 || bx + M < x0 || ay - M > y1 || by + M < y0) continue;
      const p = plan(d, i, j); if (p && p.x0 <= x1 && p.x1 >= x0 && p.y0 <= y1 && p.y1 >= y0) o.push(p);
    }
    return o;
  }
  function stripsIn(x0, y0, x1, y1, lead) {
    const o = plansIn(x0, y0, x1, y1).map(edgeStrip);
    for (const h of hws) {
      const a = ((h.ax ? x0 : y0) - h.a0) * h.sg, b = ((h.ax ? x1 : y1) - h.a0) * h.sg, u0 = Math.min(a, b), u1 = Math.max(a, b), l0 = h.ax ? y0 : x0, l1 = h.ax ? y1 : x1; if (u1 < -60) continue;
      if (lead && u0 < 0) { const s = hwStrip(h, -1); if (s.x0 <= x1 && s.x1 >= x0 && s.y0 <= y1 && s.y1 >= y0) o.push(s); }
      for (let k = Math.max(0, Math.floor(u0 / BL)); k <= Math.floor(u1 / BL); k++) {
        const m = lat(h, (k + 0.5) * BL, L2)[0]; if (m < l0 - 2600 || m > l1 + 2600) continue;
        let near = false; for (let q = 0; q <= 8 && !near; q++) { const v = lat(h, (k + q / 8) * BL, L2)[0]; near = v > l0 - 260 && v < l1 + 260; } if (!near) continue;
        const s = hwStrip(h, k); if (s.x0 <= x1 && s.x1 >= x0 && s.y0 <= y1 && s.y1 >= y0) o.push(s);
      }
    }
    return o;
  }

  // ------------------------------------------------------------------ point queries through a tile cache
  const tiles = new LRUBeyondRoads(12000); let lt = NaN, lv = null;
  function tile(ix, iy) {
    const key = (ix + 33554432) * 67108864 + iy + 33554432; if (key === lt) return lv;
    let t = tiles.get(key); if (t === undefined) t = tiles.set(key, build(ix, iy)); lt = key; return lv = t;
  }
  function build(ix, iy) {
    const x0 = ix * TILE - PAD, y0 = iy * TILE - PAD, x1 = x0 + TILE + 2 * PAD, y1 = y0 + TILE + 2 * PAD, g = new Map();
    if (x0 > RECT[0] + 200 && x1 < RECT[2] - 200 && y0 > RECT[1] + 200 && y1 < RECT[3] - 200) return null;
    for (const s of stripsIn(x0, y0, x1, y1, true)) for (let i = 0; i < s.n; i++) {
      const X = s.X, Y = s.Y; if (Math.max(X[i], X[i + 1]) < x0 || Math.min(X[i], X[i + 1]) > x1 || Math.max(Y[i], Y[i + 1]) < y0 || Math.min(Y[i], Y[i + 1]) > y1) continue;
      let e = g.get(s.gid); if (!e) g.set(s.gid, e = { gid: s.gid, rank: s.dim.rank, st: [], ix: [], r: { d: 1e9, z: 0, s: 0, strip: null, i: 0, t: 0 } }); e.st.push(s); e.ix.push(i);
    }
    return g.size ? [...g.values()].sort((a, b) => a.rank - b.rank || (a.gid < b.gid ? -1 : 1)) : null;
  }
  function closest(e, x, y) {
    const r = e.r; let bd = 1e18, bi = 0, bt = 0;
    for (let q = 0; q < e.ix.length; q++) { const s = e.st[q], i = e.ix[q], ax = s.X[i], ay = s.Y[i], bx = s.X[i + 1] - ax, by = s.Y[i + 1] - ay, px = x - ax, py = y - ay; let t = (px * bx + py * by) / (bx * bx + by * by); t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = px - bx * t, dy = py - by * t, d = dx * dx + dy * dy; if (d < bd) { bd = d; bi = q; bt = t; } }
    const s = e.st[bi], i = e.ix[bi]; r.strip = s; r.i = i; r.t = bt; r.d = Math.sqrt(bd); r.s = s.S[i] + (s.S[i + 1] - s.S[i]) * bt; r.z = s.Z[i] + (s.Z[i + 1] - s.Z[i]) * bt; r.fl = flare(s, r.s); r.b = null; r.q = 0;
    for (const b of s.br) if (b.type !== 'culvert' ? r.s > b.s0 && r.s < b.s1 : Math.abs(r.s - (b.w0 + b.w1) / 2) < 40) { r.b = b; r.q = Math.min(r.s - b.s0, b.s1 - r.s); }
    return r;
  }
  function solve(g, x, y) {                                 // nearest point on every road here; side roads take the highway's level where they meet it
    for (let i = g.length - 1; i >= 0; i--) { const r = closest(g[i], x, y); if (g[i].rank < 3) for (let j = g.length - 1; j > i; j--) if (g[j].rank === 3 && g[j].r.d < 48) { const m = g[j].r; r.z = lerp(r.z, m.z - 0.1, smooth(m.strip.dim.half + 34, m.strip.dim.half + 12, m.d)); } }
  }
  function height(x, y) {
    const H = B.height(x, y), g = tile(Math.floor(x / TILE), Math.floor(y / TILE)); if (!g) return H;
    solve(g, x, y); let h = H, core = 0;
    for (let k = 0; k < g.length; k++) {
      const r = g[k].r; if (r.d > PAD) continue;
      const { half, sh, ditch, crown } = r.strip.dim, d = Math.max(0, r.d - r.fl), e = half + sh, z = r.z;
      const bed = r.strip.kind === 'slab' ? -0.9 : -0.12 /* the ground is the road */; let t = d < half + sh * 0.4 ? bed : d < e ? lerp(bed, -0.55, (d - half - sh * 0.4) / (sh * 0.6)) : -0.55 - (ditch - 0.55 * Math.min(1, ditch)) * smooth(e, e + 4 + ditch * 1.6, d);
      if (r.strip.kind === 'dirt') t = Math.max(t, -0.75);
      const d1 = e + 5 + ditch * 1.8, d2 = Math.min(PAD - 4, d1 + clamp(16 + 2.4 * Math.abs(z - H), 18, 66)); let w = smooth(d2, d1, d); if (r.strip.lead) w *= smooth(-60, 0, r.s);
      const b = r.b; let cap = 1e9, cw = 0;
      if (b) {
        if (b.type === 'culvert') w *= 1 - smooth(b.width / 2 + 13, b.width / 2 + 3, Math.abs(r.s - (b.w0 + b.w1) / 2)) * smooth(e + 1.5, e + 6, d);
        else { const a = smooth(0, 5, r.q); t -= 4 * a; w *= smooth(b.ext * 0.95, 0, r.q); cap = z - 1 - 4.5 * a; cw = smooth(e + 26, e + 4, d); }
      }
      const c = smooth(e + 4, half + sh * 0.5, d) * (b && b.type !== 'culvert' ? smooth(6, 0, r.q) : 1);
      h += (z + t - h) * w * (1 - core * (1 - c)); if (cw && h > cap) h += (cap - h) * cw;
      if (c > core) core = c;
    }
    return h;
  }
  const flare = (s, v) => { let f = 0; for (const k of s.hits) { const q = 1 - (Math.abs(v - k.s) - k.r) / (k.hw ? 30 : 22); if (q > 0) f = Math.max(f, k.f * Math.min(1, q) * Math.min(1, q)); } return f; };
  function pick(g, x, y) {                                  // the road you are on, highway first; else the nearest
    solve(g, x, y); let b = null; for (let k = g.length - 1; k >= 0; k--) { const r = g[k].r, D = r.strip.dim; if (r.d < D.half + r.fl) return r; if (!b || r.d < b.d) b = r; } return b;
  }
  function level(x, y, gid) {                               // mesh helper: this road's own level at a point, already eased to the highway it meets
    const g = tile(Math.floor(x / TILE), Math.floor(y / TILE)); if (!g) return null; solve(g, x, y); let o = null, m = 1e9; for (const e of g) { if (e.gid === gid) o = e.r; if (e.rank === 3) m = Math.min(m, e.r.d - e.r.strip.dim.half); } return o && { z: o.z, over: m };
  }
  const surfZ = r => { const D = r.strip.dim, d = Math.max(0, r.d - r.fl); return r.z - (d < D.half ? D.crown * (d / D.half) ** 2 : D.crown + (0.5 - D.crown) * Math.min(1, (d - D.half) / D.sh)); };
  function near(x, y, r = PAD) {
    let b = null, bd = 1e9; const ix = Math.floor(x / TILE), iy = Math.floor(y / TILE), n = r <= PAD ? 0 : Math.ceil((r - PAD) / TILE) + 0;
    for (let q = 0; q <= n; q++) {
      if (q && bd < (q - 1) * TILE + PAD) break;
      for (let a = -q; a <= q; a++) for (let c = -q; c <= q; c += (Math.abs(a) === q || !q) ? 1 : 2 * q) { const g = tile(ix + a, iy + c); if (!g) continue; const k = pick(g, x, y); if (k.d < bd) { bd = k.d; const s = k.strip, i = k.i, X = s.X[i + 1] - s.X[i], Y = s.Y[i + 1] - s.Y[i], l = Math.hypot(X, Y); b = { d: k.d, z: k.d < s.dim.half + k.fl ? surfZ(k) : k.z, s: k.s, road: s.road, tx: X / l, ty: Y / l, half: s.dim.half, kind: s.kind, bridge: !!(k.b && k.b.type !== 'culvert') }; if (!q) break; } }
    }
    return b && b.d <= r ? b : null;
  }
  function surface(x, y) {
    const g = tile(Math.floor(x / TILE), Math.floor(y / TILE));
    if (g) { const r = pick(g, x, y), D = r.strip.dim, d = r.d - r.fl, br = r.b && r.b.type !== 'culvert'; if (!r.strip.lead && d < D.half + (br ? 1.5 : D.sh)) return { z: br && d > D.half ? r.z - D.crown : surfZ(r), on: br ? 'bridge' : d < D.half ? r.strip.kind : r.strip.kind === 'slab' ? 'gravel' : r.strip.kind }; }
    const w = B.water(x, y), z = height(x, y); return w && w.d < 0 && w.level > z ? { z: w.level, on: 'water' } : { z, on: 'land' };
  }
  function clear(x, y) {
    const g = tile(Math.floor(x / TILE), Math.floor(y / TILE)); if (!g) return 1; let c = 1; solve(g, x, y);
    for (const e of g) { const r = e.r, D = r.strip.dim, d = r.d - r.fl; if (r.strip.kind === 'dirt' && r.d < 1 && !r.fl) { c = Math.min(c, 0.12); continue; } const q = d - D.half - D.sh * 0.8, w = D.rank === 3 ? 26 : 11; c = Math.min(c, q <= 0 ? 0 : 0.55 * smooth(0, 3.5, q) + 0.45 * smooth(3, w, q)); }
    return c;
  }
  // ------------------------------------------------------------------ for meshes. A segment belongs to the box holding its midpoint, so neighbouring boxes never overlap or leave gaps.
  const owns = (x, y, x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1;
  function runs(x0, y0, x1, y1) {
    const o = []; for (const s of stripsIn(x0, y0, x1, y1, false)) { let c = null; for (let i = 0; i < s.n; i++) { if (owns((s.X[i] + s.X[i + 1]) / 2, (s.Y[i] + s.Y[i + 1]) / 2, x0, y0, x1, y1)) { if (!c) o.push(c = { strip: s, i0: i, i1: i + 1 }); else c.i1 = i + 1; } else c = null; } }
    return o;
  }
  const lines = (x0, y0, x1, y1) => runs(x0, y0, x1, y1).map(r => { const s = r.strip, pts = []; for (let i = r.i0; i <= r.i1; i++) pts.push([s.X[i], s.Y[i], s.Z[i], s.BR[i]]); return { road: s.road, kind: s.kind, half: s.dim.half, pts }; });
  function bridges(x0, y0, x1, y1) { const m = new Map(); for (const s of stripsIn(x0 - 60, y0 - 60, x1 + 60, y1 + 60, false)) for (const b of s.br) { if (m.has(b.id)) continue; const p = b.at((b.w0 + b.w1) / 2); if (owns(p[0], p[1], x0, y0, x1, y1)) m.set(b.id, b); } return [...m.values()]; }
  function junctions(x0, y0, x1, y1) {                      // side-road nodes (not on a highway) with the arms that meet there
    const m = new Map(); for (const p of plansIn(x0, y0, x1, y1)) for (const e of [p.a, p.b]) { if (e.hw || !owns(e.x, e.y, x0, y0, x1, y1) || m.has(e)) continue; const arms = []; for (const [d, i, j] of [[0, e.i, e.j], [0, e.i - 1, e.j], [1, e.i, e.j], [1, e.i, e.j - 1]]) { const q = plan(d, i, j); if (!q) continue; const s = edgeStrip(q), k = q.a === e ? [0, 1] : [q.n, q.n - 1], x = s.X[k[1]] - s.X[k[0]], y = s.Y[k[1]] - s.Y[k[0]], l = Math.hypot(x, y); arms.push({ x: x / l, y: y / l, half: s.dim.half, kind: s.kind }); } m.set(e, { x: e.x, y: e.y, z: nodeZ(e), arms }); }
    return [...m.values()];
  }
  const crossings = (x0, y0, x1, y1) => { const o = []; for (const p of plansIn(x0, y0, x1, y1)) for (const f of p.fix) { const e = hwAt(f.h, f.u); if (owns(e[0], e[1], x0, y0, x1, y1)) o.push({ x: e[0], y: e[1], z: e[2], u: f.u, hw: f.h.name, road: 'g' + p.dir + ':' + p.i + ':' + p.j, kind: p.kind }); } return o; };
  const flush = () => { for (const h of hws) for (const c of [h.V, h.G, h.W, h.Z, h.S]) c.m.clear(); for (const c of [nodes, plans, edges, tiles]) c.m.clear(); lt = NaN; lv = null; };
  return { near, height, surface, clear, lines, runs, level, ground: B.height, bridges, junctions, crossings, flare, flush, highways: hws.map(h => ({ name: h.name, at: u => hwAt(h, u), course: u => { const r = lat(h, u, [0, 0]), p = world(h, u, r[0]); return { x: p[0], y: p[1], slope: r[1] }; } })), stats: () => ({ tiles: tiles.m.size, edges: edges.m.size, plans: plans.m.size }) };
}

/* ============ Endless roads, drawn ========================================================================================== */
// Draws what roads.js lays out: one strip mesh per chunk and material (slab+shoulders, gravel, dirt), junction aprons, bridges.
// Vertices are chunk-local; shader noise uses coordinates wrapped at 4096 ft (all lattices divide 4096), so it works at any distance.

const WRAP = 4096, wrap = v => v - Math.floor(v / WRAP) * WRAP;
const NOISE = /* glsl */`
uint rh(uvec2 p){ uint h=p.x*0x27d4eb2du^p.y*0x165667b1u; h=(h^(h>>15))*0x85ebca6bu; h=(h^(h>>13))*0xc2b2ae35u; return h^(h>>16); }
float rh1(float a,float b){ return float(rh(uvec2(ivec2(int(a),int(b))))>>8)/16777216.; }
float pn(vec2 w,float cell){ vec2 p=w/cell; float per=${WRAP}./cell; vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,per),b=mod(i+1.,per);
 float k=cell*37.; float v=mix(mix(rh1(a.x,a.y+k*4096.),rh1(b.x,a.y+k*4096.),f.x),mix(rh1(a.x,b.y+k*4096.),rh1(b.x,b.y+k*4096.),f.x),f.y);
 float px=max(length(dFdx(w)),length(dFdy(w)))/cell; return mix(v,.5,smoothstep(.35,1.1,px)); }
vec3 pebble(vec2 w,float cell){ vec2 p=w/cell; float per=4096./cell; vec2 i=floor(p),f=p-i; float a=9.,b=9.,id=0.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 o=vec2(x,y),q=mod(i+o,per); uint h=rh(uvec2(ivec2(q))+uvec2(77u,991u)); vec2 r=o+vec2(float(h&1023u),float((h>>10)&1023u))/1023.*.86+.07-f; float d=dot(r,r); if(d<a){b=a;a=d;id=float(h>>20)/4095.;}else if(d<b)b=d; }
 return vec3(sqrt(a),sqrt(b)-sqrt(a),id); }
float ln(float x,float w){ float p=max(fwidth(x),1e-4); return clamp((w*.5+p*.5-abs(x))/p,0.,1.)*min(1.,w/p); }
float gs(float x,float w){ return exp(-x*x/(w*w)); }
`;
const BUMP = /* glsl */`{ vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1)*faceDirection; float k=1.-smoothstep(.02,.35,length(fwidth(vW))*.7);
 vec3 gr=sign(dt)*(dFdx(rbH)*r1+dFdy(rbH)*r2); normal=normalize(abs(dt)*normal-gr*k); }`;
const STONES = /* glsl */`
 float g0=pn(vW,32.),g1=pn(vW,4.),g2=pn(vW,1.),g3=pn(vW,.25),g4=pn(vW+7.3,.125); float fine=1.-smoothstep(.03,.12,max(length(dFdx(vW)),length(dFdy(vW))));
 vec3 grav=mix(vec3(.225,.180,.125),vec3(.315,.265,.195),.35*g2+.3*g3+.35*g1); float pebH=0.;
 if(fine>0.){ vec3 a=pebble(vW,.125),b=pebble(vW+3.1,.0625); float ka=step(.4,a.z)*smoothstep(.62,.46,a.x+(1.-a.z)*.35)*smoothstep(.02,.12,a.y),kb=step(.25,b.z)*smoothstep(.66,.46,b.x)*smoothstep(.02,.14,b.y);
  vec3 gv=mix(vec3(.17,.13,.088),vec3(.25,.20,.14),g3); gv=mix(gv,mix(vec3(.21,.18,.14),vec3(.34,.30,.24),fract(b.z*7.3)),kb*.8); gv=mix(gv,mix(vec3(.20,.18,.155),vec3(.33,.295,.24),fract(a.z*9.1))*(1.1-.35*a.x),ka); gv*=mix(1.,.72+.5*smoothstep(.55,.2,a.x),ka); grav=mix(grav,gv,fine); pebH=ka*(.7-a.x)*.02*fine; }
 grav*=.86+.28*g0;
 vec3 turf=mix(vec3(.085,.095,.034),vec3(.225,.195,.088),.2+.5*g1*g0+.2*g2+.2*g3); turf*=.72+.3*g4+.25*g3;`;
const SLAB = /* glsl */`
 float s=vR.x,t=vR.y,at=abs(t),H=vR.z,sd=t<0.?1.:2.; ${STONES}
 float br=step(1.5,vR.w); float e1=pn(vec2(s,sd*40.),2.),e2=pn(vec2(s,sd*90.),16.),e3=pn(vec2(s,sd*20.),.5);
 float edge=H-.06-(.32*e1+.12*e3+1.0*smoothstep(.58,.95,e2)*(.4+e1))*(1.-br); float pe=max(fwidth(at),.02); float conc=mix(smoothstep(edge+pe,edge-pe,at),1.,br);
 float id=floor(s/32.),q=s-id*32.; id=mod(id,128.); float h1=rh1(id,7.),h2=rh1(id,19.),h3=rh1(id,31.),half2=t<0.?rh1(id,53.):rh1(id,54.);
 vec3 c=vec3(.300,.276,.232)*(.78+.13*h1+.05*half2+.16*(g0-.5)+.16*(g1-.5)+.10*(g2-.5)); c*=.93+.16*g3*g4+.03*g2;
 c=mix(c,c*vec3(.86,.83,.78),smoothstep(.5,.85,pn(vW,8.))*.6);
 float worn=gs(at-2.1,.85)+gs(at-6.7,.9); c=mix(c,c*1.13+.008,worn*.6);
 float oil=gs(at-4.45,1.05)*(.35+.65*pn(vec2(s,sd*70.),32.))*(.55+.6*g1); oil+=gs(at-4.45,.5)*smoothstep(.6,.85,pn(vec2(s,t+sd*50.),2.))*.5; c=mix(c,vec3(.070,.063,.055),clamp(oil*.85,0.,.78));
 float wj=(pn(vec2(t+60.,id*8.),1.)-.5)*.10; float jq=q>16.?q-32.:q; float tar=ln(jq+wj,.13+.12*g2); c*=1.-.13*gs(jq,.7)*(.2+g1); 
 float spall=smoothstep(.66,.8,pn(vW,.5))*gs(jq,.32); c=mix(c,vec3(.20,.18,.15),spall*.7);
 float mid=ln(t+(pn(vec2(s,300.),4.)-.5)*.12,.07)*.8;
 if(h2>.42){ float x=q-(9.+14.*h3)-(pn(vec2(t+40.,id*16.),4.)-.5)*3.4-(pn(vec2(t+40.,id*16.+5.),1.)-.5)*.8; tar=max(tar,ln(x,.05+.15*g2)*step(h2>.7?-20.:0.,h1>.5?t:-t)); }
 if(h1>.70){ float x=t-(h3-.5)*9.-(pn(vec2(s,500.),8.)-.5)*4.-(pn(vec2(s,520.),1.)-.5)*.6; tar=max(tar,ln(x,.04+.16*g2)*smoothstep(0.,2.,q)*smoothstep(32.,28.,q)); }
 if(half2>.8){ float x=(at-H+3.6)*.8-(h3>.5?q:32.-q)*.7+(g2-.5)*.7; tar=max(tar,ln(x+.8,.12)*step(at-H+3.6,99.)*step(H-4.5,at)); }
 float hr=pn(vec2(s,t*1.+800.),2.)*.55+pn(vec2(s,t+840.),.5)*.45; float hair=ln((t-(h2-.5)*13.)+(hr-.5)*2.6,.022)*step(.35,h3)*smoothstep(.35,.6,pn(vec2(s,900.),16.)); c*=1.-hair*.55;
 c=mix(c,vec3(.032,.030,.029),clamp(tar,0.,1.)*.88); c=mix(c,vec3(.10,.09,.075),mid);
 float dust=smoothstep(2.6,0.,edge-at)*(.25+.6*g1); c=mix(c,grav*1.02,dust*.5);
 vec3 sh=grav; float out1=at-H; sh=mix(sh,turf,smoothstep(.45,.75,.55*g1+.45*g2+(out1-2.8)*.16)); sh*=1.-.35*gs(at-edge-.12,.22);
 c=mix(sh,c,conc); float al=mix(smoothstep(0.,.7,5.0-out1-1.7*g1-1.3*g2-1.*g3),1.,max(conc,br));
 al*=smoothstep(.45,1.3,2.*H/max(fwidth(vR.y),1e-4));   // thinner than a pixel: fade instead of breaking into dashes
 float rgh=mix(.98,.86-.12*worn+.0*oil-.25*clamp(tar,0.,1.),conc); float rbH=mix(pebH+g2*.03,g4*.006+g3*.006-.015*spall,conc);`;
const TRACK = dirt => /* glsl */`
 float s=vR.x,t=vR.y,at=abs(t),H=vR.z,pl=clamp(vR.w,0.,1.),br=step(1.5,vR.w); ${STONES}
 float wob=(pn(vec2(s,600.),32.)-.5)*1.1+(pn(vec2(s,640.),8.)-.5)*.35; float tt=t-wob*(1.-pl); float at2=abs(tt);
 float tr=${dirt ? 'gs(at2-2.45,.80+.35*(g1-.5))' : 'gs(at2-2.7,1.15)+.6*gs(at2-5.6,.7)*g0'}; tr=mix(tr,.55,pl);
 ${dirt ? `vec3 soil=mix(vec3(.050,.038,.026),vec3(.150,.117,.080),.30*g0+.35*g1+.35*g2); soil=mix(soil,grav*.55,.08+.35*smoothstep(.55,.8,pn(vW,8.))); soil*=.86+.22*g3;
 soil=mix(soil,soil*1.18+.012,tr*.8); soil=mix(soil,soil*.62,smoothstep(.70,.86,pn(vec2(s,t*3.+700.),8.))*tr*(1.-pl));
 float gr=(1.-smoothstep(.10,.62,tr+.42*(g2-.5)+.34*(g3-.5)))*(1.-pl*.95); gr*=smoothstep(.12,.42,.55*g0+.45*g1+.18); vec3 c=mix(soil,turf,gr*.94);`
  : `vec3 c=grav; c=mix(c,vec3(.36,.31,.235)*(.85+.25*g3),tr*.6); float ridge=gs(at2,.9)+gs(at2-4.4,.55); c=mix(c,c*(.78+.5*g4),ridge*.7); float gr=smoothstep(.62,.86,g1*.5+g2*.25+.35*gs(at2,.8)*g0+.12*smoothstep(H-1.5,H+1.,at))*(1.-pl); c=mix(c,turf,gr*.8);`}
 float ed=H+${dirt ? '1.5' : '2.2'}-at; float fan=step(1.1,vR.w)*(1.-br); float al=mix(smoothstep(0.,mix(.6,4.5,fan),ed+.3-(${dirt ? '1.5' : '1.7'}*g1+1.1*g2+.6*g3)),1.,br); c=mix(c,turf,smoothstep(1.8,.2,ed+(g2-.5)*1.6)*.75*(1.-br));
 al*=smoothstep(.45,1.3,2.*H/max(fwidth(vR.y),1e-4));   // thinner than a pixel: fade instead of breaking into dashes
 float rgh=.97; float rbH=pebH*(1.-gr)*.8+(g2*.05+g3*.03)*(1.-.6*clamp(tr,0.,1.))-.16*clamp(tr,0.,1.)*${dirt ? '1.' : '.4'}+gr*g3*.03;`;

const DIRT = { from: { value: 0 }, /* and over how many feet it gives way */ over: 190 };   // feet: nearer than this the ground cover draws the dirt roads itself, ruts and all
const mats = new WeakMap();
function materials(THREE) {
  let m = mats.get(THREE); if (m) return m;
  const inject = (mat, key, attr, vs, body) => { mat.customProgramCacheKey = () => 'ecroad-' + key; mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + attr).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vs);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + attr.replace(/attribute[^;]*;/g, '') + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n' + body + '\ndiffuseColor.rgb=max(c,vec3(.004)); diffuseColor.a*=al; if(diffuseColor.a<.01) discard;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;').replace('#include <normal_fragment_maps>', BUMP);
  }; return mat; };
  const A = 'attribute vec4 aR; attribute vec2 aW; varying vec4 vR; varying vec2 vW;', V = 'vR=aR; vW=aW;';
  const road = (key, body, off) => inject(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off * 2 }), key, A, V, body);
  const dirtNear = m => { const f = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { f(s, r); s.uniforms.uDirtFrom = DIRT.from; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uDirtFrom;\nvoid main() { if (length(vViewPosition) < uDirtFrom + ' + DIRT.over.toFixed(1) + ' * fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))))) discard;'); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += min(1.5, .0025 * distance((modelMatrix * vec4(position, 1.)).xyz, cameraPosition));'); }; return m; };
  const S = 'attribute vec4 aP; varying vec4 vP; varying vec2 vW;', SV = 'vP=aP; vW=aP.xz+aP.y*.73+vec2(512.);';
  // aP = along, across, height above water, tone (0 concrete, 1 steel, 2 white wood) + depth-below-top/100
  const concrete = /* glsl */`float al=1.; float g0=pn(vW,16.),g1=pn(vW,4.),g2=pn(vW,1.),g3=pn(vW,.25),g4=pn(vW,.125); vec2 cs=vec2(vP.x+vP.y*1.7+600.,300.);
 vec3 c=vec3(.325,.300,.252)*(.80+.2*g0+.16*g1+.1*g2)*(.93+.14*g3); float bd=abs(fract(vP.z*1.45)-.5); c*=1.-.10*smoothstep(.44,.5,bd)*(1.-smoothstep(.1,.5,fwidth(vP.z*1.45)));
 float str=pn(vec2(cs.x,cs.y+vP.z*.12),.5)*.6+pn(vec2(cs.x,cs.y+20.+vP.z*.05),2.)*.6; c=mix(c,vec3(.13,.12,.10),smoothstep(.55,1.05,str)*.75); c=mix(c,vec3(.42,.40,.35),smoothstep(.80,1.,pn(vec2(cs.x+90.,cs.y+vP.z*.1),1.))*.35);
 c=mix(c,vec3(.075,.075,.055),smoothstep(3.2,.2,vP.z+(g1-.5)*2.)*.72); c=mix(c,vec3(.14,.15,.075),smoothstep(5.,1.,vP.z)*smoothstep(.5,.8,g1)*.5); c=mix(c,vec3(.17,.15,.125),smoothstep(.66,.95,g2*.4+g1*.35+g3*.25)*.5);
 float rgh=.93; float rbH=g3*.02+g4*.012;`;
  const steel = /* glsl */`float al=1.; float g0=pn(vW,8.),g1=pn(vW,2.),g2=pn(vW,.5),g3=pn(vW,.125); vec3 c=vec3(.082,.094,.084)*(.8+.4*g1); float ru=smoothstep(.50,.80,.45*g1+.35*g2+.2*g0+.10*g3); c=mix(c,mix(vec3(.115,.058,.032),vec3(.19,.098,.050),g3),ru*.85); c=mix(c,vec3(.17,.16,.135),smoothstep(.6,.9,g0)*.25); float rgh=mix(.55,.95,ru); float rbH=ru*g3*.01;`;
  const wood = /* glsl */`float al=1.; float g1=pn(vW,2.),g2=pn(vW,.5),g3=pn(vW,.125); vec3 c=vec3(.47,.455,.405)*(.82+.2*g1); c=mix(c,vec3(.25,.22,.18),smoothstep(.55,.85,g2*.35+g3*.35+pn(vec2(vP.x*.5+700.,vP.z*4.+30.),.25)*.3)*.75); c=mix(c,vec3(.18,.15,.1),smoothstep(1.,.1,vP.w)*.7); float rgh=.9; float rbH=g3*.01;`;
  const solid = (key, body, o) => inject(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, ...o }), key, S, SV, body);
  m = { slab: road('slab', SLAB, -4), gravel: dirtNear(road('gravel', TRACK(true), -2)), dirt: dirtNear(road('dirt', TRACK(true), -2)), concrete: solid('conc', concrete), steel: solid('steel', steel, { metalness: 0.25 }), wood: solid('wood', wood), tuft: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }) };
  m.tuft.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize(vNormal);'); };   // blades are lit like the ground from both sides
  mats.set(THREE, m); return m;
}

// ---------------------------------------------------------------- solids
class Solid {                                                // flat-shaded triangles; world doubles in, chunk-local floats out
  constructor(ox, oy, wl) { this.ox = ox; this.oy = oy; this.wl = wl; this.p = []; this.n = []; this.a = []; this.w = 0; }
  tri(A, B, C) {
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z); if (l < 1e-9) return; x /= l; y /= l; z /= l;
    for (const q of [A, B, C]) { this.p.push(q[0] - this.ox, q[2], -(q[1] - this.oy)); this.n.push(x, z, -y); this.a.push(q[3] || 0, q[4] || 0, q[2] - this.wl, this.w); }
  }
  quad(A, B, C, D) { this.tri(A, B, C); this.tri(A, C, D); }
  // rings of equal length -> skin, optional caps (convex-ish fan)
  loft(rings, caps = true) {
    for (let i = 0; i + 1 < rings.length; i++) { const a = rings[i], b = rings[i + 1], n = a.length; for (let k = 0; k < n; k++) { const l = (k + 1) % n; this.quad(a[k], b[k], b[l], a[l]); } }
    if (caps) { const a = rings[0], b = rings[rings.length - 1]; for (let k = 1; k + 1 < a.length; k++) { this.tri(a[0], a[k], a[k + 1]); this.tri(b[0], b[k + 1], b[k]); } }
  }
}
const cb = (w0, w1, h0, h1, c) => [[w0 + c, h0], [w1 - c, h0], [w1, h0 + c], [w1, h1 - c], [w1 - c, h1], [w0 + c, h1], [w0, h1 - c], [w0, h0 + c]];   // chamfered rectangle, counter-clockwise in (across, up)
function frame(at) { return (s, l, h, z) => { const p = at(s); return [p[0] - p[4] * l, p[1] + p[3] * l, (z === undefined ? p[2] : z) + h, s % 512, l]; }; }
const sweep = (G, F, prof, ss, caps) => G.loft(ss.map(s => (typeof prof === 'function' ? prof(s) : prof).map(q => F(s, q[0], q[1]))), caps);
const steps = (a, b, d) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / d)), o = []; for (let i = 0; i <= n; i++) o.push(lerp(a, b, i / n)); return o; };
// straight steel member A->B; prof = polygon in (side, up)
function member(G, A, B, up, profs) {
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = Math.hypot(...d); if (L < 0.01) return; const t = d.map(v => v / L);
  let s = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const l = Math.hypot(...s); s = s.map(v => v / l); const u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
  for (const pr of profs) { const R = (P, k) => pr.map(q => [P[0] + s[0] * q[0] + u[0] * q[1], P[1] + s[1] * q[0] + u[1] * q[1], P[2] + s[2] * q[0] + u[2] * q[1], k + q[1], q[0] * 3]); G.loft([R(A, 0), R(B, L)]); }
}
const rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const TH = 0.075;
const angle = (x, y, a, b) => { const sx = Math.sign(a), sy = Math.sign(b); return [rect(Math.min(x, x + a), Math.max(x, x + a), Math.min(y, y + sy * TH), Math.max(y, y + sy * TH)), rect(Math.min(x, x + sx * TH), Math.max(x, x + sx * TH), Math.min(y, y + b), Math.max(y, y + b))]; };
const ibeam = (w, h) => [rect(-w / 2, w / 2, 0, 0.09), rect(-w / 2, w / 2, h - 0.09, h), rect(-0.04, 0.04, 0.09, h - 0.09)];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function rivet(G, c, n, r) { const e = [n[1], -n[0], 0], o = add(c, n, r * 0.75), q = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; q.push([c[0] + e[0] * r * Math.cos(a), c[1] + e[1] * r * Math.cos(a), c[2] + r * Math.sin(a), 0, 0]); } for (let i = 0; i < 6; i++) G.tri(q[i], q[(i + 1) % 6], o); }

function substructure(C, F, b, R, sup, D, depth) {            // abutments with wing walls, and piers at the inner supports
  const W = D + 2.35, gr = (s, l) => { const p = F(s, l, 0); return R.height(p[0], p[1]); };
  for (const e of [0, 1]) {
    const s = e ? b.s1 : b.s0, k = e ? 1 : -1, top = F(s, 0, 0)[2], fl = Math.min(gr(s - k * 6, 0), gr(s - k * 6, W), gr(s - k * 6, -W), top - depth - 3) - 4;
    const box = (s0, s1, l0, l1, z0, z1, c = 0.12) => C.loft([z0, z1 - c, z1].map((z, i) => { const m = i === 2 ? c : 0; return [[s0 + m, l0 + m], [s1 - m, l0 + m], [s1 - m, l1 - m], [s0 + m, l1 - m]].map(q => F(q[0], q[1], 0, z)); }));
    const a = s - k * 1.9, z = s + k * 1.2; box(Math.min(a, z), Math.max(a, z), -W, W, fl, top - depth, 0.05); box(Math.min(s, z), Math.max(s, z), -W, W, top - depth - 0.1, top - 0.3, 0.02);
    for (const sd of [-1, 1]) {                                                       // wing wall: splayed back 35 degrees, coping steps down with the bank
      const n = 6, L = 17, rings = []; for (let i = 0; i <= n; i++) { const q = i / n, s2 = s - k * 0.6 + k * q * L * 0.82, l = sd * (W - 0.2 + q * L * 0.57), nx = 0.57 * 0.6, ny = 0.82 * 0.6 * sd, t = top - 0.6 - q * 6.2, bt = Math.min(t - 1, Math.min(gr(s2, l), gr(s2 - k * 8, l)) - 3); rings.push([F(s2 + k * nx, l - ny, 0, bt), F(s2 - k * nx * 1.5, l + ny * 1.5, 0, bt), F(s2 - k * nx, l + ny, 0, t - 0.12), F(s2 - k * nx * 0.8, l + ny * 0.8, 0, t), F(s2 + k * nx, l - ny, 0, t)]); } C.loft(rings);
    }
  }
  for (const s of sup) {                                                              // solid wall pier: battered, pointed cutwaters, footing and cap
    const top = F(s, 0, 0)[2] - depth, bed = Math.min(R.height(...F(s, 0, 0)), R.height(...F(s, D, 0)), R.height(...F(s, -D, 0))) - 3;
    const ring = (z, w, l, nose) => [[-w, -l], [0, -l - nose], [w, -l], [w, l], [0, l + nose], [-w, l]].flatMap((q, i, a) => { const p = a[(i + 5) % 6], n = a[(i + 1) % 6], f = 0.12; return [[lerp(q[0], p[0], f), lerp(q[1], p[1], q[0] === p[0] ? 0.02 : f)], [lerp(q[0], n[0], f), lerp(q[1], n[1], q[0] === n[0] ? 0.02 : f)]]; }).map(q => F(s + q[0], q[1], 0, z));
    const wl = b.level + 1.2; C.loft([ring(bed, 2.6, D + 1.2, 2.6), ring(wl - 0.15, 2.6, D + 1.2, 2.6), ring(wl, 2.45, D + 1.05, 2.45), ring(wl, 1.55, D + 0.6, 1.8), ring(top - 1.4, 1.25, D + 0.5, 1.4), ring(top - 1.2, 1.6, D + 1.0, 1.7), ring(top - 0.1, 1.6, D + 1.0, 1.7), ring(top, 1.5, D + 0.9, 1.6)]);
  }
}
function parapet(C, F, s0, s1, l, sd, detail) {               // panelled concrete rail: base, sunk panels, moulded cap, posts
  const L = s1 - s0, n = Math.max(2, Math.round(L / 9)), pw = 0.62, bl = l + sd * 0.55, X = (a, b, h0, h1, c) => cb(Math.min(l + sd * a, l + sd * b), Math.max(l + sd * a, l + sd * b), h0, h1, c);
  const ss = steps(s0, s1, 14); sweep(C, F, X(-0.12, 1.22, -0.25, 0.62, 0.07), ss); sweep(C, F, X(0.17, 0.93, 0.6, 2.42, 0.02), ss); sweep(C, F, X(-0.02, 1.12, 2.28, 2.42, 0.04), ss); sweep(C, F, X(-0.14, 1.24, 2.42, 2.92, 0.13), ss);
  for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n), end = !i || i === n, w = end ? 1.05 : pw; if (end) { const q = clamp(s, s0 + 0.7, s1 - 0.7); post(C, F, q, bl, 1.0, 1.0, -0.6, 3.45); } else sweep(C, F, X(0.0, 1.1, 0.58, 2.3, 0.05), [s - w, s + w]); }
  if (detail) for (let i = 0; i < n; i++) { const a = lerp(s0, s1, i / n) + pw, b = lerp(s0, s1, (i + 1) / n) - pw; for (const h of [0.62, 2.02]) sweep(C, F, X(0.05, 1.05, h, h + 0.27, 0.05), steps(a, b, 14), false); }
}
function post(C, F, s, l, hs, hl, h0, h1) { const r = (a, h) => [[-hs + a, -hl + a], [hs - a, -hl + a], [hs - a, hl - a], [-hs + a, hl - a]].flatMap((q, i, A) => { const p = A[(i + 3) % 4], n = A[(i + 1) % 4], f = 0.05; return [[lerp(q[0], p[0], f), lerp(q[1], p[1], f)], [lerp(q[0], n[0], f), lerp(q[1], n[1], f)]]; }).map(q => F(s + q[0], l + q[1], h)); C.loft([r(0, h0), r(0, h1 - 0.55), r(-0.14, h1 - 0.5), r(-0.14, h1 - 0.22), r(0.02, h1 - 0.1), r(hs * 0.75, h1 + 0.12)]); }

function concreteBridge(C, F, b, R, detail) {
  const D = b.dim.half, L = b.s1 - b.s0, n = Math.max(1, Math.round(L / 44)), sp = L / n, dp = clamp(sp / 17, 1.5, 2.6);
  sweep(C, F, cb(-D - 2.25, D + 2.25, -1.0, -0.16, 0.06), steps(b.s0, b.s1, 10));
  for (let i = 0; i < n; i++) { const a = b.s0 + i * sp + (i ? 0.1 : 0.4), e = a + sp - (i ? 0.2 : 0.5), ss = steps(a, e, sp / 14); const nb = D > 6 ? 4 : 3;
    for (let k = 0; k < nb; k++) { const l = lerp(-D - 0.6, D + 0.6, k / (nb - 1)), w = 0.68; sweep(C, F, s => { const q = Math.abs((s - a) / (e - a) * 2 - 1), h = -1 - dp - 1.25 * Math.pow(q, 3.2) * dp / 2; return [[l - w, -0.98], [l - w, h + 0.12], [l - w + 0.12, h], [l + w - 0.12, h], [l + w, h + 0.12], [l + w, -0.98]].reverse(); }, ss); } }
  for (const sd of [-1, 1]) for (let i = 0; i < n; i++) parapet(C, F, b.s0 + i * sp + (i ? 0.06 : -1.2), b.s0 + (i + 1) * sp + (i === n - 1 ? 1.2 : -0.06), sd * (D + 1.05), sd, detail);
  substructure(C, F, b, R, Array.from({ length: n - 1 }, (_, i) => b.s0 + (i + 1) * sp), D, 1 + dp + 0.62 * dp);
}
function trussBridge(C, T, F, b, R, detail) {
  const D = b.dim.half, L = b.s1 - b.s0, n = Math.max(1, Math.round(L / 88)), sp = L / n, np = sp > 95 ? 8 : 6, H = clamp(sp / 9.5, 7.5, 10.5), off = D + 2.7, low = -2.1, Z = [0, 0, 1];
  sweep(C, F, cb(-D - 1.35, D + 1.35, -0.75, -0.16, 0.05), steps(b.s0, b.s1, 10)); for (const sd of [-1, 1]) sweep(C, F, cb(Math.min(sd * (D + 0.75), sd * (D + 1.35)), Math.max(sd * (D + 0.75), sd * (D + 1.35)), -0.3, 0.62, 0.09), steps(b.s0, b.s1, 10));
  for (let i = 0; i < n; i++) {
    const a = b.s0 + i * sp + 0.8, e = a + sp - 1.6, A = F(a, 0, 0), E = F(e, 0, 0), dx = E[0] - A[0], dy = E[1] - A[1], l = Math.hypot(dx, dy), tx = dx / l, ty = dy / l;
    const P = (q, lat, h) => { const z = F(lerp(a, e, q), 0, 0)[2]; return [A[0] + dx * q - ty * lat, A[1] + dy * q + tx * lat, z + h, 0, 0]; };
    for (let k = 0; k <= np; k++) {                                                   // floor beams with the outrigger that braces a pony truss
      member(T, P(k / np, -off - (k % 2 || k === 0 || k === np ? 0 : 2.3), low - 1.1), P(k / np, off + (k % 2 || k === 0 || k === np ? 0 : 2.3), low - 1.1), Z, ibeam(0.6, 1.7));
      if (k > 0 && k < np && k % 2 === 0) for (const sd of [-1, 1]) member(T, P(k / np, sd * (off + 2.2), low + 0.55), P(k / np, sd * (off + 0.12), low + H * 0.86), [tx, ty, 0], angle(-0.16, 0, 0.32, 0.3));
    }
    for (let k = 0; k < 5; k++) { const y = lerp(-D * 0.88, D * 0.88, k / 4); member(T, P(0, y, -1.95), P(1, y, -1.95), Z, ibeam(0.42, 1.15)); }
    for (const sd of [-1, 1]) {
      const bn = k => P(k / np, sd * off, low), tn = k => P(k / np, sd * off, low + H), side = [-ty, tx, 0];
      const chord = [rect(-0.52, 0.52, 0.42, 0.5), rect(-0.42, -0.34, -0.42, 0.42), rect(0.34, 0.42, -0.42, 0.42), rect(-0.42, -0.2, -0.42, -0.35), rect(0.2, 0.42, -0.42, -0.35)];
      const pb = [rect(-0.40, -0.32, -0.4, 0.4), rect(0.32, 0.40, -0.4, 0.4), rect(-0.40, -0.14, -0.4, -0.33), rect(0.14, 0.40, -0.4, -0.33)];
      member(T, bn(0), tn(1), Z, chord); member(T, tn(1), tn(np - 1), Z, chord); member(T, tn(np - 1), bn(np), Z, chord); member(T, bn(0), bn(np), Z, pb);
      const lace = (U, V, w, st) => { const m = Math.max(2, Math.round(Math.hypot(V[0] - U[0], V[1] - U[1], V[2] - U[2]) / st)); for (let j = 0; j < m; j++) { const z = j % 2 ? 1 : -1; member(T, add(mix3(U, V, j / m), side, z * w), add(mix3(U, V, (j + 1) / m), side, -z * w), [tx, ty, 0.01], [rect(-0.02, 0.02, -0.08, 0.08)]); } };
      for (let k = 1; k < np; k++) {
        member(T, bn(k), tn(k), [tx, ty, 0], [...angle(-0.36, 0.05, 0.3, 0.28), ...angle(0.36, 0.05, -0.3, 0.28), ...angle(-0.36, -0.05, 0.3, -0.28), ...angle(0.36, -0.05, -0.3, -0.28)]); if (detail) lace(add(bn(k), Z, 0.9), add(tn(k), Z, -0.8), 0.3, 0.85);
        const m = np / 2, dg = k < m ? [tn(k), bn(k + 1)] : k > m ? [tn(k), bn(k - 1)] : null;                          // Pratt: diagonals fall toward mid-span
        if (dg) for (const x of [-0.27, 0.27]) member(T, add(dg[0], side, x), add(dg[1], side, x), side, [...angle(-0.2, -0.04 * Math.sign(x), 0.4, 0.3 * Math.sign(x))]);
      }
      if (np > 5 && detail) { const m = np / 2; for (const [u, v] of [[m, m - 1], [m, m + 1]]) member(T, bn(u), tn(v), side, [rect(-0.1, 0.1, -0.03, 0.03)]); }
      if (detail) { lace(add(bn(0), Z, 0.0), tn(1), 0.33, 1.1); }
      for (let k = 0; k <= np; k++) for (const top of [0, 1]) {                         // gusset plates, riveted both faces
        if (top && (k === 0 || k === np)) continue; const c = top ? tn(k) : bn(k), m = np / 2, dir = k < m ? 1 : k > m ? -1 : 0, w = k === 0 || k === np ? 1.0 : 1.15, u = v => [tx * v[0], ty * v[0], v[1]];
        const sh = top ? [[-w, 0.38], [-w, -0.35], [-0.45, -1.25], [0.45 + 0.35 * Math.max(0, dir), -1.35], [w, -0.5], [w, 0.38]] : [[-w, -0.4], [w, -0.4], [w, 0.4], [0.45, 1.35], [-0.45, 1.35], [-w, 0.4]];
        for (const f of [-0.46, 0.44]) { const r = o => sh.map(q => { const p = add(add(c, side, o), u(q)); return [...p, q[0] + k * 9, q[1]]; }); T.loft([r(f), r(f + 0.05)]);
          if (detail) { const o = f < 0 ? f - 0.002 : f + 0.052, N = f < 0 ? side.map(v => -v) : side; for (const q of [[-w + 0.18, 0.2], [-w + 0.18, -0.2], [-w + 0.52, 0.2], [-w + 0.52, -0.2], [w - 0.18, 0.2], [w - 0.18, -0.2], [w - 0.52, 0.2], [w - 0.52, -0.2], [-0.2, top ? -0.65 : 0.65], [0.2, top ? -0.65 : 0.65], [-0.2, top ? -1.0 : 1.0], [0.2, top ? -1.0 : 1.0]]) rivet(T, add(add(c, side, o), u(q)), N, 0.075); } }
      }
      for (const h of [1.7, 2.9]) member(T, P((h - low + 0.6) / H / np, sd * (off - 0.62), h), P(1 - (h - low + 0.6) / H / np, sd * (off - 0.62), h), Z, angle(0, 0, 0.25, 0.25));     // hand rail
    }
  }
  substructure(C, F, b, R, Array.from({ length: n - 1 }, (_, i) => b.s0 + (i + 1) * sp), D + 1.4, 3.35);
}
function culvert(C, F, b, R) {
  const D = b.dim.half + b.dim.sh, sc = (b.w0 + b.w1) / 2, w = clamp(b.width * 0.5 + 0.6, 2, 7), op = b.level + 4.2, bot = b.level - 4, z = F(sc, 0, 0)[2], dl = D + 3.4;
  const slab = (s0, s1, l0, l1, z0, z1) => { const c = 0.1; C.loft([[0, z0], [0, z1 - c], [c, z1]].map(([m, h]) => [[s0 + m, l0 + m], [s1 - m, l0 + m], [s1 - m, l1 - m], [s0 + m, l1 - m]].map(q => F(q[0], q[1], 0, h)))); };
  for (const sd of [-1, 1]) {
    const a = sd * dl, e = sd * (dl + 1.1), l0 = Math.min(a, e), l1 = Math.max(a, e), top = Math.max(op + 1.3, z - 1.5), W = w + 6.5;
    slab(sc - W, sc - w, l0, l1, bot, top); slab(sc + w, sc + W, l0, l1, bot, top); slab(sc - w, sc + w, l0, l1, op, top); slab(sc - W - 0.2, sc + W + 0.2, l0 - 0.18, l1 + 0.18, top - 0.1, top + 0.5);
    for (const k of [-1, 1]) { const r = []; for (let i = 0; i <= 4; i++) { const q = i / 4, s = sc + k * (W - 0.5 + q * 5), l = e + sd * q * 6 - sd * 0.6, t = top - q * (top - b.level - 1.5) * 0.85; r.push([F(s - 0.4, l, 0, bot), F(s + 0.4, l, 0, bot), F(s + 0.4, l, 0, t), F(s - 0.4, l, 0, t)]); } C.loft(r); }
  }
  slab(sc - w - 0.6, sc - w, -dl, dl, bot, op + 0.02); slab(sc + w, sc + w + 0.6, -dl, dl, bot, op + 0.02); slab(sc - w - 0.6, sc + w + 0.6, -dl, dl, op, op + 0.7);
}
function guard(W, F, b) {                                     // white board fence on the approach fills
  for (const e of [0, 1]) for (const sd of [-1, 1]) { const k = e ? 1 : -1, s0 = (e ? b.s1 : b.s0) + k * 1.6, l = sd * (b.dim.half + 2.4), n = 5; for (let i = 0; i <= n; i++) { const s = s0 + k * (2 + i * 8), h = 3 - (i === n ? 0.5 : 0); W.w = 1.5; W.loft([[-2.5, 0], [h - 0.1, 0], [h, 0.1]].map(([z, m]) => [[-0.27 + m, -0.27 + m], [0.27 - m, -0.27 + m], [0.27 - m, 0.27 - m], [-0.27 + m, 0.27 - m]].map(q => F(s + q[0], l + q[1], z)))); }
    const a = s0 + k * 1, c = s0 + k * (2.6 + n * 8); for (const h of [1.25, 2.3]) sweep(W, F, rect(l - sd * 0.27 - 0.07, l - sd * 0.27 + 0.07, h, h + 0.48), e ? steps(a, c, 8) : steps(c, a, 8)); }
}

// ---------------------------------------------------------------- chunk
function buildRoadChunk(THREE, R, x0, y0, size, ox, oy, opts = {}) {
  const M = materials(THREE), detail = opts.detail === undefined ? 1 : opts.detail /* below 1: that share of the grass tufts, and plain bridges */, fine = detail >= 1, grp = new THREE.Group(); grp.name = 'roads'; grp.position.set(x0 - ox, 0, -(y0 - oy));
  const wx = wrap(x0), wy = wrap(y0), bins = {}, bin = k => bins[k] || (bins[k] = { p: [], n: [], r: [], w: [], i: [] });
  const tf = { p: [], n: [], c: [] };
  const tuft = (x, y, z, h, r) => { const nb = 4 + Math.floor(r() * 4), dry = r(); for (let b = 0; b < nb; b++) { const a = r() * 6.283, l = h * (0.55 + 0.6 * r()), w = 0.035 + 0.035 * r(), cx = Math.cos(a), sy = Math.sin(a), rx = x + (r() - 0.5) * 0.35, ry = y + (r() - 0.5) * 0.35, lean = l * (0.2 + 0.5 * r()); const v = [[rx - sy * w, ry + cx * w, z - 0.1], [rx + sy * w, ry - cx * w, z - 0.1], [rx + cx * lean, ry + sy * lean, z + l]], g = 0.75 + 0.5 * r(), c0 = [0.06, 0.07, 0.025], c1 = [lerp(0.15, 0.36, dry) * g, lerp(0.18, 0.30, dry) * g, lerp(0.05, 0.13, dry) * g]; v.forEach((q, i) => { tf.p.push(q[0], q[2], -q[1]); tf.n.push(cx * 0.3, 0.92, -sy * 0.3); tf.c.push(...(i === 2 ? c1 : c0)); }); } };
  for (const run of R.runs(x0, y0, x0 + size, y0 + size)) {
    const s = run.strip, D = s.dim, o = bin(s.kind), hw = !!s.hw || D.rank === 3, sb = Math.floor(s.S[run.i0] / WRAP) * WRAP, near = v => s.hits.some(h => Math.abs(h.s - v) < 60);
    const rows = []; for (let i = run.i0; i < run.i1; i++) { const a = s.S[i], b = s.S[i + 1], m = near((a + b) / 2) ? 8 : 1; for (let q = 0; q < m; q++) rows.push([i, q / m]); if (i === run.i1 - 1) rows.push([i, 1]); for (const br of s.br) if (br.type !== 'culvert') for (const e of [br.s0, br.s1]) if (e > a && e < b) { const t = (e - a) / (b - a); rows.push([i, t - 1e-7], [i, t + 1e-7]); } }
    rows.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    // unit normals at stations, averaged so neighbouring runs and chunks agree
    const nrm = i => { const a = Math.max(0, i - 1), b = Math.min(s.n, i + 1); let x = s.X[b] - s.X[a], y = s.Y[b] - s.Y[a]; if (s.hw && (i === 0 || i === s.n) && s.nb) { [x, y] = s.nb(i); } const l = Math.hypot(x, y); return [-y / l, x / l]; };
    const base = o.p.length / 3, nc = 11; let prev = -1;
    for (const [i, t] of rows) {
      const S = lerp(s.S[i], s.S[i + 1], t), X = lerp(s.X[i], s.X[i + 1], t), Y = lerp(s.Y[i], s.Y[i + 1], t), Z = lerp(s.Z[i], s.Z[i + 1], t), a = nrm(i), b = nrm(i + 1), nx = lerp(a[0], b[0], t), ny = lerp(a[1], b[1], t), fl = R.flare(s, S), br = s.br.some(q => q.type !== 'culvert' && S > q.s0 && S < q.s1), H = D.half + fl, hn = near(S), sl = (s.Z[i + 1] - s.Z[i]) / (s.S[i + 1] - s.S[i]);
      const E = D.half + 0.95, col = br ? [E, E, E, H * 0.72, H * 0.3, 0] : [H + D.sh + 2.2, H + D.sh, H, H * 0.72, H * 0.3, 0];
      for (let c = 0; c < nc; c++) {
        const sd = c < 6 ? -1 : 1, d = col[c < 6 ? c : 10 - c], l = sd * d, x = X + nx * l, y = Y + ny * l, q = d / H; let z = Z, un = 0;
        if (!hw && hn) { const v = R.level(x, y, s.gid); if (v) { z = v.z; un = 0.35 * smooth(0, -2.5, v.over); } }
        if (!hw) for (const k of s.hits) if (!k.hw) un = Math.max(un, 0.3 * smooth(16, 7, Math.abs(k.s - S)));   // tuck strip ends under the junction patch
        z -= un + (d <= H + 1e-6 || br ? D.crown * Math.min(1, q * q) : d <= H + D.sh + 1e-6 ? 0.5 : 1.5); if (!hw && s.kind === 'dirt' && c !== 5 && d < H * 0.8 && !fl) z -= 0.05;
        o.p.push(x - x0, z, -(y - y0)); const sn = 2 * D.crown * q / H * sd, k = 1 / Math.hypot(sn, sl, 1); o.n.push((nx * sn - ny * sl) * k, k, -(ny * sn + nx * sl) * k); o.r.push(S - sb, l, br ? D.half : H, br ? 2 : clamp(fl / 3, 0, 1)); o.w.push(x - x0 + wx, y - y0 + wy);
      }
      const row = o.p.length / 3 - nc; if (prev >= 0) for (let c = 0; c < nc - 1; c++) o.i.push(prev + c, row + c, prev + c + 1, prev + c + 1, row + c, row + c + 1); prev = row;
    }
    if (detail) for (let i = run.i0; i < run.i1; i++) {          // grass: down the middle of dirt roads, ragged along every edge
      const r = rng(Math.round(s.X[i]), Math.round(s.Y[i]), 71), L = s.S[i + 1] - s.S[i], put = (t, l, h) => { const S = s.S[i] + t * L; if (R.flare(s, S) > 0.6 || s.br.some(q => q.type !== 'culvert' && S > q.s0 - 3 && S < q.s1 + 3)) return; const a = nrm(i), x = lerp(s.X[i], s.X[i + 1], t) + a[0] * l, y = lerp(s.Y[i], s.Y[i + 1], t) + a[1] * l, d = Math.abs(l), z = lerp(s.Z[i], s.Z[i + 1], t) - (d < D.half ? D.crown * (d / D.half) ** 2 : D.crown + (0.5 - D.crown) * Math.min(1, (d - D.half) / D.sh)); tuft(x - x0, y - y0, z, h, r); };
      if (s.kind !== 'slab' && DIRT.from.value) continue; if (s.kind === 'dirt') { const den = 0.35 + 0.65 * smooth(0.25, 0.7, hash(Math.round(s.X[i] / 90), Math.round(s.Y[i] / 90), 5)); for (let k = 0; k < 90 * den * detail; k++) put(r(), (r() + r() - 1) * 1.35, 0.16 + 0.36 * r()); }
      for (let k = 0; k < (hw ? 34 : 30) * detail; k++) { const q = r(); put(r(), (r() < 0.5 ? -1 : 1) * (D.half + (s.kind === 'slab' ? 1.2 + (D.sh - 0.4) * Math.sqrt(q) : -0.4 + (D.sh + 0.6) * q)), 0.3 + 0.7 * r()); }
    }
  }
  for (const j of R.junctions(x0, y0, x0 + size, y0 + size)) {     // where side roads meet: one worn patch over the strip ends
    if (j.arms.length < 2) continue; const kind = j.arms.some(a => a.kind === 'gravel') ? 'gravel' : 'dirt', o = bin(kind), sh = kind === 'gravel' ? 2.2 : 1.5, mh = Math.max(...j.arms.map(a => a.half)), n = 56, c = o.p.length / 3, NR = 7;
    const rad = th => { const x = Math.cos(th), y = Math.sin(th); let r = mh * 0.95; for (const a of j.arms) { const co = x * a.x + y * a.y, si = Math.abs(x * a.y - y * a.x); if (co > 0) r = Math.max(r, Math.min(mh + 12, (a.half + 3.2) / Math.max(si, 0.05))); } return r + sh; };
    const rs = []; for (let i = 0; i < n; i++) rs.push(rad(i / n * 2 * Math.PI)); const sm = rs.map((v, i) => (rs[(i + n - 1) % n] + 2 * v + rs[(i + 1) % n]) / 4);
    for (let q = 0; q <= NR; q++) for (let i = 0; i < n; i++) { const th = i / n * 2 * Math.PI, rr = sm[i] * q / NR, x = j.x + Math.cos(th) * rr, y = j.y + Math.sin(th) * rr; const e = R.surface(x, y), f = e.on === 'land' || e.on === 'water' ? R.near(x, y, 60) : null; o.p.push(x - x0, (f ? f.z - 0.45 : e.z) + 0.13, -(y - y0)); o.n.push(0, 1, 0); o.r.push(rr, rr, sm[i] - sh, 1.25); o.w.push(x - x0 + wx, y - y0 + wy); }
    for (let q = 0; q < NR; q++) for (let i = 0; i < n; i++) { const a = c + q * n + i, b = c + q * n + (i + 1) % n; o.i.push(a, a + n, b, b, a + n, b + n); }
  }
  const geo = (o, names) => { const g = new THREE.BufferGeometry(); for (const [k, v, n] of names) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); if (o.i) g.setIndex(o.i); g.computeBoundingSphere(); return g; };
  const order = { dirt: -3, gravel: -2, slab: -1 };
  for (const k in bins) { const o = bins[k]; if (!o.i.length) continue; const m = new THREE.Mesh(geo(o, [['position', o.p, 3], ['normal', o.n, 3], ['aR', o.r, 4], ['aW', o.w, 2]]), M[k]); m.receiveShadow = true; m.renderOrder = order[k]; m.name = k; grp.add(m); }
  if (tf.p.length) { const m = new THREE.Mesh(geo(tf, [['position', tf.p, 3], ['normal', tf.n, 3], ['color', tf.c, 3]]), M.tuft); m.receiveShadow = true; m.name = 'tufts'; grp.add(m); }
  for (const b of R.bridges(x0, y0, x0 + size, y0 + size)) {
    const F = frame(b.at), C = new Solid(x0, y0, b.level), T = new Solid(x0, y0, b.level), W = new Solid(x0, y0, b.level);
    if (b.type === 'culvert') culvert(C, F, b, R); else { if (b.type === 'truss' && b.kind === 'slab') trussBridge(C, T, F, b, R, fine); else concreteBridge(C, F, b, R, fine); if (detail) guard(W, F, b); }
    for (const [s, mt] of [[C, M.concrete], [T, M.steel], [W, M.wood]]) if (s.p.length) { const m = new THREE.Mesh(geo(s, [['position', s.p, 3], ['normal', s.n, 3], ['aP', s.a, 4]]), mt); m.castShadow = m.receiveShadow = true; m.name = 'bridge-' + b.type; grp.add(m); }
  }
  return grp;
}
function dispose(group) { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); if (group.parent) group.parent.remove(group); }

/* ============ Country roads joined to the land ============================================================================== */
// The country past the map's edge: its dirt side roads, taken from the endless country page ("Endless roads, laid out", "Endless roads, drawn").
// joinCountry(land, B) before anything reads the land; country.mount(...) once the scene is there.
const BOX = 2048, CH = 1024;
function joinCountry(land, B, { era = 1926, on = true, roadsOut = [] } = {}) {
  if (!on) return null;
  const smooth = { ...B, height: B.height, water: B.water, ground: B.ground }, R = createRoads({ B: smooth, roadsOut, seed: 1833, era }), E = land.world, past = (x, y, m = 0) => x < E.x0 + m || x > E.x1 - m || y < E.y0 + m || y > E.y1 - m;
  land.beyond = { height: (x, y) => past(x, y) ? R.height(x, y) : B.height(x, y), water: B.water, ground: B.ground, road: (x, y) => past(x, y) ? 1 - R.clear(x, y) : 0 };
  const num = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 1) % 1000003; }, o = {}, seen = new Set(), have = new Set(); let li = NaN, lj = NaN;
  const D = createDirtRoads({ seed: 1905, height: (x, y) => { const c = land.rut; land.rut = null; const h = land.height(x, y); land.rut = c; return h; }, wet: (x, y) => B.ground(x, y).wet });
  const V = createVerges({ level: B.height }), G = createVerges({ level: B.height }), ve = (x, y) => Math.min(V.edge(x, y), G.edge(x, y)), vs = {}, paved = new Set();      // edges of the concrete (V) and gravel (G) roads, by what wheels and rain did (verges.js). A gravel road's bed is the same rutted dirt road as the side roads, only shallower
  const box = (i, j) => { const k = i + '/' + j; if (seen.has(k)) return; if (seen.size > 150) { seen.clear(); for (const id of [...D.lines.keys()]) D.drop(id); have.clear(); } seen.add(k); if (!past(i * BOX, j * BOX) && !past((i + 1) * BOX, (j + 1) * BOX)) return;
    for (const { strip: s } of R.runs(i * BOX, j * BOX, (i + 1) * BOX, (j + 1) * BOX)) { if (s.kind !== 'dirt') { if (!paved.has(s.road)) { paved.add(s.road); const p = []; for (let q = 0; q <= s.n; q++) p.push([s.X[q], s.Y[q]]); (s.kind === 'slab' ? V : G).add({ p, w: s.dim.half + (s.kind === 'slab' ? s.dim.sh - 1 : 0), traffic: s.kind === 'slab' ? 1.5 : .7 }); } if (s.kind === 'slab') continue; } if (have.has(s.road)) continue; have.add(s.road); const id = num(s.road), pts = []; for (let q = 0; q <= s.n; q++) pts.push([s.X[q], s.Y[q]]); const gravel = s.kind !== 'dirt', by = (id * 7919 % 1000) / 1000; D.add({ id, pts, width: gravel ? s.dim.half * 2 + 1 : 11, rough: gravel ? .42 + .22 * by : .62 + .33 * by, grass: gravel ? .3 : .8, fade: [] }); const l = D.lines.get(id), k = l.end / s.S[s.n];
      l.fade.push(...s.br.map(b => b.type === 'culvert' ? [k * (b.w0 - 3), k * (b.w1 + 3)] : [k * b.s0 - 6, k * b.s1 + 6]), ...s.hits.filter(h => h.hw).map(h => [k * (h.s - h.r - 9), k * (h.s + h.r + 9)])); } };
  const need = (x, y) => { const i = Math.floor(x / BOX), j = Math.floor(y / BOX); if (i === li && j === lj) return; li = i; lj = j; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) box(i + a, j + b); };
  const M = 700, near = (x, y) => past(x, y, M), dirt = (x, y) => near(x, y) && (need(x, y), D.any(x, y)) && D.at(x, y, o, 0, true).edge > 0;
  land.roads = { D, height: D.height, at: (x, y, ...r) => { need(x, y); return D.at(x, y, ...r); }, any: (x, y, r) => near(x, y) && (need(x, y), D.any(x, y, r)), surface: (x, y) => { need(x, y); return D.surface(x, y); } };
  /** feet to add to the finished ground: ruts and holes */ land.rut = (x, y) => dirt(x, y) ? o.dz : 0;
  const band = (x, y) => { let c = 0; for (let k = 0; k < 4; k++) c += 1 - R.clear(x + (k & 1 ? 4 : -4), y + (k & 2 ? 4 : -4)); c /= 4; if (c > .02 && c < .8) { const n = R.near(x, y, 24); if (n) c = Math.max(c, .8 * Math.min(1, Math.max(0, (n.half + 12 - n.d) / 12))); } return c; };
  const was = land.wear; land.wear = (x, y, c = 0) => { const a = was ? was(x, y, c) : 0; if (c > 64 || !past(x, y)) return a; need(x, y); const e = ve(x, y); if (c > 8) { if (e > 24) return Math.max(a, e < 1e8 ? 0 : band(x, y)); return Math.max(a, V.mean(x, y, c), G.mean(x, y, c)); } let k = 0; if (e < 20) for (const q of [V, G]) if (q.edge(x, y) < 20) { q.sample(x, y, vs); k = Math.max(k, vs.wear || 0, (vs.soil || 0) * .45); } if (e < -1 && V.edge(x, y) > 0 && D.any(x, y) && dirt(x, y)) return Math.max(a, o.wear); if (D.any(x, y) && dirt(x, y)) k = Math.max(k, o.wear); return Math.max(a, k); };
  const api = { R, verges: V, past, near: (x, y, r = 14) => { if (!past(x, y, 60)) return false; const n = R.near(x, y, 40); return !!n && n.d < n.half + r; },
    mount(THREE, scene, level) { DIRT.from.value = 430; const have = new Map(), group = new THREE.Group(); group.name = 'country roads'; scene.add(group); const stone = [[.225, .180, .125], [.330, .278, .205]], vm = vergeMaterial(THREE, V, { stone }), gm = vergeMaterial(THREE, G, { stone: [[.050, .038, .026], [.140, .110, .076]], key: 'far', from: DIRT.from.value }); const N = level ? 4 : 3; let q = [];
      api.update = (x, y) => { const ms = window.__land?.hold ? 1e9 : .8; V.update(x, y, ms); G.update(x, y, ms); if (!past(x, y, N * CH)) { if (have.size) { for (const g of have.values()) if (g) dispose(g); have.clear(); } return; } const i0 = Math.floor(x / CH), j0 = Math.floor(y / CH); q = [];
        for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const k = (i0 + i) + '/' + (j0 + j); if (!have.has(k)) q.push([Math.hypot(i, j), i0 + i, j0 + j, k]); } for (const [k, g] of have) { const [i, j] = k.split('/').map(Number); if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) > N + 1) { if (g) dispose(g); have.delete(k); } }
        if (!q.length) return; q.sort((a, b) => a[0] - b[0]); const [, i, j, k] = q[0]; if (!past(i * CH, j * CH) && !past((i + 1) * CH, (j + 1) * CH)) { have.set(k, null); return; } const g = buildRoadChunk(THREE, R, i * CH, j * CH, CH, 0, 0, { detail: level ? 1 : .3 }); if (g) for (const [q, m] of [[V, vm], [G, gm]]) { const e = vergeMesh(THREE, q, m, (x, y) => land.height(x, y) + .05, i * CH, j * CH, (i + 1) * CH, (j + 1) * CH); if (e) g.add(e); } if (g) group.add(g); have.set(k, g || null); }; api.settle = (x, y) => { do api.update(x, y); while (q.length > 1); }; return api; }, update() {}, settle() {} };
  return api;
}

/* ============ Plants of the endless land ==================================================================================== */
// What grows where. Pure placement: no drawing, no three.js. Everything is a function of (x, y, seed).
// Evidence used (Encyclopedia of Chicago, 1812/1830 maps, see SOURCES.md): bur oak openings with white and black oak on dry ridges and
// moraines kept open by fire; hickory beside them; sugar maple and basswood only where fire could not reach (east banks, ravines);
// elm, silver maple, cottonwood, willow along water; prairie everywhere the west wind carried fire.

// height: feet, full grown range. crown: crown radius / height, [forest grown, open grown]. Order is the species index used by cover.js.
const speciesInfo = [
  { name: 'burOak', height: [38, 68], crown: [0.34, 0.56], shrub: false },
  { name: 'whiteOak', height: [48, 82], crown: [0.27, 0.45], shrub: false },
  { name: 'blackOak', height: [40, 70], crown: [0.27, 0.42], shrub: false },
  { name: 'cottonwood', height: [62, 104], crown: [0.24, 0.34], shrub: false },
  { name: 'elm', height: [55, 92], crown: [0.27, 0.42], shrub: false },
  { name: 'silverMaple', height: [48, 82], crown: [0.27, 0.40], shrub: false },
  { name: 'willow', height: [26, 46], crown: [0.38, 0.50], shrub: false },
  { name: 'sugarMaple', height: [55, 88], crown: [0.23, 0.36], shrub: false },
  { name: 'basswood', height: [55, 86], crown: [0.23, 0.34], shrub: false },
  { name: 'hickory', height: [48, 80], crown: [0.20, 0.30], shrub: false },
  { name: 'redCedar', height: [12, 32], crown: [0.20, 0.24], shrub: false },
  { name: 'hazel', height: [5, 10], crown: [0.55, 0.65], shrub: true },
  { name: 'dogwood', height: [5, 9], crown: [0.60, 0.70], shrub: true },
  { name: 'sumac', height: [6, 14], crown: [0.50, 0.60], shrub: true },
];
const speciesIndex = Object.fromEntries(speciesInfo.map((s, i) => [s.name, i]));
const S = speciesIndex;

const T = 256, NODE = 64, NT = T / NODE;          // placement tile, field lattice
const KEY = (i, j) => i * 33554432 + j;           // both within +-2^24 at 1e8 ft
const F = 9;                                      // fields per node: oak, mesic, rip, thick, wet, sand, d, shelter, wood
const [OAK, MES, RIP, THK, WET, SAND, DST, SHL, WOOD] = [0, 1, 2, 3, 4, 5, 6, 7, 8];

class LRU { constructor(n) { this.n = n; this.m = new Map(); } get(k) { return this.m.get(k); }
  set(k, v) { if (this.m.size >= this.n) { let q = this.n >> 3; for (const o of this.m.keys()) { this.m.delete(o); if (--q <= 0) break; } } this.m.set(k, v); return v; } }

function createPlants({ B, R, seed = 1 } = {}) {
  const s0 = (seed | 0) * 7919 + 4001;
  const coarse = new LRU(12000), nodes = new LRU(40000), cands = new LRU(1600), done = new LRU(1200);

  // broad landform from a 256 ft height lattice: rise toward the east (= ground that faces the west wind), and how far a spot stands above its surroundings
  const ch = (i, j) => { const k = KEY(i, j); const v = coarse.get(k); return v !== undefined ? v : coarse.set(k, B.height(i * T, j * T)); };
  function land(x, y) {
    const u = x / T, v = y / T, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const at = (di, dj) => { const p = ch(i + di, j + dj), q = ch(i + 1 + di, j + dj), r = ch(i + di, j + 1 + dj), s = ch(i + 1 + di, j + 1 + dj); return lerp(lerp(p, q, a), lerp(r, s, a), b); };
    const e = at(2, 0), w = at(-2, 0), n = at(0, 2), so = at(0, -2);
    return [(e - w) / (4 * T), at(0, 0) - (e + w + n + so) / 4];
  }

  function node(i, j) {
    const k = KEY(i, j), c = nodes.get(k); if (c) return c;
    const x = i * NODE, y = j * NODE, f = new Float64Array(F), w = B.water(x, y), g = B.ground(x, y);
    f[DST] = w.d; f[WET] = g.wet; f[SAND] = g.sand; f[SHL] = g.shelter;
    if (w.d < -NODE * 1.5) { f[OAK] = f[MES] = f[RIP] = f[THK] = -1; return nodes.set(k, f); }
    const [gx, tpi] = land(x, y);
    const west = clamp(gx * 7, 0, 1), east = clamp(-gx * 7, 0, 1), ridge = smooth(1, 12, tpi);
    const prot = clamp(g.shelter * 0.9 + east * 0.3, 0, 1), dry = smooth(0.58, 0.30, g.wet);
    const fire = (1 - prot) * (0.55 + 0.65 * west);                         // prairie fire runs on the west wind
    const wx = x + 260 * noise(x / 700, y / 700, s0 + 1), wy = y + 260 * noise(x / 700, y / 700, s0 + 2);
    const reg = fbm(x / 8500, y / 8500, s0 + 3, 2), grove = fbm(wx / 1500, wy / 1500, s0 + 4, 4, 0.55);
    const hole = smooth(0.30, 0.55, noise(wx / 260, wy / 260, s0 + 5));      // clearings
    const oak = 1.25 * grove + 0.75 * reg + 0.36 * ridge + 0.32 * prot + 0.12 * g.sand + 0.12 * clamp(g.slope * 4, 0, 1) - 0.62 * fire * (0.5 + west) - 0.85 * (1 - dry) - 0.24;
    f[OAK] = oak - 0.35 * hole;
    f[MES] = smooth(0.50, 0.80, prot) * smooth(0.72, 0.5, g.wet) + 0.8 * grove + 0.35 * reg - 0.62 - 0.3 * hole - (1 - smooth(0.35, 0.6, g.shelter));
    const gap = noise(x / 420, y / 420, s0 + 6) + 0.5 * noise(x / 1900, y / 1900, s0 + 7);      // breaks in the timber along the bank
    const reach = w.lake ? 45 : 70 + clamp(w.width, 0, 300) * 0.5 + 60 * g.flow;
    f[RIP] = smooth(reach, reach * 0.25, w.d) * clamp(0.12 + 0.62 * g.shelter + 1.25 * gap - (w.lake ? 0.25 : 0) - 0.2 * west, 0, 1);
    f[WOOD] = clamp(Math.max(smooth(0, 0.35, f[OAK]) * 0.75, smooth(0, 0.3, f[MES]), f[RIP] * 0.8), 0, 1);
    const lip = Math.max(smooth(-0.16, 0.04, f[OAK]) * smooth(0.40, 0.10, f[OAK]), smooth(-0.2, 0, f[MES]) * smooth(0.35, 0.05, f[MES]), f[RIP] > 0.02 ? 0.35 : 0);
    f[THK] = lip * smooth(0.05, 0.45, noise(x / 190, y / 190, s0 + 8) + 0.35 * noise(x / 900, y / 900, s0 + 9));   // thickets come in patches at the lip of a grove
    return nodes.set(k, f);
  }
  const buf = new Float64Array(F);
  function field(x, y, out = buf) {
    const u = x / NODE, v = y / NODE, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const p = node(i, j), q = node(i + 1, j), r = node(i, j + 1), s = node(i + 1, j + 1), A = (1 - a) * (1 - b), Bq = a * (1 - b), C = (1 - a) * b, D = a * b;
    for (let n = 0; n < F; n++) out[n] = p[n] * A + q[n] * Bq + r[n] * C + s[n] * D;
    return out;
  }
  const pick = (w, t) => { let sum = 0; for (let i = 1; i < w.length; i += 2) sum += w[i] > 0 ? w[i] : 0; t *= sum; for (let i = 1; i < w.length; i += 2) if (w[i] > 0 && (t -= w[i]) <= 0) return w[i - 1]; return w[0]; };

  function species(f, d, rnd, x, y) {
    const oak = smooth(-0.3, 0.3, f[OAK]), mes = smooth(0, 0.3, f[MES]), rip = f[RIP], wet = f[WET];
    const patch = noise(x / 330, y / 330, s0 + 12), dry = smooth(0.5, 0.25, wet);           // neighbours tend to be the same kind
    if (rip > 0.03 && rip > mes && d < 170) {
      const edge = smooth(45, 8, d);
      return pick([S.willow, 0.15 + 1.1 * edge * (0.6 - patch), S.cottonwood, 0.38 + 0.55 * patch, S.silverMaple, 0.6 + 0.3 * edge - 0.4 * patch, S.elm, 0.45 + 0.4 * (1 - edge), S.burOak, 0.25 * (1 - edge) * oak], rnd());
    }
    if (mes > 0.05 && mes > oak * 0.35) return pick([S.sugarMaple, 1.1 + 0.8 * patch, S.basswood, 0.65 - 0.6 * patch, S.elm, 0.18, S.whiteOak, 0.14, S.hickory, 0.08], rnd());
    const heart = smooth(0.12, 0.5, f[OAK]);
    return pick([S.burOak, 1.35 - 0.75 * heart, S.whiteOak, 0.28 + 0.5 * heart + 0.35 * patch, S.blackOak, 0.10 + 0.75 * dry * f[SAND] - 0.45 * patch, S.hickory, (0.10 + 0.45 * heart) * (0.5 + f[SHL]) * (patch > 0 ? 1.4 : 0.4)], rnd());
  }

  function make(x, y, sp, open, rnd) {
    const I = speciesInfo[sp], t = rnd(), shr = I.shrub;
    // forest: many young, few old (inverse J, trimmed because saplings die in shade). openings: fire leaves mostly old trees and a few grubs
    const age = shr ? 0.35 + 0.65 * t : open > 0.5 ? (t < 0.14 ? 0.25 + 2 * t : 0.55 + 0.52 * t) : 0.30 + 0.75 * Math.pow(t, 1.35);
    const h = I.height[0] * Math.min(1, 0.35 + age) + (I.height[1] - I.height[0]) * clamp(age, 0, 1.05) * (0.8 + 0.2 * rnd());
    const H = open > 0.5 && !shr ? h * 0.90 : h;
    return { x, y, species: I.name, sp, h: H, r: H * lerp(I.crown[0], I.crown[1], open) * (0.9 + 0.2 * rnd()), open, lean: Math.pow(rnd(), 3) * (sp === S.willow || sp === S.silverMaple ? 0.22 : 0.09), yaw: rnd() * Math.PI * 2, seed: Math.floor(rnd() * 4294967296), pr: 0 };
  }
  const ok = (x, y, m) => B.water(x, y).d > m && R.clear(x, y) > 0.98 && B.edge(x, y) > 0;

  function candidates(i, j) {
    const key = KEY(i, j), c = cands.get(key); if (c) return c;
    const x0 = i * T, y0 = j * T, out = [], f = new Float64Array(F); let mw = -1, ms = -1, mt = 0;
    for (let a = 0; a <= NT; a++) for (let b = 0; b <= NT; b++) { const n = node(i * NT + a, j * NT + b); mw = Math.max(mw, n[OAK] + 0.05, n[MES] + 0.05, n[RIP]); ms = Math.max(ms, n[OAK]); mt = Math.max(mt, n[THK]); }
    const lone = noise(x0 / 5000, y0 / 5000, s0 + 15) > 0.15;
    // 1. wide crowned trees standing apart: the openings themselves, and outliers beyond the grove's edge
    if (ms > -0.42) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const rnd = rng(i * 4 + a, j * 4 + b, s0 + 20), x = x0 + (a + rnd()) * 64, y = y0 + (b + rnd()) * 64, t = rnd(); field(x, y, f);
      const o = f[OAK], clump = smooth(-0.15, 0.45, noise(x / 210, y / 210, s0 + 21));
      const p = smooth(-0.24, 0.02, o) * (0.12 + 0.75 * clump) * (1 - 0.5 * smooth(0.2, 0.5, o)) + (lone ? 0.025 * smooth(-0.42, -0.2, o) : 0);
      if (t > p || f[WET] > 0.6 || f[MES] > 0.1) continue;
      let sp = rnd() < 0.80 ? S.burOak : rnd() < 0.6 ? S.whiteOak : S.blackOak;
      if (!ok(x, y, 12)) continue;
      const q = make(x, y, sp, 1, rnd); q.pr = 100 + q.r + rnd(); out.push(q);
    }
    // 2. closed groves, river timber
    const M = 12, C = T / M;
    if (mw > 0) for (let a = 0; a < M; a++) for (let b = 0; b < M; b++) {
      const rnd = rng(i * M + a, j * M + b, s0 + 30), x = x0 + (a + rnd()) * C, y = y0 + (b + rnd()) * C, t = rnd(); if (t > 0.96) continue; field(x, y, f);
      const rag = 0.10 * noise(x / 75, y / 75, s0 + 31), oak = smooth(0.04, 0.42, f[OAK] + rag), mes = smooth(0, 0.25, f[MES] + rag);
      const knot = smooth(-0.45, 0.35, noise(x / 120, y / 120, s0 + 32));
      const p = Math.max(oak * (0.45 + 0.35 * oak) * knot, mes * 0.95, f[RIP] * 0.95 * (0.35 + 0.65 * knot));
      if (t > p || (f[WET] > 0.8 && f[RIP] < 0.05)) continue;
      const d = B.water(x, y).d, sp = species(f, d, rnd, x, y); if (!ok(x, y, sp === S.willow ? 1.5 : 5)) continue;
      const q = make(x, y, sp, clamp(0.55 - 0.9 * Math.max(oak, mes) + (f[RIP] > 0.03 ? 0.2 : 0), 0, 0.5), rnd); q.pr = q.r + rnd() * 3; out.push(q);
    }
    // 3. red cedar: rare, steep dry sandy bluffs where fire has nothing to climb
    if (mw > -0.6) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
      const rnd = rng(i * 4 + a, j * 4 + b, s0 + 40); if (rnd() > 0.30) continue;
      const x = x0 + (a + rnd()) * 64, y = y0 + (b + rnd()) * 64, w = B.water(x, y); if (w.d < 8 || w.d > 900) continue;
      const g = B.ground(x, y); if (g.slope < 0.17 || g.wet > 0.5 || g.sand + g.slope < 0.55 || noise(x / 300, y / 300, s0 + 41) < 0) continue;
      if (!ok(x, y, 8)) continue; const q = make(x, y, S.redCedar, rnd() * 0.5, rnd); q.pr = q.r + rnd(); out.push(q);
    }
    // 4. shrubs
    const N = 28, D = T / N;
    if (mt > 0.03) for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
      const t = hash(i * N + a, j * N + b, s0 + 50); if (t > mt * 0.6) continue;
      const rnd = rng(i * N + a, j * N + b, s0 + 51), x = x0 + (a + rnd()) * D, y = y0 + (b + rnd()) * D; field(x, y, f);
      if (t > 0.6 * f[THK] * smooth(-0.1, 0.35, noise(x / 60, y / 60, s0 + 52) + 0.25)) continue;
      const k = noise(x / 240, y / 240, s0 + 53), sp = f[WET] > 0.52 || f[RIP] > 0.12 ? S.dogwood : k > 0.18 && f[WET] < 0.45 ? S.sumac : S.hazel;
      if (!ok(x, y, 2)) continue; const q = make(x, y, sp, 0.5, rnd); q.pr = -100 + q.h + rnd(); out.push(q);
    }
    return cands.set(key, out);
  }

  // A candidate stands if no bigger candidate wants the same room. Looks only at candidates (never at who survived), so the answer is local.
  function tile(i, j) {
    const key = KEY(i, j), c = done.get(key); if (c) return c;
    const own = candidates(i, j), out = []; if (!own.length) return done.set(key, out);
    const M = 60, G = 47, W = 8, x0 = i * T - M, y0 = j * T - M, g = Array.from({ length: W * W }, () => []);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of candidates(i + a, j + b)) { const u = Math.floor((q.x - x0) / G), v = Math.floor((q.y - y0) / G); if (u >= 0 && v >= 0 && u < W && v < W) g[v * W + u].push(q); }
    for (const q of own) {
      const u = Math.floor((q.x - x0) / G), v = Math.floor((q.y - y0) / G), sh = speciesInfo[q.sp].shrub; let keep = true;
      for (let b = Math.max(0, v - 1); keep && b <= v + 1 && b < W; b++) for (let a = Math.max(0, u - 1); keep && a <= u + 1 && a < W; a++) for (const o of g[b * W + a]) {
        if (o.pr <= q.pr || o === q) continue; const osh = speciesInfo[o.sp].shrub;
        const need = sh ? (osh ? 0.75 * (q.r + o.r) : 5 + 0.1 * o.r) : Math.min(46, Math.max(9, (q.open > 0.9 && o.open > 0.9 ? 0.78 : 0.62) * (q.r + o.r)));
        const dx = o.x - q.x, dy = o.y - q.y; if (dx * dx + dy * dy < need * need) { keep = false; break; }
      }
      if (keep) out.push(q);
    }
    return done.set(key, out);
  }

  function trees(x0, y0, x1, y1) {
    const out = [];
    for (let j = Math.floor(y0 / T); j * T < y1; j++) for (let i = Math.floor(x0 / T); i * T < x1; i++) for (const q of tile(i, j)) if (q.x >= x0 && q.x < x1 && q.y >= y0 && q.y < y1) out.push(q);
    return out;
  }

  const cf = new Float64Array(F);
  function cover(x, y) {
    const f = field(x, y, cf), near = f[DST] < 200, d = near ? B.water(x, y).d : f[DST], clear = R.clear(x, y);
    if (d < 0) { const reed = f[SHL] < 2 ? smooth(-14, -2, d) * smooth(0.05, 0.4, noise(x / 130, y / 130, s0 + 60) + 0.25) : 0; return { tall: 0, short: 0, sedge: 0, reed, forb: 0, bare: 1 - reed }; }
    const n1 = noise(x / 90, y / 90, s0 + 61), n2 = noise(x / 23, y / 23, s0 + 62), wet = f[WET] + 0.05 * n1 + 0.03 * n2, shade = f[WOOD], sand = f[SAND];
    let reed = smooth(0.76, 0.88, wet) * smooth(-0.35, 0.25, n1 + 0.4 * n2) + (near ? 0.5 * smooth(16, 2, d) * smooth(0, 0.5, n1) : 0);
    let sedge = smooth(0.58, 0.72, wet) * (1 - 0.75 * reed), dry = smooth(0.34, 0.16, wet + 0.06 * n2);
    let tall = (1 - smooth(0.62, 0.78, wet)) * (1 - 0.75 * dry) * (1 - 0.8 * shade), short = (0.75 * dry + 0.55 * shade) * (1 - smooth(0.6, 0.75, wet));
    let forb = 0.16 * smooth(0.05, 0.6, noise(x / 38, y / 38, s0 + 63)) * (1 - shade) * (1 - reed);
    let bare = 0.04 + 0.35 * sand * dry * smooth(0, 0.5, n2 + 0.2) + 0.28 * shade + (near ? 0.8 * smooth(9, 0, d) * smooth(-0.2, 0.3, n2 - reed) : 0);
    // verge: short grass coming up from the shoulder, the tall growth only well clear of it
    if (clear < 1) { const v = 1 - smooth(0.55, 1, clear), b = 1 - smooth(0, 0.3, clear); tall *= 1 - v; reed *= 1 - v; sedge *= 1 - v; forb *= 1 - 0.7 * v; short = short * (1 - v) + v; short *= 1 - b; forb *= 1 - b; bare = bare * (1 - v) + b + 0.05; }
    const t = tall + short + sedge + reed + forb + bare || 1;
    return { tall: tall / t, short: short / t, sedge: sedge / t, reed: reed / t, forb: forb / t, bare: bare / t };
  }
  // 0..1 how closed the tree cover is overhead: for darkening ground, leaf litter, sound
  const canopy = (x, y) => field(x, y, cf)[WOOD];
  return { trees, cover, canopy, speciesInfo };
}

/* ============ Trees and plants of Past Cary ================================================================================= */
// Draws what plants.js places: branching stand-in trees (full, reduced, baked impostor), and near grass. Placement stays in plants.js.
// createCover({THREE, scene, B, R, P, quality, renderer?, treeSet?, castShadow?}) -> {update(cx,cy,cz,origin,dt,time), rebase(dx,dy), stats(), dispose(), settle()}
// treeSet = {species:[{name?, height, lods:[{geometry, material, distance}]}]} (in speciesInfo order unless `name` is given) replaces the stand-in for those species.

const QUALITY = {
  low:    { r1: 80,  r2: 260, far: 7000,  tri0: 90000,  tri1: 170000, tile: 96,  detail: 0.55, base: 0.10, near: 80,  grass: 200 },
  medium: { r1: 130, r2: 420, far: 10000, tri0: 220000, tri1: 330000, tile: 128, detail: 1.05, base: 0.17, near: 105, grass: 270 },
  high:   { r1: 180, r2: 600, far: 14000, tri0: 500000, tri1: 700000, tile: 160, detail: 1.7,  base: 0.24, near: 130, grass: 340 },
};

// Mean linear colour of the ground cover, so a terrain mesh can match the grass where the blades fade out.
const GC = { tall: [0.150, 0.140, 0.047], short: [0.185, 0.160, 0.066], sedge: [0.090, 0.125, 0.032], reed: [0.095, 0.105, 0.036], forb: [0.200, 0.160, 0.050], bare: [0.150, 0.112, 0.072] };
function coverTint(c, out = [0, 0, 0]) { out[0] = out[1] = out[2] = 0; for (const k in GC) for (let i = 0; i < 3; i++) out[i] += GC[k][i] * c[k]; return out; }

// ---------------------------------------------------------------- textures drawn on canvas
const canvas = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// leaf outline drawn from the origin along +y, length 1
const LEAF = {
  lobed(g, n, deep) { g.moveTo(0, 0); for (let s = 1; s >= -1; s -= 2) { const P = []; for (let i = 0; i < n; i++) { const t = 0.16 + 0.78 * (i + 0.5) / n, w = 0.36 * Math.sin(Math.PI * Math.pow(t, 0.75)) + 0.05; P.push([w * s, t + 0.05], [w * s * (1 - deep), t + 0.5 * 0.78 / n]); } if (s < 0) P.reverse(); if (s < 0) g.lineTo(0, 1); let q = null; for (const p of P) { if (q) g.quadraticCurveTo(q[0], q[1], (q[0] + p[0]) / 2, (q[1] + p[1]) / 2); else g.lineTo(p[0], p[1]); q = p; } if (s > 0) g.lineTo(0, 1); } g.closePath(); },
  oval(g, w) { g.moveTo(0, 0); g.bezierCurveTo(w, 0.15, w * 0.9, 0.75, 0, 1); g.bezierCurveTo(-w * 0.9, 0.75, -w, 0.15, 0, 0); },
  delta(g) { g.moveTo(0, 0.1); g.lineTo(0.38, 0.14); g.quadraticCurveTo(0.42, 0.45, 0, 1); g.quadraticCurveTo(-0.42, 0.45, -0.38, 0.14); g.closePath(); },
  heart(g) { g.moveTo(0, 0.08); g.bezierCurveTo(0.25, -0.1, 0.6, 0.25, 0.35, 0.6); g.quadraticCurveTo(0.2, 0.85, 0, 1); g.quadraticCurveTo(-0.2, 0.85, -0.35, 0.6); g.bezierCurveTo(-0.6, 0.25, -0.25, -0.1, 0, 0.08); },
  palm(g, deep) { const tips = [[-0.42, 0.2], [-0.52, 0.62], [0, 1], [0.52, 0.62], [0.42, 0.2]]; g.moveTo(0, 0); tips.forEach(([x, y], i) => { g.lineTo(x, y); if (i < 4) { const n = tips[i + 1], k = 1 - deep; g.lineTo((x + n[0]) / 2 * k, 0.32 + ((y + n[1]) / 2 - 0.32) * k); } }); g.closePath(); },
};
const FOL = [ // drawn colours (sRGB hsl), leaf size in px of a 256 px sprig, outline
  { h: 72, s: 34, l: 30, z: 40, n: 64, f: g => LEAF.lobed(g, 4, 0.45) }, { h: 78, s: 34, l: 32, z: 38, n: 66, f: g => LEAF.lobed(g, 4, 0.6) }, { h: 84, s: 38, l: 26, z: 38, n: 66, f: g => LEAF.palm(g, 0.45) },
  { h: 80, s: 38, l: 36, z: 27, n: 100, f: g => LEAF.delta(g) }, { h: 84, s: 36, l: 29, z: 27, n: 115, f: g => LEAF.oval(g, 0.36) }, { h: 86, s: 26, l: 37, z: 34, n: 78, f: g => LEAF.palm(g, 0.62) },
  { h: 78, s: 28, l: 33, z: 34, n: 150, strand: 1, f: g => LEAF.oval(g, 0.13) }, { h: 86, s: 44, l: 29, z: 36, n: 80, f: g => LEAF.palm(g, 0.4) }, { h: 82, s: 40, l: 33, z: 36, n: 72, f: g => LEAF.heart(g) },
  { h: 74, s: 42, l: 33, z: 54, n: 38, comp: 3, f: g => LEAF.oval(g, 0.3) }, { h: 96, s: 20, l: 23, z: 20, n: 210, needle: 1, f: g => LEAF.oval(g, 0.16) }, { h: 78, s: 34, l: 34, z: 40, n: 58, f: g => LEAF.heart(g) },
  { h: 84, s: 28, l: 34, z: 38, n: 64, f: g => LEAF.oval(g, 0.34) }, { h: 70, s: 44, l: 34, z: 76, n: 24, comp: 7, f: g => LEAF.oval(g, 0.24) },
];
/** the twigs of one sprig of a tree, in px of its 256 px picture: a stem, side twigs to the left and right, and short ones on those. Open sky stays between them */
function twigsOf(k) {
  const r = rng(k, 3, 78), L = [], add = (x, y, a, len, bend, w, from) => { const t = { a, len, w, from, dir: u => a + bend * u, at: u => { const m = a + bend * u * 0.5; return [x + Math.sin(m) * len * u, y - Math.cos(m) * len * u]; } }; L.push(t); return t; };
  const main = add(128, 252, (r() - 0.5) * 0.12, 214, (r() - 0.5) * 0.3, 3.2, 0.42);
  for (let j = 0; j < 8; j++) {
    const u = 0.2 + 0.72 * (j + 0.35 * r()) / 8, side = j % 2 ? 1 : -1, [x, y] = main.at(u), a = main.dir(u) + side * (1.12 - 0.5 * u + 0.22 * (r() - 0.5)), len = (122 - 66 * u) * (0.8 + 0.35 * r()), t = add(x, y, a, len, -side * (0.25 + 0.35 * r()), 2.1, 0.24);
    for (let q = 0; q < (len > 78 ? 3 : 2); q++) { const v = 0.34 + 0.24 * q + 0.1 * r(), s = q % 2 ? side : -side, [X, Y] = t.at(v); add(X, Y, t.dir(v) + s * (0.75 + 0.3 * r()), len * (0.42 - 0.08 * q) * (0.8 + 0.4 * r()), 0, 1.4, 0.2); }
  }
  let sum = 0; for (const t of L) L.sum = sum += t.end = t.len * (1 - t.from) + 14, t.end = sum; return L;
}
/** a leaf somewhere along those twigs, mostly toward their ends: [x, y, direction, dice] */
function leafOn(twigs, r) {
  const n = r() * twigs.sum, t = twigs.find(q => n <= q.end) || twigs[0], u = t.from + (1 - t.from) * Math.pow(r(), 0.75), tipmost = u > 0.93, side = r() < 0.5 ? -1 : 1, [x, y] = t.at(u);
  return [x + (r() - 0.5) * 4, y + (r() - 0.5) * 4, t.dir(u) + (tipmost ? (r() - 0.5) * 0.9 : side * (0.7 + 0.6 * r())), r()];
}
function drawSprig(g, F, k, fine) { // fine: the same sprig seen from further off, more and smaller leaves, for the big cards of the reduced trees
  const r = rng(k, fine ? 4 : 3, 77), base = [128, 250], P = [], zs = fine ? 0.40 : 0.62, cnt = Math.round(F.n * (fine ? 4.6 : 2.3) * (F.strand || F.needle ? 0.7 : 1));
  const lobes = Array.from({ length: 5 }, () => 0.78 + 0.3 * r()), twigs = k < 10 && !F.strand && !F.needle ? twigsOf(k) : null;
  for (let i = 0; i < cnt; i++) {
    if (F.strand) { const s = i % 9, u = r(); P.push([26 + s * 25 + 12 * Math.sin(u * 5 + s), 246 - u * (150 + 90 * ((s * 7 % 5) / 5)), Math.PI + 0 + (r() - 0.5) * 0.9, u]); continue; }
    if (twigs) { P.push(leafOn(twigs, r)); continue; }
    const a = r() * Math.PI * 2, L = a / (Math.PI * 2) * 5, li = Math.floor(L), e = lerp(lobes[li % 5], lobes[(li + 1) % 5], L - li), q = Math.sqrt(r()) * 104 * e, x = 128 + q * Math.cos(a), y = 122 + q * Math.sin(a) * 1.04;
    P.push([x, y, Math.atan2(x - base[0], base[1] - y) + (r() - 0.5) * 1.7, r()]);
  }
  g.strokeStyle = `hsl(${F.h - 40} 22% 22%)`; g.lineCap = 'round';
  if (twigs) for (const t of twigs) { g.lineWidth = t.w; g.beginPath(); g.moveTo(...t.at(0)); for (let u = 0.1; u <= 1.001; u += 0.1) g.lineTo(...t.at(u)); g.stroke(); }
  else if (!F.strand) for (let i = 0; i < 13; i++) { const p = P[i * 3 % P.length]; g.lineWidth = 1.6 + r() * 1.6; g.beginPath(); g.moveTo(...base); g.quadraticCurveTo(128 + (p[0] - 128) * 0.25, lerp(250, p[1], 0.6), p[0], p[1]); g.stroke(); }
  else for (let s = 0; s < 9; s++) { g.lineWidth = 1.5; g.beginPath(); g.moveTo(26 + s * 25, 252); for (let u = 0; u <= 1; u += 0.1) g.lineTo(26 + s * 25 + 12 * Math.sin(u * 5 + s), 246 - u * (150 + 90 * ((s * 7 % 5) / 5))); g.stroke(); }
  P.forEach((p, i) => {
    const t = i / P.length, z = F.z * zs * (0.75 + 0.5 * p[3]), l = F.l * (0.62 + 0.52 * t) * (0.9 + 0.2 * r()), h = F.h + (r() - 0.5) * 16;
    g.save(); g.translate(p[0], p[1]); g.rotate(p[2]); if (!F.strand) g.scale(0.72 + 0.28 * r(), 1); g.scale(z, -z); g.translate(0, F.strand ? 0 : -0.3);
    const one = () => { g.beginPath(); F.f(g); g.fillStyle = `hsl(${h} ${F.s}% ${l}%)`; g.fill(); g.lineWidth = 0.04; g.strokeStyle = `hsl(${h - 6} ${F.s}% ${l * 1.18}%)`; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 0.92); g.stroke(); };
    if (F.comp) { const n = F.comp; for (let j = 0; j < n; j++) for (const s of [-1, 1]) { g.save(); g.translate(0, (j + 0.3) / n * 0.85); g.rotate(s * (F.comp > 4 ? -1.05 : -0.85)); g.scale(F.comp > 4 ? 0.36 : 0.52, F.comp > 4 ? 0.36 : 0.52); one(); g.restore(); } g.save(); g.translate(0, 0.72); g.scale(0.5, 0.5); one(); g.restore(); } else one();
    g.restore();
  });
}
const HEADS = 8; // grass and flower heads, one 128 px cell each, stem enters at the bottom centre
function drawHeads(g) {
  const r = rng(5, 5, 5), line = (x0, y0, x1, y1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (x1 - x0) * 0.1, (y0 + y1) / 2, x1, y1); g.stroke(); };
  const dot = (x, y, a, b, c, t = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, t, 0, 7); g.fill(); };
  const cell = (i, f) => { g.save(); g.translate(i * 128, 0); g.beginPath(); g.rect(2, 2, 124, 125); g.clip(); f(); g.restore(); };
  cell(0, () => { for (const [x, y] of [[26, 22], [66, 6], [100, 26]]) { line(64, 100, x, y, 5, '#6b4436'); for (let t = 0.15; t < 1; t += 0.05) dot(64 + (x - 64) * t + (r() - 0.5) * 9, 100 + (y - 100) * t, 2.2, 6, r() < 0.5 ? '#7d5140' : '#93694a', (x - 64) / 90); } line(64, 128, 64, 98, 4, '#7a5138'); }); // big bluestem, turkey foot
  cell(1, () => { line(64, 128, 64, 20, 4, '#9a7434'); for (let i = 0; i < 95; i++) { const t = r(), w = 17 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.1)), 0.8) * (0.7 + 0.5 * Math.sin(t * 40)), q = (r() - 0.5) * 2; dot(64 + q * w, 120 - t * 112, 1.5, 6.5, `hsl(${32 + r() * 9} 40% ${36 + r() * 16}%)`, q * 0.5); } }); // Indian grass
  cell(2, () => { line(64, 128, 64, 10, 2.5, '#a08a58'); for (let i = 0; i < 40; i++) { const t = i / 40, s = i % 2 ? 1 : -1, y = 112 - t * 100, w = 34 * (1 - t) * (0.6 + 0.5 * r()); line(64, y, 64 + s * w, y - 14, 1.6, '#a99461'); dot(64 + s * w, y - 14, 2.4, 3.4, '#b7a272'); dot(64 + s * w * 0.6, y - 9, 2.2, 3, '#a08a58'); } }); // dropseed
  cell(3, () => { line(64, 128, 64, 6, 4, '#94854f'); for (let i = 0; i < 11; i++) { const s = i % 2 ? 1 : -1, y = 116 - i * 9.5; for (let j = 0; j < 9; j++) dot(64 + s * (5 + j * 2.6), y - j * 2.7, 2.6, 5, `hsl(44 36% ${42 + r() * 14}%)`, s * 0.75); } }); // cordgrass
  cell(4, () => { line(64, 128, 66, 30, 3, '#6d7337'); for (const [x, y] of [[66, 20], [48, 44], [84, 52], [54, 74]]) dot(x, y, 7, 15, '#7e7440', (x - 64) / 60); }); // sedge
  cell(5, () => { line(64, 128, 64, 4, 5, '#8b8448'); g.fillStyle = '#4e3220'; g.beginPath(); g.roundRect(55, 38, 18, 74, 9); g.fill(); g.fillStyle = '#6a4630'; g.fillRect(58, 44, 4, 62); }); // cattail
  cell(6, () => { line(64, 128, 64, 24, 4, '#5c6a34'); for (let i = 0; i < 26; i++) { const t = r(), s = r() < 0.5 ? 1 : -1; line(64, 112 - t * 60, 64 + s * 44 * (1 - t * 0.6), 74 - t * 58, 2, '#66703a'); } for (let i = 0; i < 210; i++) { const t = r(), s = (r() - 0.5) * 2; dot(64 + s * 52 * (1 - t * 0.62), 80 - t * 66 - 8 * (1 - Math.abs(s)), 2.2, 2.6, `hsl(${45 + r() * 7} 62% ${36 + r() * 14}%)`); } }); // goldenrod
  cell(7, () => { for (const [x, y, R] of [[34, 40, 22], [88, 30, 24], [64, 68, 20]]) { line(64, 128, x, y, 3, '#55633a'); for (let a = 0; a < 14; a++) { const t = a / 14 * 6.283; dot(x + Math.cos(t) * R * 0.62, y + Math.sin(t) * R * 0.5, R * 0.42, 3.2, `hsl(${268 + r() * 16} 34% ${56 + r() * 14}%)`, t); } dot(x, y, R * 0.28, R * 0.24, '#c49a34'); } }); // aster
}
// canvas -> texture with hand built mips: colour averaged by alpha, and alpha rescaled so each cell keeps its coverage at distance
function atlasTexture(THREE, cv, cw, ch) {
  let w = cv.width, h = cv.height, src = cv.getContext('2d').getImageData(0, 0, w, h).data, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) d.set(src.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  const lin = new Float32Array(256); for (let i = 0; i < 256; i++) lin[i] = Math.pow(i / 255, 2.2);
  { // fill clear pixels with the cell's mean colour so filtering never pulls in black
    for (let cy = 0; cy < h; cy += ch) for (let cx = 0; cx < w; cx += cw) { let r = 0, g = 0, b = 0, n = 0; for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) { const i = (y * w + x) * 4; if (d[i + 3] > 200) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } } if (!n) continue; r /= n; g /= n; b /= n; for (let y = cy; y < cy + ch; y++) for (let x = cx; x < cx + cw; x++) { const i = (y * w + x) * 4, a = d[i + 3] / 255; if (a < 1) { d[i] = lerp(r, d[i], a); d[i + 1] = lerp(g, d[i + 1], a); d[i + 2] = lerp(b, d[i + 2], a); } } } }
  const mips = [{ data: d, width: w, height: h }], cov = {}; let raw = d, W = cw, H = ch;
  const count = (a, w, x0, y0, W, H, k) => { let n = 0; for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + W; x++) if (a[(y * w + x) * 4 + 3] * k > 115) n++; return n / (W * H); };
  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), o = new Uint8Array(nw * nh * 4), sx = w > 1 ? 1 : 0, sy = h > 1 ? 1 : 0;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { let r = 0, g = 0, b = 0, A = 0; for (let q = 0; q < 4; q++) { const i = (((y << sy) + (q >> 1) * sy) * w + (x << sx) + (q & 1) * sx) * 4, a = raw[i + 3] + 1; r += lin[raw[i]] * a; g += lin[raw[i + 1]] * a; b += lin[raw[i + 2]] * a; A += a; } const i = (y * nw + x) * 4, e = 1 / 2.2; o[i] = 255 * Math.pow(r / A, e); o[i + 1] = 255 * Math.pow(g / A, e); o[i + 2] = 255 * Math.pow(b / A, e); o[i + 3] = A / 4 - 1; }
    raw = o; w = nw; h = nh; W >>= 1; H >>= 1; const fin = o.slice();
    if (W >= 2 && H >= 2) for (let cy = 0, c = 0; cy < h; cy += H) for (let cx = 0; cx < w; cx += W, c++) { const want = cov[c] ?? (cov[c] = count(d, cv.width, cx / W * cw, cy / H * ch, cw, ch, 1)); let lo = 0.5, hi = 6; for (let q = 0; q < 9; q++) { const m = (lo + hi) / 2; if (count(o, w, cx, cy, W, H, m) < want) lo = m; else hi = m; } for (let y = cy; y < cy + H; y++) for (let x = cx; x < cx + W; x++) { const i = (y * w + x) * 4 + 3; fin[i] = Math.min(255, o[i] * hi); } }
    mips.push({ data: fin, width: w, height: h });
  }
  const t = new THREE.DataTexture(d, cv.width, cv.height, THREE.RGBAFormat); t.mipmaps = mips; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function barkTexture(THREE) { // wraps both ways: vertical furrows broken into plates. r = albedo factor, g = moss
  const W = 128, H = 256, d = new Uint8Array(W * H * 4), n = (x, y, px, py, s) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = (i, j) => rng((X + i) % px, (Y + j) % py, s)(); return lerp(lerp(a(0, 0), a(1, 0), u), lerp(a(0, 1), a(1, 1), u), v); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / W, v = y / H, wob = n(u * 4, v * 6, 4, 6, 1) * 0.9, a = Math.abs(n((u * 10 + wob) % 10, v * 5, 10, 5, 2) * 2 - 1), b = Math.abs(n(u * 14, v * 22, 14, 22, 3) * 2 - 1), k = clamp(0.30 + 0.62 * Math.pow(a, 0.6) * (0.62 + 0.38 * Math.sqrt(b)) + 0.16 * (n(u * 60, v * 90, 60, 90, 4) - 0.5), 0, 1), i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = k * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---------------------------------------------------------------- tree models (feet, at reference height H; y up; base at 0)
// env(t): crown half width (0..1) at height t of the crown. base: crown starts at this share of H. lead: how far the trunk runs through the crown.
const dome = (m, lo = 0.35) => t => { const q = t < m ? (m - t) / m : (t - m) / (1 - m); return t < m ? lo + (1 - lo) * Math.sqrt(Math.max(0, 1 - q * q)) : Math.sqrt(Math.max(0, 1 - Math.pow(q, 2.2))); };
// branch: the kinds whose trunk, limbs and forks are laid out by lib/tree-branching.js. The willow, the cedar and the shrubs grow by themselves toward the light.
const OAK_LIMBS = { stem: 0.71, widths: [0.88, 1, 0.95, 0.73, 0.31], arch: 0.094, forkLift: 0.76, lift: 0.52, droop: 0.24, bend: 0.33, twist: 0.95, uneven: 0.75, heavy: 1.35, limbs: 16, forks: 8, shoots: 8 };
const HABIT = [ // species index, variant list
  [{ H: 56, R: 32, branch: OAK_LIMBS, base: 0.17, env: dome(0.36, 0.6), lead: 0.25, trunk: 1.75, crook: 0.62, up: 0.02, lobes: 26, card: 5.4 }, { H: 56, R: 29, branch: { ...OAK_LIMBS, limbs: 17, twist: 0.85, uneven: 0.8 }, base: 0.21, env: dome(0.42, 0.5), lead: 0.32, trunk: 1.6, crook: 0.7, up: 0.05, lobes: 21, card: 5.2, skew: 0.2 }, { H: 60, R: 21, branch: { ...OAK_LIMBS, stem: 0.78, lift: 0.6, limbs: 17, forks: 8, shoots: 7 }, base: 0.36, env: dome(0.5, 0.45), lead: 0.45, trunk: 1.15, crook: 0.55, up: 0.1, lobes: 16, card: 5 }],
  [{ H: 68, R: 29, branch: { stem: 0.72, widths: [0.94, 1, 0.93, 0.76, 0.36], arch: 0.13, forkLift: 0.61, lift: 0.64, droop: 0.22, bend: 0.27, twist: 0.68, limbs: 18, forks: 8, shoots: 7 }, base: 0.24, env: dome(0.45, 0.5), lead: 0.4, trunk: 1.65, crook: 0.4, up: 0.08, lobes: 24, card: 5.2 }, { H: 72, R: 19.5, branch: { stem: 0.8, widths: [0.9, 1, 0.95, 0.76, 0.34], arch: 0.1, forkLift: 0.75, lift: 0.64, droop: 0.2, bend: 0.25, twist: 0.6, limbs: 18, forks: 7, shoots: 7 }, base: 0.42, env: dome(0.55, 0.4), lead: 0.55, trunk: 1.15, crook: 0.35, up: 0.15, lobes: 16, card: 4.9 }],
  [{ H: 58, R: 17.5, branch: { stem: 0.78, widths: [1.03, 0.99, 0.85, 0.63, 0.26], arch: 0.1, forkLift: 0.93, lift: 0.48, droop: 0.25, bend: 0.5, twist: 0.7, limbs: 18, forks: 7, shoots: 7 }, base: 0.33, env: dome(0.5, 0.5), lead: 0.6, trunk: 1.0, crook: 0.5, up: 0.08, lobes: 15, card: 4.6, skew: 0.15 }],
  [{ H: 86, R: 24, branch: { stem: 0.86, widths: [0.61, 0.96, 0.86, 0.51, 0.17], arch: 0.085, forkLift: 0.9, lift: 0.61, droop: 0.24, bend: 0.25, twist: 0.45, limbs: 21, forks: 7, shoots: 7 }, base: 0.26, env: dome(0.6, 0.4), lead: 0.5, trunk: 2.0, crook: 0.35, up: 0.22, lobes: 20, card: 5.6 }, { H: 90, R: 21, branch: { stem: 0.88, widths: [0.66, 0.96, 0.9, 0.55, 0.2], arch: 0.07, forkLift: 1, lift: 0.68, droop: 0.2, bend: 0.3, twist: 0.5, limbs: 20, forks: 7, shoots: 7 }, base: 0.38, env: dome(0.62, 0.35), lead: 0.62, trunk: 1.7, crook: 0.35, up: 0.2, lobes: 17, card: 5.4, skew: 0.2 }],
  [{ H: 76, R: 28, branch: { stem: 0.68, widths: [0.7, 0.95, 1, 0.8, 0.4], arch: 0.19, forkLift: 0.56, dome: 0.2, lift: 0.89, droop: 0.55, bend: 0.28, twist: 0.48, limbs: 18, forks: 8, shoots: 7 }, base: 0.30, env: t => t < 0.72 ? 0.18 + 0.82 * Math.pow(t / 0.72, 1.1) : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.72) / 0.28, 2))), lead: 0.08, trunk: 1.5, crook: 0.2, up: 0.3, lobes: 21, card: 5, droop: 0.35, fork: 3 }, { H: 78, R: 21, branch: { stem: 0.72, widths: [0.65, 0.95, 1, 0.8, 0.4], arch: 0.17, forkLift: 0.6, dome: 0.25, lift: 0.9, droop: 0.5, bend: 0.3, twist: 0.5, limbs: 17, forks: 8, shoots: 7 }, base: 0.38, env: t => t < 0.68 ? 0.22 + 0.78 * (t / 0.68) : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.68) / 0.32, 2))), lead: 0.1, trunk: 1.25, crook: 0.22, up: 0.3, lobes: 16, card: 4.8, droop: 0.3, fork: 2 }],
  [{ H: 66, R: 23, branch: { stem: 0.8, widths: [0.78, 0.97, 1, 0.76, 0.25], arch: 0.17, forkLift: 1.1, dome: 0.55, lift: 0.8, droop: 0.38, bend: 0.4, twist: 0.65, limbs: 18, forks: 8, shoots: 7 }, base: 0.2, env: dome(0.5, 0.45), lead: 0.15, trunk: 1.5, crook: 0.3, up: 0.2, lobes: 20, card: 4.9, fork: 3, droop: 0.15 }, { H: 70, R: 19, branch: { stem: 0.84, widths: [0.75, 0.97, 1, 0.76, 0.22], arch: 0.15, forkLift: 1.1, dome: 0.6, lift: 0.78, droop: 0.35, bend: 0.45, twist: 0.6, limbs: 18, forks: 7, shoots: 7 }, base: 0.34, env: dome(0.55, 0.4), lead: 0.4, trunk: 1.2, crook: 0.3, up: 0.2, lobes: 15, card: 4.8, fork: 2 }],
  [{ H: 36, R: 17, base: 0.18, env: dome(0.45, 0.6), lead: 0.1, trunk: 1.25, crook: 0.4, up: 0.1, lobes: 17, card: 5.2, fork: 3, droop: 1 }, { H: 34, R: 14, base: 0.15, env: dome(0.5, 0.5), lead: 0.2, trunk: 0.85, crook: 0.5, up: 0.1, lobes: 13, card: 4.8, fork: 2, droop: 1, skew: 0.35 }],
  [{ H: 74, R: 18.5, branch: { stem: 0.85, widths: [0.8, 1, 0.92, 0.68, 0.24], arch: 0.06, forkLift: 1, lift: 0.65, droop: 0.15, bend: 0.3, twist: 0.5, limbs: 21, forks: 7, shoots: 7 }, base: 0.34, env: dome(0.42, 0.6), lead: 0.75, trunk: 1.15, crook: 0.2, up: 0.2, lobes: 20, card: 4.9 }],
  [{ H: 72, R: 17.5, branch: { stem: 0.83, widths: [0.68, 0.94, 1, 0.68, 0.21], arch: 0.12, forkLift: 0.91, lift: 0.77, droop: 0.32, bend: 0.2, twist: 0.35, limbs: 20, forks: 7, shoots: 7 }, base: 0.36, env: dome(0.45, 0.5), lead: 0.8, trunk: 1.1, crook: 0.18, up: 0.12, lobes: 18, card: 5 }],
  [{ H: 66, R: 14, branch: { stem: 0.86, widths: [0.73, 0.94, 1, 0.71, 0.21], arch: 0.14, forkLift: 0.92, lift: 0.7, droop: 0.23, bend: 0.21, twist: 0.46, limbs: 20, forks: 6, shoots: 7 }, base: 0.36, env: dome(0.5, 0.5), lead: 0.8, trunk: 0.9, crook: 0.3, up: 0.02, lobes: 15, card: 4.8 }],
  [{ H: 22, R: 4.8, base: 0.05, env: t => Math.pow(1 - t, 0.8) * (t < 0.1 ? 0.6 + 4 * t : 1), lead: 0.95, trunk: 0.42, crook: 0.2, up: 0.15, lobes: 22, card: 2.1 }],
  [{ H: 8, R: 4.6, base: 0.12, env: dome(0.6, 0.5), stems: 7, trunk: 0.09, crook: 0.4, up: 0.2, lobes: 14, card: 1.9, lead: 0 }],
  [{ H: 7, R: 4.4, base: 0.12, env: dome(0.6, 0.55), stems: 8, trunk: 0.07, crook: 0.3, up: 0.25, lobes: 14, card: 1.7, lead: 0 }],
  [{ H: 10, R: 5.2, base: 0.45, env: dome(0.6, 0.5), stems: 5, trunk: 0.12, crook: 0.5, up: 0.25, lobes: 13, card: 2.6, lead: 0 }],
];
const BARK = [[0.20, 0.165, 0.13], [0.29, 0.26, 0.22], [0.12, 0.10, 0.085], [0.30, 0.26, 0.205], [0.22, 0.185, 0.15], [0.30, 0.27, 0.235], [0.215, 0.175, 0.125], [0.24, 0.215, 0.185], [0.23, 0.20, 0.165], [0.28, 0.25, 0.215], [0.27, 0.17, 0.12], [0.20, 0.155, 0.11], [0.24, 0.11, 0.08], [0.17, 0.12, 0.09]];
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function growTree(sp, vi) {
  if ((HABIT[sp][vi] || vi).branch) return branched(sp, vi);
  const S = HABIT[sp][vi], r = rng(sp, vi, 9001), H = S.H, R = S.R, y0 = S.base * H, CH = H - y0, step = Math.max(H / 44, 0.22), shrub = !!S.stems;
  const X = [], Y = [], Z = [], PA = [], add = (x, y, z, p) => { X.push(x); Y.push(y); Z.push(z); PA.push(p); return X.length - 1; };
  const sk = (S.skew || 0) * R, ska = r() * 6.283, cxAt = t => sk * t * Math.cos(ska), czAt = t => sk * t * Math.sin(ska);
  // a crown is a set of leafy masses held out on limbs, with sky between them, not one ball
  const lobes = []; for (let i = 0; i < S.lobes; i++) { const t = clamp((i + 0.5) / S.lobes + (r() - 0.5) * 0.12, 0.03, 0.95), a = i * 2.39996 + r() * 0.8, e = S.env(t) * R, q = (0.45 + 0.42 * Math.sqrt(r())) * e, s = (shrub ? 0.42 : sp === 10 ? 0.5 : 0.25 + 0.13 * r()) * R * (sp === 10 ? Math.max(0.3, S.env(t)) : 1); lobes.push([cxAt(t) + q * Math.cos(a), y0 + CH * (0.06 + 0.88 * t), czAt(t) + q * Math.sin(a), s]); }
  const A = []; for (const L of lobes) { const n = shrub ? 16 : 34; for (let i = 0; i < n; i++) { const u = nrm([r() - 0.5, r() - 0.5, r() - 0.5]), q = L[3] * Math.cbrt(r()); const p = [L[0] + u[0] * q, L[1] + u[1] * q * 0.62, L[2] + u[2] * q]; if (p[1] < y0 * 0.75) continue; A.push(p); } }
  let last = [];
  if (shrub) for (let s = 0; s < S.stems; s++) { const a = s / S.stems * 6.283 + r(), o = 0.35 * r() * R * 0.5; let x = Math.cos(a) * o, z = Math.sin(a) * o, p = add(x, -0.3, z, -1); for (let y = 0; y < Math.max(y0, step * 2); y += step) { x += Math.cos(a) * step * (0.2 + 0.3 * r()); z += Math.sin(a) * step * (0.2 + 0.3 * r()); p = add(x, y + step, z, p); } }
  else {
    let x = 0, z = 0, dx = (r() - 0.5) * 0.12, dz = (r() - 0.5) * 0.12, p = add(0, -0.8, 0, -1); const top = y0 + CH * S.lead; add(0, 0, 0, 0); p = 1;
    for (let y = 0; y < top; y += step) { const k = y > y0 ? 1 + S.crook : 0.6; dx = dx * 0.86 + (r() - 0.5) * 0.10 * k; dz = dz * 0.86 + (r() - 0.5) * 0.10 * k; x += dx * step + (cxAt(clamp((y - y0) / CH, 0, 1)) - x) * 0.03; z += dz * step + (czAt(clamp((y - y0) / CH, 0, 1)) - z) * 0.03; p = add(x, y + step, z, p); }
    if (S.fork) { const a0 = r() * 6.283; for (let k = 0; k < S.fork; k++) { const a = a0 + k / S.fork * 6.283 + (r() - 0.5) * 0.5, sl = 0.30 + 0.22 * r(); let q = p, fx = x, fz = z, fy = Y[p]; for (let y = 0; y < CH * 0.42; y += step) { fx += Math.cos(a) * sl * step + (r() - 0.5) * 0.2 * step; fz += Math.sin(a) * sl * step + (r() - 0.5) * 0.2 * step; fy += step * 0.93; q = add(fx, fy, fz, q); } } }
  }
  const nn = new Int32Array(A.length), nd = new Float64Array(A.length).fill(1e9), dead = new Uint8Array(A.length), kill = (step * 1.7) ** 2;
  const see = from => { for (let k = 0; k < A.length; k++) if (!dead[k]) { const a = A[k]; for (let i = from; i < X.length; i++) { const dx = a[0] - X[i], dy = a[1] - Y[i], dz = a[2] - Z[i], d = dx * dx + dy * dy + dz * dz; const e = (!shrub && Y[i] < y0 * 0.8) ? d * 4 : d; if (e < nd[k]) { nd[k] = e; nn[k] = i; } } if (nd[k] < kill) dead[k] = 1; } };
  see(shrub ? 0 : 2); const kids = new Uint8Array(20000);
  for (let it = 0; it < 90 && X.length < 2600; it++) {
    const ac = new Map(); for (let k = 0; k < A.length; k++) if (!dead[k]) { const i = nn[k], v = nrm([A[k][0] - X[i], A[k][1] - Y[i], A[k][2] - Z[i]]); const c = ac.get(i); if (c) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; } else ac.set(i, v); }
    if (!ac.size) break; const from = X.length;
    for (const [i, v] of ac) { if (kids[i] > 2) { for (let k = 0; k < A.length; k++) if (nn[k] === i) dead[k] = 1; continue; } nrm(v); const p = PA[i], q = p >= 0 ? nrm([X[i] - X[p], Y[i] - Y[p], Z[i] - Z[p]]) : [0, 1, 0]; const j = S.crook; nrm(v); v[0] = v[0] + q[0] * 0.45 + (r() - 0.5) * 1.3 * j; v[1] = v[1] + q[1] * 0.45 + (r() - 0.5) * 1.1 * j + S.up; v[2] = v[2] + q[2] * 0.45 + (r() - 0.5) * 1.3 * j; nrm(v); kids[i]++; add(X[i] + v[0] * step, Y[i] + v[1] * step, Z[i] + v[2] * step, i); }
    see(from);
  }
  const N = X.length, cnt = new Int32Array(N), main = new Int32Array(N).fill(-1); for (let i = N - 1; i >= 0; i--) { if (!cnt[i]) cnt[i] = 1; const p = PA[i]; if (p >= 0) { if (main[p] < 0 || cnt[i] > cnt[main[p]]) main[p] = i; cnt[p] += cnt[i]; } }
  for (let q = 0; q < 2; q++) for (let i = 1; i < N; i++) if (PA[i] >= 0 && main[i] >= 0) { const p = PA[i], m = main[i]; X[i] = X[i] * 0.5 + (X[p] + X[m]) * 0.25; Y[i] = Y[i] * 0.5 + (Y[p] + Y[m]) * 0.25; Z[i] = Z[i] * 0.5 + (Z[p] + Z[m]) * 0.25; }
  let mx = 1; for (let i = 0; i < N; i++) if (PA[i] < 0) mx = Math.max(mx, cnt[i]); const tip = shrub ? 0.02 : H * 0.0011, pw = Math.log(S.trunk / tip) / Math.log(Math.max(2, mx));
  const rad = i => tip * Math.pow(cnt[i], pw) * (shrub || Y[i] > y0 ? 1 : 1.08 - 0.08 * Y[i] / y0) * (shrub ? 1 : 1 + 0.55 * Math.exp(-Math.max(0, Y[i]) / (0.9 * S.trunk)));
  return { S, sp, X, Y, Z, PA, cnt, main, rad, lobes, y0, CH, N, shrub };
}

/** The same as growTree gives, laid out by lib/tree-branching.js. vi: a habit of the list, or one of its own. shoots: a leafy sprig each, in an order of which any first part covers the whole crown evenly */
function branched(sp, vi) {
  const S = HABIT[sp][vi] || vi, B = branchTree(S, 334 + sp * 101 + (S.seed ?? vi) * 13), N = B.X.length, y0 = S.base * S.H, cnt = new Int32Array(N);
  for (const s of B.shoots) cnt[s.node]++; for (let i = N - 1; i >= 0; i--) { cnt[i] = Math.max(1, cnt[i]); if (B.PA[i] >= 0) cnt[B.PA[i]] += cnt[i]; }
  const order = B.shoots.map((s, i) => [(i * 0.6180339887) % 1, s]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
  return { S, sp, X: B.X, Y: B.Y, Z: B.Z, PA: B.PA, cnt, main: Int32Array.from(B.main), rad: i => B.rad[i], lobes: B.boughs.map(b => [...b.p, Math.max(b.r, S.R * 0.2)]), y0, CH: S.H - y0, N, shrub: false, shoots: order };
}

/** the sprigs of a tree of lib/tree-branching.js: one card on every shoot, or the first `cards` of them, larger. anchor: the point of its card each corner is measured from */
function shootCards(T, L, out) {
  const { S, sp, lobes, y0, CH } = T, { pos, nor, uv, col, al, idx, node, anchor } = out, r = rng(sp, 77, 512), H = S.H, R = S.R, B = S.branch, n = L.cards ? Math.min(L.cards, T.shoots.length) : 0;
  const cy = y0 + CH * 0.42, cu = (sp % 4) / 8 + (L.scale > 1 ? 0.5 : 0), cv = 1 - (Math.floor(sp / 4) + 1) / 4, pad = 0.004, flex = p => clamp(Math.hypot(p[0], p[2]) / R * 0.7 + p[1] / H * 0.5, 0, 1.2);
  for (let q = 0; q < n; q++) {
    const s = T.shoots[q], bl = lobes[Math.floor(s.fork / B.forks)], z = S.card * (0.72 + 0.5 * r()), out3 = nrm([s.p[0], (s.p[1] - cy) * 0.6, s.p[2]]), l = nrm([...s.d]);
    const a = nrm([l[0] + (r() - 0.5) * 0.5, l[1] + (r() - 0.5) * 0.4, l[2] + (r() - 0.5) * 0.5]), f = [out3[0] * 0.5 + (r() - 0.5) * 1.4, 0.75 + (r() - 0.5) * 0.9, out3[2] * 0.5 + (r() - 0.5) * 1.4]; let b = cross(a, f); if (Math.hypot(...b) < 0.1) b = cross(a, [0.3, 0, 1]); nrm(b);
    const c = [0, 1, 2].map(j => s.p[j] + a[j] * z * 0.42), depth = Math.hypot(c[0] / R, (c[1] - cy) / (CH * 0.56), c[2] / R), un = clamp((c[1] - bl[1]) / (bl[3] * 0.62) * 0.5 + 0.5, 0, 1); // shaded inside the crown and under each leafy mass
    const ao = (0.52 + 0.48 * smooth(0.25, 0.95, depth)) * (0.70 + 0.30 * un) * (0.86 + 0.28 * r()) * 1.28, hue = (r() - 0.5) * 0.16, ph = r(), o0 = pos.length / 3, turned = r() < 0.5;
    for (let e = 0; e < 4; e++) {
      const u = e & 1, v = e >> 1, P = [0, 1, 2].map(j => c[j] + (b[j] * (u - 0.5) + a[j] * (v - 0.45)) * z * L.scale); pos.push(...P); anchor.push(...c);
      nor.push(...nrm([0, 1, 2].map(j => (P[j] - bl[j]) / bl[3] * 0.75 + (P[j] - (j === 1 ? cy : 0)) / (j === 1 ? CH * 0.5 : R) * 0.75 + (j === 1 ? 0.28 : 0)))); uv.push(cu + pad + (turned ? 1 - u : u) * (0.125 - 2 * pad), cv + pad + v * (0.25 - 2 * pad));
      col.push(ao * (1 + hue), ao, ao * (1 - hue)); al.push(1, ph, flex(P) + 0.15 * v); node[pos.length / 3 - 1] = s.node;
    }
    idx.push(o0, o0 + 1, o0 + 2, o0 + 2, o0 + 1, o0 + 3);
  }
}

function treeMesh(T, L) { // L: {thr, skip, sides, cards, scale}
  const { S, sp, X, Y, Z, PA, cnt, main, rad, lobes, y0, CH, N } = T, pos = [], nor = [], uv = [], col = [], al = [], idx = [], node = [], anchor = [], r = rng(sp, L.cards, 512), bk = BARK[sp], H = S.H, R = S.R;
  const flex = (x, y, z) => clamp((Math.hypot(x, z) / R * 0.7 + y / H * 0.5), 0, 1.2);
  const starts = []; for (let i = 0; i < N; i++) if (PA[i] < 0 || main[PA[i]] !== i) starts.push(i);
  for (const s of starts) {
    const r0 = rad(s); if (r0 < L.thr) continue; const ch = [], p0 = PA[s]; if (p0 >= 0) ch.push([X[p0], Y[p0], Z[p0], Math.min(rad(p0) * 0.8, r0 * 1.25)]);
    let i = s, k = 0; while (i >= 0) { const n = main[i]; if (k % L.skip === 0 || n < 0 || (Y[i] < y0 * 0.2 && !T.shrub)) ch.push([X[i], Y[i], Z[i], n < 0 ? 0.01 : rad(i)]); if (rad(i) < L.thr * 0.6) break; i = n; k++; } if (ch.length < 2) continue;
    const sd = r0 > 0.8 ? L.sides : r0 > 0.28 ? Math.max(3, L.sides - 2) : 3, rep = Math.max(1, Math.round(r0 * 1.6)); let u = [1, 0, 0], V = 0, base = pos.length / 3;
    for (let q = 0; q < ch.length; q++) {
      const a = ch[Math.max(0, q - 1)], b = ch[Math.min(ch.length - 1, q + 1)], c = ch[q], d = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); let w = cross(d, u); if (Math.hypot(...w) < 0.1) w = cross(d, [0, 0, 1]); nrm(w); u = nrm(cross(w, d)); if (q) V += Math.hypot(c[0] - ch[q - 1][0], c[1] - ch[q - 1][1], c[2] - ch[q - 1][2]);
      const ao = 0.62 + 0.38 * smooth(0.9, 0.1, (c[1] - y0) / CH * 0.8);
      for (let e = 0; e <= sd; e++) { const t = e / sd * 6.28318, cs = Math.cos(t), sn = Math.sin(t), rr = c[3] * (r0 > 0.8 && c[1] < 3 ? 1 + 0.16 * Math.sin(t * 4 + sp) * (1 - c[1] / 3) : 1), n = [w[0] * cs + u[0] * sn, w[1] * cs + u[1] * sn, w[2] * cs + u[2] * sn]; pos.push(c[0] + n[0] * rr, c[1] + n[1] * rr, c[2] + n[2] * rr); nor.push(...n); uv.push(e / sd * rep, V / 5); col.push(bk[0] * ao, bk[1] * ao, bk[2] * ao); al.push(0, 0, flex(c[0], c[1], c[2])); }
      if (q) for (let e = 0; e < sd; e++) { const m = base + (q - 1) * (sd + 1) + e, n = m + sd + 1; idx.push(m, m + 1, n, n, m + 1, n + 1); }
    }
  }
  // leaves: sprigs along the outer twigs
  if (T.shoots) shootCards(T, L, { pos, nor, uv, col, al, idx, node, anchor });
  const spots = []; for (let i = 2; i < N; i++) if (!T.shoots && cnt[i] <= (T.shrub ? 4 : 3) && Y[i] > y0 * 0.8) spots.push(i);
  const cy = y0 + CH * 0.42, k = L.cards / Math.max(1, spots.length), cu = (sp % 4) / 8 + (L.scale > 1 ? 0.5 : 0), cv = 1 - (Math.floor(sp / 4) + 1) / 4, pad = 0.004;
  for (let q = 0, acc = 0; q < spots.length; q++) for (acc += k; acc >= 1; acc--) {
    const i = spots[q], p = PA[i], tw = nrm([X[i] - X[p], Y[i] - Y[p], Z[i] - Z[p]]), z = S.card * L.scale * (0.72 + 0.5 * r()), jt = () => (r() - 0.5) * S.card * 0.7;
    const c = [X[i] + jt(), Y[i] + jt() * 0.6, Z[i] + jt()], out = nrm([c[0], (c[1] - cy) * 0.6, c[2]]);
    let a = S.droop > 0.9 ? nrm([out[0] * 0.35 + (r() - 0.5) * 0.3, -1, out[2] * 0.35 + (r() - 0.5) * 0.3]) : nrm([tw[0] * 0.6 + out[0] * 0.5 + (r() - 0.5) * 1.1, tw[1] * 0.5 + out[1] * 0.3 + (r() - 0.5) * 0.9 - (S.droop || 0) * 0.6, tw[2] * 0.6 + out[2] * 0.5 + (r() - 0.5) * 1.1]);
    let n = [out[0] * 0.6 + (r() - 0.5) * 1.5, 0.75 + (r() - 0.5) * 0.9, out[2] * 0.6 + (r() - 0.5) * 1.5]; let b = cross(a, n); if (Math.hypot(...b) < 0.1) b = cross(a, [0.3, 0, 1]); nrm(b); const hw = z * 0.5, up = S.droop > 0.9 ? 1.25 : 1;
    let bl = lobes[0], bd = 1e9; for (const l of lobes) { const d = (l[0] - c[0]) ** 2 + (l[1] - c[1]) ** 2 + (l[2] - c[2]) ** 2; if (d < bd) { bd = d; bl = l; } }
    const depth = Math.hypot(c[0] / R, (c[1] - cy) / (CH * 0.56), c[2] / R), un = clamp((c[1] - bl[1]) / (bl[3] * 0.62) * 0.5 + 0.5, 0, 1);  // shaded inside the crown and under each leafy mass
    const ao = (0.52 + 0.48 * smooth(0.25, 0.95, depth)) * (0.70 + 0.30 * un) * (0.86 + 0.28 * r()) * 1.28, hue = (r() - 0.5) * 0.16, ph = r(), o0 = pos.length / 3, fl = r() < 0.5;
    for (let e = 0; e < 4; e++) { const u = e & 1, v = e >> 1, P = [0, 1, 2].map(j => c[j] + b[j] * (u - 0.5) * 2 * hw + a[j] * (v - 0.22) * z * up); pos.push(...P); nor.push(...nrm([0, 1, 2].map(j => (P[j] - bl[j]) / bl[3] * 0.75 + (P[j] - (j === 1 ? cy : 0)) / (j === 1 ? CH * 0.5 : R) * 0.75 + (j === 1 ? 0.28 : 0)))); uv.push(cu + pad + (fl ? 1 - u : u) * (0.125 - 2 * pad), cv + pad + v * (0.25 - 2 * pad)); col.push(ao * (1 + hue), ao, ao * (1 - hue)); al.push(1, ph, flex(...P) + 0.15 * v); node[pos.length / 3 - 1] = i; }
    idx.push(o0, o0 + 1, o0 + 2, o0 + 2, o0 + 1, o0 + 3);
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uv), color: new Float32Array(col), aL: new Float32Array(al), index: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), node, /* which node each corner of a leaf spray grew on */ anchor, tris: idx.length / 3 };
}

// ---------------------------------------------------------------- shaders
const WIND = `
uniform float uTime; uniform vec2 uOrg; uniform vec3 uCam;
// gusts roll over the land from the west. wave numbers are whole on 4096 ft so the wrapped origin never shows
float gustAt(vec2 w){ const float k=6.2831853/4096.; float a=sin(dot(w,vec2(13.,4.))*k-uTime*.62), b=sin(dot(w,vec2(31.,-11.))*k-uTime*1.25+a*1.3), c=sin(dot(w,vec2(83.,47.))*k-uTime*2.4+b); return smoothstep(-1.1,1.9,a+.7*b+.35*c); }
`;
const DITHER = `float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
const LIGHT = `
uniform float uSkip;
#define RE_Direct_Leaf RE_Direct_LeafF
void RE_Direct_LeafF(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in LambertMaterial material,inout ReflectedLight reflectedLight){
  float nl=dot(geometryNormal,directLight.direction), w=.32*gLeaf, d=saturate((nl+w)/((1.+w)*(1.+w)));
  float back=gLeaf*(.32+.95*pow(saturate(dot(-geometryViewDir,directLight.direction)),3.))*saturate(.55-.6*nl);
  reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(material.diffuseColor)*(d+back*vec3(1.05,1.15,.45));
}
#undef RE_Direct
#define RE_Direct RE_Direct_LeafF
`;

function createCover({ THREE, scene, B, R, P, quality = 'medium', renderer = null, treeSet = null, castShadow = true, ground = null } = {}) {
  const Q = typeof quality === 'object' ? { ...QUALITY.medium, ...quality } : QUALITY[quality] || QUALITY.medium, T0 = performance.now();
  const G = { uTime: { value: 0 }, uOrg: { value: new THREE.Vector2() }, uCam: { value: new THREE.Vector3() } };
  const root = new THREE.Group(); root.name = 'cover'; scene.add(root);
  const org = { x: 0, y: 0 }, cam = { x: 0, y: 0, z: 0 }, trash = [];
  const zAt = (x, y) => R.height(x, y);

  const lc = canvas(2048, 1024), lg = lc.getContext('2d', { willReadFrequently: true });
  for (const fine of [0, 1]) FOL.forEach((F, i) => { lg.save(); lg.translate((i % 4) * 256 + fine * 1024, Math.floor(i / 4) * 256); lg.beginPath(); lg.rect(3, 3, 250, 250); lg.clip(); drawSprig(lg, F, i, fine); lg.restore(); });
  const hc = canvas(128 * HEADS, 128); drawHeads(hc.getContext('2d', { willReadFrequently: true }));
  const leafTex = atlasTexture(THREE, lc, 256, 256), headTex = atlasTexture(THREE, hc, 128, 128), barkTex = barkTexture(THREE); trash.push(leafTex, headTex, barkTex);

  // ---- models
  const plug = {}; if (treeSet) treeSet.species.forEach((s, i) => { if (!s) return; const k = s.name ? speciesInfo.findIndex(q => q.name === s.name) : i; if (k >= 0 && s.lods?.length) plug[k] = s; });
  const models = [], bySp = speciesInfo.map(() => []);
  speciesInfo.forEach((I, sp) => {
    if (plug[sp]) { const s = plug[sp], g = s.lods[0].geometry; g.computeBoundingBox(); const b = g.boundingBox, rad = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z); bySp[sp].push(models.length); models.push({ sp, plug: s, H: s.height, R: rad, cy: s.height / 2, S: Math.hypot(rad, s.height / 2) * 1.02, row: models.length }); return; }
    HABIT[sp].forEach((S, vi) => {
      const t = growTree(sp, vi), sh = t.shrub, hi = treeMesh(t, { thr: sh ? 0.018 : S.H * 0.0021, skip: 2, sides: 8, cards: sh ? 130 : sp === 10 ? 420 : vi === 0 ? 1250 : 1000, scale: 1 }), lo = treeMesh(t, { thr: sh ? 0.03 : S.H * 0.0058, skip: 4, sides: 5, cards: sh ? 50 : sp === 10 ? 130 : 330, scale: sh ? 1.5 : 1.55 });
      let rx = 0, y1 = 0; for (let i = 0; i < hi.position.length; i += 3) { rx = Math.max(rx, Math.hypot(hi.position[i], hi.position[i + 2])); y1 = Math.max(y1, hi.position[i + 1]); }
      const geo = m => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color', 'aL']) g.setAttribute(k, new THREE.BufferAttribute(m[k], k === 'uv' ? 2 : 3)); g.setIndex(new THREE.BufferAttribute(m.index, 1)); trash.push(g); return g; };
      bySp[sp].push(models.length); models.push({ sp, H: y1, R: S.R, cy: y1 / 2, S: Math.hypot(rx, y1 / 2) * 1.02, row: models.length, geo: [geo(hi), geo(lo)], tris: [hi.tris, lo.tris] });
    });
  });
  const pickModel = t => { const L = bySp[t.sp]; if (L.length === 1) return L[0]; if (L.length === 3) return t.open > 0.45 ? L[t.seed & 1] : L[2]; if (t.sp === 1) return L[t.open > 0.45 ? 0 : 1]; return L[t.seed & 1]; };
  const genMs = performance.now() - T0;

  // ---- materials
  const TREE_PARS = `attribute vec3 aL; attribute vec4 iPos; attribute vec4 iRot; attribute vec2 iInf; varying vec2 vU; varying float vLeaf; varying float vA; varying float vB; uniform vec4 uFade; ${WIND}`;
  const TREE_VERT = `
  vec3 transformed=vec3(position.x*iRot.z,position.y*iPos.w,position.z*iRot.z); transformed.x+=iRot.w*transformed.y;
  transformed.xz=vec2(transformed.x*iRot.x+transformed.z*iRot.y,-transformed.x*iRot.y+transformed.z*iRot.x);
  vec3 wp=(modelMatrix*vec4(iPos.xyz,1.)).xyz; float gst=gustAt(wp.xz+uOrg), hh=transformed.y*.02;
  float sw=(.25+gst)*hh*hh*(.55+.45*sin(uTime*1.1+iInf.x*40.)); transformed.xz+=vec2(1.,.25)*sw*1.1;
  float br=aL.z*(.15+gst); transformed+=br*vec3(.16*sin(uTime*1.7+position.y*.35+iInf.x*20.),.13*sin(uTime*2.1+position.x*.3+position.z*.27),.1*sin(uTime*1.9+position.x*.33));
  if(aL.x>.5) transformed+=(.02+.10*gst)*vec3(sin(uTime*5.3+aL.y*40.),sin(uTime*6.1+aL.y*63.),cos(uTime*4.7+aL.y*51.));
  transformed+=iPos.xyz; float cd=distance(wp,uCam); vA=(cd-uFade.x)/(uFade.y-uFade.x); vB=(cd-uFade.z)/(uFade.w-uFade.z);
  vLeaf=aL.x; vU=uv;`;
  const HIDE = `if(vA<=0.||vB>=1.) gl_Position=vec4(2.,2.,2.,1.);`;
  const TREE_FRAG = `varying vec2 vU; varying float vLeaf; varying float vA; varying float vB; uniform sampler2D uLeaf,uBark; float gLeaf; ${DITHER}`;
  function treeMaterial(fade) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, G, { uFade: fade, uLeaf: { value: leafTex }, uBark: { value: barkTex } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + TREE_PARS + 'varying float vHue;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3(normal.x/iRot.z,normal.y/iPos.w,normal.z/iRot.z)); objectNormal.xz=vec2(objectNormal.x*iRot.x+objectNormal.z*iRot.y,-objectNormal.x*iRot.y+objectNormal.z*iRot.x);')
        .replace('#include <begin_vertex>', TREE_VERT + 'vHue=iInf.x;').replace('#include <fog_vertex>', '#include <fog_vertex>\n' + HIDE);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + TREE_FRAG + 'varying float vHue;')
        .replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + LIGHT)
        .replace('#include <map_fragment>', `float dz=ign(gl_FragCoord.xy); if(dz>=vA||dz<vB) discard; gLeaf=step(.5,vLeaf);
          if(gLeaf>.5){ vec4 t=texture2D(uLeaf,vU); vec3 fn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); float ed=abs(dot(fn,normalize(vViewPosition))); if(t.a*smoothstep(.02,.22,ed)<.42) discard; diffuseColor.rgb*=1.28*t.rgb*mix(vec3(1.12,.98,.85),vec3(.90,1.02,1.),vHue)*(.86+.28*fract(vHue*7.3)); }
          else diffuseColor.rgb*=texture2D(uBark,vU).rgb*1.35;`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
    };
    trash.push(m); return m;
  }
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); trash.push(depthMat);
  depthMat.onBeforeCompile = s => { Object.assign(s.uniforms, G, { uFade: { value: new THREE.Vector4(-2, -1, 1e8, 2e8) }, uLeaf: { value: leafTex } }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + TREE_PARS).replace('#include <begin_vertex>', TREE_VERT); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; varying float vLeaf; uniform sampler2D uLeaf;').replace('#include <map_fragment>', 'if(vLeaf>.5&&texture2D(uLeaf,vU).a<.42) discard;'); };
  const fade0 = { value: new THREE.Vector4(-2, -1, Q.r1 * 0.82, Q.r1) }, fade1 = { value: new THREE.Vector4(Q.r1 * 0.82, Q.r1, Q.r2 * 0.85, Q.r2) }, fadeI = { value: new THREE.Vector4(Q.r2 * 0.85, Q.r2, Q.far * 0.9, Q.far) };
  const mat0 = treeMaterial(fade0), mat1 = treeMaterial(fade1);

  // ---- impostors: 8 directions round, 3 heights of view, colour and normal sheets baked from the full trees
  const AZ = 8, EL = [6, 32, 62].map(a => a * Math.PI / 180), COLS = AZ * EL.length, tw = Q.tile, sheetW = COLS * tw, sheetH = models.length * tw;
  const rtOpt = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4, depthBuffer: true };
  const rtC = new THREE.WebGLRenderTarget(sheetW, sheetH, rtOpt), rtN = new THREE.WebGLRenderTarget(sheetW, sheetH, rtOpt); trash.push(rtC, rtN); rtC.texture.anisotropy = rtN.texture.anisotropy = 2;
  let baked = false, bakeMs = 0;
  function bake(gl) {
    if (baked) return; baked = true; const t0 = performance.now(), sc = new THREE.Scene(), oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000), made = [];
    const bm = (o = {}) => { const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uMode: { value: 0 }, uLeaf: { value: leafTex }, uBark: { value: barkTex }, uMap: { value: o.map || null }, uCol: { value: o.color || new THREE.Color(1, 1, 1) }, uCut: { value: o.alphaTest || 0.4 } }, defines: { ...(o.plug ? { PLUG: 1 } : {}), ...(o.map ? { MAP: 1 } : {}), ...(o.vc ? { VC: 1 } : {}) },
      vertexShader: `varying vec2 vU; varying vec3 vN; varying vec3 vC; varying float vL;
      #ifndef PLUG
      attribute vec3 aL; attribute vec3 color;
      #elif defined(VC)
      attribute vec3 color;
      #endif
      void main(){ vU=uv; vN=normal; vC=vec3(1.); vL=0.;
      #ifndef PLUG
      vL=aL.x; vC=color;
      #elif defined(VC)
      vC=color;
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vU; varying vec3 vN; varying vec3 vC; varying float vL; uniform float uMode,uCut; uniform sampler2D uLeaf,uBark,uMap; uniform vec3 uCol; void main(){ vec3 c=vC*uCol; vec3 n=normalize(vN);
      #ifdef PLUG
      #ifdef MAP
      vec4 t=texture2D(uMap,vU); if(t.a<uCut) discard; c*=t.rgb;
      #endif
      #else
      if(vL>.5){ vec4 t=texture2D(uLeaf,vU); if(t.a<.42) discard; c*=t.rgb; } else c*=texture2D(uBark,vU).rgb*1.35;
      #endif
      gl_FragColor=uMode<.5?vec4(sqrt(clamp(c,0.,1.)),1.):vec4(n*.5+.5,1.); }` }); made.push(m); return m; };
    const own = bm(), old = { rt: gl.getRenderTarget(), ac: gl.autoClear, cc: gl.getClearColor(new THREE.Color()), ca: gl.getClearAlpha(), sh: gl.shadowMap.autoUpdate };
    gl.autoClear = false; gl.shadowMap.autoUpdate = false; gl.setClearColor(0x000000, 0);
    const meshes = models.map(m => { if (!m.plug) return new THREE.Mesh(m.geo[0], own); const L = m.plug.lods[0], f = q => bm({ plug: 1, map: q.map, color: q.color, alphaTest: q.alphaTest, vc: q.vertexColors && !!L.geometry.attributes.color }); return new THREE.Mesh(L.geometry, Array.isArray(L.material) ? L.material.map(f) : f(L.material)); });
    [rtC, rtN].forEach((rt, mode) => { made.forEach(m => { m.uniforms.uMode.value = mode; }); rt.scissorTest = false; rt.viewport.set(0, 0, sheetW, sheetH); gl.setRenderTarget(rt); gl.clear();
      models.forEach((m, row) => { sc.add(meshes[row]); oc.left = -m.S; oc.right = m.S; oc.top = m.S; oc.bottom = -m.S; oc.near = 1; oc.far = m.S * 4 + 10; oc.updateProjectionMatrix();
        for (let e = 0; e < EL.length; e++) for (let a = 0; a < AZ; a++) { const t = a / AZ * Math.PI * 2, d = m.S * 2 + 5; oc.position.set(Math.cos(t) * Math.cos(EL[e]) * d, m.cy + Math.sin(EL[e]) * d, Math.sin(t) * Math.cos(EL[e]) * d); oc.lookAt(0, m.cy, 0); rt.viewport.set((e * AZ + a) * tw, row * tw, tw, tw); rt.scissor.copy(rt.viewport); rt.scissorTest = true; gl.setRenderTarget(rt); rt.texture.generateMipmaps = row === models.length - 1 && e === EL.length - 1 && a === AZ - 1; gl.render(sc, oc); }
        sc.remove(meshes[row]); });
      rt.scissorTest = false; rt.viewport.set(0, 0, sheetW, sheetH); });
    made.forEach(m => m.dispose()); gl.setRenderTarget(old.rt); gl.autoClear = old.ac; gl.setClearColor(old.cc, old.ca); gl.shadowMap.autoUpdate = old.sh; bakeMs = performance.now() - t0;
  }
  const impMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); trash.push(impMat);
  impMat.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, { uFade: fadeI, uC: { value: rtC.texture }, uN: { value: rtN.texture }, uGrid: { value: new THREE.Vector3(COLS, models.length, tw) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 iPos; attribute vec4 iRot; attribute vec4 iInf; uniform vec4 uFade; varying vec2 vQ; varying vec4 vV; varying vec3 vI; varying vec2 vR; varying float vA; varying float vB; ${WIND}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);')
      .replace('#include <begin_vertex>', `float S=iInf.w, sv=iPos.w, sh=iRot.z; vec3 cw=(modelMatrix*vec4(iPos.xyz,1.)).xyz; vec3 wp=cw; cw.y+=iInf.z*sv; vec3 tc=uCam-cw; float cd=length(tc); tc/=cd;
        vec3 rt=normalize(vec3(tc.z,0.,-tc.x)+vec3(1e-5,0.,0.)), up=cross(tc,rt); vec2 q=position.xy; vec3 off=rt*q.x*S*sh+up*q.y*S*sv; off.x+=iRot.w*q.y*S*sv*iRot.x; off.z-=iRot.w*q.y*S*sv*iRot.y;
        float gst=gustAt(wp.xz+uOrg), hh=(iInf.z+q.y*S)*sv*.02; off.xz+=vec2(1.,.25)*max(hh,0.)*hh*(.25+gst)*.6;
        vec3 transformed=iPos.xyz+vec3(0.,iInf.z*sv,0.)+off;
        vec2 dl=vec2(tc.x*iRot.x-tc.z*iRot.y,tc.x*iRot.y+tc.z*iRot.x); float az=mod(atan(dl.y,dl.x)/6.2831853*8.+8.,8.); vQ=q*.5+.5; vV=vec4(floor(az),fract(az),asin(clamp(tc.y,-1.,1.))*57.29578,iInf.x); vR=iRot.xy; vI=vec3(iInf.y,sv,0.);
        float far=min(uFade.w,S*sv*260.), wd=distance(wp,uCam); vA=(wd-uFade.x)/(uFade.y-uFade.x); vB=(wd-far*.85)/(far*.15);`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n' + HIDE);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vQ; varying vec4 vV; varying vec3 vI; varying vec2 vR; varying float vA; varying float vB; uniform sampler2D uC,uN; uniform vec3 uGrid; float gLeaf; vec3 gN; ${DITHER}`)
      .replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + LIGHT)
      .replace('#include <map_fragment>', `float dz=ign(gl_FragCoord.xy); if(dz>=vA||dz<vB) discard; gLeaf=.8;
        float d2=ign(gl_FragCoord.yx+17.), el=vV.z+(d2-.5)*9., e=el<19.?0.:el<47.?1.:2., a0=floor(vV.x+.5), f=smoothstep(.2,.8,vV.y), row=floor(vV.w+.5);
        vec2 px=vQ*uGrid.z; float lod=clamp(.5*log2(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px))))-.35,0.,5.); vec2 qq=clamp(vQ,.004,.996);
        vec2 u0=(vec2(e*8.+mod(a0,8.),row)+qq)/uGrid.xy, u1=(vec2(e*8.+mod(a0+1.,8.),row)+qq)/uGrid.xy;
        vec4 c=mix(textureLod(uC,u0,lod),textureLod(uC,u1,lod),f), n=mix(textureLod(uN,u0,lod),textureLod(uN,u1,lod),f); if(c.a*(1.+lod*.22)<.42) discard;
        c.rgb/=c.a; n.rgb/=max(n.a,.01); float vHue=vI.x; diffuseColor.rgb=1.28*c.rgb*c.rgb*mix(vec3(1.12,.98,.85),vec3(.90,1.02,1.),vHue)*(.86+.28*fract(vHue*7.3));
        gN=normalize(n.rgb*2.-1.); gN.xz=vec2(gN.x*vR.x+gN.z*vR.y,-gN.x*vR.y+gN.z*vR.x);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;');
  };

  // ---- tree chunks: impostor buffers for every tree, plus a CPU list the near models are chosen from
  const CS = 1536, SUB = 256, chunks = new Map(), quad = new THREE.PlaneGeometry(2, 2); trash.push(quad);
  const hook = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial()); hook.geometry.setDrawRange(0, 0); hook.frustumCulled = false; hook.renderOrder = -1e6; trash.push(hook.geometry, hook.material);
  hook.onBeforeRender = gl => { if (!baked) bake(gl); }; root.add(hook); if (renderer) bake(renderer);
  const farGeo = n => { const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('normal', quad.attributes.normal); g.setAttribute('uv', quad.attributes.uv); for (const k of ['iPos', 'iRot', 'iInf']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.cap = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), CS); return g; };
  const freeFar = [];
  function finishChunk(c) {
    const L = c.list; L.sort((a, b) => b.S * b.sv - a.S * a.sv); if (!L.length) { c.ready = true; return; }
    let i = freeFar.findIndex(m => m.geometry.cap >= L.length && m.geometry.cap < L.length * 3 + 200), m = i >= 0 ? freeFar.splice(i, 1)[0] : null; if (!m) { m = new THREE.Mesh(farGeo(Math.ceil(L.length * 1.25 / 128) * 128), impMat); }
    const g = m.geometry, p = g.attributes.iPos.array, r = g.attributes.iRot.array, f = g.attributes.iInf.array; let lo = 1e9, hi = -1e9;
    L.forEach((t, n) => { const o = n * 4, M = models[t.m]; p[o] = t.x - c.x; p[o + 1] = t.z; p[o + 2] = -(t.y - c.y); p[o + 3] = t.sv; r[o] = t.cos; r[o + 1] = t.sin; r[o + 2] = t.sh; r[o + 3] = t.lean; f[o] = M.row; f[o + 1] = t.hue; f[o + 2] = M.cy; f[o + 3] = M.S; lo = Math.min(lo, t.z); hi = Math.max(hi, t.z + M.H * t.sv); });
    for (const k of ['iPos', 'iRot', 'iInf']) g.attributes[k].needsUpdate = true; g.boundingSphere.center.set(CS / 2, (lo + hi) / 2, -CS / 2); g.boundingSphere.radius = Math.hypot(CS * 0.71 + 50, (hi - lo) / 2 + 20);
    g.instanceCount = L.length; m.frustumCulled = true; m.receiveShadow = false; place(m, c.x, c.y); root.add(m); c.mesh = m; c.ready = true;
  }
  const place = (m, x, y) => { m.wx = x; m.wy = y; m.position.set(x - org.x, 0, -(y - org.y)); m.updateMatrixWorld(); };
  function stepChunk(c) { // one SUB x SUB box of trees
    const i = c.step % (CS / SUB), j = Math.floor(c.step / (CS / SUB)), x = c.x + i * SUB, y = c.y + j * SUB;
    for (const t of P.trees(x, y, x + SUB, y + SUB)) { const m = pickModel(t), M = models[m], a = t.yaw; c.list.push({ x: t.x, y: t.y, z: zAt(t.x, t.y) - 0.25, m, S: M.S, sv: t.h / M.H, sh: clamp(t.r / M.R, 0.6 * t.h / M.H, 1.7 * t.h / M.H), cos: Math.cos(a), sin: Math.sin(a), lean: t.lean, hue: (t.seed >>> 8) / 16777216 }); }
    if (++c.step >= (CS / SUB) ** 2) finishChunk(c);
  }
  const dropChunk = (k, c) => { if (c.mesh) { root.remove(c.mesh); if (freeFar.length < 24) freeFar.push(c.mesh); else c.mesh.geometry.dispose(); } chunks.delete(k); };

  // ---- near trees: instance lists rebuilt as the camera moves
  const near = models.map(M => M.plug ? { plug: M.plug.lods.map(() => null) } : [0, 1].map(l => { const g = new THREE.InstancedBufferGeometry(), s = M.geo[l]; g.index = s.index; for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.instanceCount = 0; g.cap = 0; const m = new THREE.Mesh(g, l ? mat1 : mat0); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = castShadow && l === 1; m.customDepthMaterial = depthMat; m.visible = false; root.add(m); return m; }));
  let R1 = Q.r1, R2 = Q.r2, T1 = Q.r1, T2 = Q.r2, lastN = { x: 1e12, y: 0 }, nearDirty = true, nearTris = [0, 0];
  const M4 = new THREE.Matrix4(), m4b = new THREE.Matrix4();
  function rebuildNear() {
    const ax = Math.round(cam.x / 256) * 256, ay = Math.round(cam.y / 256) * 256, L = [], reach = Q.r2 + 60;
    for (const c of chunks.values()) if (c.ready && c.mesh && cam.x > c.x - reach && cam.x < c.x + CS + reach && cam.y > c.y - reach && cam.y < c.y + CS + reach) for (const t of c.list) { const dx = t.x - cam.x, dy = t.y - cam.y, d = Math.sqrt(dx * dx + dy * dy + (t.z - cam.z) ** 2); if (d < reach) { t.d = d; L.push(t); } }
    L.sort((a, b) => a.d - b.d); let s0 = 0, s1 = 0; T1 = Q.r1; T2 = Q.r2;
    for (const t of L) { const M = models[t.m]; if (M.plug) continue; if (s0 <= Q.tri0) { s0 += M.tris[0]; if (s0 > Q.tri0) T1 = Math.max(36, Math.min(T1, t.d)); } if (s1 <= Q.tri1) { s1 += M.tris[1]; if (s1 > Q.tri1) T2 = Math.max(110, Math.min(T2, t.d)); } }
    const e1 = Math.max(R1, T1) + 24, e2 = Math.max(R2, T2) + 24, bins = models.map(() => [[], []]); nearTris = [0, 0];
    for (const t of L) { const M = models[t.m]; if (M.plug) { if (t.d < e2) { let l = M.plug.lods.findIndex(q => t.d < q.distance); if (l < 0) l = M.plug.lods.length - 1; (bins[t.m][l] ||= []).push(t); } continue; } if (t.d < e1) { bins[t.m][0].push(t); nearTris[0] += M.tris[0]; } if (t.d < e2) { bins[t.m][1].push(t); nearTris[1] += M.tris[1]; } }
    models.forEach((M, i) => {
      if (M.plug) { M.plug.lods.forEach((q, l) => { const list = bins[i][l] || []; let im = near[i].plug[l]; if (!im || im.instanceMatrix.count < list.length) { if (im) { root.remove(im); im.dispose(); } if (!list.length) return; im = near[i].plug[l] = new THREE.InstancedMesh(q.geometry, q.material, Math.ceil(list.length * 1.5) + 8); im.frustumCulled = false; im.castShadow = castShadow; im.receiveShadow = true; root.add(im); } im.count = list.length; im.visible = !!list.length; list.forEach((t, n) => { M4.makeRotationY(Math.atan2(t.sin, t.cos)); m4b.makeScale(t.sh, t.sv, t.sh); M4.multiply(m4b); M4.setPosition(t.x - ax, t.z, -(t.y - ay)); im.setMatrixAt(n, M4); }); im.instanceMatrix.needsUpdate = true; place(im, ax, ay); }); return; }
      for (let l = 0; l < 2; l++) { const list = bins[i][l], m = near[i][l]; let g = m.geometry; m.visible = list.length > 0; if (!list.length) { g.instanceCount = 0; continue; }
        if (g.cap < list.length) { const n = Math.ceil(list.length * 1.5) + 8, o = g; g = new THREE.InstancedBufferGeometry(); g.index = o.index; for (const k in M.geo[l].attributes) g.setAttribute(k, M.geo[l].attributes[k]); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iRot', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('iInf', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage)); g.cap = n; for (const k of ['iPos', 'iRot', 'iInf']) o.deleteAttribute(k); m.geometry = g; }
        const p = g.attributes.iPos.array, r = g.attributes.iRot.array, f = g.attributes.iInf.array; list.forEach((t, n) => { const o = n * 4; p[o] = t.x - ax; p[o + 1] = t.z; p[o + 2] = -(t.y - ay); p[o + 3] = t.sv; r[o] = t.cos; r[o + 1] = t.sin; r[o + 2] = t.sh; r[o + 3] = t.lean; f[n * 2] = t.hue; }); g.instanceCount = list.length; for (const k of ['iPos', 'iRot', 'iInf']) g.attributes[k].needsUpdate = true; place(m, ax, ay); }
    });
    lastN = { x: cam.x, y: cam.y, z: cam.z }; nearDirty = false;
  }

  // ---- grass
  // kinds: 0 big bluestem 1 Indian grass 2 dropseed 3 cordgrass 4 sedge 5 cattail 6 goldenrod 7 aster 8 little bluestem 9 verge / shaded turf
  const K = { h: [5.4, 5.0, 2.7, 5.4, 2.7, 6.6, 3.6, 2.6, 2.6, 0.62], sd: [0.7, 0.6, 0.45, 0.5, 0.5, 0.6, 1, 1, 0, 0] };
  function bladeGeo(nb, seg, seed, stem) { // position = (angle, root radius, t), normal = (side, random, part), part 0 blade 1 stem 2 head
    const p = [], n = [], u = [], ix = [], r = rng(seed, 1, 31);
    for (let b = 0; b < nb; b++) { const a = b * 2.39996 + r() * 0.9, q = 0.08 + 0.3 * r(), v = r(), o = p.length / 3; for (let s = 0; s <= seg; s++) { const t = s / seg; if (s < seg) { p.push(a, q, t, a, q, t); n.push(-1, v, 0, 1, v, 0); u.push(0, 0, 1, 0); } else { p.push(a, q, 1); n.push(0, v, 0); u.push(0, 0); } } for (let s = 0; s < seg; s++) { const i = o + s * 2; if (s < seg - 1) ix.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); else ix.push(i, i + 1, i + 2); } }
    if (stem) { const a = r() * 6, v = r(), o = p.length / 3; for (const t of [0, 1]) for (const s of [-1, 1]) { p.push(a, 0.1, t); n.push(s, v, 1); u.push(0, 0); } ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); for (const t of [0, 1]) for (const s of [-1, 1]) { p.push(a, 0.1, t); n.push(s, v, 2); u.push(s * 0.5 + 0.5, t); } ix.push(o + 4, o + 5, o + 6, o + 6, o + 5, o + 7); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(u), 2)); g.setIndex(ix); g.tris = ix.length / 3; trash.push(g); return g;
  }
  const LAY = [{ size: 32, dens: Q.detail, r0: 16, r: Q.near, geo: bladeGeo(9, 3, 1, true), tiles: new Map(), free: [] }, { size: 64, dens: Q.base, r0: Q.grass * 0.35, r: Q.grass, geo: bladeGeo(8, 2, 2, true), tiles: new Map(), free: [] }];
  function grassMaterial(L) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); trash.push(m);
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, G, { uHead: { value: headTex }, uR: { value: new THREE.Vector3(L.r0, L.r, Q.grass) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 iPos; attribute vec4 iA; attribute vec3 iG; uniform vec3 uR; varying vec3 vC; varying vec3 vH; ${WIND}
        //                         bluest indian dropsd cordgr sedge cattail goldnr aster littleB verge
        const float LF[10]=float[10](.80,.78,1.1,1.1,1.15,1.05,.85,.80,1.0,1.);   // leaf height against full height
        const float WD[10]=float[10](.062,.062,.030,.072,.054,.066,.080,.060,.036,.036);
        const float CV[10]=float[10](.60,.55,.95,.85,.62,.16,.35,.45,.32,.42);
        const float SP[10]=float[10](.8,.8,1.1,1.0,.7,.9,.7,.8,.7,.3);
        const float HD[10]=float[10](.30,.60,.27,.60,.26,.62,.46,.40,0.,0.);
        const vec3 C0[10]=vec3[10](vec3(.075,.090,.026),vec3(.080,.098,.028),vec3(.085,.110,.030),vec3(.060,.088,.022),vec3(.055,.090,.018),vec3(.060,.082,.026),vec3(.045,.070,.018),vec3(.050,.070,.022),vec3(.100,.075,.035),vec3(.080,.105,.028));
        const vec3 C1[10]=vec3[10](vec3(.205,.165,.064),vec3(.225,.190,.070),vec3(.245,.215,.080),vec3(.200,.190,.062),vec3(.135,.190,.042),vec3(.145,.170,.056),vec3(.090,.130,.034),vec3(.095,.120,.045),vec3(.235,.165,.082),vec3(.170,.185,.062));`)
        .replace('#include <beginnormal_vertex>', 'float an=position.x+iA.x; vec2 di=vec2(cos(an),sin(an)); vec3 objectNormal=normalize(vec3(di.x*.35-di.y*normal.x*.4,1.,di.y*.35+di.x*normal.x*.4));')
        .replace('#include <begin_vertex>', `int k=int(iA.y+.5); vec3 wp=(modelMatrix*vec4(iPos.xyz,1.)).xyz; float cd=distance(wp.xz,uCam.xz);
          float fr=1.-smoothstep(uR.x,uR.y,cd); fr*=fr; float gr=smoothstep(0.,.12,fr-iA.w); float H=iPos.w*mix(.35,1.,gr), t=position.z, v=normal.y, part=normal.z;
          float gst=gustAt(wp.xz+uOrg), wide=1.+cd*.030; vec2 wd2=vec2(1.,.25); vec3 transformed; vH=vec3(0.); 
          float fl=sin(uTime*(2.4+v*2.)+iA.z*30.+v*17.);
          if(part<.5){ float h=H*LF[k]*(.55+.55*v), c=CV[k]*(.6+.8*fract(v*7.7)), q=position.y*SP[k]*(.35+.12*H);
            float out_=q+h*(.10*t+c*t*t*.8), y=h*(t-.42*c*t*t*t); float w=WD[k]*wide*(1.-pow(t,1.7))*(.7+.3*min(1.,t*6.));
            transformed=vec3(di.x*out_-di.y*normal.x*w,y,di.y*out_+di.x*normal.x*w); transformed.xz+=wd2*t*t*h*((.06+.42*gst)+fl*(.02+.06*gst)); transformed.y-=t*t*h*.12*gst;
            vC=mix(C0[k],C1[k],clamp(t*1.05-.12+.35*(iA.z-.5),0.,1.))*(.38+.72*smoothstep(0.,.7,t))*(.82+.36*fract(v*5.1)); }
          else { float has=step(iA.z,k==0?.42:k==1?.35:k==5?.5:k>5&&k<8?.8:k>7?0.:.18); vec2 rt=normalize(vec2(uCam.z-wp.z,wp.x-uCam.x)+1e-4); float y=H*(part<1.5?t:1.), hs=HD[k]*(.8+.4*v); vec2 b=di*(.12*H*.3+.05*H*(part<1.5?t*t:1.));
            transformed=vec3(b.x,y,b.y); float w=part<1.5?.011*wide:hs*.5*min(1.6,.9+cd*.006); transformed.xz+=rt*normal.x*w; if(part>1.5) transformed.y+=(t-.12)*hs; float tt=part<1.5?t*t:1.; transformed.xz+=wd2*tt*H*(.04+.26*gst+fl*.03);
            transformed=mix(vec3(0.),transformed,has); vC=k==0?vec3(.20,.085,.055):k==1?vec3(.26,.18,.075):k==5?vec3(.13,.15,.05):k>5?vec3(.075,.095,.03):vec3(.22,.19,.085); if(part>1.5){ vH=vec3((uv.x+float(k))/8.,uv.y,1.); vC=vec3(1.); } }
          transformed*=step(.001,gr); transformed+=iPos.xyz; vC=mix(vC,iG*(part>1.5?3.:1.15*(.55+.6*t)),part>1.5?0.:smoothstep(uR.z*.08,uR.z*.7,cd)*.85);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC; varying vec3 vH; uniform sampler2D uHead; float gLeaf;').replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + LIGHT)
        .replace('#include <map_fragment>', 'gLeaf=.75; diffuseColor.rgb=vC; if(vH.z>.5){ vec4 t=texture2D(uHead,vH.xy); if(t.a<.4) discard; diffuseColor.rgb=t.rgb; }')
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
    };
    return m;
  }
  LAY.forEach(L => { L.mat = grassMaterial(L); L.cap = Math.ceil(L.size * L.size * L.dens); });
  let grassN = 0; const tmpC = [0, 0, 0];
  function buildGrass(L, i, j) {
    let m = L.free.pop(); const n = L.cap, sz = L.size, x0 = i * sz, y0 = j * sz;
    if (!m) { const g = new THREE.InstancedBufferGeometry(); g.index = L.geo.index; for (const k in L.geo.attributes) g.setAttribute(k, L.geo.attributes[k]); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('iG', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); g.boundingSphere = new THREE.Sphere(); m = new THREE.Mesh(g, L.mat); m.receiveShadow = true; }
    const g = m.geometry, p = g.attributes.iPos.array, a = g.attributes.iA.array, G3 = g.attributes.iG.array, st = 8, W = sz / st, cv = [], cl = [], z = [], d = [], tn = []; let mind = 1e9, minc = 1, lo = 1e9, hi = -1e9;
    for (let v = 0; v <= W; v++) for (let u = 0; u <= W; u++) { const x = x0 + u * st, y = y0 + v * st, c = P.cover(x, y), w = B.water(x, y).d, k = R.clear(x, y), h = zAt(x, y); cv.push(c); cl.push(k); z.push(h); d.push(w); (ground ? ground(x, y, tmpC) : coverTint(c, tmpC)); tn.push(tmpC[0], tmpC[1], tmpC[2]); mind = Math.min(mind, w); minc = Math.min(minc, k); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const r = rng(i, j, 71 + sz), ox = r(), oy = r(); let o = 0; const KS = ['tall', 'short', 'sedge', 'reed', 'forb'];
    for (let q = 0; q < n; q++) {
      const fx = (ox + q * 0.7548776662466927 + (r() - 0.5) * 0.03) % 1, fy = (oy + q * 0.5698402909980532 + (r() - 0.5) * 0.03) % 1, t = r(), rh = r(), rk = r(), X = fx * sz, Y = fy * sz; if (fx < 0 || fy < 0) continue; const x = x0 + X, y = y0 + Y;
      const u = Math.min(W - 1, X / st | 0), v = Math.min(W - 1, Y / st | 0), A = X / st - u, Bb = Y / st - v, i0 = v * (W + 1) + u, i1 = i0 + 1, i2 = i0 + W + 1, i3 = i2 + 1, w0 = (1 - A) * (1 - Bb), w1 = A * (1 - Bb), w2 = (1 - A) * Bb, w3 = A * Bb;
      let c = cv[i0]; if (minc < 1 || mind < 12) c = P.cover(x, y); else { const pk = r(); c = cv[pk < w0 ? i0 : pk < w0 + w1 ? i1 : pk < w0 + w1 + w2 ? i2 : i3]; }
      let s = t, kd = null; for (const k of KS) { s -= c[k]; if (s <= 0) { kd = k; break; } } if (!kd) continue; const clr = minc < 1 ? R.clear(x, y) : 1; if (clr < 0.12) continue;
      const col = noise(x / 26, y / 26, 9101), col2 = noise(x / 70, y / 70, 9102); let kind;                                            // each kind grows in its own colonies
      if (kd === 'tall') kind = c.sedge > 0.12 ? 3 : col + col2 * 0.5 > 0.22 ? 1 : col + col2 * 0.5 < -0.35 ? (col2 > 0 ? 2 : 8) : 0; else if (kd === 'short') kind = clr < 0.9 || c.bare > 0.22 ? 9 : col > 0 ? 8 : 2; else if (kd === 'sedge') kind = col2 > 0.25 && rk > 0.4 ? 3 : 4; else if (kd === 'reed') kind = rk < 0.7 ? 5 : 4; else kind = c.sedge + c.reed > 0.4 ? (col > 0 ? 6 : 4) : col2 > -0.1 ? 6 : 7;
      const zz = minc < 1 ? zAt(x, y) : z[i0] * w0 + z[i1] * w1 + z[i2] * w2 + z[i3] * w3, e = o * 4, h = K.h[kind] * (0.68 + 0.5 * rh) * (0.90 + 0.28 * col2 + 0.12 * col) * (clr < 1 ? 0.45 + 0.55 * clr : 1);
      p[e] = X; p[e + 1] = zz - 0.05; p[e + 2] = -Y; p[e + 3] = h; a[e] = rk * 6.2832; a[e + 1] = kind; a[e + 2] = r(); a[e + 3] = q / n; for (let b = 0; b < 3; b++) G3[o * 3 + b] = tn[i0 * 3 + b] * w0 + tn[i1 * 3 + b] * w1 + tn[i2 * 3 + b] * w2 + tn[i3 * 3 + b] * w3; o++;
    }
    m.n = o; m.pr = a; g.instanceCount = o; for (const k of ['iPos', 'iA', 'iG']) g.attributes[k].needsUpdate = true; g.boundingSphere.center.set(sz / 2, (lo + hi) / 2 + 3, -sz / 2); g.boundingSphere.radius = Math.hypot(sz * 0.71 + 4, (hi - lo) / 2 + 6);
    place(m, x0, y0); if (o) root.add(m); return m;
  }
  const boxDist = (x, y, s) => Math.hypot(Math.max(x - cam.x, 0, cam.x - x - s), Math.max(y - cam.y, 0, cam.y - y - s));
  function frac(L, d) { const f = 1 - smooth(L.r0, L.r, d); return f * f; }
  let buildMs = 0, queue = 0, rings = null;
  function work(budget) {
    const t0 = performance.now(), jobs = []; queue = 0;
    if (cam.agl < Q.grass) for (const L of LAY) { const sz = L.size, r = L.r; for (const [k, m] of L.tiles) if (boxDist(m.wx, m.wy, sz) > r + sz) { root.remove(m); L.tiles.delete(k); L.free.push(m); }
      for (let j = Math.floor((cam.y - r) / sz); j * sz < cam.y + r; j++) for (let i = Math.floor((cam.x - r) / sz); i * sz < cam.x + r; i++) { const d = boxDist(i * sz, j * sz, sz); if (d < r && !L.tiles.has(i + ',' + j)) jobs.push([d - (sz === 64 ? 30 : 0), L, i, j]); } }
    const F = Q.far; for (const [k, c] of chunks) if (boxDist(c.x, c.y, CS) > F + CS) dropChunk(k, c);
    if (!rings) { rings = []; const n = Math.ceil(F / CS) + 1; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) rings.push([a, b, Math.hypot(a, b)]); rings.sort((a, b) => a[2] - b[2]); }
    const ci = Math.floor(cam.x / CS), cj = Math.floor(cam.y / CS); let nx = null, bd = 1e9; for (const [a, b] of rings) { const x = (ci + a) * CS, y = (cj + b) * CS, d = boxDist(x, y, CS); if (d > F) continue; const c = chunks.get((ci + a) + ',' + (cj + b)); if (c && c.ready) continue; queue++; if (d < bd) { bd = d; nx = [ci + a, cj + b, c]; } }
    jobs.sort((a, b) => a[0] - b[0]); queue += jobs.length; let q = 0, turn = 0;
    while (performance.now() - t0 < budget) { const g = jobs[q], doTree = nx && (!g || bd < 500 || turn % 3 === 2); turn++;
      if (doTree) { let c = nx[2]; if (!c) { c = nx[2] = { x: nx[0] * CS, y: nx[1] * CS, step: 0, list: [], ready: false, mesh: null }; chunks.set(nx[0] + ',' + nx[1], c); } stepChunk(c); if (c.ready) { queue--; if (bd < Q.r2 + 60) nearDirty = true; nx = null; bd = 1e9; } }
      else if (g) { q++; queue--; g[1].tiles.set(g[2] + ',' + g[3], buildGrass(g[1], g[2], g[3])); } else break; }
    buildMs = buildMs * 0.9 + 0.1 * (performance.now() - t0); return queue;
  }
  function setOrigin(x, y) { if (x === org.x && y === org.y) return; org.x = x; org.y = y; for (const m of root.children) if (m.wx !== undefined) place(m, m.wx, m.wy); }

  function update(cx, cy, cz, origin, dt = 0.016, time = 0, budget = 2.5) {
    setOrigin(origin ? origin.x : org.x, origin ? origin.y : org.y); cam.x = cx; cam.y = cy; cam.z = cz; cam.agl = cz - zAt(cx, cy);
    G.uTime.value = time % 3600; const w = v => ((v % 4096) + 4096) % 4096; G.uOrg.value.set(w(org.x), w(-org.y)); G.uCam.value.set(cx - org.x, cz, -(cy - org.y));
    work(budget);
    if (nearDirty || Math.hypot(cx - lastN.x, cy - lastN.y, cz - lastN.z) > 14) rebuildNear();
    const e = 1 - Math.exp(-dt * 2.5); R1 += (T1 - R1) * e; R2 += (T2 - R2) * e; fade0.value.set(-2, -1, R1 * 0.9, R1); fade1.value.set(R1 * 0.9, R1, R2 * 0.92, R2); fadeI.value.set(R2 * 0.92, R2, Q.far * 0.88, Q.far);
    grassN = 0; const lift = Math.max(0, cam.agl - 6);
    for (const L of LAY) for (const m of L.tiles.values()) { const d = Math.hypot(boxDist(m.wx, m.wy, L.size), 0), f = cam.agl > L.r ? 0 : frac(L, d), a = m.pr; let lo = 0, hi = m.n; while (lo < hi) { const q = (lo + hi) >> 1; if (a[q * 4 + 3] < f) lo = q + 1; else hi = q; } m.geometry.instanceCount = lo; m.visible = lo > 0; grassN += lo * L.geo.tris; }
    for (const c of chunks.values()) if (c.mesh) { const d = Math.hypot(boxDist(c.x, c.y, CS), 0), L = c.list; let lo = 0, hi = L.length; while (lo < hi) { const q = (lo + hi) >> 1; if (L[q].S * L[q].sv * 260 > d) lo = q + 1; else hi = q; } c.mesh.geometry.instanceCount = lo; c.mesh.visible = lo > 0; }
  }
  return {
    update, bake, group: root,
    rebase(dx, dy) { setOrigin(org.x + dx, org.y + dy); },
    settle() { for (let i = 0; i < 4000 && work(200) > 0; i++); rebuildNear(); R1 = T1; R2 = T2; },       // build everything now: tests, teleports, loading screens
    stats() { let far = 0, trees = 0; for (const c of chunks.values()) { if (c.mesh) far += c.mesh.geometry.instanceCount * 2; trees += c.list.length; } return { trees, impostorTris: far, fullTris: nearTris[0], reducedTris: nearTris[1], grassTris: grassN, tris: far + nearTris[0] + nearTris[1] + grassN, meshes: root.children.filter(m => m.visible).length, queue, buildMs, genMs, bakeMs, R1, R2, models: models.length, modelTris: models.map(m => m.tris) }; },
    dispose() { scene.remove(root); for (const c of chunks.values()) if (c.mesh) c.mesh.geometry.dispose(); freeFar.forEach(m => m.geometry.dispose()); LAY.forEach(L => { for (const m of L.tiles.values()) m.geometry.dispose(); L.free.forEach(m => m.geometry.dispose()); }); near.forEach(n => Array.isArray(n) ? n.forEach(m => m.geometry.dispose()) : n.plug.forEach(m => m && m.dispose())); trash.forEach(t => t.dispose()); chunks.clear(); },
  };
}

/** the parts every road bridge is built from, also those over the canals (canal-bridges.js) */
const bridgeKit = { Solid, cb, sweep, steps, member, rect, angle, ibeam, post, substructure, concreteBridge, trussBridge, materials, add, mix3 };

export { BARK, FOL, HABIT, atlasTexture, barkTexture, bridgeKit, buildRoadChunk, createBeyond, dispose, drawSprig, growTree, joinCountry, treeMesh };

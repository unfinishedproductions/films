// The canals people dug, from the year each first held water: straight cuts, not rivers. The courses, the years and the heaps of dug earth are in map-data/land/canals.json
// (made by work/tools/canals from the survey sheets of 1927 to 1929; slopes, widths and walls from the engineering record HAER IL-197).
//   clay    the Sanitary Canal and the later channels: bare earth banks, one foot up for every two back, heaps of spoil along them
//   rock    the Sanitary Canal from Willow Springs on: upright limestone, laid stone above the rock
//   old     the Illinois and Michigan Canal of 1848: grown over, with its towpath
//   ditch   Ogden Ditch
// joinCanals(land) shapes the ground and says where it is bare; createWalls() builds the limestone; bankSheet() is the same banks for the picture of the city from afar (far-city.js).
import * as THREE from 'three';

const { min, max, abs, hypot, floor, exp } = Math, ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = max(0, k - abs(a - b)) / k; return min(a, b) - h * h * k * .25; };
const hash = (i, j) => { let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = floor(x), j = floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };

/** steep: feet up for each foot back; lip: how far the bank stands above the water where the land itself is lower; bare: how wide the strip without grass is; clay: how pale its earth */
const BANK = { clay: { steep: .5, lip: 4, bare: 24, clay: 1 }, old: { steep: .55, lip: 2.5, bare: 3, clay: 0 }, ditch: { steep: .8, lip: 2, bare: 5, clay: .5 } };
const REACH = 215, BIN = 256, FLANK = .62, PATH = [15, 25];
let canals = [];

/** a heap of dug earth: how high at e feet from the water, s feet along the canal. The wide ones were tipped from both sides and are hollow along the middle */
const heapAt = (h, e, s, x, y) => { const [, from, to, inner, outer, high] = h; if (s < from || s > to || e < inner - 8 || e > outer + 8) return 0; const w = (noise(x / 41, y / 41) - .5) * 14, f = high / FLANK, a = (e - inner - w * .6) / f, b = (outer + w - e) / f, end = min(1, (s - from) / 80, (to - s) / 80), t = min(a, b, end); if (t <= 0) return 0;
  const c = outer - inner > 2.6 * f ? 1 - .42 * ss(.35 * (outer - inner), 0, abs(e - (inner + outer) / 2)) : 1; return high * ss(-.35, 1, t) * ss(0, .3, t) * c * (.82 + .36 * noise(x / 27 + 9, y / 27)); };

/** every canal near a point: feet from its water's edge (minus = in it), feet along it, side (-1 left, 1 right of its way), direction */
function finder(list) {
  const bins = new Map(), hits = list.map(() => ({ e: 1e9 }));
  list.forEach((c, k) => { let s = 0; c.line.forEach((a, i) => { const b = c.line[i + 1]; if (!b) return; const l = hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) return; const g = [k, a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l, l, a[2], b[2], a[3], b[3], s, i === 0, i === c.line.length - 2], m = max(a[2], b[2]) + REACH; s += l;
    for (let j = floor((min(a[1], b[1]) - m) / BIN); j <= floor((max(a[1], b[1]) + m) / BIN); j++) for (let i2 = floor((min(a[0], b[0]) - m) / BIN); i2 <= floor((max(a[0], b[0]) + m) / BIN); i2++) { const q = i2 * 65536 + j; (bins.get(q) || bins.set(q, []).get(q)).push(g); } }); c.long = s; });
  return (x, y) => { const b = bins.get(floor(x / BIN) * 65536 + floor(y / BIN)); if (!b) return null; for (const h of hits) h.e = 1e9; let any = false;
    for (const g of b) { const px = x - g[1], py = y - g[2], t = min(g[5], max(0, px * g[3] + py * g[4])), dx = px - g[3] * t, dy = py - g[4] * t, d = hypot(dx, dy), f = t / g[5], e = d - g[6] - (g[7] - g[6]) * f, h = hits[g[0]]; if (e >= h.e || e > REACH) continue;
      any = true; h.e = e; h.half = g[6] + (g[7] - g[6]) * f; h.level = g[8] + (g[9] - g[8]) * f; h.s = g[10] + t; h.side = g[3] * dy - g[4] * dx > 0 ? -1 : 1; h.nx = d > .01 ? dx / d : -g[4]; h.ny = d > .01 ? dy / d : g[3]; h.tx = g[3]; h.ty = g[4]; h.over = g[11] && px * g[3] + py * g[4] < -1 || g[12] && px * g[3] + py * g[4] > g[5] + 1; }
    return any ? hits : null; };
}

/** the ground across a canal: T = the land as it was */
const across = (c, h, e, s, T, x, y) => { const B = c.B, lv = h.level, rock = c.rock && s > c.rock; if (rock) { const deep = lv - 9; if (e < 1) return deep; const top = max(T, lv + 3); return deep + (top - deep) * min(1, (e - 1) / 1.6); }
  if (e <= 0) { const M = 1.6 + h.half * .085; return lv - M * (1 - exp(B.steep * e / M)); } let z = smin(max(T, lv + B.lip * (1 - ss(60, 120, e))), lv + B.steep * e, .7); if (c.path && h.side > 0) z += .9 * ss(PATH[0] - 5, PATH[0], e) * (1 - ss(PATH[1], PATH[1] + 7, e)); return z; };
const heaped = (c, h, e, s, x, y) => { let z = 0; if (c.heaps) for (const q of c.heaps) if (q[0] === h.side) z = max(z, heapAt(q, e, s, x, y)); return z; };

/** shapes the ground beside every canal in land.canals. Call it before anything asks for heights; of what it gives back, bare() tells the finished land where nothing grows (call it last, over the city's own ground), and near(x, y) is true on the slopes, where no tree stands */
function joinCanals(land) {
  canals = (land.canals || []).filter(c => BANK[c.bank]); for (const c of canals) c.B = BANK[c.bank]; if (!canals.length) return { bare() {}, near: () => false }; const find = finder(canals), before = land.shape;
  land.shape = (x, y, o) => { if (before) before(x, y, o); const H = find(x, y); if (!H) return o;
    for (let i = 0; i < H.length; i++) { const h = H[i], c = canals[i], e = h.e; if (e > REACH) continue; const k = ss(-30, -5, o.d - e) * (1 - (o.man || 0)) * (h.over ? 0 : 1); if (k <= 0) continue;      // where another water is nearer, the bank is that water's
      const T = o.h, s = h.s, dry = ss(10, 40, o.d) * k, z = across(c, h, e, s, T, x, y), up = c.heaps && dry > 0 ? heaped(c, h, e, s, x, y) * dry : 0; if (z === T && !up && e > 75) continue;
      let ge = across(c, h, e + .5, s, T, x, y) - across(c, h, e - .5, s, T, x, y), gs = 0; const gT = across(c, h, e, s, T + .5, x, y) - across(c, h, e, s, T - .5, x, y); if (up) { ge += (heaped(c, h, e + 2, s, x + h.nx * 2, y + h.ny * 2) - heaped(c, h, e - 2, s, x - h.nx * 2, y - h.ny * 2)) / 4 * dry; gs = (heaped(c, h, e, s + 4, x + h.tx * 4, y + h.ty * 4) - heaped(c, h, e, s - 4, x - h.tx * 4, y - h.ty * 4)) / 8 * dry; }
      o.h = T + (z - T) * k + up; o.gx += ((gT - 1) * o.gx + ge * h.nx + gs * h.tx) * k; o.gy += ((gT - 1) * o.gy + ge * h.ny + gs * h.ty) * k; o.own = max(o.own, k * (1 - ss(45, 75, e)));
      const raw = max(k * (1 - ss(c.B.bare, c.B.bare + 22, e)), ss(0, 5, up)); if (e > 0) o.wet += (min(o.wet, .36) - o.wet) * raw; o.sand *= 1 - raw; o.shelter *= 1 - raw; o.deep *= 1 - raw; if (e > 0 && !(c.rock && s > c.rock)) o.sand = max(o.sand, .47 * raw * c.B.clay); /* dug clay is paler than the black soil on top of it */ }
    return o; };
  // clay lies bare on the slopes; weeds have found the old heaps, mostly on their tops and in the hollows
  /* also asked by the yards and streets (city.js) before they plant a tree */ land.nearCanal = (x, y) => { const H = find(x, y); if (H) for (let i = 0; i < H.length; i++) if (H[i].e < canals[i].B.bare + 9) return true; return false; };
  return { near: land.nearCanal, bare() { const wear0 = land.wear; land.wear = (x, y, cell = 0) => { let w = wear0 ? wear0(x, y, cell) : 0; const H = find(x, y); if (!H) return w; const n = noise(x / 19, y / 19) * .6 + noise(x / 6 + 5, y / 6) * .4;
    for (let i = 0; i < H.length; i++) { const h = H[i], c = canals[i], e = h.e; if (e > REACH || e < -2 || h.over) continue; const b = c.B.bare; w = max(w, (c.rock && h.s > c.rock ? .55 : .98) * (1 - ss(b * .7, b * 1.5, e + (n - .5) * b)) * (.72 + .5 * n)); if (c.path && h.side > 0) w = max(w, .86 * ss(PATH[0], PATH[0] + 3, e + (n - .5) * 3) * (1 - ss(PATH[1] - 3, PATH[1], e + (n - .5) * 3)));
      if (c.heaps) { const up = heaped(c, h, e, h.s, x, y); if (up > 1) { const side = abs(heaped(c, h, e + 3, h.s, x, y) - heaped(c, h, e - 3, h.s, x, y)) / 6; w = max(w, ss(.8, 3, up) * (.16 + .62 * ss(.12, .45, side) + .62 * (n - .42))); } } }
    return min(1, w); }; } };
}

/** along both sides of a canal, every `step` feet: call(point on the water's edge i feet out, side) */
const walk = (c, from, to, step, call) => { let s = 0; const L = c.line; let next = from; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]); while (next <= s + l && next <= to) { const t = l ? (next - s) / l : 0, p = L[max(0, i - 1)], q = L[min(L.length - 1, i + 2)], m = hypot(q[0] - p[0], q[1] - p[1]) || 1, tx = (q[0] - p[0]) / m, ty = (q[1] - p[1]) / m; call(next, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, tx, ty, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t); next += step; } s += l; } };

/** the bare banks and the heaps as flat triangles for the picture of the city from afar. position: x, y, how weedy; slope: which way each piece leans */
function bankSheet() {
  const P = [], N = [], I = [], strip = rows => { for (let k = 0; k < rows.length; k++) { const n = P.length / 3, r = rows[k]; for (const q of r) { P.push(q[0], q[1], q[2]); N.push(q[3], q[4]); } if (k) for (let j = 0; j + 1 < r.length; j++) { const a = n - r.length + j, b = n + j; I.push(a, a + 1, b, b, a + 1, b + 1); } } };
  for (const c of canals) for (const side of [-1, 1]) { const rows = [], b = c.B.bare, lean = -.45; walk(c, 0, c.rock || 1e9, 60, (s, x, y, tx, ty, hw) => { const nx = ty * side, ny = -tx * side, at = (e, w, g) => [x + nx * (hw + e), y + ny * (hw + e), w, nx * g, ny * g]; rows.push([at(-3, 0, lean), at(b, .25, lean), at(b * 1.5, 1, 0)]); }); if (c.bank !== 'old') strip(rows);
    if (c.path && side > 0) { const r = []; walk(c, 0, 1e9, 60, (s, x, y, tx, ty, hw) => { const at = e => [x + ty * (hw + e), y - tx * (hw + e), .35, 0, 0]; r.push([at(PATH[0]), at(PATH[1])]); }); strip(r); }
    for (const [sd, from, to, inner, outer, high] of c.heaps || []) { if (sd !== side) continue; const r = [], f = min(high / FLANK, (outer - inner) * .42); walk(c, from, to, 34, (s, x, y, tx, ty, hw) => { const nx = ty * side, ny = -tx * side, w = (noise(s / 60, side * 7 + inner) - .5) * 22, z = ss(from, from + 60, s) * ss(to, to - 60, s), at = (e, k, g) => { e = (inner + outer) / 2 + (e - (inner + outer) / 2) * (.35 + .65 * z); return [x + nx * (hw + e), y + ny * (hw + e), k, nx * g, ny * g]; }; r.push([at(inner, .75, -.62), at(inner + f * .5, .1, -.62), at(inner + f, .45, -.2), at(outer - f + w, .5, .2), at(outer - f * .5 + w, .15, .62), at(outer + w, .8, .62)]); }); strip(r); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('slope', new THREE.Float32BufferAttribute(N, 2)); g.setIndex(I); return g;
}

/** courses of rough limestone, wet and dark toward the water */
function stone() { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#5d584b'; g.fillRect(0, 0, 512, 256); let y = 0, r = 0; while (y < 256) { const h = min(256 - y, 20 + floor(hash(r, 1) * 18)); let x = -floor(hash(r, 2) * 40); for (let k = 0; x < 512; k++) { const w = 30 + floor(hash(r, k + 9) * 62), v = hash(r * 31 + k, 5), l = 128 + v * 52, t = hash(k, r + 77) * 10; g.fillStyle = `rgb(${l + t | 0},${l * .955 + t * .6 | 0},${l * .84 | 0})`; g.fillRect(x + 1.5, y + 1.5, w - 2.5, h - 2.5); g.fillStyle = 'rgba(255,250,232,.16)'; g.fillRect(x + 2, y + 2, w - 4, 2); g.fillStyle = 'rgba(30,26,18,.22)'; g.fillRect(x + 2, y + h - 4, w - 4, 3); for (let m = 0; m < 14; m++) { g.fillStyle = `rgba(${m & 1 ? '40,36,26' : '236,226,200'},.10)`; g.fillRect(x + 2 + hash(k * 17 + m, r) * (w - 8), y + 2 + hash(m, k + r * 7) * (h - 6), 3 + hash(m, 3) * 8, 2 + hash(m, 4) * 3); } x += w; } y += h; r++; }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

/** the upright limestone sides of the Sanitary Canal below Willow Springs: a few pieces, each drawn only while it is in view */
function createWalls(land) {
  const group = new THREE.Group(); group.name = 'canal walls'; if (!canals.some(c => c.rock)) return { group, dispose() {} }; const mat = new THREE.MeshLambertMaterial({ map: stone(), vertexColors: true, side: THREE.DoubleSide }), S = {};
  for (const c of canals) { if (!c.rock) continue; for (const side of [-1, 1]) { let P = [], U = [], C = [], N = [], I = [], n = 0, back = null; const flush = () => { if (n < 2) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; group.add(m); };
      const ring = (s, x, y, tx, ty, hw, lv) => { const nx = ty * side, ny = -tx * side, at = e => [x + nx * (hw + e), y + ny * (hw + e)], q = at(9), o = land.sample(q[0], q[1], 8, S), open = o.d < 3, top = (open ? lv - 2 : max(o.h, lv + 3) + .5 + .35 * (noise(s / 13, side + 4) - .5)), rows = [[-1.1, lv - 4, .34], [-.8, lv + .9, .42], [-.75, lv + 1.3, .9], [-.35, top, 1], [-.35, top, 1.1], [3.4, top - .1, 1.05]], v = .9 + .2 * noise(s / 90, side + 20); rows.forEach(([e, z, k], j) => { const p = at(e); P.push(p[0], z, -p[1]); U.push(s / 21, j > 3 ? (e / 10.5 + .13) : z / 10.5); C.push(k * v, k * v * (k < .5 ? 1.04 : 1), k * v * (k < .5 ? .86 : 1)); if (j > 3) N.push(0, 1, 0); else N.push(-nx, .06, ny); }); if (n) { const a = (n - 1) * 6, b = n * 6; for (const j of [0, 1, 2, 4]) I.push(a + j, b + j, a + j + 1, a + j + 1, b + j, b + j + 1); } n++; };
      walk(c, c.rock, 1e9, 26, (...a) => { ring(...a); back = a; if (n >= 60) { flush(); P = []; U = []; C = []; N = []; I = []; n = 0; ring(...back); } }); flush(); } }
  return { group, dispose() { group.removeFromParent(); group.children.forEach(m => m.geometry.dispose()); mat.map.dispose(); mat.dispose(); } };
}

export { bankSheet, createWalls, joinCanals };

// The church on LaSalle Street, the Water Tower with its pumping station, and three churches one can walk into.
// Sections (search for the name): Water Tower shapes | Castle turrets | Water Tower and pumping station | Water Tower, joined to the city | Churches one can walk into | Church parts | Church plan | Church windows | Church outside | Church inside | LaSalle Street church

import { TRIM, WALL as WALLBuildingParts, DARK as DARKBuildingParts, op, FRAME, GLASS, CANVAS, ROOF, slope, createEngineWaterTowerEngine as createEngine } from './building-parts.js';
import { SKY_PARS } from './sky.js';
import { modelFile } from './files.js';

/* ============ Water Tower shapes ============================================================================================ */
// Four shapes shared with the towers downtown: a rib along a line, a curve, a count of steps by distance, a wall between two rings.
const { hypot: hypotWaterTowerShapes, max: maxWaterTowerShapes, min: minWaterTowerShapes } = Math;
const rib = (g, Q, w, z0, z1, k = TRIM, t = 1) => { const n = Q.length, W = i => typeof w === 'number' ? w : w(i / (n - 1)), L = [], R = []; Q.forEach((p, i) => { const a = Q[maxWaterTowerShapes(0, i - 1)], b = Q[minWaterTowerShapes(n - 1, i + 1)], l = hypotWaterTowerShapes(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l * W(i), y = (b[0] - a[0]) / l * W(i); L.push([p[0] + x, p[1] + y]); R.push([p[0] - x, p[1] - y]); });
  for (let i = 0; i + 1 < n; i++) { const a = L[i], b = L[i + 1], c = R[i], d = R[i + 1]; g.quad([c[0], c[1], z1], [d[0], d[1], z1], [b[0], b[1], z1], [a[0], a[1], z1], k, t); if (g.lod) g.quad([a[0], a[1], z1], [b[0], b[1], z1], [b[0], b[1], z0], [a[0], a[1], z0], k, t * .85).quad([c[0], c[1], z0], [d[0], d[1], z0], [d[0], d[1], z1], [c[0], c[1], z1], k, t * .6); } return g; };
const bez = (a, c, b, n) => { const Q = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; Q.push([a[0] * u * u + 2 * c[0] * u * t + b[0] * t * t, a[1] * u * u + 2 * c[1] * u * t + b[1] * t * t]); } return Q; };
const nb = g => g.lod > 1 ? 10 : g.lod ? 5 : 3;
/** upright walls over a plan that may shrink on the way up; S, T: [x, z] from left to right as seen from the front */
const prism = (g, S, y0, T, y1, k = TRIM, t = 1) => { for (let i = 0; i + 1 < S.length; i++) { const a = S[i], b = S[i + 1], c = T[i + 1], d = T[i]; g.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], k, t); } return g; };

/* ============ Castle turrets ================================================================================================ */
// Parts of castle-like stone buildings: eight-sided turrets, battlements, sloping weatherings, pointed labels over windows.
const { sin: sinCastle, cos: cosCastle, tan, PI: PICastle, min: minCastle, max: maxCastle, hypot: hypotCastle } = Math, C8 = 1 / cosCastle(PICastle / 8), T8Castle = tan(PICastle / 8);
/** ring of eight corners round x, z whose sides lie a from the middle; one side looks to the front */
const ring = (a, x = 0, z = 0, turn = 0) => Array.from({ length: 9 }, (_, i) => { const q = (i - 4.5) * PICastle / 4 + turn; return [x + a * C8 * sinCastle(q), z + a * C8 * cosCastle(q)]; });
/** eight-sided walls through P = [[distance of the sides from the middle, height, material?, tone?], ...] from the bottom up */
const stack = (g, x, z, P, k = WALLBuildingParts, t = 1) => { for (let i = 0; i + 1 < P.length; i++) { const [a, y] = P[i], [b, e, m = k, u = 1] = P[i + 1], out = b - a, r = out > .05 && e - y < out * 3 ? .72 : 1; if (e - y < .01) { lid(g, ring(maxCastle(a, b), x, z), y, m, out < 0, t * u); continue; } prism(g, ring(a, x, z), y, ring(b, x, z), e, m, t * u * r); } return g; };
/** flat cover over a ring */
const lid = (g, R, y, k = TRIM, up = true, t = 1) => { for (const [a, b, c, d] of [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]]) { const Q = [a, b, c, d].map(i => [R[i][0], y, R[i][1]]); up ? g.quad(Q[0], Q[1], Q[2], Q[3], k, t) : g.quad(Q[3], Q[2], Q[1], Q[0], k, t * .55); } return g; };
/** the eight sides one after the other, each drawn on its own plane: fn(side's drawing, number of the side; 0 looks to the front) */
const sides = (g, x, z, fn, only = null) => { for (let i = 0; i < 8; i++) if (!only || only.includes(i)) g.on(x, z, i * PICastle / 4, v => fn(v, i)); return g; };
/** battlement on an eight-sided turret: a gap in the middle of every side */
const crown = (g, x, z, a, y0, y1, { gap = .42, thick = .5, k = TRIM } = {}) => { const w = a * T8Castle, e = w * gap, b = a - thick, u = b * T8Castle, sp = g.speck; sides(g, x, z, v => { for (const s of [-1, 1]) { const p = s < 0 ? -w : e, q = s < 0 ? -e : w; v.rect(p, q, y0, y1, a, k); if (sp) continue; const pi = s < 0 ? -u : e, qi = s < 0 ? -e : u; v.quad([p, y1, a], [q, y1, a], [qi, y1, b], [pi, y1, b], k, 1.05).quad([qi, y0, b], [pi, y0, b], [pi, y1, b], [qi, y1, b], k, .75); s < 0 ? v.quad([q, y0, a], [q, y0, b], [q, y1, b], [q, y1, a], k, .7) : v.quad([p, y0, b], [p, y0, a], [p, y1, a], [p, y1, b], k, .7); } }); return lid(g, ring(sp ? a : b + .05, x, z), y0, k, true, .8); };
/** turret of one or more storeys: P as for stack, its last level is the foot of the battlement that ends at top */
const turret = (g, x, z, P, top, o = {}) => { stack(g, x, z, g.speck ? P.filter((p, i) => !i || i === P.length - 1 || Math.abs(p[0] - P[i - 1][0]) > .28 || Math.abs(p[0] - P[i + 1][0]) > .28) : P); const l = P[P.length - 1]; return crown(g, x, z, l[0], l[1], top, o); };
/** narrow slits, dark inside, in the sides of a turret */
const slits = (g, x, z, a, L, w = .55, only = null) => g.speck ? g : sides(g, x, z, v => { for (const [y0, y1] of L) { v.rect(-w / 2, w / 2, y0, y1, a + .05, DARKBuildingParts, .45); if (g.lod) v.quad([-w / 2, y0, a + .06], [-w / 2 + .16, y0, a + .06], [-w / 2 + .16, y1, a + .06], [-w / 2, y1, a + .06], WALLBuildingParts, .5).box(-w / 2 - .1, w / 2 + .1, y0 - .25, y0, a - .1, a + .12, TRIM, 1.05, 'ft'); } }, only);
/** buttress on the plane of a side: L = [[how far out, up to], ...], each step with a sloping top that ends at the next */
const buttress = (g, w, L, z0 = 0, rise = 1.4) => { let y = 0; for (let i = 0; i < L.length; i++) { const [d, h] = L[i], n = L[i + 1]?.[0] ?? z0, top = h + (d - n) * rise; g.box(-w / 2, w / 2, y, h, z0, d, WALLBuildingParts, 1, 'flr'); g.quad([-w / 2, h, d], [w / 2, h, d], [w / 2, top, n], [-w / 2, top, n], TRIM, 1.05); g.quad([-w / 2, h, n], [-w / 2, h, d], [-w / 2, top, n], [-w / 2, top, n], TRIM, .85).quad([w / 2, h, d], [w / 2, h, n], [w / 2, top, n], [w / 2, top, n], TRIM, .85); if (g.lod) g.box(-w / 2 - .12, w / 2 + .12, h - .4, h, d - .3, d + .14, TRIM, 1.05, 'ftblr'); y = h; } return g; };
/** stone label over an opening: its sides come down, steps in, a small point in the middle. x middle, w half width, y0 foot, y1 shoulder, p height of the point */
const label = (g, x, w, y0, y1, p, { z = 0, r = .2, out = .5, step = 0, foot = .7, k = TRIM } = {}) => { const Q = [[x - w, y0], [x - w, y1], ...(step ? [[x - w * .55, y1], [x - w * .55, y1 + step]] : []), [x - p * 1.1, y1 + step], [x, y1 + step + p], [x + p * 1.1, y1 + step], ...(step ? [[x + w * .55, y1 + step], [x + w * .55, y1]] : []), [x + w, y1], [x + w, y0]].filter((q, i) => p || i !== (step ? 5 : 3)); rib(g, Q, r, z, z + out, k, 1.04); if (foot && g.lod) for (const s of [-1, 1]) g.box(x + s * w - foot / 2, x + s * w + foot / 2, y0 - .35, y0 + .1, z, z + out, k, 1, 'ftblr'); return g; };
/** straight battlement, one tooth wide */
const tooth = ({ a = .22, y = .9, back = 1.1, out = .3 } = {}) => (g, w, h) => { g.box(0, w, 0, y, -back, out, TRIM, .95, 'ft'); g.box(w * a, w * (1 - a), y, h, -back, out, TRIM, 1.03, 'ftlr'); if (g.lod) g.box(w * a - .08, w * (1 - a) + .08, h - .3, h, -back, out + .1, TRIM, 1.05, 'ftblr'); };
/** cornice on hanging blocks, one block wide: m = mouldings above, blocks below */
const corbel = ({ d = .8, b = .45, m = .3, arch = false } = {}) => (g, w, h) => { const y = h * (1 - m), L = g.lod; g.rect(0, w, 0, h); if (arch) { const x0 = w * b / 2, x1 = w - x0; g.box(0, x0, h * .12, y, 0, d * .75, TRIM, 1, 'fb' + (L ? 'r' : '')).box(x1, w, h * .12, y, 0, d * .75, TRIM, 1, 'fb' + (L ? 'l' : '')); const n = L > 1 ? 6 : L ? 3 : 2; for (let i = 0; i < 2 * n; i++) { const f = t => [x0 + (x1 - x0) * t, y - (y - h * .45) * Math.abs(2 * t - 1) ** 1.8], p = f(i / (2 * n)), q = f((i + 1) / (2 * n)); g.quad([p[0], p[1], d * .75], [q[0], q[1], d * .75], [q[0], y, d * .75], [p[0], y, d * .75], TRIM, 1); } } else { g.box(w * (.5 - b / 2), w * (.5 + b / 2), h * .1, y, 0, d * .8, TRIM, 1, 'fblr'); g.rect(0, w, y * .62, y, d * .3, TRIM, .9); } g.mould(0, w, [[y, 0], [y + .05, d * .8], [y + (h - y) * .55, d * .9], [h - .1, d * 1.15], [h, d * 1.15], [h, 0]], TRIM); };

/* ============ Water Tower and pumping station =============================================================================== */
// Chicago Water Tower and the pumping station across from it, 1869. Plan and parts of the tower after the measured drawings of the Historic American Buildings Survey (IL-1041, 1994); its heights and those of the
// station were measured on three photographs solved together: one from before the fire of 1871, the user's of 1928 and one of 2007. Feet; street at 15 in the city of 1928.
const { sin, cos, PI, min, max, abs, hypot } = Math, Z0 = 15, YAW = 1.93 * PI / 180, CX = 251.6, CY = 3914.1;
const P = (u, v) => [CX + u * cos(YAW) - v * sin(YAW), CY + u * sin(YAW) + v * cos(YAW)];
/** height on the drawing to height on the photographs */
const HH = [[0, 0], [42, 42.6], [52, 51.8], [60, 58.5], [69.6, 67.9], [74.4, 72.2], [90, 89.2], [115.3, 115.1], [134, 135], [154, 155.4], [162, 163.2], [182, 180.6]];
const Z = h => { let i = 1; while (i < HH.length - 1 && HH[i][0] < h) i++; const [a, b] = HH[i - 1], [c, d] = HH[i]; return b + (d - b) * (h - a) / (c - a); };

/* ---------- foot of the tower ---------- */
const corner = g => { const L = g.lod; if (!g.speck) for (let i = 0; i < 4; i++) g.on(0, 0, PI / 4 + i * PI / 2, v => { buttress(v, 1.8, [[4.75, 11], [4.15, 17]], 3.1, 1.25); v.box(-1.05, 1.05, 0, 3.6, 3, 5, WALLBuildingParts, 1, 'flrt'); }); else stack(g, 0, 0, [[4, 0], [3.7, 11], [3.1, 18]]);
  turret(g, 0, 0, [[3.7, 0], [3.7, 3.6], [3.15, 3.9], [3.15, 26.6], [3.35, 27, TRIM], [4.05, 28.3, TRIM], [4.05, 29.7, TRIM]], 31.3, { thick: 1.1 }); turret(g, 0, 0, [[1.85, 29.7], [1.85, 37.6], [2.4, 38.7, TRIM], [2.4, 40.9, TRIM]], 42.6, { thick: .7 }); slits(g, 0, 0, 3.15, [[8.8, 11.2], [21.6, 24]]); slits(g, 0, 0, 1.85, [[33.2, 36.2]], .5); };
const WH = 17.2, bayL = c => (g, w, h) => { const o = op(c, 4.5, 5.6, 13.3, 1.5), L = g.lod; g.wall(0, w, 0, h, [o]).reveal(o, 1.1, TRIM).sash(o, 'fix', { d: .9, nx: 2, ny: 3, f: .3 }); g.rect(o.x0, o.x1, 11.7, 12.05, -.6, FRAME); for (const s of [-1, 1]) g.box(s < 0 ? o.x0 - .75 : o.x1, s < 0 ? o.x0 : o.x1 + .75, 5.6, 12, 0, .12, TRIM, 1.02, 'flr'); g.archband({ ...o }, .75, .12, TRIM); g.box(o.x0 - 1, o.x1 + 1, 5, 5.6, 0, .6, TRIM, 1.05, L ? 'ftblr' : 'ftb'); if (L) for (const s of [-1, 1]) g.box(c + s * 2.2 - .35, c + s * 2.2 + .35, 4.4, 5, 0, .5, TRIM, 1, 'fblr'); label(g, c, 3.6, 12.6, 14.7, .75, { step: .8, r: .24, out: .5 }); g.box(0, w, 0, 3.4, 0, .25, WALLBuildingParts, 1, 'ft'); };
/** projecting porch: door under a flat pointed arch, gable with a sloping coping, stone fingers and a post, a slim turret on either side */
const porch = g => { const L = g.lod, z = 2.2, o = { x0: -4.05, x1: 4.05, y0: 3.9, y1: 16.9, arch: 2.9, nosill: true }, top = x => 25.4 - abs(x) * 1.03; if (g.speck) { g.quad([-4.8, 0, z], [4.8, 0, z], [4.8, 20.4, z], [-4.8, 20.4, z], WALLBuildingParts).quad([-4.8, 20.4, z], [4.8, 20.4, z], [0, 25.4, z], [0, 25.4, z], WALLBuildingParts).rect(-3.4, 3.4, 4, 15.6, z + .06, DARKBuildingParts, .8); g.box(-.4, .4, 23, 33, z, z + .8, TRIM, 1, 'flrt'); for (const s of [-1, 1]) turret(g, s * 6.1, 1.6, [[1.45, 0], [1.2, 14], [1.2, 25]], 27.4); return g; }
  g.wall(-4.9, 4.9, 0, 17.6, [o], WALLBuildingParts, z).quad([-4.9, 17.6, z], [4.9, 17.6, z], [4.9, top(4.9), z], [-4.9, top(4.9), z], TRIM, .97).quad([-4.9, top(4.9), z], [4.9, top(4.9), z], [0, top(0), z], [0, top(0), z], TRIM, .97); g.reveal(o, 1.9, TRIM, z); const A = g.arcPts(o); g.rect(o.x0, o.x1, 3.9, 12.6, z - 1.9, DARKBuildingParts, 1.6); for (let i = 0; i + 1 < A.length; i++) g.quad([A[i][0], 12.6, z - 1.9], [A[i + 1][0], 12.6, z - 1.9], [A[i + 1][0], A[i + 1][1], z - 1.9], [A[i][0], A[i][1], z - 1.9], GLASS); g.box(o.x0, o.x1, 12.4, 13, z - 1.9, z - 1.6, DARKBuildingParts, 1.7, 'ftb'); for (const x of [-1.35, 1.35]) g.box(x - .12, x + .12, 13, 16.6, z - 1.9, z - 1.7, DARKBuildingParts, 1.6, 'flr'); g.box(-.12, .12, 3.9, 12.4, z - 1.9, z - 1.72, DARKBuildingParts, 1.2, 'flr'); if (L) for (const x of [-3, -1.05, 1.05, 3]) { g.box(x - .55, x + .55, 8.4, 11.8, z - 1.9, z - 1.8, DARKBuildingParts, .9, 'f').box(x - .55, x + .55, 5, 7.6, z - 1.9, z - 1.8, DARKBuildingParts, .9, 'f'); }
  g.archband(o, .5, .35, TRIM, { z }).archband(o, 1.75, .18, TRIM, { z }); if (L) rib(g, g.arcPts(o, 2.05), .22, z, z + .5, TRIM, 1.05);
  for (const s of [-1, 1]) { const Q = [[s * 5.3, top(5.3) - .3], [0, top(0) + .15]]; rib(g, Q, .45, z - .6, z + .75, TRIM, 1.05); rib(g, Q.map(([x, y]) => [x, y - 1.75]), .16, z, z + .35, TRIM, 1); if (L) for (let i = 0; i < 4; i++) { const x = s * (.9 + i * 1.12), y = top(x) - .65; g.quad([x - .32, y - .5 - .33 * s, z + .1], [x + .32, y - .5 + -.33 * s, z + .1], [x + .32, y + .35 - .33 * s, z + .1], [x - .32, y + .35 + .33 * s, z + .1], DARKBuildingParts, .7); }
    for (const [x, t] of [[1, 28.9], [2.1, 27.7], [3.25, 26.6], [4.35, 25.3]]) g.box(s * x - .33, s * x + .33, top(x) - .2, t, z - .7, z + .35, TRIM, 1.03, L ? 'flrt' : 'ft'); for (const x of [1.55, 2.68, 3.8]) g.box(s * x - .26, s * x + .26, top(x) - .2, top(x) + 1.3, z - .6, z + .1, TRIM, .98, 'ft'); }
  g.box(-.36, .36, 23, 31.8, z, z + 1, TRIM, 1.04, 'flr'); g.ball(0, 22.7, z + .55, .45, .5, .45, { n: L ? 8 : 5 }); g.lathe(0, z + .5, [[.4, 31.6], [.62, 32], [.4, 32.3], [.55, 33], [.45, 33.6], [.05, 34]], { n: L ? 10 : 6 });
  for (const s of [-1, 1]) { const x = s * 6.1; turret(g, x, 1.9, [[1.75, 0], [1.75, 3.2], [1.5, 3.4], [1.5, 13.7], [1.95, 13.9, TRIM], [1.95, 14.5, TRIM], [1.2, 16, TRIM], [1.2, 24.8, TRIM], [1.6, 25.4, TRIM], [1.6, 26.2, TRIM]], 27.6, { thick: .5 }); if (L) g.box(x - .62, x + .62, 8.2, 10.4, 3.3, 3.55, TRIM, 1.05, 'ftblr').quad([x - .62, 8.2, 3.5], [x, 7.4, 3.5], [x, 7.4, 3.5], [x + .62, 8.2, 3.5], TRIM, 1); } g.box(-7.3, 7.3, 16.6, 19.4, 0, .7, WALLBuildingParts, .9, 'fb'); };
/** four steps between two low walls with posts */
const steps = (n = 4, h = 3.9, w = 4.6, run = 1.35) => g => { const L = g.lod, z0 = 2.2; for (let i = 0; i < n; i++) g.box(-w, w, 0, h * (n - i) / n, z0, z0 + (i + 1) * run, TRIM, 1 - .03 * (i % 2), 'ft'); const e = z0 + n * run; for (const s of [-1, 1]) { const x = s * (w + .95); g.box(x - .75, x + .75, 0, 3.6, z0, e + .3, TRIM, .97, 'flrt'); if (g.speck) continue; g.box(x - 1.05, x + 1.05, 0, 4.1, e - .3, e + 1.8, TRIM, 1, 'flrt').box(x - 1.2, x + 1.2, 4.1, 4.5, e - .45, e + 1.95, TRIM, 1.05, 'ftblr'); g.quad([x - 1.05, 4.5, e + 1.8], [x + 1.05, 4.5, e + 1.8], [x, 5.7, e + .75], [x, 5.7, e + .75], TRIM, 1).quad([x + 1.05, 4.5, e + 1.8], [x + 1.05, 4.5, e - .3], [x, 5.7, e + .75], [x, 5.7, e + .75], TRIM, .9).quad([x - 1.05, 4.5, e - .3], [x - 1.05, 4.5, e + 1.8], [x, 5.7, e + .75], [x, 5.7, e + .75], TRIM, .9).quad([x + 1.05, 4.5, e - .3], [x - 1.05, 4.5, e - .3], [x, 5.7, e + .75], [x, 5.7, e + .75], TRIM, .85); if (L) g.box(x - .6, x + .6, 1.2, 3.2, e + 1.8, e + 1.95, TRIM, .85, 'ftblr'); } };

/* ---------- middle of the tower ---------- */
const ZA = 20.2, M1 = 26, mid = (g, w, h) => { const c = w / 2, y = v => Z(v) - ZA, L = g.lod, o = op(c, 3, y(26.4), y(35.9), 1.5), N = [-1, 1].map(s => op(c + s * 3.75, 1.75, y(26.4), y(34.6), .9)); g.wall(0, w, 0, h, [o, ...N]).reveal(o, 1.3, TRIM).sash(o, 'fix', { d: 1, nx: 2, ny: 4, f: .28 }); for (const n of N) { g.reveal(n, .7, TRIM); const A = g.arcPts(n), s = A[0][1]; g.rect(n.x0, n.x1, n.y0, s, -.7, WALLBuildingParts, .8); for (let i = 0; i + 1 < A.length; i++) g.quad([A[i][0], s, -.7], [A[i + 1][0], s, -.7], [A[i + 1][0], A[i + 1][1], -.7], [A[i][0], A[i][1], -.7], WALLBuildingParts, .72); g.archband(n, .3, .2, TRIM); } g.archband(o, .55, .3, TRIM); for (const s of [-1, 1]) g.box(c + s * 1.9 - .28, c + s * 1.9 + .28, o.y0, y(33.4), 0, .3, TRIM, 1.03, 'flr');
  rib(g, [[c - 6.3, y(32.9)], [c - 6.3, y(36.3)], [c - 3.7, y(36.3)], [c - 3.7, y(38.3)], [c - 1.4, y(38.3)], [c, y(39.8)], [c + 1.4, y(38.3)], [c + 3.7, y(38.3)], [c + 3.7, y(36.3)], [c + 6.3, y(36.3)], [c + 6.3, y(32.9)]], .32, 0, .5, TRIM, 1.05); g.box(c - 5, c + 5, y(25.8), y(26.4), 0, .5, TRIM, 1.03, 'ftb'); };
const upper = (g, w, h) => { const y = v => Z(v) - ZA - M1; for (const s of [-1, 1]) { const o = op(w / 2 + s * 4.9, .95, y(55.4), y(59.4)); g.wall(s < 0 ? 0 : w / 2, s < 0 ? w / 2 : w, 0, h, [o]).reveal(o, 1).rect(o.x0, o.x1, o.y0, o.y1, -1, GLASS); g.box(o.x0 - .35, o.x0, o.y0 - .3, o.y1 + .3, 0, .12, TRIM, 1.02, 'fl').box(o.x1, o.x1 + .35, o.y0 - .3, o.y1 + .3, 0, .12, TRIM, 1.02, 'fr'); label(g, w / 2 + s * 4.9, 1.75, y(59.6), y(60.4), 0, { r: .22, out: .4 }); } };
/** great gable of the middle: broad sloping band of smooth stone, stone fingers above and below, a post with a finial */
const gable = g => { const L = g.lod, top = x => Z(50.9) - abs(x) * .86, band = (s, e, r, z0, z1, t) => rib(g, [[s * 7.9, top(7.9) - e], [0, top(0) - e]], r, z0, z1, TRIM, t); for (const s of [-1, 1]) { band(s, 1.75, 1.3, 0, .35, 1); band(s, .1, .32, -.2, .95, 1.06); if (g.speck) continue; band(s, .8, .14, .3, .65, 1); band(s, 3.45, .2, .2, .6, 1.02); for (const [x, t] of [[1.9, 53.9], [3.5, 52.4], [4.95, 51], [6.4, 49.4]]) g.box(s * x - .4, s * x + .4, top(x) - .3, Z(t), 0, .8, TRIM, 1.03, 'flrt'); for (const x of [2.7, 4.2, 5.7, 7.1]) g.box(s * x - .36, s * x + .36, top(x) - .3, top(x) + 1.3, 0, .5, TRIM, .98, L ? 'flrt' : 'ft'); for (const [x, b] of [[1.9, 42], [3.5, 40.3], [4.95, 38.8], [6.4, 37.2]]) g.box(s * x - .4, s * x + .4, Z(b), top(x) - 3.3, 0, .5, TRIM, 1, 'fblr'); }
  g.box(-.46, .46, Z(42.6), Z(55.4), .1, 1.5, TRIM, 1.05, 'flr'); g.lathe(0, .8, [[.1, Z(41)], [.6, Z(41.8)], [.4, Z(42.4)], [.65, Z(42.9)]], { n: L ? 10 : 5 }); g.lathe(0, .8, [[.55, Z(55.2)], [.85, Z(55.6)], [.6, Z(56)], [.7, Z(57.3)], [1.15, Z(58)], [1.15, Z(58.6)], [.5, Z(58.9)], [.42, Z(59.4)], [.05, Z(60)]], { n: L ? 12 : 6 }); };
const midTower = g => { turret(g, 0, 0, [[2.2, ZA - .5], [2.2, Z(36.8)], [2.55, Z(37.1), TRIM], [2.55, Z(37.6), TRIM], [2.2, Z(38)], [2.2, Z(47.8)], [2.95, Z(48.8), TRIM], [2.95, Z(50.4), TRIM]], Z(52), { thick: .8 }); slits(g, 0, 0, 2.2, [[Z(30.1), Z(32.8)], [Z(41.6), Z(44)]], .5); };
const bartizan = g => { const q = v => Z(v) - 58; stack(g, 0, 0, [[.25, q(59.4)], [.55, q(59.8), TRIM], [.55, q(60.2), TRIM], [1.1, q(60.9), TRIM], [1.1, q(61.4), TRIM], [1.6, q(62.4), TRIM]]); turret(g, 0, 0, [[1.6, q(62.4)], [1.6, q(69.8)], [2.28, q(70.9), TRIM], [2.28, q(72.7), TRIM]], q(74.4), { thick: .7 }); };

/* ---------- tall shaft ---------- */
const S0 = Z(66), S1 = Z(143), AP = z => 7.65 - (z - S0) * 1.45 / (S1 - S0), T8 = Math.tan(PI / 8);
/** one side of the shaft with its two narrow windows; it leans inwards on the way up */
const face = W => g => { const q = (x, z, d = 0, k = 1) => [x * k, z - S0, AP(z) + d], hw = z => AP(z) * T8, tr = (za, zb, xa, xb, t = 1) => g.quad([xa(za), za - S0, AP(za)], [xb(za), za - S0, AP(za)], [xb(zb), zb - S0, AP(zb)], [xa(zb), zb - S0, AP(zb)], WALLBuildingParts, t), L = z => -hw(z), R = hw; let z = S0; if (g.speck) { tr(S0, S1, L, R); for (const [a, b] of W) g.quad(q(-.75, a, .08), q(.75, a, .08), q(.75, b, .08), q(-.75, b, .08), DARKBuildingParts, .5); return g; }
  for (const [a, b] of W) { tr(z, a, L, R); tr(a, b, L, () => -.8); tr(a, b, () => .8, R); const d = -1.1; g.quad(q(-.8, a), q(-.8, a, d), q(-.8, b, d), q(-.8, b), WALLBuildingParts, .7).quad(q(.8, a, d), q(.8, a), q(.8, b), q(.8, b, d), WALLBuildingParts, .7).quad(q(-.8, a), q(.8, a), q(.8, a, d), q(-.8, a, d), TRIM, 1).quad(q(-.8, b, d), q(.8, b, d), q(.8, b), q(-.8, b), WALLBuildingParts, .5).quad(q(-.8, a, d), q(.8, a, d), q(.8, b, d), q(-.8, b, d), GLASS); if (g.lod) for (let i = 1; i < 4; i++) { const y = a + (b - a) * i / 4; g.quad(q(-.8, y - .08, d + .1), q(.8, y - .08, d + .1), q(.8, y + .08, d + .1), q(-.8, y + .08, d + .1), FRAME); }
    g.at(0, 0, AP(b) - .1, v => { label(v, 0, 1.9, b - S0 - .9, b - S0 + .55, 0, { r: .22, out: .5 }); }); z = b; } tr(z, S1, L, R); const n = g.lod ? 6 : 1; for (let i = 0; i < n; i++) { const a = S0 + (S1 - S0) * i / n, b = S0 + (S1 - S0) * (i + 1) / n; g.bar([-hw(a), a - S0, AP(a) - .12], [-hw(b), b - S0, AP(b) - .12], .36, .34, { k: TRIM, n: g.lod ? 8 : 5 }); } };
const tourelle = g => { const q = v => Z(v) - 140; if (!g.speck) stack(g, 0, 0, [[.2, q(141.3)], [.45, q(141.7), TRIM], [.45, q(142.1), TRIM], [.8, q(142.6), TRIM], [.8, q(143.2), TRIM], [1.27, q(143.8), TRIM]]); turret(g, 0, 0, [[1.27, q(143.6)], [1.27, q(150.3)], [1.6, q(151), TRIM], [1.6, q(152), TRIM]], q(153.5), { thick: .5 }); };
/** parapet between two of the small turrets at the top, on blocks, with tall narrow teeth */
const topWall = g => { const q = v => Z(v) - 140, a = 6.35, w = 2.1; g.box(-w, w, q(145.4), q(146.5), a - 1.2, a + .45, TRIM, 1, 'ftb'); g.box(-w, w, q(146.5), q(148), a - 1.2, a + .1, WALLBuildingParts, 1, 'ft'); if (g.speck) return g; for (const x of [-1.4, -.5, .5, 1.4]) g.box(x - .22, x + .22, q(144.3), q(145.4), a - 1, a + .3, TRIM, 1, 'fblr'); for (const x of [-1.05, 0, 1.05]) g.box(x - .3, x + .3, q(148), q(149.8), a - 1, a + .15, TRIM, 1.03, 'ftlr'); };
/** iron look-out with a copper dome */
const cupola = g => { const q = v => Z(v) - 150, L = g.lod, a = 5.05, w = a * T8; stack(g, 0, 0, [[5.7, q(151)], [5.7, q(153.4), TRIM], [5.2, q(153.8), TRIM]]); if (g.speck) { stack(g, 0, 0, [[a, q(153.8)], [a, q(161), TRIM], [6, q(161.6), CANVAS], [6, q(162.2), CANVAS], [4.9, q(165.6), CANVAS], [3.1, q(169), CANVAS], [.9, q(172), CANVAS], [.1, q(181.5), CANVAS]]); return sides(g, 0, 0, v => v.rect(-1.3, 1.3, q(154.6), q(160.3), a + .06, GLASS)); }
  sides(g, 0, 0, v => { const o = { x0: -1.4, x1: 1.4, y0: q(154.4), y1: q(160.4) }; v.wall(-w, w, q(153.8), q(161), [o], TRIM, a); v.reveal(o, .5, TRIM, a).sash(o, 'fix', { d: .4, z: a, nx: 1, ny: 3, f: .25, blind: false }); v.box(-1.75, 1.75, q(160.4), q(160.8), a, a + .35, TRIM, 1.05, 'ftb'); for (const s of [-1, 1]) v.box(s * w - .42, s * w + .42, q(153.8), q(161), a - .1, a + .3, TRIM, 1.03, 'flr'); });
  stack(g, 0, 0, [[a + .3, q(161)], [5.9, q(161.5), CANVAS], [6.05, q(162.1), CANVAS], [5, q(162.4), CANVAS], [5.05, q(163.4), CANVAS], [4.95, q(165), CANVAS], [4.6, q(166.6), CANVAS], [3.95, q(168.1), CANVAS], [3.1, q(169.3), CANVAS], [2.15, q(170.2), CANVAS], [1.35, q(171.2), CANVAS], [.95, q(172.2), CANVAS], [.72, q(173.4), CANVAS]], CANVAS); if (L) sides(g, 0, 0, v => { const n = 9; for (let i = 0; i < n; i++) v.box(-1.95 + i * .49 - .07, -1.95 + i * .49 + .07, q(162.2), q(163.5), 5.6, 5.72, CANVAS, 1, 'flr'); v.box(-2.3, 2.3, q(163.4), q(163.6), 5.55, 5.8, CANVAS, 1.05, 'ftb'); }); const R = [[5.05, 163.4], [4.95, 165], [4.6, 166.6], [3.95, 168.1], [3.1, 169.3], [2.15, 170.2], [1.35, 171.2], [.95, 172.2]]; if (L) for (let i = 0; i < 8; i++) { const e = (i + .5) * PI / 4; for (let j = 0; j + 1 < R.length; j++) { const p = ([r, y]) => [r * 1.09 * sin(e), q(y), r * 1.09 * cos(e)]; g.bar(p(R[j]), p(R[j + 1]), .13, .13, { k: CANVAS, n: 5 }); } }
  g.lathe(0, 0, [[.7, q(173.2)], [1, q(173.5)], [1, q(173.9)], [.42, q(174.2)], [.16, q(177.8)], [.5, q(178.2)], [.5, q(178.9)], [.1, q(179.2)], [.03, q(182)]], { k: CANVAS, n: L ? 12 : 6 }); };

const STONEWaterTower = { wall: '#c3b48f', trim: '#cdbf9c', frame: '#2f2c26', roof: '#57544c', canvas: '#6a4a30', dark: '#3a2b1f', wall2: '#a89a7a' };
/** clean cream-yellow stone when new, scorched in 1871, black with coal smoke by 1900, washed and patched in 1912 and 1913 */
const AGE = c => [[1869, { wall: '#dcc68f', trim: '#e6d3a0', soot: .08, ...c?.new }], [1871, { wall: '#dcc68f', trim: '#e6d3a0', soot: .1, ...c?.new }], [1872, { wall: '#b8a680', trim: '#c4b48f', soot: .5, ...c?.old }], [1900, { wall: '#9d9074', trim: '#aa9d80', soot: .62, ...c?.old }], [1911, { wall: '#988b70', trim: '#a5987c', soot: .66, ...c?.old }], [1914, { wall: '#c2b38e', trim: '#ccbe9a', soot: .14, ...c?.late }], [1928, { wall: '#b9ab8a', trim: '#c5b897', soot: .24, ...c?.late }]];
const DOME = { new: { canvas: '#5b554c' }, old: { canvas: '#5d5b50' }, late: { canvas: '#a9ab9d' } }, SQ = k => [P(-k, -k), P(k, -k), P(k, k), P(-k, k)];
const front = (b, i, f) => { const c = [[0, -1], [1, 0], [0, 1], [-1, 0]][i], y = YAW + i * PI / 2; f((s, d) => P(-c[1] * s + c[0] * d, c[0] * s + c[1] * d), y); };

const tower = {
  id: 'water-tower', name: 'Chicago Water Tower', from: 1869, z0: Z0, at: [251.6, 3880], mid: [CX, CY], course: 1.35, soot: .3, rock: .8, stone2: true, outline: SQ(25.5), palette: { ...STONEWaterTower, canvas: '#a9ab9d' }, age: AGE(DOME),
  build(b) { const C = (n, w, h, f, o) => b.cell(n, w, h, f, o), bL = C('bl', 14.2, WH, bayL(8.9)), bR = C('br', 14.2, WH, bayL(5.3)), bM = C('bm', 14.6, WH, (g, w, h) => g.rect(0, w, 0, h)), co = C('co', 1.433, 3.3, corbel(), { out: [.9, 2.2, 3.3] }), me = C('me', 1.433, 3.1, tooth(), { open: true }), m1 = C('m1', 20, M1, mid), m2 = C('m2', 20, Z(63.6) - ZA - M1, upper), c2 = C('c2', 1.82, Z(66.6) - Z(63.6), corbel({ b: .5 }), { out: [1, 1.9, 2.6] }), e2 = C('e2', 1.82, Z(69.6) - Z(66.6), tooth({ a: .24, y: .8 }), { open: true });
    for (let i = 0; i < 4; i++) front(b, i, (p, y) => { b.wall([p(-21.5, 21.5), p(21.5, 21.5)], Z0, [{ h: WH, c: [[bL, 1, 14.2], [bM, 1, 14.6], [bR, 1, 14.2]] }, { h: 3.3, c: [[co, 30]] }, { h: 3.1, c: [[me, 30]] }], { mitre: [1, 1], deep: 1.1 }); b.blank(p(-21.5, 21.5), p(21.5, 21.5), Z0 - 6, Z0, WALLBuildingParts); b.wall([p(-10, 10), p(10, 10)], Z0 + ZA, [{ h: M1, c: [[m1, 1]] }, { h: Z(63.6) - ZA - M1, c: [[m2, 1]] }, { h: Z(66.6) - Z(63.6), c: [[c2, 11]] }, { h: Z(69.6) - Z(66.6), c: [[e2, 11]] }], { mitre: [1, 1], deep: 1.1 });
      const at = (n, s, d, z, w, h, f, t = y) => { const q = p(s, d); b.piece(n, q[0], q[1], Z0 + z, t, w, h, f); }; at('porch', 0, 21.5, 0, 16, 34, porch); if (i !== 1) at('steps', 0, 21.5, 0, 13, 6, steps()); at('gable', 0, 10, 0, 16, 61, gable); at('corner', 21.5, 21.5, 0, 10, 43, corner); at('mt', 9.95, 9.95, 0, 6, 53, midTower); at('bz', 9.9, 9.9, 58, 5, 15, bartizan); b.piece('fa', CX, CY, Z0 + S0, y, 14, S1 - S0, face([[Z(70.4), Z(77)], [Z(108.6), Z(115.3)]])); b.piece('fb', CX, CY, Z0 + S0, y + PI / 4, 14, S1 - S0, face([[Z(89.8), Z(96.8)], [Z(126.9), Z(133.9)]])); for (const k of [0, 1]) { const t = y + PI / 4 * k, a = t + PI / 8, r = 6.45; b.piece('to', CX + r * sin(a), CY - r * cos(a), Z0 + 140, a, 3.4, 15.5, tourelle); b.piece('tw', CX, CY, Z0 + 140, t, 5, 11, topWall); } });
    b.roof(SQ(21.4), Z0 + 20.8, { mat: ROOF }); b.roof(SQ(9.9), Z0 + Z(66.8), { mat: ROOF }); b.roof(ring(6.3).slice(0, 8).map(([x, z]) => P(x, -z)).reverse(), Z0 + Z(147.4), { mat: ROOF }); b.piece('cupola', CX, CY, Z0 + 150, YAW, 13, 32, cupola); },
  record: ['Plan, stages, turrets, gables, windows, cupola: measured drawings of the Historic American Buildings Survey, 1994', 'Heights: photographs from before the fire of 1871, of 1928 and 2007, solved together (2 to 3 pixels off)', 'East steps taken away in 1920 when Michigan Avenue was widened; fire damage to the stone repaired in 1912 and 1913', 'Dark dome before the fire, pale dome in 1928'],
  guess: ['How dark the stone was in each year; the colours follow what coal smoke did to this limestone', 'Drawings of the four sides differ only in the steps'],
};
/** steps of the east door, taken away in 1920 */
const eastSteps = { id: 'water-tower-east-steps', name: 'Chicago Water Tower, east steps', from: 1869, to: 1919, z0: Z0, at: [251.6, 3880], course: 1.35, rock: .8, stone2: true, soot: .3, outline: [P(23.5, -6.5), P(31, -6.5), P(31, 6.5), P(23.5, 6.5)], palette: STONEWaterTower, age: AGE(), build(b) { front(b, 1, (p, y) => { const q = p(0, 21.5); b.piece('steps', q[0], q[1], Z0, y, 13, 6, steps()); }); }, record: ['Measured drawings, sheet 2: removed in 1920'], guess: [] };

/* ---------- pumping station ---------- */
const HX = 420.7, HY = 3913.7, YS = 1.7 * PI / 180, H = (u, v) => [HX + u * cos(YS) - v * sin(YS), HY + u * sin(YS) + v * cos(YS)], AT = [390, 4010];
const lattice = (g, o, z = -.75) => { if (g.lod < 2) return; for (let i = -9; i < 18; i++) for (const s of [-1, 1]) { const w = o.x1 - o.x0, q = .62, h = o.y1 - o.y0, a = i * q * 1.4, P = t => [o.x0 + t * w, o.y0 + a + s * t * w * 1.4 + (s < 0 ? w * 1.4 : 0)]; let p = P(0), e = P(1); if (max(p[1], e[1]) > o.y1 || min(p[1], e[1]) < o.y0) continue; g.quad([p[0], p[1], z + .02], [e[0], e[1], z + .02], [e[0], e[1] + .09, z + .02], [p[0], p[1] + .09, z + .02], FRAME, 1); } };
/** wall with windows [[middle, width, foot, head, pointed label?], ...] in smooth frames under a stone label */
const holes = (L, o = {}) => (g, w, h) => { const Q = L.map(([c, ww, a, e]) => op(c, ww, a, e)); if (o.door) Q.push({ ...op(o.door[0], o.door[1], 0, o.door[2], o.door[1] * .22), nosill: true, door: true }); g.wall(0, w, 0, h, Q); Q.forEach((q, i) => { g.reveal(q, .9, TRIM); if (q.door) { g.rect(q.x0, q.x1, 0, q.y1 - q.arch, -.9, DARKBuildingParts, 1.6); const A = g.arcPts(q); for (let j = 0; j + 1 < A.length; j++) g.quad([A[j][0], q.y1 - q.arch, -.9], [A[j + 1][0], q.y1 - q.arch, -.9], [A[j + 1][0], A[j + 1][1], -.9], [A[j][0], A[j][1], -.9], GLASS); g.box((q.x0 + q.x1) / 2 - .1, (q.x0 + q.x1) / 2 + .1, 0, q.y1 - q.arch, -.9, -.75, DARKBuildingParts, 1, 'flr').archband(q, .5, .25, TRIM); return; } const tall = q.y1 - q.y0 > 9; g.sash(q, tall ? 'fix' : 'dh2', { d: .8, nx: 1, ny: tall ? 3 : 2, f: .24 }); lattice(g, q); g.box(q.x0 - .5, q.x1 + .5, q.y0 - .55, q.y0, 0, .45, TRIM, 1.05, g.lod ? 'ftblr' : 'ftb'); for (const s of [-1, 1]) g.box(s < 0 ? q.x0 - .45 : q.x1, s < 0 ? q.x0 : q.x1 + .45, q.y0, q.y1 + .1, 0, .08, TRIM, 1, 'f'); label(g, (q.x0 + q.x1) / 2, (q.x1 - q.x0) / 2 + .75, q.y1 - 1.2, q.y1 + .45, L[i][4] ? .8 : 0, { r: .2, out: .42, foot: 1.2 }); }); if (o.foot) g.box(0, w, 0, o.foot, 0, .35, WALLBuildingParts, 1, 'ft'); if (o.string) g.mould(0, w, [[h - 1.2, 0], [h - .9, .35], [h - .3, .45], [h, 0]], TRIM); };
/** turret at a corner of the front building; in the first years a slender turret stood on it */
const headTurret = g => { turret(g, 0, 0, [[3.5, 0], [3.5, 3.2], [3.1, 3.5], [3.1, 18.6], [3.35, 19, TRIM], [3.35, 20.4, TRIM]], 21.6, { thick: .4 }); turret(g, 0, 0, [[2.85, 20.4], [2.85, 34], [3.1, 34.4, TRIM], [3.1, 34.9, TRIM], [2.6, 35.3], [2.6, 45.3], [3, 46.2, TRIM], [3, 47.4, TRIM]], 49.4, { thick: .8 }); slits(g, 0, 0, 2.6, [[41, 44.6]], .6); };
const slender = g => { turret(g, 0, 0, [[1.6, 0], [1.6, 13], [2.05, 14, TRIM], [2.05, 15.2, TRIM]], 16.8, { thick: .5 }); slits(g, 0, 0, 1.6, [[2.5, 6]], .5); };
const junction = g => { stack(g, 0, 0, [[.4, 0], [1.9, 3.4, TRIM], [2.15, 3.6, TRIM]]); turret(g, 0, 0, [[2.05, 3.6], [2.05, 11.4], [2.7, 12.3, TRIM], [2.7, 13.3, TRIM]], 14.8, { thick: .6 }); slits(g, 0, 0, 2.05, [[7.6, 10.6]], .5); };
/** entrance of the front building: two slim turrets, door, three narrow lights, gable with a sloping coping and a pinnacle */
const pavilion = g => { const L = g.lod, z = 2.1, k = 5.3, e = x => 42.3 - abs(x) * .78, door = { x0: -3, x1: 3, y0: 1.6, y1: 13.2, arch: 1.7, nosill: true }, W = [op(0, 2.7, 23.2, 33.2, 1.1), op(-3, 1.6, 23.2, 31.2), op(3, 1.6, 23.2, 31.2)]; for (const s of [-1, 1]) turret(g, s * 6.64, 1.6, [[2.1, 0], [2.1, 3], [1.75, 3.3], [1.75, 14.8], [2.05, 15, TRIM], [1.75, 16, TRIM], [1.75, 21], [2.15, 21.8, TRIM], [2.15, 22.6, TRIM], [1.55, 23.6, TRIM], [1.55, 35], [1.8, 35.3, TRIM], [1.55, 36, TRIM], [1.55, 44], [2, 44.8, TRIM], [2, 46.3, TRIM]], 47.8, { thick: .5 });
  if (g.speck) return g.rect(-5, 5, 0, 38, z, WALLBuildingParts).quad([-5, 38, z], [5, 38, z], [0, 42.3, z], [0, 42.3, z], WALLBuildingParts).rect(-3, 3, 1.6, 12.4, z + .06, DARKBuildingParts, 1.2).rect(-1.3, 1.3, 23.2, 32.6, z + .06, GLASS).box(-.4, .4, 40, 52.5, z - .4, z + .4, TRIM, 1, 'flrt');
  g.wall(-k, k, 0, e(k), [door, ...W], WALLBuildingParts, z).quad([-k, e(k), z], [k, e(k), z], [0, e(0), z], [0, e(0), z], WALLBuildingParts); g.reveal(door, 1.8, TRIM, z).rect(door.x0, door.x1, 1.6, door.y1 - door.arch, z - 1.8, DARKBuildingParts, 1.6); const A = g.arcPts(door); for (let j = 0; j + 1 < A.length; j++) g.quad([A[j][0], 11.5, z - 1.8], [A[j + 1][0], 11.5, z - 1.8], [A[j + 1][0], A[j + 1][1], z - 1.8], [A[j][0], A[j][1], z - 1.8], GLASS); g.box(-.12, .12, 1.6, 11.5, z - 1.8, z - 1.6, DARKBuildingParts, 1, 'flr').archband(door, .9, .3, TRIM, { z }); for (const o of W) { g.reveal(o, .8, TRIM, z).sash(o, 'fix', { d: .7, z, nx: 1, ny: 3, f: .2 }); g.box(o.x0 - .25, o.x0, o.y0, o.y1 - .6, z, z + .3, TRIM, 1.03, 'flr').box(o.x1, o.x1 + .25, o.y0, o.y1 - .6, z, z + .3, TRIM, 1.03, 'flr'); }
  g.archband(W[0], .4, .4, TRIM, { z }); label(g, 0, 4.5, 30.4, 32.2, .8, { z, step: 2.4, r: .22, out: .45 }); g.box(-4.8, 4.8, 22.6, 23.2, z, z + .5, TRIM, 1.05, 'ftb'); g.box(-k, k, 16.6, 17.4, z, z + .7, TRIM, 1.03, 'ftb'); for (let i = 0; i < 7; i++) g.box(-4.8 + i * 1.45, -4 + i * 1.45, 17.4, 20.4, z, z + .5, TRIM, 1.02, L ? 'flrt' : 'ft'); g.box(-k, k, 17.4, 19, z, z + .3, TRIM, .96, 'ft'); for (const s of [-1, 1]) { rib(g, [[s * 5.4, e(5.4) + .1], [0, e(0) + .25]], .42, z - .7, z + .6, TRIM, 1.05); rib(g, [[s * 5, e(5) - 1.9], [0, e(0) - 1.9]], .16, z, z + .3, TRIM, 1); for (const [x, q] of [[1.6, 2.6], [3.1, 2.4], [4.4, 2.2]]) g.box(s * x - .35, s * x + .35, e(x), e(x) + q, z - .6, z + .3, TRIM, 1.03, 'flrt'); }
  g.lathe(0, z, [[.1, 38.6], [.5, 39.2], [.42, 40], [.42, 46], [.75, 46.6], [.45, 47.2], [.6, 47.8], [.05, 53.2]], { n: L ? 8 : 4 }); for (let i = 0; i < 3; i++) g.box(-4.4, 4.4, 0, 1.6 - i * .5, z, z + 1.6 + i * 1.3, TRIM, 1, 'ftlr'); };
/** corner of the engine hall: heavy pier with a sloping foot, and two small turrets on it, one over each wall */
const hallCorner = g => { const L = g.lod, A = PI / 4; stack(g, 0, 0, [[5.6, 0], [5.6, 8.6], [3.7, 16.8, TRIM], [3.7, 30], [3.95, 30.3, TRIM], [3.4, 31.4, TRIM], [3.4, 45.5], [3.4, 45.6, TRIM], [0, 45.6, TRIM]]); if (g.speck) { for (const s of [-1, 1]) turret(g, s * 2.4, .5, [[1.5, 38], [1.5, 49], [1.9, 50, TRIM]], 53.3); return g; } if (L) for (let i = 0; i < 4; i++) { const y = 8.8 + i * 2, r = 5.62 - i * .46; stack(g, 0, 0, [[r, y - .2], [r + .22, y, TRIM], [r + .22, y + .2, TRIM], [r - .05, y + .5, TRIM]]); } for (const s of [-1, 1]) { stack(g, s * 2.4, .5, [[.3, 36.5], [1.5, 39.5]]); turret(g, s * 2.4, .5, [[1.5, 39.5], [1.5, 49], [1.95, 50, TRIM], [1.95, 51.6, TRIM]], 53.3, { thick: .5 }); } slits(g, 0, 0, 3.7, [[19, 23], [25.5, 29]], .55, [0, 2, 6]); };
const chimney = g => { const L = g.lod; stack(g, 0, 0, [[7.4, 0], [7.4, 48, WALLBuildingParts], [7.9, 49, TRIM], [7.9, 51, TRIM], [6.4, 52.5, TRIM], [4.75, 118], [5, 118.4, TRIM]]); if (g.speck) return turret(g, 0, 0, [[4.75, 118], [5.9, 122, TRIM], [5.9, 125, TRIM]], 127, { thick: .8 }); sides(g, 0, 0, v => { for (const x of [-1.5, 0, 1.5]) v.box(x - .38, x + .38, 118.4, 122, 4.6, 5.75, TRIM, 1, 'fblr'); }); stack(g, 0, 0, [[4.9, 118.4], [4.9, 122], [5.9, 122.3, TRIM], [5.9, 124.8, TRIM]]); crown(g, 0, 0, 5.9, 124.8, 126.6, { thick: .9 }); stack(g, 0, 0, [[4.6, 124.8], [4.6, 129.8, TRIM], [3.2, 129.8, TRIM], [3.2, 126, DARKBuildingParts, .4], [0, 126, DARKBuildingParts, .3]]); };
const BODY = [19, 16], TOPWaterTower = 35, crownRows = b => [b.cell('ca', 1.85, 4.4, corbel({ arch: true, b: .34, d: .9 }), { out: [.95, 3, 4.4] }), b.cell('te', 1.55, 2.8, tooth({ a: .2, y: .7, back: .9 }), { open: true })];
const station = {
  id: 'pumping-station', name: 'Chicago Avenue pumping station', from: 1869, z0: Z0, at: AT, mid: [HX, HY], course: 1.35, soot: .3, rock: .8, stone2: true, outline: [H(-64, -33), H(-40, -33), H(-40, -80), H(88, -80), H(88, 80), H(-40, 80), H(-40, 33), H(-64, 33)], palette: { ...STONEWaterTower, roof: '#5b5f62', canvas: '#6d6a62' }, age: AGE(),
  build(b) { const C = (n, w, h, f, o) => b.cell(n, w, h, f, o), [ca, te] = crownRows(b), G = [6.5, 15.2], U = [2.8, 10.8], V = v => v + 2.6, up = [{ h: 4.4, c: [[ca, 0]] }, { h: 2.8, c: [[te, 0]] }], wall = (A, B, L1, L2, n, o = {}) => { const w = hypot(B[0] - A[0], B[1] - A[1]), c1 = C(n + '1', w, BODY[0], holes(L1, { foot: 3.2, string: !o.tall, door: o.door })), c2 = C(n + '2', w, BODY[1], holes(L2)); b.wall([A, B], Z0, [{ h: BODY[0], c: [[c1, 1, w]] }, { h: BODY[1], c: [[c2, 1, w]] }, { h: 4.4, c: [[ca, Math.round(w / 1.85)]] }, { h: 2.8, c: [[te, Math.round(w / 1.55)]] }], { mitre: o.mitre || [1, 1], deep: .9 }); b.blank(A, B, Z0 - 6, Z0, WALLBuildingParts); };
    /* front building towards the tower */
    wall(H(-60.5, V(29)), H(-60.5, V(6)), [[6.1, 3.7, ...G, 1], [15.9, 3.7, ...G, 1]], [[6.1, 3.7, ...U, 1], [15.9, 3.7, ...U, 1]], 'w'); wall(H(-60.5, V(6)), H(-60.5, V(-6)), [], [], 'm', { mitre: [0, 0] }); wall(H(-60.5, V(-6)), H(-60.5, V(-29)), [[7.1, 3.7, ...G, 1], [16.9, 3.7, ...G, 1]], [[7.1, 3.7, ...U, 1], [16.9, 3.7, ...U, 1]], 'e');
    wall(H(-35, V(29)), H(-60.5, V(29)), [[3.6, 4.4, ...G, 1], [10.6, 2, ...G, 1], [17.6, 4.4, ...G, 1]], [[4, 4.4, ...U, 1], [17.6, 4.4, ...U, 1]], 'n', { mitre: [0, 1] }); wall(H(-60.5, V(-29)), H(-35, V(-29)), [[7.9, 4.4, ...G, 1], [14.9, 2, ...G, 1], [21.9, 4.4, ...G, 1]], [[7.9, 4.4, ...U, 1], [21.5, 4.4, ...U, 1]], 's', { mitre: [1, 0] }); b.blank(H(-35.1, V(29)), H(-35.1, V(-29)), Z0 + 38.4, Z0 + 41.8, WALLBuildingParts);
    /* engine hall: two rows of tall narrow windows */
    const lo = [5.8, 16.4], hi = [1.4, 10.4], five = k => [-23.8, -11.9, 0, 11.9, 23.8].filter(x => k || x).map(x => [35 + x, 3, ...(k ? hi : lo)]), four = (k, f) => [5.4, 13.6, 22.3, 31].map(x => [f ? 48.1 - x : x, 3.2, ...(k ? hi : lo)]);
    for (const s of [1, -1]) wall(H(35 * s, 74.5 * s), H(-35 * s, 74.5 * s), five(0), five(1), s > 0 ? 'hn' : 'hs', { tall: 1, door: [35, 6, 9.8] }); wall(H(-35, 74.5), H(-35, V(29)), four(0), four(1), 'hw', { tall: 1 }); wall(H(-35, V(-29)), H(-35, -74.5), four(0, 1), four(1, 1), 'hx', { tall: 1 }); const E = Array.from({ length: 12 }, (_, i) => [8 + i * 12.1, 2.9]); wall(H(35, -74.5), H(35, 74.5), [], E.map(q => [...q, 6, 13.8]), 'he', { tall: 1 });
    b.roof([H(-60, V(-28.5)), H(-35, V(-28.5)), H(-35, V(28.5)), H(-60, V(28.5))], Z0 + 38.6, { mat: CANVAS }); const e = [H(-34.4, -73.9), H(34.4, -73.9), H(34.4, 73.9), H(-34.4, 73.9)], r = [H(0, -39.5), H(0, -39.5), H(0, 39.5), H(0, 39.5)]; slope(b, e, Z0 + 41.6, r, Z0 + 54.4); b.tops.push({ poly: e, z: Z0 + 41.6, holes: [] });
    const at = (n, p, z, t, w, h, f) => b.piece(n, p[0], p[1], Z0 + z, YS + t, w, h, f); for (const v of [30, -30]) at('ht', H(-60.2, V(v)), 0, -PI / 2, 8, 50, headTurret); at('pav', H(-60.5, V(0)), 0, -PI / 2, 18, 54, pavilion); at('jn', H(-34.6, V(32.4)), 35, -PI / 2, 6, 15, junction); at('jn', H(-34.6, V(-32.4)), 35, -PI / 2, 6, 15, junction);
    for (const [u, v] of [[-34.5, 73.8], [-34.5, -73.8], [34.5, -73.8], [34.5, 73.8]]) at('hc', H(u, v), 0, -3 * PI / 4, 12, 54, hallCorner); at('ch', H(38.5, 3.2), 0, 0, 16, 130, chimney);
    /* boiler house behind: low, plain */
    const B = [H(35, -80), H(87, -80), H(87, 74), H(35, 74)], bh = C('bh', 13, 21, holes([[6.5, 4, 6, 15]], { foot: 2.6 })), bc = C('bc', 2.4, 2.4, corbel({ d: .5, b: .4 })); for (let i = 0; i < 3; i++) { const w = hypot(B[i + 1][0] - B[i][0], B[i + 1][1] - B[i][1]); b.wall([B[i], B[i + 1]], Z0, [{ h: 21, c: [[bh, Math.round(w / 13)]] }, { h: 2.4, c: [[bc, Math.round(w / 2.4)]] }], { mitre: [1, 1] }); b.blank(B[i], B[i + 1], Z0 - 6, Z0, WALLBuildingParts); } slope(b, B, Z0 + 23.4, [H(56, -60), H(66, -60), H(66, 54), H(56, 54)], Z0 + 31); b.roof([H(56, -60), H(66, -60), H(66, 54), H(56, 54)], Z0 + 31, { mat: ROOF }); },
  record: ['Outline from the city survey; front, hall, corner turrets and chimney from photographs of before 1871, 1928 and 2007 solved together', 'Engine hall 142 by 60 feet inside, chimney 131 feet: city landmark booklet'], guess: ['Boiler house behind the hall: only its place and that it was low are known', 'East side of the hall'],
};
/** slender upper turrets on the front corners: there before 1871 and in the engraving of 1886, gone in the photograph of 1928 */
const stationTurrets = { id: 'pumping-station-turrets', name: 'Pumping station, slender turrets', from: 1869, to: 1912, z0: Z0, at: AT, course: 1.35, rock: .8, stone2: true, soot: .3, outline: [H(-63, -33), H(-57, -33), H(-57, 33), H(-63, 33)], palette: STONEWaterTower, age: AGE(), build(b) { for (const v of [30, -30]) { const p = H(-60.2, v + 2.6); b.piece('sl', p[0], p[1], Z0 + 47, YS - PI / 2, 5, 17, slender); } }, record: ['Photograph from before 1871, engraving published in 1886'], guess: ['Taken down with the repairs of 1912 and 1913'] };
/** wings and roof lights of the enlarged works */
const stationWings = { id: 'pumping-station-wings', name: 'Pumping station, later wings', from: 1906, z0: Z0, at: AT, course: 1.35, rock: .8, stone2: true, soot: .3, outline: [H(33, 75), H(33, 110), H(235, 110), H(235, 0), H(88, 0), H(88, 75)], palette: { ...STONEWaterTower, roof: '#5b5f62', canvas: '#6d6a62' }, age: AGE(),
  build(b) { const C = (n, w, h, f, o) => b.cell(n, w, h, f, o), wi = C('wi', 13, 20, holes([[3.8, 3.6, 7, 15.5], [9.2, 3.6, 7, 15.5]], { foot: 3 })), ca = C('ca', 1.85, 3.4, corbel({ d: .8, b: .45 }), { out: [.9, 2.2, 3.4] }), te = C('te', 1.55, 2.6, tooth({ a: .2, y: .7, back: .9 }), { open: true }), run = (A, B, m) => { const w = hypot(B[0] - A[0], B[1] - A[1]); b.wall([A, B], Z0, [{ h: 20, c: [[wi, Math.max(1, Math.round(w / 13))]] }, { h: 3.4, c: [[ca, Math.round(w / 1.85)]] }, { h: 2.6, c: [[te, Math.round(w / 1.55)]] }], { mitre: m || [1, 1], deep: .9 }); b.blank(A, B, Z0 - 6, Z0, WALLBuildingParts); };
    const O = [H(35, 74.5), H(35, 108.5), H(233, 108.5), H(233, 2), H(88, 2)]; run(O[1], O[0], [1, 0]); run(O[2], O[1]); run(O[3], O[2]); run(O[4], O[3]); b.roof([H(35.5, 74), H(88, 74), H(88, 108), H(35.5, 108)], Z0 + 21.6, { mat: CANVAS }); const X = [H(88, 2.5), H(232, 2.5), H(232, 108), H(88, 108)]; slope(b, X, Z0 + 23.6, [H(126, 40), H(194, 40), H(194, 71), H(126, 71)], Z0 + 34); b.roof([H(126, 40), H(194, 40), H(194, 71), H(126, 71)], Z0 + 34, { mat: ROOF }); b.tops.push({ poly: X, z: Z0 + 23.6, holes: [] });
    const lo = g => { turret(g, 0, 0, [[2.6, 0], [2.6, 17], [2.9, 17.4, TRIM], [2.3, 18.4, TRIM], [2.3, 29], [2.8, 30, TRIM], [2.8, 31.4, TRIM]], 33, { thick: .7 }); slits(g, 0, 0, 2.3, [[24, 28]], .6); }; for (const p of [H(35.4, 108), H(88, 108), H(232.6, 108), H(232.6, 2.4)]) b.piece('lt', p[0], p[1], Z0, YS, 7, 33, lo);
    const light = (w, d) => g => { const L = g.lod; for (const s of [0, 1, 2, 3]) g.on(0, 0, s * PI / 2, v => { const x = s % 2 ? d / 2 : w / 2, z = s % 2 ? w / 2 : d / 2; v.rect(-x, x, -4, 4.6, z, CANVAS, 1).rect(-x + .8, x - .8, 1, 4, z + .05, GLASS); if (L) for (let i = 1; i < 9; i++) v.box(-x + i * x * 2 / 9 - .15, -x + i * x * 2 / 9 + .15, 1, 4, z, z + .15, CANVAS, 1, 'flr'); }); const a = w / 2 + 1, c = d / 2 + 1; g.quad([-a, 4.6, c], [a, 4.6, c], [a, 8, 0], [-a, 8, 0], ROOF, 1.2).quad([a, 4.6, -c], [-a, 4.6, -c], [-a, 8, 0], [a, 8, 0], ROOF, 1.2).quad([a, 4.6, c], [a, 4.6, -c], [a, 8, 0], [a, 8, 0], CANVAS, .9).quad([-a, 4.6, -c], [-a, 4.6, c], [-a, 8, 0], [-a, 8, 0], CANVAS, .9); };
    for (const v of [33, 2, -29]) { const p = H(0, v); b.piece('li', p[0], p[1], Z0 + 54, YS + PI / 2, 20, 8, light(20, 14)); } const p = H(160, 56); b.piece('l2', p[0], p[1], Z0 + 34, YS, 40, 8, light(40, 14)); },
  record: ['Outline from the city survey; walls, corner turrets and roof lights on the photograph of 2007'], guess: ['Year: the works were enlarged several times, 1906 stands for all of them', 'Windows of the far sides'] };

/* ============ Water Tower, joined to the city =============================================================================== */
// The Chicago Water Tower and its pumping station, one model for every year from 1869 on: clean stone when new, scorched after the fire, sooty about 1900, repaired by 1914.
// A small piece that joins by itself: it needs neither downtown's version 12 nor the set in city-join/buildings, and carries its own copy of that set's engine. Contract: land/CITY.md. Record and guesses: README.md.

const insideWaterTowerJoined = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
async function mountWaterTowerJoined({ THREE, renderer, scene, land = null, sky = null, skyPars = null, quality = 1, phone = false, year = 1928 } = {}) {
  if (sky && !skyPars) skyPars = SKY_PARS;
  const E = await createEngine({ THREE, renderer, quality: phone ? 0 : quality, phone, sky: skyPars ? sky : null, skyPars: skyPars || '', sheet: [32, 20] }), wait = [tower, eastSteps, station, stationTurrets, stationWings], built = [];
  let now = E.year = year; const stands = d => (d.from ?? 0) <= now && now <= (d.to ?? 9999), left = () => wait.findIndex(stands);
  if (scene) scene.add(E.group);
  const next = () => { const i = left(); if (i < 0) return; let d = wait.splice(i, 1)[0]; if (land?.height) d = { ...d, dz: land.height(...d.at) - d.z0 }; const h = E.make(d); built.push({ d, h }); E.show(h); };
  return {
    group: E.group, stats: E.stats, engine: E,
    get ready() { return !E.pending() && left() < 0; },
    update(dt, camera) { const t = performance.now(); if (!E.pending()) next(); const ms = E.level.ms - (performance.now() - t); if (E.pending() && ms > .5) E.work(ms); if (built.length) E.update(camera); },
    /** highest roof or step over a point; with z only what lies no more than 3 ft above it */
    top(x, y, z) { let t = -Infinity; if (Math.abs(x - 400) > 260 || Math.abs(y - 3916) > 180) return t; for (const b of built) if (b.h.on) for (const q of b.h.tops) { const v = typeof q.z === 'function' ? q.z(x, y) : q.z; if (v > t && (z === undefined || v <= z + 3) && insideWaterTowerJoined(q.poly, x, y) && !q.holes?.some(H => insideWaterTowerJoined(H, x, y))) t = v; } return t; },
    /** true inside the walls */
    solid(x, y) { return built.some(b => b.h.on && b.d.id !== 'water-tower-east-steps' && insideWaterTowerJoined(b.d.outline, x, y)); },
    setYear(y) { now = E.year = y; for (const b of built) { if (b.d.age) E.tint(b.h, y); E.show(b.h, stands(b.d)); } },
    dispose() { E.group.removeFromParent(); E.dispose(); } };
}
/** what an older copy of the two stood on, in game feet, in the form downtown's `replaced` reads */
const lots = [{ outline: tower.outline, ground: 15 }, { outline: station.outline, ground: 16 }, { outline: [[448, 3910], [662, 3910], [662, 4034], [448, 4034]], ground: 16 }];

const waterTowerJoined = {
__proto__: null,
lots,
mount: mountWaterTowerJoined
};

/* ============ Church parts ================================================================================================== */
// Small mesh builder and the one shared surface material of the church.
// Everything is given in game feet: x east, y north, z up. Kinds of surface are drawn by the shader, so no picture files are needed.
const K = { PAINT: 0, STONE: 1, PLANK: 2, LATTICE: 3, SEAM: 4, TILE: 5, CONCRETE: 6, GLASS: 7, BRICK: 8, BOARD: 9, TIMBER: 10, STEEL: 11, CINDER: 12, PICKET: 13, PIERCED: 14, COACH: 15, TEXT: 16, LAMP: 17, TRUSS: 18, TRACK: 19, SETT: 20, GRAVEL: 21, ASHLAR: 22, ROCK: 23, TURF: 24, PRISM: 25, SHEET: 26, RUBBLE: 27, SLATE: 28, SCALE: 29, YELLOW: 30 };

class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  get triangles() { return this.i.length / 3; }
  /** corners a b c d counter-clockwise seen from outside; uv in feet, u along a-b and v along a-d unless given */
  quad(a, b, c, d, col, k = 0, uv = null, normals = null) {
    const o = this.p.length / 3, ab = sub(b, a), ad = sub(d, a), n = norm(cross(ab, len(ad) > 1e-6 ? ad : sub(c, a)));
    const U = uv || [[0, 0], [len(ab), 0], [len(ab), len(ad)], [0, len(ad)]];
    [a, b, c, d].forEach((q, j) => { this.p.push(q[0], q[2], -q[1]); const m = normals ? normals[j] : n; this.n.push(m[0], m[2], -m[1]); this.c.push(col[0], col[1], col[2]); this.u.push(U[j][0], U[j][1], k); });
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); return this;
  }
  /** box by its two corners; faces is a string of the sides to draw: t top, b bottom, n s e w */
  box(x0, x1, y0, y1, z0, z1, col, k = 0, faces = 'tnsew') {
    if (faces.includes('t')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, k, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    if (faces.includes('b')) this.quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], col, k, [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]);
    if (faces.includes('s')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col, k, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    if (faces.includes('n')) this.quad([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], col, k, [[x1, z0], [x0, z0], [x0, z1], [x1, z1]]);
    if (faces.includes('e')) this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], col, k, [[y0, z0], [y1, z0], [y1, z1], [y0, z1]]);
    if (faces.includes('w')) this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], col, k, [[y1, z0], [y0, z0], [y0, z1], [y1, z1]]);
    return this;
  }
  /** round (n sides) bar from p to q; r1 lets it taper */
  bar(p, q, r, col, k = 0, n = 6, r1 = r, caps = false) {
    const w = norm(sub(q, p)), a = norm(cross(w, Math.abs(w[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), b = cross(w, a), L = len(sub(q, p)), O = [];
    for (let j = 0; j < n; j++) { const t = 2 * Math.PI * (j + (n === 4 ? .5 : 0)) / n; O.push([0, 1, 2].map(m => a[m] * Math.cos(t) + b[m] * Math.sin(t))); }
    const s = n === 4 ? Math.SQRT2 : 1, at = (o, j, R) => [0, 1, 2].map(m => o[m] + O[j][m] * R * s);
    for (let j = 0; j < n; j++) { const h = (j + 1) % n, N = n > 4 ? [O[j], O[h], O[h], O[j]] : null, W = 2 * Math.PI * r / n;
      this.quad(at(p, j, r), at(p, h, r), at(q, h, r1), at(q, j, r1), col, k, k === K.TIMBER ? [[0, j * W], [0, j * W + W], [L, j * W + W], [L, j * W]] : [[j * W, 0], [j * W + W, 0], [j * W + W, L], [j * W, L]], N); }
    if (caps) for (let j = 1; j + 1 < n; j++) this.quad(at(q, 0, r1), at(q, j, r1), at(q, j + 1, r1), at(q, j + 1, r1), col, k);
    return this;
  }
  /** turned shape round a vertical axis: list of [radius, height] from bottom to top */
  lathe(x, y, z, prof, col, k = 0, n = 8) {
    for (let i = 0; i + 1 < prof.length; i++) { const [r0, h0] = prof[i], [r1, h1] = prof[i + 1], s = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / s, nz = -(r1 - r0) / s;
      for (let j = 0; j < n; j++) { const a = 2 * Math.PI * j / n, b = 2 * Math.PI * (j + 1) / n, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)];
        this.quad([x + A[0] * r0, y + A[1] * r0, z + h0], [x + B[0] * r0, y + B[1] * r0, z + h0], [x + B[0] * r1, y + B[1] * r1, z + h1], [x + A[0] * r1, y + A[1] * r1, z + h1], col, k, null, [[A[0] * nr, A[1] * nr, nz], [B[0] * nr, B[1] * nr, nz], [B[0] * nr, B[1] * nr, nz], [A[0] * nr, A[1] * nr, nz]]); } }
    return this;
  }
  geometry(THREE) {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.n, v => Math.round(v * 127)), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(this.c, v => Math.round(255 * Math.min(1, v))), 3, true));
    g.setAttribute('fk', new THREE.BufferAttribute(new Float32Array(this.u), 3));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** colour as seen on a photograph (sRGB 0..1) into the linear numbers the light works on */
const rgb = (r, g, b) => [r, g, b].map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);

function noise(THREE) { // soft repeating noise: four independent channels, each a sum of octaves
  const N = 256, o = new Uint8Array(N * N * 4); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let c = 0; c < 4; c++) { const f = new Float32Array(N * N); let amp = 1, sum = 0;
    for (let cells = c === 3 ? 64 : 8; cells <= 128; cells *= 2) { const g = Array.from({ length: cells * cells }, R), st = N / cells;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x / st, Y = y / st, i = X | 0, j = Y | 0; let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = g[j * cells + i], b = g[j * cells + (i + 1) % cells], d = g[(j + 1) % cells * cells + i], e = g[(j + 1) % cells * cells + (i + 1) % cells]; f[y * N + x] += amp * ((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + e * u) * v); }
      sum += amp; amp *= .62; }
    for (let i = 0; i < N * N; i++) o[i * 4 + c] = 255 * Math.min(1, Math.max(0, (f[i] / sum - .5) * 1.9 + .5)); }
  const t = new THREE.DataTexture(o, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** lettering for signs and cars, white on black, one word per row */
const WORDS = ['', '', '', ''];
function letters(THREE, WORDS) { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  WORDS.forEach((w, i) => { let s = 52; do g.font = `600 ${s--}px Georgia, "Times New Roman", serif`; while (g.measureText(w).width > 490); g.fillText(w, 256, i * 64 + 34); }); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }

const HEAD = /* glsl */`
varying vec3 vF;varying vec3 vP;uniform sampler2D rN,rT;
float rl(float d,float h,float e){return clamp((h-abs(d))/e+.5,0.,1.);}                 // a line of half width h, soft over e
float rh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
float gH=0.,gR=.85,gM=0.;vec3 gE=vec3(0.);
vec3 surf(int k,vec2 u,vec3 c,float d){
 vec2 e=max(fwidth(u),vec2(.0008));float f=max(e.x,e.y),near=1.-smoothstep(.05,.35,f),fine=1.-smoothstep(.012,.04,f);vec4 n=texture2D(rN,u*.043),m=texture2D(rN,u*.31+.37);float w=n.r,s=m.g;
 if(k==0){gR=.55+.3*s;c*=.8+.35*w;c=mix(c,vec3(.10,.045,.02),smoothstep(.76,.92,m.r)*.22);return c;}
 if(k==1){float h=1.45,r=floor(u.y/h),L=2.1+1.5*rh(vec2(r,3.)),x=u.x/L+rh(vec2(r,9.)),i=floor(x);vec2 q=vec2(fract(x)*L,fract(u.y/h)*h);float j=min(min(q.x,L-q.x),min(q.y,h-q.y)),g=smoothstep(.02,.10+f,j);
  float t=rh(vec2(i,r));c*=mix(.94,.74+.42*t,near)*(.72+.5*w);gH=(g*.10+.09*smoothstep(0.,.45,j)*(.5+s)+.05*m.b)*near;c*=mix(1.,.62+.38*g,near);gR=.95;return c;}
 if(k==2){float b=.62,r=floor(u.y/b),q=fract(u.y/b)*b,g=1.-rl(min(q,b-q),.022,e.y);float t=rh(vec2(r,floor(u.x/12.+rh(vec2(r,1.)))));float en=fract(u.x/12.+rh(vec2(r,1.)));
  vec4 a=texture2D(rN,vec2(u.x*.025+t,u.y*.62));c*=mix(1.,(.70+.5*t)*(.74+.5*a.g),near)*(.80+.38*w);c*=mix(.80,1.,mix(.9,g,near));c*=1.-.35*near*rl(min(en,1.-en)*12.,.015,e.x);gH=fine*(.03*g+.012*a.b);gR=.9;return c;}
 if(k==3||k==13||k==14){float o=0.;
  if(k==3){float p=.92,x=fract(u.x/p)*p;o=max(o,rl(x-.04,.04,e.x));o=max(o,max(rl(u.y-.08,.05,e.y),rl(u.y-1.62,.045,e.y)));for(int i=0;i<2;i++){vec2 q=vec2(x-(i==0?.33:.63),fract(u.y/.25)*.25-.125);o=max(o,clamp((.085-length(q))/f+.5,0.,1.));o=max(o,rl(q.x,.018,e.x));}
   o=mix(o,.52,smoothstep(.10,.30,f));}
  else if(k==13){float x=fract(u.x/.42)*.42-.21;o=max(rl(x,.032,e.x),max(rl(u.y-.45,.05,e.y),rl(u.y-2.9,.05,e.y)));o=mix(o,.30,smoothstep(.06,.22,f));}
  else{float x=fract(u.x/1.5)*1.5-.75,a=u.y-1.05;float in_=step(abs(x),.42)*step(.45,u.y)*step(a,0.)+step(0.,a)*step(length(vec2(x,a)),.42);float y2=length(vec2(abs(x)-.75,u.y-1.75))-.17;in_=max(in_,step(y2,0.));o=1.-min(1.,in_);}
  if(o<(k==14?.5:.35+.4*rh(gl_FragCoord.xy)*smoothstep(.05,.2,f)))discard;gR=.6;return c*(.8+.3*w);}
 if(k==4){float q=fract(u.x/1.55)*1.55;float r=rl(q-.09,.06,e.x);gH=(1.-smoothstep(.02,.08,f))*.09*r;c*=(.78+.42*w)*(1.-.22*rl(q-.2,.05,e.x)*near);c=mix(c,c*vec3(1.12,.96,.82),smoothstep(.6,.85,n.b)*.4);gR=.62;return c;}
 if(k==5){float x=fract(u.x/.95),r=fract(u.y/1.2),h=sqrt(max(0.,1.-pow(x*2.-1.,2.)));gH=near*(.16*h+.05*(1.-r));float t=rh(floor(vec2(u.x/.95,u.y/1.2)));c*=mix(1.,.72+.42*t,near)*(.75+.4*w)*mix(.86,.60+.45*h,near);c*=1.-.35*near*rl(r*1.2,.05,e.y);gR=.8;return c;}
 if(k==6){float j=max(rl(fract(u.x/14.)*14.-.05,.03,e.x),rl(fract(u.y/4.)*4.-.04,.018,e.y)*.4);vec4 st=texture2D(rN,vec2(u.x*.12,u.y*.012));c*=(.72+.42*w)*(1.-.35*smoothstep(.55,.95,st.g))*(1.-.5*j*near);gH=near*(.02*s-.04*j);gR=.93;return c;}
 if(k==7){gR=.12;return c;}
 if(k==8){float h=.225,r=floor(u.y/h),x=u.x/.69+.5*mod(r,2.);vec2 q=vec2(fract(x)*.69,fract(u.y/h)*h);float g=smoothstep(.0,.05+f,min(min(q.x,.69-q.x),min(q.y,h-q.y))),nn=1.-smoothstep(.03,.12,f);c=mix(c,mix(vec3(.36,.33,.29),c*(.75+.5*rh(vec2(floor(x),r))),g),nn)*(.75+.42*w);gH=nn*.02*g;return c;}
 if(k==9){float q=fract(u.x/.33)*.33,g=1.-rl(q-.012,.012,e.x);c*=mix(1.,.6+.4*g,near)*(.80+.33*w)*(1.-.10*s);gH=fine*.02*g;gR=.75;return c;}
 if(k==10){vec4 a=texture2D(rN,vec2(u.x*.09,u.y*1.1));c*=(.62+.75*a.g)*(.75+.5*w);gH=near*.05*a.b;gR=.95;return c;}
 if(k==11){c*=.75+.45*s;gR=.42;gM=.55;return c;}
 if(k==12){c*=.45+1.05*mix(.5,m.a,near)*1.0+.25*(w-.5);gH=near*.12*m.a;gR=1.;return c;}
 if(k==15){float P=2.92,L=72.6,x=abs(u.x),y=u.y;float hw=1.02,in_x=step(x,30.6);float q=fract(x/P)*P-P*.5;float win=rl(q,hw,e.x)*rl(y-8.62,1.42,e.y)*in_x,fr=rl(q,hw+.13,e.x)*rl(y-8.62,1.55,e.y)*in_x;
  float dq=x-33.2,door=rl(dq,1.35,e.x)*rl(y-7.55,3.2,e.y),dw=rl(dq,.85,e.x)*rl(y-9.0,1.25,e.y);
  c*=(.82+.3*w)*(1.-.16*s);vec3 b=c;c=mix(c,b*1.35,fr*(1.-win));c=mix(c,b*.72,door);gH=near*.05*(fr-win);float g=max(win,dw*door);
  float sh=rh(vec2(floor(u.x/P)+7.,floor(vP.y*0.)))*1.1;vec3 gl=mix(vec3(.030,.033,.032),vec3(.30,.24,.13),rl(y-10.1+sh*.5,sh*.5,e.y)*step(.35,sh));c=mix(c,gl,g);c=mix(c,b*1.3,win*rl(y-8.75,.05,e.y));
  float belt=max(rl(y-6.95,.09,e.y),rl(y-10.35,.07,e.y));c=mix(c,b*1.4,belt*(1.-g));float rv=step(.8,fract(x*3.))*max(rl(y-6.95,.03,e.y),rl(y-4.5,.03,e.y))*near;c*=1.-.35*rv;
  if(y>10.42&&y<11.35){float t=texture2D(rT,vec2((vF.x+9.)/18.,1.-(1.+(11.4-y)/1.0)*.25)).r*step(x,9.);c=mix(c,vec3(.62,.47,.16),t);}
  gR=mix(.5,.08,g);return c;}
 if(k==16){float t=texture2D(rT,u).r;gR=.6;return mix(c,vec3(.78,.76,.68),smoothstep(.35,.65,t));}
 if(k==18){float p=3.4,h=3.4;vec2 q=vec2(fract(u.x/p)*p,u.y);float o=0.;o=max(o,max(rl(q.y-.14,.15,e.y),rl(q.y-h+.14,.15,e.y)));o=max(o,rl(q.x-.08,.08,e.x));float sl=h/p;o=max(o,rl((q.y-q.x*sl)*.707,.09,f));o=max(o,rl((h-q.y-q.x*sl)*.707,.09,f));o=mix(o,.42,smoothstep(.3,.9,f));if(o<.35+.4*rh(gl_FragCoord.xy)*smoothstep(.2,.8,f))discard;gR=.6;return c*(.75+.4*w);}
 if(k==19){float P=1.72,i=floor(u.y/P),v=(fract(u.y/P)-.5)*P,r=rh(vec2(i,3.)),r2=rh(vec2(i,8.)),a=abs(u.x);float nn=1.-smoothstep(.25,1.1,e.y);
  vec4 gr=texture2D(rN,u*.62),g2=texture2D(rN,u*.16+.2);vec3 b=vec3(.150,.138,.122)*(.30+1.35*gr.a)*(.65+.7*g2.g);b=mix(b,vec3(.205,.185,.155)*(.4+1.1*gr.a),smoothstep(.45,.75,n.g)*.5);b=mix(vec3(.135,.124,.110)*(.7+.6*w),b,near);
  float ti=rl(v+(r-.5)*.10+u.x*(r2-.5)*.02,.36+.03*r2,e.y)*rl(a-(r-.5)*.3,4.15,e.x);float bury=smoothstep(.62,.80,gr.r+.22*step(4.45,a)+.10*(r-.5));vec4 wd=texture2D(rN,vec2(u.x*.05+r,u.y*1.4));vec3 tc=c*(.42+.75*r)*(.55+.9*wd.g)*(.8+.4*g2.r);
  ti*=1.-bury*near;c=mix(b,mix(vec3(.5)*0.+c*.60,tc,near),mix(.42*rl(a,4.15,e.x),ti,nn));float oil=exp(-u.x*u.x*1.4)*(.35+.6*w);c*=1.-.55*oil;c=mix(c,c*vec3(1.25,.92,.70),rl(a-2.354,.75,.5)*.45);
  float rr=rl(a-2.354,.12,e.x),pl=rl(a-2.354,.34,e.x)*ti*near;c=mix(c,vec3(.10,.055,.032),pl*.8);c*=1.-.45*rl(a-2.60,.12,e.x+.1)*near;c=mix(c,vec3(.27,.25,.23),rr*step(.0,4.5-a));gH=near*(.11*ti+.09*gr.a*(1.-ti));gR=mix(.96,.35,rr);gM=.5*rr;return c;}
 if(k==20){float h=.40,r=floor(u.y/h),L=.86,x=u.x/L+.5*mod(r,2.)+.2*rh(vec2(r,4.));vec2 q=vec2(fract(x)*L,fract(u.y/h)*h);float j=min(min(q.x,L-q.x),min(q.y,h-q.y)),nn=1.-smoothstep(.06,.25,f),g=smoothstep(.0,.05+f,j);float t=rh(vec2(floor(x),r));c*=(.62+.6*w)*mix(1.,(.75+.5*t)*(.35+.65*g),nn);float tr=texture2D(rN,vec2(u.x*.09,u.y*.006)).g;c*=1.-.3*smoothstep(.5,.8,tr);gH=nn*(.05*smoothstep(0.,.16,j)+.012*s);gR=mix(.92,.6,smoothstep(.5,.9,tr)*.6);return c;}
 if(k==21){c*=.62+.55*w+.35*(m.a-.5)*near;float se=rl(fract(u.x/3.)*3.-.03,.03,e.x);c*=1.-.25*se*near;gH=near*.03*m.a;gR=.97;return c;}

 if(k==22){ // dressed blocks, worn: pale washed patches, dark runs from the coping, soot low down; the joints are in the geometry
  vec4 a=texture2D(rN,vec2(u.x*.19,u.y*.33)),r=texture2D(rN,vec2(u.x*.55,u.y*.035)),b=texture2D(rN,vec2(u.x*.9,u.y*2.6));float pale=smoothstep(.52,.80,a.g)*smoothstep(.35,.7,m.r),run=smoothstep(.56,.84,r.g);
  c*=(.80+.36*w)*(1.-.30*run);c=mix(c,c*1.42+vec3(.012,.011,.008),pale*.62);c*=1.+(.10*(s-.5)+.09*(b.a-.5))*near;c=mix(c,c*vec3(.70,.71,.74),smoothstep(.58,.80,texture2D(rN,u*.09+.6).b)*.55);gH=near*.006*s+fine*.0025*b.a;gR=.93;return c;}
 if(k==26){vec4 a=texture2D(rN,vec2(u.x*.10,u.y*.5));c*=(.90+.16*w)*(.93+.14*a.g);c=mix(c,c*.80,smoothstep(.62,.9,m.b)*.35*near);gH=near*.008*s;gR=.66;return c;}
 if(k==23){vec4 a=texture2D(rN,u*vec2(.23,.36)),b=texture2D(rN,u*vec2(.8,1.1)+.2);float h=.55*a.g+.3*b.g+.15*m.a;c*=(.62+.62*h)*(.82+.32*w);c=mix(c,c*1.35,smoothstep(.62,.85,a.g)*.5);c*=1.-.35*smoothstep(.6,.88,texture2D(rN,vec2(u.x*.5,u.y*.04)).g);gH=near*.10*h;gR=.97;return c;}
 if(k==24){vec4 a=texture2D(rN,u*.9),b=texture2D(rN,u*.12);c*=(.62+.75*a.a*near+.38*(1.-near))*(.75+.5*b.g);c=mix(c,c*vec3(1.35,1.2,.8),smoothstep(.55,.85,b.r)*.5);gH=near*.05*a.a;gR=1.;return c;}

 if(k==27){ // quarry-faced limestone in courses of changing height, blocks 1.4 to 4 ft long, a drafted edge at every joint
  float y=u.y/3.55,b=floor(y),q=fract(y)*3.55,h0,h1;float t0=.95+.3*rh(vec2(b,1.)),t1=t0+1.05+.3*rh(vec2(b,2.));float r=b*3.;if(q<t0){h0=0.;h1=t0;}else if(q<t1){h0=t0;h1=t1;r+=1.;}else{h0=t1;h1=3.55;r+=2.;}
  float L=3.4+2.2*rh(vec2(r,5.)),x=u.x/L+rh(vec2(r,9.))*7.+17.,i=floor(x),fx=fract(x);float sp=.36+.28*rh(vec2(i,r));float a0=0.,a1=sp,id=0.;if(fx>sp){a0=sp;a1=1.;id=1.;}
  float e1=min((fx-a0),(a1-fx))*L,e2=min(q-h0,h1-q),e=min(e1,e2),t=rh(vec2(i*2.+id,r+3.));float jo=smoothstep(.012,.035+f,e),pil=smoothstep(.0,.42,e);
  vec4 a=texture2D(rN,u*vec2(.21,.30)+t*3.),d=texture2D(rN,u*.75+t);float bl=1.-smoothstep(.12,.6,f);c*=mix(1.,.80+.38*t,mix(.55,1.,bl))*(.84+.30*w);c*=1.+.34*(a.g-.5)*bl+.16*(d.b-.5)*near;c*=mix(1.,mix(.74,1.,jo),bl);
  vec4 st=texture2D(rN,vec2(u.x*.33,u.y*.022));c*=1.-.26*smoothstep(.58,.86,st.g);gH=bl*(.05*pil+.15*a.g*pil+.06*d.b+.02*jo);gR=.95;return c;}
 if(k==28){float h=.42,r=floor(u.y/h),x=u.x/.62+.5*mod(r,2.),i=floor(x);vec2 q=vec2(fract(x)*.62,fract(u.y/h)*h);float bl=1.-smoothstep(.05,.22,f),t=rh(vec2(i,r));c*=(.80+.34*w)*mix(1.,.78+.42*t,mix(.3,1.,bl));float ed=1.-rl(q.y-.02,.025,e.y),jj=1.-rl(q.x-.012,.012,e.x);c*=mix(1.,.55+.45*ed,bl)*mix(1.,.72+.28*jj,bl);
  vec4 st=texture2D(rN,vec2(u.x*.2,u.y*.02));c*=1.-.22*smoothstep(.55,.85,st.r);gH=bl*(.035*(1.-q.y/h)+.01*s);gR=.72;return c;}
 if(k==29){vec2 g=vec2(.72,.52);float r=floor(u.y/g.y),x=u.x/g.x+.5*mod(r,2.);vec2 q=vec2((fract(x)-.5)*g.x,fract(u.y/g.y)*g.y);float R=.36,d=length(vec2(q.x,max(0.,R-q.y)))-R,ed=smoothstep(-.05-f,.0,d),bl=1.-smoothstep(.07,.3,f);float t=rh(vec2(floor(x),r));c*=(.8+.34*w)*mix(1.,(.8+.4*t)*(1.-.5*ed),bl);gH=bl*.05*(1.-ed)*(1.-q.y);gR=.75;return c;}
 if(k==30){ // yellow-grey Chicago common brick, blackened by coal smoke
  float h=.225,r=floor(u.y/h),x=u.x/.70+.5*mod(r,2.);vec2 q=vec2(fract(x)*.70,fract(u.y/h)*h);float g=smoothstep(.0,.035+f,min(min(q.x,.70-q.x),min(q.y,h-q.y))),bl=1.-smoothstep(.03,.12,f),t=rh(vec2(floor(x),r));vec3 b=c*(.70+.62*t);b=mix(b,b*vec3(1.12,.92,.78),step(.8,t));c=mix(c,mix(vec3(.20,.185,.165),b,g),bl);
  vec4 st=texture2D(rN,vec2(u.x*.12,u.y*.03));c*=(.86+.26*w)*(1.-.10*smoothstep(.55,.9,st.g));c=mix(c,vec3(.12,.11,.10),.07*smoothstep(.55,.85,n.b));
  // soft shade the open sky cannot reach: beside the buttresses, under the brick cornice
  vec3 N=abs(cross(dFdx(vP),dFdy(vP)));float out_=max(1.8-vP.z,vP.z-43.2),wb=-vP.x;if(wb>12.&&out_>-.3){if(N.z>N.x&&N.z>N.y&&out_<.2){float d=abs(mod(wb-8.185+7.515,15.03)-7.515)-1.1,dp=vP.y<14.5?1.:vP.y<29.?.75:.3;c*=1.-.55*dp*exp(-max(d,0.)/1.1);c*=1.-.62*smoothstep(29.8,32.6,vP.y);}else if(N.x>N.z)c*=vP.y>31.?.55:.66;else if(N.y>N.z)c*=.4;c*=1.-.25*exp(-max(vP.y,0.)/1.6);}
  gH=bl*(.018*g+.01*s);gR=.95;return c;}
 if(k==25){vec2 q=fract(u/.42)-.5;float o=clamp((.36-length(q))*.42/f+.5,0.,1.)*(1.-smoothstep(.12,.3,f))+.3*smoothstep(.12,.3,f);c=mix(c,vec3(.10,.15,.14),o*.85);gH=near*.03*o;gR=mix(.7,.18,o);return c;}
 if(k==17){gE=vec3(1.,.78,.45)*.55;return vec3(.8,.75,.62);}
 return c;}`;
/** the material every mesh here shares. nightly is a number 0..1 that lights the lamps */
function material(THREE, words = WORDS) {
  const u = { rN: { value: noise(THREE) }, rT: { value: letters(THREE, words) }, rL: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 }); m.name = 'church';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec3 fk;varying vec3 vF;varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=fk;vP=position;');
    s.fragmentShader = HEAD + '\nuniform float rL;\n' + s.fragmentShader
      .replace('#include <color_fragment>', 'int kk=int(vF.z+.5);diffuseColor.rgb=surf(kk,vF.xy,vColor.rgb,length(vViewPosition));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', `{float hh=gH;vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float dt=dot(sx,R1);vec2 g2=clamp(vec2(dFdx(hh),dFdy(hh)),-.2,.2);if(abs(dt)>1e-9)normal=normalize(abs(dt)*normal-sign(dt)*(g2.x*R1+g2.y*R2));}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gE*(.35+3.*rL);'); };
  m.customProgramCacheKey = () => 'church5'; m.userData.u = u; return m;
}

/* ============ Church plan =================================================================================================== */
// Measures of the church, read off the photograph of 26 April 1913 (Newberry, NL1100O6) with its solved camera, and the city's building outline.
// a: feet south of the tower's north face, b: feet west of the front, z: feet above the walk.  In the group: x = -b, y = -a.
const HERE = { x: -2116, y: 6028.2, turn: .0292 };
const MID = 22.5, WALL = [1.8, 43.2], IN = [2.9, 42.1], REAR = 106, EAVE = 35.2, RIDGE = 66.2;
const BAY = 15.03, WIN0 = 23.2, BAYS = 6, SILL = 12.5, APEX = 28.9, WW = 4.1;
const FLOOR = 8.2, SPRING = 27, TOP = 54, GALLERY = 17.6;
/** pointed arch as [across, up] points from the left foot over the top to the right foot; w wide, foot z0, spring zs, point za */
function arch(c, w, z0, zs, za, n = 6) { const h = w / 2, r = za - zs, R = (r * r + h * h) / (2 * h), L = [], e = Math.asin(Math.min(1, r / R)); for (let i = 0; i <= n; i++) { const t = e * i / n; L.push([c - h + R * (1 - Math.cos(t)), zs + R * Math.sin(t)]); } if (r > R) { L.length = 0; for (let i = 0; i <= n; i++) { const t = i / n; L.push([c - h * (1 - t * t), zs + r * t]); } } const P = [[c - h, z0], ...L]; for (let i = n - 1; i >= 0; i--) P.push([2 * c - L[i][0], L[i][1]]); P.push([c + h, z0]); return P; }
const winAt = k => WIN0 + BAY * k, small = k => k === BAYS - 1;
const side = k => small(k) ? arch(winAt(k), 2.5, 15, 23.4, 27) : arch(winAt(k), WW, SILL, 24, APEX);
const FRONT = arch(21.9, 15.4, 17.5, 32.6, 43.7, 10);
/** three-lobed curved triangle of the chancel wall */
const CHANCEL = (() => { const P = [], c = [[MID - 5, 29.3], [MID + 5, 29.3], [MID, 37.9]]; for (let i = 0; i < 3; i++) { const A = c[i], B = c[(i + 1) % 3], O = c[(i + 2) % 3], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], d = [m[0] - O[0], m[1] - O[1]], l = Math.hypot(...d); for (let j = 0; j < 6; j++) { const t = j / 6, q = 4 * t * (1 - t) * 1.25; P.push([A[0] + (B[0] - A[0]) * t + d[0] / l * q, A[1] + (B[1] - A[1]) * t + d[1] / l * q]); } } return P; })();
/** pieces of the one glass picture: u0 v0 u1 v1, and the feet they cover [across, up, width, height] */
const PIC = { front: [0, 0, .3125, 1], side0: [.3125, 0, .4375, 1], side1: [.4375, 0, .5625, 1], side2: [.5625, 0, .6875, 1], lancet: [.6875, 0, .75, .75], chancel: [.75, 0, 1, .5], plain: [.76, .56, .99, .74] };
/** height of the pointed ceiling, s feet in from the wall */
const vault = s => { const h = (IN[1] - IN[0]) / 2, r = TOP - SPRING, R = (r * r + h * h) / (2 * h); s = Math.min(s, 2 * h - s); return SPRING + Math.sqrt(Math.max(0, R * R - (R - s) ** 2)); };
const FEET = { front: [14.2, 17.5, 15.4, 26.2], side0: [0, 12.5, 4.1, 16.4], side1: [0, 12.5, 4.1, 16.4], side2: [0, 12.5, 4.1, 16.4], lancet: [0, 15, 2.5, 12], chancel: [16.4, 27.8, 12.2, 11], plain: [0, 0, 4, 3] };
/** place in the glass picture as [u, v] at u = 0 .. of feet x, z; returned as [scale u, offset u, scale v, offset v] too, for the shader */
const lay = n => { const [a, b, d, e] = PIC[n], [x, z, w, h] = FEET[n], mu = 6 / 2048, mv = 6 / 1024; return [(d - a - 2 * mu) / w, a + mu - x * (d - a - 2 * mu) / w, (e - b - 2 * mv) / h, 1 - e + mv - z * (e - b - 2 * mv) / h]; };
const uvAt = (n, x, z) => { const [su, ou, sv, ov] = lay(n); return [su * x + ou, sv * z + ov]; };
/** which drawing hangs in window k, and where its left edge is */
const picOf = k => small(k) ? ['lancet', winAt(k) - 1.25] : ['side' + k % 3, winAt(k) - WW / 2];
/** solid places for the walker, [a0, a1, b0, b1]; doors stand open */
const SOLID = [[-.4, 19.6, -.6, 2], [25.2, 45.8, -.6, 2], [-.4, 2.9, 2, 106], [42.1, 45, 2, 106], [2.9, 42.1, 103.5, 106], [2.9, 17.2, 13.6, 14.4], [27.8, 42.1, 13.6, 14.4]];

/* ============ Church windows ================================================================================================ */
// The coloured windows, drawn once into a single picture. Layout (five tall lights under a rose of eight petals, two lights under a roundel at the sides,
// flowers, leaves, strapwork, borders of blue and red) follows photographs of the windows that are still in the church; the drawing itself is new.
function glass(THREE, S = 1024) {
  const c = document.createElement('canvas'); c.width = 2 * S; c.height = S; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 2 * S, S); let q = 5; const R = () => (q = q * 16807 % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0];
  const LEAD = '#050403', BLUE = ['#1b3fd0', '#2a62e6', '#1a2fa0', '#3d86ee'], RED = ['#d3121c', '#a80d1c', '#ee3423'], GOLD = ['#f6b71d', '#ffd24a', '#e8890e', '#ffe58a'], GREEN = ['#1f8c3a', '#5cba3c', '#0f6b4a', '#9ad24a'], PALE = ['#fff6dc', '#ffeec0', '#f4fbe8', '#e9f6ff', '#ffe9c9'], VIOLET = ['#7a3fc0', '#a56fdc', '#d58ad0', '#ef9fa6'], TEAL = ['#22b5b0', '#7fe0d2', '#3aa0c8'], ORANGE = ['#ef7a1a', '#f59a4a', '#c8541a'];
  /** work in feet inside a piece of the picture */
  const piece = (n, x0, z0, w, h, f) => { const [a, b, d, e] = PIC[n], X = a * 2 * S, Y = b * S, W = (d - a) * 2 * S, H = (e - b) * S, m = 6 * S / 1024; g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.translate(X + m, Y + H - m); g.scale((W - 2 * m) / w, -(H - 2 * m) / h); g.translate(-x0, -z0); f(); g.restore(); };
  const path = P => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }, lead = (w = .06) => { g.strokeStyle = LEAD; g.lineWidth = w; g.stroke(); }, fill = (col, w) => { g.fillStyle = col; g.fill(); if (w !== 0) lead(w); }, disc = (x, y, r, col, w) => { g.beginPath(); g.arc(x, y, r, 0, 7); fill(col, w); };
  const leaf = (x, y, a, l, col) => { const c = Math.cos(a), s = Math.sin(a), k = l * .28; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + c * l * .5 - s * k, y + s * l * .5 + c * k, x + c * l, y + s * l); g.quadraticCurveTo(x + c * l * .5 + s * k, y + s * l * .5 - c * k, x, y); fill(col, .035); };
  const flower = (x, y, r, col, eye) => { for (let i = 0; i < 5; i++) { const a = i * 1.2566 + .3; disc(x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62, r * .46, pick(col), .03); } disc(x, y, r * .3, eye, .03); };
  const inside = (P, f) => { g.save(); path(P); g.clip(); f(); g.restore(); };
  const box = P => [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))];
  /** broken field of small panes in near colours */
  const panes = (x0, y0, x1, y1, d, cols) => { for (let y = y0; y < y1; y += d) for (let x = x0 - d * R(); x < x1; x += d * (.8 + .5 * R())) { path([[x, y], [x + d * 1.3, y + d * .1], [x + d * 1.2, y + d * 1.05], [x + d * .1, y + d]]); fill(pick(cols), .03); } };
  const vine = (x0, y0, x1, y1, amp, leaves, blooms) => { const N = Math.max(3, Math.round((y1 - y0) / .8)), X = (x0 + x1) / 2, at = t => [X + Math.sin(t * N * .95) * amp, y0 + (y1 - y0) * t]; g.beginPath(); for (let i = 0; i <= 40; i++) { const p = at(i / 40); i ? g.lineTo(...p) : g.moveTo(...p); } g.strokeStyle = '#2c5c25'; g.lineWidth = .09; g.stroke(); for (let i = 0; i < N * 2; i++) { const p = at((i + .4) / (N * 2)), s = i % 2 ? 1 : -1; leaf(p[0], p[1], s > 0 ? .5 + R() * .6 : 2.1 + R() * .6, .62 + .25 * R(), pick(leaves)); if (i % 3 === 0) flower(p[0] - s * amp * .9, p[1] + .25, .27, blooms, '#ffd24a'); } };
  const wheel = (x, y, r, A, B, C, n = 8) => { disc(x, y, r, pick(A)); for (let i = 0; i < n; i++) { const a = i / n * 6.2832; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r * .86, a, a + 6.2832 / n); g.closePath(); fill(i % 2 ? pick(B) : pick(C), .035); } for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.2832; disc(x + Math.cos(a) * r * .56, y + Math.sin(a) * r * .56, r * .19, pick(i % 2 ? GOLD : PALE), .03); } disc(x, y, r * .26, pick(RED)); disc(x, y, r * .11, '#ffe58a', .02); };
  /** two borders inside the outline, then what belongs in the middle */
  const light = (P, bands, f) => { inside(P, () => { const b = box(P); g.fillStyle = PALE[0]; g.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]); f(b); let w = 0; for (const [d] of bands) w += d; for (let i = bands.length - 1; i >= 0; i--) { path(P); g.lineWidth = 2 * w; g.strokeStyle = LEAD; g.stroke(); g.lineWidth = 2 * (w - .035); g.strokeStyle = bands[i][1]; g.stroke(); w -= bands[i][0]; } for (let y = b[1]; y < b[3]; y += .55) for (const s of [0, 1]) { g.fillStyle = LEAD; g.fillRect(s ? b[2] - bands[0][0] * 2.2 : b[0], y, bands[0][0] * 2.2, .03); if (((y - b[1]) / .55 | 0) % 3 === 0) { g.fillStyle = '#ffd24a'; g.fillRect(s ? b[2] - bands[0][0] - .16 : b[0] + bands[0][0], y + .06, .16, .4); } } }); path(P); lead(.10); };
  const bars = (x0, x1, y0, y1, d) => { g.strokeStyle = LEAD; g.lineWidth = .05; for (let y = y0 + d; y < y1; y += d) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); } };
  const arcade = (x, y, w, h, A, B) => { path(arch(x, w, y, y + h * .55, y + h, 5)); fill(pick(A)); path(arch(x, w * .62, y, y + h * .45, y + h * .78, 5)); fill(pick(B)); leaf(x, y + h * .1, 1.57, h * .55, pick(GREEN)); };

  piece('front', 14.2, 17.5, 15.4, 26.2, () => {
    const M = 21.9, all = arch(M, 15.4, 17.5, 32.6, 43.7, 10); path(all); g.fillStyle = '#0b0806'; g.fill();
    inside(all, () => { // between the ribs
      for (const s of [-1, 1]) { const X = x => M + s * x; path([[X(7.6), 31.6], [X(7.5), 33.4], [X(6.3), 37.2], [X(5.3), 38.8], [X(5.6), 36.2], [X(6.6), 33.4]]); fill(GOLD[1], .05); inside([[X(7.6), 31.6], [X(7.5), 33.4], [X(6.3), 37.2], [X(5.3), 38.8], [X(5.6), 36.2], [X(6.6), 33.4]], () => panes(M - 8, 31, M + 8, 40, .5, [...GOLD, ...PALE]));
        for (const [cx, cy, r, cols] of [[5.35, 33.05, .95, TEAL], [4.35, 34.6, .95, ORANGE]]) { disc(X(cx), cy, r, pick(PALE), .07); for (let i = 0; i < 5; i++) leaf(X(cx), cy, i * 1.257 + .4, r * .8, pick(i % 2 ? cols : VIOLET)); disc(X(cx), cy, .22, '#d3121c', .03); }
        disc(X(1.5), 32.75, .42, TEAL[1], .06); disc(X(1.1), 32.3, .3, GOLD[1], .05); disc(X(1.9), 32.3, .3, VIOLET[2], .05); path([[X(3.1), 34.1], [X(4.0), 33.3], [X(2.7), 33.0]]); fill(BLUE[3], .06); path([[X(1.5), 41.2], [X(4.4), 38.9], [X(3.6), 40.6]]); fill(GOLD[0], .06); }
      path([[M, 43.2], [M - 1.0, 42.0], [M + 1.0, 42.0]]); fill(TEAL[1], .06); path([[M, 34.1], [M - .8, 33.1], [M + .8, 33.1]]); fill(ORANGE[1], .06); });
    const cy = 37.6, r = 4.35; disc(M, cy, r + .12, '#0b0806', 0); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.2832, d = [Math.cos(a), Math.sin(a)], e = [-d[1], d[0]], at = (t, s) => [M + d[0] * t + e[0] * s, cy + d[1] * t + e[1] * s], P = []; for (let j = 0; j <= 12; j++) { const t = j / 12; P.push(at(.95 + 3.2 * t, .95 * Math.sin(Math.PI * Math.pow(t, .85)))); } for (let j = 11; j > 0; j--) { const t = j / 12; P.push(at(.95 + 3.2 * t, -.95 * Math.sin(Math.PI * Math.pow(t, .85)))); }
      path(P); fill(PALE[i % 4], .09); inside(P, () => { const m = at(2.5, 0); for (let k = 0; k < 6; k++) leaf(m[0], m[1], a + k * 1.047, .78, pick(k % 2 ? GREEN : [...ORANGE, ...VIOLET])); disc(m[0], m[1], .2, '#d3121c', .03); const t = at(3.7, 0); disc(t[0], t[1], .42, pick(GOLD), .04); path(P); g.lineWidth = .30; g.strokeStyle = i % 2 ? BLUE[1] : RED[0]; g.stroke(); }); path(P); lead(.08); const v = [M + Math.cos(a + .3927) * 3.75, cy + Math.sin(a + .3927) * 3.75]; disc(v[0], v[1], .36, BLUE[i % 4], .06); }
    disc(M, cy, .86, RED[1], .08); disc(M, cy, .55, TEAL[1], .05); disc(M, cy, .26, GOLD[1], .04);
    for (let i = 0; i < 5; i++) { const X = M + (i - 2) * 3.02, w = 2.66, P = arch(X, w, 17.7, 30.1, 32.35, 6), outer = i % 4 === 0, mid = i === 2; light(P, outer ? [[.14, BLUE[0]], [.09, RED[0]]] : mid ? [[.12, ORANGE[0]], [.09, BLUE[1]]] : [[.14, RED[1]], [.1, GOLD[0]]], b => {
      const x0 = b[0] + .24, x1 = b[2] - .24; panes(b[0], 17, b[2], 33, .75, PALE);
      if (outer) { vine(x0, 17.9, x1, 28.2, .5, GREEN, RED); for (let k = 0; k < 7; k++) leaf(X, 29, .3 + k * .42, 1.05, pick([...ORANGE, ...VIOLET, ...GREEN])); disc(X, 30.4, .36, RED[0]); leaf(X, 30.5, 1.57, 1.1, BLUE[1]); path([[x0, 28.2], [x1, 28.2], [x1, 28.7], [x0, 28.7]]); fill(VIOLET[2]); }
      else if (!mid) { panes(x0, 17.6, x1, 25.4, .62, [...RED, ...ORANGE, ...VIOLET, ...GOLD]); wheel(X, 22.6, 1.12, [BLUE[0]], TEAL, GOLD, 10); for (const y of [19.1, 25.2]) { disc(X, y, .62, TEAL[0]); for (let k = 0; k < 6; k++) leaf(X, y, k * 1.047, .58, pick(k % 2 ? GOLD : GREEN)); } arcade(X, 25.9, 1.7, 3.3, VIOLET, PALE); for (let k = 0; k < 6; k++) leaf(X, 29.7, .4 + k * .46, 1.0, pick(GREEN)); flower(X, 31, .3, RED, '#ffd24a'); }
      else { path(arch(X, 1.95, 24.4, 28.2, 30.2, 5)); fill(RED[1]); path(arch(X, 1.5, 24.4, 27.8, 29.4, 5)); fill(RED[0]); for (const d of [-.45, 0, .45]) { path([[X + d - .11, 24.6], [X + d + .11, 24.6], [X + d + .09, 27.3 + (d ? 0 : .9)], [X + d - .09, 27.3 + (d ? 0 : .9)]]); fill(PALE[0], .04); } path([[X, 27.6], [X + .5, 26], [X, 26.4], [X - .5, 26]]); fill(BLUE[1], .04); path([[X, 23.7], [X + .75, 21.2], [X + .55, 18.6], [X - .55, 18.6], [X - .75, 21.2]]); fill(RED[0]); path([[X - .13, 19], [X + .13, 19], [X + .13, 23], [X - .13, 23]]); fill(GOLD[1], .04); path([[X - .5, 21.6], [X + .5, 21.6], [X + .5, 21.9], [X - .5, 21.9]]); fill(GOLD[1], .04); for (const s of [-1, 1]) { leaf(X + s * .8, 18.4, 1.57 + s * .35, 1.5, GREEN[1]); leaf(X + s * .9, 20.6, 1.57 + s * .2, 1.2, TEAL[1]); } disc(X, 31, .34, GOLD[1]); } bars(b[0], b[2], 17.5, 32, 1.05); }); g.fillStyle = '#080605'; g.fillRect(X - w / 2, 23.9, w, .26); } });
  [[BLUE, GOLD, RED, 'side0'], [GOLD, VIOLET, GREEN, 'side1'], [RED, TEAL, GOLD, 'side2']].forEach(([A, B, C, n], v) => piece(n, 0, 12.5, 4.1, 16.4, () => { const M = 2.05, all = arch(M, 4.1, 12.5, 24, 28.9, 8); path(all); g.fillStyle = '#0b0806'; g.fill();
    inside(all, () => { for (const s of [-1, 1]) { path([[M + s * 1.9, 24.3], [M + s * 1.55, 26.3], [M + s * 1.0, 25.3]]); fill(pick(A), .05); } path([[M, 28.5], [M - .4, 27.9], [M + .4, 27.9]]); fill(pick(B), .05); });
    wheel(M, 26.5, 1.08, [A[0]], B, [...PALE], 10); for (const s of [-1, 1]) { const X = M + s * .98; light(arch(X, 1.68, 12.65, 23.6, 25.4, 6), [[.10, A[0]], [.07, C[0]]], b => { panes(b[0], 12.5, b[2], 26, .5, [...PALE, B[0], B[1 % B.length]]); for (let k = 0; k < 5; k++) { const y = 13.8 + k * 2.15; if ((k + v) % 2) { panes(b[0] + .2, y - .75, b[2] - .2, y + .75, .4, [...B, A[1]]); wheel(X, y, .56, [C[0]], A, PALE, 8); } else { panes(b[0] + .2, y - .75, b[2] - .2, y + .75, .4, [...A, C[1]]); for (let j = 0; j < 4; j++) leaf(X, y, .785 + j * 1.571, .8, pick(B)); flower(X, y, .3, C, '#ffe58a'); } } for (let k = 0; k < 5; k++) leaf(X, 23.6, .5 + k * .53, 1.0, pick([...GREEN, ...B])); disc(X, 23.7, .24, C[0]); bars(b[0], b[2], 12.5, 26, 1.07); }); } g.fillStyle = '#080605'; g.fillRect(0, 16.6, 4.1, .16); }));
  piece('lancet', 0, 15, 2.5, 12, () => { const P = arch(1.25, 2.5, 15, 23.4, 27, 7); light(P, [[.16, BLUE[1]], [.1, RED[0]]], b => { panes(0, 15, 2.5, 27, .55, [...PALE, TEAL[1], GOLD[3]]); for (let k = 0; k < 4; k++) wheel(1.25, 16.7 + k * 2.3, .62, [BLUE[0]], GOLD, k % 2 ? RED : TEAL, 8); vine(.4, 24, 2.1, 26.6, .2, GREEN, RED); bars(0, 2.5, 15, 27, 1.1); }); });
  piece('chancel', 16.4, 27.8, 12.2, 11, () => { const M = 22.5, C = 32.6; g.fillStyle = '#0b0806'; g.fillRect(16, 27, 14, 12); for (let i = 0; i < 3; i++) { const a = 1.571 + i * 2.0944 + 3.1416, X = M + Math.cos(a) * -3.4, Y = C + Math.sin(a) * -3.0; path([[X, Y + 1.7], [X + 1.5, Y - .7], [X - 1.5, Y - .7]].map(([x, y]) => [x, y])); fill(PALE[0], .07); disc(X, Y, .98, ORANGE[0], .06); disc(X, Y, .78, RED[0]); disc(X, Y, .6, PALE[3]); for (let k = 0; k < 6; k++) leaf(X, Y, k * 1.047, .52, pick(BLUE)); for (let k = 0; k < 3; k++) { const b = a + 1.047 + k * 2.0944; } const b = a + 1.0472, U = M + Math.cos(b) * 3.0, W = C + Math.sin(b) * 2.7; for (let k = 0; k < 3; k++) { const e = b + (k - 1) * 1.9; disc(U + Math.cos(e) * .62, W + Math.sin(e) * .62, .56, PALE[k], .05); flower(U + Math.cos(e) * .62, W + Math.sin(e) * .62, .36, [VIOLET[2], VIOLET[1]], '#ffd24a'); } }
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(M + s * .55, C, .36, 1.1, s * .35, 0, 7); fill(BLUE[1], .06); disc(M + s * .55, C + .4, .2, ORANGE[1], .03); disc(M + s * .5, C - .35, .2, PALE[0], .03); } });
  piece('plain', 0, 0, 4, 3, () => { panes(-.5, -.5, 4.5, 3.5, .5, [...GOLD, ...GREEN]); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return { texture: t, canvas: c };
}

/* ============ Church outside ================================================================================================ */
// The church from outside: tower, front, side walls and roofs as they stood in 1928, before the front was set back for the widening of LaSalle Street in 1930.
const LIME = rgb(.80, .775, .715), DRESS = rgb(.82, .80, .74), DARK = rgb(.12, .11, .10), BRICK = rgb(.63, .575, .48), SLATE = rgb(.44, .445, .46), COPPER = rgb(.40, .46, .415), FISH = rgb(.42, .485, .44), OAKLasalleChurchOutside = rgb(.27, .17, .10), LOUV = rgb(.24, .21, .18), IRON = rgb(.10, .10, .10), WOOD = rgb(.20, .15, .115);
const P3LasalleChurchOutside = (b, a, z) => [-b, -a, z]; // x east, y north, z up
function outside(THREE, detail = 1) {
  const m = new Mesher(), gl = { p: [], n: [], u: [], i: [] }, V = (l) => l.map(p => new THREE.Vector2(p[0], p[1]));
  /** flat wall with holes. at(s, z, d): s along the wall, d feet into it. out: +1 when s runs to the right seen from outside */
  const wall = (at, outer, holes, col, k, { deep = 1.1, reveal = col, rk = K.ASHLAR, out = 1, u0 = 0 } = {}) => {
    const ho = holes.map(h => h.slice()), o = outer.slice(); if (THREE.ShapeUtils.area(V(o)) < 0) o.reverse(); for (const h of ho) if (THREE.ShapeUtils.area(V(h)) > 0) h.reverse();
    const T = THREE.ShapeUtils.triangulateShape(V(o), ho.map(V)), all = o.concat(...ho), uv = p => [p[0] + u0, p[1]];
    for (const t of T) { let [A, B, C] = t.map(i => all[i]); if (((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) * out < 0) [B, C] = [C, B]; m.quad(at(A[0], A[1], 0), at(B[0], B[1], 0), at(C[0], C[1], 0), at(C[0], C[1], 0), col, k, [uv(A), uv(B), uv(C), uv(C)]); }
    for (const h of holes) for (let i = 0; i < h.length; i++) { const A = h[i], B = h[(i + 1) % h.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < .01 || (Math.abs(A[1] - B[1]) < .01 && A[1] < Math.min(...outer.map(p => p[1])) + .01)) continue; const q = [at(A[0], A[1], 0), at(B[0], B[1], 0), at(B[0], B[1], deep), at(A[0], A[1], deep)]; m.quad(...(out > 0 ? q : [q[1], q[0], q[3], q[2]]), reveal.map(v => v * .82), rk, [[0, 0], [l, 0], [l, deep], [0, deep]]); } };
  /** ring of dressed stones round an arch, standing a little proud */
  const hood = (at, inner, w, d, col, out = 1) => { const n = inner.length, c = [(inner[0][0] + inner[n - 1][0]) / 2, 0], O = inner.map((p, i) => { const a = inner[Math.max(0, i - 1)], b = inner[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = inner[0][0] < c[0] ? 1 : -1; const mid = i === (n - 1) / 2; return mid ? [p[0], p[1] + w * 1.25] : [p[0] - s * (b[1] - a[1]) / l * w, p[1] + s * (b[0] - a[0]) / l * w]; });
    for (let i = 1; i + 2 < n; i++) { const f = .9 + .16 * ((i * 7) % 5) / 4, C = col.map(v => v * f), q = [at(inner[i][0], inner[i][1], -d), at(inner[i + 1][0], inner[i + 1][1], -d), at(O[i + 1][0], O[i + 1][1], -d), at(O[i][0], O[i][1], -d)], uv = [[i, 0], [i + 1, 0], [i + 1, w], [i, w]]; const fl = (inner[0][0] < c[0] ? -1 : 1) * out > 0; m.quad(...(fl ? q : [q[1], q[0], q[3], q[2]]), C, K.ASHLAR, uv); m.quad(at(O[i][0], O[i][1], -d), at(O[i + 1][0], O[i + 1][1], -d), at(O[i + 1][0], O[i + 1][1], .02), at(O[i][0], O[i][1], .02), C.map(v => v * .8), K.ASHLAR); m.quad(at(inner[i][0], inner[i][1], -d), at(inner[i + 1][0], inner[i + 1][1], -d), at(inner[i + 1][0], inner[i + 1][1], .3), at(inner[i][0], inner[i][1], .3), C.map(v => v * .7), K.ASHLAR); } };
  /** glass filling an outline, with the matching piece of the picture */
  const pane = (at, P, pic, x0, d, out) => { const T = THREE.ShapeUtils.triangulateShape(V(P), []), o = gl.p.length / 3, A = at(0, 0, 0), B = at(0, 0, 1), N = [A[0] - B[0], A[1] - B[1], 0]; for (const p of P) { const q = at(p[0], p[1], d); gl.p.push(q[0], q[2], -q[1]); gl.n.push(N[0], N[2], -N[1]); gl.u.push(...uvAt(pic, p[0] - x0, p[1])); } for (const t of T) gl.i.push(o + t[0], o + t[1], o + t[2]); };
  const bar2 = (at, A, B, w, d0, d1, col) => { const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = -(B[1] - A[1]) / l * w / 2, nz = (B[0] - A[0]) / l * w / 2, q = (p, s, d) => at(p[0] + s * nx, p[1] + s * nz, d); m.quad(q(A, -1, d0), q(B, -1, d0), q(B, 1, d0), q(A, 1, d0), col, 0); m.quad(q(A, 1, d0), q(B, 1, d0), q(B, 1, d1), q(A, 1, d1), col.map(v => v * .7), 0); m.quad(q(A, -1, d1), q(B, -1, d1), q(B, -1, d0), q(A, -1, d0), col.map(v => v * .7), 0); };
  const lancet = (c, z0, z1, w = 1.25) => arch(c, w, z0, z1 - w * .95, z1, 4);
  const slot = (at, c, z0, z1, w, out) => { const P = lancet(c, z0, z1, w); m.quad(at(c - w / 2, z0, .9), at(c + w / 2, z0, .9), at(c + w / 2, z1, .9), at(c - w / 2, z1, .9), rgb(.10, .11, .13), K.GLASS); for (let z = z0 + 1.1; z < z1 - .4; z += 1.1) bar2(at, [c - w / 2, z], [c + w / 2, z], .06, .84, .9, DARK); if (detail) hood(at, P, .42, .06, DRESS, out); };

  const E = d => (s, z, t) => P3LasalleChurchOutside(d + t, s, z), N = d => (s, z, t) => P3LasalleChurchOutside(s, d + t, z), S = d => (s, z, t) => P3LasalleChurchOutside(s, d - t, z), W = d => (s, z, t) => P3LasalleChurchOutside(d - t, s, z); // outward: E s runs left (south), so out = -1
  /* ---- front ---- */
  const pairL = [38.1, 40.9].map(c => lancet(c, 4.4, 12.2, 1.2)), pairR = [5.2, 8].map(c => lancet(c, 4.4, 12.2, 1.2)), door = arch(22.4, 5.6, .9, 9.2, 13.4, 6);
  wall(E(-.35), [[-.35, 3.9], [45.9, 3.9], [45.9, 17.1], [-.35, 17.1]], [...pairR, ...pairL, [[19.6, 3.9], ...door.slice(1, -1), [25.2, 3.9]].map((p, i, a) => i === 0 || i === a.length - 1 ? [p[0], 3.9001] : p)], LIME, K.RUBBLE, { out: -1, deep: 1.3 });
  wall(E(-.75), [[-.75, -1.5], [19.6, -1.5], [19.6, 3.9], [-.75, 3.9]], [], LIME, K.RUBBLE, { out: -1 }); wall(E(-.75), [[25.2, -1.5], [46.3, -1.5], [46.3, 3.9], [25.2, 3.9]], [], LIME, K.RUBBLE, { out: -1 });
  for (const [a0, a1] of [[-.75, 19.6], [25.2, 46.3]]) m.quad(P3LasalleChurchOutside(-.75, a1, 3.9), P3LasalleChurchOutside(-.75, a0, 3.9), P3LasalleChurchOutside(-.35, a0, 4.4), P3LasalleChurchOutside(-.35, a1, 4.4), DRESS, K.ASHLAR); m.quad(P3LasalleChurchOutside(-.35, 45.9, 17.1), P3LasalleChurchOutside(-.35, -.35, 17.1), P3LasalleChurchOutside(0, -.0, 17.7), P3LasalleChurchOutside(0, 45.6, 17.7), DRESS, K.ASHLAR);
  for (const s of [19.6, 25.2]) m.quad(P3LasalleChurchOutside(-.75, s, 0), P3LasalleChurchOutside(2, s, 0), P3LasalleChurchOutside(2, s, 4), P3LasalleChurchOutside(-.75, s, 4), LIME, K.RUBBLE);
  for (const c of [5.2, 8, 38.1, 40.9]) slot(E(-.35), c, 4.4, 12.2, 1.2, -1);
  const tri = [lancet(22, 50.9, 59.6, 1.8), [[24.1, 50.9], [25.3, 50.9], [25.3, 56.9], [24.1, 56.9]], [[18.7, 50.9], [19.9, 50.9], [19.9, 56.9], [18.7, 56.9]]], sL = lancet(38.1, 17.8, 26, 1.25);
  wall(E(0), [[10, 17.1], [45.6, 17.1], [45.6, 34], [44.6, 35.6], [35.1, 50.3], [10, 50.3]], [FRONT, sL], LIME, K.RUBBLE, { out: -1, deep: 1.6, reveal: DRESS }); slot(E(0), 38.1, 17.8, 26, 1.25, -1);
  wall(E(0), [[10, 50.3], [34.9, 50.3], [30.3, 57.8], [14.3, 57.8], [10, 50.8]], tri.slice(0, 1).map(P => P.map(p => [p[0], Math.min(p[1], 57.79)])).concat(tri.slice(1)), LIME, K.RUBBLE, { out: -1 }); m.quad(P3LasalleChurchOutside(.9, 26, 50.9), P3LasalleChurchOutside(.9, 18, 50.9), P3LasalleChurchOutside(.9, 18, 59.8), P3LasalleChurchOutside(.9, 26, 59.8), rgb(.09, .1, .11), K.GLASS);
  wall(E(-.05), [[14.3, 57.8], [30.3, 57.8], [22.3, 70]], [[[21.1, 57.81], [21.1, 58], [22, 59.7], [22.9, 58], [22.9, 57.81]]], FISH, K.SCALE, { out: -1 }); hood(E(0), tri[0], .5, .08, DRESS, -1); for (const c of [19.3, 24.7]) m.box(-.0, .1, -c - .9, -c + .9, 56.9, 57.6, DRESS, K.ASHLAR, 'tbnse');
  hood(E(0), FRONT, 1.35, .10, DRESS, -1); m.quad(P3LasalleChurchOutside(0, 10, 50.3), P3LasalleChurchOutside(-.18, 10, 50.0), P3LasalleChurchOutside(-.18, 35.3, 50.0), P3LasalleChurchOutside(0, 35.1, 50.3), DRESS, K.ASHLAR); m.quad(P3LasalleChurchOutside(-.18, 35.3, 49.4), P3LasalleChurchOutside(-.18, 10, 49.4), P3LasalleChurchOutside(-.18, 10, 50.0), P3LasalleChurchOutside(-.18, 35.3, 50.0), DRESS, K.ASHLAR);
  for (const z of [32.3]) for (const [a0, a1] of [[10, 13], [30.8, 45.2]]) m.box(-0, .12, -a1, -a0, z, z + .35, DRESS, K.ASHLAR, 'tbnse');
  /* tracery: wooden mullions, rose of eight petals */
  { const G = E(1.2); pane(G, FRONT, 'front', 0, .25, -1); for (let i = 0; i <= 5; i++) { const c = 21.9 + (i - 2.5) * 3.02; bar2(G, [c, 17.5], [c, 30.8], .32, -.18, .25, WOOD); } bar2(G, [14.4, 24], [29.4, 24], .3, -.2, .25, WOOD); for (let i = 0; i < 5; i++) { const P = arch(21.9 + (i - 2) * 3.02, 2.9, 30, 30.1, 32.5, 4).slice(1, -1); for (let j = 0; j + 1 < P.length; j++) bar2(G, P[j], P[j + 1], .24, -.18, .25, WOOD); }
    const cy = 37.6, ring = (r, n, w) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; bar2(G, [21.9 + Math.cos(a) * r, cy + Math.sin(a) * r], [21.9 + Math.cos(b) * r, cy + Math.sin(b) * r], w, -.2, .25, WOOD); } }; ring(4.45, 24, .26); ring(.9, 10, .2); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; let L = null; for (let j = 0; j <= 3; j++) { const t = .9 + 3.5 * j / 3, p = [21.9 + Math.cos(a) * t, cy + Math.sin(a) * t]; if (L) bar2(G, L, p, .16 + .10 * j, -.15, .25, WOOD); L = p; } } }
  /* porch: gable on two short columns each side, open doors behind */
  { const b0 = -4.6, ap = 21.8, ft = 11.6, c = 22.4, h = 6.3, g = arch(c, 5.6, 9.2, 9.21, 13.6, 6); wall(E(b0), [[c - h + .6, 9.2], [c - 2.8, 9.2], ...g.slice(1, -1), [c + 2.8, 9.2], [c + h - .6, 9.2], [c + h - .6, ft + .3], [c, ap - .7], [c - h + .6, ft + .3]], [], DRESS, K.ASHLAR, { out: -1 }); for (let i = 0; i + 1 < g.length; i++) m.quad(P3LasalleChurchOutside(b0, g[i][0], g[i][1]), P3LasalleChurchOutside(b0, g[i + 1][0], g[i + 1][1]), P3LasalleChurchOutside(0, g[i + 1][0], g[i + 1][1]), P3LasalleChurchOutside(0, g[i][0], g[i][1]), DRESS.map(v => v * .7), K.ASHLAR); hood(E(b0), g, .7, .1, DRESS, -1);
    for (const s of [-1, 1]) { const A = [c + s * (h + .3), ft - .3], B = [c, ap], n = [s * .84, .54]; for (const [x0, x1, up] of [[b0 - .35, .3, .0]]) { const p = (q, b, t) => P3LasalleChurchOutside(b, q[0] + n[0] * t, q[1] + n[1] * t); const q = [p(A, x0, up), p(B, x0, up), p(B, x1, up), p(A, x1, up)]; m.quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), DRESS.map(v => v * .9), K.ASHLAR); const r = [p(A, x0, -.75), p(B, x0, -.75), p(B, x0, up), p(A, x0, up)]; m.quad(...(s > 0 ? [r[1], r[0], r[3], r[2]] : r), DRESS, K.ASHLAR); m.quad(p(A, x0, -.75), p(B, x0, -.75), p(B, b0 + .02, -.75), p(A, b0 + .02, -.75), DRESS.map(v => v * .6), K.ASHLAR); }
      m.box(-.2, -b0 + .35, -(c + s * (h + .2)) - .55, -(c + s * (h + .2)) + .55, ft - 1, ft + .3, DRESS, K.ASHLAR, 'tbnsew'); for (let j = 1; j < 5; j++) { const t = j / 5; m.box(-b0 + .02, -b0 + .5, -(A[0] + (B[0] - A[0]) * t) - .22, -(A[0] + (B[0] - A[0]) * t) + .22, A[1] + (B[1] - A[1]) * t - .1, A[1] + (B[1] - A[1]) * t + .5, DRESS, K.ASHLAR, 'tbnsew'); }
      for (const b of [b0 + .75, -1.5]) for (const a of [c + s * 3.55, c + s * 5.0]) { m.box(-b - .62, -b + .62, -a - .62, -a + .62, -.6, 2.6, DRESS, K.ASHLAR, 'tnsew'); m.lathe(-b, -a, 2.6, [[.58, 0], [.6, .2], [.44, .42], [.42, .5], [.40, 4.9], [.46, 5.0], [.42, 5.1], [.52, 5.6], [.72, 5.95], [.72, 6.6]], DRESS, K.ASHLAR, detail ? 12 : 6); } m.box(.3, -b0 - .05, -(c + s * 4.27) - 1.45, -(c + s * 4.27) + 1.45, 9.1, 9.35, DRESS, K.ASHLAR, 'tbnsew'); }
    m.box(-1, -b0 + 1.6, -c - 3.1, -c + 3.1, -.8, .3, DRESS, K.ASHLAR, 'tnse'); m.box(-1, -b0 + .8, -c - 3.1, -c + 3.1, -.8, .75, DRESS, K.ASHLAR, 'tnse'); m.box(-2, -b0, -c - 3, -c + 3, -.8, 1.2, DRESS, K.ASHLAR, 'tnse'); m.lathe(-b0 + .1, -c, ap - .1, [[.3, 0], [.18, .5], [.34, .9], [.14, 1.2], [.03, 2]], DRESS, K.ASHLAR, 6);
    for (const s of [-1, 1]) { const x = -1.9, a = c + s * 2.75; m.quad([x, -a, 1.2], [x - 2.7, -a + s * .5, 1.2], [x - 2.7, -a + s * .5, 9.6], [x, -a, 9.6], OAKLasalleChurchOutside, K.BOARD); for (const z of [2.2, 5.2, 8.4]) m.quad([x, -a + s * .04, z], [x - 2.4, -a + s * .54, z], [x - 2.4, -a + s * .54, z + .18], [x, -a + s * .04, z + .18], IRON, 0); }
    m.box(-3.4, -3.2, -c - 2.9, -c + 2.9, 9.6, 13.6, OAKLasalleChurchOutside, K.BOARD, 'eb'); for (const s of [-1, 0, 1]) m.box(-3.2, -3.05, -c + s * 1.9 - .1, -c + s * 1.9 + .1, 9.6, 13.4, WOOD, 0, 'nse'); }
  /* coping of the front gable with its cross */
  for (const s of [-1, 1]) { const A = [22.3 + s * 12.95, 50], B = [22.3, 70.3], n = [s * .845, .535], p = (q, b, t) => P3LasalleChurchOutside(b, q[0] + n[0] * t, q[1] + n[1] * t); for (const [t0, t1, x0, x1, col] of [[-.55, .55, -.75, .5, COPPER], [.1, .8, -.95, -.3, COPPER]]) { const q = [p(A, x0, t1), p(B, x0, t1), p(B, x1, t1), p(A, x1, t1)], r = [p(A, x0, t0), p(B, x0, t0), p(B, x0, t1), p(A, x0, t1)]; m.quad(...(s > 0 ? q : [q[1], q[0], q[3], q[2]]), SLATE, K.SEAM); m.quad(...(s > 0 ? [r[1], r[0], r[3], r[2]] : r), col, 0); m.quad(p(A, x0, t0), p(B, x0, t0), p(B, x1, t0), p(A, x1, t0), col.map(v => v * .5), 0); m.quad(p(A, x0, t0), p(A, x1, t0), p(A, x1, t1), p(A, x0, t1), col, 0); }
    if (detail) for (let j = 1; j < 6; j++) { const t = j / 6, q = [A[0] + (B[0] - A[0]) * t + n[0] * .9, A[1] + (B[1] - A[1]) * t + n[1] * .9]; m.lathe(.4, -q[0], q[1] - .1, [[.12, 0], [.1, .35], [.24, .55], [.02, .8]], COPPER, 0, 5); } }
  m.lathe(.2, -22.3, 70.4, [[.5, 0], [.34, .8], [.18, 1.1], [.3, 1.3], [.1, 1.5]], COPPER, 0, 8); m.box(.08, .34, -22.45, -22.15, 71.8, 74.2, COPPER, 0, 'tbnsew'); m.box(.08, .34, -23.05, -21.55, 72.9, 73.2, COPPER, 0, 'tbnsew');
  /* ---- tower ---- */
  const tE = [lancet(5.3, 17.8, 26, 1.25), lancet(5.2, 34.3, 42.9, 1.25), lancet(5.1, 50.6, 58.9, 1.2)], tN = [lancet(7.7, 17.8, 26, 1.3), lancet(6.0, 34, 42.6, 1.35), lancet(4.6, 50.3, 58.9, 1.35)];
  wall(E(0), [[0, 17.1], [10.05, 17.1], [10.05, 62.5], [0, 62.5]], tE, LIME, K.RUBBLE, { out: -1, deep: 1 }); wall(N(0), [[0, 17.1], [13.2, 17.1], [13.2, 34.8], [9.3, 49.6], [9.3, 62.5], [0, 62.5]], tN, LIME, K.RUBBLE, { deep: 1, out: -1 * -1 * -1 });
  [[5.3, 17.8, 26, 1.25], [5.2, 34.3, 42.9, 1.25], [5.1, 50.6, 58.9, 1.2]].forEach(q => slot(E(0), ...q, -1)); [[7.7, 17.8, 26, 1.3], [6, 34, 42.6, 1.35], [4.6, 50.3, 58.9, 1.35]].forEach(q => slot(N(0), ...q, -1));
  m.quad(P3LasalleChurchOutside(13.2, 0, 34.8), P3LasalleChurchOutside(13.2, 10, 34.8), P3LasalleChurchOutside(9.3, 10, 49.6), P3LasalleChurchOutside(9.3, 0, 49.6), LIME, K.RUBBLE); wall(W(9.3), [[0, 49.6], [10, 49.6], [10, 62.5], [0, 62.5]], [], LIME, K.RUBBLE); wall(S(10.05), [[0, 50], [9.3, 50], [9.3, 62.5], [0, 62.5]], [], LIME, K.RUBBLE);
  wall(N(-.35), [[-.35, 3.9], [17.5, 3.9], [17.5, 17.1], [-.35, 17.1]], [lancet(10.2, 4.4, 12.7, 1.4)], LIME, K.RUBBLE, { out: -1 }); slot(N(-.35), 10.2, 4.4, 12.7, 1.4, -1); wall(N(-.75), [[-.75, -1.5], [17.9, -1.5], [17.9, 3.9], [-.75, 3.9]], [], LIME, K.RUBBLE, { out: -1 }); m.quad(P3LasalleChurchOutside(-.75, -.75, 3.9), P3LasalleChurchOutside(17.9, -.75, 3.9), P3LasalleChurchOutside(17.9, -.35, 4.4), P3LasalleChurchOutside(-.75, -.35, 4.4), DRESS, K.ASHLAR); m.quad(P3LasalleChurchOutside(-.35, -.35, 17.1), P3LasalleChurchOutside(13.2, -.35, 17.1), P3LasalleChurchOutside(13.2, 0, 17.7), P3LasalleChurchOutside(0, 0, 17.7), DRESS, K.ASHLAR);
  m.box(-17.9, -17.5, -1.8, .75, -1.5, 3.9, LIME, K.RUBBLE, 'tnsw'); m.quad(P3LasalleChurchOutside(17.5, 1.8, 3.9), P3LasalleChurchOutside(17.5, -.35, 3.9), P3LasalleChurchOutside(17.5, -.35, 17.1), P3LasalleChurchOutside(17.5, 1.8, 17.1), LIME, K.RUBBLE); { const y = 1.0; m.box(-17.4, -13.4, -.5, y, 3.9, 15.6, LIME, K.RUBBLE, 'new'); m.quad([-13.4, y, 15.6], [-17.4, y, 15.6], [-17.4, -.0, 17.9], [-13.4, -.0, 17.9], DRESS, K.ASHLAR); m.quad([-17.4, y, 15.6], [-17.4, -.5, 15.6], [-17.4, 0, 17.9], [-17.4, 0, 17.9], LIME, K.ASHLAR); m.box(-16.4, -13.2, -1.8, -.4, 17.1, 35, LIME, K.RUBBLE, 'nw'); }
  for (const f of [E, N]) { const e = f === E ? 10.05 : 9.3; m.quad(...[[-.02, 49.4, -.18], [e, 49.4, -.18], [e, 50.0, -.18], [-.02, 50.0, -.18]].map(q => f(0)(q[0], q[1], q[2])), DRESS, K.ASHLAR); m.quad(...[[-.18, 50.0, -.18], [e, 50.0, -.18], [e, 50.35, 0], [0, 50.35, 0]].map(q => f(0)(q[0], q[1], q[2])), DRESS, K.ASHLAR); }
  /* flared stage with four small arches on each face, cornice, bell stage */
  const FACE = [[(s, z, t) => P3LasalleChurchOutside(t, s, z), 10.05, -1], [(s, z, t) => P3LasalleChurchOutside(s, t, z), 9.3, -1], [(s, z, t) => P3LasalleChurchOutside(9.3 - t, s, z), 10.05, 1], [(s, z, t) => P3LasalleChurchOutside(s, 10.05 - t, z), 9.3, 1]], G = .55;
  for (const [f, L, o] of FACE) { const w = (L + 2 * G) / 4, H = [0, 1, 2, 3].map(i => lancet(-G + w * (i + .5), 62.6, 65.9, 1.05)); wall((s, z, t) => f(s, z, t - G), [[-G, 62.2], [L + G, 62.2], [L + G, 66.6], [-G, 66.6]], H, DRESS, K.ASHLAR, { out: o, deep: .6 }); m.quad(...[[0, 60.4, 0], [L, 60.4, 0], [L + G, 62.2, -G], [-G, 62.2, -G]].map(q => f(...q)), LIME, K.ASHLAR); m.quad(...[[0, 62.2, .04], [L, 62.2, .04], [L, 66.6, .04], [0, 66.6, .04]].map(q => f(...q)), DARK, 0);
    const Z = [[66.6, -G], [66.75, -G - .35], [67.2, -G - .45], [67.3, -G - .2], [67.8, 0]]; for (let i = 0; i + 1 < Z.length; i++) { const [a, d] = Z[i], [b, e] = Z[i + 1]; m.quad(f(d, a, d), f(L - d, a, d), f(L - e, b, e), f(e, b, e), DRESS.map(v => v * (i > 1 ? 1.05 : .85)), K.ASHLAR); }
    const c = L / 2, B = arch(c, 4.4, 69.5, 73, 76.9, 6), at = (s, z, t) => f(s, z, t - .12); wall(at, [[-.12, 67.8], [L + .12, 67.8], [L + .12, 79.6], [c, 84], [-.12, 79.6]], [B], DRESS, K.ASHLAR, { out: o, deep: 1.2 }); hood(at, B, .95, .10, DRESS, o); m.box(...(() => { const a = f(c - 2.5, 0, -.3), b = f(c + 2.5, 0, .3); return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]; })(), 69.0, 69.5, DRESS, K.ASHLAR, 'tbnsew');
    if (detail) for (let z = 69.9; z < 76; z += .75) { const hw = z < 73 ? 2.1 : Math.max(.2, 2.1 * Math.sqrt(1 - ((z - 73) / 3.9) ** 2)); m.quad(f(c - hw, z, .35), f(c + hw, z, .35), f(c + hw, z + .5, .95), f(c - hw, z + .5, .95), LOUV, K.TIMBER); m.quad(f(c - hw, z - .1, .35), f(c + hw, z - .1, .35), f(c + hw, z, .35), f(c - hw, z, .35), LOUV.map(v => v * 1.2), 0); } bar2(at, [c, 69.5], [c, 76.4], .3, .2, .6, WOOD); m.quad(f(c - 2.3, 69.4, 1.05), f(c + 2.3, 69.4, 1.05), f(c + 2.3, 77, 1.05), f(c - 2.3, 77, 1.05), rgb(.03, .03, .03), 0);
    /* steep gable of the spire over it: fish-scale slates, heavy copper raking edge with a scrolled foot */
    const T = 95.4, k = 78.9, o1 = 1.0; m.quad(...(o < 0 ? [f(L + .2, 79.4, -.2), f(-.2, 79.4, -.2), f(c, 94.6, -.2), f(c, 94.6, -.2)] : [f(-.2, 79.4, -.2), f(L + .2, 79.4, -.2), f(c, 94.6, -.2), f(c, 94.6, -.2)]), FISH, K.SCALE);
    for (const s of [-1, 1]) { const A = [c + s * (L / 2 + 1.2), k - .3], Q = [c, T], l = Math.hypot(Q[0] - A[0], Q[1] - A[1]), n = [s * (Q[1] - A[1]) / l, Math.abs(Q[0] - A[0]) / l], p = (q, t, d) => f(q[0] + n[0] * t, q[1] + n[1] * t, d); m.quad(p(A, .45, -1), p(Q, .45, -1), p(Q, .45, .6), p(A, .45, .6), COPPER, 0); m.quad(p(A, -.75, -1), p(Q, -.75, -1), p(Q, .45, -1), p(A, .45, -1), COPPER.map(v => v * .92), 0); m.quad(p(A, -.75, -1), p(Q, -.75, -1), p(Q, -.75, -.1), p(A, -.75, -.1), COPPER.map(v => v * .5), 0); m.quad(f(A[0], A[1], .4), f(Q[0], Q[1] + .3, .4), f(c, T, L / 2), f(c, T, L / 2), SLATE, K.SLATE);
      const ft = f(A[0], A[1] - .2, -.5); m.lathe(ft[0], ft[1], ft[2] - .5, [[.1, -.5], [.55, -.1], [.95, .35], [.95, .8], [.6, 1.2], [.3, 1.5]], COPPER, 0, detail ? 8 : 5); if (detail) for (let j = 1; j < 5; j++) { const t = j / 5, q = f(A[0] + (Q[0] - A[0]) * t + n[0] * .5, A[1] + (Q[1] - A[1]) * t + n[1] * .5, -.6); m.lathe(...q, [[.12, 0], [.1, .3], [.24, .5], [.02, .75]], COPPER, 0, 5); } }
    const tp = f(c, T, -.6); m.lathe(tp[0], tp[1], T + .1, [[.34, 0], [.2, .7], [.36, 1.0], [.36, 1.3], [.12, 1.6], [.03, 3]], COPPER, 0, 6); }
  { const cx = -4.65, cy = -5.02, Z = [[80, 6.1], [95, 4.15], [123.6, .22]]; for (let j = 0; j < 8; j++) { const a = (j - .5) * Math.PI / 4, b = (j + .5) * Math.PI / 4, q = 1 / Math.cos(Math.PI / 8); for (let i = 0; i < 2; i++) { const [z, r] = Z[i], [y, s] = Z[i + 1], A = (t, R, h) => [cx + Math.cos(t) * R * q, cy + Math.sin(t) * R * q, h], w0 = r * .83, w1 = s * .83; m.quad(A(a, r, z), A(b, r, z), A(b, s, y), A(a, s, y), SLATE, K.SLATE, [[-w0 + j * 9, z], [w0 + j * 9, z], [w1 + j * 9, y], [-w1 + j * 9, y]]); } const e0 = [cx + Math.cos(a) * 4.15 * q, cy + Math.sin(a) * 4.15 * q, 95], e1 = [cx + Math.cos(a) * .24, cy + Math.sin(a) * .24, 123.6]; m.bar([cx + Math.cos(a) * 6.1 * q, cy + Math.sin(a) * 6.1 * q, 80], e0, .16, COPPER, 0, 4); m.bar(e0, e1, .15, COPPER, 0, 4, .08); if (detail) for (let h = 1; h < 11; h++) { const t = h / 11, p = [0, 1, 2].map(i => e0[i] + (e1[i] - e0[i]) * t), o = [Math.cos(a), Math.sin(a)], r = .55 - .25 * t; m.bar(p, [p[0] + o[0] * r, p[1] + o[1] * r, p[2] + r * .5], .07, COPPER, 0, 4); m.lathe(p[0] + o[0] * r, p[1] + o[1] * r, p[2] + r * .35, [[.02, -.05], [.16, .1], [.02, .3]], COPPER, 0, 4); } } m.lathe(cx, cy, 123.4, [[.3, 0], [.5, .4], [.3, .8], [.22, 1.4], [.7, 2.0], [.85, 2.7], [.7, 3.4], [.25, 3.9], [.6, 4.3], [.18, 4.7], [.05, 6.2]], COPPER, 0, 10); }
  /* ---- sides ---- */
  for (const nn of [0, 1]) { const f = nn ? S(WALL[1]) : N(WALL[0]), o = nn ? 1 : -1, b0 = nn ? 2 : 13.2, wins = [], base = []; for (let k = 0; k < BAYS; k++) { if (winAt(k) < b0) continue; wins.push(side(k)); const t = winAt(k) > 0 ? arch(winAt(k), 4.2, -.6, 7, 8.4, 3) : 0; base.push(t); }
    wall(f, [[b0, -1.5], [REAR, -1.5], [REAR, 34.6], [b0, 34.6]], [...wins, ...base], BRICK, K.YELLOW, { out: o, deep: 1.1, rk: K.YELLOW });
    for (let k = 0; k < BAYS; k++) { const c = winAt(k), P = side(k), [pic, x0] = picOf(k); pane(f, P, pic, x0, .62, o); hood(f, small(k) ? arch(c, 2.5, 15, 23.4, 27, 6) : arch(c, WW, SILL, 24, APEX, 6), .95, .16, DRESS, o); if (!small(k)) { bar2(f, [c, SILL], [c, 25], .26, .3, .62, WOOD); for (const s of [-1, 1]) { const Q = arch(c + s * .98, 1.9, 23.4, 23.5, 25.6, 3).slice(1, -1); for (let j = 0; j + 1 < Q.length; j++) bar2(f, Q[j], Q[j + 1], .18, .35, .62, WOOD); } for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = (i + 1) / 12 * 6.2832; bar2(f, [c + Math.cos(a) * 1.15, 26.5 + Math.sin(a) * 1.15], [c + Math.cos(b) * 1.15, 26.5 + Math.sin(b) * 1.15], .16, .35, .62, WOOD); } }
      const bx = (s0, s1, z0, z1, d, col, kk, w = 'tb') => { const y0 = nn ? -(WALL[1] + d) : -(WALL[0]) - .02, y1 = nn ? -WALL[1] + .02 : -(WALL[0] - d); m.box(-s1, -s0, y0, y1, z0, z1, col, kk, w + 'ew' + (nn ? 's' : 'n')); }; bx(c - 5.4, c + 5.4, 11.2, 11.95, .22, DRESS, K.ASHLAR); bx(c - 2.7, c + 2.7, 11.95, 12.6, .34, DRESS, K.ASHLAR);
      /* basement door or window under a flat pointed hood */
      const h = arch(c, 4.2, 5.4, 7, 8.4, 3); hood(f, h, 1.0, .18, DRESS, o); m.quad(f(c - 2.1, -.6, .8), f(c + 2.1, -.6, .8), f(c + 2.1, 8.5, .8), f(c - 2.1, 8.5, .8), k % 2 ? rgb(.13, .13, .13) : OAKLasalleChurchOutside.map(v => v * .7), k % 2 ? K.GLASS : K.BOARD); bar2(f, [c, -.4], [c, 8.2], .16, .6, .8, WOOD); bar2(f, [c - 2, 5.6], [c + 2, 5.6], .16, .6, .8, WOOD);
      /* buttress: two offsets with bright sloped caps */
      const b = c + BAY / 2 + .5; if (b < REAR + 1) { const sgn = nn ? -1 : 1, Y = nn ? -WALL[1] : -WALL[0], q = (s, d, z) => [-s, Y + sgn * d, z], w = 1.15, cap = (z0, z1, d0, d1) => { m.quad(q(b + (nn ? -1 : 1) * w, d0, z0), q(b - (nn ? -1 : 1) * w, d0, z0), q(b - (nn ? -1 : 1) * w, d1, z1), q(b + (nn ? -1 : 1) * w, d1, z1), DRESS.map(v => v * 1.1), K.ASHLAR); for (const s of [-w, w]) m.quad(q(b + s, d0, z0), q(b + s, d1, z0), q(b + s, d1, z1), q(b + s, d1, z1), DRESS, K.ASHLAR); m.quad(q(b - w, d0, z0 - .35), q(b + w, d0, z0 - .35), q(b + w, d0, z0), q(b - w, d0, z0), DRESS, K.ASHLAR); }; bx(b - 1.1, b + 1.1, -1.5, 13.7, 2.3, BRICK, K.YELLOW, ''); bx(b - 1.0, b + 1.0, 13.7, 28, 1.35, BRICK, K.YELLOW, ''); cap(13.8, 16.2, 2.4, 1.3); cap(28, 30.6, 1.45, .3); bx(b - .95, b + .95, 28, 34.6, .42, BRICK, K.YELLOW, ''); } 
      if (detail || k % 2 === 0) for (let s = c - 6; s <= c + 6.3; s += 1.05) bx(s - .26, s + .26, 31.6, 33.1, .42, BRICK, K.YELLOW, 'b'); bx(c - 6.6, c + 6.7, 33.1, 34.7, .45, BRICK, K.YELLOW, 'b'); }
    const y = nn ? -WALL[1] : -WALL[0], g = nn ? -1 : 1; m.box(-REAR - .8, -b0 - 1, Math.min(y, y + g * .9), Math.max(y, y + g * .9), 34.6, 35.3, WOOD, 0, 'tbnsew'); m.box(-REAR - .8, -b0 - 1, Math.min(y + g * .9, y + g * 1.3), Math.max(y + g * .9, y + g * 1.3), 34.9, 35.5, SLATE, K.STEEL, 'tbnsew'); const s0 = nn ? 8 : 10; for (const b of [30.7, 75.8]) m.bar([-b - 1.5, y + g * .35, 0], [-b - 1.5, y + g * .35, 34.8], .16, IRON, 0, 6); }
  /* little gable where the stone pier meets the roof */
  m.quad([-14.2, -.6, 35.2], [-18.6, -.6, 35.2], [-16.4, -.6, 39.8], [-16.4, -.6, 39.8], LIME, K.ASHLAR); for (const s of [-1, 1]) m.quad([-16.4 + s * 2.5, -.3, 35], [-16.4, -.3, 40.2], [-16.4, -5.2, 40.2], [-16.4 + s * 2.5, -1.9, 35], COPPER, 0);
  /* roofs, with an iron cresting along the ridge */
  { const r = (a, z, b) => P3LasalleChurchOutside(b, a, z), e = WALL[0] - 1.1, f = WALL[1] + 1.1, H = Math.hypot(MID - e, RIDGE - EAVE), u = (b0, b1) => [[b0, 0], [b1, 0], [b1, H], [b0, H]]; m.quad(r(e, EAVE, REAR + .8), r(e, EAVE, 13.2), r(MID, RIDGE, 9), r(MID, RIDGE, REAR + .8), SLATE, K.SLATE, [[REAR, 0], [13, 0], [9, H], [REAR, H]]); m.quad(r(f, EAVE, .4), r(f, EAVE, REAR + .8), r(MID, RIDGE, REAR + .8), r(MID, RIDGE, .4), SLATE, K.SLATE, u(0, REAR)); m.quad(r(10, 48.6, .4), r(MID, RIDGE + 1.5, .4), r(MID, RIDGE + 1.5, 10), r(10, 48.6, 10), SLATE, K.SLATE); m.quad(r(35, 48.6, 10), r(MID, RIDGE + 1.5, 10), r(MID, RIDGE + 1.5, .4), r(35, 48.6, .4), SLATE, K.SLATE); m.box(-REAR - .8, -9, -MID - .22, -MID + .22, RIDGE - .3, RIDGE + .35, COPPER, 0, 'tnsew'); }
  /* rear */
  wall(W(REAR), [[WALL[0], -1.5], [WALL[1], -1.5], [WALL[1], 35], [MID, RIDGE - .5], [WALL[0], 35]], [CHANCEL], BRICK, K.YELLOW, { rk: K.YELLOW }); pane(W(REAR), CHANCEL, 'chancel', 0, .9, 1);
  /* ---- south turret on the corner of the front ---- */
  { const c = [-3.3, -47.2], r = 2.55, w = (z0, z1, q, col, k) => m.box(c[0] - q, c[0] + q, c[1] - q, c[1] + q, z0, z1, col, k, 'tbnsew'); for (let i = 0; i < 4; i++) { const t = i / 4; w(35.5 + i * .8, 36.3 + i * .8, 1.1 + 1.5 * (t + .25), DRESS, K.ASHLAR); } w(38.7, 47.2, r, LIME, K.RUBBLE); w(47.2, 47.7, r + .25, DRESS, K.ASHLAR); w(47.7, 52.6, r - .1, DRESS, K.ASHLAR); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = (s, z, d) => [c[0] + dx * (r - .1 + d) - dy * s, c[1] + dy * (r - .1 + d) + dx * s, z]; m.quad(p(-.8, 48.2, .02), p(.8, 48.2, .02), p(.8, 51, .02), p(-.8, 51, .02), LOUV, K.BOARD); m.quad(p(-.8, 51, .02), p(.8, 51, .02), p(0, 52.3, .02), p(0, 52.3, .02), LOUV, K.BOARD); m.quad(p(-r - .3, 52.3, .5), p(r + .3, 52.3, .5), p(0, 56.6, .5), p(0, 56.6, .5), FISH, K.SCALE); for (const s of [-1, 1]) { m.bar(p(s * (r + .5), 52, .55), p(0, 57, .55), .22, COPPER, 0, 4); m.quad(p(s * (r + .5), 52, .55), p(0, 57, .55), p(0, 57, -r), p(0, 57, -r), SLATE, K.SLATE); } }
    for (let j = 0; j < 8; j++) { const a = (j - .5) * Math.PI / 4, b = (j + .5) * Math.PI / 4, A = (t, R, z) => [c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R, z]; m.quad(A(a, 2.7, 52.6), A(b, 2.7, 52.6), A(b, .12, 67), A(a, .12, 67), SLATE, K.SLATE); m.bar(A(a, 2.7, 52.6), A(a, .12, 67), .08, COPPER, 0, 4); } m.lathe(c[0], c[1], 66.6, [[.15, 0], [.36, .5], [.12, .9], [.3, 1.2], [.03, 2.6]], COPPER, 0, 6); }
  /* south flank of the front block */
  wall(S(45.6), [[0, -1.5], [6, -1.5], [6, 34], [0, 34]], [], LIME, K.RUBBLE, { out: 1 }); m.quad(P3LasalleChurchOutside(6, WALL[1], -1.5), P3LasalleChurchOutside(6, 45.6, -1.5), P3LasalleChurchOutside(6, 45.6, 34), P3LasalleChurchOutside(6, WALL[1], 34), LIME, K.RUBBLE); m.quad(P3LasalleChurchOutside(0, 45.6, 34), P3LasalleChurchOutside(6, 45.6, 34), P3LasalleChurchOutside(6, 35, 50.3), P3LasalleChurchOutside(0, 35, 50.3), DRESS, K.ASHLAR);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gl.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(gl.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(gl.u, 2)); g.setIndex(gl.i); return { mesh: m, glass: g };
}

/* ============ Church inside ================================================================================================= */
// The room behind the front: pointed plaster ceiling on pairs of ribs, oak pews, chancel, gallery under the great window.
// Shapes and colours follow photographs of the room as it is kept today. What 1928 is a guess about is listed in README.md.
/** surfaces of this room's own shader */
const S = { FLAT: 0, PLASTER: 1, OAK: 2, CARPET: 3, BOARD: 4, GLASS: 5, GILT: 6, LAMP: 7, STONE: 8, CLOTH: 9 };
const YEL = rgb(.86, .70, .36), CREAM = rgb(.88, .80, .60), BLUE = rgb(.17, .29, .47), RIB = rgb(.45, .43, .37), RIB2 = rgb(.60, .57, .48), GOLD = rgb(.80, .62, .28), OAK = rgb(.60, .38, .19), OAK2 = rgb(.48, .29, .14), DEEP = rgb(.33, .19, .10), RED = rgb(.46, .11, .10), FLOORC = rgb(.42, .30, .20), WHITE = rgb(.92, .90, .84), STONE = rgb(.70, .67, .60);
const E1 = REAR - 2.6, W0 = 2, FAR = 89; // rear wall, inner face of the front, where the chancel begins
const P3 = (b, a, z) => [-b, -a, z];
/** the lining stands an inch inside the stone opening, so the two never share a surface */
const tight = P => { const x = P.map(p => p[0]), z = P.map(p => p[1]), cx = (Math.min(...x) + Math.max(...x)) / 2, cz = (Math.min(...z) + Math.max(...z)) / 2, kx = 1 - .18 / (Math.max(...x) - Math.min(...x)), kz = 1 - .18 / (Math.max(...z) - Math.min(...z)); return P.map(p => [cx + (p[0] - cx) * kx, cz + (p[1] - cz) * kz]); };
function inside(THREE, detail = 1) {
  const m = new Mesher(), V = l => l.map(p => new THREE.Vector2(p[0], p[1])), q = (a, b, c, d, col, k = 0, uv = null, n = null) => m.quad(a, b, c, d, col, k, uv, n);
  const box = (b0, b1, a0, a1, z0, z1, col, k = 0, f = 'tnsew') => m.box(-b1, -b0, -a1, -a0, z0, z1, col, k, f);
  /** flat wall with openings, seen from the room */
  const wall = (at, outer, holes, col, k, deep = 0, rcol = col) => { const o = outer.slice(), h = holes.map(x => x.slice()); if (THREE.ShapeUtils.area(V(o)) < 0) o.reverse(); for (const x of h) if (THREE.ShapeUtils.area(V(x)) > 0) x.reverse(); const T = THREE.ShapeUtils.triangulateShape(V(o), h.map(V)), all = o.concat(...h);
    for (const t of T) { const [A, B, C] = t.map(i => all[i]); q(at(...A, 0), at(...B, 0), at(...C, 0), at(...C, 0), col, k, [A, B, C, C]); }
    if (deep) for (const x of holes) for (let i = 0; i < x.length; i++) { const A = x[i], B = x[(i + 1) % x.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < .01 || (Math.abs(A[1] - B[1]) < .01 && A[1] < Math.min(...outer.map(p => p[1])) + .01)) continue; q(at(...A, 0), at(...B, 0), at(...B, deep), at(...A, deep), rcol, k, [[0, 0], [l, 0], [l, deep], [0, deep]]); } };
  const pane = (at, P, pic, x0, d) => { for (const t of THREE.ShapeUtils.triangulateShape(V(P), [])) { const [A, B, C] = t.map(i => P[i]), u = p => uvAt(pic, p[0] - x0, p[1]); q(at(...A, d), at(...B, d), at(...C, d), at(...C, d), [1, 1, 1], S.GLASS, [u(A), u(B), u(C), u(C)]); } };
  /** moulding of square section along a line of points */
  const run = (pts, w, h, col, k = 0, up = [0, 0, 1]) => { let L = null; for (let i = 0; i < pts.length; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], tl = Math.hypot(...t) || 1; t.forEach((v, j) => t[j] = v / tl); const U = typeof up === 'function' ? up(i) : up, s = [t[1] * U[2] - t[2] * U[1], t[2] * U[0] - t[0] * U[2], t[0] * U[1] - t[1] * U[0]], sl = Math.hypot(...s) || 1, c = [[-w, 0], [-w * .6, h * .75], [0, h], [w * .6, h * .75], [w, 0]].map(([x, y]) => [0, 1, 2].map(j => p[j] + s[j] / sl * x + U[j] * y)); if (L) for (let j = 0; j < 4; j++) q(L[j], c[j], c[j + 1], L[j + 1], j === 1 || j === 2 ? col.map(v => v * 1.12) : col.map(v => v * .8), k); L = c; } };

  /* ---- side walls and ceiling ---- */
  const HW = (IN[1] - IN[0]) / 2, Nz = detail ? 14 : 8, Nb = detail ? 8 : 4, prof = Array.from({ length: Nz + 1 }, (_, i) => { const t = i / Nz, z = SPRING + (TOP - SPRING) * Math.sin(t * Math.PI / 2 * .985) / Math.sin(Math.PI / 2 * .985); let lo = 0, hi = HW; for (let j = 0; j < 30; j++) { const c = (lo + hi) / 2; vault(c) < z ? lo = c : hi = c; } return [t === 1 ? HW : t === 0 ? 0 : hi, z]; });
  const g = z => Math.pow(Math.max(0, (z - SPRING) / (TOP - SPRING)), 1.25); // how far the pair of ribs has opened, 0 at the corbel, 1 where it meets the next pair
  const RISE = 10.4, roof = x => 37.2 + 1.42 * x; // the wall runs on up behind the ribs into a pointed cell over each window
  for (const s of [0, 1]) { const A = x => s ? IN[1] - x : IN[0] + x, at = (b, z, d) => P3(b, A(-d), z), holes = [];
    for (let k = 0; k < BAYS; k++) holes.push(side(k)); const top = [], N = 40; for (let i = 0; i <= N; i++) { const b = W0 + (E1 - W0) * i / N, c = Math.abs(((b - WIN0 + BAY * 50.5) % BAY) - BAY / 2) / (BAY / 2); top.push([b, SPRING + RISE * Math.sqrt(Math.max(0, 1 - c * c)) + 1.4].map((v, q) => q ? Math.min(v, 37.3) : v)); }
    wall(at, [[W0, FLOOR], [E1, FLOOR], ...top.reverse()], holes.map(tight), YEL, S.PLASTER, .4, CREAM);
    for (let k = 0; k < BAYS; k++) { const [pic, x0] = picOf(k); pane(at, side(k), pic, x0, .38); const c = winAt(k); if (!small(k)) { box(c - .13, c + .13, s ? IN[1] + .12 : IN[0] - .4, s ? IN[1] + .4 : IN[0] - .12, SILL, 25, DEEP, S.OAK, 'tnsew'); } }
    box(W0, E1, s ? IN[1] - .12 : IN[0], s ? IN[1] : IN[0] + .12, FLOOR, FLOOR + 3.4, OAK2, S.OAK, 'nst'); box(W0, E1, s ? IN[1] - .22 : IN[0], s ? IN[1] : IN[0] + .22, FLOOR + 3.4, FLOOR + 3.65, OAK2, S.OAK, 'nstb');
    if (detail) for (let b = W0 + 1; b < E1; b += 2.5) box(b - .08, b + .08, s ? IN[1] - .17 : IN[0], s ? IN[1] : IN[0] + .17, FLOOR + .5, FLOOR + 3.4, DEEP, S.OAK, 'nsew');
    /* cells over the windows (yellow) and the blue field between two ribs */
    for (let k = -1; k <= BAYS; k++) { const c = WIN0 + BAY * k, cell = (i, u) => { const [x, z] = prof[i], w = BAY / 2 * (1 - g(z)), lift = RISE * Math.pow(1 - i / Nz, 1.6) * Math.sqrt(Math.max(0, 1 - u * u)); return P3(Math.max(W0 - .3, Math.min(E1 + .3, c + u * w)), A(x), Math.max(z, Math.min(roof(x), z + lift * (x < HW ? 1 : 0)))); };
      for (let i = 0; i < Nz; i++) for (let j = 0; j < Nb; j++) { const u0 = -1 + 2 * j / Nb, u1 = -1 + 2 * (j + 1) / Nb, a = cell(i, u0), b = cell(i, u1), d = cell(i + 1, u1), e = cell(i + 1, u0); if (Math.abs(a[0] - b[0]) < 1e-3 && Math.abs(d[0] - e[0]) < 1e-3) continue; q(a, b, d, e, YEL, S.PLASTER, [[a[0], a[2]], [b[0], b[2]], [d[0], d[2]], [e[0], e[2]]]); }
      const p = c + BAY / 2, f = (i, u) => { const [x, z] = prof[i], w = BAY / 2 * g(z); return P3(Math.max(W0 - .3, Math.min(E1 + .3, p + u * w)), A(x), z); }; if (p > E1 + BAY / 2) continue;
      for (let i = 0; i < Nz; i++) q(f(i, -1), f(i, 1), f(i + 1, 1), f(i + 1, -1), BLUE, S.PLASTER, [[0, i], [4, i], [4, i + 1], [0, i + 1]]);
      if (p > W0 && p < E1) { const up = i => { const x = prof[Math.min(Nz, i)][0], dz = -(HW * 1.4 - x), l = Math.hypot(dz, prof[Math.min(Nz, i)][1] - SPRING + 6); return [0, (s ? 1 : -1) * .75, -.66]; };
        for (const u of [-1, 1]) { const L = prof.map((_, i) => { const v = f(i, u); return [v[0] + u * .34 * (1 - g(prof[i][1])) * 1, v[1], v[2]]; }); run(L, .34, .62, RIB, S.PLASTER, up); run(L.map(v => [v[0] + u * .42, v[1], v[2] + .1]), .16, .3, RIB2, S.PLASTER, up); }
        /* corbel: three short blue shafts between gilt caps */
        const y = s ? -(IN[1] - .45) : -(IN[0] + .45); for (const d of [-.55, 0, .55]) m.lathe(-p + d, y + (d ? 0 : (s ? .28 : -.28)), 23.3, [[.05, -1.1], [.22, -.6], [.34, -.1], [.36, 0], [.27, .1], [.27, 2.7], [.36, 2.8], [.42, 3.2], [.46, 3.7]], d ? BLUE : BLUE.map(v => v * 1.1), S.FLAT, 8); box(p - 1.05, p + 1.05, s ? IN[1] - 1.05 : IN[0], s ? IN[1] : IN[0] + 1.05, 26.6, 27.1, GOLD, S.GILT, 'tbnsew'); box(p - .95, p + .95, s ? IN[1] - .95 : IN[0], s ? IN[1] : IN[0] + .95, 22.95, 23.25, GOLD, S.GILT, 'tbnsew'); } } }
  run([P3(W0, MID, TOP - .1), P3(E1, MID, TOP - .1)], .3, -.5, RIB, S.PLASTER);
  /* ---- the two end walls, following the ceiling ---- */
  const end = []; for (let i = 0; i <= 24; i++) { const x = 2 * HW * i / 24; end.push([IN[0] + x, vault(x) + .02 + (i % 24 ? 0 : 0)]); } const gable = [[IN[0], FLOOR], ...Array.from({ length: 21 }, (_, i) => { const x = 2 * HW * i / 20; return [IN[0] + x, Math.min(vault(x) + 3, roof(Math.min(x, 2 * HW - x)) - .2)]; }), [IN[1], FLOOR]];
  const back = (a, z, d) => P3(E1 + d, a, z), fr = (a, z, d) => P3(W0 - d, a, z);
  wall(back, gable, [CHANCEL], BLUE, S.PLASTER, 1.3, CREAM); pane(back, CHANCEL, 'chancel', 0, 1.25);
  { const DOOR = arch(22.4, 5.6, 1.2001, 9.2, 13.4, 6); wall((a, z, d) => P3(W0 + .03 - d, a, z), [[IN[0], 1.2], [IN[1], 1.2], [IN[1], GALLERY - .9], [IN[0], GALLERY - .9]], [DOOR], CREAM, S.PLASTER, .6, OAK2); const ft = gable.map(p => p[1] === FLOOR ? [p[0], 1.2] : p); wall(fr, ft, [tight(FRONT), arch(22.4, 7, 1.2001, 9.2, 14.3, 6)], BLUE, S.PLASTER, .8, CREAM); pane(fr, FRONT, 'front', 0, .4); for (let i = 1; i < 5; i++) { const c = 21.9 + (i - 2.5) * 3.02; box(1.62, 1.95, c - .16, c + .16, 17.5, 31, DEEP, S.OAK); } box(1.6, 1.97, 14.3, 29.5, 23.85, 24.1, DEEP, S.OAK); }
  { const rib = (P, z) => run(P.map(p => P3(E1 - .02, p[0], p[1])), .22, .42, RIB2, S.PLASTER, [1, 0, 0]); rib(arch(MID, 19, 26.5, 26.51, 44.5, 10)); for (const c of [-13.6, 13.6]) rib(arch(MID + c, 7.4, 26.5, 26.51, 37, 8)); for (const c of [-17.3, -9.7, 9.7, 17.3]) m.lathe(-E1 + .35, -(MID + c), 24.2, [[.04, -.6], [.25, 0], [.25, 1.6], [.42, 2.2], [.42, 2.5]], GOLD, S.GILT, 8); }
  run(end.map(p => P3(E1 - .1, p[0], p[1] - .2)), .3, .7, RIB, S.PLASTER, [1, 0, 0]); run(end.map(p => P3(W0 + .1, p[0], p[1] - .2)), .3, .7, RIB, S.PLASTER, [-1, 0, 0]);
  /* the tower stands inside the north-east corner */
  box(W0, 13.7, IN[0], 10.7, GALLERY, 46, CREAM, S.PLASTER, 'sw'); box(W0, 13.85, IN[0], 10.85, GALLERY + 3.4, GALLERY + 3.8, OAK2, S.OAK, 'tbsw');
  /* ---- floor, aisle, chancel ---- */
  const fl = (b0, b1, a0, a1, z, col, k) => q(P3(b1, a1, z), P3(b0, a1, z), P3(b0, a0, z), P3(b1, a0, z), col, k, [[b1, a1], [b0, a1], [b0, a0], [b1, a0]]);
  fl(14, FAR, IN[0], IN[1], FLOOR, FLOORC, S.BOARD); fl(14, FAR, MID - 2.3, MID + 2.3, FLOOR + .03, RED, S.CARPET);
  for (let i = 0; i < 3; i++) box(FAR + i * 1.1, E1, i < 2 ? IN[0] : IN[0], IN[1], FLOOR + i * .55, FLOOR + (i + 1) * .55, i === 2 ? FLOORC : OAK2, S.BOARD, 'tnse'); const Z = FLOOR + 1.65; for (let i = 0; i < 3; i++) box(FAR - .02 + i * 1.1, FAR + 1.1 + i * 1.1, MID - 2.6, MID + 2.6, FLOOR + i * .55, FLOOR + (i + 1) * .55 + .03, RED, S.CARPET, 'tnse'); fl(FAR + 2.2, E1 - 5, MID - 2.6, MID + 2.6, Z + .03, RED, S.CARPET);
  const tower = (b, a, w, z0, z1, n = 3) => { box(b - .5, b + 1.2, a - w / 2, a + w / 2, z0, z1, OAK, S.OAK); for (let i = 0; i < n; i++) { const c = a - w / 2 + w * (i + .5) / n, P = arch(c, w / n * .68, z0 + (z1 - z0) * .2, z0 + (z1 - z0) * .66, z0 + (z1 - z0) * .9, 5); for (const t of THREE.ShapeUtils.triangulateShape(V(P), [])) { const [A, B, C] = t.map(j => P3(b - .53, P[j][0], P[j][1])); q(A, B, C, C, OAK2.map(v => v * .8), S.OAK); } run(P.map(p => P3(b - .52, p[0], p[1])), .07, .12, OAK, S.OAK, [1, 0, 0]); } };
  /* altar with its oak screen: middle panel under a cross, two rounded turrets */
  box(E1 - 5.4, E1 - 2.4, MID - 4, MID + 4, Z, Z + 3.4, OAK, S.OAK); box(E1 - 5.6, E1 - 2.2, MID - 4.2, MID + 4.2, Z + 3.4, Z + 3.62, WHITE, S.CLOTH, 'tbnsew'); for (let i = 0; i < 5; i++) { const c = MID + (i - 2) * 1.52, P = arch(c, 1.1, Z + .5, Z + 1.8, Z + 2.9, 5); run(P.map(p => P3(E1 - 5.42, p[0], p[1])), .07, .12, OAK2, S.OAK, [1, 0, 0]); }
  tower(E1 - 1.8, MID, 7, Z + 3.4, Z + 10, 4); box(E1 - 2.5, E1 - 1, MID - 3.8, MID + 3.8, Z + 10, Z + 10.3, OAK, S.OAK, 'tbnsew'); box(E1 - 2.35, E1 - 2.0, MID - .4, MID + .4, Z + 6, Z + 12.3, OAK, S.OAK, 'tnsew'); box(E1 - 2.36, E1 - 2.0, MID - 1.9, MID + 1.9, Z + 10.35, Z + 11.05, OAK, S.OAK, 'tbnsew');
  for (const s of [-1, 1]) { const a = MID + s * 5.6; m.lathe(-(E1 - 1.8), -a, Z, [[1.5, 0], [1.5, .5], [1.4, .7], [1.4, 9.8], [1.55, 10], [1.55, 10.4], [1.2, 10.9], [.6, 11.3], [0, 11.4]], OAK, S.OAK, 8); tower(E1 - 1.0, MID + s * 10.4, 6.6, Z, Z + 6.4, 4); box(E1 - 1.7, E1 - .3, MID + s * 10.4 - 3.5, MID + s * 10.4 + 3.5, Z + 6.4, Z + 6.7, OAK, S.OAK, 'tbnsew'); if (detail) for (let i = 0; i < 7; i++) { const c = MID + s * 10.4 + (i - 3) * 1.05; m.lathe(-(E1 - 1.1), -c, Z + 6.7, [[.1, 0], [.08, .5], [.22, .75], [.02, 1.2]], OAK, S.OAK, 5); } }
  for (const s of [-1, 1]) for (const d of [-.9, 0]) { const a = MID + s * (3.1 + d); m.lathe(-(E1 - 3), -a, Z + 3.6, [[.3, 0], [.1, .15], [.07, .9], [.18, 1.05], [.05, 1.1]], GOLD, S.GILT, 8); m.lathe(-(E1 - 3), -a, Z + 4.7, [[.055, 0], [.055, .9], [.01, .95]], WHITE, S.CLOTH, 6); }
  /* rail before the chancel, pulpit to the north, font to the south */
  for (const s of [-1, 1]) { const a0 = MID + s * 3, a1 = MID + s * 11.4; box(FAR + 2.5, FAR + 2.95, Math.min(a0, a1), Math.max(a0, a1), Z + 2.5, Z + 2.75, OAK, S.OAK, 'tbnsew'); for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10; m.lathe(-(FAR + 2.72), -a, Z, i % 5 ? [[.09, 0], [.13, .4], [.07, .7], [.11, 1.6], [.08, 2.5]] : [[.24, 0], [.24, 2.6], [.3, 2.8], [.1, 3.4], [.02, 3.6]], OAK, S.OAK, 6); } }
  { const b = FAR + .2, a = IN[0] + 6.2, oct = (r, z) => Array.from({ length: 8 }, (_, i) => P3(b + Math.cos((i + .5) * Math.PI / 4) * r, a + Math.sin((i + .5) * Math.PI / 4) * r, z)), ring = (r0, z0, r1, z1, col, k = S.OAK) => { const A = oct(r0, z0), B = oct(r1, z1); for (let i = 0; i < 8; i++) if (!(i === 7 || i === 0) || z0 < FLOOR + 3.4) q(A[i], A[(i + 1) % 8], B[(i + 1) % 8], B[i], col, k); }; ring(.7, FLOOR, .5, FLOOR + 1.4, OAK2); ring(.5, FLOOR + 1.4, 1.9, FLOOR + 3.4, OAK2); ring(1.9, FLOOR + 3.4, 1.9, FLOOR + 6.5, OAK); ring(2.1, FLOOR + 6.5, 2.1, FLOOR + 6.8, OAK2); ring(2.1, FLOOR + 6.8, 1.7, FLOOR + 6.8, OAK); const F = oct(1.8, FLOOR + 3.45); for (let i = 1; i < 7; i++) q(F[0], F[i], F[i + 1], F[i + 1], RED, S.CARPET); for (let i = 0; i < 6; i++) box(b + 1.6 + i * .85, b + 2.5 + i * .85, a - 1.1, a + 1.1, FLOOR, FLOOR + 3.4 - i * .55, OAK2, S.OAK);
    for (let i = 1; i < 7; i++) { const t = (i + 1) * Math.PI / 4, c = [Math.cos(t), Math.sin(t)], P = arch(0, .95, FLOOR + 3.9, FLOOR + 5.2, FLOOR + 6.1, 4); run(P.map(p => P3(b + c[0] * 1.77 - c[1] * p[0], a + c[1] * 1.77 + c[0] * p[0], p[1])), .07, .1, OAK2, S.OAK, [-c[0], -c[1], 0]); } m.lathe(-(FAR + .4), -(IN[1] - 7), FLOOR, [[1.2, 0], [1.2, .4], [.5, .8], [.42, 2.2], [.7, 2.5], [1.25, 3.1], [1.3, 3.6], [1.05, 3.6], [.9, 3.3], [0, 3.2]], STONE, S.STONE, 8); }
  /* ---- pews: oak, with pointed carved ends ---- */
  const shape = [[-1.05, 0], [-1.05, .35], [-.85, .5], [-.85, 1.75], [-1.0, 1.95], [-.8, 2.35], [-.35, 2.45], [-.05, 2.6], [.0, 3.5], [.05, 3.95], [.32, 4.45], [.6, 3.95], [.68, 3.4], [.72, 0]], seat = [MID - 2.6, MID + 2.6, IN[0] + 3, IN[1] - 3];
  const T = THREE.ShapeUtils.triangulateShape(V(shape), []); const pew = (b, a0, a1) => { for (const [a, o] of [[a0, 1], [a1, -1]]) { const th = .22, y0 = a, y1 = a + o * th; for (const y of [y0, y1]) for (const t of T) { const [A, B, C] = t.map(i => P3(b + shape[i][0], y, FLOOR + shape[i][1])); q(A, B, C, C, OAK, S.OAK, t.concat(t[2]).map(i => [shape[i][0] * 1, shape[i][1]])); } for (let i = 1; i < shape.length; i++) q(P3(b + shape[i - 1][0], y0, FLOOR + shape[i - 1][1]), P3(b + shape[i][0], y0, FLOOR + shape[i][1]), P3(b + shape[i][0], y1, FLOOR + shape[i][1]), P3(b + shape[i - 1][0], y1, FLOOR + shape[i - 1][1]), OAK2, S.OAK); if (detail) { const yy = a === seat[0] || a === seat[1] ? y0 : y1, d = yy === y0 ? -o * .05 : o * .05; for (const z of [1.55, 1.7, 1.85]) box(b - .82, b + .7, Math.min(yy, yy + d), Math.max(yy, yy + d), FLOOR + z, FLOOR + z + .07, OAK, S.OAK, 'tbnsew'); run(arch(b + .32, .42, FLOOR + 3.1, FLOOR + 3.45, FLOOR + 3.85, 3).map(p => P3(p[0], yy + d * .5, p[1])), .04, .05, DEEP, S.OAK, [0, o * (yy === y0 ? 1 : -1), 0]); } }
    const l = Math.min(a0, a1) + .2, h = Math.max(a0, a1) - .2; box(b - .8, b + .55, l, h, FLOOR + 1.42, FLOOR + 1.56, OAK, S.OAK, 'tbew'); q(P3(b + .30, l, FLOOR + 1.5), P3(b + .30, h, FLOOR + 1.5), P3(b + .52, h, FLOOR + 3.15), P3(b + .52, l, FLOOR + 3.15), OAK, S.OAK, [[l, 0], [h, 0], [h, 1.7], [l, 1.7]]); q(P3(b + .42, h, FLOOR + .3), P3(b + .42, l, FLOOR + .3), P3(b + .62, l, FLOOR + 3.15), P3(b + .62, h, FLOOR + 3.15), OAK, S.OAK, [[l, 0], [h, 0], [h, 2.9], [l, 2.9]]); box(b + .42, b + .74, l, h, FLOOR + 3.15, FLOOR + 3.28, OAK2, S.OAK, 'tew'); };
  for (let b = 20; b < FAR - 4.5; b += 2.95) { const w = 0; pew(b, seat[0], seat[2] - w); pew(b, seat[1], seat[3] + w); }
  /* ---- gallery and the stair up from the street door ---- */
  box(W0, 16.4, IN[0], IN[1], GALLERY - .9, GALLERY, OAK2, S.BOARD, 'te'.replace('e', '') + 'b'); box(16.2, 16.6, IN[0], IN[1], GALLERY - 1.3, GALLERY + 3.1, OAK, S.OAK, 'tbew'); box(16.05, 16.75, IN[0], IN[1], GALLERY + 3.1, GALLERY + 3.35, OAK2, S.OAK, 'tbew'); for (let i = 0; i < 26; i++) { const c = IN[0] + (i + .5) * 1.507; run(arch(c, 1.05, GALLERY - .4, GALLERY + 1.6, GALLERY + 2.7, detail ? 5 : 2).map(p => P3(16.62, p[0], p[1])), .07, .12, OAK2, S.OAK, [-1, 0, 0]); }
  for (const a of [MID - 11, MID - 4.2, MID + 4.2, MID + 11]) m.lathe(-16.2, -a, FLOOR, [[.55, 0], [.55, .6], [.32, .9], [.3, 7], [.46, 7.6], [.6, 8.2]], OAK2, S.OAK, 8);
  { const d0 = MID - 5.3, d1 = MID + 5.3, at = (a, z, d) => P3(14.4 - d, a, z), un = [[IN[0], FLOOR], [IN[1], FLOOR], [IN[1], GALLERY - .9], [IN[0], GALLERY - .9]], dr = [[d0, FLOOR + .001], [d0, FLOOR + 7.4], [d1, FLOOR + 7.4], [d1, FLOOR + .001]]; wall(at, un, [dr], OAK2, S.OAK, .8, OAK2); wall((a, z, d) => P3(13.6, a, z), un, [dr], CREAM, S.PLASTER); // screen between vestibule and nave
    const st = 12, r0 = 3.6, r1 = 12.9, h = (FLOOR - 1.2) / st; for (let i = 0; i < st; i++) { const b0 = r0 + (r1 - r0) * i / st; box(b0, r1, MID - 5.1, MID + 4.9, 1.2 + i * h, 1.2 + (i + 1) * h, i % 1 ? OAK : OAK2, S.BOARD, 'te'); fl(b0 + .06, b0 + (r1 - r0) / st, MID - 2.3, MID + 2.3, 1.23 + (i + 1) * h, RED, S.CARPET); }
    fl(r1, 14.4, MID - 5.3, MID + 5.3, FLOOR, FLOORC, S.BOARD); fl(W0 - 1, r0, IN[0], IN[1], 1.2, STONE, S.STONE); for (const a of [MID - 5.2, MID + 5.0]) { box(W0, 13.6, a - .15, a + .15, 1.2, GALLERY - .9, CREAM, S.PLASTER, 'ns'); for (let i = 0; i <= 6; i++) { const t = i / 6; m.lathe(-(r0 + (r1 - r0) * t), -(a + (a < MID ? .5 : -.5)), 1.2 + (FLOOR - 1.2) * t, [[.1, 0], [.12, .5], [.07, 1], [.08, 2.6]], OAK, S.OAK, 6); } run([P3(r0 - .3, a + (a < MID ? .5 : -.5), 3.9), P3(r1, a + (a < MID ? .5 : -.5), FLOOR + 2.7)], .14, .16, OAK, S.OAK); } }
  /* ---- hanging lanterns, wall lamps ---- */
  for (const b of LAMPS) { const z = 25.5; m.bar(P3(b, MID, z + 3.4), P3(b, MID, TOP - .6), .035, DEEP, 0, 4); m.lathe(-b, -MID, z, [[.05, -.5], [.3, -.2], [.62, 0]], GOLD, S.GILT, 6); m.lathe(-b, -MID, z, [[.6, 0], [.6, 2.3]], WHITE, S.LAMP, 6); m.lathe(-b, -MID, z + 2.3, [[.72, 0], [.72, .15], [.5, .5], [.2, 1], [.05, 1.2]], GOLD, S.GILT, 6); for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; m.bar([-b + Math.cos(t) * .64, -MID + Math.sin(t) * .64, z - .1], [-b + Math.cos(t) * .64, -MID + Math.sin(t) * .64, z + 2.5], .05, GOLD, S.GILT, 4); } }
  for (let k = 0; k < BAYS - 1; k++) for (const s of [0, 1]) { const b = winAt(k) + BAY / 2 - 2.4, y = s ? -(IN[1] - .4) : -(IN[0] + .4); m.lathe(-b, y, FLOOR + 7, [[.08, -.4], [.3, 0], [.38, .6]], WHITE, S.LAMP, 6); }
  return m;
}
const LAMPS = [27, 46, 65, 84];

const VERT = /* glsl */`attribute vec3 fk;varying vec3 vF,vP,vN,vC;void main(){vF=fk;vP=vec3(position.x,-position.z,position.y);vN=vec3(normal.x,-normal.z,normal.y);vC=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
// x east, y north, z up inside the shader. A window is a hole in a wall: the light that reaches a point is looked up in the glass picture where the ray to the sun leaves the room.
const SUN = /* glsl */`
uniform sampler2D tG;uniform vec3 uSun,uSunC,uSky;uniform float uLamp;uniform vec4 pF,pS0,pS1,pS2,pL,pC;
vec4 rowPic(float k){return k<.5?pS0:k<1.5?pS1:pS2;}
vec3 look(vec4 p,vec2 q,float blur){vec2 uv=vec2(p.x*q.x+p.y,p.z*q.y+p.w);return textureLod(tG,uv,blur).rgb;}
/** colour of the sunlight arriving at p, black in the shade of the walls */
vec3 sunAt(vec3 p){
 if(uSun.z<.02)return vec3(0.);vec3 L=uSun;float ty=L.y>0.?(${(-IN[0] + 1.1).toFixed(2)}-p.y)/L.y:(${(-IN[1] - 1.1).toFixed(2)}-p.y)/min(L.y,-1e-4),tx=L.x>0.?(${(-W0 + .8).toFixed(2)}-p.x)/L.x:(${(-E1 - 1.25).toFixed(2)}-p.x)/min(L.x,-1e-4);
 vec3 c=vec3(0.);float t=min(ty,tx);if(t<0.)return c;vec3 h=p+L*t;float lod=clamp(log2(1.+t*.30),0.,4.6);
 if(ty<tx){float b=-h.x,k=floor((b-${(WIN0 - BAY / 2).toFixed(2)})/${BAY}),o=b-(${WIN0}+k*${BAY});if(k<0.||k>${BAYS - 1}.)return c;
  if(k>${BAYS - 2}.5){if(abs(o)<1.25&&h.z>15.&&h.z<27.)c=look(pL,vec2(o+1.25,h.z),lod);}else if(abs(o)<2.05&&h.z>${SILL}&&h.z<${APEX})c=look(rowPic(mod(k,3.)),vec2(o+2.05,h.z),lod);
  if(L.y<0.){float z2=h.z+13./-L.y*L.z;c*=smoothstep(22.,27.,z2);}                                   // the house next door on the south side
 }else if(L.x>0.){float a=-h.y;if(abs(a-21.9)<7.7&&h.z>17.5&&h.z<43.7)c=look(pF,vec2(a,h.z),lod);float z2=h.z+66./L.x*L.z;c*=smoothstep(34.,42.,z2);}   // houses across LaSalle Street
 else{float a=-h.y;if(abs(a-${MID})<6.&&h.z>27.8&&h.z<38.8)c=look(pC,vec2(a,h.z),lod);}
 return c;}`;
const FRAG = /* glsl */`uniform sampler2D rN;varying vec3 vF,vP,vN,vC;
#include <common>
${SUN}
uniform vec3 cF,cN[3],cL,cC;uniform int uN;
vec3 pane(vec3 p,vec3 n,vec3 w,vec3 wn,float area,vec3 col){vec3 d=w-p;float r2=dot(d,d);d*=inversesqrt(r2);return col*2.6*area*max(0.,dot(n,d)*.8+.2)*max(0.,-dot(d,wn))/(r2+area*.5);}
void main(){
 int k=int(vF.z+.5);vec2 u=vF.xy;vec3 c=vC,n=normalize(gl_FrontFacing?vN:-vN),p=vP;vec3 outc;float spec=0.;
 if(k==5){vec3 g=texture2D(tG,u).rgb;
  float s=0.;if(uSun.z>.02){vec3 w=n;s=max(0.,dot(-w,uSun));}outc=pow(g,vec3(1.25))*(uSky*1.15+uSunC*s*.28);}
 else{
  vec4 a=texture2D(rN,u*.09),b=texture2D(rN,u*.7),wd=texture2D(rN,vec2(u.x*.10,u.y*1.7)),wd2=texture2D(rN,vec2(u.x*.8,u.y*7.));
  if(k==1)c*=.90+.18*a.r+.05*(b.g-.5);
  else if(k==2){c*=.70+.42*wd.g+.22*(wd2.a-.5);spec=.22;}
  else if(k==3){c*=.75+.35*b.a+.25*(texture2D(rN,u*3.1).a-.5);}
  else if(k==4){float j=fract(u.y/.33);float bw=fwidth(u.y/.33);c*=(.72+.4*wd.g)*mix(1.,.6,(1.-smoothstep(0.,.05+bw,min(j,1.-j)))*(1.-smoothstep(.1,.5,bw)));c*=.86+.28*fract(sin(floor(u.y/.33)*12.9)*43758.5);spec=.28;}
  else if(k==6){c*=.8+.4*b.g;spec=.5;}
  else if(k==8)c*=.85+.3*a.g;
  vec3 e=uSky*.24+vec3(.004,.004,.005);
  /* light of the sky through every window, tinted by its glass */
  for(int i=0;i<${BAYS};i+=1){if(i>=uN)break;float x=-(${WIN0}+float(i)*${BAY});vec3 g=i==${BAYS - 1}?cL:cN[i-(i/3)*3];float ar=i==${BAYS - 1}?24.:58.;e+=pane(p,n,vec3(x,${(-IN[0]).toFixed(1)},20.5),vec3(0.,1.,0.),ar,g*uSky);e+=pane(p,n,vec3(x,${(-IN[1]).toFixed(1)},20.5),vec3(0.,-1.,0.),ar,g*uSky);}
  e+=pane(p,n,vec3(-2.,-21.9,31.),vec3(1.,0.,0.),320.,cF*uSky);e+=pane(p,n,vec3(${(-E1).toFixed(1)},-22.5,32.5),vec3(-1.,0.,0.),62.,cC*uSky);
  /* lanterns */
  for(int i=0;i<4;i++){vec3 d=vec3(-27.-19.*float(i),-22.5,26.6)-p;float r2=dot(d,d);e+=vec3(1.,.70,.38)*uLamp*(max(0.,dot(n,d*inversesqrt(r2)))*.8+.2)*110./(r2+20.);}
  /* corners and the places under the pews stay darker */
  float ao=1.;if(p.x<-18.5&&p.x>-86.&&p.z<${(FLOOR + 3.1).toFixed(1)}&&abs(p.y+22.5)>2.7&&abs(p.y+22.5)<16.8)ao=mix(.34,1.,smoothstep(${FLOOR.toFixed(1)},${(FLOOR + 3.2).toFixed(1)},p.z));
  if(p.x>-16.4&&p.z<${GALLERY.toFixed(1)}){float dr=smoothstep(16.,1.,-p.x);ao*=.6;e=e*mix(.9,.45,dr)+uSky*.16*dr*smoothstep(12.,2.,abs(p.y+22.4));}
  e*=ao;
  float nl=dot(n,uSun);vec3 sc=vec3(0.);if(nl>0.&&(p.x<-16.4||p.z>${GALLERY.toFixed(1)})){vec3 q=p;sc=sunAt(q);if(p.z<${(FLOOR + 3.4).toFixed(1)}&&abs(p.y+22.5)>2.7&&abs(p.y+22.5)<16.8&&p.x<-19.&&p.x>-86.)sc*=mix(.45,1.,smoothstep(${(FLOOR + .3).toFixed(1)},${(FLOOR + 2.6).toFixed(1)},p.z));}
  outc=c*e+(c*.75+.16)*pow(sc,vec3(1.15))*uSunC*nl*2.1;
  if(k==7)outc=vec3(1.,.80,.50)*(.30+2.2*uLamp);
  if(spec>0.)outc+=spec*sc*uSunC*nl*.08;
 }
 gl_FragColor=vec4(outc,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
/** mean colour of a piece of the glass picture, linear */
function mean(canvas, n) { const [a, b, d, e] = PIC[n], W = canvas.width, H = canvas.height, c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, a * W, b * H, (d - a) * W, (e - b) * H, 0, 0, 8, 8); const p = g.getImageData(0, 0, 8, 8).data, s = [0, 0, 0]; for (let i = 0; i < 64; i++) for (let j = 0; j < 3; j++) s[j] += (p[i * 4 + j] / 255) ** 2.2 / 64; return s; }
function look(THREE, glass, noise) {
  const v4 = n => new THREE.Vector4(...lay(n)), v3 = n => new THREE.Vector3(...mean(glass.canvas, n));
  const u = { tG: { value: glass.texture }, rN: { value: noise }, uSun: { value: new THREE.Vector3(0, 0, 1) }, uSunC: { value: new THREE.Vector3() }, uSky: { value: new THREE.Vector3() }, uLamp: { value: .25 }, uN: { value: BAYS }, pF: { value: v4('front') }, pS0: { value: v4('side0') }, pS1: { value: v4('side1') }, pS2: { value: v4('side2') }, pL: { value: v4('lancet') }, pC: { value: v4('chancel') }, cF: { value: v3('front') }, cN: { value: [v3('side0'), v3('side1'), v3('side2')] }, cL: { value: v3('lancet') }, cC: { value: v3('chancel') } };
  const room = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, side: THREE.DoubleSide }); room.name = 'church inside';
  /* the lit dust in the air: thin sheets of each window's picture, pushed along the sunbeam */
  const N = 28, P = [], U = [], T = [], I = []; const quad = (a, b, c, d, uv, wall) => { for (let i = 0; i < N; i++) { const o = P.length / 3; for (const [q, w] of [[a, 0], [b, 1], [c, 2], [d, 3]]) { P.push(q[0], q[2], -q[1]); U.push(...uv[w]); T.push((i + .5) / N, wall); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); } };
  for (const s of [0, 1]) for (let k = 0; k < BAYS; k++) { const [pic, x0] = picOf(k), w = small(k) ? 2.5 : WW, z0 = small(k) ? 15 : SILL, z1 = small(k) ? 27 : APEX, a = s ? IN[1] : IN[0]; quad(P3(x0, a, z0), P3(x0 + w, a, z0), P3(x0 + w, a, z1), P3(x0, a, z1), [uvAt(pic, 0, z0), uvAt(pic, w, z0), uvAt(pic, w, z1), uvAt(pic, 0, z1)], s); }
  quad(P3(W0, 14.2, 17.5), P3(W0, 29.6, 17.5), P3(W0, 29.6, 43.7), P3(W0, 14.2, 43.7), [uvAt('front', 14.2, 17.5), uvAt('front', 29.6, 17.5), uvAt('front', 29.6, 43.7), uvAt('front', 14.2, 43.7)], 2); quad(P3(E1, 16.5, 27.9), P3(E1, 28.5, 27.9), P3(E1, 28.5, 38.7), P3(E1, 16.5, 38.7), [uvAt('chancel', 16.5, 27.9), uvAt('chancel', 28.5, 27.9), uvAt('chancel', 28.5, 38.7), uvAt('chancel', 16.5, 38.7)], 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('t', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  const air = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 t;uniform vec3 uSun;varying vec2 vU;varying vec3 vP;varying float vT,vS,vE;void main(){vU=uv;vT=t.x;vec3 wn=t.y<.5?vec3(0.,1.,0.):t.y<1.5?vec3(0.,-1.,0.):t.y<2.5?vec3(1.,0.,0.):vec3(-1.,0.,0.);vS=max(0.,dot(wn,uSun))*step(.02,uSun.z);vec3 L=vec3(uSun.x,uSun.z,-uSun.y);vec3 p=position-L*(t.x*44.);vP=vec3(p.x,-p.z,p.y);vec3 vw=normalize(p-(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz);vE=smoothstep(.12,.55,abs(dot(vec3(vw.x,-vw.z,vw.y),wn)))*smoothstep(3.,16.,-(modelViewMatrix*vec4(p,1.)).z);gl_Position=vS>0.?projectionMatrix*modelViewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);}`,
    fragmentShader: `uniform sampler2D rN;varying vec2 vU;varying vec3 vP;varying float vT,vS,vE;
#include <common>
${SUN}
void main(){if(vP.z<${FLOOR.toFixed(1)}||vP.y>${(-IN[0]).toFixed(1)}||vP.y<${(-IN[1]).toFixed(1)}||vP.x>${(-W0).toFixed(1)}||vP.x<${(-E1).toFixed(1)}||(vP.x>-16.6&&vP.z<${(GALLERY).toFixed(1)}))discard;vec3 g=sunAt(vP+uSun*.2);float d=texture2D(rN,vP.xz*.021+vP.y*.013).r;gl_FragColor=vec4(g*uSunC*(1.-vT)*(.5+d)*.015*vE,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` });
  const beams = new THREE.Mesh(g, air); beams.frustumCulled = false; beams.renderOrder = 5;
  return { room, beams, u };
}

/* ============ LaSalle Street church ========================================================================================= */
// The church at LaSalle and Elm (today LaSalle Street Church) as it stood in 1928. Rules: land/CITY.md. See README.md.
async function mount({ THREE, scene, land, quality = 1, phone = false }) {
  const group = new THREE.Group(), z0 = land.height(HERE.x + 8, HERE.y - 22), co = Math.cos(HERE.turn), si = Math.sin(HERE.turn), stats = { triangles: 0, calls: 0, mb: 8 };
  group.position.set(HERE.x, z0, -HERE.y); group.rotation.y = HERE.turn; group.updateMatrixWorld(true);
  /** world feet to [a south, b west] of the tower corner */
  const local = (x, y) => { const X = x - HERE.x, Y = y - HERE.y; return [-(-X * si + Y * co), -(X * co + Y * si)]; };
  let pic = null, M = null, near = null, far = null, room = null, sun = null, seek = 0; const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), tris = g => g.index.count / 3;
  const shell = d => { pic ??= glass(THREE, phone ? 512 : 1024); M ??= material(THREE); const o = outside(THREE, d), g = new THREE.Group(), a = new THREE.Mesh(o.mesh.geometry(THREE), M), b = new THREE.Mesh(o.glass, shell.g ??= new THREE.MeshStandardMaterial({ map: pic.texture, color: 0x3a3d42, roughness: .22, side: THREE.DoubleSide })); a.castShadow = a.receiveShadow = true; g.add(a, b); g.t = tris(a.geometry) + tris(b.geometry); group.add(g); return g; };
  const nave = () => { const L = look(THREE, pic, M.userData.u.rN.value), m = inside(THREE, quality > 0 && !phone ? 1 : 0), a = new THREE.Mesh(m.geometry(THREE), L.room), g = new THREE.Group(); if (quality === 0 || phone) L.u.uN.value = 6; g.add(a, L.beams); g.t = tris(a.geometry); g.u = L.u; g.beams = L.beams; group.add(g); return g; };
  const lightOf = () => { sun = null; scene?.traverse(o => { if (o.isDirectionalLight && (!sun || o.intensity > sun.intensity)) sun = o; }); };
  return { group, stats, get canvas() { return pic?.canvas; },
    update(dt, cam) {
      cam.getWorldPosition(V); const [a, b] = local(V.x, -V.z), d = Math.hypot(a - 22, b - 50), in_ = a > -8 && a < 53 && b > -14 && b < REAR + 6;
      if (d > 5200) { group.visible = false; stats.triangles = stats.calls = 0; return; } group.visible = true;
      if (!far) { far = shell(0); return; } if (d < 900 && !near && quality > 0 && !phone) near = shell(1);
      if (near) { near.visible = d < 900; far.visible = !near.visible; }
      if (d < 260 && !room) { room = nave(); return; }
      if (room) { room.visible = in_ || (b < 30 && a > -40 && a < 85 && d < 230); if (room.visible) { seek -= dt; if (!sun || seek <= 0) { lightOf(); seek = 2; } const u = room.u;
        if (sun) { sun.getWorldPosition(V); sun.target.getWorldPosition(W); V.sub(W).normalize().applyQuaternion(Q.setFromAxisAngle(W.set(0, 1, 0), -HERE.turn)); u.uSun.value.set(V.x, -V.z, V.y); const I = sun.intensity; u.uSunC.value.set(sun.color.r * I, sun.color.g * I, sun.color.b * I); const day = Math.max(0, Math.min(1, I / 2.2)) * Math.max(0, Math.min(1, V.y * 5 + .25)); u.uSky.value.set(.62, .74, .92).multiplyScalar(.04 + .75 * day); u.uLamp.value = 1 - .72 * day; room.beams.visible = V.y > .02 && in_; } } }
      const s = near?.visible ? near : far; stats.triangles = s.t + (room?.visible ? room.t : 0); stats.calls = 2 + (room?.visible ? 1 + (room.beams.visible ? 1 : 0) : 0);
    },
    /** height of the floor, stairs and pulpit steps; z is the walker's feet */
    top(x, y, z = 1e9) { const [a, b] = local(x, y); if (a < IN[0] || a > IN[1] || b < -7 || b > REAR) return -Infinity; const g = z - z0;
      if (b < 2) return Math.abs(a - 22.4) < 3 ? z0 + (b < -5.4 ? .3 : b < -4.6 ? .75 : 1.2) : -Infinity; if (b < 13) return Math.abs(a - MID) < 5 ? z0 + 1.2 + Math.max(0, Math.ceil((b - 3.6) / .775)) * .5833 : g > GALLERY - 3 ? z0 + GALLERY : -Infinity;
      if (b < 16.4 && g > GALLERY - 3) return z0 + GALLERY; return z0 + FLOOR + (b > 91.2 ? 1.65 : b > 90.1 ? 1.1 : b > 89 ? .55 : 0); },
    /** true where a walker cannot stand: walls, pews, altar */
    solid(x, y) { const [a, b] = local(x, y); if (a < -1 || a > 46 || b < -1 || b > 107) return false; for (const s of SOLID) if (a > s[0] && a < s[1] && b > s[2] && b < s[3]) return true; if (b > 18.6 && b < 86.4) { const d = Math.abs(a - MID); if (d > 2.4 && d < 16.8) return ((b - 18.95) % 2.95) < 1.95 && d > 2.4; } return b > 97.6 && Math.abs(a - MID) < 7.4; },
    dispose() { group.traverse(o => { o.geometry?.dispose(); }); pic?.texture.dispose(); M?.dispose(); room?.children.forEach(o => o.material.dispose()); } };
}

const lasalleChurch = {
__proto__: null,
HERE,
mount
};

/* ============ Churches one can walk into ================================================================================== */
// Holy Name Cathedral, Old St. Patrick's and St. Mary of the Angels: the models of the old game with their interiors, packed by
// work/churches/pack.mjs. models/churches/<id>.glb holds the outside (near and middle), the inside, the glass, where one can walk and how
// daylight fills the room; far.glb holds all three as seen from miles away. In the files: metres, y up, the middle of the front door at 0, the street towards +z.
// Light inside: `light` = daylight already spread through the room, plus the lamps (one small box of light, made again when the hour changes);
// the sun itself comes through the real windows: once per position of the sun the church is drawn from the sun's side (sunMap), which gives every
// ray its colour, and the shadow of every pillar and pew. The same picture gives the outside its shadows under cornices and in the portals.
const churches = (() => {
  const U = 3.28084, PLACES = [
    { id: 'holy-name-cathedral', x: -720, y: 3474, z: 17, turn: -Math.PI / 2, from: 1875, box: [-21, 21, -76, 7], lots: [[-738, 3405], [-738, 3543], [-455, 3543], [-455, 3405]] },
    { id: 'old-st-patricks', x: -5088, y: -2586, z: 8.1, turn: 1.5908, from: 1856, box: [-13, 13, -46, 7] },
    // later: true = the houses on its lot are still there; take the word out once the new house list (free lot) is in the game
    { id: 'st-mary-of-the-angels', later: true, x: -11109, y: 9018, z: 8.4, turn: 1.326, from: 1920, box: [-20, 20, -68, 7], lots: [[-11114, 8948], [-11080, 9083], [-11340, 9148], [-11374, 9013]] }];

  /* ---- shaders ---- */
  const VARY = `varying vec3 cP,cN;varying vec4 cC;varying vec2 cU;flat varying vec4 cM;`;
  const IN_V = `attribute vec4 _c,_m;uniform mat4 uTo;${VARY}`;
  const SET_V = `{vec4 q=uTo*modelMatrix*vec4(position,1.);cP=q.xyz;cN=normalize(mat3(uTo)*mat3(modelMatrix)*normal);cC=_c/255.;cM=_m;cU=uv;}`;
  // what a stone looks like: its picture out of the pile, its colour, how rough it is, and the grain as small bumps
  const STONE = `precision highp sampler2DArray;uniform sampler2DArray uStone;
vec3 stoneAt(vec2 u,float l){return l>250.?vec3(1.):texture(uStone,vec3(u,l)).rgb;}
vec3 grain(vec3 n,vec3 p,vec3 c,float amp){vec3 dx=dFdx(p),dy=dFdy(p);float px=max(length(dx),length(dy));amp*=1.-smoothstep(.01,.05,px);if(amp<.0004)return n;float h=dot(c,vec3(.33));vec2 g=vec2(dFdx(h),dFdy(h))*amp;vec3 r1=cross(dy,n),r2=cross(n,dx);float d=dot(dx,r1);return normalize(abs(d)*n-sign(d)*(g.x*r1+g.y*r2));}`;
  // rays of the sun: x lit or not, colour of the glass they came through
  const SUN = `uniform sampler2D uSunZ,uSunG;uniform mat4 uSunM;uniform vec3 uSun,uSunC;uniform vec3 uSunS;   // size of the picture, metres of depth in it, points a metre

float sunLit(vec3 q){if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.)return 1.;vec2 t=q.xy*uSunS.x-.5,f=fract(t);ivec2 i=ivec2(floor(t));vec4 z=vec4(texelFetch(uSunZ,i,0).r,texelFetch(uSunZ,i+ivec2(1,0),0).r,texelFetch(uSunZ,i+ivec2(0,1),0).r,texelFetch(uSunZ,i+ivec2(1,1),0).r);z=step(vec4(q.z),z);return mix(mix(z.x,z.y,f.x),mix(z.z,z.w,f.x),f.y);}
vec3 sunQ(vec3 p,vec3 n){return (uSunM*vec4(p+n*.05+uSun*.05,1.)).xyz;}
vec3 sunIn(vec3 q){float w=sunLit(q);if(w<=0.)return vec3(0.);vec4 g=textureLod(uSunG,q.xy,0.);float d=max(0.,q.z-g.a)*uSunS.y;return w*textureLod(uSunG,q.xy,clamp(log2(d*.014*uSunS.z+1.),0.,5.)).rgb;}`;

  const FRAG = `precision highp float;precision highp sampler3D;${VARY}
${STONE}
${SUN}
uniform sampler3D uLight;uniform sampler2D uRoom;uniform vec3 uO,uD,uN,uEye,uR0,uR1,uRP,uGain;uniform float uLamp;
#ifdef BACK
uniform float uBack;
#endif
#include <common>
vec3 lightAt(vec3 p,float side){return texture(uLight,vec3((p.x+.5)/uN.x,(p.y+.5)/uN.y,(side*uN.z+p.z+.5)/(uN.z*6.))).rgb;}
void main(){
 vec3 n=normalize(cN),v=uEye-cP;float dist=length(v);v/=dist;bool back=dot(n,v)<0.;vec3 g=normalize(cross(dFdx(cP),dFdy(cP)));if(dot(g,v)<0.)g=-g;
#ifdef BACK
 if(uBack>0.&&(cP.z>-1.||abs(cP.x)>uBack||cP.y>13.||abs(g.z)<.7&&g.x*cP.x>0.||g.y>.4&&cP.y>3.))discard;   // seen from the street: only the walls behind the open doors
#endif
if(dot(n,g)<0.)n=-n;
 vec3 tex=stoneAt(cU,cM.x);
#ifdef BACK
 if(cM.x<250.)tex=mix(textureLod(uStone,vec3(cU,cM.x),7.).rgb,tex,.28);
#endif
 vec3 base=cC.rgb*cC.rgb*tex;float rough=cM.y/255.,metal=cM.z/255.,ao=cC.a;
#ifdef BACK
 if(back){float w=sin(cP.y*.7+cP.z*.31)*sin(cP.z*.53+cP.x)*.5+sin(cP.y*2.3)*sin(cP.z*1.9+cP.x*2.1)*.3;tex=vec3(1.);base=vec3(.70,.565,.405)*(1.+.05*w);rough=.9;metal=0.;ao=1.;}   // the back of an outer wall: painted plaster, unevenly dried
#endif

 vec3 b=cM.x<250.&&rough>.25?grain(n,cP,tex,.012):n;
 vec3 p=clamp((cP+n*.24-uO)/uD,vec3(0.),uN-1.),w=b*b;
 vec3 day=lightAt(p,b.x<0.?1.:0.)*w.x+lightAt(p,b.y<0.?3.:2.)*w.y+lightAt(p,b.z<0.?5.:4.)*w.z;
 ao=mix(ao,ao*ao,.6);vec3 c=(base+.012)*day*(.24+.76*ao)*(1.-metal*.6);
 float nl=dot(b,uSun);vec3 beam=nl>0.&&uSunC.g>0.?sunIn(sunQ(cP,n)):vec3(0.);c+=base*beam*uSunC*max(nl,0.)*(1.-metal*.6);
 // polished floors, varnish and gilding give back the room: the far wall is met where it really stands
 if(rough<.7){vec3 r=reflect(-v,n);vec3 t=max((uR1-cP)/r,(uR0-cP)/r);vec3 h=normalize(cP+r*min(t.x,min(t.y,t.z))-uRP);vec3 m=textureLod(uRoom,vec2(atan(h.z,h.x)*.15915494+.5,asin(clamp(h.y,-1.,1.))*.31830989+.5),rough*6.).rgb;
  float f=(.035+.6*pow(1.-max(dot(n,v),0.),5.))*(1.-rough)*(1.-rough)*2.2;c+=m*m*uGain*ao*mix(vec3(f),base*1.6,metal);vec3 s=normalize(v+uSun);c+=beam*uSunC*pow(max(dot(n,s),0.),mix(400.,30.,rough))*(1.-rough)*.6;}
 c+=base*cM.w/32.*uLamp;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

  /* ---- one church ---- */
  function make({ THREE, renderer, scene, land, sky, quality, phone, loader, shared }, P) {
    const Q = phone ? 0 : quality, group = new THREE.Group(), z0 = P.z ?? land.height(P.x + 6 * Math.sin(P.turn), P.y - 6 * Math.cos(P.turn)); group.name = P.id; group.position.set(P.x, z0, -P.y); group.rotation.y = P.turn; group.scale.setScalar(U); group.updateMatrixWorld(true);
    const to = group.matrixWorld.clone().invert(), V = new THREE.Vector3(), W = new THREE.Vector3(), C = [0, 0, 0], u = { uTo: { value: to }, uStone: { value: null }, uSunZ: { value: null }, uSunG: { value: null }, uSunM: { value: new THREE.Matrix4() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Vector3() }, uSunS: { value: new THREE.Vector3(1, 1, 1) }, uLight: { value: null }, uRoom: { value: null }, uO: { value: new THREE.Vector3() }, uD: { value: new THREE.Vector3(1, 1, 1) }, uN: { value: new THREE.Vector3(13, 9, 25) }, uEye: { value: new THREE.Vector3() }, uR0: { value: new THREE.Vector3() }, uR1: { value: new THREE.Vector3() }, uRP: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3() }, uLamp: { value: 0 }, uFade: { value: 1 }, uGlass: { value: null }, uDay: { value: new THREE.Vector3() }, uNight: { value: 0 }, uBack: { value: 1 } };
    const M = {}, S = { group, id: P.id, z0, near: null, state: 'far', triangles: 0, calls: 0, indoors: false };
    /* stone outside: three's own material, so haze, clouds and the shade of the city are the same as everywhere */
    const fadeOf = { far: { value: 1 }, middle: { value: 0 }, outside: { value: 0 } };
    const skin = kind => { const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, flatShading: kind === 'far' }), f = fadeOf[kind], plain = kind === 'far'; m.name = 'church ' + kind; m.customProgramCacheKey = () => 'church' + plain; m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTo: u.uTo, uStone: u.uStone, uSunZ: u.uSunZ, uSunG: u.uSunG, uSunM: u.uSunM, uSun: u.uSun, uSunC: u.uSunC, uSunS: u.uSunS, uFade: f, uNight: u.uNight });
      s.vertexShader = IN_V + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SET_V);
      s.fragmentShader = `${VARY}\nuniform float uFade,uNight;\n${plain ? '' : STONE + SUN}\n` + s.fragmentShader
        .replace('#include <map_fragment>', `{float d=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));if(uFade>=0.?d>=uFade:d<1.+uFade)discard;}
 bool pane=cM.x>253.5&&cM.x<254.5;vec3 cT=${plain ? 'vec3(1.)' : 'stoneAt(cU,cM.x)'};diffuseColor.rgb=cC.rgb*cC.rgb*cT*(pane?.12:1.);float cAO=cC.a*cC.a*(1.45-.45*cC.a);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=pane?.3:max(.3,cM.y/255.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=cM.z/255.*.35;')
        .replace('#include <normal_fragment_maps>', plain ? '' : `#include <normal_fragment_maps>\nif(cM.x<250.)normal=grain(normal,-vViewPosition,cT,.055);`)
        .replace('#include <lights_fragment_begin>', plain ? '#include <lights_fragment_begin>' : THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n if(uSunS.y>1.5)directLight.color*=sunLit(sunQ(cP,normalize(cN)*(gl_FrontFacing?1.:-1.)));'))
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=cAO;reflectedLight.indirectSpecular*=cAO;')
        .replace('#include <emissivemap_fragment>', 'if(pane)totalEmissiveRadiance+=cC.rgb*cC.rgb*vec3(1.,.78,.5)*uNight*1.3;'); }; return m; };
    /* stained glass: dark from the street, glowing with the sky from within, and the other way round at night. aOut points out of the church */
    const glassMat = () => { const m = new THREE.MeshStandardMaterial({ roughness: .25, metalness: 0, side: THREE.DoubleSide }); m.name = 'church glass'; m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTo: u.uTo, uGlass: u.uGlass, uEye: u.uEye, uDay: u.uDay, uNight: u.uNight, uSun: u.uSun, uSunC: u.uSunC }); s.vertexShader = `attribute vec3 aOut;varying vec3 cO;${IN_V}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ncO=aOut;${SET_V}`);
      s.fragmentShader = `varying vec3 cO;${VARY}\nuniform sampler2D uGlass;uniform vec3 uEye,uDay,uSun,uSunC;uniform float uNight;\n` + s.fragmentShader.replace('#include <map_fragment>', 'vec4 cT=texture2D(uGlass,cU);if(cT.a<.3)discard;vec3 cV=normalize(uEye-cP);float cI=smoothstep(.02,-.02,dot(cV,cO));diffuseColor.rgb=cT.rgb*mix(.16,.05,cI);')
        .replace('#include <emissivemap_fragment>', 'float cS=max(0.,dot(cO,uSun));totalEmissiveRadiance+=cT.rgb*(cI*(uDay*(.75+.25*clamp(cP.y/9.,0.,1.))+uSunC*cS*(.05+.5*pow(max(0.,dot(-cV,uSun)),24.)))+(1.-cI)*vec3(1.,.78,.5)*uNight);'); }; return m; };
    const inside = back => { const m = new THREE.ShaderMaterial({ uniforms: u, defines: back ? { BACK: 1 } : {}, vertexShader: IN_V + `void main(){${SET_V}gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: FRAG, side: THREE.DoubleSide }); m.name = 'church inside'; return m; };

    /* the paved yard: big flagstones from the public walk to the church's feet, a hand's breadth under the first step */
    if (P.lots) { const L = P.lots, g = new THREE.BufferGeometry(), h = z0 + .12, p = [], n = [], put = (...q) => { const o = q.length / 3; for (let i = 0; i < q.length; i += 3) p.push(q[i], q[i + 2], -q[i + 1]); }; put(...L[0], h, ...L[3], h, ...L[2], h, ...L[0], h, ...L[2], h, ...L[1], h); for (let i = 0; i < 6; i++) n.push(0, 1, 0);
      for (let i = 0; i < 4; i++) { const a = L[i], b = L[(i + 1) % 4]; put(...a, h, ...b, h, ...b, h - 3, ...a, h, ...b, h - 3, ...a, h - 3); const l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < 6; k++) n.push(-(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); const m = new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide }); m.name = 'church yard';
      m.onBeforeCompile = s => { s.vertexShader = 'varying vec2 fP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfP=vec2(position.x,-position.z);'); s.fragmentShader = `varying vec2 fP;float yaH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float yaN(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(yaH(i),yaH(i+vec2(1.,0.)),f.x),mix(yaH(i+vec2(0.,1.)),yaH(i+1.),f.x),f.y);}\n` + s.fragmentShader.replace('#include <map_fragment>', `{vec2 q=mat2(${Math.cos(P.turn).toFixed(4)},${Math.sin(P.turn).toFixed(4)},${(-Math.sin(P.turn)).toFixed(4)},${Math.cos(P.turn).toFixed(4)})*fP/vec2(4.6,3.4);q.x+=.37*sin(floor(q.y)*2.4)+floor(q.y)*.5;vec2 id=floor(q),e=(.5-abs(fract(q)-.5))*vec2(4.6,3.4);float px=length(fwidth(fP)),j=min(e.x,e.y),w=max(.035,px*.6);vec3 c=mix(vec3(.150,.153,.150),vec3(.245,.235,.212),yaH(id+.5))*(.8+.25*yaN(fP*.13)+.16*(yaN(fP*3.1)-.5)*smoothstep(.6,.05,px));c*=1.-.5*(1.-smoothstep(w*.4,w,j))*min(1.,.05/w);c*=1.-.25*(1.-smoothstep(.02,.5,j))*smoothstep(1.,.1,px)*yaN(fP*.7);diffuseColor.rgb=c;}`); };
      const yard = new THREE.Mesh(g, m); yard.name = 'church yard'; yard.matrixAutoUpdate = false; yard.matrix.copy(group.matrixWorld).invert(); yard.receiveShadow = true; group.add(yard); }
    const far = shared.far.scene.getObjectByName(P.id); far.material = skin('far'); far.removeFromParent(); group.add(far); far.castShadow = far.receiveShadow = false; const mesh = { far };
    const tri = m => (m.geometry.drawRange.count < 1e9 ? m.geometry.drawRange.count : m.geometry.index.count) / 3;

    /* ---- everything else, fetched when one comes near; one step a frame, so nothing stutters ---- */
    let info = null, floor = null, coming = false, sunRT = null, sunCam = null, sunScene = null, sunWas = new THREE.Vector3(), beams = null, base = null, lamps = null, vol = null, lampWas = -1, dayWas = -1; const rest = () => new Promise(r => setTimeout(r, 0));
    const pixels = (img, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
    async function fetchNear() { const G = await loader.loadAsync(shared.file(P.id + '.glb')), find = n => G.scene.getObjectByName(n), J = G.parser.json, pic = {}; info = J.scenes[0].extras; await rest();
      for (let i = 0; i < J.textures.length; i++) pic[J.images[J.textures[i].source ?? J.textures[i].extensions.EXT_texture_webp.source].name] = await G.parser.getDependency('texture', i);
      const n = Object.keys(pic).filter(k => k.startsWith('layer')).length, s = Q > 0 ? 512 : 256, D = new Uint8Array(s * s * 4 * n); for (let i = 0; i < n; i++) { D.set(pixels(pic['layer' + i].image, s, s), i * s * s * 4); pic['layer' + i].image.close?.(); await rest(); }
      const A = u.uStone.value = new THREE.DataArrayTexture(D, s, s, n); A.colorSpace = THREE.SRGBColorSpace; A.wrapS = A.wrapT = THREE.RepeatWrapping; A.minFilter = THREE.LinearMipmapLinearFilter; A.magFilter = THREE.LinearFilter; A.generateMipmaps = true; A.anisotropy = Q ? 8 : 2; A.needsUpdate = true;
      const g = pic.glass; if (!Q) { const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(g.image, 0, 0, 1024, 1024); g.image = c; } g.colorSpace = THREE.SRGBColorSpace; g.flipY = false; g.anisotropy = 4; g.needsUpdate = true; u.uGlass.value = g; u.uRoom.value = pic.room; pic.room.colorSpace = THREE.SRGBColorSpace; pic.room.wrapS = THREE.RepeatWrapping; pic.room.needsUpdate = true;
      { const L = find('light'), e = L.userData, [a, b, c] = e.size, N = a * b * c; base = new Float32Array(N * 6 * 3); for (let k = 0; k < 6; k++) { const q = L.geometry.attributes['_l' + k]; for (let i = 0; i < N; i++) { const o = (k * N + i) * 3; base[o] = q.getX(i) ** 2 / 65025; base[o + 1] = q.getY(i) ** 2 / 65025; base[o + 2] = q.getZ(i) ** 2 / 65025; } } if (L.geometry.attributes._l0.normalized) for (let i = 0; i < base.length; i++) base[i] *= 65025;
        // the lamps, spread over the same box of light: distance and direction to each of them
        lamps = new Float32Array(N * 6 * 3); const ax = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]; for (const [x, y, z, I, , col = 0xffc58a] of info.lamps) { const lc = new THREE.Color(col); for (let i = 0; i < N; i++) { const dx = x - e.origin[0] - e.step[0] * (i % a), dy = y - e.origin[1] - e.step[1] * (Math.floor(i / a) % b), dz = z - e.origin[2] - e.step[2] * Math.floor(i / a / b), d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1; for (let k = 0; k < 6; k++) { const n = (dx * ax[k][0] + dy * ax[k][1] + dz * ax[k][2]) / d, f = I * (Math.max(0, n) * .85 + .12) / (d2 + 7) / 6; const o = (k * N + i) * 3; lamps[o] += lc.r * f; lamps[o + 1] += lc.g * f; lamps[o + 2] += lc.b * f; } } }
        vol = new THREE.Data3DTexture(new Uint16Array(N * 6 * 4), a, b, c * 6); vol.format = THREE.RGBAFormat; vol.type = THREE.HalfFloatType; vol.minFilter = vol.magFilter = THREE.LinearFilter; u.uLight.value = vol; u.uO.value.fromArray(e.origin); u.uD.value.fromArray(e.step); u.uN.value.fromArray(e.size); u.uRP.value.fromArray(info.room[0]); u.uR0.value.fromArray(info.room[1]); u.uR1.value.fromArray(info.room[2]); } await rest();
      { const w = find('walk'), q = w.geometry.attributes._h; floor = { ...w.userData, h: new Int16Array(q.count * 2) }; for (let i = 0; i < q.count; i++) { floor.h[i * 2] = q.getX(i); floor.h[i * 2 + 1] = q.getY(i); } }
      // which way is out, for every corner of the glass: the window it belongs to says so
      { const m = find('glass'), q = m.geometry.attributes.position, O = new Float32Array(q.count * 3); m.updateMatrix(); for (let i = 0; i < q.count; i++) { V.fromBufferAttribute(q, i).applyMatrix4(m.matrix); let b = null, bd = 1e9; for (const w of info.windows) { const d = Math.hypot(V.x - w.c[0], V.y - w.c[1], V.z - w.c[2]); const e = Math.max(0, Math.abs((V.x - w.c[0]) * w.a[0] + (V.z - w.c[2]) * w.a[2]) - w.w / 2) + Math.max(0, Math.abs(V.y - w.c[1]) - w.h / 2) + Math.abs((V.x - w.c[0]) * w.n[0] + (V.z - w.c[2]) * w.n[2]) + d * .001; if (e < bd) { bd = e; b = w; } } O.set(b.n, i * 3); } m.geometry.setAttribute('aOut', new THREE.BufferAttribute(O, 3)); }
      for (const [k, mat] of [['middle', skin('middle')], ['glass', glassMat()], ['outside', skin('outside')], ['inside', inside()]]) { const m = mesh[k] = find(k); m.material = mat; m.removeFromParent(); m.visible = false; m.castShadow = m.receiveShadow = false; group.add(m); await rest(); }
      mesh.outside.part = mesh.outside.userData.groups[0]; if (!phone) beams = air(); { const o = mesh.outside, g = new THREE.BufferGeometry(); for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]); g.setIndex(o.geometry.index); g.setDrawRange(0, o.part); g.boundingSphere = o.geometry.boundingSphere; const m = mesh.wall = new THREE.Mesh(g, inside(true)); o.updateMatrix(); m.applyMatrix4(o.matrix); m.material.polygonOffset = true; m.material.polygonOffsetFactor = m.material.polygonOffsetUnits = -1; m.renderOrder = 1; m.visible = false; group.add(m); }
      S.near = mesh; }

    /* ---- the church as the sun sees it ---- */
    function sunMap() { const s = Q > 1 ? 2048 : 1024; if (!sunRT) { sunRT = new THREE.WebGLRenderTarget(s, s, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); sunRT.depthTexture = new THREE.DepthTexture(s, s, THREE.UnsignedIntType); sunRT.depthTexture.minFilter = sunRT.depthTexture.magFilter = THREE.NearestFilter; sunCam = new THREE.OrthographicCamera(); sunScene = new THREE.Scene(); sunScene.matrixAutoUpdate = false;
        const block = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), pass = new THREE.ShaderMaterial({ uniforms: { t: u.uGlass, s: u.uSun }, side: THREE.DoubleSide, depthWrite: false, depthTest: false, vertexShader: 'attribute vec3 aOut;uniform vec3 s;varying vec2 v;varying float z;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);z=gl_Position.z*.5+.5;if(dot(aOut,s)<.04)gl_Position=vec4(2.,2.,2.,1.);}', fragmentShader: 'uniform sampler2D t;varying vec2 v;varying float z;void main(){vec4 c=texture2D(t,v);if(c.a<.3)discard;gl_FragColor=vec4(c.rgb,z);}' });
        for (const [k, m] of [['outside', block], ['inside', block], ['glass', pass]]) { const q = new THREE.Mesh(k === 'outside' ? S.full : mesh[k].geometry, m); mesh[k].updateMatrix(); q.matrixAutoUpdate = false; q.matrix.copy(mesh[k].matrix); q.matrixWorldNeedsUpdate = true; q.frustumCulled = false; q.renderOrder = k === 'glass' ? 2 : 1; sunScene.add(q); } S.box = new THREE.Box3(); mesh.outside.geometry.computeBoundingBox(); S.box.copy(mesh.outside.geometry.boundingBox).applyMatrix4(mesh.outside.matrix); }
      const D = u.uSun.value, b = S.box, c = b.getCenter(new THREE.Vector3()), r = 200; sunCam.position.copy(c).addScaledVector(D, r); sunCam.up.set(0, Math.abs(D.y) > .9 ? 0 : 1, Math.abs(D.y) > .9 ? 1 : 0); sunCam.lookAt(c); sunCam.updateMatrixWorld(); const e = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < 8; i++) { V.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(sunCam.matrixWorldInverse); [V.x, V.y, V.z].forEach((q, j) => { e[j] = Math.min(e[j], q); e[j + 3] = Math.max(e[j + 3], q); }); }
      const wide = Math.max(e[3] - e[0], e[4] - e[1]) / 2 + .5, mx = (e[0] + e[3]) / 2, my = (e[1] + e[4]) / 2; Object.assign(sunCam, { left: mx - wide, right: mx + wide, bottom: my - wide, top: my + wide, near: -e[5] - 1, far: -e[2] + 1 }); sunCam.updateProjectionMatrix();
      const was = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(sunRT); renderer.clear(); renderer.render(sunScene, sunCam); renderer.setRenderTarget(was); renderer.setClearColor(col, al); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh;
      u.uSunM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(sunCam.projectionMatrix).multiply(sunCam.matrixWorldInverse); u.uSunZ.value = sunRT.depthTexture; u.uSunG.value = sunRT.texture; u.uSunS.value.set(s, sunCam.far - sunCam.near, s / (2 * wide)); sunWas.copy(D); }

    /* ---- dust in the sunbeams: thin sheets of every window's picture, pushed along the rays ---- */
    function air() { const N = Q > 1 ? 44 : Q ? 28 : 20, P = [], T = [], X = [], O = [], I = []; for (const w of info.windows) { if (!w.uv) continue; const [ux, uy, uw, uh] = w.uv; for (let i = 0; i < N; i++) { const o = P.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(w.c[0] + w.a[0] * a * w.w / 2, w.c[1] + b * w.h / 2, w.c[2] + w.a[2] * a * w.w / 2); T.push((i + .5) / N); X.push(ux + uw * (a + 1) / 2, uy + uh * (1 - b) / 2); O.push(...w.n); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(T, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(X, 2)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(O, 3)); g.setIndex(I);
      const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `attribute vec3 aOut;attribute float t;uniform vec3 uSun,uEye;varying vec2 vU;varying vec3 vP;varying float vT,vE;void main(){vU=uv;vT=t;float f=dot(aOut,uSun);vP=position-uSun*(.3+t*30.);vec3 e=vP-uEye;float l=length(e);vE=smoothstep(.1,.5,abs(dot(e/l,aOut)))*smoothstep(1.,6.,l)*f*step(.08,uSun.y);gl_Position=f>.08?projectionMatrix*modelViewMatrix*vec4(vP,1.):vec4(2.,2.,2.,1.);}`,
        fragmentShader: `precision highp float;varying vec2 vU;varying vec3 vP;varying float vT,vE;uniform sampler2D uGlass;${SUN}
#include <common>
void main(){vec3 q=(uSunM*vec4(vP,1.)).xyz;float w=sunLit(q);if(w<=0.)discard;vec4 g=textureLod(uGlass,vU,1.+vT*3.5);float d=.75+.25*sin(vP.x*1.1+vP.y*1.7)*sin(vP.z*1.3-vP.y*.9);float l=dot(g.rgb,vec3(.33));gl_FragColor=vec4(mix(g.rgb,vec3(l),vT*.5)*uSunC*w*(1.-vT)*(1.-vT)*d*vE*${(3.2 / N).toFixed(4)},1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}` }); const b = new THREE.Mesh(g, m); b.name = 'church air'; b.frustumCulled = false; b.renderOrder = 5; b.visible = false; group.add(b); return b; }

    /* ---- the hour ---- */
    function hour(sun, all) { if (!sun) return; sun.getWorldPosition(V); sun.target.getWorldPosition(W); V.sub(W).normalize(); const D = u.uSun.value.copy(V).applyAxisAngle(W.set(0, 1, 0), -P.turn); const I = sun.intensity, up = Math.max(0, Math.min(1, D.y * 6 + .1)), day = Math.max(0, Math.min(1, I / 2.2)) * up; u.uSunC.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(I * up); if (D.y < .03) u.uSunC.value.set(0, 0, 0);
      S.day = day; u.uDay.value.set(.80, .92, 1.08).multiplyScalar(.02 + 1.6 * day); // at night the eye of the game opens up to ten times wider: lamps and lit glass keep the look they have in the dusk
      const lamp = (1 - .55 * day) * Math.max(.12, Math.min(1, 3.4 / (sky?.env?.exposure || 1))); u.uLamp.value = lamp * 1.6; u.uNight.value = (1 - day) * .9 * lamp; if (!S.near) return;
      if (Math.abs(lamp / lampWas - 1) > .06 || Math.abs(day - dayWas) > .02) { lampWas = lamp; dayWas = day; const H = THREE.DataUtils.toHalfFloat, d = vol.image.data, a = .02 + 7 * day, b = .62 * lamp; let m = 0; for (let i = 0, j = 0; i < base.length; i += 3, j += 4) { for (let k = 0; k < 3; k++) { const q = base[i + k] * a * (k === 2 ? 1.04 : 1) + lamps[i + k] * b; d[j + k] = H(q); m += q; } d[j + 3] = 15360; } vol.needsUpdate = true; u.uGain.value.setScalar(1.1 * a + .25 * b); }
      if (S.full && (all || sunWas.distanceToSquared(D) > 1.2e-5) && D.y > .03) sunMap(); }

    const reach = [Q > 1 ? 900 : Q ? 520 : 230, Q > 1 ? 9000 : Q ? 5200 : 2600];
    S.local = (x, y) => { V.set(x, 0, -y).applyMatrix4(to); return [V.x, V.z]; };
    S.update = (dt, cam, sun) => { cam.getWorldPosition(V); u.uEye.value.copy(V).applyMatrix4(to); const e = u.uEye.value, d = Math.max(0, Math.hypot(e.x, e.z + 26) - 26) * U; if (!P.on) { group.visible = false; S.triangles = S.calls = 0; S.indoors = false; return; } group.visible = true;
      if (!coming && d < reach[1] * 1.15) { coming = true; fetchNear().catch(q => console.warn(P.id, q)); }
      if (mesh.inside && !S.full) S.full = (() => { const g = new THREE.BufferGeometry(), o = mesh.outside.geometry; g.setAttribute('position', o.attributes.position); g.setIndex(o.index); return g; })();
      hour(sun, false);
      if (!S.near) { fadeOf.far.value = 1; S.triangles = tri(far); S.calls = 1; return; }
      // from one model to the next over a stretch of road, pixel by pixel: nothing jumps
      const mix = (a, b) => Math.max(0, Math.min(1, (b - d) / (b - a))), nearK = mix(reach[0] * .72, reach[0]), midK = mix(reach[1] * .8, reach[1]); S.deep = floor && e.z < -1.5 && inBox(e);
      mesh.outside.visible = nearK > 0; fadeOf.outside.value = nearK >= 1 ? 1 : nearK; mesh.middle.visible = nearK < 1 && midK > 0; fadeOf.middle.value = nearK > 0 ? nearK - 1 : midK >= 1 ? 1 : midK; far.visible = midK < 1; fadeOf.far.value = midK > 0 ? midK - 1 : 1; mesh.glass.visible = midK > 0;
      const front = e.z > -2 && Math.abs(e.x) < e.z * 1.2 + 12; mesh.inside.visible = S.deep || d < 330 && front; if (beams) beams.visible = S.deep && u.uSunC.value.y > .01; mesh.wall.visible = mesh.inside.visible; u.uBack.value = S.deep ? 0 : info.walls[0][2] - .35; if (S.deep) mesh.outside.visible = mesh.middle.visible = false;
      S.triangles = S.calls = 0; for (const k in mesh) if (mesh[k].visible) { S.triangles += tri(mesh[k]); S.calls++; } if (beams?.visible) S.calls++;
      // deep inside, looking away from the open doors, nothing of the city can be seen
      cam.getWorldDirection(W).transformDirection(to); const D = info.door; let see = false; for (const x of [-1, 1]) for (const y of [D.bottom, D.top]) { V.set(D.x + x * D.halfWidth, y, D.z).sub(e).normalize(); if (V.dot(W) > .45) see = true; } S.indoors = S.deep && e.z < -7 && !see; };
    const inBox = e => { for (const [x, z, hx, hz, h] of info.walls) if (Math.abs(e.x - x) < hx - .3 && Math.abs(e.z - z) < hz - .3 && e.y < h + 12) return true; return false; };

    /* ---- walking: two heights for every .24 m of floor; 0 = open ground outside, 32767 = wall, pillar, pew ---- */
    const cell = (x, z) => { if (!floor) return -1; const i = Math.round((x - floor.origin[0]) / floor.step), j = Math.round((z - floor.origin[1]) / floor.step); return i < 0 || j < 0 || i >= floor.size[0] || j >= floor.size[1] ? -1 : (j * floor.size[0] + i) * 2; };
    const onLot = (x, y) => { let k = false; const L = P.lots; for (let i = 0, j = 3; i < 4; j = i++) if (L[i][1] > y !== L[j][1] > y && x < (L[j][0] - L[i][0]) * (y - L[i][1]) / (L[j][1] - L[i][1]) + L[i][0]) k = !k; return k; };
    S.covers = (x, y) => { if (!P.on || Math.abs(x - P.x) > 280 || Math.abs(y - P.y) > 280) return false; if (P.lots && onLot(x, y)) return true; const [a, b] = S.local(x, y); return a > P.box[0] && a < P.box[1] && b > P.box[2] && b < P.box[3]; };
    /** height of the floor under an eye at z (or the main floor) */
    S.top = (x, y, z = 1e9) => { if (!P.on || Math.abs(x - P.x) > 300 || Math.abs(y - P.y) > 300) return -Infinity; const [a, b] = S.local(x, y), c = cell(a, b), yard = P.lots && onLot(x, y) && z > z0 + 3.4 ? z0 + .12 : -Infinity; if (c < 0) return yard; let t = -Infinity; for (const k of [0, 1]) { const h = floor.h[c + k], f = z0 + h * .01 * U; if (h <= 5 || h > 32000) continue; if (z > 1e8) return f; if (f < z - 3.4) t = Math.max(t, f); } return t > -1e9 ? t : yard; };
    S.solid = (x, y, z = 1e9) => { if (!P.on || Math.abs(x - P.x) > 300 || Math.abs(y - P.y) > 300) return false; const [a, b] = S.local(x, y), c = cell(a, b); if (c < 0) return false; const h0 = floor.h[c], h1 = floor.h[c + 1]; if (Math.abs(h0) <= 5) { return false; } if (z > 1e8) return h0 > 32000 && h1 > 32000; const foot = (z - 5.5 - z0) / U * 100; for (const h of [h0, h1]) if (h < 32000 && h - foot < 48 && foot - h < 150) return false; return foot < 2600; };
    return S; }

  async function mount(ctx) { const { THREE, scene, land, quality = 1, phone = false, year = 1928 } = ctx, [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), file = f => modelFile('churches/' + f);
    const shared = { file, far: await loader.loadAsync(file('far.glb')) }, group = new THREE.Group(), list = PLACES.map(P => { P.on = !P.later && year >= P.from; const c = make({ ...ctx, quality, phone, loader, shared }, P); group.add(c.group); return c; }), stats = { triangles: 0, calls: 0, mb: 0 }; group.name = 'churches'; for (const k of ['wear', 'pasture']) { const was = land[k]; if (was) land[k] = (x, y, c) => { for (const q of list) if (q.covers(x, y)) return k === 'wear' ? 1 : 0; return was(x, y, c); }; }   // nothing grows up through the floor
    let sun = null, seek = 0, wide = 0; const indoors = () => list.some(c => c.indoors);
    return { group, stats, list, lots: PLACES.filter(P => P.lots && P.on).map((P, i) => ({ outline: P.lots, ground: list[PLACES.indexOf(P)].z0 + .7 })), get indoors() { return indoors(); },
      setYear(y) { for (const P of PLACES) P.on = !P.later && y >= P.from; },
      update(dt, cam) { seek -= dt; if (!sun || seek <= 0) { sun = null; seek = 2; scene.traverse(o => { if (o.isDirectionalLight && (!sun || o.intensity > sun.intensity)) sun = o; }); } stats.triangles = stats.calls = 0; for (const c of list) { c.update(dt, cam, sun); stats.triangles += c.triangles; stats.calls += c.calls; }
        if (indoors()) { if (!wide) wide = cam.far; cam.far = 420; cam.updateProjectionMatrix(); } else if (wide) { cam.far = wide; wide = 0; cam.updateProjectionMatrix(); } },
      top(x, y, z) { let t = -Infinity; for (const c of list) t = Math.max(t, c.top(x, y, z)); return t; }, solid(x, y, z) { return list.some(c => c.solid(x, y, z)); } }; }
  return { __proto__: null, PLACES, mount };
})();

export { churches, lasalleChurch, waterTowerJoined };

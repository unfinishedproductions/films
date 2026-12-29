// Felling: the axe, the cut that opens where the blade lands, and how a tree cracks, falls, snaps its limbs and is caught by its neighbors.
// Sections: Wood | Taking a tree apart | Bodies and joints | The cut | A tree in hand | Chips, leaves and dust | Sounds | The axe | Felling, joined to the game
//
// const felling = await mount({ THREE, scene, land, camera, forest, quality, phone })
//   felling.update(dt)                          every frame
//   felling.aim(origin, direction, reach)       what the axe would hit: null or { x, y, z, normal, kind, tree }
//   felling.strike(origin, direction, { power, who })   the blade lands now: { hit, left, stuck, falling, x, y, z, nx, ny, nz }
//   felling.shake                               { x, y, z, roll } to add to the eye, feet and radians
//   felling.top(x, y, z), solid(x, y, z, r), hits(x, y, z, r)     to stand on fallen trunks, to be stopped by them, to be hit by one that moves
//   felling.near, fell, logs, take, log         for people who cut wood: see "Felling, joined to the game"
// origin, direction, normal and everything drawn are in three.js axes: x east, y up, z south, in feet. top, solid, hits, near and logs use the map: x east, y north, z up.

import * as THREE from 'three';

/* ============ Wood ========================================================================================================== */
// Green wood by kind, from the Forest Products Laboratory's Wood Handbook: weight in lb per cubic foot, stiffness in million psi, strength in
// psi. bark: share of the radius. sap, heart: color of the fresh cut. soft: how deep an axe goes, 1 = oak.
const WOOD = {
  bur_oak: { weight: 62, stiff: .88, strong: 7200, bark: .075, sap: [.62, .47, .29], heart: [.42, .26, .14], soft: 1 },
  white_oak: { weight: 62, stiff: 1.25, strong: 8300, bark: .055, sap: [.64, .50, .32], heart: [.47, .31, .18], soft: 1 },
  black_oak: { weight: 63, stiff: 1.18, strong: 8200, bark: .06, sap: [.62, .45, .30], heart: [.48, .28, .18], soft: 1 },
  cottonwood: { weight: 49, stiff: 1.01, strong: 5300, bark: .085, sap: [.74, .64, .46], heart: [.55, .43, .28], soft: 1.45 },
  elm: { weight: 54, stiff: 1.11, strong: 7200, bark: .06, sap: [.64, .52, .35], heart: [.43, .28, .17], soft: 1.1 },
  ash: { weight: 52, stiff: 1.04, strong: 6000, bark: .05, sap: [.70, .59, .41], heart: [.52, .38, .24], soft: 1.12 },
  hickory: { weight: 64, stiff: 1.57, strong: 11000, bark: .05, sap: [.72, .59, .41], heart: [.47, .30, .19], soft: .88 },
  maple: { weight: 56, stiff: 1.55, strong: 9400, bark: .035, sap: [.74, .62, .45], heart: [.55, .40, .27], soft: 1 },
  basswood: { weight: 42, stiff: 1.04, strong: 5000, bark: .05, sap: [.77, .67, .49], heart: [.64, .50, .33], soft: 1.5 },
  willow: { weight: 50, stiff: .79, strong: 4800, bark: .07, sap: [.72, .60, .44], heart: [.50, .33, .22], soft: 1.45 },
  white_pine: { weight: 36, stiff: .99, strong: 4900, bark: .045, sap: [.78, .65, .42], heart: [.65, .46, .27], soft: 1.5 },
  jack_pine: { weight: 48, stiff: 1.07, strong: 6000, bark: .035, sap: [.76, .62, .39], heart: [.60, .41, .24], soft: 1.35 },
  cedar: { weight: 28, stiff: .64, strong: 4200, bark: .03, sap: [.74, .62, .44], heart: [.56, .37, .24], soft: 1.6 },
  dead: { weight: 40, stiff: 1.0, strong: 5600, bark: .012, sap: [.50, .42, .32], heart: [.40, .29, .20], soft: 1.05 },
};
const GROWN = { young_oak: 'white_oak', young_elm: 'elm', young_maple: 'maple', young_poplar: 'cottonwood', snag: 'dead', log: 'dead' };
/** the wood of a kind of tree, in feet, pounds and seconds */
const woodOf = sp => { const w = WOOD[GROWN[sp] || sp] || WOOD.maple; return w.E ? w : Object.assign(w, { E: w.stiff * 1e6 * 144 * 32.2, S: w.strong * 144 * 32.2 }); };
const G = 32.2, TAU = Math.PI * 2, { hypot, min, max, abs, sin, cos, sqrt, floor, ceil, round, exp, PI, random } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, soft = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const dice = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); n = Math.imul(n ^ n >>> 13, 1274126177); n = Math.imul(n ^ n >>> 15, 2246822519); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
/** smooth noise 0..1 in space */
const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z), s = v => v * v * (3 - 2 * v), u = s(x - i), v = s(y - j), w = s(z - k), d = (a, b, c) => dice(i + a, j + b + (k + c) * 57, 9), m = (a, b, t) => a + (b - a) * t; return m(m(m(d(0, 0, 0), d(1, 0, 0), u), m(d(0, 1, 0), d(1, 1, 0), u), v), m(m(d(0, 0, 1), d(1, 0, 1), u), m(d(0, 1, 1), d(1, 1, 1), u), v), w); };

/* ============ Taking a tree apart =========================================================================================== */
// A tree of js/trees.js knows its nodes, how thick the wood is at each, and which limb each belongs to. For the fall it becomes rigid pieces:
// the trunk in lengths of about nine feet, the big limbs in one or two, every larger branch in one. Smaller wood rides on the piece it grows on.
/** T: a grown tree. most: at most so many pieces. -> { parts, of: the piece of every node } in the tree's own feet; parents come first */
function skeleton(T, most) {
  const { X, Y, Z, P, rad, limbs } = T, N = X.length, main = T.cary ? T.cary.main : mainOf(T), L = limbs ? limbs.list : null, H = T.s.H, id = limbs ? limbs.id : new Int32Array(N);
  let thr = H * .075, chosen; const pieces = l => l.reach > H * .26 ? 2 : 1;
  for (; ; thr *= 1.12) { chosen = L ? L.map((l, k) => k > 0 && l.reach > thr) : []; let n = 0; chosen.forEach((c, k) => { if (c) n += pieces(L[k]); }); if (n <= most - 9) break; }
  const parts = [], of = new Int16Array(N).fill(-1), top = Y.reduce((a, v, i) => id[i] ? a : max(a, v), 1), lengths = clamp(round(top / 9), 3, 9);
  for (let i = 0; i < N; i++) {
    if (of[i] >= 0) continue; const k = id[i], first = i === 0 || L && k && L[k].node === i && chosen[k]; if (!first) { of[i] = of[P[i]]; continue; }
    const n = k ? pieces(L[k]) : lengths, from = P[i]; let part = null, last = from;
    for (let j = i; j >= 0; j = main[j]) {
      const share = min(n - 1, floor((k ? limbs.at[j] : max(0, Y[j]) / top) * n));
      if (!part || share > part.share) { part = { limb: k, share, first: j, from: last, parent: part ? parts.indexOf(part) : from >= 0 ? of[from] : -1, along: !!part, r: rad[last >= 0 ? j : i], last: j }; parts.push(part); }
      of[j] = parts.length - 1; part.last = j; last = j; if (k && main[j] >= 0 && id[main[j]] !== k) break;
    }
  }
  // the wood itself, one stretch per node: where it begins and ends and its volume
  for (const p of parts) { p.wood = []; p.a = p.from >= 0 ? [X[p.from], Y[p.from], Z[p.from]] : [X[0], Y[0], Z[0]]; p.b = [X[p.last], Y[p.last], Z[p.last]]; if (hypot(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]) < .3) p.b = [p.a[0], p.a[1] + .3, p.a[2]]; p.ra = p.from >= 0 ? min(rad[p.from], p.r * 1.2) : rad[0]; p.rb = rad[p.last]; }
  for (let i = 1; i < N; i++) { const q = P[i]; if (q < 0) continue; const r = (rad[i] + min(rad[q], rad[i] * 1.25)) / 2, l = hypot(X[i] - X[q], Y[i] - Y[q], Z[i] - Z[q]); parts[of[i]].wood.push([X[q], Y[q], Z[q], X[i], Y[i], Z[i], PI * r * r * l, main[i] < 0 ? 1 : 0]); }
  return { parts, of };
}
/** the thicker of a node's children carries the limb on */
const mainOf = T => { const { P, rad } = T, m = new Int32Array(P.length).fill(-1); for (let i = 1; i < P.length; i++) { const p = P[i]; if (p >= 0 && (m[p] < 0 || rad[i] > rad[m[p]])) m[p] = i; } return m; };

/* ============ Bodies and joints ============================================================================================= */
// Rigid pieces held together by joints of real wood, moved in small steps (extended position based dynamics: every joint and every touch
// corrects the positions directly, and the speed is what the positions did; what lies too deep in something else is let out slowly, not thrown). A joint bends like a beam of its thickness and tears when the
// moment in it passes the strength of the wood. Most of what looks like snapping, whipping and hanging up comes out of this by itself.
const O = [0, 0, 0], R1 = [0, 0, 0], R2 = [0, 0, 0], I1 = [0, 0, 0], I2 = [0, 0, 0];
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qconj = q => [-q[0], -q[1], -q[2], q[3]];
/** v turned by q */
function rot(q, x, y, z, o) { const a = q[0], b = q[1], c = q[2], w = q[3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + w * tx + b * tz - c * ty; o[1] = y + w * ty + c * tx - a * tz; o[2] = z + w * tz + a * ty - b * tx; return o; }
/** the turn that takes "up" to a direction */
const qUp = (x, y, z) => { const l = hypot(x, y, z) || 1; x /= l; y /= l; z /= l; if (y < -.9999) return [1, 0, 0, 0]; const w = sqrt((1 + y) / 2), k = .5 / w; return [z * k, 0, -x * k, w]; };
const qAxis = (x, y, z, a) => { const s = sin(a / 2); return [x * s, y * s, z * s, cos(a / 2)]; };

/** One rigid piece. rest: { c: middle, a, b: ends, ra, rb, mass, along, across: moments of inertia, leaves: square feet } in feet, where it grew */
function makeBody(rest, still) {
  const q = qUp(rest.b[0] - rest.a[0], rest.b[1] - rest.a[1], rest.b[2] - rest.a[2]), c = rest.c, inv = qconj(q), b = { x: c[0], y: c[1], z: c[2], q: [...q], q0: q, rest, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, X: 0, Y: 0, Z: 0, Q: [...q], ux: 0, uy: 1, uz: 0, im: 0, ip: 0, ia: 0, tree: null, up: 1, a: [0, 0, 0], b: [0, 0, 0], ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, joint: null, hung: false, ground: null, hit: 0, brush: 0, grip: 0 };
  rot(inv, rest.a[0] - c[0], rest.a[1] - c[1], rest.a[2] - c[2], b.a); rot(inv, rest.b[0] - c[0], rest.b[1] - c[1], rest.b[2] - c[2], b.b); free(b, !still); axis(b); return b;
}
/** a body that can move, or one that cannot */
function free(b, on) { b.im = on ? 1 / b.rest.mass : 0; b.ip = on ? 1 / b.rest.across : 0; b.ia = on ? 1 / b.rest.along : 0; }
function axis(b) { rot(b.q, 0, 1, 0, O); b.ux = O[0]; b.uy = O[1]; b.uz = O[2]; }
const spin = (b, x, y, z, o) => { const k = (b.ia - b.ip) * (x * b.ux + y * b.uy + z * b.uz); o[0] = b.ip * x + k * b.ux; o[1] = b.ip * y + k * b.uy; o[2] = b.ip * z + k * b.uz; return o; };
/** how easily a point of the body gives way in a direction */
const give = (b, r, x, y, z) => { if (!b.im) return 0; const cx = r[1] * z - r[2] * y, cy = r[2] * x - r[0] * z, cz = r[0] * y - r[1] * x, d = cx * b.ux + cy * b.uy + cz * b.uz; return b.im + b.ip * (cx * cx + cy * cy + cz * cz) + (b.ia - b.ip) * d * d; };
function turn(b, x, y, z) { const q = b.q, a = q[0], c = q[1], d = q[2], w = q[3]; let n0 = a + .5 * (x * w + y * d - z * c), n1 = c + .5 * (y * w + z * a - x * d), n2 = d + .5 * (z * w + x * c - y * a), n3 = w - .5 * (x * a + y * c + z * d); const l = 1 / sqrt(n0 * n0 + n1 * n1 + n2 * n2 + n3 * n3); q[0] = n0 * l; q[1] = n1 * l; q[2] = n2 * l; q[3] = n3 * l; }
function push(b, r, x, y, z) { if (!b.im) return; b.x += b.im * x; b.y += b.im * y; b.z += b.im * z; spin(b, r[1] * z - r[2] * y, r[2] * x - r[0] * z, r[0] * y - r[1] * x, O); turn(b, O[0], O[1], O[2]); }
/** speed of a point of the body */
const pace = (b, r, o) => { o[0] = b.vx + b.wy * r[2] - b.wz * r[1]; o[1] = b.vy + b.wz * r[0] - b.wx * r[2]; o[2] = b.vz + b.wx * r[1] - b.wy * r[0]; return o; };

/** Joins body b to body a at a point where they grew together. r: thickness there, w: the wood, len: how much wood bends */
function makeJoint(a, b, at, r, w, len, luck = 1) {
  const pa = rot(qconj(a.q0), at[0] - a.rest.c[0], at[1] - a.rest.c[1], at[2] - a.rest.c[2], [0, 0, 0]), pb = rot(qconj(b.q0), at[0] - b.rest.c[0], at[1] - b.rest.c[1], at[2] - b.rest.c[2], [0, 0, 0]), I = PI * r ** 4 / 4;
  return b.joint = { a, b, at, pa, pb, r, rest: qmul(qconj(a.q0), b.q0), bend: len / (w.E * I), most: w.S * I / r * luck, state: 1, over: 0, load: 0, tear: 0, hinge: null };
}

class World {
  constructor(ground, tell) { Object.assign(this, { ground, tell, trees: [], posts: [], pairs: [], touch: [], wind: [0, 0], strain: 0 }); }
  /** seconds in fixed steps; n: how finely a sixtieth of a second is cut */
  run(dt, n) { const awake = this.trees.filter(t => t.awake); if (!awake.length) return; this.near(awake, dt); for (const t of awake) this.lie(t); const h = dt / n; for (let i = 0; i < n; i++) this.step(awake, h, i); for (const t of awake) this.rest(t, dt); }

  /** which pieces could touch within this step: pieces of different trees, and trunks nobody touches */
  near(awake, dt) {
    const P = this.pairs; P.length = 0; const box = b => { const r = max(b.rest.ra, b.rest.rb), g = .7 + (abs(b.vx) + abs(b.vy) + abs(b.vz)) * dt; b.x0 = min(b.ax, b.bx) - r - g; b.x1 = max(b.ax, b.bx) + r + g; b.y0 = min(b.ay, b.by) - r - g; b.y1 = max(b.ay, b.by) + r + g; b.z0 = min(b.az, b.bz) - r - g; b.z1 = max(b.az, b.bz) + r + g; };
    for (const t of this.trees) if (t.awake || !t.boxed) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = -1e9; for (const b of t.bodies) { this.ends(b); box(b); x0 = min(x0, b.x0); x1 = max(x1, b.x1); z0 = min(z0, b.z0); z1 = max(z1, b.z1); y1 = max(y1, b.y1); } t.box = [x0, x1, z0, z1, y1]; t.boxed = true; }
    const meet = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 && a.z0 < b.z1 && b.z0 < a.z1;
    this.trees.forEach((t, i) => { for (let j = i + 1; j < this.trees.length; j++) { const u = this.trees[j]; if (!t.awake && !u.awake) continue; const A = t.box, B = u.box; if (A[0] > B[1] || B[0] > A[1] || A[2] > B[3] || B[2] > A[3]) continue; for (const a of t.bodies) if (a.x0 < B[1] && B[0] < a.x1 && a.z0 < B[3] && B[2] < a.z1) for (const b of u.bodies) if ((a.im || b.im) && meet(a, b)) P.push(a, b); } });
    for (const t of awake) for (const p of this.posts) if (p.x0 < t.box[1] && t.box[0] < p.x1 && p.z0 < t.box[3] && t.box[2] < p.z1) for (const a of t.bodies) if (a.im && meet(a, p)) P.push(p, a);
  }
  ends(b) { rot(b.q, b.a[0], b.a[1], b.a[2], O); b.ax = b.x + O[0]; b.ay = b.y + O[1]; b.az = b.z + O[2]; rot(b.q, b.b[0], b.b[1], b.b[2], O); b.bx = b.x + O[0]; b.by = b.y + O[1]; b.bz = b.z + O[2]; }
  /** the ground under both ends of every piece, once a step: height and slope */
  lie(t) { for (const b of t.bodies) if (b.im) { const g = b.ground ||= [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; const e = (o, x, z) => { if (hypot(x - g[o + 3], z - g[o + 4]) < .4 && g[o + 3]) return; const h = this.ground(x, z); g[o] = h; g[o + 1] = clamp(this.ground(x + 1, z) - h, -2, 2); g[o + 2] = clamp(this.ground(x, z + 1) - h, -2, 2); g[o + 3] = x; g[o + 4] = z; }; e(0, b.ax, b.az); e(5, b.bx, b.bz); } }

  step(awake, h, turnNo) {
    const h2 = h * h, wx = this.wind[0], wz = this.wind[1];
    for (const t of awake) for (const b of t.bodies) if (b.im) {
      if (!b.hung) b.vy -= G * h; const A = b.rest.leaves;      // the crown is a sail: the air holds it back with the square of its speed
      const rx = b.vx - wx * (b.hung ? 0 : .5), rz = b.vz - wz * (b.hung ? 0 : .5), v = hypot(rx, b.vy, rz), d = 1 / (1 + (.0024 * G * .45 * A * v + (b.hung ? 1.2 / b.im : 0)) * b.im * h); b.vx += rx * (d - 1); b.vz += rz * (d - 1); b.vy *= d;
      const w = hypot(b.wx, b.wy, b.wz), l = hypot(b.ax - b.bx, b.ay - b.by, b.az - b.bz), e = 1 / (1 + (.0024 * G * .2 * A * w * l * l * l * .1 * b.ip + .25) * h), cap = w * e > 14 ? 14 / (w * e) : 1; b.wx *= e * cap; b.wy *= e * cap; b.wz *= e * cap;
      if (b.grip > 0 || t.lies) {      // soil, litter and crushed twigs take the swing out of what lies on them
        const calm = 1 + (t.lies || 0) * .45, s = 1 / (1 + (b.grip > 0 ? 1.4 : .15) * calm * h), k = 1 / (1 + (b.grip > 0 ? 5 : 1.6) * calm * h); b.grip -= h; b.vx *= s; b.vz *= s; b.wx *= k; b.wy *= k; b.wz *= k; }
      b.X = b.x; b.Y = b.y; b.Z = b.z; const q = b.q, Q = b.Q; Q[0] = q[0]; Q[1] = q[1]; Q[2] = q[2]; Q[3] = q[3]; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; turn(b, b.wx * h, b.wy * h, b.wz * h); axis(b);
    }
    for (const t of awake) { const J = t.joints, n = J.length; if (turnNo & 1 && !t.lies) for (let i = n - 1; i >= 0; i--) this.hold(J[i], h, h2); else for (let i = 0; i < n; i++) this.hold(J[i], h, h2); }
    for (const t of awake) for (const b of t.bodies) if (b.im) this.land(b, h, h2);
    this.meet(h, h2);
    for (const t of awake) {
      const k = 1 / h; for (const b of t.bodies) if (b.im) { b.vx = (b.x - b.X) * k; b.vy = (b.y - b.Y) * k; b.vz = (b.z - b.Z) * k; const q = b.q, p = b.Q, s = q[3] * p[3] + q[0] * p[0] + q[1] * p[1] + q[2] * p[2] < 0 ? -2 * k : 2 * k; b.wx = s * (-q[3] * p[0] + q[0] * p[3] - q[1] * p[2] + q[2] * p[1]); b.wy = s * (-q[3] * p[1] + q[1] * p[3] - q[2] * p[0] + q[0] * p[2]); b.wz = s * (-q[3] * p[2] + q[2] * p[3] - q[0] * p[1] + q[1] * p[0]); }
      for (const j of t.joints) if (j.state) { const a = j.a, b = j.b, c = min(.5, h * (j.state === 1 ? t.lies ? 16 : 9 : 20)), s = a.ip + b.ip; if (!s) continue; const x = (b.wx - a.wx) * c / s, y = (b.wy - a.wy) * c / s, z = (b.wz - a.wz) * c / s; a.wx += x * a.ip; a.wy += y * a.ip; a.wz += z * a.ip; b.wx -= x * b.ip; b.wy -= y * b.ip; b.wz -= z * b.ip;
        if (t.lies && b.part.along) { const w = (b.wx - a.wx) * b.ux + (b.wy - a.wy) * b.uy + (b.wz - a.wz) * b.uz, p = a.ia + b.ia, u = p ? .5 * w / p : 0; a.wx += u * a.ia * b.ux; a.wy += u * a.ia * b.uy; a.wz += u * a.ia * b.uz; b.wx -= u * b.ia * b.ux; b.wy -= u * b.ia * b.uy; b.wz -= u * b.ia * b.uz; } }      // a trunk on the ground does not twist to and fro in itself
    }
    for (const c of this.touch) this.slow(c); this.touch.length = 0;
  }
  /** one joint: keeps the two ends together and bends them back to how they grew */
  hold(j, h, h2) {
    if (!j.state) return; const a = j.a, b = j.b; if (!a.im && !b.im) return; rot(a.q, j.pa[0], j.pa[1], j.pa[2], R1); rot(b.q, j.pb[0], j.pb[1], j.pb[2], R2);
    let x = b.x + R2[0] - a.x - R1[0], y = b.y + R2[1] - a.y - R1[1], z = b.z + R2[2] - a.z - R1[2], c = hypot(x, y, z);
    if (c > 1e-7) { x /= c; y /= c; z /= c; const l = c / (give(a, R1, x, y, z) + give(b, R2, x, y, z)); push(a, R1, x * l, y * l, z * l); push(b, R2, -x * l, -y * l, -z * l); if (j.state === 2 && c > .25 + j.r) return this.snap(j); }
    // how far b is turned away from where a would have it
    const A = a.q, Q = j.rest, q = b.q, tx = A[3] * Q[0] + A[0] * Q[3] + A[1] * Q[2] - A[2] * Q[1], ty = A[3] * Q[1] - A[0] * Q[2] + A[1] * Q[3] + A[2] * Q[0], tz = A[3] * Q[2] + A[0] * Q[1] - A[1] * Q[0] + A[2] * Q[3], tw = A[3] * Q[3] - A[0] * Q[0] - A[1] * Q[1] - A[2] * Q[2], s = tw * q[3] + tx * q[0] + ty * q[1] + tz * q[2] < 0 ? -2 : 2;
    x = s * (-tw * q[0] + tx * q[3] - ty * q[2] + tz * q[1]); y = s * (-tw * q[1] + ty * q[3] - tz * q[0] + tx * q[2]); z = s * (-tw * q[2] + tz * q[3] - tx * q[1] + ty * q[0]); c = hypot(x, y, z); if (c < 1e-7) return; x /= c; y /= c; z /= c;
    spin(a, x, y, z, I1); spin(b, x, y, z, I2); let w = x * (I1[0] + I2[0]) + y * (I1[1] + I2[1]) + z * (I1[2] + I2[2]), l = c / (w + j.bend / h2);
    if (j.hinge) { const top = j.hinge(j) * h2; if (top <= 0) return this.snap(j); if (l > top) l = top; }
    else { j.load = l / h2; if (j.load > j.most && j.state === 1) { j.over += h; if (j.over > .004 || j.load > j.most * 3) return this.crack(j); } else j.over = max(0, j.over - h * .5); if (j.state === 2 && (c > j.tear || (j.over += h) > j.time)) return this.snap(j); }
    turn(a, -l * I1[0], -l * I1[1], -l * I1[2]); turn(b, l * I2[0], l * I2[1], l * I2[2]);
  }
  /** the fibers on one side let go: it hangs on by the rest, or snaps right off */
  crack(j) { if (j.b.tree.dead || random() < .3) return this.snap(j); j.state = 2; j.bend *= 40; j.most *= .1; j.tear = .7 + random(); j.time = .25 + random() * random() * 5; j.over = 0; this.tell('crack', j); this.loose(j.b.tree); }
  snap(j) { if (!j.state) return; j.state = 0; j.b.joint = null; this.tell('snap', j); this.loose(j.b.tree); }
  /** wood that still stands on its roots needs no gravity: it grew in balance with its own weight */
  loose(t) { for (const b of t.bodies) b.hung = false; for (const b of t.bodies) if (!b.im) b.hung = true; if (t.falling && !t.lying) return; for (const j of t.joints) if (j.state && j.a.hung) j.b.hung = true; }

  /** a piece against the ground, at both ends */
  land(b, h, h2) {
    const g = b.ground; if (!g) return; for (let e = 0; e < 2; e++) {
      const o = e * 5, p = e ? b.b : b.a, r = e ? b.rest.rb : b.rest.ra; rot(b.q, p[0], p[1], p[2], R1); const x = b.x + R1[0], y = b.y + R1[1], z = b.z + R1[2], n = 1 / sqrt(1 + g[o + 1] * g[o + 1] + g[o + 2] * g[o + 2]), deep = (g[o] + g[o + 1] * (x - g[o + 3]) + g[o + 2] * (z - g[o + 4]) + r - y) * n; if (deep <= 0) continue; b.grip = .05; if (!b.part?.limb && b.tree) b.tree.lies ||= .01;
      const nx = -g[o + 1] * n, nz = -g[o + 2] * n; R1[0] -= nx * r; R1[1] -= n * r; R1[2] -= nz * r; pace(b, R1, I1); const v = -(I1[0] * nx + I1[1] * n + I1[2] * nz), l = min(deep, (max(0, v) + 1.2) * h) / give(b, R1, nx, n, nz) * (b.rest.leaves > 4 ? .6 : 1); push(b, R1, nx * l, n * l, nz * l); if (v > b.hit) b.hit = v;
      const tx = I1[0] + nx * v, ty = I1[1] + n * v, tz = I1[2] + nz * v, t = hypot(tx, ty, tz); if (t > 1e-4) { const k = min(t * h / give(b, R1, tx / t, ty / t, tz / t), l * .75) / t; push(b, R1, -tx * k, -ty * k, -tz * k); }
    }
  }
  /** two pieces against each other: nearest points of two rods */
  meet(h, h2) {
    const P = this.pairs; for (let i = 0; i < P.length; i += 2) {
      const a = P[i], b = P[i + 1]; rot(a.q, a.a[0], a.a[1], a.a[2], R1); rot(a.q, a.b[0], a.b[1], a.b[2], R2); const px = a.x + R1[0], py = a.y + R1[1], pz = a.z + R1[2], dx = R2[0] - R1[0], dy = R2[1] - R1[1], dz = R2[2] - R1[2];
      rot(b.q, b.a[0], b.a[1], b.a[2], R1); rot(b.q, b.b[0], b.b[1], b.b[2], R2); const qx = b.x + R1[0], qy = b.y + R1[1], qz = b.z + R1[2], ex = R2[0] - R1[0], ey = R2[1] - R1[1], ez = R2[2] - R1[2], rx = px - qx, ry = py - qy, rz = pz - qz;
      const A = dx * dx + dy * dy + dz * dz, E = ex * ex + ey * ey + ez * ez, F = ex * rx + ey * ry + ez * rz, C = dx * rx + dy * ry + dz * rz, B = dx * ex + dy * ey + dz * ez, D = A * E - B * B; let s = D > 1e-9 ? clamp((B * F - C * E) / D, 0, 1) : .5, t = (B * s + F) / E; if (t < 0) { t = 0; s = clamp(-C / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((B - C) / A, 0, 1); }
      const ra = a.rest.ra + (a.rest.rb - a.rest.ra) * s, rb = b.rest.ra + (b.rest.rb - b.rest.ra) * t; let nx = px + dx * s - qx - ex * t, ny = py + dy * s - qy - ey * t, nz = pz + dz * s - qz - ez * t; const d = hypot(nx, ny, nz) || 1e-6, deep = ra + rb - d; if (deep < -.7) continue;
      const thick = deep > 0; if (!thick && !(a.rest.leaves + b.rest.leaves > 2)) continue; nx /= d; ny /= d; nz /= d; const r1 = [px + dx * s - a.x - nx * ra, py + dy * s - a.y - ny * ra, pz + dz * s - a.z - nz * ra], r2 = [qx + ex * t - b.x + nx * rb, qy + ey * t - b.y + ny * rb, qz + ez * t - b.z + nz * rb];
      if (a.tree && !a.tree.awake) this.wake(a.tree); if (b.tree && !b.tree.awake) this.wake(b.tree);
      pace(a, r1, I1); pace(b, r2, I2); const vx = I1[0] - I2[0], vy = I1[1] - I2[1], vz = I1[2] - I2[2], v = vx * nx + vy * ny + vz * nz; let l = 0;
      if (thick) { l = min(deep, (max(0, -v) + 1.5) * h) / (give(a, r1, nx, ny, nz) + give(b, r2, nx, ny, nz) || 1); push(a, r1, nx * l, ny * l, nz * l); push(b, r2, -nx * l, -ny * l, -nz * l); if (-v > a.hit) a.hit = -v; if (-v > b.hit) b.hit = -v; }
      a.brush = max(a.brush, hypot(vx, vy, vz)); b.brush = max(b.brush, a.brush); this.touch.push([a, b, r1, r2, nx, ny, nz, l, h]);
    }
  }
  /** rubbing: bark on bark, and twigs that comb through each other */
  slow([a, b, r1, r2, nx, ny, nz, l, h]) {
    pace(a, r1, I1); pace(b, r2, I2); let x = I1[0] - I2[0], y = I1[1] - I2[1], z = I1[2] - I2[2]; const v = x * nx + y * ny + z * nz; x -= nx * v; y -= ny * v; z -= nz * v; const t = hypot(x, y, z); if (t < 1e-4) return; x /= t; y /= t; z /= t;
    const w = give(a, r1, x, y, z) + give(b, r2, x, y, z); if (!w) return; const k = min(t / w * .9, l / h * .45 + (a.rest.leaves + b.rest.leaves) * t * .010 * h * 60), f = (c, r, k) => { if (!c.im) return; c.vx += x * k * c.im; c.vy += y * k * c.im; c.vz += z * k * c.im; spin(c, r[1] * z * k - r[2] * y * k, r[2] * x * k - r[0] * z * k, r[0] * y * k - r[1] * x * k, O); c.wx += O[0]; c.wy += O[1]; c.wz += O[2]; }; f(a, r1, -k); f(b, r2, k);
  }
  wake(t) { if (t.awake) return; t.awake = true; t.quiet = 0; t.boxed = false; for (const b of t.bodies) if (b.im) { this.ends(b); b.X = b.x; b.Y = b.y; b.Z = b.z; b.Q = [...b.q]; axis(b); } this.lie(t); this.loose(t); }
  /** a tree that hardly moves any more goes to sleep */
  rest(t, dt) {
    let e = 0, m = 0; for (const b of t.bodies) { this.ends(b); if (b.im) { const w = b.rest.mass; m += w; const r = b.wx * b.ux + b.wy * b.uy + b.wz * b.uz; e += w * (b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) + b.rest.across * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz - r * r) + b.rest.along * r * r; } if (b.hit > 3) this.tell('hit', b); if (b.brush > 4) this.tell('brush', b); b.hit = b.brush = 0; } t.speed = m ? sqrt(e / m) : 0; t.age = (t.age || 0) + dt;
    if (t.lies) t.lies += dt; t.quiet = t.speed < .28 + (t.lies || 0) * .11 + (t.falling ? 0 : t.age * .03) ? t.quiet + dt : 0; if (t.quiet > (t.falling && !t.lying ? 2.5 : .9)) { t.awake = false; for (const b of t.bodies) b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; this.tell('still', t); }
  }
}

/* ============ The cut ======================================================================================================= */
// Where the axe lands, the trunk becomes a block of small cells of real wood, each knowing how deep it lay under the bark. A blow takes out
// what the blade and the grain would take: a slit where the edge goes in, and the chip between that slit and the open cut, split off along
// the grain. The surface is drawn anew from what is left, and what is left decides when the tree goes.
const CORNER = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
/** The surface of a block of cells (surface nets). f > 0 is wood, d is the depth under the bark. -> { position, normal, depth, index } */
function surface(f, d, nx, ny, nz, h, ox, oy, oz) {
  const at = new Int32Array(nx * ny * nz).fill(-1), sx = 1, sy = nx, sz = nx * ny, P = [], N = [], D = [], I = [], off = CORNER.map(([a, b, c]) => a * sx + b * sy + c * sz), v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) {
    let o = j * sy + k * sz, left = (f[o] > 0) + (f[o + sy] > 0) + (f[o + sz] > 0) + (f[o + sy + sz] > 0); for (let i = 0; i < nx - 1; i++, o++) {
      const p = o + 1, right = (f[p] > 0) + (f[p + sy] > 0) + (f[p + sz] > 0) + (f[p + sy + sz] > 0), all = left + right; left = right; if (!all || all === 8) continue; let m = 0; for (let c = 0; c < 8; c++) if ((v[c] = f[o + off[c]]) > 0) m |= 1 << c;
      let x = 0, y = 0, z = 0, n = 0; for (let e = 0; e < 12; e++) { const a = EDGE[e][0], b = EDGE[e][1]; if ((m >> a & 1) !== (m >> b & 1)) { const t = v[a] / (v[a] - v[b]), A = CORNER[a], B = CORNER[b]; x += A[0] + (B[0] - A[0]) * t; y += A[1] + (B[1] - A[1]) * t; z += A[2] + (B[2] - A[2]) * t; n++; } }
      x /= n; y /= n; z /= n; at[o] = P.length / 3; P.push(ox + (i + x) * h, oy + (j + y) * h, oz + (k + z) * h); const X = 1 - x, Y = 1 - y, Z = 1 - z; D.push(((d[o] * X + d[p] * x) * Y + (d[o + sy] * X + d[p + sy] * x) * y) * Z + ((d[o + sz] * X + d[p + sz] * x) * Y + (d[o + sy + sz] * X + d[p + sy + sz] * x) * y) * z);
      const gx = (v[1] + v[3] + v[5] + v[7]) - (v[0] + v[2] + v[4] + v[6]), gy = (v[2] + v[3] + v[6] + v[7]) - (v[0] + v[1] + v[4] + v[5]), gz = (v[4] + v[5] + v[6] + v[7]) - (v[0] + v[1] + v[2] + v[3]), l = -hypot(gx, gy, gz) || 1; N.push(gx / l, gy / l, gz / l);
    }
  }
  const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; flip ? I.push(a, c, b, b, c, e) : I.push(a, b, c, b, e, c); };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0, o = j * sy + k * sz; i < nx; i++, o++) {
    const s = f[o] > 0; if (j && k && i < nx - 1 && s !== f[o + sx] > 0) quad(at[o - sy - sz], at[o - sz], at[o - sy], at[o], !s); if (i && k && j < ny - 1 && s !== f[o + sy] > 0) quad(at[o - sx - sz], at[o - sz], at[o - sx], at[o], s); if (i && j && k < nz - 1 && s !== f[o + sz] > 0) quad(at[o - sx - sy], at[o - sy], at[o - sx], at[o], !s);
  }
  return { position: P, normal: N, depth: D, index: I };
}

/** A piece of trunk turned into cells. shape(y): the outline of the trunk at a height as [x, z, x, z, …] around it. In feet from the tree's foot, before the tree moves */
class Cut {
  constructor(shape, y0, y1, size) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, r = 0; for (const y of [y0, (y0 + y1) / 2, y1]) { const s = shape(y); for (let i = 0; i < s.length; i += 2) { x0 = min(x0, s[i]); x1 = max(x1, s[i]); z0 = min(z0, s[i + 1]); z1 = max(z1, s[i + 1]); } } r = max(x1 - x0, z1 - z0) / 2;
    const h = this.h = clamp(r * 2 / size, .028, .11); this.shape = shape; this.r = r; this.y0 = y0; this.nx = ceil((x1 - x0) / h) + 5; this.nz = ceil((z1 - z0) / h) + 5; this.ny = ceil((y1 - y0) / h) + 1; this.y1 = y0 + (this.ny - 1) * h; this.x0 = x0 - 2 * h; this.z0 = z0 - 2 * h;
    this.d = new Float32Array(this.nx * this.ny * this.nz); this.fill(0, this.ny); this.f = Float32Array.from(this.d); this.blows = 0; this.taken = 0; this.measure(0, this.ny);
  }
  /** depth under the bark of every cell of some layers */
  fill(j0, j1) {
    const { nx, nz, h, d } = this, sz = nx * this.ny, B = 256, far = new Float32Array(B + 1), slant = new Float32Array(B + 1); for (let j = j0; j < j1; j++) {
      const s = this.shape(this.y0 + j * h), n = s.length; let cx = 0, cz = 0; for (let i = 0; i < n; i += 2) { cx += s[i] * 2 / n; cz += s[i + 1] * 2 / n; }
      far.fill(0); for (let i = 0; i < n; i += 2) {      // the outline as a table: how far the bark is in 256 directions, and how slanted it lies there
        const q = (i + 2) % n, ax = s[i] - cx, az = s[i + 1] - cz, ex = s[q] - cx - ax, ez = s[q + 1] - cz - az, l = hypot(ex, ez) || 1, off = abs(ax * ez - az * ex) / l, a = Math.atan2(az, ax); let w = Math.atan2(az + ez, ax + ex) - a; w -= round(w / TAU) * TAU; const lo = min(a, a + w), hi = max(a, a + w);
        for (let e = ceil((lo + PI) / TAU * B); e <= floor((hi + PI) / TAU * B); e++) { const f = e / B * TAU - PI, k = abs(cos(f) * ez - sin(f) * ex) / l, o = (e % B + B) % B; if (k > .02) { far[o] = off / k; slant[o] = k; } }
      }
      for (let e = 0; e < B; e++) if (!far[e]) { far[e] = far[(e + B - 1) % B] || this.r; slant[e] = slant[(e + B - 1) % B] || 1; } far[B] = far[0]; slant[B] = slant[0];
      for (let k = 0; k < nz; k++) for (let i = 0, o = j * nx + k * sz; i < nx; i++, o++) { const x = this.x0 + i * h - cx, z = this.z0 + k * h - cz, a = (Math.atan2(z, x) + PI) / TAU * B, e = a | 0, t = a - e, q = e < B ? e + 1 : B; d[o] = (far[e] + (far[q] - far[e]) * t - sqrt(x * x + z * z)) * (slant[e] + (slant[q] - slant[e]) * t); }
    }
  }
  /** makes room above or below for a blow near the edge of the block */
  reach(y, low = -1e9, high = 1e9) {
    const { h, nx, nz } = this, room = .35 + this.r * .45, below = max(0, floor((this.y0 - max(low, y - room)) / h)), above = max(0, floor((min(high, y + room) - this.y1) / h)); if (!below && !above) return false; const n0 = this.ny, d0 = this.d, f0 = this.f; this.y0 -= below * h; this.ny += below + above; this.y1 = this.y0 + (this.ny - 1) * h; this.d = new Float32Array(nx * this.ny * nz); this.fill(0, this.ny); this.f = Float32Array.from(this.d);
    for (let k = 0; k < nz; k++) for (let j = 0; j < n0; j++) { const a = (j + below) * nx + k * nx * this.ny, b = j * nx + k * nx * n0; this.f.set(f0.subarray(b, b + nx), a); this.d.set(d0.subarray(b, b + nx), a); } this.measure(0, this.ny); return true;
  }
  value(x, y, z) { const { h, nx, ny, nz, f } = this, a = (x - this.x0) / h, b = clamp((y - this.y0) / h, 0, ny - 1.001), c = (z - this.z0) / h; if (a < 0 || c < 0 || a >= nx - 1 || c >= nz - 1) return -h; const i = floor(a), j = floor(b), k = floor(c), u = a - i, v = b - j, w = c - k, o = i + j * nx + k * nx * ny, sy = nx, sz = nx * ny, m = (p, q, t) => p + (q - p) * t; return m(m(m(f[o], f[o + 1], u), m(f[o + sy], f[o + sy + 1], u), v), m(m(f[o + sz], f[o + sz + 1], u), m(f[o + sy + sz], f[o + sy + sz + 1], u), v), w); }
  /** the way out of the wood at a point */
  out(x, y, z) { const e = this.h, a = this.value(x - e, y, z) - this.value(x + e, y, z), b = this.value(x, y - e, z) - this.value(x, y + e, z), c = this.value(x, y, z - e) - this.value(x, y, z + e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l]; }

  /** One blow. p: where the edge meets the wood, i: level way into the trunk, tilt: how far the blade points down (above 0) or up, deep, wide: of
   *  the bite, split: how far a chip runs along the grain, in feet. -> { volume, piece: the shape of the chip, open: how far its other end was open } */
  bite(p, i, tilt, deep, wide, split) {
    const { h, nx, ny, nz, f, d, x0, y0, z0 } = this, sy = nx, sz = nx * ny, tx = -i[2], tz = i[0], slope = -Math.tan(tilt), fine = min(22, .42 / h), way = tilt > 0 ? -1 : 1, seed = this.blows++ * 7.3, W = wide * .6, lo = [max(0, floor((p[0] - W - deep - x0) / h)), 0, max(0, floor((p[2] - W - deep - z0) / h))], hi = [min(nx - 1, ceil((p[0] + W + deep - x0) / h)), ny - 1, min(nz - 1, ceil((p[2] + W + deep - z0) / h))];
    const yLow = p[1] - (way < 0 ? split + deep : .1 + deep), yTop = p[1] + (way > 0 ? split + deep : .1 + deep); lo[1] = clamp(floor((yLow - y0) / h), 0, ny - 1); hi[1] = clamp(ceil((yTop - y0) / h), 0, ny - 1);
    const mx = hi[0] - lo[0] + 1, my = hi[1] - lo[1] + 1, mz = hi[2] - lo[2] + 1, len = new Float32Array(mx * mz); let open = 0, cols = 0;
    // how far the grain can run from the slit before it comes out into the open, for every line of fibers
    for (let c = 0; c < mz; c++) for (let a = 0; a < mx; a++) {
      const x = x0 + (lo[0] + a) * h, z = z0 + (lo[2] + c) * h, s = (x - p[0]) * tx + (z - p[2]) * tz, b = (x - p[0]) * i[0] + (z - p[2]) * i[2]; len[a + c * mx] = .05 + .05 * noise(s * 9 + seed, b * 9, 1); if (abs(s) > W || b > deep + h || b < -.3 - W) continue;
      let j = round((p[1] + slope * b - y0) / h) + way, n = 0, was = f[clamp(lo[0] + a, 0, nx - 1) + clamp(j, 0, ny - 1) * sy + (lo[2] + c) * sz] > 0; const most = split * (.55 + .7 * noise(s * 2.4, b * 2, seed) + .07 * noise(s * min(9, .4 / h), b * 3, seed)) / h; if (was) cols++;
      for (; n < most && j >= 0 && j < ny; n++, j += way) if (f[lo[0] + a + j * sy + (lo[2] + c) * sz] <= 0) break; if (n < most && j >= 0 && j < ny) { len[a + c * mx] = n * h + .12; if (was) open++; } else if (d[lo[0] + a + clamp(j, 0, ny - 1) * sy + (lo[2] + c) * sz] < this.r * .08 + .03) len[a + c * mx] = split * (.22 + .5 * noise(s * 2.6 + seed, 3, 2) + .06 * noise(s * min(10, .4 / h) + seed, 5, 2));      // bark flakes off by itself
    }
    for (let k = 0; k < 3; k++) { const l = Float32Array.from(len); for (let c = 1; c < mz - 1; c++) for (let a = 1; a < mx - 1; a++) { const o = a + c * mx; len[o] = (l[o] * 2 + l[o - 1] + l[o + 1] + l[o - mx] + l[o + mx]) / 6; } }      // fibers hold on to their neighbors, so a chip ends in a ragged edge, not in a comb
    const old = new Float32Array(mx * my * mz), dep = new Float32Array(mx * my * mz), chip = new Float32Array(mx * my * mz); let volume = 0;
    for (let c = 0; c < mz; c++) for (let b_ = 0; b_ < my; b_++) for (let a = 0; a < mx; a++) {
      const o = lo[0] + a + (lo[1] + b_) * sy + (lo[2] + c) * sz, e = a + b_ * mx + c * mx * my, was = f[o]; old[e] = was; dep[e] = d[o]; chip[e] = -h; if (was <= -2 * h) continue; const x = x0 + (lo[0] + a) * h, y = y0 + (lo[1] + b_) * h, z = z0 + (lo[2] + c) * h, s = (x - p[0]) * tx + (z - p[2]) * tz, b = (x - p[0]) * i[0] + (z - p[2]) * i[2], up = (y - p[1] - slope * b) * way;
      const bend = 1 - .4 * (s / (wide / 2)) ** 2, fib = (noise(s * fine + seed, y * 2.6, b * 5) - .5) * .05, D = deep * bend * (1 - .25 * clamp(up / split, 0, 1)) + fib, thick = .02 + .045 * clamp(1 - b / max(D, .01), 0, 1), l = len[a + c * mx], side = wide / 2 * (1 - .22 * clamp(up / split, 0, 1)) + fib;
      const away = max(b - D, abs(s) - side, -up - thick, up - max(thick, l)); if (away >= was) continue; const now = min(was, away); f[o] = now; if (was > 0) { chip[e] = min(was, -away) + h * .4; volume += clamp(was / h, 0, 1) * h ** 3 * (now <= 0 ? 1 : 0); }
    }
    this.taken += volume; this.measure(lo[1], hi[1] + 1); return { volume, open: cols ? open / cols : 0, piece: volume > 1e-5 ? surface(chip, dep, mx, my, mz, h, x0 + lo[0] * h, y0 + lo[1] * h, z0 + lo[2] * h) : null };
  }
  /** wood that hangs on nothing any more: takes it out and gives its middle back */
  crumbs() {
    const { nx, ny, nz, f, h } = this, n = nx * ny * nz, sy = nx, sz = nx * ny, seen = new Uint8Array(n), st = new Int32Array(n); let c = 0; for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) for (let j = 0; j < ny; j += ny - 1) { const o = i + j * sy + k * sz; if (f[o] > 0) { seen[o] = 1; st[c++] = o; } }
    const go = o => { if (o >= 0 && o < n && !seen[o] && f[o] > 0) { seen[o] = 1; st[c++] = o; } }; while (c) { const o = st[--c]; go(o - 1); go(o + 1); go(o - sy); go(o + sy); go(o - sz); go(o + sz); }      // the outermost cells are always air, so no step leaves the block sideways
    let m = 0, x = 0, y = 0, z = 0; for (let o = 0; o < n; o++) if (f[o] > 0 && !seen[o]) { f[o] = -h; m++; x += o % nx; y += floor(o / sy) % ny; z += floor(o / sz); } return m > 3 ? { volume: m * h ** 3, x: this.x0 + x / m * h, y: this.y0 + y / m * h, z: this.z0 + z / m * h } : null;
  }
  /** what is left in each layer: area, middle, and how well it stands against bending in 16 directions */
  measure(j0, j1) {
    const { nx, ny, nz, h, f } = this, L = this.layers ||= []; L.length = ny; for (let j = j0; j < j1; j++) {
      let A = 0, X = 0, Z = 0, xx = 0, zz = 0, xz = 0; const far = new Float32Array(16).fill(-1e9), a = h * h; for (let k = 0; k < nz; k++) for (let i = 0, o = j * nx + k * nx * ny; i < nx; i++, o++) if (f[o] > 0) { const x = this.x0 + i * h, z = this.z0 + k * h, w = f[o] < h ? .5 + .5 * f[o] / h : 1; A += w; X += x * w; Z += z * w; xx += x * x * w; zz += z * z * w; xz += x * z * w; if ((i + k) & 1 || f[o] < h * 1.5) for (let e = 0; e < 16; e++) { const q = x * DIR[e][0] + z * DIR[e][1]; if (q > far[e]) far[e] = q; } }
      if (!A) { L[j] = { area: 0 }; continue; } X /= A; Z /= A; L[j] = { area: A * a, x: X, z: Z, xx: (xx / A - X * X) * A * a, zz: (zz / A - Z * Z) * A * a, xz: (xz / A - X * Z) * A * a, far };
    }
  }
  /** The weakest layer for a load: weight and where it pulls (x, z), and a sideways push at a height. -> { y, stress in lb/(ft s²), x, z, dir, moment } */
  weakest(weight, cx, cz, px, pz, py) {
    let best = null; for (let j = 1; j < this.ny - 1; j++) { const l = this.layers[j]; if (!l.area) return { y: this.y0 + j * this.h, stress: Infinity, x: cx, z: cz, dir: [1, 0], moment: 0, layer: j, gone: true }; const y = this.y0 + j * this.h, mx = weight * (cx - l.x) + px * (py - y), mz = weight * (cz - l.z) + pz * (py - y), M = hypot(mx, mz) || 1, ux = mx / M, uz = mz / M, I = l.xx * ux * ux + l.zz * uz * uz + 2 * l.xz * ux * uz, e = round(Math.atan2(uz, ux) / TAU * 16 + 16) % 16, c = max(l.far[e] - l.x * DIR[e][0] - l.z * DIR[e][1], l.far[(e + 8) % 16] + l.x * DIR[e][0] + l.z * DIR[e][1], this.h), stress = M * c / max(I, 1e-7) + weight / l.area; if (!best || stress > best.stress) best = { y, stress, x: l.x, z: l.z, dir: [ux, uz], moment: M, layer: j, I, c, area: l.area }; }
    return best;
  }
  /** both sides of the break: the lower and the upper part, with fibers torn out of one and standing on the other */
  part(y, dir) {
    const { nx, ny, nz, h, f, d } = this, lo = Float32Array.from(f), hi = Float32Array.from(f); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const x = this.x0 + i * h, z = this.z0 + k * h, along = (x * dir[0] + z * dir[1]) / this.r, n = noise(x * 13, z * 13, 4), tear = y + (n - .42) * .28 * (1 + 2.2 * max(0, -along) * noise(x * 4, z * 4, 8)) + .25 * (n > .72 ? n - .72 : 0) * 5; for (let j = 0, o = i + k * nx * ny; j < ny; j++, o += nx) { const q = tear - (this.y0 + j * h); lo[o] = min(lo[o], q); hi[o] = min(hi[o], -q - .02); } }
    return [lo, hi].map(g => surface(g, d, nx, ny, nz, h, this.x0, this.y0, this.z0));
  }
  shell() { return surface(this.f, this.d, this.nx, this.ny, this.nz, this.h, this.x0, this.y0, this.z0); }
}
const DIR = Array.from({ length: 16 }, (_, e) => [cos(e / 16 * TAU), sin(e / 16 * TAU)]);

/* ============ A tree in hand ================================================================================================ */
// The first blow takes a tree out of the forest: from then on it is drawn by itself, with the same wood, leaves and light, and every point of it
// follows the rigid piece it grew on. Between two pieces of one limb the points follow both, so the limb bends; where a joint tears, they part.
const GAPS = 6;       // most stretches of one trunk where cut wood stands in for the drawn one
const SPLIT = 96;      // most pieces of one tree, pieces cut off later included
const MOVE = `attribute vec4 aB;uniform highp sampler2D bodies;uniform vec4 calm;
vec3 turned(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 rides(vec3 r,int b,float point){vec4 c=texelFetch(bodies,ivec2(b,0),0),q=texelFetch(bodies,ivec2(b,1),0),o=texelFetch(bodies,ivec2(b,2),0);return turned(r-o.xyz*point,q)+c.xyz*point;}
vec3 skin(vec3 r,float point){float k=aB.z*texelFetch(bodies,ivec2(int(aB.w+.5),0),0).w;vec3 a=rides(r,int(aB.x+.5),point);return k>0.?mix(a,rides(r,int(aB.y+.5),point),k):a;}
vec3 swayed(vec3 p,float tip,inout vec3 n){vec3 m=n,q=sway(p,tip,m);n=mix(n,m,calm.x);q=mix(p,q,calm.x);if(tip>0.){vec4 v=texelFetch(bodies,ivec2(int(aB.x+.5),3),0),t=texelFetch(bodies,ivec2(int(aB.x+.5),1),0);t.xyz*=-1.;vec3 b=turned(v.xyz,t);b=vec3(b.x*iQ.x-b.z*iQ.y,b.y,b.x*iQ.y+b.z*iQ.x);float s=length(b);float a=wi.z*40.;q-=(b*min(.045,.75/max(s,1.))-vec3(sin(T*17.+a),sin(T*21.+a*1.7),cos(T*19.+a))*min(.25,s*.012))*tip/iP.w;}return q;}
`;
// the inside of a tree. p: feet from the pith, y along the grain; deep: how far under the bark; R: thickness of the trunk; age: 0 fresh, 1 grey
const GRAIN = `uniform vec3 sap,heart;uniform float age;
vec3 grain(vec3 p,vec3 n,float deep,float R){float g=vns(p.xz*7.+3.),e=clamp(abs(n.y),0.,1.),ring=.5+.5*sin((deep+g*.05)*mix(150.,95.,g)),fib=vns(vec2(atan(p.z,p.x)*R*46.,p.y*2.3+g*4.))*.6+vns(vec2(atan(p.z,p.x)*R*120.,p.y*6.))*.4;
vec3 c=mix(sap,heart,smoothstep(R*.24,R*.36,deep+(g-.5)*.05*R));c*=mix(.70+.46*fib,.80+.24*ring,smoothstep(.45,.85,e));c*=.86+.22*vns(p.xz*19.+p.y*5.);c=mix(c,vec3(.34,.21,.11),(1.-smoothstep(0.,.02,deep-R*.045))*.75);return mix(c*c*1.25,vec3(.17,.155,.135)*(.6+.6*fib),age);}
`;

/** Everything a chopped or falling tree is made of */
class Tree {
  constructor(site, q) {
    const { forest: F, world } = site, k = q.k, s = q.s, w = q.w ?? 1, c = cos(q.a) * w, n = sin(q.a) * w; Object.assign(this, { site, q, k, s, sp: (q.k0 || k).sp, wood: woodOf(q.dead ? 'dead' : (q.k0 || k).sp), dead: !!(q.dead || k.s.dead), T: k.tree, foot: [q.x, q.z, -q.y], c, n, cuts: [], bodies: [], joints: [], awake: false, falling: false, lying: false, hue: q.h2, calm: 1, id: site.next++ });
    this.turn = (x, y, z) => [(x * c + z * n) * s + q.x, y * s + q.z, (-x * n + z * c) * s - q.y]; const { parts, of } = k.skeleton ||= skeleton(k.tree, site.most); this.of = of; this.scale = [s * w, s, s * w];
    // rest shapes of all pieces, where the tree stands. thick: the slim young trees carry less wood
    const thick = s * s * s * w * w; this.parts = parts.map((p, i) => ({ i, src: p, limb: p.limb, along: p.along, wood: p.wood.map(e => [...this.turn(e[0], e[1], e[2]), ...this.turn(e[3], e[4], e[5]), e[6] * thick, e[7]]), a: this.turn(...p.a), b: this.turn(...p.b), ra: p.ra * s * w, rb: p.rb * s * w, r: p.r * s * w }));
    const tips = this.tips = this.parts.reduce((a, p) => a + p.wood.reduce((x, e) => x + e[7], 0), 0) || 1, R = k.R * s; this.area = this.dead ? 0 : (q.k.s.con ? .8 : 1.5) * PI * R * R; this.height = k.H * s; this.leaf = this.area / tips;
    for (const p of this.parts) { const b = makeBody(this.weigh(p), true); b.tree = this; b.part = p; world.ends(b); this.bodies.push(b); } parts.forEach((p, i) => { if (p.parent >= 0) this.join(this.bodies[p.parent], this.bodies[i]); });
    this.draw(); world.trees.push(this);
  }
  /** weight, middle and moments of inertia of a piece from the wood in it */
  weigh(p) {
    const rho = this.wood.weight, leaf = this.leaf; let m = 0, x = 0, y = 0, z = 0, A = 0; const mass = e => e[6] * rho + e[7] * leaf * .16; for (const e of p.wood) { const w = mass(e); m += w; x += (e[0] + e[3]) / 2 * w; y += (e[1] + e[4]) / 2 * w; z += (e[2] + e[5]) / 2 * w; A += e[7] * leaf; } if (m < .05) { m = .05; x = (p.a[0] + p.b[0]) / 2 * m; y = (p.a[1] + p.b[1]) / 2 * m; z = (p.a[2] + p.b[2]) / 2 * m; } x /= m; y /= m; z /= m;
    let ux = p.b[0] - p.a[0], uy = p.b[1] - p.a[1], uz = p.b[2] - p.a[2]; const l = hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; let along = 0, across = 0; for (const e of p.wood) { const w = mass(e), dx = (e[0] + e[3]) / 2 - x, dy = (e[1] + e[4]) / 2 - y, dz = (e[2] + e[5]) / 2 - z, t = dx * ux + dy * uy + dz * uz, q = max(0, dx * dx + dy * dy + dz * dz - t * t), own = ((e[3] - e[0]) ** 2 + (e[4] - e[1]) ** 2 + (e[5] - e[2]) ** 2) / 12; along += w * q; across += w * (t * t + q / 2 + own); }
    across = max(across, m * l * l * .05, m * .02); along = max(along, across * .12, m * p.ra * p.ra * .5); return { c: [x, y, z], a: p.a, b: p.b, ra: max(p.ra, .03), rb: max(p.rb, .02), mass: m, along, across, leaves: A };
  }
  join(a, b) { const la = hypot(a.rest.b[0] - a.rest.a[0], a.rest.b[1] - a.rest.a[1], a.rest.b[2] - a.rest.a[2]), lb = hypot(b.rest.b[0] - b.rest.a[0], b.rest.b[1] - b.rest.a[1], b.rest.b[2] - b.rest.a[2]), j = makeJoint(a, b, b.part.a, max(b.part.r, .02), this.wood, b.part.along ? (la + lb) / 2 : lb * .6, .85 + .5 * random()); this.joints.push(j); return j; }

  /* ---- drawing */
  draw() {
    const { site, k, q } = this, F = site.forest, g0 = k.lod[0].g, own = k.own, P = this.parts.length; this.table = new Float32Array(SPLIT * 16); this.tex = new THREE.DataTexture(this.table, SPLIT, 4, THREE.RGBAFormat, THREE.FloatType); this.u = { bodies: { value: this.tex }, calm: { value: new THREE.Vector4(1, 0, 0, 0) }, gap: { value: Array.from({ length: GAPS }, () => new THREE.Vector2(1, 0)) }, sap: { value: new THREE.Vector3(...this.wood.sap) }, heart: { value: new THREE.Vector3(...this.wood.heart) }, age: { value: this.dead ? .55 : 0 }, foot: { value: new THREE.Vector3(...this.foot) } };
    const move = v => v.replace(/void main\(\)\{/, () => MOVE + 'varying float vK;void main(){vK=wi.x;').replace('going(rotY(nn))', 'skin(rotY(nn),0.)').replace('going(rotY(p*iP.w))', 'skin(rotY(p*iP.w),1.)').replace('=sway(position', '=swayed(position'), M = this.mats = k.dress(move, this.u, f => f.replace(/void main\(\)\{/, () => `uniform vec2 gap[${GAPS}];varying float vK;void main(){if(vK<.002)for(int i=0;i<${GAPS};i++)if(yy>gap[i].x&&yy<gap[i].y)discard;`));
    const P1 = new THREE.InstancedBufferAttribute(new Float32Array([q.x, q.z, -q.y, q.s]), 4), Q1 = new THREE.InstancedBufferAttribute(new Float32Array([this.c, this.n, q.h, q.h2]), 4); this.group = new THREE.Group(); this.meshes = {};
    const add = (g, node, mat, name, shade) => {
      const G2 = new THREE.InstancedBufferGeometry(); for (const n of ['position', 'na', 'uv', 'wi']) G2.setAttribute(n, g.attributes[n]); G2.setIndex(new THREE.BufferAttribute(g.index.array.slice(), 1)); G2.setAttribute('iP', P1); G2.setAttribute('iQ', Q1); const n = g.attributes.position.count, B = new Float32Array(n * 4); this.bone(g.attributes.position.array, node, B, n); G2.setAttribute('aB', new THREE.BufferAttribute(B, 4)); G2.instanceCount = 1;
      const m = new THREE.Mesh(G2, mat); m.frustumCulled = false; m.renderOrder = name === 'leaf' ? 2 : 1; if (shade) { m.castShadow = true; m.customDepthMaterial = shade; } this.group.add(m); this.meshes[name] = m;
    };
    add(g0[0], own.wood, M.wood, 'wood', M.shadeWood); if (g0[1]) add(g0[1], own.leaf, M.leaf, 'leaf', M.shadeLeaf); this.spans(); this.upload(); F.group.add(this.group);
  }
  /** which pieces every point follows: its own, and near a joint the next one along the same limb too */
  bone(pos, node, B, n) {
    const { parts, of, T } = this, src = parts.map(p => p.src), kids = src.map((p, i) => src.findIndex(c => c.parent === i && c.along)), near = new Map(); for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let v = node ? node[i] : -1; if (v < 0) { const key = round(x * 2) + ',' + round(y * 2) + ',' + round(z * 2); v = near.get(key); if (v === undefined) { let d = 1e9; for (let j = 0; j < T.X.length; j++) { const e = (T.X[j] - x) ** 2 + (T.Y[j] - y) ** 2 + (T.Z[j] - z) ** 2; if (e < d) { d = e; v = j; } } near.set(key, v); } }
      const p = of[v], P = src[p], len = hypot(P.b[0] - P.a[0], P.b[1] - P.a[1], P.b[2] - P.a[2]), t = clamp(((x - P.a[0]) * (P.b[0] - P.a[0]) + (y - P.a[1]) * (P.b[1] - P.a[1]) + (z - P.a[2]) * (P.b[2] - P.a[2])) / (len * len || 1), 0, 1), far = .45; let o = p, w = 0, j = p; if (P.along && t < far) { o = P.parent; w = .5 * (1 - t / far); } else if (kids[p] >= 0 && t > 1 - far) { o = j = kids[p]; w = .5 * (1 - (1 - t) / far); } B[i * 4] = p; B[i * 4 + 1] = o; B[i * 4 + 2] = w * w * (3 - 2 * w) * 1.0; B[i * 4 + 3] = j;
    }
  }
  /** the triangles that reach from one piece to the next: they go when the joint between them tears */
  spans() { const g = this.meshes.wood.geometry, I = g.index.array, B = g.attributes.aB.array; this.span = new Map(); for (let t = 0; t < I.length; t += 3) { if (I[t] === I[t + 1]) continue; const a = B[I[t] * 4], b = B[I[t + 1] * 4], c = B[I[t + 2] * 4]; if (a !== b || b !== c) { const k = max(a, b, c); let l = this.span.get(k); if (!l) this.span.set(k, l = []); l.push(t); } } this.leaves = []; if (this.meshes.leaf) { const L = this.meshes.leaf.geometry, J = L.index.array, A = L.attributes.aB.array; for (let t = 0; t < J.length; t += 6) if (J[t] !== J[t + 1]) (this.leaves[A[J[t] * 4]] ||= []).push(t); } }
  /** hands the places of all pieces to the graphics chip */
  upload() {
    const t = this.table, W = SPLIT * 4, f = this.foot; this.bodies.forEach((b, i) => { const o = i * 4, q = qmul(b.q, qconj(b.q0)), c = b.rest.c; t[o] = b.x - f[0]; t[o + 1] = b.y - f[1]; t[o + 2] = b.z - f[2]; t[o + 3] = b.joint && b.joint.state && !b.joint.hinge ? 1 : 0; t.set(q, W + o); t[2 * W + o] = c[0] - f[0]; t[2 * W + o + 1] = c[1] - f[1]; t[2 * W + o + 2] = c[2] - f[2]; t[3 * W + o] = b.vx; t[3 * W + o + 1] = b.vy; t[3 * W + o + 2] = b.vz; }); this.tex.needsUpdate = true;
    this.u.calm.value.x = this.calm; for (const m of this.rigid || []) this.pose(m, m.userData.body);
  }
  /** puts a mesh that was made where the tree grew to where its piece is now */
  pose(m, b) { const q = qmul(b.q, qconj(b.q0)); rot(q, b.rest.c[0] - this.foot[0], b.rest.c[1] - this.foot[1], b.rest.c[2] - this.foot[2], O); m.quaternion.set(q[0], q[1], q[2], q[3]); m.position.set(b.x - O[0], b.y - O[1], b.z - O[2]); m.updateMatrixWorld(); }

  /* ---- the trunk as a shape */
  /** outline of the trunk at a height above the foot: x, z in feet from the foot, before the tree moves */
  outline(y) {
    const { k, s } = this, w = k.own.trunk, p = k.lod[0].g[0].attributes.position.array, out = []; y /= s; if (!w || !w.rings) { const T = k.tree, m = T.cary ? T.cary.main : mainOf(T); let i = 0; while (m[i] >= 0 && T.Y[m[i]] < y) i = m[i]; const j = max(0, m[i] >= 0 ? m[i] : i), t = clamp((y - T.Y[i]) / (T.Y[j] - T.Y[i] || 1), 0, 1), r = T.rad[i] + (T.rad[j] - T.rad[i]) * t, x = T.X[i] + (T.X[j] - T.X[i]) * t, z = T.Z[i] + (T.Z[j] - T.Z[i]) * t; for (let e = 0; e < 12; e++) { const a = x + r * cos(e / 12 * TAU), b = z + r * sin(e / 12 * TAU); out.push((a * this.c + b * this.n) * s, (-a * this.n + b * this.c) * s); } return out; }
    const n = w.sides + 1; for (let e = 0; e < w.sides; e++) { let r = 0; while (r < w.rings - 2 && p[((r + 1) * n + e) * 3 + 1] < y) r++; const a = (r * n + e) * 3, b = a + n * 3, t = clamp((y - p[a + 1]) / (p[b + 1] - p[a + 1] || 1), -.3, 1.2), x = p[a] + (p[b] - p[a]) * t, z = p[a + 2] + (p[b + 2] - p[a + 2]) * t; out.push((x * this.c + z * this.n) * s, (-x * this.n + z * this.c) * s); } return out;
  }
  /** half the widest way through the trunk at a height */
  trunkRadius(y) { const s_ = this.outline(y); let r = 0; for (let i = 0; i < s_.length; i += 2) r = max(r, hypot(s_[i] - s_[(i + s_.length / 2 & ~1) % s_.length], s_[i + 1] - s_[((i + s_.length / 2 & ~1) + 1) % s_.length]) / 2); return r; }
  /** how the drawn trunk is lit at points of its bark: normal and shade of the tube, so the cut wood and the trunk around it are one. P: x, y, z in feet from the foot */
  skinOf(P) {
    const { k, s } = this, w = k.own.trunk, H = .05, M = 48; if (!w?.rings) return null; const g = k.lod[0].g[0].attributes, p = g.position, na = g.na, n = w.sides + 1, S = this.skins ||= new Map(), out = new Float32Array(P.length / 3 * 4);
    const table = b => { let T = S.get(b); if (T) return T; S.set(b, T = new Float32Array(M * 4 + 2)); const y = b * H / s, E = [];
      for (let e = 0; e < w.sides; e++) { let r = 0; while (r < w.rings - 2 && p.getY((r + 1) * n + e) < y) r++; const i = r * n + e, j = i + n, t = clamp((y - p.getY(i)) / (p.getY(j) - p.getY(i) || 1), 0, 1), m = f => f(i) + (f(j) - f(i)) * t, x = m(q => p.getX(q)), z = m(q => p.getZ(q)), a = m(q => na.getX(q)), c = m(q => na.getZ(q)); E.push([(x * this.c + z * this.n) * s, (-x * this.n + z * this.c) * s, a * this.c + c * this.n, m(q => na.getY(q)), -a * this.n + c * this.c, m(q => na.getW(q))]); T[M * 4] += E[e][0] / w.sides; T[M * 4 + 1] += E[e][1] / w.sides; }
      const at = e => Math.atan2(E[e][1] - T[M * 4 + 1], E[e][0] - T[M * 4]); for (let e = 0; e < w.sides; e++) { const q = (e + 1) % w.sides, a = at(e); let d = at(q) - a; d -= round(d / TAU) * TAU; const lo = min(a, a + d), hi = max(a, a + d); for (let c = ceil((lo + PI) / TAU * M); c <= floor((hi + PI) / TAU * M); c++) { const f = clamp((c / M * TAU - PI - a) / d, 0, 1), o = ((c % M + M) % M) * 4; for (let v = 0; v < 4; v++) T[o + v] = E[e][v + 2] * (1 - f) + E[q][v + 2] * f; } } return T; };
    for (let i = 0, o = 0; i < P.length; i += 3, o += 4) { const T = table(round(P[i + 1] / H)), a = (Math.atan2(P[i + 2] - T[M * 4 + 1], P[i] - T[M * 4]) + PI) / TAU * M, c = floor(a), f = a - c, A = c % M * 4, B = (c + 1) % M * 4; for (let v = 0; v < 4; v++) out[o + v] = T[A + v] * (1 - f) + T[B + v] * f; } return out;
  }
  /** heights of the rings of the drawn trunk, [lowest, highest point] in feet from the foot */
  get rings() { if (this.rings_) return this.rings_; const w = this.k.own.trunk, p = this.k.lod[0].g[0].attributes.position, n = w.sides + 1; return this.rings_ = Array.from({ length: w.rings }, (_, r) => { let a = 1e9, b = -1e9; for (let e = 0; e < w.sides; e++) { const y = p.getY(r * n + e) * this.s; a = min(a, y); b = max(b, y); } return [a, b]; }); }
  /** the stretches from ring to ring that cuts take out of the drawn trunk. more: a cut that is only being thought about */
  stretches(more = []) {
    const out = [], R = this.rings; for (const [a, b] of [...this.cuts.map(c => [c.y0 + c.h * .6, c.y1 - c.h * .6]), ...more].sort((a, b) => a[0] - b[0])) { let lo = R[0][0], hi = R.at(-1)[1]; for (const [p, q] of R) { if (q <= a) lo = p; if (p >= b) { hi = q; break; } } const last = out.at(-1); if (last && lo <= last.hi) { last.hi = max(hi, last.hi); last.cuts.push([a, b]); } else out.push({ lo, hi, cuts: [[a, b]] }); } return out;
  }
  /** The drawn trunk has few rings, and a stretch between two of them can't be half here and half there. So round a cut the whole stretch is taken out, and what the cut leaves of it is drawn as sleeves of bark that go with their piece */
  cover() {
    const G = this.u.gap.value, W = this.stretches(); G.forEach((g, i) => W[i] ? g.set((i || W[i].lo > this.rings[0][0] ? W[i].lo : -99) / this.s, W[i].hi / this.s) : g.set(1, 0)); for (const m of this.covers || []) { this.site.forest.group.remove(m); m.geometry.dispose(); this.rigid.splice(this.rigid.indexOf(m), 1); } this.covers = [];
    const sleeve = (y0, y1, near) => {
      if (y1 - y0 < .02) return; const n = max(1, ceil((y1 - y0) / 1.1)), P = [], N = [], I = [], m = this.outline(y0).length / 2; for (let k = 0; k <= n; k++) { const y = y0 + (y1 - y0) * k / n, o = this.outline(y); for (let i = 0; i <= m; i++) { P.push(o[i % m * 2], y, o[i % m * 2 + 1]); N.push(0, 1, 0); if (k && i < m) { const a = k * (m + 1) + i, b = a - m - 1; I.push(b, b + 1, a, a, b + 1, a + 1); } } }
      const mesh = new THREE.Mesh(this.site.shell({ position: P, normal: N, depth: new Float32Array(P.length / 3), index: I }, this), this.solid); mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.castShadow = !this.site.lite; mesh.userData.body = this.trunkAt(near); this.site.forest.group.add(mesh); this.covers.push(mesh); (this.rigid ||= []).push(mesh); this.pose(mesh, mesh.userData.body);
    };
    for (const w of W) { let y = w.lo, side = null; for (const [a, b] of w.cuts) { sleeve(y, a, side ?? a - .02); y = b; side = b + .02; } sleeve(y, w.hi, side); }
  }
  /** depth under the bark at a point where the tree grew, feet from the foot; below 0: outside */
  depth(x, y, z) { const c = this.cuts.find(c => y > c.y0 && y < c.y1); if (c) return c.value(x, y, z); if (y < -.5 || y > this.height * .85) return -1; const s = this.outline(y), n = s.length; let cx = 0, cz = 0, r = 0; for (let i = 0; i < n; i += 2) { cx += s[i] * 2 / n; cz += s[i + 1] * 2 / n; } for (let i = 0; i < n; i += 2) r = max(r, hypot(s[i] - cx, s[i + 1] - cz)); const far = hypot(x - cx, z - cz); if (far > r + .4) return r - far; let d = 1e9; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n, ex = s[j] - s[i], ez = s[j + 1] - s[i + 1], l = hypot(ex, ez) || 1, side = ((x - s[i]) * ez - (z - s[i + 1]) * ex) / l, in_ = ((cx - s[i]) * ez - (cz - s[i + 1]) * ex) / l; d = min(d, in_ < 0 ? -side : side); } return d; }
  /** the piece of trunk that carries a height */
  trunkAt(y) { return this.bodies.find(b => !b.part.limb && y >= b.part.a[1] - this.foot[1] - .01 && y <= b.part.b[1] - this.foot[1] + .01) || this.bodies[0]; }

  /** Cuts a piece in two at a height of the tree as it grew. -> [lower, upper] */
  split(b, y) {
    const p = b.part, Y = y + this.foot[1], lo = [], hi = [], up = (e, t) => [e[0] + (e[3] - e[0]) * t, e[1] + (e[4] - e[1]) * t, e[2] + (e[5] - e[2]) * t]; for (const e of p.wood) { if (e[1] <= Y && e[4] <= Y) lo.push(e); else if (e[1] >= Y && e[4] >= Y) hi.push(e); else { const t = (Y - e[1]) / (e[4] - e[1]), m = up(e, t), A = [e[0], e[1], e[2], ...m, e[6] * t, e[4] > Y ? 0 : e[7]], B = [...m, e[3], e[4], e[5], e[6] * (1 - t), e[4] > Y ? e[7] : 0]; e[4] > Y ? (lo.push(A), hi.push(B)) : (hi.push(A), lo.push(B)); } }
    const t = clamp((Y - p.a[1]) / (p.b[1] - p.a[1] || 1), .02, .98), m = up([...p.a, ...p.b], t), r = p.ra + (p.rb - p.ra) * t, i = this.bodies.length, P2 = { i, src: p.src, limb: p.limb, along: true, wood: hi, a: m, b: p.b, ra: r, rb: p.rb, r }; Object.assign(p, { wood: lo, b: m, rb: r }); this.parts.push(P2); const was = { q: b.q, c: b.rest.c, x: b.x, y: b.y, z: b.z, q0: b.q0 }, still = !b.im, fresh = (part, n) => { const o = makeBody(this.weigh(part), still), d = qmul(was.q, qconj(was.q0)); o.q = qmul(d, o.q0); rot(d, o.rest.c[0] - was.c[0], o.rest.c[1] - was.c[1], o.rest.c[2] - was.c[2], O); o.x = was.x + O[0]; o.y = was.y + O[1]; o.z = was.z + O[2]; o.tree = this; o.part = part; axis(o); this.site.world.ends(o); return o; };
    const L = fresh(p), U = fresh(P2); L.joint = b.joint; this.bodies[this.bodies.indexOf(b)] = L; this.bodies.push(U); const anchor = (o, at) => rot(qconj(o.q0), at[0] - o.rest.c[0], at[1] - o.rest.c[1], at[2] - o.rest.c[2], [0, 0, 0]);
    for (const j of this.joints) { if (j.b === b) { j.b = L; j.pb = anchor(L, j.at); j.rest = qmul(qconj(j.a.q0), L.q0); } else if (j.a === b) { const o = j.at[1] >= Y ? U : L; j.a = o; j.pa = anchor(o, j.at); j.rest = qmul(qconj(o.q0), j.b.q0); } }
    for (const n in this.meshes) { const g = this.meshes[n].geometry, B = g.attributes.aB, a = B.array, P = g.attributes.position.array, node = this.k.own[n]; for (let v = 0; v < B.count; v++) for (const s of [0, 1]) if (a[v * 4 + s] === p.i) { const yy = P[v * 3 + 1] * this.s, high = node && n === 'leaf' ? this.T.Y[node[v]] * this.s : yy; if (high > y) { a[v * 4 + s] = i; if (a[v * 4 + 3] === p.i && s === 0) a[v * 4 + 2] = 0; } else if (s === 0 && a[v * 4 + 1] !== a[v * 4] && a[v * 4 + 3] !== p.i) a[v * 4 + 2] = 0; } B.needsUpdate = true; }
    this.boxed = false; return [L, U];
  }
  /** takes the triangles across a torn joint out, and shows the torn wood on both sides */
  tear(j) {
    const i = j.b.part.i, g = this.meshes.wood.geometry; for (const t of this.span.get(i) || []) g.index.array.fill(0, t, t + 3); g.index.needsUpdate = true; if (j.r > .035) this.splinters(j);
  }
  splinters(j) {
    const S = this.raw ||= this.rawMesh(), g = S.geometry, p = j.at, r = j.r, b = j.b, a = j.a, d = [b.rest.b[0] - p[0], b.rest.b[1] - p[1], b.rest.b[2] - p[2]], l = hypot(...d) || 1; d.forEach((v, i) => d[i] = v / l); const n = r > .3 ? 11 : r > .1 ? 7 : 5, u = abs(d[1]) < .9 ? [d[2], 0, -d[0]] : [1, 0, 0], ul = hypot(...u); u.forEach((v, i) => u[i] = v / ul); const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], at = (f, R, h) => { const c = cos(f) * R, s = sin(f) * R; return [0, 1, 2].map(i => p[i] + u[i] * c + v[i] * s + d[i] * h); };
    const long = r * (this.dead ? 1.6 : 3.2), H = Array.from({ length: n }, () => long * random() ** 2.2), next = this.reachOf(j), put = (P, A, body, inner) => { const o = S.count; if (o >= S.most) return; g.attributes.position.setXYZ(o, P[0] - this.foot[0], P[1] - this.foot[1], P[2] - this.foot[2]); g.attributes.normal.setXYZ(o, A[0], A[1], A[2]); g.attributes.info.setXYZ(o, body, inner, r); S.count++; }, tri = (A, B, C, body, i) => { const x = [0, 1, 2].map(e => B[e] - A[e]), y = [0, 1, 2].map(e => C[e] - A[e]), N = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = hypot(...N) || 1; N.forEach((e, k) => N[k] = e / l); put(A, N, body, i); put(B, N, body, i); put(C, N, body, i); };
    for (const [body, way, from] of [[a.part.i, 1, 0], [b.part.i, -1, next]]) for (let e = 0; e < n; e++) { const f0 = e / n * TAU, f1 = (e + 1) / n * TAU, h = way > 0 ? H[e] : (long * .75 - H[e]) * .8 + r * .3, A = at(f0, r, from ? r * .2 : 0), B = at(f1, r, from ? r * .2 : 0), C = at((f0 + f1) / 2, r * .72, way * h), D = at(0, 0, way * r * .12); if (from) { const E = at(f0, next[1], next[0]), K = at(f1, next[1], next[0]); tri(E, K, A, body, 0); tri(K, B, A, body, 0); } tri(A, B, C, body, 1); tri(B, D, C, body, 1); tri(D, A, C, body, 1); }
    g.setDrawRange(0, S.count); for (const k in g.attributes) g.attributes[k].needsUpdate = true;
  }
  /** how far past the joint the drawn tube of the outer piece begins, and how thick it is there */
  reachOf(j) { if (!j.b.part.along) return 0; const g = this.meshes.wood.geometry, B = g.attributes.aB.array, P = g.attributes.position.array, i = j.b.part.i, d = j.b.uy0 ||= (() => { const v = [0, 1, 2].map(e => j.b.rest.b[e] - j.at[e]), l = hypot(...v) || 1; return v.map(e => e / l); })(); let h = 1e9, n = 0, c = [0, 0, 0]; const near = []; for (const t of this.span.get(i) || []) near.push(t); const set = new Set(); for (const t of near) for (let e = 0; e < 3; e++) { const v = this.k.lod[0].g[0].index.array[t + e]; if (B[v * 4] === i) set.add(v); } if (!set.size) return 0; for (const v of set) { const w = this.turn(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); h = min(h, (w[0] - j.at[0]) * d[0] + (w[1] - j.at[1]) * d[1] + (w[2] - j.at[2]) * d[2]); for (let e = 0; e < 3; e++) c[e] += w[e]; n++; } let r = 0; for (const v of set) { const w = this.turn(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); r += hypot(w[0] - c[0] / n, w[1] - c[1] / n, w[2] - c[2] / n) / n; } return [max(h, r * .2), r]; }
  rawMesh() { const most = 6000, g = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'info']) { const a = new THREE.BufferAttribute(new Float32Array(most * 3), 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); } const m = new THREE.Mesh(g, this.site.material('splinter', this.u)); m.frustumCulled = false; m.renderOrder = 1; m.count = 0; m.most = most; this.group.add(m); return m; }
  /** shakes leaves off a piece. share: how many of those still there */
  shed(b, share, tell) { const l = this.leaves[b.part.i]; if (!l || !l.length) return; const g = this.meshes.leaf.geometry, I = g.index.array, P = g.attributes.position.array; let n = 0; for (let i = l.length; i--;) if (random() < share) { const v = I[l[i]]; if (tell && n++ < 14) { const w = this.turn(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]), q = qmul(b.q, qconj(b.q0)), c = b.rest.c; rot(q, w[0] - c[0], w[1] - c[1], w[2] - c[2], O); tell(O[0] + b.x, O[1] + b.y, O[2] + b.z, b); } I.fill(0, l[i], l[i] + 6); l.splice(i, 1); } g.index.needsUpdate = true; }
  dispose() { const { site } = this; site.forest.group.remove(this.group); for (const m of this.rigid || []) { site.forest.group.remove(m); m.geometry.dispose(); } for (const n in this.meshes) { const g = this.meshes[n].geometry; for (const a of ['position', 'na', 'uv', 'wi']) g.deleteAttribute(a); g.dispose(); } for (const n in this.mats) this.mats[n]?.dispose(); this.raw?.geometry.dispose(); this.tex.dispose(); const w = site.world.trees, i = w.indexOf(this); if (i >= 0) w.splice(i, 1); }
}

/* ============ Chips, leaves and dust ======================================================================================== */
// Each blow sends off the very piece of wood it cut out, and a handful of slivers. Leaves rain from shaken crowns, soil and dead leaves fly up where wood lands.
class Bits {
  constructor(site) {
    this.site = site; const lite = site.lite, F = site.forest, many = (n, g, mat, order) => { const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.array.fill(1); m.frustumCulled = false; m.count = 0; m.renderOrder = order; m.visible = false; F.group.add(m); return { m, list: [], next: 0, n }; };
    const s = [-.5, -.5, -.5, .5, -.5, -.42, .42, .5, -.5, -.5, .42, -.46, -.5, -.5, .3, .5, -.42, .5, .5, .5, .2, -.44, .46, .5], sliver = new THREE.BufferGeometry(); sliver.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s), 3)); sliver.setIndex([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 0, 4, 7, 0, 7, 3]); sliver.computeVertexNormals();
    this.slivers = many(lite ? 220 : 500, sliver, site.material('bit'), 1); this.leaves = many(lite ? 260 : 700, new THREE.PlaneGeometry(1, 1.7), site.material('leaf'), 2); this.pieces = []; this.m4 = new THREE.Matrix4(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.qt = new THREE.Quaternion(); this.c = new THREE.Color();
    const n = this.puffs = lite ? 60 : 140, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('look', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); this.dust = new THREE.Points(g, site.material('dust')); this.dust.frustumCulled = false; this.dust.renderOrder = 7; this.dust.visible = false; F.group.add(this.dust); this.cloud = [];
  }
  /** one small thing. o: { x, y, z, vx, vy, vz, size: [3], color: [3], flutter, life } */
  add(kind, o) { const k = this[kind], i = k.next++ % k.n; k.list[i] = { q: [random() - .5, random() - .5, random() - .5, 1], wx: (random() - .5) * 24, wy: (random() - .5) * 24, wz: (random() - .5) * 24, still: false, age: 0, floor: null, ...o }; const q = k.list[i].q, l = hypot(...q); q.forEach((v, j) => q[j] = v / l); k.m.setColorAt(i, this.c.setRGB(...o.color)); k.m.instanceColor.needsUpdate = true; k.m.count = min(k.n, max(k.m.count, i + 1)); k.m.visible = true; k.busy = true; }
  /** the piece a blow cut out, as a thing of its own */
  piece(shape, tree, body, out, force) {
    const P = shape.position, n = P.length / 3; if (n < 8) return; let x = 0, y = 0, z = 0; for (let i = 0; i < P.length; i += 3) { x += P[i] / n; y += P[i + 1] / n; z += P[i + 2] / n; } const g = this.site.shell(shape, tree), m = new THREE.Mesh(g, tree.solid); m.renderOrder = 1; m.frustumCulled = false; this.site.forest.group.add(m); if (this.pieces.length > (this.site.lite ? 26 : 60)) { const old = this.pieces.shift(); this.site.forest.group.remove(old.m); old.m.geometry.dispose(); }
    const c = tree.world(body, x, y, z), s = 5 + 5 * random() * force; let r = 0; for (let i = 0; i < P.length; i += 3) r = max(r, min(abs(P[i] - x), abs(P[i + 2] - z))); this.pieces.push({ m, c: [x, y, z], x: c[0] + out[0] * .1, y: c[1] + out[1] * .1, z: c[2] + out[2] * .1, vx: out[0] * s + (random() - .5) * 4, vy: out[1] * s + 2 + 4 * random(), vz: out[2] * s + (random() - .5) * 4, q: qmul(body.q, qconj(body.q0)), wx: (random() - .5) * 16, wy: (random() - .5) * 16, wz: (random() - .5) * 16, r: clamp(r, .03, .2), still: false });
  }
  puff(x, y, z, size, much = 1) { for (let i = 0; i < much; i++) { if (this.cloud.length >= this.puffs) this.cloud.shift(); this.cloud.push({ x: x + (random() - .5) * size, y: y + random() * size * .3, z: z + (random() - .5) * size, vx: (random() - .5) * size * 1.6, vy: random() * 1.6, vz: (random() - .5) * size * 1.6, size: size * (.5 + random() * .8), age: 0, life: 1.6 + random() * 2.4 }); } }
  update(dt, wind) {
    const site = this.site, w = this.m4; for (const kind of ['slivers', 'leaves']) {
      const k = this[kind]; if (!k.busy) continue; let busy = false; const leaf = kind === 'leaves'; k.list.forEach((o, i) => {
        if (o.still) return; busy = true; o.age += dt; if (leaf) { const f = min(1, dt * 2.6); o.vx += (wind[0] * .7 + 2.2 * sin(o.age * 3.1 + i) - o.vx) * f; o.vz += (wind[1] * .7 + 2.2 * cos(o.age * 2.7 + i * 2) - o.vz) * f; o.vy += (-3.4 - 1.6 * sin(o.age * 6 + i) - o.vy) * f; } else o.vy -= G * dt;
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.floor === null || o.age > (o.look || 0)) { o.floor = site.floor(o.x, o.z); o.look = o.age + .25; } if (o.y < o.floor + .03) { o.y = o.floor + .03; if (leaf || abs(o.vy) < 3) { o.still = true; if (leaf) o.q = [sin(i) * .1, 0, 0, 1], o.q = qmul(qAxis(0, 1, 0, i), qAxis(1, 0, 0, -PI / 2 + .25 * sin(i))); } else { o.vy *= -.28; o.vx *= .5; o.vz *= .5; o.wx *= .5; o.wz *= .5; } }
        else o.q = qmul(qAxis(...unit(o.wx, o.wy, o.wz), hypot(o.wx, o.wy, o.wz) * dt * (leaf ? .4 : 1)), o.q); w.compose(this.v.set(o.x, o.y, o.z), this.qt.set(...o.q), this.s.set(...o.size)); w.toArray(k.m.instanceMatrix.array, i * 16);
      }); k.m.instanceMatrix.needsUpdate = true; k.busy = busy;
    }
    for (const p of this.pieces) if (!p.still) { p.vy -= G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const f = site.floor(p.x, p.z) + p.r; if (p.y < f) { p.y = f; if (abs(p.vy) < 2.6) p.still = true; else { p.vy *= -.3; p.vx *= .55; p.vz *= .55; p.wx *= .4; p.wy *= .4; p.wz *= .4; } } const s = hypot(p.wx, p.wy, p.wz); if (s > .01) p.q = qmul(qAxis(p.wx / s, p.wy / s, p.wz / s, s * dt), p.q); rot(p.q, ...p.c, O); p.m.quaternion.set(...p.q); p.m.position.set(p.x - O[0], p.y - O[1], p.z - O[2]); }
    if (this.cloud.length || this.dust.visible) { const g = this.dust.geometry, P = g.attributes.position, L = g.attributes.look; this.cloud = this.cloud.filter(c => (c.age += dt) < c.life); this.cloud.forEach((c, i) => { const d = Math.exp(-dt * 1.8); c.vx = wind[0] * .25 + (c.vx - wind[0] * .25) * d; c.vz = wind[1] * .25 + (c.vz - wind[1] * .25) * d; c.vy *= d; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const t = c.age / c.life; P.setXYZ(i, c.x, c.y, c.z); L.setXYZ(i, c.size * (1 + 2.2 * t), (1 - t) ** 1.6 * min(1, c.age * 9), c.life); }); P.needsUpdate = L.needsUpdate = true; g.setDrawRange(0, this.cloud.length); this.dust.visible = this.cloud.length > 0; }
  }
}
const unit = (x, y, z) => { const l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/* ============ Sounds ======================================================================================================== */
// Made on the spot, no recordings: a blow is a dull thump and the ring of the trunk, creaking is wood that slips and catches many times a second,
// a snap is a hard click with a tail of splinters, the crown is rushing air, the landing is felt more than heard.
class Sounds {
  constructor(camera) { this.camera = camera; this.on = true; }
  /** browsers allow sound only after a click: the first blow is one */
  start() { if (this.ctx || !this.on) return this.ctx; const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) { this.on = false; return null; } const c = this.ctx = new A(), n = c.sampleRate * 2, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); let p = 0; const q = this.brown = c.createBuffer(1, n, c.sampleRate), e = q.getChannelData(0); for (let i = 0; i < n; i++) { d[i] = random() * 2 - 1; p = (p + .02 * d[i]) / 1.02; e[i] = p * 3.5; } this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.connect(c.destination); this.rush = this.make(); return c; }
  /** how loud, how dull and from which side a place is heard */
  place(x, y, z) { const c = this.camera, e = c.matrixWorld.elements, dx = x - e[12], dy = y - e[13], dz = z - e[14], d = hypot(dx, dy, dz) || 1; return { gain: 1 / (1 + d / 22), side: clamp((dx * e[0] + dy * e[1] + dz * e[2]) / d, -1, 1) * .8, late: d / 1100, dull: 16000 / (1 + d / 120) }; }
  play({ buffer, rate = 1, type = 'bandpass', hz, q = 1, gain, time, attack = .001, late = 0, x, y, z, drop }) { const c = this.ctx; if (!c || c.state === 'closed') return; const p = this.place(x, y, z), t = c.currentTime + late + p.late, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), o = c.createStereoPanner ? c.createStereoPanner() : null; s.buffer = buffer || this.noise; s.playbackRate.value = rate; s.loop = true; f.type = type; f.frequency.setValueAtTime(min(hz, p.dull), t); if (drop) f.frequency.exponentialRampToValueAtTime(max(20, hz * drop), t + time); f.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * p.gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + time); s.connect(f); f.connect(g); if (o) { o.pan.value = p.side; g.connect(o); o.connect(this.out); } else g.connect(this.out); s.start(t, random() * 1.5); s.stop(t + time + .05); }
  tone(hz, gain, time, at, late = 0, drop = .6) { const c = this.ctx; if (!c) return; const p = this.place(...at), t = c.currentTime + late + p.late, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(max(15, hz * drop), t + time); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * p.gain, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + time); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + time + .05); }
  /** r: thickness of the trunk, left: how much of it still stands: a cut trunk rings hollow */
  chop(at, r, left, soft, chip) { if (!this.start()) return; const [x, y, z] = at, low = 170 / (.5 + r) * (.75 + .25 * left); this.tone(low, .5, .13, at); this.play({ hz: 520 + 260 * random(), q: 3.2, gain: 1.1, time: .10, x, y, z }); this.play({ hz: 1500 / soft, q: 1.4, gain: .7, time: .045, x, y, z }); this.play({ type: 'highpass', hz: 3500, gain: .28, time: .03, x, y, z }); if (chip) for (let i = 0; i < 3; i++) this.play({ hz: 2200 + 1800 * random(), q: 5, gain: .22, time: .03, late: .02 + .05 * i * random(), x, y, z }); }
  swish(at) { if (this.ctx) this.play({ hz: 700, q: .8, gain: .10, time: .22, attack: .09, drop: 1.8, x: at[0], y: at[1], z: at[2] }); }
  /** strain 0..1: how near the wood is to giving way */
  creak(at, strain, r) { if (!this.start()) return; const [x, y, z] = at, n = 5 + floor(strain * 22 * (.6 + random())), hz = (330 + 500 * random()) / (.6 + r * .5); let t = 0; for (let i = 0; i < n; i++) { this.play({ hz: hz * (.9 + .25 * random()), q: 9, gain: (.12 + .5 * strain) * (.5 + .5 * random()), time: .03 + .03 * random(), late: t, x, y, z }); t += (.012 + .05 * (1 - strain) * random()) * (1 + .8 * sin(i)); } }
  snap(at, r) { if (!this.start()) return; const [x, y, z] = at, big = clamp(r * 1.6, .12, 1.4); this.play({ type: 'highpass', hz: 1400 / (.4 + big), gain: 1.3 * big ** .6, time: .035 + .03 * big, x, y, z }); this.play({ hz: 620 / (.35 + big), q: 1.6, gain: 1.5 * big ** .6, time: .12 + .16 * big, drop: .5, x, y, z }); for (let i = 0, n = 2 + floor(7 * big); i < n; i++) this.play({ hz: 900 + 2600 * random(), q: 4, gain: .35 * big ** .5 * random(), time: .025, late: .02 + .35 * big * random(), x, y, z }); if (big > .5) this.tone(95, .5 * big, .25, at); }
  thud(at, mass, speed) { if (!this.start()) return; const [x, y, z] = at, e = clamp(sqrt(mass) * speed / 900, .02, 1.6); this.tone(58, 1.4 * e, .55, at, 0, .5); this.tone(34, 1.3 * e, .8, at, .02, .7); this.play({ buffer: this.brown, type: 'lowpass', hz: 260, gain: 2.4 * e, time: .7, x, y, z }); this.play({ hz: 900, q: .6, gain: .5 * e, time: .35, attack: .01, x, y, z }); }
  /** the crown through the air: one sound that lives as long as something moves */
  make() { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = .5; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.out); s.start(); return { f, g }; }
  air(much, at) { if (!this.ctx || !this.rush) return; const p = this.place(...at), t = this.ctx.currentTime; this.rush.g.gain.setTargetAtTime(min(1.1, much) * p.gain * 1.6, t, .08); this.rush.f.frequency.setTargetAtTime(min(500 + 1500 * much, p.dull), t, .1); }
}

/* ============ The axe ======================================================================================================= */
/** An American felling axe of about 1800: a head of iron with a steel bit, wedged on a straight hickory handle. Origin: the rear hand; the handle runs along +y, the blade looks to -z */
function makeAxe() {
  const g = new THREE.Group(), geo = (P, I, smooth) => { let b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); b.setIndex(I); if (!smooth) b = b.toNonIndexed(); b.computeVertexNormals(); return b; };
  { // handle: an oval, thicker at the knob, thin in the middle
    const P = [], I = [], n = 12, ring = [[-.36, .062, .085, .012], [-.34, .072, .100, .012], [-.27, .058, .084, .008], [-.1, .044, .062, 0], [.5, .041, .058, 0], [1.2, .043, .062, 0], [1.8, .046, .072, -.004], [2.02, .043, .078, -.006], [2.42, .040, .074, -.006]]; ring.forEach(([y, a, b, z], r) => { for (let i = 0; i <= n; i++) { const f = i / n * TAU; P.push(cos(f) * a, y, sin(f) * b + z); if (r && i < n) { const o = r * (n + 1) + i, q = o - n - 1; I.push(q, o, q + 1, q + 1, o, o + 1); } } }); for (const [r, up] of [[0, 0], [ring.length - 1, 1]]) { const c = P.length / 3, o = r * (n + 1); P.push(0, ring[r][0], ring[r][3]); for (let i = 0; i < n; i++) up ? I.push(c, o + i + 1, o + i) : I.push(c, o + i, o + i + 1); }
    const m = new THREE.Mesh(geo(P, I, true), new THREE.MeshStandardMaterial({ color: 0x94805c, roughness: .62 })); m.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat a=sin(vAt.x*210.+sin(vAt.y*3.)*3.+vAt.z*60.)*.5+.5,hand=smoothstep(.5,.0,vAt.y)+smoothstep(1.,1.3,vAt.y)*smoothstep(1.8,1.5,vAt.y);diffuseColor.rgb*=mix(.78,1.1,a*a)*mix(1.,.72,clamp(hand,0.,1.));'); }; g.add(m);
  }
  { // head: slices from the poll to the edge. [z, half height, half thickness, middle]
    const S = [[.155, .150, .062, 2.2], [.12, .160, .070, 2.2], [.0, .150, .080, 2.2], [-.12, .150, .062, 2.195], [-.24, .175, .040, 2.18], [-.35, .215, .022, 2.165], [-.43, .240, .009, 2.155], [-.455, .236, .0015, 2.15]], P = [], I = [], C = [], n = 8; S.forEach(([z, h, w, m], r) => { for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, curve = r > 5 ? .055 * t * t : r > 4 ? .02 * t * t : 0, b = w * (1 - .35 * t * t); for (const s of [1, -1]) { P.push(s * b, m + t * h, z + curve); const bright = r > 5 ? 1 : r > 4 ? .55 : 0; C.push(...[.13 + .5 * bright, .125 + .5 * bright, .12 + .5 * bright]); } } }); const v = (r, i, s) => (r * (n + 1) + i) * 2 + s;
    for (let r = 1; r < S.length; r++) for (let i = 0; i < n; i++) { I.push(v(r - 1, i, 0), v(r, i, 0), v(r - 1, i + 1, 0), v(r - 1, i + 1, 0), v(r, i, 0), v(r, i + 1, 0)); I.push(v(r - 1, i, 1), v(r - 1, i + 1, 1), v(r, i, 1), v(r - 1, i + 1, 1), v(r, i + 1, 1), v(r, i, 1)); } for (let r = 1; r < S.length; r++) { I.push(v(r - 1, 0, 0), v(r - 1, 0, 1), v(r, 0, 0), v(r, 0, 0), v(r - 1, 0, 1), v(r, 0, 1)); I.push(v(r - 1, n, 0), v(r, n, 0), v(r - 1, n, 1), v(r, n, 0), v(r, n, 1), v(r - 1, n, 1)); } for (let i = 0; i < n; i++) I.push(v(0, i, 0), v(0, i + 1, 0), v(0, i, 1), v(0, i, 1), v(0, i + 1, 0), v(0, i + 1, 1));
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); b.setIndex(I); const f = b.toNonIndexed(); f.computeVertexNormals(); g.add(new THREE.Mesh(f, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .55, roughness: .42, side: THREE.DoubleSide })));
  }
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); g.name = 'axe'; return g;
}

// A plain pair of hands until js/player.js brings its own: the axe before the eye, one swing a click. Off with felling.hands = false
const POSES = {      // where the rear hand is, which way the handle and the blade point, seen from the eye: x right, y up, z back
  rest: [[.62, -1.55, -1.35], [-.20, .90, -.38], [-.55, -.25, -.80]], back: [[.86, -.50, -.62], [.62, .74, .26], [-.35, .42, -.84]],
  down: [[.52, -.62, -1.10], [-.36, .10, -.93], [-.72, -.66, .22]], level: [[.62, -.80, -1.05], [-.40, .16, -.90], [-.90, .12, .42]], away: [[.7, -2.6, -.6], [-.2, .8, .5], [0, -.5, -.86]],
};
const poseOf = ([p, y, b]) => { const Y = new THREE.Vector3(...y).normalize(), Z = new THREE.Vector3(...b).negate(); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); const X = new THREE.Vector3().crossVectors(Y, Z); return { p: new THREE.Vector3(...p), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)) }; };
const GRIP = new THREE.Vector3(.8, -1.3, -.9);
class Hands {
  constructor(felling, camera, parent) { this.f = felling; this.camera = camera; this.axe = makeAxe(); this.axe.visible = false; this.axe.traverse(m => { m.frustumCulled = false; }); parent.add(this.axe); this.P = Object.fromEntries(Object.entries(POSES).map(([k, v]) => [k, poseOf(v)])); this.t = 9; this.rest = 1; this.done = true; this.stop = 0; this.out = 0; this.on = false; this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); }
  /** one swing; does nothing while the last one is not over */
  swing() { if (!this.on || this.t < this.rest) return false; this.t = 0; this.done = false; this.rest = 1; this.hit = null; return true; }
  /** where the axe is when its edge meets the wood that the eye looks at */
  meet() {
    const c = this.camera, h = this.f.aim(c.position, new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion)); if (!h) return this.P.down; const at = new THREE.Vector3(h.x, h.y, h.z).applyMatrix4(c.matrixWorldInverse), Y = at.clone().sub(GRIP), l = Y.length(), s = clamp((l - .7) / 2.28, 1, 1.7);      // seen a little larger the farther the wood is, so the hands stay below the picture
    const q = poseOf([[0, 0, 0], Y.toArray(), this.f.fromAbove(h) ? [-.72, -.66, .22] : [-.88, .26, .34]]).q, p = at.sub(new THREE.Vector3(0, 2.28 * s, -.36 * s).applyQuaternion(q)); return { p, q, s };
  }
  update(dt) {
    this.out = clamp(this.out + (this.on ? dt : -dt) * 3.5, 0, 1); this.axe.visible = this.out > 0; if (!this.axe.visible) return; const t = this.t += dt, P = this.P, hit = this.hit || P.down, mix = (a, b, k) => { this.p.lerpVectors(a.p, b.p, k); this.q.slerpQuaternions(a.q, b.q, k); this.axe.scale.setScalar((a.s || 1) + ((b.s || 1) - (a.s || 1)) * k); };
    if (t >= .28 && !this.done && !this.hit) this.hit = this.meet(); if (t < .34) mix(P.rest, P.back, soft(0, .34, t)); else if (t < .46) mix(P.back, hit, ((t - .34) / .12) ** 2.2); else {
      if (!this.done) { this.done = true; const c = this.camera, d = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion), r = this.last = this.f.strike(c.position, d, { power: 1 }); this.rest = r.stuck ? 1.4 : 1; this.stop = r.hit ? r.stuck ? .5 : .06 : 0; if (!r.hit) this.stop = -.12; }
      const k = t - .46 - max(0, this.stop); mix(hit, P.rest, soft(0, .5, k)); if (this.stop < 0) this.p.x -= .5 * sin(min(PI, k * 7)) * (k < .45 ? 1 : 0);
    }
    if (t > 1) { this.p.y += .012 * sin(t * 1.7); this.p.x += .008 * sin(t * 1.1); } if (this.out < 1) { this.p.lerp(P.away.p, 1 - soft(0, 1, this.out)); this.q.slerp(P.away.q, 1 - soft(0, 1, this.out)); }
    const c = this.camera; c.updateMatrixWorld(); this.axe.position.copy(this.p).applyMatrix4(c.matrixWorld); this.axe.quaternion.copy(c.quaternion).multiply(this.q); this.axe.updateMatrixWorld();
  }
}

/* ============ Felling, joined to the game =================================================================================== */
/** See the top of the file. forest: land.forest of js/trees.js */
const HOLDS = .2;      // wood nicked by an axe and shaken by the wind gives way well below its strength in the laboratory
export async function mount({ THREE: _, renderer, scene, land, camera, forest: F = land.forest, quality = 1, phone = false, year = 1800 }) {
  const lite = quality < 1 || phone, { GL, VS, U, FINE, bark, barks, barkOf } = F.paint, gone = [], logs = [], sounds = new Sounds(camera); let clock = 0, shakeUntil = 0, shakeBig = 0, busyWith = [];
  const site = { forest: F, lite, next: 1, most: lite ? 34 : 56, floor: (x, z) => land.height(x, -z) };
  const world = site.world = new World(site.floor, tell), trees = world.trees, taken = new Map();

  /* ---- light and color of everything new: the forest's own */
  const LIT = 'vec3 N=normalize(gl_FrontFacing?n:-n);', SUNLIT = 'float nl=max(dot(N,SUN),0.),sh=shadowF(w,nl,.7);FINISH(al*(SUNC*nl*sh+(skyL(N)+BNC*.6)*.55),w);';
  site.material = (kind, u = {}) => {
    const uniforms = { ...U, ...u, map: { value: bark() } }, V = VS, both = { side: THREE.DoubleSide };
    if (kind === 'cut') return new THREE.ShaderMaterial({ uniforms: { ...uniforms, pith: { value: new THREE.Vector3() }, lean: { value: new THREE.Vector3() }, wrap: { value: new THREE.Vector4(0, 1, 1, 0) }, tint: { value: new THREE.Vector3(1, 1, 1) }, thick: { value: .06 }, barks: barks(), bark: { value: new THREE.Vector3(1, 1, 1) } }, ...both, vertexShader: V + 'attribute float depth;attribute vec4 skin;varying vec3 w,n,p;varying vec4 sk;varying float dp;void main(){sk=vec4(mat3(modelMatrix)*skin.xyz,skin.w);w=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;p=position;dp=depth;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: GL + GRAIN + '#define SHEET(p,k) textureGrad(barks,vec3(p,bark.x),qx*(k),qy*(k))\n' + FINE + `uniform sampler2D map;uniform vec3 pith,tint,lean;uniform vec4 wrap;uniform float thick;varying vec3 w,n,p;varying vec4 sk;varying float dp;void main(){vec3 N=normalize(gl_FrontFacing?n:-n),r=vec3(p.x-pith.x-lean.x*(p.y-lean.z),p.y,p.z-pith.y-lean.y*(p.y-lean.z)),F=normalize(cross(dFdx(w),dFdy(w)));if(dot(F,N)<0.)F=-F;
 float a=(atan(r.z,r.x)-wrap.x)/6.2831853*wrap.y;vec2 q=vec2(a,p.y*wrap.z+wrap.w),dx=dFdx(q),dy=dFdy(q);dx.x-=floor(dx.x/abs(wrap.y)+.5)*abs(wrap.y);dy.x-=floor(dy.x/abs(wrap.y)+.5)*abs(wrap.y);vec3 far=textureGrad(map,q,dx,dy).rgb,skin=tint*sk.w,al;float R=pith.z,b=R*thick*(.75+.5*vns(vec2(a*5.,p.y*3.))),out_=1.-smoothstep(.004,.022,dp);
 if(dp<b){vec3 inner=mix(vec3(.20,.10,.05),vec3(.33,.19,.09),smoothstep(.3,1.,dp/b))*(.7+.5*vns(vec2(a*16.,p.y*9.)));if(out_>.5){if(dot(sk.xyz,sk.xyz)>.1)N=normalize(sk.xyz);skin=barkFine(skin,far,q,dx,dy,N,w);}else skin*=far;al=mix(inner,skin,out_);}else {al=grain(r,n,dp,R);N=normalize(mix(N,F,.55));}
 ${SUNLIT}}` });
    if (kind === 'splinter') return new THREE.ShaderMaterial({ uniforms: { ...uniforms }, ...both, vertexShader: V + 'attribute vec3 info;varying vec3 w,n,p,k;uniform vec3 foot;uniform highp sampler2D bodies;' + MOVE.slice(MOVE.indexOf('vec3 turned'), MOVE.indexOf('vec3 skin')) + 'void main(){int b=int(info.x+.5);w=rides(position,b,1.)+foot;n=rides(normal,b,0.);p=position;k=info;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: GL + GRAIN + `uniform sampler2D map;varying vec3 w,n,p,k;void main(){${LIT}vec3 al;if(k.y>.5){float f=vns(vec2(p.x+p.z,p.y)*60.)*.5+.5*vns(p.xz*90.+p.y*11.);al=mix(sap,heart,.25)*(.62+.6*f);al*=al*1.25;al=mix(al,vec3(.16,.145,.12)*(.6+.6*f),age);}else al=vec3(.12,.095,.07)*(.7+.6*vns(p.xy*21.+p.z*9.));${SUNLIT}}` });
    if (kind === 'bit') return new THREE.ShaderMaterial({ uniforms, ...both, vertexShader: V + 'varying vec3 w,n,c;void main(){mat4 m=modelMatrix*instanceMatrix;w=(m*vec4(position,1.)).xyz;n=normalize(mat3(m)*normal);c=instanceColor;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: GL + `varying vec3 w,n,c;void main(){${LIT}vec3 al=c;${SUNLIT}}` });
    if (kind === 'leaf') return new THREE.ShaderMaterial({ uniforms, ...both, vertexShader: V + 'varying vec3 w,n,c;varying vec2 q;void main(){mat4 m=modelMatrix*instanceMatrix;w=(m*vec4(position,1.)).xyz;n=normalize(mat3(m)*normal);c=instanceColor;q=position.xy;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', fragmentShader: GL + `varying vec3 w,n,c;varying vec2 q;void main(){float e=length(vec2(q.x*(2.1+q.y*.5),q.y*1.15));if(e>1.)discard;${LIT}vec3 al=c*(.8+.35*smoothstep(.0,.05,abs(q.x)));${SUNLIT}}` });
    return new THREE.ShaderMaterial({ uniforms: { ...uniforms, view: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: V + 'attribute vec3 look;uniform float view;varying vec3 w;varying float a;void main(){w=position;a=look.y;vec4 m=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(260.,look.x*view/max(1.,-m.z));}', fragmentShader: GL + 'varying vec3 w;varying float a;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float k=(1.-r)*(1.-r)*a*(.3+.9*vns(gl_PointCoord*4.+w.xz*.7))*.17;FINISH(vec3(.30,.235,.16)*(SUNC*.45*shadowF(w,1.,.7)+skyL(vec3(0.,1.,0.))*.6),w);gl_FragColor=vec4(gl_FragColor.rgb*k,k);}' });
  };
  site.shell = (s, t) => { const skin = t?.skinOf(s.position); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.position), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(s.normal), 3)); g.setAttribute('depth', new THREE.BufferAttribute(new Float32Array(s.depth), 1)); if (skin) g.setAttribute('skin', new THREE.BufferAttribute(skin, 4)); g.setIndex(new THREE.BufferAttribute(s.position.length > 196605 ? new Uint32Array(s.index) : new Uint16Array(s.index), 1)); return g; };
  const bits = site.bits = new Bits(site), wind = () => { const W = U.WN.value; return [W.x * W.z * 20, W.y * W.z * 20]; };

  /* ---- taking a tree out of the forest, and giving it back */
  Tree.prototype.world = function (b, x, y, z) { const q = qmul(b.q, qconj(b.q0)); rot(q, x + this.foot[0] - b.rest.c[0], y + this.foot[1] - b.rest.c[1], z + this.foot[2] - b.rest.c[2], O); return [O[0] + b.x, O[1] + b.y, O[2] + b.z]; };
  const take = q => { let t = taken.get(q); if (t) return t; const was = { ...q }; t = new Tree(site, was); t.of_ = q; q.held = t; F.hold(q); taken.set(q, t); return t; };
  const back = t => { t.dispose(); t.of_.held = null; F.hold(t.of_, true); taken.delete(t.of_); };
  /** a tree of the forest that nobody has touched, just to ask for its shape */
  const shapes = new WeakMap(), shapeOf = q => { let t = shapes.get(q); if (t && t.s === q.s) return t; const w = q.w ?? 1; t = Object.assign(Object.create(Tree.prototype), { q, k: q.k, s: q.s, c: cos(q.a) * w, n: sin(q.a) * w, cuts: [], foot: [q.x, q.z, -q.y], height: q.k.H * q.s }); shapes.set(q, t); return t; };
  const round_ = (x, z, r) => F.nearby(x, -z, r).filter(q => q.k.ready && !q.held && q.k.sp !== 'log');

  /* ---- where would the axe land */
  /** walks along the line until it is under the bark. to: brings a point into the place where the tree grew */
  function march(t, o, d, reach, to) { const s = .04; let was = -1, near = null, best = -.3; for (let l = 0; l <= reach; l += s) { const p = to(o[0] + d[0] * l, o[1] + d[1] * l, o[2] + d[2] * l), v = t.depth(p[0], p[1], p[2]); if (v > 0) { const e = l - s * (was < 0 ? v / (v - was) : 0); return { l: e, p: to(o[0] + d[0] * e, o[1] + d[1] * e, o[2] + d[2] * e) }; } was = v; if (v > best && t.cuts.length) { const c = t.cuts.find(c => p[1] > c.y0 && p[1] < c.y1); if (c && depth0(c, p[0], p[1], p[2]) > .05) { best = v; near = { l, p }; } } if (v < -.4) l += min(-v * .7, 1) - s * .5; } return near; }
  function aim(origin, direction, reach = 5.8) {
    const o = [origin.x, origin.y, origin.z], dl = hypot(direction.x, direction.y, direction.z) || 1, d = [direction.x / dl, direction.y / dl, direction.z / dl]; let best = null; const add = h => { if (h && (!best || h.l < best.l)) best = h; };
    for (const q of round_(o[0], o[2], reach + 3)) { const t = shapeOf(q); if (q.k.H < 17 && !q.k.key.startsWith('young')) { const u = (q.x - o[0]) * d[0] + (-q.y - o[2]) * d[2], x = o[0] + d[0] * u - q.x, z = o[2] + d[2] * u + q.y, y = o[1] + d[1] * u - q.z; if (u > 0 && u < reach && hypot(x, z) < q.k.R * q.s * .45 && y > -.3 && y < t.height * .8) add({ l: u, q, t, brush: true, p: [x, y, z] }); continue; } const h = march(t, o, d, reach, (x, y, z) => [x - t.foot[0], y - t.foot[1], z - t.foot[2]]); if (h) add({ ...h, q, t }); }
    for (const t of trees) { if (hypot(o[0] - t.foot[0], o[2] - t.foot[2]) > t.height * 1.6 + 12) continue; for (const b of t.bodies) { const r = max(b.rest.ra, b.rest.rb) + .8; if (segment(o, d, reach, [b.ax, b.ay, b.az], [b.bx, b.by, b.bz]).d > r) continue; if (!b.part.limb) { const Q = qmul(b.q0, qconj(b.q)), c = b.rest.c, f = t.foot, h = march(t, o, d, reach, (x, y, z) => { rot(Q, x - b.x, y - b.y, z - b.z, O); return [O[0] + c[0] - f[0], O[1] + c[1] - f[1], O[2] + c[2] - f[2]]; }); if (h && h.p[1] > b.part.a[1] - f[1] - .4 && h.p[1] < b.part.b[1] - f[1] + .4) add({ ...h, t, b }); } else { const s = segment(o, d, reach, [b.ax, b.ay, b.az], [b.bx, b.by, b.bz]), R = b.rest.ra + (b.rest.rb - b.rest.ra) * s.t; if (s.d < R + .09) add({ l: max(0, s.l - R), t, b, limb: true, at: s.t, p: [0, 0, 0] }); } } }
    if (!best) return null; best.at3 = [o[0] + d[0] * best.l, o[1] + d[1] * best.l, o[2] + d[2] * best.l]; best.d = d; best.kind = best.brush ? 'brush' : best.limb ? 'limb' : 'trunk'; best.tree = best.t.of_ || best.t.q; best.x = best.at3[0]; best.y = best.at3[1]; best.z = best.at3[2];
    let n = best.limb || best.brush ? [-d[0], -d[1], -d[2]] : normalOf(best.t, best.p); if (best.b && !best.limb) { rot(qmul(best.b.q, qconj(best.b.q0)), n[0], n[1], n[2], O); n = [...O]; } best.normal = new THREE.Vector3(...n); return best;
  }
  const normalOf = (t, p) => { const e = .05, g = [t.depth(p[0] - e, p[1], p[2]) - t.depth(p[0] + e, p[1], p[2]), t.depth(p[0], p[1] - e, p[2]) - t.depth(p[0], p[1] + e, p[2]), t.depth(p[0], p[1], p[2] - e) - t.depth(p[0], p[1], p[2] + e)]; return unit(...g); };
  /** nearest points of a line of a length and a stretch: { d, l along the line, t along the stretch } */
  function segment(o, d, reach, a, b) { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], E = e[0] ** 2 + e[1] ** 2 + e[2] ** 2 || 1e-9, B = d[0] * e[0] + d[1] * e[1] + d[2] * e[2], C = d[0] * r[0] + d[1] * r[1] + d[2] * r[2], F_ = e[0] * r[0] + e[1] * r[1] + e[2] * r[2], D = E - B * B; let l = D > 1e-9 ? clamp((B * F_ - C * E) / D, 0, reach) : 0, t = clamp((B * l + F_) / E, 0, 1); l = clamp(B * t - C, 0, reach); return { l, t, d: hypot(r[0] + d[0] * l - e[0] * t, r[1] + d[1] * l - e[1] * t, r[2] + d[2] * l - e[2] * t) }; }

  /* ---- a blow */
  function strike(origin, direction, { power = 1, who = 'player', reach = 5.8, at = null } = {}) {
    const h = at || aim(origin, direction, reach), out = { hit: false, left: 1, stuck: false, falling: false }; if (!h) { sounds.swish([origin.x, origin.y, origin.z]); return out; } const { x, y, z, normal: N } = h; Object.assign(out, { hit: true, kind: h.kind, x, y, z, nx: N.x, ny: N.y, nz: N.z }); const mine = who === 'player'; if (mine) shake(.35, .16);
    if (h.brush) { sounds.chop([x, y, z], .15, 1, 1.2, false); F.topple(h.q, h.d); for (let i = 0; i < 12; i++) leaf(x, y + random() * 2, z, .6); out.left = 0; return out; }
    if (h.limb) { const b = h.b, r = b.rest.ra + (b.rest.rb - b.rest.ra) * h.at; sounds.chop([x, y, z], r, 1, h.t.wood.soft, true); slivers(h.t, [x, y, z], [N.x, N.y, N.z], 6); b.cutBy = (b.cutBy || 0) + .06 * power * h.t.wood.soft; out.left = clamp(1 - b.cutBy / (r * r * 1.6 + .02), 0, 1); if (!out.left) { b.cutBy = 0; const j = b.joint || h.t.joints.find(j => j.a === b && j.state); world.wake(h.t); if (j && j.state) world.snap(j); } else { b.vx += h.d[0] * 2; b.vz += h.d[2] * 2; } return out; }
    const t = h.t.bodies ? h.t : take(h.q), b = h.b || t.trunkAt(h.p[1]), p = h.p, R = t.trunkRadius(p[1]), w = t.wood; let cut = cutAt(t, p[1]); if (!cut) { cut = open(t, p[1], R, b); if (!cut) { sounds.chop([x, y, z], R, 1, w.soft, true); slivers(t, [x, y, z], [N.x, N.y, N.z], 5); return out; } } { const [lo, hi] = room(t, p[1], cut); if (cut.reach(p[1], lo, hi)) t.cover(); }
    const { i, up } = swingOf(h, t, b, cut, R), tilt = up ? .70 + .12 * random() : -(.30 + .15 * random()); cut.last = up ? 1 : -1; const size = power * sqrt(w.soft) * (1.15 + .3 * random()), deep = .30 * size * (.7 + .55 * R), wide = (.52 + .55 * R) * (.9 + .2 * random()), got = cut.bite(p, i, tilt, deep, wide, .45 + .5 * R), loose = got.volume ? cut.crumbs() : null;
    out.stuck = got.open < .15 && random() < .16; remesh(t, cut); const inside = [x, y, z], away = [N.x, N.y + (up ? .25 : -.05), N.z]; const aside = (random() < .5 ? -1 : 1) * (.45 + .5 * random());      // chips fly off to the sides, not into the face if (got.piece && got.volume > 2e-4) bits.piece(got.piece, t, b, unit(away[0] * .6 - away[2] * aside, away[1] + .3, away[2] * .6 + away[0] * aside), power); slivers(t, inside, away, 4 + floor(9 * min(1, got.volume * 120))); if (loose) slivers(t, inside, away, 6);
    out.left = cut.left = leftOf(cut); sounds.chop(inside, R, out.left, w.soft, got.open > .2); if (cut.weigh) cut.weigh(); t.knock = { at: clock, d: h.d, r: R }; for (let k = 0; k < 3; k++) if (random() < .25) dropLeaf(t); if (!t.lying && !t.falling) out.falling = check(t, cut, who); else if (cut.layers.some((l, j) => j && j < cut.ny - 1 && l.area < .10 * PI * R * R)) { sever(t, cut); out.left = 0; } return out;
  }
  /** which way a blow goes: i across the grain, straight in; from above when it lands high in the cut (up), from below when it lands low */
  function swingOf(h, t, b, cut, R) {
    const p = h.p, n = normalOf(t, p), c = middle(t.outline(p[1])); let i = [c[0] - p[0], 0, c[1] - p[2]], l = hypot(i[0], i[2]); if (l < .05) { i = [-n[0], 0, -n[2]]; l = hypot(i[0], i[2]) || 1; } i = [i[0] / l, 0, i[2] / l]; if (b) rot(qmul(b.q0, qconj(b.q)), ...h.d, O); else for (let e = 0; e < 3; e++) O[e] = h.d[e]; const m = hypot(O[0], O[2]); if (m > .3) i = unit(i[0] * .45 + O[0] / m * .55, 0, i[2] * .45 + O[2] / m * .55);
    if (!cut) return { i, up: true }; const mid = notch(cut, p, i, R); return { i, up: mid === null ? (cut.blows ? cut.last < 0 : true) : abs(p[1] - mid) < .05 ? cut.last < 0 : p[1] > mid };
  }
  const cutAt = (t, y) => t.cuts.find(c => y > c.y0 - .3 && y < c.y1 + .3 && !c.done);
  /** for the hands: will the next blow at this place come from above? h: what aim gave */
  const fromAbove = h => { const cut = h.kind === 'trunk' && cutAt(h.t, h.p[1]); return !cut || swingOf(h, h.t, h.b, cut, h.t.trunkRadius(h.p[1])).up; };
  const middle = s => { let x = 0, z = 0; for (let i = 0; i < s.length; i += 2) { x += s[i]; z += s[i + 1]; } return [x * 2 / s.length, z * 2 / s.length]; };
  /** what still holds, 0..1, at the thinnest place */
  const leftOf = c => { let a = 1; const whole = c.whole ||= c.layers.map(l => l.area); c.layers.forEach((l, j) => { if (j && j < c.ny - 1) a = min(a, l.area / (PI * c.r0 * c.r0)); }); return clamp(a, 0, 1); };
  /** height of the deepest place of the cut on this side, null if there is none */
  function notch(cut, p, i, R) { let best = .045, y = null, n = 0; const c = middle(cut.shape(p[1])), side = (p[0] - c[0]) * -i[2] + (p[2] - c[1]) * i[0], x = c[0] - i[2] * side, z = c[1] + i[0] * side; for (let j = 2; j < cut.ny - 2; j++) { const q = cut.y0 + j * cut.h; if (abs(q - p[1]) > .9 + R * .5) continue; let d = -1, s = -R * 1.25; for (; s < R; s += cut.h) { const X = x + i[0] * s, Z = z + i[2] * s; if (d < 0) { if (depth0(cut, X, q, Z) > 0) d = s; } if (d >= -R * 2 && d !== -1 && cut.value(X, q, Z) > 0) break; } const deep = d === -1 ? 0 : s - d; if (deep > best + .02) { best = deep; y = q; n = 1; } else if (y !== null && abs(deep - best) <= .02) { y = (y * n + q) / ++n; } } return y; }
  const depth0 = (c, x, y, z) => { const i = round((x - c.x0) / c.h), j = clamp(round((y - c.y0) / c.h), 0, c.ny - 1), k = round((z - c.z0) / c.h); return i < 0 || k < 0 || i >= c.nx || k >= c.nz ? -1 : c.d[i + j * c.nx + k * c.nx * c.ny]; };
  /** how far up and down the trunk a cut at y may spread before it meets another one */
  const room = (t, y, self) => { let lo = -1e9, hi = 1e9; for (const c of t.cuts) if (c !== self) { if (c.y1 <= y + .3 && c.y0 < y) lo = max(lo, c.y1); else if (c.y0 >= y - .3) hi = min(hi, c.y0); else return [0, 0]; } return [lo, hi]; };
  /** makes the block of wood round a first blow; null where there is no room for one */
  function open(t, y, R, b) {
    const half = .55 + R * .75, [lo, hi] = room(t, y), y0 = max(-.35, lo, y - half), y1 = min(hi, y + half); if (y1 - y0 < .5 || !t.k.own.trunk?.rings || t.stretches([[y0, y1]]).length > GAPS) return null;
    const cut = new Cut(q => t.outline(q), y0, y1, lite ? 40 : 54); cut.r0 = R; cut.body = b; t.cuts.push(cut);
    if (!t.solid) { const k = t.k, o = t.outline(max(y, .5)), c = middle(o), a0 = Math.atan2(o[1] - c[1], o[0] - c[0]), a1 = Math.atan2(o[3] - c[1], o[2] - c[0]), way = ((a1 - a0 + 3 * PI) % TAU) - PI > 0 ? 1 : -1, m = t.solid = site.material('cut', t.u), rep = max(1, round(k.tree.rad[0] * 1.6)); m.uniforms.pith.value.set(c[0], c[1], R); { const w = k.own.trunk, g = k.lod[0].g[0].attributes, e = w?.rings ? w.sides + 1 : 0, r = max(1, min(w.rings - 1, 5)), y0_ = g.position.getY(0), y1_ = e ? g.position.getY(r * e) : 5, v0 = g.uv.getY(0), v1 = e ? g.uv.getY(r * e) : 1, f = (v1 - v0) / (y1_ - y0_); m.uniforms.wrap.value.set(a0, way * rep, f / t.s, v0 - y0_ * f); const u = middle(t.outline(max(y, .5) + 2)); m.uniforms.lean.value.set((u[0] - c[0]) / 2, (u[1] - c[1]) / 2, max(y, .5)); } m.uniforms.tint.value.set(...(k.s.barkTint || [1, 1, 1])); m.uniforms.thick.value = t.wood.bark; m.uniforms.bark.value = barkOf(k.sp); }
    t.cover(); return cut;
  }
  /** draws what is left of the wood */
  function remesh(t, cut) { if (!cut.mesh) { cut.mesh = new THREE.Mesh(new THREE.BufferGeometry(), t.solid); cut.mesh.frustumCulled = false; cut.mesh.castShadow = !lite; cut.mesh.renderOrder = 1; F.group.add(cut.mesh); (t.rigid ||= []).push(cut.mesh); } cut.mesh.userData.body = cut.body; cut.mesh.geometry.dispose(); cut.mesh.geometry = site.shell(cut.shell(), t); t.pose(cut.mesh, cut.body); }
  const slivers = (t, p, n, many) => { for (let i = 0; i < many; i++) { const s = 4 + random() * 9, b = random() < .25, c = b ? [.13, .10, .075] : (random() < .6 ? t.wood.sap : t.wood.heart).map(v => v * v * (1 + random() * .5)); bits.add('slivers', { x: p[0], y: p[1], z: p[2], vx: n[0] * s + (random() - .5) * 6, vy: n[1] * s + random() * 7, vz: n[2] * s + (random() - .5) * 6, size: [.03 + .07 * random(), .012 + .02 * random(), .05 + .13 * random()], color: c }); } };
  const leaf = (x, y, z, spread = .3, v) => { const g = .7 + random() * .6; bits.add('leaves', { x: x + (random() - .5) * spread, y, z: z + (random() - .5) * spread, vx: v ? v.vx * .6 : 0, vy: v ? v.vy * .5 : 0, vz: v ? v.vz * .6 : 0, size: [.16, .16, .16].map(s => s * (.7 + random() * .7)), color: [.11 * g, .19 * g * (.9 + .2 * random()), .035 * g] }); }, dropLeaf = t => { const b = t.bodies[floor(random() * t.bodies.length)]; if (b.part.limb && b.rest.leaves > 1) leaf(b.bx, b.by, b.bz, 4); };

  /* ---- does it still stand */
  /** the load on the cut: the weight above it, how far it leans, and the wind in the crown */
  function load(t, cut) {
    const L = cut.load ||= (() => { let m = 0, x = 0, z = 0, a = 0, y = 0; for (const p of t.parts) { const b = t.bodies.find(b => b.part === p); if (!b.part.limb && p.b[1] - t.foot[1] < cut.y1) continue; const r = b.rest; m += r.mass; x += r.c[0] * r.mass; z += r.c[2] * r.mass; a += r.leaves; y += r.c[1] * r.leaves; } return { m, x: x / m - t.foot[0], z: z / m - t.foot[2], a, y: a ? y / a - t.foot[1] : t.height * .6 }; })();
    const W = U.WN.value, g = F.gust(t.foot[0], -t.foot[2], U.T.value), v = g * 27, push = .5 * .0024 * G * .35 * (L.a + t.height * cut.r0) * v * v; const a = Math.atan2(L.z - (cut.now?.z ?? 0), L.x - (cut.now?.x ?? 0)), odd = t.height * .014;      // no tree is as even as its drawing
    return cut.weakest(L.m * G, L.x + cos(a) * odd, L.z + sin(a) * odd, W.x * push, W.y * push, L.y);
  }
  const L_ = t => t.bodies.reduce((a, b) => a + b.rest.mass, 0) * G * t.height * .02;      // roughly what a tree leaning by a fiftieth of its height pulls
  function check(t, cut, who) { const s = load(t, cut); cut.now = s; cut.strain = s.stress / (t.wood.S * HOLDS); if (cut.strain >= 1) { fall(t, cut, s, who); return true; } return false; }

  /** the wood that is left gives way: the tree becomes many pieces and goes */
  function fall(t, cut, s, who, toward) {
    const dir = toward || s.dir, y = s.y, stub = t.trunkAt(y), [L, U_] = t.split(stub, y), above = new Set([U_]); t.spans(); for (let n = 0; n < above.size;) { n = above.size; for (const j of t.joints) if (j.state && above.has(j.a)) above.add(j.b); } for (const b of above) { free(b, true); b.hung = false; }
    // the last fibers: they bend, tear one after another, and are gone when the notch closes
    const l = s.gone ? { x: s.x, z: s.z } : cut.layers[s.layer], at = [l.x + t.foot[0], y + t.foot[1], l.z + t.foot[2]], j = makeJoint(L, U_, at, max(.03, cut.r0 * .3), t.wood, .6), ult = s.gone ? 0 : min(t.wood.S * HOLDS * s.I / s.c * .96, toward ? .35 * L_(t) : 1e99), gapAt = opening(cut, y, dir), tear = .30 + .25 * random(); j.bend = .7 / (t.wood.E * max(s.I || 1e-6, 1e-6)); const up0 = [U_.ux, U_.uy, U_.uz]; j.hinge = () => { const a = Math.acos(clamp(U_.ux * up0[0] + U_.uy * up0[1] + U_.uz * up0[2], -1, 1)); t.tilt = a; if (a > gapAt + .32) return 0; return ult * max(.06, 1 - a / tear); }; if (s.gone) j.state = 0; else t.joints.push(j);
    cut.done = true; cut.mesh && (cut.mesh.visible = false); t.rigid = (t.rigid || []).filter(m => m !== cut.mesh); cut.mesh && (F.group.remove(cut.mesh), cut.mesh.geometry.dispose()); cut.part(y, dir).forEach((g, i) => { const m = new THREE.Mesh(site.shell(g, t), t.solid); m.frustumCulled = false; m.renderOrder = 1; m.castShadow = !lite; m.userData.body = i ? U_ : L; F.group.add(m); t.rigid.push(m); });
    t.cover(); t.falling = true; t.stump = L; t.hingeJ = j; t.dir = dir; t.who = who; const push = toward ? .13 : .05; t.pushed = toward ? .16 : 0; for (const b of above) { const h = b.y - at[1]; b.vx += dir[0] * push * h; b.vz += dir[1] * push * h; b.wx += dir[1] * push; b.wz -= dir[0] * push; } world.wake(t); for (const b of above) b.hung = false; F.fell(t.of_); gather(t, dir); sounds.creak(at, 1, cut.r0); for (const d of t.waiting || []) d(t); return t;
  }
  /** how far the tree can lean before the mouth of the cut shuts on the side it falls to */
  function opening(cut, y, dir) { const c = middle(cut.shape(y)); let best = 0; for (const f of [.95, .75]) { const x = c[0] + dir[0] * cut.r0 * f, z = c[1] + dir[1] * cut.r0 * f; let n = 0; for (let q = y; q < cut.y1 && cut.value(x, q, z) <= 0; q += cut.h) n++; for (let q = y - cut.h; q > cut.y0 && cut.value(x, q, z) <= 0; q -= cut.h) n++; best = max(best, Math.atan2(n * cut.h, cut.r0 * f)); } return max(.10, best); }
  /** the trees in the way: the nearest become as real as the falling one, the others stand as posts */
  function gather(t, dir) {
    const H = t.height, x0 = t.foot[0], z0 = t.foot[2], R = t.q.k.R * t.s, near = []; for (const q of round_(x0, z0, H * 1.15)) { if (q.k.H * q.s < 13) continue; const dx = q.x - x0, dz = -q.y - z0, a = dx * dir[0] + dz * dir[1], b = abs(dx * dir[1] - dz * dir[0]), r = q.k.R * q.s; if (a < -R * .5 || b > (R + r) * .85) continue; near.push([hypot(b * 1.6, a * .5 + 6), q, b < R * .7 + r * .3]); } near.sort((a, b) => a[0] - b[0]);
    const most = lite ? 2 : 3; near.slice(0, most).forEach(([, q], i) => busyWith.push(() => { if (q.held || !(q.s > 0)) return; const n = take(q); n.neighbor = true; free(n.bodies[0], false); for (const b of n.bodies.slice(1)) free(b, true); n.boxed = false; world.loose(n); })); for (const [, q] of near.slice(most)) post(q);
  }
  function post(q) { if (world.posts.some(p => p.q_ === q)) return; const s = shapeOf(q), T = q.k.tree, h = min(T.CH || q.k.H * .5, q.k.H * .7) * q.s, r = (q.k.s.tr || .3) * q.s * (q.w ?? 1), a = [q.x, q.z, -q.y], b = makeBody({ c: [a[0], a[1] + h / 2, a[2]], a, b: [a[0], a[1] + h, a[2]], ra: r, rb: r * .7, mass: 1, along: 1, across: 1, leaves: 0 }, true); b.q_ = q; world.ends(b); Object.assign(b, { x0: q.x - r, x1: q.x + r, z0: -q.y - r, z1: -q.y + r, y0: a[1], y1: a[1] + h }); world.posts.push(b); }

  /** a trunk on the ground is cut through */
  function sever(t, cut) { let k = 1, a = Infinity; cut.layers.forEach((l, j) => { if (j && j < cut.ny - 1 && l.area < a) { a = l.area; k = j; } }); const y = cut.y0 + k * cut.h, b = t.trunkAt(y), i = cut.body, [L, U_] = t.split(i, y); t.spans(); cut.done = true; t.rigid = t.rigid.filter(m => m !== cut.mesh); F.group.remove(cut.mesh); cut.mesh.geometry.dispose(); cut.part(y, [1, 0]).forEach((g, e) => { const m = new THREE.Mesh(site.shell(g, t), t.solid); m.frustumCulled = false; m.renderOrder = 1; m.castShadow = !lite; m.userData.body = e ? U_ : L; F.group.add(m); t.rigid.push(m); }); for (const c of t.cuts) if (!c.done && (c.body === i)) c.body = c.y0 > y ? U_ : L; t.cover(); for (const b of [L, U_]) free(b, true); world.wake(t); t.quiet = 0; sounds.snap([L.bx, L.by, L.bz], cut.r0 * .5); void b; }

  /* ---- what happens in the woods, heard and seen */
  function tell(what, o) {
    if (what === 'snap' || what === 'crack') { const t = o.b.tree, p = t.world(o.b, o.at[0] - t.foot[0], o.at[1] - t.foot[1], o.at[2] - t.foot[2]); if (o.r > .05) sounds.snap(p, what === 'snap' ? o.r : o.r * .6); if (what === 'snap') { if (o.hinge) { shake(1.2, .5); slivers(t, p, [0, .6, 0], 14); const s = t.stump; world.posts.push(Object.assign(s_post(t, s), { own: t })); } else t.tear(o); } const n = floor(clamp(o.r * 14, 0, 9)); if (n) slivers(t, p, [0, .4, 0], n); t.shed(o.b, .12, leafAt); return; }
    if (what === 'hit') { const b = o, t = b.tree, e = b.rest.mass * b.hit; if (!t) return; if (e > 500) { const p = [b.x, min(b.ay, b.by), b.z]; sounds.thud(p, b.rest.mass, b.hit); const d = hypot(p[0] - camera.position.x, p[1] - camera.position.y, p[2] - camera.position.z); shake(clamp(sqrt(e) / 60, 0, 2.6) / (1 + d / 45), .7 + min(.8, e / 60000)); const n = min(lite ? 4 : 9, 1 + floor(sqrt(e) / 40)); if (min(b.ay, b.by) < site.floor(b.x, b.z) + 3) for (const [x, z] of [[b.ax, b.az], [b.bx, b.bz], [b.x, b.z]]) bits.puff(x, site.floor(x, z) + .3, z, clamp(sqrt(b.rest.mass) / 9, .7, 5), n); } if (b.hit > 7) t.shed(b, min(.12, (b.hit - 6) / 150), leafAt); return; }
    if (what === 'brush') { if (random() < .5) o.tree?.shed(o, min(.02, o.brush / 2500), leafAt); return; }
    if (what === 'still') { if (o.falling) { o.lying = true; o.landed = true; for (const b of o.bodies) if (b.im) { b.wasFree = true; } note(o); for (const d of o.done || []) d(logs.filter(l => l.tree === o.id)); o.done = []; } }
  }
  const s_post = (t, s) => { const r = t.cuts.at(-1)?.r0 * .85 || .5, y = s.part.b[1] - r * .25, b = makeBody({ c: [s.part.b[0], (s.part.a[1] + y) / 2, s.part.b[2]], a: [s.part.b[0], s.part.a[1] - 1, s.part.b[2]], b: [s.part.b[0], y, s.part.b[2]], ra: r, rb: r * .9, mass: 1, along: 1, across: 1, leaves: 0 }, true); world.ends(b); Object.assign(b, { x0: b.x - r, x1: b.x + r, z0: b.z - r, z1: b.z + r, y0: b.ay, y1: b.by + r }); return b; };
  const leafAt = (x, y, z, b) => leaf(x, y, z, 1.2, b), shake = (big, time) => { if (big > shakeBig * max(0, shakeUntil - clock) || clock > shakeUntil) { shakeBig = big; shakeUntil = clock + time; } };
  /** trunks on the ground, for people who carry wood: every whole length of trunk once, from its thick end */
  function note(t) {
    for (let i = logs.length; i--;) if (logs[i].tree === t.id) logs.splice(i, 1); const wood = b => !b.part.limb && b !== t.stump && b.im && b.rest.ra > .12, after = b => t.joints.find(j => j.a === b && j.state === 1 && j.b.part.along && wood(j.b))?.b;
    for (const b of t.bodies) { if (!wood(b) || t.joints.some(j => j.b === b && j.state === 1 && wood(j.a))) continue; const line = [b]; for (let n; (n = after(line.at(-1)));) line.push(n); const e = line.at(-1), dx = e.bx - b.ax, dy = e.by - b.ay, dz = e.bz - b.az, l = hypot(dx, dy, dz) || 1; if (l < 1) continue; logs.push({ id: b.log ||= 'log' + site.next++, tree: t.id, x: b.ax, y: -b.az, z: b.ay, dir: Math.atan2(dx, -dz) * 180 / PI, rise: Math.asin(clamp(dy / l, -1, 1)), length: l, r0: b.rest.ra, r1: e.rest.rb, kind: t.sp, still: true, bodies: line }); }
  }

  /* ---- a log as a thing of its own */
  const logMats = new Map(); /** length, r0 (thick end), r1 in feet; bare: bark stripped. Lies along +x from its thick end, a mesh in the forest's light */
  function log({ length = 12, r0 = .4, r1 = r0 * .85, kind = 'white_oak', seed = 1, bare = false, old = 0 }) {
    const w = woodOf(kind), P = [], N = [], D = [], I = [], n = lite ? 10 : 14, m = max(2, round(length / 3)), wob = (x, a) => 1 + .05 * (noise(x * .5 + seed * 7, cos(a) * 1.3, sin(a) * 1.3) - .5) * 2, skin = bare ? w.bark * 1.2 : 0, under = bare ? .03 : 0, rad = x => r0 + (r1 - r0) * x / length, sag = x => .05 * r0 * sin(x * .37 + seed); for (let k = 0; k <= m; k++) for (let i = 0; i <= n; i++) { const x = length * k / m, a = i % n / n * TAU, r = rad(x) * wob(x, a) * (1 - skin); P.push(x, cos(a) * r + sag(x), sin(a) * r); N.push(0, cos(a), sin(a)); D.push(rad(x) * skin + under); if (k && i < n) { const o = k * (n + 1) + i, q = o - n - 1; I.push(q, q + 1, o, o, q + 1, o + 1); } }
    for (const [x, s] of [[0, -1], [length, 1]]) { let was = -1; for (const f of [1, .9, .55, 0]) { const o = P.length / 3; for (let i = 0; i <= n; i++) { const a = i % n / n * TAU, r = rad(x) * wob(x, a) * (1 - skin) * f; P.push(x + s * (.10 * (1 - f) * rad(x) + .05 * rad(x) * (noise(i % n * 3, f * 9, seed) - .5)), cos(a) * r + sag(x), sin(a) * r); N.push(s, 0, 0); D.push(rad(x) * (1 - f * (1 - skin))); if (was >= 0 && i < n) s > 0 ? I.push(was + i, o + i, was + i + 1, was + i + 1, o + i, o + i + 1) : I.push(was + i, was + i + 1, o + i, was + i + 1, o + i + 1, o + i); } was = o; } }
    const g = site.shell({ position: P, normal: N, depth: D, index: I }), key = kind + bare + round(old * 4) + round(r0 * 6); let mat = logMats.get(key); if (!mat) { mat = site.material('cut', { sap: { value: new THREE.Vector3(...w.sap) }, heart: { value: new THREE.Vector3(...w.heart) }, age: { value: old } }); mat.vertexShader = mat.vertexShader.replace('p=position;', 'p=position.yxz;').replace('n=mat3(modelMatrix)*normal;', 'n=mat3(modelMatrix)*normal;'); mat.fragmentShader = mat.fragmentShader.replace('grain(r,n,dp,R)', 'grain(r,vec3(0.,ends(n),0.),dp,R)').replace('void main(){', 'varying vec3 along;float ends(vec3 n){return abs(dot(normalize(n),normalize(along)));}void main(){'); mat.vertexShader = mat.vertexShader.replace('void main(){', 'varying vec3 along;void main(){along=mat3(modelMatrix)*vec3(1.,0.,0.);'); mat.uniforms.pith.value.set(0, 0, r0); mat.uniforms.wrap.value.set(0, max(1, round(r0 * 3)), .2, 0); mat.uniforms.tint.value.set(...(F.byKey[kind]?.[0].s.barkTint || [1, 1, 1])); mat.uniforms.thick.value = w.bark; mat.uniforms.bark.value = barkOf(kind); logMats.set(key, mat); } const mesh = new THREE.Mesh(g, mat); mesh.castShadow = true; mesh.renderOrder = 1; return mesh;
  }
  /** picks a log up, or the thick end of it: that much leaves the ground and comes back as a mesh. id: from logs */
  function takeLog(id, { length = 1e9, bare } = {}) {
    const l = logs.find(l => l.id === id); if (!l) return null; const t = l.bodies[0].tree, m = log({ length: min(length, l.length), r0: l.r0, r1: l.r0 + (l.r1 - l.r0) * min(1, length / l.length), kind: t.sp, seed: site.next++, bare }); m.position.set(l.x, l.z, -l.y); m.rotation.set(0, (90 - l.dir) * PI / 180, l.rise, 'YXZ');
    let left = min(length, l.length) - .5; for (const b of l.bodies) { if (left <= 0) break; left -= hypot(b.bx - b.ax, b.by - b.ay, b.bz - b.az); hide(t, b); } world.wake(t); t.quiet = 0; note(t); return m;
  }
  function hide(t, b) { const i = b.part.i; for (const n in t.meshes) { const g = t.meshes[n].geometry, I = g.index.array, B = g.attributes.aB.array; for (let k = 0; k < I.length; k += 3) if (B[I[k] * 4] === i) I.fill(0, k, k + 3); g.index.needsUpdate = true; } for (const m of t.rigid || []) if (m.userData.body === b) m.visible = false; b.y -= 500; world.ends(b); b.im = b.ip = b.ia = 0; for (const j of t.joints) if (j.a === b || j.b === b) j.state = 0; t.upload(); }

  /* ---- for soldiers and settlers. Places in map feet */
  const near = (x, y, r, { min: a = .2, max: b = 2 } = {}) => F.nearby(x, y, r).filter(q => q.k.H > 17 && q.k.sp !== 'log' && !q.held && q.i !== undefined).map(q => ({ x: q.x, y: q.y, z: q.z, r: (q.k.s.tr || .3) * q.s * (q.w ?? 1), height: q.k.H * q.s, kind: q.k.sp, dead: q.dead, tree: q })).filter(t => t.r >= a && t.r <= b).sort((a, b) => hypot(a.x - x, a.y - y) - hypot(b.x - x, b.y - y));
  /** cuts a tree through at once and lets it fall the way asked for */
  function fell(tree, { toward = [1, 0], done, y = 2.2 } = {}) {
    const q = tree.tree || tree, t = take(q), l = hypot(...toward) || 1, d = [toward[0] / l, -toward[1] / l], R = t.trunkRadius(y), cut = t.cuts.find(c => !c.done) || open(t, y, R, t.trunkAt(y)), { nx, ny, nz, h, f, d: dep } = cut, c = middle(t.outline(y)); if (done) (t.done ||= []).push(done);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = i + j * nx + k * nx * ny; if (dep[o] <= -2 * h) continue; const x = cut.x0 + i * h - c[0], z = cut.z0 + k * h - c[1], v = cut.y0 + j * h - y, a = (x * d[0] + z * d[1]) / R, rough = (noise(x * 14, v * 3, z * 14) - .5) * .06; const front = max(-(a - .12 + rough) * R, v > 0 ? v * .75 - (a - .08) * R * .8 : -v - (a - .08) * R * .18), rear = max((a + .12 - rough) * R, v > 0 ? v * .8 - (-a - .1) * R * .55 : -v - (-a - .1) * R * .12); f[o] = min(f[o], front, rear); }
    cut.measure(0, ny); remesh(t, cut); fall(t, cut, load(t, cut), 'soldier', d); return t;
  }

  /* ---- for whoever walks here. Places in map feet */
  const lying = () => trees.filter(t => t.falling || t.landed), rod = (b, x, y, z) => { const dx = b.bx - b.ax, dy = b.by - b.ay, dz = b.bz - b.az, t = clamp(((x - b.ax) * dx + (z - b.az) * dz) / (dx * dx + dz * dz || 1), 0, 1), r = b.rest.ra + (b.rest.rb - b.rest.ra) * t, px = b.ax + dx * t, py = b.ay + dy * t, pz = b.az + dz * t; return { d: hypot(x - px, z - pz), y: py, r, t }; };
  const top = (x, y, z) => { let h = -1e9; for (const t of lying()) { if (t.boxed && t.box && (x < t.box[0] || x > t.box[1] || -y < t.box[2] || -y > t.box[3])) continue; for (const b of t.bodies) if (max(b.rest.ra, b.rest.rb) > .22) { const q = rod(b, x, 0, -y); if (q.d < q.r) { const v = q.y + sqrt(q.r * q.r - q.d * q.d); if (v <= z + 3 && v > h) h = v; } } } return h; };
  const solid = (x, y, z, r = 1) => { for (const t of trees) for (const b of t.bodies) { const big = max(b.rest.ra, b.rest.rb); if (big < .2 || x < min(b.ax, b.bx) - big - r || x > max(b.ax, b.bx) + big + r) continue; const q = rod(b, x, 0, -y); if (t.falling && b !== t.stump) { if (q.d < q.r + r && q.y + q.r > z + 1.6 && q.y - q.r < z + 5.6) return true; } else if (abs(b.by - b.ay) > .7 * hypot(b.bx - b.ax, b.by - b.ay, b.bz - b.az) ? hypot(x - b.ax, -y - b.az) < b.rest.ra + r && min(b.ay, b.by) < z + 5 && max(b.ay, b.by) > z + 1.2 : q.d < q.r + r && q.y + q.r > z + 1.6 && q.y - q.r < z + 5) return true; } return false; };
  const hits = (x, y, z, r = 1) => { let best = null; for (const t of trees) if (t.awake) for (const b of t.bodies) { if (!b.im) continue; const v = hypot(b.vx, b.vy, b.vz); if (v < 5) continue; const q = rod(b, x, 0, -y); if (q.d < q.r + r && q.y - q.r < z + 6 && q.y + q.r > z) { const e = b.rest.mass * v; if (!best || e > best.force) best = { force: e, speed: v, mass: b.rest.mass, dx: b.vx / v, dy: -b.vz / v, dz: b.vy / v }; } } return best; };

  /* ---- every frame */
  const nudge = { x: 0, y: 0, z: 0, roll: 0 }; let late = 0, told = 0;
  function update(dt) {
    dt = min(dt, .1); clock += dt; if (busyWith.length) busyWith.shift()(); const w = wind(); world.wind = w; let air = 0, ax = 0, ay = 0, az = 0;
    for (const t of trees) if (t.pushed && (t.tilt || 0) < t.pushed && t.awake) for (const b of t.bodies) if (b.im) { const h = b.y - t.foot[1]; b.vx += t.dir[0] * h * .16 * dt; b.vz += t.dir[1] * h * .16 * dt; }
    if (trees.some(t => t.awake)) { late = min(late + dt, .06); const step = 1 / 60; while (late >= step) { world.run(step, lite ? 9 : 14); late -= step; } }
    for (const t of trees) {
      if (t.awake || t.dirty) { t.dirty = t.awake; if (t.falling) t.calm = max(0, t.calm - dt * .7); t.upload(); for (const b of t.bodies) if (b.im && b.rest.leaves > 1) { const v = hypot(b.vx, b.vy, b.vz), e = b.rest.leaves * v * v; air += e; ax += b.x * e; ay += b.y * e; az += b.z * e; } }
      else if (t.neighbor && !t.falling) settle(t, dt); else if (!t.falling && t.cuts.length) stand(t, dt);
    }
    sounds.air(sqrt(air) / 900, air ? [ax / air, ay / air, az / air] : [0, 0, 0]); bits.update(dt, w); hands.update(dt); if (hands.on && !may()) reach(false); const s = max(0, shakeUntil - clock), k = min(1, s * 3) * shakeBig * .06; nudge.x = k * sin(clock * 61); nudge.y = k * sin(clock * 73 + 1); nudge.z = k * sin(clock * 67 + 2); nudge.roll = k * .12 * sin(clock * 53); if ((told += dt) > 2) { told = 0; tidy(); }
  }
  /** a cut tree that still stands: it leans a little more with every blow, shudders, and speaks up before it goes */
  function stand(t, dt) {
    const cut = t.cuts.at(-1), s = load(t, cut), u = cut.strain = s.stress / (t.wood.S * HOLDS); if (u >= 1) return void fall(t, cut, s, 'wind'); if (u > .3 && random() < dt * (.25 + 2.2 * u * u)) { sounds.creak([t.foot[0], t.foot[1] + s.y, t.foot[2]], u, cut.r0); if (u > .6) { t.knock = { at: clock, d: [s.dir[0], 0, s.dir[1]], r: cut.r0 }; slivers(t, [t.foot[0] + s.x, t.foot[1] + s.y, t.foot[2] + s.z], [0, .3, 0], 2); } }
    const lean = min(.045, 5 * s.moment * .8 / (t.wood.E * max(s.I, 1e-6))), q = clock - (t.knock?.at ?? -9), hum = q < 1.6 ? .0011 / max(.35, cut.r0) * Math.exp(-q * 3.2) * sin(q * 34) : 0; if (lean + abs(hum) < 2e-5 && !t.leaned) return; t.leaned = true; const k = t.knock?.d || [0, 0, 0], X = s.dir[1] * lean + k[2] * hum, Z = -s.dir[0] * lean - k[0] * hum, a = hypot(X, Z); if (a < 1e-6) return; const T = qAxis(X / a, 0, Z / a, a), p = [t.foot[0] + s.x, t.foot[1] + s.y, t.foot[2] + s.z];
    for (const b of t.bodies) { if (!b.part.limb && b.part.b[1] - t.foot[1] <= s.y) continue; if (!b.part.limb && b.part.a[1] - t.foot[1] < s.y) { t.half = b; } t.boxed = false; rot(T, b.rest.c[0] - p[0], b.rest.c[1] - p[1], b.rest.c[2] - p[2], O); b.x = p[0] + O[0]; b.y = p[1] + O[1]; b.z = p[2] + O[2]; b.q = qmul(T, b.q0); world.ends(b); } t.upload();
  }
  /** a tree that caught another one: once it is quiet and whole, the forest has it back */
  function settle(t, dt) { if (t.joints.some(j => j.state !== 1)) return; t.wait = (t.wait || 0) + dt; if (t.wait < 3 || trees.some(o => o.awake)) return; let off = 0; for (const b of t.bodies) off = max(off, hypot(b.x - b.rest.c[0], b.y - b.rest.c[1], b.z - b.rest.c[2])); if (off < .02) return back(t); if (trees.some(o => o !== t && o.falling && o.boxed && t.box && o.box[0] < t.box[1] && t.box[0] < o.box[1] && o.box[2] < t.box[3] && t.box[2] < o.box[3]) && off > .35) return; const k = Math.exp(-dt * 1.6); for (const b of t.bodies) { b.x = b.rest.c[0] + (b.x - b.rest.c[0]) * k; b.y = b.rest.c[1] + (b.y - b.rest.c[1]) * k; b.z = b.rest.c[2] + (b.z - b.rest.c[2]) * k; for (let i = 0; i < 4; i++) b.q[i] = b.q0[i] + (b.q[i] - b.q0[i]) * k; const l = hypot(...b.q); for (let i = 0; i < 4; i++) b.q[i] /= l; } t.upload(); }
  /** keeps the number of loose trees small: the farthest go first, and what stands whole goes back to the forest */
  function tidy() { const x = camera.position.x, z = camera.position.z, far = t => hypot(t.foot[0] - x, t.foot[2] - z); for (const t of [...trees]) if (!t.awake && far(t) > 900 && !t.keep) { if (t.falling) { for (let i = logs.length; i--;) if (logs[i].tree === t.id) logs.splice(i, 1); t.of_.held = null; t.dispose(); taken.delete(t.of_); } else back(t); } const most = lite ? 9 : 16; if (trees.length > most) { const l = trees.filter(t => !t.awake && far(t) > 160 && !t.keep).sort((a, b) => far(b) - far(a))[0]; if (l) { if (l.falling) { l.of_.held = null; l.dispose(); taken.delete(l.of_); } else back(l); } } if (!trees.some(t => t.awake)) world.posts = world.posts.filter(p => p.own); }

  /** the sound and the chips of a blow struck by somebody else, at feet on the map; the wood itself is left alone */
  const chips = (x, y, z, { size = .8, soft = 1 } = {}) => { const p = [x, z, -y], a = random() * TAU; sounds.chop(p, size, .5, soft, true); slivers({ wood: WOOD.white_oak }, p, [Math.cos(a) * .6, .5, Math.sin(a) * .6], 5); };
  const api = { group: F.group, chips, update, aim, fromAbove, strike, axe: () => makeAxe(), shake: nudge, top, solid, hits, near, fell, logs, take: takeLog, log, trees, world, sounds, bits, take_: take, setYear(y) { api.year = y; if (y > 1870) hands.on = false; }, year: land.time?.at ?? year, hands: true, get stats() { let n = 0; for (const t of trees) for (const m in t.meshes) n += t.meshes[m].geometry.index.count / 3; return { triangles: n, calls: trees.length * 2 + bits.pieces.length, trees: trees.length }; } };
  /* ---- the axe before the eye: X takes it out and puts it away, a click or the button swings it */
  const hands = api.own = new Hands(api, camera, F.group), may = () => api.hands && api.year <= 1870, canvas = renderer?.domElement; let button = null;
  const reach = on => { hands.on = on && may(); if (button) button.textContent = hands.on ? 'Put the axe away' : 'Axe'; }; api.reach = reach;
  addEventListener('keydown', e => { if (e.code === 'KeyX' && !e.repeat && may() && !/SELECT|INPUT|TEXTAREA/.test(e.target.tagName)) reach(!hands.on); });
  addEventListener('mousedown', e => { if (e.button === 0 && hands.on && may() && (document.pointerLockElement || e.target === canvas)) hands.swing(); });
  if (phone && canvas) { const mk = (text, right, act) => { const b = document.createElement('button'); b.className = 'ui'; b.textContent = text; b.style.cssText = `position:fixed;right:${right}px;bottom:118px;padding:12px 16px;border-radius:24px;border:1px solid #fff6;background:#0007;color:#fff;font:600 15px system-ui;touch-action:manipulation;z-index:5`; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); act(); }); document.body.append(b); return b; }; if (may()) { button = mk('Axe', 16, () => { reach(!hands.on); chop.hidden = !hands.on; }); const chop = mk('Chop', 16, () => hands.swing()); chop.style.bottom = '172px'; chop.hidden = true; } }
  land.felling = api; return api;
}

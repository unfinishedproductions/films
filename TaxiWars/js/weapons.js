// The things a man carries in 1928: pistols, the Tommy gun, a sawed-off shotgun, grenade, dynamite, bat and so on, built from measurements.
// Sections (search for the name): Shapes | Surfaces | Handguns | Long guns | Throwables | Clubs and knuckles | Pocket things | All of them
//
// Every model is drawn in inches in the gun's own frame and handed out in feet: the bore (or the long side) points along -z, y is up, x is to the right.
// The origin lies where the right hand closes round it. Each model also names its points: muzzle, port, left (the other hand), sight, in feet.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ============ Shapes ======================================================================================================== */
// Builders work with u = forward along the bore, v = up, w = to the right, in inches.
const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, floor } = Math;
const clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** u v w of a point set -> x y z of three.js */
const TURN = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);

/** Outlines are measured in pixels on a photograph taken square from the side: x, y of the spot that is u = 0, v = 0, pixels to the inch, and -1 where the muzzle points left. */
const traced = (x0, y0, scale, way = 1) => (...P) => P.map(([x, y, r]) => [(x - x0) * way / scale, (y0 - y) / scale, r === undefined ? undefined : r / scale]);
/** [[u, v, radius], ...] with every corner rounded by its radius */
function rounded(P, r0 = .03) {
  const O = [], n = P.length; for (let i = 0; i < n; i++) { const [x, y, r = r0] = P[i], a = P[(i + n - 1) % n], b = P[(i + 1) % n], la = hypot(a[0] - x, a[1] - y) || 1e-6, lb = hypot(b[0] - x, b[1] - y) || 1e-6, ka = min(r, la * .48) / la, kb = min(r, lb * .48) / lb;
    const p = [x + (a[0] - x) * ka, y + (a[1] - y) * ka], q = [x + (b[0] - x) * kb, y + (b[1] - y) * kb], m = r < .05 ? 2 : r < .2 ? 4 : 7; for (let j = 0; j <= m; j++) { const t = j / m, s = 1 - t; O.push([s * s * p[0] + 2 * s * t * x + t * t * q[0], s * s * p[1] + 2 * s * t * y + t * t * q[1]]); } }
  return O.filter((p, i) => { const q = O[(i + 1) % O.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
}
/** normals that run smoothly over every edge blunter than the crease and leave big faces flat (each face counts by its area) */
function soften(g, crease = .62) {
  if (g.index) g = g.toNonIndexed(); const P = g.attributes.position.array, n = P.length / 9, F = new Float32Array(n * 3), A = new Float32Array(n), at = new Map(), N = new Float32Array(P.length), lim = cos(crease);
  for (let i = 0; i < n; i++) { const o = i * 9, ax = P[o + 3] - P[o], ay = P[o + 4] - P[o + 1], az = P[o + 5] - P[o + 2], bx = P[o + 6] - P[o], by = P[o + 7] - P[o + 1], bz = P[o + 8] - P[o + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = hypot(x, y, z); A[i] = l; const k = l || 1; F[i * 3] = x / k; F[i * 3 + 1] = y / k; F[i * 3 + 2] = z / k; for (let c = 0; c < 3; c++) { const h = Math.round(P[o + c * 3] * 2e3) + '_' + Math.round(P[o + c * 3 + 1] * 2e3) + '_' + Math.round(P[o + c * 3 + 2] * 2e3); let L = at.get(h); if (!L) at.set(h, L = []); L.push(i); } }
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { const o = i * 9 + c * 3, L = at.get(Math.round(P[o] * 2e3) + '_' + Math.round(P[o + 1] * 2e3) + '_' + Math.round(P[o + 2] * 2e3)); let x = 0, y = 0, z = 0; for (const j of L) if (F[i * 3] * F[j * 3] + F[i * 3 + 1] * F[j * 3 + 1] + F[i * 3 + 2] * F[j * 3 + 2] > lim) { x += F[j * 3] * A[j]; y += F[j * 3 + 1] * A[j]; z += F[j * 3 + 2] * A[j]; } const l = hypot(x, y, z) || 1; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}

const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];      // corners of a cell, joined
/** distance to a rounded stick from a to b, radius r at a and q at b */
const stick = (u, v, w, a, b, r, q = r) => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], t = clamp(((u - a[0]) * x + (v - a[1]) * y + (w - a[2]) * z) / (x * x + y * y + z * z), 0, 1); return hypot(u - a[0] - x * t, v - a[1] - y * t, w - a[2] - z * t) - mix(r, q, t); };
/** two distances run together over k */
const melt = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };

/** A model being put together: parts of different surfaces, one mesh in the end. */
class Bench {
  constructor() { this.list = []; }
  /** g: geometry whose x y z are u v w */
  put(surface, g, at = [0, 0, 0], tilt = 0) {
    g = g.userData.round ? (g.index ? Object.assign(g.toNonIndexed(), { userData: g.userData }) : g) : Object.assign(soften(g), { userData: g.userData });
    if (tilt) g.rotateZ(tilt);
    g.translate(...at);
    const n = g.attributes.position.count, P = g.attributes.position, N = g.attributes.normal, s = SURFACE[surface], C = new Float32Array(n * 3), L = new Float32Array(n * 4), O = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      C.set(s.color, i * 3);
      // edges that a hand and a coat rub bright: only the broken edges of flat pieces, where the surface leans between side and rim
      const lean = abs(N.getZ(i)); L.set([s.rough, s.metal, s.kind, g.userData.edged ? s.wear * step(.25, .5, lean) * (1 - step(.75, .95, lean)) : 0], i * 4);
      O.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3);
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('look', new THREE.BufferAttribute(L, 4)); g.setAttribute('own', new THREE.BufferAttribute(O, 3));
    this.list.push(g); return this;
  }
  /** a flat piece cut to an outline [[u, v, corner radius], ...], w thick, edges broken by b */
  plate(surface, outline, w, { b = .04, at = 0, holes = [], fine = 2, r = .03 } = {}) {
    const S = new THREE.Shape(rounded(outline, r).map(p => new THREE.Vector2(...p))); for (const h of holes) S.holes.push(new THREE.Path(rounded(h, r).map(p => new THREE.Vector2(...p))));
    const g = new THREE.ExtrudeGeometry(S, { depth: max(.001, w - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: fine, curveSegments: 8 }); g.translate(0, 0, at - w / 2 + b); g.userData.edged = b < .1; return this.put(surface, g);
  }
  /** a slab whose sides swell: a plate with a domed back, for grips and stocks. depth(d) gives the half thickness at d = 0 (edge) to 1 (middle) */
  carved(surface, spine, { ring = 20 } = {}) {   // spine: [[u, v, half height, half width, tilt], ...] rings across a bent line
    const P = [], I = [], n = spine.length; spine.forEach(([u, v, h, w, a = 0, e = 2.4]) => { for (let i = 0; i < ring; i++) { const t = i / ring * TAU, c = cos(t), s = sin(t), y = Math.sign(c) * abs(c) ** (2 / e) * h, z = Math.sign(s) * abs(s) ** (2 / e) * w; P.push(u - y * sin(a), v + y * cos(a), z); } });
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < ring; i++) { const a = j * ring + i, b = j * ring + (i + 1) % ring, c = a + ring, d = b + ring; I.push(a, b, c, b, d, c); }
    for (const [j, way] of [[0, 1], [n - 1, 0]]) { const c = P.length / 3, S = spine[j]; P.push(S[0], S[1], 0); for (let i = 0; i < ring; i++) { const a = j * ring + i, b = j * ring + (i + 1) % ring; way ? I.push(c, b, a) : I.push(c, a, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return this.put(surface, soften(g, 1.0));
  }
  /** rings of the same number of points [[u, v, w], ...] joined to a skin, both ends closed */
  loft(surface, rings) {
    const P = [], I = [], m = rings[0].length; for (const r of rings) for (const p of r) P.push(...p); for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m, c = a + m, d = b + m; I.push(a, c, b, b, c, d); }
    const tri = THREE.ShapeUtils.triangulateShape(rings[0].map(p => new THREE.Vector2(p[2], p[1])), []); for (const [a, b, c] of tri) { I.push(a, b, c); const o = (rings.length - 1) * m; I.push(o + a, o + c, o + b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return this.put(surface, g);
  }
  /** a section [[w, v], ...] drawn out from u0 to u1 */
  bar(surface, section, u0, u1, { b = .03, fine = 2 } = {}) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(section.map(p => new THREE.Vector2(...p))), { depth: max(.001, u1 - u0 - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: fine });
    g.translate(0, 0, b); g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, u0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1)); return this.put(surface, g);
  }
  /** turned on a lathe round the line v = axis: [[u, radius], ...] */
  turned(surface, line, { v = 0, w = 0, seg = 20, tilt = 0, at = null } = {}) {
    const g = new THREE.LatheGeometry(line.map(([u, r]) => new THREE.Vector2(max(r, 1e-4), u)), seg);
    g.applyMatrix4(new THREE.Matrix4().set(0, 1, 0, 0, 1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1)); g.userData.round = true; const flat = g.toNonIndexed(); flat.userData.round = true; return this.put(surface, flat, at || [0, v, w], tilt);
  }
  /** a rod along points [[u, v, w], ...] */
  rod(surface, pts, r, { seg = 6, closed = false, flat = 1, n = pts.length * 4 } = {}) {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2] || 0)), closed, 'centripetal'), n, r, seg, closed); if (flat !== 1) { g.scale(1, 1, flat); g.computeVertexNormals(); }
    const q = g.toNonIndexed(); q.userData.round = true; return this.put(surface, q);
  }
  /** any skin r(a, t) round the u axis: f(angle, t) -> [u, radius] */
  skin(surface, f, { ring = 40, long = 20, v = 0, w = 0, tilt = 0 } = {}) {
    const P = [], I = []; for (let j = 0; j <= long; j++) for (let i = 0; i <= ring; i++) { const a = i / ring * TAU, [u, r] = f(a, j / long); P.push(u, r * cos(a), r * sin(a)); }
    for (let j = 0; j < long; j++) for (let i = 0; i < ring; i++) { const a = j * (ring + 1) + i, b = a + ring + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const q = g.toNonIndexed(); q.userData.round = true; return this.put(surface, q, [0, v, w], tilt);
  }
  /** a soft body given by a distance function f(u, v, w): the skin where f = 0, found cell by cell and smoothed */
  flesh(surface, f, [u0, v0, w0], [u1, v1, w1], h) {
    const a = Math.ceil((u1 - u0) / h) + 1, b = Math.ceil((v1 - v0) / h) + 1, c = Math.ceil((w1 - w0) / h) + 1, D = new Float32Array(a * b * c), id = new Int32Array(a * b * c).fill(-1), at = (i, j, k) => (k * b + j) * a + i, P = [], I = [];
    for (let k = 0; k < c; k++) for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) D[at(i, j, k)] = f(u0 + i * h, v0 + j * h, w0 + k * h);
    for (let k = 0; k < c - 1; k++) for (let j = 0; j < b - 1; j++) for (let i = 0; i < a - 1; i++) { let n = 0, x = 0, y = 0, z = 0; for (const [p, q] of EDGES) { const d0 = D[at(i + (p & 1), j + (p >> 1 & 1), k + (p >> 2))], d1 = D[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (d0 < 0 === d1 < 0) continue; const t = d0 / (d0 - d1); n++; x += mix(p & 1, q & 1, t); y += mix(p >> 1 & 1, q >> 1 & 1, t); z += mix(p >> 2, q >> 2, t); } if (n) { id[at(i, j, k)] = P.length / 3; P.push(u0 + (i + x / n) * h, v0 + (j + y / n) * h, w0 + (k + z / n) * h); } }
    for (let k = 1; k < c - 1; k++) for (let j = 1; j < b - 1; j++) for (let i = 1; i < a - 1; i++) { const s = D[at(i, j, k)] < 0; for (const [e, o, q] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) { if (D[at(i + e[0], j + e[1], k + e[2])] < 0 === s) continue; const A = id[at(i - o[0] - q[0], j - o[1] - q[1], k - o[2] - q[2])], B = id[at(i - q[0], j - q[1], k - q[2])], C = id[at(i, j, k)], E = id[at(i - o[0], j - o[1], k - o[2])]; if (min(A, B, C, E) < 0) continue; s ? I.push(A, B, C, A, C, E) : I.push(A, C, B, A, E, C); } }
    const N = [], e = h * .7; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], n = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = hypot(...n) || 1; N.push(n[0] / l, n[1] / l, n[2] / l); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.userData.round = true; return this.put(surface, g);
  }
  ball(surface, r, at, squash = [1, 1, 1], seg = 12) { const g = new THREE.SphereGeometry(r, seg, max(6, seg >> 1)); g.scale(...squash); const q = g.toNonIndexed(); q.userData.round = true; return this.put(surface, q, at); }
  /** a screw head with its slot */
  screw(u, v, w, r = .11) { const s = Math.sign(w) || 1, g = new THREE.CylinderGeometry(r, r * 1.05, .05, 12); g.rotateX(Math.PI / 2); this.put('steel', g, [u, v, w]); const q = new THREE.BoxGeometry(r * 1.7, .028, .02); q.rotateZ(u * 5 + v * 3); return this.put('dark', q, [u, v, w + s * .022]); }
  /** all parts as one geometry in feet, moved so that `grip` [u, v] is the origin */
  done(grip = [0, 0]) { const g = mergeGeometries(this.list); g.translate(-grip[0], -grip[1], 0); g.applyMatrix4(TURN); g.scale(1 / 12, 1 / 12, 1 / 12); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
/** a point given in inches as the builders use it -> feet in the finished model */
const point = (grip, u, v, w = 0) => new THREE.Vector3(w, v - grip[1], -(u - grip[0])).divideScalar(12);
/** a rounded box section, w wide, from v0 to v1, the top corners cut by rt and the bottom ones by rb */
function section(w, v0, v1, rt, rb = rt, n = 4) {
  const P = [], h = w / 2, arc = (cx, cy, r, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + i / n * Math.PI / 2; P.push([cx + r * cos(a), cy + r * sin(a)]); } };
  arc(h - rt, v1 - rt, rt, 0); arc(-h + rt, v1 - rt, rt, Math.PI / 2); arc(-h + rb, v0 + rb, rb, Math.PI); arc(h - rb, v0 + rb, rb, Math.PI * 1.5); return P;
}

/* ============ Surfaces ====================================================================================================== */
const hex = h => new THREE.Color(h).toArray();       // sRGB in, linear out
// kind: 0 plain, 1 walnut or ash, 2 checkered, 3 leather, 4 paper, 5 glass, 6 cast iron, 7 cloth, 8 phosphor and embers
const SURFACE = {
  blued: { color: hex(0x42454b), rough: .34, metal: 1, kind: 0, wear: .75 }, steel: { color: hex(0x8d8f92), rough: .36, metal: 1, kind: 0, wear: .3 }, dark: { color: hex(0x17181a), rough: .7, metal: .5, kind: 0, wear: 0 },
  case: { color: hex(0x77726c), rough: .42, metal: 1, kind: 0, wear: .4 }, brass: { color: hex(0xc79a4b), rough: .34, metal: 1, kind: 0, wear: .5 }, nickel: { color: hex(0xcfcac0), rough: .2, metal: 1, kind: 0, wear: .1 }, silver: { color: hex(0xd8d4cc), rough: .26, metal: 1, kind: 0, wear: .1 },
  walnut: { color: hex(0x75492b), rough: .40, metal: 0, kind: 1, wear: .35 }, ash: { color: hex(0xc79a62), rough: .5, metal: 0, kind: 1, wear: .1 }, rubber: { color: hex(0x1d1b1a), rough: .55, metal: 0, kind: 2, wear: .25 }, checker: { color: hex(0x5d3820), rough: .55, metal: 0, kind: 2, wear: .3 },
  leather: { color: hex(0x3a2417), rough: .6, metal: 0, kind: 3, wear: .4 }, tape: { color: hex(0x4a4038), rough: .9, metal: 0, kind: 7, wear: 0 }, paper: { color: hex(0xb98f5c), rough: .8, metal: 0, kind: 4, wear: .1 }, cord: { color: hex(0xb7a27c), rough: .95, metal: 0, kind: 7, wear: 0 }, fuse: { color: hex(0x8b8478), rough: .95, metal: 0, kind: 7, wear: 0 },
  skin: { color: hex(0xb87d5c), rough: .5, metal: 0, kind: 9, wear: 0 }, linen: { color: hex(0xd9d5ca), rough: .85, metal: 0, kind: 7, wear: 0 }, wool: { color: hex(0x33363c), rough: .95, metal: 0, kind: 7, wear: 0 },
  iron: { color: hex(0x4a4a42), rough: .62, metal: .75, kind: 6, wear: .5 }, glass: { color: hex(0x3d5a3f), rough: .08, metal: 0, kind: 5, wear: 0 }, spirit: { color: hex(0xb8862e), rough: .1, metal: 0, kind: 5, wear: 0 }, rag: { color: hex(0xb9ac93), rough: .95, metal: 0, kind: 7, wear: 0 }, cork: { color: hex(0xa27a4d), rough: .9, metal: 0, kind: 4, wear: 0 }, label: { color: hex(0xd9cba6), rough: .8, metal: 0, kind: 4, wear: 0 },
};
/**
 * One material for all of them: roughness, metal and grain come from the model. The game has no reflection picture, so polished steel mirrors a small sky worked out
 * here: ground below, a bright line at the horizon, sky above, and the sun. light: { up, down, sun, sunColor } are the game's own uniforms, so it follows the hour.
 */
function weaponMaterial(light) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide }); m.name = 'weapons';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { wUp: light.up, wDown: light.down, wSun: light.sun, wSunColor: light.sunColor });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 look; attribute vec3 own; varying vec4 vLook; varying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vLook = look; vOwn = own;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vLook; varying vec3 vOwn; uniform vec3 wUp, wDown, wSun, wSunColor;
      float wh(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float wn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y), mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      vec3 wSky(vec3 r, float rough) { float b = .06 + rough * .7, t = smoothstep(-b, b, r.y); vec3 up = mix(wUp, vec3(dot(wUp, vec3(.3, .6, .1))), .55); vec3 c = mix(wDown * .55, up * (1.2 - .35 * clamp(r.y, 0., 1.)), t); c += up * .9 * exp(-abs(r.y) / (.05 + rough * .3)) * (1. - rough) * .6; return c; }
      float wR, wM;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float k = vLook.z, fine = 1. - smoothstep(.03, .16, fwidth(vOwn.x) + fwidth(vOwn.y) + fwidth(vOwn.z)); wR = vLook.x; wM = vLook.y;
          float big = wn(vOwn * 1.3), grit = wn(vOwn * 34.);
          if (k < .5) { float scratch = smoothstep(.80, .98, wn(vec3(vOwn.x * 1.6, vOwn.y * 42., vOwn.z * 9.))) * fine; diffuseColor.rgb *= .9 + .2 * big; wR += (big - .5) * .14 + scratch * .1; float rub = vLook.w * smoothstep(.2, .7, big * .8 + grit * .15); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.44, .42, .40), clamp(rub * .8 + scratch * .12, 0., 1.)); }
          else if (k < 1.5) { float bend = wn(vOwn * vec3(.9, .9, .28)) * 1.5 + wn(vOwn * vec3(2.2, 2.2, .5) + 3.) * .4, ring = fract(length(vec2(vOwn.y * 1.1 + 2.4, vOwn.x + .7)) * 6.5 + bend * 2.2 + vOwn.z * .05), late = smoothstep(.45, .93, ring) * (1. - smoothstep(.95, 1., ring));      // growth rings cut lengthwise, dark pores, fine fibers
            float fiber = wn(vec3(vOwn.x * 34., vOwn.y * 34., vOwn.z * 1.3)), pore = smoothstep(.70, .86, wn(vec3(vOwn.x * 58., vOwn.y * 58., vOwn.z * 4.5))) * fine; diffuseColor.rgb *= mix(vec3(1.32, 1.24, 1.12), vec3(.62, .54, .48), late * .42) * (.66 + .62 * fiber) * (1. - .55 * pore); diffuseColor.rgb *= .84 + .32 * big; wR += .10 * fiber + .12 * pore; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .55, .6 * smoothstep(.64, .9, wn(vOwn * 2.3 + 7.))); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.45, vLook.w * .5); }
          else if (k < 2.5) { vec2 q = mat2(.94, .34, -.94, .34) * vOwn.xy * 12.; vec2 c = abs(fract(q) - .5); float dia = min(c.x, c.y); diffuseColor.rgb *= mix(.95, .42 + 2.2 * dia, fine); wR += .15 * (1. - fine); }
          else if (k < 3.5) { float c = wn(vOwn * 16.) * .6 + wn(vOwn * 40.) * .4; diffuseColor.rgb *= .75 + .5 * c; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7, vLook.w * .6); wR += .2 * (c - .5); }
          else if (k < 4.5) diffuseColor.rgb *= .82 + .3 * wn(vOwn * vec3(2., 9., 9.)) + .1 * (grit - .5);
          else if (k > 5.5 && k < 6.5) { float rust = smoothstep(.58, .86, wn(vOwn * 3.) * .55 + wn(vOwn * 9.) * .35 + grit * .12); diffuseColor.rgb = mix(diffuseColor.rgb * (.85 + .3 * grit), vec3(.12, .075, .045), rust * .6); wM *= 1. - rust * .8; wR += rust * .25; float rub = vLook.w; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.35), rub * .5); }
          else if (k > 6.5 && k < 7.5) { float weave = sin(vOwn.x * 70.) * sin((vOwn.y + vOwn.z) * 70.); diffuseColor.rgb *= .85 + .3 * big + .1 * weave * fine; }
          else if (k > 8.5) { diffuseColor.rgb *= vec3(1.) + vec3(.10, -.02, -.04) * (big - .5) * 2.; diffuseColor.rgb *= .94 + .1 * wn(vOwn * 22.); wR += .12 * (grit - .5); }
          wR = clamp(wR, .06, 1.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wM;')
      .replace('#include <opaque_fragment>', `{ vec3 vd = normalize(vViewPosition), nn = normalize(normal), rr = inverseTransformDirection(reflect(-vd, nn), viewMatrix); float f = pow(1. - clamp(dot(nn, vd), 0., 1.), 5.); vec3 F0 = mix(vec3(vLook.z > 4.5 && vLook.z < 5.5 ? .08 : .04), diffuseColor.rgb, wM), F = F0 + (max(vec3(1. - wR), F0) - F0) * f; vec3 sky = wSky(rr, wR); float sd = max(dot(rr, wSun), 0.); sky += wSunColor * pow(sd, mix(220., 6., wR)) * mix(1.4, .05, sqrt(wR)); outgoingLight += sky * F * (wM > .3 ? 1. : 1. - wR * .8); if (vLook.z > 7.5 && vLook.z < 8.5) outgoingLight = diffuseColor.rgb * 6.; }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'weapons-2'; return m;
}

/* ============ Handguns ====================================================================================================== */
/** Colt Police Positive Special in .38, 4 inch barrel, 8.75 in long, traced from a side photograph (muzzle left, 136 pixels to the inch). */
function revolver() {
  const B = new Bench(), T = traced(765, 88, 136, -1), CY = -.49, R = .70, U = x => (765 - x) / 136;
  B.turned('blued', [[U(530), .26], [U(446), .285], [U(430), .285], [U(40), .272], [U(16), .262], [U(10), .235], [U(10), .20], [U(14), .182], [U(40), .178]], { seg: 28 }); B.turned('dark', [[U(40), .178], [U(60), 0]], { seg: 16 });
  B.plate('blued', T([125, 52], [108, 26, 8], [82, 9, 10], [48, 10, 12], [15, 46, 6], [15, 56]), .085, { b: .012, fine: 1 }); B.plate('blued', T([150, 52], [118, 44], [16, 47], [16, 58], [150, 58]), .17, { b: .02, fine: 1 });
  // frame with the window for the cylinder
  B.plate('blued', T([438, 50, 4], [498, 31, 12], [800, 36, 10], [816, 60, 6], [850, 100, 10], [885, 126, 16], [930, 153, 20], [988, 168, 24], [1016, 196, 14], [1024, 246, 10], [1010, 330, 20], [940, 348, 10], [905, 326, 14], [872, 317, 14], [846, 320, 12], [826, 340, 8], [806, 336, 6], [784, 310, 14], [600, 308, 16], [578, 340, 6], [562, 330, 10], [546, 310, 8], [476, 309, 5], [470, 250, 6], [452, 196, 14], [438, 130, 8]), .60, { b: .07, fine: 3, holes: [T([530, 58, 10], [766, 58, 8], [766, 258, 8], [530, 258, 8])] });
  B.plate('blued', T([446, 124], [530, 124], [530, 250], [478, 250], [462, 196, 10], [446, 150]), .74, { b: .09, fine: 3 }); B.plate('dark', T([500, 28], [790, 33], [790, 36], [500, 31]), .10, { b: 0 });
  // cylinder: six flutes, six chambers, the notches and the ratchet
  B.skin('blued', (a, t) => { const u = U(754) + t * (U(536) - U(754)), f = max(0, cos(a * 6)), start = U(712) + (1 - f) * .22, flute = Math.sqrt(max(0, f - .28)) * step(start, start + .10, u) * .125, end = Math.sqrt(min(1, min(t, 1 - t) / .035)); return [u, R - flute - .045 * (1 - end)]; }, { ring: 72, long: 18, v: CY });
  for (const x of [754, 536]) { const g = new THREE.CircleGeometry(R - .045, 48); g.rotateY(x > 600 ? -Math.PI / 2 : Math.PI / 2); B.put('blued', g, [U(x), CY, 0]); }
  for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * TAU, v = CY + cos(a) * .435, w = sin(a) * .435; B.turned('dark', [[U(560), .182], [U(535.6), .182], [U(535.4), 0]], { v, w, seg: 16 }); B.turned('brass', [[U(762), 0], [U(762), .20], [U(760), .212], [U(754), .212]], { v, w, seg: 18 }); B.turned('steel', [[U(762.5), 0], [U(762.5), .085], [U(762), .088]], { v, w, seg: 12 }); B.turned('case', [[U(562), .178], [U(550), .15], [U(543), .09], [U(540), 0]], { v, w, seg: 14 }); const g = new THREE.BoxGeometry(.075, .07, .12); g.rotateX(a - Math.PI / 6); B.put('dark', g, [U(738), CY + cos(a - Math.PI / 6) * (R - .02), sin(a - Math.PI / 6) * (R - .02)]); }
  // ejector rod with its knurled end, thumb latch, screws
  B.turned('blued', [[U(535), .10], [U(326), .068], [U(326), .12], [U(320), .128], [U(262), .128], [U(255), .11], [U(254), 0]], { v: (88 - 149) / 136, seg: 20 }); B.plate('blued', T([772, 134, 6], [800, 134, 8], [806, 176, 8], [776, 184, 6]), .16, { b: .04, at: .34 }); B.ball('blued', .15, [U(832), (88 - 157) / 136, .37], [1, 1, .75], 14); B.turned('blued', [[U(832), .09], [U(800), .10]], { v: (88 - 157) / 136, w: .37, seg: 12 });
  B.screw(U(698), (88 - 285) / 136, .305, .10); B.screw(U(980), (88 - 208) / 136, .305, .11); B.screw(U(860), (88 - 290) / 136, -.305, .10); B.screw(U(698), (88 - 285) / 136, -.305, .08);
  // hammer, trigger, guard
  B.plate('case', T([812, 100], [806, 62, 6], [818, 54, 6], [866, 62, 14], [905, 62, 8], [934, 53, 4], [943, 66, 5], [908, 92, 16], [886, 116, 14], [900, 150, 10], [850, 160]), .25, { b: .035 }); for (let i = 0; i < 5; i++) { const g = new THREE.BoxGeometry(.03, .02, .24); B.put('dark', g, [U(912 + i * 6), (88 - 60 + i * 2) / 136 + .012, 0]); }
  B.plate('case', T([686, 300], [776, 300], [764, 326, 10], [744, 346, 14], [742, 384, 20], [716, 418, 22], [672, 441, 10], [650, 434, 6], [676, 414, 20], [704, 386, 26], [708, 346, 16]), .26, { b: .06, fine: 3 });
  B.rod('blued', T([570, 322], [580, 372], [604, 414], [650, 446], [712, 461], [772, 450], [806, 414], [820, 368], [826, 326]).map(p => [p[0], p[1], 0]), .062, { flat: 2.6, seg: 10, n: 40 });
  // hard rubber grips
  const G = [[916, 278, 24], [944, 244, 22], [986, 234, 26], [1032, 246, 18], [1066, 296, 40], [1122, 364, 50], [1160, 450, 60], [1184, 540, 60], [1203, 652, 8], [1196, 663, 5], [954, 659, 8], [945, 638, 12], [968, 588, 40], [976, 505, 60], [970, 424, 50], [944, 362, 40], [920, 324, 20]];
  B.plate('blued', T(...G.map(([x, y, r]) => [x + (x > 1000 ? 3 : 0), y - 2, r])), .42, { b: .05 }); for (const s of [-1, 1]) { B.plate('rubber', T(...G), .44, { b: .20, at: s * .33, fine: 5 }); const g = new THREE.CylinderGeometry(.27, .275, .03, 26); g.rotateX(Math.PI / 2); g.userData.round = false; B.put('nickel', g, [U(982), (88 - 305) / 136, s * .555]); B.screw(U(1055), (88 - 470) / 136, s * .56, .12); }
  const grip = [U(1010), (88 - 400) / 136]; return { geometry: B.done(grip), points: { muzzle: point(grip, U(8), 0), port: point(grip, U(640), .3), left: point(grip, U(1000), (88 - 440) / 136, -.6), sight: point(grip, U(790), .44) } };
}
/** Colt Government Model of 1911, .45 automatic, 8.5 in long, traced from a side photograph (muzzle right, 126 pixels to the inch). */
function automatic() {
  const B = new Bench(), T = traced(162, 125, 126), U = x => (x - 162) / 126, V = y => (125 - y) / 126;
  // slide: one section drawn along, its back cut on the slant, the ejection opening let into the top right
  { const ring = (x, { cut = false, low = V(190), w = .455, slant = 0, top = V(67) } = {}) => { const O = [], r = .30, n = 9; O.push([w, low], [w, V(112)]); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; O.push([cos(a) * w * (1 - .0), mix(V(112), top, Math.pow(sin(a), .62))]); } O.push([-w, V(112)], [-w, low]); return O.map(([a, v]) => { if (cut && a > -.16) v = min(v, V(106)); return [U(x) + slant * (v - low) / (V(67) - low) * .22, v, a]; }); };
    B.loft('blued', [ring(163, { slant: 1, w: .44 }), ring(167, { slant: 1 }), ring(488), ring(500), ring(520, { cut: true }), ring(640, { cut: true }), ring(656), ring(1040), ring(1098), ring(1112, { w: .44, top: V(71) })].reverse().map(r => r)); }
  B.turned('steel', [[U(506), .27], [U(506), .335], [U(652), .335], [U(652), .27]], { seg: 28 }); B.turned('dark', [[U(500), .30], [U(660), .30]], { seg: 20 });
  // the round spring housing under the nose, dust cover of the frame
  B.loft('blued', [885, 890, 1105, 1113].map((x, k) => section(k === 0 || k === 3 ? .74 : .80, V(k === 3 ? 249 : 252), V(150), .02, .34, 7).map(([w, v]) => [U(x) + (k === 0 ? (v - V(252)) * .18 : 0), v, w])).reverse());
  B.loft('blued', [640, 660, 890, 897].map((x, k) => section(k === 3 ? .84 : .90, V(k === 0 ? 214 : 259), V(191), .02, k === 0 ? .10 : .34, 7).map(([w, v]) => [U(x), v, w])).reverse());
  for (let i = 0; i < 21; i++) for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(.026, .70, .03); B.put('dark', g, [U(237 + i * 7.7), V(144), s * .452]); }
  // sights, barrel bushing, plug
  B.plate('blued', T([1056, 71], [1066, 62, 5], [1104, 65, 5], [1112, 71]), .075, { b: .01, fine: 1 }); B.plate('blued', T([238, 70], [240, 56, 3], [252, 45, 3], [262, 46, 3], [274, 70]), .44, { b: .03 }); B.plate('dark', T([244, 44], [264, 44], [264, 56], [244, 56]), .07, { b: 0 });
  B.turned('steel', [[U(1100), .345], [U(1119), .34], [U(1122), .32], [U(1122), .288]], { seg: 28 }); B.turned('steel', [[U(1110), .286], [U(1127), .282], [U(1129), .262], [U(1129), .235], [U(1124), .226]], { seg: 28 }); B.turned('dark', [[U(1124), .226], [U(1090), .222], [U(1090), 0]], { seg: 18 }); B.turned('steel', [[U(1110), .22], [U(1123), .22], [U(1125), .20], [U(1125), 0]], { v: V(215), seg: 20 });
  // frame, tang and grip straps
  B.plate('blued', T([160, 191], [896, 191], [896, 200, 0], [664, 200, 4], [655, 250, 20], [640, 266, 12], [560, 262, 20], [500, 254, 30], [452, 282, 34], [436, 336, 30], [438, 384, 18], [410, 412, 30], [386, 462, 60], [300, 716, 8], [286, 724, 6], [262, 722, 6], [36, 690, 8], [33, 676, 8], [62, 620, 20], [126, 448, 20], [176, 340, 60], [166, 300, 40], [140, 280, 20], [84, 262, 10], [80, 238, 12], [130, 226, 20], [150, 208, 14]), .74, { b: .05, fine: 3 });
  B.plate('blued', T([64, 262, 8], [56, 246, 8], [66, 234, 8], [110, 228, 14], [160, 240, 20], [190, 300, 30], [186, 360, 60], [150, 446, 8], [120, 448, 6], [128, 420, 14], [156, 352, 50], [148, 302, 40], [120, 280, 20], [84, 268, 12]), .50, { b: .10, fine: 3 });      // tang of the grip safety
  B.rod('blued', T([652, 250], [644, 300], [628, 352], [596, 384], [540, 396], [480, 394], [436, 388]).map(p => [p[0], p[1], 0]), .072, { flat: 2.4, seg: 10, n: 36 }); B.plate('blued', T([478, 270, 20], [520, 270, 6], [508, 300, 20], [510, 350, 20], [532, 382, 5], [522, 388, 5], [470, 382, 14], [452, 340, 20], [456, 300, 20]), .32, { b: .05, fine: 3 });
  B.plate('blued', T([176, 160], [182, 98, 6], [150, 100, 14], [118, 86, 8], [100, 92, 5], [100, 100, 5], [130, 118, 10], [150, 146, 14], [152, 180]), .27, { b: .04 }); for (let i = 0; i < 5; i++) B.put('dark', new THREE.BoxGeometry(.022, .02, .24), [U(106 + i * 7), V(88 + i * 1.5), 0]);
  // slide stop, thumb safety and catch on the left, pins on the right
  B.plate('blued', T([500, 186, 4], [690, 184, 6], [700, 198, 6], [660, 208, 6], [560, 204, 8], [548, 232, 8], [530, 232, 6]), .10, { b: .025, at: -.41 }); B.plate('blued', T([190, 196, 6], [300, 188, 6], [312, 198, 5], [300, 208, 5], [240, 212, 8], [212, 246, 10], [186, 244, 8]), .12, { b: .03, at: -.41 });
  for (const [x, y, r, s] of [[561, 220, .095, 1], [129, 246, .07, 1], [180, 218, .065, 1], [227, 252, .05, 1], [79, 681, .08, 1], [412, 360, .11, -1], [79, 681, .08, -1], [129, 246, .07, -1]]) { const g = new THREE.CylinderGeometry(r * .8, r, .05, 16); g.rotateX(s * Math.PI / 2); B.put('steel', g, [U(x), V(y), s * .385]); }
  B.plate('dark', T([364, 350, 14], [384, 340, 14], [426, 348, 14], [424, 372, 14], [384, 366, 14], [366, 360, 8]), .03, { b: 0, at: .375 }); B.screw(U(413), V(361), .385, .08); B.plate('steel', T([46, 690], [262, 722], [312, 730], [310, 739], [260, 734], [44, 700]), .54, { b: .02, fine: 1 }); B.rod('steel', T([52, 700], [46, 716], [54, 726], [60, 714]).map((p, i) => [p[0], p[1], 0]), .035);
  // walnut grips: checkered, with the plain diamond round each screw
  const G = [[258, 212, 16], [312, 204, 40], [404, 234, 14], [398, 270, 30], [366, 330, 30], [360, 380, 30], [250, 712, 12], [238, 718, 10], [96, 694, 14], [76, 642, 12], [140, 480, 60], [212, 300, 80]]; for (const s of [-1, 1]) { B.plate('checker', T(...G), .22, { b: .13, at: s * .42, fine: 4 }); for (const [x, y, k] of [[310, 270, 1], [171, 642, -1]]) { B.plate('walnut', T([x, y - 56 * (k > 0 ? .8 : 1.6), 6], [x + 40, y + 4 * k, 18], [x - 36, y + 98 * k * (k > 0 ? 1 : .55), 6], [x - 36, y - 2 * k, 18]), .03, { b: .008, fine: 1, at: s * .545 }); B.screw(U(x), V(y), s * .562, .135); } }
  const grip = [U(240), V(430)]; return { geometry: B.done(grip), points: { muzzle: point(grip, U(1130), 0), port: point(grip, U(580), .3, .4), left: point(grip, U(250), V(470), -.6), sight: point(grip, U(250), V(48)) } };
}

/* ============ Long guns ===================================================================================================== */
/** Thompson submachine gun, model of 1921 with the 50 round drum and the Cutts compensator, 33.7 in. Traced from two side photographs (muzzle right, 34.2 pixels to the inch). */
function tommy() {
  const B = new Bench(), T = traced(345, 80, 34.2), U = x => (x - 345) / 34.2, V = y => (80 - y) / 34.2;
  B.loft('blued', [[346, .94], [349, 1], [664, 1], [667, 1]].map(([x, k]) => section(1.28 * k, V(123), V(64) - (1 - k) * .2, .20, .03, 5).map(([w, v]) => [U(x), v, w])).reverse()); B.loft('blued', [667, 752].map(x => section(1.28, V(112), V(82), .02, .03, 5).map(([w, v]) => [U(x), v, w])).reverse()); B.loft('blued', [667, 752].map(x => section(.62, V(100), V(64), .05, .02, 5).map(([w, v]) => [U(x), v, w - .33])).reverse()); B.loft('blued', [[750, 1], [784, 1], [788, .94]].map(([x, k]) => section(1.28 * k, V(113), V(65), .22, .1, 5).map(([w, v]) => [U(x), v, w])).reverse());
  B.turned('steel', [[U(672), .24], [U(748), .24]], { v: V(76), w: .12, seg: 16 }); B.plate('dark', T([470, 63.6], [664, 63.6], [664, 62.6], [470, 62.6]), .24, { b: 0 });
  // cocking knob: a ball with the sighting slot
  B.turned('blued', [[-.05, .16], [.16, .15], [.20, .26], [.34, .30], [.52, .30], [.62, .24], [.64, 0]], { at: [U(657), V(64), 0], tilt: Math.PI / 2, seg: 20 }); B.put('dark', new THREE.BoxGeometry(.7, .16, .10), [U(657), V(45), 0]);
  // Lyman sight
  for (const s of [-1, 1]) B.plate('blued', T([356, 66], [358, 44, 5], [366, 38, 6], [430, 38, 7], [440, 52, 5], [444, 66]), .10, { b: .025, at: s * .30, holes: [T([372, 46, 3], [424, 46, 3], [428, 58, 3], [368, 58, 3])] }); B.plate('blued', T([356, 67], [444, 67], [444, 58], [356, 58]), .66, { b: .03 }); B.plate('steel', T([376, 57], [430, 57], [430, 52], [376, 52]), .34, { b: .02, fine: 1 }); B.plate('blued', T([354, 66], [360, 66], [360, 40], [354, 40]), .5, { b: .02, fine: 1 });
  B.plate('blued', T([330, 68, 4], [347, 66], [347, 122], [334, 118, 4]), .5, { b: .04 }); B.ball('blued', .10, [U(331), V(88), 0]);
  // barrel: 29 cooling fins, plain part, front sight, compensator with its four slots
  { const L = [[U(786), .33]]; for (let i = 0; i < 29; i++) { const u = U(791 + i * 6.55), r = mix(.44, .36, i / 28), k = mix(.30, .275, i / 28); L.push([u, k], [u + .025, r], [u + .09, r], [u + .115, k]); } L.push([U(984), .30], [U(1108), .265]); B.turned('blued', L, { seg: 18 }); }
  B.turned('blued', [[U(1106), .27], [U(1107), .36], [U(1110), .38], [U(1176), .38], [U(1184), .35], [U(1186), .30], [U(1185), .24]], { seg: 28 }); B.turned('dark', [[U(1185), .24], [U(1170), .225], [U(1170), 0]], { seg: 16 }); for (let i = 0; i < 4; i++) B.plate('dark', T([1130 + i * 13, 66], [1135 + i * 13, 66], [1135 + i * 13, 74], [1130 + i * 13, 74]), .50, { b: 0 });
  B.plate('blued', T([1108, 70], [1110, 54, 3], [1118, 45, 4], [1126, 47, 4], [1124, 58, 4], [1128, 70]), .10, { b: .015, fine: 1 });
  // lower frame, trigger, guard, the two levers
  B.plate('blued', T([345, 122], [668, 122], [668, 187, 3], [588, 187, 4], [596, 172, 10], [600, 154, 12], [510, 142, 8], [456, 128, 6], [345, 126]), 1.12, { b: .06, fine: 3, holes: [T([612, 156, 10], [640, 152, 12], [656, 164, 10], [652, 180, 8], [618, 181, 8], [606, 170, 8])] }); B.plate('case', T([612, 150], [624, 150], [620, 164, 6], [628, 178, 4], [622, 180, 4], [612, 168, 8]), .28, { b: .04 });
  for (const [x, y, dx] of [[521, 129, 0], [596, 131, 26]]) { const g = new THREE.CylinderGeometry(.17, .19, .16, 20); g.rotateX(Math.PI / 2); B.put('blued', g, [U(x), V(y), .60]); if (dx) B.plate('blued', T([x, y - 4, 3], [x + dx, y - 7, 3], [x + dx, y - 1, 3], [x, y + 4, 3]), .10, { b: .03, at: .67 }); } B.plate('blued', T([540, 134, 4], [580, 126, 4], [612, 128, 4], [610, 136, 4], [560, 140, 4]), .06, { b: .02, at: .57 }); B.screw(U(626), V(128), .57, .10); B.screw(U(654), V(140), .57, .10);
  // drum: its flat faces look fore and aft; pressed rim, raised lugs, the winding key in front
  { const u = U(692), D = 1.95, R = 3.12, v = -3.45; B.turned('blued', [[u - D / 2, 0], [u - D / 2, 1.05], [u - D / 2 - .04, 1.10], [u - D / 2 - .04, 1.55], [u - D / 2, 1.62], [u - D / 2, R - .16], [u - D / 2 + .05, R - .05], [u - D / 2 + .14, R], [u - .06, R], [u - .04, R - .035], [u + .04, R - .035], [u + .06, R], [u + D / 2 - .14, R], [u + D / 2 - .05, R - .05], [u + D / 2, R - .16], [u + D / 2, 1.62], [u + D / 2 + .04, 1.55], [u + D / 2 + .04, 1.1], [u + D / 2, 1.05], [u + D / 2, 0]], { v, seg: 64 });
    for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * TAU, g = new THREE.BoxGeometry(.05, .13, .34); g.rotateX(a); for (const s of [-1, 1]) B.put('blued', g.clone(), [u + s * D / 2, v + cos(a) * 2.55, sin(a) * 2.55]); }
    B.turned('blued', [[u + D / 2, .5], [u + D / 2 + .14, .5], [u + D / 2 + .16, .46], [u + D / 2 + .16, 0]], { v, seg: 26 }); B.turned('steel', [[u + D / 2 + .1, .20], [u + D / 2 + .34, .20], [u + D / 2 + .36, 0]], { v, seg: 18 }); const k = new THREE.BoxGeometry(.13, 1.75, .42); k.rotateX(.6); B.put('blued', k, [u + D / 2 + .28, v, 0]); B.put('blued', new THREE.BoxGeometry(.5, .7, .10), [u + D / 2 + .32, v - .72, .50]);
    B.plate('blued', T([660, 122], [724, 122], [724, 94], [728, 94], [728, 134, 4], [660, 134, 4]), .74, { b: .03 }); B.put('case', new THREE.BoxGeometry(.03, .55, 1.0), [u + D / 2 + .01, v + 2.0, 0]); }
  // walnut: pistol grip and fore grip with finger grooves, buttstock
  B.plate('walnut', T([514, 136, 6], [594, 150, 8], [590, 186, 8], [566, 196, 8], [556, 212, 9], [562, 222, 6], [546, 226, 9], [541, 238, 9], [547, 246, 6], [530, 250, 9], [528, 262, 8], [533, 271, 7], [522, 277, 8], [496, 264, 24], [477, 246, 20], [473, 226, 18], [490, 206, 26], [514, 190, 26], [524, 166, 24]), 1.16, { b: .34, fine: 6 });
  B.plate('walnut', T([788, 108, 4], [986, 102, 5], [972, 142, 14], [960, 168, 8], [952, 173, 6], [934, 168, 9], [927, 180, 9], [932, 194, 6], [912, 194, 9], [903, 208, 9], [909, 222, 6], [890, 224, 9], [884, 238, 9], [890, 254, 8], [880, 264, 8], [854, 252, 24], [836, 228, 22], [834, 206, 18], [852, 184, 26], [880, 160, 26], [888, 136, 16], [872, 123, 14], [832, 130, 16], [795, 147, 5]), 1.12, { b: .32, fine: 6 }); B.plate('blued', T([786, 100], [936, 98], [960, 98], [960, 104], [786, 110]), .5, { b: .04 }); B.plate('blued', T([926, 104], [938, 94, 4], [948, 104]), .3, { b: .03 });
  // the stock is carved: sections from the butt to the small of the stock
  B.carved('walnut', [[43, 251, 71, .60, .05, 3.2], [47, 250, 73, .74, .05, 3], [120, 226, 62, .78, .02, 2.8], [190, 200, 47, .74, .02, 2.6], [240, 178, 41, .72, .02, 2.5], [272, 168, 42, .70, .04, 2.4], [294, 160, 34, .68, .08, 2.3], [340, 152, 27, .64, .10, 2.4], [400, 146, 22, .60, .10, 2.6], [436, 142, 17, .58, .1, 2.6], [450, 138, 11, .52, .1, 2.6]].map(([x, y, h, w, a, e]) => [U(x), V(y), h / 34.2, w, a, e])); B.carved('blued', [[38, 252, 70, .56, .05, 3.2], [44, 251, 72, .62, .05, 3.2]].map(([x, y, h, w, a, e]) => [U(x), V(y), h / 34.2, w, a, e])); B.plate('blued', T([330, 112, 4], [420, 118], [420, 128], [334, 122, 4]), .7, { b: .05 });
  const grip = [U(530), V(205)]; return { geometry: B.done(grip), points: { muzzle: point(grip, U(1188), 0), port: point(grip, U(710), .25, .45), left: point(grip, U(895), V(190)), sight: point(grip, U(380), V(44)), butt: point(grip, U(43), V(235)) } };
}
/** A 12 gauge double barrel box lock, cut down to 16 inch barrels and a swept stump of a stock, 25 in. */
function shotgun() {
  const B = new Bench(), X = .43, tip = 16;
  for (const s of [-1, 1]) { B.turned('blued', [[0, .50], [.25, .52], [2.4, .475], [6, .435], [tip - .02, .405], [tip, .39], [tip, .36], [tip - .05, .345]], { w: s * X, seg: 30 }); B.turned('dark', [[tip - .05, .345], [tip - .8, .34], [tip - .8, 0]], { w: s * X, seg: 18 }); }
  B.bar('blued', [[-.17, .26], [.17, .26], [.12, .42], [.06, .45], [-.06, .45], [-.12, .42]], .1, tip - .06, { b: .01, fine: 1 }); B.bar('blued', [[-.16, -.42], [.16, -.42], [.16, -.2], [-.16, -.2]], 7, tip - .06, { b: .01, fine: 1 }); B.ball('brass', .07, [tip - .35, .47, 0]);
  // box lock, rounded underneath, with the top lever, safety and hinge pin
  B.loft('case', [[-2.75, .86, .28, -.70], [-2.3, .95, .42, -.92], [-.5, .98, .54, -1.0], [0, .98, .55, -1.0], [.02, .98, -.30, -1.0], [1.5, .94, -.32, -.98], [1.72, .86, -.34, -.82]].map(([u, w, t, l]) => section(w * 2, l, t, .16, .34, 5).map(([a, v]) => [u, v, a])).reverse()); for (const s of [-1, 1]) { B.screw(-.9, -.52, s * .985, .12); B.screw(-2.0, -.42, s * .955, .10); const g = new THREE.CylinderGeometry(.24, .26, .06, 24); g.rotateX(Math.PI / 2); B.put('blued', g, [1.2, -.62, s * .95]); B.screw(1.2, -.62, s * .985, .15); }
  B.plate('blued', [[-3.1, .24, .08], [-2.9, .42, .08], [-1.1, .55, .1], [-.5, .56, .05], [-.5, .66, .05], [-1.2, .70, .1], [-2.7, .60, .15], [-3.2, .42, .08]], .30, { b: .06 }); B.plate('blued', [[-5.0, -.16, .05], [-2.6, .36, .1], [-2.6, .28, .1], [-5.0, -.24, .05]], .42, { b: .03 }); B.ball('case', .11, [-3.55, .24, 0], [1.6, .7, 1]);
  B.rod('blued', [[.05, -.98, 0], [.02, -1.45, 0], [-.35, -1.86, 0], [-1.1, -2.0, 0], [-1.85, -1.86, 0], [-2.5, -1.5, 0], [-3.4, -1.28, 0]], .075, { flat: 2.9, seg: 10, n: 40 }); for (const [u, w] of [[-.55, .14], [-1.35, -.14]]) B.plate('case', [[u - .14, -.95], [u + .16, -.95], [u + .10, -1.25, .1], [u + .20, -1.62, .06], [u + .12, -1.70, .05], [u - .06, -1.52, .1], [u - .14, -1.25, .1]], .17, { b: .045 , at: w, fine: 3 });
  // splinter forend and the sawn stock, checkered at the hand, friction tape over the cut
  B.carved('walnut', [[1.6, -.62, .42, .82, 0, 3], [2.2, -.66, .52, .86, 0, 2.8], [5, -.62, .56, .84, .02, 2.6], [7.4, -.54, .47, .74, .03, 2.5], [8.5, -.46, .33, .58, .04, 2.4], [8.9, -.42, .16, .34, .04, 2.2]]);
  B.carved('walnut', [[-2.6, -.26, .66, .88, .16, 2.8], [-3.2, -.44, .72, .82, .24, 2.6], [-4.2, -.78, .73, .72, .30, 2.4], [-5.2, -1.18, .76, .68, .38, 2.4]]); B.carved('checker', [[-5.2, -1.18, .77, .69, .38, 2.4], [-6.0, -1.58, .80, .70, .46, 2.4], [-6.8, -2.06, .84, .71, .56, 2.4], [-7.4, -2.52, .86, .71, .64, 2.4]]); B.carved('walnut', [[-7.4, -2.52, .86, .71, .64, 2.4], [-7.9, -2.98, .84, .70, .72, 2.4], [-8.25, -3.36, .74, .64, .78, 2.4], [-8.42, -3.56, .52, .48, .8, 2.3], [-8.48, -3.63, .2, .2, .8, 2]]);
  const grip = [-5.6, -1.5]; return { geometry: B.done(grip), points: { muzzle: point(grip, tip + .1, 0), port: point(grip, 0, .3), left: point(grip, 5.2, -.75), sight: point(grip, -.6, .75), butt: point(grip, -8.4, -3.4) } };
}

/* ============ Throwables ==================================================================================================== */
/** Mk II hand grenade from the war, 4.4 in high and 2.3 in thick: eight columns, four rows of blocks, ribbed neck. Traced from a side photograph (105 pixels to the inch); built lying down, u is up. */
function grenade() {
  const B = new Bench(), U = y => (340 - y) / 105, line = [[523, 0], [522, 34], [514, 54], [500, 74], [484, 88], [462, 100], [440, 109], [405, 117], [365, 121], [330, 121], [300, 118], [262, 113], [240, 106], [226, 97], [208, 82], [185, 70], [160, 60], [138, 54], [130, 52]].map(([y, r]) => [U(y), r / 105]);
  const radius = u => { for (let i = 1; i < line.length; i++) if (u <= line[i][0]) { const [a, r] = line[i - 1], [b, q] = line[i]; return mix(r, q, (u - a) / (b - a)); } return line.at(-1)[1]; }, rows = [488, 440, 374, 304, 238].map(U);
  B.skin('iron', (a, t) => { const u = mix(U(523), U(130), t), r = radius(u), col = abs(((a / TAU * 8) % 1 + 1) % 1 - .5) * 2, neck = step(U(240), U(205), u), cut = max(step(.76, .93, col) * mix(1, .8, neck), ...rows.map(v => 1 - step(.028, .085, abs(u - v)))); return [u, r - .115 * cut * step(.2, .6, r)]; }, { ring: 96, long: 60 });
  B.turned('steel', [[U(132), .47], [U(126), .50], [U(122), .50], [U(120), .46], [U(118), .46]], { seg: 28 }); const T = P => P.map(([x, y, r]) => [U(y), (990 - x) / 105, r === undefined ? undefined : r / 105]);
  // fuse body, lever over the top and down the side, pin with ring
  B.plate('case', T([[948, 121, 4], [945, 60, 4], [950, 24, 8], [1040, 22, 8], [1062, 60, 10], [1098, 96, 6], [1098, 122, 4]]), .80, { b: .10, fine: 3 }); B.plate('case', T([[920, 40, 8], [916, 22, 8], [928, 14, 6], [1052, 10, 8], [1084, 52, 10], [1122, 116, 30], [1138, 200, 60], [1140, 300, 90], [1132, 400, 60], [1122, 466, 3], [1117, 464, 3], [1126, 398, 60], [1133, 300, 90], [1131, 202, 60], [1115, 120, 30], [1078, 58, 10], [1048, 20, 8], [932, 22, 6], [926, 30, 6], [932, 40, 4]]), .56, { b: .02, fine: 1 });
  B.rod('steel', [[U(62), (990 - 1070) / 105, -.46], [U(62), (990 - 1070) / 105, .50]], .04, { n: 2 }); { const g = new THREE.TorusGeometry(.72, .062, 10, 36); g.userData.round = true; g.rotateY(.18); B.put('steel', g, [U(138), (990 - 1078) / 105, .60]); }
  const g = B.done([0, 0]); g.rotateX(Math.PI / 2); g.rotateY(Math.PI / 2); return { geometry: g, points: { fuse: new THREE.Vector3(0, U(20) / 12, 0) } };
}
/** Three sticks of 40 per cent dynamite in brown waxed paper, 8 in by 1.25 in, tied with cord, a length of safety fuse. */
function dynamite() {
  const B = new Bench(), r = .63; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .52, v = cos(a) * r * 1.16, w = sin(a) * r * 1.16; B.turned('paper', [[-4, 0], [-4.02, .2], [-3.96, .45], [-3.98, .56], [-3.9, .62], [-1.2, .632], [-1.18, .625], [3.9, .62], [3.98, .56], [3.95, .4], [4.0, .2], [3.98, 0]], { v, w, seg: 22 }); B.turned('label', [[-1.9, .637], [1.7, .637]], { v, w, seg: 22 }); }
  for (const u of [-2.3, -2.18, -2.05, 2.1, 2.22, 2.36]) { const P = []; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, m = r * (1.16 * cos(((a - .52 + TAU * 2) % (TAU / 3)) - TAU / 6) * .0 + 1) + r * 1.0 * (.62 + .38 * cos((a - .52) * 3)); P.push([u, cos(a) * m, sin(a) * m]); } B.rod('cord', P, .055, { closed: true, seg: 5, n: 54 }); }
  B.rod('fuse', [[3.6, .7, 0], [4.4, .72, .05], [5.2, .5, .5], [5.5, -.2, .9], [5.1, -.9, .5], [4.9, -.9, -.4], [5.5, -.4, -.9], [6.4, .3, -.6], [7.0, .7, 0]], .085, { seg: 7, n: 60 });
  const g = B.done([0, 0]); g.rotateX(Math.PI / 2); return { geometry: g, points: { fuse: new THREE.Vector3(0, 7 / 12, 0) } };
}
/** A pint whiskey bottle of gasoline with a rag for a wick. */
function gasoline() {
  const B = new Bench(); B.turned('glass', [[-3.9, 0], [-3.9, 1.1], [-3.82, 1.32], [-3.6, 1.40], [.6, 1.40], [1.2, 1.32], [1.75, .98], [2.1, .62], [2.5, .47], [3.4, .44], [3.42, .56], [3.8, .56], [3.86, .46], [3.8, .36]], { seg: 32 });
  B.turned('spirit', [[-3.7, 0], [-3.7, 1.28], [-.2, 1.30], [-.2, 0]], { seg: 24 }); B.turned('label', [[-2.6, 1.412], [-.3, 1.412]], { seg: 32 });
  B.rod('rag', [[2.6, 0, 0], [3.7, .02, 0], [4.3, .14, .1], [4.7, .5, .2], [4.5, .95, .25], [3.9, 1.2, .2]], .30, { seg: 8, flat: .62, n: 22 }); B.rod('rag', [[3.6, 0, 0], [4.25, -.1, -.1], [4.75, -.42, -.2], [4.6, -.85, -.1]], .24, { seg: 7, flat: .5, n: 14 });
  const g = B.done([1.0 - 2.2, 0]); g.rotateX(Math.PI / 2); return { geometry: g, points: { fuse: new THREE.Vector3(0, 5.7 / 12, -.03) } };
}

/* ============ Clubs and knuckles ============================================================================================ */
/** An ash baseball bat, 34 in, the handle taped. The hand holds it near the knob. */
function bat() {
  const B = new Bench(); B.turned('ash', [[0, 0], [0, .72], [.12, .93], [.42, .95], [.62, .72], [.9, .56], [2, .50], [8, .50], [13, .60], [18, .86], [23, 1.14], [27, 1.24], [31.5, 1.25], [33, 1.18], [33.7, .92], [34, .45], [34.02, 0]], { seg: 28 });
  B.skin('tape', (a, t) => { const u = 1.3 + t * 11.2, k = (u * 1.35 + a / TAU) % 1; return [u, mix(.50, .575, step(8, 13, u)) + .045 + .03 * step(.0, .16, k) * (1 - step(.86, 1, k))]; }, { ring: 18, long: 96 });
  const g = B.done([4.2, 0]); return { geometry: g, points: { tip: new THREE.Vector3(0, 0, -29.5 / 12), left: new THREE.Vector3(0, 0, -3.8 / 12) } };
}
/** Braided leather sap with a lead head, 9 in, and its wrist loop. */
function blackjack() {
  const B = new Bench(); B.skin('leather', (a, t) => { const u = t * 9, body = u < 5.5 ? mix(.42, .34, step(0, 5, u)) : mix(.34, .82, step(5.5, 7.2, u)) * Math.sqrt(max(0, 1 - Math.pow(max(0, (u - 7.6) / 1.42), 2.4))), braid = .035 * sin(a * 6 + u * 5) * sin(a * 6 - u * 5) * step(0, .2, body); return [u, max(0, body + braid)]; }, { ring: 36, long: 70 }); B.turned('leather', [[-.02, 0], [0, .42]], { seg: 20 });
  B.rod('leather', [[.2, 0, 0], [-.8, .3, .2], [-2.2, .9, .3], [-3.4, .5, 0], [-3.2, -.5, -.2], [-1.8, -.7, -.2], [-.6, -.3, 0], [.2, 0, 0]], .10, { seg: 6, flat: 1.6, n: 40 });
  return { geometry: B.done([2, 0]), points: { tip: new THREE.Vector3(0, 0, -6.6 / 12) } };
}
/** Brass knuckles: four finger rings, a palm rest. It lies across the fist: rings side by side along x. */
function knuckles() {
  const B = new Bench(); for (let i = 0; i < 4; i++) { const w = (i - 1.5) * .98, k = 1 - .05 * abs(i - 1.3), g = new THREE.TorusGeometry(.50 * k, .165, 10, 26); g.scale(1, 1.06, 1.5); g.rotateY(Math.PI / 2); g.rotateX(Math.PI / 2); g.computeVertexNormals(); const q = g.toNonIndexed(); q.userData.round = true; B.put('brass', q, [0, 0, w]); B.ball('brass', .20, [.62, 0, w], [1.05, .95, 1.5], 14); }
  B.rod('brass', [[-.62, 0, -1.5], [-1.35, 0, -.95], [-1.62, 0, 0], [-1.35, 0, .95], [-.62, 0, 1.5]], .19, { seg: 10, n: 30 });
  return { geometry: B.done([0, 0]), points: { tip: new THREE.Vector3(0, 0, -.07) } };
}

/* ============ A fist, and the big cylinder of the weapon chooser ============================================================= */
/** A man's left fist seen from the thumb side, with shirt cuff, link and the end of a jacket sleeve. */
function fist() {
  const B = new Bench(), F = [[1.18, 3.02, .50, .43, 1.42, 1.12], [.38, 3.16, .58, .44, 1.52, 1.22], [-.42, 3.02, .50, .42, 1.42, 1.12], [-1.14, 2.74, .34, .37, 1.16, .92]];   // w, knuckle u and v, thickness, length of the first two bones
  const f = (u, v, w) => { let palm = max(stick(u, v * 1.12, w * .56, [.4, -.42, 0], [2.4, -.42, 0], .86, .84), -9), d = palm;
    d = melt(d, stick(u, v, w * .86, [-3.2, -.1, 0], [.3, -.1, 0], .92, .98), .7);
    let fingers = 9; for (const [k, a, b, r, l, m] of F) { const x = k * 1.02; let g = stick(u, v, w, [.7, b - .55, k * .74], [a, b, k], r * .9, r * 1.02); g = melt(g, stick(u, v, w, [a, b, k], [a + .30, b - l, x], r, r * .92), .10); g = melt(g, stick(u, v, w, [a + .30, b - l, x], [a + .30 - m, b - l - .10, x], r * .92, r * .84), .08); g = melt(g, stick(u, v, w, [a + .30 - m, b - l - .10, x], [a - .55 - m * .2, b - l + .72, x], r * .84, r * .7), .08); fingers = melt(fingers, g, .07); }
    d = melt(d, fingers, .22); let th = stick(u, v, w, [.25, -.55, .95], [1.35, -.80, 1.68], .62, .50); th = melt(th, stick(u, v, w, [1.35, -.80, 1.68], [2.45, -1.12, 1.66], .46, .42), .14); th = melt(th, stick(u, v, w, [2.45, -1.12, 1.66], [3.22, -1.34, 1.02], .41, .34), .10); return melt(d, th, .16); };
  B.flesh('skin', f, [-2.6, -2.2, -2.0], [4.1, 1.5, 2.5], .115);
  const oval = (r, k) => a => r * Math.sqrt(1 / (cos(a) ** 2 / .74 + sin(a) ** 2)) * k; const tube = (surface, u0, u1, r0, r1, wob = 0) => B.skin(surface, (a, t) => { const k = t < .06 ? t / .06 : t > .94 ? (1 - t) / .06 : 1, u = mix(u0, u1, t); return [u, oval(mix(r0, r1, t) * (.90 + .10 * Math.sqrt(k)), 1)(a) + wob * sin(u * 2.1 + a * 2) * sin(u * .9 + a)]; }, { ring: 36, long: 26, v: -.1 });
  tube('linen', -4.2, -1.35, 1.62, 1.50, .01); tube('wool', -9, -2.15, 2.35, 1.95, .05); B.turned('nickel', [[-.03, .20], [.08, .20], [.12, .15], [.12, 0]], { at: [-1.75, -.15, 1.49], seg: 16 }); for (let i = 0; i < 3; i++) B.ball('dark', .17, [-2.55 - i * .62, -.75, 1.92], [1, 1, .4], 10);
  const g = B.done([.8, 0]); return { geometry: g, points: { tip: new THREE.Vector3(0, 0, -2.6 / 12) } };
}
/** The cylinder of a Colt seen from behind, 1.4 in through: six counterbored chambers, the star of the extractor, flutes. The chamber at the right hand (3 o'clock) is number 0, then clockwise from behind. */
function cylinder() {
  const B = new Bench(), R = .72, ring = .455, r = .188, L = 1.62, S = new THREE.Shape(); S.absarc(0, 0, R - .03, 0, TAU); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, p = new THREE.Path(); p.absarc(cos(a) * ring, sin(a) * ring, r + .028, 0, TAU, true); S.holes.push(p); } { const p = new THREE.Path(); p.absarc(0, 0, .10, 0, TAU, true); S.holes.push(p); }
  const plate = new THREE.ShapeGeometry(S, 40); plate.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); B.put('blued', plate, [0, 0, 0]);
  // the skin with six flutes: each the groove of a ball cutter that came in from the front
  B.skin('blued', (a, t) => { const u = t < .06 ? t * .5 : t < .5 ? .03 + (t - .06) * 1.36 : .6284 + (t - .5) * 2 * (L - .6284), d = abs(((a / TAU * 6 + .5) % 1 + 1) % 1 - .5) / 6 * TAU, e = min(u / .03, 1), at = .33, cut = .20, D = R + .075, q = cut * cut - max(0, at + cut - u) ** 2 - (D * sin(d)) ** 2, whole = R - .03 * (1 - Math.sqrt(max(0, 1 - (1 - e) ** 2))); return [u, q > 0 && u > at ? melt(whole, D * cos(d) - Math.sqrt(q), .012) : whole]; }, { ring: 252, long: 48 });
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, v = cos(a + Math.PI / 2) * ring, w = sin(a + Math.PI / 2) * ring; B.turned('steel', [[0, r + .028], [.012, r + .012], [.055, r + .008], [.06, r], [.9, r - .004]], { v, w, seg: 36 }); B.turned('dark', [[.9, r], [.9, 0]], { v, w, seg: 20 }); }
  // the extractor star fills the room between the chambers; on it the ratchet, six ramps the hand of the gun pushes against
  const TO_BACK = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1), E = new THREE.Shape(), rim = r + .034; for (let i = 0; i <= 216; i++) { const a = i / 216 * TAU, d = abs(((a / TAU * 6 + .5) % 1 + 1) % 1 - .5) / 6 * TAU, q = rim * rim - (ring * sin(d)) ** 2, k = melt(.33, q > 0 ? ring * cos(d) - Math.sqrt(q) : .6, .02); E[i ? 'lineTo' : 'moveTo'](cos(a) * k, sin(a) * k); }
  { const h = new THREE.Path(); h.absarc(0, 0, .055, 0, TAU, true); E.holes.push(h); } const eg = new THREE.ExtrudeGeometry(E, { depth: .010, bevelEnabled: true, bevelThickness: .008, bevelSize: .006, bevelSegments: 2, curveSegments: 24 }); eg.applyMatrix4(TO_BACK); B.put('steel', eg);
  { const P = [], I = [], A = []; for (let i = 0; i < 6; i++) for (const [o, h] of [[0, .060], [.06, .066], [.14, .067], [.25, .063], [.37, .057], [.49, .050], [.61, .043], [.73, .036], [.84, .029], [.90, .020], [.985, .019]]) A.push([(i + o) / 6 * TAU, h]); const n = A.length, rows = [[.056, 0, 0], [.056, 1, 0], [.150, 1, 0], [.160, 1, -.008], [.166, 0, 0]]; for (const [q, k, c] of rows) for (const [a, h] of A) P.push(-(k * h + c * k) - .012, cos(a) * q, sin(a) * q); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, a + n, b, b, a + n, b + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); B.put('steel', soften(g, .9)); }
  B.turned('blued', [[-.045, 0], [-.045, .030], [-.036, .040], [.02, .042]], { seg: 24 }); B.turned('dark', [[-.02, .06], [.03, .055], [.03, 0]], { seg: 24 }); B.turned('blued', [[L, R - .02], [L + .02, R - .06], [L + .02, .3], [L + .1, .28], [L + .1, 0]], { seg: 48 });
  return { geometry: B.done([0, 0]), points: { ring: ring / 12, chamber: r / 12, radius: R / 12 } };
}
/** The head of a .38 cartridge, with a flat field where the primer would be for the picture stamped into it. */
function cartridge() {
  const B = new Bench(), r = .183; B.turned('brass', [[-.055, 0], [-.055, r * .70], [-.050, r * .74], [-.062, r * .80], [-.062, r * 1.02], [-.05, r * 1.10], [-.012, r * 1.10], [0, r * 1.04], [.02, r * .95], [1.2, r * .95]], { seg: 48 }); return { geometry: B.done([0, 0]), points: { face: .064 / 12, field: r * .72 / 12 } };
}

/* ============ Pocket things ================================================================================================= */
/** A doorman's whistle, nickel, 3.2 in, with its chain ring. */
function whistle() {
  const B = new Bench(); B.turned('nickel', [[0, 0], [0, .30], [.06, .35], [.3, .36], [.34, .40], [.5, .40], [.54, .36], [2.1, .36], [2.14, .40], [2.26, .40], [2.3, .34], [2.7, .27], [3.05, .27], [3.1, .31], [3.22, .31], [3.24, .2], [3.0, .17]], { seg: 24 }); for (const s of [0, Math.PI]) B.plate('dark', [[1.0, .30], [1.5, .30], [1.5, .372], [1.0, .372]], .34, { b: 0 }), void s;
  const g = new THREE.TorusGeometry(.22, .035, 8, 20); const q = g.toNonIndexed(); q.userData.round = true; B.put('nickel', q, [-.18, 0, 0]); B.rod('nickel', [[-.38, 0, 0], [-1.2, -.5, .1], [-2.0, -1.5, .1], [-2.3, -2.8, 0]], .05, { seg: 5 }); return { geometry: B.done([1, 0]), points: { mouth: new THREE.Vector3(0, 0, -2.3 / 12) } };
}
/** A curved silver hip flask, half a pint. */
function flask() {
  const B = new Bench(), g = new THREE.SphereGeometry(1, 36, 20), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), q = (v, e) => Math.sign(v) * abs(v) ** e; const u = q(y, .42) * 2.55, w = q(x, .55) * 1.85, t = q(z, .62) * .52; P.setXYZ(i, u, t - .16 * (w / 1.85) ** 2 * 2.2, w); } g.computeVertexNormals(); const k = g.toNonIndexed(); k.userData.round = true; B.put('silver', k);
  B.turned('silver', [[2.45, .46], [2.7, .44], [2.72, .52], [3.15, .52], [3.22, .44], [3.22, 0]], { v: -.02, seg: 22 }); B.plate('silver', [[2.6, -.5], [2.95, -.62], [2.95, -.5], [2.62, -.38]], .16, { b: .03, at: .3 });
  const o = B.done([0, 0]); o.rotateX(Math.PI / 2); return { geometry: o, points: { mouth: new THREE.Vector3(0, 3.2 / 12, 0) } };
}

/* ============ All of them =================================================================================================== */
const MAKE = { fist, cylinder, cartridge, revolver, automatic, tommy, shotgun, grenade, dynamite, gasoline, bat, blackjack, knuckles, whistle, flask }, made = {};
/** the finished model, built the first time it is asked for: { geometry, points } */
const weaponModel = name => made[name] ||= MAKE[name]();

export { weaponModel, weaponMaterial, SURFACE, MAKE };

// Getting into a car and out of it: a door that really opens, the driver who is pulled out, and the man who sits at the wheel while he drives.
// Sections (search for the name): The cars | Cutting a door | A car with a door | Where a car is | Motion | Getting in and out
// The cars of the street are one piece each, with their driver painted in. When somebody reaches for a door, that one car is cut once: door out of the side, driver off the seat. All others stay as they are.
// In a car: metres, x to its left, y up from the road, z ahead, 0 = the front axle. In the world: feet, like js/player.js.
import * as THREE from 'three';
import { V, Q, FEET, INDEX, clamp, mix, step, swing } from './figures.js';

const { PI, sin, cos, abs, min, max, hypot, exp, atan2, sign } = Math, SIDES = ['L', 'R'];

/* ============ The cars ====================================================================================================== */
// run: which triangles are the driver, in the best and the second best model. head: middle of his head. seat: height of the cushion. floor: what his shoes stand on.
// door: front edge, back edge, sill, top, and where the hinge is (1 front, -1 back). inn: what lies further in than this belongs to the seats. half: where the outside is. knob: height of the handle.
const CARS = (() => { const c = (run, head, seat, floor, door, inn, half, knob) => ({ run, head, seat, floor, door, inn, half, knob });
  const A = [[17830, 19395], [8279, 9255]], tudor = [-1.14, -1.90, .60, 1.64, 1], st = [-1.25, -1.97, .62, 1.69, -1]; return {
  a_tudor: c(A, [.30, 1.43, -1.74], .83, .62, tudor, .535, .68, 1.10), a_coupe: c([[16467, 18036], [7424, 8412]], [.30, 1.43, -1.74], .83, .62, tudor, .535, .68, 1.10),
  a_van: c([[15832, 17291], [7289, 8196]], [.30, 1.43, -1.74], .83, .62, [-1.14, -1.84, .60, 1.60, 1], .535, .68, 1.10), a_pickup: c([[16347, 17782], [7285, 8160]], [.30, 1.43, -1.74], .84, .62, [-1.14, -1.82, .60, 1.64, 1], .535, .68, 1.10),
  a_phaeton: c([[24350, 25924], [9708, 10682]], [.27, 1.43, -1.78], .82, .62, [-1.10, -1.86, .61, 1.17, 1], .535, .68, 1.14), a_police: c([[23706, 25293], [9631, 10621]], [.31, 1.43, -1.80], .82, .62, [-1.10, -1.84, .61, 1.17, 1], .535, .68, 1.14),
  yellowcab: c([[20367, 21620], [9165, 9908]], [.30, 1.46, -1.74], .84, .62, [-1.10, -1.87, .62, 1.65, 1], .54, .68, 1.14), guard_cab: c([[20358, 21611], [9199, 9942]], [.30, 1.46, -1.74], .84, .62, [-1.10, -1.87, .62, 1.65, 1], .54, .68, 1.14),
  aa_lorry: c([[10543, 11934], [4949, 5828]], [.30, 1.53, -1.75], .93, .71, [-1.14, -1.82, .70, 1.73, 1], .535, .69, 1.19), chevrolet: c([[11934, 13470], [5747, 6702]], [.32, 1.50, -1.98], .90, .60, [-1.24, -2.00, .60, 1.68, -1], .57, .70, 1.19),
  studebaker: c([[13358, 14937], [6165, 7139]], [.34, 1.52, -1.96], .91, .62, st, .57, .72, 1.22), stude_cab: c([[13329, 14972], [6228, 7236]], [.34, 1.55, -1.96], .91, .62, st, .57, .72, 1.22), packard: c([[13141, 14801], [6422, 7455]], [.34, 1.55, -2.18], .93, .62, [-1.47, -2.19, .62, 1.73, -1], .57, .74, 1.22),
  t_coupe: c([[15977, 17531], [5163, 6104]], [.28, 1.58, -1.88], .98, .73, [-.95, -1.55, .66, 1.85, 1], .50, .66, 1.17), t_touring: c([[21226, 23048], [6913, 7949]], [.23, 1.56, -1.91], .97, .69, [-1.07, -1.82, .70, 1.18, 1], .53, .64, 1.15),
  yellow25: c([[19873, 21655], [8040, 9155]], [.22, 1.62, -1.64], .98, .63, [-.89, -1.51, .66, 1.19, 1], .42, .56, 1.15), checker22: c([[20400, 22197], [8073, 8999]], [.21, 1.65, -1.89], .99, .68, [-1.21, -1.71, .70, 1.27, 1], .46, .60, 1.23), checker23: c([[20940, 22756], [8671, 9591]], [.24, 1.73, -1.92], 1.09, .72, [-1.17, -1.80, .76, 1.32, 1], .50, .64, 1.28),
  duesenberg: c([[35877, 37578], [10962, 11964]], [.32, 1.44, -2.46], .82, .64, [-1.72, -2.60, .63, 1.27, -1], .55, .70, 1.06), racer: c([[11798, 13507], [3610, 4461]], [.19, 1.24, -2.14], .62, .48, null, 0, .44, .98),
  mack_van: c([[12836, 14088], [5808, 6498]], [.36, 2.08, -1.74], 1.41, 1.0, [-1.02, -1.40, 1.05, 1.54, 1], .585, .72, 1.5), mack_coal: c([[9053, 10829], [4138, 5119]], [.40, 2.14, -1.50], 1.54, 1.12, null, 0, .80, 1.2),
  bus_roofed: c([[26687, 27427], [15006, 15657]], [.49, 2.00, -1.54], 1.28, .92, [-.74, -1.39, .95, 2.20, 1], .98, 1.22, 1.42), bus_open: c([[25310, 26050], [14211, 14862]], [.49, 2.00, -1.54], 1.28, .92, [-.74, -1.39, .95, 2.20, 1], .98, 1.22, 1.42) }; })();
/** the yellow cab he owns has a door of its own */ const OWN = { ...CARS.yellowcab, run: null };
/** how high the underside of the roof is, where no closed door tells it */ const ROOF = { a_phaeton: 1.70, a_police: 1.70, t_touring: 1.80, yellow25: 1.88, checker22: 1.92, checker23: 2.02, mack_van: 2.35, mack_coal: 2.45, duesenberg: 9, racer: 9 };
for (const n in ROOF) CARS[n].roof = ROOF[n]; /* a racer is narrow down there */ CARS.racer.apart = .08; CARS.racer.rim = [.97, -1.70, .15];
/** everything his body needs to know about one car */
function places(c) { const [hx, hy, hz] = c.head, D = c.door, zc = D ? (D[0] + D[1]) / 2 : hz + .42, high = c.floor > .85, roof = c.roof ?? D[3] + .03, up = c.seat + .075, scale = clamp((roof - .02 - up) / .915, .78, .94), sill = D ? D[2] : c.half < .5 ? .98 : c.floor, feet = c.apart ?? .13, [wy, wz, ww] = c.rim || [hy - .20, hz + .50, .165], back = D ? D[D[4] > 0 ? 1 : 0] : zc - .35, d = D ? D[4] : 1;
  return { ...c, zc, high, roof, scale, sill, hinge: D ? D[4] : 1, open: !D || D[4] > 0 ? 1.16 : 1.42, edge: D ? D[D[4] > 0 ? 1 : 0] : zc - .35, hip: V(hx, up, hz - .02), lie: -.16, /* what he holds on to while he climbs in */ rail: D && D[3] > 1.4 ? V(c.half + .02, D[3] - .10, back + .12 * d) : high ? V(c.half, c.floor + .80, back + .05 * d) : V(c.half - .02, (D ? D[3] : .98) + .02, back - .02 * d), wheel: { L: V(hx + ww, wy, wz), R: V(hx - ww, wy, wz) }, pedal: { L: V(hx + feet, c.floor + .105 * scale, hz + .70), R: V(hx - feet, c.floor + .105 * scale, hz + .70) } }; }

/* ============ Cutting a door ================================================================================================ */
// Triangles that lie across the edge of the door are cut along it, so the gap is as straight as a real one.
class Pile { constructor(sets) { this.P = []; this.N = []; this.S = sets.map(() => []); this.I = []; this.n = 0; }
  vertex(v) { this.P.push(...v.p); this.N.push(...v.n); v.s.forEach((s, i) => this.S[i].push(...s)); return this.n++; } fan(poly) { const a = poly.map(v => this.vertex(v)); for (let i = 2; i < a.length; i++) this.I.push(a[0], a[i - 1], a[i]); } }
const between = (a, b, t) => ({ p: a.p.map((v, i) => Math.round(v + (b.p[i] - v) * t)), n: a.n.map((v, i) => Math.round(v + (b.n[i] - v) * t)), s: a.s.map((s, j) => s.map((v, i) => s.length === 4 && (i === 3 || j === 1 && i === 2) ? v : Math.round(v + (b.s[j][i] - v) * t))) });
/** a convex piece cut by a plane: [what is inside, what is outside] */
function halves(poly, axis, at, dir) { const A = [], B = [], n = poly.length; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n], da = (a.p[axis] - at) * dir, db = (b.p[axis] - at) * dir; (da >= 0 ? A : B).push(a); if (da > 0 && db < 0 || da < 0 && db > 0) { const c = between(a, b, da / (da - db)); A.push(c); B.push(c); } } return [A, B]; }
const made = (P, N, names, S, I) => { const g = new THREE.BufferGeometry(), p = new THREE.InterleavedBuffer(P, 4), n = new THREE.InterleavedBuffer(N, 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(p, 3, 0, true)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(n, 3, 0, true)); g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(n, 1, 3, true)); names.forEach(([k, size], i) => g.setAttribute(k, new THREE.BufferAttribute(S[i], size, true))); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; };
/** g: one mesh of a car. Gives { body, door }, a few thousand triangles at a time */
function* carve(g, q, c, run) { const P = g.attributes.position.data.array, N = g.attributes.normal.data.array, names = ['aCol', 'aMat', 'uv'].filter(k => g.attributes[k]).map(k => [k, g.attributes[k].itemSize]), sets = names.map(([k]) => g.attributes[k].array), I = g.index.array, n = P.length / 4;
  const D = c.door, out = new Uint32Array(I.length), cut = new Pile(sets), door = new Pile(sets), moved = new Map(), zf = D && D[0] / q, zr = D && D[1] / q, y0 = D && D[2] / q, y1 = D && D[3] / q, inn = c.inn / q, back = (c.head[2] - .36) / q; let k = 0;
  const take = i => ({ p: [P[i * 4], P[i * 4 + 1], P[i * 4 + 2], P[i * 4 + 3]], n: [N[i * 4], N[i * 4 + 1], N[i * 4 + 2], N[i * 4 + 3]], s: sets.map((s, j) => Array.from(s.subarray(i * names[j][1], (i + 1) * names[j][1]))) }), same = i => { let m = moved.get(i); if (m === undefined) moved.set(i, m = door.vertex(take(i))); return m; };
  for (let t = 0; t < I.length; t += 3) { if (t % 9000 === 0) yield; const a = I[t], b = I[t + 1], d = I[t + 2], za = P[a * 4 + 2], zb = P[b * 4 + 2], zd = P[d * 4 + 2]; if (run && t >= run[0] * 3 && t < run[1] * 3 && (za + zb + zd) / 3 > back) continue;
    if (D && (P[a * 4] + P[b * 4] + P[d * 4]) / 3 > inn) { const ya = P[a * 4 + 1], yb = P[b * 4 + 1], yd = P[d * 4 + 1], z0 = min(za, zb, zd), z1 = max(za, zb, zd), a0 = min(ya, yb, yd), a1 = max(ya, yb, yd);
      if (z1 > zr && z0 < zf && a1 > y0 && a0 < y1) { if (z0 >= zr && z1 <= zf && a0 >= y0 && a1 <= y1) { door.I.push(same(a), same(b), same(d)); continue; }
        let piece = [take(a), take(b), take(d)]; for (const [axis, at, dir] of [[2, zf, -1], [2, zr, 1], [1, y0, 1], [1, y1, -1]]) { const [into, off] = halves(piece, axis, at, dir); if (off.length > 2) cut.fan(off); piece = into; if (piece.length < 3) break; } if (piece.length > 2) door.fan(piece); continue; } }
    out[k++] = a; out[k++] = b; out[k++] = d; }
  yield; const P2 = new Int16Array(P.length + cut.P.length), N2 = new Int8Array(N.length + cut.N.length), I2 = new Uint32Array(k + cut.I.length); P2.set(P); P2.set(cut.P, P.length); N2.set(N); N2.set(cut.N, N.length); I2.set(out.subarray(0, k)); for (let i = 0; i < cut.I.length; i++) I2[k + i] = cut.I[i] + n;
  const S2 = sets.map((s, j) => { const a = new s.constructor(s.length + cut.S[j].length); a.set(s); a.set(cut.S[j], s.length); return a; }); yield;
  return { body: made(P2, N2, names, S2, I2), door: door.I.length ? made(new Int16Array(door.P), new Int8Array(door.N), names, door.S.map((s, j) => new sets[j].constructor(s)), new Uint32Array(door.I)) : null }; }

/* ============ A car with a door ============================================================================================= */
// Stands in for one car of the street while somebody is at its door or has driven it: the same paint, the same shader, drawn by the same Fleet (js/traffic.js)
class Shell {
  constructor(fleet, v) { this.F = fleet; this.v = v; this.c = CARS[v.type]; this.T = fleet.types[v.type]; this.swing = 0; this.ready = false; this.level = 9; this.job = null; this.sets = null; fleet.shells.add(this); v.shell = this; this.turn = new THREE.Matrix4(); this.keep = new THREE.Matrix4(); this.one = new THREE.Matrix4(); this.off = false; }
  /** a little of the work; best: also the finest model, when it is there */
  work(ms = 3, best = true) { const T = this.T, F = this.F; if (this.off) return; if (!this.job) { const L = best && this.level > 0 && T.lods[0] ? 0 : this.level > 1 && T.lods[1] ? 1 : -1; if (L < 0) { if (this.level > 1) F.want(T, 1); if (best && this.level > 0) F.want(T, 0); return; } this.job = this.make(L); }
    const t = performance.now(); do { if (this.job.next().done) { this.job = null; break; } } while (performance.now() - t < ms); }
  *make(L) { const lod = this.T.lods[L], out = { body: { parts: [], inst: { cap: 0, n: 0 }, tris: 0 }, door: { parts: [], inst: { cap: 0, n: 0 }, tris: 0 } }; for (const m of lod.parts) { const r = yield* carve(m.geometry, this.T.info.q, this.c, m.renderOrder === 0 ? this.c.run[L] : null); for (const k of ['body', 'door']) { const g = r[k]; if (!g) continue; const o = new THREE.InstancedMesh(g, m.material, 1); o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = false; o.renderOrder = m.renderOrder; o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; if (m.customDepthMaterial) o.customDepthMaterial = m.customDepthMaterial; out[k].parts.push(o); out[k].tris += g.index.count / 3; } yield; }
    for (const k of ['body', 'door']) { out[k].calls = out[k].parts.length; if (out[k].calls) this.F.grow(out[k], 1); for (const o of out[k].parts) this.F.group.add(o); } this.drop(); this.sets = out; this.level = L; this.ready = true; }
  drop() { for (const k in this.sets || {}) for (const o of this.sets[k].parts) { o.removeFromParent(); o.geometry.dispose(); } this.sets = null; }
  hide() { for (const k in this.sets || {}) for (const o of this.sets[k].parts) o.visible = false; }
  draw(F, T, v, fade) { const { body, door } = this.sets; body.inst.n = 0; F.put(T, 0, v, fade, body); F.flush(body); if (!door.parts.length) return; this.keep.copy(F.I); F.I.multiply(hingeTurn(this.c, this.swing, this.turn, this.one)); door.inst.n = 0; F.put(T, 0, v, fade, door); F.flush(door); F.I.copy(this.keep); }
  dispose() { this.off = true; this.drop(); this.ready = false; this.F.shells.delete(this); if (this.v.shell === this) this.v.shell = null; } }
const hingeTurn = (c, a, m, one) => { const D = c.door, z = D[D[4] > 0 ? 0 : 1], x = c.half - .03; return m.makeTranslation(x, 0, z).multiply(one.makeRotationY(-a * D[4])).multiply(one.makeTranslation(-x, 0, -z)); };
/** the yellow cab: its door hangs on its own hinge already */
class OwnDoor { constructor(node) { this.node = node; this.c = OWN; this.a = 0; this.ready = true; } get swing() { return this.a; } set swing(a) { this.a = a; this.node.rotation.y = -a; } work() {} }

/* ============ Where a car is ================================================================================================ */
// From a car's own metres to the world's feet and back
class Frame { constructor(car) { this.car = car; this.m = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.heading = 0; this.pitch = this.roll = 0; this.q = Q(); this.e = new THREE.Euler(); this.s = V(FEET, FEET, FEET); this.p = V(); }
  update() { const o = this.car; if (o.door) { const r = o.door.parent; r.updateWorldMatrix(true, false); this.m.copy(r.matrixWorld); } else { const v = o.v; this.m.compose(this.p.set(v.x, v.z, -v.y), this.q.setFromEuler(this.e.set(v.pitch || 0, PI - v.yaw, v.roll || 0, 'YXZ')), this.s); } this.inv.copy(this.m).invert(); const e = this.m.elements; this.heading = atan2(e[8], e[10]); this.pitch = -Math.asin(clamp(e[9] / FEET, -1, 1)); this.roll = Math.asin(clamp(e[1] / FEET, -1, 1)); return this; }
  out(p, o = V()) { return o.copy(p).applyMatrix4(this.m); } /** world feet (three's axes) to the car */ into(p, o = V()) { return o.copy(p).applyMatrix4(this.inv); } }

/* ============ Motion ======================================================================================================== */
// A path through a few spots, each with its moment. It leaves the first one and reaches the last one at rest and never stops in between.
const along = (K, t) => { const n = K.length; if (t <= K[0][0]) return K[0][1]; if (t >= K[n - 1][0]) return K[n - 1][1]; let i = 0; while (K[i + 1][0] < t) i++; const [t0, a] = K[i], [t1, b] = K[i + 1], h = t1 - t0, u = (t - t0) / h, sl = j => { if (j <= 0 || j >= n - 1) return 0; const l = (K[j][1] - K[j - 1][1]) / (K[j][0] - K[j - 1][0]), r = (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]); return l * r <= 0 ? 0 : 2 * l * r / (l + r); };
  const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * sl(i) + (3 * u2 - 2 * u3) * b + (u3 - u2) * h * sl(i + 1); };
const path = (K, t, o = V()) => o.set(along(K.map(k => [k[0], k[1].x]), t), along(K.map(k => [k[0], k[1].y]), t), along(K.map(k => [k[0], k[1].z]), t));

/** One body at a car: hips, feet and hands given in the car's metres, put on a figure that stands somewhere in the world */
export class Posed { constructor(man, body) { this.man = man; this.body = body; this.w = 0; this.scale = 1; this.seat = { w: 0, hip: V(), pitch: 0, bend: 0, nod: 0, toes: 0, feet: { L: V(), R: V() } }; this.hands = { L: V(), R: V() }; this.x = V(); this.heading = 0; }
  /** where he is now, as a beginning: hips and ankles in the car's metres */
  begin(frame) { const m = this.man, k = m.group.scale.x, w = (j, o) => frame.into(o.copy(m.S.P[j]).multiplyScalar(k).applyAxisAngle(V(0, 1, 0), m.heading).add(m.x).multiplyScalar(FEET)); return { hip: w(0, V()), L: w(INDEX.L_Foot, V()), R: w(INDEX.R_Foot, V()), yaw: swing(frame.heading, m.heading) }; }
  /** goal: { hip, yaw, pitch, bend, nod, toes, L, R (ankles), scale, hands: { L, R } }; base: height of the ground he stands on, world feet */
  set(frame, goal, base, w = 1) { const s = this.seat, h = frame.out(goal.hip, _h); this.scale = goal.scale ?? 1; this.heading = frame.heading + goal.yaw; this.x.set(h.x, base, h.z).divideScalar(FEET); const mine = (p, o) => { frame.out(p, o).divideScalar(FEET).sub(this.x).applyAxisAngle(V(0, 1, 0), -this.heading).divideScalar(this.scale); return o; };
    mine(goal.hip, s.hip); mine(goal.L, s.feet.L); mine(goal.R, s.feet.R); s.pitch = goal.pitch; s.bend = goal.bend; s.nod = goal.nod || 0; s.toes = goal.toes || 0; s.w = w; this.body.seat = s; this.man.group.scale.setScalar(this.scale); for (const k of SIDES) { const p = goal.hands?.[k]; this.body.hand(k, p ? mine(p, this.hands[k]) : null, goal.grip ?? .75); } return this; }
  free(s = .3) { const o = this.seat; this.seat = { ...o, hip: o.hip.clone(), feet: { L: o.feet.L.clone(), R: o.feet.R.clone() } }; this.body.seat = this.seat; this.body.unseat(s); this.seat = { w: 0, hip: V(), pitch: 0, bend: 0, nod: 0, toes: 0, feet: { L: V(), R: V() } }; this.man.group.scale.setScalar(1); this.man.group.rotation.set(0, this.man.group.rotation.y, 0); } }
const _h = V(), _a = V(), _b = V();

/* ============ Getting in and out ============================================================================================ */
/** traffic(): js/traffic.js or null; cab(): js/cab.js or null; garage(): makes it; sit(fn): hands the wheel over; people: js/people.js; steer(): is a thumb or a key walking him? */
export function createBoarding({ player: who, traffic, cab, garage, sit, me, people = () => null, steer = () => false, sound = () => {}, arrive = () => {} }) {
  let now = null, rider = null, closing = null; const pos = new Map(), at = c => { let p = pos.get(c); if (!p) pos.set(c, p = places(c)); return p; };
  const posed = () => { const p = who(); return p.posed ||= new Posed(p.man, p.body); }, world = P => V(P.x, P.z, -P.y);
  const shells = [], open = v => { if (v.shell) return v.shell; const T = traffic(), s = new Shell(T.fleet, v); shells.push(s); return s; };
  const ownDoor = () => { const c = cab(), n = c?.root.getObjectByName('door_L'); return n ? c.door ||= new OwnDoor(n) : null; };
  const handle = (S, p, o = V()) => { const D = p.door; if (!D) return o.set(p.half + .03, p.knob, p.zc); o.set(p.half + .05, p.knob, p.edge + .09 * p.hinge); return o.applyMatrix4(hingeTurn(p, S.swing, _m, _n)); }, _m = new THREE.Matrix4(), _n = new THREE.Matrix4();

  /** to the door of a car, and in. c: a vehicle of the traffic, or null for the yellow cab */
  function into(c) { const P = who()?.P; if (!P || now) return false; if (c ? !CARS[c.v.type] : !ownDoor()) return false; now = { c, t: 0, step: 'go', still: 0 }; if (c) { now.S = open(c.v); } else now.S = ownDoor(); now.p = at(now.S.c); now.f = new Frame(c ? c : { door: cab().root.getObjectByName('door_L') }); return true; }
  function stop() { if (!now) return; const p = who(); if (now.step === 'go') p.P.pace = undefined; now = null; }

  const go = dt => { const p = who(), P = p.P, n = now, k = n.p, f = n.f.update(), q = f.into(world(P)), T = traffic(); n.S.work(2.5); if (n.c) T.halt(n.c); if (n.t > .35 && steer()) return stop(); 
    const box = n.c ? T.info(n.c).box : [[0, 0, -3.3], [0, 0, .6]], front = box[1][2] + .75, rear = box[0][2] - .75, A = V(k.half + .52, 0, k.edge - .10 * k.hinge); let to = A, last = true;
    if (q.x < k.half + .12) { last = false; const ahead = n.way ??= abs(front - q.z) + abs(front - A.z) < abs(rear - q.z) + abs(rear - A.z), ze = ahead ? front : rear, past = ahead ? q.z > front - .35 : q.z < rear + .35; to = past ? V(k.half + .9, 0, ze) : V(-k.half - .9, 0, ze); if (q.x > -k.half - .2 && !past && q.x < 0) to = V(-k.half - .9, 0, q.z); }
    const d = hypot(to.x - q.x, to.z - q.z), W = f.out(to), dir = atan2(W.x - P.x, -W.z - P.y), a = dir - me.yaw * PI / 180; P.pace = clamp(last ? 2.2 + d * FEET * 2.6 : 13, 2.5, 13); if (n.c && abs(n.c.u || 0) > 1) P.pace = max(P.pace, 9);
    /* held up by something on the way: then he is simply in, as it always was */ if (!n.spot || hypot(n.spot.x - P.x, n.spot.y - P.y) > 1.2) { n.spot = { x: P.x, y: P.y }; n.still = 0; } else n.still += dt; if (n.still > 1.7 && n.S.ready || n.t > 12) { stop(); if (last && d < 1.2 || n.t <= 12) sit(w => n.c ? w.take(n.c, eye()) : w.back(eye())); if (n.c) n.c.empty ||= false; return; }
    if (last && d < .30 && (!n.c || abs(n.c.u || 0) < .8)) { P.pace = undefined; if (!n.S.ready && n.t < 5) { p.update(dt, 0, 0); return; } return start(); }
    p.update(dt, cos(a), sin(a), false); };

  /** he is at the door */
  function start() { const p = who(), n = now, k = n.p, T = traffic(); if (n.c) { n.c = T.claim(n.c); n.f = new Frame(n.c); n.S = n.c.v.shell; n.driver = !n.c.empty; } n.f.update(); n.base = p.P.z; n.from = posed().begin(n.f); n.t = 0; n.ground = n.f.into(V(p.P.x, p.P.z, -p.P.y)).y; n.step = k.door && n.S.ready ? 'open' : n.driver ? 'pull' : 'in'; if (n.driver) n.them = people()?.seated(n.c, k, n.f); n.h0 = null; p.lead(each); }
  const stand = (x, z, n, wide = .13, yaw = -PI / 2) => { const c = cos(yaw), s = sin(yaw), y = n.ground + .102; return { L: V(x + c * wide, y, z - s * wide), R: V(x - c * wide, y, z + s * wide) }; };

  const plans = {
    // one hand on the handle, the door comes toward him and he makes room for it
    open(n, k, t) { const Z = n.from, T = .78, at = V(k.half + .55, n.ground + .88, k.edge - .17 * k.hinge), F = stand(at.x + .03, at.z, n), d = k.hinge; n.S.swing = along([[.26, 0], [.44, .30], [.78, k.open]], t);
      const near = handle(n.S, k), L = d > 0 ? 'L' : 'R', go = step(t, .0, .2) * (1 - step(t, .62, .74)); return { end: T, hip: path([[0, Z.hip], [.3, V(at.x - .05, at.y, at.z)], [T, V(at.x + .08, at.y, at.z - .05 * d)]], t), yaw: along([[0, Z.yaw], [.25, -PI / 2 + .25 * d], [T, -PI / 2 + .1 * d]], t), pitch: along([[0, 0], [.25, .10], [.6, -.06], [T, 0]], t), bend: along([[0, .05], [.25, .16], [T, .1]], t), L: hop(Z.L, F.L, t, .02, .26), R: hop(Z.R, F.R, t, .2, .44), hands: { [L]: go > 0 ? near : null }, scale: 1 }; },
    // both hands on the driver's coat, and out he comes
    pull(n, k, t) { const Z = n.from, d = k.hinge, T = 1.45, Y = n.ground + .88, A = V(k.half + .34, Y - .03, mix(k.edge, k.zc, .72)), B = V(k.half + .86, Y - .07, k.edge - .30 * d), C = V(k.half + .72, Y, k.edge - .22 * d), F1 = stand(A.x + .08, A.z, n, .17), F2 = stand(B.x + .05, B.z, n, .20), m = n.them, chest = m ? m.grip() : null, on = step(t, .08, .34) * (1 - step(t, .92, 1.02));
      n.S.swing = along([[0, n.S.swing], [.2, k.open]], t); if (m && t < 1.02) m.dragged(along([[.40, 0], [.98, 1]], t)); if (m && t >= 1.02 && !n.let) { n.let = true; m.release(); n.c.empty = true; }
      return { end: T, hip: path([[0, Z.hip], [.34, A], [.46, A], [.92, B], [T, C]], t), yaw: along([[0, Z.yaw], [.3, -PI / 2 + .12 * d], [.9, -PI / 2 + .62 * d], [T, -PI / 2 + .25 * d]], t), pitch: along([[0, 0], [.34, .28], [.48, .20], [.80, -.20], [1.1, -.02], [T, 0]], t), bend: along([[0, .1], [.34, .42], [.5, .40], [.85, -.02], [T, .1]], t), nod: along([[.3, 0], [.9, .25], [T, 0]], t),
        L: hop(hop(Z.L, F1.L, t, .0, .24), F2.L, t, .46, .70), R: hop(hop(Z.R, F1.R, t, .14, .36), F2.R, t, .62, .88), hands: on > 0 && chest ? { L: chest.L, R: chest.R } : {}, grip: on, scale: 1 }; },
    // in: the near leg first, head down under the roof, then the seat, the other leg and the door
    in(n, k, t0) { const Z = n.from, d = k.hinge, slow = k.high ? 1.25 : 1, t = t0 / slow, g = n.ground, S = k.hip, top = k.door ? k.door[3] : 9, duck = k.high || k.roof > 5 ? .25 : top < 1.4 ? .7 : 1, A = V(k.half + .30, g + .88, k.zc - .02), sill = k.sill + .10, over = V(k.half - .06, sill + .10, k.zc + .06), T = 1.86 * slow, zi = mix(k.zc, S.z, .55), board = V(k.half + .04, mix(g, k.floor, .52) + .10, k.zc - .08);
      n.S.swing = along([[0, n.S.swing], [1.22, k.open - .04], [1.56, .0]], t); if (t > 1.53 && !n.shut) { n.shut = true; sound('door'); } const inner = handle(n.S, k); inner.x -= .06;
      const Lf = k.high ? hop(Z.L, board, t, .05, .34) : Z.L; return { end: T, hip: path([[0, Z.hip], [.32, k.high ? V(k.half + .26, mix(g + .88, S.y, .42), k.zc) : A], [.70, V(k.half - .10, max(S.y + .07, sill + .20), zi)], [1.02, V(S.x + .04, S.y + .03, S.z + .05)], [1.24, V(S.x, S.y - .018, S.z)], [1.5, S]], t), yaw: along([[0, Z.yaw], [.34, -.95], [.72, -.34], [1.1, -.02], [1.25, 0]], t),
        pitch: along([[0, 0], [.42, .24 + .16 * duck], [.72, .34 * duck], [1.15, k.lie - .03], [1.5, k.lie]], t), bend: along([[0, .1], [.45, .25 + .45 * duck], [.75, .20 + .66 * duck], [1.15, .30], [1.5, .22]], t), nod: along([[0, 0], [.6, .30 * duck], [1.2, 0]], t), toes: along([[.9, 0], [1.4, .42]], t),
        R: over_(Z.R, over, k.pedal.R, t, .18, .68), L: over_(Lf, V(over.x + .05, over.y, over.z + .05), k.pedal.L, t, .74, 1.26), scale: along([[.15, 1], [.85, k.scale]], t),
        hands: { R: t > .30 ? path([[.30, V(k.half - .02, k.wheel.R.y + .05, k.zc + .34 * (d > 0 ? 1 : .2))], [.62, k.wheel.R]], t) : null, L: t > 1.12 && t < 1.55 && k.door ? inner : t >= 1.5 ? k.wheel.L : t > (d > 0 ? .22 : .06) && t < .9 ? k.rail : null } }; },
    // out again: push the door, one foot to the street, duck, stand, and a push to close it behind him
    out(n, k, t0) { const d = k.hinge, slow = k.high ? 1.25 : 1, t = t0 / slow, g = n.ground, S = k.hip, top = k.door ? k.door[3] : 9, duck = k.high || k.roof > 5 ? .25 : top < 1.4 ? .7 : 1, sill = k.sill + .10, over = V(k.half - .05, sill + .10, k.zc + .06), T = 1.50 * slow, end = V(k.half + .66, g + .885, k.zc - .34 * d), F = stand(end.x, end.z, n, .12, PI / 2 * .8), first = V(k.half + .30, g + .105, k.zc + .10); n.S.swing = along([[.12, 0], [.55, k.open], [2, k.open]], t); const inner = handle(n.S, k); inner.x -= .06; if (t > .14 && !n.clack) { n.clack = true; sound('latch'); }
      const Lf = over_(k.pedal.L, over, first, t, .22, .64); return { end: T, hip: path([[0, S], [.25, V(S.x + .02, S.y + .015, S.z + .02)], [.62, V(k.half - .12, max(S.y + .05, sill + .18), mix(k.zc, S.z, .5))], [.98, V(k.half + .30, k.high ? mix(g + .86, S.y, .3) : g + .82, k.zc)], [T, end]], t), yaw: along([[0, 0], [.3, .18], [.7, .72], [T, PI / 2 * .8]], t),
        pitch: along([[0, k.lie], [.4, .08], [.68, .16 + .26 * duck], [1.05, .1], [T, 0]], t), bend: along([[0, .22], [.62, .25 + .62 * duck], [.90, .25 + .35 * duck], [T, .08]], t), nod: along([[0, 0], [.6, .28 * duck], [1.1, 0]], t), toes: along([[0, .42], [.35, 0]], t), L: hop(Lf, F.L, t, 1.02, 1.32), R: over_(k.pedal.R, over, F.R, t, .62, 1.10), scale: along([[.5, k.scale], [1.15, 1]], t),
        hands: { L: t < .58 ? path([[0, k.wheel.L], [.14, inner], [.6, inner]], t) : t < .95 ? k.rail : null, R: t < .30 ? k.wheel.R : t < .85 ? V(S.x - .05, S.y - .05, S.z + .1) : null } }; } };
  /** a foot that is lifted from a to b between two moments */ function hop(a, b, t, t0, t1, high = .09) { const u = clamp((t - t0) / (t1 - t0), 0, 1), e = u * u * u * (10 + u * (6 * u - 15)), o = a.clone().lerp(b, e); o.y += sin(PI * e) * high; return o; }
  /** the same over a sill */ function over_(a, m, b, t, t0, t1) { const h = (t1 - t0); return t <= t0 ? a.clone() : path([[t0, a], [t0 + h * .5, m], [t1, b]], t); }

  /** he is led: one picture of it */
  function each(dt) { const n = now, p = who(), P = p.P; if (!n) return p.lead(null); n.t += dt; n.f.update(); n.S.work(1.5); const g = plans[n.step](n, n.p, n.t), q = posed(); n.w = min(1, (n.w || 0) + dt / .14); q.set(n.f, g, n.base, n.step === 'out' ? 1 : n.w * n.w * (3 - 2 * n.w)); P.x = q.x.x * FEET; P.y = -q.x.z * FEET; P.z = n.base; P.heading = q.heading; n.goal = g;
    if (n.step === 'in' && n.t > g.end * .80) { if (cab()) return wheel(); n.t = min(n.t, g.end * .84); /* the driving code is still coming */ return; } if (n.t >= g.end) { if (n.step === 'out') return done(); n.from = { hip: g.hip.clone(), L: g.L.clone(), R: g.R.clone(), yaw: g.yaw }; n.t = 0; n.step = n.step === 'open' && n.driver ? 'pull' : 'in'; } }

  /** he sits: the car is his from here on, while the last of the motion goes on */
  function wheel() { const n = now, p = who(); now = null; rider = { f: n.f, k: n.p, S: n.S, rest: n.goal, t: n.t, n, done: false }; p.lead(null); p.P.on = false; if (n.c) n.c.v.still = false; sit(k => n.c ? k.take(n.c, eye()) : k.back(eye())); arrive('in'); }
  const eye = () => { const c = who().eyeAt(); return c; };
  /** every frame while he drives */
  function riding(dt) { const c = cab(), p = who(); if (!c?.on || !p) { rider = null; return; } const own = !c.mine; if (!rider || (rider.own ?? own) !== own || !own && rider.item !== c.mine) { const S = own ? ownDoor() : CARS[c.mine.v.type] ? open(c.mine.v) : null; if (!S) { rider = null; return; } if (!own) c.mine.empty = true; rider = { f: new Frame(own ? { door: c.root.getObjectByName('door_L') } : c.mine), k: at(S.c), S, done: true, ...(rider?.n ? { n: rider.n, done: rider.done, t: rider.t } : {}) }; rider.own = own; rider.item = c.mine; if (!p.man) return; }
    const r = rider, k = r.k; r.f.update(); r.S.work(1.5); let g; if (!r.done) { r.t += dt; g = plans.in(r.n, k, r.t); if (r.t >= g.end) { r.done = true; r.S.swing = 0; } } else { const st = clamp(c.car.steer * 2.2, -.9, .9), hub = V(k.head[0], (k.wheel.L.y + k.wheel.R.y) / 2, k.wheel.L.z), rim = (o, a) => V(hub.x + cos(a) * .18 * o, hub.y + sin(a) * o * .15, hub.z - sin(a) * o * .08); g = { hip: k.hip, yaw: 0, pitch: k.lie, bend: .22, nod: 0, toes: .42, L: k.pedal.L, R: k.pedal.R, scale: k.scale, hands: { L: rim(1, st), R: rim(-1, st) } }; }
    const q = posed(); p.ride(dt, (man, after) => { if (after) { man.group.rotation.order = 'YXZ'; man.group.rotation.x = r.f.pitch; man.group.rotation.z = r.f.roll; return; } const base = r.f.out(_a.set(k.head[0], 0, k.head[2])).y; q.set(r.f, g, base); man.x.copy(q.x); man.heading = q.heading; man.wants.head = clamp(c.car.steer * 1.1, -.6, .6); }); }

  /** out of the car that stands: cab.leave puts the eye down, he comes out of the door */
  function out() { const c = cab(), p = who(); if (!c?.on || now || !p) return false; const own = !c.mine, item = c.mine, S = own ? ownDoor() : item.v.shell; if (!S || !S.ready) return false; const f = new Frame(own ? { door: c.root.getObjectByName('door_L') } : item).update(), k = at(S.c); const spot = f.out(V(k.half + .66, 0, k.zc - .34 * k.hinge), _a), z = p.under(spot.x, -spot.z, f.out(V(0, .3, k.zc), _b).y); if (abs(z - f.out(V(k.half, 0, k.zc), _b).y) > 1.6 || p.taken?.(spot.x, -spot.z, z)) return false; /* a wall or a drop right at the door: as before, on whichever side is free */
    c.leave(me); rider = null; now = { c: item, S, p: k, f, t: 0, step: 'out', base: z, ground: f.into(V(spot.x, z, spot.z)).y, from: null, w: 1 }; p.appear(); p.lead(each); arrive('out'); return true; }
  function done() { const n = now, p = who(); now = null; posed().free(); p.lead(null); closing = { S: n.S, t: 0, a: n.S.swing, f: n.f, k: n.p }; }

  return { into, out, stop, riding, /** he goes to a car, or gets in or out of one */ get busy() { return !!now; }, get step() { return now?.step || null; }, CARS, places: at, shells,
    /** leads him while busy */ update(dt) { const n = now; if (!n) return; if (n.step === 'go') { n.t += dt; go(dt); } else who().update(dt, 0, 0, false); },
    /** the rest, every frame: doors that fall shut, cars that are far away again */
    tick(dt) { if (closing) { const c = closing; c.t += dt; c.S.swing = c.a * (1 - step(c.t, .05, .5) ** 1.4); const p = who(); if (c.t < .34 && p?.P.on && c.k.door) { c.f.update(); const h = handle(c.S, c.k); p.body.hand('R', figure(p, c.f.out(h)), .3); } else p?.body.hand('R', null); if (c.t > .5) { c.S.swing = 0; sound('door'); closing = null; } }
      const P = me; for (let i = shells.length - 1; i >= 0; i--) { const s = shells[i], v = s.v, far = hypot(v.x - P.x, v.y - P.y); if (s.job && now?.S !== s) s.work(2); if ((far > 420 || !s.F || shells.length > 6 && far > 60) && now?.S !== s && rider?.S !== s) { s.dispose(); shells.splice(i, 1); } } } };
  function figure(p, w) { const P = p.P, c = cos(P.heading), s = sin(P.heading), X = (w.x - P.x) / FEET, Z = (w.z + P.y) / FEET; return V(X * c - Z * s, (w.y - P.z) / FEET, X * s + Z * c); }
}
export { Frame, CARS, places, path, along };

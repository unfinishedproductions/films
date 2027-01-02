// People: a body on a skeleton, its recorded motions, and what bends that body to the world: planted feet, reaching hands, falls.
// Sections (search for the name): Small math | Moves | Skeleton | Limbs | Blending | Walking | Figure
// Inside a figure everything is in metres: x to its own left, y up, z the way it faces. The game round it is in feet.
import * as THREE from 'three';
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';
import { loadModel, modelFile, textureFile } from './files.js';

const FEET = 3.28084, PI = Math.PI, { min, max, abs, sin, cos, sqrt, hypot, exp, atan2, acos } = Math;

/* ============ Small math ==================================================================================================== */
const clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, step = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const UP = V(0, 1, 0), LEFT = V(1, 0, 0), AHEAD = V(0, 0, 1), NONE = Q();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _q = Q(), _r = Q();
/** the shorter way round from angle a to angle b */
const swing = (a, b) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; };
/** goes to its goal like a hand on a door: no overshoot, `half` seconds for half the way. s: {x, v} */
function ease(s, goal, half, dt) { const y = 1.386294 / max(half, 1e-5), j0 = s.x - goal, j1 = s.v + j0 * y, e = exp(-y * dt); s.x = e * (j0 + j1 * dt) + goal; s.v = e * (s.v - j1 * y * dt); return s.x; }

/* ============ Moves ========================================================================================================= */
// Recorded clips (models/people/moves.glb). A clip answers one question: how does the body stand at second t?
export const JOINTS = []; const INDEX = {}; let PARENT = [], REST = [], COUNT = 0;      // filled from the figure file, the same for everybody
class Pose { constructor() { this.p = V(0, .9, 0); this.q = Array.from({ length: COUNT }, Q); } copy(o) { this.p.copy(o.p); for (let i = 0; i < COUNT; i++) this.q[i].copy(o.q[i]); return this; }
  /** t of the way to another pose */ toward(o, t) { this.p.lerp(o.p, t); for (let i = 0; i < COUNT; i++) near(this.q[i], o.q[i], t); return this; } }
function near(a, b, t) { const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -t : t, k = 1 - t; a.set(a.x * k + b.x * s, a.y * k + b.y * s, a.z * k + b.z * s, a.w * k + b.w * s).normalize(); return a; }

class Clip {
  constructor(name, tracks, info) { Object.assign(this, info); this.name = name; this.rot = []; this.seconds = info.seconds;
    for (const t of tracks) { const [who, what] = t.name.split('.'); if (what === 'position') this.pos = t; else if (who in INDEX) this.rot[INDEX[who]] = t; }
    this.rate = this.pos.times.length > 1 ? (this.pos.times.length - 1) / this.seconds : 1; }
  /** the pose at second t; a loop runs on, a single move holds its last picture */
  at(t, out) { const n = this.pos.times.length, f = this.kind === 'cycle' ? ((t % this.seconds) + this.seconds) % this.seconds * this.rate : clamp(t, 0, this.seconds) * this.rate, i = min(n - 1, f | 0), j = min(n - 1, i + 1), u = f - i, P = this.pos.values;
    out.p.set(mix(P[i * 3], P[j * 3], u), mix(P[i * 3 + 1], P[j * 3 + 1], u), mix(P[i * 3 + 2], P[j * 3 + 2], u));
    for (let k = 0; k < COUNT; k++) { const r = this.rot[k], q = out.q[k]; if (!r) { q.identity(); continue; } const W = r.values; if (W.length === 4) { q.fromArray(W); continue; } q.fromArray(W, i * 4); near(q, _q.fromArray(W, j * 4), u); }
    return out; }
}
export const MOVES = {}; let ready = null, model = null;
/** loads the figure and its moves once, for all people */
export function loadPeople() { return ready ||= (async () => { const get = f => loadModel(new GLTFLoader(), modelFile('people/' + f)); const [body, moves] = await Promise.all([get('player.glb'), get('moves.glb')]); model = body.scene;
  const mesh = []; model.traverse(o => { if (o.isSkinnedMesh) mesh.push(o); }); const bones = mesh[0].skeleton.bones; COUNT = bones.length; model.updateMatrixWorld(true);
  bones.forEach((b, i) => { JOINTS[i] = b.name; INDEX[b.name] = i; }); PARENT = bones.map(b => bones.indexOf(b.parent)); REST = bones.map(b => b.getWorldPosition(V()));
  moves.animations.forEach((a, i) => { MOVES[a.name] = new Clip(a.name, a.tracks, moves.parser.json.animations[i].extras); }); draw(); return MOVES; })(); }

/* ============ Drawn moves =================================================================================================== */
// Moves nobody recorded: a few key pictures, each given by where hips, hands and feet are (metres), joined by a smooth curve.
//   { t, hip: [x, y, z], pitch, yaw, roll (hips, radians, pitch forward), bend, twist, tip (back), head, handL/R, footL/R: [x, y, z], elbowL/R, kneeL/R: directions, toeL/R: foot pitch, grip, spin }
// Hands and feet may be left out: then they hang as in the plain standing picture.
let bench = null; const sideways = k => k === 'L' ? 1 : -1;
export function picture(k) { bench ||= { S: new Skeleton(), base: MOVES.stand.at(0, new Pose()) }; const { S, base } = bench, p = new Pose().copy(base), E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x || 0, y || 0, z || 0, 'YXZ'));
  if (k.hip) p.p.set(...k.hip); p.q[0].copy(E(k.pitch, k.yaw, k.roll)); for (const [n, w] of [['Spine', .3], ['Spine1', .35], ['Spine2', .35]]) p.q[INDEX[n]].copy(E((k.bend || 0) * w, (k.twist || 0) * w, (k.tip || 0) * w)); const h = k.head || [0, 0, 0]; p.q[INDEX.Neck].copy(E(h[0] * .4, h[1] * .4, h[2] * .4)); p.q[INDEX.Head].copy(E(h[0] * .6, h[1] * .6, h[2] * .6)); S.lay(p);
  for (const s of ['L', 'R']) { const i = n => INDEX[`${s}_${n}`], o = sideways(s), foot = k['foot' + s], hand = k['hand' + s];
    if (foot) reach(S, p, i('Thigh'), i('Calf'), i('Foot'), V(...foot), { pole: V(...(k['knee' + s] || [o * .15, .1, 1])), turn: E(k['toe' + s] || 0, o * .12 + (k.yaw || 0) * .5, 0) }); if (hand) reach(S, p, i('UpperArm'), i('Forearm'), i('Hand'), V(...hand), { pole: V(...(k['elbow' + s] || [o * .6, -.8, -.4])), loose: true });
    if (k.grip !== undefined) { const across = V().subVectors(REST[i('Finger1')], REST[i('Finger4')]).normalize().multiplyScalar(-o); for (let f = 0; f < 5; f++) for (const [j, a] of [['', 1.1], ['1', 1.5], ['2', .9]]) p.q[i(`Finger${f}${j}`)].setFromAxisAngle(across, f ? a * k.grip : a * k.grip * .35); } }
  return p; }
class Drawn { constructor(name, kind, keys) { this.name = name; this.kind = kind; this.keys = keys.map(k => ({ t: k.t, pose: picture(k), spin: k.spin || 0 })); for (let i = 1; i < keys.length; i++) for (let j = 0; j < COUNT; j++) { const a = this.keys[i - 1].pose.q[j], b = this.keys[i].pose.q[j]; if (a.dot(b) < 0) b.set(-b.x, -b.y, -b.z, -b.w); } this.seconds = keys.at(-1).t; this.spin = 0; }
  at(t, out) { const K = this.keys, n = K.length, loop = this.kind !== 'once', T = loop ? ((t % this.seconds) + this.seconds) % this.seconds : clamp(t, 0, this.seconds); let i = 0; while (i < n - 2 && K[i + 1].t <= T) i++; const a = K[i], b = K[i + 1], z = K[i - 1] || (loop ? K[n - 2] : a), c = K[i + 2] || (loop ? K[1] : b), h = b.t - a.t, u = clamp((T - a.t) / h, 0, 1), u2 = u * u, u3 = u2 * u, w0 = 2 * u3 - 3 * u2 + 1, w1 = u3 - 2 * u2 + u, w2 = 3 * u2 - 2 * u3, w3 = u3 - u2, dz = max(.02, i ? b.t - z.t : loop ? h + this.seconds - z.t : h), dc = max(.02, i + 2 < n ? c.t - a.t : loop ? h + c.t : h);
    const f = (p, q, r, s) => w0 * q + w1 * (r - p) / dz * h + w2 * r + w3 * (s - q) / dc * h; const Z = z.pose, A = a.pose, B = b.pose, C = c.pose; out.p.set(f(Z.p.x, A.p.x, B.p.x, C.p.x), f(Z.p.y, A.p.y, B.p.y, C.p.y), f(Z.p.z, A.p.z, B.p.z, C.p.z)); for (let j = 0; j < COUNT; j++) { const p = Z.q[j], q = A.q[j], r = B.q[j], s = C.q[j]; out.q[j].set(f(p.x, q.x, r.x, s.x), f(p.y, q.y, r.y, s.y), f(p.z, q.z, r.z, s.z), f(p.w, q.w, r.w, s.w)).normalize(); }
    const spin = mix(a.spin, b.spin, u * u * (3 - 2 * u)); if (spin) out.q[0].premultiply(_q.setFromAxisAngle(LEFT, spin)); return out; } }
const DRAWN = {
  // up from standing: both arms swing up, knees follow
  hop: ['once', [{ t: 0, hip: [0, .70, -.06], pitch: .35, bend: .45, handL: [.30, .62, -.38], handR: [-.30, .62, -.38], footL: [.13, .11, 0], footR: [-.13, .11, 0], head: [-.4, 0, 0] }, { t: .12, hip: [0, .97, .02], pitch: .02, bend: -.05, handL: [.30, 1.32, .38], handR: [-.30, 1.32, .38], footL: [.12, .16, -.05], footR: [-.12, .16, -.05], toeL: .75, toeR: .75 }, { t: .38, hip: [0, .95, 0], pitch: .12, bend: .18, handL: [.42, 1.34, .30], handR: [-.42, 1.34, .30], footL: [.13, .30, .08], footR: [-.13, .27, -.02], toeL: .4, toeR: .4 }, { t: .7, hip: [0, .93, 0], pitch: .1, bend: .12, handL: [.50, 1.10, .22], handR: [-.50, 1.10, .22], footL: [.15, .16, .06], footR: [-.15, .15, 0], toeL: .15, toeR: .15 }]],
  // off one foot out of a run
  leap: ['once', [{ t: 0, hip: [0, .94, .04], pitch: .16, bend: .1, handL: [.26, 1.12, -.26], handR: [-.24, 1.28, .34], footL: [.12, .52, .34], footR: [-.10, .17, -.42], toeR: .9 }, { t: .16, hip: [0, .97, .02], pitch: .14, bend: .06, handL: [.38, 1.16, -.34], handR: [-.30, 1.40, .42], footL: [.12, .56, .52], footR: [-.12, .40, -.58], toeL: -.1, toeR: 1.1 }, { t: .42, hip: [0, .93, 0], pitch: .16, bend: .16, handL: [.52, 1.28, .02], handR: [-.50, 1.32, .18], footL: [.13, .34, .52], footR: [-.13, .36, -.42], toeL: -.25, toeR: .9 }, { t: .75, hip: [0, .92, -.02], pitch: .12, bend: .14, handL: [.52, 1.18, .05], handR: [-.52, 1.18, .1], footL: [.13, .18, .36], footR: [-.13, .30, -.24], toeL: -.3, toeR: .7 }]],
  // a long way down: arms row for balance
  fall: ['loop', [{ t: 0, hip: [0, .92, 0], pitch: .2, bend: .15, handL: [.62, 1.42, .1], handR: [-.60, 1.05, .22], footL: [.18, .24, .16], footR: [-.16, .30, -.22], toeL: .3, toeR: .6 }, { t: .28, hip: [0, .92, 0], pitch: .16, bend: .2, roll: .05, handL: [.60, 1.25, .34], handR: [-.62, 1.40, -.05], footL: [.18, .30, -.02], footR: [-.17, .24, .02], toeL: .5, toeR: .4 }, { t: .56, hip: [0, .92, 0], pitch: .2, bend: .15, roll: -.04, handL: [.62, 1.02, .20], handR: [-.62, 1.44, .16], footL: [.17, .28, -.24], footR: [-.18, .24, .18], toeL: .6, toeR: .3 }, { t: .84, hip: [0, .92, 0], pitch: .18, bend: .15, handL: [.62, 1.30, -.12], handR: [-.60, 1.22, .34], footL: [.18, .24, .02], footR: [-.17, .30, -.04], toeL: .4, toeR: .5 }, { t: 1.12, hip: [0, .92, 0], pitch: .2, bend: .15, handL: [.62, 1.42, .1], handR: [-.60, 1.05, .22], footL: [.18, .24, .16], footR: [-.16, .30, -.22], toeL: .3, toeR: .6 }]],
  land: ['once', [{ t: 0, hip: [0, .86, 0], pitch: .15, bend: .2, handL: [.46, 1.10, .16], handR: [-.46, 1.10, .16], footL: [.15, .102, .10], footR: [-.15, .102, -.04] }, { t: .13, hip: [0, .60, -.10], pitch: .5, bend: .5, head: [-.5, 0, 0], handL: [.40, .62, .22], handR: [-.40, .62, .22], footL: [.15, .102, .10], footR: [-.15, .102, -.04] }, { t: .42, hip: [0, .85, -.02], pitch: .16, bend: .2, head: [-.15, 0, 0], handL: [.33, .84, .06], handR: [-.33, .84, .06], footL: [.14, .102, .07], footR: [-.14, .102, -.03] }, { t: .62, hip: [0, .892, 0], footL: [.12, .102, .03], footR: [-.12, .102, -.02] }]],
  // over the shoulder and up again, for a hard landing or to get out of the way
  roll: ['once', [{ t: 0, hip: [0, .72, 0], pitch: .5, bend: .6, handL: [.24, .55, .42], handR: [-.24, .50, .48], footL: [.12, .102, .05], footR: [-.12, .14, -.25], toeR: .7, head: [.3, 0, 0], spin: 0 }, { t: .16, hip: [0, .50, 0], pitch: .8, bend: 1.0, handL: [.22, .20, .40], handR: [-.20, .16, .44], footL: [.10, .16, -.42], footR: [-.10, .20, -.50], toeL: .9, toeR: 1, head: [.9, .3, 0], spin: .6 }, { t: .34, hip: [0, .34, 0], pitch: .9, bend: 1.2, handL: [.24, .22, .34], handR: [-.24, .20, .34], footL: [.10, .16, .30], footR: [-.10, .22, .32], head: [1, .2, 0], spin: 2.6 }, { t: .54, hip: [0, .36, 0], pitch: .8, bend: 1.1, handL: [.26, .30, .34], handR: [-.26, .30, .34], footL: [.12, .12, .28], footR: [-.12, .16, .20], head: [.6, 0, 0], spin: 4.9 }, { t: .72, hip: [0, .56, 0], pitch: .6, bend: .6, handL: [.30, .45, .36], handR: [-.30, .42, .36], footL: [.13, .102, .12], footR: [-.13, .13, -.16], toeR: .6, head: [-.2, 0, 0], spin: 2 * PI }, { t: .95, hip: [0, .86, 0], pitch: .14, bend: .2, handL: [.30, .92, .12], handR: [-.30, .92, .16], footL: [.12, .102, .10], footR: [-.12, .102, -.12], spin: 2 * PI }]],
  // hands on the edge, one knee up, over and standing. The body itself is carried by the player
  heave: ['once', [{ t: 0, hip: [0, .90, 0], pitch: .02, handL: [.25, 1.55, .36], handR: [-.25, 1.55, .36], footL: [.12, .20, -.05], footR: [-.12, .16, -.08], toeL: .4, toeR: .5, head: [-.5, 0, 0], grip: .55 }, { t: .28, hip: [0, .90, 0], pitch: .35, bend: .3, handL: [.28, 1.02, .34], handR: [-.28, 1.02, .34], elbowL: [.8, .3, -.8], elbowR: [-.8, .3, -.8], footL: [.13, .34, .10], footR: [-.12, .14, -.16], toeL: .3, toeR: .7, head: [-.3, 0, 0], grip: .4 }, { t: .55, hip: [0, .80, 0], pitch: .75, bend: .55, handL: [.30, .52, .40], handR: [-.30, .52, .40], elbowL: [1, .1, -.6], elbowR: [-1, .1, -.6], footL: [.16, .30, .30], footR: [-.12, .10, -.34], toeL: 0, toeR: .9, head: [-.5, 0, 0], grip: .1 }, { t: .85, hip: [0, .72, 0], pitch: .55, bend: .45, handL: [.32, .48, .42], handR: [-.30, .72, .20], footL: [.15, .102, .20], footR: [-.12, .24, -.28], toeR: .8, head: [-.3, 0, 0], grip: .1 }, { t: 1.15, hip: [0, .88, 0], pitch: .08, bend: .1, handL: [.31, .88, .06], handR: [-.31, .88, .06], footL: [.12, .102, .05], footR: [-.12, .102, -.05], grip: .15 }]],
  // over something as high as the hips, one hand on it
  vault: ['once', [{ t: 0, hip: [0, .90, 0], pitch: .25, bend: .2, handL: [.26, 1.08, .44], handR: [-.26, 1.18, .10], footL: [.12, .30, .18], footR: [-.12, .14, -.40], toeR: .9 }, { t: .20, hip: [0, 1.10, 0], pitch: .35, roll: -.45, bend: .15, tip: .2, handL: [.42, .80, .16], handR: [-.55, 1.40, .10], footL: [-.10, .72, .34], footR: [-.52, .78, -.10], toeL: .3, toeR: .5 }, { t: .42, hip: [0, 1.08, 0], pitch: .15, roll: -.35, bend: .2, handL: [.46, .84, -.22], handR: [-.55, 1.35, .22], footL: [-.16, .62, .50], footR: [-.40, .66, .28], toeL: .2, toeR: .3 }, { t: .62, hip: [0, .92, 0], pitch: .15, bend: .2, handL: [.46, 1.05, -.05], handR: [-.46, 1.10, .20], footL: [.10, .16, .28], footR: [-.14, .34, -.05], toeL: -.1, toeR: .4 }]],
};
const draw = () => { for (const [n, [kind, keys]] of Object.entries(DRAWN)) MOVES[n] = new Drawn(n, kind, keys); };

/* ============ Skeleton ====================================================================================================== */
// Rests with every joint unturned, so a joint's turn W is simply "how far from the rest picture", in the figure's own axes.
class Skeleton {
  constructor() { this.W = Array.from({ length: COUNT }, Q); this.P = Array.from({ length: COUNT }, V); this.off = REST.map((r, i) => PARENT[i] < 0 ? r.clone() : r.clone().sub(REST[PARENT[i]])); this.len = {}; for (const s of ['L', 'R']) for (const [a, b] of [['Thigh', 'Calf'], ['Calf', 'Foot'], ['UpperArm', 'Forearm'], ['Forearm', 'Hand']]) this.len[`${s}_${a}`] = REST[INDEX[`${s}_${a}`]].distanceTo(REST[INDEX[`${s}_${b}`]]); }
  /** every joint's place and turn from a pose */
  lay(pose) { for (let i = 0; i < COUNT; i++) { const p = PARENT[i]; if (p < 0) { this.W[i].copy(pose.q[i]); this.P[i].copy(pose.p); } else { this.W[i].multiplyQuaternions(this.W[p], pose.q[i]); this.P[i].copy(this.off[i]).applyQuaternion(this.W[p]).add(this.P[p]); } } }
  /** a joint was turned: take what hangs on it along. until: joints from there on are left alone */
  follow(i, pose) { for (let k = i + 1; k < COUNT; k++) { let p = PARENT[k]; while (p > i) p = PARENT[p]; if (p !== i) continue; const up = PARENT[k]; this.W[k].multiplyQuaternions(this.W[up], pose.q[k]); this.P[k].copy(this.off[k]).applyQuaternion(this.W[up]).add(this.P[up]); } }
  /** write a joint's turn back into the pose after it was changed directly */
  keep(i, pose) { const p = PARENT[i]; if (p < 0) pose.q[i].copy(this.W[i]); else pose.q[i].copy(this.W[p]).invert().multiply(this.W[i]); }
}

/* ============ Hands ========================================================================================================= */
/** the resting hand: which way the fingers point and which way the palm looks. From the figure itself, once */
const PALMS = {}, THUMB = .74; function palmOf(k) { return PALMS[k] ||= (() => { const r = n => REST[INDEX[k + n]], fingers = V().subVectors(r('_Finger2'), r('_Hand')).normalize(), palm = V().subVectors(r('_Finger4'), r('_Finger1')).multiplyScalar(k === 'L' ? 1 : -1).cross(fingers).normalize(); const thumb = V().subVectors(r('_Finger02'), r('_Finger0')); thumb.addScaledVector(palm, -thumb.dot(palm)).addScaledVector(fingers, -thumb.dot(fingers) * .9).normalize().cross(palm).normalize(); return { fingers, palm, thumb, side: V().crossVectors(fingers, palm) }; })(); }
/** the turn that points the fingers one way and the palm another */
function handTurn(k, fingers, palm) { const h = palmOf(k), f = V().copy(fingers).normalize(), p = V().copy(palm).addScaledVector(f, -f.dot(palm)).normalize(), m = a => new THREE.Matrix4().makeBasis(...a); return Q().setFromRotationMatrix(m([f, p, V().crossVectors(f, p)]).multiply(m([h.fingers, h.palm, h.side]).transpose())); }

/* ============ Limbs ========================================================================================================= */
/** Puts the end of an arm or leg on a point. loose: the hand follows the forearm, otherwise it keeps its direction in the room. pole: which way the elbow or knee points; without it the limb keeps the plane it is in. turn: the hand's or foot's own turn. weight 0..1 */
function reach(S, pose, a, b, c, goal, { pole = null, turn = null, weight = 1, stretch = .998, loose = false } = {}) {
  if (weight <= 0) return; const A = S.P[a], B = S.P[b], C = S.P[c], l1 = A.distanceTo(B), l2 = B.distanceTo(C), t = _a.copy(C).lerp(goal, weight), d = _b.subVectors(t, A), L = clamp(d.length(), abs(l1 - l2) + .02, (l1 + l2) * stretch); d.normalize();
  const bend = _c; if (pole) { bend.copy(pole); if (weight < 1) { _d.subVectors(B, A); _d.addScaledVector(d, -_d.dot(d)).normalize(); bend.normalize().lerp(_d, 1 - weight); } } else bend.subVectors(B, A); bend.addScaledVector(d, -bend.dot(d)); if (bend.lengthSq() < 1e-8) bend.set(d.y, -d.x, .01); bend.normalize();
  const x = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), y = sqrt(max(0, 1 - x * x)), was1 = _d.subVectors(B, A).normalize(), new1 = _e.copy(d).multiplyScalar(x).addScaledVector(bend, y); const keepEnd = _r.copy(S.W[c]), hang = loose && pose.q[c].clone();
  _q.setFromUnitVectors(was1, new1); S.W[a].premultiply(_q); const mid = V().copy(new1).multiplyScalar(l1).add(A), end = V().copy(d).multiplyScalar(L).add(A);
  const was2 = _d.subVectors(C, B).applyQuaternion(_q).normalize(); S.W[b].premultiply(_q); _q.setFromUnitVectors(was2, _e.subVectors(end, mid).normalize()); S.W[b].premultiply(_q);
  S.keep(a, pose); S.keep(b, pose); B.copy(mid); C.copy(end); if (hang) keepEnd.multiplyQuaternions(S.W[b], hang); if (turn) near(keepEnd, turn, weight); S.W[c].copy(keepEnd); S.keep(c, pose); S.follow(c, pose);
}

/* ============ Blending ====================================================================================================== */
// When the motion changes, the difference between the old and the new picture is remembered and fades away while the new one already plays.
// Nothing is ever played twice at once, so feet and hands stay crisp and no change can jump.
class Fade {
  constructor() { this.x = Array.from({ length: COUNT }, V); this.v = Array.from({ length: COUNT }, V); this.px = V(); this.pv = V(); this.live = false; }
  /** now: the pose on screen, before: the one a moment earlier, next/nextLater: the new motion now and a moment later */
  start(now, before, next, later, dt) { const w = V(); for (let i = 0; i < COUNT; i++) { turnOf(_q.copy(now.q[i]).multiply(_r.copy(next.q[i]).invert()), this.x[i]); if (dt > 0) { turnOf(_q.copy(now.q[i]).multiply(_r.copy(before.q[i]).invert()), this.v[i]).divideScalar(dt); turnOf(_q.copy(later.q[i]).multiply(_r.copy(next.q[i]).invert()), w).divideScalar(dt); this.v[i].sub(w).clampLength(0, 14); } else this.v[i].set(0, 0, 0); }
    this.px.subVectors(now.p, next.p); if (dt > 0) this.pv.subVectors(now.p, before.p).sub(_a.subVectors(later.p, next.p)).divideScalar(dt).clampLength(0, 4); else this.pv.set(0, 0, 0); this.live = true; }
  apply(pose, dt, half) { if (!this.live) return; const y = 1.386294 / half, e = exp(-y * dt); let most = 0; const fade = (x, v) => { const a = v.x + x.x * y, b = v.y + x.y * y, c = v.z + x.z * y; x.set(e * (x.x + a * dt), e * (x.y + b * dt), e * (x.z + c * dt)); v.set(e * (v.x - a * y * dt), e * (v.y - b * y * dt), e * (v.z - c * y * dt)); };
    for (let i = 0; i < COUNT; i++) { const x = this.x[i]; fade(x, this.v[i]); const l = x.length(); most = max(most, l); if (l > 1e-5) pose.q[i].premultiply(_q.setFromAxisAngle(_a.copy(x).divideScalar(l), l)); } fade(this.px, this.pv); pose.p.add(this.px); if (most < .002 && this.px.length() < .001) this.live = false; }
}
/** a turn as axis times angle, the short way */
function turnOf(q, out) { if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const s = sqrt(q.x * q.x + q.y * q.y + q.z * q.z); if (s < 1e-7) return out.set(0, 0, 0); const a = 2 * atan2(s, q.w); return out.set(q.x, q.y, q.z).multiplyScalar(a / s); }

/* ============ Walking ======================================================================================================= */
// From a stroll to a sprint: the two recordings on either side of the wanted speed play in step, left heel with left heel, and the
// stride decides how fast they play. So the feet never slide, at any speed.
const GAITS = ['stroll', 'amble', 'easy', 'walk', 'brisk', 'jog', 'run', 'sprint'];
class Gait {
  constructor() { this.phase = 0; this.low = new Pose(); this.high = new Pose(); this.running = false; }
  /** speed in metres a second; dt moves the feet on. manner: 'limp' or 'drunk' */
  at(speed, dt, out, manner = null) { let a, b, t; const v = max(speed, .02);
    if (manner && MOVES[manner]) { a = MOVES[v > 2.4 && manner === 'limp' ? 'limprun' : manner]; b = a; t = 0; }
    else { this.running = this.running ? v > 2.05 : v > 2.3; const set = GAITS.map(g => MOVES[g]), from = this.running ? 5 : 0, to = this.running ? 7 : 4; let i = from; while (i < to - 1 && set[i + 1].speed < v) i++; a = set[i]; b = set[i + 1]; t = clamp((v - a.speed) / (b.speed - a.speed), 0, 1); }
    const stride = mix(a.speed * a.seconds, b.speed * b.seconds, t), rate = v / stride; this.phase = (this.phase + dt * clamp(rate, 0, 2.2)) % 1; this.rate = rate;
    a.at((this.phase + a.strike) * a.seconds, out); if (t > 0) { b.at((this.phase + b.strike) * b.seconds, this.high); out.toward(this.high, t); } return out; }
}

/* ============ Hats ========================================================================================================== */
// Felt hats of the time, made from an oval head line: brim, crown, ribbon. Axes and measures are the resting figure's, so a hat simply hangs on the head joint.
const HATS = {
  // a snap-brim fedora of 1928: 2 1/2 inch brim, tall crown with a center dent and a pinch on both sides, wide grosgrain ribbon
  fedora: { felt: 0x5a4a3b, ribbon: 0x1f1a17, crown: .114, taper: .84, dent: .034, pinch: .034, brim: .060, roll: .015, snap: .017, band: .036 },
  // the slouch hat of the first settlers: soft felt, low round crown, wide uneven brim
  slouch: { felt: 0x4a3d2e, ribbon: 0x2b2219, crown: .098, taper: .90, dent: .012, pinch: .006, brim: .088, roll: .020, snap: .012, band: .016 },
  // the cab driver's cap: soft wide top, stiff band, short shiny peak
  cap: { felt: 0x3b3a38, ribbon: 0x17150f, crown: .088, taper: 1.20, dent: .004, pinch: 0, brim: 0, peak: .052, band: .036, badge: true },
};
const HATLINE = 1.737;
export function makeHat(kind = 'fedora', light = null) {
  const h = HATS[kind], N = 48, pos = [], col = [], idx = [], ring = [], C = new THREE.Color(), felt = new THREE.Color(h.felt), ribbon = new THREE.Color(h.ribbon), at = V(0, HATLINE, .019), rx = .0915, rz = .1105, tip = .075;
  // one ring round the head: how wide, how high, and what shapes it
  const add = (wide, y, shape, color, dark = 1) => { ring.push(pos.length / 3); for (let i = 0; i < N; i++) { const a = i / N * 2 * PI, sx = sin(a), cz = cos(a), p = shape(sx, cz, wide, y); pos.push(p[0], p[1], p[2]); C.copy(color).multiplyScalar(dark); col.push(C.r, C.g, C.b); } };
  const oval = (sx, cz, w, y) => [sx * (rx + w), y, cz * (rz + w)];
  const brim = (w, under) => (sx, cz, _, y) => { const f = max(0, cz), b = max(0, -cz), k = w / (h.brim || 1); return [sx * (rx + w * .92), y + under + k * k * (h.roll * abs(sx) ** 1.5 + h.roll * 1.1 * b * b) - k * k * h.snap * f ** 1.6, cz * (rz + w * (1 + .10 * f))]; };
  const crown = (u, inner = 1) => (sx, cz, _, y) => { const t = mix(1, h.taper, u ** 1.3) * inner * (1 - .10 * step(u, .78, 1.02) ** 2), front = max(0, cz), pin = h.pinch * step(u, .25, .95) * exp(-(((atan2(abs(sx), cz) - .66) / .36) ** 2)), side = 1 - pin / rx; return [sx * rx * t * side, y + h.crown * u * (1 - .10 * front * u) + .010 * u * max(0, -cz), cz * rz * t - pin * .5 + (h.taper > 1 ? .012 * u * cz : 0)]; };
  if (h.brim) { add(0, 0, brim(0, -.004), felt, .55); for (const w of [.3, .65, 1]) add(0, 0, brim(h.brim * w, -.0035), felt, .8); for (const w of [1.015, .65, .3, .03]) add(0, 0, brim(h.brim * w, .0015), felt, w > 1 ? .8 : 1); }
  else add(0, -.004, oval, ribbon, .6);
  add(.0022, .002, oval, ribbon); add(.0022, h.band * .5, (sx, cz) => { const p = crown(h.band * .5 / h.crown)(sx, cz, 0, 0); return [p[0] * 1.022, p[1], p[2] * 1.018]; }, ribbon, 1.25); add(.002, h.band, (sx, cz) => { const p = crown(h.band / h.crown)(sx, cz, 0, 0); return [p[0] * 1.02, p[1], p[2] * 1.016]; }, ribbon, .9); add(0, 0, crown(h.band / h.crown + .012), felt, .8);
  for (const u of [.45, .58, .7, .8, .88, .94, .98]) add(0, 0, crown(u), felt); add(0, 0, crown(1, .93), felt); const top = (k, d) => (sx, cz) => { const p = crown(1, .93)(sx, cz, 0, 0); return [p[0] * k, p[1] - d * (h.taper > 1 ? 1 : exp(-((p[0] * k / .030) ** 2)) * (.55 + .45 * (1 - abs(cz) * k))) - (h.taper > 1 ? 0 : .004 * (1 - k)), p[2] * k]; };
  for (const [k, d] of [[.86, .35], [.66, .85], [.42, 1], [.2, 1], [.02, 1]]) add(0, 0, top(k, h.dent * d), felt, 1 - .22 * d);
  for (let r = 0; r + 1 < ring.length; r++) for (let i = 0; i < N; i++) { const a = ring[r] + i, b = ring[r] + (i + 1) % N, c = ring[r + 1] + i, d = ring[r + 1] + (i + 1) % N; idx.push(a, b, c, b, d, c); }
  if (h.peak) { const s = pos.length / 3, n = 16; for (let j = 0; j < 4; j++) for (let i = 0; i <= n; i++) { const a = (i / n - .5) * 2.15, k = j / 3, w = h.peak * cos(a * .72) ** 1.1 * k; pos.push(sin(a) * (rx + .002 + w * .8), -.002 - k * k * .020 - k * .006, cos(a) * (rz + .002 + w)); C.setHex(0x0c0b0a); col.push(C.r, C.g, C.b); } for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const a = s + j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } }
  // the bow on the left side of the ribbon
  const box = (x, y, z, w, hh, d, color, tilt = 0) => { const g = new THREE.BoxGeometry(w, hh, d); g.rotateX(tilt); g.translate(x, y, z); const s = pos.length / 3; pos.push(...g.attributes.position.array); for (let i = 0; i < g.attributes.position.count; i++) { C.copy(color); col.push(C.r, C.g, C.b); } idx.push(...Array.from(g.index.array, i => i + s)); };
  if (h.brim) { box(rx + .0035, h.band * .5, -.012, .004, h.band * .92, .034, ribbon); box(rx + .006, h.band * .5, -.012, .004, h.band * .8, .009, ribbon); } if (h.badge) box(0, h.band * .5, rz + .003, .030, .022, .004, new THREE.Color(0xc79a3c));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.rotateX(tip); g.rotateZ(-.035); g.translate(at.x, at.y, at.z);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .5 }); light?.(m); const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}

/* ============ Figure ======================================================================================================== */
const FOOT = { ankle: .102, toe: .002 };      // how high the two joints of a flat foot are above the sole
const material = (m, light) => { const q = new THREE.MeshStandardMaterial({ map: m.map, normalMap: m.normalMap, roughness: .85, metalness: 0, alphaTest: m.alphaTest, side: m.side, envMapIntensity: .5 }); q.name = m.name;
  // the surface picture holds the bumps in red and green and the gloss in blue
  if (m.normalMap) q.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'vec4 surf = texture2D( normalMap, vNormalMapUv ); float roughnessFactor = 1.02 - surf.b * .72;').replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3( surf.xy * 2. - 1., 0. ); mapN.xy *= normalScale; mapN.z = sqrt( max( .05, 1. - dot( mapN.xy, mapN.xy ) ) ); normal = normalize( tbn * mapN );'); }; light?.(q); return q; };

/** the same skin without the triangles above the hat line */
const bald = new Map(); function under(g) { if (bald.has(g)) return bald.get(g); const p = g.attributes.position, I = g.index.array, keep = [], hid = i => p.getY(i) > HATLINE + .014 - (p.getZ(i) - .019) * .075; for (let i = 0; i < I.length; i += 3) if (!(hid(I[i]) && hid(I[i + 1]) && hid(I[i + 2]))) keep.push(I[i], I[i + 1], I[i + 2]); const n = new THREE.BufferGeometry(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setIndex(keep); bald.set(g, n); return n; }

/** One person. ground(x, z): height of the ground in metres in the world of the figure's parent; light(material): what the game does to materials */
export class Figure {
  constructor({ light = null, ground = () => 0, shade = true } = {}) {
    this.group = new THREE.Group(); this.S = new Skeleton(); this.pose = new Pose(); this.shown = new Pose(); this.before = new Pose(); this.t1 = new Pose(); this.t2 = new Pose(); this.fade = new Fade(); this.gait = new Gait(); this.ground = ground; this.light = light; this.first = true;
    const bones = Array.from({ length: COUNT }, () => new THREE.Bone()), sk = this.skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); sk.computeBoneTexture(); sk.update = () => {}; this.meshes = [];
    model.traverse(o => { if (!o.isSkinnedMesh) return; const m = new THREE.SkinnedMesh(o.geometry, material(o.material, light)); m.bindMode = THREE.DetachedBindMode ?? 'detached'; m.bindMatrix.identity(); m.bindMatrixInverse.identity(); m.skeleton = sk; m.frustumCulled = false; m.castShadow = m.receiveShadow = shade; this.meshes.push(m); this.group.add(m); });
    this.held = {}; this.x = V(); this.heading = 0; this.speed = 0; this.time = 0; this.play = { name: 'stand', clip: MOVES.stand, t: 0, rate: 1, hit: {} }; this.lean = { x: { x: 0, v: 0 }, z: { x: 0, v: 0 } }; this.twist = { x: 0, v: 0 }; this.nod = { x: 0, v: 0 }; this.turnHead = { x: 0, v: 0 };
    this.feet = { L: { h: { x: 0, v: 0 }, at: V(), on: false, off: V() }, R: { h: { x: 0, v: 0 }, at: V(), on: false, off: V() } }; this.sink = { x: 0, v: 0 }; this.hands = { L: null, R: null }; this.reachIn = { L: { x: 0, v: 0 }, R: { x: 0, v: 0 } }; this.half = .09; this.wants = { lean: 0, side: 0, twist: 0, nod: 0, head: 0 }; }

  /** something that moves with a joint: a hat, a gun. Its own axes are the figure's while it rests */
  attach(joint, thing) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.add(thing); this.group.add(g); const e = { i: INDEX[joint], g }; (this.things ||= []).push(e); return () => { g.removeFromParent(); this.things.splice(this.things.indexOf(e), 1); }; }

  /** other cloth on the same coat: 'homespun' for the years before 1850. The picture comes when it is loaded */
  dress(kind) { new THREE.TextureLoader().load(textureFile(`people/${kind}.webp`), t => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; for (const m of this.meshes) if (m.material.name === 'suit') { m.material.map = t; m.material.needsUpdate = true; } }); return this; }

  /** puts a hat on, or with null takes it off. Hair and scalp under the crown are left out, so nothing pokes through the felt */
  wear(kind) { this.hatOff?.(); this.hatOff = null; for (const m of this.meshes) if (m.full) { m.geometry = m.full; } if (!kind) return; this.hatOff = this.attach('Head', this.hat = makeHat(kind, this.light)); for (const m of this.meshes) if (m.material.name !== 'suit') { m.full ||= m.geometry; m.geometry = under(m.full); } }

  /** another motion from here on. from: second to start at, or 'match' to begin where the body already nearly is */
  go(name, { from = 0, half = .09, rate = 1, then = null, on = null } = {}) { const clip = MOVES[name]; if (!clip && name !== 'gait') return; const p = { name, clip, t: 0, rate, then, on, hit: {} };
    if (name === 'gait') this.gait.phase = this.match(ph => { this.gait.phase = ph; return this.gait.at(this.speed, 0, this.t1); }, 1, 16); else p.t = from === 'match' ? this.match(t => clip.at(t, this.t1), clip.seconds, 24) : from; this.play = p; this.half = half; this.fresh = true; }
  /** which moment of a motion looks most like the body now: legs count most */
  match(at, length, n) { let best = 1e9, t0 = 0; const legs = ['L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'Spine', 'L_UpperArm', 'R_UpperArm'].map(n => INDEX[n]); for (let k = 0; k < n; k++) { const t = length * k / n, p = at(t); let d = abs(p.p.y - this.shown.p.y) * 4; for (const i of legs) d += 1 - abs(p.q[i].dot(this.shown.q[i])) ** 2 + .3 * (1 - abs(p.q[i].dot(_q.copy(this.shown.q[i]).multiply(_r.copy(this.before.q[i]).invert()).multiply(this.shown.q[i]))) ** 2); if (d < best) { best = d; t0 = t; } } return t0; }
  source(dt, out) { const p = this.play; if (p.name === 'gait') { const was = this.gait.running; this.gait.at(this.speed, dt, out, this.manner); if (was !== this.gait.running && !this.fresh) { this.fresh = true; this.half = .11; } return out; } p.t += dt * p.rate; if (p.clip.kind === 'loop' && p.t > p.clip.seconds - .02) { p.t = 0; this.fresh = true; this.half = .25; } return p.clip.at(p.t, out); }

  /** place: where the feet stand (metres, parent's axes) and which way the body faces. */
  update(dt) { const { S, pose, shown, before, play: p } = this; this.time += dt;
    this.source(dt, pose); if (p.clip && p.clip.kind === 'once' && p.t >= p.clip.seconds && !p.done) { p.done = true; p.then?.(); }
    if (p.on) for (const k in p.on) if (!p.hit[k] && p.t >= +k) { p.hit[k] = 1; p.on[k](); }
    if (this.first) { this.first = this.fresh = false; shown.copy(pose); before.copy(pose); }
    if (this.fresh) { this.t1.copy(pose); if (this.play.name === 'gait') { const ph = this.gait.phase; this.gait.at(this.speed, .016, this.t2); this.gait.phase = ph; } else this.play.clip.at(this.play.t + .016, this.t2); this.fade.start(shown, before, this.t1, this.t2, .016); this.fresh = false; }
    this.fade.apply(pose, dt, this.half);
    if (this.hang) { const w = this.hangIn = min(1, (this.hangIn || 0) + dt / .25); pose.p.lerp(this.hang.hip, w); pose.p.x += this.hang.sway * w; } else this.hangIn = 0;
    before.copy(shown); shown.copy(pose);      // remembered without lean, twist and nod: those go on by themselves, and would count twice after a change
    // the body leans into starts, stops and turns, twists to where it aims, and the head looks
    const w = this.wants, lx = ease(this.lean.x, w.lean, .12, dt), lz = ease(this.lean.z, w.side, .12, dt), tw = ease(this.twist, w.twist, .07, dt), nod = ease(this.nod, w.nod, .09, dt), hd = ease(this.turnHead, w.head, .1, dt);
    if (abs(lx) + abs(lz) > .001) { _q.setFromEuler(new THREE.Euler(lx, 0, lz)); pose.q[0].premultiply(_q); pose.p.applyQuaternion(_q); }
    const add = (n, x, y) => { if (abs(x) + abs(y) < .0005) return; const i = INDEX[n]; S.W[i].premultiply(_q.setFromAxisAngle(UP, y)); _a.copy(LEFT).applyQuaternion(_r.setFromAxisAngle(UP, this.facing || 0)); S.W[i].premultiply(_q.setFromAxisAngle(_a, x)); S.keep(i, pose); S.follow(i, pose); };
    S.lay(pose); this.facing = 0; for (const [n, k] of [['Spine', .3], ['Spine1', .35], ['Spine2', .35]]) add(n, nod * k * .6, tw * k); this.facing = tw; add('Neck', nod * .15, hd * .35); add('Head', nod * .25, hd * .65);
    this.shape?.(S, pose, dt);      // js/body.js bends him from here
    this.plant(dt); this.hold(dt); this.write(); }

  /** feet: a foot that carries the body stays where it stands, and both rest on the real ground */
  plant(dt) { const { S, pose, feet, x } = this, c = cos(this.heading), s = sin(this.heading), out = p => V(x.x + p.x * c + p.z * s, 0, x.z - p.x * s + p.z * c); if (this.floating) { const fade = exp(-dt * 14); for (const k of ['L', 'R']) { const f = feet[k], o = f.off.multiplyScalar(fade); f.on = false; f.h.x *= fade; f.h.v = 0; if (!this.rungs && o.lengthSq() > 1e-5) { const A = S.P[INDEX[k + '_Foot']]; reach(S, pose, INDEX[k + '_Thigh'], INDEX[k + '_Calf'], INDEX[k + '_Foot'], V(A.x + o.x * c - o.z * s, A.y + f.h.x, A.z + o.x * s + o.z * c)); } } const d = ease(this.sink, 0, .08, dt); pose.p.y += d; for (const q of S.P) q.y += d; if (this.rungs) for (const k of ['L', 'R']) reach(S, pose, INDEX[k + '_Thigh'], INDEX[k + '_Calf'], INDEX[k + '_Foot'], this.rungs[k], { pole: _p.set(sideways(k) * .45, .1, 1), weight: this.rungs.w }); return; }
    let low = 0; const goals = {}; for (const k of ['L', 'R']) { const f = feet[k], ankle = S.P[INDEX[k + '_Foot']], toe = S.P[INDEX[k + '_Toe0']], w = out(ankle), t = out(toe); const high = min(ankle.y - FOOT.ankle, toe.y - FOOT.toe), down = high < .03;
      const g = max(this.ground(w.x, w.z), this.ground(t.x, t.z) - (down ? 0 : .02)) - x.y; ease(f.h, g, down ? .03 : .05, dt);
      if (down && !f.on) { f.on = true; f.at.copy(w).add(f.off); } else if (!down && f.on) { f.on = false; }
      if (f.on) { f.off.subVectors(f.at, w); f.off.y = 0; if (f.off.length() > .16) { f.at.addScaledVector(f.off, .16 / f.off.length() - 1); f.off.setLength(.16); } if (this.speed < .1 && this.play.name !== 'gait' && f.off.length() > .05) f.at.addScaledVector(f.off, -min(1, dt * 6)); } else f.off.multiplyScalar(exp(-dt * 11));
      const o = f.off, goal = V(ankle.x + o.x * c - o.z * s, ankle.y + f.h.x, ankle.z + o.x * s + o.z * c); goals[k] = goal; if (f.on || this.speed < .3) low = min(low, f.h.x); }
    const drop = ease(this.sink, clamp(low * mix(1, .55, step(this.speed, .3, 1)), -.5, 0) - (this.squat || 0) * .30, .06, dt); if (abs(drop) > .0005) { pose.p.y += drop; for (const p of S.P) p.y += drop; }
    for (const k of ['L', 'R']) { const i = INDEX[k + '_Foot'], goal = goals[k]; if (goal.distanceToSquared(S.P[i]) > 1e-7) reach(S, pose, INDEX[k + '_Thigh'], INDEX[k + '_Calf'], i, goal); } }

  /** hands on things: { at: V, turn: Q, pole: V, grip } in the figure's own axes, or a function giving that */
  hold(dt) { for (const k of ['L', 'R']) { const h = this.hands[k], e = this.reachIn[k]; const w = ease(e, h ? 1 : 0, h?.half ?? .07, dt); const g = typeof h === 'function' ? h() : h; if (g) this.last = { ...this.last, [k]: g }; const u = g || this.last?.[k]; if (w > .003 && u) { reach(this.S, this.pose, INDEX[k + '_UpperArm'], INDEX[k + '_Forearm'], INDEX[k + '_Hand'], u.at, { pole: u.pole, turn: u.turn, weight: min(1, w), loose: true }); if (u.grip !== undefined) this.curl(k, u.grip, w); } } }
  /** closes the fingers: 0 flat, 1 a fist. trigger: the first finger on its own */
  curl(k, grip, w = 1, point = grip) { const S = this.S, hand = INDEX[k + '_Hand'], across = _c.subVectors(REST[INDEX[k + '_Finger1']], REST[INDEX[k + '_Finger4']]).normalize().multiplyScalar(k === 'L' ? -1 : 1); for (let f = 0; f < 5; f++) for (const [j, a] of [['', 1.1], ['1', 1.5], ['2', .9]]) { const i = INDEX[`${k}_Finger${f}${j}`], g = f === 1 ? point : grip; if (f) _q.setFromAxisAngle(across, a * g); else _q.setFromAxisAngle(palmOf(k).thumb, a * THUMB * grip);      // the thumb folds over the fingers
      near(this.pose.q[i], _q, w); } S.follow(hand, this.pose); }

  /** where a joint is, metres, in the axes of the figure's parent */
  where(joint, out) { return out.copy(this.S.P[INDEX[joint]]).applyAxisAngle(UP, this.heading).add(this.x); }

  write() { const { S, skeleton: k, group } = this, m = k.boneMatrices; for (let i = 0; i < COUNT; i++) { _m.compose(S.P[i], S.W[i], ONE); _n.makeTranslation(-REST[i].x, -REST[i].y, -REST[i].z); _m.multiply(_n); _m.toArray(m, i * 16); } k.boneTexture.needsUpdate = true;
    for (const t of this.things || []) { t.g.matrix.fromArray(m, t.i * 16); t.g.matrixWorldNeedsUpdate = true; } group.position.copy(this.x); group.rotation.y = this.heading; }
}
const _p = V(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), ONE = V(1, 1, 1);

export { FEET, V, Q, UP, LEFT, AHEAD, clamp, mix, step, swing, ease, near, turnOf, reach, palmOf, handTurn, Pose, Clip, Skeleton, Fade, Gait, INDEX, REST, PARENT, model as MODEL };

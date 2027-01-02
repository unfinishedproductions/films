// Joints: what bones allow. An elbow and a knee are hinges that bend one way only. The upper arm rolls in the shoulder, the forearm turns
// between elbow and wrist, and each only goes as far as a person's does. Every arm and leg that is led to a point goes through here.
// Measures: average ranges of the American Academy of Orthopaedic Surgeons, in degrees. Sections: Measures | The resting limb | Reading | Leading
import * as THREE from 'three';
import { INDEX, REST, palmOf, ease, near, clamp, mix, step } from './figures.js';

const { PI, sin, cos, abs, min, max, sqrt, atan2, acos } = Math, rad = PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();

/* ============ Measures ====================================================================================================== */
export const RANGE = {
  elbow: [0, 150], out: 90, in: 70, /* upper arm rolled outward and inward */ outLow: 62, /* outward with the arm hanging */ back: 55, across: 42, /* elbow past the breastbone */ pronate: 82, supinate: 85, wrist: 70,
  knee: [0, 145], hipOut: 48, hipIn: 42, ankle: 56 };

/* ============ The resting limb ============================================================================================== */
// The figure rests with slightly bent elbows and knees, and that bend shows where each hinge lies. The recordings turn about the same line, within 3 degrees.
const LIMBS = {}, basis = (u, n, o = Q()) => o.setFromRotationMatrix(_m.makeBasis(u, n, _x.crossVectors(u, n)));
const _m = new THREE.Matrix4(), _x = V();
function resting(k, arm) { return LIMBS[k + arm] ||= (() => { const [a, b, c] = (arm ? ['_UpperArm', '_Forearm', '_Hand'] : ['_Thigh', '_Calf', '_Foot']).map(n => INDEX[k + n]), u = V().subVectors(REST[b], REST[a]), f = V().subVectors(REST[c], REST[b]), l1 = u.length(), l2 = f.length(); u.normalize(); f.normalize(); const n = V().crossVectors(u, f).normalize();
  const r = { k, arm, o: k === 'L' ? 1 : -1, a, b, c, l1, l2, u, f, n, trunk: INDEX[arm ? 'Spine2' : 'Pelvis'], back: basis(u, n).invert(), zero: 0 }; r.zero = roll(r, u, n, ONE); return r; })(); }
const ONE = Q(), DOWN = V(0, -1, 0);

/* ============ Reading ======================================================================================================= */
const _u = V(), _e = V(), _n = V(), _w = V(), _s = Q(), _t = Q();
/** how far upper arm or thigh is rolled outward in its socket, radians. u: where it points, n: its hinge, T: the turn of the trunk */
function roll(r, u, n, T) { _t.copy(T).invert(); _u.copy(u).applyQuaternion(_t); _e.crossVectors(n, u).applyQuaternion(_t); _n.set(0, 0, r.arm ? 1 : -1).applyQuaternion(_s.setFromUnitVectors(DOWN, _u)); return -r.o * atan2(_w.crossVectors(_n, _e).dot(_u), _n.dot(_e)) - (r.zero || 0); }
/** the part of a turn that goes round a line */
const round = (q, d) => { const a = 2 * atan2(q.x * d.x + q.y * d.y + q.z * d.z, q.w); return a > PI ? a - 2 * PI : a < -PI ? a + 2 * PI : a; };
/** all angles of one limb as it stands, degrees. side: how far the hinge is bent sideways, which no bone can do; roll: outward; turn: how the forearm is turned, palm down counts up; wrist: how far the hand is bent */
export function angles(S, k, arm) { const r = resting(k, arm), u = V().subVectors(S.P[r.b], S.P[r.a]).normalize(), f = V().subVectors(S.P[r.c], S.P[r.b]).normalize(), n = r.n.clone().applyQuaternion(S.W[r.a]), bend = atan2(V().crossVectors(u, f).dot(n), u.dot(f)), T = S.W[r.trunk], ut = u.clone().applyQuaternion(T.clone().invert());
  const straight = S.W[r.a].clone().premultiply(Q().setFromUnitVectors(r.f.clone().applyQuaternion(S.W[r.a]), f)), fore = S.W[r.b].clone().multiply(straight.clone().invert()), end = S.W[r.c].clone().multiply(S.W[r.b].clone().invert()), t1 = round(fore, f) * r.o, t2 = round(end, f) * r.o, d = f.clone().applyQuaternion(end).angleTo(f);
  return { bend: bend / rad, side: Math.asin(clamp(f.dot(n), -1, 1)) / rad, roll: roll(r, u, n, T) / rad, up: acos(clamp(-ut.y, -1, 1)) / rad, back: Math.asin(clamp(-ut.z, -1, 1)) / rad, across: -ut.x * r.o, turn: (t1 + t2) / rad, elbow: t1 / rad, wrist: d / rad }; }

/* ============ Leading ======================================================================================================= */
const A = V(), C = V(), D = V(), B0 = V(), B1 = V(), U = V(), N = V(), Fo = V(), mid = V(), W1 = Q(), W2 = Q(), W3 = Q(), q1 = Q(), q2 = Q(), T_ = Q();
const over = (x, lo, hi) => x < lo ? lo - x : x > hi ? x - hi : 0;
/** how badly a stand of the limb suits a body, 0 is fine */
function strain(r, u, n, T, H, f, palm) { const a = roll(r, u, n, T); const ut = _u, high = 1 - step(ut.y, .55, .9); let s = 0;      // roll() leaves u in the trunk's axes in _u
  if (r.arm) { const up = sqrt(max(0, 1 - ut.y * ut.y)) * (ut.y > 0 ? 1 : .9) + max(0, ut.y); s += (over(a / rad, -RANGE.in + 8, mix(RANGE.outLow, RANGE.out, clamp(up, 0, 1)) - 8) / 20) ** 2 * high * 3; s += (max(0, -ut.z - sin(RANGE.back * rad) * .8) * 5) ** 2; s += (max(0, -ut.x * r.o - .5) * 5) ** 2;
    const x = ut.x * r.o * r.l1 + .17, z = ut.z * r.l1; s += (max(0, .20 - x) * 9) ** 2 * max(0, 1 - abs(z) / .15) * (ut.y < 0 ? 1 : 0);      // not through his ribs
    if (H || palm) { W2.copy(wOf(r, u, n, W1)).premultiply(_s.setFromUnitVectors(_w.copy(r.f).applyQuaternion(W1), f)); const t = (H ? round(q1.copy(H).multiply(W2.invert()), f) * r.o : turnTo(r, W2, f, palm)) / rad; s += (over(t, -RANGE.supinate + 5, RANGE.pronate - 5) / 22) ** 2; } }
  else s += (over(a / rad, -RANGE.hipIn, RANGE.hipOut) / 16) ** 2 * high * 3;
  return s; }
/** how far the forearm turns to show the palm that way */
function turnTo(r, W, f, palm) { _e.copy(palmOf(r.k).palm).applyQuaternion(W); _e.addScaledVector(f, -_e.dot(f)); _n.copy(palm).addScaledVector(f, -palm.dot(f)); if (_n.lengthSq() < .01) return 0; return atan2(_w.crossVectors(_e, _n).dot(f), _e.dot(_n)) * r.o; }
/** the turn of the upper bone that points along u with its hinge along n */
function wOf(r, u, n, o) { return basis(u, n, o).multiply(r.back); }

/** Leads the end of an arm or leg to a point. pole: which way elbow or knee would like to point; end: the turn of hand or foot in the room, palm: only which way the palm looks, the wrist stays straight; without both the end hangs on the limb as it did; free: a small push, the limb keeps the plane it is in; mem: remembers the limb from one picture to the next ({}); weight: 0 leaves the limb as it is. Gives back how much it strains: 0 is at ease, above 1 is more than a body can do */
export function lead(S, pose, k, arm, goal, { pole = null, end = null, palm = null, loose = 0, weight = 1, mem = null, dt = 0, stretch = .996, free = false } = {}) {
  if (weight <= 0) return; const r = resting(k, arm), P = S.P, W = S.W, T = T_.copy(W[r.trunk]); A.copy(P[r.a]); C.copy(P[r.c]).lerp(goal, min(1, weight)); D.subVectors(C, A); const L = clamp(D.length(), sqrt(r.l1 * r.l1 + r.l2 * r.l2 - 2 * r.l1 * r.l2 * cos((180 - RANGE[arm ? 'elbow' : 'knee'][1]) * rad)), (r.l1 + r.l2) * stretch); D.normalize(); C.copy(D).multiplyScalar(L).add(A);
  // which way the joint between would like to go
  // a limb that is almost straight says it by its hinge, not by the little it is bent
  const was = B1.subVectors(P[r.b], A), D0 = Fo.subVectors(P[r.c], A).normalize(); was.addScaledVector(D0, -was.dot(D0)); const plain = was.length(); if (plain > 1e-4) was.multiplyScalar(min(1, plain / .03) / plain); _e.copy(r.n).applyQuaternion(W[r.a]); _e.crossVectors(D0, _e).normalize(); was.addScaledVector(_e, max(.02, 1 - plain / .03)).applyQuaternion(q1.setFromUnitVectors(D0, D)); was.addScaledVector(D, -was.dot(D)).normalize(); if (pole) { B0.copy(pole).addScaledVector(D, -pole.dot(D)); if (B0.lengthSq() < 1e-6) B0.copy(was); B0.normalize(); if (weight < 1) B0.lerp(was, 1 - weight).addScaledVector(D, -B0.dot(D)).normalize(); } else B0.copy(was); if (B0.lengthSq() < .5) B0.copy(was);
  const x = clamp((r.l1 * r.l1 + L * L - r.l2 * r.l2) / (2 * r.l1 * L), -1, 1), y = sqrt(max(0, 1 - x * x)), H = end && loose < 1 ? end : null, W0 = [W[r.a].clone(), W[r.b].clone(), W[r.c].clone()];
  const stand = s => { B1.copy(B0).applyAxisAngle(D, s); U.copy(D).multiplyScalar(x).addScaledVector(B1, y).normalize(); mid.copy(U).multiplyScalar(r.l1).add(A); Fo.subVectors(C, mid).normalize(); N.crossVectors(B1, D).normalize(); };      // the hinge stands square on the plane of the limb
  const old = mem?.live && mem.swing && dt > 0 ? mem.swing.x : null, judge = s => { stand(s); return strain(r, U, N, T, H, Fo, palm) + .14 * s * s + (old === null ? 0 : .22 * (s - old) ** 2); };
  // the nearest stand that a body can take
  let best = 0, c0 = free ? 0 : judge(0); if (c0 > .004) { const STEP = .16; let at = 0, c = c0; for (let i = 1; i <= 12; i++) for (const g of [-1, 1]) { const q = judge(g * i * STEP); if (q < c) { c = q; at = g * i * STEP; } } const l = judge(at - STEP), h = judge(at + STEP), m = l + h - 2 * c; best = at + (m > 1e-6 ? clamp((l - h) / (2 * m), -.5, .5) * STEP : 0); stand(best); c0 = strain(r, U, N, T, H, Fo, palm); }
  let swing = best; if (mem) { const m = mem.swing ||= { x: best, v: 0 }; if (dt > 0 && mem.live) ease(m, best, .03, dt); else { m.x = best; m.v = 0; } swing = m.x; }
  stand(swing);
  // joints swing round, they never flip: at most 5 metres a second
  if (mem) { const b = mem.bend ||= V(), size = y * r.l1; if (mem.live && dt > 0 && size > .004) { b.addScaledVector(D, -b.dot(D)); if (b.lengthSq() > .02) { b.normalize(); const a = atan2(_x.crossVectors(b, B1).dot(D), b.dot(B1)), most = min(60, 5 / size) * dt; if (abs(a) > most) { b.applyAxisAngle(D, a > 0 ? most : -most); B0.copy(b); stand(0); } } } b.copy(B1); mem.live = true; }
  wOf(r, U, N, W1); W2.copy(W1).premultiply(q1.setFromUnitVectors(_x.copy(r.f).applyQuaternion(W1), Fo));
  // the forearm turns the hand, half of it shows at the elbow's end; what is left the wrist bends
  let t = 0; if (arm) { if (H) { t = round(q1.copy(H).multiply(q2.copy(W2).invert()), Fo) * r.o; t = clamp(t, -RANGE.supinate * rad, RANGE.pronate * rad); } else if (palm) t = clamp(turnTo(r, W2, Fo, palm), -RANGE.supinate * rad, RANGE.pronate * rad); else { t = round(q1.copy(W0[2]).multiply(q2.copy(W0[1]).invert()), V().subVectors(P[r.c], P[r.b]).normalize()) * r.o + round(q1.copy(W0[1]).multiply(q2.copy(W0[0]).premultiply(_s.setFromUnitVectors(_x.copy(r.f).applyQuaternion(W0[0]), V().subVectors(P[r.c], P[r.b]).normalize())).invert()), V().subVectors(P[r.c], P[r.b]).normalize()) * r.o; t = clamp(t, -RANGE.supinate * rad, RANGE.pronate * rad); } if (mem) { const m = mem.turn ||= { x: t, v: 0 }; if (dt > 0 && mem.warm) ease(m, t, .03, dt); else { m.x = t; m.v = 0; } mem.warm = true; t = m.x; } }
  const hang = q2.copy(W0[1]).invert().multiply(W0[2]); if (arm) W2.premultiply(q1.setFromAxisAngle(Fo, t * r.o * .5));
  const last = W3.copy(W2); if (arm) { last.premultiply(q1.setFromAxisAngle(Fo, t * r.o * .5)); if (H) bentEnd(last, H, RANGE.wrist * rad, 1); else if (!palm) bentEnd(last, q1.copy(W2).multiply(hang), RANGE.wrist * rad, 1); } else { q1.copy(W2).multiply(hang); if (H) near(q1, H, 1 - loose); bentEnd(last, q1, RANGE.ankle * rad, 1); }
  const w = arm ? step(weight, 0, .35) : step(weight, 0, .2); W[r.a].copy(near(W0[0], W1, w)); W[r.b].copy(near(W0[1], W2, w)); W[r.c].copy(near(W0[2], last, w)); if (w < 1) { P[r.b].copy(r.u).applyQuaternion(W[r.a]).multiplyScalar(r.l1).add(A); P[r.c].copy(r.f).applyQuaternion(W[r.b]).multiplyScalar(r.l2).add(P[r.b]); } else { P[r.b].copy(mid); P[r.c].copy(C); }
  S.keep(r.a, pose); S.keep(r.b, pose); S.keep(r.c, pose); S.follow(r.c, pose); return c0; }
/** toward a turn, but only so far */
function bentEnd(q, to, most, w) { const a = q.angleTo(to); return near(q, to, w * (a > most ? most / a : 1)); }

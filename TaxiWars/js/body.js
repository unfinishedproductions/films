// Moves that are made on the spot, not played back: fists, feet, head and knees that follow a finger, crouching and crawling as deep as the finger goes.
// Sections (search for the name): Springs | What he does | Every frame | Strikes | Steps | Shape
// It lies over the recorded walk of figures.js. Everything here is a goal that a spring runs after, so a new wish never makes him jump or start over: it only bends the way he is already moving.
// Metres, in the figure's own axes: x to his left, y up, z the way he faces. Turns in radians: pitch forward, yaw to his left, roll lifts his left side.
import * as THREE from 'three';
import { V, Q, UP, LEFT, AHEAD, clamp, mix, step, swing, ease, near, handTurn, INDEX } from './figures.js';
import { lead } from './joints.js';

const { PI, sin, cos, abs, min, max, hypot, exp, sign, atan2 } = Math, SIDES = ['L', 'R'], other = k => k === 'L' ? 'R' : 'L', out = k => k === 'L' ? 1 : -1;
const turned = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));

/* ============ Springs ======================================================================================================= */
class Spring3 { constructor() { this.x = { x: 0, v: 0 }; this.y = { x: 0, v: 0 }; this.z = { x: 0, v: 0 }; this.at = V(); }
  set(p) { for (const k of ['x', 'y', 'z']) { this[k].x = p[k]; this[k].v = 0; } return this.at.copy(p); }
  to(p, half, dt) { ease(this.x, p.x, half, dt); ease(this.y, p.y, half, dt); ease(this.z, p.z, half, dt); return this.at.set(this.x.x, this.y.x, this.z.x); } }
const soft = t => t * t * t * (10 + t * (6 * t - 15));      // starts and ends at rest, like a limb
const curve = (a, b, c, t, o) => { const k = 1 - t; return o.set(a.x * k * k + 2 * b.x * k * t + c.x * t * t, a.y * k * k + 2 * b.y * k * t + c.y * t * t, a.z * k * k + 2 * b.z * k * t + c.z * t * t); };

/* ============ What he does ================================================================================================== */
// Where things rest. Guard: fists up before the chin, elbows in, left side a little ahead.
const GUARD = { L: V(.135, 1.40, .37), R: V(-.13, 1.37, .27) }, STAND = { L: { x: .13, z: .17, yaw: .12 }, R: { x: -.15, z: -.19, yaw: -.62 } };
const flatHand = k => FLAT[k] ||= handTurn(k, V(out(k) * .12, .06, 1), V(0, -1, 0)), FLAT = {}, ELBOW = { L: V(.45, -1, -.1), R: V(-.45, -1, -.1) };
// how the trunk works along with each thing: [yaw and pitch of the hips, twist and bend of the back, tip to the side, hips to the left, up, ahead], all multiplied by how far the move is
const KEYS = ['yaw', 'pitch', 'roll', 'twist', 'bend', 'tip', 'hx', 'hy', 'hz', 'nod', 'face'];
const REACH = .548, LEG = .795;

export class Body {
  constructor(man) { this.man = man; this.joint = {}; for (const k of SIDES) { this.joint[k + 0] = {}; this.joint[k + 1] = {}; } man.shape = (S, pose, dt) => this.shape(S, pose, dt); this.t = {}; for (const k of KEYS) this.t[k] = { x: 0, v: 0 };
    this.low = { x: 0, v: 0 }; this.lowGoal = 0; this.guard = { x: 0, v: 0 }; this.ready = 0; this.crawl = 0; this.beat = 0; this.speed = 0; this.turn = 0;
    this.arm = {}; this.leg = {}; for (const k of SIDES) { this.arm[k] = { p: new Spring3(), w: { x: 0, v: 0 }, grip: { x: 0, v: 0 }, slip: { x: 0, v: 0 }, strain: 0, hit: null, hold: null }; this.leg[k] = { p: new Spring3(), w: { x: 0, v: 0 }, flex: { x: 0, v: 0 }, hit: null, hold: null, pole: V(out(k) * .2, .3, 1), spot: { x: 0, z: 0, yaw: 0, t: 1, on: false, fx: 0, fz: 0, fyaw: 0, lift: 0 } }; }
    /* on a seat, on the way in or out of a car, or dragged along: js/car-doors.js says where hips and feet are. w: how much of it, hip: V, pitch and bend of back, nod, feet: { L, R: V }, toes: how far they point up */ this.seat = null;
    this.butt = null; this.kickback = []; this.last = 'R'; this.onHit = null; this.sees = V(0, 1.45, .9); this.busy = false; }

  /** he stays ready for a fight for a while */ rouse(s = 3) { this.ready = max(this.ready, s); }
  /** a point of his own axes in the metres of the world */ world(p, o = V()) { return o.copy(p).applyAxisAngle(UP, this.man.heading).add(this.man.x); }
  get fighting() { return this.ready > 0; }
  /** out of the hold of a seat, little by little */ unseat(s = .3) { if (this.seat) this.seatOut = { s, t: 0, w: this.seat.w, seat: this.seat }; for (const k of SIDES) this.arm[k].hold = null; }

  /** A punch. k: which arm; aim: where the fist goes (his axes, metres); kind: straight, hook, upper, body; power 0..1 */
  punch(k, { aim = null, kind = 'straight', power = .6, loose = false } = {}) { const a = this.arm[k], o = out(k), quick = 1.18 - .42 * power; this.rouse(); this.last = k;
    const goal = aim ? aim.clone() : V(o * .03, 1.46, .68), load = kind === 'hook' ? V(o * .44, 1.34, .02) : kind === 'upper' ? V(o * .25, .98, .06) : V(o * .22, 1.30, .22), via = kind === 'hook' ? V(o * .62, 1.42, .40) : kind === 'upper' ? V(o * .20, 1.00, .46) : V(o * .17, mix(1.34, goal.y, .6), .38);
    const again = a.hit && a.hit.t < a.hit.T[2]; a.hit = { kind, goal, load, via, power, free: !aim || !!loose, t: 0, struck: false, from: a.p.at.clone(), T: kind === 'hook' ? [.085 * quick, .215 * quick, .255 * quick, .52] : kind === 'upper' ? [.075 * quick, .200 * quick, .250 * quick, .55] : [again ? .03 : .055 * quick, .150 * quick, .185 * quick, .42] }; return a.hit; }
  /** A kick. kind: front (snaps up ahead), round (swings in from the side), side (heel first), sweep (along the ground), back. high: height of the foot, metres */
  kick(k, { aim = null, kind = 'front', power = .6, high = 1 } = {}) { const l = this.leg[k], o = out(k), up = l.w.x > .6 && l.p.at.y > .35, quick = 1.16 - .36 * power; if (this.leg[other(k)].w.x > .5 && this.leg[other(k)].p.at.y > .3) return null; this.rouse(); this.last = k;
    const h = clamp(high, .15, 1.62), far = Math.sqrt(max(.04, .80 ** 2 - (h - (kind === 'sweep' ? .55 : .93)) ** 2)), goal = aim ? aim.clone() : V(kind === 'round' ? -o * .10 : o * .10, h, far + .03); if (aim) goal.y = clamp(goal.y, .1, 1.62);
    const load = kind === 'round' ? V(o * .44, mix(.50, .92, clamp(h / 1.4, 0, 1)), -.06) : kind === 'side' ? V(o * .10, .68, .16) : kind === 'sweep' ? V(o * .34, .15, -.10) : kind === 'back' ? V(o * .10, .62, .10) : V(o * .12, .58, .06), via = kind === 'round' ? V(o * .72, h * .96, .36) : kind === 'sweep' ? V(o * .74, .13, .34) : kind === 'side' ? V(o * .12, mix(.7, h, .6), .34) : V(o * .12, mix(.62, h, .25), .52); if (kind === 'back') { goal.set(o * .10, min(h, 1.1), -.72); via.set(o * .12, .70, -.30); }
    const a = up ? .045 : .135 * quick; l.hit = { kind, goal, load, via, power, high: goal.y, t: 0, struck: false, from: l.p.at.clone(), T: [a, a + .115 * quick, a + .165 * quick, a + .38, a + .62] }; return l.hit; }
  /** the finger went on: the same blow, but wider, upward or lower. Only while it is still being wound up */
  bend(k, kind, aim) { const h = this.arm[k].hit, o = out(k); if (!h || h.t > h.T[0] + .045) return false; const t = h.t, from = h.from, p = this.punch(k, { kind, aim, power: max(h.power, .75), loose: h.free }); p.t = min(t, p.T[0] * .9); p.from = from; return true; }
  /** his forehead. aim as in punch */
  headbutt({ aim = null, power = .7 } = {}) { this.rouse(); this.butt = { t: 0, power, aim: aim?.clone() || V(0, 1.58, .5), struck: false }; }
  /** a blow he takes: from where (his axes, a direction toward him), how hard, how high */
  flinch(x, z, power, high = 1.4) { this.rouse(4); const head = high > 1.35; this.kickback.push({ t: 0, x, z, power, head }); if (this.kickback.length > 4) this.kickback.shift(); }
  /** a finger has his leg: where the foot should be (his axes), or null to let go */
  lift(k, p) { this.leg[k].hold = p; if (p) this.rouse(1.2); }
  /** the same for a hand */ hand(k, p, grip = .8) { this.arm[k].hold = p; this.arm[k].want = grip; }

/* ============ Every frame =================================================================================================== */
  /** speed in metres a second, over ground; turn: how fast he turns */
  update(dt, { speed = 0, turn = 0, air = false } = {}) { this.speed = speed; this.air = air; this.beat += dt; this.ready = max(0, this.ready - dt); { const o = this.seatOut; if (o) { if (this.seat !== o.seat || (o.t += dt) >= o.s) { if (this.seat === o.seat) this.seat = null; this.seatOut = null; } else o.seat.w = o.w * (1 - soft(o.t / o.s)); } }
    // down is a little slower than up would fall, and the last bit to hands and knees takes its time
    const g = clamp(this.lowGoal, 0, 2), d = g - this.low.x; ease(this.low, this.low.x + clamp(d, -.62, this.low.x > .9 ? .34 : .5), .055, dt);
    const low = this.low.x, fight = this.ready > 0 && !air && low < 1.2 ? 1 : 0; ease(this.guard, fight * (speed > 3.4 ? .25 : 1), fight ? .07 : .22, dt);
    if (low > 1.05) this.crawl = (this.crawl + dt * speed / .84) % 1;
    for (const k of SIDES) { const a = this.arm[k], l = this.leg[k]; if (a.hit && (a.hit.t += dt) > a.hit.T[3]) a.hit = null; if (l.hit && (l.hit.t += dt) > l.hit.T[4]) l.hit = null; } if (this.butt && (this.butt.t += dt) > .62) this.butt = null; for (const q of this.kickback) q.t += dt; this.kickback = this.kickback.filter(q => q.t < .6);
    this.busy = !!(this.butt || this.arm.L.hit || this.arm.R.hit || this.leg.L.hit || this.leg.R.hit || this.leg.L.hold || this.leg.R.hold); this.idle = !this.busy && !this.seat && this.guard.x < .002 && low < .002 && this.lowGoal === 0 && !this.kickback.length && !this.arm.L.hold && !this.arm.R.hold && this.arm.L.w.x < .002 && this.arm.R.w.x < .002 && this.leg.L.w.x < .002 && this.leg.R.w.x < .002; }

/* ============ Strikes ======================================================================================================= */
  /** how far a strike is: wind-up below 0, 1 at the blow, back to 0 */
  drive(h) { const [a, b, c, e] = h.T, t = h.t; return t < a ? -.45 * soft(t / a) : t < b ? mix(-.45, 1, soft((t - a) / (b - a))) : t < c ? 1 : 1 - soft(clamp((t - c) / (e - c), 0, 1)); }
  /** sh: where his shoulder is. The fist winds up from there, however low or bent he stands */
  fist(k, rest, o, sh) { const h = this.arm[k].hit; if (!h) return o.copy(rest); const [a, b, c, e] = h.T, t = h.t, off = V(sh.x - out(k) * .205, sh.y - 1.41, sh.z), load = V().copy(h.load).add(off), via = V().copy(h.via).addScaledVector(off, .6); if (t < a) return o.copy(h.from).lerp(load, soft(t / a)); if (t < b) return curve(load, via, h.goal, soft((t - a) / (b - a)) ** .9, o); if (t < c) return o.copy(h.goal); return o.copy(h.goal).lerp(rest, soft(clamp((t - c) / (e - c), 0, 1))); }
  foot(k, rest, o) { const h = this.leg[k].hit; if (!h) return o.copy(rest); const [a, b, c, e, f] = h.T, t = h.t; if (t < a) return curve(h.from, V((h.from.x + h.load.x) / 2, max(h.from.y, h.load.y * .7), (h.from.z + h.load.z) / 2), h.load, soft(t / a), o); if (t < b) return curve(h.load, h.via, h.goal, soft((t - a) / (b - a)) ** .85, o); if (t < c) return o.copy(h.goal); const back = this.leg[k].hold || V(h.load.x * .6, h.load.y * .9, .10); if (t < e) return o.copy(h.goal).lerp(back, soft((t - c) / (e - c))); return this.leg[k].hold ? o.copy(back) : o.copy(back).lerp(rest, soft(clamp((t - e) / (f - e), 0, 1))); }

/* ============ Steps ========================================================================================================= */
  /** in a fight his feet stand wide; they get there by stepping, never by sliding. Returns where the foot is, in his axes */
  spot(k, base, yaw0, want, dt) { const s = this.leg[k].spot, m = this.man, c = cos(m.heading), n = sin(m.heading), inn = (x, z) => [(x - m.x.x) * c - (z - m.x.z) * n, (x - m.x.x) * n + (z - m.x.z) * c], to = (x, z) => [m.x.x + x * c + z * n, m.x.z - x * n + z * c];
    if (!s.on) { [s.x, s.z] = to(base.x, base.z); s.yaw = m.heading + yaw0; s.t = 1; s.on = true; } const [gx, gz] = to(want.x, want.z), gyaw = m.heading + want.yaw, far = hypot(gx - s.x, gz - s.z) + abs(swing(s.yaw, gyaw)) * .16, mate = this.leg[other(k)];
    if (s.t >= 1 && far > .07 && (mate.spot.t >= .75 || far > .45) && mate.w.x < .3) { s.t = 0; s.fx = s.x; s.fz = s.z; s.fyaw = s.yaw; s.far = far; }
    if (s.t < 1) { s.t = min(1, s.t + dt / mix(.16, .26, min(1, s.far / .5))); const u = soft(s.t); s.x = mix(s.fx, gx, u); s.z = mix(s.fz, gz, u); s.yaw = s.fyaw + swing(s.fyaw, gyaw) * u; s.lift = sin(PI * u) * min(.075, .03 + s.far * .12); } else s.lift = 0;
    const [x, z] = inn(s.x, s.z); return { x, z, y: s.lift, yaw: swing(m.heading, s.yaw) }; }

/* ============ Shape ========================================================================================================= */
  /** called by the figure between its recorded motion and the planting of its feet */
  shape(S, pose, dt) { if (this.idle) { for (const j in this.joint) this.joint[j].live = this.joint[j].warm = false; for (const k of SIDES) this.leg[k].spot.on = false; return; } const { t, arm, leg, man, seat } = this, low = clamp(this.low.x, 0, 2), c1 = min(1, low), c2 = clamp(low - 1, 0, 1), g = this.guard.x * (1 - c2), want = {}; for (const k of KEYS) want[k] = 0; const add = (o, f) => { for (const k in o) want[k] += o[k] * f; };
    // standing ready: knees soft, left side ahead, chin down, never quite still
    if (g > .001) { const b = this.beat * 5.2; add({ yaw: -.42, twist: -.10, pitch: .05, bend: .16, hy: -.055, nod: .10 }, g); add({ hy: .011 * sin(b), hx: .012 * sin(b * .5), bend: .02 * sin(b + 1) }, g * (1 - min(1, this.speed))); }
    // down: first the knees and the back, then the hands come to the ground
    add({ pitch: .50, bend: .42, hy: -.33, hz: -.05 }, step(low, 0, 1)); if (c2 > 0) { add({ pitch: .92, bend: -.50, hy: -.10, hz: -.20 }, step(c2, 0, 1)); add({ hy: -.05 }, sin(PI * c2)); }
    const q = this.crawl * 2 * PI; if (c2 > .3) add({ yaw: .07 * sin(q), twist: -.10 * sin(q), roll: .05 * cos(q), hx: .015 * sin(q) }, c2 * min(1, this.speed * 2));
    for (const k of SIDES) { const o = out(k), h = arm[k].hit; if (h) { const d = this.drive(h), p = .65 + .5 * h.power, side = clamp(atan2(h.goal.x, h.goal.z), -1, 1); if (side * o > 0) add({ yaw: side * .35, twist: side * .6 }, max(0, d)); if (h.kind === 'upper') add({ yaw: -o * .34, twist: -o * .42, bend: -.30, hy: .075, tip: -o * .12, hz: .05 }, d * p); else if (h.kind === 'hook') add({ yaw: -o * .42, twist: -o * .62, hz: .07, hx: -o * .03, tip: o * .10, bend: .05 }, d * p); else if (h.kind === 'body') add({ yaw: -o * .30, twist: -o * .48, hz: .10, hy: -.14, bend: .28 }, d * p); else add({ yaw: -o * .26, twist: -o * .46, hz: .10, bend: .06 }, d * p); }
      const f = leg[k], l = f.hit; if (f.w.x > .01) { const p = f.p.at, up = clamp((p.y - .15) / 1.3, 0, 1) * f.w.x, wide = clamp(p.x * o / .8, -.4, 1), far = clamp(p.z / .8, -1, 1); add({ hx: -o * .085, hy: -.03, roll: o * .10 }, step(up, 0, .25)); add({ pitch: -.46 * max(0, far) + .55 * max(0, -far), bend: .30 * max(0, far) - .1, hy: .02 }, up); add({ roll: o * .50, tip: o * .32, yaw: -o * .12 }, up * max(0, wide));
        if (l) { const d = max(0, this.drive({ t: l.t, T: [l.T[0], l.T[1], l.T[2], l.T[3]] })); if (l.kind === 'round') add({ yaw: -o * 1.05, roll: o * .34, twist: o * .45, tip: o * .22 }, d); else if (l.kind === 'side') add({ yaw: -o * .95, roll: o * .42, tip: o * .32, twist: o * .5 }, d); else if (l.kind === 'sweep') add({ yaw: -o * .9, twist: o * .6, hy: -.30, bend: .30, pitch: .15 }, max(d, l.t < l.T[1] ? .6 * soft(min(1, l.t / l.T[0])) : 0)); else if (l.kind === 'back') add({ pitch: .35, bend: .25 }, d); else add({ yaw: -o * .30, twist: o * .25, hz: .05 }, d); } } }
    if (this.butt) { const b = this.butt, u = b.t, d = u < .13 ? -soft(u / .13) : u < .235 ? mix(-1, 1, soft((u - .13) / .105)) : u < .29 ? 1 : 1 - soft((u - .29) / .33), p = .75 + .4 * b.power; if (d < 0) add({ bend: -.34, nod: -.42, hz: -.05, pitch: -.08 }, -d * p); else add({ bend: .52, nod: .38, hz: .15, pitch: .20, hy: -.05 }, d * p); if (!b.struck && u > .21) { b.struck = true; this.onHit?.('head', 'H', null, b); } }
    for (const b of this.kickback) { const d = b.t < .07 ? soft(b.t / .07) : exp(-(b.t - .07) * 7.5), p = b.power * d; if (b.head) add({ nod: -b.z * .55, face: -b.x * .8, bend: -b.z * .30, tip: -b.x * .22, twist: -b.x * .3, hz: -b.z * .06 }, p); else add({ bend: b.z * .55, nod: b.z * .2, hz: -b.z * .12, hy: -.05, twist: -b.x * .35 }, p); }
    const quick = this.busy || this.kickback.length ? .030 : .06; for (const k of KEYS) ease(t[k], want[k], k === 'nod' || k === 'face' ? .035 : quick, dt); const T = {}; for (const k of KEYS) T[k] = t[k].x;

    // where the feet are before the trunk moves
    const F = {}; for (const k of SIDES) { const i = INDEX[k + '_Foot']; F[k] = { p: S.P[i].clone(), q: S.W[i].clone() }; }
    const still = clamp(1 - this.speed / .5, 0, 1), planted = g * still;
    for (const k of SIDES) { const f = F[k]; if (this.speed < .5 && !this.air && g > .02 && c1 < .6) { const w = this.spot(k, f.p, out(k) * .12, STAND[k], dt), e = min(1, planted * 1.6); f.p.x = mix(f.p.x, w.x, e); f.p.z = mix(f.p.z, w.z, e); f.p.y = mix(f.p.y, .102 + w.y, e); near(f.q, _q.setFromAxisAngle(UP, w.yaw - out(k) * .12), e); } else leg[k].spot.on = false; if (c1 > 0) { f.p.x += out(k) * .05 * c1; } }

    // the trunk
    const lay = (n, x, y, z) => { pose.q[INDEX[n]].premultiply(_e.setFromEuler(_u.set(x, y, z, 'YXZ'))); };
    if (g > .02) for (const n of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head']) near(pose.q[INDEX[n]], ONE_Q, g * .8 * (1 - c2));
    if (c2 > 0) for (const n of ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head']) near(pose.q[INDEX[n]], ONE_Q, c2 * .9);
    pose.p.x += T.hx; pose.p.y += T.hy; pose.p.z += T.hz; pose.q[0].premultiply(_e.setFromEuler(_u.set(T.pitch, T.yaw, T.roll, 'YXZ')));
    lay('Spine', T.bend * .30, T.twist * .25, -T.tip * .3); lay('Spine1', T.bend * .35, T.twist * .35, -T.tip * .35); lay('Spine2', T.bend * .35, T.twist * .40, -T.tip * .35);
    // his eyes stay on what is ahead, as far as a neck goes
    const nod = clamp(-(T.pitch + T.bend) * .80, -1.05 - .2 * c2, .5) + T.nod, face = clamp(-(T.yaw + T.twist) * .85, -1.1, 1.1) + T.face, level = clamp(-T.roll * .6 + T.tip * .5, -.4, .4); lay('Neck', nod * .45, face * .4, level * .4); lay('Head', nod * .55, face * .6, level * .6); if (seat) { const w = seat.w; pose.p.lerp(seat.hip, w); near(pose.q[0], _e.setFromEuler(_u.set(seat.pitch + T.pitch, T.yaw + (seat.turn || 0), T.roll + (seat.roll || 0), 'YXZ')), w); for (const [n, b, t] of [['Spine', .3, .25], ['Spine1', .35, .35], ['Spine2', .35, .4]]) near(pose.q[INDEX[n]], _e.setFromEuler(_u.set((seat.bend + T.bend) * b, T.twist * t + (seat.twist || 0) * t, 0, 'YXZ')), w); const up = -(seat.pitch + seat.bend) * .85 + (seat.nod || 0) + T.nod, l = man.turnHead.x; near(pose.q[INDEX.Neck], _e.setFromEuler(_u.set(up * .45, T.face * .4 + l * .35, 0, 'YXZ')), w); near(pose.q[INDEX.Head], _e.setFromEuler(_u.set(up * .55, T.face * .6 + l * .6, 0, 'YXZ')), w); }
    S.lay(pose);

    // legs
    for (const k of SIDES) { const o = out(k), l = leg[k], f = F[k], i = INDEX[k + '_Foot'], hip = S.P[INDEX[k + '_Thigh']], goal = V().copy(f.p); let turn = f.q, pole = null;
      if (c2 > .001) { const u = (this.crawl + (k === 'L' ? .5 : 0)) % 1, go = this.stride(u), kz = hip.z + .02 + go.z * .21, lift = go.lift * .07, w = step(c2, .15, .9), p = V(o * .13, .085 + lift + this.up(o * .13, kz - .38), kz - .385); goal.lerp(p, w); goal.y += sin(PI * clamp(w, 0, 1)) * .06; turn = f.q.clone(); near(turn, CRAWLFOOT, w); pole = V(o * .25, mix(.2, -1, w), 1); }
      if (seat) { const w = seat.w; goal.lerp(seat.feet[k], w); turn = turn === f.q ? f.q.clone() : turn; near(turn, _q.setFromAxisAngle(LEFT, -(seat.toes || 0)), w); pole = V(o * (seat.wide ?? .3), .75, 1); }
      const busy = l.hit || l.hold; ease(l.w, busy ? 1 : 0, busy ? .02 : l.p.at.y > .3 ? .09 : .055, dt); if (l.w.x < .01 && !busy) { l.p.set(goal); l.w.x = l.w.v = 0; l.flex.x = 0; }
      else { const h = l.hit, rest = _a.copy(goal), to = h ? this.foot(k, l.hold || rest, _b) : l.hold ? _b.copy(l.hold) : _b.copy(rest); this.within(k, hip, to); l.p.to(to, h ? (h.t < h.T[2] ? .020 : .035) : l.hold ? .030 : .050, dt); if (h && !h.struck && h.t >= h.T[1] - .012) { h.struck = true; this.onHit?.('foot', k, l.p.at, h); }
        const kind = h?.kind, d = h ? max(0, this.drive({ t: h.t, T: h.T.slice(0, 4) })) : 0, side = clamp((l.p.at.x - hip.x) * o * 1.6, 0, 1), high = clamp((l.p.at.y - .3) / .7, 0, 1);
        const P = h && h.t > h.T[3] ? V(o * .2, .3, 1) : kind === 'round' ? V(-o * .35, .75, .6) : kind === 'sweep' ? (h.t < h.T[1] ? V(o * .5, .8, .8) : V(-o * .1, 1, .4)) : kind === 'side' ? V(o * .9, .5, .8) : kind === 'back' ? V(o * .2, -.3, 1) : V(o * (.22 + side * .9), .5 + .5 * high, 1); l.pole.lerp(P.normalize(), 1 - exp(-dt * 26)); ease(l.flex, kind === 'side' || kind === 'back' ? -.15 * d : kind === 'round' || kind === 'sweep' ? .75 * d : h ? mix(.35, -.30, d) : .38 * high, .04, dt);
        const w = clamp(l.w.x, 0, 1), on = step(l.p.at.y, .13, .34); if (busy || l.p.at.y > .16) { goal.copy(l.p.at); pole = l.pole; } else goal.lerp(l.p.at, w);
        // in the air the foot hangs on the shin, near the ground it comes down flat
        this.bent(S, pose, k, goal, pole, l.flex.x, turn, on, dt); continue; }
      const moved = seat || goal.distanceToSquared(S.P[i]) > 1e-7 || c1 > 0 || g > 0; if (moved) { if (!pole && (c1 > .05 || g > .05)) pole = V(o * (.22 + .30 * c1 + .18 * g), .1, 1); lead(S, pose, k, 0, goal, { pole, end: turn, mem: this.joint[k + 0], dt }); if (!seat && c2 < .5) this.heel(S, pose, k); } else this.joint[k + 0].live = false; }

    // arms
    for (const k of SIDES) { const o = out(k), a = arm[k], i = INDEX[k + '_Hand'], sh = S.P[INDEX[k + '_UpperArm']], kick = max(leg.L.w.x, leg.R.w.x) * clamp((max(leg.L.p.at.y, leg.R.p.at.y) - .2) / .7, 0, 1), own = leg[k].w.x > .3;
      const rest = _a.copy(GUARD[k]); rest.x += T.hx; rest.y += T.hy * .9 - .05 * max(0, T.bend); rest.z += T.hz + .05 * sin(this.beat * 5.2 + (k === 'L' ? 0 : 2)) * .25; rest.y = min(rest.y, sh.y + GUARD[k].y - 1.40); rest.z = max(rest.z, sh.z + GUARD[k].z - .03); if (kick > .05) rest.lerp((own ? V(o * .17, -.47, -.12) : V(-o * .05, -.06, .36)).applyQuaternion(S.W[INDEX.Spine2]).add(sh), kick * .92);      // given from his shoulder and turned with his chest, so the arm keeps its place on a body that leans and turns: one down beside the leg, one before the chin
      let w = max(g, kick); if (c1 > 0) { rest.lerp(_c.set(o * .24, sh.y - .37, sh.z + .16), step(c1, .1, 1) * (1 - g * .7)); w = max(w, c1 * .85); }
      if (c2 > .001) { const u = (this.crawl + (k === 'R' ? .5 : 0)) % 1, go = this.stride(u), e = step(c2, .05, .62), hz = .33 + go.z * .21; rest.lerp(_c.set(o * .19, .062 + go.lift * .085 + this.up(o * .19, hz), hz), e); w = 1; }
      if (a.hold) { rest.copy(a.hold); ease(a.slip, clamp((a.strain - .5) / 1, 0, 1), .025, dt); rest.lerp(S.P[i], a.slip.x); w = 1; } else a.slip.x = a.slip.v = 0;      // what he can't reach without hurting himself slips from his hand if (this.butt) { const u = this.butt.t, e = step(u, 0, .12) * (1 - step(u, .30, .6)); rest.lerp(V(o * .18, mix(1.36, 1.12, step(u, .13, .26)), mix(.50, .66, step(u, .13, .26))), e); w = max(w, e); }
      const h = a.hit; if (h) { w = 1; if (a.w.x < .01) a.p.set(S.P[i]); } ease(a.w, w, h ? .018 : .05, dt); if (a.w.x < .01 && !h) { a.p.set(S.P[i]); a.w.x = max(0, a.w.x); if (w < .01) { this.joint[k + 1].live = this.joint[k + 1].warm = false; continue; } } if (h && h.t <= dt * 1.5) h.from.copy(a.w.x < .05 ? S.P[i] : a.p.at);
      const to = h ? this.fist(k, rest, _b, sh) : _b.copy(rest); if (h?.free && h.kind !== 'upper' && h.t > h.T[0]) { const d = _c.subVectors(h.goal, sh), e = h.t < h.T[1] ? soft((h.t - h.T[0]) / (h.T[1] - h.T[0])) ** 3 : h.t < h.T[2] ? 1 : 1 - soft(clamp((h.t - h.T[2]) / .12, 0, 1)); d.setLength(h.kind === 'hook' ? .44 : .535); to.lerp(d.add(sh), e); } a.p.to(to, h ? (h.t < h.T[2] ? .016 : .035) : a.hold ? .03 : c2 > .5 ? .018 : .05, dt); if (h && !h.struck && h.t >= h.T[1] - .010) { h.struck = true; this.onHit?.('fist', k, a.p.at, h); }
      const pole = _d.copy(ELBOW[k]); if (kick > .05 && !h) pole.lerp(own ? _c.set(o * .35, -.2, -1) : ELBOW[k], kick).applyQuaternion(near(_q.identity(), S.W[INDEX.Spine2], kick)); if (h && h.kind === 'hook') pole.lerp(_c.set(o * 1, .05, -.35), clamp(this.drive(h), 0, 1)); else if (h) pole.lerp(_c.set(o * .5, -1, -.25), .5); if (c2 > .2) pole.set(o * .7, -.2, -1); else if (c1 > .2) pole.set(o * .6, -.8, -.5);
      const flat = c2 > 0 ? step(c2, .2, .6) : 0; a.strain = lead(S, pose, k, 1, a.p.at, { pole, weight: clamp(a.w.x, 0, 1), stretch: .99, end: flat > .5 ? flatHand(k) : null, palm: this.palm(k, a, h, flat, own ? kick : 0), mem: this.joint[k + 1], dt });
      const fist = a.hold ? a.want : (h ? 1 : max(g * .92, this.butt ? .7 : 0)) * (1 - flat) + c1 * .25 * (1 - flat); ease(a.grip, fist, .04, dt); if (a.grip.x > .02) man.curl(k, a.grip.x, min(1, max(a.w.x, flat))); else if (flat > .2) man.curl(k, .04, flat); }
  }

  /** where the palm looks: down for a straight punch, at himself for an uppercut, at the other fist in the guard, at his leg beside a kick */
  palm(k, a, h, flat, beside) { const o = out(k), to = _b.set(-o * .85, -.1, -.5); if (a.hold) return to.set(-o * .15, -.55, .8); if (beside > 0) to.lerp(_c.set(-o, 0, .1), beside); if (flat > 0) to.lerp(_c.set(0, 0, -1), flat); if (h) to.lerp(h.kind === 'upper' ? _c.set(-o * .1, 0, -1) : h.kind === 'hook' ? _c.set(-o * .2, -.7, -.7) : _c.set(-o * .15, -1, 0), clamp(this.drive(h), 0, 1)); return to; }
  /** one limb on the ground while he crawls: two thirds of the time it stands still and the body goes over it */
  stride(u) { if (u < .62) return { z: 1 - 2 * u / .62, lift: 0 }; const k = (u - .62) / .38; return { z: -1 + 2 * soft(k), lift: sin(PI * k) }; }
  /** an ankle only folds so far: in a deep crouch the heel comes up and he stands on the ball of the foot */
  heel(S, pose, k) { const f = INDEX[k + '_Foot'], e = INDEX[k + '_Calf'], t = INDEX[k + '_Toe0'], fold = S.W[f].angleTo(S.W[e]), ahead = _a.copy(AHEAD).applyQuaternion(S.W[f]), shin = _b.subVectors(S.P[e], S.P[f]).normalize(), most = .66; if (fold < most || shin.dot(ahead) < 0) return; const side = _c.copy(LEFT).applyQuaternion(S.W[f]), up = min(.8, (fold - most) * 1.25), q = _e.setFromAxisAngle(side, up), toe = S.P[t].clone(), goal = S.P[f].clone().sub(toe).applyQuaternion(q).add(toe); lead(S, pose, k, 0, goal, { free: true, end: S.W[f].clone().premultiply(q) }); near(S.W[t], _q.copy(S.W[f]).premultiply(_e.setFromAxisAngle(side, -up)), 1); S.keep(t, pose); }
  /** how much higher the ground is there than under him */
  up(x, z) { const m = this.man, c = cos(m.heading), s = sin(m.heading); return clamp(m.ground(m.x.x + x * c + z * s, m.x.z - x * s + z * c) - m.x.y, -.3, .35); }
  /** a hip only opens so far: to the side, back, and how near the heel comes to the seat */
  within(k, hip, p) { const o = out(k), d = _c.subVectors(p, hip); let x = d.x * o; const l = d.length(); if (x < -.34) x = -.34; if (d.z < -.12 && d.y > -.25) d.y = mix(d.y, -.25, clamp((-d.z - .12) / .4, 0, 1)); const up = clamp(d.y / .8 + .2, 0, 1); if (d.z < -.55) d.z = -.55; if (up > .5 && d.z < x * .15) d.z = x * .15; d.x = x * o; const m = clamp(l, .30, LEG * .992); d.setLength(m); p.copy(hip).add(d); if (p.y < .102) p.y = .102; return p; }
  /** a leg with the foot hanging on the shin: flex 0 is a right angle, more points the toes */
bent(S, pose, k, goal, pole, flex, flat, on, dt) { const c = INDEX[k + '_Foot']; pose.q[c].setFromAxisAngle(LEFT, flex); S.W[c].multiplyQuaternions(S.W[INDEX[k + '_Calf']], pose.q[c]); lead(S, pose, k, 0, goal, { pole, end: flat, loose: on, mem: this.joint[k + 0], dt }); }
}
const _q = Q(), _e = Q(), _u = new THREE.Euler(), _a = V(), _b = V(), _c = V(), _d = V(), ONE_Q = Q(), CRAWLFOOT = turned(1.95, 0, 0);

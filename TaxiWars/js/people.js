// Other people on foot: for now the drivers who lose their car. Each is a second figure of js/figures.js with the same body as the player (js/body.js), so he sits, stumbles, gets up, walks and fights with the same joints.
// Sections (search for the name): One person | At the car | What he does next | All of them
// Map feet like js/player.js. At most three at a time; who is far away is gone.
import { Figure, V, FEET, clamp, mix, step, swing, INDEX } from './figures.js';
import { Body } from './body.js';
import { Posed, along, path } from './car-doors.js';

const PI = Math.PI, { min, max, abs, sin, cos, hypot, exp, atan2, sign, random } = Math;

/* ============ One person ==================================================================================================== */
class Person {
  constructor({ root, under, blocked, land, say }) { this.root = root; this.under = under; this.blocked = blocked; this.land = land; this.P = { x: 0, y: 0, z: 0, vx: 0, vy: 0, speed: 0, heading: 0 }; const man = this.man = new Figure({ ground: (x, z) => under(x * FEET, -z * FEET, this.P.z + .6) / FEET, shade: true }); root.add(man.group); man.wear('cap');
    // another suit than the player's: the same cloth, dyed
    const dye = [0x8fa0b8, 0xb9a68c, 0x9fb09a, 0xa9a9ad, 0xc0a0a0][random() * 5 | 0]; for (const m of man.meshes) if (m.material.name === 'suit') m.material.color?.setHex(dye); man.group.visible = false;
    this.body = new Body(man); this.body.onHit = (what, k, at, h) => this.hits?.(what, k, at, h); this.posed = new Posed(man, this.body); this.state = 'gone'; this.t = 0; this.hurt = 0; this.angry = false; this.wait = 0; this.age = 0; this.brave = random() < .62; }
  get up() { return this.state !== 'gone' && this.state !== 'car' && this.body.low.x < .7; }

/* ============ At the car ==================================================================================================== */
  /** on the driver's seat of car c; k: its places, f: js/car-doors.js Frame */
  seated(c, k, f) { Object.assign(this, { state: 'car', car: c, k, f, t: 0, hurt: 0, age: 0, u: 0 }); this.man.first = true; this.man.floating = true; this.body.low.x = this.body.low.v = this.body.lowGoal = 0; this.man.say = null; this.man.go('stand'); this.pull(0); this.man.group.visible = true; this.man.update(.016); return this; }
  /** how far he has been pulled: 0 on the seat, 1 beside the car */ dragged(u) { this.u = u; }
  pull() { const u = this.u, k = this.k, S = k.hip, d = k.hinge, g = this.g ??= this.f.into(V(0, 0, 0)).y, out = V(k.half + .62, this.ground + .74, k.zc + .16 * d), t = u, sill = k.sill + .12, over = V(k.half - .02, sill + .05, k.zc + .16 * d), T = path; const fright = step(this.t, .15, .5);
    const goal = { hip: T([[0, S], [.30, V(S.x + .05, S.y + .06, mix(S.z, k.zc, .35))], [.62, V(k.half - .08, max(S.y, sill + .2), k.zc)], [1, out]], t), yaw: along([[0, 0], [.35, .45], [1, 1.35]], t), pitch: along([[0, k.lie], [.3, .18], [.65, .42], [1, .55]], t), bend: along([[0, .22], [.3, .40], [.65, .55], [1, .40]], t), nod: -.25 * fright * (1 - t), toes: along([[0, .42], [.4, 0]], t), scale: along([[.2, k.scale], [.9, 1]], t),
      L: T([[.12, k.pedal.L], [.45, V(k.half - .05, sill + .14, k.zc + .24)], [.90, V(k.half + .62, this.ground + .11, k.zc + .36)]], t), R: T([[.22, k.pedal.R], [.62, V(k.half - .10, sill + .12, k.zc + .10)], [1, V(k.half + .36, this.ground + .12, k.zc + .06)]], t),
      // hands off the wheel and up, then out ahead of him
      hands: { L: T([[0, mixed(k.wheel.L, V(S.x + .24, S.y + .62, S.z + .30), fright)], [.45, V(k.half + .10, S.y + .48, k.zc + .30)], [1, V(k.half + 1.02, this.ground + .72, k.zc + .36)]], t), /* the other hand lets go of the wheel, follows him out loosely and then catches the fall */ R: t < .22 ? mixed(k.wheel.R, V(S.x - .20, S.y + .66, S.z + .32), fright) : t > .72 ? V(k.half + 1.0, this.ground + .70, k.zc - .02) : null }, grip: .35 };
    this.posed.set(this.f, goal, this.base); const q = this.posed; this.man.x.copy(q.x); this.man.heading = q.heading; this.P.x = q.x.x * FEET; this.P.y = -q.x.z * FEET; this.P.z = this.base; this.P.heading = q.heading; }
  /** where somebody gets hold of his coat, in the car's metres */
  grip() { const k = this.posed.scale, m = this.man, a = (j, x, y, z) => this.f.into(V().copy(m.S.P[INDEX[j]]).add(V(x, y, z)).multiplyScalar(k).applyAxisAngle(V(0, 1, 0), m.heading).add(m.x).multiplyScalar(FEET)); const R = a('L_UpperArm', .03, -.06, .09), L = a('Spine2', .05, .06, .15); for (const p of [L, R]) if (p.x < this.k.half + .05) p.y = min(p.y, this.k.roof - .14); return { L, R }; }
  /** let go of: he stumbles on with the swing he has */
  release() { const c = this.f.heading + PI / 2, v = 5.6; this.posed.free(.42); this.man.floating = false; this.man.base = undefined; this.state = 'stumble'; this.t = 0; this.P.heading = this.man.heading; this.P.vx = sin(c) * v; this.P.vy = -cos(c) * v; this.P.speed = v; this.body.lowGoal = 1.85; this.body.low.x = .75; this.body.low.v = 2; this.man.speed = v / FEET; this.angry = true; }

/* ============ What he does next ============================================================================================= */
  /** a blow from the player: what flies, where it lands */
  struck(x, y, z, { what, kind, power, dx, dy }) { const P = this.P; if (this.state === 'gone' || this.state === 'car') return false; const tall = mix(6.1, 3.4, min(1, this.body.low.x)); if (hypot(x - P.x, y - P.y) > 1.75 || z < P.z - .3 || z > P.z + tall + .4) return false; const c = cos(P.heading), n = sin(P.heading), X = dx, Z = -dy, high = (z - P.z) / FEET, low = kind === 'sweep', might = power * (what === 'foot' ? 1.35 : what === 'head' ? 1.3 : kind === 'upper' || kind === 'hook' ? 1.15 : .85);
    this.body.flinch(X * c - Z * n, X * n + Z * c, min(1.2, might), high); this.hurt += might; P.vx += dx * 5.5 * might; P.vy += dy * 5.5 * might; this.angry = true; this.wait = max(this.wait, .45); this.land?.(what, might);
    if (low || this.hurt > 3.2 || might > 1.15 && this.hurt > 1.8) this.fall(low ? 1.0 : 2.2); return true; }
  fall(s) { this.state = 'down'; this.t = 0; this.stay = s; this.body.lowGoal = 2; for (const k of ['L', 'R']) this.body.arm[k].hit = this.body.leg[k].hit = null; }
  /** toward a point, as fast as v; he looks along his way */
  walk(dt, dir, v) { const P = this.P, b = this.body, slow = P.speed < 2.5; if (dir !== null) { const a = swing(P.heading, dir); P.heading += clamp(a * 8, -7, 7) * dt; if (abs(a) > 1.4) v = min(v, 2); } P.speed += clamp(v - P.speed, -15 * dt, 9 * dt); const room = this.room; if (this.near < room && this.near > .01) { const u = (room - this.near) * min(1, dt * 9) / this.near; P.x -= this.dx * u; P.y -= this.dy * u; } let hx = sin(P.heading) * P.speed, hy = -cos(P.heading) * P.speed; P.vx *= exp(-dt * 6); P.vy *= exp(-dt * 6); hx += P.vx; hy += P.vy; const nx = P.x + hx * dt, ny = P.y + hy * dt; if (!this.blocked(nx, ny, P.z)) { P.x = nx; P.y = ny; } else { P.vx = P.vy = 0; P.speed *= .8; this.turned = (this.turned || 0) + dt; }
    const g = this.under(P.x, P.y, P.z + .8); if (g > P.z - 3 && g < P.z + 2.2) P.z += (g - P.z) * (1 - exp(-dt * 16)); else if (g <= P.z - 3) { P.x -= hx * dt; P.y -= hy * dt; }
    const m = this.man; m.speed = P.speed / FEET; const moving = P.speed > .5, now = m.play.name; if (moving && now !== 'gait') m.go('gait', { half: .1 }); else if (!moving && now === 'gait') m.go('stand', { from: 'match', half: .13 }); }
  update(dt, you) { if (this.state === 'gone') return; this.t += dt; this.age += dt; const P = this.P, b = this.body, m = this.man, dx = you.x - P.x, dy = you.y - P.y, d = hypot(dx, dy), to = atan2(dx, -dy), here = you.on && !you.busy && abs(you.z - P.z) < 5; let head = 0; this.near = you.on && abs(you.z - P.z) < 5 ? d : 9; this.dx = dx; this.dy = dy; /* who gets out of a car needs the door free */ this.room = you.busy && this.state !== 'stumble' && this.state !== 'down' ? 4.4 : 2.7;
    if (this.state === 'car') this.pull();
    else if (this.state === 'stumble') { P.speed = 0; this.walk(dt, null, 0); P.vx *= exp(dt * 3.2); P.vy *= exp(dt * 3.2); if (this.t > 1.15) b.lowGoal = 1; if (this.t > 1.5) b.lowGoal = 0; if (this.t > 1.9) this.next(d, here); }
    else if (this.state === 'down') { this.walk(dt, null, 0); if (this.t > this.stay) b.lowGoal = 0; if (this.t > this.stay + .7) { if (this.hurt > 3.2) { this.state = 'flee'; this.t = 0; this.brave = false; } else this.next(d, here); } }
    else if (this.state === 'fight') { // squares up, comes near, swings when he can reach
      b.rouse(1.2); if (!here || d > 26) { this.state = here ? 'flee' : 'shout'; this.t = 0; } const near = 3.2, v = d > 9 ? 9 : d > near + .5 ? 4.4 : 0; this.walk(dt, to, this.wait > 0 ? 0 : v); if (v === 0 && d < near - .6) { P.vx -= sin(to) * 9 * dt; P.vy += cos(to) * 9 * dt; }
      this.wait -= dt; if (d < near + .9 && this.wait <= 0 && abs(swing(P.heading, to)) < .5 && !b.busy && b.low.x < .3) { this.wait = .75 + random() * 1.5; this.swingAt(you, d); } }
    else if (this.state === 'shout') { this.walk(dt, to, 0); if (!this.said) { this.said = true; m.go('angry', { half: .2, then: () => { m.go('stand', { half: .25 }); this.state = 'flee'; this.t = 0; } }); } if (this.t > 6) { this.state = 'flee'; this.t = 0; } }
    else if (this.state === 'flee') { const away = this.way ??= d < 200 ? to + PI + (random() - .5) * .8 : P.heading; if (this.turned > .3) { this.way += (random() < .5 ? 1 : -1) * 1.1; this.turned = 0; } b.lowGoal = 0; this.walk(dt, this.way, this.t < 7 && d < 60 ? 13 : 4.6); if (this.t > 30 || d > 160) this.away(); }
    if (this.state === 'fight' || this.state === 'shout') head = clamp(swing(P.heading, to), -1, 1); m.wants.head = head; if (this.state !== 'car') { m.x.set(P.x / FEET, P.z / FEET, -P.y / FEET); m.heading = P.heading; }
    b.update(dt, { speed: P.speed / FEET, turn: 0, air: this.state === 'car' }); m.update(dt); if (this.age > 90 && d > 90) this.away(); }
  next(d, here) { this.t = 0; this.state = this.brave && here && d < 30 ? 'fight' : !here && d < 90 ? 'shout' : 'flee'; this.wait = .5; this.said = false; this.way = undefined; }
  swingAt(you, d) { const b = this.body, k = b.last === 'L' ? 'R' : 'L', o = k === 'L' ? 1 : -1, r = random(), far = min(d, 3.0) / FEET - .10; if (r < .18 && d > 2.6) { b.kick(k, { kind: 'front', high: .95, power: .5, aim: V(o * .05, 1.0, min(d, 3.5) / FEET - .1) }); return; } b.punch(k, { kind: r > .72 ? 'hook' : 'straight', power: .35 + random() * .4, aim: V(o * .03, 1.48 + random() * .14, far) }); }
  away() { this.state = 'gone'; this.man.group.visible = false; }
}
const mixed = (a, b, t) => a.clone().lerp(b, t);

/* ============ All of them =================================================================================================== */
/** player: js/player.js; blocked(x, y, z): a wall or a car stands there; thud(what, might): a blow landed */
export function createPeople({ player, blocked = () => false, thud = () => {} }) { const all = [], you = { x: 0, y: 0, z: 0, on: false };
  const fresh = () => { let p = all.find(q => q.state === 'gone'); if (!p && all.length < 3) { p = new Person({ root: player.root, under: player.under, blocked, land: thud }); p.hits = (what, k, at, h) => { const w = (at ? p.body.world(at) : p.man.where('Head', V())).multiplyScalar(FEET); if (player.struck(w.x, -w.z, w.y, { power: h.power, dx: sin(p.P.heading), dy: -cos(p.P.heading) })) thud(what, h.power); }; all.push(p); } return p || all.sort((a, b) => b.age - a.age)[0]; };
  return { all, get standing() { return all.filter(p => p.up); }, seated(c, k, f) { const p = fresh(); p.brave = random() < .62; p.said = false; p.way = undefined; p.angry = false; p.base = player.P.z; p.ground = f.into(V(player.P.x, player.P.z, -player.P.y)).y; return p.seated(c, k, f); }, update(dt) { const P = player.P; you.x = P.x; you.y = P.y; you.z = P.z; you.on = P.on; you.busy = P.state === 'script'; for (const p of all) p.update(dt, you); } }; }

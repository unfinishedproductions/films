// Fingers. One thumb is the stick, wherever it comes down; a finger on his body moves that part of his body; anywhere else it turns the view.
// Sections (search for the name): Where he is on the screen | Fingers | On his body | On his car | Everywhere else | Every frame
//
//   const touch = createTouch({ canvas, camera, me, stick, el, knob, player, cab, hud, cars, free, get, out });     touch.update(dt) every frame, before he moves
//     player(), cab(), hud(): what there is right now, or null    cars(): vehicles near by, as js/traffic.js keeps them    free(): false while he flies or rides
//     get(car): get into it, out(): get out of what he drives
//   touch.side: -1 the stick is on the left, 1 on the right      touch.held: a finger is on the screen
// Lengths on the screen are measured in his own height there, so a swipe means the same whether he is near or far.
import * as THREE from 'three';
import { FEET, V, clamp, mix, step } from './figures.js';

const { PI, abs, min, max, hypot, sin, cos, atan2, tan, sign, exp } = Math, rad = PI / 180;
const DRAG = .18;      // degrees the view turns for a dot
const RING = 64, DEAD = 8, WALK = 42, FAR = 76;      // the stick: radius of its ring, the still middle, how far is walking, how far is flat out

export function createTouch({ canvas, camera, me, stick, el, knob, player = () => null, cab = () => null, hud = () => null, cars = () => [], free = () => true, get = () => {}, out = () => {}, started = () => true }) {
  const F = new Map(), S = { id: null, x: 0, y: 0, dx: 0, dy: 0, show: 0, side: 0, idle: 9 }; let last = null, used = false, rest = 9;
  const now = () => performance.now(), man = () => { const p = player(); return p?.on && p.seen && free() && !cab()?.on ? p : null; }, driving = () => { const c = cab(); return c?.on && free() ? c : null; };

  /* ============ Where he is on the screen ================================================================================== */
  const P = {}, v = V(), at = (x, y, z) => { v.set(x, y, z).project(camera); return v.z > 1 || v.z < -1 ? null : { x: (v.x * .5 + .5) * innerWidth, y: (.5 - v.y * .5) * innerHeight }; };
  /** his limbs as lines on the screen with a thickness, in dots. Arms don't count, so a finger beside him turns the view */
  function outline() { const p = man(); if (!p || p.look && p.man.group.visible === false) return null; const J = (n, up = 0) => { p.man.where(n, v).multiplyScalar(FEET); return at(v.x, v.y + up, v.z); }, head = J('Head', .28), neck = J('Neck'), hip = J('Pelvis'); if (!head || !neck || !hip) return null; const d = hypot(camera.position.x - p.P.x, camera.position.z + p.P.y, camera.position.y - p.P.z - 3) || 1, ppm = innerHeight / (2 * tan(camera.fov * rad / 2)) / d * FEET;
    // close by he fills the picture: then only his middle counts, so that there is always room left to look round
    const wide = ppm * .52, room = min(innerWidth * .34, innerHeight * .5), k = wide > room ? room / wide : 1, slop = k < 1 ? 0 : 9, least = k < 1 ? 0 : 17, R = m => max(least, m * ppm * k + slop), parts = [{ n: 'head', a: head, b: neck, r: R(.13) }, { n: 'chest', a: neck, b: hip, r: R(.21) }];
    for (const s of ['L', 'R']) { const a = J(s + '_Thigh'), b = J(s + '_Calf'), c = J(s + '_Foot', -.1); if (a && b && c) parts.push({ n: 'leg', s, a, b, r: R(.12) }, { n: 'leg', s, a: b, b: c, r: R(.11) }); } const knee = parts[2] && { x: (parts[2].b.x + parts.at(-1).a.x) / 2, y: (parts[2].b.y + parts.at(-1).a.y) / 2 }, foot = parts[3] && { x: (parts[3].b.x + parts.at(-1).b.x) / 2, y: max(parts[3].b.y, parts.at(-1).b.y) };
    return { parts, u: ppm * 1.75, ppm, head, neck, hip, knee, foot }; }
  /** what part of him is under a point */
  function onBody(x, y) { const o = outline(); if (!o) return null; let best = null, bd = 1; for (const q of o.parts) { const dx = q.b.x - q.a.x, dy = q.b.y - q.a.y, t = clamp(((x - q.a.x) * dx + (y - q.a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = hypot(x - q.a.x - dx * t, y - q.a.y - dy * t) / q.r; if (d < bd) { bd = d; best = { n: q.n === 'chest' && t > .74 ? 'hip' : q.n, s: q.s, o }; } } return best; }
  /** a vehicle's box on the screen: { x0, y0, x1, y1, area } */
  function box(x, y, z, a, front, back, half, high, tight = 1) { const c = cos(a), s = sin(a); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const f of [front, -back]) for (const q of [half, -half]) for (const h of [.4, high]) { const p = at(x + c * f - s * q, z + h, -(y + s * f + c * q)); if (!p) return null; x0 = min(x0, p.x); x1 = max(x1, p.x); y0 = min(y0, p.y); y1 = max(y1, p.y); } const w = x1 - x0, h = y1 - y0, k = tight * min(1, innerWidth * .46 / w, innerHeight * .5 / h), mx = (x0 + x1) / 2, my = (y0 + y1) / 2; return { x0: mx - w * k / 2, x1: mx + w * k / 2, y0: my - h * k / 2, y1: my + h * k / 2, mx, my, w, h }; }
  const inside = (b, x, y, m = 0) => b && x > b.x0 - m && x < b.x1 + m && y > b.y0 - m && y < b.y1 + m;
  const mine = () => { const c = driving(); if (!c?.now) return null; const l = c.now.length / 2; return box(c.car.x, c.car.y, c.car.z, c.car.heading, l, l, c.now.half, c.now.height * .95, .92); };
  const carAt = (x, y, but = null) => { let b = null, bd = 1e9; for (const c of cars()) { if (c === but || c.driven) continue; const q = c.v, d = hypot(q.x - camera.position.x, q.y + camera.position.z); if (d > 130 || d > bd) continue; if (inside(box(q.x, q.y, q.z, PI / 2 - q.yaw, c.T.front, c.T.back, c.T.wide, c.T.tall || 6), x, y, 6)) { b = c; bd = d; } } return b; };

  /* ============ Fingers ===================================================================================================== */
  /** the line above which a first finger looks round and below which it is the stick: his shoulders, never far from the middle */
  const line = () => { const o = outline(); return o ? clamp(mix(o.head.y, o.foot?.y ?? innerHeight, .2), innerHeight * .46, innerHeight * .70) : innerHeight * .46; };
  function down(t) { const x = t.clientX, y = t.clientY, f = { id: t.identifier, x0: x, y0: y, x, y, t0: now(), pts: [[x, y, now()]], role: 'look', mode: null, far: 0 }; F.set(f.id, f); used = true; rest = 0; if (!started()) return;
    const b = driving() ? null : onBody(x, y), c = driving() ? mine() : null; if (b) { f.role = 'man'; f.zone = b.n; f.leg = b.s; f.o = b.o; } else if (inside(c, x, y)) { f.role = 'car'; f.box = c; } else if (S.id === null && y >= line()) { f.role = 'stick'; f.tap = true; S.id = f.id; S.x = clamp(x, 30, innerWidth - 30); S.y = clamp(y, 30, innerHeight - 30); S.side = S.x < innerWidth / 2 ? -1 : 1; el.style.left = S.x - RING + 'px'; el.style.top = S.y - RING + 'px'; push(x, y); } }
  function move(t) { const f = F.get(t.identifier); if (!f) return; const px = f.x, py = f.y, T = now(); f.x = t.clientX; f.y = t.clientY; f.far = max(f.far, hypot(f.x - f.x0, f.y - f.y0)); f.pts.push([f.x, f.y, T]); while (f.pts.length > 2 && T - f.pts[0][2] > 140) f.pts.shift();
    if (f.role === 'stick') return push(f.x, f.y); if (f.role === 'man') return body(f, px, py); if (f.role === 'car') return car(f, px, py); look(f, px, py); }
  function up(t, cancel) { const f = F.get(t.identifier); if (!f) return; F.delete(f.id); if (S.id === f.id) { S.id = null; stick.x = stick.y = S.dx = S.dy = 0; } if (f.role === 'man') letGo(f, cancel); else if (f.role === 'car' && f.mode === 'horn') cab()?.hornUp?.(); else if (f.role === 'car' && !cancel) carUp(f); if (!cancel && f.far < 13 && now() - f.t0 < 330) tap(f); }
  /** how fast the finger goes now, in his heights a second: [right, down, both] */
  const pace = (f, u) => { const a = f.pts, n = a.length, T = a[n - 1][2]; let i = n - 1; while (i > 0 && T - a[i][2] < 55) i--; const dt = max(8, T - a[i][2]) / 1000, x = (a[n - 1][0] - a[i][0]) / dt / u, y = (a[n - 1][1] - a[i][1]) / dt / u; return [x, y, hypot(x, y)]; };
  function push(x, y) { const dx = x - S.x, dy = y - S.y, l = hypot(dx, dy), m = min(l, FAR); S.tx = abs(dx) < abs(dy) * .14 ? 0 : 1; /* nearly straight is straight */ S.dx = l ? dx / l * m : 0; S.dy = l ? dy / l * m : 0; }

  /* ============ On his body ================================================================================================= */
  // Each finger on him is in one of these: nothing yet, hold (still: he sprints while the stick steers), low (crouch and crawl, as deep as the finger is), arm, leg (the foot hangs on the finger), look.
  // f.sx, f.sy: where the stroke that is going on began. A turn back begins a new one, so a finger that stays on him can strike again and again.
  const begin = (f, x = f.x, y = f.y) => { f.sx = x; f.sy = y; f.st = now(); f.peak = 0; f.done = false; };
  const facingAway = () => { const p = player(), a = PI - me.yaw * rad - p.P.heading; return cos(a) >= 0; }, legOn = side => (side < 0) === facingAway() ? 'L' : 'R';
  /** did the finger turn back? Then the stroke starts where it turned */
  function stroke(f, u) { const dx = f.x - f.sx, dy = f.y - f.sy, l = hypot(dx, dy); if (l >= (f.peak || 0)) { f.peak = l; f.px = f.x; f.py = f.y; } else if (f.peak - l > u * .05 || f.done && f.peak - l > 7) begin(f, f.px, f.py); return [(f.x - f.sx) / u, (f.y - f.sy) / u]; }
  function body(f, px, py) { const p = man(); if (!p) { f.role = 'look'; return look(f, px, py); } const B = p.body, u = f.o.u; if (f.sx === undefined) begin(f, f.x0, f.y0);
    if (f.mode === 'look') return look(f, px, py); if (f.mode === 'low') return low(f, p, u); if (f.mode === 'leg') return leg(f, p, u);
    const [dx, dy] = stroke(f, u), l = hypot(dx, dy), [vx, vy, w] = pace(f, u), quick = w > .95, T = now(); if (f.mode === 'arm') return arm(f, p, dx, dy, l, w);
    if (l < max(.055, 11 / u)) return; const flat = abs(dx) > abs(dy) * .62, upward = dy < 0;
    // up: from below his seat or while he is held, a jump; from the chest it depends on what is in front of him
    if (!flat && upward) { if (quick && l > .11) { const far = f.mode === 'hold' || p.P.hold, power = clamp(.25 + w * .16, .3, 1); if (f.zone === 'leg' || f.zone === 'hip' || far || p.P.speed > 9) p.P.state === 'ladder' ? p.climb() : p.jump({ power, far }); else p.upward({ power }); f.mode = 'arm'; f.done = true; f.peak = 0; begin(f); f.done = true; } else if (!quick && l > .10) { if (f.zone === 'leg') return grabLeg(f, p, f.leg, u); f.mode = 'look'; } return; }
    // down: he goes down with the finger
    if (!flat) { if (f.zone === 'leg' && l < .14) return; f.mode = 'low'; f.top = f.sy; f.deep = f.y; f.knee = max(f.top + u * .30, f.o.knee?.y ?? f.top + u * .5); f.floor = max(f.knee + u * .16, (f.o.foot?.y ?? f.top + u * .85) - u * .03); return low(f, p, u); }
    // sideways: a leg goes with the finger at once; from the chest a quick one is a fist, a slow one turns the view
    if (f.zone === 'leg' || f.zone === 'hip') return grabLeg(f, p, legOn(dx), u);
    if (quick && l > .10) { f.mode = 'arm'; return arm(f, p, dx, dy, l, w); } if (l > .16 || T - f.t0 > 420) f.mode = 'look'; }
  function arm(f, p, dx, dy, l, w) { const side = sign(dx) || 1, rise = atan2(-dy, abs(dx)), up = clamp(rise / .9, -1, 1);
    // the same swipe, going on: wider makes it a hook, bending up makes it an uppercut
    if (f.done) { if (f.hit && f.hit.side === side && !f.hit.more && l > .40 && abs(up) < .75) { f.hit.more = p.bendPunch(f.hit.k, 'hook', up); } else if (f.hit && !f.hit.more && rise > .95 && l > .2) f.hit.more = p.bendPunch(f.hit.k, 'upper', 1); return; }
    if (l < .11 || w < .9) return; f.done = true; const k = rise > .95 && f.hit ? 'upper' : rise < -.75 ? 'body' : 'straight', h = p.punch(side, { kind: k, up, wide: clamp(l * 2.2, 0, 1), power: clamp(.35 + w * .11, .4, 1) }); f.hit = h && { k: h.k, side, more: false }; }
  function low(f, p, u) { const [vx, vy, w] = pace(f, u), T = now(); if (f.y > f.deep) { f.deep = f.y; f.dt = T; } const back = (f.deep - f.y) / u;
    // down and up again in one go is an uppercut, from the side the finger is on
    if (vy < -1.5 && back > .12 && T - (f.dt || T) < 300 && abs(vx) < -vy * 1.2) { p.P.low = 0; const side = sign(f.x - f.x0) || (p.body.last === 'L' ? 1 : -1), h = p.punch(abs(f.x - f.x0) > u * .03 ? side : p.body.last === 'L' ? 1 : -1, { kind: 'upper', up: 1, power: clamp(.45 + w * .10, .5, 1) }); f.mode = 'arm'; begin(f); f.done = true; f.hit = null; return h; }
    // a flick to the side from down there sweeps a leg along the ground
    if (abs(vx) > 1.9 && abs(vx) > abs(vy) * 1.8 && p.body.low.x < 1.25 && abs(f.x - (f.lx ?? f.x0)) > u * .16 && T - (f.swept || 0) > 420) { f.swept = T; f.lx = f.x; p.kick(sign(vx), { kind: 'sweep', high: .2, power: clamp(.4 + w * .1, .4, 1) }); } else if (abs(vx) < .6) f.lx = f.x;
    const d = f.y <= f.knee ? clamp((f.y - f.top) / (f.knee - f.top), 0, 1) : 1 + step((f.y - f.knee) / (f.floor - f.knee), .30, .92); p.P.low = d < 1 ? min(1, d * 1.12) : d; }
  function grabLeg(f, p, k, u) { f.mode = 'leg'; f.leg = k; begin(f, f.sx, f.sy); f.fast = 0; leg(f, p, u); }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), flat = new THREE.Plane(), hit = V(), n = V();
  /** where the finger is, on a sheet through his hips that faces the eye; in his own axes, metres */
  function where(f, p, o) { ndc.set(f.x / innerWidth * 2 - 1, 1 - f.y / innerHeight * 2); ray.setFromCamera(ndc, camera); camera.getWorldDirection(n); n.y = 0; n.normalize(); hit.set(p.P.x, p.P.z + 3, -p.P.y); flat.setFromNormalAndCoplanarPoint(n, hit); if (!ray.ray.intersectPlane(flat, hit)) return null; const X = (hit.x - p.P.x) / FEET, Y = (hit.y - p.P.z) / FEET, Z = (hit.z + p.P.y) / FEET, c = cos(p.P.heading), s = sin(p.P.heading); return o.set(X * c - Z * s, Y, X * s + Z * c); }
  function leg(f, p, u) { const k = f.leg, side = k === 'L' ? 1 : -1, screen = legOn(-1) === k ? -1 : 1, w3 = where(f, p, V()); if (!w3) return; const [vx, vy, w] = pace(f, u), [dx, dy] = stroke(f, u), l = hypot(dx, dy), o = dx * screen, rise = atan2(-dy, abs(dx)), high = clamp(w3.y, .15, 1.6);
    // the foot hangs on the finger: out to the side as far as the finger is, and ahead of him so that it stays in front
    f.goal ||= V(); f.goal.set(clamp(w3.x, -.35, .78) * 1, clamp(w3.y + .04, .14, 1.45), .20 + .22 * clamp(high, 0, 1)); if (side * f.goal.x < -.12) f.goal.x = -.12 * side; f.held = true; p.body.lift(k, f.goal);
    // a flick kicks; which kick is in the flick: along the ground, out to the side, round and high, straight up ahead, or across in front of him
    const H = p.body.leg[k].hit, can = !H || H.t > H.T[2] - .01; if (f.done || w < 1.35 || l < .12 || !can || p.body.low.x > .4) return; f.done = true; const power = clamp(.35 + w * .09, .4, 1); let kind, h; if (o < -.06) { if (now() - (f.kicked || -1e9) < 600 && l < .55) return; /* only the way back to the next one */ kind = 'round'; h = clamp(high + .15, .5, 1.45); } else if (rise < -.35) { kind = high > .6 ? 'front' : 'sweep'; h = kind === 'sweep' ? .2 : .55; } else if (rise < .30) { kind = l > .26 || high > .8 ? 'side' : 'round'; h = clamp(max(high, .55) + .15, .5, 1.25); } else if (rise < .95) { kind = 'round'; h = clamp(1.05 + rise * .45, 1, 1.5); } else { kind = 'front'; h = clamp(high + .45, .9, 1.5); }
    f.kicked = now(); p.kick(screen, { kind, high: h, power, k }); }
  function letGo(f, cancel) { const p = player(); if (!p) return; if (f.mode === 'low') p.P.low = 0; if (f.held) { p.body.lift(f.leg, null); f.held = false; } if (![...F.values()].some(q => q.mode === 'hold')) p.P.hold = false; }

  /* ============ On his car ================================================================================================== */
  function car(f, px, py) { const c = driving(); if (f.mode === 'horn') return; if (!c || f.mode === 'look') return look(f, px, py); const u = max(90, f.box.w), dx = (f.x - f.x0) / u, dy = (f.y - f.y0) / u, [vx, , w] = pace(f, u), T = now() - f.t0; if (f.mode === 'swerve') { ram(f, c); return; }
    if (abs(dx) * u > 26 && abs(dx) > abs(dy) * 1.2 && T < 520) { f.mode = 'swerve'; ram(f, c); } else if (f.far > 14 && T > 420 || abs(dy) * u > 40) f.mode = 'look'; }
  /** the finger came from his car onto another one: go for it */
  function ram(f, c) { if (f.over) return; const o = carAt(f.x, f.y, c.mine); if (o) { f.over = o; if (c.sideSwipe?.(o) === false) c.swerve?.(f.x < f.x0 ? -1 : 1, 1); } }
  function carUp(f) { const c = driving(); if (!c || f.mode !== 'swerve' || f.over) return; c.swerve?.(f.x < f.x0 ? -1 : 1, clamp(.35 + abs(f.x - f.x0) / max(90, f.box.w) * 1.1, .5, 1.6)); }

  /* ============ Everywhere else ============================================================================================= */
  function look(f, px, py) { if (!f.turning) { if (f.far < 7) return; f.turning = true; } me.yaw = (me.yaw + (px - f.x) * DRAG + 360) % 360; me.pitch = clamp(me.pitch + (f.y - py) * DRAG, -88, 88); const p = player(); if (p) p.P.looked = now(); }
  function tap(f) { const T = now(), twice = last && T - last.t < 360 && hypot(f.x - last.x, f.y - last.y) < 70; last = twice ? null : { t: T, x: f.x, y: f.y }; const c = driving(); if (c) { if (f.role === 'car') c.honk?.(); else if (twice) out(); return; } const p = man(); if (!p || f.role === 'man') return; const o = carAt(f.x, f.y); if (o) { ripple(f); get(o); } else if (twice) get(null); }
  const ripple = f => { const e = document.createElement('div'); e.className = 'gtap'; e.style.left = f.x + 'px'; e.style.top = f.y + 'px'; document.body.append(e); setTimeout(() => e.remove(), 520); };

  const hard = { passive: false }, all = (e, g) => { e.preventDefault(); for (const t of e.changedTouches) g(t); };
  canvas.addEventListener('touchstart', e => { document.activeElement?.blur?.(); all(e, down); }, hard); canvas.addEventListener('touchmove', e => all(e, move), hard); canvas.addEventListener('touchend', e => all(e, t => up(t, false)), hard); canvas.addEventListener('touchcancel', e => all(e, t => up(t, true)), hard);
  const drop = () => { for (const f of [...F.values()]) up({ identifier: f.id }, true); }; addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });

  /* ============ Every frame ================================================================================================= */
  const api = { get side() { return S.side; }, get held() { return F.size > 0; }, get steering() { return S.id !== null; }, get used() { return used; }, get rest() { return rest; }, get stickShown() { return S.show; }, outline, onBody, drop, fingers: F,
    update(dt) { rest = F.size ? 0 : rest + dt; const held = S.id !== null, p = player(), T = now();
      // what the stick asks for: nothing in the middle, a walk inside the ring, a run past it; in a car the whole way is one smooth pull
      if (held) { const l = hypot(S.dx, S.dy), c = cab()?.on, m = l <= DEAD ? 0 : c ? clamp((l - DEAD) / (RING - DEAD), 0, 1) : l < WALK ? .10 + .67 * (l - DEAD) / (WALK - DEAD) : .78 + .22 * clamp((l - WALK) / (FAR - 6 - WALK), 0, 1); stick.x = l ? S.dx / l * m * S.tx : 0; stick.y = l ? S.dy / l * m : 0; if (c) { stick.x = sign(stick.x) * abs(stick.x) ** 1.35; } } else { S.dx *= exp(-dt * 16); S.dy *= exp(-dt * 16); }
      S.show += ((held ? 1 : 0) - S.show) * (1 - exp(-dt * (held ? 18 : 9))); const a = S.show < .02 ? 0 : S.show; if (a !== S.was) { S.was = a; el.style.opacity = a.toFixed(2); el.style.visibility = a ? 'visible' : 'hidden'; } if (a) { const tf = `translate(${S.dx.toFixed(1)}px,${S.dy.toFixed(1)}px)`; if (tf !== S.tf) knob.style.transform = S.tf = tf; }
      if (!p) return; p.P.side = S.side; let hold = false; for (const f of F.values()) { if (f.role === 'car' && !f.mode && T - f.t0 > 380 && f.far < 12 && driving()?.hornDown) { f.mode = 'horn'; driving().hornDown(); } if (f.role !== 'man') continue; if (!f.mode && T - f.t0 > 150 && f.far < 20) { f.mode = 'hold'; begin(f); } if (f.mode === 'hold') { hold = true; if (T - f.pts.at(-1)[2] > 120 && hypot(f.x - f.sx, f.y - f.sy) > 2) begin(f); } } p.P.hold = hold && man() !== null; } };
  return api;
}

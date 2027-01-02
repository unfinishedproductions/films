// Driving: the yellow cab, and any car, truck or bus taken from the street. Suspension, damage, spray, walls.
// Sections (search for the name): Cab and suspension | Riding along | Dust and spray | Vehicles from the street | Driving

import { modelFile } from './files.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { deinterleaveAttribute, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createTireSound } from './tire-sound.js';
import { createHorn } from './car-horn.js';

/* ============ Cab and suspension ============================================================================================ */
// Suspension of the 1928 Model A cab: solid axles on transverse leaf springs, lever shocks, tall narrow tyres.
// Sits on top of CabDamage (cab/cab-damage.js) and does not change it.
//   const S = createSuspension({ THREE, cab, root, unit, sample, onEvent });
//   S.input = { gas: -1..1 (negative = reverse gear), brake: 0..1, steer: -1..1 (+ = left), hand: 0..1 }
//   S.step(dt)                                      S drives the cab and moves root
//   S.follow({ x, z, heading, speed, steer }, dt)   the host drives; returns { speedFactor, dv, pull, grip, stuck, y, pitch, roll }
//   S.place(X, Z, heading), S.repair(), S.dispose(), S.wheels[i], S.health, S.speed (m/s)
// World positions and `speed` in follow() are in world units (unit = world units per metre); everything inside is metres, N, kg.
//   const o = water.car(S.forWater(), dt); S.inWater(o)     before every step() or follow(): deep water (river, creek, lake).
//       In feet: x east, y north, z up, heading clockwise from north. o = { ax, ay, yaw, depth, wet, lift }. See forWater below.
// Heading 0 looks along +Z and grows towards +X, as root.rotation.y does; + is left for steering, x offsets and roll pull.
// Wheel order everywhere: FL, FR, RL, RR.
// step() and follow() call cab.update(dt) themselves. A host that already calls cab.update(dt) may go on doing so: S notices.

const TUNE = {
  h: 1 / 480,                         // fixed substep, s
  mass: 1180, sprung: 930,            // cab with two people
  unsprung: [100, 150],               // front and rear axle with wheels
  axleI: [30, 44],                    // their inertia against tilting, kg m2
  Ipitch: 1600, Iroll: 340, Iyaw: 1650,
  cg: .66, rollC: .46,                // heights: centre of gravity, roll centre
  spring: [20500, 23500],             // N/m at each end of the leaf spring
  arm: [.46, .54],                    // half the length of the spring, m
  leafRub: 190,                      // dry friction between the leaves, N: it swallows the small shakes of a paved street and hardly touches the big swings in ruts and mud
  belly: .30,                         // underside of the body above the road at rest, m
  bump: [430, 500], rebound: [880, 1020],   // lever shocks, N s/m
  stopAt: .05, stopK: 2e5, metal: .08, droop: -.2,   // travel (m) where the rubber starts, its stiffness, where metal meets metal
  tyreK: 66000, rimK: 4.2e5, section: .078,  // per 5 cm of tread and row; stiffness once pinched to the rim; depth of tyre
  gripMax: 1,                         // the grip itself comes with the ground, see SURFACES
  brakeT: [960, 640], handT: 950,     // N m at one wheel
  gears: [3.12, 1.85, 1], final: 3.78, reverse: 3.75, power: 1, pace: 1,   // power for its weight against the cab's; pace: speeds at which it changes gear
  lock: .5, steerRate: .95,           // rad, rad/s at the road wheels
  drag: .9, roll: .018,
  mudSink: .11, mudDrag: .24, digMax: .055, squash: .4,    // squash: share of the sinking that lies below the track the wheel has pressed (js/ground.js draws that one)
  climb: .36, most: 3.4e4, lift: 2.2,   // what lies higher than this over the foot of a wheel is a wall or another street, m; most a wheel is ever pushed, N; how fast a wheel is set on top of what it stands in, m/s
  // one blow of this size breaks the thing outright; smaller blows add up as (blow / limit) ^ wear
  limit: { tyre: 34000, rim: 72000, leaf: 14, shock: 18, axle: 105000 }, wear: { tyre: 4, rim: 3, leaf: 3.5, shock: 4, axle: 4 }, floor: .23,
  damage: 1,                          // overall scale; 0 = nothing ever breaks
};

// Grip of each ground for tall, narrow, hard tyres. grip: the most it gives, slide: once the tyre slides, peak: how far it slips before that (rad), rough: grain felt as a shake (m), roll: drag as a share of the weight.
// From measured tables: dry asphalt .8 to .9 and .75 sliding, earth road dry .68 and .65, wet .55 and .4 to .5, gravel .6 and .55 (J. Y. Wong, Theory of Ground Vehicles); turf, stone blocks and mud are estimates between those.
const SURFACES = {
  paving: { kind: 1, grip: .80, slide: .66, peak: .17, rough: .0006, roll: 0 }, setts: { kind: 2, grip: .72, slide: .57, peak: .17, rough: .0020, roll: .004 },
  dirt: { kind: 3, grip: .66, slide: .59, peak: .18, rough: .010, roll: .012 }, grass: { kind: 4, grip: .45, slide: .36, peak: .24, rough: .008, roll: .035 },
  mud: { kind: 5, grip: .60, slide: .50, peak: .34, rough: .010, roll: .02 }, water: { kind: 6, grip: .42, slide: .34, peak: .3, rough: .01, roll: .03 } };
const G = 9.81, CAB = { R0: .37846, HUB: .373, TRACK: .711, BASE: 2.629, CGZ: -1.39, length: 13, width: 5 };      // wheel radius, its middle at rest, half the track, wheelbase, centre of gravity behind the front axle (m); length and width of the body (ft)
const NAMES = ['FL', 'FR', 'RL', 'RR'], SIDE = [1, -1, 1, -1];
const ROW = .045, DU = .05, NU = 7;
const clampCabSuspension = (v, a, b) => v < a ? a : v > b ? b : v, sat = x => x / Math.sqrt(1 + x * x);

function createSuspension({ THREE, cab, root = cab.root, unit = 1, sample, onEvent = () => {}, seed = 1928, ground = true, tune = {}, size = {}, tracks = null } = {}) { // tracks: { at(x, z), firm(x, z, soft) } = what wheels have pressed into the ground, in the units of sample
  const T = { ...TUNE, ...tune, limit: { ...TUNE.limit, ...tune.limit }, wear: { ...TUNE.wear, ...tune.wear } };
  const { R0, HUB, TRACK, BASE, CGZ, length, width } = { ...CAB, ...size }, WX = [TRACK, -TRACK, TRACK, -TRACK], WZ = [0, 0, -BASE, -BASE], RS = R0 / CAB.R0;
  const h = T.h, V3 = THREE.Vector3, Quat = THREE.Quaternion, part = n => cab.parts[n];
  let rs = seed >>> 0; const rnd = () => { rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ------------------------------------------------------------ the road, remembered on a grid
  // Cells are kept by their place in the world, so a wheel pays only for ground it has not met, the rear wheels
  // use what the front ones found, and the answer does not depend on the frame rate. Larger cells at speed.
  const CELLS = [.05, .075, .1], N = 256, M = N - 1, grids = CELLS.map(c => ({ c, tag: new Float64Array(N * N).fill(NaN), when: new Float32Array(N * N), y: new Float32Array(N * N), wet: new Float32Array(N * N), soft: new Float32Array(N * N), grip: new Float32Array(N * N), slide: new Float32Array(N * N), peak: new Float32Array(N * N), rough: new Float32Array(N * N), roll: new Float32Array(N * N), kind: new Uint8Array(N * N), ask: new Float32Array(N * N) }));
  let grid = grids[0], from = null, clock = 0, fresh = 0, base = 0, reach = 1e9, pin = null; const out = {};      // reach: nothing higher than this is ground for the wheel that asks, m over base. Streets lie one above the other here
  function cell(ix, iz) {
    const k = (ix & M) + (iz & M) * N, tag = ix * 67108864 + iz, g = grid, same = g.tag[k] === tag;
    if (same) { const d = reach - g.ask[k]; if (!(g.y[k] > reach + .03 && d < -.12 || d > .25 && g.y[k] < reach - 1) && (clock - g.when[k] < 1.5 || fresh > 60)) return k; }      // looked at again now and then: ruts and water change; and when the wheel has come to another level
    if (from && !same) {            // just changed cell size: carry over what the other grid knows
      const o = from, i = Math.round(ix * g.c / o.c), j = Math.round(iz * g.c / o.c), n = (i & M) + (j & M) * N;
      if (o.tag[n] === i * 67108864 + j && clock - o.when[n] < 1.5 && Math.abs(o.ask[n] - reach) < .3) { g.tag[k] = tag; for (const q of KEEP) g[q][k] = o[q][n]; return k; }
    }
    out.water = 0; out.soft = 0; out.grip = 1; out.slide = 0; out.peak = .17; out.rough = 0; out.roll = 0; out.kind = 0; const r = sample(ix * g.c * unit, iz * g.c * unit, out, (reach + base) * unit) || out; S.samples++; fresh++;
    g.tag[k] = tag; g.when[k] = clock + (ix * 7 + iz * 13 & 15) * .05; g.y[k] = r.y / unit - base; g.wet[k] = r.water || 0; g.soft[k] = r.soft || 0; g.grip[k] = r.grip ?? 1; g.slide[k] = r.slide || r.grip * .85; g.peak[k] = r.peak || .17; g.rough[k] = r.rough || 0; g.roll[k] = r.roll || 0; g.kind[k] = r.kind || 0; g.ask[k] = reach; return k;
  }
  const KEEP = ['when', 'y', 'wet', 'soft', 'grip', 'slide', 'peak', 'rough', 'roll', 'kind', 'ask'];
  const grain = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) - .5; };
  function height(x, z) {
    const c = grid.c, a = x / c, b = z / c, i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, Y = grid.y;
    return (Y[cell(i, j)] * (1 - f) + Y[cell(i + 1, j)] * f) * (1 - g) + (Y[cell(i, j + 1)] * (1 - f) + Y[cell(i + 1, j + 1)] * f) * g + (tracks ? tracks.at(x * unit, z * unit) / unit : 0);
  }
  function forget() { for (const g of grids) g.tag.fill(NaN); }

  // ------------------------------------------------------------ state
  const st = { X: 0, Z: 0, h: 0, vx: 0, vz: 0, r: 0, Y: 0, vY: 0, th: 0, vth: 0, ph: 0, vph: 0, yA: [HUB, HUB], vA: [0, 0], ti: [0, 0], vt: [0, 0], steer: 0, pull: 0 };
  const W = NAMES.map((k, i) => ({ name: k, X: 0, Z: 0, y: 0, hub: 0, load: 0, travel: 0, slip: 0, water: 0, soft: 0, raw: 0, contact: false, spin: 0, w: 0, sink: 0, dig: 0, q: 0, pack: 0, dv: 0, grip: 1, rough: 0, noise: 0, inWater: false, blow: null, side: SIDE[i], v: 0, long: 0, lat: 0, push: 0, wall: 0, rim: 0, pen: 0, slide: .8, peak: .17, roll: 0, kind: 0, mu: 1, bury: 0, use: 0, rub: 0, skid: 0, lock: false }));
  const S = {
    input: { gas: 0, brake: 0, steer: 0, hand: 0 }, wheels: W, tune: T, state: st, samples: 0, speed: 0, rpm: 0, gear: 1, stuck: false, enabled: true, moveRoot: true, origin: { x: 0, y: 0, z: 0 },
    health: { leaf: [1, 1, 1, 1], shock: [1, 1, 1, 1], axle: [1, 1], tyre: [1, 1, 1, 1], rim: [1, 1, 1, 1] },
  };
  const H = S.health, bend = [0, 0, 0, 0];     // bend: lean of each wheel from a bent axle, rad
  const share = [(BASE + CGZ) / BASE, -CGZ / BASE], pre = [T.sprung * G * share[0] / 2, T.sprung * G * share[1] / 2], rest = [pre[0] + T.unsprung[0] * G / 2, pre[1] + T.unsprung[1] * G / 2];
  let left = 0, gearWait = 0, stuckT = 0, stillT = 0, queue = [], host = null, aside = false, longA = 0, kick = 0, clutch = 1, pedal = 0, tick = 0;
  const say = (type, wheel, force) => queue.push({ type, wheel, force: clampCabSuspension(force, 0, 1) });
  const flush = () => { const q = queue; queue = []; for (const e of q) onEvent(e); };

  // ------------------------------------------------------------ damage
  const on = p => { for (let q = p; q; q = q.up) if (q.state === 'off') return false; return !!p; };
  function hurt(name, amount, vel) {
    const p = part(name); if (!p || !on(p) || !(amount > 0)) return;
    if (cab.hurtPart) cab.hurtPart(name, amount, vel); else cab._hurt(p, amount, vel ? new V3(vel.x, vel.y, vel.z) : null, p.mid);
  }
  function readTyres() { for (let i = 0; i < 4; i++) { const t = part('tyre_' + NAMES[i]), w = part('wheel_' + NAMES[i]), ok = on(w); H.tyre[i] = ok && !t.flat ? t.hp / t.hp0 : 0; H.rim[i] = ok ? w.hp / w.hp0 : 0; W[i].off = !ok; W[i].flat = ok && t.flat; } }
  const LOOSE = [['hubcap_FL', 'hubcap_FR', 'hubcap_RL', 'hubcap_RR'], ['bumper_front', 'plate_front', 'headlamp_L', 'headlamp_R', 'lamp_bar', 'horn', 'fender_front_L', 'fender_front_R', 'stone_guard', 'radiator_cap', 'mirror_L', 'mirror_R'], ['bumper_rear', 'plate_rear', 'plate_bracket', 'tail_lamp', 'trunk', 'trunk_rack', 'fender_rear_L', 'fender_rear_R', 'exhaust', 'running_board_L', 'running_board_R']];
  const worn = (size, kind) => { const x = size / (T.limit[kind] * (.93 + .14 * rnd())); return x < T.floor ? 0 : Math.min(x ** T.wear[kind], 1.2) * T.damage; };
  // one blow, from the first hard touch to the last: peak tyre force (N), force through the rim (N), spring speed (m/s) and metal-to-metal speed (m/s)
  function strike(i, b) {
    const f = i > 1 ? 1 : 0, w = W[i], over = b.F / rest[f]; w.last = b; if (S.log) S.log.push({ i, ...b });
    if (over > 2.3 && (clock - (w.said || -9) > .25 || over > w.loud * 1.4)) { say('thud', i, (over - 1.8) / 14); w.said = clock; w.loud = over; }
    if (b.metal > .35) say('bottom', i, b.metal / 5);
    kick = Math.max(kick, clampCabSuspension((over - 2) / 14, 0, 1));
    if (!T.damage) return;
    const tyre = part('tyre_' + NAMES[i]), wheel = part('wheel_' + NAMES[i]);
    if (on(wheel)) {
      const flat = tyre.flat, dt = worn(b.rim, 'tyre'), dr = worn(b.rim * (flat ? 1.5 : 1), 'rim');
      if (dt > 0 && !flat) { hurt(tyre.name, dt * tyre.hp0 / .8); if (tyre.flat) say('tyre', i, dt); }
      if (dr > .004) { hurt(wheel.name, Math.min(dr, .6) * wheel.hp0 / .55 * (flat ? 1 : .8)); hurt('hubcap_' + NAMES[i], dr * 7); if (dr > .06) say('rim', i, dr); }
    }
    // the leaves carry the blow of the axle against the frame as well as their own bending
    const bent = b.metal + b.up * .55, dl = worn(bent, 'leaf'), was = H.leaf[i];
    if (dl > 0 && was > 0) { H.leaf[i] = Math.max(0, was - dl); if (H.leaf[i] < .06) H.leaf[i] = 0; if (dl > .05 || !H.leaf[i]) say('leaf', i, H.leaf[i] ? dl : 1); }
    const ds = worn(b.up + b.metal * .6, 'shock'), sw = H.shock[i];
    if (ds > 0 && sw > 0) { H.shock[i] = Math.max(0, sw - ds); if (H.shock[i] < .06) H.shock[i] = 0; if (ds > .05 || !H.shock[i]) say('shock', i, H.shock[i] ? ds : 1); }
    const da = worn(b.F, 'axle'); if (da > 0) { H.axle[f] = Math.max(0, H.axle[f] - da); bend[i] = Math.min(.11, bend[i] + da * .1); if (da > .05) say('axle', i, da); }
    if (over > 4) for (const n of [LOOSE[0][i], ...LOOSE[f + 1]]) {
      const p = part(n); if (!p || !on(p) || !(p.hp0 > 0) || p.state !== 'loose' && p.hp > p.hp0 * .5) continue;
      if (Math.abs(p.mid.x) > .3 && Math.sign(p.mid.x) !== SIDE[i] && rnd() < .6) continue;
      hurt(n, p.hp0 * (over - 4) / 12 * (.4 + .6 * rnd()), { x: 0, y: 1, z: -.4 });
    }
    readTyres();
  }

  // ------------------------------------------------------------ one tyre on the road
  // Every tread point presses along its own radius, so a hole's far edge pushes back as well as up.
  function touch(i, X, Z, hd, yc, tilt, vy, vl) {
    const w = W[i], sh = Math.sin(hd), ch = Math.cos(hd), flat = w.flat, R = RS * (w.off ? .16 : flat ? .3 : CAB.R0), K = T.tyreK * (w.off ? 5 : flat ? 2.2 : 1), sec = w.off ? 9 : flat ? .02 : T.section; reach = pin ?? yc - R + T.climb;
    const c = cell(Math.round(X / grid.c), Math.round(Z / grid.c)); w.water = grid.wet[c]; w.soft = w.raw = grid.soft[c]; if (tracks && w.raw > 0) { w.soft *= tracks.firm(X * unit, Z * unit, w.raw); if (w.water > 0) w.water = Math.max(0, w.water - tracks.at(X * unit, Z * unit) / unit); } w.grip = grid.grip[c]; w.slide = grid.slide[c]; w.peak = grid.peak[c]; w.roll = grid.roll[c]; w.kind = grid.kind[c]; w.rough = grid.rough[c];
    // stones and joints too small for the grid, felt as a fine shake
    let n = 0; if (w.rough > 0) { const a = (X * sh + Z * ch) / .11, k = Math.floor(a), t = a - k; n = (grain(k, i & 1) * (1 - t) + grain(k + 1, i & 1) * t) * Math.min(w.rough, .03) * .8; }
    const drop = w.sink * T.squash + w.dig * Math.max(0, 1 - (w.q / .45) ** 2) - n;
    let F = 0, push = 0, wall = 0, rim = 0, deep = 0, top = -1e9, under = 0; const most = pin === null ? reach - drop : 1e9;
    for (let k = -NU; k <= NU; k++) {
      const u = k * DU, au = Math.abs(u); if (au >= R) continue; const low = .3 * Math.sqrt(R * R - u * u);   // ground higher than the hub: mostly a wall, but it still lifts
      const px = X + sh * u, pz = Z + ch * u, ya = height(px + ch * ROW, pz - sh * ROW) - drop, yb = height(px - ch * ROW, pz + sh * ROW) - drop, sl = clampCabSuspension((ya - yb) / (2 * ROW), -1.4, 1.4);
      for (let s = 0; s < 2; s++) {
        const y = s ? yb : ya; if (y > most) { if (au < .11) under = Math.max(under, y - yc + R); else if (vl * u > 0) push -= Math.sign(u) * 7000; continue; }      // higher than a wheel can climb: a wall in its way. Over its hub: the ground has come up round it
        const dy = Math.max(yc + (s ? -ROW : ROW) * tilt - y, low), d = Math.sqrt(u * u + dy * dy); let pen = R - d; if (pen <= 0) continue; if (pen > deep) deep = pen; if (pen > sec + .05) pen = sec + .05;
        const nu = u / d, ny = dy / d, close = vl * nu * .15 - vy * ny; let f = K * pen, fr = 0; if (pen > sec) { fr = T.rimK * (pen - sec) * (close > 0 ? 1 : .25); f += fr; }
        f *= 1 + clampCabSuspension(.13 * close, -.55, .8); F += f * ny; push -= f * nu; wall -= f * ny * sl; rim += fr + f * .25; if (y > top) top = y;
      }
    }
    const big = Math.hypot(F, push), most_ = deep > sec + .05 ? rest[i >> 1] * 2.6 : T.most; if (big > most_) { const s = most_ / big; F *= s; push *= s; wall *= s; }
    w.load = F; w.push = push; w.wall = clampCabSuspension(wall, -F, F); w.rim = rim; w.pen = deep; w.bury = Math.max(0, deep - sec - .05); if (under) { F = w.load = Math.max(F, rest[i >> 1]); w.push = 0; w.bury = under; } w.contact = F > 0; w.low = top > -1e8 ? top : yc - R;
  }

  // ------------------------------------------------------------ engine
  function drive(gas, spin) {
    const eng = part('engine'), life = eng ? eng.hp / eng.hp0 : 1; if (life <= 0) { S.rpm = 0; return 0; }
    const back = gas < 0 || S.gear < 0 && gas <= 0 && S.speed < -.2; if (back !== S.gear < 0 && Math.abs(S.speed) < 1.2) { S.gear = back ? -1 : 1; gearWait = .25; }
    if (S.gear < 0 !== gas < 0 && gas) return 0;                       // wrong gear for this pedal: the brake sees to it first
    const v = Math.abs(S.speed); let g = S.gear;
    if (gearWait > 0) gearWait -= h; else if (g > 0) {
      if (g === 1 && v > 6.6 * T.pace || g === 2 && v > 11.8 * T.pace) { S.gear++; gearWait = .45; } else if (g === 3 && v < 8 * T.pace || g === 2 && v < 3 * T.pace) { S.gear--; gearWait = .35; }
    }
    const ratio = (S.gear < 0 ? -T.reverse : T.gears[S.gear - 1]) * T.final, rpm = Math.abs(spin * ratio) * 9.549; S.rpm += (Math.max(rpm, 480 + 900 * Math.abs(gas) * (v < 2 ? 1 : 0)) - S.rpm) * Math.min(1, h * 9);
    if (gearWait > 0) { clutch = 0; return 0; } clutch = Math.min(1, clutch + h * 3.2);
    const q = rpm < 1400 ? 173 : rpm < 2200 ? 173 - (rpm - 1400) * .055 : rpm < 2800 ? 129 - (rpm - 2200) * .035 : Math.max(0, 108 - (rpm - 2800) * .18);
    if (!gas) return rpm > 650 ? -30 * Math.sqrt(T.power) * ratio * Math.sign(spin * ratio) : 0;
    return q * T.power * Math.abs(gas) * ratio * .88 * (.35 + .65 * life) * (.15 + .85 * clutch);
  }

  // ------------------------------------------------------------ the tyre against the road
  /** the most this wheel can hold now, as a share of its load. Mud under it takes some away, and a tyre pressed twice as hard holds less than twice as much */
  const hold = (w, f) => T.gripMax * w.grip * (1 - .35 * w.soft) * (w.off ? .7 : w.flat ? .75 : 1) * clampCabSuspension(1.08 - .08 * w.load / rest[f], .72, 1.1);
  /** share of that hold which a slip of k times the best one gives: it rises softly, is full at 1, then the tyre lets go and slides */
  const curve = (k, sl) => k < 1 ? k * (1.5 - .5 * k * k) : sl + (1 - sl) * Math.exp(-(k - 1) * 1.1);
  // the underside of the body: three points on each side. It rests on a street's edge or on the ridge between deep ruts instead of falling through
  const BELLY = [.42, -.42].flatMap(x => [1.25, 0, -1.15].map(z => ({ x: x * TRACK / CAB.TRACK, z: z * BASE / CAB.BASE, y: -1e9 }))); let hung = 0;
  function underside(sh, ch) { hung = 0; for (const b of BELLY) { const y = st.Y + T.belly + b.x * st.ph - b.z * st.th; reach = y + .16; const gy = height(st.X + ch * b.x + sh * b.z, st.Z - sh * b.x + ch * b.z); b.y = gy > y - .1 ? gy : -1e9; if (b.y > -1e8) hung++; } }

  // ------------------------------------------------------------ one fixed step
  const fs = [0, 0, 0, 0], HOLD = { gas: 0, brake: 1, steer: 0, hand: 1 }; let parked = false;
  // ------------------------------------------------------------ deep water: drag, current and lift come from the water module
  const FT = 3.28084, deep = { ax: 0, az: 0, yaw: 0, lift: 0, depth: 0 }, give = { x: 0, y: 0, z: 0, heading: 0, vx: 0, vy: 0, length, width, wheels: W.map(() => ({ x: 0, y: 0, z: 0, r: R0 * FT })) };
  // the cab as water.car() wants it. x, y = middle of the body; z = underside of the body; each wheel's z = the lowest point of the tyre, also when it hangs in the air
  S.forWater = () => {
    give.x = st.X * FT; give.y = -st.Z * FT; give.z = (st.Y + base + T.belly) * FT; give.heading = Math.atan2(Math.sin(Math.PI - st.h), Math.cos(Math.PI - st.h)); give.vx = st.vx * FT; give.vy = -st.vz * FT;
    W.forEach((w, i) => { const q = give.wheels[i], f = i >> 1, x = WX[i], z = WZ[i] - CGZ, c = Math.cos(st.h), n = Math.sin(st.h); q.x = (st.X + c * x + n * z) * FT; q.y = -(st.Z - n * x + c * z) * FT; q.z = (st.yA[f] + x * st.ti[f] - R0 + base) * FT; }); return give;
  };
  // what came back: ax, ay in ft/s2, yaw in rad/s clockwise, lift = share of the weight carried by the water. Holds until the next call; S.inWater(null) ends it.
  // With follow() the host drives, so it must add ax, ay and yaw itself; only the lift works here.
  S.inWater = o => { const v = k => o && Number.isFinite(o[k]) ? o[k] : 0; deep.ax = v('ax') / FT; deep.az = -v('ay') / FT; deep.yaw = -v('yaw'); deep.lift = clampCabSuspension(v('lift'), 0, 1); deep.depth = Math.max(0, v('depth')); return S; };

  function sub(mode) {
    if (!parked) clock += h; const inp = parked ? HOLD : S.input, sh = Math.sin(st.h), ch = Math.cos(st.h), driving = mode === 0;
    let u = st.vx * sh + st.vz * ch, s = st.vx * ch - st.vz * sh; S.speed = u;
    if (driving) {                                                    // slow, heavy steering
      const top = T.lock / (1 + (u / 9.5) ** 2), want = clampCabSuspension(inp.steer || 0, -1, 1) * top, rate = T.steerRate * (Math.abs(u) < 1 ? .55 : 1) * h; st.steer += clampCabSuspension(want - st.steer, -rate, rate);
    }
    const turn = st.steer + st.pull + bend[0] * .4 - bend[1] * .4;
    let gas = clampCabSuspension(inp.gas || 0, -1, 1), brake = clampCabSuspension(inp.brake || 0, 0, 1); if (driving && gas && gas * u < -.4 && Math.abs(u) > 1.2) { brake = Math.max(brake, Math.abs(gas)); gas = 0; } pedal += clampCabSuspension(gas - pedal, -h * 7, h * 4.5); if (gas * pedal < 0 || !gas && Math.abs(pedal) < .02) pedal = 0; gas = pedal;
    const torque = driving ? drive(gas, (W[2].w + W[3].w) / 2) : 0;

    // springs, shocks, stops: from the axles to the body
    let By = 0, Bth = 0, Bph = 0; const Ay = [0, 0], At = [0, 0];
    for (let i = 0; i < 4; i++) {
      const f = i >> 1, a = SIDE[i] * T.arm[f], z = WZ[i] - CGZ, w = W[i], leaf = H.leaf[i], kf = leaf > 0 ? .72 + .28 * leaf : .46, sf = .02 + .98 * H.shock[i];
      const x = st.yA[f] + a * st.ti[f] - HUB - (st.Y + a * st.ph - z * st.th), v = st.vA[f] + a * st.vt[f] - (st.vY + a * st.vph - z * st.vth);
      let c = (v > 0 ? T.bump[f] : T.rebound[f]) * v; const cap = 2600; if (Math.abs(c) > cap) c = Math.sign(c) * (cap + (Math.abs(c) - cap) * .35);
      let F = Math.max(0, kf * (pre[f] + T.spring[f] * x)) + c * sf + T.leafRub * sat(v / .04); if (x < -.095) F += 9e4 * (x + .095);
      const b = SIDE[i] * TRACK, wx = st.yA[f] + b * st.ti[f] - HUB - (st.Y + b * st.ph - z * st.th); w.travel = wx; w.dv = st.vA[f] + b * st.vt[f] - (st.vY + b * st.vph - z * st.vth);
      let B = 0; if (wx > T.stopAt) { const e = wx - T.stopAt; B = T.stopK * e * (1 + (e / .015) ** 2) * (w.dv > 0 ? 1 + Math.min(w.dv * .25, .5) : Math.max(.3, 1 + w.dv * 1.5)); }
      fs[i] = F + B; By += F + B; Bth -= z * (F + B); Bph += a * F + b * B; Ay[f] -= F + B; At[f] -= a * F + b * B;
    }

    // tyres
    let FX = 0, FZ = 0, MZ = 0, brakeSum = 0, sideSum = 0, resist = 0, kp = 0; const Lat = [0, 0], t = [0, 0]; let road = 0;
    for (let i = 0; i < 4; i++) {
      const f = i >> 1, w = W[i], x = WX[i], z = WZ[i] - CGZ, de = f ? 0 : turn, sd = Math.sin(de), cd = Math.cos(de);
      const X = st.X + ch * x + sh * z, Z = st.Z - sh * x + ch * z, px = s + st.r * z, pz = u - st.r * x, vl = px * sd + pz * cd, vs = px * cd - pz * sd;
      w.X = X * unit; w.Z = Z * unit; w.hub = st.yA[f] + x * st.ti[f]; w.v = vl;
      touch(i, X, Z, st.h + de, w.hub, st.ti[f], st.vA[f] + x * st.vt[f], vl); w.lat = vs;
    }
    if (driving && torque) {                                         // open differential: neither side gets more than the weaker can take
      const lim = i => hold(W[i], 1) * W[i].load * R0 + 160; t[0] = t[1] = Math.sign(torque) * Math.min(Math.abs(torque) / 2, lim(2), lim(3));
    }
    for (let i = 0; i < 4; i++) {
      const f = i >> 1, w = W[i], x = WX[i], z = WZ[i] - CGZ, de = f ? 0 : turn, sd = Math.sin(de), cd = Math.cos(de), vl = w.v, vs = w.lat, Nn = w.load, av = Math.abs(vl);
      let mu = hold(w, f); if (w.water > .006 && av > 15) mu *= 1 - clampCabSuspension((av - 15) / 25, 0, .6) * clampCabSuspension(w.water / .02, 0, 1);
      const lim = mu * Nn, I = 2.4, Rr = RS * (w.off ? .16 : w.flat ? .3 : .365);
      const sl = w.slide / Math.max(.05, w.grip), vd = (av + .9) * w.peak, ky = Math.abs(vs) / vd; let Fy = -lim * Math.sign(vs) * curve(ky, sl), Fx = 0, kk = ky, rub = Math.abs(vs) * clampCabSuspension((ky - .6) * 2.5, 0, 1); w.lock = false;
      if (driving && !w.off) {
        const Tb = h * (brake * T.brakeT[f] + (f ? (inp.hand || 0) * T.handT : 0)), w1 = w.w + (f ? t[i - 2] : 0) * h / I, mq = T.mass / 4, L = lim * h, den = Rr * Rr / I + 1 / mq;
        let J = clampCabSuspension(-vl * mq, -L, L), jb = J * Rr - w1 * I, done = false;
        if (Tb > 0 && Math.abs(jb) <= Tb) { w.w = 0; done = true; }                         // locked, or holding still
        else { jb = Tb > 0 ? -Math.sign(w1 || jb) * Tb : 0; J = clampCabSuspension(((w1 + jb / I) * Rr - vl) / den, -L, L); }
        const sx = done ? -vl : w1 * Rr - vl;
        if (Math.abs(J) >= L * .999 && L > 0) { const m = Math.hypot(sx, vs) || 1; if (m > .25) { kk = m / vd; const q = kk > 1 ? curve(kk, sl) : 1; J = L * q * Math.abs(sx) / m * Math.sign(J); Fy = -lim * q * vs / m; rub = m; w.lock = done && av > .5; } else Fy *= .3; } else if (lim > 0) { const e = Math.min(1, Math.abs(J / h / lim)); Fy *= Math.sqrt(1 - e * e); const kx = 1 - Math.sqrt(1 - e); kk = Math.hypot(ky, kx); rub = Math.hypot(vs, kx * vd) * clampCabSuspension((kk - .6) * 2.5, 0, 1); }      // what pulls or brakes can't hold sideways as well
        if (!done) w.w = clampCabSuspension(w1 + (jb - J * Rr) / I, -80, 200 / Rr); Fx = J / h; w.slip = w.w * Rr - vl;
      } else { w.w = vl / Rr; w.slip = 0; }
      w.mu = mu; w.rub += (rub - w.rub) * h * 40; w.skid += (lim * rub - w.skid) * h * 40; w.use = kk;      // rub: how fast rubber slides over the road, m/s; skid: the power that goes into it, W
      w.spin = (w.spin + w.w * h) % 6283.18530718;

      // mud: sinks, drags, and spinning digs a pit that the cab can be rocked out of
      const soft = w.soft, press = clampCabSuspension(Nn / rest[f], 0, 1.7); w.sink += ((Nn > 0 ? T.mudSink * soft ** 1.3 * Math.sqrt(press) : 0) - w.sink) * h * (3 + av * 2);
      w.q += vl * h; if (Math.abs(w.q) > .45 || soft < .15) { w.q = 0; w.dig = 0; w.pack = 0; }
      if (soft > .15 && Nn > 0) { w.pack = Math.min(1, w.pack + av * h * 2); const sl = Math.abs(w.slip); if (sl > .6) w.dig = Math.min(T.digMax * soft, w.dig + .0035 * sl * soft * h); }
      const roll = T.roll + (w.flat ? .11 : 0) + (w.off ? .55 : 0) + bend[i] * .5 + T.mudDrag * (w.sink / T.mudSink) * (1 - .68 * w.pack) + w.roll;
      let loss = -(roll * Nn + 66 * (deep.depth ? 0 : clampCabSuspension(w.water, 0, .4)) * av * av) * sat(vl / .06);
      const pit = w.dig ? -Nn * 2 * w.dig * w.q / .2025 : 0;
      if (w.water > .012 && av > 2) { if (!w.inWater) { w.inWater = true; say('splash', i, w.water * av * .9); } } else if (w.water < .004) w.inWater = false;
      const Fl = Fx + loss + pit + w.push, Fs = Fy + w.wall; w.long = Fl; resist += loss + pit + w.push;
      const fx = Fl * sd + Fs * cd, fz = Fl * cd - Fs * sd; FX += fx; FZ += fz; MZ += z * fx - x * fz; Lat[f] += fx; brakeSum += Fx + loss + pit; road += w.push * cd; sideSum += fx;
      if (!f) kp += -SIDE[i] * (Fl - Fx * .5) * .05 + w.wall * .035;
      Ay[f] += Nn; At[f] += x * Nn;

      // follow each blow from start to end
      const hot = Nn > rest[f] * 2 || w.travel > T.stopAt + .008 || w.dv > 1.6; let b = w.blow;
      if (hot && !b) b = w.blow = { F: 0, rim: 0, up: 0, metal: 0, t: 0, quiet: 0 };
      if (b) { b.F = Math.max(b.F, Math.hypot(Nn, w.push)); b.rim = Math.max(b.rim, w.rim); b.up = Math.max(b.up, w.dv); b.t += h; b.quiet = hot ? 0 : b.quiet + h; if (b.quiet > .04 || b.t > .3) { w.blow = null; strike(i, b); } }
    }
    st.pull += (clampCabSuspension(kp / 2600, -.1, .1) - st.pull) * h * 14;

    // resting on the underside
    if (driving && !(tick++ & 7)) underside(sh, ch);
    if (hung && driving) for (const b of BELLY) { if (b.y < -1e8) continue; const e = b.y - (st.Y + T.belly + b.x * st.ph - b.z * st.th); if (e <= 0) continue; const v = st.vY + b.x * st.vph - b.z * st.vth, F = Math.min(2.2e4, Math.max(0, 7e4 * Math.min(e, .25) - 3500 * v)), pz = u - st.r * b.x, px = s + st.r * b.z, m = Math.hypot(px, pz) || 1, q = -.42 * F * Math.min(1, m / .3) / m; By += F; Bth -= b.z * F; Bph += b.x * F; FX += q * px; FZ += q * pz; MZ += b.z * q * px - b.x * q * pz; }
    // the plane
    if (driving) {
      FZ -= T.drag * u * Math.abs(u); const ax = FX / T.mass, az = FZ / T.mass;
      st.vx += (sh * az + ch * ax) * h; st.vz += (ch * az - sh * ax) * h; st.r += MZ / T.Iyaw * h; st.r *= 1 - .25 * h; if (deep.depth) { st.vx += deep.ax * h; st.vz += deep.az * h; stillT = 0; }
      const sp = Math.hypot(st.vx, st.vz) + Math.abs(st.r); if (sp < .03 && !gas && Math.abs(FZ) < 900) { stillT += h; if (stillT > .2) st.vx = st.vz = st.r = 0; } else stillT = 0;
      st.X += st.vx * h; st.Z += st.vz * h; st.h += (st.r + deep.yaw) * h;
      const spin = Math.max(Math.abs(W[2].slip), Math.abs(W[3].slip)); if (Math.abs(gas) > .3 && Math.abs(u) < .35 && (spin > 1.2 || W[2].soft + W[3].soft > .5 || Math.abs(road) > 900)) { stuckT += h; if (stuckT > 1.4 && !S.stuck) { S.stuck = true; say('stuck', 2, 1); } } else if (Math.abs(u) > .9) { stuckT = 0; S.stuck = false; }
    } else if (host) {                                               // the host moves the cab; feel its braking and cornering
      host.sum += resist; brakeSum = T.mass * host.acc; sideSum = T.mass * u * st.r; Lat[0] = sideSum * share[0]; Lat[1] = sideSum * share[1];
    }

    // body and axles, up and down
    const m2 = T.sprung; const g = G * (1 - deep.lift), soak = 1 - 3 * deep.lift * h; st.vY = st.vY * soak + (By / m2 - g) * h; st.vth += (Bth - brakeSum * T.cg - road * (T.cg - HUB)) / T.Ipitch * h;
    st.vph += (Bph + sideSum * (T.cg - T.rollC) * (T.sprung / T.mass)) / T.Iroll * h;
    for (let f = 0; f < 2; f++) { st.vA[f] = st.vA[f] * soak + (Ay[f] / T.unsprung[f] - g) * h; st.vt[f] += (At[f] + Lat[f] * T.rollC) / T.axleI[f] * h; }
    // metal to metal, and the straps at full droop: stop the axle exactly at the limit
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 4; i++) {
      const f = i >> 1, b = WX[i], z = WZ[i] - CGZ, w = W[i], x = st.yA[f] + b * st.ti[f] - HUB - (st.Y + b * st.ph - z * st.th), v = st.vA[f] + b * st.vt[f] - (st.vY + b * st.vph - z * st.vth);
      let want = null; if (x + v * h > T.metal) want = Math.max((T.metal - x) / h, -.8); else if (x + v * h < T.droop) want = Math.min((T.droop - x) / h, .8); if (want === null || want > T.metal && v < want) continue;
      const im = 1 / T.unsprung[f] + b * b / T.axleI[f] + 1 / m2 + b * b / T.Iroll + z * z / T.Ipitch, J = (want - v) / im;
      if (!pass && v > 0 && w.blow) w.blow.metal = Math.max(w.blow.metal, v - Math.max(want, 0));
      st.vA[f] += J / T.unsprung[f]; st.vt[f] += J * b / T.axleI[f]; st.vY -= J / m2; st.vph -= J * b / T.Iroll; st.vth += J * z / T.Ipitch;
    }
    st.Y += st.vY * h; st.th = clampCabSuspension(st.th + st.vth * h, -.6, .6); st.ph = clampCabSuspension(st.ph + st.vph * h, -.6, .6);
    for (let f = 0; f < 2; f++) { st.yA[f] += st.vA[f] * h; st.ti[f] = clampCabSuspension(st.ti[f] + st.vt[f] * h, -.5, .5); }
    // a wheel that stands deep in something hard (a kerb taken at speed, a street that has just come in) is set on top of it, not shot off it
    for (let i = 0; i < 4; i++) if (W[i].bury > 0) { const f = i >> 1, d = Math.min(W[i].bury, T.lift * h); st.yA[f] += d / 2; st.ti[f] = clampCabSuspension(st.ti[f] + SIDE[i] * d / (2 * TRACK), -.5, .5); const z = WZ[i] - CGZ, x = WX[i]; st.Y += d / 4; st.th -= z * d / (BASE * BASE); st.ph += x * d / (4 * TRACK * TRACK); if (W[i].bury > .12) { st.vA[f] = clampCabSuspension(st.vA[f], -.5, .8); st.vY = clampCabSuspension(st.vY, -1, .8); st.vt[f] *= .9; st.vth *= .97; st.vph *= .97; } else if (st.vA[f] < 0) st.vA[f] *= .9; }
  }

  // ------------------------------------------------------------ putting the cab down
  function settle(top = st.Y + T.climb) {      // top: which street, where several lie over each other, m over base
    S.inWater(null); hung = 0; pedal = 0; clutch = 1; readTyres(); left = 0; for (const w of W) Object.assign(w, { sink: 0, dig: 0, q: 0, pack: 0, blow: null, w: 0, slip: 0 });
    const sh = Math.sin(st.h), ch = Math.cos(st.h), y = [], dig = W.map((w, i) => { const x = WX[i], z = WZ[i] - CGZ, f = i >> 1, X = st.X + ch * x + sh * z, Z = st.Z - sh * x + ch * z; fresh = 0; pin = reach = top; const soft = grid.soft[cell(Math.round(X / grid.c), Math.round(Z / grid.c))]; w.sink = T.mudSink * soft ** 1.3; let a = height(X, Z) - 1.5, b = a + 3; for (let k = 0; k < 26; k++) { const m = (a + b) / 2; touch(i, X, Z, st.h, m, 0, 0, 0); if (w.load > rest[f]) a = m; else b = m; } pin = null; y[i] = a; return a; });
    for (let f = 0; f < 2; f++) { st.yA[f] = (dig[2 * f] + dig[2 * f + 1]) / 2; st.ti[f] = (dig[2 * f] - dig[2 * f + 1]) / (2 * TRACK); st.vA[f] = st.vt[f] = 0; }
    st.th = (st.yA[1] - st.yA[0]) / BASE; st.ph = (st.ti[0] + st.ti[1]) / 2; st.Y = st.yA[0] - HUB + (0 - CGZ) * st.th; st.vY = st.vth = st.vph = 0; st.vx = st.vz = st.r = 0; st.pull = 0;
    const dmg = T.damage, q = queue; parked = true; T.damage = 0; const { X, Z } = st;
    for (let k = 0; k < 480; k++) { fresh = 0; sub(0); const d = 1 - 14 * h; st.vY *= d; st.vth *= d; st.vph *= d; st.vx = st.vz = st.r = 0; st.X = X; st.Z = Z; }
    parked = false; T.damage = dmg; queue = q; for (const w of W) { w.blow = null; w.spin = 0; w.w = 0; w.q = 0; } st.steer = 0; S.speed = 0; S.stuck = false; stuckT = 0; S.gear = 1; kick = 0; longA = 0;
  }
  // where root's origin lies in the cab's own plan (root may be a group around the cab)
  const off = new V3(); { root.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(cab.root.matrixWorld).invert(); off.setFromMatrixPosition(root.matrixWorld).applyMatrix4(inv); }
  const toCG = (x, z, a) => { const dx = -off.x, dz = CGZ - off.z; st.X = x / unit + Math.cos(a) * dx + Math.sin(a) * dz; st.Z = z / unit - Math.sin(a) * dx + Math.cos(a) * dz; st.h = a; };
  function rebase(at) { const y = sample(st.X * unit, st.Z * unit, out, at === undefined ? (st.Y + base + T.climb) * unit : at).y / unit, b = Math.round(y); if (b !== base) { const d = base - b; base = b; forget(); st.Y += d; st.yA[0] += d; st.yA[1] += d; } }
  S.place = (X, Z, heading = 0, level) => { grid = grids[0]; from = null; fresh = 0; toCG(X, Z, heading); rebase(level === undefined ? 1e9 : level + T.climb * unit); settle(level === undefined ? 1e9 : level / unit - base + T.climb); host = null; aside = false; pose(); return S; };

  // ------------------------------------------------------------ showing it
  const q1 = new Quat(), q2 = new Quat(), qr = new Quat(), qri = new Quat(), qa = new Quat(), v1 = new V3(), v2 = new V3(), e1 = new THREE.Euler(), YAX = new V3(0, 1, 0), ZAX = new V3(0, 0, 1), XAX = new V3(1, 0, 0), pq = new Quat(), pm = new THREE.Matrix4();
  const ends = [{ axle: 'axle_front', spring: 'spring_front', hang: ['steer_FL', 'steer_FR'], ball: -.80, arch: .129, top: .009 }, { axle: 'axle_rear', spring: 'spring_rear', hang: ['wheel_RL', 'wheel_RR', 'backing_RL', 'backing_RR'], ball: 1.5, arch: .177, top: .118 }];
  for (const e of ends) { e.at = new V3(0, HUB, e.axle === 'axle_front' ? 0 : -BASE); e.pos = e.at.clone(); e.q = new Quat(); e.mid = 0; e.lean = 0; }
  const put = (p, pos) => { p.node.position.copy(pos).add(p.shift); if (p.ride) p.node.position.add(p.ride); };
  function pose() {                 // runs straight after CabDamage.update(), which has just rewritten the rig and the wheel turns
    const rolling = !!cab.roll, dt = left, yaw = st.h + st.r * dt;
    if (!rolling) {
      const X = st.X + st.vx * dt, Z = st.Z + st.vz * dt, Y = st.Y + st.vY * dt + base;
      if (S.moveRoot) {
        root.rotation.set(0, yaw, 0); v1.set(X * unit, Y * unit, Z * unit); const c = Math.cos(yaw), s = Math.sin(yaw), dx = off.x, dz = off.z - CGZ;
        v1.x += (c * dx + s * dz) * unit - S.origin.x; v1.z += (-s * dx + c * dz) * unit - S.origin.z; v1.y -= S.origin.y; if (root.parent) root.parent.worldToLocal(v1); root.position.copy(v1);
      }
      cab.root.updateWorldMatrix(true, false);
      qr.setFromAxisAngle(YAX, yaw); q1.setFromEuler(e1.set(st.th + st.vth * dt, 0, st.ph + st.vph * dt)); qr.multiply(q1); qri.copy(qr);
      const j = cab.jolt; if (j) qr.multiply(q2.setFromEuler(e1.set(j.r.x, 0, j.r.z)));      // CabDamage's own shake from crashes stays; its sag for flats does not, the tyres here already stand on them
      v2.set(0, T.rollC, CGZ).applyQuaternion(qr); v1.set(X, Y + T.rollC, Z).sub(v2); const rx = v1.x, ry = v1.y, rz = v1.z; if (j) v1.add(v2.copy(j.p).applyQuaternion(qri));
      v1.multiplyScalar(unit).sub(S.origin); pm.copy(cab.root.matrixWorld).invert(); cab.rig.position.copy(v1.applyMatrix4(pm)); cab.root.getWorldQuaternion(pq); cab.rig.quaternion.copy(pq.invert().multiply(qr));
      // axles in the body's frame (without the crash shake, which moves cab and wheels alike)
      v2.set(0, T.rollC, CGZ).applyQuaternion(qri); const gx = X - v2.x, gy = Y + T.rollC - v2.y, gz = Z - v2.z; qri.invert();
      for (let f = 0; f < 2; f++) {
        const e = ends[f], z = WZ[f * 2] - CGZ; q1.setFromAxisAngle(YAX, yaw); q2.setFromAxisAngle(ZAX, st.ti[f] + st.vt[f] * dt); e.q.copy(qri).multiply(q1).multiply(q2);
        e.pos.set(X + Math.sin(yaw) * z - gx, st.yA[f] + st.vA[f] * dt + base - gy, Z + Math.cos(yaw) * z - gz).applyQuaternion(qri);
        e.pos.x = clampCabSuspension(e.pos.x, -.025, .025); e.pos.z = clampCabSuspension(e.pos.z, e.at.z - .02, e.at.z + .02);     // springs and radius rods hold the axle square under the body
        e.lean = st.ti[f] - st.ph; e.pos.y = Math.min(e.pos.y, HUB + T.metal - TRACK * Math.abs(e.lean)); e.mid = e.pos.y - HUB;
      }
    } else for (const e of ends) { e.pos.lerp(v1.copy(e.at).setY(HUB - .07), .06); e.mid = e.pos.y - HUB; e.lean *= .94; e.q.slerp(q1.identity(), .06); }
    for (let f = 0; f < 2; f++) {
      const e = ends[f];
      for (const n of e.hang) {
        const p = part(n); if (!p || p.state === 'off' || p.node.parent !== p.home.parent) continue; const s = Math.sign(p.home.pos.x), k = bend[2 * f + (s > 0 ? 0 : 1)];
        put(p, v1.copy(p.home.pos).sub(e.at).applyQuaternion(e.q).add(e.pos)); if (p.kind !== 'steer' && p.kind !== 'wheel') p.node.quaternion.copy(p.home.quat);
        if (k) p.node.quaternion.premultiply(q1.setFromAxisAngle(ZAX, s * k)); p.node.quaternion.premultiply(e.q);
      }
      const ax = part(e.axle); if (ax) { put(ax, v1.copy(ax.home.pos).sub(e.at).applyQuaternion(e.q).add(e.pos)); ax.node.quaternion.copy(e.q).multiply(q1.setFromAxisAngle(XAX, Math.asin(clampCabSuspension(e.mid / e.ball, -.3, .3)))).multiply(ax.home.quat); }
      const sp = part(e.spring); if (sp) { const k = clampCabSuspension(1 - e.mid / e.arch, .3, 1.8); put(sp, v1.copy(sp.home.pos).setY(sp.home.pos.y + e.top * (1 - k))); sp.node.scale.set(sp.home.scale.x, sp.home.scale.y * k, sp.home.scale.z); sp.node.quaternion.setFromAxisAngle(ZAX, e.lean).multiply(sp.home.quat); }
    }
    cab.rig.updateMatrixWorld(true);
  }
  // the fender leaves less room the more the front wheels are turned, least at the inner one: the wheel you see stops short of it
  const shown = a => { const t = W[a > 0 ? 0 : 1].travel, m = t < .005 ? .44 : t < .017 ? .44 - (t - .005) * 7.5 : t < .066 ? .35 - (t - .017) * 3.3 : .188 - (t - .066) * 8; const o = W[a > 0 ? 1 : 0].travel, l = Math.min(Math.max(.06, m), o < .046 ? .44 : .44 - (o - .046) * 4.5); return clampCabSuspension(a, -l, l); };

  // ------------------------------------------------------------ hooks on this one CabDamage object
  const own = { update: cab.update, repair: cab.repair, groundY: cab.groundY, had: { update: Object.hasOwn(cab, 'update'), repair: Object.hasOwn(cab, 'repair') } }; let outside = false, inside = false;
  cab.update = dt => {
    if (!inside) outside = true; dt = Math.min(dt, .1);
    if (S.enabled && !cab.roll) for (let i = 0; i < 4; i++) { const p = part('wheel_' + NAMES[i]); if (p) p.spinA = W[i].spin + W[i].w * left - cab.spinV / .378 * dt; }
    own.update.call(cab, dt); if (S.enabled) pose();
  };
  cab.repair = () => { own.repair.call(cab); mend(); };
  function mend() { H.leaf.fill(1); H.shock.fill(1); H.axle.fill(1); bend.fill(0); rs = seed >>> 0; aside = false; host = null; queue = []; const v = [st.vx, st.vz, st.r, st.steer]; settle(); pose(); [st.vx, st.vz, st.r, st.steer] = v; for (let i = 0; i < 4; i++) { W[i].w = (v[0] * Math.sin(st.h) + v[1] * Math.cos(st.h)) / (.365 * RS); } }
  if (ground && typeof cab.groundY !== 'function') { // glass and fallen parts lie on the true road, in holes too
    const seen = new Map(); cab.groundY = (x, z) => { x += S.origin.x; z += S.origin.z; const c = .08 * unit, i = Math.round(x / c), j = Math.round(z / c), k = i * 67108864 + j; let y = seen.get(k); if (y === undefined) { if (seen.size > 6000) seen.clear(); y = sample(i * c, j * c, {}).y; seen.set(k, y); } return y - S.origin.y; };
  }

  // ------------------------------------------------------------ running
  function before(dt) {
    fresh = 0; S.samples = 0; const v = Math.abs(S.speed), i = CELLS.indexOf(grid.c), want = v > 20 ? 2 : v > 12 ? 1 : 0; if (want > i || want < i && v < [0, 11, 18.5][i]) { from = grid; grid = grids[want]; }
    if (Math.abs(st.Y) > 40) rebase(); readTyres();
  }
  function after(dt) {
    readTyres(); for (const w of W) w.y = (w.low + base) * unit; if (cab.drive) cab.drive({ speed: S.speed, steer: shown(st.steer + st.pull) });
    if (kick > .1) { const j = cab.jolt; if (j) j.v.y += kick * .12 * (rnd() < .5 ? -1 : 1); } kick = 0;      // rattles doors and hanging parts
    if (!outside) { inside = true; cab.update(dt); inside = false; } outside = false; flush();
  }
  const waiting = dt => { aside = true; st.vx = st.vz = st.r = 0; S.speed = 0; if (host) host = null; for (const w of W) { w.load = 0; w.contact = false; w.blow = null; } after(dt); };

  S.step = dt => {
    dt = clampCabSuspension(dt || 0, 0, .1); if (cab.roll) { waiting(dt); return S; } if (aside) { aside = false; settle(); } host = null;
    before(dt); left += dt; let n = Math.floor(left / h + 1e-6); left = Math.max(0, left - n * h); while (n-- > 0) sub(0); after(dt); return S;
  };
  const ret = { speedFactor: 1, dv: 0, pull: 0, grip: 1, stuck: false, y: 0, pitch: 0, roll: 0 };
  S.follow = ({ x, z, heading, speed = 0, steer = 0 }, dt) => {
    dt = clampCabSuspension(dt || 0, 0, .1); speed /= unit; if (cab.roll) { waiting(dt); return Object.assign(ret, { speedFactor: 0, dv: 0, pull: 0 }); }
    const px = st.X, pz = st.Z, ph = st.h; toCG(x, z, heading); let dh = Math.atan2(Math.sin(heading - ph), Math.cos(heading - ph)); const far = Math.hypot(st.X - px, st.Z - pz);
    if (!host || aside || far > 2.5 + Math.abs(speed) * dt * 3) { aside = false; grid = grids[0]; from = null; fresh = 0; rebase(1e9); settle(1e9); host = { v: speed, acc: 0, sum: 0, bank: 0 }; }
    else if (dt > 0) {
      S.speed = speed; before(dt); left += dt; const n = Math.floor(left / h + 1e-6); left -= n * h; if (left < 0) left = 0;
      const X = st.X, Z = st.Z; host.acc += (clampCabSuspension((speed - host.v) / dt, -9, 9) - host.acc) * Math.min(1, dt * 14); host.v = speed; host.sum = 0;
      st.steer = steer; st.r = clampCabSuspension(dh / dt, -3, 3);
      for (let k = 1; k <= n; k++) { const a = k / n; st.X = px + (X - px) * a; st.Z = pz + (Z - pz) * a; st.h = ph + dh * a; st.vx = Math.sin(st.h) * speed; st.vz = Math.cos(st.h) * speed; sub(1); }
      st.X = X; st.Z = Z; st.h = heading;
      // what the road took from the speed; the slope of the street is left to the host
      const grade = (st.yA[0] - st.yA[1]) / BASE; host.grade = (host.grade ?? grade) + (grade - (host.grade ?? grade)) * Math.min(1, dt * 4);
      const g = T.mass * G * host.grade, dv = n ? (host.sum / n + g + T.roll * T.mass * G * sat(speed / .06)) / T.mass * n * h : 0;
      // a wheel rolling down into a hole gains a little that it pays back on the far side: keep that aside
      const way = speed < 0 ? -1 : 1; host.bank = Math.min(host.bank + dv * way, .5); let take = 0; if (host.bank < 0) { take = host.bank * way; host.bank = 0; }
      ret.dv = take * unit; ret.speedFactor = Math.abs(speed) > .05 ? clampCabSuspension((speed + take) / speed, 0, 1) : 1;
    }
    let gr = 0, mud = 0; for (let i = 0; i < 4; i++) { gr += Math.min(W[i].grip, 1 - .55 * W[i].soft) / 4; } for (const i of [2, 3]) mud += W[i].soft / 2;
    S.stuck = Math.abs(speed) < .3 && mud > .75; if (S.stuck && !ret.stuck) say('stuck', 2, 1);
    const v = [st.vx, st.vz, st.r]; st.vx = st.vz = 0; st.r = 0; const l = left; left = 0; after(dt); left = l; [st.vx, st.vz, st.r] = v;
    return Object.assign(ret, { pull: st.pull + bend[0] * .4 - bend[1] * .4, grip: gr, stuck: S.stuck, y: (st.Y + base) * unit, pitch: st.th, roll: st.ph });
  };
  S.repair = () => cab.repair();
  S.rolling = .365 * RS; S.push = v => { st.vx = Math.sin(st.h) * v; st.vz = Math.cos(st.h) * v; for (const w of W) w.w = v / S.rolling; S.speed = v; };      // set going at once, m/s
  S.refresh = forget;                // call after the road under the cab has been changed by hand
  S.dispose = () => { for (const k of ['update', 'repair']) if (own.had[k]) cab[k] = own[k]; else delete cab[k]; cab.groundY = own.groundY; };
  readTyres(); S.place(root.getWorldPosition(new V3()).x + S.origin.x, root.getWorldPosition(new V3()).z, new THREE.Euler().setFromQuaternion(root.getWorldQuaternion(new Quat()), 'YXZ').y);
  return S;
}

/* ============ Riding along ================================================================================================== */
// The cab on its real springs, tyres and engine: cab-suspension.js (from road-damage/src, unchanged) on the merged cab of this page.
// CabDamage keeps every one of 268 parts apart; here only wheels, axles and springs are apart, so this small stand-in answers for it. Nothing breaks on this page.
const URide = 3.28084, MOVING = /^(wheel_|steer_|axle_|spring_)/;
/** call before the cab's parts are merged; keep = which nodes stay apart */
function splitCab(THREE, scene) {
  const by = {}; scene.traverse(o => { by[o.name] ||= o; });
  for (const n of ['axle_front', 'axle_rear', 'spring_front', 'spring_rear']) { const m = by[n]; if (!m) continue; const g = new THREE.Group(); g.position.copy(m.position); g.quaternion.copy(m.quaternion); g.scale.copy(m.scale); m.parent.add(g); g.add(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.name = n + '_metal'; g.name = n; }
  scene.updateMatrixWorld(true); for (const n of ['backing_RL', 'backing_RR']) if (by[n] && by.axle_rear) scene.getObjectByName('axle_rear').attach(by[n]);
  return o => MOVING.test(o.name) && !/_metal$/.test(o.name) || o.name === 'steering_wheel' || o.name === 'door_L';
}
/** ground(x, y, out) fills out.y (feet), water (metres), soft, grip, rough; x east, y north in feet. onEvent: thud, bottom, splash, stuck (cab-suspension.js) */
function createRide(THREE, { root, model, ground, tracks, onEvent }) {
  const rig = new THREE.Group(); for (const c of [...model.children]) rig.add(c); model.add(rig); const parts = {}, V = () => new THREE.Vector3(), q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  rig.traverse(o => { if (MOVING.test(o.name) && !/_metal$/.test(o.name)) parts[o.name] = { name: o.name, node: o, kind: o.name.split('_')[0], state: 'ok', hp: 1, hp0: 1, spinA: 0, flat: false, shift: V(), ride: V(), mid: o.position.clone(), home: { parent: o.parent, pos: o.position.clone(), quat: o.quaternion.clone(), scale: o.scale.clone() } }; });
  for (const w of ['FL', 'FR', 'RL', 'RR']) parts['tyre_' + w] = { name: 'tyre_' + w, kind: 'tyre', state: 'ok', hp: 1, hp0: 1, flat: false };
  const hand = rig.getObjectByName('steering_wheel'), hand0 = hand?.quaternion.clone(); let steer = 0;
  const cab = { root: model, rig, parts, spinV: 0, repair() {}, hurtPart() {}, drive(d) { steer = d.steer; },
    update() { for (const k in parts) { const p = parts[k]; if (p.kind === 'wheel') p.node.quaternion.copy(p.home.quat).multiply(q.setFromAxisAngle(X, p.spinA)); else if (p.kind === 'steer') p.node.quaternion.copy(p.home.quat).multiply(q.setFromAxisAngle(Y, steer)); } if (hand) hand.quaternion.copy(hand0).multiply(q.setFromAxisAngle(Z, -steer * 5)); } };
  const S = createSuspension({ THREE, cab, root, unit: URide, ground: false, tune: { damage: 0 }, tracks, onEvent, sample: (x, z, out, lim) => ground(x, -z, out, lim) });
  const eye = V(), up = V(), turn = new THREE.Quaternion();
  return { S, cab,
    follow(car, dt) { return S.follow({ x: car.x, z: -car.y, heading: car.heading + Math.PI / 2, speed: car.v, steer: car.steer }, dt); },
    /** after the page's zero has moved */
    zero(o) { const p = S.origin, x = o.x, z = -o.y; if (p.x === x && p.z === z) return; root.position.x += p.x - x; root.position.z += p.z - z; p.x = x; p.z = z; root.updateMatrixWorld(true); },
    /** a point of the body in scene feet, and the body's own up */
    at(x, y, z) { rig.updateWorldMatrix(true, false); return eye.set(x, y, z).applyMatrix4(rig.matrixWorld); }, up() { return up.set(0, 1, 0).applyQuaternion(rig.getWorldQuaternion(turn)); } };
}

/* ============ Dust and spray ================================================================================================ */
// Mud, muddy water and road dust thrown by the wheels. One draw call, drawn only while something is in the air; the graphics card works out each path from where, when and how fast a piece left.
//   const P = createSpray(THREE, scene, { many });   P.wheels(S.wheels, car, dt, land.roads)  every frame;   P.slam(wheel, car, force)  when a wheel drops into standing water
// Map feet, x east, y north, z up. Lit by the lights of the scene.
const CLOD = 0, DROP = .3, SHEET = 1, DUST = 2, USpray = 3.28084, R = Math.random, clampSpray = (v, a, b) => v < a ? a : v > b ? b : v;
const PATH = /* glsl */`
uniform float uT; attribute vec4 from, going, piece; varying vec2 vU; varying vec4 vK;
vec3 way(float t, float k){ float e = (1. - exp(-k * t)) / k, fall = piece.z > 1.5 ? 0. : 32.2; return from.xyz + vec3(going.xy * e, going.z * e - fall * (t - e) / k); }`;
const PLACE = /* glsl */`
float t = uT - from.w, k = piece.z > 1.5 ? 1.6 : piece.z > .5 ? 1.3 : .35, f = t / piece.y; bool gone = t < 0. || f > 1. || piece.x <= 0.; vec3 at = way(max(t, 0.), k), v = (way(max(t, 0.) + .012, k) - at) / .012; gone = gone || piece.z < 1.5 && at.z < piece.w - .1 && v.z < 0.;
vec3 transformed = vec3(at.x, at.z, -at.y);`;
const SPREAD = /* glsl */`
vec4 mvPosition = viewMatrix * vec4(transformed, 1.); { vec2 w = (viewMatrix * vec4(v.x, v.z, -v.y, 0.)).xy; float sp = length(w), size = piece.x * (piece.z > 1.5 ? .5 + 2.6 * sqrt(f) : piece.z > .5 ? .5 + 1.5 * sqrt(f) : 1.), len = piece.z > 1.5 ? 1. : 1. + min(sp * (piece.z > .5 ? .045 : .02), piece.z > .5 ? 1.1 : .8); vec2 d = sp > .5 ? w / sp : vec2(0., 1.); mvPosition.xy += (d * position.y * len + vec2(d.y, -d.x) * position.x) * size; }
gl_Position = gone ? vec4(2., 2., 2., 1.) : projectionMatrix * mvPosition; vU = position.xy; vK = vec4(clamp(f, 0., 1.), piece.z, going.w, 0.);`;
const SHAPE = /* glsl */`
float r = length(vU), seed = vK.z * 43.; vec2 q = vU * (vK.y > 1.5 ? vec2(1.3) : vK.y > .5 ? vec2(3.4, 1.5) : vec2(2.1)) + seed; float n = puff(q) * .6 + puff(q * 2.3 + 7.) * .4;
if (vK.y < .5) { if (r > .62 + .5 * n) discard; diffuseColor.rgb = vK.y > .1 ? mix(vec3(.105, .083, .060), vec3(.215, .185, .150), n) : mix(vec3(.034, .025, .017), vec3(.070, .053, .036), n); }
else if (vK.y < 1.5) { float cut = .36 + .34 * vK.x, a = smoothstep(cut, cut + .12, n + .34 * (1. - r)) * (1. - smoothstep(.72, 1., r)) * (1. - smoothstep(.6, 1., vK.x)); if (a < .03) discard; diffuseColor = vec4(mix(vec3(.120, .096, .070), vec3(.270, .238, .198), smoothstep(.35, .8, n)), a * .82); }
else { float a = (1. - r * r) * (1. - r) * (.35 + n) * smoothstep(0., .12, vK.x) * (1. - vK.x) * .30; if (a < .004) discard; diffuseColor = vec4(.300, .245, .175, a); }`;
function createSpray(THREE, scene, { many = 900 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), put = name => { const a = new THREE.InstancedBufferAttribute(new Float32Array(many * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = many; const A = put('from'), B = put('going'), C = put('piece');
  const uT = { value: 0 }, m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  m.onBeforeCompile = s => { s.uniforms.uT = uT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PATH).replace('#include <begin_vertex>', PLACE).replace('#include <project_vertex>', SPREAD);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vU; varying vec4 vK; float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float puff(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }`)
      .replace('#include <map_fragment>', SHAPE).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vec3(vU * .8, 1.05 - .6 * r * r)), nonPerturbedNormal = normal;'); };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; mesh.name = 'mud and dust'; scene.add(mesh); let i = 0, T = 0, until = 0, dirty = false;
  const few = Math.min(1, many / 900), damp = [0, 0, 0, 0], owe = [0, 0, 0, 0], clods = [0, 0, 0, 0], haze = [0, 0], dry = [0, 0], o = {}; let ask = 0;
  const fling = (kind, x, y, z, vx, vy, vz, size, life) => { A.setXYZW(i, x, y, z, T); B.setXYZW(i, vx, vy, vz, R()); C.setXYZW(i, size, life, kind, z); i = (i + 1) % many; until = Math.max(until, T + life); dirty = true; };
  /** a sheet of muddy water off one side of a tyre, or the drops round it */
  function sheet(w, fx, fy, v, hard) { const out = (R() < .68 ? 1 : -1) * w.side, rx = -fy * out, ry = fx * out, hit = Math.abs(v), s = hit * (.18 + .42 * R()) * hard, on = v * (.45 + .4 * R()), up = 1.6 + hit * (.14 + .40 * R() * R()) * hard, drop = R() < .5; fling(drop ? DROP : SHEET, w.X + rx * .25 + fx * (R() - .3), -w.Z + ry * .25 + fy * (R() - .3), w.y + .12, fx * on + rx * s, fy * on + ry * s, up * (drop ? 1.25 : 1), drop ? .02 + .055 * R() * R() : .22 + .016 * hit + .34 * R(), drop ? 1.6 : .55 + .4 * R()); }
  return { mesh, get flying() { return T < until; },
    slam(w, car, force) { const fx = Math.cos(car.heading), fy = Math.sin(car.heading), hard = .6 + force * .6; for (let n = Math.min(34, 6 + force * 42) * few | 0; n > 0; n--) sheet(w, fx, fy, Math.abs(car.v) < 5 ? 5 * Math.sign(car.v || 1) : car.v, hard); },
    wheels(W, car, dt, D) { T += dt; if (T > 4000 && T > until) { T = until = 0; C.array.fill(0); dirty = true; } const fx = Math.cos(car.heading), fy = Math.sin(car.heading), v = car.v, a = Math.abs(v);
      W.forEach((w, k) => { if (!w.contact) return; const slip = w.slip * USpray;
        // left in wheels[k].side by the springs: 1 = left wheel, -1 = right wheel. Its outer side throws most
        if (w.water > .01 && a > 3) { damp[k] = 3; owe[k] += Math.min(1.4, w.water / .045) * a * 6 * few * dt; for (; owe[k] >= 1; owe[k]--) sheet(w, fx, fy, v, 1); } else { owe[k] = 0; damp[k] -= dt; }
        if (w.soft > .16 && (k > 1 || a > 12) && (Math.abs(slip) > 2 || a > 9)) { clods[k] += w.soft * (Math.min(60, Math.abs(slip) * 5) + Math.max(0, a - 9) * .9) * dt; for (; clods[k] >= 1; clods[k]--) { const surf = (Math.abs(slip) + a * .45) * (.35 + .6 * R()), lift = .25 + .85 * R(), dir = Math.sign(slip || v) || 1, wide = (R() - .5) * surf * .4; fling(CLOD, w.X - fx * .5 * dir, -w.Z - fy * .5 * dir, w.y + .15 + .5 * R(), fx * (v - dir * surf * Math.cos(lift)) - fy * wide, fy * (v - dir * surf * Math.cos(lift)) + fx * wide, surf * Math.sin(lift) + 1.5, .035 + .10 * R() * R(), 2.2); } } else clods[k] = 0; });
      // dust off dry dirt, from the back wheels
      if ((ask -= dt) < 0) { ask = .12; for (const k of [2, 3]) { const w = W[k], x = w.X, y = -w.Z; dry[k - 2] = D && w.contact && D.any(x, y) && D.at(x, y, o).edge > .5 ? clampSpray((.42 - o.wet) * 4, 0, 1) * o.wear : 0; } }
      for (const k of [2, 3]) { const w = W[k]; if (a < 9 || !dry[k - 2] || !w.contact || damp[k] > 0 || damp[k - 2] > 0) continue; haze[k - 2] += dry[k - 2] * Math.min(16, (a - 9) * .55 + 2) * dt; for (; haze[k - 2] >= 1; haze[k - 2]--) fling(DUST, w.X - fx * R() * 2, -w.Z - fy * R() * 2, w.y + .5, fx * v * .22 + (R() - .5) * 4, fy * v * .22 + (R() - .5) * 4, 1.2 + 2.2 * R(), 1.1 + .8 * R(), 1.5 + 1.3 * R()); }
      uT.value = T; mesh.visible = T < until; if (dirty) { A.needsUpdate = B.needsUpdate = C.needsUpdate = true; dirty = false; } } };
}

/* ============ Vehicles from the street ====================================================================================== */
// A car, truck or bus out of the traffic (js/traffic.js) on the same springs, tyres and engine, with its own wheels, wheelbase, height, pull and top speed.
// Everything is worked out for the cab's weight: what one feels is power, brakes and springs for each pound, and that is given here.
//   top: miles an hour on the flat; pull: ft/s2 from a standstill; lock: how far the front wheels turn; cg: height of the weight, m; stiff: springs; stop: brakes. From car tests and catalogues of the 1920s where there are any, else estimated.
const FEEL = { car: { top: 60, pull: 13, lock: .5, cg: .66, stiff: 1, stop: 1 }, truck: { top: 32, pull: 6, lock: .56, cg: .95, stiff: 1.7, stop: .8 }, bus: { top: 34, pull: 5.5, lock: .6, cg: 1.15, stiff: 2.2, stop: .85 },
  t_coupe: { top: 43, pull: 9 }, t_touring: { top: 43, pull: 9.5 }, chevrolet: { top: 52, pull: 11.5 }, studebaker: { top: 67, pull: 13 }, packard: { top: 74, pull: 12.5, cg: .7 }, duesenberg: { top: 108, pull: 19, cg: .6, stiff: 1.3, stop: 1.3 }, racer: { top: 115, pull: 23, cg: .48, stiff: 1.8, stop: 1.3 },
  yellow25: { top: 50, pull: 10, cg: .72 }, stude_cab: { top: 58, pull: 12 }, checker22: { top: 48, pull: 9.5, cg: .74 }, checker23: { top: 48, pull: 9.5, cg: .74 }, a_pickup: { top: 58, pull: 12.5 }, a_van: { top: 55, pull: 11.5, cg: .74 },
  aa_lorry: { top: 42, pull: 8, cg: .82 }, mack_van: { top: 28, pull: 5.2, cg: 1.15, stiff: 2.1 }, mack_coal: { top: 24, pull: 4.6, cg: 1.05, stiff: 2 } };
const U = 3.28084;
function borrow(THREE, o, info, at0, { ground, tracks, onEvent }) {      // at0: { x, y, heading } of its middle
  const F = { ...FEEL[info.kind === 'truck' || info.kind === 'bus' ? info.kind : 'car'], ...FEEL[o.name] }, [lo, hi] = info.box, front = info.pivots.filter(p => p[3] > .5 && p[2] > -.5), track = Math.abs(front[0][0]), wheel = front[0][1], base = -Math.min(...info.pivots.slice(0, 6).map(p => p[2])), heavy = info.kind !== 'car';
  const top = F.top * .44704, final = 2700 / 9.549 * wheel / top, power = F.pull / U * TUNE.mass / (173 * TUNE.gears[0] * final * .88 / wheel), long = (base / CAB.BASE) ** 2, wide = track / CAB.TRACK;
  const tune = { damage: 0, final, reverse: final, power, pace: top / 27.3, drag: Math.max(.15, (power * final / wheel * 95 - 215) / top ** 2), lock: F.lock, steerRate: heavy ? .8 : .95, cg: F.cg, rollC: .46 * Math.max(1, F.cg / .9), brakeT: TUNE.brakeT.map(v => v * F.stop * wheel / CAB.R0), handT: TUNE.handT * wheel / CAB.R0,
    spring: TUNE.spring.map(v => v * F.stiff), bump: TUNE.bump.map(v => v * Math.sqrt(F.stiff)), rebound: TUNE.rebound.map(v => v * Math.sqrt(F.stiff)), arm: TUNE.arm.map(v => v * wide), axleI: TUNE.axleI.map(v => v * wide * wide), Ipitch: TUNE.Ipitch * long, Iyaw: TUNE.Iyaw * long, Iroll: TUNE.Iroll * wide * wide * Math.max(1, F.cg / .66) };
  // the body's zero is the front axle on the ground; the root is the middle of the vehicle
  const root = new THREE.Group(), body = new THREE.Group(), rig = new THREE.Group(), mid = (hi[2] + lo[2]) / 2, parts = {}, away = { parent: 1 }; body.scale.setScalar(U); body.position.z = -mid * U; body.add(rig); root.add(body); root.position.set(at0.x, 0, -at0.y); root.rotation.y = at0.heading + Math.PI / 2;
  for (const w of NAMES) { parts['wheel_' + w] = { kind: 'wheel', state: 'ok', hp: 1, hp0: 1, node: { parent: null }, home: away, spinA: 0 }; parts['tyre_' + w] = { kind: 'tyre', state: 'ok', hp: 1, hp0: 1, flat: false }; }
  const S = createSuspension({ THREE, cab: { root: body, rig, parts, spinV: 0, update() {}, repair() {}, hurtPart() {} }, root, unit: U, ground: false, tracks, onEvent, tune, sample: (x, z, out, lim) => ground(x, -z, out, lim),
    size: { R0: wheel + .0055, HUB: wheel, TRACK: track, BASE: base, CGZ: -base * (heavy ? .58 : .53), length: (hi[2] - lo[2]) * U, width: (hi[0] - lo[0]) * U } });
  const at = new THREE.Vector3();
  return { S, root, item: o, half: Math.max(-lo[0], hi[0]) * U, length: (hi[2] - lo[2]) * U, height: hi[1] * U,
    /** the traffic draws it where the springs have put it */ show() { rig.updateWorldMatrix(true, false); at.setFromMatrixPosition(rig.matrixWorld); const v = o.v, p = S.origin; v.x = at.x + p.x; v.y = -(at.z + p.z); v.z = at.y + p.y; v.yaw = Math.PI - root.rotation.y; v.pitch = S.state.th; v.roll = S.state.ph; v.steer = S.state.steer; v.spin = (S.wheels[2].spin + S.wheels[3].spin) / 2; o.u = S.speed * U; } };
}

/* ============ Driving ======================================================================================================= */
/** Pavement for a tyre. Where two sheets of paving meet a little out of level (under 3.5 inches) a wheel meets a gentle rise, not a step; curbs, stairs and holes stay as they are.
 *  laid(x, y) = height of what is drawn there, z() = about how high the wheels are. Points 1.5 ft apart, each the mean of its neighbours that belong to the same sheet */
function evenPaving(laid, z) {
  const C = 1.5, N = 128, tag = new Float64Array(N * N).fill(NaN), when = new Float64Array(N * N), raw = new Float32Array(N * N), even = new Float32Array(N * N).fill(NaN), STEP = .3, near = (a, b) => Math.abs(a - b) < STEP;
  const at = (i, j) => { const k = (j & 127) * N + (i & 127), g = i * 1048576 + j, now = performance.now(); if (tag[k] !== g || now - when[k] > 4000 || Math.abs(raw[k] - z()) > 9) { tag[k] = g; when[k] = now; raw[k] = laid(i * C, j * C); even[k] = NaN; } return k; };
  const mean = (i, j) => { const k = at(i, j); if (even[k] === even[k]) return even[k]; const v = raw[k]; if (v < -1e8) return even[k] = v; let s = 0, n = 0; for (let a = -3; a < 4; a++) for (let b = -3; b < 4; b++) { if (a * a + b * b > 10) continue; const u = raw[at(i + a, j + b)], m = raw[at(i - a, j - b)]; if (near(u, v) && near(m, v)) { s += u; n++; } } return even[k] = s / n; };      // in pairs, one on either side: a slope stays the slope it is
  return (x, y) => { const u = x / C, v = y / C, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = mean(i, j), q = mean(i + 1, j), r = mean(i, j + 1), s = mean(i + 1, j + 1); return p > -1e8 && near(p, q) && near(p, r) && near(p, s) && near(q, r) ? (p * (1 - a) + q * a) * (1 - b) + (r * (1 - a) + s * a) * b : laid(x, y); };
}

// The yellow cab on this land, on its own springs, tyres and engine: cab-suspension.js drives it, as on the rough roads page.
// The wheels stand on the ground that is drawn: ruts, holes, mud and standing water of land.roads, boards and bridges on top of them, bare soil elsewhere (tall grass closes round the body).
//   const cab = mountCab({ THREE, scene, land, trails: { top(x, y) }, water, cover, phone, traffic, walls });
//       wrecks: things a car can bring down (the beer sign in train-yards.js): ram(car, dt) says what the blow costs the car, wall(x, y, z, r) what still stands in its way
//   await cab.fetch(); cab.enter(me)      the yellow cab, set down in the nearest street;   cab.back(me) gets into it where it stands
//   cab.take(c, me)                       a vehicle of the traffic: c = traffic.near(x, y, z)
//   cab.step(dt, keys, stick, me); cab.leave(me); cab.roll(dt) every frame: what was left moving rolls to a stop
// Map feet, x east, y north, z up; car.heading in radians, 0 = east, growing to the north.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), deg = 180 / Math.PI;
/** One mesh for each material in each moving part of the cab: a few dozen draws instead of 268. */
function mergeParts(THREE, root, keep) {
  root.traverse(o => { const g = o.geometry; if (g) for (const k in g.attributes) if (g.attributes[k].isInterleavedBufferAttribute) g.setAttribute(k, deinterleaveAttribute(g.attributes[k])); }); root.updateMatrixWorld(true); const by = new Map(), home = o => { while (o !== root && !keep(o)) o = o.parent; return o; };
  root.traverse(o => { if (!o.isMesh || Array.isArray(o.material)) return; const h = home(o), g = o.geometry, k = h.uuid + o.material.uuid + Object.keys(g.attributes).sort() + !!g.index; if (!by.has(k)) by.set(k, { h, m: o.material, L: [] }); by.get(k).L.push(o); });
  for (const { h, m, L } of by.values()) { if (L.length < 2) continue; const inv = h.matrixWorld.clone().invert(), G = mergeGeometries(L.map(o => o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)))); if (!G) continue; const q = new THREE.Mesh(G, m); L.forEach(o => { if (o.children.length) { const e = new THREE.Object3D(); e.name = o.name; e.position.copy(o.position); e.quaternion.copy(o.quaternion); e.scale.copy(o.scale); while (o.children.length) e.add(o.children[0]); o.parent.add(e); } o.removeFromParent(); }); h.add(q); }
}
/* ============ To the side and straight again: the wheel work of a swerve ===================================================== */
/** how many feet of road a move to the side takes: quick, but inside what the tyres hold and the wheel can turn */
const reachOf = (side, v) => Math.max(v * (.95 + .055 * Math.abs(side)) * (1 + Math.max(0, v - 45) / 110), 20 + 2.2 * Math.abs(side));
/** the front wheels' turn, -1 left to 1 right, that takes a car from m.from to m.from + m.side feet beside a line over m.far feet, beginning at m.x0, and leaves it straight; null when it is done.
 *  on, off: feet along and to the right of the line; angle: nose to the right of it; spin: rad/s to the left; given: a direction to hold instead */
function swing(m, on, off, angle, spin, v, lock, length, given) {
  const a = on - m.x0, s = a + v * .16, k = clamp(s / m.far, 0, 1), q = clamp(a / m.far, 0, 1); let bend = s > 0 && s < m.far ? m.side * 6 * (1 - 2 * k) / m.far ** 2 : 0, want = given;
  if (want === undefined) { if (a > m.far && (Math.abs(angle) < .035 && Math.abs(spin) < .12 || a > m.far * 1.6)) return null; want = clamp(m.side * 6 * k * (1 - k) / m.far + clamp((m.side * q * q * (3 - 2 * q) - off + m.from) * .035, -.14, .14), -.5, .5); } else bend = 0;
  return clamp((length * .66 * bend + 1.15 * (want - angle) + .16 * spin) / (lock / (1 + (v / U / 9.5) ** 2)), -1, 1); }
function mountCab({ THREE, scene, land, trails, water, cover, phone, net = null, traffic = () => null, walls = () => null, collisions = null, blocked = () => false, wrecks = () => [] }) {
  let S = null, now = null, mine = null;      // springs and body of what is driven: the yellow cab or a vehicle from the street
  const yellow = { root: new THREE.Group(), half: 2.8, length: 13, height: 5.9, show() {} }, root = yellow.root; root.rotation.order = 'YXZ'; root.visible = false; let fetching = null;
  const fetch = () => fetching ||= (async () => { const g = await new GLTFLoader().loadAsync(modelFile('cab/cab.glb')), model = g.scene; model.scale.setScalar(U); model.position.z = 1.31 * U;
  if (phone) { const done = new Set(); model.traverse(m => { const t = m.material?.map; if (!t || done.has(t) || t.image.width < 1024) return; done.add(t); const i = t.image, c = document.createElement('canvas'); c.width = i.width / 2; c.height = i.height / 2; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); i.close?.(); t.source = new THREE.Source(c); t.needsUpdate = true; }); }
  const apart = splitCab(THREE, model); mergeParts(THREE, model, apart); model.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); root.add(model); scene.add(root);
    const ride = createRide(THREE, { root, model, ground: feel, tracks: pressed, onEvent: heard }); yellow.S = ride.S; api.ride = ride; })().catch(e => { fetching = null; throw e; });
  const car = { x: 0, y: 0, z: 0, heading: 0, v: 0, steer: 0, pitch: 0, roll: 0 }, spot = {}, road = {};

  /* ---- what a wheel stands on ---- */
  const FLOAT = 2.3, STEP = 1.2;      // in deep water the cab hangs this far below the surface, feet; STEP: what lies higher than this over a wheel's foot is another street, a wall or a roof
  const lim0 = () => car.z + STEP; let rung = -1e9, stony = .01, sheet = 1e9;      // stony: grain of the floor found last; sheet: height of the smooth sheet that stands for a dirt road in the distance. It is still there close by, unseen, and no wheel may roll on it instead of in the ruts
  /** the highest floor at a point that is not above lim: boards, bridges, stones, paving, kerbs, as they are drawn */
  const laid = (x, y, lim = lim0()) => { const N = walls(); let t = trails.under(x, y, lim); stony = trails.stony(); const w = water?.top?.(x, y) ?? -1e9; if (w > t && w <= lim) { t = w; stony = .01; } rung = t; const n = N?.ready ? N.top(x, y, lim, 0) : -1e9; return n > t && !(Math.abs(n - sheet) < .15) ? n : t; }, paving = evenPaving(laid, () => car.z);
  /** a rail, a tie, a kerb stone set on edge: something narrow that stands up from the ground on both sides of it. A tall tyre rolls over it as over planks laid at a crossing: a bump of an inch, no wall */
  const narrow = (x, y, t, lim, floor) => { const at = (a, b) => Math.max(floor, laid(a, b, lim)), W = .42, a = Math.max(at(x - W, y), at(x + W, y)), b = Math.max(at(x, y - W), at(x, y + W)), low = Math.min(a, b); return t - low > .07 ? low + Math.min(.09, (t - low) * .25) : t; };
  const BLENDS = ['grip', 'slide', 'peak', 'rough', 'roll'], BLEND = ['grip', 'slide', 'peak', 'roll'];
  const mixed = (o, A, B, k) => { for (const q of BLENDS) o[q] = A[q] + (B[q] - A[q]) * k; o.kind = k > .5 ? B.kind : A.kind; };
  // the broad shape under a dirt road is smooth and slow to ask for: it is kept at every second foot, and only the ruts are asked for at each spot
  const BN = 64, btag = new Float64Array(BN * BN).fill(NaN), bat = new Float64Array(BN * BN), bh = new Float32Array(BN * BN), bd = new Float32Array(BN * BN);
  const broad = (i, j, D) => { const k = (j & 63) * BN + (i & 63), g = i * 1048576 + j, now = performance.now(); if (btag[k] !== g || now - bat[k] > 5000) { btag[k] = g; bat[k] = now; bh[k] = D.height(i * 2, j * 2); bd[k] = land.sample(i * 2, j * 2, 0, spot).d; } return k; };
  /** in the middle of a dirt road, away from water, with nothing laid on it: true when that was all */
  function road_(x, y, o, D, lim) { const u = x / 2, v = y / 2, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = broad(i, j, D), q = broad(i + 1, j, D), r = broad(i, j + 1, D), s = broad(i + 1, j + 1, D); if (Math.min(bd[p], bd[q], bd[r], bd[s]) < 3) return false; const h = (bh[p] * (1 - a) + bh[q] * a) * (1 - b) + (bh[r] * (1 - a) + bh[s] * a) * b, d = D.at(x, y, road, h); if (!(d.edge * 3 >= 1)) return false;
    const z = h + d.dz; sheet = h; const t = laid(x, y, lim); sheet = 1e9; if (t > z + .04 || t > -1e8 && z > lim) return false; o.y = z; o.soft = mud(d); mixed(o, SURFACES.grass, SURFACES.dirt, clamp(d.wear * 1.7 - .15, 0, 1)); const w = clamp(d.wet * 1.5 - .25, 0, 1) * .8; if (w > 0) { const A = SURFACES.mud; for (const n of BLEND) o[n] += (A[n] - o[n]) * w; } if (o.soft > .2) o.kind = 5; o.water = d.water > 0 ? d.water / U : 0; return true; }
  /** x, y in feet; fills y (feet), water (metres over it), soft 0..1 and the ground's grip (SURFACES). lim: nothing higher is ground, feet */
  function feel(x, y, o, lim = lim0()) {
    const D = land.roads; if (D?.any(x, y) && road_(x, y, o, D, lim)) return o; const s = land.sample(x, y, 0, spot); let level = -1e9; o.water = 0; mixed(o, SURFACES.grass, SURFACES.mud, clamp((s.wet - .62) * 4, 0, 1)); o.soft = .25 * clamp((s.wet - .6) * 3, 0, 1); o.y = s.h;
    if (D?.any(x, y)) { const h = D.height(x, y), d = D.at(x, y, road, h);      // the same sum as the ground's close-up picture (cover2/roads/window.js), so a wheel sits in the rut you see
      if (d.edge > 0) { sheet = h; const e = Math.min(1, d.edge * 3), z = h + d.dz; o.y += (z - o.y) * e; if (d.water > 0) level = z + d.water; o.soft = mud(d); mixed(o, SURFACES.grass, SURFACES.dirt, clamp(d.wear * 1.7 - .15, 0, 1) * e); const w = clamp(d.wet * 1.5 - .25, 0, 1) * .8; if (w > 0) { const A = SURFACES.mud; for (const q of BLEND) o[q] += (A[q] - o[q]) * w; } if (o.soft > .2) o.kind = 5; } }
    if (s.d < 0) { level = Math.max(level, s.level); o.y = Math.max(o.y, s.level - FLOAT); mixed(o, SURFACES.water, SURFACES.water, 0); }
    let t = laid(x, y, lim); sheet = 1e9; const k = stony, sure = rung; if (t > o.y + .04 || t > -1e8 && o.y > lim && t > lim - 7) { const base = o.y <= lim ? o.y : -1e9; if (t > Math.max(sure, base) + .05 && (sure > -1e8 || base > -1e8)) t = narrow(x, y, t, lim, base); else if (k < .008) { const q = paving(x, y); if (Math.abs(q - t) < .3) t = q; }
      if (t > base + .02) { o.y = t; o.soft = 0; const A = k < .002 ? SURFACES.paving : k < .008 ? SURFACES.setts : SURFACES.dirt; mixed(o, A, A, 0); } }      // asphalt and concrete hardly tremble, stone blocks a little; ruts and holes of a dirt road stay as they are
    if (level > o.y) o.water = (level - o.y) / U; return o;
  }
  /** how deep a wheel works into the road: damp ruts give a little, a mud hole a lot */
  const mud = d => clamp(d.wet * (.18 + 1.05 * d.loose) - .06, 0, .85);

  const voice = createTireSound({ few: phone }), horn = createHorn({ audio: () => voice.wake() }), note = createNote(), spray = createSpray(THREE, scene, { many: phone ? 380 : 900 }), pressed = { at: (x, z) => land.tracks ? land.tracks.at(x, -z) : 0, firm: (x, z, soft) => land.tracks ? land.tracks.firm(x, -z, soft) : 1 };
  const heard = e => { if (!S) return; if (e.type === 'splash') spray.slam(S.wheels[e.wheel], car, e.force); else if (e.type === 'stuck' && api.on) note('Stuck in the mud. Rock it free: forward, back, forward.'); };
  /** how much the ground takes a print: loose or damp road soil far more than turf */
  const mark = {}, give = (x, y, raw) => { const D = land.roads, top = Math.max(trails.under(x, y, lim0()), water?.top?.(x, y) ?? -1e9); let z = land.height(x, y), v = clamp(raw, .05, .85); if (D?.any(x, y)) { const h = D.height(x, y), d = D.at(x, y, mark, h); if (d.edge > .2) { z = h + d.dz; v = clamp(raw, .10 + .30 * d.loose + .55 * Math.max(0, d.wet - .3), .85); } } return top > z + .04 ? 0 : v; };
  /** every wheel leaves its track in soft ground, and the next wheel rolls in it. Boards, bridges and paving take none */
  function print() { const T = land.tracks; if (!T) return; const back = S.speed < 0 ? Math.PI : 0; S.wheels.forEach((w, i) => { const x = w.X, y = -w.Z; if (!w.contact || Math.abs(S.speed) < .05 && Math.abs(w.slip) < .8) { T.lift(i); return; } const soft = give(x, y, w.raw); if (!soft) { T.lift(i); return; }
    T.roll(i, x, y, car.heading + (i < 2 ? car.steer : 0) + back, { soft, load: w.load / 4200, slip: w.slip }); }); }
  const read = () => { const p = now.root.position, o = S.origin, q = S.state; car.x = p.x + o.x; car.y = -(p.z + o.z); car.z = p.y + o.y; car.heading = q.h - Math.PI / 2; car.v = S.speed * U; car.steer = q.steer; car.pitch = -q.th; car.roll = q.ph; now.show(); };
  /** the street the car belongs on: where a floor lies over its roof height's reach, at less than a car needs to pass under, the car is not under that street but on it. The heights of the net of streets and of the land are up to 4 ft too low in some places, and a car that started there was caught under the paving */
  const raised = (x, y, h, z) => { const f = Math.cos(h) * now.length * .3, s = Math.sin(h) * now.length * .3, a = Math.sin(h) * now.half * .7, b = Math.cos(h) * now.half * .7; for (let n = 0; n < 2; n++) { const t = laid(x, y, z + 6); if (!(t > z + 1.1)) break; for (const [i, j] of [[f + a, s - b], [f - a, s + b], [a - f, -b - s], [-a - f, b - s]]) { const q = laid(x + i, y + j, z + 6); if (Math.abs(q - t) > 1.3) return z; } z = t; } return z; };
  const put = (x, y, heading) => { car.z = raised(x, y, heading, car.z); S.place(x, -y, heading + Math.PI / 2, car.z); for (let i = 0; i < 4; i++) land.tracks?.lift(i); read(); };

  /* ---- getting in and out ---- */
  /** the road within reach, so the cab stands in its ruts and not beside them */
  function onRoad(x, y, heading) { const D = land.roads, d = {}; if (!D?.any(x, y) || !(D.at(x, y, d).d < 40)) return null;
    x += Math.sin(d.dir) * d.t; y -= Math.cos(d.dir) * d.t; return { x, y, heading: Math.cos(d.dir - heading) < 0 ? d.dir + Math.PI : d.dir }; }
  /** the nearest lane of a real street, on the side that faces the way you look */
  function onStreet(x, y, heading, foot = NaN) { let e = net?.nearest(x, y); for (let r = 900; net && !e && r < 3000; r += 900) for (let k = 0; k < 8; k++) { const q = net.nearest(x + Math.cos(k * .785) * r, y + Math.sin(k * .785) * r); if (q && (!e || q.d < e.d)) e = q; } if (!e) return null; const best = [1e18], E = new Set([e.edge, ...(foot === foot ? net.edges(x, y, 260) : [])]); /* of two streets one over the other, the one he stands on */ for (const i of E) for (const arc of [2 * i, 2 * i + 1]) { const p = net.lane(arc, 9).pts; for (let k = 0; k + 5 < p.length; k += 3) { const a = Math.atan2(p[k + 4] - p[k + 1], p[k + 3] - p[k]), d = Math.hypot(p[k] - x, p[k + 1] - y) + 30 * (1 - Math.cos(a - heading)) + (Math.abs(p[k + 2] - foot) > 4 ? 9 * Math.abs(p[k + 2] - foot) : 0); if (d < best[0]) { best[0] = d; best[1] = { x: p[k], y: p[k + 1], z: p[k + 2], heading: a }; } } } return best[1] || null; }
  /** never in the water, on a cliff or in a hole: the closest firm, level spot */
  function dry(x, y, heading) { const o = {}, ok = (a, b) => { const s = land.sample(a, b, 0, o); if (s.d < 14) return false; const z = s.h; for (const [i, j] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) if (Math.abs(land.height(a + i, b + j) - z) > 4) return false; return true; }; if (ok(x, y)) return { x, y, heading };
    for (let r = 15; r < 6000; r *= 1.12) for (let k = 0; k < 16; k++) { const a = heading + k * .3927 * (k & 1 ? 1 : -1), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (ok(X, Y)) return onRoad(X, Y, heading) || { x: X, y: Y, heading }; } return { x, y, heading }; }
  const seat = () => { input.steer = 0; cam.h = car.heading; cam.z = car.z; cam.turn = cam.tilt = 0; cam.yaw = null; cam.long = 24 + (now.length - 13) * .8; cam.up = 9.5 + Math.max(0, now.height - 5.9) * .8; cam.aim = 5 + Math.max(0, now.height - 5.9) * .45; api.on = api.fresh = true; api.rolling = 0; };
  const drop = () => { if (mine) traffic()?.leave(mine.item); mine = null; }, use = what => { now = what; S = what.S; };
  /** the eye glides from where it was into its place behind the car */
  const glide = me => { cam.from = [me.x, me.y, me.z, me.yaw, me.pitch]; cam.t = 0; };
  const api = { car, ride: null, root, spray, feel, fetch, on: false, rolling: 0, /** 0 to 1: how deep in tall corn, set by js/corn.js */ inCrop: 0, /** the body shivers under blows */ rattle(k) { cam.shake = Math.max(cam.shake, k); }, /** what is driven or was left last, when it is not the yellow cab */ get mine() { return mine?.item || null; }, get now() { return now; },
    enter(me, again = null) { const h = (90 - me.yaw) / deg, x = me.x + Math.cos(h) * 12, y = me.y + Math.sin(h) * 12, at = onStreet(x, y, h, me.z - 5.5) || onRoad(x, y, h) || dry(x, y, h); if (!again) drop(); use(again || yellow); if (mine = again) again.item = traffic().take(again.item); car.z = at.z > -1e3 ? at.z : Math.max(me.z - 5.5, land.height(at.x, at.y)); put(at.x, at.y, wrap(at.heading)); seat(); if (!again) root.visible = true; },
    /** into the yellow cab where it stands */ back(me) { glide(me); drop(); use(yellow); read(); seat(); }, /** is the yellow cab within reach of someone on foot? */ beside: (x, y, z) => root.visible && !api.on && Math.hypot(root.position.x - x, -root.position.z - y) < 8 && Math.abs(root.position.y - z) < 5,
    /** set down exactly here, looking along heading (0 = east, a quarter turn = north) */ stand(x, y, heading, z = land.height(x, y)) { car.z = z; /* z: which of two streets, one above the other */ put(x, y, heading); seat(); },
    take(c, me) { const T = traffic(); glide(me); drop(); const speed = c.u || 0, o = T.take(c), v = o.v, m = (o.T.front - o.T.back) / 2; car.z = v.z; use(mine = borrow(THREE, o, T.info(o), { x: v.x + Math.sin(v.yaw) * m, y: v.y + Math.cos(v.yaw) * m, heading: Math.PI / 2 - v.yaw }, { ground: feel, tracks: pressed, onEvent: heard })); put(v.x + Math.sin(v.yaw) * m, v.y + Math.cos(v.yaw) * m, Math.PI / 2 - v.yaw); for (let i = 0; i < 4; i++) land.tracks?.lift(i); read(); if (speed > 1) S.push(speed / U); seat(); },
    leave(me) { move = null; horn.release(); const gone = now; api.on = false; api.rolling = Math.abs(S.speed) > .3 ? 6 : 0; const out = gone.half + 2.4, right = [Math.sin(car.heading), -Math.cos(car.heading)], z = feel(car.x, car.y, {}).y; let side = 1; for (const k of [1, -1]) if (!blocked(car.x + right[0] * out * k, car.y + right[1] * out * k, z + 5.5) && !traffic()?.solid?.(car.x + right[0] * out * k, car.y + right[1] * out * k, z)) { side = k; break; }
      me.x = car.x + right[0] * out * side; me.y = car.y + right[1] * out * side; me.z = feel(me.x, me.y, {}).y + 5.5; me.pitch = 0; cover()?.car?.(0); note(''); if (mine && !api.rolling) traffic()?.leave(mine.item); return mine; },
    /** nobody at the wheel */ roll(dt) { if (api.on || !(api.rolling > 0)) return; api.rolling -= dt; Object.assign(S.input, { steer: 0, gas: 0, brake: .25, hand: 1 }); bump(dt); S.step(dt); read(); if (Math.abs(S.speed) < .15 || api.rolling <= 0) { api.rolling = 0; if (mine) traffic()?.leave(mine.item); } },
    step(dt, keys, stick, me) { byKey(keys); drive(dt, keys, stick); voice.update(S.wheels, dt); spray.wheels(S.wheels, car, dt, land.roads); look(dt, me); }, look };

  /* ---- walls, rails, posts and other vehicles: the body is a row of three round ones. A blow takes the speed into the wall and turns the car by it ---- */
  let gap = null, beat = 0; const last = [null, null, null], RIM = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]), within = new Uint8Array(24);
  /** houses that say themselves where they are solid: which way out? What the car already stood in when it was taken doesn't count */
  function house(k, x, y, z, r, first) { let nx = 0, ny = 0; for (let i = 0; i < 8; i++) { const [a, b] = RIM[i], in_ = blocked(x + a * r, y + b * r, z + 5.5), j = k * 8 + i; if (first) within[j] = in_ ? 1 : 0; else if (!in_) within[j] = 0; else if (!within[j]) { nx -= a; ny -= b; } } const l = Math.hypot(nx, ny); return l > .1 ? { x: x + nx / l * .3, y: y + ny / l * .3, nx: nx / l, ny: ny / l } : null; }
  function bump(dt) {
    beat++; const st = S.state, near = walls(), T = traffic(), r = now.half * .92, reach = Math.max(0, now.length / 2 - r), fx = Math.cos(car.heading), fy = Math.sin(car.heading), z = car.z; near?.update(car.x + st.vx * U * .3, car.y - st.vz * U * .3, dt); const fresh = api.fresh; api.fresh = false; if (gap && (gap.left -= dt) < 0) gap = null; let mx = 0, my = 0, worst = 0;
    const W = wrecks(), pounds = 5.8 * now.length * now.half * 2 * now.height;      // the cab: about 2,500; a Mack truck: 7,000 and more
    for (const w of W) { const j = w.ram({ x: car.x, y: car.y, z, heading: car.heading, vx: st.vx * U, vy: -st.vz * U, half: now.half, length: now.length, height: now.height, weight: pounds }, dt); if (!j) continue; st.vx += j.vx / U; st.vz -= j.vy / U; st.vY += j.vz / U; st.r = clamp(st.r + j.spin, -2.5, 2.5); const u = st.vx * Math.sin(st.h) + st.vz * Math.cos(st.h); for (const q of S.wheels) q.w = u / S.rolling; cam.shake = Math.min(1, Math.max(cam.shake, j.jolt)); }
    for (let k = 0; k < 3; k++) {
      const x = car.x + fx * reach * (1 - k) + mx, y = car.y + fy * reach * (1 - k) + my, z = car.z - reach * (1 - k) * st.th, was = last[k]; let q = null;      // z: a nose that hangs over the edge of a bridge is lower than the tail
      const v = T?.push?.(x, y, z, r, mine?.item); if (v) q = v;
      const post = !q && collisions?.size && was && Math.hypot(was[0] - x, was[1] - y) < 12 ? collisions.hit(was[0], was[1], x, y, { z, radius: r, height: 4.6, step: 1.1, speed: Math.abs(car.v) * 1.35, skip: q => q.kind === 'timber' }) : null;
      // a stone handrail gives way to a taxi at 20 miles an hour and more. Its drawing is among the walls too: that one is let go until the walls are read again
      if (post?.breaks) { collisions.break(post.id, { x: post.x, y: post.y, z: z + 2, vx: fx * car.v, vy: fy * car.v, power: Math.abs(car.v) }); st.vx *= .82; st.vz *= .82; gap = { x: post.x, y: post.y, left: 1.5 }; near?.soon?.(); cam.shake = Math.min(1, Math.max(cam.shake, .5)); }
      if (!q && near?.ready && !(gap && Math.hypot(gap.x - x, gap.y - y) < 11)) { const p = near.push(x, y, z + 1.7, z + 4.6, r); if (p.hit) q = p; }
      if (!q && (fresh || !((beat + k) % 3) || k === (st.vx * fx - st.vz * fy < 0 ? 2 : 0))) q = house(k, x, y, z, r, fresh);      /* the end that leads is asked every time, the rest in turn */
      for (const w of W) q ||= w.wall(x, y, z, r);
      if (!q && post && !post.breaks) q = post;
      last[k] = [q ? q.x : x, q ? q.y : y]; if (!q) continue;
      const l = Math.hypot(q.nx, q.ny) || 1, nx = q.nx / l, nz = -q.ny / l, ax = (x - nx * r - st.X * U) / U, az = (-y - nz * r - st.Z * U) / U, c = az * nx - ax * nz, vn = st.vx * nx + st.vz * nz + st.r * c - (q.c ? (q.vx * nx - q.vy * nz) / U : 0);
      mx += q.x - x; my += q.y - y; st.X += (q.x - x) / U; st.Z -= (q.y - y) / U;
      if (vn < 0) { const m2 = q.c ? S.tune.mass * T.weight(q.c) / pounds : Infinity, j = -((q.c ? 1.06 : 1.18) * vn) / (1 / S.tune.mass + c * c / S.tune.Iyaw + 1 / m2);
        if (m2 < 1e9) { const p = q.c, gx = -j * nx / m2 * U, gy = j * nz / m2 * U, X = q.x - nx * r - p.v.x, hit = move?.c === p && move.kind === 'hit' && !move.struck, Y = q.y + nz * r - p.v.y; T.shove(p, gx, gy, -(X * gy - Y * gx) * 12 / ((p.T.front + p.T.back) ** 2 + 4 * p.T.wide ** 2)); if (hit) { move.struck = 1; move.way = -nx * Math.sin(move.h) - nz * Math.cos(move.h); } }      // the other one is no wall: it takes its share of the blow
        st.vx += j * nx / S.tune.mass; st.vz += j * nz / S.tune.mass; st.r = clamp(st.r + j * c / S.tune.Iyaw, -2.5, 2.5); st.vth += clamp(vn * (nx * Math.sin(st.h) + nz * Math.cos(st.h)) * -.05, -.6, .6); const u = st.vx * Math.sin(st.h) + st.vz * Math.cos(st.h); for (const w of S.wheels) w.w = u / S.rolling; worst = Math.max(worst, -vn); }
    }
    if (worst > 2) cam.shake = Math.min(1, worst / 9);
  }

  /* ---- what a swipe or a tap on the car does: js/main.js's touch layer and the keys call these. They only turn the wheel and hold the gas; the springs, the tyres and the blows do the rest ---- */
  // a manoeuvre: where it began, which way the street runs (h) and how far to the side it goes. side: feet, right is more than 0
  let move = null; const MPH = 1.467;
  const begin = (kind, more) => { move = { kind, t: 0, x: car.x, y: car.y, h: car.heading, hard: 0, from: 0, x0: 0, ...more }; return true; };
  /** dir: -1 left, 1 right; size: .5 a twitch, 1 one lane over, 1.6 as far as it goes. false when the car stands */
  api.swerve = (dir, size = 1) => { if (!api.on || !(car.v > 4 * MPH)) return false; const side = Math.sign(dir) * clamp(8.5 * size, 4, 14); return begin('swerve', { side, far: reachOf(side, car.v) }); };
  /** into the side of that vehicle (an object of traffic.close, as api.pick gives it) and on along the street. Without one: the nearest on that side, dir -1 left, 1 right. false when there is none within reach */
  api.sideSwipe = (c = null, dir = 0) => { c ||= api.rival(dir); if (!api.on || !(car.v > 2 * MPH) || !c || !within_(c)) return false; return begin('hit', { c, side: 0, far: 1 }); };
  const seen = c => { const o = c.v, T = c.T, m = (T.front - T.back) / 2, dx = o.x + Math.sin(o.yaw) * m - car.x, dy = o.y + Math.cos(o.yaw) * m - car.y, f = Math.cos(car.heading), s = Math.sin(car.heading); return { on: dx * f + dy * s, side: dx * s - dy * f, z: o.z - car.z }; };      // on: feet ahead of us, side: feet to the right
  const within_ = c => { const q = seen(c); return Math.abs(q.z) < 6 && Math.abs(q.side) < 45 && q.on > -22 && q.on < 110; };
  /** the vehicle next to us on that side that a side swipe would take */
  api.rival = (dir = 0) => { let best = null, bd = 1e9; for (const c of traffic()?.close || []) { if (c === mine?.item || c.driven || !within_(c)) continue; const q = seen(c); if (dir && Math.sign(q.side) !== Math.sign(dir) || Math.abs(q.side) < 3 && q.on > 0) continue; const d = Math.abs(q.side) + (q.on > 0 ? .5 : 1.2) * Math.abs(q.on); if (Math.abs(q.side) < 24 && q.on < 50 && d < bd) { bd = d; best = c; } } return best; };
  /** what lies under a finger: origin and direction of the line from the eye, map feet (x east, y north, z up). { self: true } our own car, { car } another, or null */
  api.pick = (x, y, z, dx, dy, dz) => { const f = Math.cos(car.heading), s = Math.sin(car.heading), px = x - car.x, py = y - car.y, A = [[px * f + py * s, dx * f + dy * s, -now.length / 2, now.length / 2], [px * s - py * f, dx * s - dy * f, -now.half, now.half], [z - car.z, dz, 0, now.height]]; let a = 0, b = 1e9; for (const [p, d, lo, hi] of A) { if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) b = -1; continue; } const u = (lo - p) / d, w = (hi - p) / d; a = Math.max(a, Math.min(u, w)); b = Math.min(b, Math.max(u, w)); }
    const q = traffic()?.pick?.(x, y, z, dx, dy, dz, 300, mine?.item); return a <= b && (!q || a < q.t) ? { self: true, t: a } : q ? { car: q.c, t: q.t } : null; };
  /** what the car is: a name of js/traffic.js */ const name = () => mine?.item.name || 'yellowcab';
  /** one tap */ api.honk = () => api.on && horn.blow(name()); /** as long as it is held */ api.hornDown = () => api.on && horn.press(name()); api.hornUp = () => horn.release();
  Object.defineProperty(api, 'moving', { get: () => move?.kind || null });
  /** the wheel while a manoeuvre runs, -1 right to 1 left, or null. hand: what the driver does with it himself */
  function steerMove(dt, hand, brake) { const m = move; if (!m) return null; m.t += dt; m.h += hand * dt * .5; if (brake > .5 || car.v < 2 * MPH || m.t > 6 || (Math.abs(hand) > .8 ? (m.hard += dt) > .5 : (m.hard = 0))) return move = null;
    const f = Math.cos(m.h), s = Math.sin(m.h), dx = car.x - m.x, dy = car.y - m.y, on = dx * f + dy * s, off = dx * s - dy * f, angle = wrap(m.h - car.heading), spin = S.state.r; let want;
    if (m.kind === 'hit' && !m.struck) { const o = m.c.v, T = m.c.T, mid = (T.front - T.back) / 2, ex = o.x + Math.sin(o.yaw) * mid - car.x, ey = o.y + Math.cos(o.yaw) * mid - car.y, ahead = ex * f + ey * s, gap = ex * s - ey * f; if (m.t > 2.6 || ahead < -24) return move = null; want = clamp(Math.atan2(gap, Math.max(9, ahead * .6 + car.v * .34)), -.5, .5); }
    else if (m.struck === 1) { m.struck = 2; m.from = off; m.x0 = on; m.side = -Math.sign(m.way || 1) * 2; m.far = reachOf(4, car.v); }      // after the blow: straight again, on along the street
    const r = swing(m, on, off, angle, spin, car.v, S.tune.lock, now.length, want); if (r === null) return move = null; return -r; }
  // Z and C: swerve left and right, with Shift into the car on that side. H: the horn
  const was = {}; function byKey(k) { const hit = c => !!k[c] && !was[c], up = c => !k[c] && was[c], shift = k.ShiftLeft || k.ShiftRight; for (const [c, d] of [['KeyZ', -1], ['KeyC', 1]]) if (hit(c)) (shift && api.sideSwipe(null, d)) || api.swerve(d); if (hit('KeyH')) api.hornDown(); if (up('KeyH')) api.hornUp(); for (const c of ['KeyZ', 'KeyC', 'KeyH']) was[c] = !!k[c]; }

  /* ---- driving ---- */
  const input = { steer: 0 }; let under = 0;
  function drive(dt, k, st) {
    const side = clamp((k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0) - st.x, -1, 1), up = k.KeyW || k.ArrowUp ? 1 : clamp((-st.y - .15) / .6, 0, 1), down = k.KeyS || k.ArrowDown ? 1 : clamp((st.y - .15) / .6, 0, 1), back = down > 0 && S.speed < .6;
    input.steer += (side - input.steer) * Math.min(1, dt * (side ? 4.2 : 7)); const turn = steerMove(dt, side, down), go = turn === null ? up : Math.max(up, move?.kind === 'hit' ? 1 : .35);
    Object.assign(S.input, { steer: turn === null ? input.steer : clamp(turn + side * .35, -1, 1), gas: go || (back ? -.7 * down : 0), brake: up ? (S.speed < -.6 ? .8 : 0) : back ? 0 : down, hand: k.Space ? 1 : 0 });
    if (water?.car) { const w = water.car(S.forWater(), dt); w.lift = Math.min(w.lift, .45); S.inWater(w); }      // the wheels keep over half the weight, so the cab can always wade out
    for (let n = Math.max(1, Math.ceil(dt / .036)), k = n; k--;) { bump(dt / n); S.step(dt / n); read(); print(); }      // a slow picture must not carry the car through a wall
    if ((under += dt) > .35) { under = 0; const z = raised(car.x, car.y, car.heading, car.z); if (z > car.z + 1.1) { const v = S.speed; car.z = z; put(car.x, car.y, car.heading); S.push(v); read(); } }      // it has slipped under the paving: up onto it, without losing way
    if (car.z < land.height(car.x, car.y) - 12 && trails.under(car.x, car.y, lim0()) < -1e8) { car.z = land.height(car.x, car.y); put(car.x, car.y, car.heading); }      // under the world: back up
  }

  /* ---- the eye: 24 ft behind the car and 9.5 ft up, looking at a point 5 ft over it. Dragging walks round the cab, down to the wheels; it swings back once you drive on ---- */
  const cam = { h: 0, z: 0, turn: 0, tilt: 0, yaw: null, pitch: 0, rest: 0, long: 24, up: 9.5, aim: 5, from: null, t: 1, shake: 0, near: 1 };
  function look(dt, me) {
    const deep = api.inCrop || 0, BACK = cam.long * (1 - .22 * deep), UP = cam.up * (1 - .34 * deep);      // in tall corn (js/corn.js) the eye comes down between the walls of the lane
    if (cam.yaw !== null) { const a = ((me.yaw - cam.yaw + 540) % 360 - 180) / deg, b = me.pitch - cam.pitch; if (a || b) { cam.turn = wrap(cam.turn + a * 1.4); cam.tilt = clamp(cam.tilt - b / deg, -.31, .75); cam.rest = 0; } else if ((cam.rest += dt) > 2.5 && Math.abs(car.v) > 6) { const e = Math.exp(-dt * 1.2); cam.turn *= e; cam.tilt *= e; } }
    cam.h += wrap(car.heading - cam.h) * (1 - Math.exp(-dt * 3.2)); cam.z = Math.abs(car.z - cam.z) > 8 ? car.z : cam.z + (car.z - cam.z) * (1 - Math.exp(-dt * 7));
    const h = cam.h - cam.turn, e = Math.atan2(UP, BACK) + cam.tilt, R = Math.hypot(UP, BACK), d = R * Math.cos(e), cx = car.x - Math.cos(h) * d, cy = car.y - Math.sin(h) * d, low = cam.tilt < -.05, cz = Math.max(cam.z + R * Math.sin(e), land.height(cx, cy) + (low ? 1.3 : 4)), aim = cam.aim + 12 * Math.min(0, cam.tilt), ahead = 12 * Math.max(0, Math.cos(cam.turn)) * (low ? .3 : 1);
    // a wall between the car and the eye brings the eye in at once, and lets it out slowly; posts and wires don't
    { const N = walls(), oz = cam.z + aim + 1.5, L = Math.hypot(cx - car.x, cy - car.y, cz - oz), ux = (cx - car.x) / L, uy = (cy - car.y) / L, uz = (cz - oz) / L, f = Math.hypot(ux, uy) || 1; let free = 1; if (N?.ready) { let far = 0; for (const k of [-1.3, 1.3]) far = Math.max(far, N.ray(car.x - uy / f * k, car.y + ux / f * k, oz, ux, uy, uz, L + 1)?.t ?? 1e9); free = clamp((far - 2.5) / L, .3, 1); } for (let d = 9; d < L * free; d += 1.5) if (blocked(car.x + ux * d, car.y + uy * d, oz + uz * d)) { free = clamp((d - 2) / L, .3, 1); break; }
      cam.near = free < cam.near ? cam.near + (free - cam.near) * (1 - Math.exp(-dt * 24)) : cam.near + (free - cam.near) * (1 - Math.exp(-dt * 2)); me.x = car.x + (cx - car.x) * cam.near; me.y = car.y + (cy - car.y) * cam.near; me.z = oz + (cz - oz) * cam.near; }
    // a thumb on the glass: the eye stands a foot or so to that thumb's side, so the car is a little nearer to the free one and never under the thumb. Straight ahead stays straight ahead
    { const on = (api.side || 0) * clamp((Math.abs(car.v) - 4) / 14, 0, 1); cam.aside = (cam.aside || 0) + (on - (cam.aside || 0)) * (1 - Math.exp(-dt * .9)); me.x += Math.sin(h) * 1.5 * cam.aside; me.y -= Math.cos(h) * 1.5 * cam.aside; }
    let yaw = (90 - h * deg + 720) % 360, pitch = Math.atan2(cam.z + aim - cz, d + ahead) * deg;
    if (cam.shake > .01) { me.z += (Math.random() - .5) * cam.shake * .5; cam.shake *= Math.exp(-dt * 9); }
    if (cam.from) { cam.t += dt / .7; const k = clamp(cam.t, 0, 1), e = 1 - k * k * (3 - 2 * k), [x, y, z, a, b] = cam.from; me.x += (x - me.x) * e; me.y += (y - me.y) * e; me.z += (z - me.z) * e; yaw = (yaw + ((a - yaw + 1260) % 360 - 180) * e + 360) % 360; pitch += (b - pitch) * e; if (k >= 1) cam.from = null; }
    cam.yaw = me.yaw = yaw; cam.pitch = me.pitch = pitch; me.bob = 0; cover()?.car?.(car.x, car.y, car.heading);
  }
  return api;
}
/** one short line at the foot of the screen, gone after a few seconds */
function createNote() { let el = null, t = 0; return text => { if (!text && !el) return; if (!el) { el = document.createElement('div'); el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;left:50%;bottom:22%;transform:translateX(-50%);max-width:80vw;padding:9px 15px;border-radius:9px;background:rgba(24,20,15,.82);color:#f3ead9;font:15px/1.35 system-ui,sans-serif;text-align:center;pointer-events:none;transition:opacity .5s;opacity:0;z-index:5'; document.body.append(el); } if (text) el.textContent = text; el.style.opacity = text ? 1 : 0; clearTimeout(t); if (text) t = setTimeout(() => { el.style.opacity = 0; }, 5200); }; }

export { mountCab, evenPaving };

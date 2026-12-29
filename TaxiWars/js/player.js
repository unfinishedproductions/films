// The player: a man seen from behind. Where he goes, what he climbs, how the camera follows him, and what fingers and keys mean.
// Sections (search for the name): What stands round him | Climbs | Moving | Climbing | Camera | Fingers | Shadow
// Everything here is in feet, x east, y north, z up, like the rest of the game. His body (figures.js) is in metres and faces `heading`, 0 = south.
import * as THREE from 'three';
import { loadPeople, Figure, MOVES, FEET, V, Q, clamp, mix, step, swing, ease } from './figures.js';

const PI = Math.PI, rad = PI / 180, { min, max, abs, sin, cos, hypot, exp, atan2, sqrt, floor, sign } = Math, G = 32.17;
const WALK = 4.9, RUN = 15.2, EYE = 5.5, WIDE = .95;      // feet a second, height of his eyes, half his width

/* ============ What stands round him ========================================================================================= */
// The real triangles of streets, curbs, stairs, walls and rails within some 45 feet, copied out of the pictures' own meshes a few at a time while he walks.
// So he stands on exactly what you see and bumps into exactly what you see. Things that move or bend in the wind are not in here.
export function createNear(groups, { reach = 46, cell = 4, slice = .7 } = {}) {
  const T = [new Float32Array(0), new Float32Array(0)]; let live = 0, count = 0, grid = new Map(), cx = 1e9, cy = 1e9, age = 0, job = null, ready = false, runs = 0; const places = new WeakMap(), key = (i, j) => (i + 32768) * 65536 + j + 32768;
  const scaleOf = a => !a.normalized ? 1 : 1 / { Uint16Array: 65535, Int16Array: 32767, Uint8Array: 255, Int8Array: 127 }[a.array.constructor.name] || 1;
  let why = {}; function* gather(x, y) { why = { list: 0, moved: 0, far: 0 }; let buf = T[1 - live], n = 0; const next = new Map(), x0 = x - reach, x1 = x + reach, y0 = y - reach, y1 = y + reach, c = V(), M = new THREE.Matrix4(); const list = [];
    for (const g of groups()) { if (!g) continue; g.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && !o.userData.noWalk && o.geometry?.attributes.position && !o.geometry.isInstancedBufferGeometry) list.push(o); }); yield; }
    const push = (ax, ay, az, bx, by, bz, dx, dy, dz) => { const ux = bx - ax, uy = by - ay, uz = bz - az, vx = dx - ax, vy = dy - ay, vz = dz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = hypot(nx, ny, nz); if (l < 1e-6) return; if ((n + 1) * 12 > buf.length) { const b = new Float32Array(max(24000, buf.length * 2)); b.set(buf); buf = b; } buf.set([ax, ay, az, bx, by, bz, dx, dy, dz, nx / l, ny / l, nz / l], n * 12);
      const i0 = floor(max(x0, min(ax, bx, dx)) / cell), i1 = floor(min(x1, max(ax, bx, dx)) / cell), j0 = floor(max(y0, min(ay, by, dy)) / cell), j1 = floor(min(y1, max(ay, by, dy)) / cell); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j), q = next.get(k); q ? q.push(n) : next.set(k, [n]); } n++; };
    for (const o of list) { const m = Array.isArray(o.material) ? o.material[0] : o.material; why.list++; if (!m || m.transparent && m.opacity < .1 || m.isShaderMaterial || m.isMeshBasicMaterial || o.userData.far) continue; const g = o.geometry, e0 = o.matrixWorld.elements, at = e0[12] + e0[14] * 3 + e0[13] * 7, was = places.get(o); places.set(o, at); if (was !== undefined && abs(was - at) > .02) { why.moved++; continue; } if (!g.boundingSphere) g.computeBoundingSphere(); const P = g.attributes.position, A = P.isInterleavedBufferAttribute ? P.data.array : P.array, S = P.isInterleavedBufferAttribute ? P.data.stride : 3, O = P.offset || 0, k = scaleOf(P.isInterleavedBufferAttribute ? { normalized: P.normalized, array: A } : P), I = g.index?.array, all = I ? I.length : P.count; let work = 0;
      for (let q = 0, N = o.isInstancedMesh ? o.count : 1; q < N; q++) { let e = e0; if (o.isInstancedMesh) { M.fromArray(o.instanceMatrix.array, q * 16).premultiply(o.matrixWorld); e = M.elements; } else M.copy(o.matrixWorld); c.copy(g.boundingSphere.center).applyMatrix4(M); const r = g.boundingSphere.radius * M.getMaxScaleOnAxis(); if (abs(c.x - x) > reach + r || abs(-c.z - y) > reach + r) { why.far++; if (!(++work & 1023)) yield; continue; }
        const parts = g.groups.length && !o.isInstancedMesh ? g.groups : [{ start: 0, count: all }], end = min(all, g.drawRange.start + g.drawRange.count); for (const p of parts) for (let t = max(p.start, g.drawRange.start); t + 2 < min(p.start + p.count, end); t += 3) { if (!(++work & 2047)) yield; const a = (I ? I[t] : t) * S + O, b = (I ? I[t + 1] : t + 1) * S + O, d = (I ? I[t + 2] : t + 2) * S + O; const X = i => (e[0] * A[i] + e[4] * A[i + 1] + e[8] * A[i + 2]) * k + e[12], Z = i => (e[2] * A[i] + e[6] * A[i + 1] + e[10] * A[i + 2]) * k + e[14];
          const ax = X(a), bx = X(b), dx = X(d); if (ax < x0 && bx < x0 && dx < x0 || ax > x1 && bx > x1 && dx > x1) continue; const ay = -Z(a), by = -Z(b), dy = -Z(d); if (ay < y0 && by < y0 && dy < y0 || ay > y1 && by > y1 && dy > y1) continue; const H = i => (e[1] * A[i] + e[5] * A[i + 1] + e[9] * A[i + 2]) * k + e[13]; push(ax, ay, H(a), bx, by, H(b), dx, dy, H(d)); } } yield; }
    T[1 - live] = buf; live = 1 - live; grid = next; count = n; cx = x; cy = y; age = 0; ready = true; runs++; }
  const cellAt = (x, y) => grid.get(key(floor(x / cell), floor(y / cell)));
  const api = { get count() { return count; }, get why() { return why; }, get busy() { return !!job; }, get ready() { return ready; }, soon() { age = 1e9; },
    update(x, y, dt) { age += dt; const off = max(abs(x - cx), abs(y - cy)); if (off > reach) runs = 0; if (!job && (off > 12 || age > (runs < 6 ? .7 : 2.5))) job = { it: gather(x, y), all: off > reach * .7 }; if (job) { const t = performance.now(), long = job.all ? 40 : slice; while (performance.now() - t < long) if (job.it.next().done) { job = null; break; } } },
    /** the highest real floor under a point that is not above z + up; -1e9 when there is none */
    top(x, y, z, up = 1.7) { const L = cellAt(x, y), B = T[live]; let best = -1e9; if (!L) return best; for (const t of L) { const o = t * 12, nz = B[o + 11]; if (abs(nz) < .35) continue; const ax = B[o], ay = B[o + 1]; if (x < min(ax, B[o + 3], B[o + 6]) - .01 || x > max(ax, B[o + 3], B[o + 6]) + .01 || y < min(ay, B[o + 4], B[o + 7]) - .01 || y > max(ay, B[o + 4], B[o + 7]) + .01) continue; const h = B[o + 2] - (B[o + 9] * (x - ax) + B[o + 10] * (y - ay)) / nz; if (h <= best || h > z + up) continue; const bx = B[o + 3], by = B[o + 4], cx = B[o + 6], cy = B[o + 7], s1 = (bx - ax) * (y - ay) - (by - ay) * (x - ax), s2 = (cx - bx) * (y - by) - (cy - by) * (x - bx), s3 = (ax - cx) * (y - cy) - (ay - cy) * (x - cx), eps = min(.012, .02 * abs(s1 + s2 + s3)); if ((s1 >= -eps && s2 >= -eps && s3 >= -eps) || (s1 <= eps && s2 <= eps && s3 <= eps)) best = h; } return best; },
    /** pushes a round body out of the walls between two heights. Returns { x, y, nx, ny, hit } */
    push(x, y, lo, hi, r) { const B = T[live], out = { x, y, nx: 0, ny: 0, hit: false }; for (let turn = 0; turn < 3; turn++) { let far = 0, px = 0, py = 0; const seen = new Set(); const i1 = floor((out.x + r) / cell), j1 = floor((out.y + r) / cell); for (let i = floor((out.x - r) / cell); i <= i1; i++) for (let j = floor((out.y - r) / cell); j <= j1; j++) for (const t of grid.get(key(i, j)) || []) { if (seen.has(t)) continue; seen.add(t); const o = t * 12; if (abs(B[o + 11]) > .72) continue; const z0 = min(B[o + 2], B[o + 5], B[o + 8]), z1 = max(B[o + 2], B[o + 5], B[o + 8]); if (z1 < lo || z0 > hi) continue;
          for (let s = 0; s < 3; s++) { const h = clamp(lo + (hi - lo) * s / 2, max(z0 + .001, lo), min(z1 - .001, hi)); let n = 0, ax, ay, bx, by; for (let e = 0; e < 3; e++) { const u = o + e * 3, v = o + (e + 1) % 3 * 3, zu = B[u + 2], zv = B[v + 2]; if ((zu > h) === (zv > h)) continue; const k = (h - zu) / (zv - zu), X = B[u] + (B[v] - B[u]) * k, Y = B[u + 1] + (B[v + 1] - B[u + 1]) * k; if (n++) { bx = X; by = Y; } else { ax = X; ay = Y; } } if (n < 2) continue; const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9, k = clamp(((out.x - ax) * dx + (out.y - ay) * dy) / l2, 0, 1), ex = out.x - ax - dx * k, ey = out.y - ay - dy * k, d = hypot(ex, ey); if (d < r && r - d > far && d > 1e-5) { far = r - d; px = ex / d; py = ey / d; } } }
        if (far < 1e-4) break; out.x += px * (far + .002); out.y += py * (far + .002); out.nx = px; out.ny = py; out.hit = true; } return out; },
    /** the first triangle on a line: { t, x, y, z, nx, ny, nz } */
    ray(x, y, z, dx, dy, dz, far) { const B = T[live], seen = new Set(); let best = null, bt = far; const n = Math.ceil(far * hypot(dx, dy) / (cell * .5)) + 1; for (let q = 0; q <= n; q++) { const k = far * q / n; if (k > bt + cell) break; for (const t of cellAt(x + dx * k, y + dy * k) || []) { if (seen.has(t)) continue; seen.add(t); const o = t * 12, nx = B[o + 9], ny = B[o + 10], nz = B[o + 11], dn = dx * nx + dy * ny + dz * nz; if (abs(dn) < 1e-6) continue; const h = ((B[o] - x) * nx + (B[o + 1] - y) * ny + (B[o + 2] - z) * nz) / dn; if (h < 0 || h >= bt) continue; const X = x + dx * h, Y = y + dy * h, Z = z + dz * h; let ok = 0; for (let e = 0; e < 3; e++) { const u = o + e * 3, v = o + (e + 1) % 3 * 3, ex = B[v] - B[u], ey = B[v + 1] - B[u + 1], ez = B[v + 2] - B[u + 2], fx = X - B[u], fy = Y - B[u + 1], fz = Z - B[u + 2]; ok += ((ey * fz - ez * fy) * nx + (ez * fx - ex * fz) * ny + (ex * fy - ey * fx) * nz) >= -1e-3 ? 1 : 0; } if (ok < 3) continue; bt = h; const s = dn > 0 ? -1 : 1; best = { t: h, x: X, y: Y, z: Z, nx: nx * s, ny: ny * s, nz: nz * s }; } } return best; } };
  return api;
}

/* ============ Climbs ======================================================================================================== */
// Ladders, stairs and floors that other parts hand in. Points in feet.
//   { kind: 'ladder', a: foot, b: top, face: [nx, ny] the side the climber is on, width, rung: distance, over: he steps over the top onto a floor, drop: he may slide down }
//   { kind: 'stairs', a: foot of the first riser, b: edge of the top step, width, steps }        { kind: 'floor', poly: [[x, y], ...], z }
export const climbs = (() => { const all = new Map(), grid = new Map(), CELL = 40; let next = 1, any = 0; const key = (x, y) => floor(x / CELL) * 65536 + floor(y / CELL);
  const box = i => { const P = i.kind === 'floor' ? i.poly : [i.a, i.b], w = (i.width || 2) / 2 + 2; return [min(...P.map(p => p[0])) - w, min(...P.map(p => p[1])) - w, max(...P.map(p => p[0])) + w, max(...P.map(p => p[1])) + w]; };
  const cells = (i, f) => { const [x0, y0, x1, y1] = box(i); for (let x = floor(x0 / CELL); x <= floor(x1 / CELL); x++) for (let y = floor(y0 / CELL); y <= floor(y1 / CELL); y++) f(x * 65536 + y); };
  const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  return {
    /** put things in, in their own axes; put = { x, y, z, turn } moves them all, turn in radians counterclockwise */
    add(items, put = {}) { const { x = 0, y = 0, z = 0, turn = 0 } = put, c = cos(turn), s = sin(turn), P = p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, z + (p[2] || 0)], id = next++; const mine = items.map(i => ({ ...i, ...(i.poly ? { poly: i.poly.map(p => P(p)), z: z + i.z } : { a: P(i.a), b: P(i.b) }), ...(i.face ? { face: [i.face[0] * c - i.face[1] * s, i.face[0] * s + i.face[1] * c] } : {}) })); all.set(id, mine); any += mine.length; for (const i of mine) cells(i, k => { const g = grid.get(k); g ? g.push(i) : grid.set(k, [i]); }); return id; },
    remove(id) { for (const i of all.get(id) || []) { any--; cells(i, k => { const g = grid.get(k); g.splice(g.indexOf(i), 1); if (!g.length) grid.delete(k); }); } all.delete(id); },
    near: (x, y) => any ? grid.get(key(x, y)) || [] : [],
    /** the highest step or floor under a point, not higher than reach above z */
    top(x, y, z, reach = 1.7) { let best = -1e9; if (!any) return best; for (const i of grid.get(key(x, y)) || []) { let h = -1e9; if (i.kind === 'floor') { if (i.z <= z + reach && i.z > best && inside(i.poly, x, y)) h = i.z; } else if (i.kind === 'stairs') { const dx = i.b[0] - i.a[0], dy = i.b[1] - i.a[1], L = hypot(dx, dy) || 1, u = ((x - i.a[0]) * dx + (y - i.a[1]) * dy) / L, v = ((y - i.a[1]) * dx - (x - i.a[0]) * dy) / L; if (abs(v) <= i.width / 2 && u > 0 && u < L + .6) { const n = i.steps; h = i.a[2] + (i.b[2] - i.a[2]) * min(n, floor(u / L * (n - 1) + 1)) / n; } } if (h <= z + reach && h > best) best = h; } return best; },
    /** a ladder within reach of someone at x, y, z who looks along dx, dy */
    ladder(x, y, z, dx, dy, far = 2.2) { let best = null, bd = far; for (const i of grid.get(key(x, y)) || []) { if (i.kind !== 'ladder') continue; const h = i.b[2] - i.a[2], k = clamp((z + 3 - i.a[2]) / h, 0, 1), px = i.a[0] + (i.b[0] - i.a[0]) * k, py = i.a[1] + (i.b[1] - i.a[1]) * k, d = hypot(px - x, py - y); if (z < i.a[2] - 3 || z > i.b[2] + 1.5 || d > bd) continue; const top = z > i.b[2] - 2; if (!top && (px - x) * dx + (py - y) * dy < d * .4) continue; best = i; bd = d; } return best; },
    get size() { return any; } }; })();

/** top(x, y, z): height of ground, water, streets and houses; solid(x, y, z): something stands there; me: { x, y, z (his eyes), yaw, pitch, fly }; keys, stick: what is pressed */
export async function createPlayer({ scene, camera, canvas, top, solid = () => false, solids = () => [], collisions = null, me, keys, stick, land, sky, renderer, year = 1928, phone = false, hud = () => null }) {
  await loadPeople(); const root = new THREE.Group(); root.scale.setScalar(FEET); root.name = 'player'; scene.add(root);
  const near = createNear(solids);
  // what he stands on: the drawn floor where there is one, else the height the land and the parts of the city give
  const under = (x, y, z) => { const h = max(near.top(x, y, z), climbs.top(x, y, z)), base = top(x, y, z); return h > base - 1.3 ? h : base; };
  /** the same for his whole body: a hand rail or a pipe is no floor to walk on, and he does not fall between two open steps */
  const ROUND = [[.45, 0], [-.45, 0], [0, .45], [0, -.45]];
  const floorAt = (x, y, z) => { let h = under(x, y, z);
    for (let k = 0; k < 4 && h > z + .3; k++) { let n = 0; for (const [i, j] of ROUND) if (abs(under(x + i, y + j, h + .6) - h) < 1.2) n++; if (n > 2) break; const low = max(near.top(x, y, h - .06, 0), climbs.top(x, y, h - .06, 0)), base = top(x, y, z); h = low > base - 1.3 ? low : base; if (h <= base) break; }
    if (h < z - .45) { let best = h, n = 0; for (const [i, j] of ROUND) { const q = under(x + i, y + j, z - .85); if (q > z - .9) { n++; best = max(best, q); } } if (n) h = best; }
    return h; };
  const man = new Figure({ ground: (x, z) => under(x * FEET, -z * FEET, P.z + .1) / FEET, shade: true }); root.add(man.group); man.wear(year >= 1850 ? 'fedora' : 'slouch'); if (year < 1850) man.dress('homespun');
  const P = { x: me.x, y: me.y, z: me.z - EYE, vx: 0, vy: 0, vz: 0, speed: 0, heading: 0, state: 'ground', t: 0, idle: 0, crouch: false, on: false, first: false };
  man.group.visible = false;

  /* ============ Moving ====================================================================================================== */
  const blocked = (x, y, z) => solid(x, y, z + EYE);
  /** a step from where he is; slides along what is in the way */
  function carry(dx, dy) { let nx = P.x + dx, ny = P.y + dy; if (collisions?.size) { const s = collisions.slide(P.x, P.y, nx, ny, { z: P.z, radius: WIDE, height: P.crouch ? 3.6 : 5.8, step: 1.6, speed: P.speed }); nx = s.x; ny = s.y; }
    if (near.ready) { const q = near.push(nx, ny, P.z + 1.65, P.z + (P.crouch ? 3.6 : 5.7), WIDE); nx = q.x; ny = q.y; }
    const free = !blocked(P.x, P.y, P.z), r = WIDE * .7, hit = (x, y, ax, ay) => blocked(x + ax * r, y + ay * r, P.z); let stuck = 0; if (free && hit(nx, P.y, sign(nx - P.x), 0)) { nx = P.x; stuck |= 1; } if (free && hit(nx, ny, 0, sign(ny - P.y))) { ny = P.y; stuck |= 2; } P.x = nx; P.y = ny; return stuck; }
  const say = (name, o) => { man.go(name, o); P.t = 0; };
  const change = s => { P.state = s; P.t = 0; };

  function walk(dt, wish, want) {      // wish: heading he wants, want: feet a second
    const off = wish === null ? 0 : swing(P.heading, wish), slow = P.speed < 2.5; let goal = want;
    if (wish !== null) { const sharp = abs(off) > 1.9; if (sharp && P.speed > 7) goal = 1.5; else if (sharp && !slow) goal = min(goal, 3); const rate = slow ? 11 : mix(9.5, 5.2, clamp((P.speed - 4) / 11, 0, 1)), turn = clamp(off * 9, -rate, rate); P.spin = mix(P.spin || 0, turn, 1 - exp(-dt * 16)); } else P.spin = (P.spin || 0) * exp(-dt * 14);
    P.heading += P.spin * dt; const was = P.speed, quick = goal > P.speed ? (goal > 7 ? 17 : 14) : goal > .5 ? 26 : was > 9 ? 17 : 20; P.speed += clamp(goal - P.speed, -quick * dt, quick * dt); const gain = (P.speed - was) / max(dt, 1e-4);
    // a hill takes the pace off
    const a = 1.2, hx = sin(P.heading), hy = -cos(P.heading), rise = clamp((under(P.x + hx * a, P.y + hy * a, P.z + 1) - under(P.x, P.y, P.z + .5)) / a, -1.2, 1.2), pace = P.speed / (1 + max(0, rise) * .75 + max(0, -rise) * .2);
    P.vx = hx * pace; P.vy = hy * pace; const x0 = P.x, y0 = P.y; carry(P.vx * dt, P.vy * dt); const real = hypot(P.x - x0, P.y - y0) / max(dt, 1e-4); if (real < pace * .5) P.speed = max(min(P.speed, real * 1.6), want > 1 ? .9 : 0);
    man.wants.lean = clamp(gain / G * .55 + (P.speed > 9 ? .03 : 0) + rise * .16, -.22, .30); man.wants.side = clamp(-P.speed * P.spin / G * .75, -.30, .30);
    if (P.speed > .35) land.tracks?.walk?.('me', P.x, P.y, atan2(P.vy, P.vx), P.z); }

  const IDLE = ['look1', 'look2', 'look3', 'dust', 'hat', 'scratch', 'stretch'];
  function onGround(dt, wish, want) {
    if (P.busy) { P.busy -= dt; if (P.busy > 0 && !(want > 1 && P.busy < .25)) { wish = P.steer ? wish : null; want = P.steer ? min(want, P.steer) : 0; } else P.busy = 0; }
    walk(dt, wish, want); const g = floorAt(P.x, P.y, P.z), more = P.speed > 1 ? floorAt(P.x + sin(P.heading) * .9, P.y - cos(P.heading) * .9, P.z) : g, dz = g - P.z > -2.2 && more > g ? (g + min(more, g + 1)) / 2 - P.z : g - P.z;
    if (dz < -2.2) { P.vz = 0; change('air'); say(P.speed > 8 ? 'leap' : 'fall', { from: P.speed > 8 ? .2 : 0, half: .1 }); return; }
    P.z += dz * (1 - exp(-dt * (abs(dz) > .2 ? 13 : 22)));      // steps are taken by the legs, the body glides over them
    const moving = P.speed > .5, now = man.play.name; man.speed = P.speed / FEET;
    if (P.crouch) { if (!['crouch', 'crouchIn'].includes(now) && !moving) say('crouchIn', { from: .5, rate: 2.2, half: .1, then: () => say('crouch') }); man.squat = 1; } else man.squat = 0;
    if (!P.busy) { if (moving && now !== 'gait') { man.speed = max(man.speed, .5); say('gait', { half: P.speed > 6 ? .07 : .1 }); P.idle = 0; } else if (!moving && now === 'gait') { say('stand', { from: 'match', half: .13 }); P.idle = 0; }
      if (!moving && !P.crouch) { P.idle += dt; if (P.idle > 9 && now.startsWith('stand')) { P.idle = 0; say(IDLE[Math.random() * IDLE.length | 0], { half: .18, then: () => say(Math.random() < .5 ? 'stand' : 'stand2', { half: .2 }) }); } } } }

  function jump() { if (P.state !== 'ground' || P.jumpWait > 0) return; const run = P.speed > 8, L = ladderAhead(); if (L) return grab(L); const e = edgeAhead(); if (e) return e.high > 4 || e.deep ? pullUp(e, e.high < 3 ? .42 : 0) : over(e); P.vz = run ? 13.2 : P.speed > 2 ? 13.6 : 15; change('air'); man.floating = true; say(run || P.speed > 3 ? 'leap' : 'hop', { from: run ? 0 : .06, half: .045 }); P.z += .05; }
  function inAir(dt, wish, want) { man.floating = true; P.vz -= G * dt; const z0 = P.z; P.z += P.vz * dt; if (wish !== null) { const k = 6 * dt; P.vx += sin(wish) * k * min(1, want / 8); P.vy -= cos(wish) * k * min(1, want / 8); P.heading += clamp(swing(P.heading, wish), -1, 1) * dt * 2.2; } carry(P.vx * dt, P.vy * dt); man.wants.lean = 0; man.wants.side = 0;
    if (P.vz < -16 && man.play.name !== 'fall' && P.t > .3) say('fall', { half: .16 });
    const g = under(P.x, P.y, max(z0, P.z) + (P.vz < 0 ? .3 : -1)); if (P.vz < 0 && P.z <= g) { const hard = -P.vz; P.z = g; man.floating = false; man.base = undefined; P.speed = hypot(P.vx, P.vy); P.jumpWait = .12; change('ground');
      if (hard > 27) { P.speed = max(P.speed, 8); P.busy = .92; P.steer = 13; say('roll', { half: .05, rate: 1.08, then: () => say(P.speed > 1 ? 'gait' : 'stand') }); P.speed = min(P.speed, 13); }
      else if (P.speed > 5 && want > 2) { man.speed = P.speed / FEET; man.sink.v = -hard * .055; say('gait', { half: .06 }); }
      else { P.speed *= .3; P.busy = .38; P.steer = 0; say('land', { from: hard > 18 ? 0 : .09, rate: hard > 18 ? 1 : 1.5, half: .05, then: () => say('stand', { from: 'match', half: .12 }) }); } } }

  /* ============ Climbing ==================================================================================================== */
  const ladderAhead = () => climbs.ladder(P.x, P.y, P.z, sin(P.heading), -cos(P.heading));
  /** something in front whose top hands can reach: { x, y, z, high, nx, ny } */
  function edgeAhead() { const hx = sin(P.heading), hy = -cos(P.heading); let r = null; for (const h of [.9, 1.8, 2.7, 3.6, 4.6, 5.8, 7]) { const q = near.ray(P.x, P.y, P.z + h, hx, hy, 0, 3.6), c = collisions?.size && collisions.ray(P.x, P.y, P.z + h, hx, hy, 0, 3.6); for (const e of [q, c]) if (e && (!r || e.t < r.t - .3)) r = e; } if (!r) return null; const l = hypot(r.nx, r.ny); if (l < .5) return null; const nx = r.nx / l, ny = r.ny / l; if (nx * hx + ny * hy > -.5) return null;
    // the top of it, and how deep it is
    let z = -1e9, thick = 0; for (const d of [.12, .35, .7]) z = max(z, under(r.x - nx * d, r.y - ny * d, P.z + 6.6)); if (r.id !== undefined) z = max(z, topOf(collisions.get(r.id), r)); const high = z - P.z; if (high < 1.6 || high > 8.4) return null; for (let d = .2; d < 3; d += .3) if (under(r.x - nx * d, r.y - ny * d, z) > z - .5) thick = d; return { x: r.x, y: r.y, z, high, nx, ny, thick: max(.4, thick), deep: thick > 2.2 }; }
  const topOf = (c, q) => { let best = -1e9; for (const s of c.segs) { const u = clamp(((q.x - s.ax) * s.ux + (q.y - s.ay) * s.uy) / (s.L || 1), 0, 1); best = max(best, mix(s.hi0, s.hi1, u)); } return best; };

  function grab(L) { const dx = L.b[0] - L.a[0], dy = L.b[1] - L.a[1], dz = L.b[2] - L.a[2], len = hypot(dx, dy, dz), n = L.face ? [...L.face] : [sin(P.heading) * -1, cos(P.heading)], nl = hypot(...n); n[0] /= nl; n[1] /= nl; const rung = L.rung || 1; P.L = { L, len, up: [dx / len, dy / len, dz / len], n, rung, s: clamp((P.z - L.a[2]) / dz * len, 0, len), v: 0 };
    if (P.z > L.b[2] - 2) P.L.s = len - 3.2; P.speed = 0; P.vx = P.vy = P.vz = 0; man.floating = true; man.wants.lean = man.wants.side = 0; change('ladder'); P.from = [P.x, P.y, P.z, P.heading]; say('stand', { half: .12 }); }
  /** hands and feet take the rungs in turn: left hand with right foot, two rungs at a time */
  function onLadder(dt, f, run) { const l = P.L, { L, up, n, rung, len } = l, stand = 1.30; const v = f > .2 ? (run ? 5.2 : 3.1) : f < -.2 ? (run ? -6.5 : -3.3) : 0; l.v += clamp(v - l.v, -14 * dt, 14 * dt); l.s = clamp(l.s + l.v * dt, 0, len); const s = l.s, k = min(1, P.t / .28), on = k * k * (3 - 2 * k);
    const at = (h, out, side = 0) => [L.a[0] + up[0] * h + n[0] * out - n[1] * side, L.a[1] + up[1] * h + n[1] * out + n[0] * side, L.a[2] + up[2] * h], b = at(s, stand), face = atan2(-n[0], n[1]);
    P.x = mix(P.from[0], b[0], on); P.y = mix(P.from[1], b[1], on); P.z = mix(P.from[2], b[2], on); P.heading = P.from[3] + swing(P.from[3], face) * on;
    // one arm and the other leg move together; each holds a rung for two thirds of the cycle
    const cyc = s / (2 * rung), limb = (shift, base) => { const c = cyc + shift, i = floor(c), u = c - i, w = step(u, .0, .42); return { h: (i + w) * 2 * rung + base, lift: sin(PI * clamp(u / .42, 0, 1)) }; };
    const c = cos(-P.heading), sn = sin(-P.heading), mine = p => { const X = (p[0] - P.x) / FEET, Y = (p[2] - P.z) / FEET, Z = -(p[1] - P.y) / FEET; return V(X * c + Z * sn, Y, -X * sn + Z * c); }, near = h => Math.round(h / rung) * rung, half = min(.62, (L.width || 1.4) * .36);
    const hand = (k, shift) => { const q = limb(shift, near(5.2)), o = k === 'L' ? 1 : -1; const g = mine(at(clamp(q.h - (shift ? rung : 0), 1, len + (L.over ? 2.6 : -.1)), .10 + q.lift * .35, -o * half)); g.y -= .02; return { at: g, pole: V(o * .8, -.9, -.35), grip: .95 - q.lift * .6, turn: handOnRung[k], half: .05 }; };
    man.hands.L = hand('L', 0); man.hands.R = hand('R', .5); const foot = (k, shift) => { const q = limb(shift, near(1.0) - rung), o = k === 'L' ? 1 : -1, g = mine(at(max(0, q.h - (shift ? rung : 0)) + .02, .34 + q.lift * .30, -o * half * .75)); g.y += .102; g.z -= .06; return g; };
    man.rungs = { L: foot('L', .5), R: foot('R', 0), w: on }; man.hang = { hip: V(0, .86 + .01 * sin(cyc * 4 * PI), .04), sway: sin(cyc * 2 * PI) * .035 };
    if (l.s >= len - 3 && f > .2 && L.over !== false && P.t > .3) return offTop(L); if (l.s <= .05 && f < -.2) return letGo(false); if (keys.Space && P.t > .4) return letGo(true); }
  const handOnRung = { L: Q().setFromEuler(new THREE.Euler(-1.35, .25, .75, 'YXZ')), R: Q().setFromEuler(new THREE.Euler(-1.35, -.25, -.75, 'YXZ')) };
  function clearHands() { man.hands.L = man.hands.R = null; man.rungs = man.hang = null; }
  function letGo(push) { clearHands(); const n = P.L.n; P.L = null; if (push) { P.vx = n[0] * 6; P.vy = n[1] * 6; P.vz = 5; change('air'); say('fall', { half: .1 }); } else { man.floating = false; change('ground'); say('stand', { half: .12 }); } }
  function offTop(L) { const n = P.L.n; clearHands(); P.L = null; pullUp({ x: L.b[0], y: L.b[1], z: L.b[2], nx: n[0], ny: n[1], high: 3.4 }, .28); }
  /** up over an edge: hands stay on it while the body comes over */
  function pullUp(e, from = 0) { const face = atan2(-e.nx, e.ny); P.edge = { ...e, from: [P.x, P.y, P.z, P.heading], start: from, time: (1.15 - from) / 1.05 }; P.speed = 0; P.vx = P.vy = P.vz = 0; change('edge'); man.floating = true; P.edge.face = face; say('heave', { from, rate: 1.05, half: .08 }); }
  function onEdge(dt) { const e = P.edge, u = clamp(P.t / e.time, 0, 1), t = e.start + P.t * 1.05, turn = step(P.t, 0, .22), rise = step(t, .10, .74), fwd = step(t, .42, 1.12), inx = -e.nx, iny = -e.ny, sx = e.x + e.nx * 1.25, sy = e.y + e.ny * 1.25, ex = e.x + inx * 1.5, ey = e.y + iny * 1.5; P.heading = e.from[3] + swing(e.from[3], e.face) * turn;
    P.x = mix(mix(e.from[0], sx, turn), ex, fwd); P.y = mix(mix(e.from[1], sy, turn), ey, fwd); P.z = mix(e.from[2], e.z, rise) + .5 * sin(PI * rise) * .3; const w = 1 - step(t, .70, .92); if (w > .02) { const c = cos(-P.heading), s = sin(-P.heading), put = o => { const X = (e.x + inx * .28 - iny * o * .85 - P.x) / FEET, Z = -(e.y + iny * .28 + inx * o * .85 - P.y) / FEET; return { at: V(X * c + Z * s, (e.z - P.z) / FEET + .035, -X * s + Z * c), turn: flat[o > 0 ? 'L' : 'R'], pole: V(o, .1, -.7), grip: .12, half: .05 }; }; man.hands.L = put(1); man.hands.R = put(-1); } else clearHands();
    if (u >= 1) { clearHands(); P.z = e.z; man.floating = false; man.base = undefined; change('ground'); P.speed = 0; say('stand', { from: 'match', half: .1 }); } }
  const flat = { L: Q().setFromEuler(new THREE.Euler(-1.45, 0, .75, 'YXZ')), R: Q().setFromEuler(new THREE.Euler(-1.45, 0, -.75, 'YXZ')) };
  /** over a low wall or rail with one hand on it, without losing the run */
  function over(e) { const face = atan2(-e.nx, e.ny), far = e.thick + 3.4, land = under(e.x - e.nx * far, e.y - e.ny * far, e.z); P.hop = { ...e, from: [P.x, P.y, P.z, P.heading], to: [e.x - e.nx * far, e.y - e.ny * far, max(land, P.z - 4)], face, time: .62 }; change('vault'); man.floating = true; say('vault', { half: .06, rate: 1 }); }
  function vaulting() { const h = P.hop, u = clamp(P.t / h.time, 0, 1), peak = h.z + .15 - 2.6; P.x = mix(h.from[0], h.to[0], u); P.y = mix(h.from[1], h.to[1], u); const arc = min(1, 1.6 * sin(PI * min(1, u * 1.08)) ** 1.1); P.z = max(mix(h.from[2], h.to[2], step(u, .2, 1)), mix(h.from[2], peak, arc)); P.heading = h.from[3] + swing(h.from[3], h.face) * step(P.t, 0, .2); if (u > .22 && u < .66) { const c = cos(-P.heading), s = sin(-P.heading), X = (h.x - h.nx * h.thick * .5 + h.ny * 1.1 - P.x) / FEET, Z = -(h.y - h.ny * h.thick * .5 - h.nx * 1.1 - P.y) / FEET; man.hands.L = { at: V(X * c + Z * s, (h.z - P.z) / FEET + .04, -X * s + Z * c), turn: flat.L, grip: .1, half: .03 }; } else man.hands.L = null;
    if (u >= 1) { man.hands.L = null; P.speed = max(P.speed, 7); P.vx = -h.nx * P.speed; P.vy = -h.ny * P.speed; const g = under(P.x, P.y, P.z + .5); if (P.z - g > 1) { P.vz = -4; change('air'); say('fall', { half: .1 }); } else { man.floating = false; man.base = undefined; change('ground'); man.speed = P.speed / FEET; say('gait', { half: .07 }); } } }

  /* ============ Camera ====================================================================================================== */
  const eye = { x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, z: { x: 0, v: 0 }, far: { x: 9.5, v: 0 }, side: { x: .8, v: 0 }, fresh: true };
  function look(dt) { const c = eye, h = P.state === 'ladder' ? 5.2 : P.crouch ? 4.3 : 6.0; if (c.fresh || hypot(c.x.x - P.x, c.y.x - P.y) > 40) { c.x.x = P.x; c.y.x = P.y; c.z.x = P.z + h; c.x.v = c.y.v = c.z.v = 0; c.fresh = false; }
    ease(c.x, P.x + P.vx * .02, .055, dt); ease(c.y, P.y + P.vy * .02, .055, dt); ease(c.z, P.z + h, P.state === 'air' ? .16 : .085, dt);
    const tall = camera.aspect < .8 ? 1.18 : 1, want = (P.aim ? 5.6 : P.speed > 9 ? 13 : 11.4) * tall; ease(c.side, P.aim ? 1.75 : .85, .14, dt);
    const a = me.yaw * rad, p = clamp(me.pitch, -62, 55) * rad, fx = sin(a) * cos(p), fy = cos(a) * cos(p), fz = sin(p), px = c.x.x + cos(a) * c.side.x, py = c.y.x - sin(a) * c.side.x, pz = c.z.x;
    // walls, slopes and ceilings push the camera in at once and let it out slowly
    let free = want; { const q = near.ray(px, py, pz, -fx, -fy, -fz, want + .6); if (q) free = min(free, max(1.2, q.t - .45)); } if (collisions?.size) { const q = collisions.ray(px, py, pz, -fx, -fy, -fz, want + .6); if (q) free = min(free, max(1.2, q.t - .5)); } for (let d = 1.4; d < free; d += .7) { const x = px - fx * d, y = py - fy * d, z = pz - fz * d; if (blocked(x, y, z - EYE) || z < top(x, y, z) + .7) { free = max(1.2, d - .8); break; } }
    if (free < c.far.x) { c.far.x = mix(c.far.x, free, 1 - exp(-dt * 24)); c.far.v = 0; } else ease(c.far, free, .22, dt); const d = c.far.x; camera.position.set(px - fx * d, pz - fz * d, -(py - fy * d)); camera.rotation.set(p, -a, 0, 'YXZ'); man.group.visible = d > 1.6; c.d = d; shadow.update(renderer);
    // down from the air, out of the cab: the eye glides to its place behind him instead of jumping
    if (glide.t < glide.T) { const k = step((glide.t += dt) / glide.T, 0, 1); camera.position.lerpVectors(glide.from, camera.position, k); if (hypot(camera.position.x - c.x.x, camera.position.z + c.y.x, camera.position.y - c.z.x) < 1.8) man.group.visible = false; /* never from inside his own head */ } }
  const glide = { from: V(), t: 1, T: 0 }, glideFrom = () => { const d = hypot(camera.position.x - P.x, camera.position.z + P.y), up = camera.position.y - P.z; if (d < 60 && up > 0 && up < 2500) { glide.from.copy(camera.position); glide.t = 0; glide.T = clamp(.45 + up / 130, .5, 2.8); } };

  /* ============ Shadow ====================================================================================================== */
  // The fast picture has no sun shadows, so he brings his own: his outline seen from the sun, laid on a small sheet that follows the ground, steps and curbs.
  // Where a house already shades the street it is left out, and close to the soles there is always a soft dark spot.
  const shadow = (() => { const u = land.gpu?.uniforms; if (!u) return { update() {} }; const N = 256, T = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false }), view = new THREE.OrthographicCamera(-1.25, 1.25, 1.25, -1.25, .1, 12), S = new THREE.Scene(), inner = new THREE.Group(), black = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }); S.add(inner); S.matrixWorldAutoUpdate = true;
    for (const m of man.meshes) if (m.material.name !== 'hair') { const c = new THREE.SkinnedMesh(m.geometry, black); c.bindMode = 'detached'; c.bindMatrixInverse.identity(); c.skeleton = m.skeleton; c.frustumCulled = false; inner.add(c); }
    const X = 11, Y = 25, g = new THREE.BufferGeometry(), pos = new Float32Array(X * Y * 3), idx = []; for (let j = 0; j + 1 < Y; j++) for (let i = 0; i + 1 < X; i++) { const a = j * X + i; idx.push(a, a + 1, a + X, a + 1, a + X + 1, a + X); } g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    const own = { tMan: { value: T.texture }, toSun: { value: new THREE.Matrix4() }, foot1: { value: V() }, foot2: { value: V() }, stand: { value: V() }, down: { value: 1 } }, m = new THREE.ShaderMaterial({ uniforms: { ...u, ...own }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      vertexShader: 'varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 w; uniform sampler2D tMan; uniform mat4 toSun; uniform vec3 foot1, foot2, stand, ambUp, sunColor, sunDir; uniform float down; ${land.gpu.hazePars}
        float man(vec2 u){ vec2 e = abs(u - .5); return max(e.x, e.y) > .495 ? 0. : textureLod(tMan, u, 0.).r; }
        void main(){ vec2 c = (toSun * vec4(w, 1.)).xy; float far = distance(w, stand), r = (.0016 + far * .0011), a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283, s = 0.; for (int i = 0; i < 9; i++) { float k = sqrt((float(i) + .5) / 9.) * r, b = a + float(i) * 2.39996; s += man(c + k * vec2(cos(b), sin(b))); } s /= 9.;
          s *= 1. - smoothstep(13., 17., far); vec3 sky = 3.1416 * ambUp, sun = sunColor * max(sunDir.y, 0.) * lightAt(w); vec3 k = mix(vec3(1.), sky / (sky + sun + 1e-6), s);
          vec2 p = w.xz - foot1.xz, q = w.xz - foot2.xz; float ao = .62 * exp(-dot(p, p) * 5.5) * exp(-max(foot1.y - w.y, 0.) * 2.2) + .62 * exp(-dot(q, q) * 5.5) * exp(-max(foot2.y - w.y, 0.) * 2.2) + .26 * exp(-dot(w.xz - stand.xz, w.xz - stand.xz) * .55) * exp(-max(stand.y - w.y, 0.) * .5); gl_FragColor = vec4(k * (1. - min(ao, .8)), 1.); }` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'player shadow'; scene.add(mesh); const memo = new Map(), high = (x, y) => { const i = Math.round(x * 2), j = Math.round(y * 2), k = i * 1048576 + j; let h = memo.get(k); if (h === undefined || h[1] < P.t0 - 6) { if (memo.size > 6000) memo.clear(); h = [under(i / 2, j / 2, P.z + .6), P.t0]; memo.set(k, h); } return h[0]; };
    const d = V(), at = V(), B = new THREE.Matrix4().makeTranslation(.5, .5, 0).multiply(new THREE.Matrix4().makeScale(.5, .5, 1)); 
    return { mesh, update(r) { mesh.visible = man.group.visible; if (!mesh.visible) return; d.copy(u.sunDir.value).normalize(); const y = max(d.y, .16), flat = hypot(d.x, d.z) || 1, long = min(15.5, 6 * flat / y + 2.6), ax = -d.x / flat, az = -d.z / flat;
      // the sheet: from a little behind his feet out to where his hat's shadow falls
      const cx = Math.round(P.x * 4) / 4, cy = Math.round(P.y * 4) / 4; for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) { const k = (j / (Y - 1)) * (long + 2.4) - 2.4, w = (i / (X - 1) - .5) * 5.6, x = cx + ax * k - az * w, z = -cy + az * k + ax * w, o = (j * X + i) * 3; pos[o] = x; pos[o + 1] = high(x, -z) + .05; pos[o + 2] = z; } g.attributes.position.needsUpdate = true;
      inner.position.copy(man.x); inner.rotation.y = man.heading; at.copy(man.x); at.y += .92; view.position.copy(at).addScaledVector(d, 6); view.up.set(0, 1, 0); view.lookAt(at); view.updateMatrixWorld(); own.toSun.value.copy(B).multiply(view.projectionMatrix).multiply(view.matrixWorldInverse).multiply(new THREE.Matrix4().makeScale(1 / FEET, 1 / FEET, 1 / FEET));
      own.stand.value.set(P.x, P.z, -P.y); for (const [k, v] of [['L', own.foot1.value], ['R', own.foot2.value]]) man.where(k + '_Toe0', v).multiplyScalar(FEET);
      const was = r.getRenderTarget(), auto = r.autoClear, col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.setRenderTarget(T); r.setClearColor(0, 1); r.autoClear = true; r.clear(); r.render(S, view); r.setRenderTarget(was); r.autoClear = auto; r.setClearColor(col, al); } }; })();

  /* ============ Every frame ================================================================================================= */
  /** f, s: forward and to the right, -1..1; run: Shift. The game calls this while he walks */
  function update(dt, f, s, run) { if (!P.on) enter(); if (hypot(me.x - P.x, me.y - P.y) > 30) enter();      // somebody put him elsewhere
    const thumb = stick.x || stick.y, m = min(1, hypot(f, s)), wish = m > .08 ? PI - (me.yaw * rad + atan2(s, f)) : null, want = wish === null ? 0 : thumb ? (m < .78 ? m / .78 * 5.6 : mix(8, RUN, (m - .78) / .22)) : run ? RUN : WALK; P.t += dt; near.update(P.x, P.y, dt); P.jumpWait = max(0, (P.jumpWait || 0) - dt);
    for (let left = dt; left > 1e-5;) { const d = min(left, 1 / 40); left -= d; if (P.state === 'ground') onGround(d, wish, P.crouch ? min(want, 3.2) : want); else if (P.state === 'air') inAir(d, wish, want); else if (P.state === 'ladder') onLadder(d, f, run); else if (P.state === 'edge') onEdge(d); else if (P.state === 'vault') vaulting(d); }
    if (P.state === 'ground' && wish !== null && m > .5 && climbs.size) { const L = ladderAhead(); if (L && abs(swing(P.heading, atan2(-(L.face?.[0] ?? 0), L.face?.[1] ?? 0))) < .8 && P.z < L.b[2] - 2) grab(L); }
    man.x.set(P.x / FEET, P.z / FEET, -P.y / FEET); man.heading = P.heading;
    // his head follows where you look
    const see = swing(P.heading, PI - me.yaw * rad), calm = P.state === 'ground' && !P.busy; man.wants.head = calm && abs(see) < 2.0 ? clamp(see, -1.15, 1.15) : 0; man.wants.nod = calm ? clamp(-me.pitch * rad * .5, -.35, .35) : 0;
    P.t0 = (P.t0 || 0) + dt; man.update(dt); me.x = P.x; me.y = P.y; me.z = P.z + EYE; me.vx = P.vx; me.vy = P.vy; }
  function enter() { P.x = me.x; P.y = me.y; near.update(P.x, P.y, 9); P.z = under(me.x, me.y, me.z - EYE + 1); if (!isFinite(P.z)) P.z = me.z - EYE; P.speed = P.vx = P.vy = P.vz = 0; P.heading = PI - me.yaw * rad; change('ground'); clearHands(); P.busy = 0; man.floating = false; man.base = undefined; man.feet.L.on = man.feet.R.on = false; say('stand'); man.first = true; P.on = true; eye.fresh = true; glideFrom(); }
  function leave() { if (P.on && me.fly) { me.x = camera.position.x; me.y = -camera.position.z; me.z = max(me.z, camera.position.y); } P.on = false; man.group.visible = false; if (shadow.mesh) shadow.mesh.visible = false; }

  addEventListener('keydown', e => { if (!P.on || e.repeat || e.target.tagName === 'SELECT') return; if (e.code === 'Space') jump(); else if (e.code === 'KeyZ' || e.code === 'KeyC') { P.crouch = !P.crouch; if (!P.crouch && man.play.name.startsWith('crouch')) say('crouchOut', { from: 2.2, rate: 2, half: .1, then: () => say('stand') }); } else if (e.code === 'KeyV') P.first = !P.first; });

  return { P, man, near, climbs, root, update, look, leave, jump, get on() { return P.on; }, get seen() { return P.on && !P.first; } };
}

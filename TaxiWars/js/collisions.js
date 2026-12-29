// Collisions: the one list of walls, stone handrails, posts and edges, for people, cars, bullets and the camera.
// Sections: 1 the list, 2 walking and driving into things, 3 rays, 4 damage, 5 debris that flies off broken stone.
//
//   add({ kind, line, z0, z1, thick, strength, tough, top, floor, onBreak, onHurt, data }) -> id
//     kind      'wall' | 'rail' | 'post' | 'edge' | any word of yours
//     line      [[x, y], ...] feet, x east, y north. One point = a round post of radius thick / 2.
//     z0, z1    foot and top. A number, or one number for each point of the line (a sloping rail).
//     thick     feet, across the line (default 1)
//     strength  speed in ft/s at which a cab goes through (default Infinity: never)
//     tough     damage it can take before it breaks (default from strength)
//     top       true: flat on top and wide enough to stand on
//   remove(id)            get(id)
//   hit(x0, y0, x1, y1, { z, radius, height, step, speed }) -> null or the FIRST thing a round body meets on its way
//     { id, t, x, y, nx, ny, z0, z1, thick, top, kind, breaks }   x, y: where the body's middle stops; n points away from the wall.
//     It changes nothing. If `breaks` is true, call break(id, { ... }) and drive on, slower.
//     Things whose top is not more than `step` (default .5) above z are no obstacle.
//   slide(x0, y0, x1, y1, o) -> { x, y, hits: [...] }     the same, but the body slides along walls (three contacts at most)
//   ray(x, y, z, dx, dy, dz, max) -> null or { t, x, y, z, nx, ny, nz, id, kind }
//   hurt(id, { x, y, z, nx, ny, nz, power }) -> true when that broke it. A bullet has power 1, a grenade 60.
//   break(id, { x, y, z, vx, vy, power })                  breaks it now: takes it off the list, then calls its onBreak
//   near(x, y, r) -> [records]                             for the minimap and for ducking behind things
//   version               goes up with every change

const CELL = 32, key = (i, j) => (i + 4096) * 8192 + (j + 4096), clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function makeCollisions() {
  const recs = new Map(), grid = new Map(); let next = 1, stamp = 0;
  const api = { version: 0, get size() { return recs.size; } };
  const at = (z, i) => Array.isArray(z) ? z[Math.min(i, z.length - 1)] : z;

  /* ---------- 1 the list ---------- */
  const cells = (s, f) => { const m = s.h, i0 = Math.floor((Math.min(s.ax, s.bx) - m) / CELL), i1 = Math.floor((Math.max(s.ax, s.bx) + m) / CELL), j0 = Math.floor((Math.min(s.ay, s.by) - m) / CELL), j1 = Math.floor((Math.max(s.ay, s.by) + m) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) f(key(i, j)); };
  api.add = o => {
    const P = o.line, id = next++, thick = o.thick ?? 1, strength = o.strength ?? Infinity;
    const r = { id, kind: o.kind || 'wall', thick, strength, tough: o.tough ?? (isFinite(strength) ? strength * 1.2 : Infinity), top: !!o.top, onBreak: o.onBreak, onHurt: o.onHurt, data: o.data, hurt: 0, segs: [] };
    for (let i = 0, n = Math.max(1, P.length - 1); i < n; i++) {
      const a = P[i], b = P[Math.min(i + 1, P.length - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-4 && P.length > 1) continue;
      const s = { r, ax: a[0], ay: a[1], bx: b[0], by: b[1], L, ux: L ? (b[0] - a[0]) / L : 1, uy: L ? (b[1] - a[1]) / L : 0, h: thick / 2, lo0: at(o.z0 ?? -1e9, i), lo1: at(o.z0 ?? -1e9, i + 1), hi0: at(o.z1 ?? 1e9, i), hi1: at(o.z1 ?? 1e9, i + 1), post: P.length === 1, seen: 0 };
      r.segs.push(s); cells(s, k => { const c = grid.get(k); if (c) c.push(s); else grid.set(k, [s]); });
    }
    recs.set(id, r); api.version++; return id;
  };
  api.remove = id => { const r = recs.get(id); if (!r) return false; for (const s of r.segs) cells(s, k => { const c = grid.get(k), i = c ? c.indexOf(s) : -1; if (i >= 0) { c[i] = c[c.length - 1]; c.pop(); if (!c.length) grid.delete(k); } }); recs.delete(id); api.version++; return true; };
  api.get = id => recs.get(id) || null;
  const zAt = (s, u) => { const k = s.L ? clamp(u / s.L, 0, 1) : 0; return [s.lo0 + (s.lo1 - s.lo0) * k, s.hi0 + (s.hi1 - s.hi0) * k]; };
  api.near = (x, y, r) => { const out = new Set(); for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) for (const s of grid.get(key(i, j)) || []) out.add(s.r); return [...out]; };

  /* ---------- 2 walking and driving into things ---------- */
  // a round body against the wall's rectangle: in the wall's own directions (u along, v across) the rectangle grown by the radius, with round corners
  const sweep = (s, x0, y0, dx, dy, R) => {
    const px = x0 - s.ax, py = y0 - s.ay, u = px * s.ux + py * s.uy, v = py * s.ux - px * s.uy, du = dx * s.ux + dy * s.uy, dv = dy * s.ux - dx * s.uy, h = s.post ? 0 : s.h; if (s.post) R += s.h;
    const cu = clamp(u, 0, s.L), cv = clamp(v, -h, h), ou = u - cu, ov = v - cv, d2 = ou * ou + ov * ov;
    if (d2 < R * R) { // already touching: the shortest way out, unless the body is leaving by itself
      let nu, nv, push; if (d2 > 1e-9) { const d = Math.sqrt(d2); nu = ou / d; nv = ov / d; push = R - d; } else { const e = [h - v, h + v, u, s.L - u]; let k = 0; for (let i = 1; i < 4; i++) if (e[i] < e[k]) k = i; nu = k === 2 ? -1 : k === 3 ? 1 : 0; nv = k === 0 ? 1 : k === 1 ? -1 : 0; push = e[k] + R; }
      if (du * nu + dv * nv > 1e-9) return null; return { t: 0, u: cu, nu, nv, push }; }
    let best = 2, nu = 0, nv = 0;
    if (dv) { const w = dv > 0 ? -h - R : h + R, t = (w - v) / dv, q = u + du * t; if (t >= 0 && t < best && q >= 0 && q <= s.L) { best = t; nu = 0; nv = dv > 0 ? -1 : 1; } }
    if (du && !s.post) { const w = du > 0 ? -R : s.L + R, t = (w - u) / du, q = v + dv * t; if (t >= 0 && t < best && Math.abs(q) <= h) { best = t; nu = du > 0 ? -1 : 1; nv = 0; } }
    const a = du * du + dv * dv; if (a > 0) for (const eu of s.post ? [0] : [0, s.L]) for (const ev of h ? [-h, h] : [0]) { const mu = u - eu, mv = v - ev, b = mu * du + mv * dv, c = mu * mu + mv * mv - R * R, q = b * b - a * c; if (b >= 0 || q < 0) continue; const t = (-b - Math.sqrt(q)) / a; if (t >= 0 && t < best) { best = t; nu = (mu + du * t) / R; nv = (mv + dv * t) / R; } }
    return best <= 1 ? { t: best, u: clamp(u + du * best, 0, s.L), nu, nv, push: 0 } : null;
  };
  api.hit = (x0, y0, x1, y1, o = {}) => {
    const R = o.radius ?? 1, z = o.z ?? 0, up = z + (o.height ?? 5.9), step = o.step ?? .5, v = o.speed ?? 0, dx = x1 - x0, dy = y1 - y0; stamp++; let B = null, S = null, H = null;
    const i0 = Math.floor((Math.min(x0, x1) - R) / CELL), i1 = Math.floor((Math.max(x0, x1) + R) / CELL), j0 = Math.floor((Math.min(y0, y1) - R) / CELL), j1 = Math.floor((Math.max(y0, y1) + R) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const c = grid.get(key(i, j)); if (c) for (const s of c) { if (s.seen === stamp) continue; s.seen = stamp; if (o.skip?.(s.r)) continue; if (Math.max(s.hi0, s.hi1) <= z + step || Math.min(s.lo0, s.lo1) >= up) continue;
      const h = sweep(s, x0, y0, dx, dy, R); if (!h || B && (h.t > B.t || h.t === B.t && h.push <= B.push)) continue; const q = zAt(s, h.u); if (q[1] <= z + step || q[0] >= up) continue; B = h; S = s; H = q; } }
    if (!B) return null; const nx = B.nu * S.ux - B.nv * S.uy, ny = B.nu * S.uy + B.nv * S.ux, e = 1e-3 + B.push;
    return { id: S.r.id, t: B.t, x: x0 + dx * B.t + nx * e, y: y0 + dy * B.t + ny * e, nx, ny, z0: H[0], z1: H[1], thick: S.r.thick, top: S.r.top, kind: S.r.kind, breaks: v >= S.r.strength };
  };
  api.slide = (x0, y0, x1, y1, o) => { const hits = []; let x = x0, y = y0, tx = x1, ty = y1; for (let k = 0; k < 4; k++) { const h = api.hit(x, y, tx, ty, o); if (!h) return { x: tx, y: ty, hits }; hits.push(h); if (k === 3) return { x: h.x, y: h.y, hits };
      const rx = tx - h.x, ry = ty - h.y, d = Math.min(0, rx * h.nx + ry * h.ny); x = h.x; y = h.y; tx = x + rx - h.nx * d; ty = y + ry - h.ny * d; } return { x, y, hits }; };

  /* ---------- 3 rays ---------- */
  const rayBox = (s, x, y, z, dx, dy, dz, max) => {
    const px = x - s.ax, py = y - s.ay, u = px * s.ux + py * s.uy, v = py * s.ux - px * s.uy, du = dx * s.ux + dy * s.uy, dv = dy * s.ux - dx * s.uy, L = s.post ? s.h : s.L, U0 = s.post ? -s.h : 0; let t0 = 0, t1 = max, n = null;
    const clip = (d, k, m) => { if (k > -1e-12 && k < 1e-12) return d <= 0; const t = -d / k; if (k < 0) { if (t > t0) { t0 = t; n = m; } } else if (t < t1) t1 = t; return t0 <= t1; }; // the inside is where d + k t <= 0
    const g1 = s.L ? (s.hi1 - s.hi0) / s.L : 0, g0 = s.L ? (s.lo1 - s.lo0) / s.L : 0;
    if (!clip(v - s.h, dv, [0, 1, 0]) || !clip(-v - s.h, -dv, [0, -1, 0]) || !clip(u - L, du, [1, 0, 0]) || !clip(U0 - u, -du, [-1, 0, 0]) || !clip(z - s.hi0 - g1 * u, dz - g1 * du, [-g1, 0, 1]) || !clip(s.lo0 + g0 * u - z, g0 * du - dz, [g0, 0, -1])) return null;
    return n ? { t: t0, n } : null; };
  api.ray = (x, y, z, dx, dy, dz, max = 1000, skip = null) => {
    stamp++; let B = null, S = null; let i = Math.floor(x / CELL), j = Math.floor(y / CELL); const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, ti = dx ? CELL / Math.abs(dx) : Infinity, tj = dy ? CELL / Math.abs(dy) : Infinity;
    let ni = dx ? ((dx > 0 ? (i + 1) * CELL : i * CELL) - x) / dx : Infinity, nj = dy ? ((dy > 0 ? (j + 1) * CELL : j * CELL) - y) / dy : Infinity;
    for (let t = 0; t <= max;) { const c = grid.get(key(i, j)); if (c) for (const s of c) { if (s.seen === stamp) continue; s.seen = stamp; if (skip?.(s.r)) continue; const h = rayBox(s, x, y, z, dx, dy, dz, B ? B.t : max); if (h && (!B || h.t < B.t)) { B = h; S = s; } }
      t = Math.min(ni, nj); if (B && B.t <= t) break; if (ni < nj) { i += si; ni += ti; } else { j += sj; nj += tj; } }
    if (!B) return null; const [a, b, c] = B.n, l = Math.hypot(a, b, c); return { t: B.t, x: x + dx * B.t, y: y + dy * B.t, z: z + dz * B.t, nx: (a * S.ux - b * S.uy) / l, ny: (a * S.uy + b * S.ux) / l, nz: c / l, id: S.r.id, kind: S.r.kind }; };

  /* ---------- 4 damage ---------- */
  api.break = (id, how = {}) => { const r = recs.get(id); if (!r) return false; api.remove(id); try { r.onBreak?.({ id, kind: r.kind, data: r.data, ...how }); } catch (e) { console.warn('collisions, onBreak:', e); } return true; };
  // chips add up slowly: a bullet only marks the stone, a grenade or a car close by brings it down
  api.hurt = (id, how = {}) => { const r = recs.get(id); if (!r) return false; const p = how.power ?? 1; r.hurt += p < 10 ? p * .15 : p; if (r.hurt >= r.tough) return api.break(id, how); try { r.onHurt?.({ id, kind: r.kind, data: r.data, ...how }); } catch (e) { console.warn('collisions, onHurt:', e); } return false; };
  /** everything within `radius` of an explosion, weaker with distance; returns how many things broke */
  api.blast = (x, y, z, power = 60, radius = 12) => { let n = 0; for (const r of api.near(x, y, radius)) { let d = 1e9, q = null; for (const s of r.segs) { const u = clamp((x - s.ax) * s.ux + (y - s.ay) * s.uy, 0, s.L), [lo, hi] = zAt(s, u), a = s.ax + s.ux * u, b = s.ay + s.uy * u, c = clamp(z, lo, hi), e = Math.hypot(a - x, b - y, c - z); if (e < d) { d = e; q = [a, b, c]; } } if (d < radius) { const l = d || 1; if (api.hurt(r.id, { x: q[0], y: q[1], z: q[2], nx: (x - q[0]) / l, ny: (y - q[1]) / l, nz: (z - q[2]) / l, vx: (q[0] - x) / l * 25, vy: (q[1] - y) / l * 25, power: power * (1 - d / radius) })) n++; } } return n; };
  return api;
}

export const collisions = makeCollisions();

/* ---------- 5 debris that flies off broken stone ---------- */
// One pool of broken pieces for the whole game. burst({ x, y, z, vx, vy, vz, n, size, spread }): pieces fall, bounce on floor(x, y, z), come to rest and stay a while.
export function makeDebris({ THREE, scene, material, floor, water = -1e9, max = 320, stay = 45 }) {
  const G = [0, 1, 2].map(k => { const g = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), p = g.attributes.position, m = new Map(); // three kinds of broken stone, corners pulled about, flat sides kept
    for (let i = 0; i < p.count; i++) { const id = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(); let q = m.get(id); if (!q) { const h = s => { const v = Math.sin((m.size + 1) * 12.9898 * (k + 1) + s) * 43758.5453; return v - Math.floor(v); }; q = [.7 + .6 * h(1), .55 + .5 * h(2), .7 + .5 * h(3)]; m.set(id, q); } p.setXYZ(i, p.getX(i) * q[0], p.getY(i) * q[1], p.getZ(i) * q[2]); } g.computeVertexNormals(); return g; });
  const mesh = G.map(g => { const m = new THREE.InstancedMesh(g, material, Math.ceil(max / 3)); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); return m; }), P = mesh.map(() => []), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), S = new THREE.Vector3(); let live = false;
  const r = () => Math.random() - .5;
  return { mesh,
    burst({ x, y, z, vx = 0, vy = 0, vz = 6, n = 14, size = .35, spread = 2 }) { for (let i = 0; i < n; i++) { const k = i % 3, L = P[k]; if (L.length >= mesh[k].instanceMatrix.count) L.shift(); const s = size * (.35 + Math.random() ** 2 * 1.6); L.push({ x: x + r() * spread, y: y + r() * spread, z: z + r() * spread * .7, vx: vx * (.5 + Math.random() * .7) + r() * 9, vy: vy * (.5 + Math.random() * .7) + r() * 9, vz: vz * (.3 + Math.random()), a: r() * 6, b: r() * 6, c: r() * 6, wa: r() * 14, wb: r() * 14, s, t: 0, rest: 0 }); } live = true; },
    update(dt) { if (!live) return; dt = Math.min(dt, .05); live = false; for (let k = 0; k < 3; k++) { const L = P[k]; for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.t += dt; if (p.t > stay || p.z < water - 6) { L.splice(i, 1); live = true; continue; } if (!p.rest) { live = true; p.vz -= 32.2 * dt; if (p.z < water) { p.vx *= .9; p.vy *= .9; p.vz = Math.max(p.vz, -4); } p.x += p.vx * dt; p.y += p.vy * dt; const f = floor(p.x, p.y, p.z) + p.s * .45; p.z += p.vz * dt; p.a += p.wa * dt; p.b += p.wb * dt; if (p.z < f && p.vz < 0) { p.z = f; p.vz *= -.28; p.vx *= .55; p.vy *= .55; p.wa *= .5; p.wb *= .5; if (Math.abs(p.vz) < 1.6 && Math.hypot(p.vx, p.vy) < .8) p.rest = 1; } } }
        L.forEach((p, i) => { const q = p.s * Math.min(1, (stay - p.t) / 2); mesh[k].setMatrixAt(i, M.compose(A.set(p.x, p.z, -p.y), Q.setFromEuler(E.set(p.a, p.c, p.b)), S.setScalar(q))); }); mesh[k].count = L.length; mesh[k].instanceMatrix.needsUpdate = true; if (L.length) live = true; } },
    dispose() { for (const m of mesh) { scene.remove(m); m.geometry.dispose(); m.dispose(); } } };
}

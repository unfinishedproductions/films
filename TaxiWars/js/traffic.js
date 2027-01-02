// Cars, trucks and buses of 1928, the street network and their trips.
// Sections (search for the name): Street network | Cars of the city | Streets for traffic | Trips | Traffic, all together

import { mapFile, modelFile, textureFile } from './files.js';
import * as THREE from 'three';

/* ============ Street network ================================================================================================ */
// The streets of 1928 Chicago as one road network for traffic: lanes, turns, places to go and routes between them.
// Project feet: x east, y north, z above city datum. Traffic keeps to the right. No three.js needed. See README.md.
const { PI, abs, min, max, hypot, cos, sin, tan, atan2, floor, ceil, sqrt } = Math, TAU = 2 * PI;
const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };
const MAX_TURN = 142 * PI / 180;   // a sharper turn is never offered
const YARD_R = 17;                 // radius of the drive-in loops

const OLD = { 10: 'brick', 11: 'granite', 12: 'asphalt', 14: 'wood', 15: 'macadam' };
async function createNet({ base = mapFile('traffic/'), waiting = false, read = null } = {}) {
  const open = read || (async f => new Response(new Blob([await (await fetch(base + f)).arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).json());
  const D = await open('net.dat'), M = D.a.length, NN = D.nx.length, A = Int32Array.from(D.a), B = Int32Array.from(D.b);
  const nx = Float32Array.from(D.nx, v => v / 2), ny = Float32Array.from(D.ny, v => v / 2);
  // edge points: P[S[i]] .. P[S[i + 1]] as x, y pairs, ends included; L = length, C = running length at each point
  const S = new Int32Array(M + 1); for (let i = 0; i < M; i++) S[i + 1] = S[i] + D.np[i] + 2;
  const P = new Float32Array(S[M] * 2), C = new Float32Array(S[M]), Z = new Float32Array(S[M]).fill(NaN), L = new Float32Array(M);
  for (let i = 0, q = 0; i < M; i++) {
    let k = S[i], X = D.nx[A[i]], Y = D.ny[A[i]]; P[2 * k] = X / 2; P[2 * k + 1] = Y / 2; k++;
    for (let j = 0; j < D.np[i]; j++, k++) { X += D.pts[q++]; Y += D.pts[q++]; P[2 * k] = X / 2; P[2 * k + 1] = Y / 2; }
    P[2 * k] = nx[B[i]]; P[2 * k + 1] = ny[B[i]];
    for (let j = S[i] + 1; j < S[i + 1]; j++) C[j] = C[j - 1] + hypot(P[2 * j] - P[2 * j - 2], P[2 * j + 1] - P[2 * j - 1]);
    L[i] = C[S[i + 1] - 1];
    const z = D.z[i]; if (z) for (let j = 0; j < z.length; j++) Z[S[i] + j] = z[j] / 10;
  }
  const half = Float32Array.from(D.w, v => v / 2), wait = new Uint8Array(M), rec = new Uint8Array(M); for (const i in D.wait) wait[i] = D.wait[i]; for (const i of D.rec) rec[i] = 1;
  // Market streets of 1928 (market-streets.js): wagons stand at both kerbs, so nobody parks, delivers or drives there: [free half width, lanes each way, from x, to x]; 0 lanes = the whole street is given over to the stalls
  const MARKET = { 'Randolph Street': [13.5, 1, -6786, -5092], 'Fulton Market': [10.5, 1, -5986, -5119] }, free = {}, closed = D.closed || []; /* streets that end at open water in 1928, and the market */
  for (let i = 0; i < M; i++) { const m = MARKET[D.names[D.n[i]]]; if (m && min(nx[A[i]], nx[B[i]]) >= m[2] - 2 && max(nx[A[i]], nx[B[i]]) <= m[3] + 2) { free[i] = m[0]; D.lanes[i] = m[1]; D.park[i] = 0; } }
  const live = i => waiting || !wait[i];
  const at = new Int32Array(NN + 1); for (let i = 0; i < M; i++) if (live(i)) { at[A[i] + 1]++; at[B[i] + 1]++; } for (let i = 0; i < NN; i++) at[i + 1] += at[i];
  // arcs leaving a node. An arc is an edge with a direction: 2 * edge from a to b, 2 * edge + 1 from b to a
  const outs = new Int32Array(at[NN]), fill = at.slice(); for (let i = 0; i < M; i++) if (live(i)) { outs[fill[A[i]]++] = 2 * i; outs[fill[B[i]]++] = 2 * i + 1; }
  const head = arc => arc & 1 ? A[arc >> 1] : B[arc >> 1], tail = arc => arc & 1 ? B[arc >> 1] : A[arc >> 1];

  /** point on an edge at distance s from a: [x, y, z or NaN, heading from a to b] */
  const spot = (i, s) => { let k = S[i] + 1; const e = S[i + 1] - 1; while (k < e && C[k] < s) k++; const t = (s - C[k - 1]) / (C[k] - C[k - 1] || 1), a = 2 * k - 2, b = 2 * k; return [P[a] + (P[b] - P[a]) * t, P[a + 1] + (P[b + 1] - P[a + 1]) * t, Z[k - 1] + (Z[k] - Z[k - 1]) * t, atan2(P[b + 1] - P[a + 1], P[b] - P[a])]; };
  // heading in which an arc leaves its first node, over its first 30 ft
  const lead = new Float32Array(2 * M); for (let i = 0; i < M; i++) { const s = min(30, L[i] / 2), p = spot(i, s), q = spot(i, L[i] - s); lead[2 * i] = atan2(p[1] - ny[A[i]], p[0] - nx[A[i]]); lead[2 * i + 1] = atan2(q[1] - ny[B[i]], q[0] - nx[B[i]]); }
  const bend = (from, to) => wrap(lead[to] - lead[from ^ 1] - PI);      // how far a car turns: left is positive
  // turns too tight for a car (found by check.mjs and packed): never offered either
  const banned = new Set(D.ban || []), allowed = (from, to) => (from ^ 1) !== to && abs(bend(from, to)) < MAX_TURN && !banned.has(from * 131072 + to);

  /** distance of lane k from the center line; lane 0 is the innermost. Kerb parking keeps 7.5 ft */
  const lanes = i => D.lanes[i], offset = (i, k) => { if (D.off[i]) return D.off[i]; const u = free[i] || half[i] - (D.park[i] ? 7.5 : 0); return (k + .5) * u / D.lanes[i]; };

  // --- where the lanes stop short of a crossing, so that every turn has room for its curve
  const trims = new Float32Array(2 * M), done = new Uint8Array(NN);     // trims[arc] = at the arc's first node
  function room(n) {
    if (done[n]) return; done[n] = 1; const m = at[n + 1] - at[n], arcs = outs.subarray(at[n], at[n + 1]);
    for (const a of arcs) {
      const i = a >> 1, ua = lead[a]; let t = 3;
      for (const b of arcs) {
        if (a === b) continue; const j = b >> 1, ub = lead[b], d = abs(wrap(ub - ua)), s = sin(d);
        if (m > 2 && s > .35) t = max(t, (half[j] + half[i] * max(0, cos(d))) / s + 5);
        // both turns between the pair: in on a, out on b, and the other way round
        for (const [p, q] of [[a, b], [b, a]]) {
          const th = wrap(lead[q] - lead[p] - PI); if (abs(th) > MAX_TURN || abs(th) < .06) continue;
          const right = th < 0, ip = p >> 1, iq = q >> 1, op = offset(ip, right ? D.lanes[ip] - 1 : 0), oq = offset(iq, right ? D.lanes[iq] - 1 : 0), R = right ? 19 : 26;
          const px = cos(lead[p]), py = sin(lead[p]), qx = cos(lead[q]), qy = sin(lead[q]), ax = -py * op, ay = px * op, bx = qy * oq, by = -qx * oq, det = px * qy - py * qx; if (abs(det) < .05) continue;
          const sp = ((bx - ax) * qy - (by - ay) * qx) / det, sq = ((bx - ax) * py - (by - ay) * px) / det, T = R * tan(abs(th) / 2); t = max(t, (p === a ? sp : sq) + T);
        }
      }
      trims[a] = min(t, L[i] * .42);
    }
  }

  const cache = new Map(), keep = (k, f) => { let v = cache.get(k); if (!v) { if (cache.size > 6000) cache.clear(); cache.set(k, v = f()); } return v; };
  const finish = pts => { let l = 0; for (let i = 3; i < pts.length; i += 3) l += hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2]); return { pts: Float32Array.from(pts), length: l }; };
  /** piece of a lane between two distances along the arc, `out` ft from the center line at each */
  function strip(arc, s0, s1, out) {
    const i = arc >> 1, back = arc & 1, l = L[i], pts = [], put = s => {
      const e = back ? l - s : s, p = spot(i, e); let h = p[3];
      for (let k = S[i] + 1; k < S[i + 1] - 1; k++) if (abs(C[k] - e) < 8) { const q = spot(i, C[k] + 9), r = spot(i, max(0, C[k] - 9)); h = atan2(q[1] - r[1], q[0] - r[0]); break; }  // across a bend in the line
      if (back) h += PI; const o = typeof out === 'function' ? out(s) : out; pts.push(p[0] + sin(h) * o, p[1] - cos(h) * o, p[2]);
    };
    put(s0); const step = typeof out === 'function' ? 6 : 40, marks = []; for (let k = S[i] + 1; k < S[i + 1] - 1; k++) marks.push(back ? l - C[k] : C[k]); if (typeof out === 'function') for (let s = s0 + step; s < s1 - 3; s += step) marks.push(s); marks.sort((a, b) => a - b);
    let last = s0; for (const s of marks) if (s > last + 4 && s < s1 - 4) { put(s); last = s; } put(s1); return finish(pts);
  }
  /** the drivable part of lane k of an arc, crossing to crossing: { pts: x y z ..., length, from, to } (from, to: distances along the arc) */
  function lane(arc, k = 0) { const i = arc >> 1; k = min(k, D.lanes[i] - 1); return keep(arc * 4 + k, () => { room(tail(arc)); room(head(arc)); const s0 = trims[arc], s1 = L[i] - trims[arc ^ 1]; return Object.assign(strip(arc, s0, s1, offset(i, k)), { from: s0, to: s1 }); }); }

  function curve(p, hp, q, hq) {
    const px = cos(hp), py = sin(hp), qx = cos(hq), qy = sin(hq), th = abs(wrap(hq - hp)), dx = q[0] - p[0], dy = q[1] - p[1], d = hypot(dx, dy), det = px * qy - py * qx; let a = d / 3, b = d / 3;
    if (th > .06) { const s = (dx * qy - dy * qx) / det, t = (dx * py - dy * px) / det; if (s > 0 && t < 0) { const k = 4 / 3 * tan(th / 4) / tan(th / 2); a = s * k; b = -t * k; } else { a = b = d * .4; } }
    const n = max(2, min(16, ceil((d * (1 + th * .1)) / (th > .2 ? 5 : 12)))), pts = [], za = p[2], zb = q[2], x1 = p[0] + px * a, y1 = p[1] + py * a, x2 = q[0] - qx * b, y2 = q[1] - qy * b;
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t; pts.push(c0 * p[0] + c1 * x1 + c2 * x2 + c3 * q[0], c0 * p[1] + c1 * y1 + c2 * y2 + c3 * q[1], za + (zb - za) * t); }
    const f = finish(pts); let r = Infinity; for (let i = 1; i < n; i++) { const [ax, ay, , bx, by, , cx, cy] = pts.slice(3 * i - 3), l1 = hypot(bx - ax, by - ay), l2 = hypot(cx - bx, cy - by), w = abs(wrap(atan2(cy - by, cx - bx) - atan2(by - ay, bx - ax))); if (w > 1e-3) r = min(r, (l1 + l2) / 2 / w); }
    f.radius = r; return f;
  }
  /** one way through a crossing: { from, to (arcs), lanes: [k, k], type, pts, length, radius } */
  function turn(from, to, k0 = null) {
    const th = bend(from, to), type = th > .52 ? 'left' : th < -.52 ? 'right' : 'straight', a = from >> 1, b = to >> 1, k = type === 'left' ? 0 : type === 'right' ? D.lanes[a] - 1 : k0 ?? 0, m = type === 'left' ? 0 : type === 'right' ? D.lanes[b] - 1 : min(k, D.lanes[b] - 1);
    const u = lane(from, k), v = lane(to, m), p = u.pts, q = v.pts, n = p.length; return Object.assign(curve([p[n - 3], p[n - 2], p[n - 1]], atan2(p[n - 2] - p[n - 5], p[n - 3] - p[n - 6]), [q[0], q[1], q[2]], atan2(q[4] - q[1], q[3] - q[0])), { from, to, lanes: [k, m], type });
  }
  /** every way through a crossing; `crosses` lists the turns whose paths meet it, `merges` those that end in the same lane */
  const turns = n => keep('n' + n, () => {
    const T = []; for (let i = at[n]; i < at[n + 1]; i++) for (let j = at[n]; j < at[n + 1]; j++) { const f = outs[i] ^ 1, t = outs[j]; if (!allowed(f, t)) continue; const g = turn(f, t, 0); T.push(g); if (g.type === 'straight') for (let k = 1; k < D.lanes[f >> 1]; k++) T.push(turn(f, t, k)); }
    const side = (ax, ay, bx, by, x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax), hit = (p, q) => { for (let i = 0; i + 3 < p.length; i += 3) for (let j = 0; j + 3 < q.length; j += 3) { const a = side(p[i], p[i + 1], p[i + 3], p[i + 4], q[j], q[j + 1]), b = side(p[i], p[i + 1], p[i + 3], p[i + 4], q[j + 3], q[j + 4]), c = side(q[j], q[j + 1], q[j + 3], q[j + 4], p[i], p[i + 1]), d = side(q[j], q[j + 1], q[j + 3], q[j + 4], p[i + 3], p[i + 4]); if (a * b < 0 && c * d < 0) return true; } return false; };
    for (const t of T) { t.crosses = []; t.merges = []; } for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const a = T[i], b = T[j]; if (a.from === b.from) continue; const same = a.to === b.to && a.lanes[1] === b.lanes[1]; if (same) { a.merges.push(j); b.merges.push(i); } else if (hit(a.pts, b.pts)) { a.crosses.push(j); b.crosses.push(i); } } return T;
  });
  /** who goes first at a crossing: 'signal', 'stop' (the quieter street stops) or 'none' */
  const control = n => { let hi = 0, lo = 1, m = at[n + 1] - at[n]; for (let i = at[n]; i < at[n + 1]; i++) { const b = D.busy[outs[i] >> 1] / 100; hi = max(hi, b); lo = min(lo, b); } let big = 0; for (let i = at[n]; i < at[n + 1]; i++) if (D.busy[outs[i] >> 1] >= 38) big++; return m < 3 ? 'none' : big >= 3 ? 'signal' : hi > .25 && lo < hi ? 'stop' : 'none'; };

  // --- places
  const CS = D.square, squares = new Map(), known = new Set(D.squares), places = new Map();
  function load(key) {
    if (squares.has(key)) return squares.get(key); if (!known.has(key)) return null; const q = { list: [], ready: null }; squares.set(key, q);
    q.ready = open(`places/${key}.dat`).then(d => { for (let i = 0; i < d.k.length; i++) { if (!live(d.e[i])) continue; const s = d.d[i] < 0 ? -1 : 1, e = d.e[i], p = { id: `${D.kinds[d.k[i]]}:${d.x[i]}:${d.y[i]}`, kind: D.kinds[d.k[i]], x: d.x[i], y: d.y[i], edge: e, side: s, along: abs(d.d[i]), arc: 2 * e + (s < 0 ? 1 : 0), capacity: d.c[i], size: d.s[i] }; p.dist = s < 0 ? L[e] - p.along : p.along; if (d.n[i]) p.name = d.n[i]; if (d.l[i] !== undefined) p.yard = d.l[i]; q.list.push(p); places.set(p.id, p); } for (const i of d.g) { const p = places.get(`${D.kinds[d.k[i]]}:${d.x[i]}:${d.y[i]}`); if (p) p.guess = true; } return q; }).catch(e => { squares.delete(key); throw e; });
    return q;
  }
  const around = (x, y, r) => { const o = []; for (let i = floor((x - r) / CS); i <= floor((x + r) / CS); i++) for (let j = floor((y - r) / CS); j <= floor((y + r) / CS); j++) o.push(`${i}_${j}`); return o; };
  /** loads the places within r ft; drops squares far outside. The streets themselves are always all there */
  const update = (x, y, r = 6000) => { const w = around(x, y, r).map(load).filter(Boolean); for (const [k, q] of squares) { const [i, j] = k.split('_').map(Number); if (hypot((i + .5) * CS - x, (j + .5) * CS - y) > r + CS * 2 && q.list.length) { for (const p of q.list) places.delete(p.id); squares.delete(k); } } return Promise.all(w.map(q => q.ready)); };
  const near = (x, y, r, kind) => { const o = []; for (const k of around(x, y, r)) for (const p of squares.get(k)?.list || []) if ((!kind || p.kind === kind) && hypot(p.x - x, p.y - y) <= r) o.push(p); return o; };

  /** how a vehicle gets from the place into lane `k` and back, always forwards. { pts, length, at }: at = distance along the arc where the lane is reached or left; stop = where it stands */
  const kerb = i => half[i] - 3.6, PULL = 48;
  function yard(p) {       // out of the lane to the right, round to the left, and back into the lane further on
    const i = p.edge, c = spot(i, p.yard), h = c[3] + (p.side < 0 ? PI : 0), ux = cos(h), uy = sin(h), o = offset(i, D.lanes[i] - 1), R = YARD_R, d = half[i] + 24, pts = [], at0 = p.side < 0 ? L[i] - p.yard : p.yard, put = (a, b) => pts.push(c[0] + ux * a + uy * b, c[1] + uy * a - ux * b, c[2]);
    for (let k = 0; k <= 5; k++) { const t = k / 5 * PI / 2; put(-R + R * sin(t), o + R - R * cos(t)); } for (let b = o + R + 8; b < d - 3; b += 8) put(0, b);
    const mid = pts.length / 3 + 5; for (let k = 0; k <= 10; k++) { const t = k / 10 * PI; put(R - R * cos(t), d + R * sin(t)); } for (let b = d - 8; b > o + R + 3; b -= 8) put(2 * R, b); for (let k = 0; k <= 5; k++) { const t = k / 5 * PI / 2; put(3 * R - R * cos(t), o + R - R * sin(t)); }
    return { pts, mid, enter: at0 - R, leave: at0 + 3 * R };
  }
  const ease = t => { t = max(0, min(1, t)); return t * t * (3 - 2 * t); };
  function leave(p, k = null) { const i = p.edge; if (p.yard !== undefined) { const y = yard(p); return Object.assign(finish(y.pts.slice(3 * y.mid)), { at: y.leave, lane: D.lanes[i] - 1 }); } k ??= D.lanes[i] - 1; const v = lane(p.arc, k), s0 = max(v.from, min(p.dist, v.to - 12)), s1 = min(v.to, s0 + PULL); return Object.assign(strip(p.arc, s0, s1, s => kerb(i) + (offset(i, k) - kerb(i)) * ease((s - s0) / (s1 - s0))), { at: s1, lane: k }); }
  function arrive(p, k = null) { const i = p.edge; if (p.yard !== undefined) { const y = yard(p); return Object.assign(finish(y.pts.slice(0, 3 * y.mid + 3)), { at: y.enter, lane: D.lanes[i] - 1 }); } k ??= D.lanes[i] - 1; const v = lane(p.arc, k), s1 = min(v.to, max(p.dist, v.from + 12)), s0 = max(v.from, s1 - PULL); return Object.assign(strip(p.arc, s0, s1, s => offset(i, k) + (kerb(i) - offset(i, k)) * ease((s - s0) / (s1 - s0))), { at: s0, lane: k }); }

  // --- routes: shortest time over arcs, so a car can never turn back where it stands
  const cost = new Float32Array(2 * M), prev = new Int32Array(2 * M), stamp = new Int32Array(2 * M); let run = 0;
  const slow = i => 1 + (D.cls[i] === 3 ? .35 : D.cls[i] === 6 ? 1.5 : 0);        // drivers keep to the through streets
  const FASTEST = 30 * 1.467;
  /** arcs from one arc to another, or null. trucks: true keeps off the boulevards where it can */
  function search(from, to, { trucks = false, limit = 60000 } = {}) {
    const heap = [], K = [], push = (a, f) => { let i = heap.length; heap.push(a); K.push(f); while (i) { const p = (i - 1) >> 1; if (K[p] <= f) break; heap[i] = heap[p]; K[i] = K[p]; i = p; } heap[i] = a; K[i] = f; }, pop = () => { const a = heap[0], x = heap.pop(), f = K.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= f) break; heap[i] = heap[c]; K[i] = K[c]; i = c; } heap[i] = x; K[i] = f; } return a; };
    run++; const gx = nx[tail(to)], gy = ny[tail(to)], est = a => hypot(nx[head(a)] - gx, ny[head(a)] - gy) / FASTEST; let left = limit; const first = from; push(from, 0); cost[from] = 0; stamp[from] = run; prev[from] = -1; const shut = new Set();
    while (heap.length && left--) { const a = pop(); if (a === to && shut.has('go')) { const o = []; for (let b = a; ;) { o.push(b); b = prev[b]; if (b === first || b < 0) { o.push(first); break; } } return o.reverse(); } if (shut.has(a)) continue; shut.add(a); shut.add('go'); const n = head(a), g = a === first ? 0 : cost[a];
      for (let i = at[n]; i < at[n + 1]; i++) { const b = outs[i]; if (!allowed(a, b)) continue; const e = b >> 1, th = bend(a, b), c = g + L[e] / (D.mph[e] * 1.467) * slow(e) * (trucks && !D.trucks[e] ? 4 : 1) + (th > .52 ? 7 : th < -.52 ? 4 : 1); if (b === first) { if (to === first) { const o = [first]; for (let q = a; q !== first; q = prev[q]) o.push(q); o.push(first); return o.reverse(); } continue; } if (stamp[b] === run && cost[b] <= c) continue; stamp[b] = run; cost[b] = c; prev[b] = a; push(b, c + est(b)); } }
    return null;
  }
  /** the whole drive between two places: { arcs, length, pts, marks }. pts is one line for the wheels, x y z; marks say where each arc and turn begins on it */
  function route(p, q, opt = {}) {
    const a = leave(p), b = arrive(q), direct = p.arc === q.arc && a.at < b.at + .5, arcs = direct ? [p.arc] : search(p.arc, q.arc, opt); if (!arcs) return null;
    const pts = [], marks = []; let l = 0; const add = (g, m) => { marks.push({ at: l, ...m }); const from = pts.length ? 3 : 0; for (let i = from; i < g.pts.length; i++) pts.push(g.pts[i]); l += g.length; };
    const cutLane = (arc, k, s0, s1) => strip(arc, s0, s1, offset(arc >> 1, k)); add(a, { kind: 'leave', arc: p.arc });
    let k = a.lane; if (direct) { if (b.at - a.at > 1) add(cutLane(p.arc, k, a.at, b.at), { kind: 'lane', arc: p.arc }); } else for (let n = 0; n < arcs.length; n++) {
      const arc = arcs[n], next = arcs[n + 1], v = lane(arc, k), i = arc >> 1; let s0 = n ? v.from : a.at, s1 = n === arcs.length - 1 ? b.at : v.to, k1 = k;
      if (next !== undefined) { const g = turn(arc, next, k); k1 = g.lanes[0]; } else k1 = b.lane;
      if (s1 - s0 > 5) add(k1 === k ? (s0 === v.from && s1 === v.to ? v : cutLane(arc, k, s0, s1)) : strip(arc, s0, s1, s => offset(i, k) + (offset(i, k1) - offset(i, k)) * ease((s - s0) / (s1 - s0))), { kind: 'lane', arc, lane: k1 });
      if (next !== undefined) { const g = turn(arc, next, k1); add(g, { kind: g.type, arc: next, node: head(arc) }); k = g.lanes[1]; }
    }
    add(b, { kind: 'arrive', arc: q.arc }); return { arcs, length: l, pts: Float32Array.from(pts), marks };
  }

  // --- nearest street
  const G = 600, grid = new Map(); for (let i = 0; i < M; i++) { if (!live(i)) continue; const seen = new Set(); for (let s = 0; s <= L[i]; s += 150) { const p = spot(i, min(s, L[i])); seen.add(floor(p[0] / G) * 4096 + floor(p[1] / G)); } const p = spot(i, L[i]); seen.add(floor(p[0] / G) * 4096 + floor(p[1] / G)); for (const k of seen) { let q = grid.get(k); if (!q) grid.set(k, q = []); q.push(i); } }
  const near1 = (x, y) => { let best = null; const cx = floor(x / G), cy = floor(y / G); for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (const e of grid.get(i * 4096 + j) || []) for (let k = S[e] + 1; k < S[e + 1]; k++) { const ax = P[2 * k - 2], ay = P[2 * k - 1], dx = P[2 * k] - ax, dy = P[2 * k + 1] - ay, t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))), d = hypot(x - ax - dx * t, y - ay - dy * t); if (!best || d < best.d) best = { edge: e, d, along: C[k - 1] + t * (C[k] - C[k - 1]), side: dx * (y - ay) - dy * (x - ax) < 0 ? 1 : -1 }; } return best; };
  const edges = (x, y, r) => { const o = new Set(); for (let i = floor((x - r) / G); i <= floor((x + r) / G); i++) for (let j = floor((y - r) / G); j <= floor((y + r) / G); j++) for (const e of grid.get(i * 4096 + j) || []) o.add(e); return [...o]; };

  const edge = i => ({ id: i, a: A[i], b: B[i], name: D.names[D.n[i]], half: half[i], length: L[i], kind: D.classes[D.cls[i]], busy: D.busy[i] / 100, horse: D.horse[i] / 100, tracks: D.tracks[i], trackOffset: 5.2, lanes: D.lanes[i], parking: !!D.park[i], mph: D.mph[i], trucks: !!D.trucks[i], surface: D.surfaces[D.sur[i]], recorded: !!rec[i], opened: D.yo?.[i] ? 1800 + D.yo[i] : 0, paved: D.yp?.[i] ? 1800 + D.yp[i] : 0, surfaceIn: y => !D.yo?.[i] ? D.surfaces[D.sur[i]] : y < 1800 + D.yo[i] ? null : y < 1800 + D.yp[i] ? 'dirt' : y < 1800 + D.yn[i] ? OLD[D.so[i]] || D.surfaces[D.sur[i]] : D.surfaces[D.sur[i]], waiting: wait[i], raised: !!D.z[i], points: P.subarray(2 * S[i], 2 * S[i + 1]) });
  /** streets that were lowered after this net was made (land.falls: from Wacker Drive down to Lake Street): their heights follow, what runs below them stays */
  const lower = F => { const [x0, y0, x1, y1] = F.box; for (let k = 0; k < Z.length; k++) { const x = P[2 * k], y = P[2 * k + 1]; if (x < x0 || x > x1 || y < y0 || y > y1) continue; const d = F.drop(x, y), s = F.street(x, y); if (d > .02 && abs(Z[k] - s - d) < 4) Z[k] = s; } };
  return { market: i => free[i] > 0, lower, closed, count: M, nodes: { count: NN, x: nx, y: ny }, kinds: D.kinds, edge, edges, nearest: near1, spot, lane, offset, turn, turns, control, allowed, head, tail, leaving: n => outs.subarray(at[n], at[n + 1]), trims: a => (room(tail(a)), trims[a]), update, near, places, squares: D.squares, load: k => load(k)?.ready, leave, arrive, search, route };
}

const net = {
__proto__: null,
createNet
};

/* ============ Cars of the city ============================================================================================== */
// Draws the vehicles of the traffic with few draw calls: three meshes and one very light one by distance, and past that every car is one flat picture that turns, shades and overlaps like the model. three.js r160.
// Metres inside (the models), feet outside: a vehicle is { type, x, y, z (feet, z up, y north), yaw (compass, radians), pitch, roll, spin, steer, paint, gait }.
const FT = 3.28084;
const C = new THREE.Color(), lin = h => { C.set(h); return [C.r, C.g, C.b]; };
const inflate = async b => new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
// what paint, glass and nickel mirror: the page's own sky, a dull row of house fronts at eye level, and the road
const AROUND = `uniform sampler2D uSkyL; uniform float uSkyDip; uniform vec3 uSkyUp,uSkyDown; uniform float uTown;
      vec3 around(vec3 d,float r){ vec3 u=d; u.y=max(d.y,.03); float el=asin(clamp(u.y,-1.,1.))+uSkyDip; vec3 s=textureLod(uSkyL,vec2(atan(u.z,u.x)/6.2831853+.5,.5+.5*sign(el)*sqrt(abs(el)/1.5707963)),0.).rgb; s=mix(s,uSkyUp,r*r);
        vec3 w=uSkyUp*vec3(.27,.235,.20); vec3 c=mix(mix(s,w,uTown),s,smoothstep(.10-r*.1,.42+r*.3,d.y)); return mix(c,uSkyDown*.9,smoothstep(.03+r*.25,-.10-r*.3,d.y)); }`;
const SHINE = `{ float ro=material.roughness; vec3 rv=reflect(-geometryViewDir,normal); rv=normalize(mix(rv,normal,ro*ro)); radiance+=around(inverseTransformDirection(rv,viewMatrix),ro); }`;
const FORE = n => `if(lp==5){ float c=cos(iA.y),s=sin(iA.y); mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c); P0=R*(P0-uFore)+uFore; ${n ? 'objectNormal=R*objectNormal;' : ''} }`;
const BAY = 'float bay(vec2 p){return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715))));}';
function patch(m, U, { glass, decal, vat, plain } = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uQ; ${vat ? 'attribute float aVat; uniform highp sampler2D uVP; uniform highp sampler2D uVN; uniform vec4 uVat; uniform float uVZ;' : ''} ${decal ? '' : 'attribute vec4 aCol; attribute vec4 aMat; attribute float aAo;'} attribute vec4 iA; uniform vec3 uFore; attribute vec3 iP1; attribute vec3 iP2; attribute vec3 iP3;
      uniform vec4 uPiv[8]; varying vec3 vC; varying vec3 vM; varying float vLamp; varying float vAo; varying float vFade; varying vec3 vL;
      mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0., 0.,c,s, 0.,-s,c);} mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s, 0.,1.,0., s,0.,c);}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec3 P0=position*uQ; ${vat ? `if(aVat>.5){ int id=int(aVat+.5)-1; ivec2 b=ivec2(id%int(uVat.x),id/int(uVat.x)); float ph=fract(iA.x*uVat.w)*12.; int f0=int(ph), f1=(f0+1)%12; float ft=fract(ph); int H=int(uVat.y);
      vec3 pw=mix(texelFetch(uVP,b+ivec2(0,f0*H),0).xyz,texelFetch(uVP,b+ivec2(0,f1*H),0).xyz,ft), nw=mix(texelFetch(uVN,b+ivec2(0,f0*H),0).xyz,texelFetch(uVN,b+ivec2(0,f1*H),0).xyz,ft);
      P0=mix(texelFetch(uVP,b+ivec2(0,12*H),0).xyz,pw,iA.w)+vec3(0.,0.,uVZ); objectNormal=normalize(mix(texelFetch(uVN,b+ivec2(0,12*H),0).xyz,nw,iA.w)*2.-1.); }` : ''} ${decal ? '' : `int wi=int(aCol.a*255.+.5); if(wi>0){ vec4 pv=uPiv[wi-1]; mat3 R; if(pv.w>1.5) R=rx(.4*sin(iA.x*1.15+pv.w-2.)); else if(pv.w>.5) R=ry(iA.y)*rx(iA.x); else R=rx(iA.x); objectNormal=R*objectNormal; P0=R*(P0-pv.xyz)+pv.xyz; }
      int lp=int(aMat.a*255.+.5); ${FORE(1)}`}`)
      .replace('#include <begin_vertex>', `vec3 transformed=P0; vL=P0; vFade=iA.z;
      ${decal ? 'vC=vec3(1.);vM=vec3(0.,.6,0.);vLamp=0.;vAo=1.;' : `int pi=int(aMat.b*255.+.5); vec3 cc=pow(aCol.rgb,vec3(2.2)); vC=pi==0?cc:pi==1?iP1:pi==2?iP2:pi==3?iP3:1.5*(cc.r*iP1+cc.g*iP2+cc.b*iP3); vM=vec3(aMat.r,aMat.g,pi==0?0.:1.); vLamp=float(lp); vAo=aAo;`}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vC; varying vec3 vM; varying float vLamp; varying float vAo; varying float vFade; varying vec3 vL; uniform float uNight,uDirt; ${AROUND}
      float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
      float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);} ${BAY}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if(vFade<.999){float b=bay(gl_FragCoord.xy); if(vFade>=0.?b>vFade:b<1.+vFade)discard;}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb*=vC; float dirt=0.;
      ${glass ? '' : plain ? 'dirt=uDirt*clamp((1.05-vL.y)*.85,0.,.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.205,.165,.115),dirt*.75);' : `dirt=uDirt*clamp((1.05-vL.y)*1.1,0.,1.)*(.35+.9*n3(vL*vec3(5.,9.,5.)))*(.6+.4*n3(vL*23.)); dirt+=uDirt*.1*n3(vL*3.); dirt=clamp(dirt,0.,.9);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.205,.165,.115),dirt*.75);`}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(vM.g,.92,dirt);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=vM.r*(1.-dirt*.8);`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${SHINE}`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=vAo; reflectedLight.indirectSpecular*=mix(1.,vAo*vAo,.85); reflectedLight.directDiffuse*=mix(1.,smoothstep(0.,.5,vAo),.7); reflectedLight.directSpecular*=smoothstep(.05,.45,vAo);`)
      .replace('#include <emissivemap_fragment>', `if(vLamp>.5&&vLamp<1.5)totalEmissiveRadiance+=vec3(1.,.86,.58)*uNight*3.; else if(vLamp>1.5&&vLamp<2.5)totalEmissiveRadiance+=vec3(1.,.06,.03)*uNight*.9;`);
  };
  m.customProgramCacheKey = () => 'car' + (glass ? 'g' : '') + (decal ? 'd' : '') + (vat ? 'v' : '') + (plain ? 'p' : ''); return m;
}
// shadow of a thing whose front axle turns
function shadowMat(U) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA; uniform vec3 uFore; uniform float uQ; attribute vec4 aMat;').replace('#include <begin_vertex>', `vec3 P0=position*uQ; int lp=int(aMat.a*255.+.5); ${FORE(0)} vec3 transformed=P0;`); }; m.customProgramCacheKey = () => 'carshadow'; return m; }

// The flat picture: an atlas holds every type from 16 sides at 4 heights, with colour, paint areas, surface direction and depth. Each pixel looks up where its line of sight meets the stored depth.
const IMP = steps => `uniform sampler2D uA,uB; uniform vec2 uImp; uniform float uLodMax,uNight; uniform mat4 projectionMatrix; ${AROUND}
  flat varying vec3 vP1; flat varying vec3 vP2; flat varying vec3 vP3; flat varying vec3 vExt; flat varying vec4 vAz; flat varying vec3 vCam; flat varying mat3 vRot; flat varying float vFade; flat varying vec4 vCell; flat varying vec3 vInf; varying vec3 vQ;
  const float DG=.017453293; float elv(int i){return i==0?3.:i==1?25.:i==2?50.:80.;} ${BAY}
  vec3 HP; vec4 one(int ai,int ei,vec3 q,vec3 D,float lod,out vec4 B){ float a=float(ai)*360./vInf.x*DG,e=elv(ei)*DG; vec3 d=vec3(sin(a)*cos(e),sin(e),cos(a)*cos(e)),r=vec3(cos(a),0.,-sin(a)),u=cross(d,r); vec3 E=vec3(dot(abs(r),vExt),dot(abs(u),vExt),dot(abs(d),vExt));
    vec2 o=vCell.xy+(vec2(float(ai),float(ei))+.5)*vCell.zw, K=vec2(.5,-.5)*(vCell.zw-2.*vInf.y); float dd=min(dot(D,d),-.3),qd=dot(q,d); vec2 q2=vec2(dot(q,r),dot(q,u))/E.xy, d2=vec2(dot(D,r),dot(D,u))/E.xy;
    float t0=(E.z-qd)/dd, dt=(-2.*E.z/dd)/${steps - 1}., TH=-max(.7,2.4*E.z/${steps - 1}.), t=t0, pt=t0, pg=0.; bool hit=false; vec2 uv; B=vec4(0.);
    for(int i=0;i<${steps};i++){ vec2 s=q2+d2*t; uv=(o+clamp(s,-1.03,1.03)*K)*uImp; vec4 b=textureLod(uB,uv,lod); float g=(qd+dd*t)-(b.b*2.-1.)*E.z; if(g<=0.&&g>TH&&b.a>.35&&max(abs(s.x),abs(s.y))<1.03){ hit=true; if(i>0){ float f=pg>0.&&pg<1.5?pg/(pg-g):.5; float tm=mix(pt,t,f); vec2 s2=q2+d2*tm; vec2 v=(o+clamp(s2,-1.03,1.03)*K)*uImp; vec4 b2=textureLod(uB,v,lod); if(b2.a>.35){ float g2=(qd+dd*tm)-(b2.b*2.-1.)*E.z; uv=v; b=b2; t=tm; if(abs(g2)<.25){ t=clamp(tm-g2/dd,pt,t+dt); s2=q2+d2*t; v=(o+clamp(s2,-1.03,1.03)*K)*uImp; b2=textureLod(uB,v,lod); if(b2.a>.35){uv=v;b=b2;} } } } B=b; break; } pg=g; pt=t; t+=dt; }
    HP=q+D*t; if(!hit)return vec4(0.); vec4 A=textureLod(uA,uv,lod); float cov=B.a; vec2 n=(B.rg*2.-1.); B.rgb=r*n.x+u*n.y+d*sqrt(max(0.,1.-dot(n,n))); float f=clamp((A.a-.4)*6.,0.,1.),lamp=clamp((.3-A.a)*3.5,0.,1.); vec3 raw=pow(A.rgb,vec3(2.2)); A.rgb=mix(raw,raw.r*vP1+raw.g*vP2+raw.b*vP3,f); B.a=f-lamp; A.a=cov; return A; }`;
function pictureMat(U, steps) { const m = new THREE.MeshStandardMaterial({ roughness: .42, metalness: 0, side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 iA; attribute vec3 iP1; attribute vec3 iP2; attribute vec3 iP3; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD; uniform vec3 uEye; flat varying vec3 vP1; flat varying vec3 vP2; flat varying vec3 vP3; flat varying vec3 vExt; flat varying vec4 vAz; flat varying vec3 vCam; flat varying mat3 vRot; flat varying float vFade; flat varying vec4 vCell; flat varying vec3 vInf; varying vec3 vQ;`)
    .replace('#include <begin_vertex>', `mat3 M=mat3(instanceMatrix); vRot=M; vExt=iB.xyz; vCell=iC; vInf=vec3(iB.w,iD.w,iA.w); vP1=iP1; vP2=iP2; vP3=iP3; vFade=iA.z;
      vec3 cw=(instanceMatrix*vec4(iD.xyz,1.)).xyz; vCam=transpose(vRot)*(uEye-cw); vec3 F=normalize(vCam); vec3 Rr=normalize(vec3(F.z,0.,-F.x)+vec3(1e-5,0.,0.)), Uu=cross(F,Rr);
      float az=atan(F.x,F.z)/6.2831853*iB.w; if(az<0.)az+=iB.w; float el=degrees(asin(clamp(F.y,-1.,1.))); float ei=el<25.?(el-3.)/22.:el<50.?1.+(el-25.)/25.:2.+(el-50.)/30.; ei=clamp(ei,0.,2.999); vAz=vec4(floor(az),fract(az),floor(ei),fract(ei));
      vec2 hs=vec2(dot(abs(Rr),vExt),dot(abs(Uu),vExt))*1.06*(1.+.5*dot(abs(F),vExt)/length(vCam)); vQ=Rr*position.x*2.*hs.x+Uu*position.y*2.*hs.y; vec3 transformed=vQ+iD.xyz;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + IMP(steps))
    .replace('#include <clipping_planes_fragment>', `if(vFade<.999){float b=bay(gl_FragCoord.xy); if(vFade>=0.?b>vFade:b<1.+vFade)discard;}
      vec3 D=normalize(vQ-vCam); int NA=int(vInf.x+.5); int a0=int(vAz.x)%NA,a1=(a0+1)%NA,e0=int(vAz.z),e1=min(e0+1,3); float fa=smoothstep(.38,.62,vAz.y),fe=smoothstep(.38,.62,vAz.w); float px=length(vec2(dFdx(vQ.x),dFdy(vQ.x)))+length(vec2(dFdx(vQ.y),dFdy(vQ.y)))+length(vec2(dFdx(vQ.z),dFdy(vQ.z))); float lod=clamp(log2(px*.62*30./(vExt.y+.35)*(vCell.w-2.*vInf.y)/58.)-.35,0.,min(uLodMax,vInf.y));
      vec4 A=vec4(0.),B=vec4(0.),b; vec3 H=vec3(0.); float tw=0.; for(int i=0;i<4;i++){ int ea=i<2?e0:e1; float w=(i<2?1.-fe:fe)*(i%2==0?1.-fa:fa); if(w<.03)continue; vec4 c=one(i%2==0?a0:a1,ea,vQ,D,lod,b); A+=vec4(c.rgb*c.a,c.a)*w; B+=b*c.a*w; H+=HP*c.a*w; tw+=w; }
      float cov=A.a/tw; if(cov<.4)discard; A.rgb/=A.a; B/=A.a; H/=A.a;`)
    .replace('#include <map_fragment>', `float paint=clamp(B.a,0.,1.), lamp=clamp(-B.a,0.,1.); diffuseColor.rgb=A.rgb;`)
    .replace('#include <normal_fragment_begin>', `float faceDirection=1.; vec3 normal=normalize((viewMatrix*vec4(vRot*normalize(B.rgb),0.)).xyz); vec3 nonPerturbedNormal=normal;`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vInf.z>0.?vInf.z:mix(.62,.38,paint);')
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${SHINE}`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=A.rgb*lamp*uNight*3.4;')
    .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { float t=length(H-vCam)/length(vQ-vCam); vec3 vp=-vViewPosition*t; float z=projectionMatrix[2][2]*vp.z+projectionMatrix[3][2]; gl_FragDepth=clamp(z/-vp.z*.5+.5,0.,1.); }`); };
  m.customProgramCacheKey = () => 'carpicture' + steps; return m; }

const LEVELS = 4, PICTURE = 4;
// How tall 1.9 m has to be on the screen (pixels) for each mesh, how many of the two best, and the share of the page's budget.
// The simplest mesh (1,200 triangles) shows its edges at any size at which one can make out a car, so it is not used any more: the third best stands until the car is a dozen pixels high, then its picture takes over.
const PLANS = {
  phone: { near: [1e9, 120, 13, 1e9], most: [0, 3, 18], tris: 120000, calls: 30, small: true, steps: 10, shadows: false },
  fast: { near: [220, 80, 13, 1e9], most: [2, 9, 60], tris: 380000, calls: 90, small: true, steps: 12, shadows: false },
  good: { near: [70, 30, 12, 1e9], most: [22, 48, 150], tris: 1300000, calls: 190, small: false, steps: 16, shadows: true },
  best: { near: [50, 24, 10, 1e9], most: [40, 80, 220], tris: 2200000, calls: 230, small: false, steps: 16, shadows: true },
};
class Fleet {
  constructor({ sky, plan, first = 0 }) { this.first = first; this.plan = plan; this.group = new THREE.Group(); this.group.scale.setScalar(FT); this.types = {}; this.bytes = 0; this.packs = {}; this.at = new THREE.Vector3(1e9, 0, 0); this.queue = []; this.busy = 0; this.dead = false;
    const S = sky?.uniforms || {}, v3 = (a, b, c) => ({ value: new THREE.Vector3(a, b, c) }); this.U = { uNight: { value: 0 }, uDirt: { value: .42 }, uTown: { value: .8 }, uEye: v3(0, 0, 0), uSkyL: S.skyLUT || { value: null }, uSkyDip: S.skyDip || { value: 0 }, uSkyUp: S.ambUp || v3(.5, .55, .6), uSkyDown: S.ambDown || v3(.2, .18, .15) };
    this.stats = { triangles: 0, calls: 0, mb: 0, levels: [0, 0, 0, 0, 0] }; this.V = new THREE.Vector3(); this.M = new THREE.Matrix4(); this.I = new THREE.Matrix4(); this.F = new THREE.Frustum(); this.S = new THREE.Sphere(); this.E = new THREE.Euler(); this.Q = new THREE.Quaternion(); this.one = new THREE.Vector3(1, 1, 1); this.see = []; /* cars with their own doors and without the painted-in driver: js/car-doors.js */ this.shells = new Set(); }
  async open() { const ix = this.index = await (await fetch(modelFile('cars/cars.json'))).json(); if (this.dead) return this;
    for (const t of ix.types) this.types[t.name] = { info: t, lods: [null, null, null, null, null], asked: [], h: t.box[1][1], mid: (t.box[1][2] + t.box[0][2]) / 2, rad: Math.hypot(t.box[1][0], t.box[1][1] / 2, (t.box[1][2] - t.box[0][2]) / 2), cols: (t.paints || [['#222', '#111', '#111']]).map(p => p.map(lin)) };
    this.flat = [this.quads(0), this.quads(1)]; this.glow = this.lights(); await Promise.all([this.pictures(), this.lettering()]); return this; }
  pack(f) { return this.packs[f] ||= fetch(modelFile(f)).then(r => r.blob()); }
  async lettering() { const b = await (await fetch(textureFile('cars/letters.png'))).blob(), t = new THREE.Texture(await createImageBitmap(b)); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; t.needsUpdate = true; this.letters = t; this.bytes += 1024 * 1024 * 4 * 1.33; }
  /** ask for one detail level; it comes in a later frame */
  want(T, L) { if (T.asked[L]) return; T.asked[L] = 1; this.queue.push([T, L]); }
  async work() { if (this.busy > 3 || !this.queue.length || this.dead) return; this.busy++; const [T, L] = this.queue.shift(); try { const d = T.info.levels[L], b = await this.pack(`cars${L < 2 ? '-near' : ''}/${T.info.name}.mesh`), buf = await inflate(b.slice(d.at[0], d.at[0] + d.at[1])); if (!this.dead) this.make(T, L, buf); } catch (e) { console.warn('traffic:', e); setTimeout(() => { T.asked[L] = 0; }, 8000); } this.busy--; }
  make(T, L, buf) { const t = T.info, d = t.levels[L], U = { ...this.U, uQ: { value: t.q * 32767 }, uFore: { value: new THREE.Vector3(...(t.fore || [0, 0, 0])) }, uPiv: { value: Array.from({ length: 8 }, (_, i) => new THREE.Vector4(...(t.pivots[i] || [0, 0, 0, 0]))) } }, inst = { cap: 0, n: 0 }, parts = []; let off = 0; const take = (A, n) => { const a = new A(buf, off, n); off += n * A.BYTES_PER_ELEMENT; this.bytes += n * A.BYTES_PER_ELEMENT; return a; };
    const add = (g, mat, order) => { const m = new THREE.InstancedMesh(g, mat, 1); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.visible = false; m.castShadow = this.plan.shadows && order === 0 && L < 3; m.receiveShadow = this.plan.shadows && order < 2; if (m.castShadow) m.customDepthMaterial = this.shade(U); parts.push(m); this.group.add(m); };
    const body = n => { const g = new THREE.BufferGeometry(), p = new THREE.InterleavedBuffer(take(Int16Array, n * 4), 4), N = new THREE.InterleavedBuffer(take(Int8Array, n * 4), 4); g.setAttribute('position', new THREE.InterleavedBufferAttribute(p, 3, 0, true)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(N, 3, 0, true)); g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(N, 1, 3, true)); g.vat = p; return g; }, later = [];
    for (const [k, order] of [['solid', 0], ['glass', 2]]) { if (!d[k]) continue; const [n, i, w] = d[k], g = body(n); g.setAttribute('aCol', new THREE.BufferAttribute(take(Uint8Array, n * 4), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(take(Uint8Array, n * 4), 4, true)); if (d.vat) g.setAttribute('aVat', new THREE.InterleavedBufferAttribute(g.vat, 1, 3, false)); g.setIndex(new THREE.BufferAttribute(w === 4 ? take(Uint32Array, i) : take(Uint16Array, i), 1)); if (w === 2 && i % 2) off += 2; later.push([g, k, order]); }
    if (d.decal) { const n = d.decal, g = body(n); g.setAttribute('uv', new THREE.BufferAttribute(take(Uint16Array, n * 2), 2, true)); const I = new Uint16Array(n / 4 * 6); for (let i = 0; i < n / 4; i++) I.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6); g.setIndex(new THREE.BufferAttribute(I, 1)); later.push([g, 'decal', 1]); }
    if (d.vat) { const [w, h, f] = d.vat, n = w * h * f * 4, P = take(Int16Array, n), N = take(Int8Array, n), H = new Uint16Array(n), B = new Uint8Array(n), hf = THREE.DataUtils.toHalfFloat, tex = (A, type) => { const x = new THREE.DataTexture(A, w, h * f, THREE.RGBAFormat, type); x.needsUpdate = true; return x; }; for (let i = 0; i < n; i++) { H[i] = hf(P[i] * t.vat.q); B[i] = N[i] + 128; } Object.assign(U, { uVP: { value: tex(H, THREE.HalfFloatType) }, uVN: { value: tex(B, THREE.UnsignedByteType) }, uVat: { value: new THREE.Vector4(w, h, f, .485 / t.vat.stride) }, uVZ: { value: t.vat.z0 } }); }
    for (const [g, k, order] of later) { const m = new THREE.MeshStandardMaterial(k === 'glass' ? { side: THREE.DoubleSide, transparent: true, opacity: .34, depthWrite: false } : k === 'decal' ? { map: this.letters, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : { side: THREE.DoubleSide }); add(g, patch(m, U, { glass: k === 'glass', decal: k === 'decal', vat: !!d.vat && k !== 'decal', plain: L > 1 }), order); }
    T.lods[L] = { parts, inst, tris: d.tris, calls: parts.length }; this.grow(T.lods[L], L > 1 ? 16 : 4); }
  shade(U) { return shadowMat(U); }
  async pictures() { const P = this.index.pictures, small = this.plan.small, im = []; for (const f of small ? P.files : P.large) { const g = await createImageBitmap(await (await fetch(textureFile('cars/' + f))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const c = new OffscreenCanvas(g.width, g.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(g, 0, 0); im.push(x.getImageData(0, 0, g.width, g.height)); g.close?.(); }
    const w = im[0].width, h = im[0].height, n = w * h, A = im[0].data, B = im[1].data, c = im[2].data; for (let i = 3; i < n * 4; i += 4) { A[i] = c[i - 2]; B[i] = c[i - 3]; } const tex = D => { const t = new THREE.DataTexture(new Uint8Array(D.buffer), w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; t.image.data = null; }; /* the page's copy goes once it is on the graphics card */ return t; }; this.bytes += n * 8 * 4 / 3;
    const U = { ...this.U, uA: { value: tex(A) }, uB: { value: Object.assign(tex(B), { userData: { exact: true } }) /* holds depths, js/pack.js leaves it alone */ }, uImp: { value: new THREE.Vector2(1 / P.w, 1 / P.h) }, uLodMax: { value: small ? 2 : 3 } }, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), pictureMat(U, this.plan.steps), 1); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; this.group.add(m); const l = this.pics = { parts: [m], inst: { cap: 0, n: 0, pic: 1 }, tris: 2, calls: 1 }; this.grow(l, 256); for (const k in this.types) this.types[k].lods[PICTURE] = l; }
  // soft shade under every vehicle (0) and the pool of lamp light on the road at night (1)
  quads(kind) { const n = 64, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / n * 2 - 1, y = (j + .5) / n * 2 - 1; let a; if (kind) { const f = (y + 1) / 2, w = .3 + .22 * f, beam = o => Math.exp(-(((x - o) / w) ** 2) * 2.2), t = Math.min(1, f * 4.5); a = (beam(-.3 - .08 * f) + beam(.3 + .08 * f)) * .62 * t * t * (3 - 2 * t) * (1 - f) ** 2 * Math.min(1, (1 - Math.abs(x)) * 4) * 1.6; a = Math.min(1, a); } else { const q = (v, e) => Math.min(1, Math.max(0, (1 - Math.abs(v)) / e)), sm = t => t * t * (3 - 2 * t); a = sm(q(x, .5)) * sm(q(y, .22)); } d.set(kind ? [255, 176, 88, a * 255] : [0, 0, 0, a * 255], (j * n + i) * 4); }
    const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: kind ? .03 : .66, depthWrite: false, blending: kind ? THREE.AdditiveBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: kind ? -60 : -40 }), 512); m.count = 0; m.visible = false; m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = kind ? -1 : -2; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); return m; }
  /** the lamps themselves at night, seen from any distance: one small glow for each, turned to the viewer */
  lights() { const n = 32, d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = Math.hypot(i + .5 - n / 2, j + .5 - n / 2) / (n / 2), a = Math.max(0, 1 - r) ** 3 * .45 + Math.exp(-((r / .2) ** 2)) * .55; d.set([255, 255, 255, Math.min(1, a) * 255 * (r < 1 ? 1 : 0)], (j * n + i) * 4); }
    const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 1536); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.visible = false; m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 3; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); this.group.add(m); return m; }
  shine(see, camera) { const m = this.glow, on = this.U.uNight.value, A = this.at, E = this.U.uEye.value, X = m.instanceMatrix.array, C = m.instanceColor.array, q = camera.quaternion; let n = 0; if (on > .02) for (const v of see) { const T = this.types[v.type], L = T.info.lamps; if (!L || v.fade < .5 || v.still) continue; this.E.set(v.pitch || 0, Math.PI - v.yaw, v.roll || 0, 'YXZ'); this.Q.setFromEuler(this.E); const ox = (v.x - A.x) / FT, oy = (v.z - A.y) / FT, oz = (-v.y - A.z) / FT;
      for (const [x, y, z, r, k] of L) { if (n >= 1536) break; this.V.set(x, y, z).applyQuaternion(this.Q); const px = this.V.x + ox, py = this.V.y + oy, pz = this.V.z + oz, dx = E.x - px, dy = E.y - py, dz = E.z - pz, d = Math.hypot(dx, dy, dz) || 1; this.V.set(0, 0, k === 1 ? 1 : -1).applyQuaternion(this.Q); const f = (this.V.x * dx + this.V.y * dy + this.V.z * dz) / d, horse = T.info.kind === 'horse', b = horse ? .5 : k === 1 ? f > 0 ? .12 + .88 * f ** 3 : 0 : f > 0 ? .3 + .5 * f : 0; if (b <= 0) continue;
        const s = (k === 1 && !horse ? .16 + r * 3.4 : .3) + d * (k === 1 ? .0065 : .0042), g = b * on * (k === 1 ? 1 : .8), o = Math.min(.25, d * .02) / d; this.I.compose(this.V.set(px + dx * o, py + dy * o, pz + dz * o), q, this.S.center.set(s, s, s)).toArray(X, n * 16); C[n * 3] = g; C[n * 3 + 1] = g * (k === 1 ? .8 : .07); C[n * 3 + 2] = g * (k === 1 ? .5 : .03); n++; } }
    m.count = n; m.visible = n > 0; if (n) { for (const a of [m.instanceMatrix, m.instanceColor]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } this.stats.triangles += n * 2; this.stats.calls++; } }
  grow(l, cap) { const I = l.inst, dyn = (s, old) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); if (old) a.array.set(old.array); return a; }; I.m = dyn(16, I.m); I.a = dyn(4, I.a); I.p = [0, 1, 2].map(i => dyn(3, I.p && I.p[i])); if (I.pic) { I.b = dyn(4, I.b); I.c = dyn(4, I.c); I.d = dyn(4, I.d); } I.cap = cap;
    for (const m of l.parts) { m.geometry.dispose(); m.instanceMatrix = I.m; m.geometry.setAttribute('iA', I.a); if (I.pic) { m.geometry.setAttribute('iB', I.b); m.geometry.setAttribute('iC', I.c); m.geometry.setAttribute('iD', I.d); } I.p.forEach((p, i) => m.geometry.setAttribute('iP' + (i + 1), p)); } }
  /** list: vehicles in feet; vh: height of the picture in pixels */
  update(dt, camera, vh, list) { if (!this.pics) return; const P = this.plan, st = this.stats, cp = camera.position, A = this.at; if (Math.hypot(cp.x - A.x, cp.z - A.z) > 900 || Math.abs(cp.y - A.y) > 900) { A.set(Math.round(cp.x), Math.round(cp.y), Math.round(cp.z)); this.group.position.copy(A); this.group.updateMatrixWorld(true); } this.U.uEye.value.set((cp.x - A.x) / FT, (cp.y - A.y) / FT, (cp.z - A.z) / FT);
    this.F.setFromProjectionMatrix(this.M.multiplyMatrices(camera.projectionMatrix, this.I.copy(camera.matrixWorld).invert())); const pxm = vh / (2 * Math.tan(camera.fov * Math.PI / 360)) * 1.9 * FT, see = this.see; see.length = 0; st.triangles = st.calls = 0; st.levels.fill(0);
    for (const s of this.shells) s.hide(); for (const n in this.types) { const Y = this.types[n]; for (let L = 0; L < 4; L++) if (Y.lods[L]) Y.lods[L].inst.n = 0; } this.pics.inst.n = 0;
    for (const v of list) { const T = this.types[v.type], c = this.S.center.set(v.x + Math.sin(v.yaw) * T.mid * FT, v.z + T.h * FT / 2, -v.y - Math.cos(v.yaw) * T.mid * FT); this.S.radius = T.rad * FT; v.dist = Math.max(.3, c.distanceTo(cp) - this.S.radius * .5); if (!this.F.intersectsSphere(this.S)) { v.lod = -1; v.t = 1; continue; } v.px = pxm / v.dist; see.push(v); }
    see.sort((a, b) => (b.driven || 0) - (a.driven || 0) || a.dist - b.dist); let tris = see.length * 4, calls = 2; const used = new Set(), n = [0, 0, 0, 0];
    for (const v of see) { const T = this.types[v.type]; let L = PICTURE; if (v.driven) L = 0; else for (let i = this.first; i < 4; i++) if (v.px > P.near[i] * (v.lod >= 0 && v.lod <= i ? .86 : 1)) { L = i; break; }
      // what the page can afford, nearest first
      for (; L < PICTURE; L++) { const d = T.info.levels[L], k = v.type + L, parts = (d.solid ? 1 : 0) + (d.glass ? 1 : 0) + (d.decal ? 1 : 0), stay = v.lod === L ? 1.12 : 1; if (L === 3) { L = PICTURE; break; } if (!v.driven && (n[L] >= P.most[L] + (stay > 1 ? 1 : 0) || tris + d.tris > P.tris * stay || !used.has(k) && calls + parts > P.calls * stay)) continue; if (!T.lods[L]) { this.want(T, L); let q = L + 1; while (q < 3 && !T.lods[q]) q++; if (q === 3) q = PICTURE; if (q > L) { if (q < PICTURE) L = q - 1; else { L = PICTURE; break; } continue; } } tris += d.tris; n[L]++; if (!used.has(k)) { used.add(k); calls += parts; } break; }
      if (v.lod !== L) { if (v.lod >= 0 && v.t >= 1) { v.old = v.lod; v.t = 0; } else if (v.lod < 0) { v.t = 1; v.old = -1; } v.lod = L; } if (v.t < 1) { v.t += dt / .3; if (v.t >= 1) v.old = -1; }
      this.E.set(v.pitch || 0, Math.PI - v.yaw, v.roll || 0, 'YXZ'); this.Q.setFromEuler(this.E); this.I.compose(this.V.set((v.x - A.x) / FT, (v.z - A.y) / FT, (-v.y - A.z) / FT), this.Q, this.one); const f = v.fade ?? 1;
      if (v.shell?.ready && (v.driven || v.px > P.near[1] * .8)) { v.shell.draw(this, T, v, f); v.old = -1; v.t = 1; st.levels[L]++; continue; }
      if (v.old >= 0 && v.t < 1 && T.lods[v.old]) { this.put(T, v.old, v, -Math.max(.001, v.t)); this.put(T, L, v, Math.max(.001, v.t)); } else this.put(T, L, v, f); st.levels[L]++; }
    for (const k in this.types) { const Y = this.types[k]; for (let L = 0; L < 4; L++) if (Y.lods[L]) this.flush(Y.lods[L]); } this.flush(this.pics); this.floor(see); this.shine(see, camera); st.mb = this.bytes / 1048576; st.wanted = this.queue.length + this.busy; this.work(); }
  floor(see) { const night = this.U.uNight.value > .02, A = this.at; this.flat[1].material.opacity = .03 * this.U.uNight.value; this.flat.forEach((m, k) => { let n = 0; if (!k || night) for (const v of see) { if (n >= 512) break; const T = this.types[v.type], B = T.info.box; if (v.fade < .5 || k && (T.info.kind === 'horse' || v.still)) continue; const w = (B[1][0] - B[0][0]) * (k ? 2.9 : 1.28), l = k ? 17 : (B[1][2] - B[0][2]) * 1.14, mid = k ? B[1][2] + 8.2 : T.mid; this.E.set((k ? v.beam : v.slope) ?? v.slope ?? v.pitch ?? 0, Math.PI - v.yaw, 0, 'YXZ'); this.Q.setFromEuler(this.E); this.V.set(0, .02 + k * .035, mid).applyQuaternion(this.Q); this.V.x += (v.x - A.x) / FT; this.V.y += (v.z - A.y) / FT; this.V.z += (-v.y - A.z) / FT; this.I.compose(this.V, this.Q, this.S.center.set(w, 1, l)).toArray(m.instanceMatrix.array, n++ * 16); } m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true; this.stats.triangles += n * 2; this.stats.calls++; } }); }
  flush(l) { const I = l.inst, st = this.stats; for (const m of l.parts) { m.visible = I.n > 0; m.count = I.n; } if (!I.n) return; for (const a of [I.m, I.a, ...I.p, ...(I.pic ? [I.b, I.c, I.d] : [])]) { a.clearUpdateRanges(); a.addUpdateRange(0, I.n * a.itemSize); a.needsUpdate = true; } st.triangles += l.tris * I.n; st.calls += l.parts.length; }
  put(T, L, v, fade, l = T.lods[L]) { const I = l.inst; if (I.n >= I.cap) this.grow(l, I.cap * 2); const i = I.n++, c = T.cols[v.paint % T.cols.length], j = i * 4; this.I.toArray(I.m.array, i * 16); const a = I.a.array; a[j + 2] = fade; if (I.pic) { const b = T.info.pic; I.b.array.set(b.e, j); I.b.array[j + 3] = b.az; I.c.array.set(b.at, j); I.d.array.set(b.c, j); I.d.array[j + 3] = b.pad; a[j] = a[j + 1] = a[j + 3] = 0; } else { a[j] = v.spin; a[j + 1] = v.steer; a[j + 3] = v.gait ?? 0; } for (let k = 0; k < 3; k++) { const p = I.p[k].array, q = c[k]; p[i * 3] = q[0]; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = q[2]; } }
  dispose() { this.dead = true; this.group.traverse(m => { if (!m.isMesh) return; m.geometry.dispose(); for (const u of ['map']) m.material[u]?.dispose(); m.material.dispose(); m.dispose?.(); }); this.group.removeFromParent(); this.packs = {}; }
}

/* ============ Streets for traffic =========================================================================================== */
// The 1928 street net (city-join/traffic-net) as the traffic uses it: lanes and turns with the cars that are on them, made only where the viewer is. No three.js. Feet; x east, y north.
const hyp = Math.hypot, clampTrafficRoads = (v, a, b) => Math.min(b, Math.max(a, v));
/** a line x y z ... with running length; at(s, o) writes place and direction */
class Curve {
  constructor(p) { const n = p.length / 3, c = this.c = new Float32Array(n); this.p = p; this.np = n; for (let i = 1, q = 3; i < n; i++, q += 3) c[i] = c[i - 1] + hyp(p[q] - p[q - 3], p[q + 1] - p[q - 2]); this.len = c[n - 1]; this.k = 0; }
  at(s, o) { const c = this.c, m = this.np - 2, p = this.p; let i = Math.min(this.k, m); while (i < m && c[i + 1] < s) i++; while (i > 0 && c[i] > s) i--; this.k = i; const a = i * 3, L = c[i + 1] - c[i] || 1, t = (s - c[i]) / L, X = p[a + 3] - p[a], Y = p[a + 4] - p[a + 1]; o.x = p[a] + X * t; o.y = p[a + 1] + Y * t; o.z = p[a + 2] + (p[a + 5] - p[a + 2]) * t; o.dx = X / L; o.dy = Y / L; return o; }
}
// where a street line has a corner between two crossings: how fast a car may take it
function bends(l) { const p = l.p, o = []; for (let i = 3; i + 5 < p.length; i += 3) { const a = Math.atan2(p[i + 1] - p[i - 2], p[i] - p[i - 3]), b = Math.atan2(p[i + 4] - p[i + 1], p[i + 3] - p[i]); let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; if (d > .2) o.push([l.c[i / 3], Math.max(6, 8 / d)]); } return o.length ? o : null; }
const RANK = { boulevard: 4, main: 3, 'park drive': 3, works: 2, shops: 2, country: 2, homes: 1, lane: 0 };
class Roads {
  constructor(net) { this.net = net; this.E = new Map(); this.N = new Map(); this.tid = 0; this.version = 0; const M = net.count, len = this.len = new Float32Array(M), mph = this.mph = new Float32Array(M), slow = this.slow = new Float32Array(M), kind = this.flags = new Uint8Array(M);
    for (let i = 0; i < M; i++) { const e = net.edge(i); len[i] = e.length; mph[i] = Math.max(12, e.mph) * 1.467; slow[i] = e.kind === 'homes' ? 1.35 : e.kind === 'lane' ? 7 : e.kind === 'boulevard' && e.lanes > 1 ? .8 : 1; kind[i] = (e.trucks ? 1 : 0) | (e.busy > .7 ? 2 : 0) | (e.kind === 'boulevard' ? 4 : 0) | (e.waiting && !net.waiting ? 8 : 0) | (e.kind === 'boulevard' && /^(North |South )?Michigan Avenue|^Wacker Drive/.test(e.name || '') ? 16 : 0); }
    this.cost = new Float32Array(2 * M); this.prev = new Int32Array(2 * M); this.stamp = new Int32Array(2 * M); this.run = 0; this.good = null; }
  /** only streets one can come back from: the largest set of directed streets that all reach each other. Works in slices: call until it is true */
  settle(ms = 4) { if (this.good) return true; const net = this.net, N = net.count * 2, t0 = performance.now(); let q = this.st; if (!q) { q = this.st = { idx: new Int32Array(N).fill(-1), low: new Int32Array(N), on: new Uint8Array(N), comp: new Int32Array(N).fill(-1), st: [], W: [], r: 0, t: 0, nc: 0, best: -1, size: 0 }; } const { idx, low, on, comp, st, W } = q, nx = a => { const o = [], L = net.leaving(net.head(a)); for (let i = 0; i < L.length; i++) if (net.allowed(a, L[i])) o.push(L[i]); return o; };
    for (let n = 0; ; n++) { if ((n & 255) === 0 && performance.now() - t0 > ms) return false;
      if (!W.length) { while (q.r < N && (idx[q.r] >= 0 || this.flags[q.r >> 1] & 8)) q.r++; if (q.r >= N) break; const r = q.r; idx[r] = low[r] = q.t++; st.push(r); on[r] = 1; W.push([r, nx(r), 0]); }
      const f = W[W.length - 1], v = f[0]; if (f[2] < f[1].length) { const w = f[1][f[2]++]; if (idx[w] < 0) { idx[w] = low[w] = q.t++; st.push(w); on[w] = 1; W.push([w, nx(w), 0]); } else if (on[w]) low[v] = Math.min(low[v], idx[w]); }
      else { W.pop(); if (W.length) { const u = W[W.length - 1][0]; low[u] = Math.min(low[u], low[v]); } if (low[v] === idx[v]) { let k = 0, w; do { w = st.pop(); on[w] = 0; comp[w] = q.nc; k++; } while (w !== v); if (k > q.size) { q.size = k; q.best = q.nc; } q.nc++; } } }
    const g = this.good = new Uint8Array(N); let n = 0; for (let i = 0; i < N; i++) n += g[i] = comp[i] === q.best ? 1 : 0; this.lost = N - n; this.st = null; return true; }
  edge(i) { let e = this.E.get(i); if (e) return e; const net = this.net, q = net.edge(i); e = { i, name: q.name, half: q.half, len: q.length, cls: q.kind, busy: q.busy, horse: q.horse, tracks: q.tracks, lanes: q.lanes, back: q.lanes, park: q.parking, speed: q.mph * 1.467, trucks: q.trucks, surface: q.surface, raised: q.raised, rank: RANK[q.kind] ?? 1, A: this.node(net.tail(2 * i)), B: this.node(net.head(2 * i)), dirs: [null, null], slots: null, parked: null }; const m = net.spot(i, q.length / 2); e.mx = m[0]; e.my = m[1]; e.ns = Math.abs(Math.sin(m[3])) > .7; this.E.set(i, e); return e; }
  node(k) { let n = this.N.get(k); if (n) return n; const net = this.net, c = net.control(k); n = { i: k, x: net.nodes.x[k], y: net.nodes.y[k], control: c === 'signal' ? 'lights' : c === 'stop' ? 'stop' : null, occ: [], wait: [], arcs: [...net.leaving(k)], all: null }; this.N.set(k, n); return n; }
  around(n) { return n.all ||= n.arcs.map(a => this.edge(a >> 1)); }
  near(x, y, r) { return this.net.edges(x, y, r).map(i => this.edge(i)); }
  /** forget streets far from here that no car is on or about to use */
  sweep(x, y, r, used) { if (this.E.size < 1600) return; for (const [i, e] of this.E) if (hyp(e.mx - x, e.my - y) > r && !used.has(i)) this.E.delete(i); const keep = new Set(); for (const e of this.E.values()) { keep.add(e.A.i); keep.add(e.B.i); for (const D of e.dirs) if (D) for (const l of D) l.out = null; } for (const [k, n] of this.N) { n.all = null; if (!keep.has(k)) this.N.delete(k); } }
  /** lanes of one direction, from crossing to crossing; lane 0 is next to the middle */
  lanes(e, d) { return e.dirs[d] ||= (() => { const L = [], arc = e.i * 2 + d, n = e.lanes; for (let i = 0; i < n; i++) { const g = this.net.lane(arc, i), l = new Curve(g.pts); l.x = this.net.offset(e.i, i); l.e = e; l.d = d; l.i = i; l.n = n; l.s0 = g.from; l.s1 = g.to; l.cars = []; l.kind = 0; l.out = null; l.bends = bends(l); L.push(l); } L.curb = e.half - 3.6; return L; })(); }
  end(e, d) { return d ? e.A : e.B; }
  /** the way from a lane into the next street's lane; made once */
  turn(l, e2, d2, force = -1) { const M = l.out ||= new Map(), k = (e2.i * 2 + d2) * 16 + force + 1; let T = M.get(k); if (T) return T; const N = this.end(l.e, l.d), R = this.lanes(e2, d2), a = {}, b = {}; l.at(l.len, a); a.z = l.p[l.p.length - 1]; R[0].at(0, b); const cr = a.dx * b.dy - a.dy * b.dx, dt = a.dx * b.dx + a.dy * b.dy, way = dt > .86 ? 0 : cr > 0 ? 1 : -1;      // 1 left, -1 right
    const j = force >= 0 ? Math.min(force, R.length - 1) : way > 0 ? Math.min(l.i, R.length - 1) : way < 0 ? R.length - 1 : R.length === l.n ? l.i : Math.min(R.length - 1, Math.round(l.i / Math.max(1, l.n - 1) * (R.length - 1))), t = R[j];
    let P, r = 999; if (way && (way > 0 ? l.i === 0 && j === 0 : l.i === l.n - 1 && j === R.length - 1)) { const g = this.net.turn(l.e.i * 2 + l.d, e2.i * 2 + d2, l.i); P = g.pts; r = g.radius; } else { t.at(0, b); const D = hyp(b.x - a.x, b.y - a.y) || 1, ang = Math.acos(clampTrafficRoads(dt, -1, 1)), h = ang < .1 ? D / 3 : Math.min(D * .62, 4 / 3 * Math.tan(ang / 4) * D / (2 * Math.sin(ang / 2))), n = Math.max(2, Math.ceil(D / (ang < .1 ? 14 : 4))); P = new Float32Array(n * 3 + 3); for (let i = 0; i <= n; i++) { const u = i / n, v = 1 - u, A = v * v * v, B = 3 * v * v * u, C = 3 * v * u * u, E = u * u * u; P[i * 3] = A * a.x + B * (a.x + a.dx * h) + C * (b.x - b.dx * h) + E * b.x; P[i * 3 + 1] = A * a.y + B * (a.y + a.dy * h) + C * (b.y - b.dy * h) + E * b.y; P[i * 3 + 2] = a.z + (b.z - a.z) * u; } r = ang < .1 ? 999 : D / (2 * Math.sin(ang / 2)); }
    T = new Curve(P); T.kind = 1; T.node = N; T.from = l; T.to = t; T.way = way; T.cars = []; T.r = Math.max(8, r); T.hit = new Map(); T.id = ++this.tid; T.ns = Math.abs(a.dy) > Math.abs(a.dx); M.set(k, T); return T; }
  /** do two ways through one crossing get into each other's way? */
  cross(a, b) { if (a === b || a.from === b.from) return false; let v = a.hit.get(b.id); if (v !== undefined) return v; v = a.to === b.to; const p = a.p, q = b.p; for (let i = 0; !v && i < p.length; i += 3) for (let j = 0; j < q.length; j += 3) { const dx = p[i] - q[j], dy = p[i + 1] - q[j + 1]; if (dx * dx + dy * dy < 56) { v = true; break; } } if (!v) { const S = (ax, ay, bx, by, x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax); for (let i = 0; !v && i + 3 < p.length; i += 3) for (let j = 0; j + 3 < q.length; j += 3) if (S(p[i], p[i + 1], p[i + 3], p[i + 4], q[j], q[j + 1]) * S(p[i], p[i + 1], p[i + 3], p[i + 4], q[j + 3], q[j + 4]) < 0 && S(q[j], q[j + 1], q[j + 3], q[j + 4], p[i], p[i + 1]) * S(q[j], q[j + 1], q[j + 3], q[j + 4], p[i + 3], p[i + 4]) < 0) { v = true; break; } } a.hit.set(b.id, v); b.hit.set(a.id, v); return v; }
  /** the quickest way for this kind of driver, as a list of arcs (street * 2 + direction), the first one included. It never turns back where it stands, and every driver judges the streets a little differently */
  route(S, G, who = 'car', rnd = Math.random, max = 3500) { const { net, good, cost, prev, stamp, len, mph, slow, flags } = this; if (!good[S] || !good[G]) return null; const run = ++this.run, salt = 1 + (rnd() * 9999 | 0), nx = net.nodes.x, ny = net.nodes.y, gx = nx[net.tail(G)], gy = ny[net.tail(G)], cart = who === 'cart', heavy = who === 'truck' || cart, bus = who === 'bus', V = cart ? 16 : 55, H = [], K = [];
    const push = (a, f) => { let i = H.length; H.push(a); K.push(f); while (i) { const p = (i - 1) >> 1; if (K[p] <= f) break; H[i] = H[p]; K[i] = K[p]; i = p; } H[i] = a; K[i] = f; }, pop = () => { const a = H[0], x = H.pop(), f = K.pop(), n = H.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= f) break; H[i] = H[c]; K[i] = K[c]; i = c; } H[i] = x; K[i] = f; } return a; };
    const done = new Set(); let first = true; push(S, 0); stamp[S] = run; cost[S] = 0; while (H.length && max--) { const a = pop(); if (!first && done.has(a)) continue; if (a === G && !first) { const o = [a]; let b = a; do { b = prev[b]; o.push(b); } while (b !== S && o.length < 3000); return o.reverse(); } const c0 = first ? 0 : cost[a]; if (!first) done.add(a); else stamp[S] = 0; first = false; const L = net.leaving(net.head(a)), xa = nx[net.head(a)] - nx[net.tail(a)], ya = ny[net.head(a)] - ny[net.tail(a)];
      for (let i = 0; i < L.length; i++) { const b = L[i], e = b >> 1; if (!good[b] || done.has(b) || !net.allowed(a, b)) continue; const f = flags[e]; let c = len[e] / (cart ? 13 : mph[e]) * slow[e] * (1 + ((Math.imul(b + 7, salt) >>> 5) % 100) * .0035); if (heavy && !(f & 1)) c *= 5; if (cart && f & 2) c *= 3; if (cart && f & 16) c *= 300; /* no horse on Michigan Avenue or upper Wacker Drive: they have their own streets below (service-wagons.js) */ if (bus && !(f & 4)) c *= 4; const n = net.head(b), xb = nx[n] - nx[net.tail(b)], yb = ny[n] - ny[net.tail(b)], cr = (xa * yb - ya * xb) / (hyp(xa, ya) * hyp(xb, yb) || 1); c += c0 + (cr > .5 ? 7 : cr < -.5 ? 3 : 1); if (stamp[b] === run && cost[b] <= c) continue; stamp[b] = run; cost[b] = c; prev[b] = a; push(b, c + 1.25 * hyp(nx[n] - gx, ny[n] - gy) / V); } }
    return null; }
}

/* ============ Trips ========================================================================================================= */
// Moving traffic: everyone has a place they left and a place they are going to, stops there, and goes home again by another way. No three.js. Feet and seconds.
const clampTrips = (v, a, b) => Math.min(b, Math.max(a, v));
const rm = (a, v) => { const i = a.indexOf(v); if (i >= 0) { a[i] = a[a.length - 1]; a.length--; } };
/** who drives where. from, to: kinds of places; stay: seconds at each end; roam: goes on to the next stop instead of home */
const PURPOSE = {
  work: { who: 'car', from: ['home'], to: ['works', 'office', 'office', 'freight house'], stay: [60, 240] }, shop: { who: 'car', from: ['home'], to: ['shop', 'shop', 'landmark'], stay: [25, 90] }, station: { who: 'car', from: ['station'], to: ['home', 'hotel', 'office'], stay: [20, 45] }, visit: { who: 'car', from: ['home', 'garage'], to: ['park', 'home', 'landmark', 'farm'], stay: [40, 160] },
  cab: { who: 'car', from: ['station', 'hotel', 'garage'], to: ['hotel', 'shop', 'home', 'office', 'station', 'landmark'], stay: [7, 18], roam: 1 }, police: { who: 'car', from: ['office', 'garage'], to: ['shop', 'park', 'home', 'station'], stay: [15, 60], roam: 1 },
  haul: { who: 'truck', from: ['freight house', 'works'], to: ['shop', 'works', 'freight house', 'station'], stay: [30, 80] }, coal: { who: 'truck', from: ['freight house', 'works'], to: ['home', 'works', 'hotel', 'office'], stay: [40, 90] }, deliver: { who: 'truck', from: ['shop', 'works'], to: ['home', 'shop', 'hotel'], stay: [12, 30], roam: 1 },
  milk: { who: 'cart', from: ['stable', 'freight house'], to: ['home', 'home', 'shop'], stay: [14, 34], roam: 1 }, dray: { who: 'cart', from: ['freight house', 'stable', 'station'], to: ['works', 'shop', 'freight house'], stay: [30, 80] },
  bus: { who: 'bus', from: ['park', 'hotel', 'station', 'landmark'], to: ['park', 'hotel', 'shop', 'landmark', 'station'], stay: [8, 14], roam: 1 },
  farm: { who: 'car', from: ['farm'], to: ['shop', 'station', 'farm', 'freight house'], stay: [40, 120] }, crop: { who: 'cart', from: ['farm'], to: ['station', 'freight house', 'shop', 'farm'], stay: [40, 100] },
};
const ANY = ['home', 'shop', 'works', 'office'];
class Trips {
  // types: { name: { front, back, wide, base, speed, accel, side, purpose } } in feet; mix(street, parked) gives [[name, weight], ...]; make(c) and free(c) tell the picture side
  constructor(roads, { types, mix, make, free, rnd = Math.random, max = 180, still = 80, radius = 2200 }) { Object.assign(this, { roads, types, mix, make, free, rnd, max, still, radius, list: [], t: 0, wish: [], cx: 1e9, cy: 0, load: 1, routes: 0, failed: 0, avoid: [], arrivals: 0, kinds: new Map(), parked: 0, spent: 0 }); this.o = {}; }
  /** the places loaded round the viewer */
  setPlaces(list) { const K = this.kinds; K.clear(); for (const p of list) { if (!this.roads.good[p.arc]) continue; let a = K.get(p.kind); if (!a) K.set(p.kind, a = []); a.push(p); } }
  // the streets round the viewer and how many cars each direction should have
  region(x, y, force) { if (!force && Math.hypot(x - this.cx, y - this.cy) < this.radius * .1) return; this.cx = x; this.cy = y; const R = this.radius, L = []; let s = 0, S = 0; for (const e of this.roads.near(x, y, R)) { const q = Math.hypot(e.mx - x, e.my - y); if (q > R) continue; for (let d = 0; d < 2; d++) if (this.roads.good[e.i * 2 + d]) { const w = { e, d, q, want: e.cls === 'lane' ? 0 : this.want(e), still: this.stand(e) }; L.push(w); s += w.want; S += w.still; } } L.sort((a, b) => a.q - b.q); this.wish = L; this.total = s; this.rest = S;
    // more wished for than there may be: the near streets and the great avenue keep theirs, the far ones give first. A share for each, so that all together make the number allowed
    const share = (key, to, max, great) => { let lo = 0, hi = 60; const f = k => { let t = 0; for (const w of L) { const p = (1 - .8 * w.q / R) ** 2 * (great && w.e.cls === 'boulevard' && w.e.lanes > 2 ? 3 : 1); t += w[to] = w[key] * Math.min(1, k * p); } return t; }; if (f(60) <= max) return; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; f(m) > max ? hi = m : lo = m; } f(lo); };
    share('want', 'aim', this.max, true); this.due = L.reduce((t, w) => t + w.aim, 0); share('still', 'rows', this.still, false); }
  want(e) { return e.len / 1000 * e.lanes * (.32 + (e.cls === 'boulevard' && e.lanes > 2 ? 19 : 13) * e.busy ** 1.5) * this.load; }
  /** cars standing at the kerb of one side */
  stand(e) { return !e.park ? 0 : (this.noPark?.(e) ? .14 : 1) * e.len / 1000 * (e.cls === 'shops' ? 9 : e.cls === 'main' ? 7 : e.cls === 'works' ? 3.4 : e.cls === 'boulevard' ? 2 : 2.6); }
  choose(A) { let s = 0; for (const a of A) s += a[1]; let r = this.rnd() * s; for (const a of A) if ((r -= a[1]) <= 0) return a[0]; return A.length ? A[A.length - 1][0] : null; }
  /** a place of one of these kinds, not too near and not too far from x, y */
  place(kinds, x, y, near = 600, far = 6500) { const K = this.kinds; let best = null, bs = -1; for (let i = 0; i < 16; i++) { let A = K.get(kinds[Math.floor(this.rnd() * kinds.length)]); if (!A && i > 9) A = K.get(ANY[Math.floor(this.rnd() * 4)]); if (!A) continue; const p = A[Math.floor(this.rnd() * A.length)], q = Math.hypot(p.x - x, p.y - y), f = (q < near ? q / near * .3 : q > far ? .2 * far / q : 1 - .5 * q / far) * (.5 + this.rnd()); if (f > bs) { bs = f; best = p; } } return best; }
  who(c) { return PURPOSE[c.why].who; }
  body(name, T, e, d, l, s, why) { const o = l.at(s, {}); return { name, T, why, home: null, to: null, from: null, s, u: 0, lat: 0, latT: 0, path: [l], k: 0, route: [e.i * 2 + d], ri: 0, wait: 0, stay: 0, gap0: 5 + this.rnd() * 4, hd: .9 + this.rnd() * .7, v0: T.speed * (.88 + this.rnd() * .24), x: o.x, y: o.y, z: o.z, yaw: Math.atan2(o.dx, o.dy), rx: o.x - o.dx * T.base, ry: o.y - o.dy * T.base, spin: 0, a: 0, steer: 0, off: (this.rnd() - .5) * 1.1, age: 0 }; }
  /** put a new one on a lane, already on its way */
  spawn(w, hidden) { const { e, d } = w, R = this.roads, name = this.choose(this.mix(e)); if (!name) return null; const T = this.types[name]; if (!T) return null; const L = R.lanes(e, d), P = T.purpose, why = P[Math.floor(this.rnd() * P.length)], U = PURPOSE[why], li = U.who === 'car' ? Math.floor(this.rnd() * L.length) : L.length - 1, l = L[li]; if (l.len < T.front + T.back + 14) return null;
    let s = -1; for (let k = 0; k < 4 && s < 0; k++) { const q = T.back + 4 + this.rnd() * (l.len - T.front - T.back - 12); if (l.cars.every(o => o.state === 'stay' && o.lat > 5 || (q > o.s ? q - T.back - 9 > o.s + o.T.front : q + T.front + 9 < o.s - o.T.back))) s = q; } if (s < 0) return null; const o = l.at(s, {}); if (hidden && !hidden(o.x, o.y)) return null; if (this.avoid.some(a => Math.hypot(a.x - o.x, a.y - o.y) < 60)) return null;
    const c = this.body(name, T, e, d, l, s, why); c.home = c.from = this.place(U.from, o.x, o.y); const to = this.place(U.to, o.x, o.y); if (!to || !c.home || c.home === to) { this.failed++; return null; } if (!this.plan(c, e, d, to, s)) return null; c.u = Math.min(T.speed, e.speed) * .6; l.cars.push(c); this.list.push(c); this.make(c); return c; }
  /** one that stands at the kerb and will leave some time */
  stands(w, hidden) { const { e, d } = w, R = this.roads, name = this.choose(this.mix(e, true)); const T = this.types[name]; if (!T) return null; const L = R.lanes(e, d), l = L[L.length - 1], h = T.front + T.back + 5, D = (e.slots ||= [[], []])[d]; if (l.len < h + 60) return null; const s = T.back + 28 + this.rnd() * (l.len - h - 52); if (D.some(q => Math.abs(q.s - s) < (q.h + h) / 2)) return null; const o = l.at(s, {}); if (hidden && !hidden(o.x, o.y)) return null; const P = T.purpose, why = P[Math.floor(this.rnd() * P.length)], U = PURPOSE[why], c = this.body(name, T, e, d, l, s, why), a = this.place(U.from, o.x, o.y, 1, 1500); if (!a) return null;
    c.home = c.from = c.to = a; c.state = 'stay'; c.stay = 20 + this.rnd() ** 2 * 900; c.lat = c.latT = L.curb - l.x; c.off = (this.rnd() - .5) * .7; c.slot = { s, h, list: D }; D.push(c.slot); l.cars.push(c); this.list.push(c); this.parked++; this.pose(c, l, 0); c.rx = c.x - o.dx * T.base; c.ry = c.y - o.dy * T.base; c.yaw = Math.atan2(o.dx, o.dy) + (this.rnd() - .5) * .03; c.steer = 0; this.make(c); return c; }
  /** from where it is now to a place */
  plan(c, e, d, to, s) { const R = this.roads; this.routes++; const mine = to.arc === e.i * 2 + d, l0 = c.path[c.k]; let r; if (mine && to.dist - l0.s0 > (s ?? 0) + 70 && c.path.length === 1 + c.k) r = [to.arc]; else r = R.route(e.i * 2 + d, to.arc, this.who(c), this.rnd); if (!r) { this.failed++; return false; }
    const was = [c.to, c.path, c.route, c.ri, c.goal]; c.to = to; c.route = r; c.ri = 0; c.path = c.path.slice(0, c.k + 1); this.ahead(c); if (r.length === 1 && c.goal < s + 40) { [c.to, c.path, c.route, c.ri, c.goal] = was; return false; } c.state = 'go'; return true; }
  /** the next few streets of the route are laid out as real lanes and turns; the rest is only a list */
  ahead(c) { const R = this.roads, r = c.route, P = c.path; let l = P[P.length - 1]; while (c.ri < r.length - 1 && P.length - c.k < 7) { const a = r[++c.ri], T = R.turn(l, R.edge(a >> 1), a & 1, c.ri === r.length - 1 ? 7 : -1); P.push(T, T.to); l = T.to; } if (c.ri === r.length - 1) c.goal = clampTrips(c.to.dist - l.s0, Math.min(c.T.back + 6, l.len * .5), Math.max(l.len * .5, l.len - c.T.front - 6)); }
  drop(c) { const l = c.path[c.k]; rm(l.cars, c); if (c.node) { rm(c.node.occ, c); } for (const q of c.path) if (q.kind) rm(q.node.wait, c); if (c.slot) { rm(c.slot.list, c.slot); } const i = this.list.indexOf(c); if (i >= 0) this.list.splice(i, 1); if (c.state === 'stay') this.parked--; this.free(c); }
  /** fill up and clear away. see(x, y) true = the viewer would notice it appear there */
  tend(x, y, see, burst = 2, ms = 2) { this.region(x, y); const R2 = (this.radius * 1.1) ** 2, t0 = performance.now(); for (let i = this.list.length - 1; i >= 0; i--) { const c = this.list[i], q = (c.x - x) ** 2 + (c.y - y) ** 2; if (q > R2 || c.wait > 50 && !see(c.x, c.y)) this.drop(c); }
    const W = this.wish; if (!W.length || !this.kinds.size) return 0; let made = 0, room = Math.min(this.max, this.due) - (this.list.length - this.parked); const hid = (px, py) => !see(px, py), count = w => { let n = 0, m = 0; for (const l of this.roads.lanes(w.e, w.d)) for (const c of l.cars) c.state === 'stay' ? m++ : n++; return [n, m]; };
    for (let k = 0; k < burst * 12 && made < burst; k++) { if (performance.now() - t0 > ms) break; const w = W[Math.floor(this.rnd() ** 1.35 * W.length)], [n, m] = count(w); if (room > 0 && this.rnd() < w.aim - n && this.spawn(w, hid)) { made++; room--; continue; } if (this.parked < this.still && this.rnd() < w.rows - m && this.stands(w, hid)) made++; }
    // all are out, but gathered in the wrong streets: one that nobody sees goes home early
    if (room <= 0 && this.list.length) { const c = this.list[Math.floor(this.rnd() * this.list.length)], e = c.path[c.k].e; if (e && c.state !== 'stay' && !see(c.x, c.y)) { const w = W.find(w => w.e === e && w.d === c.path[c.k].d); if (!w || count(w)[0] > w.aim * 1.6 + 1) this.drop(c); } } return made; }
  /** the light is green for this way. The greater street gets the longer half; late: seconds more for one who waits to turn left */
  green(T, late = 0) { const n = T.node; if (n.control !== 'lights') return true; const h = this.half(n), p = this.turn(n); return T.ns ? p < h - 2 + late || p > 50 - .01 : p > h + 2 && p < 46 + late; }
  /** what the signal at a crossing shows, for js/night.js: [north and south, east and west], 0 red, 1 amber, 2 green */
  signal(k) { const n = this.roads.node(k), h = this.half(n), p = this.turn(n); return [p < h - 2 || p > 50 - .01 ? 2 : p < h + 1 ? 1 : 0, p > h + 2 && p < 46 ? 2 : p >= 46 && p < 49 ? 1 : 0]; }
  turn(n) { return (this.t + ((n.x * .013 + n.y * .021) % 1 + 1) % 1 * 50) % 50; }
  half(n) { if (n.half === undefined) { let a = 0, b = 0; for (const l of n.arcs) { const e = this.roads.edge(l >> 1), p = this.roads.net.spot(e.i, 0), q = this.roads.net.spot(e.i, e.len); if (Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0])) a = Math.max(a, e.rank); else b = Math.max(b, e.rank); } n.half = a > b ? 29 : a < b ? 17 : 23; } return n.half; }
  /** may it drive into the crossing now? */
  ask(c, T, dist) { const n = T.node; if (c.node === n && c.has === T) return true; for (const q of T.from.cars) if (q !== c && q.s > c.s && !q.has && !(q.lat > 5 && q.state === 'stay')) { rm(n.wait, c); return false; } const major = T.from.e.rank, lights = n.control === 'lights'; let top = n.top; if (top === undefined) { top = 0; for (const e of this.roads.around(n)) top = Math.max(top, e.rank); n.top = top; } const minor = !lights && n.arcs.length > 2 && (n.control === 'stop' ? major < top : major < top); let tail = 1e9; for (const o of T.to.cars) if (!(o.lat > 5 && o.state === 'stay')) tail = Math.min(tail, o.s - o.T.back); for (const o of n.occ) if (o.has.to === T.to && o !== c) tail -= o.T.front + o.T.back + 8; const long = c.T.front + c.T.back;
    // a stretch between two crossings that is shorter than the car: go in only if the next crossing is free too, and out of it first of all
    const boxed = T.from.len < long + 14, tight = T.to.len < long + 14, T2 = tight && c.path[c.path.indexOf(T) + 2]; if (c.wait > 45) { this.enter(c, T, n); return true; }
    if (T2) { let room = 1e9; for (const o of T2.to.cars) if (!(o.lat > 5 && o.state === 'stay')) room = Math.min(room, o.s - o.T.back); if (room < Math.min(long + 7, T2.to.len - 2) || T.to.cars.length || T2.node.occ.some(o => o !== c && this.roads.cross(o.has, T2))) { rm(n.wait, c); return false; } }
    if (!tight && tail < Math.min(long + 7, T.to.len - 2)) { rm(n.wait, c); return false; } if (boxed) { for (const o of n.occ) if (o !== c && this.roads.cross(o.has, T)) return false; this.enter(c, T, n); return true; } if (!this.green(T, T.way < 0 && c.u < 7 ? 3 : 0)) { rm(n.wait, c); return false; } if (minor && dist > 14) return false;
    if (!n.wait.includes(c)) { n.wait.push(c); c.want = T; } for (const o of n.occ) if (o !== c && this.roads.cross(o.has, T)) return false; for (const o of n.wait) { if (o === c) break; if (this.roads.cross(o.want, T) && this.t - (o.asked || 0) < .6 && (o.rank ?? 0) >= major) { c.asked = this.t; c.rank = major; return false; } } c.asked = this.t; c.rank = major;
    if (minor && this.ongoing(n, T, c)) return false; this.enter(c, T, n); return true; }
  enter(c, T, n) { rm(n.wait, c); if (c.node) rm(c.node.occ, c); n.occ.push(c); c.node = n; c.has = T; }
  // traffic on the bigger street that would be cut off
  ongoing(n, T, c) { if (c.wait > 14) return false; for (const a of n.arcs) { const e = this.roads.E.get(a >> 1); if (!e || e.rank < T.from.e.rank || e === T.from.e) continue; const D = e.dirs[(a & 1) ^ 1]; if (!D) continue; for (const l of D) for (const o of l.cars) if (o.u > 8 && l.len - o.s < o.u * 4.2 && o.state === 'go') return true; } return false; }
  step(dt) { this.t += dt; const L = this.list;
    for (const c of L) { const T = c.T, l = c.path[c.k]; c.age += dt; if (c.stun > 0) { c.stun -= dt; c.a = -9; c.wait = 0; if (c.state === 'stay') c.u = 0; continue; } if (c.state === 'stay') { c.stay -= dt; c.u = 0; c.a = 0; if (c.stay <= 0) this.leave(c, l); continue; }
      let gap = 1e9, hu = 99, lead = null; const nose = c.s + T.front; for (const q of l.cars) if (q !== c && q.s > c.s && !(q.lat > 5 && q.state === 'stay')) { const g = q.s - q.T.back - nose; if (g < gap) { gap = g; hu = q.u; lead = q; } }
      let far = l.len - c.s, k = c.k; const see = 40 + c.u * 4; while (far < see + T.front && gap > 1e8 && k + 1 < c.path.length) { const q = c.path[++k]; let m = 1e9; for (const z of q.cars) if (z !== c && !(z.lat > 5 && z.state === 'stay')) { const g = far + z.s - z.T.back - T.front; if (g < m) { m = g; hu = z.u; lead = z; } } gap = m; if (q.kind === 1) for (const z of q.node.occ) if (z !== c && z.has.from === q.from && z.has !== q && z.path[z.k] === z.has) { const g = far + z.s - z.T.back - T.front; if (g < gap) { gap = g; hu = z.u; } } far += q.len; }
      let vmax = Math.min(c.v0, l.kind ? 99 : l.e.speed * 1.05); if (l.kind) vmax = Math.min(vmax, Math.sqrt(T.side * l.r));
      const N = c.path[c.k + 1], last = !N; if (l.kind === 0 && N) { const stop = l.len - nose; if (stop < 30 + c.u * c.u / 8 && c.has !== N) { if (!this.ask(c, N, stop)) { if (stop < gap) { gap = Math.max(stop + 4, .1); hu = 0; } } } const v = Math.sqrt(T.side * N.r), q = Math.max(0, l.len - c.s); vmax = Math.min(vmax, Math.sqrt(v * v + 2 * 5 * q)); }
      if (l.bends) for (const b of l.bends) if (b[0] > c.s - 5) vmax = Math.min(vmax, Math.sqrt(b[1] * b[1] + 2 * 5 * Math.max(0, b[0] - c.s)));
      if (last) { const q = c.goal - c.s; vmax = Math.min(vmax, Math.sqrt(Math.max(0, 2 * 4.2 * q)) + .5); if (q < 130) { if (!c.slot) this.slot(c, l); c.latT = c.slot ? this.roads.lanes(l.e, l.d).curb - l.x : 0; } if (q < 1.2 && c.u < 3) { this.arrive(c); continue; } }
      for (const a of this.avoid) { const dx = a.x - c.x, dy = a.y - c.y, f = dx * Math.sin(c.yaw) + dy * Math.cos(c.yaw), r = Math.abs(dx * Math.cos(c.yaw) - dy * Math.sin(c.yaw)); if (f > 0 && f < 90 && r < T.wide + a.r + .8) { const g = f - T.front - a.r; if (g < gap) { gap = Math.max(.1, g); hu = Math.max(0, a.u || 0); } } }
      const A = T.accel, w = c.gap0 + Math.max(0, c.u * c.hd + c.u * (c.u - hu) / (2 * Math.sqrt(A * 6))); let a = A * (1 - (c.u / Math.max(1, vmax)) ** 4 - (gap < 1e8 ? (w / Math.max(.3, gap)) ** 2 : 0)); if (c.u > vmax + 1) a = Math.min(a, -7); c.a = clampTrips(a, -18, A); if (gap < 1.5) c.a = -20; if (c.halt > 0) { c.halt -= dt; c.a = Math.min(c.a, -13); } c.gap = gap; c.lead = lead; if (c.u < 1) c.wait += dt; else if (c.u > 6) c.wait = 0; }
    for (const c of L) { if (c.state === 'stay') continue; const u = Math.max(0, c.u + c.a * dt), ds = (c.u + u) / 2 * dt; c.u = u; c.s += ds; c.spin += ds; let l = c.path[c.k];
      if (c.lat !== c.latT) { const m = Math.min(.24 * ds, Math.abs(c.latT - c.lat)); c.lat += Math.sign(c.latT - c.lat) * m; }
      while (c.s > l.len && c.k + 1 < c.path.length) { c.s -= l.len; rm(l.cars, c); l = c.path[++c.k]; l.cars.push(c); if (l.kind === 0) { if (c.k > 4) { c.path.splice(0, c.k); c.k = 0; } this.ahead(c); } }
      if (c.node && l.kind === 0 && l !== c.has.from && c.s > c.T.back) { rm(c.node.occ, c); c.node = c.has = null; }
      if (l.kind === 0 && this.t > (c.look || 0)) { c.look = this.t + 1.2 + this.rnd(); this.pass(c, l); l = c.path[c.k]; } this.pose(c, l, ds); } }
  // where the body is: the front axle runs on the line, the back axle follows it like a real one
  pose(c, l, ds) { const o = l.at(Math.min(c.s, l.len), this.o), T = c.T; const j = c.lat + c.off + (c.sw || 0); if (c.sw) { const m = Math.min(Math.abs(c.sw), .2 * ds); c.sw -= Math.sign(c.sw) * m; if (Math.abs(c.sw) < .02) c.sw = 0; } c.x = o.x + o.dy * j; c.y = o.y - o.dx * j; c.z = o.z; let dx = c.x - c.rx, dy = c.y - c.ry, q = Math.hypot(dx, dy) || 1; dx /= q; dy /= q; c.rx = c.x - dx * T.base; c.ry = c.y - dy * T.base; const yaw = Math.atan2(dx, dy); let st = Math.atan2(o.dx, o.dy) - yaw; st = Math.atan2(Math.sin(st), Math.cos(st)); c.steer += (clampTrips(st, -.6, .6) - c.steer) * Math.min(1, ds * .6); c.yaw = yaw; }
  // round a slow one, or back to the kerb side
  pass(c, l) { const L = this.roads.lanes(l.e, l.d); if (L.length < 2 || c.lat || c.sw || c.u < 8 || c.T.slow) return; const left = l.len - c.s; if (left < 130 || c.has) return; const N = c.path[c.k + 1], slow = c.lead && c.gap < 90 && c.lead.v0 < c.v0 * .75; const want = !N ? L.length - 1 : N.way < 0 ? L.length - 1 : N.way > 0 ? 0 : slow ? (l.i ? l.i - 1 : l.i + 1) : l.i; if (want === l.i || slow && left < 260) return; const to = L[l.i + Math.sign(want - l.i)], s = c.s * to.len / l.len; for (const q of to.cars) if (!(q.lat > 5 && q.state === 'stay') && (q.s > s ? q.s - q.T.back - s - c.T.front < 14 : s - c.T.back - q.s - q.T.front < 12 + Math.max(0, q.u - c.u) * 1.5)) return;
    rm(l.cars, c); to.cars.push(c); c.s = s; c.sw = l.x - to.x; c.path = c.path.slice(0, c.k); c.path.push(to); const at = c.route.lastIndexOf(l.e.i * 2 + l.d, c.ri); if (at >= 0) c.ri = at; for (const q of [N]) if (q) rm(q.node.wait, c); this.ahead(c); }
  // a free piece of kerb near the door
  slot(c, l) { const E = l.e, D = (E.slots ||= [[], []])[l.d], h = c.T.front + c.T.back + 5; for (let k = 0; k < 9; k++) { const s = c.goal + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * h; if (s < c.s + 45 || s > l.len - c.T.front - 6) continue; if (D.every(q => Math.abs(q.s - s) > (q.h + h) / 2)) { c.slot = { s, h, list: D }; D.push(c.slot); c.goal = s; return; } } if (!c.tried) { c.tried = 1; c.goal = Math.max(c.goal, Math.min(l.len - c.T.front - 8, c.s + 60)); } }
  arrive(c) { c.state = 'stay'; this.parked++; this.arrivals++; c.u = 0; c.tried = 0; const S = PURPOSE[c.why].stay, kerb = c.slot && c.lat > 5; c.stay = kerb ? S[0] + this.rnd() * (S[1] - S[0]) : 4 + this.rnd() * 5; c.trips = (c.trips || 0) + 1; if (c.node) { rm(c.node.occ, c); c.node = c.has = null; } }
  // off again: home, or on to the next stop
  leave(c, l) { for (const q of l.cars) if (q !== c && !(q.lat > 5 && q.state === 'stay') && q.s - q.T.back < c.s + c.T.front + 6 && q.s + q.T.front + q.u * 2.6 > c.s - c.T.back - 5) { c.stay = .6; return; } if (this.spent > 0) { c.stay = .1; return; } this.spent++; const U = PURPOSE[c.why]; let to; if (U.roam) to = this.place(this.rnd() < .25 ? U.from : U.to, c.x, c.y, 500, 5000); else to = c.to === c.home ? this.place(U.to, c.x, c.y) : c.home; if (!to || to === c.to) { c.stay = 6; return; } const was = c.to; if (!this.plan(c, l.e, l.d, to, c.s)) { c.stay = 8; c.stuck = (c.stuck || 0) + 1; if (c.stuck > 3) c.wait = 99; return; } this.parked--; c.from = was; c.stuck = 0; c.latT = 0; c.wait = 0; if (c.slot) { rm(c.slot.list, c.slot); c.slot = null; } }
}

/* ============ Traffic, all together ========================================================================================= */
// Cars, trucks, buses and wagons on the streets of 1928. Every one of them left some place, is on its way to another, stops there and goes home by another way.
// roads.js and trips.js do the driving, fleet.js the drawing. Rules: /land/CITY.md. See README.md.
const span = [1915, 1941];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
// what each vehicle is used for, and how it drives (feet, seconds)
const CAR = { speed: 38, accel: 5, side: 9 }, TRUCK = { speed: 28, accel: 3.4, side: 7 };
const USE = {
  yellowcab: { ...CAR, purpose: ['cab'] }, stude_cab: { ...CAR, purpose: ['cab'] }, yellow25: { ...CAR, purpose: ['cab'] }, checker22: { ...CAR, purpose: ['cab'] }, checker23: { ...CAR, purpose: ['cab'] },
  a_tudor: { ...CAR, purpose: ['work', 'shop', 'visit', 'station'] }, a_coupe: { ...CAR, purpose: ['work', 'shop', 'visit'] }, a_phaeton: { ...CAR, purpose: ['shop', 'visit', 'work'] }, t_coupe: { ...CAR, speed: 33, purpose: ['work', 'shop', 'farm'] }, t_touring: { ...CAR, speed: 33, purpose: ['work', 'visit', 'shop', 'farm'] }, chevrolet: { ...CAR, purpose: ['work', 'shop', 'visit', 'station'] }, studebaker: { ...CAR, purpose: ['work', 'shop', 'visit', 'station'] }, packard: { ...CAR, purpose: ['work', 'shop', 'visit', 'station'] }, duesenberg: { ...CAR, speed: 44, accel: 7, purpose: ['visit', 'shop'] }, racer: { ...CAR, speed: 46, accel: 8, purpose: ['visit'] }, a_police: { ...CAR, purpose: ['police'] },
  a_pickup: { ...CAR, speed: 34, purpose: ['deliver', 'farm', 'haul'] }, a_van: { ...CAR, speed: 32, purpose: ['deliver'] }, aa_lorry: { ...TRUCK, purpose: ['haul', 'deliver'] }, mack_van: { ...TRUCK, speed: 24, purpose: ['haul', 'deliver'] }, mack_coal: { ...TRUCK, speed: 22, accel: 2.8, purpose: ['coal'] },
  bus_open: { speed: 28, accel: 3, side: 6, purpose: ['bus'] }, bus_roofed: { speed: 28, accel: 3, side: 6, purpose: ['bus'] }, milk_wagon: { speed: 9, accel: 2.4, side: 4, slow: 1, purpose: ['dray', 'milk'] } };
// Who is on which street. The shares are guesses: half the cars of 1928 were still Fords, most of them Model T; the counted parts are only the number of cars and horse wagons in the city.
const CARS = [['t_touring', 13], ['t_coupe', 10], ['chevrolet', 12], ['studebaker', 6], ['a_tudor', 5], ['a_coupe', 3], ['a_phaeton', 3], ['packard', 3]], CABS = [['yellow25', 8], ['checker23', 5], ['checker22', 3], ['yellowcab', 2], ['stude_cab', 2]];
const more = (A, k) => A.map(([n, w]) => [n, w * k]), MIX = {};
/** loop: 0 out in the wards, 1 between the river, the lake and 12th Street; q: how busy the street is, h: share of horses */
function mix(e, still, loop) { const h = e.horse, key = `${e.cls}${still ? 's' : ''}${loop}${Math.round(h * 20)}${e.trucks}`; return MIX[key] ||= (() => { const b = e.cls === 'boulevard' || e.cls === 'park drive', works = e.cls === 'works', M = more(CARS, works ? .5 : 1), all = 55;
    if (still) { M.push(...more([['aa_lorry', 3], ['a_pickup', 3], ['a_van', 2], ['mack_van', 1]], b || e.cls === 'homes' ? .25 : works ? 5 : 1.2)); if (loop || b) M.push(['yellow25', 3], ['checker23', 2], ['packard', 4]); return M; }
    M.push(...more(CABS, loop ? 1.15 : b ? 1 : e.cls === 'homes' ? .12 : .35), ['a_police', .6]); if (b) M.push(['packard', 6], ['bus_open', loop ? 3.2 : 2], ['bus_roofed', loop ? 2.6 : 1.6], ['duesenberg', .5], ['racer', .15]);
    if (e.trucks) M.push(...more([['aa_lorry', 6], ['a_pickup', 4], ['a_van', 4], ['mack_van', 2.2], ['mack_coal', 2.6]], works ? 3.6 : e.cls === 'homes' ? .5 : 1)); let s = 0; for (const m of M) s += m[1]; if (h > .02) M.push(['milk_wagon', s * h / (1 - Math.min(.8, h))]); return M; })(); }

async function mount({ THREE, renderer, land, sky, quality = 0, phone = false, year = 1928, top = null, net: net$1 = null, light = false, first = 0 }) {
  phone ||= light; let on = true; const plan = PLANS[phone ? 'phone' : ['fast', 'good', 'best'][quality]] || PLANS.fast, amount = phone ? { max: 230, still: 80, r: 1700 } : quality ? { max: 720, still: 300, r: 2900 } : { max: 320, still: 120, r: 2000 };
  const fleet = new Fleet({ sky, plan, first }), group = fleet.group, stats = fleet.stats; group.name = 'traffic'; let roads = null, trips = null, dead = false, shown = year >= span[0] && year < span[1], ready = false;
  let seed = 1928; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  /* ---- the street net, and the places on it: one file, a square at a time ---- */
  const rest = () => new Promise(r => setTimeout(r, 0));
  const start = (async () => { const open = fleet.open(); if (!net$1) { const { createNet } = net; net$1 = await createNet(); if (land.falls) net$1.lower(land.falls); } await rest(); roads = new Roads(net$1); while (!roads.settle(4)) await rest(); { const e = net$1.nearest(2590, 3000); if (e && e.d < 20) (net$1.shut = [e.edge]); }      /* this piece of Huron Street runs through the walls of the Furniture Mart */ for (const i of [...net$1.closed || [], ...net$1.shut || []]) roads.good[2 * i] = roads.good[2 * i + 1] = 0; await open; if (dead) return;
    const types = {}; for (const n in USE) { const t = fleet.types[n]?.info; if (!t) continue; const back = Math.min(...t.pivots.slice(0, 6).map(p => p[2])); types[n] = { ...USE[n], front: t.box[1][2] * FT, back: -t.box[0][2] * FT, wide: t.box[1][0] * FT, base: -back * FT, wheel: t.pivots[0][1], horse: t.kind === 'horse' }; }
    trips = new Trips(roads, { types, mix: (e, still) => mix(e, still, e.mx > -3300 && e.mx < 1200 && e.my > -5200 && e.my < 1500 ? 1 : 0), make: dress, free() {}, rnd, max: amount.max, still: amount.still, radius: amount.r });
    // The Loop's rule against parking by day, 7 to 6: Wacker Drive, Michigan, Harrison and Market Street, where a car might stop for three minutes and a truck for thirty (city code as amended in March 1929, City of Chicago v. McKinley; that it held in 1928 already is a guess)
    trips.noPark = e => { const h = sky?.date?.hour ?? 14; return h > 7 && h < 18 && e.mx > -3050 && e.mx < 400 && e.my > -4450 && e.my < 350; }; ready = true; for (const [o, ...a] of waiting.splice(0)) Object.assign(o, stand(...a, true)), own[own.length - 1] = o; })().catch(e => console.warn('traffic:', e));
  /* ---- one vehicle's picture ---- */
  const dress = c => { const T = fleet.types[c.name], v = c.v = { type: c.name, x: c.x, y: c.y, z: 0, yaw: c.yaw, pitch: 0, roll: 0, spin: rnd() * 9, steer: 0, gait: 0, paint: Math.floor(rnd() * T.cols.length), lod: -1, old: -1, t: 1, fade: born ? 0 : 1, still: c.state === 'stay' }; c.px = c.x; c.py = c.y; c.pyaw = c.yaw; c.pspin = 0; c.zf = c.zr = NaN; c.when = 0; c.lean = c.nod = 0; };
  let born = false;
  /* ---- out of the traffic: what the player took, and what other parts of the city park at a kerb. The same models, drawn together with the rest ---- */
  const own = [], close = [], waiting = [];
  const stand = (type, x, y, z, yaw, paint, parked) => { const T = trips.types[type], mid = (T.front - T.back) / 2, o = { name: type, T, u: 0, state: 'stay', parked, driven: false }; o.v = { type, x: x + Math.sin(yaw) * mid * -1, y: y + Math.cos(yaw) * mid * -1, z, yaw, pitch: 0, roll: 0, spin: rnd() * 9, steer: 0, gait: 0, paint: paint ?? Math.floor(rnd() * 9), lod: -1, old: -1, t: 1, fade: 1, still: true }; own.push(o); return o; };
  /** how far a point is from a vehicle's body, feet; along and across in its own directions */
  const reach = (c, x, y) => { const v = c.v, T = c.T, dx = x - v.x, dy = y - v.y, s = Math.sin(v.yaw), o = Math.cos(v.yaw), f = dx * s + dy * o, q = dx * o - dy * s, a = Math.max(f - T.front, -T.back - f, 0), b = Math.max(Math.abs(q) - T.wide, 0); return Math.hypot(a, b); };
  const tall = c => fleet.types[c.name].h * FT;
  const api = {
    /** what other parts of the city drive themselves (js/service-wagons.js): { name, T: { front, back, wide }, v: { x, y, z, yaw }, u, state }. Cars brake for them, nobody walks or drives through them */ others: [],
    /** the vehicle someone on foot at x, y, z (his soles) can get into: { name, T, v, u, title } or null */
    near(x, y, z, far = 4.5) { let best = null, bd = far; for (const c of close) { if (c.T.horse || c.driven || c.u > 10 || Math.abs(c.v.z - z) > 5) continue; const d = reach(c, x, y); if (d < bd) { bd = d; best = c; } } return best; },
    /** the vehicles close by that somebody could touch or take */ around: () => close.filter(c => !c.driven && !c.T.horse).map(c => (c.T.tall ||= tall(c), c)), reachable: (c, x, y, z, far = 5, quick = 10) => !c.driven && !c.T.horse && c.u < quick && Math.abs(c.v.z - z) < 5 && reach(c, x, y) < far,
    title: c => fleet.types[c.name].info.title.replace(/,.*/, '').replace(/^Your y|^Y(?=ellow c)/, 'y').replace(/^D(?=ouble)/, 'd').replace(/^P(?=olice)/, 'p'),
    /** size and weight for js/cab.js */ info: c => fleet.types[c.name].info,
    /** out of the traffic with it: from now on its driver writes c.v, and the streets see only this one */
    take(c) { const o = api.claim(c); o.driven = true; o.v.driven = 1; o.v.still = false; o.v.beam = undefined; o.v.slope = undefined; const L = own.filter(q => !q.parked && !q.driven); if (L.length > 24) own.splice(own.indexOf(L[0]), 1); return o; },
    /** out of the traffic and standing still: somebody is at its door */ claim(c) { let o = c; if (!own.includes(c)) { trips.drop(c); o = { name: c.name, T: c.T, v: c.v, u: c.u }; o.v.fade = 1; own.push(o); } o.parked = false; return o; }, /** its driver sees somebody at his door and stops: keep asking */ halt(c) { c.halt = .4; },
    /** left standing where it is */ leave(o) { o.driven = false; o.v.driven = 0; o.v.still = true; o.u = 0; },
    /** parks a vehicle for another part of the city; x, y: its middle. Returns a handle; handle.v.z may be set when the paving comes in */
    park(type, x, y, z, yaw, paint) { const o = { type }; if (ready) return stand(type, x, y, z, yaw, paint, true); waiting.push([o, type, x, y, z, yaw, paint]); return o; },
    /** a vehicle's body stands there */ solid(x, y, z, r = .6) { for (const c of close) if (!c.driven && z < c.v.z + tall(c) - .5 && z > c.v.z - 5 && reach(c, x, y) < r) return true; return false; },
    /** pushes a round body out of all vehicles but one: { x, y, nx, ny, u } or null */
    push(x, y, z, r, but) { let hit = null; for (const c of close) { if (c === but || Math.abs(c.v.z - z) > 6 || reach(c, x, y) >= r) continue; const v = c.v, T = c.T, s = Math.sin(v.yaw), o = Math.cos(v.yaw), dx = x - v.x, dy = y - v.y, f = dx * s + dy * o, q = dx * o - dy * s, cf = clamp(f, -T.back, T.front), cq = clamp(q, -T.wide, T.wide); let nf = f - cf, nq = q - cq, d = Math.hypot(nf, nq), push; if (d > 1e-3) { nf /= d; nq /= d; push = r - d; } else { const e = [T.front - f, f + T.back, T.wide - q, q + T.wide], k = e.indexOf(Math.min(...e)); nf = [1, -1, 0, 0][k]; nq = [0, 0, 1, -1][k]; push = e[k] + r; } const nose = nf > .6, nx = nf * s + nq * o, ny = nf * o - nq * s; x += nx * push; y += ny * push; hit = { x, y, nx, ny, vx: s * (c.u || 0) + (c.kick?.vx || 0), vy: o * (c.u || 0) + (c.kick?.vy || 0), c }; if (nose && c.state !== 'stay') c.u = 0; } return hit; },
    /** the first vehicle a line meets: { c, t } or null. Map feet; but: one to leave out */
    pick(x, y, z, dx, dy, dz, far = 300, but = null) { let best = null, bt = far; for (const c of close) { if (c === but) continue; const v = c.v, T = c.T, s = Math.sin(v.yaw), o = Math.cos(v.yaw), px = x - v.x, py = y - v.y, A = [[px * s + py * o, dx * s + dy * o, -T.back, T.front], [px * o - py * s, dx * o - dy * s, -T.wide, T.wide], [z - v.z, dz, 0, tall(c)]]; let a = 0, b = bt; for (const [p, d, lo, hi] of A) { if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) b = -1; continue; } const u = (lo - p) / d, w = (hi - p) / d; a = Math.max(a, Math.min(u, w)); b = Math.min(b, Math.max(u, w)); } if (a <= b) { bt = a; best = c; } } return best ? { c: best, t: bt } : null; },
    /** vehicles within 130 ft of the eye */ get close() { return close; },
    /** pounds; Infinity for what never gives way: horses and what other parts drive */ weight: c => !c.v || c.T.horse || !(c.name in fleet.types) || api.others.includes(c) ? Infinity : 5.8 * (c.T.front + c.T.back) * c.T.wide * 2 * tall(c),
    /** a blow: what it adds to the vehicle's speed (ft/s, x east, y north) and turning (rad/s, clockwise). It slides on its tyres, its driver brakes, waits a moment and steers back into the lane */
    shove(c, vx, vy, w) { if (api.weight(c) === Infinity) return; const k = c.kick ||= { x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0 }, s = Math.sin(c.v.yaw), o = Math.cos(c.v.yaw), on = trips.list.includes(c); let along = vx * s + vy * o; const over = vx * o - vy * s; if (on && c.state !== 'stay') { const u = clamp(c.u + along, 0, 60); along -= u - c.u; c.u = u; } k.vx += s * along + o * over; k.vy += o * along - s * over; k.w = clamp(k.w + w, -2.2, 2.2); const n = Math.hypot(k.vx, k.vy); if (n > 40) { k.vx *= 40 / n; k.vy *= 40 / n; } if (on) c.stun = Math.max(c.stun || 0, Math.hypot(vx, vy) > 2 ? 1.4 + 1.6 * rnd() : .3); } };
  /* ---- after a blow: the slide, and the way back into the lane ---- */
  function slide(c, v, k, dt, ds) { const n = Math.hypot(k.vx, k.vy), T = c.T; if (n > .05 || Math.abs(k.w) > .01) { const s = Math.sin(v.yaw), o = Math.cos(v.yaw); let a = k.vx * s + k.vy * o, b = k.vx * o - k.vy * s; const less = (q, m) => Math.sign(q) * Math.max(0, Math.abs(q) - m * dt), still = c.state === 'stay'; a = less(a, still ? 9 : 7); b = less(b, still ? 11 : 8); k.vx = a * s + b * o; k.vy = a * o - b * s; k.w = less(k.w, 4);
      const nx = k.vx * dt, ny = k.vy * dt, far = nx || ny ? [T.front, 0, -T.back].some(f => { const x = v.x + s * f + nx * 2 + Math.sign(b) * o * T.wide, y = v.y + o * f + ny * 2 - Math.sign(b) * s * T.wide; return api.stands?.(x, y, v.z + 5.5) || top && top(x, y, v.z + 1.5) < v.z - 2; }) : false; if (far) { k.vx *= -.15; k.vy *= -.15; k.w *= .5; } else { k.x += nx; k.y += ny; } k.a += k.w * dt;
      for (const q of close) if (q !== c && n > 4 && !q.driven && api.weight(q) < 1e9) { const d = Math.hypot(q.v.x - v.x, q.v.y - v.y); if (d < 30 && reach(q, v.x + Math.sign(b) * o * T.wide, v.y - Math.sign(b) * s * T.wide) < 1 && (q.v.x - v.x) * k.vx + (q.v.y - v.y) * k.vy > 0) { api.shove(q, k.vx * .5, k.vy * .5, 0); k.vx *= .3; k.vy *= .3; } } return true; }
    if (ds > 0) { const e = Math.exp(-ds / 16), b = (k.x * Math.cos(v.yaw) - k.y * Math.sin(v.yaw)); k.x *= e; k.y *= e; k.a *= Math.exp(-ds / 7); k.back = (k.back || 0) + (clamp(-b / 16, -.3, .3) - (k.back || 0)) * Math.min(1, ds / 5); return Math.abs(k.x) + Math.abs(k.y) > .05 || Math.abs(k.a) > .01 || Math.abs(k.back) > .01; } return true; }
  // the road under a wheel: the deck of a raised street as the net gives it, else what the city says, else the ground itself
  const floor = (x, y, z) => { if (land.falls && z === z && land.falls.drop(x, y) > .3) { const s = land.falls.street(x, y); if (Math.abs(z - s) < 4) z = s; } const a = top ? top(x, y, z === z ? z + 1 : undefined) : -1e9; if (z === z) return a > z - 1.5 && a < z + 6.3 ? a : z;      /* the net's heights lie up to 4 ft under the stone streets before the Municipal Pier and under some bridges' decks: what is paved there counts, and cars do not wade through it. Less than 6 ft over a street is never another street */ return a > -1e8 ? a : land.height(x, y); };
  // Is the street really drawn? The net can be ahead of the page: a street that is not there yet carries nobody. Asked for every street within reach, a few each frame
  let seen = null, ask = [], drawn = false; const there = (x, y, z) => { const a = top(x, y, z === z ? z + 1 : undefined); return z === z ? a > z - 3 && a < z + 3 : a > -1e8; }, known = () => drawn ||= !top || there(312, -1900, 15.1) || there(P.x, P.y) || trips.wish.some(w => there(w.e.mx, w.e.my)) || clock > 25;
  const survey = (x, y, r) => { seen ||= new Uint8Array(net$1.count); for (const i of net$1.edges(x, y, r)) if (!seen[i]) { seen[i] = 1; ask.push(i); } }, look = ms => { if (!top || clock > 25 && !there(312, -1900, 15.1)) { ask.length = 0; return true; } const t = performance.now(); while (ask.length) { const i = ask.pop(), l = net$1.edge(i).length; let n = 0; const k = l > 300 ? 5 : l > 60 ? 3 : 1; for (let a = 0; a < k; a++) { const p = net$1.spot(i, l * (a + .5) / k); if (there(p[0], p[1], p[2])) n++; } if (n < k) { roads.good[2 * i] = roads.good[2 * i + 1] = 0; stats.closed = (stats.closed || 0) + 1; } if (performance.now() - t > ms) return false; } return true; };
  const list = [], P = { x: 1e9, y: 0, t: 0, px: 1e9, py: 0, busy: false }, H = 1 / 20, me = { x: 0, y: 0, r: 2.4, u: 0 }, wheel = { x: 0, y: 0, r: 5, u: 0 }, size = new THREE.Vector2(); let acc = 0, filling = 0, clock = 0, tick = 0;
  function update(dt, camera) {
    if (!ready || dead || !shown || !on) return; const t0 = performance.now(), x = camera.position.x, y = -camera.position.z, far = Math.hypot(x - P.x, y - P.y); clock += dt; tick++; group.visible = true;
    // the places round here: a fresh list when the viewer has moved on
    if (!P.busy && Math.hypot(x - P.px, y - P.py) > 1500) { P.busy = true; const a = x, b = y; net$1.update(a, b, phone ? 4500 : 6500).then(() => { P.px = a; P.py = b; trips.setPlaces([...net$1.places.values()].filter(p => !net$1.market?.(p.edge))); P.busy = false; }).catch(() => { P.busy = false; }); }
    if (!known()) { stats.waiting = 1; P.x = 1e9; return; } if (far > amount.r * .3) survey(x, y, phone ? 6500 : 8500); if (!look(filling > 0 || far > 1e6 ? 6 : 1.5)) { if (far > amount.r * .8) return; }
    if (far > amount.r * .8) { for (let i = trips.list.length - 1; i >= 0; i--) trips.drop(trips.list[i]); filling = 90; trips.cx = 1e9; } if (far > amount.r * .3) { P.x = x; P.y = y; } if (!trips.kinds.size) return;
    const up = camera.position.y - land.height(x, y), fx = camera.matrixWorld.elements; trips.radius = amount.r * (1 + clamp((up - 60) / 900, 0, .5));
    // would the viewer see a car appear there? Close by and in front: yes
    const dx = -fx[8], dy = fx[10], notice = Math.max(700, up * 2.2), see = (a, b) => { const p = a - x, q = b - y, d = Math.hypot(p, q); return d < notice && p * dx + q * dy > -60 && d < notice; };
    if (filling > 0) { born = false; const n = trips.tend(x, y, () => false, 60, phone ? 6 : 5); filling = n ? filling - 1 : filling - 12; } else if (tick % 6 === 0) { born = true; trips.tend(x, y, see, 1, 1.5); }
    if (tick % 600 === 0) { const used = new Set(); for (const c of trips.list) for (const l of c.path) if (l.e) used.add(l.e.i); roads.sweep(x, y, amount.r * 2.2, used); }
    // they brake for whoever stands in the road, and for the player's own cab
    const A = trips.avoid; A.length = 0; const cab = globalThis.__land?.cab; for (const o of own) if (!o.parked && Math.hypot(o.v.x - x, o.v.y - y) < amount.r) for (const k of [.8, 0, -.8]) { const T = o.T, f = (T.front - T.back) / 2 + k * (T.front + T.back) / 2; A.push({ x: o.v.x + Math.sin(o.v.yaw) * f, y: o.v.y + Math.cos(o.v.yaw) * f, r: T.wide + .4, u: Math.max(0, o.u) }); }
    for (const o of api.others) if (Math.hypot(o.v.x - x, o.v.y - y) < amount.r) A.push({ x: o.v.x + Math.sin(o.v.yaw) * (o.T.front - o.T.back) / 2, y: o.v.y + Math.cos(o.v.yaw) * (o.T.front - o.T.back) / 2, r: o.T.wide + 1.4, u: o.u });
    if (cab?.on) { if (!cab.mine) { wheel.x = cab.car.x; wheel.y = cab.car.y; wheel.u = Math.max(0, cab.car.v || 0); A.push(wheel); } } else if (up < 14) { me.x = x; me.y = y; A.push(me); }
    acc = Math.min(acc + dt, H * 3); let n = 0; while (acc >= H && n++ < 3) { acc -= H; for (const c of trips.list) { c.px = c.x; c.py = c.y; c.pyaw = c.yaw; c.pspin = c.spin; } trips.spent = 0; trips.step(H); }
    const k = acc / H; list.length = close.length = 0; for (const o of own) { const d = Math.hypot(o.v.x - x, o.v.y - y); if (o.kick) { const k = o.kick, v = o.v; k.x = k.y = k.a = 0; if (!o.driven) { slide(o, v, k, dt, 0); v.x += k.x; v.y += k.y; v.yaw += k.a; if (k.x || k.y) { const z = floor(v.x, v.y, v.z); v.z += (z - v.z) * .3; } } if (o.driven || !k.vx && !k.vy && !k.w) o.kick = null; } if (d > amount.r * 1.3) { if (!o.parked && !o.driven && d > 6000) own.splice(own.indexOf(o), 1); continue; } list.push(o.v); if (d < 130) close.push(o); }
    for (const o of api.others) if (Math.hypot(o.v.x - x, o.v.y - y) < 130) close.push(o);
    for (const c of trips.list) { const v = c.v, T = c.T, q = (c.x - x) ** 2 + (c.y - y) ** 2; let w = c.yaw - c.pyaw; if (w > Math.PI) w -= 2 * Math.PI; else if (w < -Math.PI) w += 2 * Math.PI; v.x = c.px + (c.x - c.px) * k; v.y = c.py + (c.y - c.py) * k; v.yaw = c.pyaw + w * k; v.spin = (c.pspin + (c.spin - c.pspin) * k) / FT / T.wheel; v.steer = -c.steer; if (c.kick) { const q = c.kick, ds = Math.max(0, c.spin - (q.at ?? c.spin)); q.at = c.spin; v.x += q.x; v.y += q.y; v.yaw += q.a; if (!slide(c, v, q, dt, ds)) c.kick = null; else v.yaw += q.back || 0; } v.still = c.state === 'stay'; if (v.fade < 1) v.fade = Math.min(1, v.fade + dt / .8); if (T.horse) v.gait += (Math.min(1, c.u / 3.6) - v.gait) * Math.min(1, dt * 4);
      // where the wheels stand; far ones are asked less often
      if (clock >= c.when || c.zf !== c.zf) { const s = Math.sin(c.yaw), o = Math.cos(c.yaw), first = c.zf !== c.zf; c.when = clock + (q < 9e4 ? 0 : q < 1e6 ? .12 : .5) + (c.state === 'stay' ? 2 : 0); c.tf = floor(c.x, c.y, c.z); c.tr = floor(c.x - s * T.base, c.y - o * T.base, c.z === c.z ? c.tf : NaN); if (Math.abs(c.tr - c.tf) > T.base * .35) c.tr = c.tf; if (first) { c.zf = c.tf; c.zr = c.tr; } if (fleet.U.uNight.value > .02 && !v.still) { const z = floor(c.x + s * 50, c.y + o * 50, c.z === c.z ? c.tf : NaN); c.tb = Math.abs(z - c.tf) < 5 ? z - c.tf : c.tf - c.tr; } }
      const g = Math.min(1, dt * (1 + c.u * .35)); c.zf += (c.tf - c.zf) * g; c.zr += (c.tr - c.zr) * g; c.nod += (clamp(-c.a, -6, 9) * .0016 - c.nod) * Math.min(1, dt * 5); c.lean += (clamp(c.u * c.u * Math.tan(c.steer) / T.base, -9, 9) * .0024 - c.lean) * Math.min(1, dt * 4);
      if (q < 16900) close.push(c); v.z = c.zf; v.beam = c.tb === undefined ? undefined : -Math.atan2(c.tb, 50); v.slope = -Math.atan2(c.zf - c.zr, T.base); v.pitch = v.slope + (T.horse ? 0 : c.nod); v.roll = T.horse ? 0 : c.lean; list.push(v); }
    const h = sky?.date?.hour ?? 14; fleet.U.uNight.value = Math.max(ss(17.7, 18.5, h), 1 - ss(5.4, 6.4, h)); fleet.U.uTown.value = x > -3300 && x < 900 && y > -5200 && y < 1500 ? .92 : .6; renderer.getDrawingBufferSize(size); fleet.update(dt, camera, size.y, list); stats.ms = performance.now() - t0; stats.cars = list.length; }
  return { group, stats, start, update, ...api, own, setYear(y) { shown = y >= span[0] && y < span[1]; group.visible = shown && on; }, get on() { return on; }, set on(v) { on = !!v; group.visible = shown && on; }, dispose() { dead = true; fleet.dispose(); trips = roads = null; },
    get net() { return net$1; }, get trips() { return trips; }, fleet };
}

const traffic = {
__proto__: null,
mount,
span
};

export { net, traffic, Fleet, PLANS };

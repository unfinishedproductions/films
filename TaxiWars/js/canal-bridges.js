// The bridges that carry the streets over the canals and dug channels of 1928.
// Which street crossed, where and how long: map-data/land/canal-bridges.json, made from the survey maps of 1927 to 1929
// (work/tools/canals/bridges.py, which also cuts the paving under each bridge out of the street files).
//
// WHAT IS KNOWN ABOUT THEM
//   swing     Western and Kedzie Avenue over the Sanitary Canal: the survey map marks a drawbridge; The Engineering Record, 30 October 1897:
//             long swing bridges, the one of Kedzie Avenue 321 feet
//   bascule   California Avenue: two lifting leaves, opened in September 1926. Division Street at Goose Island: lifting bridge of 1903
//   concrete  over the North Shore Channel: humped, with a baluster rail, walks on both sides and a globe lamp on each end post (photo of 1 April 1935)
//   truss     Pulaski, Cicero and Harlem over the Sanitary Canal: no drawbridge on the map, so a fixed one; its shape is a guess
//   pony      over the old canal and the Cal-Sag: a guess, the usual steel road bridge of the time (the one of the country roads)
//   slab      over the Ogden Ditch: a guess
import { mapFile } from './files.js';
import { moment } from './moment.js';
import { bridgeKit } from './endless-country.js';
const { Solid, cb, sweep, steps, member, rect, angle, ibeam, post, substructure, concreteBridge, trussBridge, materials, add, mix3 } = bridgeKit;

const { abs, min, max, hypot, round, floor, PI, sin, cos } = Math, UP = [0, 0, 1], LOW = -2.1;
const WALK = 9.4, KERB = .6;                 // the walk beside the roadway, the kerb stone
const NEAR = 650, HIDE = { swing: 26000, truss: 24000, bascule: 22000, concrete: 14000, pony: 14000, slab: 8000 };   // feet: rivets and laced bars; nothing at all
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** the way of one bridge: at(s) = [x, y, tx, ty], s in feet from the middle of the span */
function wayOf(b, level) {
  const P = []; for (let i = 0; i < b.line.length; i += 2) P.push([b.line[i], b.line[i + 1]]); const S = [-b.mid]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const n = P.length - 1, dir = i => { const a = P[max(0, min(n - 1, i))], c = P[max(0, min(n - 1, i)) + 1], l = hypot(c[0] - a[0], c[1] - a[1]); return [(c[0] - a[0]) / l, (c[1] - a[1]) / l]; };
  const seg = s => { let i = 0; while (i < n - 1 && s > S[i + 1]) i++; return i; }, H = b.half, s0 = -H - b.ramp[0], s1 = H + b.ramp[1];
  const at = s => { const i = seg(s), t = (s - S[i]) / (S[i + 1] - S[i]), a = P[i], c = P[i + 1]; let [tx, ty] = dir(i); const e = t < .5 ? i : i + 1, k = max(0, 1 - abs(s - S[e]) / 6) * .5; if (k > 0 && abs(s) > H - .01) { const o = dir(t < .5 ? i - 1 : i + 1); tx += (o[0] - tx) * k; ty += (o[1] - ty) * k; const l = hypot(tx, ty); tx /= l; ty /= l; } return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, tx, ty]; };
  // the hump: never steeper than 1 in 14
  const la = b.ramp[0] + H * .55, lb = b.ramp[1] + H * .55, rise = min(b.rise, min(la, lb) / 14 / 1.5), hump = s => rise * ss(0, la, s - s0) * ss(0, lb, s1 - s);
  /** height of the roadway; across a slope it lies as the street does, on the bridge level from side to side */
  const deck = (s, l = 0) => { const q = at(s), z = level(q[0], q[1]), k = max(0, 1 - max(0, abs(s) - H) / max(1, min(...b.ramp.filter(r => r), 1e9))); return (k < 1 && l ? z * k + level(q[0] - q[3] * l, q[1] + q[2] * l) * (1 - k) : z) + hump(s); };
  /** where a point lies: [s, l] */
  const find = (x, y) => { let best = 1e9, o = null; for (let i = 0; i < n; i++) { const a = P[i], c = P[i + 1], L = S[i + 1] - S[i], dx = (c[0] - a[0]) / L, dy = (c[1] - a[1]) / L, t = max(0, min(L, (x - a[0]) * dx + (y - a[1]) * dy)), l = (y - a[1]) * dx - (x - a[0]) * dy, d = hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (d < best) { best = d; o = [S[i] + t, l, d]; } } return o; };
  return { at, deck, find, s0, s1, H, rise };
}

/** roadway, kerbs, walks and car tracks, in the paving of the city's streets */
function paving(THREE, b, w, mat, ox, oy) {
  const p = [], n = [], st = [], yr = [], ix = [], from = round((b.from - 1800) * 10), R = b.road, boards = b.kind !== 'concrete' && b.kind !== 'slab', steel = boards;
  const S = [...new Set([...steps(w.s0, -w.H, 8), ...steps(-w.H, w.H, 10), ...steps(w.H, w.s1, 8)].map(s => round(s * 100) / 100))].filter((s, i, A) => !i || s - A[i - 1] > .05);
  /** a ribbon: [across, height, code, what the paving calls across] at its two edges */
  const ribbon = (a, c, lift = .05, s0 = w.s0, s1 = w.s1) => { let last = -1; for (const s of S) { if (s < s0 - .01 || s > s1 + .01) continue; const q = w.at(s), e = 2, sl = (w.deck(min(w.s1, s + e)) - w.deck(max(w.s0, s - e))) / (2 * e), k = p.length / 3; for (const [l, h, code, across] of [a, c]) { p.push(q[0] - q[3] * l - ox, w.deck(s, l) + h + lift, -(q[1] + q[2] * l - oy)); n.push(-q[2] * sl, 1, q[3] * sl); st.push(code, across, s - w.s0); yr.push(from, 32000, from, from); } if (last >= 0) ix.push(last, last + 1, k, last + 1, k + 1, k); last = k; } };
  const T = [-R, -R / 2, 0, R / 2, R]; for (let i = 0; i < 4; i++) ribbon([T[i + 1], 0, b.code, T[i + 1]], [T[i], 0, b.code, T[i]]);
  for (const d of [-1, 1]) { const f = (a, c, ...r) => d > 0 ? ribbon(c, a, ...r) : ribbon(a, c, ...r);
    f([d * R, 0, 4, 0], [d * (R + .01), .5, 4, 0]); f([d * R, .5, 4, 0], [d * (R + KERB), .5, 4, 0]);
    const walk = (s0, s1, l0, code) => f([d * l0, .5, code, code === 23 ? -3 : 0], [d * (R + KERB + WALK), .5, code, code === 23 ? 3 : 10], .05, s0, s1);
    if (!steel) walk(w.s0, w.s1, R + KERB, 20); else { walk(w.s0, -w.H, R + KERB, 20); walk(w.H, w.s1, R + KERB, 20); walk(-w.H, w.H, R + 4.6, 23); }
    if (b.tracks) for (const m of [2.75, 7.45]) ribbon([d * m + .5, 0, 8, 2], [d * m - .5, 0, 8, -2], .1); }
  const g = new THREE.BufferGeometry(); for (const [k, v, c] of [['position', p, 3], ['normal', n, 3], ['st', st, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, c)); g.setAttribute('yr', new THREE.BufferAttribute(new Uint16Array(yr), 4)); g.setIndex(ix); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'bridge roadway'; return m;
}

const CHORD = [rect(-.75, .75, .55, .66), rect(-.62, -.5, -.6, .55), rect(.5, .62, -.6, .55), rect(-.75, -.36, -.68, -.6), rect(.36, .75, -.68, -.6)], PLAIN = [rect(-.7, .7, -.66, .66)], BARS = [rect(-.5, -.38, -.42, .42), rect(.38, .5, -.42, .42)], POST = [rect(-.5, -.4, -.42, .42), rect(.4, .5, -.42, .42), rect(-.4, -.16, -.42, -.34), rect(.16, .4, -.42, -.34), rect(-.4, -.16, .34, .42), rect(.16, .4, .34, .42)];
/** two tall trusses with the road between them. top(k) = their height at panel point k (0 = the end lies on the road), lean(k) = which way the slanting bar of a field goes (1 down towards the far end) */
function trusses(G, w, a, e, np, off, top, lean, fine) {
  const A = w.at(a), E = w.at(e), dx = E[0] - A[0], dy = E[1] - A[1], l = hypot(dx, dy), tx = dx / l, ty = dy / l, side = [-ty, tx, 0], way = [tx, ty, 0];
  const Z = q => w.deck(a + (e - a) * q), P = (k, lat, h) => { const q = k / np; return [A[0] + dx * q - ty * lat, A[1] + dy * q + tx * lat, Z(q) + h, 0, 0]; }, wide = (U, V, x, m) => member(G, U, V, x, m);
  const lace = (U, V, d, st) => { const m = max(2, round(hypot(V[0] - U[0], V[1] - U[1], V[2] - U[2]) / st)); for (let j = 0; j < m; j++) { const z = j % 2 ? 1 : -1; for (const o of [-.43, .43]) member(G, add(add(mix3(U, V, j / m), side, z * d), way, o), add(add(mix3(U, V, (j + 1) / m), side, -z * d), way, o), way, [rect(-.02, .02, -.09, .09)]); } };
  for (let k = 0; k <= np; k++) { member(G, P(k, -off - 7.4, LOW - 1.6), P(k, off + 7.4, LOW - 1.6), UP, ibeam(.9, 1.9)); }                          // floor beams, out to the walks
  for (let k = 0; k < 6; k++) for (let i = 0; i < np; i++) { const y = -17 + k * 6.8; member(G, P(i, y, -1.9), P(i + 1, y, -1.9), UP, fine ? ibeam(.5, 1.2) : [rect(-.25, .25, 0, 1.2)]); }
  for (const d of [-1, 1]) {
    const B = k => P(k, d * off, LOW), U = k => top(k) ? P(k, d * off, LOW + top(k)) : B(k);
    for (let k = 0; k < np; k++) { wide(B(k), B(k + 1), UP, BARS); if (top(k) || top(k + 1)) wide(U(k), U(k + 1), UP, fine ? CHORD : PLAIN);
      const s = lean(k); if (s && top(k) && top(k + 1)) wide(s > 0 ? U(k) : B(k), s > 0 ? B(k + 1) : U(k + 1), side, fine ? [rect(-.3, .3, -.42, -.34), rect(-.3, .3, .34, .42)] : [rect(-.3, .3, -.4, .4)]); if (s === 0 && top(k) && top(k + 1)) { wide(U(k), B(k + 1), side, [rect(-.12, .12, -.3, -.2)]); wide(B(k), U(k + 1), side, [rect(-.12, .12, .2, .3)]); } }
    for (let k = 0; k <= np; k++) if (top(k)) { wide(B(k), U(k), way, fine ? POST : PLAIN); if (fine) lace(add(B(k), UP, 1), add(U(k), UP, -.9), .42, 1.15); }
    if (fine) for (let k = 0; k <= np; k++) for (const o of [-.66, .6]) for (const [c, h] of [[B(k), 1], ...(top(k) ? [[U(k), -1]] : [])]) { const q = [[-1.5, -.45 * h], [1.5, -.45 * h], [1.5, .5 * h], [.6, 1.7 * h], [-.6, 1.7 * h], [-1.5, .5 * h]], r = z => q.map(v => { const p = add(add(add(c, side, o + z), way, v[0]), UP, v[1]); return [p[0], p[1], p[2], v[0] + k * 9, v[1]]; }); G.loft([r(0), r(.06)]); }   // plates where the bars meet
  }
  // overhead: struts from truss to truss and crossed rods, where they stand high enough to drive under
  const high = k => top(k) > 19; for (let k = 0; k <= np; k++) if (high(k)) { const h = LOW + top(k); member(G, P(k, -off, h - .3), P(k, off, h - .3), UP, ibeam(.7, .6)); if (fine || !high(k - 1) || !high(k + 1)) { member(G, P(k, -off, h - 3.4), P(k, off, h - 3.4), UP, [rect(-.3, .3, -.2, .2)]); const m = fine ? 10 : 4; for (let i = 0; i < m; i++) { const y0 = -off + 2 * off * i / m, y1 = y0 + 2 * off / m; member(G, P(k, y0, i % 2 ? h - .3 : h - 3.3), P(k, y1, i % 2 ? h - 3.3 : h - .3), way, [rect(-.12, .12, -.05, .05)]); } for (const d of [-1, 1]) member(G, P(k, d * off, h - 7), P(k, d * (off - 4.6), h - 3.4), way, [rect(-.2, .2, -.12, .12)]); } if (k < np && high(k + 1)) for (const d of [-1, 1]) member(G, P(k, -d * off, h - .2), P(k + 1, d * off, LOW + top(k + 1) - .2), UP, [rect(-.13, .13, -.13, .13)]); }
  return P;
}

/** hand rail of two pipes and posts along a walk */
function rail(G, F, s0, s1, l, d = 8) { const n = max(1, round((s1 - s0) / d)); for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; member(G, F(s, l, .5), F(s, l, 4), UP.map((v, k) => k ? 0 : 1), [rect(-.1, .1, -.1, .1)]); if (i < n) for (const h of [1.8, 2.9, 4]) member(G, F(s, l, h), F(s0 + (s1 - s0) * (i + 1) / n, l, h), UP, [rect(-.07, .07, -.07, .07)]); } }

/** a small house for the bridge tender: walls, windows with frames, hipped roof */
function cabin(W, G, glass, F, s, l, a, c, z0, h) { const box = (X, s0, s1, l0, l1, h0, h1) => X.loft([h0, h1].map(z => [[s0, l0], [s1, l0], [s1, l1], [s0, l1]].map(q => F(q[0], q[1], 0, z)))); box(W, s - a, s + a, l - c, l + c, z0, z0 + h); box(W, s - a - .3, s + a + .3, l - c - .3, l + c + .3, z0 + h * .36, z0 + h * .4);
  for (const [n, L, front] of [[a, c, true], [c, a, false]]) for (const d of [-1, 1]) for (const o of [-.45, .45]) { const e = [o * n * 1.02 - n * .32, o * n * 1.02 + n * .32], put = (X, g, k, z, y) => front ? box(X, s + e[0] - g, s + e[1] + g, min(l + d * L, l + d * (L + k)), max(l + d * L, l + d * (L + k)), z, y) : box(X, min(s + d * L, s + d * (L + k)), max(s + d * L, s + d * (L + k)), l + e[0] - g, l + e[1] + g, z, y); put(W, .25, .1, z0 + h * .42, z0 + h * .9); put(glass, 0, .14, z0 + h * .45, z0 + h * .87); }
  const o = 1.3, T = z0 + h, t = min(a, c) * .85, r = (k, z) => [[-a - o, -c - o], [a + o, -c - o], [a + o, c + o], [-a - o, c + o]].map(q => F(s + q[0] * k, l + q[1] * k, 0, z)); G.loft([r(1, T - .1), r(1, T + .25), r(.06, T + .25 + t)]); }

/** everything of one bridge but its roadway. fine = with rivets and laced bars */
function build(b, w, X, ground, fine) {
  const { C, T, W, D, glass } = X, H = w.H, R = b.road, edge = R + KERB + WALK, F = (s, l, h, z) => { const q = w.at(s); return [q[0] - q[3] * l, q[1] + q[2] * l, (z === undefined ? w.deck(s, abs(s) > H ? l : 0) : z) + h, (s + 1024) % 512, l]; };
  const o = { s0: -H, s1: H, level: b.level, dim: { half: R + .3, sh: 0 } }, land = { height: ground };
  const box = (X, s0, s1, l0, l1, z0, z1) => X.loft([z0, z1].map(z => [[s0, l0], [s1, l0], [s1, l1], [s0, l1]].map(q => F(q[0], q[1], 0, z))));
  // the slopes up to the bridge: a low wall on both sides, with a rail where one could fall
  for (const [a, c] of [[w.s0, -H], [H, w.s1]]) if (c - a > 1) for (const d of [-1, 1]) { const l0 = min(d * edge, d * (edge + .7)), l1 = max(d * edge, d * (edge + .7)), S = steps(a, c, 8); C.loft(S.map(s => { const g = min(ground(...F(s, d * (edge + 1), 0)), F(s, d * edge, 0)[2]) - 1.2; return [F(s, l0, 0, g), F(s, l1, 0, g), F(s, l1, .62), F(s, l0, .62)]; })); if (b.kind !== 'concrete' && c - a > 12) { const k = a < 0 ? [a + (c - a) * .35, c] : [a, c - (c - a) * .35]; rail(T, F, ...k, d * (edge + .35)); } }
  if (b.kind === 'concrete') {
    concreteBridge(C, F, { ...o, dim: { half: edge - .35, sh: 0 } }, land, fine);
    for (const e of [-1, 1]) for (const d of [-1, 1]) { const s = e * (H + 2.6), l = d * (edge + 1.2); post(C, F, s, l, 1.35, 1.35, -1.5, 5.2); member(T, F(s, l, 5.3), F(s, l, 13.4), [1, 0, 0], [rect(-.17, .17, -.17, .17)]); member(T, F(s, l, 5.3), F(s, l, 6.4), [1, 0, 0], [rect(-.34, .34, -.34, .34)]); X.globes.push(F(s, l, 14.2)); }
    return;
  }
  if (b.kind === 'slab') { concreteBridge(C, F, { ...o, dim: { half: edge - .35, sh: 0 } }, land, fine); return; }
  // steel bridges: the walks hang outside the trusses
  const walks = (s0, s1) => { for (const d of [-1, 1]) { const l0 = R + 4.7, a = min(d * l0, d * edge), c = max(d * l0, d * edge); sweep(W, F, rect(a, c, .3, .5), steps(s0, s1, 12)); sweep(T, F, rect(min(d * edge, d * (edge + .25)), max(d * edge, d * (edge + .25)), -.7, .62), steps(s0, s1, 12)); for (const y of [l0 + .3, edge - .6]) sweep(T, F, rect(d * y - .15, d * y + .15, -.5, .3), steps(s0, s1, 12)); rail(T, F, s0, s1, d * (edge + .1)); } };
  const slab = (s0, s1) => { sweep(C, F, cb(-R - 1.2, R + 1.2, -.72, -.1, .05), steps(s0, s1, 12)); for (const d of [-1, 1]) sweep(C, F, cb(min(d * (R + .01), d * (R + 1.2)), max(d * (R + .01), d * (R + 1.2)), -.3, .5, .05), steps(s0, s1, 12)); };
  if (b.kind === 'pony') { trussBridge(C, T, F, o, land, fine); walks(-H, H); const n = max(2, round(2 * H / 16)); for (let i = 0; i <= n; i++) for (const d of [-1, 1]) { const s = -H + .8 + (2 * H - 1.6) * i / n; member(T, F(s, d * (R + 2), -1.6), F(s, d * edge, -.35), UP, [rect(-.2, .2, -.5, .1)]); } return; }
  slab(-H, H); walks(-H, H); const off = R + 3, sub = s => substructure(C, F, o, land, s, R + 3.6, 5.2);
  if (b.kind === 'truss') { sub([0]); for (const [a, e] of [[-H + 1, -.6], [.6, H - 1]]) { const np = max(6, 2 * round((e - a) / 34)); trusses(T, w, a, e, np, off, k => k <= 0 || k >= np ? 0 : 22, k => k < np / 2 ? 1 : -1, fine); } return; }
  if (b.kind === 'swing') {
    // two arms on one round pier; the tower over it holds their ends up when the bridge is open
    sub([]); const np = 17, top = k => k <= 0 || k >= np ? 0 : k === 8 || k === 9 ? 40 : 21 + 1.1 * (min(k, np - k) - 1), P = trusses(T, w, -H + 1, H - 1, np, off, top, k => k === 8 ? 0 : k < 8 ? -1 : 1, fine);
    const z = w.deck(0) + LOW - 1.6, bed = min(ground(...F(0, 0, 0)), b.level - 8) - 3, ring = (r, y) => Array.from({ length: 28 }, (_, i) => F(cos(i * PI / 14) * r, sin(i * PI / 14) * r, 0, y));
    C.loft([ring(26, bed), ring(26, b.level + 2.2), ring(25.2, b.level + 2.8), ring(23.6, b.level + 2.8), ring(23, z - 3.4), ring(23.8, z - 3.2), ring(23.8, z - 2.5), ring(23.2, z - 2.4)]); T.loft([ring(21, z - 2.4), ring(21, z - 1.9), ring(20.4, z - 1.9), ring(20.4, z - .4), ring(21, z - .4), ring(21, z)]);
    if (fine) for (let i = 0; i < 56; i++) { const a = i * PI / 28; member(T, F(cos(a) * 21.05, sin(a) * 21.05, 0, z - 2.3), F(cos(a) * 21.05, sin(a) * 21.05, 0, z - .1), [1, 0, 0], [rect(-.12, .12, -.12, .12)]); }
    { const h = LOW + 25; for (const s of [-7.5, 0, 7.5]) member(T, F(s, -off, h), F(s, off, h), UP, ibeam(.7, 1)); cabin(W, T, glass, F, 0, 0, 7, 9, F(0, 0, h + 1)[2], 8.5); }
    // timber on piles up and down the canal: the open bridge lay between it and the boats
    const A = -b.skew * PI / 180, q = w.at(0), cx = cos(A), cy = sin(A), at = (u, v, y) => { const s = u * cx - v * cy, l = u * cy + v * cx; return [q[0] + q[2] * s - q[3] * l, q[1] + q[3] * s + q[2] * l, y, (u + 1024) % 512, v]; }, zt = b.level + 6.5, half = u => 11.5 * min(1, max(0, 158 - abs(u)) / 26) + .6;
    const pile = (u, v, y = zt + 1, r = .55) => D.loft([b.level - 14, y].map(z => Array.from({ length: 6 }, (_, i) => at(u + cos(i * PI / 3) * r, v + sin(i * PI / 3) * r, z)))), beam = (a, c, y, t = .35, h = .5) => member(D, at(...a, y), at(...c, y), UP, [rect(-t, t, -h, h)]);
    for (const e of [-1, 1]) { const N = 13; for (let i = 0; i <= N; i++) { const u = e * (28 + 130 * i / N), v = half(u); for (const d of [-1, 1]) pile(u, d * v); if (i < N) { const u2 = e * (28 + 130 * (i + 1) / N), v2 = half(u2); for (const d of [-1, 1]) for (const y of [b.level + 1, b.level + 3.6, zt]) beam([u, d * (v + .6)], [u2, d * (v2 + .6)], y); if (fine) for (let j = 0; j < 5; j++) { const y = -1 + j * .5; beam([u, v * y], [u2, v2 * y], zt + .7, 1, .12); } } if (v > 1) beam([u, -v], [u, v], zt); } pile(e * 160, 0, zt + 3, 1.1); }
    return;
  }
  if (b.kind === 'bascule') {
    // two leaves that lift; the trusses are tallest where they turn and run low to the middle, the weights hang in the pits behind
    sub([]); const np = max(5, round(H / 17)), top = k => 5.5 + 12.5 * Math.pow(1 - k / np, 1.6); trusses(T, w, -H + 1, -.15, np, off, top, k => 1, fine); trusses(T, w, .15, H - 1, np, off, k => top(np - k), k => -1, fine);
    for (const e of [-1, 1]) { const s = e * (H - 1), z = w.deck(e * H) - 6, bed = min(ground(...F(e * (H - 8), 0, 0)), b.level) - 6; box(C, min(e * (H - 15), e * (H + 2)), max(e * (H - 15), e * (H + 2)), -off - 9, off + 9, bed, b.level + 3.5); box(C, min(e * (H - 13), e * (H + 2)), max(e * (H - 13), e * (H + 2)), -off - 8, off + 8, b.level + 3.4, z);
      for (const d of [-1, 1]) { const t = F(s, d * off, LOW + top(0)), g = F(e * (H + 15), d * off, 1); member(T, t, g, UP, PLAIN); member(C, F(e * (H + 15), d * off, -4), F(e * (H + 15), d * off, 2), [1, 0, 0], [rect(-1.3, 1.3, -1.3, 1.3)]); }
      const l = e * (off + 14), sh = e * (H - 4), g = w.deck(e * H); box(C, sh - 7.5, sh + 7.5, l - 7.5, l + 7.5, bed, g + .5); box(C, sh - 6, sh + 6, l - 6, l + 6, g + .4, g + 9); cabin(W, T, glass, F, sh, l, 6.4, 6.4, g + 9, 9.5); box(C, sh - 2, sh + 2, min(l - e * 7, e * edge), max(l - e * 7, e * edge), g - 1, g + .5); }
  }
}

/** level(x, y): height of the streets; paving: their material; streetAt(x, y): the street a point lies in (all from js/neighborhoods.js) */
async function mountCanalBridges({ THREE, scene, land, sky, level, paving: street, streetAt = null, year = 1928, quality = 1 }) {
  const list = await fetch(mapFile('land/canal-bridges.json')).then(r => r.json()), group = new THREE.Group(); group.name = 'canal bridges'; scene.add(group);
  const M = materials(THREE), dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(.085, .068, .05), roughness: .95, side: THREE.DoubleSide }), pane = new THREE.MeshStandardMaterial({ color: new THREE.Color(.02, .025, .03), roughness: .12, metalness: .2 }), milk = new THREE.MeshStandardMaterial({ color: new THREE.Color(.62, .60, .55), roughness: .35 }), ball = new THREE.SphereGeometry(.85, 14, 10);
  const ground = (x, y) => land.height(x, y), stats = { bridges: list.length, triangles: 0, mb: 0 }; let now = year;
  const make = (b, fine) => { const [ox, oy] = b.way.at(0), X = { globes: [] }, g = new THREE.Group(); g.position.set(ox, 0, -oy); for (const k of ['C', 'T', 'W', 'D', 'glass']) X[k] = new Solid(ox, oy, b.level); build(b, b.way, X, ground, fine);
    for (const [k, m] of [['C', M.concrete], ['T', M.steel], ['W', M.wood], ['D', dark], ['glass', pane]]) { const s = X[k]; if (!s.p.length) continue; const q = new THREE.BufferGeometry(); for (const [n, v, c] of [['position', s.p, 3], ['normal', s.n, 3], ['aP', s.a, 4]]) if (n !== 'aP' || k !== 'D' && k !== 'glass') q.setAttribute(n, new THREE.Float32BufferAttribute(v, c)); q.computeBoundingSphere(); const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; o.name = `${b.name} bridge`; g.add(o); stats.triangles += s.p.length / 9; }
    for (const p of X.globes) { const o = new THREE.Mesh(ball, milk); o.position.set(p[0] - ox, p[2], -(p[1] - oy)); g.add(o); }
    g.traverse(o => { o.updateMatrix(); }); group.add(g); return g; };
  for (const b of list) { await moment(); b.way = wayOf(b, level); [b.x, b.y] = b.way.at(0); b.reach = max(-b.way.s0, b.way.s1) + 40; b.hide = HIDE[b.kind]; { const p = b.way.at(b.way.s0 - 30), q = b.way.at(b.way.s1 + 30), l = hypot(q[0] - p[0], q[1] - p[1]); b.deck = { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, ux: (q[0] - p[0]) / l, uy: (q[1] - p[1]) / l, half: l / 2, wide: b.road + KERB + WALK, z: b.way.deck(0) }; } b.road_ = paving(THREE, b, b.way, street, b.x, b.y); b.road_.position.set(b.x, 0, -b.y); group.add(b.road_); b.plain = make(b, false); }
  // the banks of a ditch are heaped higher than the road: under a bridge, and under the street for 90 feet before it, the land stays below it, and slopes up beside it
  const cells = new Map(), LID = 256, ON = 90; for (const b of list) for (let i = floor((b.x - b.reach - ON) / LID); i <= floor((b.x + b.reach + ON) / LID); i++) for (let j = floor((b.y - b.reach - ON) / LID); j <= floor((b.y + b.reach + ON) / LID); j++) { const k = i * 65536 + j; (cells.get(k) || cells.set(k, []).get(k)).push(b); }
  land.lid = (x, y, z) => { const L = cells.get(floor(x / LID) * 65536 + floor(y / LID)); if (!L) return z; for (const b of L) { if (now < b.from) continue; const q = b.way.find(x, y), out = q[2] - b.road - KERB - WALK - .7; if (out < 14 && q[0] > b.way.s0 && q[0] < b.way.s1) z = min(z, b.way.deck(q[0]) - .9 + max(0, out) * .6); else if (streetAt && q[2] < b.reach + ON) { const s = streetAt(x, y); if (s && !(s.flag & 2)) z = min(z, level(x, y) - .9 + max(0, s.d - s.w - KERB - WALK - .7, s.past) * .6); } } return z; };
  /** the eight nearest decks, for the water as it is drawn from afar (js/water.js) */
  land.decks = (x, y) => list.filter(b => now >= b.from && hypot(b.x - x, b.y - y) < b.hide).sort((a, b) => hypot(a.x - x, a.y - y) - hypot(b.x - x, b.y - y)).slice(0, 8).map(b => b.deck);
  const show = (o, v) => { if (!o) return; o.visible = v; o.userData.far = !v; for (const c of o.children) c.userData.far = !v; };
  const api = { group, list, stats, setYear(y) { now = y; },
    update(dt, camera) { const x = camera.position.x, y = -camera.position.z; let built = false; for (const b of list) { const d = hypot(x - b.x, y - b.y), on = now >= b.from && d < b.hide, near = on && quality > 0 && d < NEAR + b.reach; show(b.road_, on); if (near && !b.fine && !built) { b.fine = make(b, true); built = true; } if (b.fine && d > 3000) { b.fine.traverse(o => { if (o.geometry && o.geometry !== ball) o.geometry.dispose(); }); group.remove(b.fine); b.fine = null; } const f = near && !!b.fine; show(b.fine, f); show(b.plain, on && !f); } },
    /** height of a bridge's roadway or walk at a place, for whoever stands at z (none: from above) */
    top(x, y, z) { for (const b of list) { if (abs(x - b.x) > b.reach || abs(y - b.y) > b.reach || now < b.from) continue; const q = b.way.find(x, y); if (q[2] > b.road + KERB + WALK || q[0] < b.way.s0 || q[0] > b.way.s1) continue; const h = b.way.deck(q[0], q[1]) + (abs(q[1]) > b.road ? .5 : 0); if (z === undefined || z !== z || z > h - 3) return h; } return -1e9; },
    /** no street tree stands on a bridge or on the slopes up to it */
    near(x, y, r = 3) { for (const b of list) { if (abs(x - b.x) > b.reach + r || abs(y - b.y) > b.reach + r) continue; const q = b.way.find(x, y); if (q[2] < b.road + KERB + WALK + r && q[0] > b.way.s0 - r && q[0] < b.way.s1 + r) return true; } return false; },
    dispose() { land.lid = land.decks = null; scene.remove(group); group.traverse(o => o.geometry?.dispose()); dark.dispose(); pane.dispose(); milk.dispose(); } };
  return api;
}

export { mountCanalBridges };

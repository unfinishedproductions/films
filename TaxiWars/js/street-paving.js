// street-paving.js: the streets of 1928 that the older map had left bare: Wacker Drive, the plaza at Michigan Avenue, the ground up to the house fronts.
// The shapes and heights lie in map-data/downtown/paving.dat (made by work/tools/streets/paving.py, places.py); the stone, asphalt and curbs are those of
// js/riverfront.js, so that one street runs into the next. js/riverfront.js calls streetPaving() while it lays its own stonework.
import { mapFile } from './files.js';
import { moment } from './moment.js';

/** Sheet asphalt of the 1920s, for the shader of js/riverfront.js: grey stone chips in tar, two tracks polished by wheels in every lane with a band of oil between them, long cracks that wander,
    some of them run full of tar, and squares cut out for a gas or water pipe and laid again. p: feet along and across the street */
export const ASPHALT = /* glsl */`vec2 w = vWp.xz; float e = max(fwidth(w.x), fwidth(w.y)), fine = 1. - smoothstep(.03, .14, e), chips = texture2D(rfN, w * .31).b;
    if(vW.x < 12.6 && vW.x / 12.7 * .62 + .19 < n2.r * .5 + n1.g * .2 + n3.b * .3) discard;      // its last feet lie in ragged tongues over the older paving
    c = vec3(.292, .291, .290) * (.84 + .26 * n1.r + .12 * n2.g) * (1. + .24 * (chips - .5) * near) * (1. + fine * (.20 * (rh(floor(w * 11.)) - .5) + .26 * (rh(floor(w * 27.)) - .5)));
    float lane = abs(fract(p.y / 10.5) - .5) * 10.5; float worn = smoothstep(.38, .62, texture2D(rfN, p * vec2(.0021, .009) + .15).g); c *= 1. + .07 * worn * (1. - smoothstep(.5, 1.7, abs(lane - 2.5))) - .12 * (1. - smoothstep(.1, 1.7, lane)) * smoothstep(.42, .75, n2.g * .5 + n1.b * .3 + worn * .2);
    vec2 bend = vec2(texture2D(rfN, p * vec2(.004, .021)).r, texture2D(rfN, p * vec2(.017, .005) + .4).g) - .5; vec2 far2 = abs(fract(vec2(p.x / 43. + bend.x * .13, p.y / 17. + bend.y * .24)) - .5) * vec2(43., 17.); far2 += .10 * (texture2D(rfN, p * .4).rg - .5) * vec2(1., 1.);
    vec2 broken = smoothstep(.42, .60, vec2(texture2D(rfN, p * vec2(.003, .012) + .7).b, texture2D(rfN, p * vec2(.011, .003) + .2).b)), wide = mix(vec2(.022), vec2(.05), step(.6, vec2(n1.g, n1.b)));      // the wide ones were run full of tar
    vec2 open = (1. - smoothstep(wide, wide + .03 + 1.1 * e, abs(far2))) * broken * min(vec2(1.), 2.2 * wide / max(e, .02)); c *= 1. - .62 * max(open.x, open.y);
    vec2 qf = vec2(fract(p.x / 27.) * 27., fract(p.y / 14.) * 14.), qi = floor(vec2(p.x / 27., p.y / 14.)); float r = rh(qi + 7.);
    if(r > .955){ vec2 m = min(qf - 1., vec2(5. + 13. * rh(qi), 3.5 + 5. * rh(qi + 3.)) - qf); float d2 = min(m.x, m.y); c *= mix(1., .74 + .22 * rh(qi + 5.), smoothstep(0., .1 + e, d2)); c *= 1. - .35 * (1. - smoothstep(.05, .12 + e, abs(d2))) * near; }`;

/** Streets of granite blocks: the setts of js/riverfront.js under forty years of wheels: greyer, oily and rubbed smooth, holes filled with asphalt, dirt along the curbs (vW.y: 1 in the open, less in the gutter) */
export const STREET = /* glsl */`{ vec2 w = vWp.xz; float chips = texture2D(rfN, w * .31).b, grey = dot(c, vec3(.3, .6, .1)); c = mix(c, grey * vec3(1.02, 1., .965), .72) * (.86 + .2 * n1.g);
      vec2 q = p / vec2(38., 23.), i = floor(q), f = fract(q) * vec2(38., 23.), box = vec2(5. + 22. * rh(i + 3.), 3. + 5. * rh(i + 5.)); vec2 m = min(f - 2., box + 2. - f); float edge = min(m.x, m.y) + .7 * (n3.g - .5) + .5 * (chips - .5), tar = smoothstep(-.05, .10 + eS, edge) * step(.90, rh(i + 11.));      // where a pipe was dug up and closed with asphalt
      c = mix(c, vec3(.225, .222, .218) * (.80 + .40 * chips), tar * .93); c *= 1. - .3 * (1. - smoothstep(.05, .25, abs(edge))) * step(.90, rh(i + 11.));
      c *= 1. - .20 * smoothstep(.5, .8, texture2D(rfN, w * vec2(.019, .023) + .3).r); c = mix(c, c * vec3(.46, .44, .41) + vec3(.012, .010, .007), clamp((.84 - vW.y) * 2.1 * (.55 + .8 * n2.r), 0., .92)); }`;

const SQUARE = 320, WIDE = 800;      // the file is sorted into squares of 320 ft; they are drawn in squares of 800 ft, to save calls
const BIN = 16;      // the triangles a wheel can stand on are sorted into squares of 16 ft

/** B: the builder of js/riverfront.js; R: what the older map loses; M: the kinds of surface there.
    Gives { top(x, y, z): the floor at or under z, the very triangle that is drawn; corner(x, y) } */
export async function streetPaving(B, R, M) {
  const file = await fetch(mapFile('downtown/paving.dat')); if (!file.ok) throw new Error('paving.dat ' + file.status);
  // the file is packed (5 MB instead of 13); one straight from paving.py, not packed, is read as well
  let raw = await file.arrayBuffer(); { const m = new Uint8Array(raw, 0, 2); if (m[0] === 31 && m[1] === 139) raw = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
  const size = new DataView(raw).getUint32(0, true), { cuts, parts, gone, area, corners, rails } = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size)));
  const LOOK = [      // in the order of KIND in paving.py; the same numbers as in fallingStreets()
    { kind: M.ASPH, course: 0, len: 0, seed: 250, wear: 150 }, { kind: M.SETT, course: .42, len: .9, seed: 251, wear: 200 }, { kind: M.WALK, course: 5, len: 5, seed: 250, wear: 150 }, { kind: M.GRAN, course: 0, len: 5, seed: 62, wear: 225 },
    { kind: M.IRON, course: 0, len: 0, seed: 70, wear: 235 }, { kind: M.WOOD, course: .75, len: 14, seed: 71, wear: 210 }, { kind: M.CONC, course: 0, len: 0, seed: 72, wear: 190 },
    { kind: M.SETT, course: .42, len: .9, seed: 240, wear: 200 }, { kind: M.WALK, course: 0, len: 0, seed: 9, wear: 40 }], CURB = 3, RAIL = 8;
  const chunk = (X, Y) => { const k = 'paving ' + Math.floor(X / WIDE) + ',' + Math.floor(Y / WIDE); let c = B.chunks.get(k); if (!c) B.chunks.set(k, c = { key: k, L: [0, 1, 2, 3].map(() => ({ P: [], N: [], T: [], K: [], W: [], I: [] })) }); return c; };
  // floors: a corner, two slopes and the two sides of every flat triangle
  let F = new Float32Array(1 << 16), n = 0; const bins = new Map(), key = (i, j) => i * 100003 + j;
  let at = 4 + size;
  for (const [kind, dir, i, j, corners, indices] of parts) {
    await moment();
    const V = new DataView(raw, at, corners * 12), I = new Uint16Array(raw, at + corners * 12, indices), c = Math.cos(dir), s = Math.sin(dir), X = i * SQUARE, Y = j * SQUARE, P = new Float32Array(corners * 4); at += corners * 12 + indices * 2; at += -at & 3;
    const L = chunk(X + 1, Y + 1).L[kind === CURB || kind === RAIL ? M.MID : M.ALWAYS], first = L.P.length / 3;
    B.with({ ...LOOK[kind], dir }, () => { for (let k = 0; k < corners; k++) { const o = k * 12, x = X + V.getInt16(o, true) / 32, y = Y + V.getInt16(o + 2, true) / 32, z = V.getInt16(o + 4, true) / 256, nx = V.getInt8(o + 8) / 100, ny = V.getInt8(o + 9) / 100, up = !nx && !ny, under = nx > 1.2;
      P[k * 4] = x; P[k * 4 + 1] = y; P[k * 4 + 2] = z; P[k * 4 + 3] = up; B.vert(L, [x, y, z], under ? [0, 0, -1] : up ? [0, 0, 1] : [nx, ny, 0], x * c + y * s, up || under ? y * c - x * s : z, V.getUint8(o + 6), V.getUint8(o + 7)); } });
    for (let k = 0; k < indices; k++) L.I.push(first + I[k]);
    if (kind !== RAIL) for (let k = 0; k < indices; k += 3) { const a = I[k] * 4, b = I[k + 1] * 4, d = I[k + 2] * 4; if (!P[a + 3]) continue; const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2], q = ux * vy - uy * vx; if (q < .02) continue;
      if (n + 10 > F.length) { const G = new Float32Array(F.length * 2); G.set(F); F = G; } F.set([P[a], P[a + 1], P[a + 2], ux, uy, uz, vx, vy, vz, 1 / q], n);
      const x0 = P[a] + Math.min(0, ux, vx), x1 = P[a] + Math.max(0, ux, vx), y0 = P[a + 1] + Math.min(0, uy, vy), y1 = P[a + 1] + Math.max(0, uy, vy); for (let u = Math.floor(x0 / BIN); u * BIN <= x1; u++) for (let v = Math.floor(y0 / BIN); v * BIN <= y1; v++) { const h = key(u, v); bins.has(h) ? bins.get(h).push(n) : bins.set(h, [n]); } n += 10; }
  }
  // all squares one after the other in one table: how many triangles, then their numbers. Thousands of small lists took ten times the room
  F = F.slice(0, n); let all = bins.size; for (const a of bins.values()) all += a.length; const list = new Int32Array(all); all = 0; for (const [h, a] of bins) { list[all] = a.length; list.set(a, all + 1); bins.set(h, all); all += a.length + 1; }
  for (const [outline, above, below, clip] of cuts) { R.cuts.push({ outline, only: '', clip, above, below }); R.own.push({ poly: outline, above, below }); }
  if (gone) R.cuts.push({ outline: area, only: 'C', surface: gone, sink: .45 });      // the old walks and roadways go: see surface in js/downtown.js
  // stone handrails where a street stands high over the yards: bays of balusters between plain blocks, as on Wacker Drive
  for (const path of rails || []) { await moment(); let l = 0; for (let k = 1; k < path.length; k++) l += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]); if (l < 6) continue; const end = l > 14 ? 1.3 : .8; M.handrail(path, [[0, end, 0], ...M.spread(end, l - end, Math.max(1, Math.round(l / 10.5)), 2.05), [l - end, l, 0]], { seed: 77 }); }
  const top = (x, y, z) => { let t = -1e9; const o = bins.get(key(Math.floor(x / BIN), Math.floor(y / BIN))); if (o === undefined) return t; for (let q = o + 1, e = q + list[o]; q < e; q++) { const k = list[q], px = x - F[k], py = y - F[k + 1], a = (px * F[k + 7] - py * F[k + 6]) * F[k + 9], b = (py * F[k + 3] - px * F[k + 4]) * F[k + 9]; if (a < -1e-3 || b < -1e-3 || a + b > 1.001) continue; const h = F[k + 2] + a * F[k + 5] + b * F[k + 8]; if (h > t && h <= z + 3) t = h; } return t; };
  /** where a signal stands at the corner nearest to x, y: behind the rounded curb. On a wide drive, whose corners lie far from the crossing at a, b, it must be the one on the same side of both streets */
  const corner = (x, y, a, b, r = 45) => { let best = null; const find = ok => { for (const c of corners || []) { const d = Math.hypot(c[0] - x, c[1] - y); if (d < r && ok(c)) { r = d; best = c; } } }; find(() => true); if (!best && a !== undefined) { r = 130; find(c => (c[0] - a) * (x - a) > 0 && (c[1] - b) * (y - b) > 0); } return best; };
  return { top, corner };
}

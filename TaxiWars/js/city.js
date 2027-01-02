// The city of 1928: puts its parts on the land, and its streets and paving.
// Sections (search for the name): Street ground | City, all together | Street paving | Streetcar rails

import { mapFile, textureFile } from './files.js';
import { VERGE_GLSL, VERGE_NOISE } from './roads.js';
import { climbs } from './player.js';
import { farmland } from './farmland.js';
import { roadEnds } from './road-ends.js';
import { CELLStreetsGround, ssStreetsGround, DIRT, WALK, ROAD, SOIL, tuft, finishPiece } from './street-ground.js';

/* ============ Street ground ================================================================================================= */
// What people, wheels, roots and rain did to the ground beside the streets of 1928. Nothing here is thrown dice: every worn spot has a cause.
// It reads the street squares (models/neighborhood-streets), so grass, soil and pavement always agree with the walks that are drawn.
//   const G = createStreetGround({ ch, level, trees, paths, lawns });  G.add(i, j, buffer)  as squares arrive
//   G.hook(land)      gives land.wear, land.pasture and land.carve to the ground cover (Past Cary's grass)
//   G.texture(THREE)  is the same knowledge as a picture round the eye, for paving.js; call G.update(x, y) each frame
// Causes and the photographs that show them (photos/LIST.md):
//   corners cut by feet, bare tips where two walks cross        Ridge and Devon 1913 (NL1100LD)
//   earth trodden bare under old trees, right up to the kerb    59th and Princeton (NL1100M9), Archer Avenue (NL1100KJ)
//   park drives without an edge: turf thins into the gravel     Washington Park 1902 (NL1164MO, NL1164KQ)
//   turf cut straight along tended walks                        Astor Street (NL1100IO), Sheridan Road (NL1100TP)
//   thin paths across park lawns                                South Park from the air 1925 (NL1100FP)
const { floor, min, max, hypot, round, exp } = Math;
const h1 = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - floor(s); };

function createStreetGround({ ch = 1800, level, trees = [], paths = [], lawns = () => 0 }) {
  const N = ch / CELLStreetsGround, PAD = 16, M = N + 2 * PAD, code = new Map(), cover = new Map(), done = new Map(), key = (i, j) => (i + 500) * 1000 + j + 500, TR = new Map(), PT = new Map(); let dirty = true, li = NaN, lj = NaN;
  const into = (m, x, y, r, v) => { for (let a = floor((x - r) / ch); a <= floor((x + r) / ch); a++) for (let b = floor((y - r) / ch); b <= floor((y + r) / ch); b++) { const k = key(a, b); (m.get(k) || m.set(k, []).get(k)).push(v); } };
  for (const t of trees) into(TR, t[0], t[1], 14, t);
  for (const p of paths) for (let i = 0; i + 1 < p.p.length; i++) { const [ax, ay] = p.p[i], [bx, by] = p.p[i + 1]; into(PT, (ax + bx) / 2, (ay + by) / 2, hypot(bx - ax, by - ay) / 2 + 6, [ax, ay, bx, by, p.w || 2, p.v || .7]); }

  /** one 1800 ft piece of street mesh as the neighborhoods module hands it over (onStreets): vx, vy in tenths of a foot from the piece's corner. Notes which paving covers which 2 ft cell (code + 1, 0 = open ground) */
  function streets({ i, j, vx, vy, code: kind, index: I }) { const C = new Uint8Array(N * N), V = new Uint8Array(N * N), s = 10 * CELLStreetsGround;
    for (let pass = 0; pass < 2; pass++) for (let q = 0; q < I.length; q += 3) { const a = I[q], b = I[q + 1], c = I[q + 2], k = kind[a]; if (k === 6 || (SOIL[k + 1] ? 0 : 1) !== pass) continue; const ax = vx[a] / s, ay = vy[a] / s, bx = vx[b] / s, by = vy[b] / s, cx = vx[c] / s, cy = vy[c] / s, d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (!d) continue;
      for (let y = max(0, floor(min(ay, by, cy) - .5)); y <= min(N - 1, max(ay, by, cy) + .3); y++) for (let x = max(0, floor(min(ax, bx, cx) - .5)); x <= min(N - 1, max(ax, bx, cx) + .3); x++) { const px = x + .5, py = y + .5, u = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / d, w = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / d; if (u >= -1e-4 && w >= -1e-4 && u + w <= 1.0001) C[y * N + x] = k + 1;
        if (pass) { const ux = (cy - ay) / d * .25, uy = (cx - ax) / d * -.25, wx = (by - ay) / d * -.25, wy = (bx - ax) / d * .25; for (let e = 0; e < 4; e++) { const p = e & 1 ? 1 : -1, r = e & 2 ? 1 : -1, a = u + p * ux + r * uy, b = w + p * wx + r * wy; if (a >= -1e-4 && b >= -1e-4 && a + b <= 1.0001) V[y * N + x] |= 1 << e; } } } }
    // a cell whose middle falls on the kerb stone between road and walk belongs to neither: count it as road, or a line of soil comes up in the gutter
    for (let q = N + 1; q < C.length - N - 1; q++) { if (C[q]) continue; for (const d of [1, N, N + 1, N - 1]) { const a = C[q - d], b = C[q + d]; if (a && b && (ROAD[a] && WALK[b - 1] || ROAD[b] && WALK[a - 1])) { C[q] = ROAD[a] ? a : b; V[q] = 15; break; } } }
    { let n = 0; for (let q = 0; q < C.length; q++) if (V[q] !== (C[q] && !SOIL[C[q]] ? 15 : 0)) n++; const odd = new Uint32Array(n); n = 0; for (let q = 0; q < C.length; q++) if (V[q] !== (C[q] && !SOIL[C[q]] ? 15 : 0)) odd[n++] = q * 16 + V[q]; cover.set(key(i, j), odd); }      // paved cells are covered whole and open ones not at all; only the others are written down
    code.set(key(i, j), C); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { done.delete(key(i + a, j + b)); jobs.delete(key(i + a, j + b)); stale(key(i + a, j + b)); } li = NaN; dirty = true; soon(); }
  /** the old street files, header and five numbers a corner */
  function add(i, j, buf) { const H = new Uint32Array(buf, 0, 3), v = new Int16Array(buf, 12, H[0] * 5), n = H[0], col = k => { const o = new Int16Array(n); for (let q = 0; q < n; q++) o[q] = v[q * 5 + k]; return o; }; streets({ i, j, vx: col(0), vy: col(1), code: col(2), index: new Uint16Array(buf.slice(12 + n * 10 + H[2] * 8)) }); }
  /** street trees as they arrive (onTrees): [[x, y, trunk or height], ...] */
  function plant(list) { for (const t of list) { into(TR, t[0], t[1], 14, t); for (let a = floor((t[0] - 14) / ch); a <= floor((t[0] + 14) / ch); a++) for (let b = floor((t[1] - 14) / ch); b <= floor((t[1] + 14) / ch); b++) { done.delete(key(a, b)); jobs.delete(key(a, b)); stale(key(a, b)); } } li = NaN; dirty = true; soon(); }
  /** wear, soil washed on to the pavement, feet, roots: 4 bytes a cell */
  const jobs = new Map(), stale = k => { const s = sent.get(k); if (s) { sent.delete(k); s.ok(); } }, work = (i, j) => { const k = key(i, j); if (done.has(k)) return done.get(k); if (!code.has(k)) return null; const g = jobs.get(k) || build(i, j); jobs.delete(k); while (!g.next().done); if (sent.has(k)) { sent.get(k).ok(); sent.delete(k); } return done.get(k); };
  /** a little at a time, before anybody needs it */ const ahead = (i, j, until) => { const k = key(i, j); if (done.has(k) || !code.has(k)) return true; if (!crew.none && (sent.has(k) || send(i, j))) return true; let g = jobs.get(k); if (!g) jobs.set(k, g = build(i, j)); while (performance.now() < until) if (g.next().done) { jobs.delete(k); return true; } return false; };
  const gather = (i, j) => { const k0 = key(i, j); const C = new Uint8Array(M * M), V = new Uint8Array(M * M);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const S = code.get(key(i + a, j + b)); if (!S) continue; const x0 = max(0, a * N + PAD), x1 = min(M, a * N + PAD + N), y0 = max(0, b * N + PAD), y1 = min(M, b * N + PAD + N); for (let y = y0; y < y1; y++) { const o = (y - b * N - PAD) * N - a * N - PAD; C.set(S.subarray(o + x0, o + x1), y * M + x0); for (let x = x0, q = y * M + x0; x < x1; x++, q++) V[q] = S[o + x] && !SOIL[S[o + x]] ? 15 : 0; } for (const e of cover.get(key(i + a, j + b))) { const q = e >>> 4, x = q % N + a * N + PAD, y = (q / N | 0) + b * N + PAD; if (x >= 0 && x < M && y >= 0 && y < M) V[y * M + x] = e & 15; } } return { i, j, ch, C, V, trees: TR.get(k0) || [], paths: PT.get(k0) || [] }; };
  function* build(i, j) { const O = yield* finishPiece(gather(i, j)); done.set(key(i, j), O); }
  // the same sums off the drawing thread: js/street-ground.js runs as a worker, each piece comes back finished. A piece that has changed meanwhile is sent again
  const crew = [], sent = new Map(); let turn = 0, asked = 0, live = false, due = false; /* pieces that arrive or change later go to the helpers as soon as the page has a moment */ const soon = () => { if (!live || due || crew.none) return; due = true; setTimeout(() => { due = false; ready(); }); }; const hire = () => { if (crew.length || typeof Worker === 'undefined') return crew.length; try { for (let q = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2)); q > 0; q--) { const w = new Worker(new URL('./street-ground.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data: { k, n, O, Q } }) => { const s = sent.get(k); if (!s || s.n !== n) return; sent.delete(k); O.near = Q; done.set(k, O); jobs.delete(k); li = NaN; dirty = true; s.ok(); }; w.onerror = e => { console.warn('street ground worker:', e.message); for (const c of crew) c.terminate?.(); crew.length = 0; crew.none = true; for (const s of sent.values()) s.ok(); sent.clear(); }; crew.push(w); } } catch (e) { crew.none = true; } return crew.length; };
  const send = (i, j) => { const k = key(i, j); if (done.has(k) || !code.has(k) || sent.has(k) || crew.none || !hire()) return null; const s = { n: ++asked }; s.done = new Promise(ok => s.ok = ok); sent.set(k, s); const G = gather(i, j); crew[turn++ % crew.length].postMessage({ k, n: s.n, G }, [G.C.buffer, G.V.buffer]); return s.done; };
  /** every piece known by now, finished in the background */ const ready = async () => { live = true; for (const k of code.keys()) send(floor(k / 1000) - 500, k % 1000 - 500); await Promise.all([...sent.values()].map(s => s.done)); };
  let lw = null, lc = null, ln = null;
  const cell = (x, y) => { const i = floor(x / ch), j = floor(y / ch); if (i !== li || j !== lj || !lw) { li = i; lj = j; lw = work(i, j); ln = lw?.near; lc = code.get(key(i, j)); } return lw ? floor((y - j * ch) / CELLStreetsGround) * N + floor((x - i * ch) / CELLStreetsGround) : -1; };

  let tex = null, cx = NaN, cy = NaN; const T = 512, U = { pvMap: { value: null }, pvAt: { value: null } };
  /** a piece the page has let go (onDrop) */ const drop = (i, j) => { const k = key(i, j); code.delete(k); cover.delete(k); done.delete(k); jobs.delete(k); stale(k); li = NaN; dirty = true; };
  return { add, streets, drop, plant, ready, code: (x, y) => { const q = cell(x, y); return q < 0 ? -1 : lc[q] - 1; }, uniforms: U,
    at(x, y) { const q = cell(x, y); return q < 0 ? null : { code: lc[q] - 1, wear: lw[q * 4] / 255, silt: lw[q * 4 + 1] / 255, feet: lw[q * 4 + 2] / 255, roots: lw[q * 4 + 3] / 255 }; },
    /** Gives the ground cover its orders. Fine cells only; wide ones keep what the city map (ground.json) says. */
    hook(land) { const w0 = land.wear, p0 = land.pasture, c0 = land.carve;
      // inside a square we know, the city map's broad street lots (wear 1, ground cut away from house to house) give way to what is really paved
      const open = v => v > .5 ? 0 : v, trod = (x, y) => land.trodden?.(x, y) || 0;      // trodden: what feet leave bare in yards and courts
      const mean = (x, y, c) => { let v = 0, n = 0, e = 0; const h = c / 2 - 1; for (let a = -h; a <= h; a += 2) for (let b = -h; b <= h; b += 2) { const q = cell(x + a, y + b); if (q < 0) continue; e++; if (lc[q] && !SOIL[lc[q]] && lc[q] !== DIRT) continue; v += lw[q * 4]; n++; } return n > e * .08 ? v / n / 255 : e ? .3 : 0; };
      land.wear = ((x, y, c = 0) => { const a = w0 ? w0(x, y, c) : 0, q = c > 32 || land.dredged?.(x, y) ? -1 : cell(x, y); if (q < 0) return a; if (c > 4) return max(open(a), mean(x, y, c) * .8, c < 17 ? trod(x, y) : 0); const v = lw[q * 4] / 255; return lc[q] ? v : max(open(a), v, trod(x, y)); });
      land.pasture = (x, y, c = 0) => { const a = max(p0 ? p0(x, y, c) : 0, lawns(x, y)), q = c > 32 || land.dredged?.(x, y) ? -1 : cell(x, y); if (q < 0) return a; const k = lc[q] - 1; return k === 31 ? 0 : k >= 0 ? (SOIL[k + 1] ? .95 - .33 * ssStreetsGround(.52, .76, tuft(x, y)) : 1) : max(a, ssStreetsGround(.02, .14, lw[q * 4 + 2] / 255), c < 17 ? land.trimmed?.(x, y) || 0 : 0); };
      // fine cells: soil in the strips lies level with the walk, open ground comes up to its edge, everything paved lies free of the ground. Wide cells only keep clear of the pavement
      land.carve = ((x, y, c = 0) => { const q = c > 32 ? -1 : cell(x, y); if (q < 0) return c0 ? c0(x, y, c) : 0; const k = lc[q] - 1, D = land.raw.height(x, y) - level(x, y), n = ln[q] / 255; if (c > 4) return n > .22 ? D + .8 : min(c0 ? c0(x, y, c) : 0, D + .1);
        if (k >= 0) return D + (ROAD[k + 1] ? 1.0 : SOIL[k + 1] ? -.42 : -.25); const own = min(c0 ? c0(x, y, c) : 0, D + .1), t = ssStreetsGround(.0, .25, n); return own + (D - .36 - own) * t; }); },
    texture(THREE) { if (!tex) { tex = new THREE.DataTexture(new Uint8Array(T * T * 4), T, T); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; U.pvMap.value = tex; U.pvAt.value = new THREE.Vector4(0, 0, 0, 0); } return U; },
    /** once a frame; works about ms ahead on the pieces the eye is coming to */
    update(x, y, ms = 2) { const t = performance.now() + ms; for (const [u, v] of [[0, 0], [900, 0], [-900, 0], [0, 900], [0, -900], [640, 640], [-640, 640], [640, -640], [-640, -640]]) if (!ahead(floor((x + u) / ch), floor((y + v) / ch), t)) break; if (!tex) return; const a = round(x / 128) * 128, b = round(y / 128) * 128; if (a === cx && b === cy && !dirty) return; cx = a; cy = b; dirty = false; const A = tex.image.data, X = a - T, Y = b - T; A.fill(0);
      for (let i = floor(X / ch); i <= floor((X + 2 * T - 1) / ch); i++) for (let j = floor(Y / ch); j <= floor((Y + 2 * T - 1) / ch); j++) { const O = work(i, j); if (!O) continue; const x0 = max(0, (i * ch - X) / CELLStreetsGround), x1 = min(T, ((i + 1) * ch - X) / CELLStreetsGround); for (let r = max(0, (j * ch - Y) / CELLStreetsGround); r < min(T, ((j + 1) * ch - Y) / CELLStreetsGround); r++) { const s = ((r - (j * ch - Y) / CELLStreetsGround) * N + x0 - (i * ch - X) / CELLStreetsGround) * 4; A.set(O.subarray(s, s + (x1 - x0) * 4), (r * T + x0) * 4); } }
      U.pvAt.value.set(X, Y, 1 / (2 * T), 1); tex.needsUpdate = true; },
    dispose() { for (const w of crew) w.terminate?.(); tex?.dispose(); code.clear(); done.clear(); } };
}

/* ============ City, all together ============================================================================================ */
// The 1928 city on the land. Rules: /land/CITY.md. Each part is a module of its own; this file mounts them, and turns their ground.json into what the land's ground and plants read.
// one word switches a part of the 1928 city off: ?off=traffic,buildings,southBranch,lakeElevated in the page's address, or false here
const OFF = (new URLSearchParams(location.search).get('off') || '').split(','), ON = Object.fromEntries(Object.entries({ buildings: true, southBranch: true, lakeElevated: true, traffic: true, markets: true, wagons: true }).map(([k, v]) => [k, v && !OFF.includes(k)]));
const PARTS = { neighborhoods: () => import('./neighborhoods.js'), downtown: () => import('./downtown.js') };                      // the neighborhoods' update has to run first
const X0 = -5600, Y1 = 15000, CELL = 10, W = 1180, H = 2240;      // one sheet over downtown and Lincoln Park
/** what covers the ground of the whole city, 10 ft a cell, packed in 640 ft blocks (city/shore/city.bin, written by cityyears.py): 0 the land as it is, 1 empty lot, 2 yard, 3 house, 4 street from lot line to lot line; near = a street within a cell.
 *  Every cell knows since when it is so, in steps of 2.6 years (city.json, step), and what stood there before and until when. map.setYear(y) is true when the ground changes with it */
async function cityMap(year) {
  const K = await fetch(mapFile('city/shore/city.json')).then(r => r.json()), buf = await new Response((await fetch(mapFile('city/shore/city.dat'))).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), u = new Uint8Array(buf), [bw, bh] = new Uint16Array(buf, 0, 2), Z = bw * bh, S = bw * 64, T = bh * 64;
  const idx = new Uint16Array(buf, 4, Z), opened = new Uint8Array(buf, 4 + Z * 2, Z), n = idx.reduce((a, b) => Math.max(a, b), 0), D = 4 + Z * 3, DY = D + n * 2048, I2 = DY + n * 2048 + (Z & 1), idx2 = new Uint16Array(buf, I2, Z), D2 = I2 + Z * 2; let now = 0, eve = 0, yr = year;
  const setYear = y => { yr = y; const a = K.step.findLastIndex(v => v <= y), b = K.old.findLastIndex(v => v <= y), was = now * 9 + eve; now = Math.max(0, a); eve = Math.max(0, b); return was !== now * 9 + eve; }; setYear(year ?? 1928);
  const half = (at, i, j) => { const v = u[at + ((j & 63) << 5) + ((i & 63) >> 1)]; return i & 1 ? v >> 4 : v & 15; };
  /** the class of a cell in the year shown */
  const kind = (i, j) => { const q = (j >> 6) * bw + (i >> 6), b = idx[q]; if (!b) return 0; const k = half(D + (b - 1) * 2048, i, j), c = k & 7; if (c && half(DY + (b - 1) * 2048, i, j) <= now) return k; const o = idx2[q]; if (o) { const w = u[D2 + (o - 1) * 1024 + ((j & 63) >> 1) * 32 + ((i & 63) >> 1)], g = w & 3; if (g && w >> 4 > now && (w >> 2 & 3) <= eve) return g + 1 | (g === 3 ? 8 : k & 8); } return (c && opened[q] <= now ? 1 : 0) | k & 8; };
  const cell = (i, j) => { if (i < 0 || j < 0 || i >= S || j >= T) return 0; const v = kind(i, j); if (!(v & 8) || (v & 7) === 4 || now === K.step.length - 1) return v; for (let a = 0; a < 4; a++) { const x = i + (a === 0) - (a === 1), y = j + (a === 2) - (a === 3); if (x >= 0 && y >= 0 && x < S && y < T && (kind(x, y) & 7) === 4) return v; } return v & 7; };
  const O = { town: 0, street: 0, house: 0, yard: 0, lot: 0, near: 0 };
  /** shares 0..1 of each kind round a point, blended between the cells */
  const map = (x, y) => { const p = (x - K.x0) / 10 - .5, q = (K.y1 - y) / 10 - .5, i = Math.floor(p), j = Math.floor(q), a = p - i, b = q - j; O.town = O.street = O.house = O.yard = O.lot = O.near = 0;
    for (let n = 0; n < 4; n++) { const v = cell(i + (n & 1), j + (n >> 1)); if (!v) continue; const w = (n & 1 ? a : 1 - a) * (n > 1 ? b : 1 - b), k = v & 7; if (v & 8) O.near += w; if (!k) continue; O.town += w; if (k === 4) O.street += w; else if (k === 3) O.house += w; else if (k === 2) O.yard += w; else O.lot += w; } return O; };
  return Object.assign(map, { setYear, get year() { return yr; } });
}
const SUNK = .8;                                                  // feet the bare ground lies under a street
// Lincoln Park, from North Avenue to Diversey and from Clark Street to the shore drive: the land's own trees and ridges stay
const PARK = [[-1663.5, 6901.5], [-2028.1, 7236.6], [-2948.2, 8063.5], [-3072.5, 8459.1], [-3238.6, 9028.9], [-3717.1, 9045.3], [-3727.6, 9954.4], [-3248.9, 9817.3], [-2741.6, 9436.8], [-2108, 8911.2], [-1707.9, 8370.6], [-1182.3, 7780.9], [-536.4, 7347.7], [-241.3, 6997.1], [-233.4, 6919.8]];
const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
async function mountCity({ THREE, renderer, scene, land, sky, quality, phone, year = 1928, collisions = null }) {
  // one byte each: paved by downtown, paved by the neighborhoods, green, how wild that green is, park
  const sheet = () => { const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); return g; }, A = sheet(), B = sheet();
  const draw = (g, poly, color, holes = []) => { g.fillStyle = color; g.beginPath(); for (const q of [poly, ...holes]) { q.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x - X0) / CELL, (Y1 - y) / CELL)); g.closePath(); } g.fill('evenodd'); };
  const trees = [], mods = {}, list = [], get = f => fetch(f).then(r => r.ok ? r.json() : null).catch(() => null), G = {};
  [G.downtown, G.downtownTrees, G.map] = await Promise.all([get(mapFile('downtown/ground.json')), get(mapFile('downtown/trees.json')), cityMap(year)]);
  // sheet A, downtown: red paved, green green, blue wild. Sheet B: green Lincoln Park
  // what downtown left open: weeds in patches between the tracks and on the empty blocks, the lawn along Michigan Avenue, cinders in the railroad cut
  draw(A, [[-4300, 4827], [3500, 4893], [3500, -6900], [-4300, -6900]], 'rgb(0,112,200)'); draw(A, [[-2700, -4700], [360, -4700], [360, -6900], [-2700, -6900]], 'rgb(0,170,210)');
  draw(A, [[-2900, 1000], [398, 1000], [398, -4700], [-2300, -4700], [-3000, -2500]], '#000');      // courts and alleys of the Loop: nothing grows there
  for (const p of [...G.downtown?.green || []].sort((a, b) => a.wild - b.wild)) draw(A, p.poly, `rgb(0,${Math.round((p.share ?? 1) * 255)},${Math.round((p.wild ?? .3) * 255)})`, p.holes);
  draw(A, [[400, -470], [672, -470], [672, -2910], [400, -2910]], 'rgb(0,255,12)'); draw(A, [[690, -470], [895, -470], [895, -6800], [690, -6800]], 'rgb(0,84,150)');
  B.globalCompositeOperation = 'lighter'; draw(B, PARK, '#0f0');
  for (const p of G.downtown?.paved || []) draw(A, p.poly, '#f00', p.holes);
  for (const [x, y, , s, sp] of G.downtownTrees?.trees || []) trees.push(sp ? { x, y, s, sp } : { x, y, s: s * 34 / 62, sp: hash(Math.round(x), Math.round(y)) < .72 ? 'elm' : 'ash' });
  const pick = g => g.getImageData(0, 0, W, H).data, a4 = pick(A), b4 = pick(B), px = new Uint8Array(W * H * 6); for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) { px[i * 6 + c] = a4[i * 4 + c]; px[i * 6 + 3 + c] = b4[i * 4 + c]; }
  const at = (x, y, ch) => { const u = (x - X0) / CELL - .5, v = (Y1 - y) / CELL - .5; if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) return 0; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * W + i) * 6 + ch; return ((px[k] * (1 - a) + px[k + 6] * a) * (1 - b) + (px[k + W * 6] * (1 - a) + px[k + W * 6 + 6] * a) * b) / 255; };
  const [PAVED, GREEN, WILD, PARKS] = [0, 1, 2, 4], map = G.map, out = (x, y) => x < X0 || y > Y1 || x > X0 + W * CELL || y < Y1 - H * CELL;
  // the railroad's cut: strips one above the other, each with its own depth, and the park filled up to the station wall
  const rail = await get(mapFile('city/railroad/ground.json')), strips = (rail?.cuts || []).map(c => { const Y = c.poly.map(q => q[1]), y0 = Math.min(...Y), y1 = Math.max(...Y), side = (y, f) => f(...c.poly.filter(q => Math.abs(q[1] - y) < 1).map(q => q[0])); return { y0, y1, a0: side(y0, Math.min), b0: side(y0, Math.max), a1: side(y1, Math.min), b1: side(y1, Math.max), top: c.top, edge: c.edge, west: c.west ?? c.edge }; }).sort((a, b) => a.y0 - b.y0), fills = rail?.fills || [];
  const inPoly = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
  /** feet inside (+) or outside (-) the railroad ground; CUT.top = its height there */
  const CUT = { d: -1e9, top: 0, edge: 10 }, cut = (x, y) => { CUT.d = -1e9; const n = strips.length; if (!n || x < 330 || x > 3000 || y < strips[0].y0 - 60 || y > strips[n - 1].y1 + 60) return CUT; let i = 0; while (i < n - 1 && y > strips[i].y1) i++; const s = strips[i], t = Math.min(1, Math.max(0, (y - s.y0) / (s.y1 - s.y0))), a = s.a0 + (s.a1 - s.a0) * t, b = s.b0 + (s.b1 - s.b0) * t; CUT.d = Math.min(x - a, b - x); const wall = x - a < b - x; if (y < s.y0) CUT.d = Math.min(CUT.d, y - s.y0); if (y > s.y1) CUT.d = Math.min(CUT.d, s.y1 - y); CUT.edge = wall ? s.west : s.edge; const m = strips[t < .5 ? Math.max(0, i - 1) : Math.min(n - 1, i + 1)]; CUT.top = s.top + (m.top - s.top) * Math.abs(t - .5); return CUT; };
  // the yards along the South Branch, west of the river too: the ground there lies as low as their rails ask, smoothed over the feet each outline names
  const SB = ON.southBranch ? await get(mapFile('city/south-branch/ground.json')) : null, SX = -3800, SY = -9000, SW = 520, SH = 960, sbT = new Float32Array(SB ? SW * SH : 0), sbK = new Float32Array(sbT.length); if (SB) { for (const c of SB.cuts) { const P = c.poly, X = P.map(q => q[0]), Y = P.map(q => q[1]), E = Math.max(5, c.edge), i0 = Math.max(0, (Math.min(...X) - SX) / 5 - 3 | 0), i1 = Math.min(SW - 1, (Math.max(...X) - SX) / 5 + 3 | 0), j0 = Math.max(0, (Math.min(...Y) - SY) / 5 - 3 | 0), j1 = Math.min(SH - 1, (Math.max(...Y) - SY) / 5 + 3 | 0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = SX + i * 5, y = SY + j * 5; let d = 1e9; for (let a = 0, b = P.length - 1; a < P.length; b = a++) { const ux = P[a][0] - P[b][0], uy = P[a][1] - P[b][1], t = Math.min(1, Math.max(0, ((x - P[b][0]) * ux + (y - P[b][1]) * uy) / (ux * ux + uy * uy || 1))); d = Math.min(d, Math.hypot(x - P[b][0] - ux * t, y - P[b][1] - uy * t)); } if (!inPoly(P, x, y)) d = -d; const k = ss(-E, 0, d), q = j * SW + i; if (k > sbK[q]) { sbK[q] = k; sbT[q] = c.top; } } } }
  const yard = { k: 0, top: 0 }, yards = (x, y) => { yard.k = 0; const u = (x - SX) / 5, v = (y - SY) / 5; if (!SB || u < 0 || v < 0 || u >= SW - 1 || v >= SH - 1) return yard; const i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * SW + i; let k = 0, t = 0; for (const [m, w] of [[q, (1 - a) * (1 - b)], [q + 1, a * (1 - b)], [q + SW, (1 - a) * b], [q + SW + 1, a * b]]) { k += sbK[m] * w; t += sbT[m] * sbK[m] * w; } if (k > 0) { yard.k = k; yard.top = t / k; } return yard; };
  let level = null; const near = (x, y) => { let m = 0; for (const [a, b] of [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]]) m = Math.max(m, at(x + a, y + b, PAVED)); return m; };
  land.city = {
    /** 0..1: how much of this place is street, from lot line to lot line */ street: (x, y) => map(x, y).street, /** what covers the ground here, for maps */ cells: map, paved: (x, y) => at(x, y, PAVED),
    /** made ground is flat and even; ponds, parks and river banks keep the land's own shape */
    // the open field north and south of Monroe Street and the fill of the south shore: dry dredged sand and clay, pale where it lies bare, one tone from near and far
    // no reeds in the deep water along the walls before Navy Pier
    settle(x, y, o) { if (o.d < 40 && x > -600 && x < 4200 && y > -300 && y < 1700) o.calm = Math.max(o.calm || 0, x < 2900 || y > 1040 && x < 3600 ? 1 : 1 - ss(0, 1100, Math.hypot(x - 2900, (y - 740) * .9)));      /* the dredged channel and Ogden Slip are the river's, out to the piers: the lake's green water began right behind the Michigan Avenue bridge */ if (o.d <= 0 && x > 3060 && x < 4420 && y > 900 && y < 2620) o.sand = 1; if (o.d > 0) { if (dredged(x, y)) { o.sand = pierFill(x, y) ? .8 : .66; o.wet = Math.min(o.wet, .36); } else if (x > 400 && x < 1000 && y > -6200 && y < -640) o.sand = Math.min(o.sand, .66); } const c = cut(x, y); if (c.d > -90) { const k = ss(-90, 0, c.d); o.d = Math.max(o.d, o.d + (Math.max(o.d, 40 + Math.max(0, c.d)) - o.d) * ss(-30, 0, c.d)); if (c.d > -4) { o.man = 1; o.wet = .42; o.sand = 0; } } if (yards(x, y).k > .3 && o.d > 0) { o.man = 1; o.wet = Math.min(o.wet, .42); o.sand = 0; } const t = map(x, y).town * (1 - at(x, y, PARKS)); if (t > 0) { const k = t * ss(8, 40, o.d); o.man = Math.max(o.man, k); o.wet += (Math.min(o.wet, .42) - o.wet) * k; o.sand *= 1 - k; } },
    /** the ground under downtown's streets lies a little lower than they do, so it never comes through; the rest of the city does the same in land.carve */
    // under the bridge of Monroe Street east of the drive runs a dirt road, not the old street
    hollow: (x, y) => x > 1448 && x < 1576 && y > -2062 && y < -1954,
    under(x, y, z, o, cell = 0) { const yd = yards(x, y); if (yd.k > 0 && o.d > 0) { z += (Math.min(z, yd.top) - z) * yd.k; if (yd.k > .9) return z; } for (const f of fills) if (inPoly(f.poly, x, y)) z = Math.max(z, f.top); const c = cut(x, y); if (cell > 3 && c.edge < 3 && c.top < z) c.d += Math.min(1.5 * cell, 40); /* at a wall wide cells drop on the high side: else, from afar, a slope of earth lies at its foot */ if (c.d > -c.edge * 3) { const up = c.top > z, w = up ? ss(-c.edge * 3, 0, c.d) : ss(-c.edge, 0, c.d); if (w >= 1) return c.top; z += (c.top - z) * w; if (c.d > -c.edge) return z; } if (out(x, y)) return z; const p = x > 1200 && x < 2130 && y > -2960 && y < -1950 ? Math.max(0, 1.5 * at(x, y, PAVED) - .5) : near(x, y); /* in the open field the grass reaches up to the edge of the drive */ if (p <= 0 || o.d < 0 || land.city.hollow(x, y)) return z; return z - SUNK * ss(.1, .7, p) * ss(0, .3, o.man); },
  };
  const S = {}, PS = {}, made = (x, y) => out(x, y) ? 0 : land.sample(x, y, 16, S, true).man || 0, made1 = (x, y) => x < -6400 || y > 26000 || y < -32800 ? 0 : land.sample(x, y, 16, S, true).man || 0, man = (x, y) => Math.max(map(x, y).town, made(x, y));
  // inside the city nothing grows but what the city left: lawns mown, fill and yards rough. The edge is ragged, never a ruled line
  const lawn = (x, y) => Math.max(at(x, y, GREEN), at(x, y, PARKS)), wildAt = (x, y) => { const k = at(x, y, PARKS), n = noise(x / 90 + 3, y / 90); return Math.max(at(x, y, WILD) * (1 - k), k * (S.d < 30 ? 1 : ss(.52, .7, n))); };
  const green = (x, y) => { const n = (noise(x / 14, y / 14) - .5) * .5 + (noise(x / 47 + 9, y / 47) - .5) * .5; return ss(.3, .7, lawn(x, y) + n * .6); };
  // how short the grass is kept: 1 mown lawn, .4 rough empty lot, 0 the park's own wild corners
  const keep = (x, y) => { const w = wildAt(x, y), k = at(x, y, PARKS); return k * (1 - w) + (1 - k) * (1 - .62 * ss(.15, .7, w)); };
  const wear0 = land.wear, past0 = land.pasture;
  // the whole city from its map: streets bare, a yard is grass with a trodden middle where people work, an empty lot grows up rough with paths across it
  const patch = (x, y) => noise(x / 60 + 11, y / 60) * .6 + noise(x / 17, y / 17 + 4) * .4;
  // the map's cells are 10 ft wide: near the eye their edges are bent and broken up, so no border of soil or turf runs straight
  const ragged = (x, y, cell) => cell > 8 ? map(x, y) : map(x + (noise(x / 11, y / 11 + 7) - .5) * 11 + (noise(x / 3.3 + 5, y / 3.3) - .5) * 5, y + (noise(x / 11 + 31, y / 11) - .5) * 11 + (noise(x / 3.3, y / 3.3 + 19) - .5) * 5);
  // lots of the houses that stood here before the city came: the map leaves their ground as it is, their people keep it short round the house. [x, y, half the length of the lot]
  const KEPT = [[-21832, 15748, 72], [107, -17159, 65], [-17820, 12416, 44], [-3228, -634, 68], [-5156, -2585, 84], [-5911, -5433, 35], [-7477, -6934, 145], [255, 3771, 23], [409, 3776, 79]], home = (x, y) => { for (const [a, b, r] of KEPT) { const d = Math.hypot(x - a, y - b); if (d < r + 60) return 1 - ss(r - 4, r + 34, d + (noise(x / 13, y / 13) - .5) * 26); } return 0; };
  // how short a yard is kept: cut where people sit and pass, rough toward fences and walls, with the prairie's own grass and flowers left in the corners
  const yardly = (x, y) => .93 - .75 * ss(.53, .75, noise(x / 23 + 40, y / 23) * .62 + noise(x / 7, y / 7 + 60) * .38);
  // the short way across an empty lot, a foot or two wide
  const cutAcross = (x, y) => (1 - ss(.006, .026, Math.abs(noise(x / 105 + 70, y / 105 + 8) + (noise(x / 26, y / 26) - .5) * .10 - .5))) * ss(.30, .5, noise(x / 160, y / 160 + 90));
  // trodden earth in the open (ground.json, "bare"): how far it goes is known from photos, its edge breaks up into tongues and islands of grass; share < 1: only patches of it
  const BARE = (rail?.bare || []).map(q => { const X = q.poly.map(p => p[0]), Y = q.poly.map(p => p[1]); return { P: q.poly, k: q.share ?? 1, e: q.edge || 0, b: [Math.min(...X) - 60, Math.min(...Y) - 60, Math.max(...X) + 60, Math.max(...Y) + 60] }; });
  // the fill of 1914 to 1916 before the Municipal Pier (city/shore/navy), its edge to the older ground ragged
  const pierFill = (x, y) => x > 3060 && x < 4340 && y > 920 && y < 2570 && (x > 3180 + 24 * noise(x / 31, y / 31) || y > 2350 && x > 3074 + 24 * noise(x / 31, y / 31));
  const dredged = land.dredged = (x, y) => fill(x, y) || pierFill(x, y) || x > 860 && x < 2420 && y > -2960 && y < -640 && yards(x, y).k < .05 && cut(x, y).d < -3;
  // the fill of the 1920s south of 12th Street, east of the tracks: open ground as the photos show it, not a made yard
  const fill = (x, y) => x > 1300 && x < 5600 && y > -12149 && y < -6190 && yards(x, y).k < .05 && cut(x, y).d < -3;
  // trails across it (ground.json, "trails"): two worn wheel tracks with a thin crown of grass, their edge ragged
  const TRAILS = (rail?.trails || []).map(q => { const X = q.line.map(p => p[0]), Y = q.line.map(p => p[1]), L = q.line, C = []; for (let i = 0; i + 1 < L.length; i++) { const p = L[Math.max(0, i - 1)], a = L[i], b = L[i + 1], n = L[Math.min(L.length - 1, i + 2)]; for (let j = 0; j < 6; j++) { const t = j / 6, u = t * t, w = u * t; C.push([0, 1].map(e => .5 * (2 * a[e] + (b[e] - p[e]) * t + (2 * p[e] - 5 * a[e] + 4 * b[e] - n[e]) * u + (3 * a[e] - p[e] - 3 * b[e] + n[e]) * w))); } } C.push(L[L.length - 1]); return { C, h: q.half, k: q.k, foot: q.foot, b: [Math.min(...X) - 40, Math.min(...Y) - 40, Math.max(...X) + 40, Math.max(...Y) + 40] }; });
  const trailed = (x, y) => { let v = 0; for (const { C, h, k, b, foot } of TRAILS) { if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; let d = 1e9; for (let i = 0; i + 1 < C.length; i++) { const ux = C[i + 1][0] - C[i][0], uy = C[i + 1][1] - C[i][1], t = Math.max(0, Math.min(1, ((x - C[i][0]) * ux + (y - C[i][1]) * uy) / (ux * ux + uy * uy))); d = Math.min(d, Math.hypot(x - C[i][0] - ux * t, y - C[i][1] - uy * t)); } if (d > h + 12) continue; if (foot) { v = Math.max(v, k * (1 - ss(h - .7, h + 1.9, d + (noise(x / 9 + 3, y / 9) - .5) * 1.7))); continue; } d += (noise(x / 13 + 3, y / 13) - .5) * 7 + (noise(x / 4, y / 4 + 9) - .5) * 3; v = Math.max(v, k * (1 - ss(h - 2, h + 4, d)) * (1 - (h < 14 ? .45 : 0) * (1 - ss(.5, 2.4, d)) * ss(.3, .6, noise(x / 30, y / 30 + 2)))); } return v; };
  const trodden = (x, y) => { let v = TRAILS.length ? trailed(x, y) : 0; for (const { P, k, b, e } of BARE) { if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ux = P[i][0] - P[j][0], uy = P[i][1] - P[j][1], t = Math.max(0, Math.min(1, ((x - P[j][0]) * ux + (y - P[j][1]) * uy) / (ux * ux + uy * uy))); d = Math.min(d, Math.hypot(x - P[j][0] - ux * t, y - P[j][1] - uy * t)); } if (!inPoly(P, x, y)) d = -d;
    const n = noise(x / 52 + 9, y / 52) * .62 + noise(x / 17, y / 17 + 5) * .28 + noise(x / 5.5, y / 5.5) * .1; v = Math.max(v, e ? k * ss(-e, e, d + ((noise(x / (3 + e * .9), y / (3 + e * .9)) - .5) * 1.5 + (noise(x / 2.1, y / 2.1 + 5) - .5) * .5) * Math.min(e, 14) * 1.2) : k < 1 ? ss(-30, 40, d) * ss(.70 - .25 * k, .80 - .25 * k, n) * .9 : ss(-16, 14, d + (n - .5) * 120)); } return v; };
  land.wear = (x, y, cell = 0) => { if (cut(x, y).d > -3 || x > 411 && x < 600 && y > -2699 && y < -2624) return 1; const w = wear0 ? wear0(x, y, cell) : 0, h = ragged(x, y, cell), t = h.town, hm = (h.lot > .01 || t < .99) && cell < 33 ? home(x, y) : 0; let v = w; if (hm > .02) v = Math.max(w, hm * .5 * ss(.62, .8, patch(x, y)));
    if (t > .01) { const n = patch(x, y); v = v * (1 - t) + h.street + h.house * .9 + h.yard * (.03 + .62 * ss(.60, .80, n)) + (h.lot > .01 ? h.lot * (.02 + Math.max(hm * .5 * ss(.62, .8, n), cell < 9 ? .72 * cutAcross(x, y) * (1 - hm) : 0)) : 0); if (t > .99) return v; }
    // along the walls before Navy Pier the ground is trodden bare (the grass, too, takes its height from both sides of a wall and would float there)
    if (pierFill(x, y)) return Math.max(trodden(x, y), 1 - ss(10, 24, land.sample(x, y, 16, PS).d + (noise(x / 9, y / 9) - .5) * 12 - Math.min(cell, 16) * 1.3));
    if (dredged(x, y)) return at(x, y, PAVED) > .5 && (y > -2040 && y < -1976 || y < -2000 && x > 1268 && x < 1404) ? 1 : trodden(x, y);
    if (out(x, y)) return v; const m = made(x, y) * (1 - t); if (m < .02) return v; const shore = y > 4889 ? ss(8, 40, S.d + (noise(x / 20, y / 20) - .5) * 30) : 0, g = Math.max(green(x, y), shore), wild = wildAt(x, y), bare = at(x, y, PAVED) > .5 ? 1 : 1 - g * (1 - .35 * wild * noise(x / 23, y / 23 + 5)); return Math.max(v * (1 - m), BARE.length ? trodden(x, y) : 0, bare * ss(.1, .6, m + (noise(x / 40, y / 40) - .5) * .3)); };
  land.trodden = (x, y) => { const F = mods.neighborhoods?.tread?.(x, y); if (F?.court) return F.wear; const h = map(x, y), a = h.house, b = h.yard, n = a + b > .01 ? patch(x, y) : 0; return Math.max(F ? F.wear : 0, a * (.25 + .5 * ss(.45, .72, n)) + b * .67 * ss(.60, .80, n)); };
  land.trimmed = (x, y) => mods.neighborhoods?.tread?.(x, y).passed || 0;
  const MOWN = (rail?.mown || []).map(q => q.poly), lawned = (x, y) => MOWN.length && dredged(x, y) && MOWN.some(P => inPoly(P, x + (noise(x / 7, y / 7) - .5) * 9, y + (noise(x / 7 + 9, y / 7) - .5) * 9));
  land.pasture = (x, y, cell = 0) => { if (lawned(x, y)) return .93; const p = past0 ? past0(x, y, cell) : 0, h = ragged(x, y, cell), t = h.town, k = h.yard + h.lot > .01 || t < .99 ? yardly(x, y) : 0, hm = (h.lot > .01 || t < .99) && cell < 33 ? home(x, y) * Math.min(.93, k + .3) : 0, u = Math.max(p, hm) * (1 - t) + h.street * .85 + h.house * .5 + h.yard * k + h.lot * Math.max(.06, hm); if (t > .99) return u; if (fill(x, y)) return Math.max(u, .45 + .47 * (1 - ss(0, 160, Math.max(Math.abs(x - 2420) - 480, -9500 - y)))); if (out(x, y)) return x > -6400 && x < 15000 && y < 26000 && y > -32800 && cell < 33 ? Math.max(u, .45 * ss(.3, .8, made1(x, y))) : u; const m = made(x, y) * (1 - t); if (m < .02) return at(x, y, PARKS) > .02 ? Math.max(u, green(x, y) * keep(x, y)) : u; const shore = y > 4889 ? ss(8, 40, S.d) : 0; return Math.max(u, m * Math.max(green(x, y), shore) * keep(x, y)); };
  // the bare ground lies under the streets, which run on their own smoothed level; near the eye ground.js knows every walk and kerb and does it finer
  const ownPasture = land.pasture;
  const carve0 = land.carve;
  land.carve = (x, y, cell = 0) => { const h = map(x, y), c = carve0 ? carve0(x, y, cell) : 0; if (h.near + h.town < .01 || !level || fill(x, y)) return c;      /* no street of the old map lies on the fresh land in the south */ const D = land.raw.height(x, y) - level(x, y), s = cell > 8 ? Math.max(h.near, h.street) : h.street, t = Math.min(1, Math.max(h.town, s)); return c * (1 - t) + (s > .02 || h.house > .02 ? D + .1 + 1.5 * Math.min(1, s * 1.6) + .7 * h.house * (1 - s) : Math.max(0, D + .1)) * t; };
  const streets = createStreetGround({ ch: 1800, level: (x, y) => level(x, y), lawns: (x, y) => at(x, y, PARKS) > .02 ? green(x, y) * keep(x, y) : 0 }); streets.hook(land); const came = [], groves = new Map(); let forest = null, bridges = null, clear = null; let still = 0, church = null; const treeless = (x, y) => !!land.nearCanal?.(x, y) || !!bridges?.near(x, y) || !!clear?.(x, y);
  // the neighborhoods set their streets on the natural ground, before anything is lowered under them
  const REP = [...(ON.buildings && await get(mapFile('city/buildings/replaced.json')) || []), ...(SB ? (await get(mapFile('city/south-branch/leave-out.json'))).leave_out.map(q => ({ outline: q.poly, ground: 5, from: 0 })) : [])];
  // gravel and cinders of the yards, and nothing growing on them: the land draws them
  const farm = await farmland.load(); clear = farm?.ends?.clear;
  try { const G = [rail, SB].filter(Boolean).map(g => ({ gravel: (g.gravel || []).map(({ from, to, ...q }) => q) })); if (farm) G.push(farm); if (G.length) { const L = (await import('./early-town.js')).earlyTownLists.createLists(G, { year: 1928 }); L.join(land); land.farmland = L; L.gardens = farmland.gardens(farm); } } catch (e) { console.warn('gravel and fields:', e); }
  for (const name in PARTS) { const m = mods[name] = await (await PARTS[name]()).mount({ replaced: name === 'downtown' ? REP : undefined, THREE, renderer, scene, land, sky, quality, phone, year, ground: streets, soil: textureFile('ground/packed.webp'), rail: !strips.length, climbs, lift: land.lift, lifts: land.lifts, falls: land.falls, slabs: land.shaped, collisions }); list.push(m); if (phone) m.setAmount?.(.55); if (m.level) { level = m.level; m.onStreets(q => { streets.streets(q); came.push([q.i * 1800 + 900, q.j * 1800 + 900]); }); m.onYards?.(() => came.push(null)); m.onTrees(l => { streets.plant(l); }); m.onPlant?.((id, l) => { if (l) l = l.filter(t => !treeless(t.at[0], t.at[1])); if (l) groves.set(id, l); else groves.delete(id); forest?.plant(id, l); }); m.onDrop((i, j) => streets.drop(i, j)); await streets.ready();      /* what feet and wheels did to the ground along the streets: worked out by helpers, before the ground asks for it */ } }
  // beside the park's own dirt roads the grass is short only where wheels and feet stray, a few ragged feet, not a green band along the road
  { const all = land.pasture, own = (x, y, c) => lawned(x, y) ? .93 : ownPasture(x, y, c); land.pasture = (x, y, c = 0) => { if (!mods.neighborhoods || !dredged(x, y)) return all(x, y, c); const d = mods.neighborhoods.verges.edge(x, y), q = own(x, y, c); return d > 16 ? q : Math.max(q, .85 * (1 - ss(1, 8, d + (noise(x / 8, y / 8) - .5) * 11))); }; }
  if (!/noriver/.test(location.search)) try { const m = await (await import('./riverfront.js')).mount({ THREE, renderer, scene, land, sky, quality, phone, year, collisions, lower: mods.downtown?.lower }); list.push(m); mods.riverfront = m; REP.push(...m.replaces); mods.downtown?.replace?.(REP); const d = mods.downtown, t0 = d?.top; if (t0) d.top = (x, y, z) => { const h = t0(x, y, z); return m.owns(x, y, h) || land.city.hollow?.(x, y) ? -1e9 : h; }; /* the riverfront's own floors count there */ } catch (e) { console.warn('riverfront:', e); }
  if (mods.neighborhoods && ON.canalBridges !== false) try { bridges = await (await import('./canal-bridges.js')).mountCanalBridges({ THREE, scene, land, sky, level: mods.neighborhoods.level, paving: mods.neighborhoods.paving, streetAt: mods.neighborhoods.street, year, quality }); list.push(bridges); mods.canalBridges = bridges; } catch (e) { console.warn('canal bridges:', e); }
  if (mods.neighborhoods) try { list.push(mods.far = await (await import('./far-city.js')).mountFarCity({ more: land.firstRoads?.sheet, THREE, renderer, scene, sky, neighborhoods: mods.neighborhoods, quality, phone, year, treeless })); land.inTown = mods.far.houses.inTown; } catch (e) { console.warn('the city from afar:', e); }
  try { const c = await (await import('./landmarks.js')).lasalleChurch.mount({ THREE, renderer, scene, land, quality, phone }); scene.add(c.group); list.push(c); church = c; } catch (e) { console.warn('church:', e); }
  try { const m = (await import('./landmarks.js')).waterTowerJoined, t = await m.mount({ THREE, renderer, scene, land, sky, quality, phone, year: 1928 }), c = church; list.push(t); church = { solid: (x, y) => !!c?.solid(x, y) || t.solid(x, y) }; REP.push(...m.lots); mods.downtown?.replace?.(REP); } catch (e) { console.warn('water tower:', e); }
  try { const m = await (await import('./landmarks.js')).churches.mount({ THREE, renderer, scene, land, sky, quality, phone, year: 1928 }), c = church; scene.add(m.group); list.push(m); church = { solid: (x, y, z) => !!c?.solid(x, y) || m.solid(x, y, z) }; if (m.lots.length) mods.downtown?.replace?.([...REP, ...m.lots]); } catch (e) { console.warn('churches:', e); }
  let train = null; if (strips.length) try { train = await (await import('./city-railroads.js')).railroad.mount({ THREE, land, sky, quality, phone }); scene.add(train.group); list.push(train); } catch (e) { console.warn('railroad:', e); }
  /** paved ground of the city that no part has a floor of its own for */ const bed = (x, y) => at(x, y, PAVED) > .5 && !land.city.hollow?.(x, y) ? land.raw.height(x, y) : -1e9;
  const top = (x, y, z) => { let t = -1e9; for (const m of list) t = Math.max(t, m.top?.(x, y, z) ?? -1e9); return t < -1e8 ? bed(x, y) : t; };
  /** how rough that floor is for a tyre: .0012 asphalt and concrete, .0035 stone blocks, .01 dirt */
  const grain = (x, y, z) => { let t = -1e9, f = null; for (const m of list) { const h = m.top?.(x, y, z) ?? -1e9; if (h > t) { t = h; f = m; } } return f ? f.grain?.(x, y, z) ?? .0012 : .01; };
  /** the slider: houses and streets change at once, the ground under them when it moves a step (then settled() asks for it to be made again) */
  /** in a street far from them the yards by the lake are behind houses */
  const hideYards = (m, p) => { const x = p.x, y = -p.z, off = Math.hypot(Math.max(0, 300 - x, x - 2600), Math.max(0, -5200 - y, y - 900)), hide = off > 4500 && !!land.inTown?.(x, y) && p.y - land.height(x, y) < 60; if (hide === yardsHidden) return; yardsHidden = hide; if (hide) m.group.visible = false; else m.setYear(yearNow); }; let yardsHidden = false, yearNow = 1928;
  const setYear = y => { yearNow = y; yardsHidden = null; for (const m of list) m.setYear?.(y); if (map.setYear(y)) came.push(null); };
  if (ON.buildings) try { const c = await (await import('./famous-buildings.js')).buildings.mount({ THREE, renderer, scene, land, sky, quality, phone }); list.push(c); mods.buildings = c; } catch (e) { console.warn('buildings:', e); }
  // every ordinary house of downtown, drawn by code: js/downtown-buildings.js
  if (ON.houses !== false) try { const c = await (await import('./downtown-buildings.js')).mount({ THREE, renderer, scene, sky, quality, phone, year, climbs, collisions }); list.push(c); mods.houses = c; } catch (e) { console.warn('downtown houses:', e); }
  if (ON.buildingSites !== false) try { const c = await (await import('./building-sites.js')).mount({ THREE, renderer, scene, land, sky, quality, phone, year, top }); list.push(c); mods.buildingSites = c; } catch (e) { console.warn('building sites:', e); }
  const lines = []; if (train) lines.push(train); for (const [on, name, load] of [[ON.southBranch, 'south-branch', () => import('./city-railroads.js').then(n => n.southBranch)], [ON.lakeElevated, 'lake-elevated', () => import('./city-railroads.js').then(n => n.lakeElevated)]]) if (on) try { const c = await (await load()).mount({ THREE, scene, land, sky, quality, phone, year: 1928 }); if (!c.group.parent) scene.add(c.group); list.push(c); lines.push(c); mods[name] = c; } catch (e) { console.warn(name + ':', e); }
  let traffic = null; if (ON.traffic) try { traffic = await (await import('./traffic.js')).traffic.mount({ THREE, renderer, scene, land, sky, quality, phone, top }); if (!traffic.group.parent) scene.add(traffic.group); list.push(traffic); } catch (e) { console.warn('traffic:', e); }
  // farmsteads, and what stands where the streets end: barricades, yards, gates (js/road-ends.js)
  if ((farm?.farms.length || farm?.ends) && ON.farms !== false) try { const E = farm.ends, ends = E && { D: E, collisions, things: roadEnds.things, signs: roadEnds.createSigns({ THREE, scene, H: (x, y) => land.height(x, y) }) }, m = await (await import('./early-town.js')).earlyTown.mount({ THREE, renderer, scene, land, sky, quality, phone, year: 1928, only: farm.farms, ends }); list.push(m); mods.farms = m; } catch (e) { console.warn('farms:', e); }
  if (farm?.ends && mods.neighborhoods) list.push(mods.roadEnds = roadEnds.tongues({ THREE, scene, D: farm.ends, level: mods.neighborhoods.level, quality }));
  if (ON.trainYards !== false) try { const c = await (await import('./train-yards.js')).mount({ THREE, renderer, scene, land, sky, quality, phone, year: 1928, collisions }); list.push(c); mods.trainYards = c; } catch (e) { console.warn('train yards:', e); }
  if (traffic?.park) for (const p of mods.riverfront?.parked || []) traffic.park(...p);      // the cars that stand in lower Michigan Avenue
  if (mods.riverfront?.service && ON.wagons) try { const m = await (await import('./service-wagons.js')).mountServiceWagons({ THREE, scene, land, top, service: mods.riverfront.service, traffic, quality, phone }); list.push(m); mods.wagons = m; } catch (e) { console.warn('horses and wagons:', e); }      // horses below, never on Michigan Avenue
  if (ON.markets) try { const c = await (await import('./market-streets.js')).mount({ scene, land, quality, phone, year: 1928, top, traffic }); list.push(c); mods.markets = c; } catch (e) { console.warn('markets:', e); }
  // what stands hidden behind other houses is not drawn: js/in-sight.js. ?see=0 draws everything as before
  if (mods.houses?.walls && year === 1928 && new URLSearchParams(location.search).get('see') !== '0') try { const { createSight } = await import('./in-sight.js'), things = mods.houses.things(); things.push(...(mods.downtown?.boxes?.(things.length) || [])); const others = []; for (const m of [mods.riverfront, mods.buildingSites, mods.southBranch, mods.lakeElevated, mods.trainYards, mods.canalBridges, mods.farms, church, mods.buildings, train]) m?.group?.traverse?.(o => { if (!o.isMesh || o.isInstancedMesh || o.geometry.isInstancedBufferGeometry || o.frustumCulled === false || !o.geometry.attributes.position?.array || o.userData.moves) return; o.updateWorldMatrix(true, false); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (b.isEmpty() || !(b.max.x - b.min.x < 1500 && b.max.z - b.min.z < 1500)) return; others.push([o, things.length]); things.push([b.min.x, -b.max.z, b.max.x, -b.min.z, b.max.y + 6]); }); const S = land.sight = createSight({ walls: mods.houses.walls(), things, quick: phone }); mods.houses.look(S); mods.downtown?.look?.(S); let seen = -1; list.push({ stats: { triangles: 0, calls: 0 }, update() { if (S.version === seen) return; seen = S.version; for (const [o, i] of others) o.layers.mask = S.sees(i) ? 1 : 0; } }); } catch (e) { console.warn('in sight:', e); }
  const ask = (f, ...a) => { for (const m of [...lines, mods.trainYards, mods.buildings, mods.buildingSites]) { const r = m?.[f]?.(...a); if (r) return r; } return null; };
  const stands = (x, y, z = land.height(x, y) + 5.5, r = 1.2) => !!church?.solid(x, y, z) || !!mods.buildings?.solid(x, y, z) || !!mods.trainYards?.solid(x, y, z, r) || !!mods.buildingSites?.solid(x, y, z - 5.5) || lines.some(l => l.solid?.(x, y, z, r)) || !!mods.markets?.solid(x, y, z, r); if (traffic) traffic.stands = stands;
  return { mods: list, traffic, setYear, grain, bed, /** behind the curb at the nearest corner downtown: [x, y] or null */ corner: (...a) => mods.riverfront?.corner?.(...a) ?? null, /** floor of the rooms one can walk into, for feet at z */ floor: (x, y, z) => mods.buildings?.floor?.(x, y, z) ?? -1e9, /** see main.js */ get unmirrored() { return [...(mods.far?.meshes || []), mods.neighborhoods?.laundry?.group].filter(Boolean); }, /** the houses outside downtown, for maps */ outlines: (...a) => mods.neighborhoods?.outlines?.(...a), /** the land's trees are up: they grow the street and yard trees the modules list */ grow(F) { forest = F?.plant ? F : null; if (forest) { forest.inTown = land.inTown; if (mods.far) mods.far.forest = forest; } if (forest) for (const [id, l] of groves) F.plant(id, l); }, use: (x, y, z) => ask('use', x, y, z), ride: (dt, keys) => ask('ride', dt, keys), trees, man, top, covers: (x, y) => { if (x > 1600 && x < 4800 && y > -12149 && y < -6300) return true;      /* the fresh fill of the 1920s: no wild tree stands on it */ if (cut(x, y).d > -14 || yards(x, y).k > .05) return true; if (x > 380 && x < 660 && y > -2960 && y < -2624) return true;      /* the museum garden has low beds only */ const h = map(x, y); if (h.near > .01 || h.town > .12) return true; if (out(x, y)) return made1(x, y) > .3 && noise(x / 210, y / 210) < .8 + .15 * noise(x / 40, y / 40);      /* lake filled a few years before 1928: grass and a few young groves */ const k = at(x, y, PARKS); return near(x, y) > .05 || k < .5 && man(x, y) > .12 || k >= .5 && noise(x / 130, y / 130) < .38; }, update(dt, camera) { const night = Math.max(0, Math.min(1, (.06 - sky.uniforms.sunDir.value.y) / .1)) * Math.min(1, 3.4 / (sky.env?.exposure || 1)); mods.downtown?.lampsBelow?.(sky.env?.exposure); for (const m of list) if (m === mods.trainYards) { m.update(dt, camera, night); hideYards(m, camera.position); } else m.update(dt, camera); const x = camera.position.x, y = -camera.position.z; streets.update(x, y); if (came.length) { still += dt; if (came.length !== came.n) { came.n = came.length; still = 0; } } },
    /** true once after new streets have come in near by: the ground and grass round the eye have to be made again */
    /** see land.arrive */ async arrive(x, y) { for (const m of list) await m.arrive?.(x, y); came.length = 0; came.n = 0; },
    /** have streets arrived near x, y that the ground does not know yet? -> false, or where: [[x, y, feet], ...], null in it = anywhere. now: do not wait until no more come */
    settled(x, y, now = false) { if (!came.length || still < .4 && !now) return false; const hit = came.some(q => !q || Math.abs(q[0] - x) < 1700 && Math.abs(q[1] - y) < 1700) && came.map(q => q && [q[0], q[1], 1100]); came.length = 0; came.n = 0; still = 0; return hit; }, /** the ground is about to be worked out as the land is now */ known() { came.length = 0; came.n = 0; }, solid: (x, y, z = land.height(x, y) + 5.5, r = 1.2) => !!traffic?.solid?.(x, y, z - 5.5) || stands(x, y, z, r), /** the same without cars and wagons: what never gives way */ stands, /** what a car can bring down, see js/cab.js */ get wrecks() { return mods.trainYards?.wrecks || []; }, get stats() { return list.map(m => m.stats); } };
}

const city = {
__proto__: null,
mountCity
};

/* ============ Street paving ================================================================================================= */
// The ground of the 1928 streets: roadways, car tracks, kerbs, sidewalks, grass strips. One material for the whole city.
// Every tone and joint follows a photograph; the list is in SIDEWALKS.md.
// Each corner of the mesh carries st = (code, across, along) in feet. Codes and what "across" means are in CODES.
const CODES = {
  0: 'side street, rolled stone and tar', 1: 'main street asphalt', 3: 'park drive', 10: 'brick', 11: 'granite blocks', 12: 'smooth asphalt', 13: 'dirt road', 14: 'worn cedar blocks', 15: 'macadam',   // across: from the middle of the street
  7: 'granite blocks between car tracks', 8: 'steel rail',                                                                                                        // 8: -2 and 2 at the two edges of a 1 ft ribbon
  4: 'concrete kerb', 40: 'old stone kerb', 41: 'wooden kerb',
  2: 'cement walk by houses', 21: 'old flagstone walk', 22: 'cinder or bare earth walk', 23: 'board walk', 24: 'park path',                                       // -3 and 3 at the two edges, whatever the width
  20: 'cement walk by shops',                                                                                                                                      // from the kerb
  5: 'grass strip', 6: 'lawn', 30: 'bare earth under old trees', 31: 'weeds'
};

/** vec3 surface(code, across, along, world feet, feet per pixel): colour in linear light */
const PAVING = /* glsl */`
uniform sampler2D pvTile, pvMap, pvSoil; uniform vec4 pvAt;
float pvH(vec2 p){ p = fract(mod(p, 509.) * vec2(.12334, .34545)); p += dot(p, p.yx + 34.345); return fract((p.x + p.y) * p.x * 7.13); }
// smooth noise out of a small picture of random dots: one look-up instead of four sums, and no stripes far from the origin
float pvN(vec2 p){ p = mod(p, 256.); vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return textureLod(pvTile, (i + f + .5) / 256., 0.).r; }
// a dark line of half width w around distance d = 0, never thinner than the picture can show
float pvL(float d, float w, float px){ float e = max(w, px * .6); return (1. - smoothstep(e * .5, e * 1.2, d)) * min(1., w / e); }
vec3 surface(int k, float c, float s, vec2 P, float px, vec4 m){   // m: wear of open ground, washed soil, feet, roots (ground.js)
  float near = smoothstep(.9, .12, px), mid = smoothstep(7., 1., px);
  float n1 = pvN(P * .021), n2 = pvN(P * .13 + 7.), n3 = mix(.5, pvN(P * 1.7), mid), grit = mix(.5, pvN(P * 9.) * .5 + pvN(P * 23.) * .5, near), wash = n1 * .55 + n2 * .45;
  vec3 col;
  if (k == 2 || k == 20 || k == 21 || k == 24) {
    bool shop = k == 20, old = k == 21; float edge = shop ? c : 3. - abs(c);
    // slabs: by houses one row, about five feet long; by shops a grid, six feet; flagstones of uneven length. The edge is a straight cut: that is how the photographs show it
    float L = old ? 4.2 : shop ? 6. : 5.; vec2 g = vec2(s / L, shop ? c / 5. : 0.); if (old) g.x += .35 * sin(floor(g.x) * 2.4);
    vec2 id = floor(g) + floor(P / 400.) * 17., f = abs(fract(g) - .5);
    col = shop ? vec3(.222, .212, .191) : vec3(.268, .254, .225); if (old) col = mix(vec3(.112, .118, .123), vec3(.150, .154, .153), pvH(id + 9.5)); if (k == 24) col = vec3(.250, .228, .186);
    if (k != 24) {
      // a gang poured one lot's walk in a day: the tone changes from lot to lot, hardly from slab to slab
      float lot = pvH(vec2(floor(s / (L * 8.)), floor(P.x / 700.) + 3.)); col *= .93 + .14 * lot + .03 * (pvH(id + .5) - .5);
      float joint = pvL((.5 - f.x) * L, .04, px); if (shop) joint = max(joint, pvL((.5 - f.y) * 5., .04, px)); col *= 1. - (old ? .5 : .40) * joint * smoothstep(2.5, .4, px);
      // slabs crack where the roots of a street tree lift them, square to the walk or off towards a corner
      if (m.a > .22 && pvH(id + 4.5) < m.a * 1.3) { float t = pvH(id + 2.5) - .5, w = abs(fract(g.x) - .5 + t * .4 + c * t * (shop ? .03 : .10) + (pvN(P * 1.3) - .5) * .09 + (pvN(P * 5.) - .5) * .025); col *= 1. - .55 * near * pvL(w * L, .03, px); }
    }
    col *= mix(1., .90 + .20 * grit, near);                                                             // the sandy face of floated cement
    // feet keep the middle clean; towards the edges soot and algae stay
    float mid_ = shop ? smoothstep(0., 3., c) : smoothstep(0., 1.7, edge); col *= mix(vec3(.80, .81, .79), vec3(1.02, 1.01, .99), mix(mid_, 1., m.b * .5));
    // rain washes soil over the edge wherever the ground beside it is bare, most where it is lowest, and it dries in tongues
    float silt = m.g * (1. - smoothstep(.1, 2.6, (shop ? 3. : edge) + (n3 - .5) * 1.6)); col = mix(col, vec3(.130, .112, .082) * (.8 + .4 * grit), min(.85, silt * 1.5));
    if (!shop) col = mix(col, vec3(.075, .070, .048), (1. - smoothstep(0., .13 + px, edge)) * .6 * smoothstep(3., .5, px));   // the thin line of earth where turf meets cement
    else col *= 1. - .30 * near * m.b * smoothstep(.83, .97, pvN(P * 3.1 + 9.));                        // trodden gum and tar, only where many people walk (6620 Sheridan Road)
  } else if (k == 41) {       // a plank on edge, rotted soft at the top and stained by the street
    float b = floor(s / 12.), g = pvN(vec2(s * .5, c * 7. + b * 3.)); col = mix(vec3(.062, .052, .040), vec3(.150, .136, .114), g * .6 + .4 * pvH(vec2(b, 5.))) * (.8 + .4 * grit) * (1. - .6 * mid * pvL(6. - abs(fract(s / 12.) - .5) * 12., .06, px)); col *= 1. - .5 * mid * smoothstep(.60, .78, pvN(P * .8 + 2.));
  } else if (k == 4 || k == 40) {
    col = k == 4 ? mix(vec3(.250, .240, .214), vec3(.345, .330, .295), wash) : mix(vec3(.130, .126, .115), vec3(.200, .192, .172), wash);
    float j = abs(fract(s / 6.) - .5) * 6.; col *= (1. - .45 * mid * pvL(3. - j, .05, px)) * (.80 + .4 * grit); col *= 1. - .35 * mid * smoothstep(.62, .78, pvN(P * 1.3 + 5.));
  } else if (k == 5 || k == 6 || k == 30 || k == 31) {
    // the ground under the grass that the ground cover grows here. How bare it is comes from the map of wear, not from chance; only the ragged rim of a bare spot is noise
    float w = m.r + (n3 - .5) * .22 * smoothstep(.03, .25, m.r) + (grit - .5) * .16 * smoothstep(.1, .3, m.r), bare = smoothstep(.26, .60, w);
    vec3 so = texture2D(pvSoil, P / 5.5).rgb * .5 + texture2D(pvSoil, vec2(.8 * P.x - .6 * P.y, .6 * P.x + .8 * P.y) / 7.3 + .37).rgb * .5; so *= mix(vec3(.72, .70, .66), vec3(1.12, 1.08, 1.02), smoothstep(.35, .85, m.r)) * (.86 + .28 * n2);
    vec3 turf = (k == 31 ? vec3(.100, .112, .044) : vec3(.063, .091, .028)) * (.84 + .32 * n2) * mix(1., .55 + .75 * (pvN(P * vec2(9., 7.)) * .6 + pvN(P * 19.) * .4), near);
    turf = mix(turf, vec3(.125, .118, .058), smoothstep(.06, .30, w) * .7);                             // trodden grass turns to straw before it goes
    col = mix(turf, so, bare); float A = smoothstep(.10, .5, m.a); col = mix(col, vec3(.052, .044, .033) * (.7 + .6 * grit), A * bare * .45 * (1. - smoothstep(.55, .95, m.a) * .3));   // damp mould and old leaves at the foot of a tree
  } else if (k == 22 || k == 13) {
    col = mix(vec3(.105, .092, .072), vec3(.185, .160, .122), wash) * (.75 + .5 * grit) * (.88 + .24 * n3); if (k == 13) { float w = min(abs(abs(c) - 2.4), abs(abs(c) - 7.)); col *= .82 + .18 * smoothstep(.2, 1.3, w + (n3 - .5)); }
  } else if (k == 23) {
    float b = s / .62, f = abs(fract(b) - .5); col = mix(vec3(.105, .098, .086), vec3(.215, .200, .172), pvH(vec2(floor(b), 3.))) * (.8 + .4 * pvN(vec2(s * 4., c * 1.2))) * (1. - .6 * near * smoothstep(.40, .47, f));
  } else if (k == 7 || k == 11) {
    vec2 b = vec2(s / .45, c / .95); b.y += .5 * mod(floor(b.x), 2.); vec2 f = abs(fract(b) - .5);
    col = mix(vec3(.118, .112, .102), vec3(.205, .196, .178), mix(.5, pvH(floor(b)), near)) * (.80 + .34 * wash) * (1. - .42 * near * smoothstep(.36, .46, max(f.x, f.y)));
  } else if (k == 14) {
    // round cedar blocks stood on end on boards, 4 to 8 inches across, tar and gravel between them. By 1900 most were ten years old: hollows where the boards gave way, blocks gone, dung and dust pressed into the joints
    vec2 q = vec2(s, c / .866) * 1.85; q.x += .5 * mod(floor(q.y), 2.); vec2 id = floor(q); float h = pvH(id + 2.5), h2 = pvH(id + 31.); vec2 o = (fract(q) - .5) * vec2(1., .866) - (vec2(h, h2) - .5) * .07; float R = .395 + .075 * h2, d = length(o) + .03 * (pvN(o * 7. + id * 5.) - .5);
    float sag = pvN(P * .085 + 11.) * .62 + pvN(P * .31 + 5.) * .38 + .10 * (1. - smoothstep(0., 3., abs(abs(c) - 6.5))), hollow = smoothstep(.50, .74, sag), lost = step(.985 - .60 * smoothstep(.60, .82, sag), pvH(id + 77.));      // wheels sink the street in patches along the two lines they keep to; there most blocks are gone
    vec3 wood = mix(vec3(.110, .090, .066), vec3(.196, .172, .136), h) * (.84 + .32 * pvN(o * 26. + id * 3.)), fill = mix(vec3(.044, .037, .029), vec3(.122, .101, .073), n3) * (.8 + .4 * grit);
    float face = (1. - smoothstep(R - .05, R + .015 + px, d)) * (1. - lost); wood *= 1. - .45 * smoothstep(R * .35, R, d);      // worn round at the rim
    col = mix(mix(vec3(.120, .104, .080), vec3(.176, .156, .124), wash) * .92, mix(fill, wood, face), near); col *= 1. - .34 * hollow; col = mix(col, vec3(.112, .088, .056) * (.75 + .5 * n3), .42 * smoothstep(.42, .75, n2 * .6 + n3 * .4));
    col = mix(col, vec3(.142, .124, .096) * (.8 + .4 * n3), min(.8, m.g * .95));
  } else if (k == 15) {
    // rolled broken limestone bound with its own dust: pale, smooth and a little darker where the wheels keep, loose stones between, washed brown towards the gutter
    float a = abs(c + (pvN(vec2(s * .011, 7.)) - .5) * 2.4), line = 1. - smoothstep(.5, 2.2, min(a, abs(a - 6.2)) + (n3 - .5) * .9), st_ = mix(.5, pvN(P * 6.) * .5 + pvN(P * 14.) * .5, near);
    col = mix(vec3(.196, .182, .150), vec3(.292, .276, .236), wash * .6 + .4 * pvN(vec2(s * .02, c * .3))) * (.86 + .28 * n3); col *= mix(1. + .55 * (st_ - .5), 1. + .16 * (st_ - .5), line); col *= 1. - .13 * line;
    float hole = smoothstep(.70, .80, pvN(P * .19 + 21.) * .7 + n3 * .3); col *= 1. - .35 * hole; col = mix(col, vec3(.150, .128, .096) * (.8 + .4 * n3), min(.85, m.g * 1.1));
  } else if (k == 8) {
    float a = abs(c) * .25, e = px * .8 + .02; col = mix(vec3(.150, .142, .128), vec3(.36, .355, .345), (1. - smoothstep(.10, .10 + e, a)) * min(1., .24 / e)); col *= 1. - .5 * near * pvL(abs(fract(s / 60.) - .5) * 60., .06, px);
  } else if (k == 10) {
    vec2 b = vec2(s / .36, c / .75); b.y += .5 * mod(floor(b.x), 2.); vec2 f = abs(fract(b) - .5); vec3 bc = mix(vec3(.160, .100, .074), mix(vec3(.150, .078, .056), vec3(.215, .125, .090), pvH(floor(b))), near);
    col = mix(bc * (.75 + .4 * wash), mix(vec3(.120, .108, .090), vec3(.170, .154, .128), wash), .30 + .3 * n1) * (1. - .30 * near * smoothstep(.40, .47, max(f.x, f.y)));
  } else {
    wash = .30 + .25 * n1 + .45 * pvN(vec2(s * .013, c * .22 + 5.));                                    // wheels smear a street lengthwise; nothing on it lies in clouds
    // pale, dusty roadways: in every photograph from the air they are lighter than the grass and a little darker than the walks
    col = k == 1 ? mix(vec3(.098, .094, .086), vec3(.150, .144, .130), wash) : k == 3 ? mix(vec3(.150, .140, .118), vec3(.215, .200, .168), wash) : k == 12 ? mix(vec3(.130, .125, .114), vec3(.186, .178, .160), wash) : mix(vec3(.122, .112, .094), vec3(.190, .175, .148), wash);
    col *= (.88 + .24 * n3) * (.86 + .28 * grit); float a = abs(c), lane = k == 1 ? 13. : 6.5;
    col *= 1. - (k == 3 ? .07 : .15) * (1. - smoothstep(0., 3.2, abs(a - lane) + (n2 - .5) * 2.));                                  // oil and polish where the wheels run
    if (k != 3) { float cr = abs(pvN(P * .16 + 3.) - .5) + .35 * abs(pvN(P * .9) - .5); col *= 1. - .30 * near * (1. - smoothstep(0., .022, cr)) * step(.5, n1); }
    else { float rut = abs(a - 4.6 + (pvN(vec2(s * .02, 2.)) - .5) * 3.); col *= 1. - .16 * mid * (1. - smoothstep(.1, .5, rut)); col = mix(col, vec3(.120, .104, .078) * (.7 + .6 * n3), smoothstep(.25, .85, m.g) * .5); }   // two wheel lines wander along the gravel
    col = mix(col, vec3(.142, .124, .096) * (.8 + .4 * n3), min(.8, m.g * .95));                         // rain leaves dust and droppings along the gutter
  }
  return col;
}`;

// rolled gravel of a park drive: the same loose stone as beside it (verges.js), smeared along by wheels towards the middle, and gone under the turf where nobody drives. Negative = nothing here
const DRIVE = /* glsl */`
uniform vec3 pvDry, pvMud;
vec3 drive(float c, float s, vec2 P, float px){ vec4 V = vgLook(P); float fine = vgFine(P, px); if (V.a > .02 && V.a * 1.5 > fine + .34) return vec3(-1.);
  float deep = max(V.b * step(V.a, .02), 1. - vgBt.w), t = c + (pvN(vec2(s * .017, 3.)) - .5) * 5., lane = pvN(vec2(t * .42 + 40., s * .006)) * .65 + pvN(vec2(t * .9, s * .013 + 9.)) * .35;
  // from far off: pale dry dirt, dark in the wheel ruts and where mud stands. The same two colours as the ruts near the eye (rutted.js)
  float mud = clamp(deep * (1.5 * smoothstep(.50, .72, lane) + .8 * smoothstep(.55, .8, pvN(P * .09 + 7.))) + .35 * (pvN(P * .4) - .4), 0., 1.); return mix(pvDry, pvMud, max(mud, .5 * V.a)) * (.85 + .3 * vgFine(P, px)); }`;

/** the two colours of a drive seen from afar, matched to the ground cover's road soil */
const DRIVES = { pvDry: { value: [.118, .092, .064] }, pvMud: { value: [.046, .035, .024] } };
let tile;
function dots(THREE) {
  if (tile) return tile; const n = 256, d = new Uint8Array(n * n); let r = 1928; for (let i = 0; i < d.length; i++) { r = Math.imul(r ^ r >>> 15, 1 | r); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; d[i] = (r ^ r >>> 14) >>> 24; r = i * 2654435761 + 1928 | 0; }
  tile = new THREE.DataTexture(d, n, n, THREE.RedFormat); tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.magFilter = tile.minFilter = THREE.LinearFilter; tile.needsUpdate = true; return tile;
}

/** photograph of trodden Chicago earth, the ground cover's own (surface/tex/packed.webp); plain brown until it is there */
function earth(THREE, url) { const t = new THREE.DataTexture(new Uint8Array([118, 104, 86, 255]), 1, 1), U = { value: t }; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  if (url) new THREE.TextureLoader().load(url, o => { o.colorSpace = THREE.SRGBColorSpace; o.wrapS = o.wrapT = THREE.RepeatWrapping; o.anisotropy = 4; U.value = o; t.dispose(); }); return U; }

/** the material: ground = createStreetGround() of ground.js, soil = address of packed.webp. Any ground mesh with an attribute st draws right with it */
function pavingMaterial({ THREE, side = THREE.FrontSide, ground = null, soil = null, verges = null, ruts = null }) {      // ruts [a, b]: a drive is drawn only from there on; nearer the ground itself is the road (rutted.js)
       // verges: createVerges() for the drives without a kerb (code 3)
  const m = new THREE.MeshLambertMaterial({ side, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 });
  m.onBeforeCompile = s => {
    s.uniforms.pvTile = { value: dots(THREE) }; const U = ground?.texture(THREE); s.uniforms.pvMap = U?.pvMap || { value: dots(THREE) }; s.uniforms.pvAt = U?.pvAt || { value: new THREE.Vector4() }; s.uniforms.pvSoil = earth(THREE, soil); if (verges) Object.assign(s.uniforms, verges.uniformsFor(THREE), DRIVES);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 st; varying vec2 vSt; flat varying float vKind; varying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSt = st.yz; vKind = st.x; vP = vec2(position.x, -position.z);' + (ruts ? ' if (abs(st.x - 3.) < .1) transformed.y += min(1.5, .0025 * distance(transformed, cameraPosition));' : ''));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vSt; flat varying float vKind; varying vec2 vP;\n${PAVING}\n${verges ? VERGE_GLSL + VERGE_NOISE + DRIVE : ''}`)
      .replace('#include <map_fragment>', 'vec2 pvF = fwidth(vP), pvQ = (vP - pvAt.xy) * pvAt.z; vec2 pvB = min(pvQ, 1. - pvQ); int pvK = int(vKind + .5); vec4 pvM = mix(vec4(pvK == 30 ? .6 : pvK == 31 ? .12 : .08, .08, .3, 0.), texture2D(pvMap, pvQ), pvAt.w * smoothstep(0., .06, min(pvB.x, pvB.y))); diffuseColor.rgb = surface(int(vKind + .5), vSt.x, vSt.y, vP, max(pvF.x, pvF.y), pvM);' + (verges ? (ruts ? ' if (pvK == 5 || pvK == 30 || pvK == 31) ' + `if (length(vViewPosition) < mix(${ruts[0].toFixed(1)}, ${ruts[1].toFixed(1)}, fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))))) discard; ` : '') + ' if (pvK == 3) { ' + (ruts ? `if (length(vViewPosition) < mix(${ruts[0].toFixed(1)}, ${ruts[1].toFixed(1)}, fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))))) discard; ` : '') + 'diffuseColor.rgb = drive(vSt.x, vSt.y, vP, pvF.x + pvF.y); if (diffuseColor.r < 0.) discard; }' : ''));
  };
  m.customProgramCacheKey = () => 'chicago paving 9' + !!verges + ruts; return m;
}

/* ============ Streetcar rails =============================================================================================== */
// Low fences round the grass strips: gas pipe rails as on LaSalle Avenue in 1913, short posts with a wire as on Dearborn and Wellington.
// mountRails({ THREE, group, level, list, reach }): list from rails.json, [[kind, x, y, x, y, ...]]. Only the fences near the walker exist.
function mountRails({ THREE, group, level, list, reach = 330 }) {
  const Q = new Map(), S = 300; for (const r of list) { const k = Math.floor(r[1] / S) + '_' + Math.floor(r[2] / S); (Q.get(k) || Q.set(k, { r: [], m: null, x: Math.floor(r[1] / S) * S + S / 2, y: Math.floor(r[2] / S) * S + S / 2 }).get(k)).r.push(r); }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  // a thin square bar between two points; z is height above the walk
  function bar(P, a, b, w, c) { const d = new THREE.Vector3().subVectors(b, a).normalize(), u = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = new THREE.Vector3().crossVectors(d, u).normalize().multiplyScalar(w), t = new THREE.Vector3().crossVectors(s, d).normalize().multiplyScalar(w), n = P.p.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (const e of [a, b]) { P.p.push(e.x + s.x * i + t.x * j, e.y + s.y * i + t.y * j, e.z + s.z * i + t.z * j); const q = new THREE.Vector3().addScaledVector(s, i).addScaledVector(t, j).normalize(); P.n.push(q.x, q.y, q.z); P.c.push(...c); }
    for (let k = 0; k < 4; k++) { const x = n + k * 2, y = n + (k + 1) % 4 * 2; P.i.push(x, y, x + 1, x + 1, y, y + 1); } }
  function build(q) { const P = { p: [], n: [], c: [], i: [] }, V = (x, y, h) => new THREE.Vector3(x, level(x, y) + .5 + h, -y);
    for (const r of q.r) { const pipe = r[0] === 1, h = pipe ? 1.75 : 1.9, iron = [.035, .036, .036], wood = [.11, .098, .08]; let last = null;
      for (let i = 1; i < r.length; i += 2) { const top = V(r[i], r[i + 1], h); bar(P, V(r[i], r[i + 1], -.2), V(r[i], r[i + 1], pipe ? h : h + .12), pipe ? .055 : .17, pipe ? iron : wood); if (last) bar(P, last, top, pipe ? .055 : .012, iron); last = top; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(P.c, 3)); g.setIndex(P.i); const m = new THREE.Mesh(g, mat); m.castShadow = true; group.add(m); return m; }
  const api = { triangles: 0, update(x, y, h = 0) { api.triangles = 0; for (const q of Q.values()) { const d = Math.max(Math.hypot(q.x - x, q.y - y) - S * .7, h); if (d < reach) { q.m ||= build(q); q.m.visible = true; api.triangles += q.m.geometry.index.count / 3; } else if (q.m) { if (d < reach * 1.5) q.m.visible = false; else { group.remove(q.m); q.m.geometry.dispose(); q.m = null; } } } }, dispose() { for (const q of Q.values()) if (q.m) { group.remove(q.m); q.m.geometry.dispose(); } mat.dispose(); } };
  return api;
}

export { city, mountRails, pavingMaterial };

// The highways and railroads of 1928 that leave Chicago for the country, on their real courses.
// Sections (search for the name): Beds and grades | Tracks out of town | Mount
// Courses: map-data/roads/outbound-1928.json (tool: work/tools, outroads.py). A concrete road and a gravel road are drawn by the endless country's own road builder and get its edges, so they look the same on both
// sides of the map's edge. Tracks are drawn by js/city-railroads.js, with the rails, ties and cinders of the lakefront. Everything lies on the ground: cuts and banks are only as high as a train or a truck needs.
//   const H = await loadHighways(land)   before the terrain and the plants: sets land.carve and land.wear
//   H.mount(THREE, scene, camera, noise, level); H.update(all); H.top(x, y); H.near(x, y, extra) cleared of trees; H.sheet: the same lines for the picture of the city from afar

import { mapFile } from './files.js';
import { moment } from './moment.js';
import { createVerges, vergeMaterial, vergeMesh } from './roads.js';
import { buildRoadChunk, dispose } from './endless-country.js';
import { countryTracks } from './city-railroads.js';

const ST = 16, TILE = 256, PAD = 84, CH = 1024, BED = .565, DIMS = { slab: { half: 9, sh: 5, ditch: 1.5, crown: .12, rank: 3 }, gravel: { half: 7, sh: 2, ditch: 1.1, crown: .2, rank: 2 }, rail: { half: 6, sh: 3, ditch: 1.2, crown: 0, rank: 4 } };
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, key = (i, j) => i * 4194304 + j;

/* ============ Beds and grades =============================================================================================== */
/** runs: [{ line, kind, pts, s, half (rail: half the distance between two tracks at the start and the end), tracks, meets: [[s, half width]] streets crossed on the level, start, end: true where it ends in town, over: true where it runs over the edge of the land }] */
async function createBeds(land, runs) {
  let mute = 0; const o = land.sample(0, 0, 0), sample = (x, y, c) => { mute++; land.sample(x, y, c, o); mute--; return o; }, strips = [], tiles = new Map();
  const V = createVerges({ level: (x, y) => land.raw.height(x, y) });
  for (const r of runs.slice().sort((a, b) => DIMS[b.kind].rank - DIMS[a.kind].rank)) {
    await moment();
    const rail = r.kind === 'rail', L = r.s[r.s.length - 1], n = Math.max(2, Math.round(L / ST)), F = () => new Float64Array(n + 1), D = rail ? { ...DIMS.rail, half: 6 + (r.tracks > 1 ? Math.max(...r.half) : 0) } : DIMS[r.kind], s = { road: r.line, gid: r.line, hw: {}, kind: r.kind, dim: D, run: r, n, X: F(), Y: F(), Z: F(), S: F(), T: F(), br: [], hits: [] }, H = F(), wet = [], level = [];
    for (let i = 0, k = 0; i <= n; i++) { const v = L * i / n; while (k < r.s.length - 2 && r.s[k + 1] < v) k++; const u = Math.min(1, (v - r.s[k]) / Math.max(1e-6, r.s[k + 1] - r.s[k])); s.X[i] = mix(r.pts[k][0], r.pts[k + 1][0], u); s.Y[i] = mix(r.pts[k][1], r.pts[k + 1][1], u); s.S[i] = v; const q = sample(s.X[i], s.Y[i], 16); wet[i] = q.d < 0; level[i] = q.level; H[i] = wet[i] ? q.level + 2 : q.h; }
    // T: 1 in the country, where the ground is shaped for the line; 0 among streets, where the line takes the ground as it is
    { let far = 1e9, m = r.meets, k = 0; for (let i = 0; i <= n; i++) { while (k < m.length - 1 && m[k + 1][0] < s.S[i]) k++; far = 1e9; for (const q of [k, k + 1]) if (m[q]) far = Math.min(far, Math.abs(m[q][0] - s.S[i])); if (r.start) far = Math.min(far, s.S[i]); if (r.end) far = Math.min(far, L - s.S[i]); s.T[i] = rail ? ss(620, 900, far) : ss(30, 160, far); } }
    // water crossed: from the first wet foot to the last; gaps under 40 ft belong to one bridge
    const at = v => { const q = Math.min(n - 1e-6, Math.max(0, v / L * n)), i = Math.floor(q), t = q - i, x = s.X[i + 1] - s.X[i], y = s.Y[i + 1] - s.Y[i], l = Math.hypot(x, y) || 1; return [s.X[i] + x * t, s.Y[i] + y * t, mix(s.Z[i], s.Z[i + 1], t), x / l, y / l]; }; s.at = at;
    const isWet = v => { const p = at(v); return sample(p[0], p[1], 4).d < 0; }, edge = (dry, w) => { for (let k = 0; k < 6; k++) { const m = (dry + w) / 2; isWet(m) ? w = m : dry = m; } return (dry + w) / 2; };
    for (let i = 1; i < n; i++) if (wet[i]) { let j = i; for (let k = i + 1; k < n && k - j <= 3; k++) if (wet[k]) j = k; const w0 = edge(s.S[i - 1], s.S[i]), w1 = edge(s.S[Math.min(n, j + 1)], s.S[j]), wide = w1 - w0; if (wide < 460) s.br.push({ id: r.line + '@' + i, w0, w1, width: wide, wet: true, level: level[i], type: wide < 16 ? 'culvert' : wide > 44 && r.kind === 'slab' ? 'truss' : 'concrete', at, kind: r.kind, dim: D }); i = j; }
    // the grade: the ground, evened over about 150 ft in the country, over 50 among streets; lifted to clear the water
    const even = G => { const W = [], o = F(); for (let k = -2 * G; k <= 2 * G; k++) W.push(Math.exp(-k * k / (2 * G * G))); for (let i = 0; i <= n; i++) { let a = 0, b = 0; for (let k = -2 * G; k <= 2 * G; k++) { const q = Math.min(n, Math.max(0, i + k)); a += H[q] * W[k + 2 * G]; b += W[k + 2 * G]; } o[i] = a / b; } return o; }, wide = even(rail ? 8 : 5), close = even(1.5);
    for (let i = 0; i <= n; i++) s.Z[i] = mix(close[i] + (rail ? .05 : .25), wide[i] + (rail ? 1.1 : .55), s.T[i]);
    for (const [v, h] of r.meets) for (let i = Math.max(0, Math.floor((v - h - 60) / L * n)); i <= Math.min(n, (v + h + 60) / L * n); i++) { const d = Math.max(0, Math.abs(s.S[i] - v) - h); s.Z[i] = mix(s.Z[i], H[i] + (rail ? .22 - BED : .2), 1 - ss(6, 60, d)); }      // rails lie flush with the street they cross
    for (const b of s.br) { const need = b.level + (b.type === 'culvert' ? 5 : b.type === 'truss' ? 9 : 7.5), g = rail ? .02 : .06; for (let i = 0; i <= n; i++) { const d = Math.max(0, b.w0 - 14 - s.S[i], s.S[i] - b.w1 - 14); const z = need - (d < 60 ? d * d * g / 120 : .5 * g * 60 + (d - 60) * g); if (z > s.Z[i] && s.T[i] > .02) s.Z[i] = mix(s.Z[i], z, s.T[i]); } }
    for (const e of [0, 1]) if (r.over[e] && !rail) { const q = e ? n : 0, dz = H[q] + .55 - s.Z[q]; for (let k = 0; k <= Math.min(n, 14); k++) s.Z[e ? n - k : k] += dz * (1 - ss(1, 14, k)); }
    // what is met on the way decides the height: a road comes up to the rails, a branch to the main line
    if (strips.length) { const pin = []; for (let i = 0; i <= n; i++) { const t = nearest(s.X[i], s.Y[i]); if (t && t.d < t.strip.dim.half + (rail ? 0 : 3)) pin.push([i, t.z + (t.strip.kind === 'rail' && !rail ? BED + .02 : 0) - s.Z[i]]); } const dz = F(), w = F(); for (const [i, v] of pin) for (let k = Math.max(0, i - 16); k <= Math.min(n, i + 16); k++) { const q = 1 - ss(1, 16, Math.abs(k - i)); if (q > w[k]) { w[k] = q; dz[k] = v * q; } } for (let i = 0; i <= n; i++) s.Z[i] += dz[i]; }
    for (const b of s.br) { const z = at((b.w0 + b.w1) / 2)[2]; b.ext = b.type === 'culvert' ? 0 : 7 + Math.min(20, Math.max(0, 1.2 * (z - b.level - 6))); b.s0 = Math.max(1, b.w0 - b.ext); b.s1 = Math.min(L - 1, b.w1 + b.ext); }
    strips.push(s); if (!rail) V.add({ p: Array.from(s.X, (x, i) => [x, s.Y[i]]), w: D.half + (r.kind === 'slab' ? 1.2 : 0), traffic: r.kind === 'slab' ? 1.5 : .7 });
    for (let i = 0; i < n; i++) for (let a = Math.floor((Math.min(s.X[i], s.X[i + 1]) - PAD) / TILE); a <= Math.floor((Math.max(s.X[i], s.X[i + 1]) + PAD) / TILE); a++) for (let b = Math.floor((Math.min(s.Y[i], s.Y[i + 1]) - PAD) / TILE); b <= Math.floor((Math.max(s.Y[i], s.Y[i + 1]) + PAD) / TILE); b++) { const k = key(a, b); (tiles.get(k) || tiles.set(k, []).get(k)).push(s, i); }
  }
  function nearest(x, y, q = {}) { const g = tiles.get(key(Math.floor(x / TILE), Math.floor(y / TILE))); if (!g) return null; let best = 1e9; q.d = 1e9; q.strip = null;
    for (let k = 0; k < g.length; k += 2) { const s = g[k], i = g[k + 1], ax = s.X[i], ay = s.Y[i], bx = s.X[i + 1] - ax, by = s.Y[i + 1] - ay, t = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1))), d = Math.hypot(ax + bx * t - x, ay + by * t - y), v = d - s.dim.half; if (v < best) { best = v; q.d = d; q.strip = s; q.s = mix(s.S[i], s.S[i + 1], t); q.z = mix(s.Z[i], s.Z[i + 1], t); q.t = mix(s.T[i], s.T[i + 1], t); } }
    q.b = null; q.q = 0; if (q.strip) for (const b of q.strip.br) if (b.type === 'culvert' ? Math.abs(q.s - (b.w0 + b.w1) / 2) < 40 : q.s > b.s0 && q.s < b.s1) { q.b = b; q.q = Math.min(q.s - b.s0, b.s1 - q.s); } return q; }
  const N = {}, find = (x, y) => { const q = nearest(x, y, N); return q && q.d < PAD ? q : null; };
  /** the ground after the line was built: a low bank with ditches, cut or filled no wider than it must be. h: the ground before */
  const graded = (x, y, h, c) => { const q = find(x, y); if (!q || q.t < .004) return h; const { half, sh, ditch } = q.strip.dim, rail = q.strip.kind === 'rail', e = half + sh, d = Math.max(0, q.d - Math.min(30, c * .5)), z = q.z, b = q.b, low = rail ? -.16 : -.9;
    let t = d < half + sh * .4 ? low : d < e ? mix(low, -.55, (d - half - sh * .4) / (sh * .6)) : -.55 - (ditch - .55) * ss(e, e + 4 + ditch * 1.6, d); if (c > 8) t -= Math.min(1.5, c * .03);
    const d1 = e + 5 + ditch * 1.8, d2 = Math.min(PAD - 4, d1 + Math.min(62, Math.max(18, 14 + 2.4 * Math.abs(z - h)))); let w = ss(d2, d1, d) * q.t, cap = 1e9, cw = 0;
    if (b) { if (b.type === 'culvert') w *= 1 - ss(b.width / 2 + 13, b.width / 2 + 3, Math.abs(q.s - (b.w0 + b.w1) / 2)) * ss(e + 1.5, e + 6, d); else { const a = ss(0, 5, q.q); t -= 4 * a; w *= ss(b.ext * .95, 0, q.q); cap = z - 1 - 4.5 * a; cw = ss(e + 26, e + 4, d) * q.t; } }
    h += (z + t - h) * w; return cw && h > cap ? h + (cap - h) * cw : h; };
  const carve0 = land.carve, wear0 = land.wear, vs = {}, here = (x, y) => tiles.has(key(Math.floor(x / TILE), Math.floor(y / TILE))), grain = (x, y) => { const s = Math.sin(Math.floor(x / 3) * 127.1 + Math.floor(y / 3) * 311.7) * 43758.5453; return s - Math.floor(s); };
  land.carve = (x, y, c = 0) => { const v = carve0 ? carve0(x, y, c) : 0; if (mute || !here(x, y)) return v; const h = sample(x, y, c).h; return v + h - graded(x, y, h, c); };
  land.wear = (x, y, c = 0) => { const v = wear0 ? wear0(x, y, c) : 0; if (c > 64 || !here(x, y)) return v; const q = find(x, y); if (!q) return v; const D = q.strip.dim;
    if (q.strip.kind === 'rail') { const e = D.half + D.sh * (.1 + .9 * grain(x, y)) + (c > 8 ? c * .15 : 0); return Math.max(v, q.d < e ? 1 : .55 * ss(e + 7, e, q.d)); }      // cinders, thinning out into weeds
    if (q.d < D.half + (q.strip.kind === 'slab' ? .6 : -1.4) + (c > 8 ? c * .15 : 0)) return 1; const e = V.edge(x, y); if (c > 8) return e > 24 ? v : Math.max(v, V.mean(x, y, c)); if (e > 20 || !V.sample(x, y, vs)) return v; return Math.max(v, vs.wear || 0, (vs.soil || 0) * .45); };
  const surf = q => { const D = q.strip.dim; return q.z - (q.d < D.half ? D.crown * (q.d / D.half) ** 2 : D.crown + (.5 - D.crown) * Math.min(1, (q.d - D.half) / D.sh)); }, on = q => q.b && q.b.type !== 'culvert';
  const road = strips.filter(s => s.kind !== 'rail'), box = (s, x0, y0, x1, y1, f) => { for (let i = 0; i < s.n; i++) { const x = (s.X[i] + s.X[i + 1]) / 2, y = (s.Y[i] + s.Y[i + 1]) / 2; f(i, x >= x0 && x < x1 && y >= y0 && y < y1); } }, bins = new Map();
  for (const s of road) box(s, -1e9, -1e9, 1e9, 1e9, i => { const k = key(Math.floor((s.X[i] + s.X[i + 1]) / 2 / CH), Math.floor((s.Y[i] + s.Y[i + 1]) / 2 / CH)); (bins.get(k) || bins.set(k, new Set()).get(k)).add(s); });
  const inBox = (x0, y0) => bins.get(key(Math.floor(x0 / CH + .5), Math.floor(y0 / CH + .5))) || [];
  const R = { strips: road, junctions: () => [], flare: () => 0, level: () => null, height: (x, y) => { const h = sample(x, y, 0).h; return graded(x, y, h, 0); },
    runs(x0, y0, x1, y1) { const out = []; for (const s of inBox(x0, y0)) { let c = null; box(s, x0, y0, x1, y1, (i, on) => { if (!on) c = null; else if (c) c.i1 = i + 1; else out.push(c = { strip: s, i0: i, i1: i + 1 }); }); } return out; },
    bridges(x0, y0, x1, y1) { const out = []; for (const s of inBox(x0, y0)) for (const b of s.br) { const p = b.at((b.w0 + b.w1) / 2); if (p[0] >= x0 && p[0] < x1 && p[1] >= y0 && p[1] < y1) out.push(b); } return out; } };
  return { R, bins, verges: V, strips, find,
    core: (x, y) => { const q = find(x, y); return q ? 1 - ss(q.strip.dim.half + q.strip.dim.sh * .5, q.strip.dim.half + q.strip.dim.sh + 2, q.d) : 0; },
    near: (x, y, extra = 0) => { const q = find(x, y); return !!q && q.d < q.strip.dim.half + 13 + extra; },
    /** for a tyre: concrete or gravel */ grain: (x, y) => { const q = find(x, y); return q?.strip.kind === 'slab' && q.d < q.strip.dim.half ? .0012 : .01; },
    top: (x, y) => { const q = find(x, y); if (!q) return -Infinity; const D = q.strip.dim; if (q.strip.kind === 'rail') return on(q) && q.d < D.half ? q.z + .15 : q.d < D.half ? q.z : -Infinity; return q.d < D.half + (on(q) ? 1 : D.sh) ? on(q) ? q.z - D.crown * Math.min(1, q.d / D.half) ** 2 : surf(q) : -Infinity; } };
}

/* ============ Mount ========================================================================================================= */
let asked = null; const read = () => asked ||= fetch(mapFile('roads/outbound-1928.json')).then(r => { if (!r.ok) throw new Error('outbound-1928.json ' + r.status); return r.json(); });
/** height of a road where it runs over the edge of the land: the same number for both sides */
const edgeZ = (land, x, y) => { const q = land.sample(x, y, 16, {}); return (q.d < 0 ? q.level + 2 : q.h) + .55; };
/** the highways that run over the edge of the land, for the endless country (createRoads), which goes on with them: [{ name, x, y, z, dx, dy, kind, width }]. Ask before anything shapes the ground */
async function roadsOut(land) { const w = land.world, o = []; for (const l of (await read()).lines) { if (l.k === 'rail') continue; const p = l.p, n = p.length; for (const [i, j] of [[0, 1], [n / 2 - 1, -1]]) { let k = i + j; const x = p[i * 2], y = p[i * 2 + 1]; if (Math.min(Math.abs(x - w.x0), Math.abs(x - w.x1), Math.abs(y - w.y0), Math.abs(y - w.y1)) > 60) continue; while (k > 0 && k < n / 2 - 1 && Math.hypot(p[k * 2] - x, p[k * 2 + 1] - y) < 60) k += j; const d = Math.hypot(x - p[k * 2], y - p[k * 2 + 1]) || 1; o.push({ name: l.n, x, y, z: edgeZ(land, x, y), dx: (x - p[k * 2]) / d, dy: (y - p[k * 2 + 1]) / d, kind: l.k, width: DIMS[l.k].half * 2 }); } } return o; }
async function loadHighways(land) {
  const file = await read(), runs = file.lines.map((l, i) => { const pts = [], s = []; for (let k = 0; k < l.p.length; k += 2) { const a = [l.p[k], l.p[k + 1]], b = pts[pts.length - 1], d = b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; if (b && d < .5) continue; pts.push(a); s.push(b ? s[s.length - 1] + d : 0); }
    const town = e => e !== 'edge' && e !== 'line' && e !== 'end'; return { line: l.n + ' ' + i, name: l.n, kind: l.k, tracks: l.t || 0, half: l.h || [0, 0], width: l.w, meets: l.x || [], start: town(l.e[0]), end: town(l.e[1]), over: l.e.map(e => e === 'edge'), pts, s }; }).filter(r => r.pts.length > 1 && r.s[r.s.length - 1] > 40), B = await createBeds(land, runs);
  // the same lines in the picture that lies on the land where they are too far off to be built: half width with its edge, half width, 2 = earth or cinders
  const sheet = B.strips.map(s => { const p = []; for (let i = 0; i <= s.n; i += 4) p.push(s.X[i], s.Y[i]); if (s.n % 4) p.push(s.X[s.n], s.Y[s.n]); return [s.run.name, s.dim.half + 1, s.dim.half, s.kind === 'slab' ? 0 : 2, p]; });
  const H = { ...B, sheet, update() {},
    mount(THREE, scene, camera, noise, level = 1) { const group = new THREE.Group(); group.name = 'highways 1928'; scene.add(group); const V = B.verges, vm = vergeMaterial(THREE, V, { stone: [[.225, .180, .125], [.330, .278, .205]] }), have = new Map(), M = level ? 4 : 3;
      const tracks = countryTracks(THREE, B.strips.filter(s => s.kind === 'rail'), land, level); group.add(tracks.group); H.tracks = tracks; H.group = group;
      const D = land.roads; if (D) land.roads = { ...D, at: (x, y, q, ...r) => { const v = D.at(x, y, q, ...r); if (v && B.core(x, y) > .02) v.d = 1e6; return v; } };      // no wheel ruts of a farm road across the concrete or between the rails
      H.update = all => { const x = camera.position.x, y = -camera.position.z, up = camera.position.y; V.update(x, y, all ? 1e9 : 1.5); tracks.update(x, y, up, all); const i0 = Math.floor(x / CH), j0 = Math.floor(y / CH), q = [];
        for (const [k, g] of have) if (Math.max(Math.abs(g.i - i0), Math.abs(g.j - j0)) > M + 1) { if (g.g) dispose(g.g); have.delete(k); }
        for (let a = -M; a <= M; a++) for (let b = -M; b <= M; b++) { const k = key(i0 + a, j0 + b); if (B.bins.has(k) && !have.has(k)) q.push([Math.hypot(a, b), i0 + a, j0 + b, k]); } q.sort((a, b) => a[0] - b[0]);
        for (const [, i, j, k] of all ? q : q.slice(0, 1)) { const g = buildRoadChunk(THREE, B.R, i * CH, j * CH, CH, 0, 0, { detail: level ? 1 : .3 }), t = g.getObjectByName('tufts'); if (t) dispose(t);      // grass comes from the one ground cover
          const e = vergeMesh(THREE, V, vm, (x, y) => land.height(x, y) + .05, i * CH, j * CH, (i + 1) * CH, (j + 1) * CH); if (e) { e.position.sub(g.position); g.add(e); } group.add(g); have.set(k, { i, j, g }); } }; return H; } };
  return H;
}

/** the highways and what the older roads left beside them (js/roads.js, era 1928) as one */
const together = (H, O) => !H?.strips ? O?.mount ? O : null : !O?.mount ? H : { ...H, mount(...a) { H.mount(...a); O.mount(...a); }, update(all) { H.update(all); O.update(all); }, top: (x, y) => Math.max(H.top(x, y), O.top(x, y)), grain: (x, y) => H.grain?.(x, y) ?? .01, near: (x, y, m = 0) => H.near(x, y, m) || O.near(x, y, m), highways: H, old: O };

export { loadHighways, roadsOut, together };

// Farm land round the city in 1928: fields, pastures, dirt section roads, farmsteads, hedges and shade trees.
// What lies where is worked out by work/tools/farmland/fields.py and kept in map-data/farmland/farmland.json. This file hands every part to whoever draws such things already:
//   fields, yards, lanes   the one ground (land.work, land.wear, land.pasture); corn as plants near the eye: js/corn.js
//   roads and trees        js/neighborhoods.js, with the city's own dirt roads and street trees
//   everything from afar   js/far-city.js paints fields and roads on the land with the colours the ground has near the eye
//   houses and barns       js/early-town.js
import { mapFile } from './files.js';
import { roadEnds } from './road-ends.js';

let asked = null;
/** no field was ever cut with a ruler: corners the team could not turn in are round, edges wander a few feet with the ground, the plow and the weeds. The shift depends on the place alone, so neighbours keep their lane between them. Everything that draws a field gets these outlines */
function ragged(F) { const h = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); }, n = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b - .5; };
  for (const f of F?.crop || []) { const P = f.poly, m = P.length, R = [], A = P.reduce((s, p, i) => { const q = P[(i + 1) % m]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, size = Math.sqrt(Math.abs(A)), k = Math.min(1, size / 260);
    for (let i = 0; i < m; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % m], l = Math.hypot(bx - ax, by - ay), cut = Math.min(l * .2, 17 * k); if (l < 2) { R.push([ax, ay]); continue; } const c = Math.max(1, Math.round((l - 2 * cut) / 42)); for (let q = 0; q <= c; q++) { const t = (cut + (l - 2 * cut) * q / c) / l; R.push([ax + (bx - ax) * t, ay + (by - ay) * t]); } }
    f.poly = R.map(([x, y]) => [x + k * (13 * n(x / 95, y / 95) + 9 * n(x / 37 + 9, y / 37)), y + k * (13 * n(x / 95 + 40, y / 95) + 9 * n(x / 37, y / 37 + 70))]); }
  return F; }
/** the whole list, fetched once, with the dirt roads, bare lots and cinders at the ends of the streets (js/road-ends.js) in it; null when it is missing */
const load = () => asked ||= Promise.all([fetch(mapFile('farmland/farmland.json')).then(r => { if (!r.ok) throw new Error('farmland.json ' + r.status); return r.json(); }).then(ragged).catch(e => (console.warn('farm land:', e.message), null)), roadEnds.load(), fetch(mapFile('city/park-roads.json')).then(r => r.ok ? r.json() : null).catch(() => null)]).then(([F, E, K]) => { if (K) { E ||= { things: [], tongues: [] }; for (const k of ['roads', 'trips']) E[k] = [...(E[k] || []), ...K[k]]; }      /* the park's own dirt roads */ if (!E) return F; F ||= { crop: [], roads: [], farms: [], trees: [] }; for (const k of ['roads', 'bare', 'gravel', 'crop', 'trees']) F[k] = [...(F[k] || []), ...(E[k] || [])]; F.ends = E; E.clear = roadEnds.keepClear(E); return F; });

/** its trees by squares of `size` feet: Map 'i_j' -> [[x from the square's corner, y, height * 2, 0, kind, 0, 0, planted (years since 1800)], ...], the rows of map-data/neighborhoods */
function treesBySquare(F, size) { const M = new Map(); for (const [x, y, h, kind, from] of F?.trees || []) { const i = Math.floor(x / size), j = Math.floor(y / size), k = i + '_' + j; (M.get(k) || M.set(k, []).get(k)).push([x - i * size, y - j * size, h, 0, kind, 0, 0, from]); } return M; }

/** the fields as one flat sheet of triangles for the picture of the city from afar: x, y, and kind + direction of the rows (0 to .96 for half a turn). Kinds as in land.work */
function fieldSheet(THREE, F) { const KIND = ['none', 'corn', 'wheat', 'hay', 'stubble', 'plowed'], P = [], I = []; for (const f of F?.crop || []) { const o = P.length / 3, dir = ((90 - f.rows) / 180 % 1 + 1) % 1, k = (grows(f) ? 6 : KIND.indexOf(f.kind)) + dir * .96, c = f.poly.map(p => new THREE.Vector2(p[0], p[1])); for (const p of f.poly) P.push(p[0], p[1], k); for (const t of THREE.ShapeUtils.triangulateShape(c, [])) I.push(o + t[0], o + t[1], o + t[2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; }

/** market gardens: about a third of the plowed fields grow vegetables, drawn by js/corn.js: [{ poly, rows (radians from east), seed, what }]. Which field grew what is a guess; Cook County's truck farms are on record */
function gardens(F) { const o = []; for (const f of F?.crop || []) { const n = grows(f); if (n) o.push({ poly: f.poly, rows: (90 - f.rows) * Math.PI / 180, seed: n, what: ['tomatoes', 'cabbages', 'pumpkins'][n % 3] }); } return o; }
/** 0, or the number of a plowed field that is a garden */
function grows(f) { if (f.kind !== 'plowed') return 0; const [x, y] = f.poly[0], n = Math.abs(Math.round(x * 31 + y * 17)) % 997; return n < 330 || Math.hypot(x + 33150, y - 13850) < 700 ? n + 1 : 0; }
const farmland = { load, treesBySquare, fieldSheet, gardens };
export { farmland };

// The ground in every year: soil, ruts, stones, dunes, and the same ground far away. The plants on it are in plants.js.
// Sections (search for the name): Wheel tracks and footprints | Shared light and weather | Working out the field | Field around the eye | What grows where | Ground and plants, all together | Light and wind for the plants | Ground colors | Soil textures | Ground far away | Soil maps | Ground mesh | Mud, ruts and tracks of the ground | Soil surface | Dune tiles | Dune shapes | Dune drawing | Sand dunes | Debris drawing | Sticks, leaves and stones

import * as THREE from 'three';
import { kept } from './keep.js';
import { textureFile } from './files.js';
import { shadeUniforms } from './sky.js';
import { shapeTable, STONES, buildStone, stoneShape } from './water.js';

/* ============ Wheel tracks and footprints =================================================================================== */
// Tracks the wheels and feet leave: soft ground gives way under a tyre, stays pressed, and goes deeper each time a wheel comes over it. Mud is pushed up beside the tyre and water runs into the track.
// This is the only part of the ground that is worked out while the game runs, and only in the cells under a wheel or a shoe.
//   const T = land.tracks                                                the ground draws them ("Mud, ruts and tracks of the ground"), the cab's springs feel them
//   T.roll(k, x, y, dir, { soft, load, slip, width })                    each frame for wheel k of any vehicle: x, y where it touches, dir (radians, 0 = east) the way it rolls
//   T.at(x, y) -> feet to add to the ground, below 0 in a track;  T.depth(x, y), T.firm(x, y, soft) -> 0..1 how much of its softness the ground has left
//   T.lift(k)  wheel k is off the ground or was put elsewhere;  T.clear()  after a change of year
//   T.walk(who, x, y, dir, z, { stride, load, long, wide })              each frame for anybody on foot (who: any name): a shoe print every half stride, left and right in turn. z = height of the feet: on boards and paving there is none
//   T.step(x, y, dir, { soft, load, long, wide, hoof })                  one print
//   T.near(x, y, r) -> true where something was pressed within r feet
// Kept as small blocks where wheels and feet have been: 16 MB at most, about 10,000 ft of driving; the oldest go when that is full.
// Mud isn't lost: what a wheel cuts out wells up at both sides as a broken ridge, less what is squeezed together the first time (more in damp earth, less in wet mud). Wet walls then slump for a few seconds, so no rut keeps a side steeper than mud stands.
// Rule: each pass moves the ground a share of the way to the depth at which it carries the wheel, so the first pass cuts most and later ones less (multi-pass sinkage of wheels on soft soil).
const C = .2, SRoadsTracks = 16, BRoadsTracks = C * SRoadsTracks, QRoadsTracks = 4096, CAP = 16384, FINE = C / 2, WIDE = BRoadsTracks * 8, NRoadsTracks = 256, NB = NRoadsTracks / SRoadsTracks, SHARE = .36, halfRoadsTracks = THREE.DataUtils.toHalfFloat;
const hashRoadsTracks = (i, j) => { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vnRoadsTracks = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hashRoadsTracks(i, j) * (1 - u) + hashRoadsTracks(i + 1, j) * u) * (1 - v) + (hashRoadsTracks(i, j + 1) * (1 - u) + hashRoadsTracks(i + 1, j + 1) * u) * v; };
const ssRoadsTracks = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, wrap = v => ((v % NB) + NB) % NB;
/** how deep a wheel can work into ground of this softness before it carries, feet */
const deepest = (soft, load = 1) => .02 + .64 * Math.max(0, soft) ** 1.25 * Math.sqrt(Math.min(1.7, load));
function createTracks({ keep = CAP } = {}) {
  const prints = new Map(), printed = new Set(), wide = new Set(), feet = new Map(); // shoes: blocks of 16 x 16 cells half as wide as the wheels'; wide: which 26 ft squares hold anything at all
  const blocks = new Map(), key = (i, j) => i * 33554432 + j, was = new Map(), dirty = new Set(); let hot = null, hotKey = NaN, age = 0;
  const get = (i, j) => { const k = key(i, j); if (k === hotKey) return hot; hotKey = k; return hot = blocks.get(k) || null; };
  const make = (i, j) => { let b = get(i, j); if (b) return b; if (blocks.size >= keep) { let old = null, oldest = 1e18, n = 0; for (const [k, v] of blocks) { if (v.age < oldest) { oldest = v.age; old = k; } if (++n > 400) break; } blocks.delete(old); dirty.add(old); if (old === hotKey) hotKey = NaN; } wide.add(key(Math.floor(i / 8), Math.floor(j / 8))); b = { i, j, age, h: new Int16Array(SRoadsTracks * SRoadsTracks), p: new Uint8Array(SRoadsTracks * SRoadsTracks), d: new Uint8Array(SRoadsTracks * SRoadsTracks) }; /* height, trodden, way it was rolled */ blocks.set(key(i, j), b); hotKey = key(i, j); return hot = b; };
  const cell = (i, j) => { const b = get(Math.floor(i / SRoadsTracks), Math.floor(j / SRoadsTracks)); return b ? b.h[(j & SRoadsTracks - 1) * SRoadsTracks + (i & SRoadsTracks - 1)] : 0; };
  const fresh = new Map(), RW = [], RK = [], RB = []; let settled = 0;      // blocks a wheel has just been in; the cells of the ridge while one stretch is laid
  /** one stretch of a wheel's way, from (x, y) L feet along dir */
  function press(x, y, dir, L, soft, load, slip, width) {
    const c = Math.cos(dir), s = Math.sin(dir), spin = Math.min(1, Math.max(0, Math.abs(slip) - .8) / 3), wet = ssRoadsTracks(.25, .7, soft), most = deepest(soft, load), H = most * (1 + .5 * spin * Math.min(1, soft * 3)), f = 1 - (1 - SHARE) * (1 - .5 * spin), w = width / 2, wall = .1 + .55 * H, W = w + wall + .85, x1 = x + c * L, y1 = y + s * L, way = Math.round(((dir / Math.PI) % 1 + 1) % 1 * 255); age++;
    // it sinks from the level of the mud beside it, but never past the firm ground below. So a lane driven a hundred times is churned, it doesn't go down as a whole
    const mx = (x + x1) / 2, my = (y + y1) / 2, o = w + wall + .3, side = (T.at(mx - s * o, my + c * o) + T.at(mx + s * o, my - c * o)) / 2, down = Math.max(Math.min(side, .12) - H, -1.35 * H); let cut = 0, sum = 0, n = 0; const keep = .3 + .5 * wet;
    const i0 = Math.floor((Math.min(x, x1) - W) / C), i1 = Math.floor((Math.max(x, x1) + W) / C), j0 = Math.floor((Math.min(y, y1) - W) / C), j1 = Math.floor((Math.max(y, y1) + W) / C);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const X = (i + .5) * C - x, Y = (j + .5) * C - y, u = X * c + Y * s; if (u < 0 || u >= L) continue; const q = vnRoadsTracks(i * .37, j * .37), e = Math.abs(Y * c - X * s) + (q - .5) * .12; if (e > W) continue;
      const a = 1 - ssRoadsTracks(w - .04, w + wall, e), r = e > w + wall * .5 ? Math.exp(-(((e - w - wall - .16) / .24) ** 2)) * (.12 + 1.9 * vnRoadsTracks(i * .83 + 9, j * .83) ** 2) : 0; if (a < .02 && r < .02) continue;
      const b = make(Math.floor(i / SRoadsTracks), Math.floor(j / SRoadsTracks)), k = (j & SRoadsTracks - 1) * SRoadsTracks + (i & SRoadsTracks - 1), h = b.h[k] / QRoadsTracks, to = side + (down - side) * a * (.88 + .24 * q); b.age = age; b.wet = Math.max(b.wet || 0, wet); dirty.add(key(b.i, b.j)); if (soft > .12) fresh.set(key(b.i, b.j), 0);
      if (a > .02 && to < h) { const v = Math.max(-2, h + (to - h) * f); cut += (h - v) * (keep + (1 - keep) * b.p[k] / 255); b.h[k] = Math.round(v * QRoadsTracks); }
      if (r > .02) { const z = r * Math.max(0, 1 - Math.max(0, h) / (.05 + .62 * H)); RB[n] = b; RK[n] = k; RW[n++] = z; sum += z; }
      if (a > .02) b.p[k] = Math.min(255, b.p[k] + (255 - b.p[k]) * .42 * a); else if (r > .3) b.p[k] *= .9; if (a > .1) b.d[k] = way; }
    if (sum > .01 && soft > .1) { const up = Math.min(.3, cut / sum); for (let i = 0; i < n; i++) { const b = RB[i], k = RK[i]; b.h[k] = Math.min(.5 * QRoadsTracks, Math.round(b.h[k] + up * RW[i] * QRoadsTracks)); } } }
  /** mud that has just been cut: a wall too steep to stand runs down into the rut, the wetter the flatter. About eight looks a second at a few blocks, for five seconds */
  function settle(t) {
    if (!fresh.size || t - settled < 120) return; const dt = Math.min(.25, (t - settled) / 1000); settled = t; let left = 28;
    for (const [q, old] of [...fresh].reverse()) { const b = blocks.get(q); if (!b || old > 5) { fresh.delete(q); continue; } fresh.set(q, old + dt); if (left-- <= 0) continue; const wet = b.wet || 0, stand = C * (1.6 - .5 * wet) * QRoadsTracks, run = .22, seep = wet > .5 ? .006 * (wet - .5) * 2 : 0, h = b.h; let any = false;
      for (let j = 0; j < SRoadsTracks; j++) for (let i = 0; i < SRoadsTracks; i++) { const k = j * SRoadsTracks + i; for (let g = 0; g < 2; g++) { let B = b, K = g ? k + SRoadsTracks : k + 1; if (g ? j === SRoadsTracks - 1 : i === SRoadsTracks - 1) { B = blocks.get(key(b.i + (g ? 0 : 1), b.j + (g ? 1 : 0))); if (!B) continue; K = g ? i : j * SRoadsTracks; }
        const d = h[k] - B.h[K], l = Math.abs(d); if (l < 12) continue; const m = Math.round(Math.sign(d) * ((l > stand ? (l - stand) * run : 0) + l * seep)); if (!m) continue; h[k] -= m; B.h[K] += m; any = true; if (B !== b) dirty.add(key(B.i, B.j)); } }
      if (any) dirty.add(q); } }
  /** a shoe or a hoof: sole and heel go in, the arch hardly, a little mud wells up at the rim */
  function step(x, y, dir, { soft = .3, load = 1, long = .95, wide: w = .34, hoof = false } = {}) { const H = deepest(soft, load) * .62; if (H < .015) return; const c = Math.cos(dir), s = Math.sin(dir), R = long / 2 + .2, a = hoof ? [0, .5 * long, .5 * w * 2] : [.17 * long, .33 * long, .5 * w], b = hoof ? null : [-.33 * long, .17 * long, .40 * w], way = Math.round(((dir / Math.PI) % 1 + 1) % 1 * 255); age++;
    for (let j = Math.floor((y - R) / FINE); j <= Math.floor((y + R) / FINE); j++) for (let i = Math.floor((x - R) / FINE); i <= Math.floor((x + R) / FINE); i++) { const X = (i + .5) * FINE - x, Y = (j + .5) * FINE - y, u = X * c + Y * s, v = Y * c - X * s, n = vnRoadsTracks(i * .6, j * .6), e = Math.min(Math.hypot((u - a[0]) / a[1], v / a[2]), b ? Math.hypot((u - b[0]) / b[1], v / b[2]) : 9, Math.hypot(u / (.5 * long), v / (.28 * w)) + .28) + (n - .5) * .22; if (e > 2) continue; const h = -H * (1 - ssRoadsTracks(.72, 1.12, e)) + H * .28 * Math.exp(-(((e - 1.38) / .22) ** 2)) * ssRoadsTracks(.12, .35, soft), p = 1 - ssRoadsTracks(.8, 1.15, e); if (p < .02 && Math.abs(h) < .003) continue;
      const bi = Math.floor(i / SRoadsTracks), bj = Math.floor(j / SRoadsTracks), k = key(bi, bj); let q = prints.get(k); if (!q) { if (prints.size >= 4096) { const old = prints.keys().next().value; prints.delete(old); printed.add(old); } prints.set(k, q = { i: bi, j: bj, h: new Int16Array(SRoadsTracks * SRoadsTracks), p: new Uint8Array(SRoadsTracks * SRoadsTracks), d: new Uint8Array(SRoadsTracks * SRoadsTracks) }); } printed.add(k);
      const m = (j & SRoadsTracks - 1) * SRoadsTracks + (i & SRoadsTracks - 1), was_ = q.h[m] / QRoadsTracks; q.h[m] = Math.round((h < 0 ? Math.min(h, was_ * (1 - p) + was_ * p * .5) : was_ < -.02 ? was_ : Math.max(h, was_)) * QRoadsTracks); q.p[m] = Math.max(q.p[m], p * 255); if (p > .1) q.d[m] = way;
      if (!(i & 1) && !(j & 1)) { const B = make(Math.floor(i / 2 / SRoadsTracks), Math.floor(j / 2 / SRoadsTracks)), z = ((j >> 1) & SRoadsTracks - 1) * SRoadsTracks + ((i >> 1) & SRoadsTracks - 1); B.age = age; dirty.add(key(B.i, B.j)); if (h < 0) B.h[z] = Math.min(B.h[z], Math.round(h * .6 * QRoadsTracks)); B.p[z] = Math.max(B.p[z], p * 150); if (p > .1) B.d[z] = way; } } }
  const O = {}, softAt = (x, y, z) => { const L = T.land; if (!L) return 0; const D = L.roads; let h = L.height(x, y), v; if (D?.any(x, y) && D.at(x, y, O).edge > .2) { h = (D.height ? D.height(x, y) : h) + O.dz; v = O.water > .5 ? 0 : .12 + .30 * O.loose + .60 * Math.max(0, O.wet - .3); } else { const g = L.ground(x, y); v = Math.max(.05 + .75 * ssRoadsTracks(.6, .95, g.wet), .34 * ssRoadsTracks(.4, .8, g.sand), .24 * ssRoadsTracks(.6, .9, L.wear ? L.wear(x, y) : 0)); if (L.water(x, y).d < 0) v = 0; } return z !== undefined && z > h + .2 ? 0 : Math.min(.85, v); };
  const T = { blocks, prints, dirty, printed, version: 0, step, softAt, settle,
    near(x, y, r) { if (!wide.size) return false; let any = false; for (let j = Math.floor((y - r) / WIDE); j <= Math.floor((y + r) / WIDE) && !any; j++) for (let i = Math.floor((x - r) / WIDE); i <= Math.floor((x + r) / WIDE); i++) if (wide.has(key(i, j))) { any = true; break; } if (!any || r > WIDE / 2) return any; for (let j = Math.floor((y - r) / BRoadsTracks); j <= Math.floor((y + r) / BRoadsTracks); j++) for (let i = Math.floor((x - r) / BRoadsTracks); i <= Math.floor((x + r) / BRoadsTracks); i++) if (blocks.has(key(i, j))) return true; return false; },
    walk(who, x, y, dir, z, { stride = 4.6, load = .8, ...shoe } = {}) { const f = feet.get(who); if (!f || Math.hypot(x - f.x, y - f.y) > 12) { feet.set(who, { x, y, side: 1 }); return; } if (Math.hypot(x - f.x, y - f.y) < stride / 2) return; f.x = x; f.y = y; f.side = -f.side; const X = x - Math.sin(dir) * .32 * f.side, Y = y + Math.cos(dir) * .32 * f.side, soft = softAt(X, Y, z); if (soft > .06) step(X, Y, dir - .12 * f.side * -1, { soft, load, ...shoe }); },
    roll(k, x, y, dir, { soft = .3, load = 1, slip = 0, width = .42, lead = .7 } = {}) { const X = x + Math.cos(dir) * lead, Y = y + Math.sin(dir) * lead, o = was.get(k); if (!o) { was.set(k, { x: X, y: Y, dir }); press(x - Math.cos(dir) * .3, y - Math.sin(dir) * .3, dir, lead + .3, soft, load, slip, width); return; }
      const dx = X - o.x, dy = Y - o.y, L = Math.hypot(dx, dy); if (L > 12 || Math.cos(dir - o.dir) < 0) { o.x = X; o.y = Y; o.dir = dir; return; } if (L < C * .75) return; press(o.x, o.y, Math.atan2(dy, dx), L, soft, load, slip, width); o.x = X; o.y = Y; o.dir = dir; },
    lift(k) { was.delete(k); },
    at(x, y) { if (!blocks.size) return 0; const a = x / C - .5, b = y / C - .5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return ((cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v) + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v) / QRoadsTracks; },
    depth: (x, y) => Math.max(0, -T.at(x, y)), firm: (x, y, soft) => 1 - .78 * Math.min(1, T.depth(x, y) / deepest(soft)),
    clear() { fresh.clear(); for (const k of blocks.keys()) dirty.add(k); for (const k of prints.keys()) printed.add(k); blocks.clear(); prints.clear(); wide.clear(); feet.clear(); was.clear(); hotKey = NaN; } };
  return T;
}
/** the pictures of the tracks for the graphics card: wrap-around windows round the camera. R height ft, G pressed 0..1, BA the way it was rolled (doubled angle, so there and back are one).
    Layers 0 to 2: .2, .8 and 3.2 ft a cell, so a track is still there when you look back at it from 350 ft. Layer 3: shoe prints, .1 ft a cell, 12 ft round the eye */
const TRACK_GLSL = /* glsl */`
uniform highp sampler2DArray uTK; uniform vec4 uTW; vec4 gTK=vec4(0); // cell ft, cells a side, feet to the rim of the fine window, 1 = tracks near
vec4 tkAt(vec2 p){ if(uTW.w<.5) return vec4(0); vec2 e=abs(p-vec2(uCam.x,-uCam.z)), u=p/(uTW.x*uTW.y); float d=max(e.x,e.y)/uTW.z; if(d>=14.) return vec4(0); int l=d<.88?0:d<3.52?1:2; float s=l==0?1.:l==1?4.:16., k=smoothstep(.7,.88,d/s); vec4 a=textureLod(uTK,vec3(u/s,float(l)),0.);
  if(k>0.) a=l<2?mix(a,textureLod(uTK,vec3(u/s*.25,float(l+1)),0.),k):a*(1.-k); if(d<.44&&uTW.w>1.5){ vec4 f=textureLod(uTK,vec3(u*2.,3.),0.)*(1.-smoothstep(.36,.44,d)); a=vec4(min(a.x,f.x)+max(f.x,0.),f.y>a.y*.7?vec3(f.y,0.,0.):a.yzw); } return a; }
`;
function trackWindow(T, renderer) {
  const NL = 4, data = new Uint16Array(NRoadsTracks * NRoadsTracks * 4 * NL), tex = new THREE.DataArrayTexture(data, NRoadsTracks, NRoadsTracks, NL); tex.format = THREE.RGBAFormat; tex.type = THREE.HalfFloatType; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const uTK = { value: tex }, uTW = { value: new THREE.Vector4(C, NRoadsTracks, C * NRoadsTracks / 2, 0) }, lv = [1, 4, 16, .5].map((s, l) => ({ l, s, w: BRoadsTracks * s, of: s < 1 ? T.prints : T.blocks, id: new Float64Array(NB * NB).fill(NaN), full: new Uint8Array(NB * NB), bx: NaN, by: NaN })), key = (i, j) => i * 33554432 + j, parts = k => { const j = ((k + 16777216) % 33554432 + 33554432) % 33554432 - 16777216; return [Math.round((k - j) / 33554432), j]; }; let sent = false;
  /** one block of a window; the wider ones take the mean of what lies in each cell */
  function put(L, bi, bj) { const slot = wrap(bj) * NB + wrap(bi), o = (L.l * NRoadsTracks * NRoadsTracks + wrap(bj) * SRoadsTracks * NRoadsTracks + wrap(bi) * SRoadsTracks) * 4, m = Math.max(1, L.s), n = SRoadsTracks / m; L.id[slot] = key(bi, bj); let any = false;
    if (m === 1) { const b = L.of.get(key(bi, bj)); any = !!b; if (!any && !L.full[slot]) return false; for (let j = 0; j < SRoadsTracks; j++) for (let i = 0; i < SRoadsTracks; i++) { const q = o + (j * NRoadsTracks + i) * 4, k = j * SRoadsTracks + i, P = b ? b.p[k] / 255 : 0, w = P ? b.d[k] / 255 * 2 * Math.PI : 0; data[q] = b ? halfRoadsTracks(b.h[k] / QRoadsTracks) : 0; data[q + 1] = halfRoadsTracks(P); data[q + 2] = halfRoadsTracks(P * Math.cos(w)); data[q + 3] = halfRoadsTracks(P * Math.sin(w)); } }
    else { for (let J = 0; J < m; J++) for (let I = 0; I < m; I++) { const b = T.blocks.get(key(bi * m + I, bj * m + J)); if (b) any = true; if (!b && !L.full[slot]) continue; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let h = 0, p = 0; if (b) for (let v = 0; v < m; v++) for (let u = 0; u < m; u++) { const k = (j * m + v) * SRoadsTracks + i * m + u; h += b.h[k]; p += b.p[k]; } const q = o + ((J * n + j) * NRoadsTracks + I * n + i) * 4; data[q] = halfRoadsTracks(h / m / m / QRoadsTracks); data[q + 1] = halfRoadsTracks(p / m / m / 255); } } if (!any && !L.full[slot]) return false; }
    L.full[slot] = any ? 1 : 0; const gl = renderer.getContext(); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, wrap(bi) * SRoadsTracks, wrap(bj) * SRoadsTracks, L.l, SRoadsTracks, SRoadsTracks, 1, gl.RGBA, gl.HALF_FLOAT, data, o); return true; }
  return { uniforms: { uTK, uTW }, stats: { sent: 0 },
    update(x, y) { T.settle(performance.now()); if (!T.blocks.size && !T.dirty.size) { uTW.value.w = 0; return; } uTW.value.w = T.prints.size || T.printed.size ? 2 : 1; if (!sent) { renderer.initTexture(tex); sent = true; } const gl = renderer.getContext(); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(tex).__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, NRoadsTracks); let n = 0;
      for (const L of lv) { const bx = Math.floor(x / L.w + .5), by = Math.floor(y / L.w + .5), hb = NB / 2, near = new Map(), m = Math.max(1, L.s); if (bx !== L.bx || by !== L.by) { L.bx = bx; L.by = by; for (let j = by - hb; j < by + hb; j++) for (let i = bx - hb; i < bx + hb; i++) if (L.id[wrap(j) * NB + wrap(i)] !== key(i, j)) n += put(L, i, j); }
        for (const k of L.s < 1 ? T.printed : T.dirty) { let [i, j] = parts(k); i = Math.floor(i / m); j = Math.floor(j / m); if (L.id[wrap(j) * NB + wrap(i)] === key(i, j)) near.set(key(i, j), [i, j]); } for (const q of near.values()) n += put(L, ...q); }
      T.dirty.clear(); T.printed.clear(); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); this.stats.sent = n; },
    dispose() { tex.dispose(); } };
}


/* ============ Shared light and weather ====================================================================================== */
// Shared light, air and wind. Every ground-cover shader includes ENV_GLSL and shares these uniform objects.
/** The city seen from afar lies on the ground as a picture, drawn by js/far-city.js: streets, yards, shade of the houses. Every ground shader that calls cityAt shows it; without a city it costs nothing. p in feet round the moving origin */
// ripe crops: colour, how much of the soil they hide, and the strips a team laid out (a across the rows, l along them). Also for js/far-city.js, which paints the same fields for the view from afar
const CROPS = /* glsl */`vec3 cropColor(float k){ return k<1.5?vec3(.092,.142,.036):k<2.5?vec3(.330,.225,.098):k<3.5?vec3(.150,.150,.062):k<4.5?vec3(.262,.196,.108):k<5.5?vec3(.085,.064,.045):vec3(.062,.092,.034); }
float cropCover(float k){ return k<1.5?.30:k<2.5?.97:k<3.5?.95:k<4.5?.72:0.; }
// thin soil, wet hollows, seed that failed: every field is uneven at every size, the same from the air as between the plants (p in map feet)
vec3 cropPatch(vec2 p){ float a=vn(p/170.+3.), b=vn(p/61.+vn(p/90.)*2.), c=vn(p/19.+40.); float g=(a-.5)*.34+(b-.5)*.30+(c-.5)*.16; return (1.+g)*mix(vec3(1.),vec3(1.16,1.03,.86),smoothstep(.58,.92,a*.45+b*.55)); }
float cropStrips(float a, float l){ return vn(vec2(a*.045,l*.0035)+7.)+.5*vn(vec2(a*.16,l*.006)+31.)-.75; }`, cropLook = /* glsl */`
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
${CROPS}
vec4 cropFar(float k, float dir, vec2 p){ vec2 al=vec2(cos(dir),sin(dir)); vec3 c=cropColor(k)*(1.+.34*cropStrips(dot(p,vec2(-al.y,al.x)),dot(p,al))); if(k<1.5||k>5.5) c*=cropPatch(p); return vec4(mix(vec3(.105,.086,.062),c,k<1.5||k>4.5?.95:cropCover(k)),.97); }
`;
const cityGround = { none: null, uniforms: { uCityS: { value: null }, uCityW: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uCityFade: { value: new THREE.Vector2(1, 2) } }, clear() { this.uniforms.uCityS.value = this.none; for (const v of this.uniforms.uCityW.value) v.set(0, 0, 0, 0); } }; // each square: middle x, y, half its width (0 = none), layer
cityGround.none = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1); cityGround.none.needsUpdate = true; cityGround.clear();
const CITY_GLSL = /* glsl */`
uniform mediump sampler2DArray uCityS; uniform vec4 uCityW[4]; uniform vec2 uCityFade;
vec4 cityAt(vec2 p, vec2 dx, vec2 dy, float dist){ if(uCityW[3].z<=0.||dist<uCityFade.x) return vec4(0.); p+=shOrg; vec2 eye=vec2(uCam.x,-uCam.z)+shOrg; vec4 r=vec4(0.); float left=smoothstep(uCityFade.x,uCityFade.y,dist);
  for(int i=0;i<4;i++){ vec4 w=uCityW[i]; if(w.z<=0.) continue; vec2 e=abs(p-w.xy)/w.z, o=abs(p-eye)/w.z; float k=1.-smoothstep(.80,.97,max(e.x,e.y)); if(i<3) k*=1.-smoothstep(.48,.66,max(o.x,o.y)); if(k<=0.) continue; float s=.5/w.z; r+=textureGrad(uCityS,vec3((p-w.xy)*s+.5,w.w),dx*s,dy*s)*k*left; left*=1.-k; if(left<.01) break; }
  if(r.a>0.) r.rgb=r.rgb/r.a*r.rgb/r.a; return r; }
`;
const env = {
  ...cityGround.uniforms,
  uTime: { value: 0 },
  uWind: { value: new THREE.Vector2(9, 4) },          // ft/s, map axes (x east, y north). 10 = light breeze, 30 = strong
  uWindRun: { value: new THREE.Vector2() },           // feet the wind has blown so far (its sum over time), map axes. Gusts and cloud shadows ride on it, so a change of wind never makes them jump. index.js adds it up, unless env.uWindRun.external = true and the page sets it
  uGustDir: { value: new THREE.Vector2(.914, .406) }, // the way gust fronts are drawn out; index.js turns it only when the wind has really gone round
  uWet: { value: 0 }, uFrost: { value: 0 }, uSnow: { value: 0 }, // 0..1: rain-wet, hoar frost and lying snow on plants and soil
  uSunDir: { value: new THREE.Vector3(-.55, .32, .5).normalize() }, // three.js axes, towards the sun
  uSunCol: { value: new THREE.Color(3.2, 2.7, 2.0) }, // linear
  uSkyCol: { value: new THREE.Color(.42, .56, .80) },
  uBounceCol: { value: new THREE.Color(.16, .15, .08) },
  uFogCol: { value: new THREE.Color(.62, .68, .74) },
  uFogDensity: { value: 1 / 14000 },
  uSeason: { value: .5 },                             // 0 April green-up, .5 high July, 1 October russet
  uMeadow: { value: new THREE.Vector4(0, 0, 0, 0) },   // not used any more: Past Cary has one look. Kept at 0 because far.js reads it
  uHazeOn: { value: 0 },                             // 1 = use the page's own haze (the hz* uniforms below), 0 = simple fog, 2 = none (a later pass does it)
  hz0: { value: new THREE.Vector3() }, hz1: { value: new THREE.Vector3() }, hz2: { value: new THREE.Vector3() }, hz3: { value: new THREE.Vector3() }, hzSun: { value: new THREE.Vector3(1, 1 / 61440, 0) }, hzK: { value: new THREE.Vector3(3.6e-5, 4.4e-5, 5.7e-5) },
  hzWB: { value: new THREE.Vector3(1, 1, 1) },       // the land page's film curve reads this in every material
  uCar: { value: new THREE.Vector4() },              // a car's shadow on the ground: x, y (map feet, our own zero), cos and sin of its heading; 0,0 = no car
  uClouds: { value: 0 },                             // strength of drifting cloud shadows, 0..1
  uCam: { value: new THREE.Vector3() }, uCamLo: { value: new THREE.Vector3() }, // the eye in map feet, and what 32-bit numbers lose of it
};
const TIMES = { // presets used by the test shots
  noon:   { sun: [.35, .85, .4],  sunCol: [3.3, 3.1, 2.75], sky: [.42, .56, .80], fog: [.62, .72, .82] },
  day:    { sun: [-.55, .42, .5], sunCol: [3.2, 2.8, 2.15], sky: [.42, .56, .80], fog: [.64, .70, .76] },
  golden: { sun: [.35, .13, -.93], sunCol: [3.6, 2.1, .85], sky: [.38, .42, .58], fog: [.78, .60, .36] }, // sun low in the NORTH part of the view, for backlight
};
function setTime(name) { const t = TIMES[name]; env.uSunDir.value.set(...t.sun).normalize(); env.uSunCol.value.setRGB(...t.sunCol); env.uSkyCol.value.setRGB(...t.sky); env.uFogCol.value.setRGB(...t.fog); }
// How a plant comes into sight, one rule for all: it stands there in its full size and only its dots fill in. It never grows out of the ground because somebody drives up; on the screen it gets bigger only because it is nearer.
const APPEAR = /* glsl */`
float dots(vec2 p){ return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715)))); }
`;
/** Take light clouds and haze from the endless country's sky (src/sky.js) instead of our own. Call before any part is loaded. sky = its `S.sky`; at = {x, y}: map feet of our zero minus the page's floating origin. */
function useTableSky(sky) { const u = sky.uniforms; Object.assign(env, { ecSky: u.uSky, ecNoise: u.uNoise, ecHaze: u.uHaze, ecCloud: { value: new THREE.Vector4() } }); if (!ENV_GLSL.startsWith('#define EC_SKY')) ENV_GLSL = '#define EC_SKY 1\n' + ENV_GLSL; const k = 1 / Math.PI;
  env.uClouds.value = 1; const h = sky.hemi, q = h.intensity * k; env.uSkyCol.value.copy(h.color).multiplyScalar(q); env.uBounceCol.value.copy(h.groundColor).multiplyScalar(q); env.uFogCol.value.setRGB(...sky.horizon, THREE.LinearSRGBColorSpace);
  const wrap = v => v - Math.floor(v / 65536) * 65536; let c0 = null;
  return (gx, gy, ox, oy) => { const c = u.uCloud.value, r = env.uWindRun.value, S = u.uSunCol.value; env.uSunDir.value.copy(u.uSunDir.value); env.uSunCol.value.setRGB(S.x * k, S.y * k, S.z * k, THREE.LinearSRGBColorSpace);
    // its clouds drift by themselves; ours are asked for at map place p - wind*2.2*t, so hand over the difference. It stays constant when sky.drift = 2.2 x wind (east, south).
    env.ecCloud.value.set(wrap(c.x + gx - ox + r.x * 2.2), wrap(c.y - gy + oy - r.y * 2.2), c.z, 0); }; }
/** Shadows of the page's real clouds: shadow = { texture, matrix }, red = light let through, matrix from scene feet to the picture (the sky thread's sky.env.cloudShadow; both may change at any time). Then uSunCol must be the light ABOVE the clouds. Call before any part is loaded. */
function useCloudShadow(shadow) { Object.assign(env, { skTex: { value: null }, skX: { value: new THREE.Vector3() }, skY: { value: new THREE.Vector3() }, shGA: shadeUniforms.shGA, shLamp: shadeUniforms.shLamp, shPk: shadeUniforms.shPk, shS0: shadeUniforms.shS0, shS1: shadeUniforms.shS1, shM0: shadeUniforms.shM0, shM1: shadeUniforms.shM1, shTx: shadeUniforms.shTx, shSun: shadeUniforms.shSun, shNear: shadeUniforms.shNear, shEye: shadeUniforms.shEye, shBoxA: shadeUniforms.shBoxA, shBoxB: shadeUniforms.shBoxB, shBoxC: shadeUniforms.shBoxC, shOrg: { value: new THREE.Vector2() } }); if (!ENV_GLSL.startsWith('#define SKY_SHADE')) ENV_GLSL = '#define SKY_SHADE 1\n' + ENV_GLSL; env.uClouds.value = 1;
  const none = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); none.needsUpdate = true;
  return (gx, gy, ox, oy, h) => { const e = shadow.matrix.elements, X = gx - ox, Z = oy - gy; env.shOrg.value.set(X, -Z); env.skTex.value = shadow.texture || none; env.skX.value.set(e[0], -e[8], e[0] * X + e[4] * h + e[8] * Z + e[12]); env.skY.value.set(e[1], -e[9], e[1] * X + e[5] * h + e[9] * Z + e[13]); }; }
let ENV_GLSL = /* glsl */`
uniform vec3 uCamLo; uniform float uTime, uFogDensity, uSeason; uniform vec2 uWind, uWindRun, uGustDir; uniform float uWet, uFrost, uSnow; uniform vec3 uSunDir, uSunCol, uSkyCol, uBounceCol, uFogCol, uCam; uniform float uHazeOn, uClouds; uniform vec3 hz0, hz1, hz2, hz3, hzSun, hzK;
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s/.9375; }
// Wind at map position p (feet): xy = lean direction * strength (0 calm .. ~1 strong). Gust fronts travel downwind, so whole fields ripple together.
vec2 windAt(vec2 p){ float sp=length(uWind); vec2 d=uWind/max(sp,.01), n=vec2(-d.y,d.x);
  vec2 g0=p-uWindRun*1.6, q=vec2(dot(g0,uGustDir),dot(g0,vec2(-uGustDir.y,uGustDir.x)));
  float g=fbm(q*vec2(.022,.009)), r=vn(q*vec2(.11,.05)+7.); float s=clamp(sp/34.,0.,1.);
  return (d*(.25+1.5*g*g+.35*r)+n*.35*(vn(q*.03+31.)-.5))*s; }
// Same haze as the land page's sky.js (kept identical so ground, plants and water fade alike)
vec3 pageHaze(vec3 c, vec3 v){ float l=length(v), a=max(uCam.y,0.)/1100., k=v.y/1100.; float m=abs(k)<1e-3?exp(-a):exp(-a)*(1.-exp(-clamp(k,-40.,40.)))/k; vec3 T=exp(-l*m*hzK)*(1.-smoothstep(.55,.97,length(v.xz)*hzSun.y));
  float q=dot(v.xz/max(length(v.xz),1e-4),hzSun.xz); return c*T+(hz0+q*(hz1+q*hz2)+hz3*pow(.5+.5*q,24.))*(1.-T); }
#ifdef EC_SKY
uniform sampler2D ecSky, ecNoise; uniform float ecHaze; uniform vec4 ecCloud;
float cloudShade(vec2 p){ if(uClouds<=0.) return 1.; p-=uWindRun*2.2; vec2 q=(vec2(p.x,-p.y)+uSunDir.xz/max(uSunDir.y,.15)*4600.+ecCloud.xy)/32768.; float c=textureLod(ecNoise,q,1.).r*.74+textureLod(ecNoise,vec2(q.x*7.-q.y*2.,q.x*2.+q.y*7.),3.).a*.26; return 1.-.62*uClouds*smoothstep(ecCloud.z-.01,ecCloud.z+.11,c); }
vec3 ecHazeMix(vec3 c, vec3 v){ float d=length(v), t=exp(-d*ecHaze); vec2 h=normalize(v.xz+vec2(1e-5,0.)); float az=acos(clamp(dot(h,normalize(uSunDir.xz)),-1.,1.))/3.14159265; return mix(textureLod(ecSky,vec2((az*63.+.5)/64.,.5/48.),0.).rgb,c,t); }
#elif defined(SKY_SHADE)
uniform sampler2D skTex; uniform vec3 skX, skY; // floor .3: the light a cloud's own glow gives back
uniform sampler2D shGA; uniform highp sampler2DShadow shS0, shS1; uniform mat4 shM0, shM1; uniform vec4 shPk, shTx, shBoxA, shBoxB, shBoxC, shSun, shLamp; uniform vec2 shOrg, shNear, shEye;
float shFar(vec2 xz, vec4 box){ vec2 u=abs((xz-box.xy)*box.z), e=abs((xz-shEye)*box.z); return max(smoothstep(.44,.49,max(u.x,u.y)),smoothstep(.27,.365,max(e.x,e.y))); }   // how far a place is on the way out of a map of the shade: counted from the eye, so nothing shows when a map moves on
vec3 shGround(vec2 p){ vec2 xz=vec2(p.x+shOrg.x,-(p.y+shOrg.y)), a=(xz-shBoxA.xy)*shBoxA.z+.5, b=(xz-shBoxB.xy)*shBoxB.z+.5; float k=shFar(xz,shBoxA); vec3 m=vec3(1.); if(k<1.) m=textureLod(shGA,a*shPk.xy,0.).rgb; if(k>0.){ float f=shFar(xz,shBoxB); vec3 n=vec3(1.); if(f<1.) n=textureLod(shGA,vec2(shPk.x+b.x*shPk.z,b.y*shPk.w),0.).rgb; if(f>0.){ vec2 u=(xz-shBoxC.xy)*shBoxC.z; n=mix(n,max(abs(u.x),abs(u.y))<.498?textureLod(shGA,vec2(shPk.x+(u.x+.5)*shPk.z,(u.y+1.5)*shPk.w),0.).rgb:vec3(1.),f); } m=mix(m,n,k); } return m; }
float shLook(highp sampler2DShadow t, vec3 q, float r){ q.z-=r*(.35+.4*min(length(shSun.xz)/max(shSun.y,.02),6.)); float s=texture(t,q); s+=texture(t,q+vec3(r*.92,r*.38,0.)); s+=texture(t,q+vec3(-r*.38,r*.92,0.)); s+=texture(t,q+vec3(-r*.92,-r*.38,0.)); s+=texture(t,q+vec3(r*.38,-r*.92,0.)); return s*.2; }
float shSharp(vec3 w, float d, out float k){ k=1.; if(shTx.y<=0.) return 1.; float s=1., r=.10+d*.0009; vec3 b=(shM1*vec4(w,1.)).xyz; float e=max(abs(b.x-.5),abs(b.y-.5)); if(e<.497&&b.z<.999){ k=smoothstep(.45,.49,e); s=shLook(shS1,b,max(r,.75*shTx.y)*shTx.w); }
  if(shTx.x>0.){ vec3 a=(shM0*vec4(w,1.)).xyz; float f=max(abs(a.x-.5),abs(a.y-.5)); if(f<.495&&a.z<.999){ f=smoothstep(.44,.49,f); k*=f; s=mix(shLook(shS0,a,max(r,.75*shTx.x)*shTx.z),s,f); } } return s; }
float shGy=-1e5;      // the ground of the picture sets its own height here, for the straight edges
float sunGround(vec2 p){ if(shSun.w<.5) return 1.; vec3 m=shGround(p); float d=length(p-vec2(uCam.x,-uCam.z)); if(shGy>-9e4){ float k, s=shSharp(vec3(p.x+shOrg.x,shGy,-(p.y+shOrg.y)),length(vec3(d,uCam.y-shGy,0.)),k); m.r=mix(s,m.r,k); } vec2 q=mod(vec2(p.x+shOrg.x,-(p.y+shOrg.y)),4096.); float g=mix(smoothstep(.60,.74,vn(q/9.)*.62+vn(q/3.1+17.)*.38),.13,smoothstep(120.,420.,d)); return m.r*mix(mix(g,1.,m.g),1.,shNear.x*(1.-smoothstep(90.,160.,d))); }
float shLampOn(vec2 p){ if(shLamp.x<=0.) return 0.; vec2 xz=vec2(p.x+shOrg.x,-(p.y+shOrg.y)), a=(xz-shBoxA.xy)*shBoxA.z+.5, b=(xz-shBoxB.xy)*shBoxB.z+.5; float k=shFar(xz,shBoxA), m=0.; if(k<1.) m=textureLod(shGA,a*shPk.xy,0.).a*(1.-k); if(k>0.) m+=textureLod(shGA,vec2(shPk.x+b.x*shPk.z,b.y*shPk.w),0.).a*(1.-shFar(xz,shBoxB))*k; return m*shLamp.x; }
float openGround(vec2 p){ return shSun.w<.5?1.:shGround(p).b+shLampOn(p); }
float cloudShade0(vec2 p); float cloudShade(vec2 p){ return cloudShade0(p)*sunGround(p); }
float cloudShade0(vec2 p){ if(uClouds<=0.) return 1.; vec3 q=vec3(p,1.); vec2 u=vec2(dot(q,skX),dot(q,skY)), e=abs(u-.5); return 1.-uClouds*.58*(1.-mix(textureLod(skTex,u,0.).r,1.,smoothstep(.44,.5,max(e.x,e.y)))); }
#else
float cloudShade(vec2 p){ if(uClouds<=0.) return 1.; vec2 q=p-uWindRun*2.2; float c=fbm(q/2600.+3.)*.7+vn(q/900.+11.)*.3; return mix(1.,mix(.34,1.,smoothstep(.40,.56,c)),uClouds); }
#endif
vec3 airFog(vec3 c, vec3 wp){ if(uHazeOn>1.5) return c;
#ifdef EC_SKY
  return ecHazeMix(c,wp-uCam);
#endif
  if(uHazeOn>.5) return pageHaze(c,wp-uCam); float d=length(wp-uCam); float f=1.-exp(-pow(d*uFogDensity,1.25)); vec3 v=normalize(wp-uCam); float s=pow(max(dot(v,uSunDir),0.),8.); return mix(c,mix(uFogCol,uSunCol*.32,s*.55),f); }
// Clip-space helper used in place of viewMatrix*vec4(w,1.): works from the eye, so nothing shivers far from the map's zero, wherever the page keeps its origin
vec4 gcView(vec3 w){ return vec4(mat3(viewMatrix)*((w-uCam)-uCamLo),1.); }
// Leaf light: wrapped diffuse + light through the leaf + soft sky. n faces the viewer. ao 0..1, sh = sun visibility 0..1
// rain darkens, frost greys, snow lies on what faces up
// under snow the green goes: winter prairie is straw, rust and grey
vec3 weather(vec3 a, float up){ a*=1.-.28*uWet; a=mix(a,dot(a,vec3(.3,.55,.15))*vec3(1.55,1.10,.62),uSnow*.7); a=mix(a,vec3(.56,.60,.64),uFrost*.40); return mix(a,vec3(.80,.83,.87),uSnow*smoothstep(.05,.75,up)*.92); }
// The same for upright and hard things (stalks, reeds, stones, wood): snow caps what faces up, clings to the windward side in ragged strips, frost sits everywhere. grip 0..1 = how well it holds. wp in feet
vec3 weatherHard(vec3 a, vec3 n, vec3 wp, float grip){ if(uWet+uFrost+uSnow<=0.) return a; a*=1.-mix(.42,.30,grip)*uWet; a=mix(a,vec3(.60,.64,.68),uFrost*mix(.30,.50,grip)*(.75+.25*n.y)); if(uSnow<=0.) return a;
  vec2 w=uGustDir; float side=dot(n,vec3(-w.x,0.,w.y)), r=vn(vec2(wp.x-wp.z,wp.y*2.3)*5.)*.65+vn(vec2(wp.x+wp.z,wp.y)*21.)*.35, cap=smoothstep(.28,.50,n.y*.85+(r-.5)*.5+(uSnow-.6)*.35), cling=grip*.75*smoothstep(.40,.60,side*.55+r*.62-(1.-uSnow)*.3);
  return mix(a,vec3(.80,.83,.87),max(cap,cling)*min(1.,uSnow*1.6)*.95); }
// Grass stands up through snow: straw above, white between the tufts and in heaps on the matted ones. t 0 deep in the tuft .. 1 tips
vec3 weatherGrass(vec3 a, vec3 wp, float t){ if(uWet+uFrost+uSnow<=0.) return a; a=weather(a,-1.); vec2 p=vec2(wp.x,-wp.z); float r=vn(p*.11)*.5+vn(p*.55)*.5;
  return mix(a,vec3(.80,.83,.87),uSnow*clamp(smoothstep(.30,.80,r+.12)*mix(.95,.38,t)+.10,0.,.9)); }
float litThru(){ return (1.-.25*uWet)*(1.-.5*uFrost)*(1.-.8*uSnow); }
vec3 bareLight(vec3 alb, vec3 trans, vec3 n, vec3 wp, float ao, float sh){ vec3 v=normalize(uCam-wp); float nl=dot(n,uSunDir);
  float dif=max(0.,(nl+.35)/1.35), back=max(0.,(-nl+.45)/1.45), thru=back*(.45+1.1*pow(max(dot(-v,uSunDir),0.),4.));
  vec3 h=normalize(v+uSunDir); float sp=pow(max(dot(n,h),0.),26.)*.10;
  vec3 amb=mix(uBounceCol,uSkyCol,n.y*.5+.5);
#ifdef SKY_SHADE
  amb*=openGround(vec2(wp.x,-wp.z));
#endif
  return alb*(uSunCol*dif*sh*.8+amb*ao)+trans*uSunCol*thru*sh*mix(.45,1.,ao)+uSunCol*sp*sh*ao; }
vec3 leafLight(vec3 alb, vec3 trans, vec3 n, vec3 wp, float ao, float sh){ if(uWet+uFrost+uSnow>0.){ alb=weather(alb,n.y); trans*=litThru(); } return bareLight(alb,trans,n,wp,ao,sh); }
`;

/* ============ Working out the field ========================================================================================= */
// Fills one block of the land windows with plain numbers. No three.js here, so a worker can run it too (worker: `if (m.task === 'field') { const a = fillBlock(land, m); post({job, data: a}, [a.buffer]) }`).
// land = { height, ground, water, wear?, canopy?, pasture?, work?, sample? } in feet; work(x, y, cell, o) sets o.kind, o.dir (radians), o.d (feet inside the edge, negative outside). The rest in feet; the last four also get the cell size, so they may answer roughly for wide cells. job = { cell, i0, j0, ni, nj, gx, gy }: block of cells, its corner, and the feet to add to reach the land's own coordinates.
// -> Float32Array(ni*nj*12): per cell  h wet sand shelter | feet to water, level, flow, wear | canopy pasture worked-ground, feet inside its edge (see WORK in "Field around the eye")
function blockFiller(land, { cell, i0, j0, ni, nj, gx = 0, gy = 0 }) {
  const out = new Float32Array(ni * nj * 12), S = { bend: 0 }, zero = () => 0, wear = land.wear || zero, canopy = land.canopy || zero, pasture = land.pasture || zero, K = { kind: 0, dir: 0, d: 0 }, lim = Math.max(8, cell);
  // worked ground: gravel is bare; under a crop nothing wild grows (pasture .93 keeps flowers, weeds and stones off), soil shows between corn rows and all over a plowed field
  const till = land.work ? (x, y, k) => { K.kind = 0; land.work(x, y, cell, K); if (!K.kind) { out[k + 11] = -.6 * lim; return; } const h = Math.max(1.5, cell / 2), t = Math.min(1, Math.max(0, (K.d + h) / (2 * h))), a = t * t * (3 - 2 * t); out[k + 10] = K.kind + ((K.dir / Math.PI % 1 + 1) % 1) * .96; out[k + 11] = Math.max(-lim, Math.min(lim, K.d)); if (K.kind > 10) out[k + 7] = Math.max(out[k + 7], a); else { out[k + 9] += (.93 - out[k + 9]) * a; if (K.kind === 5 || K.kind === 1) out[k + 7] = Math.max(out[k + 7], a * (K.kind === 5 ? .95 : .56)); } } : () => {};
  const ask = (x, y, k, far) => { if (land.sample) { const g = land.sample(x, y, cell > 2 ? cell : 0, S); out[k] = S.h; out[k + 1] = g.wet; out[k + 2] = g.sand; out[k + 3] = g.shelter; out[k + 4] = g.d; out[k + 5] = g.level; out[k + 6] = g.flow; if (cell >= 32 && g.d < 6 && !(g.lake > .5) && !(g.man > .3) && land.ribbons?.(x, y)) { out[k + 4] = 6; out[k] = Math.max(out[k], g.level + 1.5); } /* cells wider than a river show its bank; the river itself is drawn by water.js, Rivers from afar */ } else { const g = land.ground(x, y), w = land.water(x, y); out[k] = land.height(x, y); out[k + 1] = g.wet; out[k + 2] = g.sand; out[k + 3] = g.shelter; out[k + 4] = w.d; out[k + 5] = w.level; out[k + 6] = g.flow; }
    out[k + 7] = wear(x, y, cell); out[k + 8] = canopy(x, y, cell); out[k + 9] = pasture(x, y, cell); till(x, y, k); };
  let n = 0; const total = ni * nj;
  if (land.sample) return { out, step(until) { for (; n < total; n++) { if (!(n & 7) && performance.now() > until) return false; const i = n % ni, j = (n - i) / ni; ask((i0 + i + .5) * cell + gx, (j0 + j + .5) * cell + gy, n * 12); } return true; } };
  // height, wear and tree cover for every cell; the slow, smooth facts from a wider lattice, except beside water
  const Q = cell < 8 ? 8 : cell < 64 ? 4 : 2, NEAR = 12 + Q * cell, a0 = Math.floor(i0 / Q), b0 = Math.floor(j0 / Q), aw = Math.floor((i0 + ni - 1) / Q) - a0 + 2, bw = Math.floor((j0 + nj - 1) / Q) - b0 + 2, L = new Float32Array(aw * bw * 9); let m = 0;
  return { out, step(until) {
    for (; m < aw * bw; m++) { if (performance.now() > until) return false; const x = (a0 + m % aw) * Q * cell + gx, y = (b0 + Math.floor(m / aw)) * Q * cell + gy, g = land.ground(x, y), w = land.water(x, y), k = m * 9; L[k] = g.wet; L[k + 1] = g.sand; L[k + 2] = g.shelter; L[k + 3] = w.d; L[k + 4] = w.level; L[k + 5] = g.flow; L[k + 6] = canopy(x, y, cell); L[k + 7] = pasture(x, y, cell); }
    for (; n < total; n++) { if (!(n & 7) && performance.now() > until) return false; const i = n % ni, j = (n - i) / ni, u = (i0 + i + .5) / Q - a0, v = (j0 + j + .5) / Q - b0, a = Math.floor(u), b = Math.floor(v), fx = u - a, fy = v - b, p = (b * aw + a) * 9, q = p + aw * 9, k = n * 12, x = (i0 + i + .5) * cell + gx, y = (j0 + j + .5) * cell + gy;
      const T = o => (L[p + o] * (1 - fx) + L[p + 9 + o] * fx) * (1 - fy) + (L[q + o] * (1 - fx) + L[q + 9 + o] * fx) * fy; let d = T(3), lev = T(4);
      if (Math.min(L[p + 3], L[p + 12], L[q + 3], L[q + 12]) < NEAR && cell < 64) { const w = land.water(x, y); d = w.d; lev = w.level; }
      out[k] = land.height(x, y); out[k + 1] = T(0); out[k + 2] = T(1); out[k + 3] = T(2); out[k + 4] = d; out[k + 5] = lev; out[k + 6] = T(5); out[k + 7] = wear(x, y, cell); out[k + 8] = land.canopy ? canopy(x, y, cell) : 0; out[k + 9] = T(7); till(x, y, k); }
    return true; } };
}
function fillBlock(land, job) { const f = blockFiller(land, job); f.step(Infinity); return f.out; }

/* ============ Field around the eye ========================================================================================== */
// The land around the camera as GPU textures, filled from the land API. Three nested wrap-around windows.
const N = 256, CELLS = [2, 8, 64];
class Field {
  constructor(land, wear = null) { // wear(x,y) -> 0..1 trampled bare; land.canopy(x,y) -> 0..1 tree cover overhead (optional)
    this.land = land; this.wear = wear || land.wear || (() => 0); this.canopy = land.canopy || (() => 0); this.pasture = land.pasture || (() => 0); this.work = land.work || null; // pasture(x,y) 0..1: grazed farm land with the Old World grasses settlers brought
    this.opt = {}; this.gx = this.gy = 0; this.era = 0; this.src = null; this.ms = 0; this.high = 0; // gx, gy: feet to add to our map frame to reach the land's coordinates
    this.lv = CELLS.map(cell => { const mk = () => { const t = new THREE.DataTexture(new Float32Array(N * N * 12), N, N * 3, THREE.RGBAFormat, THREE.FloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.NearestFilter; return t; };
      return { cell, a: mk(), cx: null, cy: null, H: N / 2, worked: 0 }; }); // H: half the window in cells; the widest one may be made smaller (128 or 64) when far land is drawn by someone else
    // sun visibility (hills shading hills) and ground normals, worked out once per camera step on the GPU instead of in every vertex
    this.renderer = null; this.rt = new THREE.WebGLRenderTarget(N, N * 3, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); this.stale = 7; this.sun = new THREE.Vector3();
    this.uniforms = { uWork: { value: 0 }, uFS: { value: this.rt.texture }, uFc: { value: this.lv.map(() => new THREE.Vector4()) } };
    this.lv.forEach((l, i) => { this.uniforms['uFA' + i] = { value: l.a }; });
  }
  bake() { const R = this.renderer; if (!R) return; const d = env.uSunDir.value; if (d.distanceToSquared(this.sun) > 1e-5) { this.sun.copy(d); this.stale = 7; } if (!this.stale) return;
    if (!this.quad) { const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uFc: this.uniforms.uFc, uFA0: this.uniforms.uFA0, uFA1: this.uniforms.uFA1, uFA2: this.uniforms.uFA2, uSunDir: env.uSunDir }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: BAKE });
      this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), m); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera(); }
    const old = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; this.rt.scissorTest = true;
    for (let k = 0; k < 3; k++) if (this.stale >> k & 1) { this.rt.scissor.set(0, k * N, N, N); R.setRenderTarget(this.rt); R.render(this.qs, this.qc); } R.setRenderTarget(old); R.autoClear = ac; this.stale = 0; }
  // ---- keeping the windows filled. A window moves 8 cells at a time. The new strip replaces the old one on the far rim, which every reader has already faded out, and it goes in all at once.
  // Without options everything is worked out at once (small, cheap lands). opt.budget = ms a frame to spend here; opt.task(job) = hand a block to a worker: a promise of its numbers, null when busy, undefined when there is none.
  job(l, i0, j0, ni, nj) { return { task: 'field', cell: l.cell, i0, j0, ni, nj, gx: this.gx, gy: this.gy }; }
  source() { const L = this.land; return this.src ||= { height: L.height, ground: L.ground, water: L.water, sample: L.sample, wear: (x, y, c) => this.wear(x, y, c), canopy: this.canopy, pasture: this.pasture, work: this.work }; }
  write(l, i0, j0, ni, nj, out) { const A = l.a.image.data, R = N * N * 4; for (let j = 0, s = 0; j < nj; j++) { const r = (((j0 + j) % N + N) % N) * N; for (let i = 0; i < ni; i++, s += 12) { const k = (r + ((i0 + i) % N + N) % N) * 4; l.worked += (out[s + 10] > 0) - (A[k + 2 * R + 2] > 0); for (let q = 0; q < 4; q++) { A[k + q] = out[s + q]; A[k + R + q] = out[s + 4 + q]; A[k + 2 * R + q] = out[s + 8 + q]; } } } this.uniforms.uWork.value = this.lv.some(q => q.worked > 0) ? 1 : 0; }
  /** Send only the changed cells to the graphics card. Falls back to three's own full upload when the texture is not there yet. */
  send(l, i0, j0, ni, nj) { const t = l.a, P = this.renderer?.properties.get(t), gl = this.renderer?.getContext(); if (!P?.__webglTexture || P.__version !== t.version) { t.needsUpdate = true; return; }
    this.renderer.state.bindTexture(gl.TEXTURE_2D, P.__webglTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, N);
    const spans = (a, n) => { const s = ((a % N) + N) % N; return n >= N ? [[0, N]] : s + n > N ? [[s, N - s], [0, s + n - N]] : [[s, n]]; };
    for (const [x, w] of spans(i0, ni)) for (const [y, h] of spans(j0, nj)) for (let b = 0; b < 3; b++) { const yy = b * N + y; gl.texSubImage2D(gl.TEXTURE_2D, 0, x, yy, w, h, gl.RGBA, gl.FLOAT, t.image.data, (yy * N + x) * 4); }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); t.version++; P.__version = t.version; }
  settle(l, li, cx, cy) { l.cx = cx; l.cy = cy; this.uniforms.uFc.value[li].set(cx * l.cell, cy * l.cell, l.cell, l.H * l.cell); this.stale |= li === 2 ? 7 : li === 1 ? 3 : 1; }
  whole(l, li, cx, cy) { const H = l.H, f = blockFiller(this.source(), this.job(l, cx - H, cy - H, 2 * H, 2 * H)); f.step(Infinity); this.write(l, cx - H, cy - H, 2 * H, 2 * H, f.out); l.a.needsUpdate = true; l.work = null; this.settle(l, li, cx, cy); }
  update(x, y) { // call every frame with the camera's map position
    const S = 8, t0 = performance.now(), { budget, task } = this.opt, until = budget ? t0 + budget * (this.high > 600 ? 1.6 : 1) : Infinity;
    // the widest window first: it is due least often, and behind the near ones it never got its turn in fast flight
    for (const li of budget ? [2, 1, 0] : [0, 1, 2]) { const l = this.lv[li], H = l.H, cx = Math.round(x / l.cell / S) * S, cy = Math.round(y / l.cell / S) * S;
      // a near window that was left behind is switched off (the next wider one shows) and made anew a little at a time, never in one freeze; from high up it is not needed at all
      if (budget && li < 2 && l.cx !== null) { const up = this.high > l.cell * 220; if (up || l.anew || Math.max(Math.abs(cx - l.cx), Math.abs(cy - l.cy)) > H * .6) { l.work = null; if (!l.anew) { l.anew = {}; this.uniforms.uFc.value[li].set(1e9, 1e9, l.cell, H * l.cell); }
          if (up) { l.anew.f = null; continue; } const a = l.anew; if (!a.f || Math.max(Math.abs(cx - a.cx), Math.abs(cy - a.cy)) > H * .5 || a.gx !== this.gx || a.gy !== this.gy) Object.assign(a, { cx, cy, gx: this.gx, gy: this.gy, f: blockFiller(this.source(), this.job(l, cx - H, cy - H, 2 * H, 2 * H)) });
          if (!a.f.step(Math.max(until, performance.now() + 5))) continue; this.write(l, a.cx - H, a.cy - H, 2 * H, 2 * H, a.f.out); l.a.needsUpdate = true; l.anew = null; this.settle(l, li, a.cx, a.cy); continue; } }
      if (l.cx === null || Math.max(Math.abs(cx - l.cx), Math.abs(cy - l.cy)) >= H) { this.whole(l, li, cx, cy); continue; } // arrived somewhere new without prepare()
      for (let guard = 0; guard < 64; guard++) { let w = l.work;
        if (!w) { const dx = cx - l.cx, dy = cy - l.cy; if (!dx && !dy) break; const alongX = Math.abs(dx) >= Math.abs(dy), s = Math.sign(alongX ? dx : dy) * S, nx = l.cx + (alongX ? s : 0), ny = l.cy + (alongX ? 0 : s);
          w = l.work = { nx, ny, i0: alongX ? (s > 0 ? nx + H - S : nx - H) : nx - H, j0: alongX ? ny - H : (s > 0 ? ny + H - S : ny - H), ni: alongX ? S : 2 * H, nj: alongX ? 2 * H : S, out: null, f: null, sent: false, waited: 0 };
        }
        if (!w.out && !w.sent && task) { const p = task(this.job(l, w.i0, w.j0, w.ni, w.nj)); if (p) { w.sent = true; const era = this.era; p.then(o => { if (era !== this.era) return; if (o) w.out = o; else w.sent = false; }); } else if (p === null && ++w.waited < 20) break; }
        if (w.sent && !w.out) break;
        if (!w.out) { w.f ||= blockFiller(this.source(), this.job(l, w.i0, w.j0, w.ni, w.nj)); if (!w.f.step(until + (Math.max(Math.abs(cx - l.cx), Math.abs(cy - l.cy)) > H * .2 ? 4 : 0))) break; w.out = w.f.out; }
        this.write(l, w.i0, w.j0, w.ni, w.nj, w.out); this.send(l, w.i0, w.j0, w.ni, w.nj); l.work = null; this.settle(l, li, w.nx, w.ny); if (performance.now() > until + (Math.max(Math.abs(cx - l.cx), Math.abs(cy - l.cy)) > H * .2 ? 4 : 0)) break; } }      // left behind by a fast car: a little longer, before the window has to be made anew
    this.bake(); this.ms = performance.now() - t0; }
  /** Work out all three windows round a far-off place before going there: in workers if there are any, otherwise a little at a time. Resolves to a function that switches over; call it in the frame that moves the camera. */
  async prepare(x, y, onProgress, hold = null /* kept() of js/keep.js, for the start */) { const S = 8, { task } = this.opt, one = task ? f => f() : (q => f => q = q.then(f))(Promise.resolve()), B = 32, era = this.era, done = []; let n = 0; const land = this.source(), total = this.lv.reduce((s, l) => s + 2 * l.H / B, 0);
    const block = async (l, i0, j0) => { const job = this.job(l, i0, j0, 2 * l.H, B); for (let k = 0; task && k < 400; k++) { const p = task(job); if (p === undefined) break; const o = p && await p; if (o) return o; await new Promise(r => setTimeout(r, 12)); } const f = blockFiller(land, job); while (!f.step(performance.now() + 24)) await new Promise(r => setTimeout(r)); return f.out; };
    await Promise.all(this.lv.flatMap((l, li) => { const cx = Math.round(x / l.cell / S) * S, cy = Math.round(y / l.cell / S) * S; done[li] = { cx, cy, parts: [] }; return Array.from({ length: 2 * l.H / B }, async (_, k) => { const j0 = cy - l.H + k * B; done[li].parts[k] = [j0, await one(() => hold ? hold(`ground ${li} ${k}`, `${cx} ${j0} ${this.gx} ${this.gy}`, () => block(l, cx - l.H, j0)) : block(l, cx - l.H, j0))]; onProgress?.(++n / total); }); }));
    return () => { if (era !== this.era) return false; this.lv.forEach((l, li) => { const d = done[li]; for (const [j0, o] of d.parts) this.write(l, d.cx - l.H, j0, 2 * l.H, B, o); l.a.needsUpdate = true; l.work = l.anew = null; this.settle(l, li, d.cx, d.cy); }); return true; }; }
  /** The land has changed: work its numbers out anew, a little in every picture, and put them in when a window is through. Meanwhile the old ones stay and the windows go on moving (what comes in at their rim is new already).
   *  near: [[x, y, feet], ...] where it changed, null = anywhere; fast: behind a curtain, as quick as it goes. Asked again while it runs, it starts once more afterwards. */
  again(near = null, { fast = false, tell } = {}) { const all = this.due ? this.due.all : false; this.due = { all: all || !near, near: [...(this.due?.near || []), ...(near || [])], fast: fast || this.due?.fast, tell }; return this.busy ||= (async () => { const B = 32;
      while (this.due) { const { all, near, fast, tell } = this.due; this.due = null; const gx = this.gx, gy = this.gy, land = this.source(), list = [];
        for (const l of this.lv) if (l.cx !== null) for (let j = l.cy - l.H; j < l.cy + l.H; j += B) for (let i = l.cx - l.H; i < l.cx + l.H; i += B) { const c = l.cell, x0 = i * c + gx, y0 = j * c + gy, x1 = x0 + B * c, y1 = y0 + B * c; if (all || near.some(([x, y, r]) => x > x0 - r && x < x1 + r && y > y0 - r && y < y1 + r)) list.push([l, i, j]); }
        const pause = fast ? () => new Promise(r => setTimeout(r)) : () => new Promise(r => requestAnimationFrame(() => setTimeout(r))), ms = fast ? 30 : 4; let done = [], until = performance.now() + ms, n = 0;
        for (const [l, i, j] of list) { const f = blockFiller(land, this.job(l, i, j, B, B)); while (!f.step(until)) { await pause(); until = performance.now() + ms; } done.push([l, i, j, f.out]); tell?.(++n / list.length); if (list[n]?.[0] !== l) { if (gx === this.gx && gy === this.gy && l.cx !== null) this.patch(l, done, B); done = []; } } }
      this.busy = null; })(); }
  /** new numbers for the cells that are still inside the window */
  patch(l, blocks, B) { const A = l.a.image.data, R = N * N * 4, x0 = l.cx - l.H, x1 = l.cx + l.H, y0 = l.cy - l.H, y1 = l.cy + l.H; for (const [, i0, j0, out] of blocks) for (let b = 0, s = 0; b < B; b++) for (let a = 0; a < B; a++, s += 12) { const i = i0 + a, j = j0 + b; if (i < x0 || i >= x1 || j < y0 || j >= y1) continue; const k = (((j % N + N) % N) * N + (i % N + N) % N) * 4; l.worked += (out[s + 10] > 0) - (A[k + 2 * R + 2] > 0); for (let q = 0; q < 4; q++) { A[k + q] = out[s + q]; A[k + R + q] = out[s + 4 + q]; A[k + 2 * R + q] = out[s + 8 + q]; } }
    this.uniforms.uWork.value = this.lv.some(q => q.worked > 0) ? 1 : 0; l.a.needsUpdate = true; const li = this.lv.indexOf(l); this.stale |= li === 2 ? 7 : li === 1 ? 3 : 1; }
  refresh() { this.era++; this.lv.forEach(l => { l.cx = l.cy = l.work = l.anew = null; }); } // after the land or wear changes
}
const BAKE = /* glsl */`precision highp float; precision highp int; uniform vec3 uSunDir; uniform vec4 uFc[3]; uniform highp sampler2D uFA0,uFA1,uFA2;
float T(highp sampler2D t, vec2 g){ vec2 b=floor(g-.5), f=g-.5-b; ivec2 i=ivec2(mod(b,256.)), j=ivec2(mod(b+1.,256.)); return mix(mix(texelFetch(t,i,0).x,texelFetch(t,ivec2(j.x,i.y),0).x,f.x),mix(texelFetch(t,ivec2(i.x,j.y),0).x,texelFetch(t,j,0).x,f.x),f.y); }
bool in_(int l, vec2 p){ vec2 d=abs(p-uFc[l].xy); return max(d.x,d.y)<uFc[l].w-uFc[l].z*2.; }
float H(vec2 p){ return in_(0,p)?T(uFA0,p/uFc[0].z):in_(1,p)?T(uFA1,p/uFc[1].z):T(uFA2,p/uFc[2].z); }
float HL(int l, vec2 p){ return l==0?T(uFA0,p/uFc[0].z):l==1?T(uFA1,p/uFc[1].z):T(uFA2,p/uFc[2].z); }
void main(){ int l=int(gl_FragCoord.y/256.); vec4 F=l==0?uFc[0]:l==1?uFc[1]:uFc[2]; vec2 px=vec2(gl_FragCoord.x-.5,mod(gl_FragCoord.y,256.)-.5), g=px+256.*floor((F.xy/F.z-px)/256.+.5), p=(g+.5)*F.z; float c=F.z, h=HL(l,p);
  vec3 n=normalize(vec3(HL(l,p-vec2(c,0))-HL(l,p+vec2(c,0)),2.*c,HL(l,p+vec2(0,c))-HL(l,p-vec2(0,c)))); vec2 d=vec2(uSunDir.x,-uSunDir.z); float s=1.,t=30.;
  for(int i=0;i<9;i++){ s=min(s,smoothstep(-t*.03-1.,t*.03,h+uSunDir.y*t+1.5-H(p+d*t))); t*=1.7; } gl_FragColor=vec4(s,n.x,n.z,1.); }`;
const FIELD_GLSL = /* glsl */`
uniform vec4 uFc[3]; uniform highp sampler2D uFA0,uFA1,uFA2,uFS;
struct Fld { float h, wet, sand, shelter, wd, wl, flow, wear, canopy, pasture; };
vec4 fTex(highp sampler2D t, vec2 g, int row){ vec2 b=floor(g-.5), f=g-.5-b; ivec2 o=ivec2(0,row*256), i=ivec2(mod(b,256.))+o, j=ivec2(mod(b+1.,256.))+o; return mix(mix(texelFetch(t,i,0),texelFetch(t,ivec2(j.x,i.y),0),f.x),mix(texelFetch(t,ivec2(i.x,j.y),0),texelFetch(t,j,0),f.x),f.y); }
float fIn(int l, vec2 p){ vec2 d=abs(p-uFc[l].xy); return 1.-smoothstep(.78,.93,max(d.x,d.y)/uFc[l].w); } // 1 inside level l, fades at its rim
vec4 fRow(vec2 p, int r){ float k=fIn(0,p); if(k>=1.) return fTex(uFA0,p/uFc[0].z,r); float m=fIn(1,p); vec4 o; if(m>=1.) o=fTex(uFA1,p/uFc[1].z,r); else { o=fTex(uFA2,p/uFc[2].z,r); if(m>0.) o=mix(o,fTex(uFA1,p/uFc[1].z,r),m); } return k>0.?mix(o,fTex(uFA0,p/uFc[0].z,r),k):o; }
vec4 fA(vec2 p){ return fRow(p,0); }
vec4 fB(vec2 p){ return fRow(p,1); }
float fCanopy(vec2 p){ return fRow(p,2).x; }
float fH(vec2 p){ return fA(p).x; }
Fld fld(vec2 p){ vec4 a=fA(p), b=fB(p), c=fRow(p,2); return Fld(a.x,a.y,a.z,a.w,b.x,b.y,b.z,b.w,c.x,c.y); }
// WORK, ground that people work or cover: x = kind (0 none, 1 corn, 2 wheat, 3 hay, 4 stubble, 5 plowed, 11 ballast, 12 cinder, 13 broken stone), y = direction of its rows, z = feet inside its edge, negative outside. uWork = 0 when there is none in any window
uniform float uWork;
vec3 wTex(highp sampler2D t, vec2 g){ vec2 b=floor(g-.5), f=g-.5-b; float k=0., w=0., d=0.; for(int n=0;n<4;n++){ vec2 o=vec2(float(n&1),float(n>>1)), q=texelFetch(t,ivec2(mod(b+o,256.))+ivec2(0,512),0).zw; float a=(o.x>.5?f.x:1.-f.x)*(o.y>.5?f.y:1.-f.y); d+=q.y*a; if(q.x>.5&&a>w){ w=a; k=q.x; } } return k>.5?vec3(floor(k),fract(k)*3.2725,d):vec3(0.,0.,-40.); }
vec3 fWork(vec2 p){ if(uWork<.5) return vec3(0.,0.,-40.); if(fIn(0,p)>.5) return wTex(uFA0,p/uFc[0].z); if(fIn(1,p)>.5) return wTex(uFA1,p/uFc[1].z); return wTex(uFA2,p/uFc[2].z); }
// feet inside a crop's edge, a little ragged as sowing and mowing leave it; the colours of the crops when they are ripe
float cropEdge(vec2 p, float d){ return d+(vn(p*.21+5.)-.5)*3.+(vn(p*.9)-.5)*1.4; }
${CROPS}
// x = sun visibility over hills, yz = ground normal x and z (three.js axes)
vec3 fS(vec2 p){ float k=fIn(0,p); if(k>=1.) return fTex(uFS,p/uFc[0].z,0).xyz; float m=fIn(1,p); vec3 o; if(m>=1.) o=fTex(uFS,p/uFc[1].z,1).xyz; else { o=fTex(uFS,p/uFc[2].z,2).xyz; if(m>0.) o=mix(o,fTex(uFS,p/uFc[1].z,1).xyz,m); } return k>0.?mix(o,fTex(uFS,p/uFc[0].z,0).xyz,k):o; }
vec3 fN(vec2 p){ vec2 n=fS(p).yz; return vec3(n.x,sqrt(max(0.,1.-dot(n,n))),n.y); }
float sunVis(vec2 p, float z){ return fS(p).x*cloudShade(p); } // hills and clouds; needs ENV_GLSL first
// Light through leaves overhead: 1 in the open, moving soft-edged sun patches under canopy c. Multiply sunVis by this. Pass height z above map zero.
float dapple(vec2 p, float z, float c){ if(c<.01) return 1.; vec2 q=p-vec2(uSunDir.x,-uSunDir.z)/max(uSunDir.y,.15)*z*.0+windAt(p)*.35*sin(uTime*.9+p.x*.2); float n=fbm(q*.42)*.65+vn(q*1.7+9.)*.35; float t=mix(.0,.63,c); return mix(1.,smoothstep(t-.13,t+.10,n)*.94+.06,smoothstep(0.,.25,c)); }
`;

/* ============ What grows where ============================================================================================== */
// What grows where on the land around Chicago, about 1790. JS and GLSL twins; test with `node rules/test.mjs`. Reasons and sources: EVIDENCE.md
// ground g: {wet, sand, shelter, flow, slope} 0..1 (slope = rise over run; optional g.wear, and g.level = feet of the nearest water's surface, pass land.water(x,y).level so inland river sand is not taken for lake dunes), d = feet to water's edge (negative in water), depth = feet of water (0 on land), canopy 0..1, pasture 0..1
// wet, read as summer water table: .15 deeper than 6 ft | .35 mesic, 1-6 ft | .63 wet prairie, within 1 ft | .74 sedge meadow, 0-6 in, wet all spring | .82+ marsh, standing water
const COMMUNITIES = ['foredune', 'sandPrairie', 'dryPrairie', 'mesicPrairie', 'wetPrairie', 'sedgeMeadow', 'marsh', 'aquatic', 'savanna', 'woodland', 'pasture'];
//                    foredune sandPr dry  mesic wet  sedge marsh aquat savan wood pasture
const BARE = [.60, .28, .12, .04, .03, .08, .22, 1, .08, .10, .07];   // share of soil or sand seen between plants and litter in July
const LUSH = [.72, .74, .82, 1.0, 1.14, 1.08, 1.18, 1, .92, .80, .72]; // vigour, 1 = good mesic prairie
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
const st = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
/** wetness the plants feel: damper in drainage lines and on low banks. Dry bluffs and sand gain nothing. */
function plantWet(g, d) { const w = g.wet, clay = 1 - st(.45, .8, g.sand);
  return cl(w + .08 * st(.3, .8, g.flow) * st(.22, .4, w) * clay + .13 * (1 - st(4, 30, d)) * st(.42, .56, w) * clay, 0, 1); }
/** optional: slope aspect. n = land.normal (map axes). South-west slopes lose water, north-east slopes keep it. Use as {...g, wet: siteWet(g.wet, n)} */
function siteWet(wet, n) { const a = -(n[0] + n[1]) * .7071; return cl(wet - (a > 0 ? .30 : .16) * a * (1 - st(.5, .65, wet)), 0, 1); }
function communities(g, d, depth, canopy = 0, pasture = 0) { // -> array of 11 weights, sum 1 on land
  const sand = st(.45, .8, g.sand), r = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  if (depth > 0) { const calm = 1 - sand; r[6] = (1 - st(2, 3.5, depth)) * calm; r[7] = st(2, 3.5, depth) * (1 - st(6, 8, depth)) * calm; return r; } // surf on the sandy lake shore grows nothing
  const w = plantWet(g, d), a = st(.2, .3, w), b = st(.46, .56, w), c = st(.66, .73, w), e = st(.77, .83, w);
  const shade = Math.max(st(.45, .8, g.shelter) * .6, st(.08, .35, canopy)), wood = st(.35, .65, canopy);
  const lake = 1 - st(3, 8, g.level ?? 1), dune = sand * lake * Math.max((1 - st(.25, .42, w)) * (1 - st(150, 450, d)), 1 - st(40, 110, d)), sp = Math.max(0, sand * (1 - st(.36, .5, w)) - dune), rest = 1 - dune - sp;
  const up = (1 - b) * rest, wp = b * (1 - c) * rest, sm = c * (1 - e) * rest, ma = e * rest;
  r[0] = dune * (1 - wood); r[1] = sp * (1 - shade * .7); r[2] = up * (1 - a) * (1 - shade); r[3] = up * a * (1 - shade);
  r[4] = wp * (1 - shade * .7); r[5] = sm * (1 - wood * .6); r[6] = ma;
  r[8] = (up * shade + sp * shade * .7) * (1 - wood) + wp * shade * .7 * (1 - wood); r[9] = (up * shade + sp * shade * .7 + wp * shade * .7) * wood + sm * wood * .6 + dune * wood;
  for (let i = 0; i < 10; i++) r[i] *= 1 - pasture; r[10] = pasture; return r; }
/** share of soil showing, 0..1. Reads g.slope and g.wear when present */
function bareness(g, d, depth, canopy = 0, pasture = 0) { const r = communities(g, d, depth, canopy, pasture); let s = 0, n = 0; for (let i = 0; i < 11; i++) { s += r[i] * BARE[i]; n += r[i]; }
  if (depth > 0) return mix(1, s, cl(n, 0, 1));
  const sand = st(.45, .8, g.sand), slope = g.slope || 0; s = Math.max(s / Math.max(n, .001), sand * (1 - st(3, 8, g.level ?? 1)) * (1 - st(45, 130, d))); // swept beach
  s = mix(s, 1, st(mix(.35, .28, sand), mix(.9, .62, sand), slope) * .85); s = mix(s, 1, .7 * st(.55, .9, g.flow) * st(.06, .25, slope)); // steep faces, gully floors
  return mix(s, 1, st(.2, .8, g.wear || 0)); }
/** vigour multiplier .6..1.3 for height and density */
function lushness(g, d, depth, canopy = 0, pasture = 0) { const r = communities(g, d, depth, canopy, pasture); let s = 0, n = 0; for (let i = 0; i < 11; i++) { s += r[i] * LUSH[i]; n += r[i]; } if (n < .001) return 1; s /= n;
  if (depth > 0) return s; const sand = st(.45, .8, g.sand);
  s += .20 * st(.15, .6, g.flow) * (1 - sand) * (1 - st(.6, .75, g.wet)) + .08 * (1 - st(5, 60, d)) * (1 - sand) - .30 * st(.15, .6, g.slope || 0) - .10 * st(.5, .9, canopy); return cl(s, .6, 1.3); }
const arr = a => a.map((v, i) => `if(i==${i}) return ${v.toFixed(3)};`).join(' ');
const RULES_GLSL = /* glsl */`
#define C_FOREDUNE 0
#define C_SANDPR 1
#define C_DRYPR 2
#define C_MESIC 3
#define C_WETPR 4
#define C_SEDGE 5
#define C_MARSH 6
#define C_AQUATIC 7
#define C_SAVANNA 8
#define C_WOOD 9
#define C_PASTURE 10
float band4(float a,float b,float c,float e,float w){ return smoothstep(a,b,w)*(1.-smoothstep(c,e,w)); }
float rBare(int i){ ${arr(BARE)} return 0.; }
float rLush(int i){ ${arr(LUSH)} return 1.; }
float rDepth(Fld f){ return f.wd<0.?max(0.,f.wl-f.h):0.; }
float plantWet(Fld f){ float w=f.wet, clay=1.-smoothstep(.45,.8,f.sand);
  return clamp(w+.08*smoothstep(.3,.8,f.flow)*smoothstep(.22,.4,w)*clay+.13*(1.-smoothstep(4.,30.,f.wd))*smoothstep(.42,.56,w)*clay,0.,1.); }
// optional slope aspect, n = fN(p) (three.js axes): f.wet=siteWet(f.wet,fN(p))
float siteWet(float wet, vec3 n){ float a=-(n.x-n.z)*.7071; return clamp(wet-(a>0.?.30:.16)*a*(1.-smoothstep(.5,.65,wet)),0.,1.); }
float nSlope(vec3 n){ return length(n.xz)/max(n.y,.05); } // rise over run from fN(p)
float gWd=1e4; // feet to the nearest water at the last place asked, for coverLush
void communities(Fld f, out float r[11]){ gWd=f.wd; for(int i=0;i<11;i++) r[i]=0.; float sand=smoothstep(.45,.8,f.sand), depth=rDepth(f);
  if(depth>0.){ float calm=1.-sand; r[6]=(1.-smoothstep(2.,3.5,depth))*calm; r[7]=smoothstep(2.,3.5,depth)*(1.-smoothstep(6.,8.,depth))*calm; return; }
  float w=plantWet(f), a=smoothstep(.2,.3,w), b=smoothstep(.46,.56,w), c=smoothstep(.66,.73,w), e=smoothstep(.77,.83,w);
  float shade=max(smoothstep(.45,.8,f.shelter)*.6,smoothstep(.08,.35,f.canopy)), wood=smoothstep(.35,.65,f.canopy);
  float lake=1.-smoothstep(3.,8.,f.wl), dune=sand*lake*max((1.-smoothstep(.25,.42,w))*(1.-smoothstep(150.,450.,f.wd)),1.-smoothstep(40.,110.,f.wd)), sp=max(0.,sand*(1.-smoothstep(.36,.5,w))-dune), rest=1.-dune-sp;
  float up=(1.-b)*rest, wp=b*(1.-c)*rest, sm=c*(1.-e)*rest, ma=e*rest;
  r[0]=dune*(1.-wood); r[1]=sp*(1.-shade*.7); r[2]=up*(1.-a)*(1.-shade); r[3]=up*a*(1.-shade);
  r[4]=wp*(1.-shade*.7); r[5]=sm*(1.-wood*.6); r[6]=ma;
  r[8]=(up*shade+sp*shade*.7)*(1.-wood)+wp*shade*.7*(1.-wood); r[9]=(up*shade+sp*shade*.7+wp*shade*.7)*wood+sm*wood*.6+dune*wood;
  for(int i=0;i<10;i++) r[i]*=1.-f.pasture; r[10]=f.pasture; }
// slope = nSlope(fN(p)); the one-argument forms take flat ground
float bareness(Fld f, float slope){ float r[11]; communities(f,r); float s=0., n=0.; for(int i=0;i<11;i++){ s+=r[i]*rBare(i); n+=r[i]; }
  if(rDepth(f)>0.) return mix(1.,s,clamp(n,0.,1.));
  float sand=smoothstep(.45,.8,f.sand); s=max(s/max(n,.001),sand*(1.-smoothstep(3.,8.,f.wl))*(1.-smoothstep(45.,130.,f.wd)));
  s=mix(s,1.,smoothstep(mix(.35,.28,sand),mix(.9,.62,sand),slope)*.85); s=mix(s,1.,.7*smoothstep(.55,.9,f.flow)*smoothstep(.06,.25,slope));
  return mix(s,1.,smoothstep(.2,.8,f.wear)); }
float bareness(Fld f){ return bareness(f,0.); }
float lushness(Fld f, float slope){ float r[11]; communities(f,r); float s=0., n=0.; for(int i=0;i<11;i++){ s+=r[i]*rLush(i); n+=r[i]; } if(n<.001) return 1.; s/=n;
  if(rDepth(f)>0.) return s; float sand=smoothstep(.45,.8,f.sand);
  s+=.20*smoothstep(.15,.6,f.flow)*(1.-sand)*(1.-smoothstep(.6,.75,f.wet))+.08*(1.-smoothstep(5.,60.,f.wd))*(1.-sand)-.30*smoothstep(.15,.6,slope)-.10*smoothstep(.5,.9,f.canopy); return clamp(s,.6,1.3); }
float lushness(Fld f){ return lushness(f,0.); }
`;

/* ============ Ground and plants, all together =============================================================================== */
// Ground cover for the land page: soil, grass, flowers, marsh, dune plants, leaf litter, stones and low plants as one module.
//   const cover = await mountGroundCover(scene, land, camera, { renderer, sky, quality });  each frame: cover.update(dt, clock)
// It also draws the ground itself. Hide your own ground mesh (terrain.root.visible = false) unless you pass { ground: false }.
/** Goes up with every finished release. The land page uses this one. */ const VERSION = '3.0 (2026-12-26): Past Cary grass, unchanged, plus lawns and ruts';
const MODULES = { surface: async () => surface, grass: () => import('./plants.js').then(n => n.grass), forbs: () => import('./plants.js').then(n => n.forbs), wetland: () => import('./plants.js').then(n => n.wetland), dunes: async () => dunes, debris: async () => debris, lowplants: () => import('./plants.js').then(n => n.lowplants) };
const PARTS = Object.keys(MODULES);      // made in this order
// One land answer per point, shared by every part: the real land costs the same for one question as for four.
function share(land) { if (!land.sample) return land; const S = { bend: 0 }; let sx = NaN, sy = NaN; const at = (x, y) => { if (x !== sx || y !== sy) { land.sample(x, y, 0, S); sx = x; sy = y; } return S; };
  return { sample: land.sample, height: (x, y) => at(x, y).h, water: (x, y) => { const s = at(x, y); return { d: s.d, level: s.level, lake: s.lake }; }, ground: (x, y) => { const s = at(x, y); return { wet: s.wet, sand: s.sand, shelter: s.shelter, flow: s.flow, slope: Math.hypot(s.gx, s.gy), roll: s.roll, deep: s.deep }; },
    normal: land.normal, get wear() { return land.wear; }, get canopy() { return land.canopy; }, get trunks() { return land.trunks; }, get roads() { return land.roads; }, get pasture() { return land.pasture; }, get settled() { return land.settled; }, get work() { return land.work; } }; }
/** The page's sky drives our light. sky.uniforms: sunDir, sunColor, ambUp, ambDown, hz*. */
function follow(sky) { const u = sky.uniforms, v = (c, p, k) => c.setRGB(p.x * k, p.y * k, p.z * k, THREE.LinearSRGBColorSpace); env.uHazeOn.value = 1; env.uClouds.value = 1; for (const k of ['hz0', 'hz1', 'hz2', 'hz3', 'hzSun', 'hzK', 'hzWB']) env[k].value = u[k].value;
  return () => { env.uSunDir.value.copy(u.sunDir.value); v(env.uSunCol.value, u.sunColor.value, 1 / Math.PI); v(env.uSkyCol.value, u.ambUp.value, 1); v(env.uBounceCol.value, u.ambDown.value, 1); const h = u.hz0.value; env.uFogCol.value.setRGB(h.x, h.y, h.z); }; }
const PRIVATE = 65536, EDGE = 90000; // our own zero moves in steps of PRIVATE ft once the camera is EDGE ft from it, so 32-bit numbers stay good to a tenth of an inch
/** Options beside the scene, the land and the camera:
 *  quality 0 fast, 1 good, 2 best. memory 'low' for phones: smaller soil pictures. parts: subset of PARTS. season 0 April .. 1 October.
 *  sky: the land page's sky; tableSky: the endless country's sky (S.sky) instead.
 *  cloudShadow: { texture, matrix } from the sky thread's sky.env.cloudShadow: its clouds' own shadows drift over everything here. Give uSunCol without the cloud's dimming, and leave uClouds at 1.
 *  land.pasture(x, y) says how people keep the ground: 0 wild, about .4 rough empty lot (knee high), .7 grazed farm, 1 mown lawn (3 inches).
 *  land.wear(x, y): full grass up to .3, short straw tufts .3-.6, bare from .75.
 *  land.work(x, y, cell, o): crops and gravel. Set o.kind, o.dir (radians, direction of the rows), o.d (feet inside the edge, negative outside, within 40 ft); leave o.kind 0 where there is none.
 *  land.arrive(x, y): a promise, kept when everything the ground there depends on (streets, roads) is loaded, so that it is worked out once and never changes under the player's feet.
 *  origin: () => ({x, y}), the page's floating origin (three.js position = map minus origin). May jump at any time.
 *  budget: ms a frame for working out new land (leave out for cheap lands). task(job): hand a block to a worker, see "Working out the field".
 *  load(name): how to fetch a part's module, for bundled pages.
 *  reach: feet beyond which somebody else draws the land (saves working it out).
 *  onProgress(0..1): parts are made one at a time with a pause between, so a phone is never asked for everything at once. */
async function mountGroundCover(scene, land, camera, { renderer, sky = land.sky, tableSky, cloudShadow, parts = PARTS, ground = true, season = .5, quality = 1, memory = 'normal', reach = 0, origin, budget, task, onProgress, load = n => MODULES[n]() } = {}) {
  renderer ??= land.renderer; if (!renderer) throw new Error('mountGroundCover needs { renderer }');
  const shaded = !!land.canopy, table = tableSky ? useTableSky(tableSky) : null, shade = !table && cloudShadow ? useCloudShadow(cloudShadow) : null; let floor = 0; const light = table || !sky ? () => {} : follow(sky), G = { x: 0, y: 0 }, O = { x: 0, y: 0 }, eye = new THREE.PerspectiveCamera(); eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
  // `eye` is the page's camera seen from our own zero. Parts only ever see this one and map feet.
  const look = () => { const o = origin ? origin() : O; let moved = false; camera.updateMatrixWorld(); const m = camera.matrixWorld.elements, X = m[12] + o.x, Y = o.y - m[14];
    for (const [k, v] of [['x', X], ['y', Y]]) if (Math.abs(v - G[k]) > EDGE) { G[k] = Math.round(v / PRIVATE) * PRIVATE; moved = true; }
    eye.matrixWorld.copy(camera.matrixWorld); const e = eye.matrixWorld.elements; e[12] = X - G.x; e[14] = -(Y - G.y); eye.matrix.copy(eye.matrixWorld); /* getWorldDirection() rebuilds matrixWorld from this one */ eye.matrixWorldInverse.copy(eye.matrixWorld).invert(); eye.position.set(e[12], e[13], e[14]); eye.quaternion.setFromRotationMatrix(eye.matrixWorld);
    eye.projectionMatrix.copy(camera.projectionMatrix); eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse); eye.fov = camera.fov; eye.aspect = camera.aspect; eye.near = camera.near; eye.far = camera.far;
    env.uCam.value.copy(eye.position); env.uCamLo.value.set(e[12] - Math.fround(e[12]), e[13] - Math.fround(e[13]), e[14] - Math.fround(e[14])); table?.(G.x, G.y, o.x, o.y); shade?.(G.x, G.y, o.x, o.y, floor); return moved; };
  const at = f => (x, y, ...r) => f(x + G.x, y + G.y, ...r), W = share(land), L = { height: at(W.height), water: at(W.water), ground: at(W.ground), normal: W.normal && at(W.normal), sample: W.sample && at(W.sample) };
  for (const k of ['wear', 'canopy', 'pasture', 'settled']) { let f = null, g; Object.defineProperty(L, k, { get: () => { const q = land[k]; if (q !== f) { f = q; g = q ? at((x, y) => land[k](x, y)) : q; } return g; } }); }
  Object.defineProperty(L, 'trunks', { get: () => land.trunks ? (x, y, r) => { const t = land.trunks(x + G.x, y + G.y, r); return G.x || G.y ? t.map(q => ({ ...q, x: q.x - G.x, y: q.y - G.y })) : t; } : undefined });
  const ask = k => (x, y, c) => land[k] ? land[k](x, y, c) : 0, field = new Field(W, ask('wear')); field.renderer = renderer; field.uniforms.uWallow = { value: land.year >= 1826 ? 0 : 1 }; /* the bison are gone: bare ground is a yard */ field.canopy = ask('canopy'); field.pasture = ask('pasture'); field.work = land.work ? (x, y, c, o) => land.work(x, y, c, o) : null; field.opt = { budget, task }; if (reach && reach < 7300) field.lv[2].H = 64;
  if (land.roads) { const D = land.roads; L.roads = { at: (x, y, ...r) => D.at(x + G.x, y + G.y, ...r), any: (x, y, r) => D.any(x + G.x, y + G.y, r), height: (x, y) => D.height(x + G.x, y + G.y), surface: (x, y) => D.surface(x + G.x, y + G.y) }; }
  if (land.trail) { const D = land.trail; L.trail = { any: (x, y, r) => D.any(x + G.x, y + G.y, r), wear: (x, y) => D.wear(x + G.x, y + G.y), height: (x, y) => D.height(x + G.x, y + G.y) }; }
  land.tracks ??= createTracks(); land.tracks.land = land; L.tracks = land.tracks; L.zero = G; // what wheels press into the ground, see "Wheel tracks"
  const rest = () => new Promise(r => setTimeout(r, budget ? 30 : 0)), ctx = { scene, env, field, land: L, renderer, camera: eye, THREE, quality, memory }, on = []; env.uSeason.value = season; look(); light(); field.gx = G.x; field.gy = G.y;
  await land.arrive?.(eye.position.x + G.x, G.y - eye.position.z);
  if (task || budget) (await field.prepare(eye.position.x, -eye.position.z, f => onProgress?.(f * .4), kept))(); field.update(eye.position.x, -eye.position.z);
  const ready = new WeakSet(), fit = o => { if (!o.isMesh) return; o.frustumCulled = false; for (const m of [].concat(o.material)) if (!ready.has(m)) { ready.add(m); if (m.isShaderMaterial) { solid(m); const v = m.vertexShader.replace(/viewMatrix\s*\*\s*vec4\(\s*(\w+)\s*,\s*1\.0*\s*\)/g, 'gcView($1)').replace(/viewMatrix\s*\*\s*w\s*;/g, 'gcView(w.xyz);'); if (v !== m.vertexShader) { m.vertexShader = v; m.uniforms.uCamLo ??= env.uCamLo; m.needsUpdate = true; } } } };
  // The page shows through wherever the canvas ends up less than fully covered, which washes grass out to a pale mint. Nothing of ours may lower the picture's alpha.
  const solid = m => { if (!m.transparent && !m.alphaToCoverage) { m.fragmentShader = m.fragmentShader.replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\n  gl_FragColor.a=1.;'); m.needsUpdate = true; return; }
    if (m.blending === THREE.NormalBlending) { m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = m.transparent ? THREE.SrcAlphaFactor : THREE.OneFactor; m.blendDst = m.transparent ? THREE.OneMinusSrcAlphaFactor : THREE.ZeroFactor; } m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.needsUpdate = true; };
  let k = 0; for (const n of parts) { if (n !== 'surface' || ground) { const m = await load(n), was = new Set(scene.children), p = Object.assign(await m.create(ctx), { partName: n }); if (p.roads) ctx.roads = p.roads;      // the close-up road picture, so grass ends where the ruts do
    p.nodes = scene.children.filter(o => !was.has(o)); for (const o of p.nodes) o.traverse(fit); on.push(p); await rest(); } onProgress?.(.4 + .6 * ++k / parts.length); }
  if (!shaded) Promise.resolve().then(async () => { for (let i = 0; i < 100 && !land.treesPlanted; i++) await new Promise(r => setTimeout(r, 100)); if (land.treesPlanted) { await land.treesPlanted; field.era++; const go = await me.prepare(eye.position.x + G.x, G.y - eye.position.z); if (!go()) me.refresh(); } }); // tree cover arrives after us
  let t = 0, tick = 0; const c = { x: 0, y: 0, z: 0, t: 0, dt: 0, camera: eye }, clear = () => { for (const p of on) (p.refresh || p.clear)?.call(p); };
  const me = { env, field, parts: on, private: G,
    /** after S.update and after the camera is placed, before rendering */
    update(dt, clock) { t = clock ?? t + dt; env.uTime.value = t; if (!env.uWindRun.external) env.uWindRun.value.addScaledVector(env.uWind.value, Math.min(1, dt)); { const w = env.uWind.value, g = env.uGustDir.value, l = w.length(); if (l > 2 && (w.x * g.x + w.y * g.y) / l < .77) g.set(w.x / l, w.y / l); } light(); if (look()) { field.gx = G.x; field.gy = G.y; field.refresh(); clear(); } c.x = eye.position.x; c.y = -eye.position.z; c.t = t; c.dt = dt; { const s = field.stay; /* coming down out of the travel cloud: the ground round the landing is ready and stays so */ field.high = s ? 0 : Math.max(0, eye.position.y - (floor || 0)); s ? field.update(s.x - G.x, s.y - G.y) : field.update(c.x, c.y); } c.z = floor = L.height(c.x, c.y); for (const p of on) { p.update?.(c); if (tick % 60 === 0) for (const o of p.nodes) o.traverse(fit); } tick++; },
    /** Before a jump to far-off map feet: `const go = await cover.prepare(x, y)`, then move the camera, call go(), and update as usual. */
    async prepare(x, y, onProgress) { await land.arrive?.(x, y); const g = { x: G.x, y: G.y }, F = { gx: field.gx, gy: field.gy }; for (const [k, v] of [['x', x], ['y', y]]) if (Math.abs(v - g[k]) > EDGE) g[k] = Math.round(v / PRIVATE) * PRIVATE;
      const f = field, job = f.job; f.job = function (l, i0, j0, ni, nj) { return { ...job.call(f, l, i0, j0, ni, nj), gx: g.x, gy: g.y }; }; const p = f.prepare(x - g.x, y - g.y, onProgress); delete f.job; const done = await p; void F;
      return () => { Object.assign(G, g); f.gx = g.x; f.gy = g.y; const ok = done(); clear(); return ok; }; },
    /** after land, wear, canopy or pasture changed. near: where, see again() of the field. The promise is kept when the ground is right */ async refresh(near, how) { await field.again(near, how); if (how?.fast) return clear(); for (const p of on) { (p.refresh || p.clear)?.call(p, true); for (let i = 0; i < 6; i++) await new Promise(r => requestAnimationFrame(r)); } },
    /** the first fill of everything round the eye, behind the curtain: one kind after the other, the close picture of ruts and paths in pieces. In the first picture it took seconds */
    async first(pause) { field.gx = G.x; field.gy = G.y; look(); light(); c.x = eye.position.x; c.y = -eye.position.z; c.z = floor = L.height(c.x, c.y); c.dt = 0; for (const p of on) { const sign = `${c.x.toFixed(2)} ${c.y.toFixed(2)} ${G.x} ${G.y} ${env.uSunDir.value.toArray().map(v => v.toFixed(3))}`, had = p.roads ? await kept('ruts', sign, async () => null) : null; if (had) p.roads.take(had); if (p.roads) p.roads.calm = true; for (let was = -1, same = 0; same < 3;) { c.soft = true; const more = p.update?.(c); c.soft = false; await pause(); if (more === true) continue; const now = p.roads?.calm ? p.roads.left() : 0; if (!now) break; same = now === was ? same + 1 : 0; was = now; } if (p.roads) { p.roads.calm = false; if (!had && !p.roads.left()) await kept('ruts', sign, async () => p.roads.state()); } } },
    /** What the ground cover holds, in MB: { textures, buffers, total, list } */
    memory() { return measure(on, field); },
    dispose() { for (const p of on) p.dispose?.(); for (const l of field.lv) l.a.dispose(); field.rt.dispose(); } };
  return me;
}
/** Adds up every texture and buffer our materials can reach. Depth buffers and three's own bookkeeping are left out. */
function measure(on, field) { const seen = new Set(), list = []; let tex = 0, buf = 0; const chan = { [THREE.RGBAFormat]: 4, [THREE.RGFormat]: 2, [THREE.RedFormat]: 1 }, size = { [THREE.FloatType]: 4, [THREE.HalfFloatType]: 2 };
  const texture = (t, who) => { if (!t?.isTexture || seen.has(t.uuid)) return; seen.add(t.uuid); const i = t.image || {}, b = (i.width || 0) * (i.height || 0) * (i.depth || 1) * (chan[t.format] || 4) * (size[t.type] || 1) * (t.generateMipmaps || t.mipmaps?.length > 1 ? 4 / 3 : 1); tex += b; list.push([who, `${i.width}x${i.height}${i.depth > 1 ? 'x' + i.depth : ''}`, +(b / 1048576).toFixed(2)]); };
  const buffer = a => { const x = a?.isInterleavedBufferAttribute ? a.data : a; if (!x || seen.has(x)) return 0; seen.add(x); buf += x.array.byteLength; return x.array.byteLength; };
  for (const l of field.lv) texture(l.a, 'land'); texture(field.rt.texture, 'land');
  for (const p of on) { let b = 0; for (const n of p.nodes) n.traverse(o => { if (o.geometry) { for (const a of Object.values(o.geometry.attributes)) b += buffer(a); b += buffer(o.geometry.index); } for (const m of [].concat(o.material || [])) for (const u of Object.values(m.uniforms || {})) for (const v of [].concat(u.value)) texture(v, p.partName); }); list.push([p.partName, 'buffers', +(b / 1048576).toFixed(2)]); }
  return { textures: +(tex / 1048576).toFixed(1), buffers: +(buf / 1048576).toFixed(1), total: +((tex + buf) / 1048576).toFixed(1), list }; }
/** City parks as short, mown 1928 lawn. parks: [[[x, y], ...], ...] outlines in map feet. Gives land.pasture = (x, y) -> 0..1, full about 12 ft inside, with a ragged rough edge. rest: an earlier land.pasture to keep. */
function parkLawn(parks, rest) { const P = parks.map(p => ({ p, a: Math.min(...p.map(q => q[0])), b: Math.min(...p.map(q => q[1])), c: Math.max(...p.map(q => q[0])), d: Math.max(...p.map(q => q[1])) })), h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  return (x, y, cell) => { let best = rest ? rest(x, y, cell) : 0; for (const { p, a, b, c, d } of P) { if (x < a || x > c || y < b || y > d) continue; let inside = false, m = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [x0, y0] = p[j], [x1, y1] = p[i]; if ((y1 > y) !== (y0 > y) && x < (x0 - x1) * (y - y1) / (y0 - y1) + x1) inside = !inside; const ux = x1 - x0, uy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * ux + (y - y0) * uy) / (ux * ux + uy * uy || 1))); m = Math.min(m, Math.hypot(x - x0 - ux * t, y - y0 - uy * t)); }
      if (inside) best = Math.max(best, Math.min(1, Math.max(0, (m - 9 * vn(x / 11, y / 11) - 3 * vn(x / 3, y / 3)) / 3))); } return best; }; }
/** Share of each soil at a point, for other people's ground: {sand, loam, clay, mud, thatch, wear} adding to about 1 (wear is separate). */
function surfaceMix(land, x, y) { const g = land.ground(x, y), w = land.water(x, y), s = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, wear = land.wear ? land.wear(x, y) : 0;
  const sand = s(.35, .7, g.sand), mud = (1 - sand) * Math.max(w.d < 0 ? 1 : 0, s(.8, .95, g.wet), s(8, 1, w.d)), clay = (1 - sand - mud) * s(.35, .8, g.slope), rest = 1 - sand - mud - clay, thatch = rest * .7 * (1 - s(.2, .7, wear)); return { sand, mud, clay, thatch, loam: rest - thatch, wear }; }

const cover = {
__proto__: null,
PARTS,
VERSION,
bareness,
communities,
env,
fillBlock,
lushness,
mountGroundCover,
parkLawn,
surfaceMix
};

/* ============ Light and wind for the plants ================================================================================= */
// Sky env -> ground-cover env ("Shared light and weather"). Call once a frame, before cover.update().
//   import { env as grass } from '.../ground-cover/module/core/env.js';  import { feedGrass } from '.../links/grass.js';
//   feedGrass(sky.env, grass);
const SEASON = [1, 1, .85, 0, .2, .35, .5, .62, .8, 1, 1, 1];      // January..December, middle of the month: 0 April green-up, .5 high July, 1 October russet
function feedGrass(sky, g) {
  const k = 1 / Math.PI * sky.keyShade, c = sky.keyColor;
  g.uSunDir.value.copy(sky.keyDir);                                 // the moon at night
  g.uSunCol.value.setRGB(c.r * k, c.g * k, c.b * k); g.uSkyCol.value.copy(sky.skyColor).lerp(sky.horizonColor, .35); g.uBounceCol.value.copy(sky.groundColor);
  g.uHazeOn.value = 2; g.uClouds.value = 0;                         // haze comes later, in the sky's own pass; keyShade already holds the cloud
  g.uWind.value.set(sky.wind.x, -sky.wind.y);                       // gusts included; the pattern itself rides on the travelled distance
  g.uWindRun.external = true; g.uWindRun.value.set(sky.windTime.x, -sky.windTime.y);
  g.uWet.value = sky.wet; g.uFrost.value = sky.frost; g.uSnow.value = sky.snow;
  const m = sky.month - 1 + ((sky.day || 15) - 15) / 30, i = Math.floor(m), f = m - i, s = n => SEASON[(n + 12) % 12];
  g.uSeason.value = i === 2 && f > .5 ? 0 : i === 2 ? s(2) : s(i) + (s(i + 1) - s(i)) * f;
}

const grass = {
__proto__: null,
feedGrass
};

/* ============ Ground colors ================================================================================================= */
// Seen-from-afar vegetation colour, shared by the ground and by every plant part, so that near blades and far ground agree.
// Include after ENV_GLSL + FIELD_GLSL + RULES_GLSL.  coverColor = linear albedo averaged over blades and their own shade (tips are about 1.35x, bases about .45x).
// coverAmount = 0..1 share of the soil hidden by plants. coverPatch = the shared colour-drift noise in x (dry..lush), y (light..dark), both about -1..1.
/** Tree crowns seen from the air, where no single trees are drawn any more. n = slow noise. Used by the surface and by the page's far land. */
const CROWNS = /* glsl */`vec3 crowns(vec3 c, float canopy, vec4 n){ return mix(c,vec3(.034,.056,.0155)*(.72+.56*n.w)*mix(vec3(1.),vec3(1.5,1.12,.7),smoothstep(.62,.8,n.z)*.5),smoothstep(.12,.62,canopy+(n.y-.5)*.35)); }\n`;
const COVER_GLSL = /* glsl */`
#ifndef COVER_GLSL
#define COVER_GLSL
const vec3 CV_APR[11]=vec3[11](vec3(.200,.180,.110),vec3(.150,.130,.070),vec3(.120,.108,.050),vec3(.090,.102,.036),vec3(.080,.100,.032),vec3(.095,.115,.036),vec3(.145,.125,.060),vec3(.040,.050,.025),vec3(.080,.100,.035),vec3(.070,.075,.030),vec3(.074,.118,.031));
const vec3 CV_JUL[11]=vec3[11](vec3(.165,.178,.100),vec3(.128,.140,.058),vec3(.112,.138,.042),vec3(.080,.124,.030),vec3(.070,.116,.033),vec3(.084,.134,.034),vec3(.060,.099,.036),vec3(.055,.078,.030),vec3(.066,.102,.030),vec3(.060,.084,.029),vec3(.063,.091,.028));
const vec3 CV_OCT[11]=vec3[11](vec3(.284,.196,.115),vec3(.301,.204,.114),vec3(.280,.192,.102),vec3(.243,.168,.086),vec3(.224,.161,.084),vec3(.239,.178,.090),vec3(.227,.186,.092),vec3(.060,.060,.030),vec3(.202,.142,.074),vec3(.163,.128,.062),vec3(.092,.120,.036));
const float CV_AMT[11]=float[11](.28,.62,.86,.97,.98,.98,.88,.35,.90,.42,.97);
// how unevenly the turf of a lawn creeps over the edge of a walk (added to wear); shared by blades and ground
#define RIMN(p) ((vn((p)*.8+20.)-.5)*.17+(vn((p)*2.9)-.5)*.13)
// Broad knolls and swales first (about 900 ft, bent so they wander like drainage lines), then stands of one plant (about 130 ft), then clumps.
vec2 coverPatch(vec2 p){ vec2 q=p+vec2(vn(p*.0021+2.3),vn(p*.0021+51.))*420.; float sw=abs(vn(q*.0017+19.)-.5)*2.; // sw near 0 = wet thread between knolls
  float x=(fbm(q*.0016+8.7)-.5)*3.1+(vn(q*.0076+3.1)-.5)*1.35+(vn(p*.031+17.)-.5)*.45+.60*(1.-smoothstep(.0,.26,sw))-.14;
  return vec2(clamp(x,-1.25,1.25),((vn(q*.0043+33.)-.5)*.9+(vn(p*.026+41.)-.5)*.6+(vn(p*.19+5.)-.5)*.45)*1.9); }
// Wet banks, marsh and the floor of the woods stay as green as in July when the open prairie has ripened to straw. r: communities() of the place, which also left us its distance to water
float coverLush(float r[11], vec2 p){ if(uSeason<=.5) return 0.; float bank=1.-smoothstep(55.,200.,gWd+(vn(p*.013+7.)-.5)*110.+(vn(p*.09+3.)-.5)*30.); return clamp(max(bank*(1.-r[0]-r[1]),r[4]*.15+r[5]*.5+r[6]+r[9]*.8+r[8]*.35+r[10]*.75),0.,1.); }
float gLush=0.; vec3 coverSeason(int i){ return uSeason<.5?mix(CV_APR[i],CV_JUL[i],smoothstep(0.,1.,uSeason*2.)):mix(CV_JUL[i],CV_OCT[i],smoothstep(0.,1.,uSeason*2.-1.)*(1.-gLush)); }
vec3 coverColorR(float r[11], vec2 p){ gLush=coverLush(r,p); vec3 c=vec3(0); float s=0.; for(int i=0;i<11;i++){ c+=coverSeason(i)*r[i]; s+=r[i]; } if(s<.01) return vec3(.05,.05,.03); c/=s;
  vec2 k=coverPatch(p); float wild=1.-.65*r[10]; // drifts: dry straw one way, lush blue-green the other
  c*=mix(vec3(1),k.x>0.?mix(vec3(.68,.90,.84),vec3(.87,.89,.86),(1.-gLush)*smoothstep(.5,.8,uSeason)):vec3(1.40,1.10,.98),abs(k.x)*.62*wild); return c*(1.+.22*k.y*wild); }
vec3 coverColor(Fld f, vec2 p){ float r[11]; communities(f,r); return coverColorR(r,p); }
float coverAmountR(Fld f, float r[11]){ float a=0.; for(int i=0;i<11;i++) a+=CV_AMT[i]*r[i]; float sd=smoothstep(.45,.8,f.sand); a*=1.-sd*(1.-smoothstep(3.,8.,f.wl))*(1.-smoothstep(45.,130.,f.wd)); return a*(1.-smoothstep(.12,.72,f.wear))*mix(1.,.8,1.-smoothstep(0.,.3,uSeason)); }
float coverOnSlope(Fld f, float r[11], float slope){ float a=coverAmountR(f,r), sd=smoothstep(.45,.8,f.sand); a*=1.-.8*smoothstep(mix(.35,.28,sd),mix(.9,.62,sd),slope); return a*(1.-.6*smoothstep(.55,.9,f.flow)*smoothstep(.06,.25,slope)); }
float coverAmount(Fld f){ float r[11]; communities(f,r); return coverAmountR(f,r); }
#endif
`;

/* ============ Soil textures ================================================================================================= */
// Loads the seamless soil photos into two texture arrays: albedo + height, and normal + small-scale occlusion.
const ALL = ['loam', 'thatch', 'clay', 'mud', 'crack', 'sand', 'gravel', 'packed', 'litter', 'crumb']; // order = GLSL layer numbers
const SCANNED = ['loam', 'clay', 'sand', 'gravel', 'packed', 'litter', 'crumb']; // these also ship a scanned height map (<name>-h.webp); the others take height from brightness
const RELIEF = [1, .8, .8, .8, 1.1, .35, 1.2, .7, 1, .9];
// Photo corrections, once at load: gain = tint in linear light, flat = how far single grains are pulled towards their neighbours' colour
const GAIN = { loam: [1.6, 1.6, 1.7], thatch: [1.12, 1.08, 1], packed: [.98, 1.02, 1.10], sand: [1.02, 1, .97] }, FLAT = { sand: .72, packed: .25 };
let SSurfaceTextures = 1024; const img = async n => { const r = await fetch(textureFile(`ground/${n}.webp`)); if (!r.ok) throw new Error('missing soil photo ' + n); return createImageBitmap(await r.blob()); };
const blur = (a, r) => { const b = new Float32Array(SSurfaceTextures * SSurfaceTextures), n = 2 * r + 1, M = SSurfaceTextures - 1; // wrap-around box blur, both ways
  for (let y = 0; y < SSurfaceTextures; y++) { const o = y * SSurfaceTextures; let s = 0; for (let x = -r; x <= r; x++) s += a[o + (x & M)]; for (let x = 0; x < SSurfaceTextures; x++) { b[o + x] = s / n; s += a[o + ((x + r + 1) & M)] - a[o + ((x - r) & M)]; } }
  const c = new Float32Array(SSurfaceTextures * SSurfaceTextures); for (let x = 0; x < SSurfaceTextures; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[(y & M) * SSurfaceTextures + x]; for (let y = 0; y < SSurfaceTextures; y++) { c[y * SSurfaceTextures + x] = s / n; s += b[((y + r + 1) & M) * SSurfaceTextures + x] - b[((y - r) & M) * SSurfaceTextures + x]; } } return c; };
function grade(d, name) { const G = GAIN[name], F = FLAT[name] || 0; if (!G && !F) return; for (let c = 0; c < 3; c++) { const a = new Float32Array(SSurfaceTextures * SSurfaceTextures), k = G ? G[c] ** (1 / 2.2) : 1; for (let i = 0; i < SSurfaceTextures * SSurfaceTextures; i++) a[i] = d[i * 4 + c];
    const b = F ? blur(a, Math.max(1, Math.round(SSurfaceTextures / 64))) : a; for (let i = 0; i < SSurfaceTextures * SSurfaceTextures; i++) d[i * 4 + c] = Math.min(255, (a[i] + (b[i] - a[i]) * F) * k); } }
/** 256 px seamless noise, four independent channels from broad (8 lumps across) to fine (64 across), each centred on .5: one read replaces four noise calls. */
function noiseTex(aniso = 4) { const n = 256, out = new Uint8Array(n * n * 4); let sd = 1; const rnd = () => (sd = Math.imul(sd ^ sd >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, ((sd ^ sd >>> 13) >>> 0) / 4294967296);
  [8, 16, 32, 64].forEach((base, c) => { const a = new Float32Array(n * n); let amp = 1; for (let f = base; f <= 128 && amp > .1; f *= 2, amp *= .5) { const g = Float32Array.from({ length: f * f }, rnd);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x * f / n, v = y * f / n, i = u | 0, j = v | 0, s = u - i, t = v - j, su = s * s * (3 - 2 * s), sv = t * t * (3 - 2 * t), I = (i + 1) % f, J = (j + 1) % f; a[y * n + x] += amp * ((g[j * f + i] * (1 - su) + g[j * f + I] * su) * (1 - sv) + (g[J * f + i] * (1 - su) + g[J * f + I] * su) * sv); } }
    let m = 0, q = 0; for (const v of a) m += v; m /= n * n; for (const v of a) q += (v - m) ** 2; q = Math.sqrt(q / (n * n)); for (let i = 0; i < n * n; i++) out[i * 4 + c] = Math.max(0, Math.min(255, 127.5 + (a[i] - m) / q * .19 * 255)); });
  const t = new THREE.DataTexture(out, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }
/** nrm = size of the slope pictures (they may be smaller), skipLoam leaves out layer 0 */
async function loadSoils(aniso = 8, size = 1024, nrm = size, skipLoam = false) { const LAYERS = skipLoam ? ALL.slice(1) : ALL; SSurfaceTextures = size; const Z = SSurfaceTextures - 1, R = r => Math.max(1, Math.round(r * SSurfaceTextures / 1024));
  const n = LAYERS.length, A = new Uint8Array(SSurfaceTextures * SSurfaceTextures * 4 * n), B = new Uint8Array(SSurfaceTextures * SSurfaceTextures * 4 * n), cv = document.createElement('canvas'); cv.width = cv.height = SSurfaceTextures; const g = cv.getContext('2d', { willReadFrequently: true });
  const pics = await Promise.all(LAYERS.map(n => img(n))), relief = await Promise.all(LAYERS.map(n => SCANNED.includes(n) ? img(n + '-h') : null));
  for (let l = 0; l < n; l++) { g.drawImage(pics[l], 0, 0, SSurfaceTextures, SSurfaceTextures); pics[l].close(); const d = g.getImageData(0, 0, SSurfaceTextures, SSurfaceTextures).data; grade(d, LAYERS[l]); const o = l * SSurfaceTextures * SSurfaceTextures * 4, L = new Float32Array(SSurfaceTextures * SSurfaceTextures);
    for (let i = 0; i < SSurfaceTextures * SSurfaceTextures; i++) L[i] = Math.sqrt((d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255);
    const wide = blur(L, R(60)), soft = blur(L, 1), mid = blur(L, R(7)); let v = 0; for (let i = 0; i < SSurfaceTextures * SSurfaceTextures; i += 7) v += (L[i] - wide[i]) ** 2; const sd = Math.sqrt(v / (SSurfaceTextures * SSurfaceTextures / 7)) || 1, h = new Float32Array(SSurfaceTextures * SSurfaceTextures);
    for (let i = 0; i < SSurfaceTextures * SSurfaceTextures; i++) h[i] = Math.min(1, Math.max(0, .5 + (.45 * (soft[i] - wide[i]) + .55 * (mid[i] - wide[i])) / (sd * 3.2)));
    if (relief[l]) { g.drawImage(relief[l], 0, 0, SSurfaceTextures, SSurfaceTextures); relief[l].close(); const r = g.getImageData(0, 0, SSurfaceTextures, SSurfaceTextures).data; for (let i = 0; i < SSurfaceTextures * SSurfaceTextures; i++) h[i] = Math.min(1, Math.max(0, r[i * 4] / 255 * .85 + h[i] * .3 - .075)); }
    const k = 5 * RELIEF[l + (skipLoam ? 1 : 0)] * SSurfaceTextures / 1024; for (let y = 0; y < SSurfaceTextures; y++) for (let x = 0; x < SSurfaceTextures; x++) { const i = y * SSurfaceTextures + x, e = o + i * 4, gx = (h[y * SSurfaceTextures + ((x + 1) & Z)] - h[y * SSurfaceTextures + ((x - 1) & Z)]) * k, gy = (h[((y + 1) & Z) * SSurfaceTextures + x] - h[((y - 1) & Z) * SSurfaceTextures + x]) * k;
      A[e] = d[i * 4]; A[e + 1] = d[i * 4 + 1]; A[e + 2] = d[i * 4 + 2]; A[e + 3] = h[i] * 255; B[e] = 127.5 - Math.max(-1, Math.min(1, gx)) * 127; B[e + 1] = 127.5 - Math.max(-1, Math.min(1, gy)) * 127; B[e + 2] = Math.max(0, Math.min(1, .8 + (soft[i] - mid[i]) / sd * .5)) * 255; B[e + 3] = 255; }
    if (l % 3 === 2) await new Promise(r => setTimeout(r)); }
  let P = SSurfaceTextures, C = B; while (P > nrm) { const h = P / 2, o = new Uint8Array(h * h * 4 * n); for (let l = 0; l < n; l++) for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let c = 0; c < 4; c++) { const a = ((l * P + y * 2) * P + x * 2) * 4 + c; o[((l * h + y) * h + x) * 4 + c] = (C[a] + C[a + 4] + C[a + P * 4] + C[a + P * 4 + 4]) / 4; } C = o; P = h; }
  const mk = (data, srgb, S) => { const t = new THREE.DataArrayTexture(data, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; };
  return { alb: mk(A, true, SSurfaceTextures), nrm: mk(C, false, P) };
}

/* ============ Ground far away =============================================================================================== */
// The land from about three miles out to the edge of sight: one light mesh over the whole map, coloured by the same plant rules, light and haze as the ground cover, so there is no seam.
// It draws only where the ground cover's widest window ends. Past the map's edge it is made anew round the traveller, from the endless country.
//   const F = createFar({ THREE, renderer, scene, land, cover });  F.first() while loading;  F.work(ms, x, y) each frame;  F.refresh() after the year changed
// For things that stand on it: farLand() gives { uFarH, uFarBox }, uniform objects to hand over before anything is made: height = texture(uFarH, (p - uFarBox.xy) / uFarBox.zw).r, p in map feet.
const CELL = 1000, OUTFar = [2000, 5000, 10000, 18000, 30000, 48000, 75000, 110000];
/** cover2/surface/cover.js in plain numbers: its tables are read from the shader text, so both always agree */
const plants = (() => { const tab = n => [...COVER_GLSL.match(new RegExp(n + '\\[11\\]=\\w+\\[11\\]\\((.*)\\);'))[1].matchAll(/\d*\.\d+/g)].map(v => +v[0]), APR = tab('CV_APR'), JUL = tab('CV_JUL'), OCT = tab('CV_OCT'), AMT = tab('CV_AMT'), C = new Float64Array(33); let mead = { x: 0, y: 0, z: 0, w: 0 };
  const fr = v => v - Math.floor(v), cl = v => v < 0 ? 0 : v > 1 ? 1 : v, st = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const h12 = (x, y) => { let a = fr(x * .1031), b = fr(y * .1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return mix(mix(h12(i, j), h12(i + 1, j), f), mix(h12(i, j + 1), h12(i + 1, j + 1), f), g); };
  const fbm = (x, y) => { let a = .5, s = 0; for (let i = 0; i < 4; i++) { s += a * vn(x, y); const t = 1.6 * x - 1.2 * y; y = 1.2 * x + 1.6 * y; x = t; a *= .5; } return s / .9375; };
  return { season(s, m) { mead = m; for (let i = 0; i < 33; i++) C[i] = s < .5 ? mix(APR[i], JUL[i], st(0, 1, s * 2)) : mix(JUL[i], OCT[i], st(0, 1, s * 2 - 1)); },
    colour(f, canopy, pasture, px, py, o) { const r = communities(f, f.d, f.d < 0 ? Math.max(0, f.level - f.h) : 0, canopy, pasture); let s = 0, a = 0, c0 = 0, c1 = 0, c2 = 0; for (let i = 0; i < 11; i++) { const v = r[i]; s += v; a += AMT[i] * v; c0 += C[i * 3] * v; c1 += C[i * 3 + 1] * v; c2 += C[i * 3 + 2] * v; }
      const sd = st(.45, .8, f.sand); if (s < .01) { c0 = .05; c1 = .05; c2 = .03; } else { c0 /= s; c1 /= s; c2 /= s; const wx = vn(px * .0021 + 2.3, py * .0021 + 2.3) * 420, wy = vn(px * .0021 + 51, py * .0021 + 51) * 420, qx = px + wx, qy = py + wy, sw = Math.abs(vn(qx * .0017 + 19, qy * .0017 + 19) - .5) * 2;
        const kx = Math.max(-1.25, Math.min(1.25, (fbm(qx * .0016 + 8.7, qy * .0016 + 8.7) - .5) * 3.1 + (vn(qx * .0076 + 3.1, qy * .0076 + 3.1) - .5) * 1.35 + .6 * (1 - st(0, .26, sw)) - .14)), ky = (vn(qx * .0043 + 33, qy * .0043 + 33) - .5) * 1.71, wild = 1 - .65 * r[10], k = Math.abs(kx) * .62 * wild, b = 1 + .22 * ky * wild;
        const damp = Math.min(1, (r[4] * .8 + r[5] + r[6] + r[7]) / Math.max(s, .01) * 1.3); let t0 = 1, t1 = 1, t2 = 1; if (mead.w > 0) { const n = (vn(px * .00031 + 5, py * .00031 + 5) - .5) * 1.1 + (vn(px * .0011 + 27, py * .0011 + 27) - .5) * .7; let q = st(-.25, .25, (px + mead.x - mead.y) / (mead.z - mead.y) - .5 + n * .55); q = Math.max(q, damp) * mead.w; const g = st(.45, 1, damp) * mead.w; t0 = mix(1.05, .86, q) * mix(1, .7, g); t1 = mix(1, 1.1, q) * mix(1, .82, g); t2 = mix(.94, .8, q) * mix(1, .74, g); }
        c0 *= mix(1, kx > 0 ? .68 : 1.4, k) * b * mix(1, t0, wild); c1 *= mix(1, kx > 0 ? .9 : 1.1, k) * b * mix(1, t1, wild); c2 *= mix(1, kx > 0 ? .84 : .98, k) * b * mix(1, t2, wild); }
      a *= 1 - sd * (1 - st(3, 8, f.level)) * (1 - st(45, 130, f.d)); a *= (1 - st(.12, .72, f.wear)) * (1 - .8 * st(mix(.35, .28, sd), mix(.9, .62, sd), f.slope)) * (1 - .6 * st(.55, .9, f.flow) * st(.06, .25, f.slope));
      const v = 1 - (1 - Math.min(a, .985)) ** 3, w = st(.55, .85, f.wet), e = st(.34, .62, f.sand); o[0] = mix(mix(mix(.105, .055, w), .36, e), c0, v); o[1] = mix(mix(mix(.086, .046, w), .30, e), c1, v); o[2] = mix(mix(mix(.062, .034, w), .205, e), c2, v); } }; })();
const farLand = THREE => ({ uFarH: { value: null }, uFarBox: { value: new THREE.Vector4(0, 0, 1, 1) } });
function createFar({ THREE, renderer, scene, land, cover, fine = 160, shared = farLand(THREE) }) {
  const env = cover.env, field = cover.field, G = cover.private, W = land.world, S = {};
  const uniforms = { ...env, uFc: field.uniforms.uFc, uNoise: { value: noiseTex(1) }, uC: { value: null }, uI: { value: null }, uBox: { value: new THREE.Vector4() }, uOff: { value: new THREE.Vector2() }, ...shared };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: ENV_GLSL + /* glsl */`
varying vec3 vW, vN; uniform vec2 uOff; void main(){ vec4 v=viewMatrix*vec4(position,1.); vW=vec3(position.x-uOff.x,position.y,position.z+uOff.y); vN=normal; gl_Position=projectionMatrix*v;
  float n=projectionMatrix[3][2]/(projectionMatrix[2][2]-1.), k=1.-clamp(length(v.xyz)/(n*3.4e6),.0004,.03); vec4 q=projectionMatrix*vec4(v.xyz*k,1.); gl_Position.z=q.z/q.w*gl_Position.w; } // a hair nearer for the depth test: far off, land and lake lie closer together than the depth buffer can tell apart`,
    fragmentShader: ENV_GLSL + CROWNS + /* glsl */`
precision highp sampler2DArray; ${CITY_GLSL}
varying vec3 vW, vN; uniform vec4 uFc[3], uBox; uniform vec2 uOff; uniform sampler2D uC, uI, uNoise;
void main(){ vec2 p=vec2(vW.x,-vW.z), o=abs(p-uFc[2].xy); if(max(o.x,o.y)<uFc[2].w*.895) discard; vec2 uv=clamp((p+uOff-uBox.xy)/uBox.zw,.0008,.9992), dx=dFdx(p), dy=dFdy(p); vec4 m=texture(uC,uv); if(m.a<.5) discard; vec4 q=texture(uI,uv);
  float fpm=max(sqrt(length(dx)*length(dy)),1e-4), dist=length(vW-uCam), can=max(0.,(q.z-.25)/.75), water=1.-smoothstep(.02,.22,q.z); vec4 b4=texture(uNoise,mat2(.8,.6,-.6,.8)*p/640.+.37,-.8); vec3 wild=m.rgb*m.rgb*.25;
  wild*=mix(vec3(1.07,1.005,.95),vec3(.93,1.,1.01),smoothstep(.2,.8,b4.y*.6+b4.x*.4))*(1.+(b4.z-.5)*.45+(b4.w-.5)*.4);
  vec2 w5=(b4.xy-.5)*260.; vec4 b5=textureLod(uNoise,(mat2(.45,.893,-.893,.45)*p+w5)/4730.+.13,log2(max(fpm*256./4730.,1.))), b6=textureLod(uNoise,(mat2(.94,-.34,.34,.94)*p+w5*.5)/1370.+.71,log2(max(fpm*256./1370.,1.)));
  float pk=(b5.x-.5)*1.1+(b6.y-.5)*.9+(b4.y-.5)*.45+(q.w-.5)*1.3; vec3 st=mix(mix(vec3(1.),vec3(1.22,1.08,.80),smoothstep(-.06,-.34,pk)),vec3(.66,.88,.86),smoothstep(.04,.34,pk)); st*=1.-.30*smoothstep(.60,.72,b6.z+(b4.w-.5)*.3); wild*=mix(vec3(1.),st,.85);
  wild=crowns(wild,can,vec4(b6.x,b4.y,b5.z,b4.w)); vec3 V=normalize(uCam-vW), N=normalize(vN+vec3(-(q.x-.5)*2.,0.,(q.y-.5)*2.)); float t=clamp(.62+(b4.w-.5)*.35,0.,1.), sh=cloudShade(p);
  vec3 nb=normalize(N*.75+normalize(vec3(V.x,0.,V.z))*.6), al=wild*mix(.42,1.38,t), at=al*vec3(1.05,1.05,.6); if(uWet+uFrost+uSnow>0.){ al=weatherGrass(al,vW,t); at*=litThru(); } vec3 c=bareLight(al,at,nb,vW,mix(.45,1.,t),sh*mix(.55,1.,t));
  { vec4 cs=cityAt(p,dx,dy,dist); if(cs.a>.004) c=mix(c,bareLight(cs.rgb,vec3(0.),N,vW,1.,sh),cs.a*(1.-water)); }
  if(water>0.){ float F=.02+.98*pow(1.-max(V.y,0.),5.); c=mix(c,mix(vec3(.02,.03,.03)*(uSunCol*sh+uSkyCol),mix(uFogCol,uSkyCol*vec3(.55,.72,1.),1.-exp(-max(V.y,0.)*4.5)),F),water); }
  gl_FragColor=vec4(airFog(c,vW),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }); mat.name = 'far land';
  let frame = null, job = null, group = null, want = null, had = null, worked = null;      // had: what an earlier start kept, worked: what this one works out
  const pic = (w, h) => { const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); return t; };
  // two pictures: plant colour + shore, and slope, tree cover, wetness. The same rules as the ground cover's, worked out here a little at a time: a phone needs seconds to prepare one more large shader
  function* colours(f, cell) { const w = Math.round((f.x1 - f.x0) / cell), h = Math.round((f.y1 - f.y0) / cell), cx = (f.x1 - f.x0) / w, cy = (f.y1 - f.y0) / h, rt = [pic(w, h), pic(w, h)], A = rt[0].image.data, B = rt[1].image.data, wear = land.wear, canopy = land.canopy, pasture = land.pasture, c = [0, 0, 0], u8 = v => v < 0 ? 0 : v > 1 ? 255 : v * 255 + .5;
    plants.season(env.uSeason.value, env.uMeadow.value);
    if (cell === COARSE && had?.A.length === A.length) { A.set(had.A); B.set(had.B); } else for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const x = f.x0 + (i + .5) * cx, y = f.y0 + (j + .5) * cy; land.sample(x, y, cell, S); const lake = S.lake > .5 && S.d < 420, l = Math.hypot(S.gx, S.gy, 1), ca = canopy ? canopy(x, y, 128) : 0;
      if (lake) S.level = 0; else if (S.d < 6 && land.ribbons?.(x, y)) S.d = 6; S.slope = Math.hypot(S.gx, S.gy); S.wear = wear ? wear(x, y, 128) : 0; plants.colour(S, ca, pasture ? pasture(x, y, 128) : 0, x - G.x, y - G.y, c); for (let q = 0; q < 3; q++) A[k + q] = u8(Math.sqrt(c[q] * 4)); A[k + 3] = lake ? u8(S.d / 512 + .5) : 255;
      B[k] = u8(S.gx / l * .5 + .5); B[k + 1] = u8(S.gy / l * .5 + .5); B[k + 2] = u8(S.d < 0 && !lake && !land.ribbons?.(x, y) ? 0 : .25 + .75 * ca); B[k + 3] = u8(S.wet); if (!(i & 15)) yield; }
    rt.forEach(t => { t.needsUpdate = true; }); return rt; }
  function* build(f) { const xs = [], ys = [], line = (a, b, L) => { const n = Math.round((b - a) / CELL); for (let i = OUTFar.length - 1; i >= 0; i--) L.push(a - OUTFar[i]); for (let i = 0; i <= n; i++) L.push(a + i * CELL); for (const o of OUTFar) L.push(b + o); return n + 1; }, mx = line(f.x0, f.x1, xs), my = line(f.y0, f.y1, ys), nx = xs.length, ny = ys.length, H = new Float32Array(nx * ny), g0 = new THREE.Group(), step = 24; g0.name = 'far land';
    if (had?.H.length === H.length) H.set(had.H); else for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { land.sample(Math.min(f.x1 - 60, Math.max(f.x0 + 60, xs[i])), Math.min(f.y1 - 60, Math.max(f.y0 + 60, ys[j])), CELL, S);      // outside its own box the land just goes on as it is at the edge: working out country forty miles off takes a phone minutes
      H[j * nx + i] = S.d < 0 ? S.level + (S.lake > .5 ? .5 : 1) : Math.max(S.h, S.level + 1); if (!(i & 15)) yield; }
    worked = { H }; const hp = new Uint16Array(mx * my); for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) hp[j * mx + i] = THREE.DataUtils.toHalfFloat(H[(j + OUTFar.length) * nx + i + OUTFar.length]); const T = new THREE.DataTexture(hp, mx, my, THREE.RedFormat, THREE.HalfFloatType); T.minFilter = T.magFilter = THREE.LinearFilter; T.needsUpdate = true;
    for (let b = 0; b < ny - 1; b += step) for (let a = 0; a < nx - 1; a += step) { const m = Math.min(step, nx - 1 - a), n = Math.min(step, ny - 1 - b), P = new Float32Array((m + 1) * (n + 1) * 3), N = new Float32Array(P.length), I = [], at = (u, v) => H[Math.min(ny - 1, Math.max(0, v)) * nx + Math.min(nx - 1, Math.max(0, u))];
      for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= m; i++, k++) { const p = a + i, q = b + j; P[k * 3] = xs[p]; P[k * 3 + 1] = at(p, q); P[k * 3 + 2] = -ys[q]; N[k * 3 + 1] = 1; if (i < m && j < n) { const e = k + m + 1; I.push(k, k + 1, e + 1, k, e + 1, e); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); g.computeBoundingSphere(); const me = new THREE.Mesh(g, mat); me.name = 'far land'; me.matrixAutoUpdate = false; me.renderOrder = 60; g0.add(me); yield; }
    return { g0, T, mx, my }; }
  const drop = f => { f?.rt?.forEach(t => t.dispose()); };
  function* make(f, cells) { const M = f.mesh || (f.mesh = yield* build(f)); for (const c of cells) { const rt = yield* colours(f, c), old = f.rt; f.rt = rt; if (frame !== f) { if (frame) { drop(frame); scene.remove(frame.mesh.g0); frame.mesh.g0.children.forEach(o => o.geometry.dispose()); frame.mesh.T.dispose(); } frame = f; scene.add(M.g0); }
      uniforms.uC.value = rt[0]; uniforms.uI.value = rt[1]; uniforms.uBox.value.set(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0); uniforms.uFarH.value = M.T; uniforms.uFarBox.value.set(f.x0 - CELL / 2, f.y0 - CELL / 2, M.mx * CELL, M.my * CELL); old?.forEach(t => t.dispose()); yield; } }
  const map = () => ({ x0: W.x0, x1: W.x1, y0: W.y0, y1: W.y1 }), COARSE = 640;
  const run = ms => { if (!job) return true; const t = performance.now() + ms; do if (job.next().done) { job = null; return true; } while (performance.now() < t); return false; };
  const F = { uniforms, get ready() { return !!frame; }, get busy() { return !!job; }, get frame() { return frame; },
    /** the coarse picture, while the page still loads */ async first(pause) { await kept('far country', `${CELL} ${env.uSeason.value}`, async () => null).then(k => { had = k; }); job = make(want = map(), [COARSE]); while (!run(40)) await pause(); if (!had) await kept('far country', `${CELL} ${env.uSeason.value}`, async () => ({ H: worked.H, A: uniforms.uC.value.image.data, B: uniforms.uI.value.image.data })); had = worked = null; job = make(want, [fine]); },
    work(ms, x, y) { uniforms.uOff.value.set(G.x, G.y); if (!job && x !== undefined) { const M = 8000, inMap = x > W.x0 - M && x < W.x1 + M && y > W.y0 - M && y < W.y1 + M, f = want; if (inMap ? f.x0 !== W.x0 || f.y0 !== W.y0 : x < f.x0 + 20000 || x > f.x1 - 20000 || y < f.y0 + 20000 || y > f.y1 - 20000) { if (inMap) want = map(); else { const cx = Math.round(x / 10000) * 10000, cy = Math.round(y / 10000) * 10000; want = { x0: cx - 60000, x1: cx + 60000, y0: cy - 60000, y1: cy + 60000 }; } job = make(want, [COARSE, inMap ? fine : 400]); } } return run(ms); },
    refresh() { if (frame) { const f = { ...frame, rt: frame.rt }; void f; job = make(frame, [COARSE, fine]); } } };
  return F;
}

const far = {
__proto__: null,
createFar,
farLand
};

/* ============ Soil maps ===================================================================================================== */
// Slow facts about the ground worked out once per camera step on the GPU and kept in small filtered pictures (256 x 256, seven layers):
//   0-2  plant cover for the three field windows: colour (stored as sqrt(4c)) + share of soil hidden
//   3-5  sand, wet, wear, canopy
//   6    near window only: trail direction (doubled angle), wallow 0..1, trodden depth 0..1
// The pixel shader then needs two filtered reads where it used to do 24 raw fetches and all the plant rules.
const MAPS_GLSL = /* glsl */`
uniform highp sampler2DArray uMap;
float mIn(int l, vec2 p){ vec2 d=abs(p-uFc[l].xy); return max(d.x,d.y)/uFc[l].w; }
vec4 mAt(int l, int row, vec2 p){ return textureLod(uMap,vec3(p/(uFc[l].z*256.),float(l+row)),0.); }
vec4 mTrail(vec2 p){ return textureLod(uMap,vec3(p/(uFc[0].z*256.),6.),0.)*vec4(2,2,1,1)-vec4(1,1,0,0); }
void maps(vec2 p, out vec4 a, out vec4 b){ float k=mIn(0,p); int l=0; if(k>=.93){ l=1; k=mIn(1,p); if(k>=.93) l=2; } a=mAt(l,0,p); b=mAt(l,3,p);
  if(l<2&&k>.86){ float m=smoothstep(.86,.93,k); a=mix(a,mAt(l+1,0,p),m); b=mix(b,mAt(l+1,3,p),m); } a.rgb*=a.rgb*.25; }
`;
function groundMaps(field, env) {
  const rt = new THREE.WebGLArrayRenderTarget(256, 256, 7, { depthBuffer: false }), T = rt.texture; T.wrapS = T.wrapT = THREE.RepeatWrapping; T.minFilter = T.magFilter = THREE.LinearFilter; T.generateMipmaps = false;
  const uLv = { value: 0 }, uKind = { value: 0 }, m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...env, uWallow: { value: 1 }, ...field.uniforms, uLv, uKind }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: ENV_GLSL + FIELD_GLSL + RULES_GLSL + COVER_GLSL + /* glsl */`
uniform int uLv, uKind; uniform float uWallow; vec4 raw(vec2 g, int row){ ivec2 i=ivec2(mod(g,256.))+ivec2(0,row*256); return uLv==0?texelFetch(uFA0,i,0):uLv==1?texelFetch(uFA1,i,0):texelFetch(uFA2,i,0); }
void main(){ vec4 F=uLv==0?uFc[0]:uLv==1?uFc[1]:uFc[2]; vec2 px=gl_FragCoord.xy-.5, g=px+256.*floor((F.xy/F.z-px)/256.+.5), p=(g+.5)*F.z; vec4 a=raw(g,0), b=raw(g,1), c=raw(g,2);
  if(uLv>0){ float m=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) m+=raw(g+vec2(i,j),1).w; b.w=min(b.w,max(0.,m-b.w)*.4); } // a narrow trail caught by a lone sample of a coarse window would show as dots
  if(uKind==1){ gl_FragColor=vec4(a.z,a.y,b.w,c.x); return; }
  if(uKind==2){ float m=0., far=0.; vec2 T=vec2(0); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=g+vec2(i,j); m+=raw(o,1).w*(i==0&&j==0?2.:1.); vec2 e=vec2(raw(o+vec2(1,0),1).w-raw(o-vec2(1,0),1).w,raw(o+vec2(0,1),1).w-raw(o-vec2(0,1),1).w); T+=vec2(e.y*e.y-e.x*e.x,-2.*e.x*e.y); }
    float yard=0.; for(int i=0;i<12;i++){ float t=float(i)*.5236; vec2 d=vec2(cos(t),sin(t)); far+=raw(g+floor(d*2.6+.5),1).w; yard+=raw(g+floor(d*10.+.5),1).w; } /* wide bare ground is a yard, not a wallow */ T/=max(length(T),.02); gl_FragColor=vec4(T*.5+.5,smoothstep(.52,.86,far/12.)*(1.-smoothstep(.22,.42,yard/12.))*uWallow,m/10.); return; }
  Fld f=Fld(a.x,a.y,a.z,a.w,b.x,b.y,b.z,b.w,c.x,c.y); ivec2 q=ivec2(px)+ivec2(0,uLv*256); vec2 n=texelFetch(uFS,q,0).yz; float s2=dot(n,n), slope=sqrt(s2/max(.05,1.-s2)); float r[11]; communities(f,r); float cov=coverOnSlope(f,r,slope);
  vec3 cc=coverColorR(r,p); if(c.z>.5&&c.z<10.){ float k=floor(c.z), a=smoothstep(-.5*F.z,.5*F.z,c.w); cc=mix(cc,cropColor(k),a); cov=mix(cov,cropCover(k),a); }
  gl_FragColor=vec4(sqrt(cc*4.),cov); }` });
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), m); quad.frustumCulled = false; const sc = new THREE.Scene(), cam = new THREE.Camera(); sc.add(quad);
  const seen = [-1, -1, -1]; let season = -1;
  return { uMap: { value: T }, update(R) { if (Math.abs(env.uSeason.value - season) > .004) { season = env.uSeason.value; seen.fill(-1); }
      let old, ac, busy = false; for (let l = 0; l < 3; l++) { const v = field.lv[l].a.version; if (v === seen[l]) continue; seen[l] = v; if (!busy) { busy = true; old = R.getRenderTarget(); ac = R.autoClear; R.autoClear = false; }
        uLv.value = l; for (let k = 0; k < (l ? 2 : 3); k++) { uKind.value = k; R.setRenderTarget(rt, k * 3 + l); R.render(sc, cam); } }
      if (busy) { R.setRenderTarget(old); R.autoClear = ac; } }, dispose() { rt.dispose(); m.dispose(); quad.geometry.dispose(); } };
}

/* ============ Ground mesh =================================================================================================== */
// The same nested rings as core/clipterrain.js (identical vertices, so carpets that lie on the ground still fit), but in two draws:
// the innermost ring always whole, and all outer rings in one index list. The list exists twice: sorted by compass sector, of which only the wedge the camera looks into is drawn,
// and sorted by ring, for looking down, when only the rings within reach of the top edge of the picture are drawn.
const SEC = 48, M = 64;
function wedgeTerrain(material, rings, order) {
  const n = M + 1, H = M / 2, pos = new Float32Array(n * n * rings * 3), core = [], sect = Array.from({ length: SEC }, () => []);
  for (let r = 0, k = 0; r < rings; r++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { pos[k++] = i - H; pos[k++] = j - H; pos[k++] = r; }
  for (let r = 0; r < rings; r++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { if (r && i >= M / 4 + 1 && i < M * 3 / 4 - 1 && j >= M / 4 + 1 && j < M * 3 / 4 - 1) continue;
    const a = r * n * n + j * n + i, o = r ? sect[Math.floor((Math.atan2(i + .5 - H, j + .5 - H) / (2 * Math.PI) + 1) * SEC) % SEC] : core; o.push(a, a + 1, a + n + 1, a, a + n + 1, a + n); }
  const byRing = [], upTo = [0, 0]; for (let r = 1; r < rings; r++) { for (const o of sect) for (let i = 0; i < o.length; i += 6) if (Math.floor(o[i] / (n * n)) === r) for (let k = 0; k < 6; k++) byRing.push(o[i + k]); upTo.push(byRing.length); }
  const at = new THREE.BufferAttribute(pos, 3), start = [0]; const idx = []; for (let k = 0; k < SEC * 2; k++) { for (const v of sect[k % SEC]) idx.push(v); start.push(idx.length); }
  const mk = ix => { const g = new THREE.BufferGeometry(); g.setAttribute('position', at); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.renderOrder = order; return m; };
  const near = mk(core), far = mk(idx), down_ = mk(byRing), group = new THREE.Group(), v = new THREE.Vector3(); group.add(near, far, down_); far.geometry.setDrawRange(0, start[SEC]);
  group.look = (cam, ground) => { const e = cam.projectionMatrix.elements, tx = (1 + Math.abs(e[8])) / e[0], ty = (1 + Math.abs(e[9])) / e[5]; v.set(0, 0, -1).applyQuaternion(cam.quaternion); const dx = v.x, dz = v.z, az = Math.atan2(dx, -dz); let half = 0, down = Math.asin(Math.min(1, Math.abs(v.y))) + Math.atan(Math.hypot(tx, ty));
    if (down < 1.45) for (let k = 0; k < 4; k++) { v.set(k & 1 ? tx : -tx, k & 2 ? ty : -ty, -1).applyQuaternion(cam.quaternion); half = Math.max(half, Math.abs(Math.atan2(dx * v.z - dz * v.x, dx * v.x + dz * v.z))); } else half = Math.PI;
    half += .26; let a = 0, c = SEC - 1; const u = SEC / (2 * Math.PI); if (half * 2 < Math.PI * 2 * (1 - 1 / SEC)) { a = Math.floor((az - half) * u); c = Math.floor((az + half) * u); } // .26 rad covers the ring centre not being exactly under the camera
    const w = ((a % SEC) + SEC) % SEC, n0 = start[w], n1 = start[w + c - a + 1]; let top = -2; for (let k = 0; k < 4; k++) { v.set(k & 1 ? tx : -tx, k & 2 ? ty : -ty, -1).applyQuaternion(cam.quaternion); top = Math.max(top, v.y / Math.hypot(v.x, v.z)); }
    let R = rings - 1; if (top < -.05) { const reach = (Math.max(0, cam.position.y - ground) + 120) * 1.3 / -top; R = Math.min(R, Math.max(1, Math.ceil(Math.log2(reach / 23)))); } // 120 ft allows for the land falling away in front
    const flat = upTo[R + 1] < n1 - n0; far.visible = !flat; down_.visible = flat; if (flat) down_.geometry.setDrawRange(0, upTo[R + 1]); else far.geometry.setDrawRange(n0, n1 - n0); };
  return group;
}

/* ============ Mud, ruts and tracks of the ground ============================================================================ */
// Dirt roads, footpaths and the tracks pressed into them are part of the ground's own shape at every distance. Nothing is laid on top and nothing appears as you come near.
// Six pictures round the eye hold them, each twice as wide and half as fine as the one before (at the fast level .4 ft a cell out to 35 ft, .8 ft to 70 ft ... 12.8 ft to 1,100 ft). One goes over
// into the next by degrees, and so does the mesh drawn from them: its corners slide together until they are the corners of the wider one.
//   uRA (half float): feet above the broad shape of the land, its slope east and north, cavity .5 = flat.   uRB (bytes): wear, wet, water depth (d * 1.6 - .6 ft), sun reaching the spot
// Only what the camera newly comes near is worked out, a few blocks a frame. The one thing that moves is the ground under a wheel or a foot, see "Wheel tracks".
const NO_ROADS = { at: (x, y, o) => o, any: () => false, height: () => 0 };
const S = 8, ROAD_LEVELS = 6, half = THREE.DataUtils.toHalfFloat;
const ROAD_GLSL = /* glsl */`
#define RL ${ROAD_LEVELS}
uniform highp sampler2DArray uRA, uRB; uniform vec4 uRW; // cell ft and cells a side of the finest picture, feet from the eye to its rim, 1 = roads near
float gRK=1.; // 1, going to 0 where the widest picture ends and the land's own coarse maps take over
float roadD(vec2 p){ vec2 e=abs(p-vec2(uCam.x,-uCam.z)); return max(e.x,e.y)/uRW.z; }
bool road0(vec2 p, out vec4 A, out vec4 B){ A=vec4(0,0,0,.5); B=vec4(0,0,-.6,1); gRK=1.; if(uRW.w<.5) return false; float d=roadD(p), m=d/.68; if(m>=float(1<<(RL-1))) return false;
  int l=m<1.?0:int(ceil(log2(m))); float s=exp2(float(l)), k=smoothstep(.55,.68,d/s); vec2 u=(p/(uRW.x*s)+.5)/uRW.y; A=textureLod(uRA,vec3(u,float(l)),0.); B=textureLod(uRB,vec3(u,float(l)),0.);
  if(k>0.){ if(l<RL-1){ u=(p/(uRW.x*s*2.)+.5)/uRW.y; A=mix(A,textureLod(uRA,vec3(u,float(l+1)),0.),k); B=mix(B,textureLod(uRB,vec3(u,float(l+1)),0.),k); } else { gRK=1.-k; A.xyz*=gRK; A.w=mix(.5,A.w,gRK); } }
  B.z=B.z*1.6-.6; return B.x>.004||abs(A.x)>.002; }
${TRACK_GLSL}
// with the tracks of wheels and feet pressed into it: gTK.x feet up or down, gTK.y how trodden. They run on beside the road
bool road(vec2 p, out vec4 A, out vec4 B){ bool r=road0(p,A,B); if(uTW.w<.5) return r; gTK=tkAt(p); if(abs(gTK.x)+gTK.y<.004) return r; if(!r||B.x<.05) B.z=-.6; A.x+=gTK.x; A.w=clamp(A.w+gTK.x*1.1,0.,1.); B.z-=gTK.x*smoothstep(-.56,-.38,B.z); return true; }
`;
/** the same for places without dirt roads */
const ROAD_OFF = 'const vec4 uRW=vec4(1,1,1,0), uTW=vec4(1,1,1,0); vec4 gTK=vec4(0); float gRK=1.; vec4 tkAt(vec2 p){ return vec4(0); } bool road(vec2 p, out vec4 A, out vec4 B){ A=vec4(0,0,0,.5); B=vec4(0,0,-.6,1); return false; }\n';
/** trail (optional, land.trail): {any(x, y, r), wear(x, y), height(x, y)}: paths of feet and hooves, drawn in the same fine pictures as wheel ruts wherever no road lies */
function roadWindow({ D = NO_ROADS, trail = null, tracks, field, renderer, n = 256, cell = .4 }) {
  const TW = tracks ? trackWindow(tracks, renderer) : null, LV = ROAD_LEVELS, NB = n / S, HB = NB / 2, A = new Uint16Array(n * n * 4 * LV), B = new Uint8Array(n * n * 4 * LV);
  const mk = (d, type) => { const t = new THREE.DataArrayTexture(d, n, n, LV); t.format = THREE.RGBAFormat; t.type = type; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  // sub: how many places a side one cell asks for, so that a wide cell holds the mean of its ruts and not the luck of one spot
  const lv = Array.from({ length: LV }, (_, l) => ({ l, cell: cell * 2 ** l, sub: [1, 1, 2, 3, 3, 4][l], H: new Float32Array(n * n), W: new Uint8Array(n * n * 3), id: new Float64Array(NB * NB).fill(NaN), on: new Uint8Array(NB * NB), rim: new Uint8Array(NB * NB), bx: NaN, by: NaN, todo: [] }));
  const uRA = { value: mk(A, THREE.HalfFloatType) }, uRB = { value: mk(B, THREE.UnsignedByteType) }, uRW = { value: new THREE.Vector4(cell, n, cell * n / 2, 0) }, o = { edge: 0 }, sun = new THREE.Vector3(), wrap = v => ((v % NB) + NB) % NB, N = 256, key = (i, j) => i * 16777216 + j;
  // the broad shape below: just what the shaders read (fA). While the fine window of the land is being made anew they show the next wider one, and the ruts have to be measured from that one too:
  // measured from the other, a whole patch of road round the car dropped or rose by up to a foot, with stretched walls at its edge
  const F = field, off = k => F.uniforms.uFc.value[k].x > 1e8, shown = () => off(0) ? off(1) ? 2 : 1 : 0; let base = 0; const coarse = (x, y) => { const L = F.lv[base], d = L.a.image.data, gx = x / L.cell - .5, gy = y / L.cell - .5, i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, q = (a, b) => d[(((b % N) + N) % N * N + ((a % N) + N) % N) * 4]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  for (let i = 0; i < n * n * LV; i++) { A[i * 4 + 3] = half(.5); B[i * 4 + 3] = 255; }
  const Z = new Float32Array(n * n), ZK = new Float32Array(n * n), P = { h: 0, w: 0, t: 0, a: -.6, z: 0, k: 0 };      // Z, ZK: the finished height of the finest cells and how much of it counts (2: a path)
       // one cell: feet above the broad shape, wear, wet, water above the ground
  function roadCell(L, x, y) { const c = L.cell, m = L.sub; P.h = P.w = P.t = P.a = 0; 
    if (!L.l) { P.a = -.6; D.at(x, y, o); if (o.edge > 0) { P.z = D.height(x, y) + o.dz; P.k = Math.min(1, o.edge * 3); P.h = (P.z - coarse(x, y)) * P.k; P.w = Math.max(o.wear, .06); P.t = o.wet; P.a = Math.max(-.6, o.under ?? -.6); } return; }
    D.at(x, y, o, 0, true); if (o.d > 1e8) { P.a = -.6; return; } const broad = o.edge > 0 ? o.dz : 0;
    for (let q = 0; q < m; q++) for (let p = 0; p < m; p++) { D.at(x + ((p + .5) / m - .5) * c, y + ((q + .5) / m - .5) * c, o); if (o.edge <= 0) { P.a -= .25; continue; } P.w += Math.max(o.wear, .06); P.t += o.wet; P.h += o.dz; P.a += Math.max(-.25, o.under ?? -1); }
    const k = 1 / (m * m); P.w *= k; P.t *= k; P.h *= k; P.a *= k; if (P.a < -.24) P.a = -.6; if (P.w > 0) P.h -= broad; }
  function trailCell(L, x, y) { const c = L.cell; P.t = 0; P.a = -.6; if (!L.l) { P.w = trail.wear(x, y); P.z = trail.height(x, y); P.k = 2; P.h = Math.max(-1.6, Math.min(1.2, P.z - coarse(x, y))); } else { P.h = P.w = 0; for (let q = 0; q < 4; q++) P.w += trail.wear(x + ((q & 1) - .5) * c * .5, y + ((q >> 1) - .5) * c * .5) / 4; } P.w = Math.max(P.w, .055); } // .055: too little to thin the grass, enough to tell the shaders that this fine picture counts here, not the coarse map
  /** works out one block of 8 x 8 cells; L.on: 1 = something lies here, 2 = it has a shape of its own and the fine mesh draws it. L.rim: at which sides that shape runs up to the block's border, so the block beside it is drawn too */
  function fill(L, bi, bj) { const c = L.cell, si = wrap(bi) * S, sj = wrap(bj) * S, slot = wrap(bj) * NB + wrap(bi), w = S * c, was = L.on[slot], mx = (bi + .5) * w, my = (bj + .5) * w, isRoad = D.any(mx, my, w / 2), isTrail = !!trail && c < 7 && trail.any(mx, my, w * .71 + 5); let any = false, high = false, rim = 0; L.id[slot] = key(bi, bj);
    if (isRoad || isTrail) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (bi * S + i) * c, y = (bj * S + j) * c, k = (sj + j) * n + si + i; P.w = P.k = 0; if (isRoad) roadCell(L, x, y); let own = P.w > 0; if (!own && isTrail) { trailCell(L, x, y); own = Math.abs(P.h) > .008; } else if (!own) { P.h = P.t = 0; P.a = -.6; } if (own) { high = true; rim |= (i < 3 ? 1 : 0) | (i > 4 ? 2 : 0) | (j < 3 ? 4 : 0) | (j > 4 ? 8 : 0); }
      if (P.w > 0) any = true; L.H[k] = P.h; if (!L.l) { Z[k] = P.z; ZK[k] = P.w > 0 ? P.k : 0; } L.W[k * 3] = Math.min(1, P.w) * 255; L.W[k * 3 + 1] = Math.min(1, P.t) * 255; L.W[k * 3 + 2] = Math.max(0, Math.min(1, (P.a + .6) / 1.6)) * 255; }
    if (!any && was) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = (sj + j) * n + si + i; L.H[k] = 0; L.W[k * 3] = L.W[k * 3 + 1] = L.W[k * 3 + 2] = 0; }
    L.on[slot] = high ? 2 : any ? 1 : 0; L.rim[slot] = rim; return any || was; }
  /** does the fine mesh draw block (i, j)? */
  const shaped = (L, i, j) => { const r = (a, b) => L.rim[wrap(j + b) * NB + wrap(i + a)]; return L.on[wrap(j) * NB + wrap(i)] === 2 || (r(-1, 0) & 2) > 0 || (r(1, 0) & 1) > 0 || (r(0, -1) & 8) > 0 || (r(0, 1) & 4) > 0 || (r(-1, -1) & 10) === 10 || (r(1, -1) & 9) === 9 || (r(-1, 1) & 6) === 6 || (r(1, 1) & 5) === 5; };
  /** slopes, hollows and the sun's reach of a block, from its own cells and its neighbors' */
  function finish(L, bi, bj) { const c = L.cell, si = wrap(bi) * S, sj = wrap(bj) * S, M = n - 1, H = L.H, W = L.W, off = L.l * n * n * 4, dx = sun.x, dy = -sun.z, hl = Math.max(.05, Math.hypot(dx, dy)), ux = dx / hl, uy = dy / hl, tan = Math.max(.12, sun.y) / hl, lit = L.on[wrap(bj) * NB + wrap(bi)] && L.l < 4, r = Math.max(1, Math.round(1.2 / c)), pace = Math.min(1.15, .92 / c), reach = Math.min(9, Math.ceil(4.2 / (pace * c)));
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = si + i, y = sj + j, k = y * n + x, h = H[k], a = H[y * n + ((x - 1) & M)], b = H[y * n + ((x + 1) & M)], d = H[((y - 1) & M) * n + x], e = H[((y + 1) & M) * n + x], q = (off + k * 4), cav = lit ? (H[y * n + ((x - r) & M)] + H[y * n + ((x + r) & M)] + H[((y - r) & M) * n + x] + H[((y + r) & M) * n + x]) / 4 - h : 0;
      A[q] = half(h); A[q + 1] = half((b - a) / (2 * c)); A[q + 2] = half((e - d) / (2 * c)); A[q + 3] = half(Math.max(0, Math.min(1, .5 - cav * 1.3))); let s = 1; if (lit) for (let m = 1; m <= reach; m++) { const g = m * pace, X = x + ux * g, Y = y + uy * g, xi = Math.floor(X), yi = Math.floor(Y), u = X - xi, v = Y - yi, r0 = (yi & M) * n, r1 = ((yi + 1) & M) * n, z = (H[r0 + (xi & M)] * (1 - u) + H[r0 + ((xi + 1) & M)] * u) * (1 - v) + (H[r1 + (xi & M)] * (1 - u) + H[r1 + ((xi + 1) & M)] * u) * v; s = Math.min(s, 1 - (z - h - g * c * tan) / (.05 + g * c * .035)); }
      B[q] = W[k * 3]; B[q + 1] = W[k * 3 + 1]; B[q + 2] = W[k * 3 + 2]; B[q + 3] = Math.max(0, Math.min(1, s)) * 255; } }
  function send(L, rows) { const gl = renderer.getContext(), st = renderer.state, R = renderer.properties, a = R.get(uRA.value).__webglTexture, b = R.get(uRB.value).__webglTexture, T = gl.TEXTURE_2D_ARRAY, m = n * n * 4; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    for (let r = 0; r < NB; r++) { if (!rows[r]) continue; const r0 = r; while (r + 1 < NB && rows[r + 1]) r++; const y = r0 * S, h = (r + 1 - r0) * S, at = L.l * m + y * n * 4; st.bindTexture(T, a); gl.texSubImage3D(T, 0, 0, y, L.l, n, h, 1, gl.RGBA, gl.HALF_FLOAT, A, at); st.bindTexture(T, b); gl.texSubImage3D(T, 0, 0, y, L.l, n, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, B, at); } }
  let sent = false; const stats = { ms: 0, blocks: 0, uploads: 0 }, NEED = HB - 2;      // blocks nearer than NEED to the middle are looked at now, the rim beyond may wait a few frames
  return { calm: false, /** everything worked out so far, and how to go on from it */ state: () => ({ lv: lv.map(({ H, W, id, on, rim, bx, by }) => ({ H, W, id, on, rim, bx, by })), Z, ZK, A, B, base, sun: sun.toArray(), w: uRW.value.w }), take(s) { s.lv.forEach((q, l) => { const L = lv[l]; for (const k of ['H', 'W', 'id', 'on', 'rim']) L[k].set(q[k]); L.bx = q.bx; L.by = q.by; L.todo = []; L.old = null; }); Z.set(s.Z); ZK.set(s.ZK); A.set(s.A); B.set(s.B); base = s.base; sun.fromArray(s.sun); uRW.value.w = s.w; uRA.value.needsUpdate = uRB.value.needsUpdate = true; }, left() { let n = 0; for (const L of lv) n += L.todo.length / 3 + (L.old?.length || 0); return n; }, height: coarse, uniforms: { uRA, uRB, uRW, uTK: TW ? TW.uniforms.uTK : { value: null }, uTW: TW ? TW.uniforms.uTW : { value: new THREE.Vector4(1, 1, 1, 0) } }, tracks: tracks || null, zero: { x: 0, y: 0 }, D, n, cell, S, NB, stats, lv, shaped, near: lv[0],
    /** x, y camera on the map; ms = time it may take while driving. A jump to a new place is filled at once. */
    update(x, y, ms = 1.2, gx = 0, gy = 0) { const t0 = performance.now(), calm = this.calm; if (calm) ms = 25; this.zero.x = gx; this.zero.y = gy; TW?.update(x + gx, y + gy); const R = lv[LV - 1].cell * n / 2; stats.blocks = stats.uploads = 0; uRW.value.w = D.any(x, y, R * .8) || trail?.any(x, y, R * .4) ? 1 : 0; if (!uRW.value.w) return; const relight = sun.distanceToSquared(env.uSunDir.value) > 1e-4; if (relight) sun.copy(env.uSunDir.value);
      const now = shown(), other = now !== base; if (other) { base = now; const L = lv[0]; for (let q = 0; q < NB; q++) for (let p = 0; p < NB; p++) { const id = L.id[q * NB + p]; if (!(id === id) || !L.on[q * NB + p]) continue; const bi = Math.round(id / 16777216), bj = id - bi * 16777216; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = (q * S + j) * n + p * S + i, w = ZK[k]; if (!w) continue; const d = Z[k] - coarse((bi * S + i) * L.cell, (bj * S + j) * L.cell); L.H[k] = w === 2 ? Math.max(-1.6, Math.min(1.2, d)) : d * w; } } }
      if (!sent) { renderer.initTexture(uRA.value); renderer.initTexture(uRB.value); sent = true; }
      for (const L of lv) { const w = L.cell * S, bx = Math.floor(x / w + .5), by = Math.floor(y / w + .5); if (bx !== L.bx || by !== L.by) { L.bx = bx; L.by = by; L.todo.length = 0; for (let j = by - HB; j < by + HB; j++) for (let i = bx - HB; i < bx + HB; i++) if (L.id[wrap(j) * NB + wrap(i)] !== key(i, j)) L.todo.push(i, j, Math.max(Math.abs(i + .5 - bx), Math.abs(j + .5 - by))); }
        const anew = relight || other && !L.l; if (!L.todo.length && !anew && !L.old?.length) continue; const done = new Set(), left = []; for (let k = 0; k < L.todo.length; k += 3) { const i = L.todo[k], j = L.todo[k + 1]; if (L.todo[k + 2] < NEED && !calm || performance.now() - t0 < ms) { stats.blocks++; if (fill(L, i, j)) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) done.add(key(i + a, j + b)); } else left.push(i, j, L.todo[k + 2]); } L.todo = left; while (L.old?.length && !left.length && performance.now() - t0 < ms) { const k = L.old.pop(), i = Math.round(k / 16777216), j = k - i * 16777216; if (L.id[wrap(j) * NB + wrap(i)] !== k) continue; stats.blocks++; if (fill(L, i, j)) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) done.add(key(i + a, j + b)); }
        if (anew) for (let j = by - HB; j < by + HB; j++) for (let i = bx - HB; i < bx + HB; i++) if (L.on[wrap(j) * NB + wrap(i)]) done.add(key(i, j));
        if (done.size) { const rows = new Uint8Array(NB); for (const k of done) { const i = Math.round(k / 16777216), j = k - i * 16777216; if (L.id[wrap(j) * NB + wrap(i)] === k) { finish(L, i, j); rows[wrap(j)] = 1; } } send(L, rows); stats.uploads++; } }
      stats.ms = performance.now() - t0; },
    /** after roads, wear or the land changed. softly: what shows stays until it has been worked out again, a little in every picture */ clear(softly) { for (const L of lv) if (softly) { L.old = [...L.id].filter(k => k === k); const w = L.cell * S, x = L.bx, y = L.by; L.old.sort((p, q) => { const f = k => { const i = Math.round(k / 16777216), j = k - i * 16777216; return Math.max(Math.abs(i - x), Math.abs(j - y)); }; return f(q) - f(p); }); } else { L.id.fill(NaN); L.bx = NaN; L.old = null; } },
    dispose() { TW?.dispose(); uRA.value.dispose(); uRB.value.dispose(); } };
}
/** The mesh of all that: patches of 8 x 8 cells where a road, a path or a track has a shape of its own, every ring twice as coarse as the one inside it. The wide ground mesh leaves out what lies lower than itself there (see FRAG), so ruts are cut into the land */
function roadMesh(RW, uniforms, head, frag) {
  const g = new THREE.InstancedBufferGeometry(), v = [], ix = [], n = S + 1, CAP = 4096, a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3), RIMB = 2 * Math.ceil((.34 * RW.n / S - 1) / 2) + 1; // RIMB: blocks from the middle to the rim of a ring, always past the place (.68 of the picture) where its corners have slid on to the next one's. Shorter than that, the land is cut away where no mesh lies: black holes, and ruts that drop open all at once some 35 ft ahead of a car
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) v.push(i, j, 0); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const q = j * n + i; ix.push(q, q + 1, q + n + 1, q, q + n + 1, q + n); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aT', a); g.setIndex(ix); g.instanceCount = 0; a.setUsage(THREE.DynamicDrawUsage);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, vertexShader: '#define TILE\n' + head + VERT, fragmentShader: '#define ROADMESH\n' + frag })); mesh.frustumCulled = false; mesh.renderOrder = ORDER - 1;
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), sp = new THREE.Sphere(), { shaped, tracks, zero } = RW;
  return { mesh, look(cam, ground) { let c = 0; const A = a.array, x0 = cam.position.x, y0 = -cam.position.z, up = cam.position.y - ground, on = uniforms.uRH.value = RW.uniforms.uRW.value.w || RW.uniforms.uTW.value.w ? 1 - Math.min(1, Math.max(0, (up - 180) / 240)) : 0;      // from high up the ruts are only a picture
    if (on > 0) { fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let ix0 = 0, ix1 = 0, iy0 = 0, iy1 = 0;
      for (const L of RW.lv) { const w = S * L.cell, cx = 2 * Math.round(x0 / w / 2), cy = 2 * Math.round(y0 / w / 2); sp.radius = w * .75 + 2;
        for (let j = cy - RIMB - 1; j < cy + RIMB + 1; j++) for (let i = cx - RIMB - 1; i < cx + RIMB + 1; i++) { if (i >= ix0 && i < ix1 && j >= iy0 && j < iy1) continue; const x = (i + .5) * w, y = (j + .5) * w; if (c >= CAP || !shaped(L, i, j) && !(L.l < 4 && tracks?.near(x + zero.x, y + zero.y, w / 2 + 3.2))) continue;
          sp.center.set(x, L.l < 3 ? RW.height(x, y) : ground, -y); if (L.l > 2) sp.radius = w * .75 + 60; if (!fr.intersectsSphere(sp)) continue; A[c * 3] = i * S; A[c * 3 + 1] = j * S; A[c * 3 + 2] = L.cell; c++; }
        ix0 = (cx - RIMB - 1) / 2; ix1 = (cx + RIMB + 1) / 2; iy0 = (cy - RIMB - 1) / 2; iy1 = (cy + RIMB + 1) / 2; } }
    g.instanceCount = c; mesh.visible = c > 0; if (c) { a.clearUpdateRanges(); a.addUpdateRange(0, c * 3); a.needsUpdate = true; } } };
}

/* ============ Soil surface ================================================================================================== */
// The ground itself: photographed Chicago soils that change with water, slope, sand, shade and wear, and the far look of the vegetation.
/** Knobs per quality level. relief, parallax, prints, coverNear/Far in feet; `under` = how much standing plants darken the soil at their feet; tex = soil photo size; order: after all plants, before water (which is transparent and so always later) */
const QSurface = [
  { tex: 512, nrm: 256, road: [256, .4], aniso: 1, relief: 32, parallax: 0, prints: 0, coverNear: 24, coverFar: 95, under: .34 },
  { tex: 512, nrm: 512, road: [320, .32], aniso: 4, relief: 45, parallax: 0, prints: 26, coverNear: 28, coverFar: 120, under: .34 },
  { tex: 1024, nrm: 1024, road: [384, .3], aniso: 8, relief: 45, parallax: 22, prints: 38, coverNear: 28, coverFar: 120, under: .34 }];
const RINGS = 11, ORDER = 50;
const VERT = /* glsl */`varying vec3 vW, vN; varying vec2 vP; varying vec4 vS; varying float vM;
#ifdef SKY_SHADE
#define CLOUDS_V cloudShade0
#else
#define CLOUDS_V cloudShade
#endif
${'uniform vec4 uSQ;'} uniform float uRH;
float mown(vec2 P){ float m=smoothstep(.5,.8,fRow(P,2).y); if(m>0.&&uWork>.5){ vec3 k=fWork(P); if(k.x>.5&&k.x<10.) m*=1.-smoothstep(-3.,-.5,k.z); } return m; } // lawn, not a field
#ifdef RIM
// turf that creeps over the edge of a walk: the ground's own turf, lifted on to the slab, cell by cell of 2 ft round the eye, and only where a lawn meets a sharp edge of wear
void main(){ int i=gl_InstanceID; vec2 c=(floor(vec2(uCam.x,-uCam.z)*.5)+vec2(i%RIM,i/RIM)-float(RIM/2)+.5)*2., P=c+position.xy; vW=vN=vec3(0); vP=P; vS=vec4(0); vM=0.; gl_Position=vec4(2.,2.,2.,1.);
  if(fRow(c,2).y<.8||mIn(0,P)>.86) return; float a=fB(c-vec2(1.3,0)).w, b=fB(c+vec2(1.3,0)).w, d=fB(c-vec2(0,1.3)).w, e=fB(c+vec2(0,1.3)).w; if(max(max(a,b),max(d,e))<.3||max(abs(a-b),abs(d-e))<.25) return;
  float h=fA(P).x; for(int k=0;k<4;k++){ float w=float(k)*1.5708; h=max(h,fA(P+vec2(cos(w),sin(w))*1.6).x); } vec4 B=fB(P); vec3 S=fS(P); vW=vec3(P.x,h+.11,-P.y); vN=vec3(S.y,sqrt(max(0.,1.-dot(S.yz,S.yz))),S.z); vS=vec4(S.x*CLOUDS_V(P)*carShade(P),B.x,B.y-h,0.); vec2 q=windAt(P); vS.w=dot(q,q); vM=1.; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }
#elif defined(TILE)
attribute vec3 aT; // one patch of the roads' own mesh, see roadMesh: its corner counted in cells and its cell in feet (whole numbers, so that two patches meet without a crack). Towards the rim of its ring every second corner slides on to the next, so it ends as the wider patch beside it begins
void main(){ vec2 g=aT.xy+position.xy, P=(g-mod(position.xy,2.)*smoothstep(.55,.68,roadD(g*aT.z)*uRW.x/aT.z))*aT.z; vec4 A=fA(P), B=fB(P), rA, rB; road(P,rA,rB); vW=vec3(P.x,A.x+(rA.x+max(0.,rB.z))*uRH+.015,-P.y); vP=P;
  vec3 S=fS(P); vN=vec3(S.y,sqrt(max(0.,1.-dot(S.yz,S.yz))),S.z); vS=vec4(S.x*CLOUDS_V(P)*carShade(P),B.x,B.y-A.x,0.); vec2 w=windAt(P); vS.w=dot(w,w); vM=mown(P); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }
#else
void main(){ float s=exp2(position.z); vec2 o=floor(vec2(uCam.x,-uCam.z)/(2.*s)+.5)*2.*s, g=position.xy, a=abs(g)/32.; float k=smoothstep(.72,.94,max(a.x,a.y)); // same shape as TERRAIN_VERT
  vec2 P=o+g*s, c=floor(P/(2.*s)+.001)*2.*s, odd=step(.5*s,P-c); P-=odd*s*k; vec4 A=fA(P), B=fB(P); vW=vec3(P.x,A.x,-P.y); vP=P; vec4 rA, rB=vec4(0); bool rd=road(P,rA,rB);
  vec3 S=fS(P); vec3 N=vec3(S.y,sqrt(max(0.,1.-dot(S.yz,S.yz))),S.z); if(position.z<3.5&&mIn(0,P)<.86&&!rd){ // trodden ground lies lower: dished paths, deep wallows
    vec4 t0=mTrail(P+vec2(1.6,0)), t1=mTrail(P-vec2(1.6,0)), t2=mTrail(P+vec2(0,1.6)), t3=mTrail(P-vec2(0,1.6)); vec4 d=vec4(t0.w*t0.w,t1.w*t1.w,t2.w*t2.w,t3.w*t3.w)*(.35+vec4(t0.z,t1.z,t2.z,t3.z)*.9); N=normalize(N+vec3(d.x-d.y,0.,-(d.z-d.w))*.3125*N.y); }
  vN=N; vS=vec4(S.x*CLOUDS_V(P)*carShade(P),B.x,B.y-A.x,0.); vec2 w=windAt(P); vS.w=dot(w,w); vM=mown(P); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }
#endif`;
const FRAG = /* glsl */`
precision highp sampler2DArray; ${CITY_GLSL} uniform sampler2DArray uSoil, uSoilN; uniform sampler2D uNoise; uniform vec4 uSQ; uniform vec2 uSR; uniform float uRH; varying vec3 vW, vN; varying vec2 vP; varying vec4 vS; varying float vM; // vM: mown lawn 0..1; vS: sun, feet to water, water above ground, gust
#if QL<2
#define LZ(l) (float(l)-1.) // bare loam is not loaded on the lighter levels
#else
#define LZ(l) float(l)
#endif
#define LOAM 0
#define THATCH 1
#define CLAY 2
#define MUD 3
#define CRACK 4
#define SAND 5
#define GRAVEL 6
#define PACKED 7
#define LITTER 8
const float TILE[9]=float[9](3.3,3.6,4.2,4.5,3.4,1.7,3.4,5.5,4.4); // feet per photo
// The crumbled black soil the wheels turn up: one photo, broken up by a second, turned and larger copy that takes over with distance
#define CRUMB 9
void crumbs(vec2 p, float fpm, float dist, out vec3 c, out vec3 n, out float h){ const mat2 A=mat2(.9455,.3256,-.3256,.9455), B=mat2(.5299,-.8480,.8480,.5299); const vec3 mean=vec3(.084,.064,.046); float s=1./2.9, t=s*.213, k=smoothstep(14.5,87.,dist); vec2 u=A*p*s, v=B*p*t+.37;
  vec4 a=textureLod(uSoil,vec3(u,LZ(CRUMB)),log2(fpm*TX*s)-.4), b=textureLod(uSoil,vec3(v,LZ(CRUMB)),log2(fpm*TX*t)-.4); c=mix(a.rgb*mix(vec3(1.),clamp(b.rgb/mean,.4,1.9),.55),b.rgb*mix(vec3(1.),clamp(a.rgb/mean,.5,1.7),.6),k); h=mix(a.a,b.a,k*.6);
  vec3 m=textureLod(uSoilN,vec3(u,LZ(CRUMB)),log2(fpm*NX*s)).xyz; n=vec3(((m.xy*2.-1.)*A)*(1.-.7*k),m.z); }
#if QL>0
// Two shifted copies chosen by a slow noise: no visible repeat. s = albedo+height, n = normal xy, occlusion
void soil(int l, vec2 p, vec2 dx, vec2 dy, out vec4 s, out vec3 n){ float t=TILE[l]; vec2 u=p/t; dx/=t; dy/=t; float k=vn(u*.55+float(l)*7.3)*7., i=floor(k), f=k-i; vec2 oa=sin(vec2(3.1,7.7)*(i+float(l))), ob=sin(vec2(3.1,7.7)*(i+1.+float(l))); float z=LZ(l);
  if(f<.32||f>.68){ vec2 o=f<.5?oa:ob; s=textureGrad(uSoil,vec3(u+o,z),dx,dy); n=textureGrad(uSoilN,vec3(u+o,z),dx,dy).xyz; }
  else { vec4 a=textureGrad(uSoil,vec3(u+oa,z),dx,dy), b=textureGrad(uSoil,vec3(u+ob,z),dx,dy); float m=smoothstep(.32,.68,f+.25*(b.a-a.a)); s=mix(a,b,m); n=mix(textureGrad(uSoilN,vec3(u+oa,z),dx,dy).xyz,textureGrad(uSoilN,vec3(u+ob,z),dx,dy).xyz,m); }
  n.xy=n.xy*2.-1.; }
float soilH(int l, vec2 p, vec2 dx, vec2 dy){ float t=TILE[l]; vec2 u=p/t; float k=vn(u*.55+float(l)*7.3)*7.+.5, i=floor(k); return textureGrad(uSoil,vec3(u+sin(vec2(3.1,7.7)*(i+float(l))),LZ(l)),dx/t,dy/t).a; }

#endif
// Wind ripples on dry sand: three slightly crossed wave trains that take turns, so crests fork, die out and start again. x = height, yz = its slope (feet per foot)
vec3 ripple(vec2 p, vec4 a, vec4 b){ vec2 q=p+(a.xy-.5)*vec2(.55,.9)+(b.zw-.5)*2.6; vec3 w=vec3(a.x*1.1+b.w*.7,a.y*.9+b.z*.8,a.x*.5+a.y*.9)-.45; w=clamp(w,0.,1.); w=w*w/(w.x+w.y+w.z+.12);
  vec2 k0=vec2(.93,-.37)*17., k1=vec2(.80,-.60)*20., k2=vec2(.99,-.13)*22.5; vec3 f=vec3(dot(q,k0),dot(q,k1),dot(q,k2)); vec3 sf=sin(f), ph=f+.45*sf, c=cos(ph), sn=sin(ph)*(1.+.45*cos(f))*w; float amp=clamp(1.7*b.y-.15,.12,1.2)*(.55+.9*a.w);
  return vec3(dot(c,w)*amp,-(k0*sn.x+k1*sn.y+k2*sn.z)*amp*.0125); }
#if QL>0
// Split-hoof prints: each lies along the trail (either way), turned a little, worn by weather to a different degree, blurred at the rim
float hoof(vec2 p, float amt){ float h=0.; for(int k=0;k<2;k++){ float sc=k==0?1.25:1.95; vec2 q=p*sc+float(k)*13.7, c=floor(q); float r3=h12(c+77.); if(r3<amt){ vec2 r=h22(c+3.), e=q-c-.34-.32*r; vec4 T=mTrail((c+.5-float(k)*13.7)/sc); float al=length(T.xy), a=(al>.3?.5*atan(T.y,T.x)-1.5708+(r.x-.5)*.9:r.y*6.28)+(r.x>.5?3.1416:0.);
    e=mat2(cos(a),-sin(a),sin(a),cos(a))*e; e+=(vec2(vn(p*7.),vn(p*7.+30.))-.5)*.15; float wide=.066+.03*r.y, d=length(vec2((abs(e.x)-wide-.012-.05*max(-e.y,0.))/wide,(e.y+e.x*e.x*2.)/.17)), old=sqrt(fract(r3*57.)), one=mix(1.,smoothstep(-.05,.05,e.x*(old-.5)),.6*step(.6,old));
    h+=(-(1.-smoothstep(mix(.55,.1,old),mix(1.05,1.45,old),d))+.22*(1.-smoothstep(0.,.5,abs(d-1.35))))*(k==0?1.:.7)*mix(1.,.22,old)*one; } } return h; }
vec4 gM; // micro relief weights: clods, -, hoof chance, hoof depth
float micro(vec2 p){ float h=0.; if(gM.x>.01) h+=gM.x*((vn(p*1.5)-.5)*.16+(vn(p*4.3+7.)-.5)*.06); if(gM.z>.01) h+=gM.w*hoof(p,gM.z)*.045; return h; }
#endif
#if QL>1
// Vegetation seen from afar: a few steps through a soft tufted layer. Returns 0 deep shade .. 1 lit tip
float tuft(vec2 p, vec2 sl, float fp, float tall){ float a=1.-smoothstep(.12,.5,fp), b=1.-smoothstep(.5,2.,fp), c=1.-smoothstep(2.,9.,fp); if(c<=0.) return .62; float o=0.;
  for(int i=0;i<4;i++){ float z=1.-float(i)*.27; vec2 q=p+sl*(z-1.)*-tall; float h=.55+c*(vn(q*.33)-.5)*.5+b*(vn(q*1.25+5.)-.5)*.62+a*(vn(q*5.1+11.)-.5)*.6; if(h>z||i==3){ o=mix(.62,clamp(z*.75+.45*(h-.35),0.,1.),max(c*.6,b)); break; } } return o; }
#endif
vec3 skyAt(vec3 r){ return mix(uFogCol,uSkyCol*vec3(.55,.72,1.),1.-exp(-max(r.y,0.)*4.5)); }
void main(){ float rimK=1.;
  { vec2 o_=abs(vP-uFc[2].xy); if(max(o_.x,o_.y)>uFc[2].w*.905) discard; } // the far land goes on from here (far.js)
  vec2 p=vP; vec3 N=normalize(vN), V=uCam-vW; float dist=length(V); V/=dist; vec2 dx=dFdx(p), dy=dFdy(p); float fp=max(length(dx),length(dy)), fpm=max(sqrt(length(dx)*length(dy)),1e-4), slope=length(N.xz)/N.y; vec2 L=vec2(uSunDir.x,-uSunDir.z), vm=vec2(V.x,-V.z)/max(V.y,.16);
  // two noise reads serve every slow and fast variation: a = 5, 2.4, 1.2, .6 ft lumps; b = 80, 40, 20, 10 ft (its grid turned, so the two never line up)
#if QL<1 // plain filtered reads a little sharper than the rule: explicit gradients and anisotropy cost an integrated chip twice as much
  vec4 a4=texture(uNoise,p/38.,-.8), b4=texture(uNoise,mat2(.8,.6,-.6,.8)*p/640.+.37,-.8);
#else
  vec4 a4=textureGrad(uNoise,p/38.,dx/38.,dy/38.), b4=textureGrad(uNoise,mat2(.8,.6,-.6,.8)*p/640.+.37,dx/640.,dy/640.);
#endif
#if QL<2
  vec4 ma, mb; maps(p,ma,mb); Fld f; f.h=vW.y; f.wl=vW.y+vS.z; f.wd=vS.y; f.sand=mb.x; f.wet=mb.y; f.wear=mb.z; f.canopy=mb.w; float cov=ma.a, tame=0.; vec3 wild=ma.rgb; float n1=clamp(a4.z*1.5-.25,0.,1.), n2=clamp(a4.w*1.6-.3,0.,1.), n3=a4.x, nl=b4.w, gust=vS.w;
#else
  Fld f=fld(p); if(mIn(0,p)>.76) f.wear=min(f.wear,mAt(mIn(1,p)<.9?1:2,3,p).z+max(0.,1.-smoothstep(.76,.86,mIn(0,p)))); float r[11]; communities(f,r); float cov=coverOnSlope(f,r,slope), tame=r[10]; vec3 wild=coverColorR(r,p); float n1=vn(p*.75), n2=vn(p*2.9+31.), nl=fbm(p*.06+9.), n3=fp<.12?vn(p*8.7+61.):.5; vec2 wi=windAt(p); float gust=dot(wi,wi)*(1.-tame*.8);
#endif
  vec4 rA, rB; bool rd=road(p,rA,rB); float rk=0., wz=-.6; vec3 N0=N;
#if !defined(ROADMESH) && !defined(RIM)
  if(rd&&rA.x*uRH<-.012) discard; // here the land is cut: the roads' own mesh lies lower and shows
#endif
  if(rd){ rk=smoothstep(.01,.05,rB.x)*gRK; wz=mix(-.6,rB.z,gRK); N=normalize(N+vec3(-rA.y,0.,rA.z)*N.y); f.wear=mix(f.wear,rB.x,rk); f.wet=mix(f.wet,rB.y,smoothstep(.04,.42,rB.x)*gRK); rB.x*=gRK; float tw=gTK.y*(.34+.4*smoothstep(.45,.75,f.wet)); cov*=1.-smoothstep(.10,.48,max(rB.x,tw)); f.wear=max(f.wear,tw);
    if(uTW.w>.5&&dist<90.&&abs(gTK.x)+gTK.y>.004){ float c=uTW.x*(dist<11.&&uTW.w>1.5?.5:dist<20.?1.:2.); vec2 g=vec2(tkAt(p+vec2(c,0)).x-tkAt(p-vec2(c,0)).x,tkAt(p+vec2(0,c)).x-tkAt(p-vec2(0,c)).x)/(2.*c); N=normalize(N+vec3(-g.x,0.,g.y)*N.y); } rk=max(rk,smoothstep(.1,.4,gTK.y)); } // a dirt road: its own ruts, wear and wet
  wild*=mix(vec3(1.07,1.005,.95),vec3(.93,1.,1.01),smoothstep(.2,.8,b4.y*.6+b4.x*.4))*(1.+(b4.z-.5)*.45+(b4.w-.5)*.4);
  { float k=smoothstep(.22,.55,slope)*smoothstep(40.,130.,dist)*(1.-rk)*(1.-vM); if(k>.02){ // a steep bank seen from some way off: growth and bare earth lie in streaks down the slope, as water runs
      vec2 g=normalize(vec2(N.x,-N.z)+1e-4), u=mat2(.8,.6,-.6,.8)*p/52.+.19, h=mat2(.8,.6,-.6,.8)*g*(4.2/52.); float l=log2(max(fpm*256./52.,1.)); vec4 s=textureLod(uNoise,u-h*1.5,l)+textureLod(uNoise,u-h*.5,l)+textureLod(uNoise,u+h*.5,l)+textureLod(uNoise,u+h*1.5,l); float t=(s.x*.65+s.y*.35)*.25-.5;
      wild*=1.+clamp(t*3.4,-.5,.55)*k; cov*=1.-.62*k*smoothstep(.02,.16,-t); } }
  { // from the air only (Past Cary's land has no plains this wide): stands of plants instead of one repeating tile, and a trail stays a pale thread
    float th=smoothstep(.04,.26,f.wear)*smoothstep(.80,.95,mIn(0,p))*(1.-rk); wild=mix(wild,vec3(.25,.205,.135)*mix(1.,.62,smoothstep(.55,.8,f.wet)),th*.58); }
  if(vM>.01&&f.wear>.05&&mIn(0,p)<.86){ // turf stays closed right up to a walk; only real treading, which has no sharp rim, thins it
    vec2 gw=vec2(mAt(0,3,p+vec2(1.5,0)).z-mAt(0,3,p-vec2(1.5,0)).z,mAt(0,3,p+vec2(0,1.5)).z-mAt(0,3,p-vec2(0,1.5)).z); float rim=vM*smoothstep(.3,.6,length(gw)); cov=mix(cov,.97*(1.-smoothstep(.62,.72,f.wear)),rim);
#ifdef RIM
    float e=.585-f.wear-RIMN(p)-(vn(p*13.)-.5)*.10*(1.-smoothstep(.03,.12,fpm)); if(rim<.3||e<0.||f.wear<.14) discard; f.wear=0.; cov=.99; rimK=mix(.55,1.,smoothstep(0.,.10,e)); // the outer lip is darker: turf has a thickness
#endif
  }
#ifdef RIM
  else discard;
#endif
  float gvl=0., till=0., row=0.; vec2 furrow=vec2(0); vec3 wk=fWork(p); if(wk.x>.5){ // fields and gravel
    vec2 al=vec2(cos(wk.y),sin(wk.y)), ac=vec2(-al.y,al.x); float a=dot(p,ac), l=dot(p,al);
    if(wk.x>10.) gvl=smoothstep(-1.,1.6,wk.z+(b4.w-.5)*6.+(a4.x-.5)*3.+(n1-.5)*2.);
    else if(cropEdge(p,wk.z)>0.){ vec3 cc=cropColor(wk.x); float land=cropStrips(a,l); // strips a team laid out, seen from above
      wild=cc*(1.+.34*land)*(1.+(b4.z-.5)*.30+(b4.w-.5)*.22); if(wk.x<1.5) cov=max(smoothstep(500.,1100.,dist),smoothstep(70.,240.,dist)*smoothstep(.12,.45,V.y))*.95; else if(wk.x<4.5) cov=max(cov,cropCover(wk.x)*(1.-smoothstep(.12,.72,f.wear))); // corn stands as plants of its own; from the air and far off the ground takes over its colour
     
      float gap=wk.x<1.5?4.:wk.x>4.5?1.25:.66, fd=1.-smoothstep(gap*.22,gap*.6,fp); a+=(vn(vec2(l*.05,a*.02))-.5)*1.6; row=cos(a*6.2832/gap)*fd; till=wk.x<1.5?.6:wk.x>4.5?1.:0.; furrow=-ac*sin(a*6.2832/gap)*fd*till*.42; if(wk.x<1.5){ furrow-=al*sin(l*1.5708)*fd*.14; row=.6*row+.4*cos(l*1.5708)*fd; }
      if(wk.x>1.5&&wk.x<4.5) wild*=1.+row*(wk.x>3.5?.22:.07); } }
  float br=(n1-.5)*.55+(n2-.5)*.35+(n3-.5)*.3, under=f.wl-f.h; bool sub=under>0.&&f.wd<30.; float far=max(smoothstep(uSQ.z,uSQ.w,dist),vM), vis=(1.-pow(1.-min(cov,.985),1.+2.5*(1.-V.y)))*far;
  float cf=smoothstep(.6,4.,fp), dap=1.;
#if QL<1
  if(f.canopy>.02&&cf<1.){ float c=f.canopy, t=.63*c; vec2 q=p+vec2(sin(uTime*.9+p.y*.15),cos(uTime*.7+p.x*.15))*.12; dap=mix(1.,smoothstep(t-.17,t+.15,textureLod(uNoise,q/14.,log2(fpm*256./14.)).x)*.94+.06,smoothstep(0.,.25,c)); }
#else
  if(cf<1.) dap=dapple(p,vW.y,f.canopy);
#endif
  float sunlit=vS.x;
#ifdef SKY_SHADE
  shGy=vW.y; sunlit*=sunGround(p); // the shade of buildings, on every dot by itself
#endif
  float sh=sunlit*mix(dap,1.-.62*smoothstep(0.,.6,f.canopy),cf); vec3 col=vec3(0);
  { float ck=smoothstep(3500.,6500.,dist)*smoothstep(.05,.3,f.canopy); if(ck>0.){ vec4 b7=textureLod(uNoise,(mat2(.94,-.34,.34,.94)*p)/1370.+.71,log2(max(fpm*256./1370.,1.))); wild=mix(wild,crowns(wild,f.canopy,vec4(b7.x,b4.y,b4.z,b4.w)),ck); vis=mix(vis,1.,ck*smoothstep(.12,.5,f.canopy)); sh=mix(sh,sunlit,ck); } } // woods beyond the last drawn trees: crowns, not the shaded floor
  if(vis<.965){ // ------------------------------ bare or partly bare ground
  float sandK=smoothstep(.34,.62,f.sand+br*.35), calm=sandK*(1.-rk) /* loose sand off the roads lies even */, w=clamp(f.wet+br*.10,0.,1.), wear=clamp(f.wear+br*.42*(1.-.8*calm)*smoothstep(0.,.25,f.wear),0.,1.);
  float bowl=0., deep=0.; if(f.wear>.3&&rk<.1&&mIn(0,p)<.86){ vec4 T0=mTrail(p); deep=T0.w; bowl=T0.z*smoothstep(.3,.7,wear); }
  float tr=smoothstep(.34,.72,wear), sil=sandK*tr*(1.-smoothstep(.66,.97,f.sand+br*.25*(1.-.85*calm))), mudK=max(smoothstep(.70,.86,w),(1.-smoothstep(3.,15.,f.wd+br*9.))*smoothstep(.35,.6,w)), steep=smoothstep(.24,.46,slope+br*.12)*(1.-bowl), nearW=1.-smoothstep(30.,140.,f.wd);
  float crk=(1.-smoothstep(4.,26.,f.wd+br*14.))*smoothstep(.2,1.,f.wd)*smoothstep(.42,.58,b4.z)*step(0.,f.wd)*(1.-tr*.5)+tr*mudK*smoothstep(.45,.6,nl)*.6; if(rd) crk=max(crk*(1.-rk),rk*tr*.75*smoothstep(.45,.60,b4.y*.4+a4.x*.45+(rB.y-.35)*.35+(.5-rA.w)*.35)*(1.-smoothstep(.62,.8,rB.y))*(1.-smoothstep(.12,.38,length(rA.yz)))); crk=clamp(crk*(1.-cov*.5),0.,1.);
  float lit=smoothstep(.15,.6,f.canopy+br*.3)*(1.-.93*tr); float W[9]; W[SAND]=sandK*(1.-lit*.6)*(1.-gvl); float left=1.-W[SAND], a; if(gvl>0.) tr*=1.-gvl; if(till>0.) tr*=.25; float G_=left*gvl; left-=G_;
  a=lit*.92; W[LITTER]=left*a; left*=1.-a; a=crk; W[CRACK]=left*a; left*=1.-a; a=mudK*(1.-tr*.25); W[MUD]=left*a; left*=1.-a;
  a=steep*nearW; W[CLAY]=left*a; left*=1.-a; a=steep*(1.-mudK)*.75*(1.-nearW)+tr*smoothstep(.10,.3,slope)*.3*(1.-bowl); W[GRAVEL]=left*a; left*=1.-a; a=tr*.96; W[PACKED]=left*a; left*=1.-a;
  a=(.22+.5*smoothstep(.2,.8,a4.y*.55+n2*.25+n3*.2))*smoothstep(.0,.6,cov+.15); W[THATCH]=left*a; W[LOAM]=left*(1.-a); W[GRAVEL]+=G_; W[LITTER]=max(W[LITTER],.10*tr*smoothstep(.02,.4,f.canopy)*(1.-bowl));
  float loamK=0.;
#if QL<2
  loamK=W[LOAM]/(W[LOAM]+W[THATCH]+.001); W[THATCH]+=W[LOAM]; W[LOAM]=0.; // one photo less: bare loam is the same photo darkened
#endif
  // the three heaviest; the third is subtracted so that a layer entering the list never shows as a line
  int i0=0, i1=0; float w0=0., w1=0., w2=0.;
#define TOP(i) if(W[i]>w0){ w2=w1; w1=w0; i1=i0; w0=W[i]; i0=i; } else if(W[i]>w1){ w2=w1; w1=W[i]; i1=i; } else w2=max(w2,W[i]);
  TOP(0) TOP(1) TOP(2) TOP(3) TOP(4) TOP(5) TOP(6) TOP(7) TOP(8)
  // ---- relief
  float near=1.-smoothstep(uSQ.x*.55,uSQ.x,dist), soft=smoothstep(.3,.62,w), damp=0., wl=f.h-f.wl; if(f.wd<400.) damp=(1.-smoothstep(.35,1.7,wl+br*.8))*step(0.,f.wd); if(sub) damp=1.;
  vec2 q=p, mg=vec2(0); float mh=0., pk=0., rip=0., rel=i0==LITTER||i0==GRAVEL?.13:i0==SAND?.012:.075*(1.-bowl*.6), ripK=near*sandK*(1.-damp)*(1.-smoothstep(.42,.85,cov*.9+slope*.6))*smoothstep(.34,.52,b4.y)*(1.-smoothstep(.05,.16,fp))*(1.-tr);
#if QL>1
  pk=1.-smoothstep(uSQ.y*.6,uSQ.y,dist); if(pk>0.) for(int i=0;i<2;i++) q=p-vm*(.75-soilH(i0,q,dx,dy))*rel*pk*.8;
#endif
  if(ripK>.01){ vec3 R=ripple(q,a4,b4)*ripK; rip=R.x; mg=R.yz; mh=rip*.012; }
#if QL>0
  float pr=1.-smoothstep(uSR.x*.6,uSR.x,dist); gM=vec4(near*((1.-sandK+sil)*(.55+.45*tr+.45*rk*tr)*(1.-lit*.6)*(1.-bowl*.55)+sandK*(.12+.75*tr*(1.-damp))),0.,pr*tr*mix(.20,.55,soft)*(1.-.68*bowl)*(1.-.8*rk),mix(.34,1.,soft)*(1.-sandK*.5));
  #if QL<2
  gM.x*=tr;
  #endif
  if(near>0.&&gM.x+gM.z>.01){ const float e=.035; float h0=micro(q); mg+=vec2(micro(q+vec2(e,0))-h0,micro(q+vec2(0,e))-h0)/e; mh+=h0; }
#endif
  float wash=0.; vec2 wg=vec2(0);
#if QL>0
  { float k=smoothstep(.24,.5,slope)*max(tr,steep*.6)*(1.-smoothstep(60.,170.,dist)); if(k>.02){ // rain runs down a bare face: pale and dark streaks, small runnels, seen only where the earth lies open
      vec2 g=normalize(vec2(N0.x,-N0.z)+1e-4), e=vec2(-g.y,g.x)*.16; float a0=0., a1=0.; for(int i=0;i<4;i++){ vec2 u=p+g*(float(i)-1.5)*.95; a0+=vn(u*1.7)+.5*vn(u*4.3+9.); a1+=vn((u+e)*1.7)+.5*vn((u+e)*4.3+9.); } a0*=.25; a1*=.25; wash=(a0-.75)*1.5*k; wg=e/.0256*(a1-a0)*.16*k; mg+=wg*1.1; mh+=wash*.03; } }
#endif
  // a yard: wide ground trodden by feet, hooves and wheels. Lumps, and pairs of wheel lines that wander, cross and give out. A road brings its own shape
  float yd=0., yc=0.; vec2 yg=vec2(0); if(tr>.02&&rk<.95&&dist<300.&&mIn(1,p)<.95){ yd=tr*(1.-rk)*(1.-bowl)*smoothstep(.28,.60,mAt(1,3,p).z)*(1.-smoothstep(130.,300.,dist)); if(yd>.02){
    float lod=log2(max(fpm*256./38.,1.)); const float e=.32; const vec3 wv=vec3(.50,.22,.10); float l0=dot(textureLod(uNoise,p/38.,lod).xyz,wv); yg=vec2(dot(textureLod(uNoise,(p+vec2(e,0))/38.,lod).xyz,wv)-l0,dot(textureLod(uNoise,(p+vec2(0,e))/38.,lod).xyz,wv)-l0)/e*(1.-.4*sandK);
    for(int k=0;k<2;k++){ float th=k==0?.42:1.83, sg=k==0?1.:-1.; vec2 n=vec2(-sin(th),cos(th)); float s=dot(p,n)+(b4.x-.5)*30.*sg+(b4.y-.5)*9.+(b4.z-.5)*3.*sg, i=floor(s/11.), u=s-(i+.5)*11., q=abs(abs(u)-2.4), t=clamp((.62-q)/.42,0.,1.), lie=(1.-smoothstep(.5,.9,sandK))*step(h12(vec2(i,float(k)+7.)),.66)*smoothstep(.40,.56,(k==0?b4.z:b4.w)*.55+(k==0?b4.y:b4.x)*.45);
      float c=t*t*(3.-2.*t)*lie; yc=max(yc,c); yg+=n*(.17*6.*t*(1.-t)/.42*lie*sign(abs(u)-2.4)*sign(u)); } } }
  // ---- blend the photos by weight and height
  vec3 alb=vec3(0), nn=vec3(0,0,.85); float hh;
#if QL<1
  { vec2 o=sin(vec2(3.1,7.7)*(floor(b4.z*8.+a4.x*2.)+float(i0))); float t0=TILE[i0], t1=TILE[i1]; vec4 s=textureLod(uSoil,vec3(p/t0+o,LZ(i0)),log2(fpm*TX/t0)); float k1=max(0.,w1-w2); hh=s.a; alb=s.rgb;
    if(k1>.04){ vec4 z=textureLod(uSoil,vec3(p/t1+o,LZ(i1)),log2(fpm*TX/t1)); float ka=(w0-w2)*(w0-w2)*exp2(5.*s.a), kb=k1*k1*exp2(5.*z.a), m=kb/(ka+kb+1e-5); alb=mix(alb,z.rgb,m); hh=mix(hh,z.a,m); }
    if(near>0.){ nn=textureLod(uSoilN,vec3(p/t0+o,LZ(i0)),log2(fpm*NX/t0)).xyz; nn=vec3((nn.xy*2.-1.)*near,mix(.85,nn.z,near)); } alb*=.82+.36*a4.y; }
#elif QL<2
  { vec4 s; vec3 n; soil(i0,q,dx,dy,s,n); alb=s.rgb; hh=s.a; nn=n; float k1=max(0.,w1-w2); if(k1>.03){ vec4 z; soil(i1,q,dx,dy,z,n); float ka=(w0-w2)*(w0-w2)*exp2(5.*s.a), kb=k1*k1*exp2(5.*z.a), m=kb/(ka+kb+1e-5); alb=mix(alb,z.rgb,m); hh=mix(hh,z.a,m); nn=mix(nn,n,m); } alb*=.82+.36*a4.y; }
#else
  { nn=vec3(0); float sw=0.; hh=0.; for(int i=0;i<9;i++) if(W[i]>.015){ vec4 s; vec3 n; soil(i,q,dx,dy,s,n); float k=W[i]*W[i]*exp2(9.*s.a); alb+=s.rgb*k; nn+=n*k; hh+=s.a*k; sw+=k; } alb/=sw; nn/=sw; hh/=sw; alb*=.80+.40*fbm(p*.21+3.); }
#endif
  if(loamK>0.) alb*=mix(vec3(1),vec3(.66,.70,.92),loamK*W[THATCH]/(w0+w1+w2+.001));
  alb=mix(alb,max(alb*vec3(1.9,1.7,1.4),vec3(.095,.077,.056))*(.8+.4*b4.w),W[MUD]); // wet silt reads brown in daylight, not blue-black
  alb*=mix(1.,.62+.62*smoothstep(.25,.75,a4.y),lit*.8); alb*=mix(vec3(1),vec3(1.05,1.,.93),(nl-.5)*1.6);
  alb*=mix(vec3(1),mix(vec3(1.02,1.,.97),vec3(.50,.49,.48),soft)*(.86+.28*b4.w),tr*(1.-sandK)*(1.-crk)); // trodden silt loam: warm grey-brown when dry, dark when wet
  float wm=0., pack=0., on=max((tr*(1.-sandK)+sil*.92)*(1.-bowl)*(1.-W[LITTER]*.6),till*(1.-sandK)); if(on>.01){ // the soil of every trodden place, animal trail to wagon road: dark crumbs where wheels work it, pale washed clay only where the earth stands up or breaks off at an edge, smooth and damp where a tyre has just pressed it
    vec3 c, m; float h; crumbs(p,fpm,dist,c,m,h); vec3 pale=textureLod(uSoil,vec3(p/8.5+.2,LZ(CLAY)),log2(fpm*TX/8.5)).rgb*vec3(1.62,1.46,1.34);
    float fa=max(smoothstep(60.,420.,dist),sandK*(1.-rk)*.85); /* loose sand lies even, only a road has worn and unworn places */ /* from far off the pale and the dark earth melt into each other, else a wide bare field looks like camouflage */ float up=smoothstep(.56-.20*fa,.62+.20*fa,rA.w+(a4.y-.5)*.22+(a4.w-.5)*.16+(h-.5)*.22)*smoothstep(.50-.22*fa,.62+.20*fa,b4.w*.35+a4.x*.65+(a4.z-.5)*.2)*(1.-smoothstep(.55,.75,f.wet))*(1.-.8*till); up=mix(up,.30+.25*up,fa); c=mix(c,pale*(.55+.5*h),up*.72); h=mix(h,.6,up*.5); m=mix(m,vec3(m.xy*.6,.9),up);
    c*=mix(.80+.40*b4.w,.92+.16*b4.w,calm); c*=mix(1.18,.74,smoothstep(.30,.75,f.wet)); // a dry road is a little paler than a damp one
    if(sil>.01){ float k=clamp(sil/on,0.,1.); c*=mix(vec3(1.),vec3(3.05,2.88,2.62)*mix(.72+.56*smoothstep(.25,.75,a4.x*.5+b4.w*.5),.88+.22*smoothstep(.1,.9,a4.x*.5+b4.w*.5),fa),k*(1.-.6*smoothstep(-.45,-.12,wz)*rk)); } // where sand is mixed in, the dry crumbs are pale; the bottom of the ruts keeps the dark earth
    pack=smoothstep(.12,.5,gTK.y)*smoothstep(.0,.03,-gTK.x); if(pack>.01){ c=mix(c,vec3(.074,.057,.041)*(.75+.5*h),pack*.6)*mix(1.,mix(.86,.62,smoothstep(.2,.6,f.wet)),pack); m=mix(m,vec3(m.xy*.3,.88),pack*.85); c*=1.-.34*pack*step(dot(gTK.zw,gTK.zw),.004)*(1.-smoothstep(8.,14.,dist)); // a shoe presses smooth and dark, without the tyre's bars
      float tn=(1.-smoothstep(.035,.09,fp))*pack; if(tn>.01&&dot(gTK.zw,gTK.zw)>.004){ float w=.5*atan(gTK.w,gTK.z); vec2 d=vec2(cos(w),sin(w)), q=p-(floor(p/3.2)+.5)*3.2; float a=dot(q,d)*22.4, k=dot(q,vec2(-d.y,d.x))*15., b=sin(a+1.1*sin(k)); m.xy+=d*cos(a+1.1*sin(k))*.42*tn*smoothstep(.2,.8,h+.25); c*=1.-.22*tn*smoothstep(-.1,.5,b); } } // cross bars of the tyre's tread
    wm=on*rk*smoothstep(-.10,-.005,wz+(h-.5)*.05)*step(-.55,wz); alb=mix(alb,c,on); nn=mix(nn,vec3(m.xy*mix(.9,.4,wm),m.z),on); hh=mix(hh,h,on); mg*=1.-.6*on; }
  if(yd>.02){ mg+=yg*yd; mh-=yc*.035*yd; alb*=1.-(.30*yc)*yd*(1.-.4*sandK); }
  alb*=1.+clamp(wash*1.5,-.45,.55);
  if(till>0.){ mg+=furrow; alb*=1.+row*.30*till; mh+=row*.05*till; if(wk.x<1.5) alb*=.62; } // rows: pale crest, dark furrow
  if(gvl>.01){ // cinders, ballast, broken stone: the gravel photo in the colour of its kind, trodden fines and coal dust in patches between, brown soil working through where it lies thin
    vec3 k=wk.x<11.5?vec3(.200,.188,.168):wk.x<12.5?vec3(.165,.148,.128):vec3(.300,.285,.255); float g=dot(alb,vec3(.3333))/.132; g=mix(1.,g,1.-.5*smoothstep(.1,.8,fpm)); float dust=smoothstep(.42,.70,b4.w*.5+a4.x*.35+b4.z*.25+(hh-.5)*.25), dirt=smoothstep(.55,.75,b4.y*.6+a4.y*.4+(n2-.5)*.2);
    vec3 c=k*g; c=mix(c,mix(k*.55,vec3(.040,.036,.034),.45)*(.7+.6*hh),dust*(wk.x>11.5&&wk.x<12.5?.42:.72)); c=mix(c,(wk.x>11.5&&wk.x<12.5?vec3(.150,.134,.112):vec3(.150,.120,.086))*(.65+.7*hh),dirt*.45); c*=.84+.32*b4.x; if(wk.x>11.5&&wk.x<12.5){ float dg=vn(vec2(p.x*.33,p.y*.012)+9.)*.6+vn(vec2(p.x*.09,p.y*.006)+3.)*.4; c*=1.+.75*(dg-.5)*(1.-.5*smoothstep(.5,3.,fpm)); } /* lines dragged by wheels and hoses along the tracks */ nn.xy*=1.-.45*dust; alb=mix(alb,c,gvl); }
  if(bowl>.01){ // wallow: rolled to fine dust, smeared in arcs, a darker damp heart, crumbs left on the rim
    float sm=(a4.x-.5)*.5+(a4.y-.5)*.35+(b4.w-.5)*.5; vec3 dust=vec3(.185,.158,.124)*(1.+sm)*mix(1.,.45,soft); dust*=1.-.30*smoothstep(.70,.95,deep+sm*.25); alb=mix(alb,dust,bowl*(.82-.35*smoothstep(.55,.8,n1)*(1.-bowl))); nn=mix(nn,vec3(0,0,.85),bowl*.72); }
  if(sandK>.01&&f.wd<230.){ float al=f.wd+7.*b4.w+2.2*a4.x; float st=smoothstep(.69,.85,textureLod(uNoise,vec2(al*.0525,p.y*.0022),log2(fpm*13.+1.)).x)*smoothstep(.45,.68,b4.z); alb=mix(alb,alb*vec3(.50,.46,.47),st*sandK*(1.-smoothstep(60.,230.,f.wd))*.8*(.55+.45*n2)); }
  if(sandK>.01){ alb*=1.+rip*.09+sandK*((b4.w-.5)*.16+(a4.x-.5)*.10); }
  // ---- water in the soil
  float film=clamp(max(mudK*.9*(1.-crk),max(damp,tr*soft*.55*(1.-.85*sandK))),0.,1.), pud=0.; { float lvl=.42*a4.x+.33*n1+.25*hh+mh*5.; float fill=smoothstep(.78,.95,f.wet)*.52+tr*smoothstep(.52,.70,f.wet)*.55; pud=smoothstep(0.,.07,fill-lvl)*smoothstep(.02,.15,fill)*(1.-sandK)*(1.-smoothstep(.04,.14,slope)); }
  if(rd){ pud=max(pud*(1.-rk),smoothstep(-.012,.018,wz+(hh-.5)*.03)); film=mix(film,max(film*.12*smoothstep(.55,.9,rB.y),max(wm,pack*smoothstep(.45,.85,rB.y)*.55)),min(rk,smoothstep(.04,.42,max(rB.x,gTK.y)))); film=max(film,damp); N=normalize(mix(N,N0,pud)); }
  film=max(film,uWet*.85*(1.-uSnow)); if(!sub&&f.wd<60.) film=max(film,1.-smoothstep(.1,.7,wl)); float dk=max(max(film*(1.-.45*rk),damp),pud*(1.-.5*rk)); alb=mix(alb,pow(alb,vec3(1.18))*mix(.62,.56,sandK),dk); alb=mix(alb,mix(vec3(.105,.082,.052),vec3(.150,.113,.073),rk),pud*mix(.8,1.-exp(-max(wz,0.)*9.),rk));
  if(uSnow+uFrost>0.){ alb=mix(alb,vec3(.80,.83,.87),max(uSnow*smoothstep(-.1,.5,hh+uSnow*.9-.35-tr*.35),uFrost*.3)*(1.-pud)); film*=1.-uSnow*.8; }
  // ---- light
  vec2 g=-nn.xy*mix(.75,1.35,max(rk,yd))+mg; g*=1.-pud; vec3 T=normalize(N+vec3(-g.x,0.,g.y));
#if QL>1
  if(pk>0.&&uSunDir.y>.02){ vec2 sd=normalize(L); float ta=uSunDir.y/max(length(L),.05), c=0.; for(int i=1;i<=2;i++){ float s=.05*float(i); c=max(c,(soilH(i0,q+sd*s,dx,dy)-hh)*rel*1.2+(gM.z>.01?micro(q+sd*s)-mh:0.)-s*ta); } sh*=1.-pk*.62*smoothstep(0.,.035,c)*(1.-pud); }
#endif
  float ao=mix(1.,nn.z*1.15,.8)*(1.-pud*.2)*(1.+clamp(mh*6.,-.35,.1)), stand=cov*uSR.y; ao*=1.-stand*.75; if(rd){ sh*=mix(1.,rB.w,rk*(1.-pud*.6)); ao*=mix(1.,clamp(rA.w*2.,.6,1.3),rk*(1.-pud)); } float shg=sh*(1.-stand*.8);
  // soil in shade is lit mostly by the ground, trunks and leaves around it: brown, not sky blue
  float dim=1.-clamp(sh,0.,1.)*smoothstep(0.,.45,dot(T,uSunDir)); vec3 amb=mix(uBounceCol,uSkyCol,T.y*.5+.5); amb=mix(amb,dot(amb,vec3(.3,.6,.1))*vec3(1.27,1.,.66),.25+.7*dim); col=alb*(uSunCol*max(dot(T,uSunDir),0.)*shg+amb*mix(vec3(1),vec3(.66,.58,.46),f.canopy)*ao);
  float wetK=max(film*.8,pud); if(wetK>.01&&!sub){ float nv=max(dot(T,V),0.), F=.02+.98*pow(1.-nv,5.); vec3 R=reflect(-V,rk*pud>.5?normalize(T+vec3(a4.w-.5,0.,b4.w-.5)*.03):T), H=normalize(V+uSunDir); F=mix(min(F,.22)*.35*(1.-.75*dim),F,pud); F=mix(F,min(1.,F*1.6+.03),rk*pud);
    vec3 ref=skyAt(R)*mix(vec3(1),mix(vec3(1.05,.92,.62),vec3(.50,.47,.34),pud),dim)*F*(1.-.6*f.canopy)*(1.-stand*.8); float ex=mix(28.,900.,pud); ref+=uSunCol*shg*pow(max(dot(T,H),0.),ex)*mix(.10,2.,pud)*(F+.04); col=mix(col,col*(1.-F),pud)+ref*wetK; }
  if(sub) col*=exp(-under*vec3(.42,.36,.46));
  }
  // ---------------------------------------- plants seen from afar
  if(vis>.003){
#if QL>1
    float t=tuft(p,vm*.6,fp,mix(1.1,.18,tame));
#else
    float t=clamp(.62+((a4.z-.5)*.9+(a4.y-.5)*.6*(b4.z+.5))*(1.-smoothstep(.3,1.3,fpm))+(b4.w-.5)*.35,0.,1.);
#endif
    float gt=1.; if(vM>.01){ // mown turf: a grain of one to two inches, dark between the leaves, over soft patches a few feet wide
      float lv=max(log2(fpm*22.),0.), l0=floor(lv), lf=lv-l0, s0=exp2(-l0); float g1=mix(vn(p*vec2(9.,7.)*s0+l0*7.),vn(p*vec2(9.,7.)*s0*.5+l0*7.+7.),lf), g2=mix(vn(p*19.*s0+l0*5.),vn(p*9.5*s0+l0*5.+5.),lf); // from farther off the grain grows with the pixel, so it never swims and never turns to felt
      float tl=.60+((g1-.5)*.60+(g2-.5)*.50)*mix(1.,.45,smoothstep(0.,4.,lv))+(a4.y-.5)*.22*(1.-smoothstep(.8,3.,fpm))+(b4.w-.5)*.12; t=mix(t,clamp(tl,0.,1.),vM); gt=mix(1.,.3,vM); }
    vec3 vh=normalize(vec3(V.x,.0,V.z)), nb=normalize(N*.75+vh*.6+vec3(uWind.x,0.,-uWind.y)*.02*gust), al=wild*mix(.42,1.38,t)*(1.+.55*clamp(gust,0.,1.)); al*=mix(vec3(1.),vec3(1.02,.98,.92),vM); vec3 at=al*vec3(1.05,1.05,.6)*gt; if(uWet+uFrost+uSnow>0.){ al=weatherGrass(al,vW,t); at*=litThru(); } vec3 c=bareLight(al,at,nb,vW,mix(.45,1.,t),sh*mix(mix(.55,.8,vM),1.,t)); col=mix(col,c*rimK,vis>=.965?1.:min(1.,vis/.965)); }
  { vec4 cs=cityAt(p,dx,dy,dist); if(cs.a>.004) col=mix(col,bareLight(cs.rgb,vec3(0.),N,vW,1.,max(sh,cloudShade(p))),cs.a); }
  gl_FragColor=vec4(airFog(col,vW),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
async function createSurface({ scene, env, field, land, renderer, camera, quality = 2, memory }) {
  const ql = Math.max(0, Math.min(2, quality | 0)), K = QSurface[ql], t = await loadSoils(Math.min(K.aniso, renderer?.capabilities.getMaxAnisotropy() || 1), memory === 'low' ? 256 : K.tex, memory === 'low' ? 256 : K.nrm, ql < 2), noise = noiseTex(ql ? 4 : 1), maps = groundMaps(field, env), low = memory === 'low', D = land?.roads || land?.tracks || land?.trail, RW = D ? roadWindow({ D: land.roads, trail: land.trail, tracks: land.tracks, field, renderer, n: low ? 256 : K.road[0], cell: low ? .4 : K.road[1] }) : null, none = { uRA: { value: null }, uRB: { value: null }, uRW: { value: new THREE.Vector4(1, 1, 1, 0) } };
  const V4 = new THREE.Vector4(K.relief, K.parallax, K.coverNear, K.coverFar), V2 = new THREE.Vector2(Math.max(K.prints, .01), K.under), head = `#define QL ${ql}\n#define TX ${low ? 256 : K.tex}.\n#define NX ${low ? 256 : K.nrm}.\n` + ENV_GLSL + CAR + FIELD_GLSL + MAPS_GLSL + (D ? ROAD_GLSL : ROAD_OFF) + CROWNS;
  const uniforms = { ...env, ...field.uniforms, ...(RW ? RW.uniforms : {}), uSoil: { value: t.alb }, uSoilN: { value: t.nrm }, uNoise: { value: noise }, uMap: maps.uMap, uRH: { value: 1 }, uSQ: { value: V4 }, uSR: { value: V2 } }, frag = head + (ql > 1 ? RULES_GLSL + COVER_GLSL : RIMN) + FRAG;
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: head + VERT, fragmentShader: frag }), mesh = wedgeTerrain(m, RINGS, ORDER); scene.add(mesh); const rim = new THREE.InstancedBufferGeometry(); rim.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); rim.setIndex([0, 1, 2, 1, 3, 2]); const RN = ql ? 60 : 44; rim.instanceCount = RN * RN;
  const rm = new THREE.Mesh(rim, new THREE.ShaderMaterial({ uniforms, defines: { RIM: RN }, vertexShader: head + VERT, fragmentShader: frag, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -14 })); rm.frustumCulled = false; rm.renderOrder = ORDER - 1; rm.visible = !!land?.pasture; scene.add(rm);
  const tiles = RW ? roadMesh(RW, uniforms, head, frag) : null; if (tiles) scene.add(tiles.mesh);
  return { roads: RW, update(c) { maps.update(renderer); const cam = c.camera || camera; if (RW) { RW.update(cam.position.x, -cam.position.z, 1.2, land.zero?.x, land.zero?.y); tiles.look(cam, c.z); } mesh.look(cam, c.z); }, refresh(softly) { RW?.clear(softly); }, dispose() { scene.remove(mesh); scene.remove(rm); rim.dispose(); rm.material.dispose(); m.dispose(); mesh.children.forEach(o => o.geometry.dispose()); if (RW) { RW.dispose(); scene.remove(tiles.mesh); tiles.mesh.geometry.dispose(); tiles.mesh.material.dispose(); } t.alb.dispose(); t.nrm.dispose(); noise.dispose(); maps.dispose(); } }; }
const CAR = 'uniform vec4 uCar; float carShade(vec2 p){ if(dot(uCar.zw,uCar.zw)<.5) return 1.; vec2 s=vec2(uSunDir.x,-uSunDir.z)/max(uSunDir.y,.2), d=p-uCar.xy; float o=0.; for(int i=0;i<3;i++){ float h=1.+float(i)*2.; vec2 q=d+s*h; q=abs(vec2(dot(q,uCar.zw),dot(q,vec2(-uCar.w,uCar.z)))); vec2 b=i==0?vec2(7.,2.9):i==1?vec2(6.,2.6):vec2(4.,2.3); o=max(o,(1.-smoothstep(b.x-.5,b.x+.9,q.x))*(1.-smoothstep(b.y-.5,b.y+.9,q.y))); } return 1.-.9*o; }\n';
const RIMN = '#define RIMN(p) ((vn((p)*.8+20.)-.5)*.17+(vn((p)*2.9)-.5)*.13)\n'; // same as in cover.js, which the lighter levels do not load

const surface = {
__proto__: null,
ORDER,
Q: QSurface,
RINGS,
create: createSurface
};

/* ============ Dune tiles ==================================================================================================== */
// World-hashed placement. A layer owns a wrap-around table of square tiles round the camera; each tile's plants are a pure function of
// world position (same place -> same plants), sorted by rank so distance thinning is just "copy the first n". Nothing allocates after start.
const ssDunesTiles = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, j, k = 0) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k + 11, 2147483647 & 0x9E3779B1); h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const vnDunesTiles = (x, y, k = 0) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = hash(i, j, k), b = hash(i + 1, j, k), c = hash(i, j + 1, k), d = hash(i + 1, j + 1, k); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; };
const fbm = (x, y, k = 0) => (vnDunesTiles(x, y, k) * .55 + vnDunesTiles(x * 2.1 + 5, y * 2.1 - 3, k) * .3 + vnDunesTiles(x * 4.3 - 7, y * 4.3 + 2, k) * .15);
const FL = 12; // floats per instance: x, y, yaw, scale | seed, kind, extra, rank | ground height, wear, tree cover, spare (read once here, not in every vertex)
let TMP = new Float32Array(FL * 4096), TN = 0; const ORD = new Uint16Array(4096), CNT = new Uint16Array(65);
function emit(x, y, yaw, scale, seed, kind, extra, rank) { if (TN >= 4095) return; const o = TN++ * FL; TMP[o] = x; TMP[o + 1] = y; TMP[o + 2] = yaw; TMP[o + 3] = scale; TMP[o + 4] = seed; TMP[o + 5] = kind; TMP[o + 6] = extra; TMP[o + 7] = Math.min(.999, rank); }
class Tiles {
  constructor({ size, radius, cap, gen, height, bake = null, pad = 4 }) { Object.assign(this, { size, radius, cap, gen, height, bake, pad }); this.M = Math.ceil(radius / size) * 2 + 3; const n = this.M * this.M;
    this.data = new Float32Array(n * cap * FL); this.tx = new Int32Array(n).fill(1 << 30); this.ty = new Int32Array(n); this.n = new Uint16Array(n); this.z = new Float32Array(n); this.hz = new Float32Array(n * cap); this.over = 0; this.draws = []; }
  clear() { this.tx.fill(1 << 30); }
  make(s, i, j) { TN = 0; this.gen(i, j, this.size); let n = TN; if (n > this.cap) { this.over = Math.max(this.over, n); }
    CNT.fill(0); for (let a = 0; a < n; a++) CNT[1 + (TMP[a * FL + 7] * 64 | 0)]++; for (let b = 1; b < 65; b++) CNT[b] += CNT[b - 1]; for (let a = 0; a < n; a++) ORD[CNT[TMP[a * FL + 7] * 64 | 0]++] = a;
    n = Math.min(n, this.cap); const D = this.data, o0 = s * this.cap * FL; for (let a = 0; a < n; a++) { const q = ORD[a] * FL, o = o0 + a * FL; for (let k = 0; k < 8; k++) D[o + k] = TMP[q + k]; if (this.bake) { this.bake(TMP[q], TMP[q + 1], D, o + 8); this.hz[s * this.cap + a] = D[o + 8]; } else this.hz[s * this.cap + a] = this.height(TMP[q], TMP[q + 1]); }
    this.tx[s] = i; this.ty[s] = j; this.n[s] = n; this.z[s] = this.height((i + .5) * this.size, (j + .5) * this.size); }
  // copy visible tiles into every draw. draw = {mesh, near, far, keep(d)}
  fill(x, y, cam, planes, budgetMs) { const S = this.size, M = this.M, R = Math.min(this.radius, (M - 3) / 2 * S), ci = Math.floor(x / S), cj = Math.floor(y / S), H = (M - 1) >> 1, hd = S * .7072 + this.pad, t0 = performance.now(); let made = 0, left = 0;
    for (const d of this.draws) d.k = 0;
    for (let j = cj - H; j <= cj + H; j++) for (let i = ci - H; i <= ci + H; i++) { const px = (i + .5) * S, py = (j + .5) * S, hx = px - x, hy = py - y; if (hx * hx + hy * hy > (R + hd) * (R + hd)) continue;
      const s = ((j % M) + M) % M * M + ((i % M) + M) % M; if (this.tx[s] !== i || this.ty[s] !== j) { if (made > 3 && performance.now() - t0 > budgetMs) { left++; continue; } this.make(s, i, j); made++; }
      const n = this.n[s]; if (!n) continue; const z = this.z[s], dz = z - cam.y, dist = Math.sqrt(hx * hx + hy * hy + dz * dz), r = hd + 5; let vis = true;
      for (let p = 0; p < 5; p++) { const q = planes[p]; if (q.normal.x * px + q.normal.y * z - q.normal.z * py + q.constant < -r) { vis = false; break; } } if (!vis) continue;
      for (const d of this.draws) { if (dist - r > d.far || dist + r < d.near) continue; const k = d.keep ? d.keep(Math.max(0, dist - r)) : 2; const o = s * this.cap * FL; let c = n; if (k < 1) { let lo = 0, hi = n; while (lo < hi) { const m = lo + hi >> 1; if (this.data[o + m * FL + 7] * 64 < Math.floor(k * 64) + 1) lo = m + 1; else hi = m; } c = lo; }
        const B = d.arr, D = this.data, base = s * this.cap, pp = this.pad * .8, n2 = d.near > 3 ? (d.near - 3) ** 2 : 0, f2 = (d.far + 3) ** 2; let w = d.k * FL;
        for (let a = 0; a < c && d.k < d.max; a++) { const q = o + a * FL, ax = D[q], ay = D[q + 1], az = this.hz[base + a], ux = ax - x, uy = ay - y, uz = az - cam.y, dd = ux * ux + uy * uy + uz * uz; if (dd < n2 || dd > f2) continue; // one test per plant: only what is on screen goes to the GPU
          let ok = true; for (let p = 0; p < 4; p++) { const P = planes[p], n_ = P.normal; if (n_.x * ax + n_.y * az - n_.z * ay + P.constant < -pp) { ok = false; break; } } if (!ok) continue;
          B[w] = ax; B[w + 1] = ay; B[w + 2] = D[q + 2]; B[w + 3] = D[q + 3]; B[w + 4] = D[q + 4]; B[w + 5] = D[q + 5]; B[w + 6] = D[q + 6]; B[w + 7] = D[q + 7]; B[w + 8] = D[q + 8]; B[w + 9] = D[q + 9]; B[w + 10] = D[q + 10]; w += FL; d.k++; } } }
    for (const d of this.draws) { d.mesh.geometry.instanceCount = d.k; d.mesh.visible = d.k > 0; if (d.k) { d.range.count = d.k * FL; d.buf.updateRanges.length = 0; d.buf.updateRanges.push(d.range); d.buf.needsUpdate = true; } }
    return left; }
  draw(geo, material, { near = 0, far = this.radius, keep = null, max = 4000, order = 0 } = {}) { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    const arr = new Float32Array(max * FL), buf = new THREE.InstancedInterleavedBuffer(arr, FL); buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4)); if (this.bake) g.setAttribute('iC', new THREE.InterleavedBufferAttribute(buf, 4, 8)); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; const d = { mesh, near, far, keep, max, arr, buf, k: 0, range: { start: 0, count: 0 } }; this.draws.push(d); return mesh; }
}

/* ============ Dune shapes =================================================================================================== */
// Plant and beach-find geometry, built once from code. y up, feet. Attributes: position, normal, col, piv (own attachment point), aux = bend, kind, ao, hash
// kinds: 0 leaf, 1 petal (only while in bloom), 2 stem or wood, 3 fixed colour (stone, shell, seed, fruit)
const V = (x, y, z) => new THREE.Vector3(x, y, z), T = Math.PI * 2;
function rng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
class B { constructor() { this.p = []; this.n = []; this.c = []; this.v = []; this.x = []; this.i = []; }
  vert(p, n, c, piv, bend, kind, ao, h) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c[0], c[1], c[2]); this.v.push(piv.x, piv.y, piv.z); this.x.push(bend, kind, ao, h); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  geo() { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['col', this.c, 3], ['piv', this.v, 3], ['aux', this.x, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(this.i); return g; } }
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// leaf along dir from base, curling down by droop; prof = half widths at the inner rows; fold lifts the edges
function leaf(b, base, dir, len, w, { up = V(0, 1, 0), droop = .4, prof = [.7, 1, .6], fold = .25, c, tip = c, kind = 0, h = 0, ao0 = .55, ao1 = 1, bend0 = base.y, piv = base }) {
  const d = dir.clone().normalize(), s = d.clone().cross(up); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize(); const n0 = s.clone().cross(d).normalize(), R = prof.length; let pl = null; const P = base.clone(), dd = d.clone();
  const st = len / (R + 1); const a0 = b.vert(base, n0, c, piv, bend0, kind, ao0, h); let prev = [a0, a0, a0];
  for (let r = 0; r < R; r++) { P.addScaledVector(dd, st); dd.addScaledVector(n0, -droop / (R + 1)).normalize(); const nn = s.clone().cross(dd).normalize(), t = (r + 1) / (R + 1), ao = ao0 + (ao1 - ao0) * t, cc = [0, 1, 2].map(k => c[k] + (tip[k] - c[k]) * t);
    const L = P.clone().addScaledVector(s, -w * prof[r]).addScaledVector(nn, w * prof[r] * fold), Q = P.clone().addScaledVector(s, w * prof[r]).addScaledVector(nn, w * prof[r] * fold);
    const be = bend0 + len * t * .6, m = b.vert(P, nn, mul(cc, .8), piv, be, kind, ao, h), l = b.vert(L, nn.clone().addScaledVector(s, -.45 * Math.sign(fold || 1)).normalize(), cc, piv, be, kind, ao, h), q = b.vert(Q, nn.clone().addScaledVector(s, .45).normalize(), cc, piv, be, kind, ao, h);
    if (r === 0) { b.tri(a0, m, l); b.tri(a0, q, m); } else { b.tri(prev[0], prev[1], m); b.tri(prev[0], m, l); b.tri(prev[1], prev[2], q); b.tri(prev[1], q, m); } prev = [l, m, q]; }
  P.addScaledVector(dd, st); const e = b.vert(P, n0, tip, piv, bend0 + len * .6, kind, ao1, h); b.tri(prev[0], prev[1], e); b.tri(prev[1], prev[2], e); return P; }
function flat(b, base, dir, len, w, c, o = {}) { // two-triangle leaflet
  const up = o.up || V(0, 1, 0), d = dir.clone().normalize(), s = d.clone().cross(up).normalize(), n = s.clone().cross(d).normalize(), k = o.kind || 0, be = base.y, h = o.h || 0, pv = o.piv || base, m = base.clone().addScaledVector(d, len * (o.wide || .55)).addScaledVector(n, len * (o.lift || .08));
  const a = b.vert(base, n, mul(c, .75), pv, be, k, o.ao0 ?? .6, h), l = b.vert(m.clone().addScaledVector(s, -w), n.clone().addScaledVector(s, -.4).normalize(), c, pv, be, k, 1, h), r = b.vert(m.clone().addScaledVector(s, w), n.clone().addScaledVector(s, .4).normalize(), c, pv, be, k, 1, h), e = b.vert(base.clone().addScaledVector(d, len), n, o.tip || c, pv, be, k, 1, h); b.tri(a, r, l); b.tri(l, r, e); }
function stem(b, a, z, r0, r1, c, { kind = 2, sides = 3, h = 0, piv = a, ao0 = .6 } = {}) { const d = z.clone().sub(a).normalize(), u = Math.abs(d.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), s = d.clone().cross(u).normalize(), t = s.clone().cross(d), A = [], Z = []; for (let i = 0; i < sides; i++) { const g = i / sides * T, n = s.clone().multiplyScalar(Math.cos(g)).addScaledVector(t, Math.sin(g)); A.push(b.vert(a.clone().addScaledVector(n, r0), n, c, piv, a.y, kind, ao0, h)); Z.push(b.vert(z.clone().addScaledVector(n, r1), n, c, piv, z.y, kind, 1, h)); }
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; b.tri(A[i], A[j], Z[j]); b.tri(A[i], Z[j], Z[i]); } }
function blob(b, c0, rx, ry, rz, col, { kind = 3, seg = 6, rings = 3, bottom = true, h = 0, q = null, piv = c0, top = col, rough = 0, rnd = null, ao0 = .6 } = {}) { const id = []; for (let j = 0; j <= rings; j++) { const f = (bottom ? j / rings : j / rings * .5 + .5) * Math.PI - Math.PI / 2, row = []; const cnt = (Math.abs(Math.cos(f)) < 1e-3) ? 1 : seg; for (let i = 0; i < cnt; i++) { const g = (i + (j & 1) * .5) / seg * T; const n = V(Math.cos(f) * Math.cos(g), Math.sin(f), Math.cos(f) * Math.sin(g)); const k = 1 + (rnd ? (rnd() - .5) * rough : 0), p = V(n.x * rx * k, n.y * ry * k, n.z * rz * k), m = V(n.x / rx, n.y / ry, n.z / rz).normalize(); if (q) { p.applyQuaternion(q); m.applyQuaternion(q); } p.add(c0); const t = (Math.sin(f) + 1) / 2; row.push(b.vert(p, m, [0, 1, 2].map(z => col[z] + (top[z] - col[z]) * t), piv, c0.y, kind, ao0 + (1 - ao0) * t, h)); } id.push(row); }
  for (let j = 0; j < rings; j++) { const A = id[j], Z = id[j + 1]; for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; const a = A[i % A.length], a2 = A[k % A.length], z = Z[i % Z.length], z2 = Z[k % Z.length]; if (A.length > 1) b.tri(a, z, a2); if (Z.length > 1) b.tri(a2, z, z2); } } }
function daisy(b, c0, n, r, petals, col, eye, h, er = .28) { const u = Math.abs(n.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), s = n.clone().cross(u).normalize(), t = s.clone().cross(n); for (let i = 0; i < petals; i++) { const g = (i + h * .5) / petals * T, d = s.clone().multiplyScalar(Math.cos(g)).addScaledVector(t, Math.sin(g)); flat(b, c0, d.clone().addScaledVector(n, .18), r, r * 2.6 / petals, col, { wide: .74, up: n, kind: 1, h, piv: c0, ao0: .8 }); } if (eye) blob(b, c0.clone().addScaledVector(n, r * .06), r * er, r * er * .6, r * er, eye, { kind: 1, seg: 5, rings: 2, bottom: false, h, piv: c0 }); }
const dirA = (g, e) => V(Math.cos(g) * Math.cos(e), Math.sin(e), Math.sin(g) * Math.cos(e));
const out = {};
out.searocket = () => { const b = new B(), r = rng(3); // Cakile edentula: low bushy fleshy mound, lobed spoon leaves, small pale violet 4-petalled flowers
  for (let i = 0; i < 13; i++) { const g = i * 2.4 + r() * .7, e = .3 + r() * 1.1, L = .45 + r() * .55, a = V(0, .02, 0), z = dirA(g, e).multiplyScalar(L); stem(b, a, z, .022, .012, [.20, .24, .10]);
    for (let k = 0; k < 5; k++) { const t = .25 + k * .17, p = z.clone().multiplyScalar(t); leaf(b, p, dirA(g + (k % 2 ? 1 : -1) * (.6 + r() * .6), e * .6 + .2), .20 + r() * .13, .045, { c: [.11, .20, .065], tip: [.17, .27, .09], prof: [.45, 1.1], droop: .5, fold: .3, h: r() }); }
    if (i % 2 === 0) for (let k = 0; k < 3; k++) { const p = z.clone().add(V((r() - .5) * .12, .03 + r() * .07, (r() - .5) * .12)); daisy(b, p, V(0, 1, 0), .035, 4, [.55, .42, .62], null, r()); } } return b.geo(); };
out.wormwood = () => { const b = new B(), r = rng(5); // Artemisia campestris caudata: grey-green thread-leaved rosette and tall leafy wands
  for (let i = 0; i < 26; i++) { const g = i * 2.4, e = .15 + r() * .75; const p = V(0, .03, 0), d = dirA(g, e), L = .35 + r() * .3; const q = p.clone().addScaledVector(d, L * .45); leaf(b, p, d, L, .012, { c: [.20, .24, .15], tip: [.33, .37, .25], prof: [1], droop: .5, h: r() }); for (let k = 0; k < 3; k++) flat(b, q.clone().addScaledVector(d, k * .06), dirA(g + (k % 2 ? .7 : -.7), e + .1), .15, .008, [.30, .35, .24], { h: r() }); }
  for (let i = 0; i < 3; i++) { const g = r() * T, z = V(Math.cos(g) * .28, 1.6 + r() * .7, Math.sin(g) * .28); stem(b, V(0, 0, 0), z, .017, .007, [.20, .11, .065]); for (let k = 0; k < 15; k++) { const t = .22 + k * .052, p = z.clone().multiplyScalar(t); flat(b, p, dirA(k * 2.4, .8), .20 * (1.25 - t), .012, [.27, .30, .18], { h: r() }); } } return b.geo(); };
out.beachpea = () => { const b = new B(), r = rng(8); // Lathyrus japonicus: trailing, paired blue-green oval leaflets, purple pea flowers
  for (let i = 0; i < 8; i++) { let g = i / 8 * T * .8 + r() * 1.5, p = V((r() - .5) * .5, .06, (r() - .5) * .5); const nk = 2 + r() * 5 | 0; for (let k = 0; k < nk; k++) { const z = p.clone().add(V(Math.cos(g) * .3, (k < 3 ? .035 : -.03), Math.sin(g) * .3)); stem(b, p, z, .011, .009, [.18, .25, .11]); for (let m = 0; m < 4; m++) { const sd = m % 2 ? 1 : -1, q = p.clone().lerp(z, .2 + .2 * m); flat(b, q, dirA(g + sd * (1.05 + r() * .3), .3 + r() * .45), .15 + r() * .04, .042, [.10, .20, .10], { tip: [.15, .26, .13], h: r(), lift: .12 }); }
      if (k > 1 && r() < .45) { const q = z.clone().add(V(0, .16, 0)); stem(b, z, q, .007, .006, [.18, .25, .11]); for (let m = 0; m < 4; m++) { const f = q.clone().add(V((r() - .5) * .07, m * .025, (r() - .5) * .07)); flat(b, f, dirA(m * 1.6, .7), .07, .032, [.30, .06, .36], { kind: 1, h: .3, piv: f }); flat(b, f, dirA(m * 1.6, .1), .05, .018, [.55, .32, .62], { kind: 1, h: .3, piv: f }); } } g += (r() - .5) * 1.5; p = z; } } return b.geo(); };
out.puccoon = () => { const b = new B(), r = rng(11); // Lithospermum caroliniense: many hairy leafy stems, flat clusters of deep yellow flowers
  for (let i = 0; i < 8; i++) { const g = i / 8 * T + r(), z = dirA(g, 1.0 + r() * .35).multiplyScalar(.85 + r() * .35); stem(b, V(0, 0, 0), z, .014, .01, [.18, .23, .10]); for (let k = 0; k < 9; k++) { const t = .2 + k * .085; leaf(b, z.clone().multiplyScalar(t), dirA(k * 2.4 + g, .55), .17, .021, { c: [.12, .20, .07], tip: [.19, .28, .12], prof: [1], droop: .5, h: r() }); }
    for (let k = 0; k < 5; k++) daisy(b, z.clone().add(V(Math.cos(k * 1.26) * .06, .03, Math.sin(k * 1.26) * .06)), V(Math.cos(k * 1.26) * .3, 1, Math.sin(k * 1.26) * .3).normalize(), .045, 5, [.85, .42, .015], null, r()); } return b.geo(); };
out.coreopsis = () => { const b = new B(), r = rng(13); // Coreopsis lanceolata: basal leaf tuft, bare wiry stems, notched golden rays
  for (let i = 0; i < 20; i++) leaf(b, V((r() - .5) * .16, .01, (r() - .5) * .16), dirA(i * 2.4, .45 + r() * .65), .4 + r() * .2, .026, { c: [.09, .17, .045], tip: [.15, .25, .07], prof: [.55, 1], droop: .55, h: r() });
  for (let i = 0; i < 6; i++) { const g = i / 6 * T + r(), z = V(Math.cos(g) * (.2 + r() * .3), 1.05 + r() * .5, Math.sin(g) * (.2 + r() * .3)), m = V(z.x * .3, z.y * .5, z.z * .3); stem(b, V(z.x * .1, 0, z.z * .1), m, .011, .009, [.16, .22, .08]); stem(b, m, z, .009, .008, [.16, .22, .08]); daisy(b, z, V(Math.cos(g) * .4, 1, Math.sin(g) * .4).normalize(), .1, 8, [.88, .52, .012], [.42, .20, .01], r()); } return b.geo(); };
out.pricklypear = () => { const b = new B(), r = rng(17), q = new THREE.Quaternion(), e = new THREE.Euler(); // Opuntia humifusa: sprawling chains of flat pads, spine tufts, yellow flowers, wine-red fruit
  for (let i = 0; i < 6; i++) { let g = i / 6 * T + r() * .5, p = V(Math.cos(g) * .15, .05, Math.sin(g) * .15), el = .25 + r() * .3; const nP = 2 + (i % 2); for (let k = 0; k < nP; k++) { const R = .16 + r() * .05, d = dirA(g, el), c = p.clone().addScaledVector(d, R * .95); q.setFromEuler(e.set(0, -g, el, 'YXZ')); const roll = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), (r() - .5) * 1.6); q.multiply(roll); blob(b, c, R, .032, R * .74, [.12, .20, .075], { kind: 0, seg: 9, rings: 4, q, h: r(), top: [.19, .28, .10], piv: V(c.x, 0, c.z), ao0: .55 });
      for (let s = 0; s < 6; s++) { const a = r() * T, w = Math.sqrt(r()) * .8, l = V(Math.cos(a) * w * R, .03, Math.sin(a) * w * R * .74).applyQuaternion(q).add(c), n = V(r() - .5, 1.6, r() - .5).applyQuaternion(q).normalize(); flat(b, l, n, .055, .004, [.62, .56, .42], { kind: 3, up: d, h: r() }); }
      const tip = c.clone().addScaledVector(d, R * .95); if (k === nP - 1 && i % 2 === 0) { blob(b, tip.clone().addScaledVector(d, .035), .03, .05, .03, [.22, .055, .05], { seg: 5, rings: 3 }); daisy(b, tip.clone().addScaledVector(d, .08), d, .13, 8, [.85, .66, .06], [.75, .42, .03], r()); daisy(b, tip.clone().addScaledVector(d, .085), d, .09, 6, [.88, .60, .04], null, r()); } p = tip; g += (r() - .5) * 1.1; el = Math.max(.05, el - .1 + r() * .4); } } return b.geo(); };
out.lupine = () => { const b = new B(), r = rng(19); // Lupinus perennis: round fans of 8 leaflets, blue-violet spires in May and June
  for (let i = 0; i < 13; i++) { const g = i * 2.4, R = .15 + r() * .5, z = V(Math.cos(g) * R, .45 + r() * .45 - R * .3, Math.sin(g) * R); stem(b, V(z.x * .15, 0, z.z * .15), z, .009, .007, [.14, .21, .08]); for (let k = 0; k < 8; k++) flat(b, z, dirA(k / 8 * T + g, .28), .16, .024, [.085, .19, .065], { tip: [.13, .26, .09], h: r(), lift: .1 }); }
  for (let i = 0; i < 4; i++) { const g = i * 1.7, x = Math.cos(g) * .22, zz = Math.sin(g) * .22, H = 1.35 + r() * .5; stem(b, V(x * .3, 0, zz * .3), V(x, H, zz), .013, .006, [.15, .20, .09]); for (let k = 0; k < 26; k++) { const t = k / 26, p = V(x, H - .62 + t * .6, zz), col = t < .75 ? [.12, .10, .52] : [.22, .20, .55]; flat(b, p, dirA(k * 2.4, .25 + t * .6), .085 * (1.1 - t * .65), .032 * (1.1 - t * .5), k % 3 ? col : [.32, .24, .62], { kind: 1, h: i * .1, piv: p }); } } return b.geo(); };
out.bearberry = () => { const b = new B(), r = rng(23); // Arctostaphylos uva-ursi: flat evergreen mat of small glossy leaves on red-brown runners, red berries
  for (let i = 0; i < 24; i++) { const R0 = Math.sqrt(i / 24) * .85, a0 = i * 2.4 + r() * .5; let g = a0 + (r() - .5) * 2, p = V(Math.cos(a0) * R0, .035, Math.sin(a0) * R0); for (let k = 0; k < 2; k++) { const z = p.clone().add(V(Math.cos(g) * .2, .012 - k * .02, Math.sin(g) * .2)); if (i % 2) stem(b, p, z, .008, .006, [.17, .065, .04]); for (let m = 0; m < 4; m++) { const o = p.clone().lerp(z, m / 4), u = r(); flat(b, o, dirA(g + (m % 2 ? 1 : -1) * (.4 + r() * 1.1), .1 + r() * .75), .13 + r() * .05, .036, u < .07 ? [.20, .06, .028] : [.042 + u * .02, .09 + u * .03, .024], { tip: [.075, .135, .036], h: r(), lift: .1 }); } if (r() < .14) blob(b, z.clone().add(V(0, .035, 0)), .02, .02, .02, [.36, .025, .02], { seg: 4, rings: 2 }); g += (r() - .5) * 1.3; p = z; } } return b.geo(); };
out.thistle = () => { const b = new B(), r = rng(29); const pale = [.36, .42, .33]; // Cirsium pitcheri: white-felted leaves cut to the midrib into narrow lobes, cream heads
  for (let i = 0; i < 17; i++) { const g = i * 2.4, L = .5 + r() * .45, e = .2 + r() * .6, d = dirA(g, e), p = V(0, .03, 0); const end = leaf(b, p, d, L, .012, { c: pale, tip: [.46, .52, .42], prof: [1], droop: .45, h: r() }); for (let k = 0; k < 8; k++) { const t = .22 + (k >> 1) * .2, q = p.clone().lerp(end, t); q.y += .03 * Math.sin(t * 3.1); flat(b, q, dirA(g + (k % 2 ? .75 : -.75), e * .8), .19 * (1.1 - t * .6), .013, [.40, .46, .36], { h: r() }); } }
  const H = 2.2; stem(b, V(0, 0, 0), V(.06, H, .02), .03, .014, [.38, .42, .32], { sides: 4 }); for (let i = 0; i < 6; i++) { const g = i * 2.4, y = 1.1 + i * .2, z = V(Math.cos(g) * .32 * (1.4 - i * .16), y + .32, Math.sin(g) * .32 * (1.4 - i * .16)); if (i === 5) z.set(.06, H + .05, .02); stem(b, V(.03, y, .01), z, .012, .009, [.38, .42, .32]); blob(b, z.clone().add(V(0, .06, 0)), .055, .085, .055, [.24, .30, .19], { kind: 0, seg: 6, rings: 3, top: [.32, .36, .24], h: .5 }); for (let k = 0; k < 9; k++) flat(b, z.clone().add(V(0, .12, 0)), dirA(k * .7, 1.0 + (k % 3) * .2), .11, .011, [.78, .70, .58], { kind: 1, piv: z, h: r(), up: V(1, .1, 0) }); for (let k = 0; k < 3; k++) flat(b, z.clone().multiplyScalar(.93), dirA(g + k * 2, .4), .2, .012, pale, { h: r() }); } return b.geo(); };
// finds. logs are 1 long (scaled by length on x) with radius 1 at the thick end (scaled separately)
out.log = (seed = 31, wad = false, S = 9, R = 12) => { const b = new B(), r = rng(seed), id = [], ph = r() * 9; const cl = [.30, .275, .24], jag = [0, 1].map(() => Array.from({ length: S }, () => r())); for (let j = 0; j <= R; j++) { const t = j / R, x = t - .5, rad = (1 - t * .5) * (1 + .13 * Math.sin(t * 17 + ph) * Math.sin(t * 7)) * (1 + (j === 0 && wad ? .5 : 0)) * (j === R ? .8 : 1), oy = Math.sin(t * 4 + ph) * .35, oz = Math.sin(t * 5.3 + ph * 2) * .55, row = []; for (let i = 0; i <= S; i++) { const g = i % S / S * T, k = rad * (1 + .10 * Math.sin(g * 3 + t * 3 + ph) + .07 * Math.sin(g * 5 - t * 7)); const e = j === 0 && !wad ? 0 : j === R ? 1 : -1, J = e < 0 ? 0 : jag[e][i % S], sx = e < 0 ? 0 : (e ? 1 : -1) * (J * J * .075 - .012), pt = 1 - (e < 0 ? 0 : J * J * .55); row.push(b.vert(V(x + sx, oy + Math.sin(g) * k * pt, oz + Math.cos(g) * k * pt), V(0, Math.sin(g), Math.cos(g)), cl, V(i / S, t, 0), 0, 2, .72 + .28 * Math.max(0, Math.sin(g) * .5 + .5), r() * .001 + .3)); } id.push(row); }
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = id[j][i], c = id[j][i + 1], d = id[j + 1][i], e = id[j + 1][i + 1]; b.tri(a, c, d); b.tri(c, e, d); }
  for (const j of [0, R]) { const row = id[j], n = V(j ? 1 : -1, 0, 0), pv = V(9, j, 0), C = V((j ? .5 : -.5) , 0, 0); let ax = 0, ay = 0, az = 0; for (let i = 0; i < S; i++) { ax += b.p[row[i] * 3]; ay += b.p[row[i] * 3 + 1]; az += b.p[row[i] * 3 + 2]; } C.set(ax / S - n.x * (wad && !j ? .004 : .05), ay / S, az / S); const m = b.vert(C, n, [.13, .10, .07], pv, 0, 2, .45, .3); for (let i = 0; i < S; i++) { const g = p => V(b.p[p * 3], b.p[p * 3 + 1], b.p[p * 3 + 2]); const u = b.vert(g(row[i]), n, [.36, .32, .26], pv, 0, 2, 1, .3), v = b.vert(g(row[i + 1]), n, [.36, .32, .26], pv, 0, 2, 1, .3); if (j) b.tri(m, v, u); else b.tri(m, u, v); } }
  const limb = (t, g, L, r0, bnd) => { let p = V(t - .5, Math.sin(g) * .6 + Math.sin(t * 4 + ph) * .35, Math.cos(g) * .6 + Math.sin(t * 5.3 + ph * 2) * .55), d = V((r() - .5) * 1.4, Math.sin(g), Math.cos(g)); let ro = r0; for (let k = 0; k < 3; k++) { const z = p.clone().add(V(d.x * L * .012, d.y * L * .34, d.z * L * .34)), r1 = ro * (k === 2 ? .2 : .68); const s = 5, A = [], Z = []; for (let i = 0; i < s; i++) { const h = i / s * T, side = V(-d.y, 0, 0); const n = V(Math.cos(h) * d.y * 0 + Math.cos(h), -Math.sin(h) * d.z, Math.sin(h) * d.y); side.set(n.x * .07, n.y, n.z); A.push(b.vert(p.clone().addScaledVector(side, ro), n, cl, V(h * .1, k * .1, 0), 0, 2, .7, .5)); Z.push(b.vert(z.clone().addScaledVector(side, r1), n, cl, V(h * .1, k * .1 + .1, 0), 0, 2, 1, .5)); } for (let i = 0; i < s; i++) { const q = (i + 1) % s; b.tri(A[i], Z[i], A[q]); b.tri(A[q], Z[i], Z[q]); } p = z; ro = r1; d.x += (r() - .5) * 2; d.y += (r() - .5) * bnd; d.z += (r() - .5) * bnd; } };
  if (wad) for (let i = 0; i < 11; i++) limb(.015 + r() * .03, i / 11 * T + r() * .4, 2.2 + r() * 2.6, .42, 1.4); limb(.45 + r() * .1, .7, 1.6 + r(), .3, .5); limb(.72, 2.3, 1.8 + r() * 1.3, .22, .6); return b.geo(); };
out.wrack = (q = 1) => { const b = new B(), r = rng(37); // a tangle of sticks, reed straws and dark bits, about 2.4 ft along x
  for (let i = 0; i < 6 * (.3 + .7 * q); i++) { const hh = r(), x = (r() - .5) * 2.4, z = (r() - .5) * .5, g = (r() - .5) * 1.2, L = .2 + r() * r() * 1.1, w = .005 + r() * r() * .016, y = .015 + r() * .05, k = .75 + r() * .5, pv = V(x, 0, z), m = V(x, y + .012, z), d = V(Math.cos(g) * L / 2, 0, Math.sin(g) * L / 2), j = V((r() - .5) * .08, 0, (r() - .5) * .08); const c = r() < .35 ? [.14 * k, .105 * k, .07 * k] : [.33 * k, .29 * k, .235 * k]; m.add(j); stem(b, V(x, y, z).sub(d), m, w * .7, w, c, { piv: pv, h: hh }); stem(b, m, V(x, y, z).add(d), w, w * .45, c, { piv: pv, h: hh }); }
  for (let i = 0; i < 30 * q; i++) { const x = (r() - .5) * 2.4, z = (r() - .5) * .4, g = (r() - .5) * 2, L = .2 + r() * .55, k = .7 + r() * .6; flat(b, V(x, .012 + r() * .05, z), dirA(g + (r() < .5 ? Math.PI : 0), r() * .07), L, .011, [.42 * k, .33 * k, .17 * k], { kind: 3, piv: V(x, 0, z), lift: .04, h: r() }); }
  for (let i = 0; i < 34 * q; i++) { const x = (r() - .5) * 2.4, z = (r() - .5) * .3, k = .5 + r(); flat(b, V(x, .012, z), dirA(r() * T, .1 + r() * .2), .05 + r() * .06, .02, [.10 * k, .075 * k, .045 * k], { kind: 3, piv: V(x, 0, z), h: r() }); } return b.geo(); };
out.pebbles = () => { const b = new B(), r = rng(41), P = [[.20, .19, .17], [.33, .30, .26], [.13, .13, .14], [.36, .24, .17], [.47, .45, .40], [.24, .16, .12], [.16, .19, .17]]; // glacial mix: limestone, basalt, granite, quartzite, chert
  for (let i = 0; i < 15; i++) { const g = r() * T, R = Math.sqrt(r()) * 1.3, s = .018 + r() * r() * .06, c = P[r() * 7 | 0], x = Math.cos(g) * R, z = Math.sin(g) * R; blob(b, V(x, s * .05, z), s * (.9 + r() * .5), s * .55, s * (.8 + r() * .3), c, { seg: 6, rings: 2, bottom: false, piv: V(x, 0, z), h: r(), q: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), r() * 6), top: mul(c, 1.15), rough: .18, rnd: r, ao0: .45 }); }
  for (let i = 0; i < 2; i++) { const x = (r() - .5) * 2, z = (r() - .5) * 2, g = r() * T, cup = i ? -1 : 1, id = [], n = 8; const m = b.vert(V(x, cup > 0 ? .055 : .006, z), V(0, 1, 0), cup > 0 ? [.13, .10, .055] : [.62, .60, .60], V(x, 0, z), 0, 3, 1, .9); for (let k = 0; k < n; k++) { const a = k / n * T, px = Math.cos(a) * .13 * (1 + .12 * Math.cos(a)), pz = Math.sin(a) * .075; id.push(b.vert(V(x + px * Math.cos(g) - pz * Math.sin(g), cup > 0 ? .004 : .04, z + px * Math.sin(g) + pz * Math.cos(g)), V(cup * Math.cos(a + g) * .8, .7, cup * Math.sin(a + g) * .8).normalize(), cup > 0 ? [.075, .055, .03] : [.55, .50, .52], V(x, 0, z), 0, 3, cup > 0 ? .7 : 1, .9)); } for (let k = 0; k < n; k++) b.tri(m, id[(k + 1) % n], id[k]); } return b.geo(); };
const shapes = out;
// stand-in for every flower species beyond the detailed ones: 9 leaves (part 0) and 5 blossoms (part 1), shaped and coloured in the shader
function herb(rich = false) { const r = rng(79), s = [], q = []; const add = (part, i, vs) => { const R = [r(), r(), r(), i]; for (const v of vs) { s.push(v[0], v[1], part); q.push(...R); } }; for (let i = 0; i < 9; i++) if (rich) add(0, i / 9, [[0, 0], [.75, .34], [-.75, .34], [-.75, .34], [.75, .34], [.8, .74], [-.75, .34], [.8, .74], [-.8, .74], [-.8, .74], [.8, .74], [0, 1]]); else add(0, i / 9, [[-.7, .45], [0, 0], [.7, .45], [-.7, .45], [.7, .45], [0, 1]]); const star = []; for (let k = 0; k < 5; k++) { const a = k * 1.2566, P = (w, l) => [Math.cos(a + w) * l, Math.sin(a + w) * l]; star.push([0, 0], P(-.42, .95), P(.42, .95)); } for (let i = 0; i < 5; i++) if (rich) { const R = [r(), r(), r(), i / 5]; star.forEach(v => { s.push(v[0], v[1], 1); q.push(...R); }); [[-1, 0], [1, 0], [0, 1]].forEach(v => { s.push(v[0], v[1], 2); q.push(...R); }); } else add(1, i / 5, [[-1, -.6], [1, -.6], [0, 1]]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(q, 4)); return g; }
function disc(seg, rings) { const p = [0, 0, 0], ix = []; rings.forEach((R, j) => { for (let i = 0; i < seg; i++) { const g = i / seg * T; p.push(Math.cos(g) * R, 0, Math.sin(g) * R); const k = (i + 1) % seg, a = 1 + j * seg + i, c = 1 + j * seg + k; if (!j) ix.push(0, c, a); else ix.push(a - seg, c - seg, c, a - seg, c, a); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; }
function strip(nx, nz) { const p = [], ix = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) p.push(i / nx * 2 - 1, 0, j / nz * 2 - 1); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; }

/* ============ Dune drawing ================================================================================================== */
const HEADDunesGlsl = ENV_GLSL + FIELD_GLSL;
const OUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
const BNC = /* glsl */`vec3 sandBounce(vec3 alb, vec3 n, float ao, float sh){ return alb*vec3(.42,.35,.24)*uSunCol*max(uSunDir.y,.0)*.42*(1.-n.y*.85)*mix(.45,1.,ao)*mix(.3,1.,sh); } // light thrown back up by pale sand
`;
const VCOM = HEADDunesGlsl + /* glsl */`
attribute vec4 iA, iB; uniform float uPx; uniform vec4 uFade; // uFade: near edge, far edge, x, x
vec3 off(){ return vec3(2.,2.,2.); }
// wind for the dunes' small plants (the beach grass itself is drawn by grass/)
float flick(vec2 p, float r){ float a=sin(uTime*(8.+5.*r)+r*40.+dot(p,vec2(.31,.23))), b=sin(uTime*(3.1+r)+r*17.); return a*a*a*(.45+.55*b); }
vec3 season3(vec3 a, vec3 j, vec3 o){ return uSeason<.5?mix(a,j,smoothstep(0.,.42,uSeason)):mix(j,o,smoothstep(.55,.95,uSeason)); }
#ifdef FAST
vec2 windQ(vec2 p){ float sp=length(uWind); vec2 d=uWind/max(sp,.01), q=vec2(dot(p-uWindRun*1.6,uGustDir),dot(p-uWindRun*1.6,vec2(-uGustDir.y,uGustDir.x))); float g=vn(q*vec2(.022,.009))*.65+vn(q*vec2(.055,.03)+3.)*.35; return d*(.32+1.6*g*g)*clamp(sp/34.,0.,1.); } // same travelling gusts, a third of the work
#else
#define windQ windAt
#endif
`;
const leafFrag = HEADDunesGlsl + BNC + /* glsl */`
varying vec3 vC,vN,vW; varying vec2 vL; varying float vSee;
` + APPEAR + /* glsl */`
void main(){ if(dots(gl_FragCoord.xy)>=vSee) discard; vec3 n=normalize(vN); gl_FragColor=vec4(airFog(leafLight(vC,vC*vec3(.42,.52,.33),n,vW,vL.x,vL.y)+sandBounce(vC,n,vL.x,vL.y),vW),1.); ${OUT} }
`;
// distant stand-ins for flowers. uH: height, spread, leaf width, flower height; uC: leaf colour; uF: flower colour, size; uB: bloom
const herbVert = VCOM + /* glsl */`
attribute vec4 aR; varying vec3 vC,vN,vW; varying vec2 vL; varying float vSee; uniform vec4 uH[NSP],uF[NSP],uB[NSP]; uniform vec3 uC[NSP],uSA[NSP],uSO[NSP]; uniform float uR[NSP];
void main(){ vec2 P=iA.xy; int id=int(iB.y+.5); float gh=fH(P), part=position.z; vec3 G=vec3(P.x,gh,-P.y); float d=distance(uCam,G), sc=iA.w, s=clamp((KEEP(d)-iB.x)/.15,0.,1.)*(uR[id]<.5?1.:smoothstep(uR[id]*.82,uR[id],d))*(1.-smoothstep(uFade.y*.75,uFade.y*.98,d)); vec4 H=uH[id]; vec4 bl=uB[id]; vSee=s; s=step(.02,s);
  if(part>.5){ float o=smoothstep(bl.x-bl.y,bl.x,uSeason)*(1.-smoothstep(bl.z,bl.z+bl.y,uSeason)); s*=o*step(aR.x,bl.w); } if(s<=.02||gh<fB(P).y+.1){ gl_Position=vec4(off(),1.); return; }
  float a=6.2832*fract(aR.w+iB.x+aR.x*.1); vec3 o=vec3(cos(a),0.,sin(a)), V=normalize(uCam-G), S=normalize(vec3(V.z,0.,-V.x)); sc*=s*(1.-.7*fB(P).w); vec2 wd=windAt(P); vec3 C; float mn=uPx*d*.5;
  if(part<.5){ vec3 dr=normalize(o*H.y+vec3(0,1,0)*H.x*mix(.35,1.,aR.z)); float L=length(H.xy)*sc*mix(.7,1.05,aR.y); float mat=1.-step(.25,H.x); vec3 G0=G+vec3(o.x,0.,o.z)*H.y*.75*sqrt(aR.z)*sc*mat; dr=normalize(mix(dr,vec3(cos(aR.y*40.),.35,sin(aR.y*40.)),mat)); C=G0+dr*L*mix(1.,.36,mat)*position.y+normalize(cross(dr,V)+1e-3)*position.x*max(H.z*sc*(1.+.1*mat),mn*.8); vC=mix(uC[id]*.8,uC[id]*1.25,position.y)*(1.+.35*mat)*(uSeason<.5?mix(uSA[id],vec3(1.),smoothstep(0.,.42,uSeason)):mix(vec3(1.),uSO[id],smoothstep(.55,.95,uSeason))); vN=normalize(vec3(0,1,0)+o*.5+V*.3); }
  else { float hh=H.w*mix(.72,1.,aR.y); C=G+(o*H.y*.7*sqrt(aR.z)+vec3(0,hh,0))*sc; vec3 U=normalize(cross(V,S)); if(part>1.5) { C=mix(G+vec3(o.x,0.,o.z)*.04*sc,C,position.y)+S*position.x*max(.011*sc,mn*.5); vC=uC[id]*.85; } else {
#ifdef RICH
  vec3 T1=normalize(vec3(0,1,0)+o*.5+V*.25), S1=normalize(cross(T1,vec3(.3,0.,1.))), U1=cross(S1,T1); C+=(S1*position.x+U1*position.y+T1*.25*length(position.xy))*max(uF[id].w*sc,mn*.9); vC=uF[id].rgb*mix(.62,1.08,length(position.xy));
#else
  C+=(S*position.x+(abs(U.y)<.01?vec3(0,1,0):U*sign(U.y))*position.y)*max(uF[id].w*sc,mn*.9); vC=uF[id].rgb;
#endif
  } vN=normalize(vec3(0,1,0)+V*.5); }
  C.xz+=vec2(wd.x,-wd.y)*max(0.,C.y-gh)*.22*(1.+.4*flick(P,aR.x)); vW=C; vL=vec2(.85,sunVis(P,gh+1.)*dapple(P,gh+1.,fCanopy(P))*.85); gl_Position=projectionMatrix*viewMatrix*vec4(C,1.); }
`;
// solid plants and small finds
const plantVert = VCOM + /* glsl */`
attribute vec3 col,piv; attribute vec4 aux; uniform vec4 uBloom; uniform vec3 uS0,uS1,uS2; uniform float uSink; varying vec3 vC,vN,vW; varying vec2 vL; varying float vK, vSee;
void main(){ vSee=1.; vec2 P=iA.xy; float cs=cos(iA.z), sn=sin(iA.z), sc=iA.w, bend=aux.x, kind=aux.y; mat2 R=mat2(cs,sn,-sn,cs); // map-plane turn of (x,-z)
  vec3 pv=piv, ps=position, nr=normal;
#ifdef SCATTER
  { vec2 j=h22(vec2(aux.w*913.+1.,iB.x*517.)); float w=(j.x-.5)*SCATTER, cw=cos(w), sw=sin(w); mat2 W=mat2(cw,sw,-sw,cw); ps.xz=W*(ps.xz-pv.xz); nr.xz=W*nr.xz; pv.xz+=(h22(vec2(iB.x*331.,aux.w*719.+5.))-.5)*vec2(1.3,.55); ps.xz+=pv.xz; }
#endif
  vec2 anchor=P;
#ifdef CONFORM
  anchor=P+R*vec2(pv.x,-pv.z)*sc;
#endif
  float gh=fH(anchor); vec3 G=vec3(P.x,gh,-P.y); float d=distance(uCam,vec3(P.x,gh,-P.y)); float s=clamp((KEEP(d)-iB.w)/.15,0.,1.)*(1.-smoothstep(uFade.y*.84,uFade.y*.99,d)); s*=smoothstep(.02,.12,gh-fB(anchor).y); if(s<=.01){ gl_Position=vec4(off(),1.); return; }
  vec3 q=ps; float wear=fB(P).w; if(kind>.5&&kind<1.5){ float o=smoothstep(uBloom.x-uBloom.y,uBloom.x,uSeason)*(1.-smoothstep(uBloom.z,uBloom.z+uBloom.y,uSeason)); o*=step(fract(aux.w*7.7+iB.x*3.),uBloom.w); q=mix(pv,q,o); if(o<.02){ gl_Position=vec4(off(),1.); return; } }
#ifdef THICK
  q=mix(pv,q,vec3(1.)+max(0.,uPx*d/.05-1.)*vec3(.0,.6,.6)); if(fract(aux.w*3.3+iB.x)>s) { gl_Position=vec4(off(),1.); return; } s=1.;
#else
  vSee=s; s=1.;
#endif
#ifdef CONFORM
  q.xz=pv.xz+(q.xz-pv.xz)*s; q.y*=s;
#else
  q*=s;
#endif
  q*=sc; q.y*=1.-.8*wear; vec2 h=P+R*vec2(q.x,-q.z); vec3 C=vec3(h.x,gh+q.y-uSink*sc,-h.y);
#ifndef STILL
  vec2 wd=windAt(P); float b=bend*sc, m=min(b*b*.16+b*.05,.6); C.xz+=vec2(wd.x,-wd.y)*m*(1.+.5*flick(P,fract(aux.w+iB.x)))+vec2(flick(P+q.xz,aux.w),flick(P.yx,aux.w+.3))*length(wd)*.03*min(1.,b*2.); C.y-=dot(wd,wd)*m*.2;
#endif
  vec3 n=nr; vec2 nn=R*vec2(n.x,-n.z); vN=vec3(nn.x,n.y,-nn.y); vW=C; vK=kind; float r=fract(aux.w*5.3+iB.x*11.); vec3 c=col; if(kind<.5||kind>1.5&&kind<2.5) c*=season3(uS0,uS1,uS2); c*=(kind>2.5?.78:.86)+.3*r; vC=c;
  vL=vec2(aux.z*mix(.8,1.,smoothstep(0.,.3,q.y)),sunVis(P,gh+1.)*dapple(P,gh+1.,fCanopy(P))*mix(.55,1.,aux.z)); gl_Position=projectionMatrix*viewMatrix*vec4(C,1.); }
`;
const plantFrag = HEADDunesGlsl + BNC + /* glsl */`
varying vec3 vC,vN,vW; varying vec2 vL; varying float vK, vSee; uniform float uGloss;
` + APPEAR + /* glsl */`
void main(){ if(dots(gl_FragCoord.xy)>=vSee) discard; vec3 n=normalize(vN), v=normalize(uCam-vW); if(vK<2.5&&dot(n,v)<0.) n=-n; vec3 tr=vK<.5?vC*vec3(.75,.85,.35):vK<1.5?vC*.75:vec3(0.); vec3 c=leafLight(vC,tr,n,vW,vL.x,vL.y)+sandBounce(vC,n,vL.x,vL.y);
  c+=uGloss*uSunCol*vL.y*pow(max(dot(n,normalize(v+uSunDir)),0.),60.)*(vK<.5?.35:0.); gl_FragColor=vec4(airFog(c,vW),1.); ${OUT} }
`;
// driftwood logs: rigid, laid on the ground by its height at both ends, partly buried
const LOGPOS = /* glsl */`
void logFrame(out vec3 M, out vec3 X, out vec3 Y, out vec3 Z, out float L, out float R0){ L=iA.w; R0=L*mix(.018,.036,fract(iB.x*13.))+.07; vec2 dir=vec2(cos(iA.z),sin(iA.z)), a=iA.xy-dir*L*.42, b=iA.xy+dir*L*.42; float ha=fH(a), hb=fH(b); vec3 A=vec3(a.x,ha,-a.y), B2=vec3(b.x,hb,-b.y); X=normalize(B2-A); Z=normalize(cross(X,vec3(0,1,0))); Y=cross(Z,X); M=(A+B2)*.5; }
`;
const logVert = VCOM + LOGPOS + /* glsl */`
attribute vec3 col,piv; attribute vec4 aux; varying vec3 vC,vN,vW,vO; varying vec2 vL;
void main(){ vec3 M,X,Y,Z; float L,R0; logFrame(M,X,Y,Z,L,R0); float d=distance(uCam,M), s=1.-smoothstep(uFade.y*.8,uFade.y*.97,d); s*=step(iB.w,KEEP(d)); if(s<=.01){ gl_Position=vec4(off(),1.); return; }
  float roll=iB.x*37., cr=cos(roll), sr=sin(roll); if(iB.y>.5){ cr=1.; sr=0.; } vec2 yz=mat2(cr,sr,-sr,cr)*position.yz, ny=mat2(cr,sr,-sr,cr)*normal.yz; float bury=mix(.10,.80,iB.z);
  vec3 C=M+X*position.x*L+(Y*(yz.x-bury+.75)+Z*yz.y)*R0*s+Y*(position.x*L*.07*(fract(iB.x*91.)-.5)); vN=normalize(X*normal.x+Y*ny.x+Z*ny.y); vW=C; vC=col*mix(vec3(.84,.78,.70),vec3(1.10,1.07,1.02),fract(iB.x*7.)); vO=vec3(piv.xy,aux.y+L); if(piv.x>5.) vO=vec3(9.,position.yz); float gh=M.y; vL=vec2(aux.z*mix(.62,1.,smoothstep(-.05,.6*R0+.1,C.y-fH(vec2(C.x,-C.z)))),sunVis(iA.xy,gh+1.)); gl_Position=projectionMatrix*viewMatrix*vec4(C,1.); }
`;
const logFrag = HEADDunesGlsl + BNC + /* glsl */`
varying vec3 vC,vN,vW,vO; varying vec2 vL;
void main(){ vec3 n=normalize(vN), a=vC; float d=distance(uCam,vW), f=exp(-d*.022); if(vO.x>5.){ float r=length(vO.yz); a*=mix(1.,.72+.4*sin(r*38.+vn(vO.yz*3.)*4.),f*.5); a*=1.-.5*smoothstep(.12,.0,abs(fract(atan(vO.y,vO.z)*.8)-.5)*r)*f; }
  else { // weathered, barkless wood: long fine grain that twists round the stem, drying cracks, a silver sheen on top, brown where it lies damp
    float yf=vO.y*(vO.z-2.), tw=vO.x+yf*.012*(fract(vO.z*.37)-.5), wob=vn(vec2(yf*1.3,tw*6.)+vO.z)*.9; vec2 g=vec2(tw*40.+wob*2.4,yf*.9); // yf: feet along the stem
    float g1=vn(g+vO.z), g2=vn(vec2(tw*115.+wob*5.,yf*3.5)+9.), k1=mix(f,1.,.3), fw=fwidth(vO.x), s1=1.-smoothstep(.006,.022,fw), gr=mix(.5,g1*.5+mix(.5,g2,1.-smoothstep(.002,.007,fw))*.5,s1); k1*=mix(.35,1.,s1);
    float cr=vn(vec2(tw*17.+wob,yf*.45)+vO.z*3.), ck=smoothstep(.06,.0,abs(cr-.5))*smoothstep(.35,.7,vn(vec2(tw*7.,yf*.6)+4.+vO.z));
    a*=mix(1.,.36+1.05*smoothstep(.15,.85,gr),k1); a*=1.-.72*ck*k1; float up=smoothstep(-.2,.7,n.y), silv=up*(.55+.45*vn(vec2(tw*9.,yf*.8)+21.)); float lum=dot(a,vec3(.3,.6,.1)); a=mix(a*vec3(1.0,.88,.74),vec3(lum)*vec3(1.16,1.12,1.05),.35+.6*silv);
    float knot=length(vec2((fract(tw*2.+vO.z)-.5)*2.2,(fract(yf*.3+vO.z*.7)-.5)*6.)); a*=1.-.45*smoothstep(.16,.05,knot); n=normalize(n+cross(n,vec3(0,1,0))*((g1-.5)*.9+(cr-.5)*ck*1.5)*k1*f); }
  gl_FragColor=vec4(airFog(leafLight(a,vec3(0.),n,vW,vL.x,vL.y)+sandBounce(a,n,vL.x,vL.y)*2.9+a*(uSkyCol+vec3(.16,.10,.02))*.62*vL.x,vW),1.); ${OUT} }
`;
// Sand decals multiply whatever ground is below (0.5 = no change), so mounds, scour and shadows always match the surface part's sand.
const MUL = /* glsl */`
uniform float uLin; vec4 mulOut(float k, float fade){ k=mix(1.,clamp(k,.05,1.9),fade); return vec4(vec3(uLin>.5?k*.5:pow(k,.45)*.5),1.); }
`;
const sandVert = VCOM + /* glsl */`
#ifdef HERB
uniform vec4 uH[NSP];
#endif
varying vec2 vQ; varying vec4 vS; varying vec3 vW; varying vec3 vG;
void main(){ vec2 P=iA.xy; float d0=distance(uCam,vec3(P.x,fH(P),-P.y)); float s=clamp((KEEP(d0)-iB.w)/.12,0.,1.)*(1.-smoothstep(uFade.y*.6,uFade.y*.95,d0)); 
#ifdef HERB
  s=1.-smoothstep(uFade.y*.6,uFade.y*.95,d0); vec4 H=uH[int(iB.y+.5)]; float R=clamp((H.y*.75+H.x*.6)*iA.w,.3,1.6)*1.25;
  if(s<=0.||P.x<-1e8){ gl_Position=vec4(off(),1.); return; }
#else
  if(s<=0.||iB.y>2.5){ gl_Position=vec4(off(),1.); return; } float R=2.9*iA.w*(iB.y>.5&&iB.y<1.5?1.35:1.);
#endif
  vQ=position.xz*vec2(1.,-1.)*2.9; vec2 q=P+position.xz*vec2(1.,-1.)*R; float r=length(vQ); vec3 g=fN(P); float h=.16*iB.z*iA.w*(iB.y<1.5?1.:.6)*exp(-r*r*1.1); vW=vec3(q.x,fH(q)+h+.012,-q.y); vS=vec4(iB.x,iB.z,s*(iB.y>1.5?.6:1.),sunVis(P,vW.y+1.)); vG=g; vG.y=max(vG.y,.2);
  gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); gl_Position.z-=.00004*gl_Position.w; }
`;
const sandFrag = HEADDunesGlsl + MUL + /* glsl */`
varying vec2 vQ; varying vec4 vS; varying vec3 vW,vG;
void main(){ float r=length(vQ), seed=vS.x, iso=vS.y; if(r>2.9) discard; vec2 e=vQ/max(r,.01), sd=normalize(vec2(uSunDir.x,-uSunDir.z)+1e-4); float px=max(fwidth(r),1e-4);
  // mound slope, as a tilt of the ground normal
  float dh=-.27*iso*r*exp(-r*r*1.1); vec2 gr=e*dh;
  // arcs scratched by leaf tips: each covers part of a turn, mostly downwind
  float a=atan(vQ.y,vQ.x), wa=atan(uWind.y,uWind.x); float gq=0.; for(int i=0;i<5;i++){ float f=float(i), h=h12(vec2(seed*91.,f*7.+1.)), rr=.70+f*.21+h*.24, c0=wa+(h12(vec2(seed*37.,f+3.))-.5)*3.6, w=.5+1.1*h; float da=abs(mod(a-c0+3.1416,6.2832)-3.1416); float on=smoothstep(w,w-.35,da)*step(.25,h12(vec2(f,seed*53.))); float x=(r-rr-.02*sin(a*3.+f*2.))/.017; gq+=on*x*exp(-x*x)*(.6+.7*h); }
  float vis=smoothstep(.026,.008,px)*smoothstep(.72,.95,iso); gr+=e*gq*.62*vis;
  vec3 n0=vG, n1=normalize(n0+vec3(-gr.x,0.,gr.y)); float amb=.38*dot(uSkyCol,vec3(.33)), sun=dot(uSunCol,vec3(.33))*vS.w; float k=(sun*max(dot(n1,uSunDir),0.)+amb)/(sun*max(dot(n0,uSunDir),0.)+amb);
  // the clump's own soft shade: under it and out on the side away from the sun, streaky like leaves
  float el=max(uSunDir.y,.18), len=min(1.5/el*.8,2.3); vec2 q=vec2(dot(vQ,-sd),dot(vQ,vec2(-sd.y,sd.x))); float al=clamp(q.x/len,0.,1.), ws=mix(.34,.75,al); float bl=smoothstep(ws,ws*.25,abs(q.y))*smoothstep(-.3,.15,q.x)*smoothstep(len*1.15,len*.25,q.x); float str=vn(vec2(atan(q.y,q.x+.15)*16.+seed*50.,r*1.5)); float shd=bl*mix(.75,smoothstep(.25,.7,str),smoothstep(.2,1.,r))*vS.w; float lit=sun*max(dot(n0,uSunDir),0.); k=min(k,1.16); k*=1.-shd*.62*lit/(lit+amb); k*=1.-.22*exp(-r*r*7.);
  float fog=exp(-distance(uCam,vW)*uFogDensity*2.); gl_FragColor=mulOut(k,vS.z*smoothstep(2.9,2.2,r)*fog); }
`;
const lshVert = VCOM + LOGPOS + /* glsl */`
varying vec3 vQ; varying vec3 vW; varying vec4 vS; varying float vR;
void main(){ vec3 M,X,Y,Z; float L,R0; logFrame(M,X,Y,Z,L,R0); float d=distance(uCam,M), s=(1.-smoothstep(uFade.y*.6,uFade.y*.95,d))*step(iB.w,KEEP(d)); if(s<=.01){ gl_Position=vec4(off(),1.); return; }
  vec2 dir=vec2(cos(iA.z),sin(iA.z)), nr=vec2(-dir.y,dir.x); float hw=R0*5.+.8; vQ=vec3(position.x*(L*.5+hw*.6),position.z*hw,L); vec2 q=iA.xy+dir*vQ.x+nr*vQ.y; float h=.5*R0*(.3+iB.z)*exp(-pow(vQ.y/(R0*1.8),2.))*smoothstep(L*.5+hw*.5,L*.4,abs(vQ.x)); vW=vec3(q.x,fH(q)+h+.015,-q.y); vS=vec4(dir,s*sunVis(iA.xy,M.y+1.),iB.z); vR=R0; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); gl_Position.z-=.00005*gl_Position.w; }
`;
const lshFrag = HEADDunesGlsl + MUL + /* glsl */`
varying vec3 vQ,vW; varying vec4 vS; varying float vR;
void main(){ vec2 d=vS.xy, nr=vec2(-d.y,d.x), sh=-vec2(uSunDir.x,-uSunDir.z)/max(uSunDir.y,.18); float top=vR*(1.75-vS.w)*1.0, l=min(length(sh)*top,vR*3.6); vec2 o=normalize(sh+1e-4)*l; float ox=dot(o,d), oy=dot(o,nr); float L=vQ.z*.5; // swept capsule of the log's top edge
  float t=clamp(vQ.y/(abs(oy)<.01?.01:oy),0.,1.); float x=vQ.x-ox*t, y=vQ.y-oy*t; float dd=length(vec2(max(abs(x)-L,0.),y)); float taper=mix(1.,.6,clamp(x/L*.5+.5,0.,1.)); float soft=mix(.35,1.1,t); float k=1.-mix(.52,.28,t)*smoothstep(vR*taper*(.85+soft*.6),vR*taper*(.85-soft*.6),dd)*vS.z*smoothstep(L*1.03+abs(ox)*.5,L*.93,abs(vQ.x-ox*.5)); float n=length(vec2(max(abs(vQ.x)-L,0.),vQ.y)); k*=1.-.35*exp(-n*n/(vR*vR*1.9));
  float e=smoothstep(1.,.75,max(abs(vQ.y)/(vR*5.+.8),(abs(vQ.x)-L)/((vR*5.+.8)*.6))); gl_FragColor=mulOut(k,e*exp(-distance(uCam,vW)*uFogDensity*2.)); }
`;

/* ============ Sand dunes ==================================================================================================== */
// Lake Michigan shore and sand country: beach and sand-prairie flowers, driftwood and wrack. The grass there comes from grass/, like everywhere else.
const QDunes = {}; // quality knobs (feet, counts), filled from LEVELS by ctx.quality
const LEVELSDunes = [ // 0 fast (integrated laptop chip), 1 good, 2 best
  { near: 11, mid: 49, density: 1, boost: 2.5, tileMs: .8, flowers: 0, flowersFar: 150, real: [], wrack: 85, pebbles: 0, logs: 340, decals: 24, disc: [1], log: [7, 7], logSh: .22, wads: false, wrackN: .3 },
  { near: 14, mid: 78, density: 1, boost: 2.1, tileMs: 1.2, flowers: 24, flowersFar: 190, real: ['pricklypear'], wrack: 110, pebbles: 30, logs: 460, decals: 32, disc: [1], log: [8, 9], logSh: .5, wads: true, wrackN: .6 },
  { near: 19, mid: 102, density: 1, boost: 1.75, tileMs: 1.5, flowers: 34, flowersFar: 330, real: null, wrack: 130, pebbles: 42, logs: 520, decals: 40, disc: [.42, 1], log: [11, 14], logSh: .5, wads: true, wrackN: 1 }];
async function createDunes({ scene, env, field, land, renderer, camera, THREE, quality = 2 }) {
  Object.assign(QDunes, LEVELSDunes[Math.max(0, Math.min(2, quality | 0))]);
  const root = new THREE.Group(); root.name = 'dunes'; scene.add(root);
  // --- the ground as JS sees it: the shared Field's middle window (16 ft cells), the coarse one beyond
  const rd = (l, x, y, o, row) => { const c = CELLS[l], u = x / c - .5, v = y / c - .5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fy = v - j, A = field.lv[l].a.image.data, i0 = ((i % N) + N) % N, i1 = (i0 + 1) % N, j0 = ((j % N) + N) % N, j1 = (j0 + 1) % N, b = N * N * 4 * row + o; const a = A[b + (j0 * N + i0) * 4], q = A[b + (j0 * N + i1) * 4], s = A[b + (j1 * N + i0) * 4], w = A[b + (j1 * N + i1) * 4]; return (a + (q - a) * fx) * (1 - fy) + (s + (w - s) * fx) * fy; };
  const Z = { sand: 0, d: 0, bd: 0, lake: 0, marram: 0, pioneer: 0, reed: 0, stem: 0, blow: 0, prairie: 0, fore: 0 }; let LV = 1;
  // Is the nearest water the lake? Its beach gets waves, wrack and marram; sandy river banks and ponds do not. Asked once per 64 ft corner and kept.
  const LC = 64, LN_ = 128, lkI = new Int32Array(LN_ * LN_ * 2).fill(1 << 30), lkV = new Float32Array(LN_ * LN_);
  const lakeC = (i, j) => { const k = ((j % LN_) + LN_) % LN_ * LN_ + ((i % LN_) + LN_) % LN_; if (lkI[k * 2] !== i || lkI[k * 2 + 1] !== j) { const w = land.water(i * LC, j * LC); lkI[k * 2] = i; lkI[k * 2 + 1] = j; lkV[k] = w.lake !== undefined ? ssDunesTiles(.3, .7, w.lake) : 1 - ssDunesTiles(3, 8, w.level); } return lkV[k]; };
  const lakeAt = (x, y) => { const u = x / LC, v = y / LC, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (lakeC(i, j) * (1 - f) + lakeC(i + 1, j) * f) * (1 - g) + (lakeC(i, j + 1) * (1 - f) + lakeC(i + 1, j + 1) * f) * g; };
  // How the shore is laid out: d = feet to the water. Bare beach, wrack, stray runners, clumps that close up into the foredune, blowouts, then sand prairie.
  // The first grass keeps no fixed distance: bd bends by +-55 ft in long tongues and bays and again in short ones.
  function zone(x, y) { const wet = rd(LV, x, y, 1, 0), sand0 = rd(LV, x, y, 2, 0), d = rd(LV, x, y, 0, 1); Z.d = d; Z.sand = 0; Z.marram = Z.pioneer = Z.reed = Z.stem = Z.fore = Z.prairie = Z.blow = 0; if (d < 1 || sand0 < .45) return Z;
    const nr = 1 - ssDunesTiles(120, 220, d), dryb = 1 - ssDunesTiles(.35 + .2 * nr, .5 + .3 * nr, wet), shade = ssDunesTiles(.25, .7, rd(LV, x, y, 0, 2)), past = rd(LV, x, y, 1, 2), s = Z.sand = ssDunesTiles(.45, .8, sand0) * dryb * (1 - past); if (s < .02) return Z;
    const lk = Z.lake = lakeAt(x, y), bd = Z.bd = d + (vnDunesTiles(x / 130, y / 130, 8) - .5) * 80 + (fbm(x / 38, y / 38, 1) - .5) * 60, start = ssDunesTiles(48, 165, bd), fore = Z.fore = (1 - ssDunesTiles(230, 520, d)) * lk, bn = fbm(x / 120 + 4, y / 85, 2), blow = Z.blow = ssDunesTiles(.54, .60, bn) * ssDunesTiles(95, 170, bd), rim = ssDunesTiles(.47, .53, bn) * (1 - blow), patch = fbm(x / 30, y / 30, 3); Z.prairie = ssDunesTiles(52, 135, bd) * (1 - fore);
    Z.marram = s * lk * start * (.10 + .90 * fore) * (1 - blow) * Math.min(1, .07 + .93 * ssDunesTiles(.32, .56, patch) + .4 * rim) * (1 - shade * .8);
    Z.pioneer = s * lk * ssDunesTiles(34, 62, bd) * (1 - ssDunesTiles(150, 260, bd)) * ssDunesTiles(.42, .7, vnDunesTiles(x / 44, y / 44, 9));
    Z.reed = s * ssDunesTiles(110, 200, bd) * ssDunesTiles(.60, .72, fbm(x / 52 + 9, y / 52, 4)) * (1 - .6 * blow) * (1 - ssDunesTiles(700, 1000, d) * .5);
    Z.stem = s * ssDunesTiles(190, 430, d) * (1 - .9 * blow) * (.22 + .78 * ssDunesTiles(.30, .52, fbm(x / 34 - 5, y / 34, 5))) * (1 - shade * .5); return Z; }
  const shoreDir = (x, y) => { const e = 14, gx = rd(1, x + e, y, 0, 1) - rd(1, x - e, y, 0, 1), gy = rd(1, x, y + e, 0, 1) - rd(1, x, y - e, 0, 1); return Math.atan2(gx, -gy); }; // direction along the water's edge
  const hAt = (x, y) => rd(LV, x, y, 0, 0), D = QDunes.density;
  // --- flowers and mats: each has its own cell size, chance and drift noise
  const SP = [ // name, cell ft, chance(Z, drift 0..1), size range, bloom [start, soft, end, share], season tints April/July/October
    ['searocket', 6, (z, n) => ssDunesTiles(16, 34, z.bd) * (1 - ssDunesTiles(75, 110, z.bd)) * ssDunesTiles(.42, .6, n) * .55 * z.lake, [.7, 1.35], [.38, .1, .85, .8], [[.6, .6, .5], [1, 1, 1], [1.2, .9, .55]]],
    ['wormwood', 9, (z, n) => ssDunesTiles(45, 80, z.bd) * (.35 + .3 * z.prairie + .3 * z.blow) * ssDunesTiles(.3, .55, n) * .5, [.75, 1.25], [2, .1, 3, 0], [[.95, .95, .95], [1, 1, 1], [1.25, .95, .7]]],
    ['beachpea', 11, (z, n) => ssDunesTiles(45, 70, z.bd) * (1 - ssDunesTiles(170, 260, z.d)) * ssDunesTiles(.5, .62, n) * .8 * z.lake, [.9, 1.5], [.28, .1, .62, .9], [[.8, .9, .7], [1, 1, 1], [1.7, 1.1, .5]]],
    ['puccoon', 9, (z, n) => (z.prairie + .25 * z.fore * ssDunesTiles(150, 220, z.d)) * ssDunesTiles(.45, .6, n) * .55, [.8, 1.25], [.16, .1, .5, .9], [[.9, 1, .8], [1, 1, 1], [1.7, 1, .6]]],
    ['coreopsis', 8, (z, n) => (z.prairie + .2 * z.fore * ssDunesTiles(150, 220, z.d)) * ssDunesTiles(.46, .6, n) * .75, [.8, 1.2], [.22, .1, .62, .85], [[.8, .9, .7], [1, 1, 1], [1.8, 1, .6]]],
    ['pricklypear', 13, (z, n) => z.prairie * ssDunesTiles(.42, .55, n) * .55, [.9, 1.5], [.32, .08, .56, .85], [[1.2, .85, .7], [1, 1, 1], [1.1, .9, .7]]],
    ['lupine', 8, (z, n) => z.prairie * ssDunesTiles(.5, .62, n) * .8, [.85, 1.25], [.14, .1, .52, .9], [[1, 1.1, .8], [1, 1, 1], [2, 1.2, .8]]],
    ['bearberry', 10, (z, n) => (z.prairie * .8 + .35 * ssDunesTiles(160, 240, z.d) * z.fore) * ssDunesTiles(.5, .6, n) * .9, [1, 1.9], [2, .1, 3, 0], [[1.5, .8, .7], [1, 1, 1], [1.6, .8, .6]]],
    ['thistle', 16, (z, n) => ssDunesTiles(75, 120, z.bd) * z.lake * (.4 * z.fore + .5 * z.blow + .15) * (1 - .6 * z.prairie) * .42, [.7, 1.15], [.34, .1, .75, 1], [[.9, .95, .9], [1, 1, 1], [1.15, 1, .75]]] ];
  const chance = (q, x, y, id) => { zone(x, y); return Z.sand > .1 ? q[2](Z, fbm(x / 60 + id * 13, y / 60, 20 + id)) * Z.sand * D : 0; };
  const genSp = id => { const q = SP[id], c = q[1]; return (ti, tj, S) => { LV = 1; const i0 = Math.ceil(ti * S / c), i1 = Math.ceil((ti + 1) * S / c), j0 = Math.ceil(tj * S / c), j1 = Math.ceil((tj + 1) * S / c); if (rd(1, (ti + .5) * S, (tj + .5) * S, 2, 0) < .2) return; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const x = (i + hash(i, j, 200 + id)) * c, y = (j + hash(i, j, 220 + id)) * c; if (hash(i, j, 240 + id) < chance(q, x, y, id)) { const h = hash(i, j, 260 + id); emit(x, y, h * 40, q[3][0] + (q[3][1] - q[3][0]) * h, hash(i, j, 280 + id), id, 0, 0); } } }; };
  const genAll = SP.map((_, i) => genSp(i)), genFlowersFar = (ti, tj, S) => { for (const g of genAll) g(ti, tj, S); };
  // --- finds. Two wrack lines: this week's near the water, last winter's storm line at the back of the beach
  const run = (x, y) => .5 * (Z.d + (rd(1, x, y, 0, 0) - rd(1, x, y, 1, 1) - .15) * 20); // how far up the beach waves reach here: half distance, half height
  const LN = new Float32Array(2), setLN = (x, y) => { LN[0] = 11 + (vnDunesTiles(x / 23, y / 23, 300) - .5) * 9; LN[1] = 40 + (vnDunesTiles(x / 60, y / 60, 301) - .5) * 22; };
  function genWrack(ti, tj, S) { LV = 1; const dm = rd(1, (ti + .5) * S, (tj + .5) * S, 0, 1); if (dm > 110 || dm < -30) return; const n = 12, c = S / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const I = ti * n + i, J = tj * n + j, x = (I + hash(I, J, 310)) * c, y = (J + hash(I, J, 311)) * c; zone(x, y); if (Z.sand < .2 || Z.d < 2 || Z.lake < .02) continue; const u = run(x, y); setLN(x, y); const g = vnDunesTiles(x / 9, y / 9, 312), p = (Math.exp(-(((u - LN[0]) / 1.4) ** 2)) * (.35 + 1.3 * g) + Math.exp(-(((u - LN[1]) / 2.8) ** 2)) * (.22 + 1.1 * g * g) + .006 * ssDunesTiles(75, 55, Z.d)) * Z.sand * Z.lake; if (hash(I, J, 313) < p) emit(x, y, shoreDir(x, y) + (hash(I, J, 314) - .5) * .7 + (hash(I, J, 318) < .5 ? Math.PI : 0), .7 + .7 * hash(I, J, 315), hash(I, J, 316), 0, 0, hash(I, J, 317)); } }
  function genPebbles(ti, tj, S) { LV = 1; const dm = rd(1, (ti + .5) * S, (tj + .5) * S, 0, 1); if (dm > 60 || dm < -20) return; const n = 8, c = S / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const I = ti * n + i, J = tj * n + j, x = (I + hash(I, J, 330)) * c, y = (J + hash(I, J, 331)) * c; zone(x, y); if (Z.sand < .2 || Z.d < 1) continue; setLN(x, y); const g = ssDunesTiles(.4, .7, fbm(x / 15, y / 15, 332)), p = (ssDunesTiles(9, 2, Z.d) * (.2 + .8 * g) + .8 * Z.lake * g * Math.exp(-(((Z.d - LN[0]) / 3) ** 2)) + .10 * g + .02) * Z.sand; if (hash(I, J, 333) < p) emit(x, y, hash(I, J, 334) * 6.28, .7 + .7 * hash(I, J, 335), hash(I, J, 336), 0, 0, hash(I, J, 337) * .5); } }
  const genLogs = wad => (ti, tj, S) => { LV = 1; const n = 4, c = S / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const I = ti * n + i, J = tj * n + j, w = hash(I, J, 350) < .22; if (QDunes.wads ? w !== wad : wad) continue; const x = (I + hash(I, J, 351)) * c, y = (J + hash(I, J, 352)) * c; zone(x, y); if (Z.sand < .2 || Z.d < 9 || Z.lake < .02) continue; setLN(x, y); const clus = ssDunesTiles(.35, .65, vnDunesTiles(x / 90, y / 90, 353)), p = (Math.exp(-(((Z.d - LN[1] - 3) / 11) ** 2)) * (.12 + .75 * clus) + .05 * ssDunesTiles(100, 60, Z.d) + .03 * Z.blow + .006 * Z.fore) * Z.sand * Z.lake; if (hash(I, J, 354) > p) continue; const h = hash(I, J, 355), inland = ssDunesTiles(80, 130, Z.d); emit(x, y, shoreDir(x, y) + (hash(I, J, 356) - .5) * (hash(I, J, 357) < .25 ? 3 : .8), (wad ? 9 : 4) + h * h * 15, hash(I, J, 358), wad ? 1 : 0, Math.min(1, hash(I, J, 359) * .8 + inland * .45), 0); } };
  // --- materials
  const U = { ...env, ...field.uniforms }, uPx = { value: .002 }, uLin = { value: 0 }, disp = [], own = o => ({ ...U, uPx, uLin, ...o }), V4 = (a, b, c = 0, d = 0) => ({ value: new THREE.Vector4(a, b, c, d) });
  const nearF = QDunes.near.toFixed(1), midF = QDunes.mid.toFixed(1), clampK = `clamp(1.13-(d)/${midF}*.82,.0,1.13)*(1.-smoothstep(${(QDunes.mid * .72).toFixed(1)},${midF},d))`, defs = { NEAR: nearF, MID: midF, BOOST: QDunes.boost.toFixed(2) };
  const keepGrass = d => Math.min(1.13, Math.max(0, 1.13 - d / QDunes.mid * .82)) * (1 - ssDunesTiles(QDunes.mid * .72, QDunes.mid, d)), mat = (vs, fs, u, def, o = {}) => { const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: own(u), defines: def, side: THREE.DoubleSide, ...o }); disp.push(m); return m; };
  if (quality < 2) defs.FAST = 1; const kd = { ...defs, 'KEEP(d)': clampK }, one = { ...defs, 'KEEP(d)': '2.' };
  const geos = []; const G_ = g => { geos.push(g); return g; };
  const mulBlend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, toneMapped: false };
  const layers = [], add = (t, geo, m, o) => { const me = t.draw(geo, m, o); geos.push(me.geometry); root.add(me); return me; }, layer = o => { const t = new Tiles({ height: (x, y) => rd(o.lv || 1, x, y, 0, 0), ...o }); layers.push(t); return t; };
  const C3 = a => ({ value: new THREE.Vector3(...a) }), plant = (id, extra = {}, def = {}) => { const q = SP[id]; return mat(plantVert, plantFrag, { uFade: V4(0, QDunes.flowers), uBloom: V4(...q[4]), uS0: C3(q[5][0]), uS1: C3(q[5][1]), uS2: C3(q[5][2]), uSink: { value: 0 }, uGloss: { value: .2 }, ...extra }, { ...one, ...def }); };
  SP.forEach((q, id) => { if (QDunes.real && !QDunes.real.includes(q[0])) return; const t = layer({ size: 32, radius: QDunes.flowers + 6, cap: 40, gen: genAll[id] }); const mat_ = plant(id, q[0] === 'bearberry' ? { uGloss: { value: .5 } } : {}, q[0] === 'bearberry' || q[0] === 'beachpea' ? { CONFORM: 1 } : {}); add(t, G_(shapes[q[0]]()), mat_, { far: QDunes.flowers, max: 400 }); });
  { const n = SP.length, look = [ // stand-in per species: [height, spread, leaf half width, flower height], leaf colour, flower colour + size
      [[.55, .8, .05, .75], [.12, .19, .07], [.55, .42, .62, .05]], [[.45, .45, .03, 1], [.29, .33, .22], [0, 0, 0, 0]], [[.2, 1.1, .05, .35], [.10, .17, .085], [.36, .10, .42, .06]], [[.95, .4, .05, 1.05], [.14, .23, .09], [.85, .42, .015, .09]], [[.45, .45, .04, 1.3], [.12, .20, .06], [.88, .50, .012, .10]], [[.3, .7, .10, .55], [.13, .19, .075], [.85, .64, .05, .12]], [[.75, .5, .08, 1.45], [.09, .17, .06], [.15, .12, .54, .13]], [[.09, 1.05, .10, .1], [.07, .105, .035], [0, 0, 0, 0]], [[.5, .65, .05, 1.8], [.42, .48, .38], [.70, .64, .52, .09]]], vecs = (k, V) => ({ value: look.map(l => new V(...l[k])) });
    const t = layer({ size: 64, radius: QDunes.flowersFar, cap: 160, gen: genFlowersFar }); add(t, G_(herb(!!QDunes.real)), mat(herbVert, leafFrag, { uFade: V4(QDunes.flowers, QDunes.flowersFar), uH: vecs(0, THREE.Vector4), uC: vecs(1, THREE.Vector3), uF: vecs(2, THREE.Vector4), uB: { value: SP.map(q => new THREE.Vector4(...q[4])) }, uSA: { value: SP.map(q => new THREE.Vector3(...q[5][0])) }, uSO: { value: SP.map(q => new THREE.Vector3(...q[5][2])) }, uR: { value: SP.map(q => !QDunes.real || QDunes.real.includes(q[0]) ? QDunes.flowers : 0) } }, { ...(QDunes.real ? { RICH: 1 } : {}), ...defs, NSP: n, 'KEEP(d)': `clamp(1.3-d/${QDunes.flowersFar.toFixed(1)}*.9,.0,1.2)` }), { near: QDunes.real ? 0 : QDunes.flowers * .8, far: QDunes.flowersFar, max: 1500 });
    if (!QDunes.real) add(t, G_(disc(8, [1])), mat(sandVert, sandFrag, { uFade: V4(0, QDunes.decals), uH: vecs(0, THREE.Vector4) }, { ...one, HERB: 1, NSP: n }, mulBlend), { far: QDunes.decals, max: 300, order: -1 }); }
  const wh = [1, 1, 1], find = (o, def) => mat(plantVert, plantFrag, { uBloom: V4(2, .1, 3, 0), uS0: C3(wh), uS1: C3(wh), uS2: C3(wh), uSink: { value: .004 }, uGloss: { value: 0 }, ...o }, { ...one, CONFORM: 1, STILL: 1, SCATTER: '1.6', ...def });
  const wk = `clamp(1.2-d/${QDunes.wrack.toFixed(1)}*.9,.0,1.2)`, keepW = d => Math.max(0, Math.min(1.2, 1.2 - d / QDunes.wrack * .9));
  add(layer({ size: 24, radius: QDunes.wrack, cap: 90, gen: genWrack }), G_(shapes.wrack(QDunes.wrackN)), find({ uFade: V4(0, QDunes.wrack) }, { 'KEEP(d)': wk, THICK: 1 }), { far: QDunes.wrack, keep: keepW, max: 700 });
  if (QDunes.pebbles) add(layer({ size: 20, radius: QDunes.pebbles, cap: 64, gen: genPebbles }), G_(shapes.pebbles()), find({ uFade: V4(0, QDunes.pebbles) }, { SCATTER: '6.2' }), { far: QDunes.pebbles, max: 400 });
  for (const w of QDunes.wads ? [false, true] : [false]) { const t = layer({ size: 96, radius: QDunes.logs, cap: 16, gen: genLogs(w), pad: 14 }); add(t, G_(shapes.log(w ? 33 : 31, w, ...QDunes.log)), mat(logVert, logFrag, { uFade: V4(0, QDunes.logs) }, one), { far: QDunes.logs, max: 200 }); if (!w) add(t, G_(strip(8, 4)), mat(lshVert, lshFrag, { uFade: V4(0, QDunes.logs * QDunes.logSh) }, one, mulBlend), { far: QDunes.logs * QDunes.logSh, max: 200, order: -1 }); }
  // --- per frame
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sz = new THREE.Vector2(); let first = true, late = 0; const was = new Float64Array(18);
  const lastP = new THREE.Vector3(1e9, 0, 0);
  function update({ x, y, camera: cam }) { cam.updateMatrixWorld(); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); renderer.getDrawingBufferSize(sz); uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(sz.y, 1); uLin.value = renderer.getRenderTarget() ? 1 : 0;
    // nothing on screen moves in the lists while the camera stands still
    const pe = pm.elements, still = !first && !late && was[16] === x && was[17] === y; if (still) { let i = 0; while (i < 16 && was[i] === pe[i]) i++; if (i === 16) return; } was.set(pe); was[16] = x; was[17] = y; late = 0;
    const jump = first || lastP.distanceToSquared(cam.position) > 3600; lastP.copy(cam.position); first = false; for (let i = 0; i < layers.length; i++) late += layers[i].fill(x, y, cam.position, fr.planes, jump ? 1e9 : QDunes.tileMs / 4); }
  return { update, Q: QDunes, layers, zone: (x, y) => { LV = 1; return { ...zone(x, y) }; }, refresh() { lkI.fill(1 << 30); layers.forEach(l => l.clear()); first = true; },
    stats: () => layers.flatMap(l => l.draws.map(d => ({ n: d.k, tris: d.k * (d.mesh.geometry.index ? d.mesh.geometry.index.count : d.mesh.geometry.attributes.position.count) / 3, over: l.over }))),
    dispose() { scene.remove(root); geos.forEach(g => g.dispose()); disp.forEach(m => m.dispose()); } };
}

const dunes = {
__proto__: null,
LEVELS: LEVELSDunes,
Q: QDunes,
create: createDunes
};

/* ============ Debris drawing ================================================================================================ */
// Height and slope of the ground mesh as it is DRAWN (clipterrain rings, triangle by triangle), so nothing floats or sinks between grid points. Returns (height, dh/dx, dh/dy).
const GROUND_GLSL = /* glsl */`
vec3 gTri(vec2 p, float s){ vec2 q=p/s, i=floor(q), f=q-i; float a=fH(i*s), c=fH((i+1.)*s); if(f.x>f.y){ float b=fH((i+vec2(1,0))*s); return vec3(a+(b-a)*f.x+(c-b)*f.y,(b-a)/s,(c-b)/s); } float b=fH((i+vec2(0,1))*s); return vec3(a+(b-a)*f.y+(c-b)*f.x,(c-b)/s,(b-a)/s); }
vec3 ground(vec2 p){ vec2 e=vec2(uCam.x,-uCam.z); float s=1., a=0.; for(int r=0;r<5;r++){ vec2 g=abs(p-floor(e/(2.*s)+.5)*2.*s)/(32.*s); a=max(g.x,g.y); if(a<.97) break; s*=2.; } float k=smoothstep(.72,.94,a); vec3 h=gTri(p,s); return k>0.?mix(h,gTri(p,2.*s),k):h; }
`;
const HEAD = ENV_GLSL + FIELD_GLSL + GROUND_GLSL + /* glsl */`
vec3 T3(vec3 m){ return vec3(m.x,m.z,-m.y); } // map axes to three.js axes
vec2 eye(){ return vec2(uCam.x,-uCam.z); }
void put(vec3 rel, out vec3 wp){ vec3 r=T3(rel); wp=r+uCam; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*r,1.); } // rel = map position minus the eye: keeps precision far from map zero
#define DROP { gl_Position=vec4(2.,2.,2.,1.); return; }
vec3 soil(Fld f){ return mix(mix(vec3(.062,.051,.038),vec3(.155,.130,.098),smoothstep(.2,.65,f.wear))*mix(1.,.45,smoothstep(.6,.85,f.wet)),vec3(.43,.36,.26),smoothstep(.4,.8,f.sand)); } // the surface part's dark loam, dry trodden earth and sand
`;
const TAIL = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
// ---------------------------------------------------------------- leaves
const LEAF_V = HEAD + /* glsl */`
attribute vec2 aSub; attribute vec3 iP; uniform float uSub; uniform vec4 uFade; uniform vec3 uLitter; // uLitter: amount, pile height, near ring
varying vec3 vUv, vN, vW, vTint; varying vec4 vS; // vS: sun, ao, keep texture hue, translucence
#ifdef DRIFT
attribute vec4 iA, iB; uniform float uPile; // round a stone: x, y, radius, seed / yaw, sink, sun, sun.  A drift: x, y, half length, seed / yaw, height, -1, sun
#endif
float litter(vec2 p, Fld f){ if(f.wd<.3) return 0.; float c=smoothstep(.05,.6,f.canopy), k=fbm(p*.21+3.7), m=vn(p*.9+11.);
  float w=f.wear, rut=1.-.80*smoothstep(.45,.85,w), edge=smoothstep(.12,.32,w)*(1.-smoothstep(.45,.75,w));
  float d=c*(.16+1.25*smoothstep(.34,.64,k*.66+m*.34))*rut+c*edge*1.25*smoothstep(.30,.62,vn(p*.23+40.)*.6+m*.4); d*=1.-.6*f.sand; d*=1.-.4*smoothstep(.75,.95,f.wet);
  return d*uLitter.x*mix(.72,1.15,smoothstep(.6,1.,uSeason)); }
void main(){
#ifdef DRIFT
  vec2 id=aSub+floor(iA.w*977.)+vec2(0,floor(iA.w*313.)); float sv=iB.w;
#else
  vec2 id=mod(iP.xy+aSub,4096.); float sv=iP.z;
#endif
  vec2 a=h22(id), b=h22(id+vec2(17.3,91.7)), c=h22(id+vec2(151.9,33.1)), e=h22(id+vec2(71.,219.));
#ifdef DRIFT
  float an=a.x*6.283; vec2 rd=vec2(cos(an),sin(an)); vec2 wd=normalize(uWind+.001); float rr=iA.z*(.80+.75*a.y*a.y); vec2 p=iA.xy+rd*rr; bool pile=iB.z<-.5; float md=0.; vec2 ps=vec2(0); if(pile){ float q=pow(a.y,.62); vec2 l=rd*q*vec2(1.,.42+.2*fract(iA.w*31.)), k=vec2(cos(iB.x),sin(iB.x)); p=iA.xy+(l.x*k+l.y*vec2(-k.y,k.x))*iA.z; md=(1.-q*q)*(.7+.3*vn(p*1.9))*iB.y; ps=normalize(p-iA.xy+1e-4)*q*iB.y*2.2/iA.z; }
  float up=.45+.55*dot(rd,-wd);
#else
  vec2 p=(iP.xy+aSub+.5+(a-.5)*1.7)*uSub;
#endif
  float d=distance(p,eye()); Fld f=fld(p); float dens=litter(p,f);
#ifdef DRIFT
  dens=pile?1.1:smoothstep(.05,.5,f.canopy)*(.35+.9*up); float cls=0., big=pile?1.25:1.; dens*=1.-smoothstep(uPile*.6,uPile,d);
#else
  vec2 m4=mod(aSub,4.); float cls=m4.x+m4.y<.5?2.:mod(aSub.x,2.)+mod(aSub.y,2.)<.5?1.:0.;
  float k1=smoothstep(uFade.x*.7,uFade.x,d), k2=smoothstep(uFade.y*.7,uFade.y,d), k3=smoothstep(uFade.z*.5,uFade.z,d), big=(cls<.5?1.-k1:cls<1.5?(1.+.38*k1)*(1.-k2):(1.+.38*k1+.7*k2)*(1.-k3));
#endif
#ifdef LONE
  dens=1.; b.x*=.8; big*=1.-smoothstep(38.,58.,d);
#endif
  float rank=b.x; big*=smoothstep(0.,.07,dens-rank); if(big<.02) DROP
  // which leaf: oaks on the uplands, cottonwood towards water and sand, elm and maple on moist ground
  float reg=vn(p*.021+77.)*.7+vn(p*.13)*.3, wetk=smoothstep(.42,.62,f.wet+(reg-.5)*.3), pick=b.y, L, len=.34, asp=1.;
  float oak=mix(.80,.22,wetk)-.35*smoothstep(.4,.7,f.sand);
  if(pick<oak){ float q=pick/oak, z=vn(p*.05+5.); q=fract(q*7.3+.1); L=z<.42?(q<.45?0.:q<.75?1.:q<.93?2.:3.):z<.6?(q<.6?2.:q<.8?0.:4.):(q<.5?3.:q<.88?4.:1.); len=L>2.5?.37:.40; }
  else { float q=(pick-oak)/(1.-oak), z=reg; float cot=max(smoothstep(.4,.7,f.sand),smoothstep(.62,.8,f.wet)); L=q<cot?(c.y<.5?7.:8.):z<.5?(c.y<.5?5.:6.):(c.y<.6?9.:10.); len=L<6.5?.26:.32; }
  float worn=smoothstep(.15,.5,f.wear); if(e.y<.26+.35*worn){ L=e.y<.045?(e.y<.02?14.:15.):L<4.5?11.:L<8.5?12.:13.; len=L>13.5?.17:.24; }
  float sz=len*(.55+.70*c.x*c.x+.25*a.y)*big;
  // curl: across the midrib and along it, some cupped, some arched
  vec2 q=position.xy; float cA=(e.x-.30)*2.6, cB=(c.y-.42)*2.2, flatk=L>13.5?.25:1.; cA*=flatk; cB*=flatk; if(abs(cA)<.05) cA=.05; if(abs(cB)<.05) cB=.05;
  float ax=q.x*2.*cA, ay=(q.y-.5)*2.*cB; vec3 s=vec3(sin(ax)/(2.*cA),sin(ay)/(2.*cB),(1.-cos(ax))/(2.*cA)+(1.-cos(ay))/(2.*cB)); { float ka=smoothstep(uFade.x*.75,uFade.x*.97,d), kb=smoothstep(uLitter.z*.6,uLitter.z*.86,d); s=mix(s,vec3(s.x,(q.y-.5)*sin(cB)/cB,(1.-cos(ax))/(2.*cA)+(1.-cos(cB))/(2.*cB)),kb); s=mix(s,vec3(q.x*2.*sin(cA)/(2.*cA),s.y,(1.-cos(cA))/(2.*cA)+(1.-cos(cB))/(2.*cB)),ka); } // straighten the curl just before a simpler leaf takes over
  s.z+=q.x*(q.y-.5)*(a.x-.5)*.9*flatk;
  float low=min(0.,(1.-cos(cA))/(2.*cA))+min(0.,(1.-cos(cB))/(2.*cB)); vec3 ln=normalize(vec3(-sin(ax),-sin(ay),1.));
  float yaw=a.y*6.283+c.x*9.; vec2 cy=vec2(cos(yaw),sin(yaw)); float heap=clamp(dens,0.,1.), top=1.-rank/max(dens,.01); // top leaf of the pile or buried one
  vec2 tl=(vec2(b.y,fract(b.x*37.))-.5)*mix(.35,1.15,heap)*(.3+top); vec3 gr=ground(p); 
#ifdef DRIFT
  top=c.y; heap=1.; if(pile){ top=sqrt(aSub.x/COUNT); tl=tl*.7-ps; } else tl=-rd*(.35+.9*c.x)*step(.3,e.x);
#endif
  float loose=step(.70,fract(c.x*13.7))*step(d,60.); if(loose>.5){ vec2 w=windAt(p); float g=length(w); w/=max(g,.001); g=smoothstep(.05,.42,g)*(1.-smoothstep(14.,50.,d)); float ph=c.y*6.283; tl+=w*(.25+.5*sin(uTime*(7.+c.y*9.)+ph)*sin(uTime*(2.1+c.x)+ph*2.))*g; }
  vec3 n=normalize(vec3(-gr.y+tl.x,-gr.z+tl.y,1.)), t1=normalize(vec3(cy,0.)-n*dot(vec3(cy,0.),n)), t2=cross(n,t1);
  float lift=.008+(-low+length(tl)*.30)*sz+top*heap*heap*uLitter.y;
#ifdef DRIFT
  if(pile) lift=.008+(-low+length(tl)*.2)*sz*mix(1.,.5,md/iB.y)+md*top; // heaped: the last leaves of the list lie on top
#endif
  vec3 o=vec3(p-eye(),gr.x-uCam.y+lift);
#ifdef DRIFT
  if(!pile) o.z+=max(0.,1.15-rr/iA.z)*iA.z*.35*c.y;
#endif
#ifdef SHADOW
  vec2 sd=-vec2(uSunDir.x,-uSunDir.z)/max(uSunDir.y,.22); vec2 g2=(t1.xy*s.x+t2.xy*s.y)*sz*1.12+sd*min(lift+.25*sz*abs(s.z),.16); vec3 r=vec3(p-eye()+g2,gr.x+dot(gr.yz,g2)-uCam.y+.006+d*.0004); vS=vec4(sv*dapple(p,gr.x,f.canopy)*(1.-smoothstep(uFade.w*.6,uFade.w,d)),0.,0.,0.); vN=vec3(0,1,0); vTint=vec3(1); put(r,vW); vUv=vec3(q.x+.5,q.y,L);
#else
  vec3 r=o+(t1*s.x+t2*s.y+n*s.z)*sz; vN=T3(t1*ln.x+t2*ln.y+n*ln.z); put(r,vW); vUv=vec3(q.x+.5,q.y,L);
  // colour: this year's July ground is last autumn's leaves, bleached to grey-tan, with the odd fresh yellow or green one; October lays down new colour
  float br=.62+1.0*pow(fract(b.y*29.3),1.5), old=smoothstep(.25,.95,fract(c.y*17.1)); vec3 tint=mix(vec3(1.22,1.10,.92),vec3(1.20,1.12,.92),old)*br; float hue=.62-.45*old, tr=.4; float dry=step(.60,fract(a.x*53.7)); tint=mix(tint,vec3(1.75,1.60,1.27)*(.85+.4*b.x),dry); hue*=1.-.6*dry; // four in ten lie dry and sun-bleached
  float fr=fract(e.x*41.7), oct=smoothstep(.62,.95,uSeason); if(L<10.5){ if(fr<.055*(1.-oct)*smoothstep(.15,.4,uSeason)){ tint=fr<.018?vec3(.34,.50,.10):vec3(1.25,.92,.16); tint*=.75+.5*b.x; hue=0.; tr=.8; }
    else if(fr<.62*oct){ tint=L<4.5?(L<2.5?vec3(1.02,.62,.34):vec3(1.0,.42,.22)):L<8.5?vec3(1.55,1.10,.22):mix(vec3(1.6,.72,.14),vec3(1.5,.26,.10),fract(fr*9.)); tint*=.7+.6*b.x; hue=.12; tr=.8; } }
  tint*=mix(vec3(1),vec3(.62,.60,.60),smoothstep(.55,.9,f.wet)); vTint=tint*mix(1.,.93,worn)*mix(vec3(1),vec3(1.08,1.,.86),f.canopy);
  vS=vec4(sv*dapple(p,gr.x,f.canopy),mix(.42,1.,smoothstep(-.1,.75,top*.8+.35*(1.-heap)+s.z*.5))*(1.-.2*f.canopy),hue,tr);
#ifdef DRIFT
  if(pile) vS.y=mix(.26,1.,smoothstep(.1,.95,top)); // deep leaves are dark
#endif
#endif
}`;
const LEAF_F = ENV_GLSL + /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uLeaf; varying vec3 vUv, vN, vW, vTint; varying vec4 vS;
void main(){ if(uSnow>0.&&fract(floor(vUv.z+.5)*.37+dot(vTint,vec3(17.3,5.1,2.7)))<uSnow*.85) discard; // most leaves lie under it
  vec4 t=texture(uLeaf,vec3(vUv.xy,floor(vUv.z+.5)));
#ifdef SHADOW
  float a=smoothstep(.15,.75,textureLod(uLeaf,vec3(vUv.xy,floor(vUv.z+.5)),3.).a); if(a*vS.x<.01) discard; gl_FragColor=vec4(mix(vec3(1),vec3(.50,.52,.57),a*vS.x),1.);
#else
  float a=(t.a-.42)/max(fwidth(t.a),.02)+.5; if(a<.3) discard; vec3 n=normalize(vN), v=normalize(uCam-vW); bool back=dot(n,v)<0.; if(back) n=-n;
  float l=dot(t.rgb,vec3(.35,.5,.15)); vec3 c=mix(vec3(l)*vec3(1.06,1.,.88),t.rgb*vec3(.93,1.02,1.),vS.z)*vTint; if(back) c=mix(c,vec3(dot(c,vec3(.33))),.3)*1.12;
  vec3 col=leafLight(c,c*vec3(1.1,.85,.5)*vS.w,n,vW,vS.y,vS.x*mix(.55,1.,vS.y)); gl_FragColor=vec4(airFog(col,vW),clamp(a,0.,1.));
  ${TAIL}
#endif
}`;
// ---------------------------------------------------------------- stones, clods, acorns
const STONE_FRAG_FN = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uStone;
vec4 tri(vec3 p, vec3 n, float l){ vec3 w=pow(abs(n),vec3(4)); w/=w.x+w.y+w.z; return texture(uStone,vec3(p.zy,l))*w.x+texture(uStone,vec3(p.xz,l))*w.y+texture(uStone,vec3(p.xy,l))*w.z; }
float tri3h(vec3 p, vec3 n, float l){ vec3 w=pow(abs(n),vec3(4)); w/=w.x+w.y+w.z; return texture(uStone,vec3(p.zy,l),1.8).a*w.x+texture(uStone,vec3(p.xz,l),1.8).a*w.y+texture(uStone,vec3(p.xy,l),1.8).a*w.z; }
vec3 bump(vec3 n, vec3 wp, float h, float k){ vec3 dx=dFdx(wp), dy=dFdy(wp), r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-g*k); }
// op, on: object-space position in feet and normal. up: feet above the ground. r: radius. sd: 0..1 seed. env4: wet, canopy, wear, kind(0 stone, 1 clod, 2 acorn)
vec3 stoneColor(vec3 op, vec3 on, vec3 wn, vec3 wp, float up, float r, float sd, vec4 e, vec3 earth, float layer, float sh){
  float sc=r<.12?2.6:r<.35?1.3:.75; vec4 t=tri(op*sc+sd*7.,on,layer); vec3 c=t.rgb; if(layer>1.5&&layer<2.5) c=c*1.7+.02; c=mix(c,vec3(dot(c,vec3(.33))),.15); float s2=fract(sd*57.31), s3=fract(sd*131.7); vec2 q=op.xz*3.1+sd*40.;
  c*=mix(vec3(.62,.55,.45),vec3(1.02,.90,.74),s2); c=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.10,1.,.84),.10+.45*s3); // no two the same
  float nz=vn(q*1.3)*.6+vn(q*4.7)*.4, top=smoothstep(.1,.8,wn.y);
  if(r>.16){ float li=smoothstep(.60,.72,vn(q*2.1+3.)*.6+vn(q*7.)*.4)*(1.-e.z)*step(.25,s3); c=mix(c,s2>.72?vec3(.42,.30,.10):vec3(.36,.38,.31),li*.62);
    float mo=smoothstep(.62,.85,e.y*.55+e.x*.6+nz*.35)*smoothstep(-.2,.6,wn.y+nz-.4)*(1.-.7*e.z); c=mix(c,vec3(.075,.095,.028)*(.6+nz),mo*.75); } // lichen in the open, moss in damp shade
  c*=1.22; float weather=.80+.38*vn(op.xy*2.2/max(r,.1)*.6+sd*9.); c*=weather;
  float dirt=(1.-smoothstep(.10,.52,up/max(r*.75,.02)+(nz-.5)*.55))*.85+(.10+.30*e.z)*nz; c=mix(c,earth*(.8+.5*nz),clamp(dirt,0.,.92)); // soil splashed up the sides, dust on trodden tops
  if(e.w>.5&&e.w<1.5) c=earth*(.75+.6*nz+.35*t.a)*mix(1.,1.28,top);
  if(e.w>1.5){ c=op.x<-.18*r?vec3(.16,.11,.065)*(.6+.8*vn(op.yz*220.)):mix(vec3(.30,.17,.06),vec3(.20,.22,.07),s2)*(.8+.4*s3); }
  float rel=e.w>1.5?0.:tri3h(op*sc+sd*7.,on,layer); vec3 n=bump(wn,wp,rel,.050/sc*smoothstep(26.,9.,length(uCam-wp))); float ao=mix(.46,1.,smoothstep(-.05,.42,up/max(r,.02)))*(.80+.20*wn.y), nl=max(dot(n,uSunDir),0.);
  c=weatherHard(c,n,wp,.12+.5*smoothstep(.35,.0,up/max(r,.02))); float wetK=uWet*(1.-uSnow);
  vec3 v=normalize(uCam-wp), h=normalize(v+uSunDir); float sp=pow(max(dot(n,h),0.),mix(18.,60.,wetK))*(e.w>1.5?.35:.05+.45*wetK); c+=wetK*.05*uSkyCol*pow(1.-max(dot(n,v),0.),4.);
  return c*(uSunCol*nl*sh*mix(.55,1.,ao)+mix(uBounceCol,mix(uSkyCol,dot(uSkyCol,vec3(.33))*vec3(1.12,1.,.86),.35+.55*e.y),n.y*.5+.5)*ao*(1.-.12*e.y))+uSunCol*sp*sh*nl; } // less and warmer sky light under trees
`;
const STONE_V = HEAD + /* glsl */`
attribute float vid; attribute vec4 iA, iB; uniform highp sampler2D uShape; uniform float uMin; // iA: x, y, radius, seed   iB: yaw, sink, shape row, sun
varying vec3 vO, vNo, vN, vW, vE; varying vec4 vS, vEnv; varying float vL;
void main(){ float r=iA.z, sd=iA.w, row=iB.z, d=distance(iA.xy,eye()); r*=smoothstep(uMin,uMin*2.,r/max(d,1.)); if(r<.002) DROP
  vec3 s=texelFetch(uShape,ivec2(int(vid),int(row)),0).xyz, n=texelFetch(uShape,ivec2(int(vid),int(row)+16),0).xyz; vec3 k=vec3(.88+.28*fract(sd*19.),.84+.34*fract(sd*37.),.88+.28*fract(sd*71.)); s*=k; n=normalize(n/k);
  vO=s*r; vNo=n; vec3 gr=ground(iA.xy); float cy=cos(iB.x), sy=sin(iB.x); vec2 t=(vec2(fract(sd*91.),fract(sd*53.))-.5)*.34; vec3 up=normalize(vec3(-gr.yz+t,1.));
  vec3 x=normalize(vec3(cy,sy,0.)-up*dot(up,vec3(cy,sy,0.))), y=cross(up,x); mat3 M=mat3(x,up,-y); vec3 m=M*s*r;
  vec2 q=iA.xy+m.xy; float hh=m.z+iB.y*r; vS.y=hh-dot(gr.yz,m.xy); put(vec3(q-eye(),gr.x-uCam.y+hh),vW); vN=T3(M*n);
  Fld f=fld(iA.xy); vE=soil(f); vS.x=iB.w*dapple(q,gr.x,f.canopy); vS.z=r; vS.w=sd; vEnv=vec4(f.wet,f.canopy,f.wear,row>14.5?2.:row>12.5?1.:0.);
  float u=fract(sd*211.3); vL=row>9.5&&row<12.5?1.:u<.45?0.:u<.63?1.:u<.80?2.:3.; }`;
const STONE_F = ENV_GLSL + STONE_FRAG_FN + /* glsl */`
varying vec3 vO, vNo, vN, vW, vE; varying vec4 vS, vEnv; varying float vL;
void main(){ vec3 c=stoneColor(vO,normalize(vNo),normalize(vN),vW,vS.y,vS.z,vS.w,floor(vEnv*64.+.5)/64.,vE,floor(vL+.5),vS.x); gl_FragColor=vec4(airFog(c,vW),1.); ${TAIL} }`;
// a single placed stone (Mesh with buildStone geometry); uGroundY = map height where it lies, uSeed 0..1, uLayer = index in STONES.rocks
const PLACED_V = HEAD + /* glsl */`uniform float uGroundY,uSeed; varying vec3 vO, vNo, vN, vW, vE; varying vec4 vS, vEnv;
void main(){ vO=position; vNo=normal; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec2 p=vec2(w.x,-w.z); Fld f=fld(p); vE=soil(f); vS=vec4(sunVis(p,w.y)*dapple(p,w.y,f.canopy),w.y-uGroundY,1.,uSeed); vEnv=vec4(f.wet,f.canopy,f.wear,0.); gl_Position=projectionMatrix*viewMatrix*w; }`;
const PLACED_F = ENV_GLSL + STONE_FRAG_FN + /* glsl */`uniform float uLayer,uRadius; varying vec3 vO, vNo, vN, vW, vE; varying vec4 vS, vEnv;
void main(){ gl_FragColor=vec4(airFog(stoneColor(vO,normalize(vNo),normalize(vN),vW,vS.y,uRadius,vS.w,vEnv,vE,uLayer,vS.x),vW),1.); ${TAIL} }`;
// soft dark skirt + sun shadow on the ground round each stone, multiplied into whatever ground is there. position: x,y = direction, z = 0 centre .. 1 rim
const SKIRT_V = HEAD + /* glsl */`uniform float uFar; attribute vec4 iA, iB; varying vec2 vK; varying float vR;
void main(){ float r=iA.z, d=distance(iA.xy,eye()); bool rod=iB.z<-.01; if(!rod) r*=smoothstep(.0010,.0021,r/max(d,1.)); if(r<.002) DROP vec2 sd=-vec2(uSunDir.x,-uSunDir.z)/max(uSunDir.y,.25); float cy=cos(iB.x), sy=sin(iB.x); vec2 q=position.xy; q=mat2(cy,sy,-sy,cy)*(q*(rod?vec2(-iB.z/(r*1.75),1.9):vec2(1.,.82)));
  float hgt=max(.12,.55+iB.y)*r, along=rod?0.:max(0.,dot(normalize(q+1e-5),normalize(sd+1e-5)))*position.z; vec2 o=q*r*1.75*position.z+sd*hgt*along*1.1; vec2 p=iA.xy+o+(rod?sd*r*.8:vec2(0)); Fld f=fld(p); float g=ground(p).x; float sh=iB.w*dapple(p,g,f.canopy);
  vR=position.z; vK=vec2(1.-smoothstep(uFar*.7,uFar,d),sh*along); vec3 w; put(vec3(p-eye(),g-uCam.y+.004+d*.0005),w); }`;
const SKIRT_F = /* glsl */`uniform float uSnow; varying vec2 vK; varying float vR; void main(){ float a=1.-smoothstep(.42,1.,vR); a=a*a*.58+vK.y*.40*(1.-smoothstep(.75,1.,vR)); a=clamp(a,0.,.78)*vK.x*(1.-.75*uSnow); gl_FragColor=vec4(mix(vec3(1),vec3(.10,.11,.14),a),1.); }`;
// ---------------------------------------------------------------- roots, branches, sticks, twigs: swept tubes. position: x = t along 0..1, y = angle, z = shoot number (0 main)
const CURVE = /* glsl */`
attribute vec4 iA, iB; uniform float uFar; // iA: x, y, length, seed   iB: yaw, radius, sun, fork (roots: 0 or where it leaves its parent)
#if defined(ROOT)||defined(MIXED)
vec2 rootLine(vec2 o, float yaw, float len, float sd, float t){ vec2 d=vec2(cos(yaw),sin(yaw)), n=vec2(-d.y,d.x); float a=sd*91.; return o+d*len*t+n*len*(.085*sin(t*5.2+a)+.045*sin(t*11.+a*2.7)+.018*sin(t*23.+a*5.))*smoothstep(0.,.2,t); }
vec4 rootCurve(float t, float k){ float len=iA.z, sd=fract(iA.w), tk=step(1.5,mod(iA.w,4.)), r=iB.y; vec2 p; if(k>0.) p=rootLine(rootLine(iA.xy,iB.x,len,sd,k),iB.x+(fract(sd*17.)>.5?.62:-.62),len*(1.-k)*.8,fract(sd*3.7),t); else p=rootLine(iA.xy,iB.x,len,sd,t);
  float rr=r*(k>0.?.66*(1.-k*.5):1.)*pow(1.-t*.93,.65)*(1.+.16*sin(t*31.+sd*50.)); float lift=mix(-1.05,.42,smoothstep(.18,.70,vn(vec2(t*len*.34+sd*97.,k*9.+3.))))+mix(-1.1,.9,tk)*(1.-smoothstep(0.,mix(.22,.4,tk),k>0.?1.:t))-1.3*smoothstep(.55,1.,t); return vec4(p,ground(p).x+rr*lift,rr); }
#endif
#ifdef ROOT
vec4 curve(float t, float b, vec3 g0){ return rootCurve(t,iB.w); }
#else
vec4 stick(float t, float b, vec3 g0){ float len=iA.z, sd=iA.w, r=iB.y; vec2 d=vec2(cos(iB.x),sin(iB.x)), n=vec2(-d.y,d.x); float a=sd*77.; float tm=t, off=0., z=0., rr=r*(1.-.72*t);
  if(b>.5){ float h=fract(sd*(31.+b*17.)), t0=.22+.2*b+.12*h, sg=mod(b,2.)<.5?1.:-1.; if(fract(sd*7.)>.5) sg=-sg; float l=len*(.20+.26*h)*(1.-t0*.4), an=.55+.45*h; tm=t0+t*l*cos(an)/len; off=sg*t*l*sin(an)*(1.-.18*t); z=t*l*.30*fract(h*9.); rr=r*(1.-.72*t0)*.62*(1.-.75*t); }
  float m=b>.5?.22+.2*b+.12*fract(sd*(31.+b*17.)):tm; float bend=len*(.055*sin(m*3.3+a)+.030*sin(m*7.7+a*3.)+.012*sin(m*17.+a*7.)); vec2 p=iA.xy+d*(tm-.5)*len+n*(off+bend); return vec4(p,mix(g0.x,g0.y,tm)+g0.z+z+rr*.7,rr); }
#ifdef MIXED
vec4 curve(float t, float b, vec3 g0){ if(iA.w<3.5) return stick(t,b,g0); vec4 c=rootCurve(t,b>.5?iB.w:0.); if(b>.5&&iB.w<=0.) c.w=0.; return c; }
#else
vec4 curve(float t, float b, vec3 g0){ return stick(t,b,g0); }
#endif
#endif
vec3 seat(){
#ifdef ROOT
  return vec3(0);
#else
  if(iA.w>3.5) return vec3(0);
  vec2 d=vec2(cos(iB.x),sin(iB.x))*iA.z*.5; float a=ground(iA.xy-d).x, b=ground(iA.xy+d).x, m=ground(iA.xy).x; return vec3(a,b,max(0.,m-(a+b)*.5));
#endif
}
`;
const TUBE_V = HEAD + CURVE + /* glsl */`varying vec3 vN, vW, vC; varying vec4 vS;
void main(){ float d=distance(iA.xy,eye()); float fade=1.-smoothstep(uFar*.6,uFar,d); if(fade<.01) DROP float tt=max(position.x,0.); vec3 g0=seat(); vec4 a=curve(tt,position.z,g0), b=curve(tt+.02,position.z,g0); vec3 T=normalize(b.xyz-a.xyz), S=normalize(cross(T,vec3(0,0,1))), U=cross(S,T);
  float r=max(a.w*fade,.0005*d*fade), kn=1.+.14*sin(position.y*3.+position.x*40.+iA.w*30.); if(position.x<0.) r=0.; vec3 n=S*cos(position.y)+U*sin(position.y); vec3 m=a.xyz+n*r*kn;
#ifndef ROOT
  if(position.x>=0.&&position.x<.001&&position.z<.5&&iA.w<1.5) m-=T*r*1.7*fract(sin(position.y*5.3+iA.w*40.)*7.7)*step(position.y,6.2); // snapped, not sawn
#endif
  put(vec3(m.xy-eye(),m.z-uCam.y),vW); vN=T3(n);
  Fld f=fld(a.xy); float g=ground(m.xy).x; vC=vec3(position.x*iA.z,position.y,iA.w); vS=vec4(iB.z*dapple(a.xy,g,f.canopy),(m.z-g)/max(a.w*1.4,.004),f.wet,f.wear); if(iB.z<0.) vS.x=0.; }`;
const TUBE_F = ENV_GLSL + /* glsl */`varying vec3 vN, vW, vC; varying vec4 vS;
void main(){ float s=vC.z, s2=fract(s*63.7); float g=vn(vec2(vC.x*(3.+4.*s2),vC.y*3.2+s*50.))*.6+vn(vec2(vC.x*17.,vC.y*7.))*.4; g=clamp((g-.5)*1.5+.5,0.,1.)*mix(.75,1.1,vn(vec2(vC.x*1.1,s*30.)));
  vec3 c;
#ifdef ROOT
  bool root=true;
#else
  bool root=s>3.5;
#endif
  if(root){ c=mix(vec3(.13,.098,.070),vec3(.24,.19,.14),g); c=mix(c,vec3(.32,.26,.19),smoothstep(.75,1.4,vS.y)*vS.w*.8); } // tops worn pale by feet and wheels
  else { c=mix(mix(vec3(.12,.085,.055),vec3(.19,.165,.13),s2),mix(vec3(.20,.15,.10),vec3(.31,.27,.21),s2),g); if(s2>.80) { c=mix(c,vec3(.33,.275,.205)*(.55+.75*vn(vec2(vC.x*2.2,vC.y*6.+s*9.))),smoothstep(.35,.6,vn(vec2(vC.x*1.6+vC.y*.25,s*90.)))); } // some barkless, grey and checked
  c=mix(c,vec3(.30,.32,.25),.4*smoothstep(.62,.75,vn(vec2(vC.x*5.,vC.y*2.+s*20.)))); }
  c*=mix(1.,.6,smoothstep(.5,.9,vS.z)); vec3 n=normalize(vN); c=weatherHard(c,n,vW,.25); float ao=mix(.28,1.,smoothstep(-.1,1.1,vS.y)); gl_FragColor=vec4(airFog(c*(uSunCol*max(dot(n,uSunDir),0.)*vS.x*mix(.5,1.,ao)+mix(uBounceCol,mix(uSkyCol,dot(uSkyCol,vec3(.33))*vec3(1.12,1.,.86),.65),n.y*.5+.5)*ao),vW),1.); ${TAIL} }`;
// dark strip under a tube. position: x = t, y = -1..1 across, z = shoot
const STRIP_V = HEAD + CURVE + /* glsl */`varying vec2 vK;
void main(){ float d=distance(iA.xy,eye()); float fade=1.-smoothstep(uFar*.4,uFar*.8,d); if(fade<.01) DROP vec3 g0=seat(); vec4 a=curve(position.x,position.z,g0), b=curve(position.x+.02,position.z,g0); vec2 T=normalize(b.xy-a.xy), S=vec2(T.y,-T.x); float g=ground(a.xy).x, up=a.z-g; vec2 sd=-vec2(uSunDir.x,-uSunDir.z)/max(uSunDir.y,.25); vec2 p=a.xy+S*position.y*a.w*2.6+sd*clamp(up,0.,.5)*.8;
  Fld f=fld(p); float gh=ground(p).x; vK=vec2(position.y,fade*smoothstep(-a.w,.0,up)*(1.-smoothstep(.15,.6,up-a.w))*mix(.55,1.,iB.z*dapple(p,gh,f.canopy))); vec3 w; put(vec3(p-eye(),gh-uCam.y+.004+d*.0005),w); }`;
const STRIP_F = /* glsl */`varying vec2 vK; void main(){ float a=1.-abs(vK.x); a=smoothstep(0.,.85,a)*vK.y*.66; gl_FragColor=vec4(mix(vec3(1),vec3(.10,.11,.14),a),1.); }`;
// ---------------------------------------------------------------- matted dead grass and loose straws. position: x = -1..1 across, y = 0..1 along, z = straw number
const STRAW_V = HEAD + /* glsl */`attribute vec4 iA, iB; uniform float uFar; varying vec3 vC, vN, vW; varying vec2 vS; // iA: x, y, spread, seed  iB: yaw, share of straws, length, sun
void main(){ float d=distance(iA.xy,eye()), fade=1.-smoothstep(uFar*.55,uFar,d); vec2 id=vec2(position.z*3.+1.,floor(iA.w*4000.)); vec2 a=h22(id), b=h22(id+7.7), c=h22(id+vec2(31.,5.)); if(a.x>iB.y*fade) DROP
  float loose=step(.72,c.x), ya=iB.x+(b.x-.5)*mix(1.5,6.28,loose), L=iB.z*(.35+.8*b.y*b.y)*(1.-.35*loose), rd=iA.z*sqrt(c.y)*(1.+loose*1.5), an=a.y*6.283; vec2 dr=vec2(cos(ya),sin(ya)), n=vec2(-dr.y,dr.x), o=iA.xy+vec2(cos(an),sin(an))*rd;
  float t=position.y, bow=(b.x-.5)*.5; vec2 p=o+dr*(t-.4)*L+n*bow*L*t*t; float w=max(.0045+.0085*c.x*c.x,.0007*d); vec2 q=p+n*position.x*w*(1.-t*.75); vec3 g=ground(o); float z=g.x+dot(g.yz,q-o)+.010+(1.-loose)*L*(.05+.24*a.x/max(iB.y,.01))*sin(t*2.6)*b.y+.02*c.x; Fld f=fld(o);
  put(vec3(q-eye(),z-uCam.y),vW); vN=normalize(vec3(n.x*position.x*.6-g.y,1.,-(n.y*position.x*.6-g.z))); vC=mix(vec3(.23,.165,.085),vec3(.40,.33,.21),b.y)*(.6+.6*c.y)*mix(1.,.6,smoothstep(.55,.9,f.wet)); vS=vec2(iB.w*dapple(o,g.x,f.canopy),mix(.45,1.,t*.5+.5*a.y)); }`;
const STRAW_F = ENV_GLSL + /* glsl */`varying vec3 vC, vN, vW; varying vec2 vS; void main(){ vec3 n=normalize(vN), c=weatherHard(vC,n,vW,.6); gl_FragColor=vec4(airFog(c*(uSunCol*max(dot(n,uSunDir),0.)*vS.x*vS.y+uSkyCol*vS.y*.9),vW),1.); ${TAIL} }`;
// ---------------------------------------------------------------- bones and shed antlers: ready-made meshes seated on the ground
const BONE_V = HEAD + /* glsl */`attribute vec4 iA, iB; varying vec3 vN, vW, vO; varying vec2 vS;
void main(){ float cy=cos(iB.x), sy=sin(iB.x); vec3 gr=ground(iA.xy), up=normalize(vec3(-gr.yz,1.)), x=normalize(vec3(cy,sy,0.)-up*dot(up,vec3(cy,sy,0.))), y=cross(up,x); mat3 M=mat3(x,up,-y); vec3 m=M*position*iA.z; vO=position; put(vec3(iA.xy+m.xy-eye(),gr.x-uCam.y+m.z-.02),vW); vN=T3(M*normal); Fld f=fld(iA.xy); vS=vec2(iB.w*dapple(iA.xy,gr.x,f.canopy),position.y*iA.z); }`;
const BONE_F = ENV_GLSL + /* glsl */`varying vec3 vN, vW, vO; varying vec2 vS; void main(){ vec3 n=normalize(vN); float g=vn(vO.xz*26.)*.6+vn(vO.xz*90.)*.4; vec3 c=mix(vec3(.20,.155,.10),vec3(.40,.35,.26),g); c=mix(vec3(.10,.08,.055),c,smoothstep(-.02,.10,vS.y+g*.05)); c=mix(c,vec3(.12,.14,.07),.35*smoothstep(.55,.8,vn(vO.zx*8.))); c=weatherHard(c,n,vW,.2); float ao=mix(.35,1.,smoothstep(0.,.12,vS.y)); gl_FragColor=vec4(airFog(c*(uSunCol*max(dot(n,uSunDir),0.)*vS.x+mix(uBounceCol,uSkyCol,n.y*.5+.5)*ao),vW),1.); ${TAIL} }`;

/* ============ Sticks, leaves and stones ===================================================================================== */
// Everything lying on the ground: leaves, twigs, sticks, roots, stones, clods, acorns, dead grass, now and then a bone.
// Leaves are placed on the GPU (dense). Everything sparser is a pure function of its world cell, worked out on the CPU from the Field and kept in wrap-around caches,
// so only things that exist and are in view are ever drawn. Nothing is stored as a map-wide list; the same spot always gives the same debris.
const LEVELS = [ // 0 fast, 1 good, 2 best. Distances in feet. leafNear: fully curled leaves, leafMid: folded, leafFar / leafEnd: flat; beyond that the ground's own litter photo carries on
  { leafNear: 7.5, leafMid: 8, leafFar: 23, leafEnd: 24, leafShadow: 0, pileFar: 28, pileLeaves: 44, range: .42, twigs: .72, minAngle: .0070, skirtFar: 22, max: { near: 60, mid: 0, far: 60, end: 0, piles: 70, stones: [0, 0, 340, 0], small: 0, twig: 130, straw: 0, skirt: 170 } },
  { leafNear: 6, leafMid: 13, leafFar: 42, leafEnd: 43, leafShadow: 10, pileFar: 38, pileLeaves: 52, range: .7, twigs: .72, minAngle: .0046, skirtFar: 40, max: { near: 50, mid: 170, far: 100, end: 0, piles: 150, stones: [0, 90, 700, 0], small: 900, twig: 300, straw: 260, skirt: 340 } },
  { leafNear: 9, leafMid: 22, leafFar: 66, leafEnd: 125, leafShadow: 16, pileFar: 50, pileLeaves: 60, range: 1, twigs: 1, minAngle: .0010, skirtFar: 80, max: { near: 160, mid: 520, far: 420, end: 1400, piles: 260, stones: [24, 260, 1600, 3600], small: 3600, twig: 1500, straw: 900, skirt: 700 } }];
const Q = { // the values of the chosen level are copied in here by create()
  level: 2,
  litter: 1,          // leaf amount
  leafSub: .2,        // feet between leaf places (25 per square foot at 1.0)
  pile: .13,          // feet, height of the thickest leaf cover in the woods
  drifts: 1,          // amount of leaf drifts along track edges
  stones: 1, wood: 1, straw: 1, ...LEVELS[2], // range scales the draw distance of everything that is not a leaf; twigs = the same for twigs alone; minAngle = radius / distance where a stone has shrunk away
};
const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mx = h => { h = Math.imul(h ^ h >>> 16, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return h ^ h >>> 16; }, hh = (i, j, s) => (mx(mx(mx(i + 0x9e3779b9 | 0) + j | 0) + Math.imul(s, 0x5bd1e995) | 0) >>> 0) / 4294967296;
const vn = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = hh(i, j, s), b = hh(i + 1, j, s), c = hh(i, j + 1, s), d = hh(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };

async function create({ env, field, scene, land, quality = 2, memory }) {
  const ql = Math.max(0, Math.min(2, quality | 0)), full = ql === 2; Object.assign(Q, LEVELS[ql], { level: ql });
  const half = memory === 'low' ? .5 : 1; // phones: pictures at half size
  const base = textureFile('debris/'), dis = [], U0 = { ...env, ...field.uniforms };
  // ---- textures: atlas pictures cut into array layers, so mip levels never bleed into the neighbour
  const pic = async (n, size) => { const im = await createImageBitmap(await (await fetch(base + n)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const c = document.createElement('canvas'); c.width = im.width * half; c.height = im.height * half; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height); const k = c.width / size, out = []; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) out.push(g.getImageData(i * size, j * size, size, size).data); return out; };
  const arr = (L, size) => { const D = new Uint8Array(size * size * 4 * L.length); L.forEach((d, k) => { for (let y = 0; y < size; y++) D.set(d.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), (k * size + y) * size * 4); }); const t = new THREE.DataArrayTexture(D, size, size, L.length); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; dis.push(t); return t; };
  const [lf, st, sh] = await Promise.all([pic('leaves.webp', 256 * half), pic('stones.webp', 512 * half), pic('stonesh.webp', 512 * half)]); st.forEach((d, k) => { for (let i = 0; i < d.length; i += 4) d[i + 3] = sh[k][i]; });
  const leafT = arr(lf, 256 * half), stoneT = arr(st, 512 * half); leafT.wrapS = leafT.wrapT = THREE.ClampToEdgeWrapping;
  // ---- field on the CPU (nearest and bilinear reads of the same numbers the shaders see)
  const F0 = field.lv[0], F1 = field.lv[1], W = i => i & 255, idx = (l, x, y) => W(Math.floor(y / l.cell)) * 256 + W(Math.floor(x / l.cell));
  const hAt = (x, y) => { const l = Math.abs(x - F0.cx * 2) < 230 && Math.abs(y - F0.cy * 2) < 230 ? F0 : F1, d = l.a.image.data, u = x / l.cell - .5, v = y / l.cell - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = (p, r) => d[(W(r) * 256 + W(p)) * 4]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  const G = { wet: 0, sand: 0, wd: 0, wear: 0, canopy: 0, pasture: 0, till: 0, stony: 0, steep: 0 };
  const look = (x, y) => { const d = F0.a.image.data, k = idx(F0, x, y) * 4, b = k + 262144, c = b + 262144; G.wet = d[k + 1]; G.sand = d[k + 2]; G.wd = d[b]; G.wear = d[b + 3]; G.canopy = d[c]; G.pasture = d[c + 1];
    const e = F1.a.image.data, i = Math.floor(x / 16), j = Math.floor(y / 16), h = (p, r) => e[(W(j + r) * 256 + W(i + p)) * 4]; const br = Math.hypot(h(2, 0) - h(-2, 0), h(0, 2) - h(0, -2)) / 64, lo = Math.hypot(d[idx(F0, x + 4, y) * 4] - d[idx(F0, x - 4, y) * 4], d[idx(F0, x, y + 4) * 4] - d[idx(F0, x, y - 4) * 4]) / 8;
    G.steep = ss(.16, .42, lo); G.till = Math.max(ss(.015, .045, br), .6 * G.steep) * (1 - ss(.15, .45, G.sand)) * (1 - ss(.78, .92, G.wet)); G.stony = G.wear > .05 ? Math.max(G.till, ss(.05, .25, G.wear) * ss(.005, .028, br) * (1 - ss(.15, .45, G.sand)) * (1 - ss(.7, .88, G.wet))) : G.till; G.stony *= ss(18, 45, G.wd) * (1 - ss(.72, .92, G.pasture)); /* the river lays its own stones along the bank (water.js ("River stones")) */ return G; }; // stony: traffic has worn the fines away and the stones stand out, but still only on rolling ground. till: stony glacial ground = the rolling moraine and cut banks; the flat lake plain is stone-free clay
  const sunAt = (x, y) => { const s = env.uSunDir.value, z = hAt(x, y); let v = 1, t = 30; for (let i = 0; i < 6; i++) { v = Math.min(v, ss(-t * .03 - 1, t * .03, z + s.y * t + 1.5 - hAt(x + s.x * t, y - s.z * t))); t *= 1.9; } return v; };
  // ---- instanced meshes
  const all = [];
  const mesh = (geo, per, cap, vs, fs, o = {}, own = {}) => { if (!cap) return { n: 0, cap: 0 }; // not used at this level
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(geo.index); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const at = Object.entries(per).map(([k, n]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); a._r = { start: 0, count: 0 }; g.setAttribute(k, a); return a; }); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U0, ...own }, vertexShader: vs, fragmentShader: fs, ...o })); m.frustumCulled = false; m.renderOrder = o.transparent ? 4 : 1; m.visible = false; scene.add(m); dis.push(g, m.material); const r = { m, g, at, cap, n: 0, tris: geo.index.count / 3 }; all.push(r); return r; };
  const flush = r => { r.g.instanceCount = r.n; r.m.visible = r.n > 0; if (r.n) for (const a of r.at) { a._r.count = r.n * a.itemSize; a.updateRanges.length = 0; a.updateRanges.push(a._r); a.needsUpdate = true; } };
  const share = (r, src) => { src.at.forEach((a, i) => r.g.setAttribute(['iA', 'iB'][i], a)); r.at.length = 0; r.src = src; };
  const geom = (at, ix) => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, new THREE.Float32BufferAttribute(at[k][0], at[k][1])); g.setIndex(ix); return g; };
  const MUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
  // ---- leaves
  const leafGeo = (nx, ny, list) => { const p = [], s = [], ix = []; for (const [a, b] of list) { const o = p.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { p.push(i / nx - .5, j / ny, 0); s.push(a, b); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = o + j * (nx + 1) + i; ix.push(q, q + 1, q + nx + 2, q, q + nx + 2, q + nx + 1); } } return geom({ position: [p, 3], aSub: [s, 2] }, ix); };
  const grid = (n, st) => { const o = []; for (let j = 0; j < n; j += st) for (let i = 0; i < n; i += st) o.push([i, j]); return o; };
  const lu = { uLeaf: { value: leafT }, uSub: { value: Q.leafSub }, uFade: { value: new THREE.Vector4(Q.leafMid, Q.leafFar, Q.leafEnd, Q.leafShadow) }, uLitter: { value: new THREE.Vector3(Q.litter, Q.pile, Q.leafNear) } }, LO = { side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }; // canvas alpha stays 1 at soft leaf edges
  const lm = (nx, ny, n, st, cap, o = LO, def) => mesh(leafGeo(nx, ny, grid(n, st)), { iP: 3 }, cap, LEAF_V, LEAF_F, def ? { ...o, defines: def } : o, lu);
  const L0 = lm(2, ql ? 3 : 2, 8, 1, Q.max.near), L1 = lm(2, 1, 8, 1, Q.max.mid), L2 = lm(1, 1, 32, 2, Q.max.far), L3 = lm(1, 1, 32, 4, Q.max.end), LS = lm(1, 1, 8, 1, ql ? Q.max.near + 200 : 0, MUL, { SHADOW: 1 });
  const DR = mesh(leafGeo(2, 1, Array.from({ length: Q.pileLeaves }, (_, i) => [i, 0])), { iA: 4, iB: 4 }, Q.max.piles, LEAF_V, LEAF_F, { ...LO, defines: { DRIFT: 1, COUNT: Q.pileLeaves + '.' } }, { ...lu, uPile: { value: Q.pileFar } }); // leaves heaped in drifts and against stones
  const LN = mesh(leafGeo(2, 3, [[0, 0]]), { iP: 3 }, full ? 260 : 0, LEAF_V, LEAF_F, { ...LO, defines: { LONE: 1 } }, lu); // single leaves blown out into the open
  // ---- stones
  const stoneM = [3, 2, 1, 0].map((d, i) => { const t = shapeTable(d); dis.push(t.tex); return mesh(geom({ position: [t.dirs.flat(), 3], vid: [t.dirs.map((_, k) => k), 1] }, t.ix), { iA: 4, iB: 4 }, Q.max.stones[i], STONE_V, STONE_F, {}, { uMin: { value: Q.minAngle }, uShape: { value: t.tex }, uStone: { value: stoneT } }); });
  const disc = () => { const p = [0, 0, 0], ix = [], n = full ? 12 : 8, R = [.6, 1]; R.forEach(r => { for (let i = 0; i < n; i++) p.push(Math.cos(i / n * 6.2832), Math.sin(i / n * 6.2832), r); }); for (let i = 0; i < n; i++) { const j = (i + 1) % n; ix.push(0, 1 + i, 1 + j); for (let k = 0; k < R.length - 1; k++) { const a = 1 + k * n + i, b = 1 + k * n + j; ix.push(a, a + n, b + n, a, b + n, b); } } return geom({ position: [p, 3] }, ix); };
  const SK = mesh(disc(), { iA: 4, iB: 4 }, Q.max.skirt, SKIRT_V, SKIRT_F, { ...MUL, side: THREE.DoubleSide }, { uFar: { value: Q.skirtFar } });
  // ---- wood
  const tube = (parts) => { const p = [], ix = []; for (const [b, seg, sd] of parts) { const o = p.length / 3; const cap = b ? 0 : 1; for (let i = -cap; i <= seg; i++) for (let k = 0; k <= sd; k++) p.push(i / seg, k / sd * 6.2832, b); for (let i = 0; i < seg + cap; i++) for (let k = 0; k < sd; k++) { const a = o + i * (sd + 1) + k; ix.push(a, a + 1, a + sd + 2, a, a + sd + 2, a + sd + 1); } } return geom({ position: [p, 3] }, ix); };
  const strip = parts => { const p = [], ix = []; for (const [b, seg] of parts) { const o = p.length / 3; for (let i = 0; i <= seg; i++) p.push(i / seg, -1, b, i / seg, 0, b, i / seg, 1, b); for (let i = 0; i < seg; i++) for (let k = 0; k < 2; k++) { const a = o + i * 3 + k; ix.push(a, a + 1, a + 4, a, a + 4, a + 3); } } return geom({ position: [p, 3] }, ix); };
  const R = Q.range, far = v => ({ uFar: { value: v * R } }), wood = (g, cap, f, def) => mesh(g, { iA: 4, iB: 4 }, cap, TUBE_V, TUBE_F, { side: THREE.DoubleSide, defines: def || {} }, far(f)), dark = (g, src, f, def) => { const r = mesh(g, {}, 1, STRIP_V, STRIP_F, { ...MUL, side: THREE.DoubleSide, defines: def || {} }, far(f)); share(r, src); return r; };
  const WD = full ? null : wood(tube([[0, ql ? 12 : 9, 4], [1, 3, 3]]), Q.max.twig, 85, { MIXED: 1 }); // lower levels: twigs, sticks and roots in one draw
  const TW = WD || wood(tube([[0, 3, 3], [1, 1, 3]]), Q.max.twig, 36), BR = WD || wood(tube([[0, 9, 5], [1, 3, 4], [2, 3, 4], [3, 3, 3]]), 160, 130), RT = WD || wood(tube([[0, 26, 6]]), 160, 85, { ROOT: 1 });
  if (full) { dark(strip([[0, 9], [1, 3]]), BR, 50); dark(strip([[0, 20]]), RT, 60, { ROOT: 1 }); dark(strip([[0, 3]]), TW, 22); }
  const sg = []; { const p = [], ix = []; for (let i = 0; i < 15; i++) { const o = p.length / 3; p.push(-1, 0, i, 1, 0, i, -1, .5, i, 1, .5, i, 0, 1, i); ix.push(o, o + 1, o + 3, o, o + 3, o + 2, o + 2, o + 3, o + 4); } sg.push(geom({ position: [p, 3] }, ix)); }
  const STR = mesh(sg[0], { iA: 4, iB: 4 }, Q.max.straw, STRAW_V, STRAW_F, { side: THREE.DoubleSide }, far(55));
  // ---- bones: shed antler and a long bone, modelled from tubes
  const sweep = (lines, sd = 6) => { const p = [], n = [], ix = []; for (const l of lines) { const o = p.length / 3, c = new THREE.CatmullRomCurve3(l.map(a => new THREE.Vector3(a[0], a[1], a[2]))), seg = (l.length - 1) * 3; for (let i = 0; i <= seg; i++) { const t = i / seg, q = c.getPoint(t), T = c.getTangent(t), B = new THREE.Vector3(0, 1, .01).cross(T).normalize(), N = T.clone().cross(B), f = t * (l.length - 1), a = Math.min(l.length - 2, Math.floor(f)), r = l[a][3] + (l[a + 1][3] - l[a][3]) * (f - a); for (let k = 0; k <= sd; k++) { const w = k / sd * 6.2832, d = B.clone().multiplyScalar(Math.cos(w)).addScaledVector(N, Math.sin(w)); p.push(q.x + d.x * r, q.y + d.y * r, q.z + d.z * r); n.push(d.x, d.y, d.z); } } for (let i = 0; i < seg; i++) for (let k = 0; k < sd; k++) { const a = o + i * (sd + 1) + k; ix.push(a, a + 1, a + sd + 2, a, a + sd + 2, a + sd + 1); } } return geom({ position: [p, 3], normal: [n, 3] }, ix); };
  const antler = sweep([[[-.62, .05, 0, .055], [-.52, .07, .02, .042], [-.2, .12, .12, .04], [.15, .15, .16, .034], [.45, .13, .08, .025], [.68, .10, -.08, .006]], [[-.4, .09, .05, .03], [-.42, .24, .0, .02], [-.36, .34, -.04, .004]], [[-.1, .13, .13, .03], [-.08, .30, .02, .022], [.02, .44, -.10, .004]], [[.2, .15, .15, .027], [.24, .28, .04, .018], [.32, .37, -.06, .004]], [[.45, .13, .08, .02], [.5, .22, .02, .012], [.56, .28, -.04, .003]]]);
  const bone = sweep([[[-.5, .04, .02, .02], [-.47, .045, .02, .075], [-.38, .04, .01, .055], [-.2, .04, 0, .035], [.2, .045, 0, .033], [.38, .045, -.01, .05], [.46, .05, -.02, .078], [.5, .05, -.02, .02]], [[-.5, .04, -.05, .01], [-.46, .045, -.05, .05], [-.36, .04, -.02, .03]], [[.36, .045, .02, .03], [.46, .05, .05, .05], [.5, .05, .05, .01]]], 8);
  const BO = [antler, bone].map(g => mesh(g, { iA: 4, iB: 4 }, full ? 6 : 0, BONE_V, BONE_F, { side: THREE.DoubleSide }));
  // ---- wrap-around caches of cells -> items. gen writes [x, y, size, seed, a, b, c, d] and returns false for an empty cell
  const scat = (P, range, gen) => { const n = Math.ceil(range * R / P) + 1, N = 1 << Math.ceil(Math.log2(2 * n + 2)), off = []; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= n * n) off.push([i, j]); off.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);
    return { P, N, gen, off: new Int16Array(off.flat()), ki: new Int32Array(N * N).fill(2147483647), kj: new Int32Array(N * N), on: new Uint8Array(N * N), d: new Float64Array(N * N * 8) }; };
  const o8 = new Float64Array(8); 
  const cell = (s, i, j) => { const k = ((j & (s.N - 1)) * s.N + (i & (s.N - 1))); if (s.ki[k] !== i || s.kj[k] !== j) { s.ki[k] = i; s.kj[k] = j; s.on[k] = s.gen(i, j) ? 1 : 0; if (s.on[k]) s.d.set(o8, k * 8); } return s.on[k] ? k * 8 : -1; };
  const edge = w => ss(.10, .38, w) * (1 - ss(.68, .94, w));
  const set = (x, y, r, sd, a, b, c, d) => { o8[0] = x; o8[1] = y; o8[2] = r; o8[3] = sd; o8[4] = a; o8[5] = b; o8[6] = c; o8[7] = d; return true; };
  const clump = (x, y) => .26 + 3.0 * ss(.42, .74, vn(x / 13, y / 13, 5) * .65 + vn(x / 4.1, y / 4.1, 6) * .35) + 2.2 * ss(.52, .8, vn(x / 37, y / 37, 7)) * vn(x / 6, y / 6, 8);
  // stones and sticks gather: centres hashed on a coarse grid, 0 between them, 1 in the heart of a heap
  const heap = (x, y, P, s, share, r0, r1) => { const ci = Math.floor(x / P), cj = Math.floor(y / P); let m = 0; for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) { if (hh(i, j, s) > share) continue; const d = Math.hypot(x - (i + hh(i, j, s + 1)) * P, y - (j + hh(i, j, s + 2)) * P) / (r0 + (r1 - r0) * hh(i, j, s + 3)); m = Math.max(m, ss(1.15, .25, d + (vn(x * 1.1, y * 1.1, s + 4) - .5) * .7)); } return m; };
  const RD = {}, road = (x, y) => { const D = land.roads; return !!D && D.any(x, y) && D.at(x, y, RD, 0, true).edge > .75; }; // wheels do not feel our stones: none bigger than a fist on a road
  const rocks = (x, y) => heap(x, y, 9, 201, land.trail && !land.roads?.any(x, y) ? .16 : .85, 2.4, 6.4), // wheels turn stones out beside a road; feet and hooves seldom do
     wearAt = (x, y) => F0.a.image.data[idx(F0, x, y) * 4 + 262147];
  const along = (x, y) => { let b = -1, w = 0; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 12, c = Math.cos(a), s = Math.sin(a); let m = 0; for (const r of [-11, -7, -4, 4, 7, 11]) m += wearAt(x + c * r, y + s * r); if (m > b) { b = m; w = a; } } return w; }; // which way the track runs here
  const FS = STONES.fieldstone, CO = STONES.cobble, PE = STONES.pebble, pos = (i, j, P, s, k = .95) => [(i + .5 + (hh(i, j, s) - .5) * k) * P, (j + .5 + (hh(i, j, s + 1) - .5) * k) * P];
  const stoneRow = (h, r) => h < .80 ? Math.floor(h / .80 * 10) : r < 1.2 ? 10 + Math.floor((h - .80) / .2001 * 3) : 4;
  const sA = scat(FS.cell, FS.range, (i, j) => { const [x, y] = pos(i, j, FS.cell, 11), g = look(x, y); if (road(x, y)) return false; if (g.wd < .5) return false; const tk = ss(.06, .25, g.wear), p = g.stony * ((.050 + .45 * edge(g.wear) + .10 * g.steep) * clump(x, y) + tk * (1 - .8 * ss(.5, .8, g.wear)) * rocks(x, y) * .75) * (1 - .3 * g.pasture); if (hh(i, j, 13) > p * Q.stones) return false;
    let r = FS.r[0] + (FS.r[1] - FS.r[0]) * hh(i, j, 14) ** 2.2; if (hh(i, j, 15) < FS.boulderShare && g.wear < .3) r = FS.boulder[0] + (FS.boulder[1] - FS.boulder[0]) * hh(i, j, 16) ** 1.6; const rut = ss(.55, .85, g.wear); return set(x, y, r * (1 - .3 * rut), hh(i, j, 17), hh(i, j, 18) * 6.283, .10 - .30 * hh(i, j, 19) - .10 * rut, stoneRow(hh(i, j, 20), r), 0); });
  const sB = scat(CO.cell, CO.range, (i, j) => { const [x, y] = pos(i, j, CO.cell, 31), g = look(x, y); if (road(x, y)) return false; if (g.wd < .3) return false; const tk = ss(.06, .25, g.wear), k = tk ? rocks(x, y) : 0, p = g.stony * ((.035 + .50 * edge(g.wear) + .10 * ss(.6, .9, g.wear) + .22 * g.steep) * clump(x, y) + tk * k * 1.1); if (hh(i, j, 33) > p * Q.stones) return false;
    const r = CO.r[0] + (CO.r[1] - CO.r[0]) * hh(i, j, 34) ** 1.35, rut = ss(.6, .9, g.wear); return set(x, y, r, hh(i, j, 35), hh(i, j, 36) * 6.283, .16 - .34 * hh(i, j, 37) - .16 * rut, stoneRow(hh(i, j, 38), r), 0); });
  const sK = scat(1.05, 70, (i, j) => { const [x, y] = pos(i, j, 1.05, 211, 1.3), g = look(x, y); if (g.wd < .3 || g.wear < .06) return false; const k = rocks(x, y); if (k <= 0 || hh(i, j, 213) > g.stony * ss(.06, .25, g.wear) * k * .95 * Q.stones) return false; // the heaps beside and in a track: fist to football
    const onR = road(x, y); if (onR && hh(i, j, 219) < .6) return false; const r = onR ? .1 + .13 * hh(i, j, 214) : .15 + .50 * hh(i, j, 214) ** 1.5 * (.55 + .45 * k), rut = ss(.6, .9, g.wear); return set(x, y, r, hh(i, j, 215), hh(i, j, 216) * 6.283, .14 - .32 * hh(i, j, 217) - .07 * rut, stoneRow(hh(i, j, 218), r), 0); });
  const sD = scat(2.1, Q.pileFar / R, (i, j) => { const [x, y] = pos(i, j, 2.1, 231, 1.2), g = look(x, y), c = ss(.10, .5, g.canopy), w = g.wear; if (!c || g.wd < .5 || w < .03 || w > .62 || g.sand > .6) return false; const a = along(x, y), nx = -Math.sin(a), ny = Math.cos(a), o = Math.min(wearAt(x + nx * 4.5, y + ny * 4.5), wearAt(x - nx * 4.5, y - ny * 4.5)); // outer edge: bare on one side, wild ground on the other
    const lee = ss(.25, .05, o), k = ss(.28, .54, vn(x / 8, y / 8, 232) * .7 + vn(x / 2.6, y / 2.6, 233) * .3), z = hh(i, j, 235); if (hh(i, j, 234) > c * (.05 + 1.3 * lee * k + .14 * k) * Q.drifts * Q.litter) return false; return set(x, y, 1 + 1.6 * z * (.4 + .6 * lee * k), hh(i, j, 236), a + (hh(i, j, 237) - .5) * .7, .18 + .46 * lee * k * (.5 + z * .5), -1, 0); });
  const sC = scat(PE.cell, PE.range, (i, j) => { const [x, y] = pos(i, j, PE.cell, 51, 1.3), g = look(x, y); if (g.wd < .2) return false; const e = edge(g.wear), bare = ss(.3, .7, g.wear), soilk = 1 - ss(.2, .5, g.sand), cl = clump(x, y), h = hh(i, j, 53);
    const ps = (g.stony * (.02 + .18 * e + .10 * bare + .15 * g.steep + .55 * ss(.06, .25, g.wear) * (g.stony ? rocks(x, y) : 0)) + .012 * bare) * Math.min(1.6, .4 + cl * .5) * Q.stones, pc = soilk * (.45 * e + .30 * bare) * Math.min(1.5, .3 + 1.6 * vn(x / 2.7, y / 2.7, 9)) * (1 - .3 * ss(.7, .9, g.wet)), pa = .035 * ss(.35, .8, g.canopy) * (1 - ss(.45, .65, g.wet)) * soilk, r = hh(i, j, 54), q = hh(i, j, 55), yaw = hh(i, j, 56) * 6.283, sk = hh(i, j, 57);
    if (h < ps) return set(x, y, PE.r[0] + (PE.r[1] - PE.r[0]) * r ** 2, q, yaw, .28 - .45 * sk, stoneRow(hh(i, j, 58), .05), 0); if (h < ps + pc) return set(x, y, .012 + .085 * r ** 3.5, q, yaw, .42 - .30 * sk, 13 + (q > .5), 0); if (h < ps + pc + pa) return set(x, y, .030 + .012 * r, q, yaw, .5, 15, 0); return false; });
  const sT = scat(1.15, 36, (i, j) => { const [x, y] = pos(i, j, 1.15, 71, 1.4), g = look(x, y), c = ss(.08, .6, g.canopy); if (g.wd < .3) return false; const p = (c * (.10 + .75 * ss(.35, .75, vn(x / 5, y / 5, 72))) + .012 * (1 - g.sand) + c * .9 * ss(.06, .25, g.wear) * heap(x, y, 9, 221, .55, 1.2, 3.4)) * (1 - .35 * ss(.6, .9, g.wear)); if (hh(i, j, 73) > p * Q.wood) return false; const h = hh(i, j, 74), l = .20 + 1.4 * h ** 2.5; return set(x, y, l, hh(i, j, 75), hh(i, j, 76) * 6.283, .0055 + .006 * hh(i, j, 77) + l * .0055, 0, 0); });
  const sS = scat(6.5, 130, (i, j) => { const [x, y] = pos(i, j, 6.5, 91, 1.2), g = look(x, y), c = ss(.1, .65, g.canopy); if (g.wd < 1) return false; const tk = ss(.06, .25, g.wear), p = c * (.30 + .5 * tk * ss(.4, .65, vn(x / 15, y / 15, 92))) + .002; if (hh(i, j, 93) > p * Q.wood) return false; const ya = tk ? along(x, y) + 1.571 + (hh(i, j, 96) - .5) * 2.1 : hh(i, j, 96) * 6.283; /* sticks lie across a track more often than along it */ const h = hh(i, j, 94), big = hh(i, j, 98) < .10 && g.wear < .25, l = big ? 7 + 7 * h : 1.8 + 3.4 * h * h; return set(x, y, l, hh(i, j, 95), ya, big ? .10 + .12 * hh(i, j, 97) : .018 + l * .009 * (.6 + hh(i, j, 97)), 0, 0); });
  const sR = scat(6, 85, (i, j) => { let [x, y] = pos(i, j, 6, 111, 1.1); const g = look(x, y), c = ss(.3, .75, g.canopy);
    if (land?.trunks) { let t = null, bd = 1e9; for (const q of land.trunks(x, y, 14)) { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; t = q; } } if (!t) return false; // real trees are known: a root begins at its trunk, or where the trunk's own modelled roots stop
      const own = t.roots > t.r, s0 = own ? t.roots : t.r * .75; if (bd < t.r || bd > s0 + 6 || hh(i, j, 113) > (own ? .35 + .5 * edge(g.wear) : .8) * Q.wood) return false; const a = Math.atan2(y - t.y, x - t.x), big = Math.min(1.6, .5 + t.r * .6); return set(t.x + Math.cos(a) * s0, t.y + Math.sin(a) * s0, (own ? 4 : 5 + 4 * t.r) + 5 * hh(i, j, 114), hh(i, j, 115) + (own ? 0 : 2), a + (hh(i, j, 116) - .5) * .4, (.05 + .09 * hh(i, j, 117)) * big * (own ? .7 : 1.25), hh(i, j, 118) < .7 ? .2 + .35 * hh(i, j, 119) : 0, 0); } if (g.wd < .5 || c <= 0) return false; const p = c * (.015 + .85 * edge(g.wear) + .22 * ss(.6, .9, g.wear) + .30 * g.steep) * (.25 + 1.5 * ss(.4, .7, vn(x / 17, y / 17, 112))); if (hh(i, j, 113) > p * Q.wood) return false; return set(x, y, 6 + 9 * hh(i, j, 114), hh(i, j, 115), hh(i, j, 116) * 6.283, .05 + .12 * hh(i, j, 117) ** 1.5, hh(i, j, 118) < .7 ? .2 + .35 * hh(i, j, 119) : 0, 0); });
  const sG = scat(1.9, 55, (i, j) => { const [x, y] = pos(i, j, 1.9, 131, 1.2), g = look(x, y); if (g.wd < .2 || g.wet > .93) return false; const open = 1 - ss(.3, .8, g.canopy), e = edge(g.wear), bare = ss(.6, .85, g.wear), patch = ss(.35, .75, vn(x / 6, y / 6, 132)), p = (.10 + .30 * patch) * (.3 + .7 * open) * (1 - bare) + e * (.45 + .4 * patch) + bare * .85; if (hh(i, j, 133) > p * Q.straw) return false; const mat = hh(i, j, 134) < .55 * (1 - bare) * (.35 + .65 * open); return set(x, y, mat ? .16 + .2 * hh(i, j, 135) : .8, hh(i, j, 136), (vn(x / 9, y / 9, 137) * 9), mat ? .95 : .55, .28 + .36 * hh(i, j, 138), 0); });
  const sL = scat(2.4, 60, (i, j) => { const [x, y] = pos(i, j, 2.4, 171, 1.2), g = look(x, y), c0 = g.canopy; if (g.wd < .3 || c0 > .2) return false; let c = 0; for (let k = 0; k < 6; k++) { const a = k * 1.047, R2 = 12 + 14 * (k & 1); look(x + Math.cos(a) * R2, y + Math.sin(a) * R2); c = Math.max(c, G.canopy); } if (hh(i, j, 173) > (.010 + .30 * c) * Q.litter) return false; return set(x, y, 0, 0, Math.floor(x / Q.leafSub), Math.floor(y / Q.leafSub), 0, 0); });
  const sN = scat(170, 200, (i, j) => { const [x, y] = pos(i, j, 170, 151), g = look(x, y); if (hh(i, j, 153) > .30 || g.wd < 4 || g.wear > .4) return false; return set(x, y, hh(i, j, 154) < .5 ? 1.15 : .95, hh(i, j, 155), hh(i, j, 156) * 6.283, 0, hh(i, j, 154), 0); });
  // ---- per frame
  const pl = new Float64Array(24), fr = new THREE.Frustum(), M = new THREE.Matrix4(); let ex = 0, ey = 0, ez = 0;
  const seen = (x, y, z, r) => { for (let i = 0; i < 24; i += 4) if (pl[i] * x + pl[i + 1] * z - pl[i + 2] * y + pl[i + 3] < -r) return false; return true; };
  const push = (r, D, o, x, y, sun, b1, b2) => { if (r.n >= r.cap) return; const a = r.at[0].array, b = r.at[1].array, k = r.n++ * 4; a[k] = x; a[k + 1] = y; a[k + 2] = D[o + 2]; a[k + 3] = D[o + 3]; b[k] = D[o + 4]; b[k + 1] = b1; b[k + 2] = b2; b[k + 3] = sun; };
  const each = (s, range, pad, f) => { const D = s.d, ci = Math.floor(ex / s.P), cj = Math.floor(ey / s.P), O = s.off, m = rg = range * R; for (let q = 0; q < O.length; q += 2) { const i = ci + O[q], j = cj + O[q + 1]; if (!seen((i + .5) * s.P, (j + .5) * s.P, ez, s.P + pad)) continue; const o = cell(s, i, j); if (o < 0) continue; const x = D[o], y = D[o + 1], d = Math.hypot(x - ex, y - ey); if (d < m) f(D, o, x, y, d); } };
  const LOD = [[9, 9, 0], [9, .024, 0], [.10, .020, .0115]][ql], few = ql === 0; let rg = 0;
  const stone = (D, o, x, y, d) => { const k = 1 - ss(.75, 1, d / rg), r = D[o + 2] * k, a = r / Math.max(d, 1); if (a < Q.minAngle * 1.02) return; const s = sunAt(x, y), L = few ? 2 : a > LOD[0] && r > .15 ? 0 : a > LOD[1] && r > .06 ? 1 : a > LOD[2] ? 2 : 3, m = stoneM[L]; push(m, D, o, x, y, s, D[o + 5], D[o + 6]); if (m.n) m.at[0].array[m.n * 4 - 2] = r;
    if (a > (full ? .0035 : .007) && d < Q.skirtFar) { push(SK, D, o, x, y, s, D[o + 5], D[o + 6]); if (SK.n) SK.at[0].array[SK.n * 4 - 2] = r; } if (r > .3 && D[o + 3] < .4 && d < Q.pileFar * .75) push(DR, D, o, x, y, s, D[o + 5], s); };
  const under = (D, o, x, y, s, len) => { if (full || SK.n >= SK.cap || Math.hypot(x - ex, y - ey) > Q.skirtFar) return; push(SK, D, o, x, y, s, 0, -len); SK.at[0].array[SK.n * 4 - 2] = D[o + 5]; }; // soft shadow under a stick
  const leafAt = (x, y) => { const d = F0.a.image.data; let c = 0, w = 9; for (let k = 0; k < 5; k++) { const i = idx(F0, x + (k === 1 ? 4.5 : k === 2 ? -4.5 : 0), y + (k === 3 ? 4.5 : k === 4 ? -4.5 : 0)) * 4; c = Math.max(c, d[i + 524288]); w = Math.min(w, d[i + 262144]); } return c; };
  const SP = 32 * Q.leafSub, BP = 8 * Q.leafSub, sup = []; { const n = Math.ceil(Q.leafEnd / SP) + 1; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) sup.push([i, j]); sup.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2); } const SO = new Int16Array(sup.flat());
  const leafPush = (r, i, j, s) => { if (r.n >= r.cap) return; const a = r.at[0].array, k = r.n++ * 3; a[k] = i; a[k + 1] = j; a[k + 2] = s; };
  const fTwig = (D, o, X, Y, d) => push(TW, D, o, X, Y, 0, D[o + 5] * (full ? 1 : 1 - ss(.6, 1, d / rg)), sunAt(X, Y)), fStick = (D, o, X, Y, d) => { const s = sunAt(X, Y); push(BR, D, o, X, Y, 0, D[o + 5] * (full ? 1 : 1 - ss(.6, 1, d / rg)), s); under(D, o, X, Y, s, D[o + 2] * .5); }, fPile = (D, o, X, Y) => push(DR, D, o, X, Y, sunAt(X, Y), D[o + 5], -1), fStraw = (D, o, X, Y) => push(STR, D, o, X, Y, sunAt(X, Y), D[o + 5], D[o + 6]), fLone = (D, o, X, Y) => leafPush(LN, D[o + 4], D[o + 5], sunAt(X, Y));
  const fRoot = (D, o, X, Y) => { const s = sunAt(X, Y); if (WD) { push(WD, D, o, X, Y, D[o + 6], D[o + 5], s); if (WD.n) WD.at[0].array[WD.n * 4 - 1] = D[o + 3] + 4; return; } push(RT, D, o, X, Y, 0, D[o + 5], s); if (D[o + 6] > 0) push(RT, D, o, X, Y, D[o + 6], D[o + 5], s); }, fBone = (D, o, X, Y) => push(BO[D[o + 6] < .5 ? 0 : 1], D, o, X, Y, sunAt(X, Y), 0, 0);
  const clearAll = () => { for (const s of [sA, sB, sK, sD, sC, sT, sS, sR, sG, sL, sN]) s.ki.fill(2147483647); };
  const api = {
    Q, STONES, buildStone, meshes: all, clear: clearAll, // call clear() after field.refresh(): wear or land changed
    count: () => all.map(r => [r.n, r.tris * (r.src ? r.src.n : r.n)]), 
    /** material for one hand-placed stone: new THREE.Mesh(buildStone(seed, {...}), api.stoneMaterial({ seed, rock, radius, groundY })) */
    stoneMaterial: ({ seed = .5, rock = 'granite', radius = 1, groundY = 0 } = {}) => new THREE.ShaderMaterial({ uniforms: { ...U0, uStone: { value: stoneT }, uSeed: { value: seed }, uLayer: { value: STONES.rocks.indexOf(rock) }, uRadius: { value: radius }, uGroundY: { value: groundY } }, vertexShader: PLACED_V, fragmentShader: PLACED_F }),
    update({ x, y, camera }) {
      camera.updateMatrixWorld(); fr.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (let i = 0; i < 6; i++) { const p = fr.planes[i]; pl[i * 4] = p.normal.x; pl[i * 4 + 1] = p.normal.y; pl[i * 4 + 2] = p.normal.z; pl[i * 4 + 3] = p.constant; }
      ex = camera.position.x; ey = -camera.position.z; const eyeY = camera.position.y; ez = hAt(ex, ey); const high = Math.max(0, eyeY - ez); for (const r of all) r.n = 0; lu.uLitter.value.set(Q.litter, Q.pile, Q.leafNear);
      if (high < 200) {
        const ci = Math.floor(ex / SP), cj = Math.floor(ey / SP);
        for (let q = 0; q < SO.length; q += 2) { const i = ci + SO[q], j = cj + SO[q + 1], cx = (i + .5) * SP, cy = (j + .5) * SP, d = Math.hypot(cx - ex, cy - ey, high * .7); if (d > Q.leafEnd + SP * .7) continue; const h = hAt(cx, cy); if (!seen(cx, cy, h, SP * .75) || leafAt(cx, cy) < (full ? .03 : .10)) continue;
          const s = sunAt(cx, cy); if (d - SP * .71 > Q.leafMid) { leafPush(d - SP * .71 > Q.leafFar ? L3 : L2, i * 32, j * 32, s); continue; }
          for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) { const px = i * SP + (u + .5) * BP, py = j * SP + (v + .5) * BP, e = Math.hypot(px - ex, py - ey, high * .7); if (!seen(px, py, hAt(px, py), BP * .95)) continue; leafPush(e < Q.leafNear ? L0 : L1, i * 32 + u * 8, j * 32 + v * 8, s); if (e < Q.leafShadow && LS.cap) leafPush(LS, i * 32 + u * 8, j * 32 + v * 8, s); } }
        each(sA, FS.range, 2, stone); each(sK, 70, 1, stone); each(sB, CO.range, 1, stone); each(sD, Q.pileFar / R, 3, fPile); if (high < 40) { each(sC, PE.range, .5, stone); if (STR.cap) each(sG, 55, 1, fStraw); if (full) each(sL, 60, 1, fLone); }
        each(sS, 130, 7, fStick); each(sR, 85, 10, fRoot); if (high < 40) each(sT, 36 * Q.twigs, 1, fTwig); if (full) each(sN, 200, 3, fBone);
      }
      for (const r of all) if (r.src) { r.n = r.src.n; r.g.instanceCount = r.n; r.m.visible = r.n > 0; } else flush(r);
    },
    dispose() { for (const r of all) scene.remove(r.m); dis.forEach(d => d.dispose()); } };
  return api;
}

const debris = {
__proto__: null,
Q,
STONES,
buildStone,
create,
stoneShape
};

export { COVER_GLSL, cityGround, cropLook, APPEAR, ENV_GLSL, FIELD_GLSL, N, ROAD_GLSL, ROAD_OFF, RULES_GLSL, communities, cover, far, grass };

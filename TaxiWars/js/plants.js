// Grass, flowers, low plants, reeds and corn.
// Sections (search for the name): Corn | Kinds of grass | Grass seen as pictures | Grass drawing | Grass blades | Building flowers | Kinds of flowers | Flowers | Reed and marsh plants | Where reeds stand | Marsh | Low plant shapes | Kinds of low plants | Low plant drawing | Low plants

import * as THREE from 'three';
import { ENV_GLSL, FIELD_GLSL, ROAD_GLSL, ROAD_NONE, RULES_GLSL, COVER_GLSL, N, communities } from './ground.js';

/* ============ Corn ========================================================================================================== */
// Corn on the settlers' fields, hill by hill: four feet each way, three stalks to a hill, as it was planted by hand. Close by every leaf is a bent strip; farther off a picture of
// one hill; past that pieces of whole rows. The plant was drawn by the early Chicago thread. The soil and the weeds under it belong to the ground cover (land.work, kind 1).
//   const C = mountCorn(scene, land, camera, { fields, quality, phone });   fields = () => [{ poly, rows (radians from east), seed }] standing now;   C.refresh() after the year changed;   C.update(dt, clock)
const { min, max, floor, ceil, hypot, cos: cosCorn, sin: sinCorn, abs, PI: PICorn } = Math;
const rngCorn = s => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
/** feet to the outline, minus = inside */
const inside = (P, x, y) => { let d = 1e18, k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[j], [bx, by] = P[i], X = bx - ax, Y = by - ay, t = min(1, max(0, ((x - ax) * X + (y - ay) * Y) / (X * X + Y * Y || 1))); d = min(d, (ax + X * t - x) ** 2 + (ay + Y * t - y) ** 2); if (ay > y !== by > y && x < X * (y - ay) / Y + ax) k = !k; } return k ? -Math.sqrt(d) : Math.sqrt(d); };
const LEVEL = { phone: { near: 20, mid: 95, row: 900, cards: 2600, stalks: 200 }, 0: { near: 26, mid: 150, row: 1500, cards: 5200, stalks: 420 }, 1: { near: 42, mid: 260, row: 2400, cards: 12000, stalks: 1300 }, 2: { near: 56, mid: 340, row: 3600, cards: 20000, stalks: 2300 } };

/** drawn once: two hills of corn, a stretch of row */
function pictures() { const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d', { willReadFrequently: true }), r = rngCorn(77), G = (l, d = 0) => `rgb(${(58 + 62 * l + d) | 0},${(86 + 72 * l) | 0},${(30 + 24 * l) | 0})`;
  const leaf = (x, y, dir, len, up, w, l) => { const ex = x + dir * len, ey = y - up * .15 + len * .35, mx = x + dir * len * .45, my = y - up; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my - w * .6, ex, ey); c.quadraticCurveTo(mx, my + w, x, y + w * .7); c.fillStyle = G(l); c.fill(); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my + w * .1, ex, ey); c.strokeStyle = G(min(1, l + .35), 12); c.lineWidth = 1.2; c.stroke(); };
  const stalk = (x, base, h, s) => { const lean = (r() - .5) * 18; c.strokeStyle = G(.45, 10); c.lineWidth = 5 * s; c.beginPath(); c.moveTo(x, base); c.quadraticCurveTo(x + lean * .3, base - h * .5, x + lean, base - h * .93); c.stroke(); const n = 9; let d = r() < .5 ? 1 : -1; for (let i = 0; i < n; i++) { const t = .10 + i / n * .78, X = x + lean * t * t, Y = base - h * t; leaf(X, Y, d * (.5 + .5 * r()), (52 + 46 * r()) * s * (1 - .35 * abs(t - .5)), (26 + 34 * r()) * s, (8 + 4 * r()) * s, .12 + .55 * t + .25 * r()); d = -d; } c.strokeStyle = 'rgb(176,150,84)'; c.lineWidth = 2.2 * s; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(x + lean, base - h * .90); c.quadraticCurveTo(x + lean + (i - 2.5) * 5, base - h * .97, x + lean + (i - 2.5) * 9 * s, base - h * (.99 + .02 * r())); c.stroke(); } if (r() < .8) { c.fillStyle = G(.7, 20); c.beginPath(); c.ellipse(x + 7 * s, base - h * .47, 6 * s, 20 * s, .3, 0, 7); c.fill(); c.strokeStyle = 'rgb(140,84,48)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 13 * s, base - h * .47 - 18 * s); c.lineTo(x + 18 * s, base - h * .47 - 27 * s); c.stroke(); } };
  const clip = (x, y, w, h, f) => { c.save(); c.beginPath(); c.rect(x + 1, y + 1, w - 2, h - 2); c.clip(); f(); c.restore(); };
  for (const k of [0, 1]) clip(k * 256, 0, 256, 512, () => { for (const o of [-34, 30, 2]) stalk(k * 256 + 128 + o + (r() - .5) * 14, 512, 440 + 60 * r(), 1.18); });
  clip(512, 256, 512, 256, () => { for (let i = 0; i < 10; i++) { const x = 512 + (i + .5) * 51.2 + (r() - .5) * 14, h = 205 + 45 * r(); const s0 = c.getTransform(); stalk(x, 512, h, .62); if (x < 580) { c.translate(512, 0); stalk(x, 512, h, .62); c.setTransform(s0); } if (x > 960) { c.translate(-512, 0); stalk(x, 512, h, .62); c.setTransform(s0); } } });
  const d = c.getImageData(0, 0, W, H).data, o = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, j = ((H - 1 - y) * W + x) * 4, a = d[i + 3]; if (a > 8) { o[j] = d[i]; o[j + 1] = d[i + 1]; o[j + 2] = d[i + 2]; } else { o[j] = 84; o[j + 1] = 116; o[j + 2] = 42; } o[j + 3] = a; }
  const t = new THREE.DataTexture(o, W, H); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }

/** one stalk, 1 high: a thin stem, nine bent leaves on two sides, a tassel */
function stalkShape(simple) { const P = [], N = [], U = [], I = [], r = rngCorn(5), v = (x, y, z, nx, ny, nz, u, w) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(u, w); return P.length / 3 - 1; };
  for (const a of [0, PICorn / 2]) { const c = cosCorn(a) * .011, s = sinCorn(a) * .011, q = [v(-c, 0, -s, -s, .3, c, 0, 0), v(c, 0, s, -s, .3, c, 0, 0), v(c * .4, .92, s * .4, -s, .3, c, 0, .92), v(-c * .4, .92, -s * .4, -s, .3, c, 0, .92)]; I.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  const n = simple ? 7 : 9; for (let i = 0; i < n; i++) { const t = .10 + .78 * i / n, a = (i % 2) * PICorn + (r() - .5) * .9, L = .40 * (1 - .5 * abs(t - .5)) * (.85 + .3 * r()), up = .10 + .10 * r(), w = .0185, S = simple ? 3 : 4, prev = []; for (let k = 0; k <= S; k++) { const u = k / S, x = L * u * (1 - .10 * u), y = t + up * (2.2 * u - 2.6 * u * u) - .10 * u * u, ww = w * (k === 0 ? .7 : k === S ? .05 : 1.05 - .35 * u), c = cosCorn(a), s = sinCorn(a), ny = .75, nx = -(2.2 - 5.2 * u) * up; const A = v(c * x - s * ww, y + ww * .25, s * x + c * ww, c * nx - s * .3, ny, s * nx + c * .3, .5 + .5 * u, y), B = v(c * x + s * ww, y + ww * .25, s * x - c * ww, c * nx + s * .3, ny, s * nx - c * .3, .5 + .5 * u, y); if (k) I.push(prev[0], prev[1], B, prev[0], B, A); prev[0] = A; prev[1] = B; } }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + .4, c = cosCorn(a), s = sinCorn(a), q = [v(0, .88, 0, 0, 1, 0, 2, .9), v(c * .01, .88, s * .01, 0, 1, 0, 2, .9), v(c * .06, 1.0, s * .06, 0, 1, 0, 2, 1)]; I.push(...q); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; }

function mountCorn(scene, land, camera, { fields, quality = 1, phone = false } = {}) {
  const group = new THREE.Group(); group.name = 'corn'; scene.add(group);
  const Q = LEVEL[phone ? 'phone' : quality], tex = pictures(), time = { value: 0 }, H = (x, y) => land.height(x, y); let dirty = true;
  const inst = (g, cap) => { const b = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 8), 8); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('sz', new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = 0; return { g, b, cap, n: 0, add(...v) { if (this.n < cap) b.array.set(v, 8 * this.n++); }, done() { g.instanceCount = this.n; this.m.visible = this.n > 0; b.clearUpdateRanges(); b.addUpdateRange(0, this.n * 8); b.needsUpdate = true; } }; };
  const SWAY = `float w_ = sin(uT * 1.7 + at.x * .06 + at.z * .045) * .6 + sin(uT * 4.3 + at.x * .31 - at.z * .27) * .28;`;
  /* cards: at = x, y up, z, turn; sz = width, height, picture, seed */
  const cg = new THREE.InstancedBufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); cg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); cg.setIndex([0, 1, 2, 0, 2, 3]); const cards = inst(cg, Q.cards);
  const cm = new THREE.MeshLambertMaterial({ map: tex, alphaTest: .42, side: THREE.DoubleSide }); cm.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 at, sz; uniform float uT; varying vec2 vK; varying float vD;').replace('#include <uv_vertex>', `float k_ = floor(sz.z + .5); vec4 q_ = k_ < .5 ? vec4(0., 0., .25, 1.) : k_ < 1.5 ? vec4(.25, 0., .25, 1.) : vec4(.5, 0., .5, .5); vec2 u_ = uv; if (sz.w > .5) u_.x = 1. - u_.x; vMapUv = q_.xy + .004 + u_ * (q_.zw - .008); vK = vec2(uv.y, sz.w);`).replace('#include <beginnormal_vertex>', 'vec3 dir_ = vec3(cos(at.w), 0., -sin(at.w)), side_ = vec3(-dir_.z, 0., dir_.x); if (dot(side_, cameraPosition - at.xyz) < 0.) side_ = -side_; vec3 objectNormal = normalize(vec3(0., .9, 0.) + side_ * .45);').replace('#include <begin_vertex>', `${SWAY} vec3 transformed = at.xyz + dir_ * position.x * sz.x + vec3(0., position.y * sz.y, 0.) + vec3(.8, 0., .6) * w_ * position.y * position.y * .055 * sz.y; vD = distance(transformed, cameraPosition);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vK; varying float vD;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= 1. + smoothstep(60., 500., vD) * .9; diffuseColor.rgb *= mix(.30, 1.12, smoothstep(0., .95, vK.x)) * (.84 + .32 * fract(vK.y * 7.3));').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; cm.customProgramCacheKey = () => 'corn-card-2';
  cards.m = new THREE.Mesh(cg, cm); cards.m.name = 'corn'; cards.m.frustumCulled = false; cards.m.receiveShadow = quality > 0; group.add(cards.m);
  /* stalks: at = x, y up, z, turn; sz = height, width, lean, seed */
  const sg = stalkShape( quality === 0), stalks = inst(sg, Q.stalks), sm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); sm.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 at, sz; uniform float uT; varying vec3 vC;').replace('#include <beginnormal_vertex>', 'float c_ = cos(at.w), s_ = sin(at.w); mat3 R_ = mat3(c_, 0., -s_, 0., 1., 0., s_, 0., c_); vec3 objectNormal = normalize(R_ * normal + vec3(0., .5, 0.));').replace('#include <begin_vertex>', `${SWAY} vec3 p_ = R_ * position * vec3(sz.y, 1., sz.y) * sz.x; float y_ = position.y; float tip = uv.x < 1.5 && uv.x > .5 ? (uv.x - .5) * 2. : 0.; p_ += (vec3(.8, 0., .6) * w_ * .055 * y_ * y_ + R_ * vec3(sz.z, 0., 0.) * y_ * y_) * sz.x; p_.y += tip * sin(uT * 5. + at.x * 3. + y_ * 20.) * .12; vec3 transformed = at.xyz + p_; float l_ = fract(sz.w * 13. + floor(y_ * 7.) * .37); vC = uv.x > 1.8 ? vec3(.40, .29, .115) : uv.x < .4 ? vec3(.13, .20, .05) : mix(vec3(.050, .098, .021), vec3(.115, .185, .042), y_ * .6 + l_ * .35) * (1. + .25 * tip); if (uv.x > .4 && y_ < .28 && l_ > .45) vC = vec3(.24, .185, .085); vC *= mix(.38, 1.1, smoothstep(0., .9, y_));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC;').replace('#include <map_fragment>', 'diffuseColor.rgb = vC;'); }; sm.customProgramCacheKey = () => 'corn-stalk-2';
  stalks.m = new THREE.Mesh(sg, sm); stalks.m.name = 'corn stalks'; stalks.m.frustumCulled = false; stalks.m.receiveShadow = quality > 0; group.add(stalks.m);
  /* ---- the fields: pieces of row, 24 feet, made when the eye first comes near ---- */
  let F = []; const kept = new Map();
  const read = () => { F = (fields?.() || []).map(f => { const key = f.poly[0].join() + f.poly.length; let q = kept.get(key); if (!q) { let x = 0, y = 0; for (const p of f.poly) { x += p[0] / f.poly.length; y += p[1] / f.poly.length; } q = { d: f, x, y, R: max(...f.poly.map(p => hypot(p[0] - x, p[1] - y))), seed: f.seed, C: null }; kept.set(key, q); } return q; }); dirty = true; };
  function make(q) { const r = rngCorn(q.seed + 1), a = q.d.rows, c = cosCorn(a), s = sinCorn(a), p = q.d.poly, C = []; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, y] of p) { const u = (x - q.x) * c + (y - q.y) * s, v = -(x - q.x) * s + (y - q.y) * c; u0 = min(u0, u); u1 = max(u1, u); v0 = min(v0, v); v1 = max(v1, v); }
    let row = 0; for (let v = v0; v <= v1; v += 4, row++) for (let ua = u0; ua < u1; ua += 24) { const hills = []; for (let k = 0; k < 6; k++) { const u = ua + k * 4 + (r() - .5) * .7, w = v + (r() - .5) * .7 + 1.4 * sinCorn(u * .021 + row * .02), x = q.x + u * c - w * s, y = q.y + u * s + w * c, e = r(), d = inside(p, x, y); if (e < .05 || d > -4 || land.wear && land.wear(x, y, 0) > .5) continue; const poor = .72 + .28 * min(1, -d / 26) + .10 * sinCorn(x * .031 + y * .017) + .06 * sinCorn(y * .07 - x * .05); hills.push(x, y, e, poor * (.86 + .26 * r())); } // edge rows and thin soil stand lower
        const n = hills.length / 4; if (!n) continue; let mx = 0, my = 0, mh = 0; for (let k = 0; k < n; k++) { mx += hills[k * 4] / n; my += hills[k * 4 + 1] / n; mh += hills[k * 4 + 3] / n; } C.push({ x: mx, y: my, hills, n, row, tall: mh, z: null, len: n > 1 ? hypot(hills[(n - 1) * 4] - hills[0], hills[(n - 1) * 4 + 1] - hills[1]) + 5 : 5 }); }
    q.C = C; q.tall = 6.4 + 1.7 * r(); q.a = a; }
  const level = C => { const z = new Float32Array(C.n); for (let k = 0; k < C.n; k++) z[k] = H(C.hills[k * 4], C.hills[k * 4 + 1]); C.z = z; };
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), seen = [NaN, 0, 0, 0, 0];
  function fill(all) { const X = eye.x, Y = -eye.z, up = max(0, eye.y - (H(X, Y) + 30)), t0 = performance.now(); let late = false; cards.n = stalks.n = 0; const L = []; for (const q of F) { const d = max(0, hypot(q.x - X, q.y - Y) - q.R); if (d < Q.row) L.push([d, q]); } L.sort((a, b) => a[0] - b[0]);
    for (const [, q] of L) { if (!q.C) { if (late) continue; make(q); if (!all && performance.now() - t0 > 3) late = true; } const S = [];
      for (const c of q.C) { const dx = c.x - X, dy = c.y - Y, d2 = hypot(dx, dy), d = hypot(d2, up); if (d > Q.row || d2 > 30 && dx * look.x - dy * look.z < d2 * .30 || d > 700 && c.row & 1 || d > 1400 && c.row & 3) continue; S.push([d, c]); } S.sort((a, b) => a[0] - b[0]);
      for (const [d, c] of S) { if (!c.z) { if (!all && performance.now() - t0 > 4) { late = true; break; } level(c); }
        if (d > Q.mid) { cards.add(c.x, c.z[c.n >> 1] - .3, -c.y, q.a + (d > 700 ? .12 : .05), c.len, q.tall * c.tall * 1.06, 2, c.hills[2]); continue; }
        for (let k = 0; k < c.n; k++) { const x = c.hills[k * 4], y = c.hills[k * 4 + 1], e = c.hills[k * 4 + 2], h = c.hills[k * 4 + 3], z = c.z[k], dd = d < Q.near + 14 ? hypot(x - X, y - Y, up) : d, t = q.tall * h, w = t * .56;
          if (dd < Q.near && stalks.n < stalks.cap - 3) for (let j = 0; j < 3; j++) { const g = (e * 97 * (j + 1) + j * .37) % 1; stalks.add(x + (g - .5) * 1.1, z - .1, -y - ((g * 7) % 1 - .5) * 1.1, g * 6.28, t * (.86 + .22 * g), 1, (g - .5) * .10, g); }
          else { cards.add(x, z - .15, -y, e * 9, w, t, e * 50 & 1, e); if (dd < Q.mid * .7) cards.add(x, z - .15, -y, e * 9 + 1.45, w, t, (e * 50 + 1) & 1, 1 - e); } } } }
    cards.done(); stalks.done(); return late; }
  read();
  return { group, refresh: read, get count() { return [F.length, cards.n, stalks.n]; },
    update(dt) { time.value += min(dt, .1); if (!F.length) return; camera.getWorldPosition(eye); camera.getWorldDirection(look); const all = !!window.__land?.hold, gone = hypot(eye.x - seen[0], eye.y - seen[1], eye.z - seen[2]), h = hypot(look.x, look.z) || 1; look.x /= h; look.z /= h;
      if (dirty || !(gone < max(5, min(60, (eye.y - 20) * .1))) || look.x * seen[3] + look.z * seen[4] < .985) { seen[0] = eye.x; seen[1] = eye.y; seen[2] = eye.z; seen[3] = look.x; seen[4] = look.z; dirty = fill(all); } },
    dispose() { scene.remove(group); cg.dispose(); sg.dispose(); cm.dispose(); sm.dispose(); tex.dispose(); } };
}

const corn = {
__proto__: null,
mountCorn
};

/* ============ Kinds of grass ================================================================================================ */
// Chicago grasses and sedges. Sizes in feet, colours linear. Three key seasons [April, July, October]; season() interpolates them into uniform arrays.
// leaf = blade length, w = width x, droop = natural arch (rad), bunch 0..1 = how much it grows in separate bunches, fan = how far a bunch splays,
// straw = share of dead blades, stem = height of flowering stem, head = share of tufts with a stem, type: 0 turkey-foot, 1 dense plume, 2 open airy panicle, 3 drooping awns, 4 narrow spike
// The third colour of each row (season 1) is the pale straw yellow of wildlife/pics/bison-trail.jpg, the look the user chose for all open country; the page runs at season .8.
const SGrassSpecies = (n, o) => ({ n, ...o });
const SPECIESGrassSpecies = [
  SGrassSpecies('big bluestem', { leaf: [0.55, 2.75, 3.1], w: 1.15, droop: .75, bunch: .7, fan: .8, dens: 1, straw: [.5, .12, .4], stem: [2.5, 4.4, 6.4], head: [.10, .07, .8], type: 0, hl: .42,
    tip: [[.15, .21, .035], [.105, .15, .05], [.382, .259, .139]], base: [[.1, .08, .03], [.045, .075, .02], [.202, .127, .07]], hc: [[.24, .17, .09], [.17, .07, .06], [.189, .116, .074]] }),
  SGrassSpecies('Indian grass', { leaf: [0.5, 2.5, 2.9], w: 1.1, droop: .7, bunch: .65, fan: .75, dens: 1, straw: [.45, .12, .4], stem: [2.25, 3.8, 5.8], head: [.08, .03, .8], type: 1, hl: .75,
    tip: [[.15, .22, .04], [.098, .158, .07], [.53, .375, .201]], base: [[.1, .08, .03], [.05, .08, .022], [.245, .16, .085]], hc: [[.28, .2, .1], [.4, .26, .07], [.444, .309, .145]] }),
  SGrassSpecies('prairie dropseed', { leaf: [0.6, 1.9, 2.0], w: .62, droop: 1.45, bunch: 1, fan: 1.35, dens: 1.25, straw: [.4, .12, .35], stem: [1.3, 2.4, 3.1], head: [.05, .06, .55], type: 2, hl: .7,
    tip: [[.16, .23, .04], [.14, .18, .046], [.598, .414, .216]], base: [[.11, .09, .03], [.05, .085, .02], [.251, .17, .086]], hc: [[.3, .22, .12], [.24, .22, .1], [.44, .33, .195]] }),
  SGrassSpecies('little bluestem', { leaf: [0.42, 1.55, 1.8], w: .75, droop: .45, bunch: 1, fan: .75, dens: 1.1, straw: [.5, .13, .35], stem: [1.2, 2.0, 2.9], head: [.15, .05, .7], type: 4, hl: .8,
    tip: [[.14, .2, .05], [.094, .14, .07], [.461, .294, .17]], base: [[.13, .08, .03], [.065, .075, .035], [.235, .14, .085]], hc: [[.34, .2, .1], [.2, .14, .09], [.527, .386, .251]] }),
  SGrassSpecies('porcupine grass', { leaf: [0.6, 1.7, 1.6], w: .65, droop: .8, bunch: .85, fan: .8, dens: .95, straw: [.35, .26, .6], stem: [1.0, 3.1, 2.8], head: [.02, .04, .05], type: 3, hl: .5,
    tip: [[.15, .235, .045], [.168, .172, .06], [.62, .459, .258]], base: [[.09, .09, .03], [.08, .09, .03], [.274, .188, .105]], hc: [[.2, .25, .08], [.33, .31, .13], [.457, .359, .214]] }),
  SGrassSpecies('June grass', { leaf: [0.45, 0.9, 0.8], w: .6, droop: .55, bunch: .9, fan: .7, dens: 1, straw: [.3, .3, .55], stem: [0.5, 1.9, 1.6], head: [.05, .22, .15], type: 4, hl: .3,
    tip: [[.14, .22, .06], [.155, .165, .064], [.582, .429, .247]], base: [[.09, .08, .03], [.08, .08, .035], [.252, .174, .099]], hc: [[.2, .28, .1], [.46, .39, .2], [.455, .353, .217]] }),
  SGrassSpecies('switchgrass', { leaf: [0.5, 2.9, 3.2], w: 1.35, droop: .7, bunch: .6, fan: .7, dens: 1, straw: [.5, .1, .45], stem: [2.2, 4.0, 5.2], head: [.12, .10, .75], type: 2, hl: 1.05,
    tip: [[.14, .21, .04], [.092, .15, .058], [.62, .444, .232]], base: [[.1, .08, .03], [.04, .075, .025], [.277, .188, .1]], hc: [[.3, .22, .12], [.24, .15, .11], [.445, .335, .203]] }),
  SGrassSpecies('cordgrass', { leaf: [0.7, 3.9, 4.3], w: 1.45, droop: 1.35, bunch: .3, fan: .55, dens: 1, straw: [.55, .12, .4], stem: [2.5, 5.0, 6.6], head: [.1, .06, .3], type: 1, hl: .6,
    tip: [[.13, .21, .035], [.114, .152, .046], [.607, .431, .218]], base: [[.1, .08, .03], [.04, .07, .018], [.255, .174, .092]], hc: [[.3, .22, .12], [.33, .25, .1], [.416, .308, .177]] }),
  SGrassSpecies('bluejoint', { leaf: [0.65, 2.35, 2.4], w: .8, droop: 1.0, bunch: .25, fan: .5, dens: 1.1, straw: [.5, .15, .5], stem: [1.5, 3.7, 3.8], head: [.08, .30, .22], type: 2, hl: .55,
    tip: [[.13, .21, .05], [.118, .15, .07], [.578, .42, .24]], base: [[.1, .08, .03], [.045, .075, .025], [.266, .184, .102]], hc: [[.3, .22, .12], [.29, .17, .15], [.456, .348, .222]] }),
  SGrassSpecies('tussock sedge', { leaf: [0.7, 2.2, 2.2], w: .7, droop: 1.6, bunch: 1, fan: 1.3, dens: 1.3, straw: [.5, .13, .45], stem: [0.7, 2.0, 2], head: [.3, .06, 0], type: 4, hl: .18,
    tip: [[.17, .25, .03], [.128, .162, .044], [.563, .411, .208]], base: [[.13, .09, .035], [.06, .075, .02], [.222, .151, .079]], hc: [[.12, .08, .04], [.22, .15, .07], [.311, .23, .134]] }),
  SGrassSpecies('Pennsylvania sedge', { leaf: [0.42, 0.85, 0.85], w: .5, droop: 1.5, bunch: .45, fan: .8, dens: 1.15, straw: [.3, .1, .3], stem: [0.35, .7, .7], head: [.12, 0, 0], type: 4, hl: .1,
    tip: [[.17, .26, .04], [.115, .175, .042], [.461, .366, .185]], base: [[.09, .08, .03], [.045, .07, .02], [.185, .137, .071]], hc: [[.45, .36, .14], [.3, .2, .1], [.313, .231, .138]] }),
  SGrassSpecies('bluegrass', { leaf: [0.28, 0.52, 0.42], w: .6, droop: .85, bunch: .25, fan: .5, dens: 1.25, straw: [.18, .16, .16], stem: [0.45, 1.35, 1.0], head: [.02, .16, .05], type: 2, hl: .26,
    tip: [[.115, .180, .046], [.115, .120, .0525], [.135, .165, .05]], base: [[.06, .08, .025], [.05, .075, .02], [.07, .08, .025]], hc: [[.2, .26, .1], [.40, .32, .17], [.4, .3, .17]] }),
  SGrassSpecies('timothy', { leaf: [0.35, 0.9, 0.6], w: .95, droop: .6, bunch: .5, fan: .5, dens: .9, straw: [.2, .15, .3], stem: [0.5, 2.3, 2], head: [0, .28, .1], type: 4, hl: .27,
    tip: [[.118, .180, .052], [.128, .124, .060], [.2, .174, .081]], base: [[.06, .08, .025], [.05, .075, .02], [.1, .09, .03]], hc: [[.2, .28, .1], [.27, .29, .13], [.36, .27, .14]] }),
  SGrassSpecies('beach grass', { leaf: [0.6, 1.9, 1.9], w: 1.1, droop: .95, bunch: .55, fan: .72, dens: .8, straw: [.5, .3, .5], stem: [1.0, 2.6, 2.6], head: [.02, .08, .2], type: 1, hl: .7, // only on dune sand
    tip: [[.17, .2, .07], [.15, .172, .085], [.558, .419, .248]], base: [[.13, .1, .05], [.1, .1, .045], [.288, .2, .117]], hc: [[.34, .27, .15], [.42, .35, .19], [.493, .392, .247]] }),
  // what farmers sow; only on fields (land.work), never in the wild. Ripe wheat, hay meadow of timothy, wheat stubble
  SGrassSpecies('wheat', { leaf: [0.6, 2.7, 2.9], w: .55, droop: .22, bunch: .12, fan: .16, dens: 1.3, straw: [.1, .4, .6], stem: [0.8, 3.3, 3.5], head: [0, .8, .9], type: 4, hl: .34,
    tip: [[.115, .19, .05], [.52, .37, .15], [.60, .42, .19]], base: [[.05, .075, .02], [.24, .165, .065], [.26, .175, .08]], hc: [[.2, .26, .1], [.56, .39, .17], [.58, .40, .19]] }),
  SGrassSpecies('hay', { leaf: [0.4, 1.5, 1.2], w: .8, droop: .6, bunch: .3, fan: .4, dens: 1.2, straw: [.2, .15, .3], stem: [0.5, 2.4, 1.9], head: [0, .35, .2], type: 4, hl: .27,
    tip: [[.118, .180, .052], [.140, .150, .056], [.232, .206, .092]], base: [[.06, .08, .025], [.05, .075, .02], [.10, .095, .034]], hc: [[.2, .28, .1], [.27, .29, .13], [.36, .27, .14]] }),
  SGrassSpecies('stubble', { leaf: [0.3, 0.5, 0.48], w: .8, droop: .12, bunch: .5, fan: .2, dens: 1, straw: [.6, .8, .85], stem: [0, 0, 0], head: [0, 0, 0], type: 4, hl: .1,
    tip: [[.45, .33, .19], [.55, .40, .21], [.55, .40, .21]], base: [[.2, .14, .08], [.24, .165, .085], [.24, .165, .085]], hc: [[.4, .3, .17], [.4, .3, .17], [.4, .3, .17]] }),
];
/** the wild ones and the lawn come first; from here on sown crops */ const WILD = 14;
for (const p of SPECIESGrassSpecies.slice(0, WILD)) { p.tip[1] = p.tip[1].map((v, i) => v * [.74, 1.02, .72][i]); p.straw[1] *= .7; } // high July: green, not olive
const NSGrassSpecies = SPECIESGrassSpecies.length;
// share of each species in each community (order of COMMUNITIES), then overall grass cover of that community
//                  bigB  Ind  drop litB porc June swit cord bluj tuss penn blue timo beach | cover
const MIX = [
  /* foredune     */[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* sandPrairie  */[.05, .05, .02, 1.1, .35, .6, .2, 0, 0, 0, .05, 0, 0, 0, .62],
  /* dryPrairie   */[.25, .3, .65, .95, .65, .4, 0, 0, 0, 0, 0, 0, 0, 0, .92],
  /* mesicPrairie */[1.45, 1, .75, .3, .25, .06, .28, 0, 0, 0, 0, 0, 0, 0, 1],
  /* wetPrairie   */[.35, .15, .05, 0, 0, 0, .45, .95, .7, .1, 0, 0, 0, 0, 1],
  /* sedgeMeadow  */[0, 0, 0, 0, 0, 0, .05, .35, .9, 1.1, 0, 0, 0, 0, 1],
  /* marsh        */[0, 0, 0, 0, 0, 0, 0, .3, .6, .9, 0, 0, 0, 0, .35],
  /* aquatic      */[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /* savanna      */[.4, .35, .4, .35, .3, .1, 0, 0, 0, 0, 1.0, 0, 0, 0, .9],
  /* woodland     */[0, .03, 0, 0, .03, 0, 0, 0, .04, 0, 1, 0, 0, 0, .5],
  /* pasture      */[0, 0, 0, .06, 0, .06, 0, 0, 0, 0, 0, 1, .55, 0, 1],
];
for (const r of MIX) r.splice(WILD, 0, ...Array(NSGrassSpecies - WILD).fill(0));
const lerp3 = (a, s) => s < .5 ? a[0] + (a[1] - a[0]) * s * 2 : a[1] + (a[2] - a[1]) * (s * 2 - 1);
function seasonGrassSpecies(u, s) { SPECIESGrassSpecies.forEach((p, i) => { const c = (k, j) => lerp3([p[k][0][j], p[k][1][j], p[k][2][j]], s), f = k => lerp3(p[k], s);
  u.uS0.value[i].set(c('tip', 0), c('tip', 1), c('tip', 2), f('leaf')); u.uS1.value[i].set(c('base', 0), c('base', 1), c('base', 2), f('straw'));
  u.uS2.value[i].set(p.w, p.droop, p.bunch, p.fan); u.uS3.value[i].set(f('stem'), f('head'), p.type, p.dens); u.uS4.value[i].set(c('hc', 0), c('hc', 1), c('hc', 2), p.hl); }); }

/* ============ Grass seen as pictures ======================================================================================== */
// Painted tufts: every silhouette is drawn here at start-up, blade by blade, into one small texture array. No picture files.
// r = light (0 deep in the tuft .. 1 lit tip), g = dryness of the blade, b = seed head, a = blade. Smaller copies keep the same amount of blade, so far tufts neither thin out nor clot.
const LAYERS = 8; // 0, 1 arching bunch (two to a layer) | 2 bunch with flowering stems | 3 drooping sedge | 4 short turf | 5, 6 a strip of mixed field | 7 thatch seen from above
const rngGrassCards = s => () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39); s ^= s >>> 15; return (s >>> 0) / 4294967296; };
function paint(layer, W, H) { const S = 2, w = W * S, h = H * S, px = new Float32Array(w * h * 4), R = rngGrassCards(layer * 7919 + 13), k = h / 256; // sizes below are in 1/256 of the height
  const dot = (x, y, r, l, g, b) => { const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(w - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(h - 1, Math.ceil(y + r)); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i - x, j - y); if (d > r) continue; const o = (j * w + i) * 4; px[o] = l * (1 - .22 * d / r * Math.sign(i - x + .01)); px[o + 1] = g; px[o + 2] = b; px[o + 3] = 1; } };
  // one blade: root, start angle from upright, how much further it bends, length, half width, depth 0 back .. 1 front
  const blade = (x, y, a, bend, len, wid, z, o = {}) => { const n = Math.ceil(len * 1.5), g = R(), dry = g > .86 ? 1 : g * .35, tone = .5 + .5 * z + (R() - .5) * .3; let cx = x, cy = y; for (let i = 0; i <= n; i++) { const t = i / n, q = a + bend * t * t; const l = o.flat ? tone * (.3 + .75 * t) : Math.min(1, (.10 + .95 * Math.pow(Math.min(1, cy / (h * (o.top || .72))), .85))) * tone;
      dot(cx, cy, Math.max(.75, wid * (t < .35 ? .75 + .7 * t : 1 - Math.pow((t - .35) / .65, 1.7) * .95)), l, dry, 0); cx += Math.sin(q) * len / n; cy += Math.cos(q) * len / n; } return [cx, cy]; };
  const head = (x, y, a, len) => { for (let i = 0; i < 34; i++) { const t = i / 34, s = Math.sin(3.14 * Math.min(1, t * .9 + .1)); dot(x + Math.sin(a) * t * len + (R() - .5) * 11 * k * s, y + Math.cos(a) * t * len, (.7 + R() * .8) * k, .75 + .3 * R(), .3, 1); } };
  const fan = (cx, half, n, o) => { for (let i = 0; i < n; i++) { const z = i / n, u = (R() + R() - 1), side = Math.sign(u) || 1, m = Math.abs(u), len = h * (o.lo + (o.hi - o.lo) * R()) * (1 - .25 * m); blade(cx + u * half * .34, 0, u * o.open, side * (o.arch * (.35 + .9 * R())) * (.35 + m), len, (.95 + .9 * R()) * k * o.wide, z); } };
  if (layer < 4) for (const c of [.25, .75]) { const o = [{ lo: .5, hi: 1.02, open: .42, arch: 1.15, wide: 1.25 }, { lo: .42, hi: 1.05, open: .6, arch: 1.5, wide: 1.1 }, { lo: .4, hi: .74, open: .5, arch: 1.2, wide: 1.2 }, { lo: .6, hi: 1.12, open: .7, arch: 1.75, wide: 1 }][layer];
    fan(c * w, w * .25, layer === 2 ? 38 : 50, o); if (layer === 2) for (let i = 0; i < 6; i++) { const a = (R() - .5) * .34, e = blade(c * w + (R() - .5) * w * .1, 0, a, (R() - .5) * .3, h * (.62 + .2 * R()), .8 * k, 1); head(e[0], e[1], a + (R() - .5) * .3, h * .14); } }
  else if (layer === 4) { for (let i = 0; i < 210; i++) { const x = (.04 + .92 * R()) * w, edge = Math.min(1, Math.min(x, w - x) / (w * .12)); blade(x, 0, (R() - .5) * .9, (R() - .5) * 1.6, h * (.4 + .55 * R()) * (.45 + .55 * edge), 1.5 * k, i / 210, { top: .8 }); } }
  else if (layer < 7) { const L = [...Array(7)].map((_, i) => ({ x: (.1 + .8 * (i + R() * .8) / 7) * w, a: .5 + .5 * R() })); for (let i = 0; i < 230; i++) { const c = L[Math.floor(R() * 7)], u = R() + R() - 1, x = Math.min(w * .96, Math.max(w * .04, c.x + u * w * .13)); blade(x, 0, u * .5 + (R() - .5) * .3, u * 1.3 + (R() - .5) * .9, h * (.42 + .56 * R()) * c.a * (1 - .3 * Math.abs(u)), 1.15 * k, i / 230, { top: .68 }); }
    for (let i = 0; i < 9; i++) { const c = L[Math.floor(R() * 7)], a = (R() - .5) * .4, e = blade(c.x + (R() - .5) * w * .1, 0, a, (R() - .5) * .3, h * (.55 + .25 * R()), .75 * k, 1); head(e[0], e[1], a, h * .12); } }
  else for (let i = 0; i < 900; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * .46, x = (.5 + Math.cos(a) * d) * w, y = (.5 + Math.sin(a) * d) * h, len = h * (.12 + .2 * R()); const q = R() * 6.283; let cx = x - Math.sin(q) * len * .5, cy = y - Math.cos(q) * len * .5; blade(cx, cy, q, (R() - .5) * 1.4, len, 1.7 * k, i / 900, { flat: 1 }); }
  const out = new Float32Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = [0, 0, 0, 0]; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = ((y * S + j) * w + x * S + i) * 4; for (let c = 0; c < 4; c++) s[c] += px[o + c]; } for (let c = 0; c < 4; c++) out[(y * W + x) * 4 + c] = s[c] / (S * S); } return out; } // colour multiplied by alpha
const covered = (a, k) => { let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] * k > .5) n++; return n / (a.length / 4); };
function half(a, W, H) { const w = Math.max(1, W >> 1), h = Math.max(1, H >> 1), sx = W / w, sy = H / h, o = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { let s = 0; for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) s += a[((y * sy + j) * W + x * sx + i) * 4 + c]; o[(y * w + x) * 4 + c] = s / (sx * sy); } return o; }
function tuftArray(renderer, W) { const H = W / 2, n = Math.log2(W) + 1, lv = [...Array(n)].map((_, i) => new Uint8Array(Math.max(1, W >> i) * Math.max(1, H >> i) * 4 * LAYERS));
  for (let l = 0; l < LAYERS; l++) { let a = paint(l, W, H), w = W, h = H; const want = covered(a, 1); let mean = [0, 0, 0, 1e-6]; for (let i = 0; i < a.length; i++) mean[i & 3] += a[i];
    for (let m = 0; m < n; m++) { if (m) { a = half(a, w, h); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } let lo = .5, hi = 9; for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2; covered(a, k) < want ? lo = k : hi = k; } const k = m ? Math.min(hi, 6) : 1, o = w * h * 4 * l, d = lv[m];
      for (let i = 0; i < w * h; i++) { const q = a[i * 4 + 3], e = q + .004; for (let c = 0; c < 3; c++) d[o + i * 4 + c] = 255 * Math.min(1, (a[i * 4 + c] + .004 * mean[c] / mean[3]) / e); d[o + i * 4 + 3] = 255 * Math.min(1, q * k); } } }
  const t = new THREE.DataArrayTexture(lv[0], W, H, LAYERS); t.format = THREE.RGBAFormat; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.needsUpdate = true;
  renderer.initTexture(t); const g = renderer.getContext(), id = renderer.properties.get(t).__webglTexture; renderer.state.bindTexture(g.TEXTURE_2D_ARRAY, id); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
  for (let m = 1; m < n; m++) g.texSubImage3D(g.TEXTURE_2D_ARRAY, m, 0, 0, 0, Math.max(1, W >> m), Math.max(1, H >> m), LAYERS, g.RGBA, g.UNSIGNED_BYTE, lv[m]); renderer.state.unbindTexture(); return t; }
const debugPaint = paint;

/* ============ Grass drawing ================================================================================================= */
const f = v => { const s = String(v); return s.includes('.') ? s : s + '.'; };
const SPECIES_GLSL = `#define NS ${NSGrassSpecies}
uniform vec4 uS0[NS],uS1[NS],uS2[NS],uS3[NS],uS4[NS]; uniform vec3 uJ0[NS]; // uJ0: July's tip
float greenOf(vec3 c){ return uSeason>.5?smoothstep(.86,1.2,c.g/max(c.r,1e-4)):0.; } // a tuft that stayed green
`;
// Placement: one texel per tuft, drawn into a shared sheet only when a ring steps to new ground (or the sun or season moves). Everything here stands still; wind and clouds are read later.
const PLACE_FRAG = `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
uniform vec2 uOrg, uAt; uniform float uCell, uRing, uPull, uFill;
const float MIX[${11 * NSGrassSpecies}]=float[${11 * NSGrassSpecies}](${MIX.map(r => r.slice(0, NSGrassSpecies).map(f).join(',')).join(',')});
const float COVER[11]=float[11](${MIX.map(r => f(r[NSGrassSpecies])).join(',')});
const float BUNCH=1.45;
// nearest clump centre: xy centre, z distance / size, w hash
vec4 bunch(vec2 p){ vec2 q=p/BUNCH, b=floor(q); vec4 r=vec4(0,0,9,0); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=b+vec2(i,j), k=h22(c+17.3); vec2 s=c+.12+.76*k; float d=length(q-s)*(1.25-.5*k.x); if(d<r.z) r=vec4(s*BUNCH,d,h12(c+3.7)); } return r; }
float swell(vec2 p){ return vn(p*.115+4.)*.6+vn(p*.036+40.)*.4; } // rise and fall of the canopy top
void main(){
  vec2 id=floor(gl_FragCoord.xy)-uAt+uOrg, p=(id+.5)*uCell; float hc=h12(id+uRing*71.);
  Fld F=fld(p); vec3 wk=fWork(p); float crop=0.; if(wk.x>.5&&wk.x<10.){ F.pasture*=1.-smoothstep(-2.,0.,wk.z); if(cropEdge(p,wk.z)>0.) crop=wk.x; } // a farmer's field: what is sown grows here and nothing else
  { vec4 rA,rB; if(road(p,rA,rB)){ F.wear=max(mix(F.wear,rB.x,smoothstep(.01,.05,rB.x)),gTK.y*(.34+.4*smoothstep(.45,.75,F.wet))); F.h+=rA.x; } } // beside and between wheel ruts the grass follows the road's own fine picture
  vec3 fs=fS(p); vec3 gn=vec3(fs.y,sqrt(max(.01,1.-dot(fs.yz,fs.yz))),fs.z);
  float r[11]; communities(F,r); float lawn=smoothstep(.82,.97,F.pasture), dune=smoothstep(.45,.8,F.sand); // lawn: mown city turf only; 0 in all open country
  vec4 bn=uRing<1.5?bunch(p):vec4(p,.25,hc); vec2 bp=bn.xy;
  // species: strongest of share x drifting patches x luck of the clump
  float best=0.,cov=0.; int sp=0; for(int c=0;c<11;c++) cov+=r[c]*COVER[c];
  for(int s=0;s<${WILD};s++){ float w=0.; for(int c=0;c<11;c++) w+=r[c]*MIX[c*NS+s]; if(s==13) w=(r[0]+.25*r[1])*dune; if(w<=.002||lawn>.5&&s!=11) continue; float fs=float(s);
    float pat=vn(bp*.031+fs*37.1)*.65+vn(bp*.13+fs*11.7)*.35; w*=.12+pat*pat*3.2; w*=.45+h12(bp*7.13+fs*5.1); if(w>best){ best=w; sp=s; } }
  if(best<=0.) cov=0.;
  bool sown=crop>1.5&&crop<4.5; if(sown){ sp=crop<2.5?14:crop<3.5?15:16; best=1.; }
  cov=mix(cov,mix(cov,.62,r[0]*.7)*(1.-(1.-smoothstep(3.,8.,F.wl))*(1.-smoothstep(45.,130.,F.wd)))*mix(1.,smoothstep(.40,.62,vn(p*.045+70.)*.7+vn(p*.17+4.)*.3),r[0]),dune); if(sown) cov=1.; // beach grass on the sand stands in colonies, the swept beach is bare
  vec4 S0=uS0[sp],S1=uS1[sp],S2=uS2[sp],S3=uS3[sp]; if(!sown){ float lk=coverLush(r,p); S0.rgb=mix(S0.rgb,uJ0[sp],lk); S1.w*=1.-.7*lk; } // green where it is wet or shaded
  float bh=bn.w, sw=swell(p);
  float H=S0.w*(.7+.55*bh)*mix(.74+.7*smoothstep(.1,.9,sw),1.,sp>9&&sp<13?.45:sown?.82:0.); if(crop==1.) H*=.55; // weeds between the corn
  // grazed pasture: cropped lawn between rough uneaten tufts
  float graze=F.pasture*smoothstep(.35,.6,vn(p*.21+3.)*.7+vn(p*.9)*.3); H*=mix(1.,mix(1.9,.95,graze),F.pasture); H=mix(H,.25*(.88+.24*bh),lawn);
  // gaps between bunches
  float shade0; float dens=cov*S3.w; if(uRing<1.5) dens*=mix(1.,smoothstep(.78,.36,bn.z),S2.z*.85); dens*=.72+.55*vn(p*.4+9.);
  float bare=smoothstep(.62,.8,vn(p*.16+77.)*.6+vn(p*.55+13.)*.4); H*=1.-bare*(sown?.10:.38)*(1.-lawn);
  dens=mix(dens,cov*S3.w,(uPull>.47?max(uFill,.85):uFill)*(1.-.75*smoothstep(.1,.6,F.canopy))); shade0=smoothstep(.1,.6,F.canopy); dens=mix(dens,1.,lawn*(1.-.5*shade0)); // fewer blades leave more gaps, so close some
  // water, wear
  float dep=F.wd<0.?F.wl-F.h:-1.; dens*=1.-smoothstep(.05,.45,dep);
  float wn=F.wear+(vn(p*1.3)-.5)*.25*step(.02,F.wear)*(1.-.4*lawn); vec2 away=vec2(0);
  if(F.wear>.01&&uRing<2.5){ away=vec2(fB(p-vec2(1,0)).w-fB(p+vec2(1,0)).w,fB(p-vec2(0,1)).w-fB(p+vec2(0,1)).w)*.9; }
  float rim=lawn*smoothstep(.25,.55,length(away)); // beside a walk the turf stays full to the slab and creeps a few uneven inches over it
  dens*=1.-mix(smoothstep(.32,.66,wn),smoothstep(.50,.58,F.wear+RIMN(p)),rim); H*=1.-mix(.6,.35,lawn)*smoothstep(.05,.5,wn)*(1.-rim);
  float z=F.h+H; float sun=fs.x*dapple(p,z,F.canopy);
  // neighbouring clumps and swells towards the sun shade this one
  vec2 sd=normalize(vec2(uSunDir.x,-uSunDir.z)+1e-4); float low=1.-smoothstep(.1,.75,uSunDir.y); vec2 ps=p+sd*(1.1+1.6*low);
  float up=S0.w*((uRing<1.5?bunch(ps).w-bh:h12(floor(ps/uCell)+uRing*71.)-hc)*.45+(swell(ps+sd*2.)-sw)*1.5);
  float shade=1.-(.5+.38*low)*smoothstep(-.12,.45,up);
  // tint: broad drifts, clump, tuft. Kept gentle; hue moves yellow<->blue-green more than brightness
  vec2 cp=coverPatch(p); float tb=bh-.5, wild=sown?.25:1.-.65*F.pasture; vec3 tc=S0.rgb*mix(vec3(1),cp.x>0.?vec3(.84,.97,1.04):vec3(1.18,1.05,.96),abs(cp.x)*.85*wild)*(1.+.26*cp.y*wild); tc=mix(tc,vec3(dot(tc,vec3(.3,.6,.1))),.10);
  // pull towards the ground's own far colour, a little near, nearly all the way out
  tc=mix(tc,(sown?cropColor(crop):coverColorR(r,p))*1.35,uPull); tc*=mix(vec3(1),vec3(1.+tb*.26,1.+tb*.16,1.-tb*.1)*(1.+(hc-.5)*.10),1.-.7*uPull);
  float blot=smoothstep(.3,.7,vn(p*.24+61.)*.6+vn(p*.62+23.)*.4); tc*=mix(vec3(1),mix(vec3(.74,.80,.86),vec3(1.12,1.15,1.02),mix(blot,.6,lawn*.8)),(1.-.8*uPull*uPull)*(1.-.5*F.pasture)); shade=max(shade*mix(.8,1.,blot),.5); shade=mix(shade,1.,max(uPull*uPull*.85,shade0*.7)); H*=mix(mix(.82,1.08,blot),1.,lawn);
  float straw=clamp(S1.w*(.4+1.3*vn(p*.21+21.))*(.6+.8*bh)+smoothstep(.1,.5,F.wear)*(.25+.35*lawn)*(1.-rim),0.,.85); straw*=(1.-rim)*(1.-.8*lawn*(1.-smoothstep(.1,.4,F.wear)));
  float an=bh*6.2832; vec2 face=vec2(cos(an),sin(an))*.22*(1.-S2.z*.4); face+=away*mix(1.1,-1.6,lawn); // the turf of a lawn creeps out over the edge of the walk
  if(dens<.02) dens=0.;
  float up_=0.; if(rim>.01&&F.wear>.1){ for(int i=0;i<4;i++){ float a=float(i)*1.5708; up_=max(up_,fA(p+vec2(cos(a),sin(a))*1.6).x-F.h); } up_=min(up_+.08,.6)*rim; } // the slab lies on lowered ground: turf over it stands as high as the lawn beside it
  o0=vec4(F.h+up_,-gn.x/gn.y,gn.z/gn.y,dens); o1=vec4(p-bp,H,sun); o2=vec4(face,float(sp)+.98*bh,shade); tc*=mix(vec3(1.),vec3(1.02,.98,.92),smoothstep(.35,.8,F.pasture)); o3=vec4(tc,straw+floor(F.canopy*7.99)+(lawn>.5||F.pasture>.5&&H<.62?8.:0.)); // grazed or mown short: fine turf, never painted cards, which look like slabs
}`;
// Wind and cloud shadows only drift, so each is drawn once as a patch of still air around the eye and slid along; drawn again when the eye nears its rim.
const WIND_FRAG = `uniform vec2 uC; uniform vec2 uSz; void main(){ gl_FragColor=vec4(windAt(uC+(gl_FragCoord.xy-.5*uSz.x)*uSz.y),0.,1.); }`;
const CLOUD_FRAG = `uniform vec2 uC; uniform vec2 uSz; void main(){ gl_FragColor=vec4(cloudShade(uC+(gl_FragCoord.xy-.5*uSz.x)*uSz.y)); }`;
// Shared by blades and flowering stems: fetch the tuft, bend, light. Map axes (x east, y north, z up) relative to the camera, turned to three.js axes at the end.
const TUFT_GLSL = `
attribute vec4 aT; // tile: sheet cell xy, ring
uniform highp sampler2D uT0,uT1,uT2,uT3,uWT,uCT; uniform vec4 uWO,uCO,uR[6],uFd[6]; uniform float uPx,uWs,uWide[6]; uniform vec4 uPush[4]; uniform mat4 uVP;
vec4 T0,T1,T2,T3; ivec2 cell; vec2 org; float uCell,uRing,lod,canopy,lawnT; float gTr=1.; // lawnT 1 = mown lawn; gTr = light through the leaves
float gh(ivec2 c){ return texelFetch(uT0,c,0).x; }
float groundZ(vec2 off){ if(uRing<2.5) return T0.x+dot(off,T0.yz); vec2 q=off/uCell, b=floor(q), f=q-b; ivec2 c=cell+ivec2(b); return mix(mix(gh(c),gh(c+ivec2(1,0)),f.x),mix(gh(c+ivec2(0,1)),gh(c+ivec2(1,1)),f.x),f.y); }
bool tuft(ivec2 m){ int r=int(aT.z); uRing=aT.z; uCell=uR[r].z; cell=ivec2(aT.xy)+m; T0=texelFetch(uT0,cell,0); if(T0.w<=0.) return false;
  org=uR[r].xy+(vec2(cell)+.5)*uCell; float d=length(vec3(org,(T0.x-uCam.y)*.45)); vec4 f=uFd[r]; lod=smoothstep(f.x,f.y,d)*(1.-smoothstep(f.z,f.w,d)); if(lod<=0.) return false;
  T1=texelFetch(uT1,cell,0); T2=texelFetch(uT2,cell,0); T3=texelFetch(uT3,cell,0); canopy=floor(T3.w); lawnT=step(7.5,canopy); canopy=(canopy-8.*lawnT)/7.; T3.w=fract(T3.w); gTr=1.-.7*lawnT; return true; }
// lean by the wind (camera-relative place), z = how strong this gust is, 0 lull .. 1 front
vec3 windHere(vec2 q){ vec2 u=(q-uWO.xy)*uWO.z; float k=1.-smoothstep(.40,.48,max(abs(u.x),abs(u.y))); vec2 w=mix(uWO.w*uWind,texture2D(uWT,u+.5).xy*uWs,k); return vec3(w,clamp((length(w)/max(uWs,.01)-.5)/.75,0.,1.)); }
#ifdef SKY_SHADE
float cloudHere(vec2 q){ return cloudShade(q+vec2(uCam.x,-uCam.z)); }
#else
float cloudHere(vec2 q){ return uClouds>0.?texture2D(uCT,(q-uCO.xy)*uCO.z+.5).x:1.; }
#endif
// keep leaves off the lens: nothing comes within about a foot and a half of the eye
float lens(float L,vec2 root){ return min(L,max(uCam.y-T0.x-1.5+1.7*max(length(root)-1.5,0.),.2)); }
vec3 grassLight(vec3 al,vec3 tr,vec3 n,vec3 wp,float ao,float sh){ vec3 h=normalize(normalize(uCam-wp)+uSunDir); al*=vec3(.98,.99,.80); if(uWet+uFrost+uSnow>0.){ al=weatherGrass(al,wp,1.); tr*=litThru(); } return max(bareLight(al,tr,n,wp,ao,sh)-uSunCol*pow(max(dot(n,h),0.),26.)*.075*sh*ao,0.); } // grass is less shiny than broad leaves
// The whole field is lit as one soft body: every blade and card takes the light of the tuft it stands in, exactly as the ground shader lights its far grass. t = 0 deep in the tuft, 1 at the tips.
vec3 bodyN(vec3 tn,vec3 V,vec3 dome,float gust){ return normalize(tn*.75+normalize(vec3(V.xy,1e-3))*.6+dome+vec3(uWind*.02*gust,0.)); }
vec3 bodyLight(vec3 al,vec3 n,vec3 wp,float t,float sh,float near){ vec3 a=al*mix(.42-.12*near,1.38,t), tr=a*mix(vec3(1.05,1.05,.6),vec3(1.22,1.22,.42),near)*gTr; if(uWet+uFrost+uSnow>0.){ a=weatherGrass(a,wp,t); tr*=litThru(); } return bareLight(a,tr,n,wp,mix(.45,1.,t),sh*mix(.55-.15*near,1.,t))-uSunCol*pow(max(dot(n,normalize(normalize(uCam-wp)+uSunDir)),0.),26.)*.08*sh*near; }
vec3 m2t(vec3 v){ return vec3(v.x,v.z,-v.y); }
vec2 pushAt(vec2 p){ vec2 b=vec2(0); for(int i=0;i<4;i++){ if(uPush[i].w<=0.) continue; vec2 d=p-uPush[i].xy; float l=length(d); b+=d/max(l,.05)*uPush[i].w*(1.-smoothstep(0.,uPush[i].z,l)); } return b; }
// circular arc of fixed length L: bend vector b (radians) says which way and how far
void arc(vec2 b,float L,float t,out vec3 pos,out vec3 tan_,out vec2 az){ float a=length(b); az=a>1e-4?b/a:vec2(1,0); a=max(a/(1.+.16*a*a*.5),.02); float a0=a*.16,a1=a*1.05,q=a0+a1*t; pos=vec3(az*(cos(a0)-cos(q)),sin(q)-sin(a0))*(L/a1); tan_=vec3(az*sin(q),cos(q)); }
`;
const BLADE_VERT = `
#ifdef TURF
const bool turf=true;
#else
const bool turf=false;
#endif
attribute vec4 aB; attribute vec3 aV; // aB root offset 0..1 xy, two randoms. aV: t, side, blade number
varying vec3 vC; varying vec2 vU;
void main(){ gl_Position=vec4(2.,2.,2.,1.); vC=vec3(0); vU=vec2(0); int tm=gl_InstanceID%(TILE*TILE); if(!tuft(ivec2(tm%TILE,tm/TILE))) return; if(turf?lawnT<.5&&aT.w<.5:lawnT>.5) return; // a mown lawn is always fine turf blades
  vec2 wc=floor((org+uCam.xz*vec2(1,-1))/uCell); vec2 hh=h22(wc+uRing*19.); float r1=fract(aB.z+hh.x*7.), r2=fract(aB.w+hh.y*5.), r3=fract(r1*13.7+r2*5.3), r4=fract(r2*31.1+r1*3.1);
  float ex=clamp((T0.w-r1*.92)/.12,0.,1.)*clamp((lod*1.25-r2)/.25,0.,1.); if(ex<=0.) return;
  int s=int(T2.z); bool sod=s>9&&s<13; float bh=fract(T2.z); vec4 S0=uS0[s],S1=uS1[s],S2=uS2[s];
  vec2 off=fract(aB.xy+hh+.3*h22(wc+aV.z*17.31))-.5; if(uRing>1.5&&uRing<2.5) off*=mix(1.15,.8,S2.z); else off*=uRing>2.5?1.9:1.3; off*=uCell;
  vec2 root=org+off; float t=aV.x, dist=length(vec3(root,T0.x-uCam.y));
  // litter and thatch lie flat at the foot; dead standing blades mixed in
  float litter=uRing<1.5?step(r3,.13*smoothstep(.6,1.2,T1.z)):0., dead=max(litter,step(r4,T3.w));
  vec3 W3=windHere(org); vec2 W2=W3.xy; float wl=length(W2);
  float L=T1.z*(.52+.62*fract(r1*5.7+r2))*ex; L=mix(L,min(L,.9)*.7,litter)*(1.-.15*dead); L=lens(L,root);
  vec2 o=uRing<1.5?(T1.xy+off)/1.45:off/uCell*.9; float an=(r2*7.+hh.x)*6.2832;
  vec2 bd=vec2(cos(an),sin(an)), b=o*S2.w*1.7+T2.xy+uWind*(.1/max(length(uWind),.1))+bd*S2.y*(.25+.75*r3)*(1.-.35*dead)+bd*litter*3.+bd*.5*smoothstep(1.,.3,T1.z);
  vec2 wp=root+uCam.xz*vec2(1,-1); // the wind bends long soft blades most; light shiver on top
  float flex=2.6*clamp(T1.z*.42,.35,1.25)*(1.-.6*litter)*(.75+.5*r1); b+=W2*flex;
  if(uRing<2.5) b+=(bd.yx*sin(uTime*(2.6+2.2*r1)+r2*40.)+W2.yx*vec2(-1,1)*sin(uTime*1.7+r1*20.))*(.03+.22*wl)*(1.-.8*litter);
  if(uRing<1.5) b+=pushAt(wp);
  vec3 q,tg; vec2 az; arc(b,L,t,q,tg,az);
  float gz=groundZ(off)-uCam.y; vec3 pr=vec3(root,gz-.03);
  vec3 P=pr+q; vec3 V=normalize(-P);
  float tw=(r3-.5)*1.6*(.4+t); vec3 sd=vec3(-az.y,az.x,0.); sd=sd*cos(tw)+cross(tg,sd)*sin(tw); vec3 sv=cross(tg,V); float sl=length(sv); sv=sl>.05?sv/sl:sd; if(dot(sv,sd)<0.) sv=-sv;
  sd=normalize(mix(sd,sv,mix(.3,1.,smoothstep(3.,45.,dist))));
  float W=(.0098*S2.x*(.7+.6*r4)*(sod?(turf?.9:1.5):mix(.55,1.,smoothstep(.4,1.8,T1.z)))+dist*uPx*((uRing>2.5?.42+.12*uRing:.6+.1*uRing)+(uRing>2.5?.25*(uRing-2.)*smoothstep(1.6,.3,T1.z):turf&&uRing>.5?.4:0.)))*uWide[int(uRing)]*sqrt(ex); W=min(W,.03+.13*T1.z)*(1.-.4*lawnT); // half width; never thinner than about a pixel
  float pf=t<.4?mix(.72,1.,t/.4):1.-pow((t-.4)/.6,1.8); P+=sd*(aV.y*W*pf);
  gl_Position=uVP*vec4(m2t(P),1.);
  vec3 tn=normalize(vec3(-T0.yz,1.)); float near=1.-smoothstep(12.,60.,dist), gust=W3.z*uWs*4.;
  vec3 dome=vec3((uRing<1.5?(T1.xy+off)/1.45:off/uCell)*.55,0.)+sd*(aV.y*.16+(r3-.5)*.22);
  float zr=clamp(q.z/max(T1.z*.75,.15),0.,1.); zr=mix(zr,t,smoothstep(1.2,.4,T1.z)*.7); float tl=mix(pow(zr,1.25),.42+.58*t,lawnT)*(.84+.24*r3), sh=T1.w*cloudHere(org)*T2.w;
  vec3 al=T3.rgb/1.35*(.93+.14*r4); al=mix(al,mix(vec3(.30,.235,.105),vec3(.20,.15,.075),r1),dead*mix(.75,.45,litter)); al=mix(al,al*vec3(1.35,1.08,.75),smoothstep(.75,1.,t)*step(.65,r2)*.35);
  al*=1.+.9*max(W3.z-.3,0.)*smoothstep(.02,.16,uWs)*t; // gust fronts cross the field as paler bands
  vec3 wP=m2t(P)+uCam; vC=bodyLight(al,m2t(bodyN(tn,V,dome,gust)),wP,tl,sh,near); if(uRing>.5) vC=airFog(vC,wP); vU=vec2(aV.y,t);
}`;
const BLADE_FRAG = `varying vec3 vC; varying vec2 vU; 
void main(){ vec3 c=vC;
#ifdef NEAR
  c*=1.03-.10*smoothstep(.35,0.,abs(vU.x))+.05*sin(vU.x*9.);
#endif
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// Flowering stems. aB: root offset, two randoms. aV: x along (0..1), y side, z part number (0 = stem, k = spikelet)
const HEAD_VERT = `
attribute vec4 aB; attribute vec3 aV; attribute vec2 aK; // aK: place along the head 0..1, golden-angle turn
varying vec3 vC; varying vec2 vU;
void main(){ gl_Position=vec4(2.,2.,2.,1.); vC=vec3(0); vU=vec2(0); int hn=TILE/2, tm=gl_InstanceID%(hn*hn); ivec2 mb=ivec2(tm%hn,tm/hn); { vec4 R=uR[int(aT.z)]; vec2 bk=floor(((aT.xy+vec2(mb*2)+.5)*R.z+R.xy+uCam.xz*vec2(1,-1))/R.z*.5); mb=mb*2+ivec2(step(.5,h22(bk+aB.w*91.+3.3))); } if(!tuft(mb)) return; // one stem place per block of 2 x 2 tufts
  vec2 wc=floor((org+uCam.xz*vec2(1,-1))/uCell); vec2 hh=h22(wc+uRing*23.+5.); float r1=fract(aB.z+hh.x*7.), r2=fract(aB.w+hh.y*5.), r3=fract(r1*13.7+r2*5.3);
  int s=int(T2.z); float bh=fract(T2.z); vec4 S0=uS0[s],S3=uS3[s],S4=uS4[s];
  vec2 W2=windHere(org).xy; float wl=length(W2); float keep=S3.y*(1.-.65*greenOf(T3.rgb))*.7*HEADK*(1.-lawnT)*smoothstep(.1,.6,T0.w)*(.35+1.3*bh)*(1.-.75*canopy); float ex=clamp((keep-r1)/.1,0.,1.)*clamp((lod*1.25-r2)/.25,0.,1.); if(ex<=0.) return;
  vec2 off=(fract(aB.xy+hh)-.5)*uCell*1.2, root=org+off, wp=root+uCam.xz*vec2(1,-1);
  float vig=clamp(T1.z/max(S0.w,.1),.15,1.4), L=S3.x*(.72+.45*r3)*mix(.45,1.,clamp(vig,0.,1.))*ex, dist=length(vec3(root,T0.x-uCam.y)); L=lens(L,root);
  float an=r2*44.; vec2 bd=vec2(cos(an),sin(an)); int ty=int(S3.z+.5);
  vec2 b=(uRing<1.5?(T1.xy+off)/1.45:off/uCell)*.35+T2.xy*.6+bd*(.12+.16*r3)+W2*1.25*(.7+.3*r1)+(bd*sin(uTime*(1.7+r1)+r2*30.)+W2*sin(uTime*2.3+r1*30.)*.5)*(.02+.16*wl); if(uRing<1.5) b+=pushAt(wp)*.8;
  if(ty==3) b+=bd*.25;
  float hl=S4.w*(.75+.5*r2), part=aV.z, t=part<.5?aV.x:1.; vec3 q,tg; vec2 az; arc(b,L,t,q,tg,az);
  vec3 P=vec3(root,groundZ(off)-uCam.y-.03)+q; float px=dist*uPx*.75; vec3 V=normalize(-P), col; float zr=1.;
  if(part<.5){ vec3 sd=cross(tg,V); sd/=max(length(sd),.05); P+=sd*aV.y*max(.0055,px*(uRing>1.5?.55:.8))*(1.-.4*t); zr=q.z/max(T1.z*.8,.2); col=mix(uS1[s].rgb*1.2,s==0?vec3(.23,.085,.045):mix(S0.rgb,S4.rgb,.45),smoothstep(.2,.8,t)); }
  else { // spikelets by kind of head
    float k=aK.x, g=aK.y*6.2832+r1*9.; vec3 e1=normalize(cross(tg,vec3(.3,.9,.1))), e2=cross(tg,e1), ra=e1*cos(g)+e2*sin(g), dir; float len,w;
    if(ty==0){ float fi=floor(aK.y*3.); g=fi*2.1+r1*9.; ra=e1*cos(g)+e2*sin(g); dir=normalize(tg+ra*(fi<.5?.08:.42)); P+=dir*k*hl; len=hl*.2; w=.0065; dir=normalize(dir+(e1*sin(k*40.)+e2*cos(k*40.))*.12); }
    else if(ty==1){ float R=.045*sin(3.1416*min(k*.9+.12,1.)); P+=tg*k*hl+ra*R*.6; dir=normalize(tg*1.3+ra*.55); len=hl*.15; w=.007; }
    else if(ty==2){ float R=hl*.30*(1.-k*.85); dir=normalize(tg*.75+ra*.8); P+=tg*k*hl*.85; len=R*1.25+.05; w=.0035; }
    else if(ty==3){ dir=normalize(tg*.9+ra*.35+vec3(az*.7,-.5)*(k)); P+=tg*k*hl*.45; len=hl*.75; w=.003;  }
    else { P+=tg*k*hl+ra*.012; dir=normalize(tg+ra*.28); len=max(hl*.14,.035); w=.0065; }
    vec3 sd=cross(dir,V); sd/=max(length(sd),.05); P+=dir*len*aV.x*ex+sd*aV.y*max(w,px*(uRing<.5?.6:uRing<1.5?.75:1.))*ex; col=S4.rgb*vec3(.72,.70,.62)*(.75+.5*fract(aK.y*7.+r2)); }
  gl_Position=uVP*vec4(m2t(P),1.);
  vec3 n=normalize(V*.6+vec3(0,0,.6)); float ao=mix(.2,1.,clamp(zr,0.,1.)); vec3 wP=m2t(P)+uCam;
  vC=airFog(grassLight(col*.85,col*vec3(1.2,1.0,.65),m2t(n),wP,ao,T1.w*cloudHere(org)*mix(.3,1.,clamp(zr*1.2-.1,0.,1.))),wP); vU=vec2(0,1);
}`;

// Painted tufts. aB: random numbers and card number; aV: x -1..1 across, y 0..1 up. The card turns with the eye but stands a little askew, and lies back when seen from above, so neither edges nor crosses show.
const CARD_VERT = `
#ifdef STRIP
#define TF .6
#define RO .5
#else
#define TF .3
#define RO 3.
#endif
attribute vec4 aB; attribute vec3 aV; varying vec3 vLo,vHi,vAir,vT; varying vec4 vU; varying vec3 vDry;
void main(){ gl_Position=vec4(2.,2.,2.,1.); vLo=vHi=vAir=vT=vDry=vec3(0); vU=vec4(0); int tm=gl_InstanceID%(TILE*TILE); if(!tuft(ivec2(tm%TILE,tm/TILE))||lawnT>.5) return;
  vec2 wc=floor((org+uCam.xz*vec2(1,-1))/uCell), hh=h22(wc+uRing*19.+aB.w*7.7); float r1=fract(aB.x+hh.x), r2=fract(aB.y+hh.y), r3=fract(r1*13.7+r2*5.3), r4=fract(r2*31.1+r1*3.1);
  float ex=clamp((T0.w-r1*.8)/.12,0.,1.)*clamp((lod*1.3-r2)/.3,0.,1.); if(ex<=0.) return; int s=int(T2.z); float bh=fract(T2.z); bool sod=s>9&&s<13; vec4 S2=uS2[s];
  vec2 off=(fract(aB.xy+hh.yx*3.1)-.5)*uCell*1.15, root=org+off; float dist=length(vec3(root,T0.x-uCam.y)); vec3 V0=normalize(vec3(-root,uCam.y-T0.x-T1.z*.5));
#ifdef STRIP
  ex*=1.-smoothstep(.16,.42,V0.z); // from the air the ground's own far grass takes over
#else
  ex*=1.-.85*smoothstep(72.,104.,dist)*smoothstep(.3,.6,V0.z);
#endif
  if(ex<=.02) return; float L=T1.z*(.88+.56*r3)*mix(.25,1.,ex); L=lens(L,root); float wd=uWide[int(uRing)]*uCell*(.7+.6*r4)*mix(.5,1.,ex);
#ifdef STRIP
  float ly=sod&&T1.z<1.?4.:r3<.5?5.:6., u0=r1>.5?0.:1., uw=1.-2.*u0; L*=1.08;
#else
  float ly=sod?4.:r4<uS3[s].y*1.6?2.:S2.y>1.2?3.:r3<.5?0.:1., uw=.5, u0=r1>.5?0.:.5; wd=clamp(wd,L*.62,max(L*1.9,uCell*1.5)); if(sod){ u0=0.; uw=1.; wd*=1.4; } 
#endif
  float side=r3>.5?1.:-1.;
  if(ly<4.) { u0+=side<0.?uw:0.; uw*=side; }
  vec2 fh=normalize(V0.xy+1e-4); float an=(hh.x-.5)*1.25; fh=mat2(cos(an),sin(an),-sin(an),cos(an))*fh; vec2 rt=vec2(-fh.y,fh.x);
  float el=asin(clamp(V0.z,0.,1.)), top=smoothstep(.2,.9,el), ro=(r2-.5)*RO*smoothstep(.2,.8,el); el*=.72; vec3 up=vec3(-fh*sin(el),cos(el)), rr=vec3(rt,0.)*cos(ro)+up*sin(ro); up=up*cos(ro)-vec3(rt,0.)*sin(ro); // seen from above, tufts fan out every way
  vec3 W3=windHere(org); vec2 W2=W3.xy; float wl=length(W2), t=aV.y; 
  vec2 o=uRing<1.5?(T1.xy+off)/1.45:off/uCell*.5; vec2 b=o*S2.w*.5+T2.xy*.8+W2*(3.*clamp(T1.z*.42,.35,1.2))+(W2*sin(uTime*(1.6+r1)+r2*30.)+W2.yx*vec2(-1,1)*sin(uTime*2.3+r1*20.))*.3; float bl=length(b); b*=1./(1.+.45*bl);
  vec3 xo=rr*(aV.x*wd*.5); vec3 P=vec3(root,groundZ(off+xo.xy)-uCam.y-.04-.03*L+.25*abs(sin(ro))*L)+xo+up*t*L+vec3(b*t*t*L,-.35*dot(b,b)*t*t*L);
  gl_Position=uVP*vec4(m2t(P),1.); vU=vec4(u0+uw*(aV.x*.5+.5),t,ly,0.);
  vec3 tn=normalize(vec3(-T0.yz,1.)), V=normalize(-P); float near=1.-smoothstep(12.,60.,dist), nr2=1.-smoothstep(40.,160.,dist);
  vec3 n=m2t(bodyN(tn,V,(rr*aV.x*.35+vec3(o*.5,0.))*nr2,W3.z*uWs*4.)); float sh=T1.w*cloudHere(org)*T2.w;
  vec3 al=T3.rgb/1.35*(1.+(r4-.5)*.12*nr2)*(1.+1.15*max(W3.z-.3,0.)*smoothstep(.02,.16,uWs)); vec3 wP=m2t(P)+uCam;
  vLo=bodyLight(al,n,wP,TF*top,sh,near); vHi=bodyLight(al,n,wP,1.,sh,near); vAir=airFog(vec3(0),wP); vT=max(airFog(vec3(1),wP)-vAir,0.);
  vDry=mix(vec3(1),vec3(1.7,1.22,.8),clamp(.25+T3.w*1.3,0.,1.)); vU.w=ly==2.||ly>4.5&&ly<6.5?clamp(uS3[s].y*3.,.25,1.):0.; if(ly==2.) vU.w=1.; vU.w+=2.*floor(top*7.99);
}`;
const CARD_FRAG = `
#ifdef STRIP
#define LB .1
#else
#define LB 0.
#endif
precision highp sampler2DArray; uniform sampler2DArray uTuft; varying vec3 vLo,vHi,vAir,vT; varying vec4 vU; varying vec3 vDry;
void main(){ vec2 dx=dFdx(vU.xy)*vec2(TW,TW*.5), dy=dFdy(vU.xy)*vec2(TW,TW*.5); float a1=length(vec2(dx.x,dy.x)), a2=length(vec2(dx.y,dy.y));
  vec4 c=textureLod(uTuft,vec3(vU.xy,floor(vU.z+.5)),log2(max(max(a1,a2*.4),.001))-.15+LB*floor(vU.w*.5)); float seed=mod(vU.w,2.); 
#ifdef A2C
  c.a=clamp((c.a-.5)/max(fwidth(c.a),.08)+.5,0.,1.); if(c.a<.04) discard;
#else
  if(c.a<.5) discard;
#endif
  if(c.b*(1.-seed)>.4) discard;
  vec3 k=mix(vLo,vHi,c.r); k*=mix(vec3(1),vDry,c.g); k=mix(k,k*vec3(1.75,1.15,1.1),c.b);
  gl_FragColor=vec4(k*vT+vAir,c.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// Thatch: a flat tangle on the soil under each tuft
const MAT_VERT = `
attribute vec4 aB; attribute vec3 aV; varying vec3 vLo,vHi,vAir,vT; varying vec4 vU; varying vec3 vDry;
void main(){ gl_Position=vec4(2.,2.,2.,1.); vLo=vHi=vAir=vT=vDry=vec3(0); vU=vec4(0); int tm=gl_InstanceID%(TILE*TILE); if(!tuft(ivec2(tm%TILE,tm/TILE))||lawnT>.5) return; float ex=smoothstep(.10,.42,T0.w)*lod*(1.-.7*smoothstep(.1,.6,canopy))*smoothstep(.45,.85,T1.z); { float md=length(vec3(org,T0.x-uCam.y)); ex*=1.-smoothstep(70.,100.,md)*smoothstep(.3,.6,(uCam.y-T0.x)/md); } { vec4 rA,rB; if(road(org+vec2(uCam.x,-uCam.z),rA,rB)) ex*=1.-smoothstep(.12,.36,rB.x); } if(ex<=.05) return; // no thatch lying on a wheel track
  vec2 wc=floor((org+uCam.xz*vec2(1,-1))/uCell), hh=h22(wc+uRing*19.+3.); float an=hh.x*6.283; vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*(aV.xy*vec2(1.,.8))*uCell*MAT*.5*(.8+.4*hh.y)*ex+(hh.yx-.5)*uCell*.6;
  vec3 P=vec3(org+q,groundZ(q)-uCam.y+.03+.05*hh.y+length(org)*.002); gl_Position=uVP*vec4(m2t(P),1.); vU=vec4(aV.xy*.5+.5,7.,0.); float dist=length(P);
  vec3 tn=normalize(vec3(-T0.yz,1.)); vec3 n=m2t(bodyN(tn,normalize(-P),vec3(0),0.)), wP=m2t(P)+uCam; float sh=T1.w*cloudHere(org)*T2.w*(.8+.4*hh.x); float cl=max(smoothstep(2.4,.7,T1.z),smoothstep(.2,.8,-normalize(P).z)*.6); vec3 al=mix(T3.rgb/1.35,vec3(.13,.10,.05),.28*(1.-cl));
   vLo=bodyLight(al,n,wP,mix(.02,.18,cl),sh*mix(.6,1.,cl),0.); vHi=bodyLight(al,n,wP,mix(.6,1.1,cl),sh*mix(.6,1.,cl),0.); vAir=airFog(vec3(0),wP); vT=max(airFog(vec3(1),wP)-vAir,0.); vDry=vec3(1.7,1.25,.8); }`;

/* ============ Grass blades ================================================================================================== */
// Grasses and sedges. (1) Placement: one texel per tuft (ground, species, clump, sun) in one shared sheet, redrawn ring by ring only when a ring steps to new ground or the sun
// or season moves. (2) Wind and cloud shadows: patches of still air drawn once every few seconds and slid along. (3) Instanced draws read those texels; the CPU only passes the tiles in view.
const TGrass = 6; // tufts along one side of a tile (even: stems stand one to a block of 2 x 2)
// Quality knobs, one set per ctx.quality. ring: cell ft, fade in from-to, fade out from-to (ft from the eye), pull = share of the ground's own far colour, then either
// blades (blades per tuft, segments, wide = width x) or painted cards (card = cards per tuft, rows = bends along the height, wide = card width in cells, strip = 1 field strips instead of single tufts).
// turf: tiles of nothing but short sod use these blades. heads: modelled flowering stems, only near. mat: flat thatch on the soil under the tufts, rings and size in cells.
// fill = how far gaps between tufts are closed. tex = width of the painted tufts. wind / cloud: [texels a side, feet per texel]
const QGrass = [
  { rings: [
      { cell: .58, blades: 13, seg: 2, in: [-2, -1], out: [7, 11], wide: .95, pull: .45 },
      { cell: 1.1, card: 2, rows: 2, wide: 2.15, in: [4, 8], out: [26, 38], pull: .55 },
      { cell: 2.2, card: 2, rows: 2, wide: 2.2, in: [25, 37], out: [78, 110], pull: .8 },
      { cell: 5.2, card: 2, rows: 1, wide: 2.3, strip: 1, in: [75, 107], out: [240, 330], pull: .95 },
      { cell: 14, card: 2, rows: 1, wide: 2.2, strip: 1, in: [230, 320], out: [720, 1100], pull: 1 } ],
    turf: [{ rings: [0], blades: 26, seg: 1, wide: 1.2 }, { rings: [1], blades: 34, seg: 1, wide: 1 }], heads: [{ rings: [0, 1], stems: 1, seg: 1, spk: 8 }], mat: { rings: [0, 1, 2], size: 3 }, fill: .6, tex: 256, wind: [192, 6], cloud: [128, 40] },
  { rings: [
      { cell: .5, blades: 15, seg: 2, in: [-2, -1], out: [9, 14], wide: .85, pull: .45 },
      { cell: .85, card: 3, rows: 2, wide: 2.3, in: [5, 9], out: [30, 44], pull: .55 },
      { cell: 1.8, card: 3, rows: 1, wide: 2.3, in: [29, 43], out: [95, 135], pull: .8 },
      { cell: 4.4, card: 3, rows: 1, wide: 2.4, strip: 1, in: [92, 132], out: [280, 380], pull: .95 },
      { cell: 12.5, card: 3, rows: 1, wide: 2.2, strip: 1, in: [270, 370], out: [760, 1080], pull: 1 },
      { cell: 34, card: 3, rows: 1, wide: 1.8, strip: 1, in: [730, 1050], out: [1700, 2600], pull: 1 } ],
    turf: [{ rings: [0], blades: 40, seg: 1, wide: 1 }, { rings: [1], blades: 40, seg: 1, wide: 1 }], heads: [{ rings: [0, 1], stems: 1, seg: 2, spk: 14 }], mat: { rings: [0, 1, 2], size: 3 }, fill: .5, tex: 512, wind: [256, 5], cloud: [192, 40] },
  { rings: [
      { cell: .5, blades: 20, seg: 3, in: [-2, -1], out: [11, 17], wide: .85, pull: .45 },
      { cell: .8, card: 4, rows: 2, wide: 2.4, in: [6, 11], out: [34, 50], pull: .55 },
      { cell: 1.6, card: 4, rows: 1, wide: 2.4, in: [33, 49], out: [105, 150], pull: .8 },
      { cell: 4, card: 4, rows: 1, wide: 2.4, strip: 1, in: [102, 147], out: [300, 410], pull: .95 },
      { cell: 10, card: 4, rows: 1, wide: 2.2, strip: 1, in: [290, 400], out: [900, 1250], pull: 1 },
      { cell: 34, card: 4, rows: 1, wide: 1.8, strip: 1, in: [870, 1220], out: [2600, 4200], pull: 1 } ],
    turf: [{ rings: [0], blades: 44, seg: 2, wide: .85 }, { rings: [1], blades: 44, seg: 1, wide: 1 }], heads: [{ rings: [0], stems: 2, seg: 3, spk: 22 }, { rings: [1], stems: 2, seg: 2, spk: 10 }], mat: { rings: [0, 1, 2], size: 3 }, fill: .4, tex: 512, wind: [320, 4], cloud: [256, 40] },
];
const rnd = s => { const v = Math.sin(s * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
function bladeGeo(n, seg) { const B = [], V = [], ix = []; for (let b = 0; b < n; b++) { const base = V.length / 3, x = (b * .7548777 + .13) % 1, y = (b * .5698403 + .37) % 1, a = (b + .5) / n, c = (b * .618034 + .21) % 1;
    const put = (t, s) => { B.push(x, y, a, c); V.push(t, s, b); }; if (!seg) { put(0, 0); put(.5, -1); put(.5, 1); put(1, 0); ix.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); continue; } for (let i = 0; i < seg; i++) { put(i / seg, -1); put(i / seg, 1); } put(1, 0);
    for (let i = 0; i < seg; i++) { const k = base + i * 2; if (i < seg - 1) ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); else ix.push(k, k + 1, k + 2); } }
  return geo(B, V, null, ix); }
function cardGeo(n, rows) { const B = [], V = [], ix = []; for (let c = 0; c < n; c++) { const b = V.length / 3; for (let j = 0; j <= rows; j++) for (const x of [-1, 1]) { B.push(rnd(c + 1), rnd(c + 21), rnd(c + 41), c); V.push(x, j / rows, c); } for (let j = 0; j < rows; j++) { const k = b + j * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } return geo(B, V, null, ix); }
function headGeo(n, seg, spk) { const B = [], V = [], K = [], ix = []; for (let b = 0; b < n; b++) { const x = (b * .7548777 + .43) % 1, y = (b * .5698403 + .77) % 1, a = (b + .5) / n, c = rnd(b + 3), put = (t, s, p, k, g) => { B.push(x, y, a, c); V.push(t, s, p); K.push(k, g); return V.length / 3 - 1; };
    for (let i = 0; i < seg; i++) { const k = put(i / seg, -1, 0, 0, 0); put(i / seg, 1, 0, 0, 0); put((i + 1) / seg, -1, 0, 0, 0); put((i + 1) / seg, 1, 0, 0, 0); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    for (let i = 0; i < spk; i++) { const s = spk > 1 ? i / (spk - 1) : .3, g = (i * .381966 + .1) % 1; const k = put(0, 0, i + 1, s, g); put(.55, 1, i + 1, s, g); put(.55, -1, i + 1, s, g); put(1.15, 0, i + 1, s, g); ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
  return geo(B, V, K, ix); }
function geo(B, V, K, ix) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('aV', g.attributes.position); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); if (K) g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(ix); g.instanceCount = 0; return g; }


async function createGrass({ scene, env, field, renderer, roads, quality = 2 }) {
  const K = QGrass[Math.max(0, Math.min(2, quality | 0))], pr = 'precision highp float; precision highp int;\n', tri = 'void main(){ gl_Position=vec4(position.xy,0.,1.); }';
  const arr = () => ({ value: Array.from({ length: NSGrassSpecies }, () => new THREE.Vector4()) }), sp = { uS0: arr(), uS1: arr(), uS2: arr(), uS3: arr(), uS4: arr(), uJ0: { value: SPECIESGrassSpecies.map(p => new THREE.Vector3(...p.tip[1])) } }, v4 = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
  const uPush = v4(4), uVP = { value: new THREE.Matrix4() }, uPx = { value: .001 }, uR = v4(6), uFd = v4(6), uWs = { value: 0 }, wide = m => ({ value: Array.from({ length: 6 }, (_, i) => (K.rings[i]?.wide ?? 1) * m) });
  const group = new THREE.Group(); group.name = 'grass'; scene.add(group);
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const still = { uTime: { value: 0 }, uWindRun: { value: new THREE.Vector2() } }; // placement and the wind patches are worked out at time zero
  let W = 0, HT = 0; const rings = K.rings.map((q, i) => { const nt = Math.ceil(q.out[1] / (q.cell * TGrass)) * 2 + 1, M = nt * TGrass, ax = W; W += M; HT = Math.max(HT, M); uFd.value[i].set(q.in[0], q.in[1], q.out[0], q.out[1]);
    return { q, i, nt, M, ax, ox: NaN, oy: NaN, stale: true, kind: new Uint8Array(nt * nt), tiles: 0 }; });
  const sheet = new THREE.WebGLMultipleRenderTargets(W, HT, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); sheet.texture[0].type = THREE.FloatType; sheet.scissorTest = true; // ground height needs the full precision
  const place = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { ...env, ...field.uniforms, ...(roads ? roads.uniforms : {}), ...sp, ...still, uCell: { value: 1 }, uRing: { value: 0 }, uPull: { value: 0 }, uFill: { value: K.fill }, uOrg: { value: new THREE.Vector2() }, uAt: { value: new THREE.Vector2() } }, vertexShader: tri, fragmentShader: pr + ENV_GLSL + FIELD_GLSL + (roads ? ROAD_GLSL : ROAD_NONE) + RULES_GLSL + COVER_GLSL + SPECIES_GLSL + PLACE_FRAG });
  const drift = ([n, ft], frag, speed) => { const rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    return { rt, n, ft, speed, x: NaN, y: NaN, vx: 0, vy: 0, on: -1, u: { value: new THREE.Vector4(0, 0, 1 / (n * ft), .75) }, m: new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...env, ...still, uC: { value: new THREE.Vector2() }, uSz: { value: new THREE.Vector2(n, ft) } }, vertexShader: tri, fragmentShader: pr + ENV_GLSL + frag }) }; };
  const full = { value: new THREE.Vector2(34, 0) }; // the patch holds a full wind; its strength is put on when it is read, so gusting costs nothing
  const wind = drift(K.wind, WIND_FRAG, 1.6), cloud = drift(K.cloud, CLOUD_FRAG, 2.2);
  wind.m.uniforms.uWind = full;
  const U = { ...env, ...sp, ...(roads ? roads.uniforms : {}), uR, uFd, uPush, uVP, uPx, uWs, uWT: { value: wind.rt.texture }, uCT: { value: cloud.rt.texture }, uWO: wind.u, uCO: cloud.u }; sheet.texture.forEach((t, k) => U['uT' + k] = { value: t });
  const tufts = tuftArray(renderer, K.tex), msaa = !!renderer.getContext().getContextAttributes().antialias; U.uTuft = { value: tufts }; U.uDry = { value: new THREE.Vector4() };
  const draws = [], mk = (g, vs, which, kind, w, defines, order, fs = BLADE_FRAG) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(4096), 4, false, kind === 2 ? TGrass * TGrass / 4 : TGrass * TGrass); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', a);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, defines: { TILE: TGrass, ...defines }, uniforms: { ...U, uWide: wide(w) }, vertexShader: ENV_GLSL + SPECIES_GLSL + TUFT_GLSL + vs, fragmentShader: (fs === BLADE_FRAG ? '' : ENV_GLSL) + fs, alphaToCoverage: msaa && fs !== BLADE_FRAG })); m.frustumCulled = false; m.renderOrder = order; group.add(m); draws.push({ m, a, which, kind, n: 0, per: a.meshPerAttribute }); };
  K.rings.forEach((q, i) => q.card ? mk(cardGeo(q.card, q.rows), CARD_VERT, [i], 3, 1, { ...(q.strip ? { STRIP: 1 } : {}), ...(msaa ? { A2C: 1 } : {}), TW: K.tex.toFixed(1) }, i - 9, CARD_FRAG) : mk(bladeGeo(q.blades, q.seg), BLADE_VERT, [i], 0, 1, { NEAR: 1 }, i - 9)); // near to far, before the ground, so hidden pixels cost nothing
  for (const t of K.turf) mk(bladeGeo(t.blades, t.seg), BLADE_VERT, t.rings, 1, t.wide, { TURF: 1 }, t.rings[0] - 8.5);
  for (const h of K.heads) mk(headGeo(h.stems, h.seg, h.spk), HEAD_VERT, h.rings, 2, 1, { HEADK: (4 / h.stems).toFixed(1) }, h.rings[0] - 8.2);
  { const g = geo([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], null, [0, 1, 2, 1, 3, 2]); mk(g, (roads ? ROAD_GLSL : ROAD_NONE) + MAT_VERT, K.mat.rings, 3, 1, { MAT: K.mat.size.toFixed(2), ...(msaa ? { A2C: 1 } : {}), TW: K.tex.toFixed(1) }, 1, CARD_FRAG); }
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3(), CAP = 1024, key = new Float32Array(CAP), tx = new Int16Array(CAP), ty = new Int16Array(CAP), ord = new Int16Array(CAP), cmp = (a, b) => key[a] - key[b];
  const at = { k: 0, l: null }; // ground height; at.l/at.k = where the rest of that point's data lies
  const groundAt = (x, y) => { for (let l = 0; l < 3; l++) { const L = field.lv[l]; if (L.cx === null) continue; const i = Math.floor(x / L.cell), j = Math.floor(y / L.cell); if (l < 2 && (Math.abs(i - L.cx) > N * .45 || Math.abs(j - L.cy) > N * .45)) continue; at.l = L.a.image.data; at.k = ((((j % N) + N) % N) * N + ((i % N) + N) % N) * 4; return at.l[at.k]; } return 0; };
  // what a tile holds: 0 nothing (deep water, open beach), else 1 = tall grass, 2 = nothing but short sod, 4 = mown lawn, 8 = short sod that is not all lawn (added up)
  const kindOf = (x, y, h, far) => { let any = false, sod = !far, lawn = false, tall = false; const g = far ? 4 : 2; for (let j = 0; j <= g; j++) for (let i = 0; i <= g; i++) { const z = groundAt(x + (i / g * 2 - 1) * h, y + (j / g * 2 - 1) * h), a = at.l, k = at.k, b = k + N * N * 4, c = b + N * N * 4;
    if (!(a[b] < 0 && a[b + 1] - z > .6) && !(a[k + 2] > .85 && a[b + 1] < 3 && a[b] < 38)) any = true; const crop = a[c + 2] > 0 && a[c + 2] < 10 && a[c + 3] > -3; if (crop || a[c + 1] < .97 && a[c] < .66) sod = false; if (a[c + 1] > .45 && !crop) lawn = true; if (crop || a[c + 1] < .95) tall = true; } return any ? (sod ? tall ? 10 : 2 : tall ? 1 : 0) + (lawn ? 4 : 0) || 1 : 0; };
  const sun = new THREE.Vector3(), size = new THREE.Vector2(); let ls = -1, turn = 0, passes = 0;
  const pass = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(qs, qc); passes++; };
  // Its working-out programs are the slowest here to build: ask for them all at once and wait, so the first picture does not stop the page (render target set first, because it is part of what a program is made for).
  if (renderer.compileAsync) { const old = renderer.getRenderTarget(), jobs = [[place, sheet], [wind.m, wind.rt], [cloud.m, cloud.rt]].map(([m, rt]) => { quad.material = m; renderer.setRenderTarget(rt); return renderer.compileAsync(qs, qc); }); renderer.setRenderTarget(old); await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 6000))]); }
  function slide(d, cx, cy) { const r = env.uWindRun.value, g = env.uGustDir.value, w = env.uWind.value, l = Math.max(w.length(), .01), dx = w.x / l + g.x * 3, dy = w.y / l + g.y * 3, x = cx - r.x * d.speed, y = cy - r.y * d.speed, c = env.uClouds.value; if (d === cloud && (c <= 0 || env.skTex)) return;
    if (!(Math.abs(x - d.x) < d.n * d.ft * .09 && Math.abs(y - d.y) < d.n * d.ft * .09) || (d === wind ? Math.abs(dx - d.vx) + Math.abs(dy - d.vy) > .15 : Math.abs(c - d.on) > .01)) { d.x = x; d.y = y; d.vx = dx; d.vy = dy; d.on = c; full.value.set(w.x / l * 34, w.y / l * 34); d.m.uniforms.uC.value.set(x, y); pass(d.m, d.rt); }
    d.u.value.x = d.x - x; d.u.value.y = d.y - y; }
  function update({ x, y, t = env.uTime.value, camera }) {
    passes = 0; const s = env.uSeason.value; if (Math.abs(s - ls) > .002) { seasonGrassSpecies(sp, s); ls = s; for (const r of rings) r.stale = true; }
    camera.updateMatrixWorld(); const cx = camera.position.x, cy = -camera.position.z, cz = camera.position.y;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pv);
    uVP.value.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix); // camera-relative: no jitter far from the map's zero
    renderer.getSize(size); uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(size.y * renderer.getPixelRatio(), 560); // ft per pixel at 1 ft
    const old = renderer.getRenderTarget(), ar = renderer.autoClear; renderer.autoClear = false;
    slide(wind, cx, cy); slide(cloud, cx, cy); const wl = env.uWind.value.length(); uWs.value = Math.min(1, wl / 34); wind.u.value.w = .72 * uWs.value / Math.max(wl, .01);
    const sd = env.uSunDir.value.distanceToSquared(sun); if (sd > 1e-5) { sun.copy(env.uSunDir.value); for (const r of rings) r.stale = sd > 1e-3 ? true : r.stale || 1; } // a creeping sun: one ring a frame; a jump: all at once
    turn = (turn + 1) % rings.length; for (const d of draws) d.n = 0;
    for (const r of rings) { const c = r.q.cell, ts = c * TGrass, half = (r.nt - 1) / 2, ox = (Math.floor(cx / ts) - half) * TGrass, oy = (Math.floor(cy / ts) - half) * TGrass, moved = ox !== r.ox || oy !== r.oy;
      if (moved || r.stale === true || r.stale === 1 && turn === r.i) { const p = place.uniforms; p.uCell.value = c; p.uRing.value = r.i; p.uPull.value = r.q.pull; p.uOrg.value.set(ox, oy); p.uAt.value.set(r.ax, 0); sheet.viewport.set(0, 0, W, HT); sheet.scissor.set(r.ax, 0, r.M, r.M); pass(place, sheet);
        if (moved || r.stale === true) for (let j = 0; j < r.nt; j++) for (let i = 0; i < r.nt; i++) r.kind[j * r.nt + i] = kindOf((ox + (i + .5) * TGrass) * c, (oy + (j + .5) * TGrass) * c, ts / 2, r.i > 2); r.ox = ox; r.oy = oy; r.stale = false; }
      uR.value[r.i].set((ox - r.ax) * c - cx, oy * c - cy, c, 0); let n = 0;
      for (let j = 0; j < r.nt; j++) for (let i = 0; i < r.nt; i++) { if (!r.kind[j * r.nt + i]) continue; const mx = (ox + (i + .5) * TGrass) * c, my = (oy + (j + .5) * TGrass) * c, gh = groundAt(mx, my), rad = ts * .71 + ts * .1, d = Math.hypot(mx - cx, my - cy, (gh - cz) * .45); if (d - rad > r.q.out[1] || d + rad < r.q.in[0]) continue;
        const hh = ts * .5 + Math.min(c, 1.6), up = 1 + ts * .12; box.min.set(mx - hh, gh - up, -my - hh); box.max.set(mx + hh, gh + 4 + up, -my + hh); if (n >= CAP || !fr.intersectsBox(box)) continue; key[n] = d; tx[n] = i; ty[n] = j; ord[n] = n; n++; }
      r.tiles = n; const o = ord.subarray(0, n).sort(cmp);
      for (const d of draws) if (d.which.includes(r.i)) for (let k = 0, A = d.a.array; k < n && d.n < CAP; k++) { const i = tx[o[k]], j = ty[o[k]], kd = r.kind[j * r.nt + i]; if (d.kind === 0 && !(kd & 1) || d.kind === 1 && !(kd & (r.i ? 4 : 6)) || d.kind === 3 && !(kd & 3 && kd !== 6)) continue; const b = d.n++ * 4; A[b] = r.ax + i * TGrass; A[b + 1] = j * TGrass; A[b + 2] = r.i; A[b + 3] = kd & 2 && !r.i ? 1 : 0; } }
    for (const d of draws) { d.m.visible = d.n > 0; d.m.geometry.instanceCount = d.n * d.per; if (d.n) { d.a.clearUpdateRanges(); d.a.addUpdateRange(0, d.n * 4); d.a.needsUpdate = true; } }
    renderer.setRenderTarget(old); renderer.autoClear = ar;
  }
  const refresh = () => { for (const r of rings) r.stale = true; };
  return { update, refresh, uPush, rings, stats: () => ({ passes, draws: draws.filter(d => d.n).length, tris: draws.reduce((s, d) => s + (d.n ? d.n * d.per * d.m.geometry.index.count / 3 : 0), 0) }),
    dispose() { scene.remove(group); sheet.dispose(); tufts.dispose(); place.dispose(); for (const d of [wind, cloud]) { d.rt.dispose(); d.m.dispose(); } for (const d of draws) { d.m.geometry.dispose(); d.m.material.dispose(); } quad.geometry.dispose(); } };
}

const grass = {
__proto__: null,
Q: QGrass,
create: createGrass
};

/* ============ Building flowers ============================================================================================== */
// Makes one plant out of quads. Local axes: x, z flat, y up, in feet, base at 0. The same species recipe runs at three detail levels (q = 0 full, 1 simple, 2 coarse).
// Each vertex is three vec4s:  T0 = position.xyz, colour   T1 = pivot.xyz, (part, flutter, head phase)   T2 = normal.xyz, (ao, u across, v along)
const PARTForbsBuilder = { leaf: 0, stem: 1, petal: 2, disc: 3, floret: 4, basal: 5 };
const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]), cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  dir: (yaw, up) => [Math.cos(yaw) * Math.cos(up), Math.sin(up), Math.sin(yaw) * Math.cos(up)],
};
const { add: addForbsBuilder, sub, mul: mulForbsBuilder, dot, cross: crossForbsBuilder, norm: normForbsBuilder, mix: mixForbsBuilder, dir: dirForbsBuilder } = V;
const GOLD = 2.39996;
const b8 = v => Math.max(0, Math.min(255, Math.round(v * 255))), pack = (a, b, c) => b8(a) + b8(b) * 256 + b8(c) * 65536;
class Builder {
  constructor(q, H, seed) { this.q = q; this.H = H; this.s = seed * 7919 + 13; this.Q = []; this.hp = .5; this.headTop = 0; this.fs = 0; }
  r(a = 0, b = 1) { this.s = (Math.imul(this.s, 1664525) + 1013904223) >>> 0; let x = this.s; x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 13; return a + (b - a) * (x >>> 0) / 4294967296; }
  n(a, b, c) { return this.mid ? (Number.isInteger(a) && Number.isInteger(b) ? Math.round(a * .6 + b * .4) : a * .6 + b * .4) : [a, b, c][this.q]; } // mid: between full and simple
  frame(d) { d = normForbsBuilder(d); const a = normForbsBuilder(crossForbsBuilder(Math.abs(d[1]) > .95 ? [1, 0, 0] : [0, 1, 0], d)); return [d, a, crossForbsBuilder(d, a)]; }
  // four corners in order round the quad. n: one normal or four. o.col: one colour or four
  quad(p, n, o) { const N = Array.isArray(n[0]) ? n : [n, n, n, n], C = Array.isArray(o.col[0]) ? o.col : [o.col, o.col, o.col, o.col], uv = o.uv || [[0, 0], [-1, .5], [0, 1], [1, .5]];
    const e1 = sub(p[2], p[0]), e2 = sub(p[3], p[1]), area = V.len(crossForbsBuilder(e1, e2)) / 2;
    this.Q.push({ p, N, C, uv, part: o.part ?? 0, piv: o.piv ? (Array.isArray(o.piv[0]) ? o.piv : [o.piv, o.piv, o.piv, o.piv]) : p, fl: o.fl || [0, 0, 0, 0], hp: o.hp ?? this.hp, area, pri: o.pri || 1, ao: o.ao, fs: this.fs }); }
  // round stem as a strip that always faces the viewer; the pivot holds (signed radius, -, -)
  stem(pts, r0, r1, col, o = {}) { const m = pts.length - 1; for (let i = 0; i < m; i++) { const a = pts[i], b = pts[i + 1], ax = normForbsBuilder(sub(b, a)), ax0 = i ? normForbsBuilder(addForbsBuilder(ax, normForbsBuilder(sub(a, pts[i - 1])))) : ax, ax1 = i < m - 1 ? normForbsBuilder(addForbsBuilder(ax, normForbsBuilder(sub(pts[i + 2], b)))) : ax, ra = (r0 + (r1 - r0) * i / m) * .82, rb = (r0 + (r1 - r0) * (i + 1) / m) * .82;
      this.quad([a, a, b, b], [ax0, ax0, ax1, ax1], { col, part: PARTForbsBuilder.stem, piv: [[-ra, 0, 0], [ra, 0, 0], [rb, 0, 0], [-rb, 0, 0]], uv: [[-1, 0], [1, 0], [1, 1], [-1, 1]], fl: o.rod ? [1, 1, 1, 1] : undefined, pri: o.pri || 1, hp: o.hp }); this.Q[this.Q.length - 1].area = V.len(sub(b, a)) * (ra + rb + (this.q ? .016 : 0)); } return pts[m]; }
  curve(a, d, len, seg, wob = .02, up = 0) { const P = [a]; let v = normForbsBuilder(d); for (let i = 0; i < seg; i++) { v = normForbsBuilder(addForbsBuilder(v, [this.r(-wob, wob), up / seg, this.r(-wob, wob)])); P.push(addForbsBuilder(P[i], v, len / seg)); } return P; }
  at(P, t) { const f = Math.min(P.length - 1.001, Math.max(0, t * (P.length - 1))), i = Math.floor(f); return mixForbsBuilder(P[i], P[i + 1], f - i); }
  // leaf along a drooping line. prof(t) gives half-width 0..1; fold lifts the two halves into a V
  leaf(base, d, len, wid, o = {}) { const { seg = 3, droop = .3, fold = .25, col = [.08, .14, .03], tip = null, prof = LANCE, part = 0, roll = this.r(-.6, .6), pri = 1, wave = 0 } = o; if (!part) wid *= 1.3; let S = this.q === 0 ? seg : this.q === 1 ? Math.min(2, seg) : 1; const f = normForbsBuilder(d); let side = crossForbsBuilder(f, [0, 1, 0]); if (V.len(side) < .05) side = [Math.cos(this.r(0, 6)), 0, Math.sin(this.r(0, 6))]; side = normForbsBuilder(side); if (roll) side = normForbsBuilder(addForbsBuilder(mulForbsBuilder(side, Math.cos(roll)), crossForbsBuilder(side, f), Math.sin(roll)));
    const c = t => addForbsBuilder(addForbsBuilder(base, f, len * t), [0, -1, 0], droop * len * t * t), tan = t => normForbsBuilder(addForbsBuilder(f, [0, -1, 0], 2 * droop * t)), col1 = tip || col;
    if (S === 1) { const k = o.wide || .5, a = c(0), z = c(1), m = c(k), w = wid * .5 * (this.q ? .92 : 1); const n = normForbsBuilder(crossForbsBuilder(side, tan(k))); this.quad([a, addForbsBuilder(m, side, -w), z, addForbsBuilder(m, side, w)], n, { col: [col, col, col1, col], part, piv: base, fl: [0, .4, 1, .4], pri, uv: [[0, 0], [-1, k], [0, 1], [1, k]] }); return z; }
    for (let i = 0; i < S; i++) { const t0 = i / S, t1 = (i + 1) / S, a = c(t0), z = c(t1), T0 = tan(t0), T1 = tan(t1), n0 = normForbsBuilder(crossForbsBuilder(side, T0)), n1 = normForbsBuilder(crossForbsBuilder(side, T1)), w0 = wid * .5 * prof(t0), w1 = wid * .5 * prof(t1), C0 = mixForbsBuilder(col, col1, t0), C1 = mixForbsBuilder(col, col1, t1);
      if (this.q) { const wv = 0; this.quad([addForbsBuilder(a, side, -w0), addForbsBuilder(a, side, w0), addForbsBuilder(z, side, w1), addForbsBuilder(z, side, -w1)], [n0, n0, n1, n1], { col: [C0, C0, C1, C1], part, piv: base, fl: [t0, t0, t1, t1], pri, uv: [[-1, t0], [1, t0], [1, t1], [-1, t1]] }); continue; }
      for (const s of [-1, 1]) { const wv0 = wave * Math.sin(i * 2.4 + s) * w0, wv1 = wave * Math.sin((i + 1) * 2.4 + s) * w1; const e0 = addForbsBuilder(addForbsBuilder(a, side, s * w0 * (1 - fold * .3)), n0, w0 * fold + wv0), e1 = addForbsBuilder(addForbsBuilder(z, side, s * w1 * (1 - fold * .3)), n1, w1 * fold + wv1), k0 = normForbsBuilder(addForbsBuilder(n0, side, -s * fold)), k1 = normForbsBuilder(addForbsBuilder(n1, side, -s * fold));
        this.quad([a, e0, e1, z], [k0, k0, k1, k1], { col: [C0, C0, C1, C1], part, piv: base, fl: [t0, t0, t1, t1], pri, uv: [[0, t0], [s, t0], [s, t1], [0, t1]] }); } } return c(1); }
  // open flower with petals round a centre. droop 0 flat, 1 hanging straight down, negative = cupped upward
  ray(c, n, o) { const [N, A, B] = this.frame(n), { petals = 13, len = .12, wid = .04, droop = .1, col, col2 = col, discR = .04, discH = .03, disc = [.12, .06, .02], hp = this.r(), notch = 0 } = o, np = this.n(petals, Math.max(5, Math.round(petals * .45)), 2) | 0, ww = this.q === 1 ? wid * petals / np * .85 : wid; this.headTop = Math.max(this.headTop, c[1]);
    if (this.q === 2) { const R = (discR + len * Math.cos(droop * 1.4)) * .9, dn = -Math.sin(droop * 1.4) * len; for (const [X, Y] of [[A, B], [B, mulForbsBuilder(A, -1)]].slice(0, droop > .5 ? 2 : 1)) { const dd = droop > .5; this.quad(dd ? [addForbsBuilder(c, X, -discR), addForbsBuilder(addForbsBuilder(c, X, -R), N, dn), addForbsBuilder(addForbsBuilder(c, X, R), N, dn), addForbsBuilder(c, X, discR)] : [addForbsBuilder(c, A, -R), addForbsBuilder(c, B, -R), addForbsBuilder(c, A, R), addForbsBuilder(c, B, R)], dd ? normForbsBuilder(addForbsBuilder(Y, N, .6)) : N, { col, part: 2, piv: c, hp, pri: 6 }); } if (discH > .03) this.quad([addForbsBuilder(c, A, -discR), addForbsBuilder(c, N, -.01), addForbsBuilder(c, A, discR), addForbsBuilder(c, N, discH * 1.2)], A, { col: disc, part: 3, piv: c, hp, pri: 3 }); return; }
    for (let i = 0; i < np; i++) { const a = (i + this.r(-.22, .22)) / np * 6.2832, l = len * this.r(.86, 1.08), dr = droop + this.r(-.08, .08), out = addForbsBuilder(mulForbsBuilder(A, Math.cos(a)), B, Math.sin(a)), sd = normForbsBuilder(crossForbsBuilder(N, out)), P = t => { const h = dr * 1.45 * Math.min(1, .35 + t); return addForbsBuilder(addForbsBuilder(addForbsBuilder(c, out, discR * .85), out, Math.cos(h) * l * t), N, -Math.sin(h) * l * t + .004); };
      const b0 = P(0), m = P(.55), z = P(1), t0 = normForbsBuilder(sub(m, b0)), n0 = normForbsBuilder(crossForbsBuilder(sd, t0)), nn = dot(n0, N) < 0 && droop < .7 ? mulForbsBuilder(n0, -1) : n0, w = ww * .5, cm = mixForbsBuilder(col2, col, .6);
      if (this.q || o.simple) { this.quad([b0, addForbsBuilder(m, sd, -w), z, addForbsBuilder(m, sd, w)], nn, { col: [col2, cm, col, cm], part: 2, piv: c, hp, pri: 5, fl: [0, .1, .2, .1] }); continue; }
      const zl = addForbsBuilder(addForbsBuilder(z, sd, -w * .55), t0, notch ? 0 : -l * .06), zr = addForbsBuilder(addForbsBuilder(z, sd, w * .55), t0, notch ? 0 : -l * .06); this.quad([b0, addForbsBuilder(m, sd, -w), z, addForbsBuilder(m, sd, w)], nn, { col: [col2, cm, col, cm], part: 2, piv: c, hp, pri: 5, fl: [0, .15, .3, .15], uv: [[0, 0], [-1, .5], [0, 1], [1, .5]] });
      this.quad([addForbsBuilder(m, sd, -w), zl, zr, addForbsBuilder(m, sd, w)], nn, { col: [cm, col, col, cm], part: 2, piv: c, hp, pri: 5, fl: [.15, .3, .3, .15], uv: [[-1, .5], [-.55, 1], [.55, 1], [1, .5]] }); }
    this.dome(c, N, discR, discH, disc, o.disc2 || mulForbsBuilder(disc, 1.5), hp);
    if (!this.q) for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 1, out = addForbsBuilder(mulForbsBuilder(A, Math.cos(a)), B, Math.sin(a)), sd = crossForbsBuilder(N, out); this.quad([addForbsBuilder(c, N, -discR * .9), addForbsBuilder(addForbsBuilder(c, out, discR * 1.05), sd, -discR * .5), addForbsBuilder(c, out, discR * 1.5), addForbsBuilder(addForbsBuilder(c, out, discR * 1.05), sd, discR * .5)], normForbsBuilder(addForbsBuilder(out, N, -.6)), { col: [.075, .13, .035], part: 0, piv: c, hp }); } }
  dome(c, N0, R, h, col, colTop = col, hp = this.r(), part = 3) { const [N, A, B] = this.frame(N0), m = this.n(7, 4, 2); if (this.q === 2) { this.quad([addForbsBuilder(c, A, -R), addForbsBuilder(c, B, -R * .4), addForbsBuilder(c, A, R), addForbsBuilder(c, N, h * 1.15)], normForbsBuilder(addForbsBuilder(N, B)), { col: [col, col, col, colTop], part, piv: c, hp, pri: 3 }); return; }
    const P = (a, r, y) => addForbsBuilder(addForbsBuilder(addForbsBuilder(c, A, Math.cos(a) * r), B, Math.sin(a) * r), N, y), rings = this.q ? [[1, 0], [.72, .72], [0, 1]] : [[.92, -.04], [1, .3], [.72, .76], [0, 1]];
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < m; i++) { const last = k === rings.length - 2; if (last && i % 2 && !(m & 1 && i === m - 1)) continue; const a = i / m * 6.2832, d = 6.2832 / m, [r0, y0] = rings[k], [r1, y1] = rings[k + 1], c0 = mixForbsBuilder(col, colTop, y0), c1 = mixForbsBuilder(col, colTop, y1), nr = (a, y) => normForbsBuilder(addForbsBuilder(addForbsBuilder(mulForbsBuilder(A, Math.cos(a)), B, Math.sin(a)), N, .15 + y * 1.6));
      if (last) this.quad([P(a, r0 * R, y0 * h), P(a + d, r0 * R, y0 * h), P(a + 2 * d, r0 * R, y0 * h), P(a, 0, h)], [nr(a, y0), nr(a + d, y0), nr(a + 2 * d, y0), N], { col: [c0, c0, c0, c1], part, piv: c, hp, pri: 2 });
      else this.quad([P(a, r0 * R, y0 * h), P(a + d, r0 * R, y0 * h), P(a + d, r1 * R, y1 * h), P(a, r1 * R, y1 * h)], [nr(a, y0), nr(a + d, y0), nr(a + d, y1), nr(a, y1)], { col: [c0, c0, c1, c1], part, piv: c, hp, pri: 2 }); } }
  // small pointed petal or floret: base b, direction d
  fl(b, d, len, wid, col, o = {}) { d = normForbsBuilder(d); const s = normForbsBuilder(crossForbsBuilder(d, o.upv || (Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0]))), n = normForbsBuilder(crossForbsBuilder(s, d)), m = addForbsBuilder(b, d, len * (o.at || .6)); this.headTop = Math.max(this.headTop, b[1]);
    this.quad([b, addForbsBuilder(m, s, -wid / 2), addForbsBuilder(b, d, len), addForbsBuilder(m, s, wid / 2)], o.n || (n[1] < 0 ? mulForbsBuilder(n, -1) : n), { col: o.col2 ? [o.col2, mixForbsBuilder(o.col2, col, .6), col, mixForbsBuilder(o.col2, col, .6)] : col, part: o.part ?? 4, piv: o.piv || b, hp: o.hp ?? this.hp, pri: o.pri || 4, fl: [0, .1, .3, .1], ao: o.ao }); }
  // ball or spike of many florets: scattered over a rod of length len and radius R
  spike(base, d, len, R, count, fl, col, o = {}) { const [D, A, B] = this.frame(d); for (let i = 0; i < count; i++) { const t = (i + .5) / count, a = i * GOLD + this.r(-.3, .3), w = o.taper ? 1 - (o.taper * t) : 1, out = addForbsBuilder(mulForbsBuilder(A, Math.cos(a)), B, Math.sin(a)), up = o.up ?? .5, c = addForbsBuilder(addForbsBuilder(base, D, len * t), out, R * w * (o.in ?? .35)), v = addForbsBuilder(out, D, up * this.r(.6, 2.6)), cc = mulForbsBuilder(col, this.r(.75, 1.25)), z = 1 + (o.vary || 0) * this.r(-1, .9);
      this.fl(c, v, R * w * fl * z * this.r(.85, 1.15), R * w * fl * (o.wid || .7), cc, { ...o, col2: o.dark && !(this.q === 2) ? mulForbsBuilder(cc, o.dark) : undefined, n: normForbsBuilder(addForbsBuilder(out, D, .25)), piv: addForbsBuilder(base, D, len * t), hp: o.hpT ? o.hpT(t) : o.hp }); } }
  ball(c, R, count, fl, col, o = {}) { for (let i = 0; i < count; i++) { const y = 1 - 2 * (i + .5) / count, s = Math.sqrt(1 - y * y), a = i * GOLD, d = [Math.cos(a) * s, y, Math.sin(a) * s]; this.fl(addForbsBuilder(c, d, R * (o.in ?? .4)), addForbsBuilder(d, [this.r(-.4, .4), this.r(-.4, .4), this.r(-.4, .4)]), R * fl * this.r(.85, 1.15), R * fl * (o.wid || .8), mulForbsBuilder(col, this.r(.8, 1.18)), { ...o, n: d, piv: c }); } }
  // Reduce to at most cap quads: keep the biggest and the flowers, widen what is left so the plant keeps its fullness
  finish(cap) { let Q = this.Q; const top = q => Math.max(...q.p.map(v => v[1])); if (this.q === 2 && this.H > 3.5) { const S = Q.filter(q => q.part === 1).sort((a, b) => top(b) - top(a))[0]; if (S) S.keep = 1; } // a tall coarse plant always keeps its topmost stem, or its flowers would hang in the air
    if (cap && Q.length > cap) { const tot = {}, kept = {}; Q.forEach(q => { q.k = (q.keep ? 1e4 : 1) * q.area * q.pri * this.r(.6, 1.4) * (q.fs && q.part === 1 && q.pri >= 8 || this.q === 0 && q.part === 1 ? 1e3 : this.q === 2 && (q.part === 2 || q.part === 4) ? 12 : this.q === 1 && !this.mid && (q.part >= 2 && q.part <= 4 || q.part === 1 && q.pri >= 4) ? 5 : 1); tot[q.part] = (tot[q.part] || 0) + q.area; }); Q = [...Q].sort((a, b) => b.k - a.k).slice(0, cap); Q.forEach(q => kept[q.part] = (kept[q.part] || 0) + q.area);
      for (const q of Q) { const g = Math.min(q.part === 0 || q.part === 5 ? 2 : 1.7, Math.sqrt(tot[q.part] / kept[q.part])); if (q.part === 1 || g < 1.02) continue; const c = mulForbsBuilder(q.p.reduce((a, b) => addForbsBuilder(a, b), [0, 0, 0]), .25); const same = q.piv === q.p; q.p = q.p.map(v => addForbsBuilder(c, sub(v, c), g)); if (same) q.piv = q.p; } }
    const n = Q.length, T0 = new Float32Array(n * 16), T1 = new Float32Array(n * 16), T2 = new Float32Array(n * 16);
    Q.forEach((q, i) => { for (let k = 0; k < 4; k++) { const j = (i * 4 + k) * 4, p = q.p[k], c = q.C[k].map(v => Math.sqrt(Math.max(0, v))), h = Math.max(0, p[1]) / this.H, ao = q.ao ?? Math.min(1, .34 + 1.0 * Math.pow(h, .6));
      T0.set([p[0], p[1], p[2], pack(c[0], c[1], c[2])], j); T1.set([...q.piv[k], pack((q.part + (q.fs ? 8 : 0)) / 255, q.fl[k], q.hp)], j); T2.set([...q.N[k], pack(ao, q.uv[k][0] * .5 + .5, q.uv[k][1])], j); } }); return { n, T0, T1, T2 }; }
}
// half-width profiles
const P0 = (v, e) => Math.pow(Math.max(0, v), e);
const LANCE = t => P0(Math.sin(Math.PI * Math.min(1, .06 + .94 * Math.pow(t, .75))), .8), STRAP = t => t < .1 ? .75 + 2.5 * t : P0(1 - Math.pow((t - .1) / .9, 3), .8), SPADE = t => t < .18 ? .55 + 2.5 * t : P0(Math.cos((t - .18) / .82 * Math.PI / 2), .8), OVATE = t => P0(Math.sin(Math.PI * Math.min(1, .05 + .95 * Math.pow(t, .55))), .75), SPOON = t => .22 + .8 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 1.9))), .7);

/* ============ Kinds of flowers ============================================================================================== */
// Native forbs of the Chicago prairie and savanna: ecology table + geometry recipe for each.
// Season: 0 mid April, .5 mid July, 1 mid October. peak/width = bloom time. comm = weights in the 11 communities (ground.js ("What grows where") order).
const { add: addForbsSpecies, mul, dir, norm, cross: crossForbsSpecies, mix: mixForbsSpecies } = V, UP = [0, 1, 0];
const c = (fore, sandp, dry, mes, wet, sedge, sav, wood, past = 0) => [fore, sandp, dry, mes, wet, sedge, 0, 0, sav, wood, past];
const YEL = [.86, .52, .015], GR = [.07, .135, .03], GR2 = [.10, .17, .045], BLUEG = [.10, .165, .075], GREYForbsSpecies = [.17, .20, .12], RED = [.16, .05, .03];
const lp = (b, v = .2) => k => mul(k, b.r(1 - v, 1 + v));

const SPECIESForbsSpecies = [
  { id: 'compass plant', latin: 'Silphium laciniatum', H: 7.2, peak: .56, width: .15, dens: .0045, share: .28, drift: 70, thr: .45, single: .6, stiff: .55, comm: c(0, .1, .7, 1, .15, 0, .1, 0), far: YEL, farK: .45, autumn: [.16, .075, .025], d0: 34,
    make(b) { const L = lp(b), n = b.n(8, 5, 3); // big deep-cut leaves stand on edge, facing east and west
      for (let i = 0; i < n; i++) { const a = i * GOLD + b.r(-.3, .3), len = b.r(1.3, 2.1), out = dir(a, b.r(.75, 1.15)), base = [Math.cos(a) * .06, 0, Math.sin(a) * .06], P = b.curve(base, out, len, 5, .05, -.35); cutLeaf(b, P, len, L(GR), i); }
      b.fs = 1; const S = b.curve([0, 0, 0], [b.r(-.07, .07), 1, b.r(-.07, .07)], 6.6, b.n(9, 5, 1), .055); b.stem(S, .021, .0045, [.11, .15, .05], { pri: 8 });
      for (let i = 0; i < b.n(6, 4, 1); i++) { const t = .12 + i * .085, a = i * GOLD, p = b.at(S, t), len = 1.0 * (1 - t); cutLeaf(b, b.curve(p, dir(a, .7), len, 4, .04, -.4), len, L(GR), i); }
      const m = b.n(9, 7, 4); for (let i = 0; i < m; i++) { const f = i / (m - 1), t = .55 + .44 * f, a = i * GOLD + b.r(-.4, .4), p = b.at(S, t), top = i === m - 1, C = b.curve(p, dir(a, top ? 1.4 : .75), (top ? .08 : b.r(.22, .62) * (1.15 - .75 * f)) * b.n(1, 1, .3), b.n(3, 2, 1), .06, .5), e = C[C.length - 1]; b.stem(C, .0065, .0045, GR2, { pri: 2 }); if (b.q < 2) b.leaf(p, dir(a, .5), .28 * (1.2 - f), .075, { seg: 2, col: L(GR) });
        const face = norm(addForbsSpecies(dir(a, .5), UP, top ? 2 : .5)), hp = .12 + .7 * f + b.r(-.12, .12); b.ray(e, face, { petals: 17, len: .125 * b.r(.85, 1.1), wid: .032, droop: b.r(.05, .3), col: YEL, col2: [.72, .36, .01], discR: .038, discH: .022, disc: [.20, .12, .025], hp }); if (b.q === 0) for (let k = 0; k < 8; k++) { const q = b.frame(face), w = k * .785, o = addForbsSpecies(mul(q[1], Math.cos(w)), q[2], Math.sin(w)); b.fl(addForbsSpecies(e, face, -.03), addForbsSpecies(o, face, .35), .10, .05, GR2, { part: 0 }); } } b.fs = 0; } },
  { id: 'prairie dock', latin: 'Silphium terebinthinaceum', H: 7.6, peak: .66, width: .13, dens: .012, share: .32, drift: 34, thr: .56, single: .2, stiff: .6, comm: c(0, 0, .15, .8, 1, .25, .05, 0), far: YEL, farK: .35, autumn: [.13, .055, .02], d0: 34,
    make(b) { const L = lp(b), n = b.n(8, 6, 4); for (let i = 0; i < n; i++) { const a = i * GOLD + b.r(-.3, .3), h = b.r(.7, 1.25), base = [Math.cos(a) * .12, 0, Math.sin(a) * .12], P = b.curve(base, dir(a, b.r(1.1, 1.4)), h, 2, .03, -.1); b.stem(P, .018, .014, GR2); const len = b.r(1.15, 1.75); b.leaf(P[2], dir(a, b.r(.95, 1.35)), len, len * .56, { seg: 6, droop: .22, fold: .16, wave: .05, col: L(BLUEG), tip: L(GR), prof: SPADE, roll: b.r(-.6, .6), part: 5, wide: .32, pri: 2 }); }
      b.fs = 1; const S = b.curve([.03, 0, 0], [b.r(-.06, .06), 1, b.r(-.06, .06)], 6.4, b.n(8, 5, 1), .045); b.stem(S, .018, .006, [.13, .15, .05], { pri: 8 });
      const m = b.n(9, 7, 4); for (let i = 0; i < m; i++) { const t = .74 + .26 * i / (m - 1), a = i * GOLD, p = b.at(S, t), len = b.r(.5, .8) * (1.25 - .5 * i / m) * b.n(1, 1, .3), C = b.curve(p, dir(a, i === m - 1 ? 1.5 : .85), len, b.n(3, 2, 1), .05, .35); b.stem(C, .009, .006, GR2); const e = C[C.length - 1], hp = b.r(.1, .95); b.ray(e, norm([Math.cos(a) * .6, 1, Math.sin(a) * .6]), { petals: 15, len: .115, wid: .034, droop: .1, col: YEL, col2: [.75, .4, .01], discR: .04, discH: .028, disc: [.35, .24, .03], hp });
        if (b.q === 0) { const g = b.at(C, .55), h = addForbsSpecies(g, dir(a + 1, .9), .25); b.stem([g, h], .005, .005, GR2); b.dome(h, UP, .028, .04, GR2, GR2, 0, 0); } } b.fs = 0; } },
  { id: 'rattlesnake master', latin: 'Eryngium yuccifolium', H: 3.9, peak: .53, width: .3, dens: .022, drift: 30, thr: .5, single: .35, stiff: .7, comm: c(0, .1, .5, 1, .55, .1, .1, 0), far: [.42, .48, .34], farK: .4, autumn: [.20, .12, .05], d0: 26,
    make(b) { const L = lp(b), n = b.n(11, 7, 4); for (let i = 0; i < n; i++) { const a = i * GOLD + b.r(-.3, .3); b.leaf([Math.cos(a) * .04, 0, Math.sin(a) * .04], dir(a, b.r(.75, 1.3)), b.r(1.1, 1.9), .105, { seg: 5, droop: b.r(.15, .5), fold: .3, col: L(BLUEG), prof: STRAP }); }
      const S = b.curve([0, 0, 0], [0, 1, 0], 3.1, b.n(5, 3, 2), .03); b.stem(S, .018, .012, [.16, .20, .10], { pri: 6 }); for (let i = 0; i < b.n(5, 2, 0); i++) b.leaf(b.at(S, .3 + i * .13), dir(i * GOLD, .9), .5 - i * .06, .06, { seg: 2, col: L(BLUEG), prof: STRAP });
      const m = b.n(6, 5, 3), top = S[S.length - 1]; for (let i = 0; i < m; i++) { const a = i * GOLD, p = i ? b.at(S, .86 + .14 * i / m) : top, C = b.curve(p, dir(a, i ? 1.0 : 1.5), b.r(.4, .62), b.n(3, 1, 1), .04, .3); b.stem(C, .009, .007, [.17, .21, .11]); const e = C[C.length - 1];
        const kids = b.n(3, 2, 1); for (let k = 0; k < kids; k++) { const f = k ? addForbsSpecies(e, dir(a + k * 2.1, .85), b.r(.14, .24)) : addForbsSpecies(e, UP, .06); if (k) b.stem([e, f], .006, .006, [.17, .21, .11]); const R = b.r(.036, .048) * b.n(1, 1.05, 1.5), h = b.r(); if (b.q === 0) { b.dome(addForbsSpecies(f, UP, -R * .7), UP, R * .9, R * 1.7, [.16, .21, .11], [.24, .28, .18], h, 3); b.ball(f, R, 60, .7, [.25, .29, .19], { part: 3, hp: h, in: .72, wid: .22, col2: [.13, .17, .08] }); for (let j = 0; j < 6; j++) b.fl(addForbsSpecies(f, UP, -R), dir(j * 1.047, .1), R * 1.9, .016, [.25, .32, .18], { part: 0 }); } else b.dome(addForbsSpecies(f, UP, -R), UP, R, R * 2, [.17, .22, .12], [.26, .30, .20], h, 3); } } } },
  { id: 'pale purple coneflower', latin: 'Echinacea pallida', H: 2.9, peak: .37, width: .13, dens: .035, drift: 22, thr: .52, single: .25, stiff: .75, comm: c(0, .3, 1, .55, 0, 0, .15, 0), far: [.62, .25, .42], farK: .5, autumn: [.12, .08, .035], d0: 26,
    make(b) { const L = lp(b), n = b.n(8, 5, 2); for (let i = 0; i < n; i++) b.leaf([0, 0, 0], dir(i * GOLD, b.r(.8, 1.3)), b.r(.6, 1.0), .085, { seg: 4, droop: .3, col: L(GR), prof: SPOON });
      const m = b.n(3, 3, 2); for (let i = 0; i < m; i++) { const a = i * 2.2, S = b.curve([Math.cos(a) * .05, 0, Math.sin(a) * .05], dir(a, b.r(1.25, 1.46)), b.r(1.9, 2.8), b.n(6, 4, 1), .06, .05); b.stem(S, .0085, .006, [.10, .14, .055], { pri: 5 }); if (b.q === 0) for (let k = 0; k < 2; k++) b.leaf(b.at(S, .14 + k * .14), dir(a + k * 3, 1), .45, .05, { seg: 3, col: L(GR) });
        const e = S[S.length - 1]; b.ray(e, norm([Math.cos(a) * .15, 1, Math.sin(a) * .15]), { petals: 15, len: .20, wid: .020, droop: .84, col: [.56, .27, .42], col2: [.44, .16, .30], discR: .037, discH: .048, disc: [.05, .022, .018], disc2: [.09, .035, .02], hp: b.r(.1, .9) }); if (b.q === 0 || b.mid) cone(b, e, .042, .056, b.q ? 26 : 110, [.26, .085, .03]); } } },
  { id: 'yellow coneflower', latin: 'Ratibida pinnata', H: 4.1, peak: .53, width: .17, dens: .06, drift: 26, thr: .5, single: .3, stiff: 1.1, comm: c(0, .05, .5, 1, .3, 0, .35, 0, .05), far: [.88, .58, .03], farK: .6, autumn: [.14, .09, .04], d0: 26,
    make(b) { const L = lp(b); for (let i = 0; i < b.n(5, 3, 1); i++) pinnate(b, [0, 0, 0], dir(i * GOLD, b.r(.8, 1.2)), .85, 5, .3, .055, L(GR));
      const S = b.curve([0, 0, 0], [0, 1, 0], 2.7, b.n(5, 3, 2), .04); b.stem(S, .013, .009, GR2, { pri: 5 }); for (let i = 0; i < b.n(5, 2, 0); i++) pinnate(b, b.at(S, .16 + i * .16), dir(i * GOLD, .7), .55 - i * .06, 5, .22, .04, L(GR));
      const m = b.n(6, 5, 3); for (let i = 0; i < m; i++) { const a = i * GOLD, C = b.curve(b.at(S, i ? .5 + .5 * i / m : 1), dir(a, i ? 1.05 : 1.5), i ? b.r(1.0, 1.5) * (1.25 - .5 * i / m) : 1.3, b.n(4, 2, 1), .05, .4); b.stem(C, .007, .005, GR2, { pri: 4 }); const e = C[C.length - 1]; b.ray(e, norm([Math.cos(a) * .3, 1, Math.sin(a) * .3]), { petals: 10, len: .165, wid: .058, droop: .8, col: [.82, .46, .012], col2: [.72, .34, .008], discR: .021, discH: .062, disc: [.07, .045, .02], disc2: [.12, .11, .07], hp: b.r(.05, .95), notch: 1 }); if (b.q === 0 || b.mid) cone(b, e, .025, .07, b.q ? 14 : 64, [.15, .115, .07]); } } },
  { id: 'black-eyed Susan', latin: 'Rudbeckia hirta', H: 2.1, peak: .45, width: .2, dens: .105, drift: 18, thr: .55, single: .25, stiff: 1, comm: c(.05, .8, .6, .8, .2, 0, .35, 0, .3), far: [.88, .48, .015], farK: .75, autumn: [.10, .065, .03], d0: 24,
    make(b) { const L = lp(b); for (let i = 0; i < b.n(6, 4, 1); i++) b.leaf([0, 0, 0], dir(i * GOLD, b.r(.4, .9)), b.r(.35, .5), .11, { seg: 3, col: L(GR), prof: OVATE });
      const m = b.n(5, 5, 3); for (let i = 0; i < m; i++) { const a = i * GOLD, S = b.curve([0, 0, 0], dir(a, b.r(1.2, 1.45)), b.r(1.4, 2.0), b.n(4, 2, 1), .06, .15); b.stem(S, .008, .006, [.11, .15, .06]); for (let k = 0; k < b.n(4, 1, 0); k++) b.leaf(b.at(S, .15 + .17 * k), dir(a + k * GOLD, .75), .32 - k * .04, .075, { seg: 2, col: L(GR) });
        const e = S[S.length - 1]; b.ray(e, norm([Math.cos(a) * .35, 1, Math.sin(a) * .35]), { petals: 13, len: .1, wid: .040, droop: .14, col: [.9, .50, .012], col2: [.80, .30, .008], discR: .024, discH: .028, disc: [.03, .011, .006], disc2: [.05, .02, .009], hp: b.r(.05, .95) }); if (b.q === 0 || b.mid) cone(b, e, .027, .034, b.q ? 14 : 60, [.07, .028, .013]); } } },
  { id: 'prairie blazing star', latin: 'Liatris pycnostachya', H: 4.0, peak: .57, width: .14, dens: .048, drift: 24, thr: .54, single: .25, stiff: .8, comm: c(0, .1, .3, 1, .9, .15, 0, 0), far: [.50, .16, .55], farK: .9, autumn: [.17, .10, .045], d0: 26,
    make(b) { const L = lp(b), m = b.n(3, 3, 2); for (let i = 0; i < m; i++) { const a = i * 2.1 + .4, H = [3.85, 3.3, 2.9][i], S = b.curve([Math.cos(a) * .06, 0, Math.sin(a) * .06], dir(a, 1.46), H, b.n(6, 3, 1), .03); b.stem([0, .18, .36, .54, .72].map(t => b.at(S, t)), .010, .007, GR2, { pri: 5 });
        const nl = b.n(30, 9, 2); for (let k = 0; k < nl; k++) { const t = .03 + .62 * k / nl; b.leaf(b.at(S, t), dir(k * GOLD, .75), (.75 * (1 - t) + .1), .022, { seg: 2, droop: .45, col: L(GR), prof: STRAP }); }
        const len = H * b.r(.25, .32), p = b.at(S, .69), d = norm(addForbsSpecies(S[S.length - 1], p, -1)); b.stem([p, addForbsSpecies(p, d, len * .97)], .012, .006, [.13, .12, .07], { pri: 5 }); if (b.q && !b.mid) b.stem([p, addForbsSpecies(p, d, len * .55), addForbsSpecies(p, d, len)], .034, .010, [.30, .10, .31], { pri: 9, rod: 1 }); b.spike(p, d, len, .05, b.n(170, 26, 3), b.n(1.35, 1.45, 1.5), [.46, .15, .48], { taper: .3, up: .35, in: .3, wid: b.n(.36, .6, 2), vary: .45, dark: .6, at: .72, hpT: t => .08 + .92 * t, part: 4 }); } } }, // opens from the top down
  { id: 'wild bergamot', latin: 'Monarda fistulosa', H: 3.3, peak: .5, width: .15, dens: .06, drift: 20, thr: .56, single: .12, stiff: 1, comm: c(0, .15, .7, .7, .1, 0, .7, .1, .1), far: [.50, .30, .56], farK: .7, autumn: [.12, .07, .035], d0: 24,
    make(b) { const L = lp(b), m = b.n(4, 4, 2); for (let i = 0; i < m; i++) { const a = i * GOLD, S = b.curve([Math.cos(a) * .1, 0, Math.sin(a) * .1], dir(a, 1.35), b.r(2.6, 3.2), b.n(5, 2, 1), .05, .1); b.stem(S, .009, .007, [.12, .13, .06]); for (let k = 0; k < b.n(7, 3, 1); k++) for (const s of [0, 3.1416]) b.leaf(b.at(S, .2 + .1 * k), dir(a + k * 1.5708 + s, .45), .32, .10, { seg: 2, droop: .35, col: L([.085, .14, .055]), prof: SPADE });
        const hs = [S[S.length - 1]]; if (b.q < 1 || b.mid) for (const s of [0, 3.1416]) { const p = b.at(S, .78), e = addForbsSpecies(p, dir(a + s, .95), .55); b.stem([p, e], .006, .005, GR2); hs.push(e); }
        for (const h of hs) { const hp = b.r(.1, .95), nn = b.n(30, 6, 2); b.dome(addForbsSpecies(h, UP, -.01), UP, .032, .035, [.10, .12, .05], [.16, .09, .10], hp, 3); for (let k = 0; k < nn; k++) { const w = k * GOLD, el = -.1 + 1.25 * (k / nn); b.fl(addForbsSpecies(h, UP, .012), dir(w, el), b.n(.105, .1, .11) * b.r(.8, 1.1), b.n(.019, .042, .13), mul([.42, .22, .50], b.r(.8, 1.2)), { hp, part: 2, at: .75, piv: h, pri: 5 }); } if (b.q === 0) for (let k = 0; k < 6; k++) b.fl(h, dir(k * 1.05, -.1), .09, .035, [.17, .20, .12], { part: 0 }); } } } },
  { id: 'leadplant', latin: 'Amorpha canescens', H: 2.5, peak: .43, width: .13, dens: .045, drift: 26, thr: .5, single: .25, stiff: .5, comm: c(0, .7, 1, .45, 0, 0, .1, 0), far: [.20, .12, .26], farK: .4, autumn: [.15, .10, .05], d0: 26,
    make(b) { const L = lp(b), m = b.n(5, 4, 2); for (let i = 0; i < m; i++) { const a = i * GOLD, S = b.curve([Math.cos(a) * .06, 0, Math.sin(a) * .06], dir(a, b.r(1.0, 1.35)), b.r(1.6, 2.1), b.n(4, 2, 1), .06, .1); b.stem(S, .011, .007, [.15, .13, .08]); for (let k = 0; k < b.n(12, 5, 3); k++) pinnate(b, b.at(S, .12 + .07 * k * b.n(1, 2.3, 4)), dir(a + k * GOLD, .5), .36, b.n(6, 3, 1), .085, .042, L(GREYForbsSpecies), .15);
        for (let k = 0; k < b.n(4, 3, 2); k++) { const d = dir(a + k * 1.7, 1.15), l = b.r(.28, .42), p = b.at(S, 1 - k * .05), g = addForbsSpecies(p, d, .1); b.stem([p, addForbsSpecies(g, d, l)], .006, .004, GREYForbsSpecies); b.stem([g, addForbsSpecies(g, d, l)], .017, .008, [.13, .08, .15]); b.spike(g, d, l, .032, b.n(38, 5, 1), b.n(1.05, 1.6, 4), [.20, .06, .30], { up: .9, part: 4, wid: b.n(.7, .8, .6), hp: b.r(.2, .8), hpT: t => .15 + .7 * (1 - t) }); if (b.q === 0) b.spike(g, d, l, .034, 12, .3, [.65, .22, .02], { up: .2, in: .9, part: 2, hpT: t => .15 + .7 * (1 - t) }); } } } },
  { id: 'purple prairie clover', latin: 'Dalea purpurea', H: 2.1, peak: .46, width: .14, dens: .09, drift: 18, thr: .54, single: .2, stiff: .9, comm: c(0, .5, 1, .55, 0, 0, .05, 0), far: [.52, .10, .38], farK: .55, autumn: [.14, .09, .04], d0: 22,
    make(b) { const L = lp(b), m = b.n(7, 5, 3); for (let i = 0; i < m; i++) { const a = i * GOLD, S = b.curve([0, 0, 0], dir(a, b.r(1.05, 1.4)), b.r(1.5, 2.0), b.n(4, 2, 1), .05, .12); b.stem(S, .006, .004, GR2); for (let k = 0; k < b.n(8, 3, 1); k++) { const p = b.at(S, .15 + .09 * k), w = a + k * GOLD; for (let j = 0; j < b.n(4, 1, 1); j++) b.leaf(p, dir(w + (j - 1.5) * .35, .7 + .1 * j), .13, b.n(.013, .05, .1), { seg: 1, col: L(GR) }); }
        const e = S[S.length - 1], l = b.r(.09, .18), hp = b.r(.15, .85); b.stem([e, addForbsSpecies(e, UP, l)], b.n(.019, .022, .025), b.n(.015, .02, .02), [.13, .12, .07], { pri: 3 }); b.spike(e, UP, l * b.n(.82, 1, 1), .04, b.n(56, 6, 2), b.n(.85, 1.4, 2.4), [.46, .06, .30], { up: .7, in: .45, wid: b.n(.75, 1, 1), hp, part: 4 }); if (b.q === 0) for (let k = 0; k < 12; k++) b.fl(addForbsSpecies(e, UP, l * .4), dir(k * GOLD, .15), .058, .008, [.8, .38, .05], { hp, part: 2 }); } } },
  { id: 'flowering spurge', latin: 'Euphorbia corollata', H: 2.7, peak: .52, width: .22, dens: .17, drift: 26, thr: .54, single: .12, stiff: 1.2, comm: c(0, 1, .85, .9, .05, 0, .2, 0, .15), far: [.80, .80, .72], farK: 1, autumn: [.30, .06, .03], d0: 22,
    make(b) { const L = lp(b), m = b.n(2, 2, 1); for (let i = 0; i < m; i++) { const a = i * 2.6 + .3, S = b.curve([Math.cos(a) * .05, 0, Math.sin(a) * .05], dir(a, 1.4), b.r(1.5, 1.9), b.n(4, 2, 1), .05); b.stem(S, .007, .005, [.14, .17, .06]); for (let k = 0; k < b.n(14, 4, 1); k++) b.leaf(b.at(S, .15 + .058 * k), dir(k * GOLD, .5), .20, .048, { seg: 2, col: L(GR2), prof: OVATE }); const e = S[S.length - 1];
        for (let k = 0; k < 5; k++) { const w = a + k * 1.2566, C = b.curve(e, dir(w, .95), b.r(.38, .6), b.n(2, 1, 1), .06, .1), f = C[C.length - 1]; b.stem(C, .004, .003, GR2, { pri: b.n(1, .4, .1) }); if (b.q === 0) b.leaf(e, dir(w, .2), .12, .035, { seg: 1, col: L(GR2) });
          for (let j = 0; j < b.n(4, 3, 2); j++) { const g = addForbsSpecies(f, dir(w + (j - 1.5) * 1.1, b.r(.4, 1.1)), b.r(.12, .26)); if (b.q < 2) b.stem([f, g], .0028, .0025, GR2, { pri: .3 }); flower5(b, g, norm(addForbsSpecies(dir(w + j, .9), UP, .5)), b.n(.033, .046, .075), [.74, .75, .64], [.35, .42, .12], b.r(.05, .95)); if (b.q === 0) { const g2 = addForbsSpecies(f, dir(w + (j + .8) * 1.3, b.r(.3, 1.1)), b.r(.08, .22)); b.stem([f, g2], .0028, .0025, GR2); flower5(b, g2, norm(addForbsSpecies(dir(w - j, .9), UP, .7)), .025, [.74, .75, .64], [.35, .42, .12], b.r(.05, .95)); } } } } } },
  { id: 'butterfly weed', latin: 'Asclepias tuberosa', H: 1.9, peak: .45, width: .16, dens: .018, drift: 30, thr: .55, single: .3, stiff: .55, comm: c(0, 1, .8, .28, 0, 0, .1, 0), far: [.90, .23, .01], farK: 1.1, autumn: [.22, .11, .03], d0: 24,
    make(b) { const L = lp(b), m = b.n(5, 5, 3); for (let i = 0; i < m; i++) { const a = i * GOLD, S = b.curve([Math.cos(a) * .06, 0, Math.sin(a) * .06], dir(a, b.r(.95, 1.35)), b.r(1.25, 1.7), b.n(4, 2, 1), .05, .15); b.stem(S, .010, .008, [.13, .15, .06]); for (let k = 0; k < b.n(17, 6, 2); k++) b.leaf(b.at(S, .12 + .05 * k * b.n(1, 2.6, 6)), dir(k * GOLD, .45), .28, .062, { seg: 2, droop: .2, col: L(GR), tip: L(GR2) });
        const e = S[S.length - 1]; for (let u = 0; u < b.n(3, 2, 1); u++) { const w = a + u * 2.1, f = addForbsSpecies(e, dir(w, .7), u ? .17 : .08), hp = b.r(.15, .85), k = b.n(26, 7, 1); b.stem([e, f], .007, .006, [.13, .15, .06]); if (b.q === 2) { b.quad([addForbsSpecies(f, [-.11, .06, 0]), addForbsSpecies(f, [0, .06, -.11]), addForbsSpecies(f, [.11, .06, 0]), addForbsSpecies(f, [0, .06, .11])], UP, { col: [.62, .22, .02], part: 2, piv: f, hp, pri: 6 }); b.quad([addForbsSpecies(f, [-.15, .06, 0]), addForbsSpecies(f, [0, 0, 0]), addForbsSpecies(f, [.15, .06, 0]), addForbsSpecies(f, [0, .12, 0])], [0, .5, .8], { col: [.62, .22, .02], part: 2, piv: f, hp, pri: 6 }); continue; }
          for (let j = 0; j < k; j++) { const r = Math.sqrt((j + .5) / k), q = dir(j * GOLD, 1.45 - r * 1.05), g = addForbsSpecies(f, q, .115); if (b.q === 0 && j % 2) b.stem([f, g], .0025, .0025, GR2); b.fl(g, [q[0] * .8 + b.r(-.4, .4), b.n(.7, .5, 1), q[2] * .8 + b.r(-.4, .4)], .036 * b.n(1, 1.9, 1), .034 * b.n(1, 1.7, 1), mul([.70, .23, .015], b.r(.85, 1.1)), { hp, part: 2, piv: f, n: [q[0] * .5, 1, q[2] * .5] }); if (b.q === 0) for (let z = 0; z < 3; z++) b.fl(g, dir(z * 2.09 + j, -.15), .038, .028, mul([.74, .18, .012], b.r(.85, 1.15)), { hp, part: 2, piv: f }); } } } } },
  { id: 'white wild indigo', latin: 'Baptisia alba', H: 4.2, peak: .34, width: .12, dens: .012, drift: 40, thr: .5, single: .5, stiff: .45, comm: c(0, .2, .4, .9, .5, 0, .3, 0), far: [.76, .76, .66], farK: .9, autumn: [.15, .13, .09], d0: 30,
    make(b) { const L = lp(b), S = b.curve([0, 0, 0], [0, 1, 0], 2.0, 3, .04); b.stem(S, .025, .02, [.13, .15, .12], { pri: 5 }); const m = b.n(7, 6, 4); for (let i = 0; i < m; i++) { const a = i * GOLD, C = b.curve(b.at(S, .35 + .6 * i / m), dir(a, .55), b.r(.9, 1.3), b.n(3, 2, 1), .06, .25); b.stem(C, .012, .007, BLUEG); for (let k = 0; k < b.n(12, 5, 3); k++) { const p = b.at(C, .1 + .9 * k / b.n(12, 5, 3)), w = a + k * GOLD; if (b.q === 2) b.leaf(p, dir(w, .4), .3, .2, { col: L(BLUEG) }); else for (let j = -1; j < 2; j++) b.leaf(p, dir(w + j * .75, .5), b.n(.24, .24, .24), b.n(.085, .09, .1), { seg: b.n(1, 1, 1), wide: .65, col: L(BLUEG), prof: SPOON, droop: .15 }); } }
      const R = b.n(3, 3, 2); for (let i = 0; i < R; i++) { const a = i * 2.1, P = b.curve(b.at(S, 1), dir(a, 1.36), [2.1, 1.7, 1.5][i], b.n(4, 2, 1), .03, .05); b.stem(P, .012, .006, [.16, .15, .14], { pri: 3 }); const nf = b.n(30, 8, 3); for (let k = 0; k < nf; k++) { const t = .28 + .7 * k / nf, w = k * GOLD, p = b.at(P, t), o = dir(w, .15), g = addForbsSpecies(p, o, .035), hp = .9 - .8 * t; if (b.q) { b.fl(p, dir(w, .5), b.n(.1, .15, .25), b.n(.08, .11, .2), [.80, .80, .70], { part: 2, hp, piv: p }); continue; }
          b.stem([p, g], .003, .003, BLUEG); b.fl(g, dir(w, 1.0), .078, .078, [.82, .82, .74], { part: 2, hp, piv: g, at: .55 }); b.fl(g, dir(w - .35, .05), .08, .044, [.80, .80, .68], { part: 2, hp, piv: g }); b.fl(g, dir(w + .35, .05), .08, .044, [.80, .80, .68], { part: 2, hp, piv: g }); b.dome(g, addForbsSpecies(o, UP, -.4), .02, .075, [.10, .15, .06], [.12, .17, .07], hp, 3); } } } },
  { id: 'stiff goldenrod', latin: 'Solidago rigida', H: 3.6, peak: .82, width: .15, dens: .08, drift: 24, thr: .53, single: .35, stiff: .75, comm: c(0, .3, .8, .7, .1, 0, .1, 0), far: [.80, .48, .02], farK: .9, autumn: [.18, .07, .045], d0: 24,
    make(b) { const L = lp(b), m = b.n(2, 2, 2), sg = [.115, .15, .085]; for (let i = 0; i < b.n(7, 4, 2); i++) b.leaf([0, 0, 0], dir(i * GOLD, b.r(.8, 1.2)), b.r(.6, .9), .17, { seg: 3, col: L(sg), prof: SPOON }); for (let i = 0; i < m; i++) { const a = i * 2.8, S = b.curve([Math.cos(a) * .05, 0, Math.sin(a) * .05], dir(a, 1.42), b.r(2.9, 3.3), b.n(5, 3, 1), .03); b.stem(S, .014, .011, [.15, .17, .09], { pri: 4 }); for (let k = 0; k < b.n(12, 5, 2); k++) b.leaf(b.at(S, .18 + .055 * k * b.n(1, 2.2, 5)), dir(k * GOLD, .8), .30 - .012 * k, .095, { seg: 2, col: L(sg), prof: OVATE, droop: .1 });
        const e = S[S.length - 1]; for (let k = 0; k < b.n(26, 6, 3); k++) { const r = Math.sqrt((k + .5) / b.n(26, 6, 3)), g = addForbsSpecies(b.at(S, 1 - r * .1), dir(k * GOLD, 1.35 - r * .75), .22 + r * .16), hp = b.r(.2, .8); if (b.q < 2) b.stem([b.at(S, 1 - r * .12), g], .005, .004, sg, { pri: .4 }); tuft(b, g, b.n(.052, .09, .14), b.n(8, 2, 1), [.80, .44, .012], hp); } } } },
  { id: 'tall goldenrod', latin: 'Solidago altissima', H: 4.8, peak: .78, width: .14, dens: .17, drift: 34, thr: .62, single: .25, stiff: 1, comm: c(0, .05, .15, .6, .8, .1, .35, .1, .3), far: [.78, .50, .02], farK: 1.1, autumn: [.17, .11, .05], d0: 24,
    make(b) { const L = lp(b), S = b.curve([0, 0, 0], [0, 1, 0], 4.5, b.n(6, 3, 2), .03); b.stem(S, .013, .008, [.12, .14, .05], { pri: 4 }); for (let k = 0; k < b.n(34, 12, 4); k++) { const t = .08 + .7 * k / b.n(34, 12, 4); b.leaf(b.at(S, t), dir(k * GOLD, .55), .42 - .2 * t, b.n(.062, .09, .14), { seg: 2, droop: .4, col: L(GR), prof: LANCE }); }
      const m = b.n(16, 7, 4); for (let i = 0; i < m; i++) { const t = .76 + .24 * i / m, a = i * GOLD, len = .72 * (1.12 - i / m), C = b.curve(b.at(S, t), dir(a, .95), len, b.n(4, 2, 1), .02, -.6), hp = b.r(.2, .8); b.stem(C, .005, .003, GR2, { pri: .5 }); const nf = b.n(12, 3, 1); for (let k = 0; k < nf; k++) tuft(b, addForbsSpecies(b.at(C, .15 + .85 * (k + .5) / nf), UP, .025), b.n(.052, .09, .16), b.n(4, 1, 1), [.80, .50, .015], hp); } tuft(b, S[S.length - 1], b.n(.06, .1, .12), b.n(8, 2, 1), [.80, .50, .015], .5); } },
  { id: 'New England aster', latin: 'Symphyotrichum novae-angliae', H: 4.2, peak: .92, width: .14, dens: .08, drift: 24, thr: .56, single: .3, stiff: .8, comm: c(0, 0, .15, .6, 1, .2, .25, 0, .1), far: [.36, .14, .55], farK: .9, autumn: [.12, .085, .04], d0: 24,
    make(b) { asterPlant(b, { stems: b.n(4, 3, 2), H: 3.6, leaf: [.26, .058], lc: GR, heads: b.n(7, 5, 3), R: .08, petals: 26, wid: .015, col: [.27, .07, .46], disc: [.70, .38, .02], dens: b.n(16, 6, 2) }); } },
  { id: 'smooth blue aster', latin: 'Symphyotrichum laeve', H: 2.8, peak: .88, width: .14, dens: .09, drift: 22, thr: .54, single: .35, stiff: .8, comm: c(0, .15, .8, .7, .1, 0, .45, .05), far: [.38, .32, .68], farK: .8, autumn: [.15, .07, .05], d0: 24,
    make(b) { asterPlant(b, { stems: b.n(3, 3, 2), H: 2.4, leaf: [.26, .078], lc: BLUEG, heads: b.n(8, 5, 3), R: .062, petals: 17, wid: .016, col: [.27, .22, .60], disc: [.70, .48, .04], dens: b.n(12, 5, 2) }); } },
  { id: 'shooting star', latin: 'Dodecatheon meadia', H: 1.35, peak: .18, width: .1, dens: .14, drift: 18, thr: .52, single: .3, stiff: .8, spring: 1, comm: c(0, 0, .4, .7, .15, 0, .7, .1), far: [.72, .50, .64], farK: .7, autumn: [.17, .13, .06], d0: 22,
    make(b) { const L = lp(b); for (let i = 0; i < b.n(8, 5, 2); i++) b.leaf([0, 0, 0], dir(i * GOLD, b.r(.35, .8)), b.r(.4, .6), .13, { seg: 4, col: L([.11, .20, .05]), prof: SPOON, droop: .3 }); const S = b.curve([0, 0, 0], [.02, 1, 0], 1.2, b.n(3, 2, 1), .02); b.stem(S, .009, .007, [.17, .16, .08], { pri: 5 }); const e = S[S.length - 1];
      for (let i = 0; i < b.n(9, 6, 4); i++) { const a = i * GOLD, C = b.curve(e, dir(a, .95), b.r(.18, .28), b.n(4, 2, 1), .02, -1.9), f = C[C.length - 1], hp = b.r(.1, .9); b.stem(C, .004, .003, [.2, .17, .1], { pri: .5 }); const D = [Math.cos(a) * .2, -1, Math.sin(a) * .2]; if (b.q === 2) { b.fl(addForbsSpecies(f, UP, -.05), [Math.cos(a) * .2, 1, Math.sin(a) * .2], .16, .11, [.78, .55, .70], { part: 2, hp, at: .8 }); continue; }
        b.fl(f, D, .065, .022, [.35, .16, .04], { part: 3, hp, at: .25 }); const np = b.n(5, 3, 1); for (let k = 0; k < np; k++) { const w = k / np * 6.283 + i; b.fl(f, [Math.cos(w) * .45, 1, Math.sin(w) * .45], .105, b.n(.034, .05, .05), [.66, .40, .58], { part: 2, hp, piv: f, col2: [.62, .42, .12] }); } } } },
  { id: 'golden alexanders', latin: 'Zizia aurea', H: 1.9, peak: .2, width: .13, dens: .12, drift: 24, thr: .56, single: .25, stiff: .9, comm: c(0, 0, .1, .7, .9, .1, .5, .15), far: [.80, .66, .03], farK: .9, autumn: [.16, .06, .04], d0: 22,
    make(b) { const L = lp(b), m = b.n(4, 4, 2); for (let i = 0; i < m; i++) { const a = i * GOLD, S = b.curve([Math.cos(a) * .04, 0, Math.sin(a) * .04], dir(a, 1.25), b.r(1.3, 1.75), b.n(3, 2, 1), .06, .15); b.stem(S, .009, .006, GR2); for (let k = 0; k < b.n(4, 2, 1); k++) { const p = b.at(S, .1 + .18 * k), w = a + k * 2.4, d = dir(w, .7), e = addForbsSpecies(p, d, .26 - .03 * k); b.stem([p, e], .004, .004, GR2); for (let j = -1; j < 2; j++) b.leaf(e, dir(w + j * .85, .35), .2, .085, { seg: 2, col: L(GR), tip: L(GR2), prof: OVATE }); }
        const e = S[S.length - 1], hp = b.r(.2, .8); for (let k = 0; k < b.n(14, 5, 2); k++) { const r = Math.sqrt((k + .5) / b.n(14, 5, 2)), g = addForbsSpecies(e, dir(k * GOLD, 1.5 - r * .95), .16); if (b.q < 2) b.stem([e, g], .003, .0025, GR2, { pri: .4 }); for (let j = 0; j < b.n(6, 1, 1); j++) b.fl(addForbsSpecies(g, [b.r(-.024, .024) * b.n(1, 0, 0), b.r(-.004, .008), b.r(-.024, .024) * b.n(1, 0, 0)]), [b.r(-1, 1), .5, b.r(-1, 1)], b.n(.024, .075, .16), b.n(.02, .07, .14), mul([.82, .66, .02], b.r(.8, 1.1)), { hp, part: 2, piv: g }); } } } },
  { id: "culver's root", latin: 'Veronicastrum virginicum', H: 5.0, peak: .53, width: .14, dens: .028, drift: 28, thr: .55, single: .2, stiff: .8, comm: c(0, 0, .1, .75, .8, .1, .55, .1), far: [.74, .73, .70], farK: .8, autumn: [.12, .075, .035], d0: 28,
    make(b) { const L = lp(b), m = b.n(2, 2, 1); for (let i = 0; i < m; i++) { const a = i * 2.7, S = b.curve([Math.cos(a) * .08, 0, Math.sin(a) * .08], dir(a, 1.46), i ? 3.7 : 4.1, b.n(6, 3, 2), .025); b.stem(S, .013, .009, GR2, { pri: 5 }); const nw = b.n(8, 4, 3); for (let k = 0; k < nw; k++) { const p = b.at(S, .16 + .72 * k / nw); for (let j = 0; j < b.n(5, 4, 2); j++) b.leaf(p, dir(k * .6 + j * 6.2832 / b.n(5, 4, 2), .3), .42, b.n(.085, .095, .14), { seg: 2, droop: .3, col: L(GR), tip: L(GR2) }); }
        const e = S[S.length - 1], ns = b.n(6, 5, 3); for (let k = 0; k < ns; k++) { const w = k * 6.2832 / (ns - 1), p = k ? b.at(S, .95) : e, C = b.curve(p, k ? dir(w, .75) : UP, k ? .55 : .8, b.n(4, 2, 1), .03, k ? .55 : 0), l = C.length - 1; if (b.q) b.stem([.14, .55, 1].slice(b.q - 1).map(t => b.at(C, t)), b.mid ? .013 : .021, .004, b.mid ? [.36, .38, .28] : [.42, .43, .34], { pri: 9, rod: 1 }); else b.stem(C, .009, .004, [.24, .27, .17], { pri: 4 }); const nf = b.mid ? 9 : b.n(80, 5, 0), hh = b.r(-.1, .1); for (let j = 0; j < nf; j++) { const t = .16 + .84 * j / nf, z = j * GOLD, rr = (1.1 - .75 * t), q = b.at(C, t); b.fl(q, dir(z, b.r(.15, 1.15)), b.n(.066, .085, .2) * rr, b.n(.042, .055, .14) * rr, mul([.66, .66, .62], b.r(.85, 1.08)), { part: 4, pri: b.q ? 60 : 4, hp: Math.min(1, Math.max(0, .9 - .8 * t + hh)), piv: q }); } } } } },
  { id: 'sawtooth sunflower', latin: 'Helianthus grosseserratus', H: 7.4, peak: .8, width: .13, dens: .05, drift: 46, thr: .66, single: .08, stiff: .9, comm: c(0, 0, .02, .3, 1, .35, .05, 0), far: YEL, farK: 1, autumn: [.12, .075, .035], d0: 32,
    make(b) { const L = lp(b), S = b.curve([0, 0, 0], [0, 1, 0], 6.8, b.n(7, 4, 2), .025); b.stem(S, .024, .011, RED, { pri: 6 }); for (let k = 0; k < b.n(26, 12, 5); k++) { const t = .12 + .75 * k / b.n(26, 12, 5); b.leaf(b.at(S, t), dir(k * GOLD, .55), .72 * (1.05 - .5 * t), b.n(.13, .16, .24), { seg: 3, droop: .5, col: L(GR), prof: LANCE }); }
      const m = b.n(10, 8, 5); for (let i = 0; i < m; i++) { const a = i * GOLD, C = b.curve(b.at(S, .72 + .28 * i / m), dir(a, .9), b.r(.45, .75), b.n(3, 2, 1), .05, .3); b.stem(C, .008, .006, RED); b.ray(C[C.length - 1], norm([Math.cos(a) * .7, .9, Math.sin(a) * .7]), { petals: 14, len: .12, wid: .040, droop: .05, col: [.88, .55, .015], col2: [.80, .42, .01], discR: .032, discH: .02, disc: [.42, .27, .03], hp: b.r(.1, .95) }); } } },
  { id: 'wild geranium', latin: 'Geranium maculatum', H: 1.6, peak: .15, width: .11, dens: .30, drift: 20, thr: .48, single: .4, stiff: 1.1, comm: c(0, 0, 0, .03, 0, 0, 1, .55), far: [.62, .32, .58], farK: .6, autumn: [.26, .06, .03], d0: 20,
    make(b) { const L = lp(b); for (let i = 0; i < b.n(7, 5, 3); i++) { const a = i * GOLD, e = addForbsSpecies([0, 0, 0], dir(a, b.r(.75, 1.2)), b.r(.7, 1.05)); b.stem([[0, 0, 0], e], .005, .004, GR2); palm(b, e, a, b.r(.2, .27), L(GR)); } const S = b.curve([0, 0, 0], [0, 1, 0], .95, b.n(3, 2, 1), .04); b.stem(S, .008, .006, GR2); const e = S[S.length - 1]; for (const s of [0, 3.14]) { const g = addForbsSpecies(e, dir(s + .4, .3), .15); b.stem([e, g], .004, .004, GR2); palm(b, g, s + .4, .19, L(GR)); }
      for (let i = 0; i < b.n(5, 4, 3); i++) { const a = i * GOLD, f = addForbsSpecies(e, dir(a, .95), b.r(.35, .55)); b.stem([e, f], .004, .003, GR2, { pri: .5 }); flower5(b, f, norm([Math.cos(a) * .5, 1, Math.sin(a) * .5]), b.n(.062, .066, .08), [.56, .24, .52], [.50, .45, .35], b.r(.1, .95), .8); } } },
  { id: 'wild columbine', latin: 'Aquilegia canadensis', H: 2.0, peak: .17, width: .12, dens: .08, drift: 16, thr: .5, single: .3, stiff: 1.4, comm: c(0, .05, .02, 0, 0, 0, .8, .4), far: [.70, .08, .04], farK: .4, autumn: [.16, .08, .05], d0: 20,
    make(b) { const L = lp(b); for (let i = 0; i < b.n(8, 5, 3); i++) { const a = i * GOLD, e = dir(a, b.r(.7, 1.2)).map(v => v * b.r(.45, .8)); b.stem([[0, 0, 0], e], .004, .003, GR2); for (let j = -1; j < 2; j++) { const g = addForbsSpecies(e, dir(a + j * 1.1, .4), .09); if (b.q === 0) for (let k = -1; k < 2; k++) b.leaf(g, dir(a + j * 1.1 + k * .8, .2), .1, .07, { seg: 1, col: L(BLUEG), wide: .7 }); else b.leaf(e, dir(a + j * 1.1, .3), .2, .15, { seg: 1, col: L(BLUEG), wide: .7 }); } }
      const S = b.curve([0, 0, 0], [.03, 1, 0], 1.5, b.n(4, 2, 1), .05); b.stem(S, .006, .004, [.17, .12, .07]); for (let i = 0; i < b.n(5, 4, 3); i++) { const a = i * GOLD, C = b.curve(b.at(S, .55 + .45 * i / b.n(5, 4, 3)), dir(a, 1.15), b.r(.35, .5), b.n(5, 2, 1), .02, -1.5), f = C[C.length - 1], hp = b.r(.1, .9); b.stem(C, .003, .0025, [.2, .1, .07], { pri: .5 });
        const np = b.n(5, 2, 1); for (let k = 0; k < np; k++) { const w = k / np * 6.283 + i, o = dir(w, 0); b.fl(addForbsSpecies(f, o, .012), [o[0] * .28, 1, o[2] * .28], .13, b.n(.026, .05, .09), [.55, .03, .02], { part: 2, hp, piv: f, at: .2 }); if (b.q === 0) { b.fl(addForbsSpecies(f, o, .014), [o[0] * .35, -1, o[2] * .35], .06, .035, [.82, .60, .12], { part: 2, hp, piv: f }); b.fl(f, [Math.cos(w + .6) * .9, -.5, Math.sin(w + .6) * .9], .07, .028, [.52, .035, .025], { part: 2, hp, piv: f }); } } b.fl(f, [0, -1, 0], .1, .018, [.8, .6, .1], { part: 2, hp }); } } },
];
// ---- shared plant pieces ----
function cutLeaf(b, P, len, col, k) { // compass plant: narrow midrib with 6-8 pairs of long forward-pointing lobes, blade held upright
  const S = P.length - 1, mid = [.22, .25, .10]; if (b.q === 2) { const d = norm(addForbsSpecies(P[S], P[0], -1)); b.leaf(P[0], d, len, len * .3, { seg: 1, col, roll: 1.3, part: 5, wide: .6 }); return; } b.stem(P, .013, .005, mid, { pri: 2 }); const nl = b.n(6, 3, 1); const o = norm([P[S][0] - P[0][0], 0, P[S][2] - P[0][2]]), sd = norm(addForbsSpecies([0, .85, 0], crossForbsSpecies(o, UP), .5 * (k % 2 ? 1 : -1)));
  for (let i = 0; i < nl; i++) { const t = .22 + .7 * i / nl, p = b.at(P, t), d = norm(addForbsSpecies(b.at(P, Math.min(1, t + .1)), b.at(P, t - .1), -1)), l = len * .34 * Math.sin(Math.PI * (.22 + .72 * t)) * b.r(.85, 1.15); for (const s of [-1, 1]) { const v = norm(addForbsSpecies(mul(d, .8), sd, s)), n = norm(crossForbsSpecies(v, d)), e = addForbsSpecies(p, v, l), w = l * b.n(.095, .2, .3); const m = addForbsSpecies(p, v, l * .55), q = norm(crossForbsSpecies(n, v)); const nn = n[1] < 0 ? mul(n, -1) : n; b.quad([addForbsSpecies(p, d, -w * .9), addForbsSpecies(m, q, -w), e, addForbsSpecies(m, q, w)], nn, { col, part: 5, fl: [.1, .3, .6, .3], piv: p }); if (b.q === 0) b.fl(m, norm(addForbsSpecies(v, d, 1.1)), l * .38, w * 1.1, col, { part: 5 }); } }
  b.leaf(b.at(P, .9), norm(addForbsSpecies(P[S], P[S - 1], -1)), len * .22, len * .05, { seg: 1, col, roll: 1.2, part: 5 }); }
function pinnate(b, base, d, len, n, ll, lw, col, droop = .35) { // feather leaf: n leaflets along a stalk
  if (b.q === 2) { b.leaf(base, d, len, ll * 1.3, { seg: 1, col }); return; } const P = b.curve(base, d, len, b.n(3, 1, 1), .02, -droop); b.stem(P, .004, .0025, mul(col, 1.3), { pri: .5 }); const e = P[P.length - 1], f = norm([d[0], 0, d[2]]), s = [-f[2], 0, f[0]]; if (b.q) { n = Math.max(1, Math.round(n / 2)); lw *= 1.8; ll *= 1.15; } b.leaf(e, norm(addForbsSpecies(f, UP, .1)), ll, lw, { seg: 2, col });
  for (let i = 0; i < n; i++) { const p = b.at(P, .2 + .72 * i / n); for (const k of [-1, 1]) b.leaf(p, norm(addForbsSpecies(addForbsSpecies(mul(s, k), f, .6), UP, .2)), ll * b.r(.85, 1.1), lw, { seg: ll > .15 ? 2 : 1, col, droop: .25 }); } }
function palm(b, e, a, R, col) { const n = b.n(5, 3, 1); if (b.q === 2) { const f = dir(a, 0), s = [-f[2], 0, f[0]]; b.quad([addForbsSpecies(e, f, -R), addForbsSpecies(e, s, -R), addForbsSpecies(e, f, R), addForbsSpecies(e, s, R)], [0, 1, 0], { col, part: 0 }); return; } for (let i = 0; i < n; i++) { const w = a + (i - (n - 1) / 2) * 1.12 * 5 / n / 1.05; if (b.q) b.leaf(e, dir(w, .05), R, R * .75, { seg: 1, col, droop: .2, wide: .7 }); else { b.leaf(e, dir(w, .1), R, R * .42, { seg: 2, col, droop: .2, prof: t => .25 + .75 * Math.sin(Math.PI * Math.min(1, t * .95 + .05)) }); for (const s of [-.45, .45]) b.leaf(addForbsSpecies(e, dir(w, .08), R * .5), dir(w + s, .05), R * .42, R * .17, { seg: 1, col, droop: .2 }); } } }
function flower5(b, c, n, R, col, eye, hp, wid = 1) { const [N, A, B] = b.frame(n); b.headTop = Math.max(b.headTop, c[1]); if (b.mid) { for (const k of [0, 1]) { const w = k * 1.5708 + b.r(-.3, .3), X = addForbsSpecies(mul(A, Math.cos(w)), B, Math.sin(w)), Y = crossForbsSpecies(N, X); b.quad([addForbsSpecies(c, X, -R), addForbsSpecies(addForbsSpecies(c, Y, -R * .42), N, .003 * k), addForbsSpecies(c, X, R), addForbsSpecies(addForbsSpecies(c, Y, R * .42), N, .003 * k)], N, { col, part: 2, piv: c, hp, pri: 6 }); } return; } if (b.q) { const w = b.r(0, 6), X = addForbsSpecies(mul(A, Math.cos(w)), B, Math.sin(w)), Y = crossForbsSpecies(N, X), y = R * (b.q === 1 ? .55 : .9); b.quad([addForbsSpecies(c, X, -R), addForbsSpecies(c, Y, -y), addForbsSpecies(c, X, R), addForbsSpecies(c, Y, y)], N, { col, part: 2, piv: c, hp, pri: 6 }); return; } for (let i = 0; i < 5; i++) { const a = i * 1.2566, o = addForbsSpecies(mul(A, Math.cos(a)), B, Math.sin(a)); b.fl(addForbsSpecies(c, o, R * .08), addForbsSpecies(o, N, .12), R * .95, R * wid, col, { part: 2, hp, piv: c, n: N, at: .62, upv: N, col2: mixForbsSpecies(col, eye, .35) }); } b.quad([addForbsSpecies(c, A, -R * .2), addForbsSpecies(c, B, -R * .2), addForbsSpecies(addForbsSpecies(c, A, R * .2), N, .003), addForbsSpecies(addForbsSpecies(c, B, R * .2), N, .003)], N, { col: eye, part: 3, piv: c, hp }); }
function tuft(b, c, R, n, col, hp) { b.headTop = Math.max(b.headTop, c[1]); if (b.q === 2 || n === 1) { b.quad([addForbsSpecies(c, [-R, 0, 0]), addForbsSpecies(c, [0, R * .25, -R * .9]), addForbsSpecies(c, [R, R * .3, 0]), addForbsSpecies(c, [0, R * .7, R * .9])], [.1, .9, .2], { col, part: 4, piv: c, hp, pri: 5 }); return; } for (let i = 0; i < n; i++) { const d = dir(i * GOLD + b.r(0, 1), b.r(.1, 1.4)); b.fl(addForbsSpecies(c, d, R * .15), addForbsSpecies(d, [b.r(-.4, .4), b.r(-.2, .4), b.r(-.4, .4)]), R * 1.0, R * .6, mul(col, b.r(.8, 1.15)), { part: 4, hp, piv: c, n: norm(addForbsSpecies(d, UP, .8)) }); } }
function cone(b, c, R, h, n, col) { for (let i = 0; i < n; i++) { const t = (i + .5) / n, a = i * GOLD, r = R * Math.sqrt(1 - t * t * .92), p = addForbsSpecies(c, [Math.cos(a) * r * .72, t * h * .9, Math.sin(a) * r * .72]), d = dir(a + b.r(-.25, .25), .15 + t * 1.25), k = b.q ? 1.9 : 1; b.fl(p, d, R * .42 * b.r(.75, 1.25) * k ** .5, R * .13 * k, mul(col, b.r(.65, 1.5)), { part: 3, n: d, col2: mul(col, .22), at: .35, pri: 40 }); } }
function asterPlant(b, o) { const L = lp(b); for (let i = 0; i < o.stems; i++) { const a = i * GOLD, S = b.curve([Math.cos(a) * .07, 0, Math.sin(a) * .07], dir(a, 1.36), o.H * b.r(.85, 1), b.n(5, 3, 1), .04, .1); b.stem(S, .011, .006, [.15, .12, .06], { pri: 3 }); for (let k = 0; k < o.dens; k++) b.leaf(b.at(S, .1 + .72 * k / o.dens), dir(k * GOLD, .5), o.leaf[0] * b.r(.8, 1.1), o.leaf[1] * b.n(1, 1.4, 2.4), { seg: 2, droop: .25, col: L(o.lc) });
    for (let k = 0; k < o.heads; k++) { const w = k * GOLD, t = .62 + .38 * (k + 1) / o.heads, C = b.curve(b.at(S, t), dir(w, .85), .15 + .75 * (1.05 - t), b.n(3, 1, 1), .06, .35), e = C[C.length - 1]; b.stem(C, .005, .004, GR2, { pri: .5 }); b.ray(e, norm([Math.cos(w) * .6, 1, Math.sin(w) * .6]), { petals: o.petals, len: o.R * .78, wid: o.wid, droop: .02, simple: 1, col: o.col, col2: mul(o.col, .8), discR: o.R * .3, discH: .02, disc: o.disc, hp: b.r(.05, .95) }); } } }

/* ============ Flowers ======================================================================================================= */
// Prairie and savanna wildflowers. Real plants near the camera, coarse plants farther out, and beyond that one soft sheet of flower colour laid over the grass, gone by about 1500 ft.
// Where a plant stands is a pure function of world position (integer hash per cell + communities()); the CPU only keeps a sliding cache of nearby tiles and hands the visible ones to the GPU.
const QForbs = { density: 1, minPx: .75, tint: .42 }; // density 1 = natural plant numbers; minPx = thinnest stem in pixels; tint = strength of the far flower colour, 0..1
// Per quality level. near, simple: full plants reach d0 * near feet, middling ones d0 * simple (d0 = 20-34 ft per species; near 0 = no full plants). mid: simple -> coarse, ft. coarse: coarse plants end, ft (limit 215).
// tris: triangle budget; where flowers stand unusually thick all these distances draw in together until it fits. cap*: quads per plant. merge: all full plants in one draw. lite: light and haze worked out per corner, no pixel is thrown away. cells: far colour sheet, [cell ft, half width in cells]
const LEVELSForbs = [
  { tris: 56e3, near: 0, simple: .42, mid: 28, coarse: 140, capL0: 0, capLM: 130, capL1: 32, capL2: 4, merge: true, lite: true, sheet: [[48, 16], [96, 16]] },
  { tris: 140e3, near: .27, simple: .62, mid: 38, coarse: 170, capL0: 460, capLM: 130, capL1: 42, capL2: 5, merge: true, lite: true, sheet: [[24, 16], [48, 16], [96, 16]] },
  { tris: 290e3, near: .32, simple: .672, mid: 40, coarse: 200, capL0: 900, capLM: 150, capL1: 44, capL2: 7, merge: false, lite: false, sheet: [[24, 16], [48, 16], [96, 16]] },
];
const NSForbs = SPECIESForbsSpecies.length, TS = 16, TC = 100, TG = 32; // near tiles 16 ft, up to 100 candidates each, 32x32 tile cache
const MAX0 = 420, MAXM = 1500, MAX1 = 5000, MAX2 = 14000, TN = 128, TCELL = 24, CL = 160; // far colour map: 128 x 128 cells of 24 ft; cloud shade: 4 x 4 points 160 ft apart
const hashForbs = (a, b, c) => { let h = Math.imul(a, 0x8da6b343) ^ Math.imul(b, 0xd8163841) ^ Math.imul(c, 0xcb1ab31f); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
const ssForbs = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function vnForbs(x, y, k) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = hashForbs(i, j, k), b = hashForbs(i + 1, j, k), c = hashForbs(i, j + 1, k), d = hashForbs(i + 1, j + 1, k); return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v; }
const drift = (s, k, x, y) => { const n = vnForbs(x / s.drift + 3.7 * k, y / s.drift - 1.9 * k, 100 + k) * .62 + vnForbs(x / s.drift * 2.3, y / s.drift * 2.3, 200 + k) * .38; return ssForbs(s.thr - .02, s.thr + .16, n); };
const showy = (s, S) => { const b = Math.abs((S - s.peak) / s.width); return 1 - ssForbs(.75, 1.15, b); };

const COMMONForbs = ENV_GLSL + FIELD_GLSL + /* glsl */`
#define NS ${NSForbs}
uniform vec4 uS0[NS], uS1[NS], uS2[NS]; uniform vec4 uLod; uniform float uPx, uSimple; uniform mat4 uCl; uniform vec2 uClAt;
varying vec3 vC, vU;
#ifndef LITE
varying vec3 vT, vN, vW; varying vec4 vI;
#endif
// drifting cloud shade, bilinear between 16 points the CPU works out each frame
#ifdef SKY_SHADE
float cloudHere(vec2 p){ return cloudShade(p); }
#else
float cloudHere(vec2 p){ if(uClouds<=0.) return 1.; vec2 g=clamp((p-uClAt)/160.,0.,2.999), i=floor(g), f=g-i; int a=int(i.x), b=int(i.y); return mix(mix(uCl[b][a],uCl[b][a+1],f.x),mix(uCl[b+1][a],uCl[b+1][a+1],f.x),f.y); }
#endif
// leafLight without the wet shine: living stems and flower heads are dull. sp = strength of a broad soft sheen
vec3 dullLight(vec3 wp, vec3 alb, vec3 trans, vec3 n, vec3 v, float ao, float sh, float sp){ alb=weatherHard(weather(alb,-1.),n,wp,1.); trans*=1.-.8*max(uSnow,uFrost*.6); float nl=dot(n,uSunDir), dif=max(0.,(nl+.35)/1.35), back=max(0.,(-nl+.45)/1.45), w=max(dot(-v,uSunDir),0.); w*=w; float thru=back*(.45+1.1*w*w);
  float h=max(dot(n,normalize(v+uSunDir)),0.); h*=h; h*=h; h*=h; return alb*(uSunCol*dif*sh*.8+mix(uBounceCol,uSkyCol,n.y*.5+.5)*ao)+trans*uSunCol*thru*sh*mix(.45,1.,ao)+uSunCol*h*sp*sh*ao; }
vec3 unp(float f){ return vec3(mod(f,256.),mod(floor(f/256.),256.),floor(f/65536.))/255.; }
vec2 rot(vec2 v,float a){ float c=cos(a),s=sin(a); return vec2(c*v.x-s*v.y,s*v.x+c*v.y); }
`;
const MARKS = /* glsl */`
vec3 marks(vec3 a){
  if(vU.z>.5){ float u=abs(vU.x), w=fwidth(vU.x)+.02, side=abs(fract(vU.y*7.+u*1.1)-.5); a*=1.+.35*(1.-smoothstep(.03,.03+w*1.5,u))*(1.-smoothstep(.1,.4,w)); a*=1.-.14*smoothstep(.32,.5,side)*(1.-smoothstep(.06,.3,w)); a*=.94+.12*step(0.,vU.x); }
  if(vU.z<-.5){ float w=fwidth(vU.x)*2.4+.001, r=abs(fract(vU.x*2.4+.25)-.5)*2., e=1.-smoothstep(.15,.7,w), m=1.-e*(.20*smoothstep(.55,1.,r)+.10*vU.x*vU.x); a*=m*(.82+.24*vU.y); }
  return a; }`;
const FRAGL = COMMONForbs + MARKS + /* glsl */`
void main(){ gl_FragColor=vec4(marks(vC),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FRAGForbs = COMMONForbs + MARKS + /* glsl */`
void main(){ float k=vI.x; if(k<.995){ float d=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if(vI.y>.5? d>=k : d<1.-k) discard; }
  vec3 n=normalize(vN), v=normalize(uCam-vW); if(dot(n,v)<0.) n=-n; vec3 a=marks(vC), t=vT*a/max(vC,vec3(1e-4));
  gl_FragColor=vec4(airFog(dullLight(vW,a,t,n,v,vI.w,vI.z,vU.z>.5?.045:.012),vW),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// iA = map x, map y, yaw, size.  iB = species + seed, ground height, sun visibility, canopy
const PLANT = /* glsl */`
#ifdef LITE
// the same gusts as windAt() from the two broadest waves only; the small ripple is lost on a flower
vec2 windLite(vec2 p){ float sp=length(uWind); vec2 d=uWind/max(sp,.01), n=vec2(-d.y,d.x), q=vec2(dot(p-uWindRun*1.6,uGustDir),dot(p-uWindRun*1.6,vec2(-uGustDir.y,uGustDir.x))); vec2 e=q*vec2(.022,.009); float g=vn(e)*.6+vn(mat2(1.6,1.2,-1.2,1.6)*e)*.4; return (d*(.42+1.5*g*g)+n*(g-.5)*.2)*clamp(sp/34.,0.,1.); }
#define WIND windLite
#define DAPPLE (iB.w<.01?1.:mix(1.,smoothstep(-.13,.10,vn(P*.42+uTime*.03)*.6+vn(P*1.7+9.)*.4-mix(0.,.63,iB.w))*.94+.06,smoothstep(0.,.25,iB.w)))
#else
#define WIND windAt
#define DAPPLE dapple(P+p.xz*vec2(1.,-1.),W.y,iB.w)
#endif
void plant(vec4 T0, vec4 T1, vec4 T2, vec4 iA, vec4 iB){
  int s=int(iB.x); vec4 A=uS0[s], B=uS1[s], C=uS2[s]; float sd=fract(iB.x), H=A.x; vec2 P=iA.xy; float z=iB.y; vec3 root=vec3(P.x,z,-P.y); float d=distance(root,uCam);
  float s2=fract(sd*17.31), s3=fract(sd*91.7), dj=d*(.94+.12*s2);
  float uS_=uSeason; if(uS_>.5) uS_=mix(uS_,.5+(uS_-.5)*.12,1.-smoothstep(35.,85.,fB(P).x+(s3-.5)*24.)); // wet banks are a season behind the ripening prairie
  // level-of-detail hand-over in a short band: at quality 2 the two levels share pixels, below that they share leaves and petals
  float d0=B.x*uLod.x, d1=B.x*uSimple, k, in_=1.;
#ifdef LITE
  #define BA 1.6
  #define BB 2.4
#else
  #define BA .35
  #define BB .7
#endif
#if LV==0
  k=1.-smoothstep(d0-BA,d0,dj); in_=0.;
#elif LV==3
  k=uLod.x<=0.?1.:smoothstep(d0-BA,d0,dj); if(k>.995){ k=1.-smoothstep(d1-BB,d1,dj); in_=0.; }
#elif LV==1
  k=smoothstep(d1-BB,d1,dj); if(k>.995){ k=1.-smoothstep(uLod.y-BB*2.,uLod.y,dj); in_=0.; }
#else
  k=smoothstep(uLod.y-BB*2.,uLod.y,dj);
#endif
  float far=1.;
#if LV==2
  { float bs=abs((uS_-A.z)/A.w); if(1.-smoothstep(.75,1.15,bs)<.2 && (fract(sd*29.3)<.75||H>5.)) far=1.-smoothstep(uLod.y,uLod.y+16.,dj); }
  far*=1.-smoothstep(.0,.12,smoothstep(uLod.y*1.15,uLod.z,d)-fract(sd*53.9)*.88);
#endif
  // a plant right at the eye sinks away instead of filling the picture
  { float up=max(0.,uCam.y-z-H*iA.w); far*=smoothstep(.9,H>5.?3.6:2.3,sqrt(dot(root.xz-uCam.xz,root.xz-uCam.xz)+up*up)); }
  if(k<=.004||far<=.01){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec3 m=unp(T1.w), o=unp(T2.w), col=unp(T0.w); col*=col; float part=floor(m.x*255.+.5), flex=m.y, stalk=step(7.5,part); part-=8.*stalk;
#ifdef LITE
  if(k<.999){ float th=fract((part<1.||part>4.?float(gl_VertexID/4)*.618034:0.)+sd*7.); if(in_>.5? th>=k : th<1.-k){ gl_Position=vec4(2.,2.,2.,1.); return; } } // leaves change over one by one, a stem and its flowers together
#endif
  float S=uS_+(s2-.5)*.07;
  float b=(S-A.z)/A.w+(m.z-.5)*1.1;                          // this flower head: below -1 bud, -1..1 open, above 1 gone to seed
  float open=smoothstep(-1.15,-.55,b), done=smoothstep(.85,1.15,b), old=smoothstep(.74,1.06,S+(.35-T0.y/H)*.22-max(A.z-.7,0.)*.5+clamp(.7-A.z,0.,.25)*.7);
  if(stalk>.5&&fract(sd*43.7)>C.w){ gl_Position=vec4(2.,2.,2.,1.); return; } // most plants of the big prairie docks are leaves only
  float grow=B.z>.5? smoothstep(A.z-.32,A.z-.02,S)*(1.-smoothstep(A.z+.28,A.z+.5,S)) : mix(.22,1.,smoothstep(A.z-.62,A.z-.08,S));
  if(B.z>.5) old=max(old,smoothstep(A.z+.12,A.z+.36,S));
  float size=iA.w*grow*far; if(size<.03){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec3 p=T0.xyz, q=T1.xyz, n=T2.xyz; if(stalk>.5){ float g=mix(.3,1.,smoothstep(A.z-A.w*1.6,A.z-A.w*.3,S)); p.y*=g; if(part!=1.) q.y*=g; } vec3 dry=C.xyz*(.75+.5*s3);
  vec3 tr=col*vec3(1.3,1.35,.5)*.75;
  if(part==0.||part==5.||part==1.){ col=mix(col,dry*(part==1.?.8:1.),old*(.65+.35*fract(sd*7.7+m.z))); col*=mix(vec3(1.35,1.3,.8),vec3(1.),smoothstep(.05,.35,S)); col*=vec3(1.+(s3-.5)*.3,1.,1.+(s2-.5)*.4); tr=col*vec3(1.35,1.3,.55)*mix(.8,.35,old); if(part==5.){ tr*=.55; p.y*=1.-.3*old; } if(part==1.) tr*=.15; }
  if(part==2.){ float sh=mix(.18,1.,open)*(1.-done); p=q+(p-q)*mix(vec3(sh*.5,sh,sh*.5),vec3(sh),open); col=mix(vec3(.16,.22,.06),col,smoothstep(-1.,-.5,b)); col=mix(col,dry*1.4,smoothstep(.55,1.,b)*.8); col*=.72*(.80+.34*s3+.18*(m.z-.5)); col=mix(col,vec3(dot(col,vec3(.3,.6,.1))),.03+.12*s2); tr=col*.55; }
  if(part==3.){ float g=mix(.55,1.,open); p=q+(p-q)*g; col=mix(mix(vec3(.13,.19,.05),col,open),mix(dry*.8,vec3(.05,.03,.018),.5),done); tr=col*.1; }
  if(part==4.){ float sh=mix(.55,1.,open); p=q+(p-q)*sh; col=mix(mix(mix(vec3(.13,.19,.06),col,.42),col,smoothstep(-1.,-.5,b)),mix(dry,vec3(.34,.27,.18),.55),done); col*=.8*(.78+.36*s3+.2*(m.z-.5)); col=mix(col,vec3(dot(col,vec3(.3,.6,.1))),.08+.16*s2); tr=col*.5; }
  if(part==1.&&flex>.5){ col=mix(vec3(.12,.17,.06),col,open*(1.-done)); flex=0.; } // a whole flower spike drawn as one rod
  float r=0.; vec3 ax=n; if(part==1.){ r=q.x; }
#if LV==2
  if(part==1.) p.y=max(p.y,(H>3.5?0.:.6)*H); else if(part>=2.&&part<=4.) { p=q+(p-q)*mix(1.,.8,smoothstep(50.,130.,d)); float g=.6*smoothstep(40.,170.,d); col=mix(col,vec3(.17,.20,.06),g); tr=mix(tr,vec3(.10,.13,.03),g); } // flowers sink into the grass colour with distance
#endif
  // place: turn, size, small lean of its own
  p*=size; p.xz=rot(p.xz,iA.z); n.xz=rot(n.xz,iA.z); vec2 lean=(vec2(s3,fract(sd*37.))-.5)*.16;
  // wind: the whole plant bends from its foot, later and slower than the grass
  float sp=length(uWind); vec2 wd=uWind/max(sp,.01), w=WIND(P-wd*sp*.45); float ws=length(w), om=1.9*pow(5./max(H,1.),.45); float sway=sin(uTime*om+sd*40.+dot(P,vec2(.13,.09)))*.22+sin(uTime*om*1.73+sd*77.)*.09;
  vec2 bend=lean+(w*(1.+sway)+vec2(-w.y,w.x)*sway*.7)*B.y*.40; float Hs=H*size, t=clamp(p.y/Hs,0.,1.2), bl=length(bend); bend*=min(1.,.95/max(bl,.001)); vec2 off=bend*Hs*t*t*.8;
  p.x+=off.x; p.z-=off.y; p.y-=dot(off,off)/max(2.*p.y,.2)*.9; n=normalize(n+vec3(bend.x*t,0.,-bend.y*t)*(part==1.?-0.:.4)); if(part==1.) ax=normalize(ax*vec3(1.)+vec3(bend.x*t*1.4,0.,-bend.y*t*1.4));
  float ft=uTime*(5.+3.*s2)+dot(T1.xyz,vec3(31.,17.,23.))+sd*60.; p+=flex*ws*size*.075*vec3(sin(ft),cos(ft*1.31)*.8,sin(ft*.83+1.));
  vec3 W=root+p; W.y-=.03;
  vec3 view=normalize(uCam-W);
  if(part==1.){ vec3 side=normalize(cross(ax,view)); float rr=max(abs(r)*size,uPx*d*.5*uLod.w*(LV==2&&H<3.5?.55:1.2)); W+=side*sign(r)*rr; n=normalize(view*.55+side*sign(r)*.85); n=normalize(mix(n,vec3(0.,1.,0.)+view*.3,.8*smoothstep(20.,90.,d))); }
  if(part!=2.&&part!=3.&&part!=4.){ float g=smoothstep(25.,140.,d)*.75*(1.-old); col=mix(col,vec3(.115,.155,.035),g); tr=mix(tr,vec3(.13,.17,.03),g); }
  float ground=smoothstep(.0,1.,p.y/2.4), shade=mix(1.,.45,iB.w); vU=vec3(o.y*2.-1.,o.z,(part==0.||part==5.)?1.:part==2.?-1.:0.);
  float ao=mix(.42,1.,ground)*mix(o.x,1.,.35)*shade, sh=iB.z*cloudHere(P)*DAPPLE*mix(.30,1.,ground);
#ifdef LITE
  n=normalize(n); if(dot(n,view)<0.) n=-n; vC=airFog(dullLight(W,max(col,0.),max(tr,0.),n,view,ao,sh,vU.z>.5?.045:.012),W);
#else
  vC=max(col,0.); vT=max(tr,0.); vN=n; vW=W; vI=vec4(k,in_,sh,ao);
#endif
  gl_Position=projectionMatrix*viewMatrix*vec4(W,1.); }
`;
const VERT0 = COMMONForbs + `attribute vec4 aT0,aT1,aT2,iA,iB;\n#define LV 0\n` + PLANT + `void main(){ plant(aT0,aT1,aT2,iA,iB); }`;
const VERTn = lv => COMMONForbs + `attribute vec4 iA,iB; uniform highp sampler2D uMesh;\n#define LV ${lv}\n` + PLANT + `void main(){ int v=gl_VertexID, s=int(iB.x); plant(texelFetch(uMesh,ivec2(v*3,s),0),texelFetch(uMesh,ivec2(v*3+1,s),0),texelFetch(uMesh,ivec2(v*3+2,s),0),iA,iB); }`;
// Far flower colour: one thin sheet over the grass tops, tinted by the drifts that grow below. Blended, very faint, no edges.
const VERTS = COMMONForbs + /* glsl */`varying vec2 vP; varying vec4 vL; varying vec3 vA, vB; varying float vD; uniform vec2 uAt;
void main(){ vP=position.xy+uAt; vec3 g=fS(vP), W=vec3(vP.x,fH(vP)+position.z,-vP.y); vD=distance(W,uCam); vec3 v=(uCam-W)/vD, n=normalize(vec3(g.y,1.2,g.z)+v*.5); float sh=g.x*cloudShade(vP);
  vL=vec4(uSunCol*max(0.,(dot(n,uSunDir)+.35)/1.35)*.8*sh+uSkyCol*.85, clamp(abs(v.y),0.,1.)); vA=airFog(vec3(0.),W); vB=airFog(vec3(1.),W)-vA; gl_Position=projectionMatrix*viewMatrix*vec4(W,1.); }`;
const FRAGS = COMMONForbs + /* glsl */`varying vec2 vP; varying vec4 vL; varying vec3 vA, vB; varying float vD; uniform sampler2D uTint; uniform float uK;
void main(){ float w=max(fwidth(vP.x),fwidth(vP.y)), a=smoothstep(uLod.z*.45,uLod.z*1.05,vD)*(1.-smoothstep(700.,1450.,vD)); vec2 j=vec2(vn(vP*.043),vn(vP*.043+17.))-.5;
  vec4 t=texture2D(uTint,(vP+j*34.)/${(TN * TCELL).toFixed(1)}); float b=vn(vP*.075+5.), f=vn(vP*.31+2.); f=mix(f,.5,smoothstep(1.2,4.5,w)); b=mix(b,.5,smoothstep(5.,18.,w)); // clusters 13 ft and 3 ft wide, smoothed out before they could flicker
  a*=uK*t.a*smoothstep(.28,.85,b*.62+f*.38)*mix(1.25,.9,smoothstep(.02,.3,vL.w)); vec3 c=t.rgb/max(t.a,.02); c=mix(c*c*.62,vec3(.13,.16,.05),.30); gl_FragColor=vec4(c*vL.rgb*vB+vA,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// core's cloudShade() in JS, for the 16 points of cloudHere()
const frForbs = v => v - Math.floor(v), h12Forbs = (x, y) => { let a = frForbs(x * .1031), b = frForbs(y * .1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return frForbs((a + b) * c); };
const vn2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h12Forbs(i, j) * (1 - u) + h12Forbs(i + 1, j) * u) * (1 - v) + (h12Forbs(i, j + 1) * (1 - u) + h12Forbs(i + 1, j + 1) * u) * v; };
function cloud(x, y, env) { const w = env.uWindRun.value; x -= w.x * 2.2; y -= w.y * 2.2; let a = .5, s = 0, px = x / 2600 + 3, py = y / 2600 + 3; for (let i = 0; i < 4; i++) { s += a * vn2(px, py); const q = 1.6 * px + 1.2 * py; py = -1.2 * px + 1.6 * py; px = q; a *= .5; } return 1 + (.34 + .66 * ssForbs(.40, .56, s / .9375 * .7 + vn2(x / 900 + 11, y / 900 + 11) * .3) - 1) * env.uClouds.value; }

async function createForbs({ scene, env, field, land, renderer, THREE, quality = 2 }) {
  const K0 = LEVELSForbs[quality] || LEVELSForbs[2], K = { ...K0 }; let fit = 1; const refit = f => { fit = f; for (const k of ['near', 'simple', 'mid', 'coarse']) K[k] = K0[k] * (k === 'simple' || k === 'near' ? Math.sqrt(f) : f); }; // the nearest plants keep most of their detail
  // ---- meshes ----
  const meshes = SPECIESForbsSpecies.map((s, i) => [0, 1, 2, 3].map(q => { const b = new Builder(q % 3 || q / 3, s.H, i + 1); b.mid = q === 3; s.make(b); return q || K.capL0 ? b.finish([K.capL0, K.capL1, K.capL2, K.capLM][q]) : null; }));
  const v4 = () => new THREE.Vector4(), arr = f => SPECIESForbsSpecies.map((s, i) => v4().set(...f(s, i)));
  const table = (lv, cap) => { const w = cap * 12, d = new Float32Array(w * NSForbs * 4); meshes.forEach((m, s) => { const g = m[lv]; for (let v = 0; v < g.n * 4; v++) for (let t = 0; t < 3; t++) d.set(g['T' + t].subarray(v * 4, v * 4 + 4), (s * w + v * 3 + t) * 4); }); const t = new THREE.DataTexture(d, w, NSForbs, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
  const uni = { ...env, ...field.uniforms, uS0: { value: arr(s => [s.H, 0, s.peak, s.width]) }, uS1: { value: arr(s => [s.d0, s.stiff, s.spring || 0, 0]) }, uS2: { value: arr(s => [...s.autumn, s.share ?? 1]) }, uCl: { value: new THREE.Matrix4() }, uClAt: { value: new THREE.Vector2() }, uSimple: { value: K.simple }, uLod: { value: v4() }, uPx: { value: .001 } };
  const quadIx = n => { const a = new Uint32Array(n * 6); for (let i = 0; i < n; i++) a.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); return a; };
  const mat = (vs, u = {}) => new THREE.ShaderMaterial({ uniforms: { ...uni, ...u }, defines: K.lite ? { LITE: 1 } : {}, vertexShader: vs, fragmentShader: K.lite ? FRAGL : FRAGForbs, side: THREE.DoubleSide });
  const group = new THREE.Group(); group.name = 'forbs'; const inst = [];
  const batch = (g, m, max) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', a); g.setAttribute('iB', b); a.range = { start: 0, count: 0 }; b.range = { start: 0, count: 0 }; const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.visible = false; group.add(me); const o = { a, b, max, n: 0, me, g }; inst.push(o); return o; };
  const m0 = mat(VERT0), L0 = K.merge ? [] : meshes.map(m => { const g = new THREE.InstancedBufferGeometry(), b = m[0]; for (let t = 0; t < 3; t++) g.setAttribute('aT' + t, new THREE.BufferAttribute(b['T' + t], 4)); g.setIndex(new THREE.BufferAttribute(quadIx(b.n), 1)); return batch(g, m0, MAX0); });
  const pulled = (lv, cap, max) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 12), 3)); g.setIndex(new THREE.BufferAttribute(quadIx(cap), 1)); return batch(g, mat(VERTn(lv), { uMesh: { value: table(lv, cap) } }), max); };
  if (K.merge && K.capL0) L0.push(pulled(0, K.capL0, MAX0));
  const LM = pulled(3, K.capLM, MAXM), L1 = pulled(1, K.capL1, MAX1), L2 = pulled(2, K.capL2, MAX2);
  inst.forEach((o, i) => o.me.renderOrder = i * .01);
  // far colour sheet: nested square grids of world-aligned cells, each finer one filling the hole of the next
  const sv = [], si = [], ids = new Map(), at = (x, y) => { const k = x * 1e4 + y; if (!ids.has(k)) { ids.set(k, sv.length / 3); sv.push(x, y, 2.4 + Math.hypot(x, y) * .004); } return ids.get(k); };
  K.sheet.forEach(([c, h], l) => { const hole = l ? K.sheet[l - 1][0] * K.sheet[l - 1][1] : 0; for (let j = -h; j < h; j++) for (let i = -h; i < h; i++) { const x = i * c, y = j * c; if (x >= -hole && x < hole && y >= -hole && y < hole) continue; const a = at(x, y), b = at(x + c, y), d = at(x + c, y + c), e = at(x, y + c); si.push(a, b, d, a, d, e); } });
  const TD = new Uint8Array(TN * TN * 4), tint = new THREE.DataTexture(TD, TN, TN, THREE.RGBAFormat); tint.wrapS = tint.wrapT = THREE.RepeatWrapping; tint.minFilter = tint.magFilter = THREE.LinearFilter;
  const sg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sv, 3)); sg.setIndex(si); const sheet = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: { ...uni, uAt: { value: new THREE.Vector2() }, uTint: { value: tint }, uK: { value: QForbs.tint } }, defines: { LITE: 1 }, vertexShader: VERTS, fragmentShader: FRAGS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  sheet.frustumCulled = false; group.add(sheet); let tx = 1e9, ty = 1e9;
  function farTint(cx, cy) { const nx = Math.round(cx / TCELL / 2) * 2, ny = Math.round(cy / TCELL / 2) * 2; sheet.material.uniforms.uAt.value.set(Math.round(cx / 96) * 96, Math.round(cy / 96) * 96); sheet.material.uniforms.uK.value = QForbs.tint; if (nx === tx && ny === ty) return; const h = TN / 2;
    for (let j = ny - h; j < ny + h; j++) { const row = j < ty - h || j >= ty + h; for (let i = nx - h; i < nx + h; i++) if (row || i < tx - h || i >= tx + h) { const t = weights((i + .5) * TCELL, (j + .5) * TCELL, true), o = ((j & 127) * TN + (i & 127)) * 4; let r = 0, g = 0, b = 0, t2 = 0; for (let k = 0; k < NSForbs; k++) t2 += W[k] * W[k]; if (t > 1e-5) for (let k = 0; k < NSForbs; k++) if (W[k] > 0) { const c = SPECIESForbsSpecies[k].far, w = W[k] * W[k] / t2; r += c[0] * w; g += c[1] * w; b += c[2] * w; }
      const a = ssForbs(.002, .05, t) * (1 - F[8] * .8) * 255; TD[o] = Math.sqrt(r) * a; TD[o + 1] = Math.sqrt(g) * a; TD[o + 2] = Math.sqrt(b) * a; TD[o + 3] = a; } } tx = nx; ty = ny; tint.needsUpdate = true; }
  scene.add(group);

  // ---- land samples, read from the same arrays the shaders use ----
  const G = { wet: 0, sand: 0, shelter: 0, flow: 0, slope: 0 }, F = new Float32Array(10); // h wet sand shelter | d level flow wear | canopy pasture
  function sample(x, y) { let l = field.lv[2]; for (let i = 0; i < 2; i++) { const w = field.uniforms.uFc.value[i]; if (Math.max(Math.abs(x - w.x), Math.abs(y - w.y)) < w.w * .93) { l = field.lv[i]; break; } }
    const D = l.a.image.data, gx = x / l.cell - .5, gy = y / l.cell - .5, i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, M = N - 1; F.fill(0);
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const k = ((j + b & M) * N + (i + a & M)) * 4, w = (a ? u : 1 - u) * (b ? v : 1 - v); for (let c = 0; c < 4; c++) { F[c] += D[k + c] * w; F[4 + c] += D[k + c + N * N * 4] * w; } F[8] += D[k + N * N * 8] * w; F[9] += D[k + 1 + N * N * 8] * w; } return F; }
  function sun(x, y, z) { let s = 1, t = 30; const S = env.uSunDir.value, dx = S.x, dy = -S.z; for (let i = 0; i < 6; i++) { sample(x + dx * t, y + dy * t); s = Math.min(s, ssForbs(-t * .03 - 1, t * .03, z + S.y * t + 1.5 - F[0])); t *= 1.9; } return s; }
  const W = new Float32Array(NSForbs); // plants per sq ft of each species here
  function weights(x, y, far) { sample(x, y); G.wet = F[1]; G.sand = F[2]; G.shelter = F[3]; if (F[4] < .5) { W.fill(0); return 0; } const r = communities(G, F[4], 0, F[8], F[9]); const wear = (1 - ssForbs(.12, .45, F[7])) * (1 - ssForbs(.75, .95, F[9])); let tot = 0;
    const rich = .28 + 1.6 * ssForbs(.3, .7, vnForbs(x / 210, y / 210, 7) * .6 + vnForbs(x / 75, y / 75, 8) * .4); // whole stretches are flowery, others nearly plain grass
    const lush = 1 + r[2] * .35 + r[4] * 1.1 + r[8] * 1.0 + r[9] * .8; // tall or shaded cover hides more of its flowers, so these get more plants
    for (let k = 0; k < NSForbs; k++) { const s = SPECIESForbsSpecies[k]; let c = 0; for (let i = 0; i < 11; i++) c += r[i] * s.comm[i]; if (c < .02) { W[k] = 0; continue; } let v = s.dens * c * (s.single * .22 + (1 - s.single * .4) * drift(s, k, x, y) * 1.5) * (s.drift > 60 ? 1 : rich) * wear * QForbs.density * .45; if (s.spring) v *= 1.5; v *= lush; if (far) v *= showy(s, env.uSeason.value) * s.farK; W[k] = v; tot += v; } return tot; }

  // ---- near tiles ----
  const ND = new Float32Array(TG * TG * TC * 8), NN = new Int16Array(TG * TG), NX = new Int32Array(TG * TG).fill(1e9), NY = new Int32Array(TG * TG).fill(1e9), NZ = new Float32Array(TG * TG), CW = new Float32Array(16 * NSForbs), CT = new Float32Array(16), CS = new Float32Array(4);
  function nearTile(i, j, slot) { let n = 0, o = slot * TC * 8; const x0 = i * TS, y0 = j * TS; NX[slot] = i; NY[slot] = j; let any = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const k = b * 4 + a; CT[k] = weights(x0 + a * 4 + 2, y0 + b * 4 + 2, false); CW.set(W, k * NSForbs); any += CT[k]; }
    NZ[slot] = sample(x0 + 8, y0 + 8)[0]; if (any > 0) { const S = sun(x0 + 8, y0 + 8, NZ[slot]);
      for (let c = 0; c < TC; c++) { const cx = c % 10, cy = Math.floor(c / 10), x = x0 + (cx + hashForbs(i * 10 + cx, j * 10 + cy, 1)) * 1.6, y = y0 + (cy + hashForbs(i * 10 + cx, j * 10 + cy, 2)) * 1.6, k = Math.min(3, Math.floor((y - y0) / 4)) * 4 + Math.min(3, Math.floor((x - x0) / 4)); let u = hashForbs(i * 10 + cx, j * 10 + cy, 3) / 2.56; if (u >= CT[k]) continue; let s = 0; while (s < NSForbs - 1 && u >= CW[k * NSForbs + s]) u -= CW[k * NSForbs + s++];
        sample(x, y); if (F[4] < .5) continue; const wr = F[7]; if (wr > .12 && hashForbs(i * 10 + cx, j * 10 + cy, 6) < ssForbs(.12, .4, wr)) continue;
        const h = hashForbs(i * 10 + cx, j * 10 + cy, 4), sd = hashForbs(i * 10 + cx, j * 10 + cy, 5); ND[o] = x; ND[o + 1] = y; ND[o + 2] = h * 6.2832; ND[o + 3] = (.74 + .42 * Math.sqrt(sd)) * (1 - .45 * wr); ND[o + 4] = s + (Math.floor(sd * 4094) + 1) / 4096; ND[o + 5] = F[0]; ND[o + 6] = S; ND[o + 7] = F[8]; o += 8; n++; } } NN[slot] = n; }
  const M4 = new THREE.Matrix4(), PL = Array.from({ length: 6 }, () => v4()), last = { x: 1e9, y: 0, z: 0, dx: 0, dy: 0, dz: 0, fx: 0, season: -1, sx: 0, sy: 0, sz: 0 }, dirV = new THREE.Vector3(), size = new THREE.Vector2();
  function planes(cam) { const e = M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; for (let i = 0; i < 4; i++) { const s = i & 1 ? -1 : 1, a = i >> 1; const p = PL[i]; p.set(e[3] + s * e[a], e[7] + s * e[4 + a], e[11] + s * e[8 + a], e[15] + s * e[12 + a]); p.multiplyScalar(1 / Math.hypot(p.x, p.y, p.z)); } }
  const seen = (x, y, z, r) => { for (let i = 0; i < 4; i++) { const p = PL[i]; if (p.x * x + p.y * z - p.z * y + p.w < -r) return false; } return true; };
  const put = (o, D, k) => { if (o.n >= o.max) return; const n = o.n++ * 4, A = o.a.array, B = o.b.array; A[n] = D[k]; A[n + 1] = D[k + 1]; A[n + 2] = D[k + 2]; A[n + 3] = D[k + 3]; B[n] = D[k + 4]; B[n + 1] = D[k + 5]; B[n + 2] = D[k + 6]; B[n + 3] = D[k + 7]; };
  const clear = () => { NX.fill(1e9); tx = ty = 1e9; last.x = 1e9; };
  const tris = () => inst.reduce((a, o) => a + o.n * o.g.index.count / 3, 0) + si.length / 3, setLod = () => { uni.uLod.value.set(K.near, K.mid, Math.min(215, K.coarse), QForbs.minPx); uni.uSimple.value = K.simple; };
  function collect(cx, cy, cz) { for (const o of inst) o.n = 0;
    const R = uni.uLod.value.z + 2, i0 = Math.floor((cx - R) / TS), i1 = Math.floor((cx + R) / TS), j0 = Math.floor((cy - R) / TS), j1 = Math.floor((cy + R) / TS), pad = 6;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * TS + 8, y = j * TS + 8; if (Math.hypot(x - cx, y - cy) > R + 12) continue; const slot = (j & 31) * TG + (i & 31); if (NX[slot] !== i || NY[slot] !== j) nearTile(i, j, slot); const z = NZ[slot]; if (Math.hypot(x - cx, y - cy, z - cz) > R + 14 || !seen(x, y, z + 3, 15 + pad)) continue;
      for (let n = 0, k = slot * TC * 8; n < NN[slot]; n++, k += 8) { const X = ND[k], Y = ND[k + 1], d = Math.hypot(X - cx, Y - cy, z - cz), s = Math.floor(ND[k + 4]), sd = ND[k + 4] - s, dj = d * (.94 + .12 * (sd * 17.31 % 1)), d0 = SPECIESForbsSpecies[s].d0 * K.near, d1 = SPECIESForbsSpecies[s].d0 * K.simple, e = 1.9;
        if (dj < d0 + e && K.capL0) put(L0[K.merge ? 0 : s], ND, k); if (dj > d0 - 1.6 - e && dj < d1 + e) put(LM, ND, k); if (dj > d1 - 2.4 - e && dj < K.mid + e) put(L1, ND, k);
        if (dj > K.mid - 4.8 - e) { const v = (show[s] < .2 && (sd * 29.3 % 1 < .75 || SPECIESForbsSpecies[s].H > 5) && dj > K.mid + 18 ? 1 : 0) + ssForbs(K.mid * 1.15, R - 2, d - e) - (sd * 53.9 % 1) * .88; if (v < .12) put(L2, ND, k); } } }
  }
  function update({ camera }) {
    const cx = camera.position.x, cy = -camera.position.z, cz = camera.position.y; camera.updateMatrixWorld(); camera.getWorldDirection(dirV); renderer.getDrawingBufferSize(size); const px = 2 * Math.tan(camera.fov * Math.PI / 360) / size.y; uni.uPx.value = px; setLod();
    if (env.uClouds.value > 0 && !env.skTex) { const ax = Math.round(cx / CL) * CL - CL * 1.5, ay = Math.round(cy / CL) * CL - CL * 1.5, e = uni.uCl.value.elements; uni.uClAt.value.set(ax, ay); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) e[j * 4 + i] = cloud(ax + i * CL, ay + j * CL, env); }
    const S = env.uSunDir.value; if (Math.hypot(S.x - last.sx, S.y - last.sy, S.z - last.sz) > .03) { last.sx = S.x; last.sy = S.y; last.sz = S.z; clear(); } if (Math.abs(env.uSeason.value - last.season) > .015) { last.season = env.uSeason.value; clear(); SPECIESForbsSpecies.forEach((s, k) => show[k] = Math.max(showy(s, last.season), last.season > .5 ? showy(s, .5) : 0)); }
    if (Math.hypot(cx - last.x, cy - last.y, cz - last.z) < 1.5 && dirV.x * last.dx + dirV.y * last.dy + dirV.z * last.dz > .9985 && last.fx === camera.fov * camera.aspect) return;
    last.x = cx; last.y = cy; last.z = cz; last.dx = dirV.x; last.dy = dirV.y; last.dz = dirV.z; last.fx = camera.fov * camera.aspect; planes(camera); farTint(cx, cy); 
    collect(cx, cy, cz); const load = tris() / K0.tris; // draw the distances in at once if far over budget, else in small unseen steps
    if (load > 1.12) for (let i = 0; i < 5 && tris() > K0.tris; i++) { refit(fit * Math.max(.6, Math.sqrt(K0.tris / tris()) * .97)); setLod(); collect(cx, cy, cz); } else if (load > 1) refit(fit * .985); else if (load < .88 && fit < 1) refit(Math.min(1, fit * 1.015));
    for (const o of inst) { o.me.visible = o.n > 0; o.g.instanceCount = o.n; if (o.n) { for (const t of [o.a, o.b]) { t.clearUpdateRanges(); t.updateRanges.push(t.range); t.range.count = o.n * 4; t.needsUpdate = true; } } }
  }
  const show = new Float32Array(NSForbs);
  const sum = (L, c) => { const n = L.reduce((a, o) => a + o.n, 0); return [n, L.reduce((a, o, i) => a + o.n * (c || meshes[i][0].n) * 2, 0)]; };
  const stats = () => { const o = { fit, L0: sum(L0, K.merge ? K.capL0 : 0), LM: sum([LM], K.capLM), L1: sum([L1], K.capL1), L2: sum([L2], K.capL2), sheet: si.length / 3 }; return { ...o, forbTris: o.L0[1] + o.LM[1] + o.L1[1] + o.L2[1] + o.sheet, forbDraws: 1 + inst.filter(o => o.n).length }; };
  return { update, refresh: clear, stats, group, inst, uni, dispose() { scene.remove(group); sg.dispose(); sheet.material.dispose(); tint.dispose(); for (const o of inst) { o.g.dispose(); o.me.material.uniforms.uMesh?.value.dispose(); o.me.material.dispose(); } } };
}

const forbs = {
__proto__: null,
LEVELS: LEVELSForbs,
Q: QForbs,
SPECIES: SPECIESForbsSpecies,
create: createForbs
};

/* ============ Reed and marsh plants ========================================================================================= */
// Plant shapes for the wetland part. Feet, z up, root at 0. Built in code for the current season s: 0 April, .5 July, 1 October.
const lin = v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
const hex = h => [lin((h >> 16 & 255) / 255), lin((h >> 8 & 255) / 255), lin((h & 255) / 255)];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), cl = v => Math.min(1, Math.max(0, v)), ssWetlandPlants = (a, b, v) => { v = cl((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const rngWetlandPlants = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const bloom = (a, b, s) => ssWetlandPlants(a - .05, a + .05, s) * (1 - ssWetlandPlants(b - .05, b + .05, s));
const K = { blade: 0, pad: 40, fuzz: 80, leaf: 120, petal: 160, soil: 200 }; // fragment detail kinds
const SLIM = 26; let LO = 0; // 1 while building the mid-distance version: diamonds for leaves, ribbons for tubes
let GWetlandPlants = class G { // one plant's mesh. p = centre line, s = half-width vector (kept apart so the shader can hold a minimum pixel width)
  constructor(H) { this.H = H; this.p = []; this.s = []; this.n = []; this.c = []; this.f = []; this.t = []; this.i = []; this.ph = .5; this.cut = []; }
  v(p, s, n, c, trans, k, ao, u, v, kind) { const h = cl(p[2] / this.H); this.p.push(...p); this.s.push(...s); this.n.push(...n); this.c.push(...c, trans); this.f.push(h, k, ao, this.ph); this.t.push(u, v, kind / 255); return this.p.length / 3 - 1; }
  q(a, b, c, d) { this.i.push(a, b, c, b, d, c); }
  /** flat ribbon along points; w = half width at u; the two edge normals splay so it shades like a shallow gutter */
  ribbon(pts, w, side, col, o = {}) { this.cut.push(this.i.length); const N = pts.length - 1, { trans = .5, rust = 1, ao = null, kind = K.blade, splay = .55 } = o; let pa, pb;
    for (let k = 0; k <= N; k++) { const u = k / N, d = nrm(add(pts[Math.min(N, k + 1)], pts[Math.max(0, k - 1)], -1)), sd = nrm(add(side, d, -(side[0] * d[0] + side[1] * d[1] + side[2] * d[2]))), n = nrm(cross(sd, d)), W = w(u), c = col(u), A = ao ? ao(u) : 1;
      if (k === N && W < .004) { const t = this.v(pts[k], [0, 0, 0], n, c, trans, u * rust, A, .5, u, kind); this.i.push(pa, pb, t); break; }
      const a = this.v(pts[k], sd.map(v => -v * W), nrm(add(n, sd, -splay)), c, trans, u * rust, A, 0, u, kind), b = this.v(pts[k], sd.map(v => v * W), nrm(add(n, sd, splay)), c, trans, u * rust, A, 1, u, kind);
      if (k) this.q(pa, pb, a, b); pa = a; pb = b; } }
  tube(pts, r, sides, col, o = {}) { this.cut.push(this.i.length); if (LO && sides < 4) { const q = pts.length > 3 ? [pts[0], pts[pts.length >> 1], pts[pts.length - 1]] : pts.length > 2 ? [pts[0], pts[pts.length - 1]] : pts, N1 = q.length - 1; return this.ribbon(q, u => Math.max(.0041, r(u)), [.8, .6, 0], col, { trans: o.trans || 0, rust: o.rust || 0, splay: 1.2, kind: o.kind || K.blade }); } const N = pts.length - 1, { trans = 0, rust = 0, kind = K.blade } = o; let prev;
    for (let k = 0; k <= N; k++) { const u = k / N, d = nrm(add(pts[Math.min(N, k + 1)], pts[Math.max(0, k - 1)], -1)), a = nrm(cross(Math.abs(d[2]) > .8 ? [1, 0, 0] : [0, 0, 1], d)), b = cross(d, a), ring = [], c = col(u);
      for (let j = 0; j < sides; j++) { const g = j / sides * 6.2832, n = add(a.map(v => v * Math.cos(g)), b, Math.sin(g)); ring.push(this.v(pts[k], n.map(v => v * r(u)), n, c, trans, rust * u, 1, j / sides, u, kind)); }
      if (prev) for (let j = 0; j < sides; j++) this.q(prev[j], prev[(j + 1) % sides], ring[j], ring[(j + 1) % sides]); prev = ring; } }
  /** broad leaf with folded midrib: base point, direction, up, length, half width, shape(u) 0..1, droop */
  leaf(b, dir, up, L, w, shape, col, o = {}) { const { rows = 4, droop = .3, fold = .25, trans = .6, rust = 1, kind = K.leaf, ears = 0 } = o; this.cut.push(this.i.length); dir = nrm(dir); const sd = nrm(cross(dir, up)), U = nrm(cross(sd, dir)); let pr;
    if (LO) { const m = add(add(b, dir, L * .42), [0, 0, 1], -droop * L * .18), e = add(add(b, dir, L * .95), [0, 0, 1], -droop * L), c = col(.5), V = (p, n, u, v) => this.v(p, [0, 0, 0], nrm(n), c, trans, rust * v, 1, u, v, kind), A = V(b, U, .5, 0), B = V(add(add(m, sd, -w), U, w * fold), add(U, sd, .4), 0, .45), C = V(add(add(m, sd, w), U, w * fold), add(U, sd, -.4), 1, .45), D = V(e, add(U, dir, droop), .5, 1); this.i.push(A, C, B, C, D, B); return; }
    for (let k = 0; k <= rows; k++) { const u = k / rows, c = add(add(b, dir, L * u * (1 - droop * droop * u * .5)), [0, 0, 1], -droop * L * u * u), W = w * shape(u), cc = col(u), bk = ears * L * (k === 0 ? 1 : 0);
      const n = nrm(add(U, dir, droop * u)); const m = this.v(c, [0, 0, 0], n, cc, trans, rust * .5, 1, .5, u, kind); let l = m, r = m;
      if (W > .003) { const P = s => add(add(add(c, sd, s * W), U, W * fold), dir, -bk); l = this.v(P(-1), [0, 0, 0], nrm(add(n, sd, .35)), cc, trans, rust, 1, 0, u, kind); r = this.v(P(1), [0, 0, 0], nrm(add(n, sd, -.35)), cc, trans, rust, 1, 1, u, kind); }
      if (pr) { this.tri(pr[0], pr[1], l, m); this.tri(pr[1], pr[2], m, r); } pr = [l, m, r]; } }
  tri(a, b, c, d) { if (a !== b) this.i.push(a, b, c); if (c !== d) this.i.push(b, d, c); }
  /** floating or cupped round leaf with a notch */
  pad(c, R, yaw, col, o = {}) { this.cut.push(this.i.length); let { seg = 12, notch = .28, lift = .06, oval = 1, tilt = [0, 0], rim = col } = o; if (LO) seg = Math.min(seg, 6); const m = this.v(c, [0, 0, 0], [0, 0, 1], col, .35, 0, 1, .5, 0, K.pad); let a0;
    for (let k = 0; k <= seg; k++) { const g = yaw + notch + (6.2832 - 2 * notch) * k / seg, x = Math.cos(g), y = Math.sin(g), wob = 1 + .05 * Math.sin(g * 5 + yaw * 7), lx = Math.cos(yaw), al = x * lx + y * Math.sin(yaw), r = R * wob * (oval + (1 - oval) * Math.abs(al)), z = c[2] + (tilt[0] * x + tilt[1] * y) * r + lift * R * Math.max(0, Math.sin(g * 2 + yaw * 3) - .35);
      const a = this.v([c[0] + x * r, c[1] + y * r, z], [0, 0, 0], nrm([-tilt[0] + x * .12, -tilt[1] + y * .12, 1]), rim, .35, 0, 1, k / seg, 1, K.pad); if (k) this.i.push(m, a0, a); a0 = a; } }
  /** n petals round an axis */
  flower(c, ax, n, L, w, open, col, eye, o = {}) { this.cut.push(this.i.length); ax = nrm(ax); const a = nrm(cross(ax, Math.abs(ax[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), b = cross(ax, a), z = o.phase || 0;
    for (let k = 0; k < n; k++) { const g = z + k / n * 6.2832, d = nrm(add(add(a.map(v => v * Math.cos(g)), b, Math.sin(g)), ax, open)), s = nrm(cross(d, ax)), m = add(c, d, L * .55); const A = this.v(c, [0, 0, 0], ax, eye, .5, .6, 1, .5, 0, K.petal), B = this.v(add(m, s, w), [0, 0, 0], nrm(add(ax, s, .3)), col, .5, .6, 1, 0, .5, K.petal), C = this.v(add(m, s, -w), [0, 0, 0], nrm(add(ax, s, -.3)), col, .5, .6, 1, 1, .5, K.petal), D = this.v(add(c, d, L), [0, 0, 0], ax, col, .5, .6, 1, .5, 1, K.petal); if (LO) this.i.push(B, D, C); else this.i.push(A, B, C, B, D, C); } }
  star(c, r, col, o = {}) { this.cut.push(this.i.length); const k = o.n || 1; for (let j = 0; j < k; j++) { const g = (o.ph || 0) + j * 1.9, x = Math.cos(g) * r, y = Math.sin(g) * r; const v = (p, n) => this.v(add(c, p), [0, 0, 0], nrm(n), col, .4, .5, 1, .5, .5, K.petal); const a = v([x, y, r * .1], [x, y, .5 * r]), b = v([-y, x, -r * .1], [-y, x, .5 * r]), d = v([-x, -y, r * .1], [-x, -y, .5 * r]), e = v([y, -x, -r * .1], [y, -x, .5 * r]); if (LO) { this.i.push(a, b, d, a, d, e); continue; } const t = v([0, 0, r * .8], [0, 0, 1]); this.i.push(a, b, t, b, d, t, d, e, t, e, a, t); } }
  /** keep only the parts that show most from afar, about `max` triangles, and widen them to cover the same ground */
  slim(max) { const c = [...new Set(this.cut)].filter(v => v < this.i.length), P = c.map((a, k) => { const b = c[k + 1] ?? this.i.length; let A = 0, z = 0; for (let i = a; i < b; i += 3) { const q = [0, 1, 2].map(j => { const v = this.i[i + j] * 3, e = this.t[v + 0] < .5 ? 1 : 1; return [this.p[v] + this.s[v] * e, this.p[v + 1] + this.s[v + 1] * e, this.p[v + 2] + this.s[v + 2] * e]; }); A += Math.hypot(...cross(add(q[1], q[0], -1), add(q[2], q[0], -1))); z = Math.max(z, q[0][2], q[2][2]); } const kd = Math.round(this.t[this.i[a] * 3 + 2] * 255); const stem = kd === K.blade && this.c[this.i[a] * 4 + 3] === 0; return { a, b, kd, stem, w: A * (.5 + z / this.H) * (kd === K.fuzz ? 9 : kd === K.petal ? 4 : 1) }; }), head = P.some(p => p.kd === K.fuzz), herb = !head && P.some(p => p.kd === K.leaf || p.kd === K.pad); for (const p of P) if (p.stem) p.w *= head ? 4 : herb ? .3 : 1; if (herb) max *= 1.8; // a head keeps its stalk; herbs keep leaves and flowers before stalks
    const tot = P.reduce((s, p) => s + p.w, 0); P.sort((p, q) => q.w - p.w); let n = 0, w = 0; const keep = P.filter(p => { if (n + (p.b - p.a) / 3 > max) return false; n += (p.b - p.a) / 3; w += p.w; return true; }), k = Math.min(1.5, Math.max(1, (tot / Math.max(w, 1e-6)) ** .7)); const ix = this.i; this.i = keep.flatMap(p => ix.slice(p.a, p.b)); const seen = new Set(); for (const p of keep) { const o = ix[p.a] * 3, m = Math.min(1.45, k); for (let i = p.a; i < p.b; i++) { const v = ix[i] * 3; if (seen.has(v)) continue; seen.add(v); if (p.stem) continue; if (p.kd === K.leaf || p.kd === K.petal) { if (v !== o) { const c = [this.p[o], this.p[o + 1], this.p[o + 2]]; for (let j = 0; j < 3; j++) this.p[v + j] = c[j] + (this.p[v + j] - c[j]) * m; } } else for (let j = 0; j < 3; j++) this.s[v + j] *= k; } } }
  build() { if (LO === 2) this.slim(this.H < 1.2 ? 1e9 : SLIM); const g = new THREE.InstancedBufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n), u8 = (a, n) => new THREE.BufferAttribute(new Uint8Array(a.map(v => Math.round(cl(v) * 255))), n, true), i8 = (a, n) => new THREE.BufferAttribute(new Int8Array(a.map(v => Math.round(v * 127))), n, true);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('aS', f(this.s, 3)); g.setAttribute('normal', i8(this.n, 3)); g.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(this.c), 4)); g.setAttribute('aF', u8(this.f, 4)); g.setAttribute('aT', u8(this.t, 3)); g.setIndex(this.i); g.userData.tris = this.i.length / 3; return g; }
};
const arcWetlandPlants = (b, az, lean, L, bend, n, kink = 0) => { const o = [b]; let a = lean, p = b; for (let k = 0; k < n; k++) { const l = L / n; if (kink && k === kink) a += 1.75; p = add(p, [Math.sin(a) * Math.cos(az) * l, Math.sin(a) * Math.sin(az) * l, Math.cos(a) * l]); a += bend / n * (1 + 1.2 * k / n); o.push(p); } return o; };
const taper = (w, k = .35) => u => w * Math.min(1, (1 - u) / k) ** .8 * (.75 + .25 * Math.min(1, u * 6));
const STRAW = hex(0xb39b6c), STRAW2 = hex(0x8a7048), GREY = hex(0x857a66);
const season = (s, spring, summer, fall) => s < .5 ? mix(spring, summer, ssWetlandPlants(.05, .45, s)) : mix(summer, fall, ssWetlandPlants(.62, 1, s));
// ---- tall emergents. lod 0 near, 1 mid ----
function cattail(s, lod, head) { const g = new GWetlandPlants(7), r = rngWetlandPlants(head ? 11 : 5), gr = .2 + .8 * ssWetlandPlants(0, .4, s), base = season(s, hex(0x6f8a3c), hex(0x4f6b3e), hex(0x8c784a)), tip = season(s, hex(0x87a04a), hex(0x6f8a50), hex(0xa38a5e));
  for (let q = 0; q < 2; q++) { const cx = (q - .5) * .95 + (r() - .5) * .3, cy = (r() - .5) * 1.0, az = r() * 6.28, n = lod ? 5 : 7;
    for (let k = 0; k < n; k++) { const side = k % 2 ? 1 : -1, L = (5.2 + 1.9 * r()) * gr, a = az + (side > 0 ? 0 : Math.PI) + (r() - .5) * .9, dead = r() < .1 + .5 * ssWetlandPlants(.7, 1, s), y = r() * .25, brk = r() < .07 && s > .3; g.ph = r();
      const pts = arcWetlandPlants([cx + Math.cos(a) * .07, cy + Math.sin(a) * .07, 0], a, .02 + .036 * k * (.5 + r() * .8), L, .12 + .5 * r() * r(), lod ? 2 : 6, brk ? (lod ? 1 : 4) : 0);
      const tw = a + 1.571 + (r() - .5) * 1.2; g.ribbon(pts, taper((lod ? .062 : .05) * (.8 + r() * .4), .5), [Math.cos(tw), Math.sin(tw), 0], u => mix(mix(mix(base, tip, u), dead ? STRAW : base, dead ? .85 : 0), STRAW, ssWetlandPlants(.86 - y * .3, 1, u) * (lod ? .22 : .75)), { trans: dead ? .25 : .5, rust: .8 }); }
    if (s < .36) for (let k = 0; k < (lod ? 2 : 4); k++) { const a = r() * 6.28, t = a + 1.57 + (r() - .5), c = mix(STRAW, GREY, r() * .5); g.ph = r(); g.ribbon(arcWetlandPlants([cx, cy, 0], a, .1 + r() * .5, 2.4 + r() * 2.4, .3 + r() * .6, lod ? 2 : 4, r() < .6 ? 1 + (r() * (lod ? 1 : 3) | 0) : 0).map(p => [p[0], p[1], Math.max(p[2], .05)]), taper(.045, .4), [Math.cos(t), Math.sin(t), 0], () => c, { trans: .2 }); } // last year's, until new growth hides them
    if (head && s > .28 && q === 0 || head && s > .28 && r() < .35) { const H = (5.6 + r() * .9) * gr, a = r() * 6.28, st = arcWetlandPlants([cx, cy, 0], a, .02, H, .06, lod ? 2 : 4), e = st[st.length - 1], ripe = ssWetlandPlants(.36, .56, s), up = [Math.sin(.09) * Math.cos(a), Math.sin(.09) * Math.sin(a), 1]; g.ph = r();
      g.tube(st, () => .022, 3, () => mix(base, tip, .5)); const hl = .5 + r() * .12, c0 = mix(hex(0x6e7a3a), hex(0x74452a), ripe), top = add(e, up, hl);
      g.tube((lod ? [0, .06, .5, .94, 1] : [0, .02, .08, .5, .9, .97, 1]).map(k => add(e, up, hl * k)), u => (lod ? [.02, .043, .05, .045, .012] : [.018, .036, .046, .05, .045, .034, .012])[Math.round(u * (lod ? 4 : 6))], lod ? 4 : 8, u => mix(c0, hex(0x7e4f2e), u * .4), { kind: K.fuzz });
      g.tube([top, add(top, up, .24), add(top, up, .5)], u => u > .9 ? .003 : s < .45 ? .02 : .008, 3, () => s < .45 ? hex(0xb09a4a) : STRAW2); } }
  return g.build(); }
function cattailDead(s, lod) { const g = new GWetlandPlants(6), r = rngWetlandPlants(23), n = lod ? 5 : 9; // last year's: grey-tan, snapped and hanging, a burst head
  for (let k = 0; k < n; k++) { const a = r() * 6.28, c = [(r() - .5) * .9, (r() - .5) * .9, 0], L = 3.2 + 2.6 * r(), pts = arcWetlandPlants(c, a, .08 + r() * .45, L, .3 + r() * .8, lod ? 3 : 6, r() < .65 ? (lod ? 1 + (r() * 2 | 0) : 2 + (r() * 3 | 0)) : 0).map(p => [p[0], p[1], Math.max(p[2], .04 + r() * .1)]), t = a + 1.57 + (r() - .5), col = mix(mix(STRAW, STRAW2, r()), GREY, r() * .6); g.ph = r(); g.ribbon(pts, taper(.042, .4), [Math.cos(t), Math.sin(t), 0], u => mix(col, STRAW2, .4 - .4 * u), { trans: .2, rust: 1 }); }
  const H = 4.9, a = 1.3, st = arcWetlandPlants([0, 0, 0], a, .1, H, .16, lod ? 2 : 4), e = st[st.length - 1], up = [.24 * Math.cos(a), .24 * Math.sin(a), 1]; g.tube(st, () => .02, 3, () => STRAW2);
  const L = .52, fl = hex(0xbfae8c), br = hex(0x6d4a2c); g.tube([0, .1, .3, .5, .72, .9, 1].map(k => add(add(e, up, k * L), [Math.sin(k * 9) * .02, Math.cos(k * 7) * .02, 0])), u => [.02, .05, .085, .065, .05, .046, .01][Math.round(u * 6)], lod ? 4 : 8, u => mix(fl, br, ssWetlandPlants(.45, .75, u)), { kind: K.fuzz, trans: .3 });
  if (!lod) for (let k = 0; k < 26; k++) { const a = r() * 6.28, z = r(), p = add(add(e, up, z * L * .62), [Math.cos(a) * .05, Math.sin(a) * .05, 0]), q = .06 + r() * .1; g.ph = r(); g.ribbon([p, add(p, [Math.cos(a) * q, Math.sin(a) * q, (r() - .6) * .1])], u => .028 * (1 - u) + .006, [-Math.sin(a), Math.cos(a), .4], () => mix(fl, hex(0xe0d4b8), r() * .6), { trans: .5, kind: K.fuzz }); } // seed fluff blowing off
  return g.build(); }
function softstem(s, lod) { const g = new GWetlandPlants(6), r = rngWetlandPlants(31), gr = .15 + .85 * ssWetlandPlants(.02, .42, s), n = lod ? 7 : 11, c0 = season(s, hex(0x5f7a42), hex(0x4c6846), hex(0x9a8350)), c1 = season(s, hex(0x7a944e), hex(0x6d875a), hex(0xb49a62));
  for (let k = 0; k < n; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * .65, H = (3.8 + 2.6 * r()) * gr, old = r() < .1, b = [Math.cos(a) * d, Math.sin(a) * d, 0], pts = arcWetlandPlants(b, a + r(), .02 + r() * .1, H, .08 + r() * r() * .7, lod ? 2 : 4), t = r() * 3; g.ph = r();
    const col = u => mix(mix(c0, c1, u), STRAW, old ? .8 : ssWetlandPlants(.93, 1, u) * .6); if (lod) g.ribbon(pts, u => .03 * (1 - .75 * u), [Math.cos(t), Math.sin(t), 0], col, { trans: .15, splay: 1.2, rust: .4 }); else g.tube(pts, u => .029 * (1 - .8 * u), 3, col, { trans: .15 });
    if (s > .32 && r() < .75) { const e = pts[pts.length - 1], br = season(s, hex(0x7a6a35), hex(0x6f4a2c), hex(0x64452a)); for (let j = 0; j < (lod ? 2 : 4); j++) { const q = r() * 6.28, L = .1 + r() * .17, p = add(e, [Math.cos(q) * L, Math.sin(q) * L, -.02 - r() * .12]); g.star(p, lod ? .05 : .036, mix(br, STRAW, r() * .3)); if (!lod) g.ribbon([e, add(add(e, p, 1).map(v => v / 2), [0, 0, .04]), p], () => .004, [-Math.sin(q), Math.cos(q), 0], () => c1); } } }
  return g.build(); }
function riverBulrush(s, lod) { const g = new GWetlandPlants(4.6), r = rngWetlandPlants(41), gr = .15 + .85 * ssWetlandPlants(0, .38, s), c0 = season(s, hex(0x6d8b36), hex(0x4f7030), hex(0x99813e)), c1 = season(s, hex(0x8ba844), hex(0x7f9a44), hex(0xb7954e));
  for (let q = 0; q < 3; q++) { const a0 = r() * 6.28, d = .15 + r() * .5, b = [Math.cos(a0) * d, Math.sin(a0) * d, 0], H = (3.1 + 1.2 * r()) * gr, st = arcWetlandPlants(b, a0, .04, H, .14, 4); g.ph = r(); g.tube(st, u => .02 * (1 - .4 * u), 3, () => c0);
    const n = lod ? 5 : 8; for (let k = 0; k < n; k++) { const f = .18 + .82 * k / (n - 1), i = Math.min(3, f * 4 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 4 - i), a = a0 + k * 2.1 + r() * .5, L = (1.5 + r() * .9) * gr; g.ph = r(); g.ribbon(arcWetlandPlants(p, a, .35 + .25 * r(), L, 1.1 + r() * .7, lod ? 2 : 4), taper(.034, .6), [-Math.sin(a), Math.cos(a), 0], u => mix(mix(c0, c1, .3 + u * .7), STRAW, ssWetlandPlants(.8, 1, u) * (.3 + ssWetlandPlants(.6, .9, s) * .5)), { trans: .6 }); }
    if (s > .28) { const e = st[4], br = season(s, hex(0x8a6a2c), hex(0x8b5a28), hex(0x7a5230)); for (let j = 0; j < (lod ? 2 : 5); j++) { const a = r() * 6.28; g.star(add(e, [Math.cos(a) * .09, Math.sin(a) * .09, r() * .12]), .045, br); } } }
  return g.build(); }
function rice(s, lod) { const g = new GWetlandPlants(6.5), r = rngWetlandPlants(53), c0 = season(s, hex(0x86a34a), hex(0x5f8040), hex(0xb39a5c)), c1 = season(s, hex(0x9ab85a), hex(0x8aa352), hex(0xb09a6c));
  if (s < .12) { g.ribbon([[0, 0, 0], [0, 0, .1]], () => .001, [1, 0, 0], () => c0); return g.build(); }
  if (s < .3) { for (let k = 0; k < (lod ? 5 : 9); k++) { const a = -.6 + r() * 1.2, L = 1 + r() * 1.4, x = (r() - .5) * 1.8, y = (r() - .5) * 1.8, z = .62 + k * .003; g.ribbon([0, .33, .66, 1].map(u => [x + Math.cos(a + u * .3) * L * u, y + Math.sin(a + u * .3) * L * u, z]), taper(.035, .3), [-Math.sin(a), Math.cos(a), 0], u => mix(c0, hex(0x8a7a44), u * .3), { rust: 0 }); } return g.build(); } // ribbon leaves afloat in late spring
  const gr = .35 + .65 * ssWetlandPlants(.28, .5, s), fl = ssWetlandPlants(.4, .5, s);
  for (let q = 0; q < 2; q++) { const a0 = r() * 6.28, d = .25 + r() * .55, b = [Math.cos(a0) * d, Math.sin(a0) * d, 0], H = (4.6 + 1.4 * r()) * gr, st = arcWetlandPlants(b, a0, .04 + r() * .06, H, .16 + r() * .2, 4); g.ph = r(); g.tube(st, u => .02 * (1 - .5 * u), 3, u => mix(c0, c1, u));
    const n = lod ? 4 : 5; for (let k = 0; k < n; k++) { const f = .2 + .62 * k / (n - 1), i = Math.min(3, f * 4 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 4 - i), a = a0 + k * 2.6 + r(), L = (1.7 + r() * 1.2) * gr; g.ph = r(); g.ribbon(arcWetlandPlants(p, a, .25 + .25 * r(), L, 1.0 + r() * 1.1, lod ? 2 : 5), taper(.04, .6), [-Math.sin(a), Math.cos(a), 0], u => mix(mix(c0, c1, u), STRAW, ssWetlandPlants(.85, 1, u) * .4), { trans: .75 }); }
    if (fl > .1) { const e = st[4], p = i => add(e, [Math.cos(a0) * .12 * i, Math.sin(a0) * .12 * i, i * 1.25 * fl]), pan = season(s, hex(0xb2b86a), hex(0xc2b36c), hex(0xb59a62)); g.ribbon([e, p(.5), p(1)], () => .01, [1, 0, 0], () => c1);
      const m = lod ? 5 : 14; for (let k = 0; k < m; k++) { const f = k / m, a = r() * 6.28, low = f < .5, L = (low ? .5 : .42) * (1.1 - .5 * f) * fl, an = low ? 1.25 - f : .28, o = p(f * .95), t = add(o, [Math.sin(an) * Math.cos(a) * L, Math.sin(an) * Math.sin(a) * L, Math.cos(an) * L]); g.ph = r(); const sd = [-Math.sin(a), Math.cos(a), 0]; g.ribbon([o, add(o, add(t, o, -1), .5), add(t, [0, 0, low ? -.07 : 0])], low ? u => [.004, .012, .02][Math.round(u * 2)] : u => [.004, .022, .003][Math.round(u * 2)], sd, () => low ? mix(pan, hex(0xc9c07a), r() * .5) : mix(pan, c1, .3), { trans: .5, rust: .8 }); } } }
  return g.build(); }
function reed(s, lod) { const g = new GWetlandPlants(9), r = rngWetlandPlants(61), gr = .2 + .8 * ssWetlandPlants(0, .45, s), c0 = season(s, hex(0x7f9a50), hex(0x5f7d44), hex(0xa58e54)), c1 = season(s, hex(0x92ab5c), hex(0x86a05e), hex(0xbfa365));
  for (let q = 0; q < 2; q++) { const a0 = r() * 6.28, b = [Math.cos(a0) * .4, Math.sin(a0) * .4, 0], H = (7 + 1.6 * r()) * gr, st = arcWetlandPlants(b, a0, .03, H, .13, 5); g.ph = r(); g.tube(st, u => .024 * (1 - .5 * u), 3, u => mix(hex(0x9a6a48), c1, u)); // native type: reddish lower stem
    const n = lod ? 6 : 11; for (let k = 0; k < n; k++) { const f = .25 + .7 * k / (n - 1), i = Math.min(4, f * 5 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 5 - i), a = a0 + (k % 2) * 3.14 + (r() - .5) * 1.2, L = .9 + r() * .6; g.ph = r(); g.ribbon(arcWetlandPlants(p, a, .7 + .3 * r(), L * gr, .7 + r() * .5, lod ? 2 : 3), taper(.05, .7), [-Math.sin(a), Math.cos(a), 0], u => mix(c0, c1, u), { trans: .6 }); }
    if (s > .52) { const e = st[5], pc = s < .75 ? hex(0x84604f) : hex(0xb39c7c); for (let k = 0; k < (lod ? 6 : 13); k++) { const a = a0 + (r() - .5) * 1.8, L = .5 + r() * .35, o = add(e, [0, 0, k * .035]); g.ph = r(); g.ribbon(arcWetlandPlants(o, a, .15 + r() * .3, L, .9, 2), u => [.008, .035, .004][Math.round(u * 2)], [-Math.sin(a), Math.cos(a), 0], () => pc, { trans: .6, kind: K.fuzz }); } } }
  return g.build(); }
// ---- small emergents and bank herbs ----
const ovalWetlandPlants = u => Math.sin(Math.PI * Math.min(1, u * .96 + .04)) ** .8, lance = u => Math.sin(Math.PI * Math.pow(u, .62)) ** .9, pt = (g, a, b, r, c) => g.tube([a, add(add(a, b).map(v => v / 2), [0, 0, .04]), b], () => r, 3, () => c);
function arrowhead(s) { const g = new GWetlandPlants(2.4), r = rngWetlandPlants(71), gr = .12 + .88 * ssWetlandPlants(.05, .42, s), c = season(s, hex(0x86a84a), hex(0x5f8a3c), hex(0xa79a48)), c2 = mix(c, hex(0xa8bf66), .35), fl = bloom(.42, .8, s);
  for (let k = 0; k < 7; k++) { const a = k * 2.4 + r() * .6, H = (.8 + r() * .95) * gr, d = .1 + r() * .45, t = [Math.cos(a) * d, Math.sin(a) * d, H]; g.ph = r(); pt(g, [Math.cos(a) * .04, Math.sin(a) * .04, 0], t, .017, c2); const dir = [Math.cos(a), Math.sin(a), .55 - r() * .9], L = (.42 + r() * .2) * gr, w = L * .33; 
    g.leaf(t, dir, [0, 0, 1], L, w, u => u === 0 ? .72 : [0, 1, .72, 0][Math.round(u * 3)], u => mix(c, c2, u * .5 + r() * .2), { rows: 3, droop: .22, ears: .62, fold: .2 }); }
  if (fl > .05) { const H = 1.75; g.tube(arcWetlandPlants([.05, 0, 0], .4, .03, H, .06, 2), () => .016, 3, () => c2); for (let w = 0; w < 4; w++) for (let k = 0; k < 3; k++) { const a = k * 2.094 + w, z = H - .62 + w * .19; if (w < 3) g.flower([.05 + Math.cos(a) * .12, Math.sin(a) * .12, z], [Math.cos(a), Math.sin(a), .6], 3, .075 * fl, .04 * fl, .15, hex(0xf6f5ee), hex(0xd8cf6a)); else g.star([.05 + Math.cos(a) * .05, Math.sin(a) * .05, z], .025, c2); } }
  return g.build(); }
function pickerel(s) { const g = new GWetlandPlants(2.6), r = rngWetlandPlants(73), gr = .1 + .9 * ssWetlandPlants(.08, .42, s), c = season(s, hex(0x7f9d46), hex(0x4d7a3a), hex(0x8f8642)), c2 = mix(c, hex(0x9ab862), .4), fl = bloom(.4, .84, s);
  for (let k = 0; k < 8; k++) { const a = k * 2.4 + r() * .5, H = (1.05 + r() * .8) * gr, d = .15 + r() * .4, t = [Math.cos(a) * d, Math.sin(a) * d, H]; g.ph = r(); pt(g, [Math.cos(a) * .08, Math.sin(a) * .08, 0], t, .02, c2); g.leaf(t, [Math.cos(a), Math.sin(a), .9 - r() * .7], [0, 0, 1], .58 * gr, .19 * gr, u => [.5, 1, .82, .5, 0][Math.round(u * 4)], u => mix(c, c2, r() * .4), { rows: 4, droop: .16, ears: .22, fold: .3 }); }
  if (fl > .05) for (let q = 0; q < 2; q++) { const a = q * 2.5 + .6, b = [Math.cos(a) * .15, Math.sin(a) * .15, 0], st = arcWetlandPlants(b, a, .06, 1.95 + q * .25, .05, 2), e = st[2]; g.ph = r(); g.tube(st, () => .02, 3, () => c2); for (let k = 0; k < 22; k++) { const u = k / 22, x = k * 2.4; g.star(add(e, [Math.cos(x) * .035, Math.sin(x) * .035, -.02 + u * .38]), .042 * (1.15 - .7 * u) * fl, mix(hex(0x6a62c4), hex(0x9a8ee0), r()), { ph: x }); } }
  return g.build(); }
function iris(s) { const g = new GWetlandPlants(2.8), r = rngWetlandPlants(79), gr = .3 + .7 * ssWetlandPlants(0, .28, s), c = season(s, hex(0x7ea052), hex(0x56804a), hex(0xa58c4c)), c2 = mix(c, hex(0x9dbb74), .45), fl = bloom(.24, .4, s);
  for (let k = 0; k < 13; k++) { const f = (k % 5) - 2, q = k / 5 | 0, a0 = q * 2.1, b = [Math.cos(q * 2.1 + 1) * .3 + Math.cos(a0) * f * .05, Math.sin(q * 2.1 + 1) * .3 + Math.sin(a0) * f * .05, 0], L = (2 + r() * .8) * gr; g.ph = r(); g.ribbon(arcWetlandPlants(b, a0 + (f < 0 ? Math.PI : 0), Math.abs(f) * .13 + .03, L, .15 + r() * .35, 4), taper(.042, .55), [Math.cos(a0), Math.sin(a0), 0], u => mix(mix(c, c2, u), STRAW, ssWetlandPlants(.88, 1, u) * .5), { trans: .55, rust: .4 }); }
  for (let q = 0; q < 2; q++) { const a = q * 2.6, st = arcWetlandPlants([Math.cos(a) * .15, Math.sin(a) * .15, 0], a, .06, 2.5 * gr, .1, 3), e = st[3]; g.tube(st, () => .017, 3, () => c2); if (fl > .05) { g.flower(e, [0, 0, 1], 3, .21 * fl, .06 * fl, -.35, hex(0x6d5fc8), hex(0xe6d24a)); g.flower(add(e, [0, 0, .02]), [0, 0, 1], 3, .13 * fl, .025 * fl, 1.3, hex(0x7f70d8), hex(0x9a8ae0), { phase: 1.05 }); } else if (s > .4) g.tube([e, add(e, [.02, 0, .1]), add(e, [.03, 0, .2])], u => u > .4 && u < .6 ? .05 : .018, 4, () => season(s, c, hex(0x6f8c4a), hex(0x6a5230))); }
  return g.build(); }
function umbel(g, r, e, R, n, col, sz, flat = .35) { for (let k = 0; k < n; k++) { const a = k * 2.4, d = Math.sqrt((k + .5) / n) * R; g.star(add(e, [Math.cos(a) * d, Math.sin(a) * d, (1 - (d / R) ** 2) * R * flat]), sz * (.8 + r() * .4), col(r()), { ph: a }); } }
function milkweed(s) { const g = new GWetlandPlants(3.8), r = rngWetlandPlants(83), gr = .12 + .88 * ssWetlandPlants(.05, .42, s), c = season(s, hex(0x7f9c4a), hex(0x5a8242), hex(0xb09a48)), c2 = mix(c, hex(0x9ab860), .3), fl = bloom(.42, .74, s);
  for (let q = 0; q < 3; q++) { const a0 = q * 2.1 + r(), H = (2.9 + r() * .8) * gr, st = arcWetlandPlants([Math.cos(a0) * .12, Math.sin(a0) * .12, 0], a0, .1, H, .12, 3); g.ph = r(); g.tube(st, u => .018 * (1 - .4 * u), 3, () => mix(c, hex(0x7a4a3c), .2)); for (let k = 0; k < 7; k++) for (const o of [0, Math.PI]) { const f = .18 + k * .115, i = Math.min(2, f * 3 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 3 - i), a = a0 + k * 1.571 + o; g.leaf(p, [Math.cos(a), Math.sin(a), .75], [0, 0, 1], .46 * gr, .062, lance, () => mix(c, c2, r()), { rows: 3, droop: .25 }); }
    const e = st[3]; if (fl > .05) for (let k = 0; k < 3; k++) { const a = k * 2.1 + a0, t = add(e, [Math.cos(a) * .14, Math.sin(a) * .14, .1 + r() * .08]); pt(g, add(e, [0, 0, -.1]), t, .007, c); umbel(g, r, t, .09 * fl, 8, v => mix(hex(0xc65a8a), hex(0xeba6c2), v), .027); } else if (s > .72) for (let k = 0; k < 3; k++) { const a = k * 2.1; g.tube([e, add(e, [Math.cos(a) * .06, Math.sin(a) * .06, .15]), add(e, [Math.cos(a) * .09, Math.sin(a) * .09, .3])], u => u > .4 && u < .6 ? .03 : .006, 4, () => hex(0x9a8252)); } }
  return g.build(); }
function joepye(s) { const g = new GWetlandPlants(5.6), r = rngWetlandPlants(89), gr = .1 + .9 * ssWetlandPlants(.05, .5, s), c = season(s, hex(0x7a9446), hex(0x567c3e), hex(0x97803e)), c2 = mix(c, hex(0x94b25e), .3), fl = bloom(.5, .88, s), old = ssWetlandPlants(.85, .95, s);
  for (let q = 0; q < 3; q++) { const a0 = q * 2.1 + r(), H = (4 + r() * 1.1) * gr, st = arcWetlandPlants([Math.cos(a0) * .2, Math.sin(a0) * .2, 0], a0, .07, H, .1, 4); g.ph = r(); g.tube(st, u => .02 * (1 - .4 * u), 3, () => mix(hex(0x7d5260), c, .35)); for (let k = 0; k < (LO ? 7 : 8); k++) for (let o = 0; o < (LO ? 3 : 4); o++) { const f = .14 + k * .105, i = Math.min(3, f * 4 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 4 - i), a = a0 + k * .7 + o * (LO ? 2.094 : 1.571); g.ph = r(); g.leaf(p, [Math.cos(a), Math.sin(a), .35], [0, 0, 1], (.8 - .5 * Math.abs(f - .45)) * gr, .13 * gr, lance, () => mix(c, c2, r()), { rows: 2, droop: .32 }); }
    const e = st[4], R = .3; if (s > .4) for (let k = 0; k < 5; k++) { const a = k * 1.257, t = add(e, [Math.cos(a) * .16, Math.sin(a) * .16, .12]); pt(g, add(e, [0, 0, -.12]), t, .008, hex(0x7a4a55)); } if (s > .4) umbel(g, r, add(e, [0, 0, .1]), R * (.4 + .6 * Math.max(fl, old)), LO ? 10 : 26, v => old > .5 ? mix(hex(0x8a7360), hex(0xa8957c), v) : mix(mix(hex(0x8f6a72), hex(0xa85a88), fl), hex(0xcf9ab8), v * (.3 + .6 * fl)), LO ? .1 : .055, .55); }
  return g.build(); }
function cardinal(s) { const g = new GWetlandPlants(3.4), r = rngWetlandPlants(97), gr = .1 + .9 * ssWetlandPlants(.1, .5, s), c = season(s, hex(0x7a9446), hex(0x4d7638), hex(0x8f7a3c)), fl = bloom(.5, .85, s);
  for (let q = 0; q < 2; q++) { const a0 = q * 2.6, H = (2.6 + r() * .6) * gr, st = arcWetlandPlants([Math.cos(a0) * .1, Math.sin(a0) * .1, 0], a0, .05, H, .08, 3); g.ph = r(); g.tube(st, u => .018 * (1 - .4 * u), 3, () => mix(c, hex(0x6a3a34), .4)); for (let k = 0; k < 13; k++) { const f = .05 + k * .045, i = Math.min(2, f * 3 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 3 - i), a = k * 2.4; g.leaf(p, [Math.cos(a), Math.sin(a), .5], [0, 0, 1], (.5 - f * .25) * gr, .075, lance, () => mix(c, hex(0x86a85a), r() * .4), { rows: 3, droop: .3 }); }
    if (fl > .05) for (let k = 0; k < 17; k++) { const u = k / 17, a = k * 2.4, p = add(add(st[2], add(st[3], st[2], -1), u * 1.0), [Math.cos(a) * .05, Math.sin(a) * .05, .05]); g.flower(p, [Math.cos(a), Math.sin(a), .2], 3, .115 * (1 - .5 * u) * fl, .03, .1, hex(0xd0121c), hex(0xa00c18), { phase: 1.57 }); } }
  return g.build(); }
function marigold(s) { const g = new GWetlandPlants(1.4), r = rngWetlandPlants(101), gr = .75 + .25 * ssWetlandPlants(.05, .3, s), die = 1 - .75 * ssWetlandPlants(.5, .8, s), c = season(s, hex(0x5f9434), hex(0x4f7c36), hex(0x8f8440)), fl = bloom(-.1, .24, s);
  for (let k = 0; k < 13; k++) { const a = k * 2.4, d = .12 + r() * .55, H = (.35 + r() * .55) * gr * die * (1.1 - d * .6), t = [Math.cos(a) * d, Math.sin(a) * d, H]; g.ph = r(); pt(g, [0, 0, 0], t, .012, mix(c, hex(0xa6bf6a), .4)); g.pad(t, (.1 + r() * .09) * gr * (.5 + .5 * die), a + 3.14, mix(c, hex(0x86ad48), r() * .5), { seg: 8, notch: .35, tilt: [Math.cos(a) * -.35 * r(), Math.sin(a) * -.35 * r()], lift: .15 }); }
  if (fl > .05) for (let k = 0; k < 12; k++) { const a = k * 2.4 + 1, d = .1 + r() * .5, t = [Math.cos(a) * d, Math.sin(a) * d, .85 + r() * .4 - d * .3]; pt(g, [Math.cos(a) * d * .4, Math.sin(a) * d * .4, .3], t, .009, c); g.flower(t, [Math.cos(a) * .4, Math.sin(a) * .4, 1], 5, .075 * fl, .035, .3, hex(0xf7c80a), hex(0xe0a800)); }
  return g.build(); }
function jewelweed(s) { const g = new GWetlandPlants(3), r = rngWetlandPlants(103), gr = .08 + .92 * ssWetlandPlants(.08, .45, s), c = season(s, hex(0x86a850), hex(0x659248), hex(0xb0a452)), c2 = mix(c, hex(0xa6c47a), .4), fl = bloom(.46, .88, s);
  for (let q = 0; q < 4; q++) { const a0 = q * 1.6 + r(), H = (1.7 + r() * 1.1) * gr, st = arcWetlandPlants([Math.cos(a0) * .3, Math.sin(a0) * .3, 0], a0, .12, H, .25, 3); g.ph = r(); g.tube(st, u => .024 * (1 - .5 * u), 3, () => mix(c2, hex(0xb07a4a), .25), { trans: .6 }); for (let k = 0; k < 9; k++) { const f = .25 + k * .085, i = Math.min(2, f * 3 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 3 - i), a = k * 2.4 + r(), L = .18 + r() * .22, t = add(p, [Math.cos(a) * L, Math.sin(a) * L, .08]); g.ph = r(); pt(g, p, t, .007, c2); g.leaf(t, [Math.cos(a), Math.sin(a), -.1], [0, 0, 1], .27 * gr, .085 * gr, ovalWetlandPlants, () => mix(c, c2, r()), { rows: 3, droop: .25, trans: .8 }); }
    if (fl > .05) for (let k = 0; k < 4; k++) { const a = r() * 6.28, p = add(st[3], [Math.cos(a) * .25, Math.sin(a) * .25, -.15 - r() * .4]); g.flower(p, [Math.cos(a), Math.sin(a), -.1], 4, .06 * fl, .028, .5, hex(0xe88a1c), hex(0xb8481a)); } }
  return g.build(); }
function smartweed(s) { const g = new GWetlandPlants(1.8), r = rngWetlandPlants(107), gr = .08 + .92 * ssWetlandPlants(.08, .46, s), c = season(s, hex(0x7d9a48), hex(0x55803c), hex(0x9a5a38)), c2 = mix(c, hex(0x94b45a), .35), fl = bloom(.42, .95, s);
  for (let q = 0; q < 7; q++) { const a0 = q * .95 + r() * .5, H = (1.2 + r() * .9) * gr, st = arcWetlandPlants([Math.cos(a0) * .1, Math.sin(a0) * .1, 0], a0, .75 + r() * .3, H, -.75, 4); g.ph = r(); g.tube(st, u => .014 * (1 - .4 * u), 3, () => mix(c, hex(0x9a3f34), .35)); for (let k = 0; k < 7; k++) { const f = .2 + k * .12, i = Math.min(3, f * 4 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 4 - i), a = a0 + k * 2.6; g.leaf(p, [Math.cos(a), Math.sin(a), .45], [0, 0, 1], .4 * gr, .052, lance, () => mix(c, c2, r()), { rows: 3, droop: .3 }); }
    if (fl > .05) { const e = st[4]; for (let k = 0; k < 5; k++) g.star(add(e, [Math.cos(k * 2.4) * .012, Math.sin(k * 2.4) * .012, k * .042]), .026 * fl, mix(hex(0xd4668a), hex(0xf0b4c4), r())); } }
  return g.build(); }
function fernWetlandPlants(s) { const g = new GWetlandPlants(1.7), r = rngWetlandPlants(109), gr = .2 + .8 * ssWetlandPlants(.05, .35, s), c = season(s, hex(0x9ab85a), hex(0x739a48), hex(0xa07a3c)), c2 = mix(c, hex(0xa8c470), .35);
  for (let q = 0; q < 8; q++) { const a = q * 2.4 + r() * .5, L = (1.2 + r() * .55) * gr, st = arcWetlandPlants([Math.cos(a) * .2, Math.sin(a) * .2, 0], a, .16 + r() * .3, L * 1.35, .85, 6), marsh = q > 4; g.ph = r(); g.ribbon(st, () => .009, [-Math.sin(a), Math.cos(a), 0], () => mix(c, hex(0x6a5a30), .4)); const N = marsh ? 11 : 7; // broad sensitive fern fronds and narrow marsh fern ones
    for (let k = 0; k < N; k++) for (const o of [-1, 1]) { const u = k / (N - 1), f = .38 + .6 * u, i = Math.min(5, f * 6 | 0), p = add(st[i], add(st[i + 1], st[i], -1), f * 6 - i), d = nrm(add(st[i + 1], st[i], -1)), sd = [-Math.sin(a) * o, Math.cos(a) * o, 0], pl = (marsh ? .24 : .42) * gr * (marsh ? Math.sin(.5 + u * 2.4) : 1 - .8 * u); g.leaf(p, add(sd, d, .35), [Math.cos(a) * -.4, Math.sin(a) * -.4, 1], pl, marsh ? .034 : .065 * (1.15 - .5 * u), ovalWetlandPlants, () => mix(c, c2, u * .7), { rows: marsh ? 2 : 3, droop: .14, fold: .1, trans: .8, rust: .4 }); } }
  return g.build(); }
// ---- floating ----
function lily(s, lod, yellow) { const g = new GWetlandPlants(3), r = rngWetlandPlants(yellow ? 127 : 113), gr = ssWetlandPlants(.08, .36, s) * (1 - .45 * ssWetlandPlants(.8, 1, s)), n = lod ? 7 : 10, c = yellow ? season(s, hex(0x86984a), hex(0x5f8a3a), hex(0x938640)) : season(s, hex(0x9a7a50), hex(0x4f7f42), hex(0x9a8038)), fl = bloom(.3, .8, s); const put = [];
  if (gr < .03) { g.pad([0, 0, .01], .01, 0, c, { seg: 3 }); return g.build(); }
  for (let k = 0; k < n; k++) { let R = (yellow ? .3 : .24) + r() * .22, x, y, t = 0; do { const a = r() * 6.28, d = Math.sqrt(r()) * 1.9; x = Math.cos(a) * d; y = Math.sin(a) * d; } while (++t < 14 && put.some(p => Math.hypot(p[0] - x, p[1] - y) < (p[2] + R) * .82)); put.push([x, y, R]); const v = r(), up = yellow && k > n - 3, z = up ? .14 + r() * .2 : .004 + k * .004; let cc = mix(c, yellow ? hex(0x7fa046) : hex(0x73994a), v * .7); if (v > .88) cc = mix(cc, hex(0xa88a3a), .6); g.ph = r();
    g.pad([x, y, z], R * (.35 + .65 * gr), r() * 6.28, cc, { seg: lod ? 8 : 16, notch: yellow ? .22 : .13, oval: yellow ? .78 : 1, lift: up ? .3 : r() < .25 ? .16 : .02, tilt: up ? [(r() - .5) * .5, (r() - .5) * .5] : [0, 0], rim: mix(cc, yellow ? hex(0x8aa04a) : hex(0x8a5a3e), .3) }); if (up && !LO) pt(g, [x * .8, y * .8, -.6], [x, y, z], .022, mix(c, hex(0x9ab05a), .4)); }
  if (fl > .1) for (let k = 0; k < (yellow ? 3 : 2); k++) { const a = r() * 6.28, d = .5 + r() * 1.2, p = [Math.cos(a) * d, Math.sin(a) * d, yellow ? .2 : .07]; if (yellow) { if (!LO) pt(g, [p[0], p[1], -.5], p, .02, c); g.flower(p, [0, 0, 1], 6, .11, .055, 1.4, hex(0xf0c21a), hex(0xc9a010)); g.star(add(p, [0, 0, .02]), .05, hex(0xd8b020)); } else { const w = hex(0xf7f4f0); g.flower(p, [0, 0, 1], 8, .25 * fl, .045, .3, w, w); if (!lod) { g.flower(add(p, [0, 0, .015]), [0, 0, 1], 8, .2 * fl, .04, .8, w, w, { phase: .4 }); g.flower(add(p, [0, 0, .03]), [0, 0, 1], 6, .13 * fl, .03, 1.6, hex(0xfbf3df), w, { phase: .2 }); } g.star(add(p, [0, 0, .04]), .045, hex(0xf0c030)); } }
  return g.build(); }
function duck(s) { const g = new GWetlandPlants(1); const c = season(s, hex(0x9ab04a), hex(0x6f8f38), hex(0x8f9a44)), v = [[-4, -4], [4, -4], [-4, 4], [4, 4]].map(p => g.v([p[0], p[1], .004], [0, 0, 0], [0, 0, 1], c, .2, 0, 1, .5, .5, K.pad)); g.q(...v); return g.build(); }
// ---- banks: a slab of sod slumping at the water's edge, dark undercut face, roots hanging. x runs along the shore, +y points to the water ----
function sod(s) { const g = new GWetlandPlants(4), r = rngWetlandPlants(131), soil = hex(0x2e251a), soil2 = hex(0x4a3c29), M = 8, rows = []; const jag = Array.from({ length: M + 1 }, (_, i) => .75 + .5 * r() * Math.sin(Math.PI * (i + .5) / (M + 1)));
  const prof = [[-2.4, .12, 0], [-1.2, .34, 0], [-.1, .42, 0], [.18, .3, 1], [.02, -.02, 1], [-.35, -.35, 1], [-.5, -1.3, 1]]; prof.forEach(([y, z, f], j) => { const row = []; for (let i = 0; i <= M; i++) { const e = Math.sin(Math.PI * i / M) ** .5, x = (i / M - .5) * 6.4 + (r() - .5) * .3; row.push(g.v([x, y * (.6 + .4 * e) + (j > 1 && j < 5 ? (jag[i] - .9) * 1.1 : 0), z * e - (1 - e) * .25 + (r() - .5) * .07], [0, 0, 0], nrm(f ? [(r() - .5) * .7, .9, j > 4 ? -.6 : .1] : [(r() - .5) * .3, .15, 1]), mix(soil, soil2, f ? r() * .55 : .4), 0, 0, f ? (j > 4 ? .35 : .55 + .3 * r()) : .9, i, .5, K.soil)); } rows.push(row); });
  for (let j = 1; j < rows.length; j++) for (let i = 0; i < M; i++) g.q(rows[j - 1][i], rows[j - 1][i + 1], rows[j][i], rows[j][i + 1]);
  for (let k = 0; k < 26; k++) { const x = (r() - .5) * 5, a = 1.57 + (r() - .5) * 1.6, L = .35 + r() * .9; g.ph = r(); const col = mix(hex(0x5e4632), hex(0x8f7655), r()), w = .006 + r() * r() * .02; g.ribbon([[x, -.05, .15 - r() * .15], [x + (r() - .5) * .2, .2 + r() * .1, .02 - r() * .1], [x + (r() - .5) * .4, .16 + r() * .15, -L * .5], [x + (r() - .5) * .6, .1 + r() * .2, -L]], u => w * (1 - .7 * u), [Math.cos(a), Math.sin(a) * .2, 0], () => col, { trans: 0, rust: .3 }); } // roots
  const c = season(s, hex(0x7f9a44), hex(0x5f7f38), hex(0xa58c4e)); for (let k = 0; k < 74; k++) { const x = (r() - .5) * 5.6, y = -1.7 + r() * 1.85, e = Math.sin(Math.PI * (x / 6.4 + .5)) ** .5, a = 1.57 + (r() - .5) * 3.4, L = .7 + r() * 1.1, dd = r() < .22; g.ph = r(); g.ribbon(arcWetlandPlants([x, y, (.12 + .25 * ssWetlandPlants(-2.4, -.5, y)) * e - .05], a, .25 + r() * .5, L, 1.3 + r() * 1.1, 4), taper(.016 + .012 * r(), .7), [-Math.sin(a), Math.cos(a), 0], u => dd ? STRAW : mix(c, hex(0x98b05a), u * .7), { trans: .6, ao: u => .45 + .55 * u }); } // sedge draped over the lip
  return g.build(); }
// ---- far clumps: colour comes from the shader's species palette ----
function farClump(vast) { const g = new GWetlandPlants(6), r = rngWetlandPlants(139), v = [.40, .44, .34], z = vast ? 1.5 : 1.1, a = [[-1.9, -1.5], [1.8, -1.8], [-1.6, 1.8], [2, 1.5]].map(p => g.v([p[0], p[1], z + (r() - .5) * .8], [0, 0, 0], nrm([p[0] * .2, p[1] * .2, 1]), v, .2, 0, 1, .5, .5, K.blade)); g.q(...a); // a low dark mat that closes the stand between its blades
  const n = vast ? 6 : 9; for (let k = 0; k < n; k++) { const a = k * 2.4 + r(), d = Math.sqrt((k + .3) / n) * 1.9, L = 3.4 + r() * 3.2, t = r() * 3.14, w = .24 + r() * .2, v = .62 + r() * .5; g.ph = r(); g.ribbon(arcWetlandPlants([Math.cos(a) * d, Math.sin(a) * d, 0], a, .02 + r() * .2, L, .12 + r() * .3, 1), u => u > .9 ? 0 : w, [Math.cos(t), Math.sin(t), 0], u => { const q = v * (.8 + .35 * u); return [q, q, q]; }, { trans: .45, splay: .9, rust: .3 }); } return g.build(); }
function farPads() { const g = new GWetlandPlants(3), r = rngWetlandPlants(149); for (let k = 0; k < 6; k++) { const a = k * 2.4, d = Math.sqrt((k + .4) / 6) * 2.1, v = .7 + r() * .4; g.pad([Math.cos(a) * d, Math.sin(a) * d, .004 + k * .004], .34 + r() * .3, r() * 6, [v, v, v], { seg: 5, lift: 0 }); } return g.build(); }
const lod = f => (s, l = 0) => { LO = l; const g = f(s, Math.min(l, 1)); LO = 0; return g; }; // l: 0 close, 1 mid, 2 a dozen blades
/** id -> { make(season, lod), height, flex, rust, near: LOD switch, out: [start, end] of the fade, float, water: gets a reflection } */
const SPECIESWetlandPlants = [
  { id: 'cattail', make: lod((s, l) => cattail(s, l, false)), H: 7, flex: .10, rust: .11, tall: 1 }, { id: 'cattailHead', make: lod((s, l) => cattail(s, l, true)), H: 7, flex: .10, rust: .11, tall: 1 }, { id: 'cattailDead', make: lod(cattailDead), H: 6, flex: .06, rust: .15, tall: 1 },
  { id: 'softstem', make: lod(softstem), near: .75, H: 6, flex: .17, rust: .05, tall: 1 }, { id: 'riverBulrush', make: lod(riverBulrush), H: 4.6, flex: .16, rust: .1, tall: 1 }, { id: 'rice', make: lod(rice), near: .7, H: 6.5, flex: .30, rust: .16, tall: 1 }, { id: 'reed', make: lod(reed), H: 9, flex: .22, rust: .13, tall: 1 },
  { id: 'arrowhead', make: lod(arrowhead), H: 2.4, flex: .10, rust: .05 }, { id: 'pickerel', make: lod(pickerel), H: 2.6, flex: .08, rust: .05 }, { id: 'iris', make: lod(iris), H: 2.8, flex: .13, rust: .06 }, { id: 'milkweed', make: lod(milkweed), H: 3.8, flex: .16, rust: .05 }, { id: 'joepye', make: lod(joepye), H: 5.6, flex: .13, rust: .05 }, { id: 'cardinal', make: lod(cardinal), H: 3.4, flex: .12, rust: .04 },
  { id: 'marigold', make: lod(marigold), H: 1.4, flex: .06, rust: .03 }, { id: 'jewelweed', make: lod(jewelweed), H: 3, flex: .12, rust: .06 }, { id: 'smartweed', make: lod(smartweed), near: .6, H: 1.8, flex: .10, rust: .05 }, { id: 'fern', make: lod(fernWetlandPlants), H: 1.7, flex: .10, rust: .06 },
  { id: 'lilyWhite', make: lod((s, l) => lily(s, l, false)), H: 3, flex: 0, rust: 0, float: 1 }, { id: 'lilyYellow', make: lod((s, l) => lily(s, l, true)), H: 3, flex: 0, rust: 0, float: 1 }, { id: 'duckweed', make: lod(duck), H: 1, flex: 0, rust: 0, float: 1, duck: 1 }, { id: 'sod', make: lod(sod), H: 4, flex: 0, rust: .06, sod: 1 },
];
const FAR = { clump: farClump, pads: farPads };
/** mean canopy colour of each far kind: cattail, softstem, river bulrush, rice, reed, dead, lily */
const farHeight = s => { const g = .3 + .7 * ssWetlandPlants(0, .4, s), f = Math.max(g, .55); return [f, g, g, ssWetlandPlants(.27, .5, s), f, .8, ssWetlandPlants(.12, .36, s)]; };
const farPalette = s => [season(s, hex(0x98895a), hex(0x647d4a), hex(0xa58f59)), season(s, hex(0x7f7a50), hex(0x5f7850), hex(0xa58d58)), season(s, hex(0x86904a), hex(0x6d8a3e), hex(0xab8f4b)), season(s, hex(0x86964e), hex(0x839a50), hex(0xbfa56c)), season(s, hex(0x9a8c5a), hex(0x78925a), hex(0xb59a62)), mix(STRAW, STRAW2, .4), season(s, hex(0x6a5a3c), hex(0x5d8844), hex(0x958044))];

/* ============ Where reeds stand ============================================================================================= */
// Where wetland plants stand. Every answer is a pure function of world position (hashed cells) and of the land API; nothing depends on the camera.
const IDWetlandPlace = Object.fromEntries(SPECIESWetlandPlants.map((s, i) => [s.id, i]));
const hash = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483647 - 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 0x85ebca6b); return ((h ^ h >>> 14) >>> 0) / 4294967296; };
const ssWetlandPlace = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const vnWetlandPlace = (x, y, k) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = hash(i, j, k), b = hash(i + 1, j, k), c = hash(i, j + 1, k), d = hash(i + 1, j + 1, k); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const n2 = (x, y, k) => vnWetlandPlace(x, y, k) * .65 + vnWetlandPlace(x * 2.3 + 7.1, y * 2.3 - 3.7, k + 50) * .35;
const E = { h: 0, wd: 0, wl: 0, wet: 0, sand: 0, flow: 0, wear: 0, can: 0, D: 0, hole: 0, lodge: 0 }; // reused, no allocation
/** wet hollows have no open water in the land API, so wetness stands in for depth there */
function finish(x, y) { const D = Math.min(E.wl - E.h, E.wd < 0 ? 99 : 0); if (E.wd >= 0 && E.h < E.wl) E.wl = E.h - 3; /* dry hollow below river level: tell the shader there is no water here */ E.D = E.wd < 0 ? Math.max(D, .02) : Math.max(D, Math.min(.5, (E.wet - .87) * 7)); if (E.wd >= 0) E.D = Math.min(E.D, .5) - E.sand * .8; if (E.wd >= 0 && E.wear > .9) { E.D = -9; E.wet = Math.min(E.wet, .3); } // nothing wet grows on a mown lawn or in a beaten track
  E.hole = 0; if (E.D < -1.5 || E.D > 7) return; const c = 74, i0 = Math.floor(x / c), j0 = Math.floor(y / c); // muskrat eat-outs: round openings with a lodge in some
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) if (hash(i, j, 900) < .5) { const r = 6 + 8 * hash(i, j, 903), d = Math.hypot(x - (i + hash(i, j, 901)) * c, y - (j + hash(i, j, 902)) * c) + (n2(x / 4, y / 4, 904) - .5) * 5; E.hole = Math.max(E.hole, 1 - ssWetlandPlace(r * .7, r, d)); } }
// Land numbers for one tile come from the field's own grids (already worked out for the shaders); only tiles outside them ask the land itself, at the very same points, so the answer never depends on which one was used.
const KEYS = 8, GM = 18, grid = new Float32Array(GM * GM * KEYS), live = new Uint8Array(GM * GM), O = { bend: 0 }; let M = 0, X0 = 0, Y0 = 0, CELL = 2;
const RN = 256, RH = 128, ROW = RN * RN * 4;
/** field level l, size x size feet from (x0, y0). Returns false when the whole tile is too dry for anything here */
function load(field, land, l, x0, y0, size, st = 1) { const L = field.lv[l]; if (l === 1) st *= 16 / L.cell; /* these tiles are laid out in 16 ft steps */ const c = L.cell * st, gi = Math.round(x0 / c) - 1, gj = Math.round(y0 / c) - 1; M = size / c + 2; CELL = c; X0 = gi * c + (st > 1 ? L.cell * (st / 2 + .5) : c / 2); Y0 = gj * c + (st > 1 ? L.cell * (st / 2 + .5) : c / 2);
  if (size > 200) { const F = field.lv[2], q = F.cell, A = F.a.image.data; let any = F.cx === null; for (let b = -1; b <= 2 && !any; b++) for (let a = -1; a <= 2; a++) { const i = Math.round(x0 / q) + a, j = Math.round(y0 / q) + b; if (i < F.cx - RH || i >= F.cx + RH || j < F.cy - RH || j >= F.cy + RH) { any = true; break; } const k = ((j & 255) * RN + (i & 255)) * 4; if (A[k + 1] > .6 || Math.abs(A[k + ROW]) < 170) { any = true; break; } } if (!any) return false; }
  const h = st >> 1, inside = L.cx !== null && gi * st >= L.cx - RH && (gi + M) * st <= L.cx + RH && gj * st >= L.cy - RH && (gj + M) * st <= L.cy + RH, A = L.a.image.data; let wet = 0, lo = 1e9, hi = -1e9;
  for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k += KEYS) {
    if (inside) { const a = (((gj + j) * st + h & 255) * RN + ((gi + i) * st + h & 255)) * 4, b = a + ROW; grid[k] = A[a]; grid[k + 1] = A[b]; grid[k + 2] = A[b + 1]; grid[k + 3] = A[a + 1]; grid[k + 4] = A[a + 2]; grid[k + 5] = A[b + 2]; grid[k + 6] = A[b] >= 0 ? Math.max(A[b + 3], ssWetlandPlace(.6, .9, A[b + ROW + 1])) : A[b + 3]; grid[k + 7] = A[b + ROW]; }
    else { const x = X0 + i * c, y = Y0 + j * c; let g, w; if (land.sample) { g = w = land.sample(x, y, L.cell > 2 ? L.cell : 0, O); grid[k] = O.h; } else { g = land.ground(x, y); w = land.water(x, y); grid[k] = land.height(x, y); } grid[k + 1] = w.d; grid[k + 2] = w.level; grid[k + 3] = g.wet; grid[k + 4] = g.sand; grid[k + 5] = g.flow; grid[k + 6] = Math.max(field.wear(x, y), field.pasture && w.d >= 0 ? ssWetlandPlace(.6, .9, field.pasture(x, y)) : 0); grid[k + 7] = field.canopy(x, y); }
    wet = Math.max(wet, grid[k + 3]); lo = Math.min(lo, grid[k + 1]); hi = Math.max(hi, grid[k + 1]); }
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { let w = 0, a = 1e9, b = -1e9, d = 1e9, s = 1; for (let q = 0; q < 4; q++) { const k = ((j + (q >> 1)) * M + i + (q & 1)) * KEYS; w = Math.max(w, grid[k + 3]); a = Math.min(a, grid[k + 1]); b = Math.max(b, grid[k + 1]); d = Math.min(d, grid[k] - grid[k + 2]); s = Math.min(s, grid[k + 4]); } live[j * GM + i] = b > -72 && s < .85 && (a < 0 || w > .72 || a < 25 && d < 1.2) ? 1 : 0; } // cells where nothing tall or floating can stand are skipped whole
  return !(lo > (c > 2 ? 25 : 45) && wet < (c > 2 ? .70 : .52)) && hi > -90; }
const at = (x, y) => { let u = (x - X0) / CELL, v = (y - Y0) / CELL; const m = M - 1.001; u = u < 0 ? 0 : u > m ? m : u; v = v < 0 ? 0 : v > m ? m : v; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * M + i) * KEYS, l = k + KEYS, m1 = k + M * KEYS, n = m1 + KEYS, A = (1 - a) * (1 - b), B = a * (1 - b), C = (1 - a) * b, D = a * b, G = grid;
  E.h = G[k] * A + G[l] * B + G[m1] * C + G[n] * D; E.wd = G[k + 1] * A + G[l + 1] * B + G[m1 + 1] * C + G[n + 1] * D; E.wl = G[k + 2] * A + G[l + 2] * B + G[m1 + 2] * C + G[n + 2] * D; E.wet = G[k + 3] * A + G[l + 3] * B + G[m1 + 3] * C + G[n + 3] * D; E.sand = G[k + 4] * A + G[l + 4] * B + G[m1 + 4] * C + G[n + 4] * D; E.flow = G[k + 5] * A + G[l + 5] * B + G[m1 + 5] * C + G[n + 5] * D; E.wear = G[k + 6] * A + G[l + 6] * B + G[m1 + 6] * C + G[n + 6] * D; E.can = G[k + 7] * A + G[l + 7] * B + G[m1 + 7] * C + G[n + 7] * D; finish(x, y); };
const WWetlandPlace = new Float32Array(8);
/** which tall emergent stands here; -1 for none. T.dens = how full the stand is, T.h = how high it stands (young and low at its rim) */
const TWetlandPlace = { dens: 0, h: 1 };
function tall(x, y, r) { const D = E.D; TWetlandPlace.dens = 0; if (D < -1.5 || D > 4.3) return -1;
  let run = ssWetlandPlace(.55, .9, E.flow); if (run > 0 && E.wd > -11 && E.wd < 7) run *= 1 - .8 * ssWetlandPlace(.50, .62, vnWetlandPlace(x / 58 + y / 140, y / 58 - x / 140, 18) * .75 + vnWetlandPlace(x / 13, y / 13, 19) * .25); // a swift river still has quiet pockets along its margin
  const gate = (1 - .93 * E.hole) * (1 - ssWetlandPlace(.45, .85, E.wear)) * (1 - run) * (1 - ssWetlandPlace(.25, .6, E.can)) * (1 - ssWetlandPlace(.45, .8, E.sand)); if (gate <= r) return -1;
  // turned and warped coordinates: no stand edge may follow the noise lattice or the land's cells
  const wx = vnWetlandPlace(x / 21, y / 21, 15) - .5, wy = vnWetlandPlace(x / 21, y / 21, 16) - .5, X = .83 * x + .56 * y + 22 * wx, Y = .83 * y - .56 * x + 22 * wy;
  // the stand as a whole: long reaches with and without reeds, ragged outer edge, bays and holes
  const reach = vnWetlandPlace(X / 120, Y / 120, 11) * .55 + vnWetlandPlace(X / 47, Y / 47, 14) * .45, rag = n2(X / 15, Y / 15, 12) * .6 + n2(X / 4.5, Y / 4.5, 13) * .4, deep = ssWetlandPlace(.6, 4, D), Dr = D + (rag - .5) * 1.5 + wx * .8;
  const shore = ssWetlandPlace(-24, -12, E.wd) * (1 - ssWetlandPlace(6, 20, E.wd)), group = shore > 0 ? vnWetlandPlace(X / 52, Y / 52, 20) * .62 + vnWetlandPlace(X / 17, Y / 17, 21) * .38 : 1, rim = .05 * ssWetlandPlace(-16, -4, E.wd) * (1 - ssWetlandPlace(3, 12, E.wd));
  let p = ssWetlandPlace(.36 + .16 * deep - rim, .53 + .18 * deep - rim, reach * .58 + rag * .42) * gate * ssWetlandPlace(-1.05, -.2, Dr) * (1 - shore * .96 * (1 - ssWetlandPlace(.42, .56, group))); TWetlandPlace.dens = p; if (r > p) return -1;
  TWetlandPlace.h = (.64 + .36 * ssWetlandPlace(.1, .85, p)) * (.80 + .42 * n2(X / 27, Y / 27, 17)) * (1 - .38 * shore * (1 - ssWetlandPlace(.46, .68, group))); // along a shore: separate groups, highest in their middle
  const col = (k, s) => ssWetlandPlace(.32, .70, n2(X / s, Y / s, k)); // colonies: each spreads by its own rhizomes, so patches are mostly one plant, with strays from next door
  WWetlandPlace[0] = ssWetlandPlace(-1, -.25, Dr) * (1 - ssWetlandPlace(1.4, 2.3, Dr)) * (.06 + 1.0 * col(21, 46)); WWetlandPlace[1] = ssWetlandPlace(0, .5, Dr) * (1 - ssWetlandPlace(2.4, 3.3, Dr)) * (.08 + 1.3 * col(22, 30)); WWetlandPlace[2] = ssWetlandPlace(-.9, -.3, Dr) * (1 - ssWetlandPlace(.7, 1.4, Dr)) * (.08 + 1.3 * col(23, 34)); WWetlandPlace[3] = ssWetlandPlace(.7, 1.5, D) * (1 - ssWetlandPlace(3.2, 4.2, D)) * (.15 + 1.2 * col(24, 40)); WWetlandPlace[4] = ssWetlandPlace(-1.1, -.4, Dr) * (1 - ssWetlandPlace(.4, 1, Dr)) * 1.3 * ssWetlandPlace(.64, .74, n2(X / 38, Y / 38, 25));
  const stray = hash(Math.floor(x * 16), Math.floor(y * 16), 32) < .2 ? 1 : 2.6; let s = 0; for (let i = 0; i < 5; i++) { WWetlandPlace[i] = WWetlandPlace[i] ** stray; s += WWetlandPlace[i]; } if (s < 1e-4) return -1; let q = hash(Math.floor(x * 16), Math.floor(y * 16), 31) * s; for (let i = 0; i < 5; i++) { q -= WWetlandPlace[i]; if (q <= 0) return i; } return 0; }
function lilies(x, y) { const D = E.D; if (E.wd >= 0) return -1; const n = n2(x / 27, y / 27, 41), a = n2(x / 40, y / 40, 42), p = ssWetlandPlace(.8, 1.7, D) * (1 - ssWetlandPlace(5.2, 7, D)) * ssWetlandPlace(.44, .60, n + .16 * E.hole) * (1 - ssWetlandPlace(.45, .8, E.sand)) * (1 - ssWetlandPlace(.5, .8, E.flow)); TWetlandPlace.dens = p; return hash(Math.floor(x * 8), Math.floor(y * 8), 43) < p ? (a > .5 ? 0 : 1) : -1; }
const NEAR = 16, NEAR_MAX = 340, ST = 12;
const rec = (out, o, id, x, y, yaw, sc, seed, rank) => { out[o] = x; out[o + 1] = y; out[o + 2] = E.wl; out[o + 3] = yaw; out[o + 4] = sc; out[o + 5] = id + Math.min(.999, seed); out[o + 6] = rank; out[o + 7] = Math.min(.99, Math.max(0, E.can)); out[o + 8] = E.h;
  const a = n2(x / 19 + y / 33, y / 21 - x / 40, 91), b = vnWetlandPlace(x / 8, y / 8, 92), c = hash(Math.floor(x * 32), Math.floor(y * 32), 93); out[o + 9] = .55 + .42 * a + .16 * b + .26 * c; out[o + 10] = Math.min(1, Math.max(0, n2(x / 31 - y / 50, y / 29, 94) * 1.5 - .4 + .3 * (c - .5))); out[o + 11] = 0; }; // 9 light or dark, 10 yellower: whole drifts and single plants
/** fill out[] with ST numbers a plant: x, y, water level, yaw | scale, species + seed, rank, canopy | ground, tone, warmth, spare. Returns how many plants the 16 ft tile (ti, tj) holds */
function nearTile(field, land, ti, tj, out) { const x0 = ti * NEAR, y0 = tj * NEAR; let n = 0; if (!load(field, land, 0, x0, y0, NEAR)) return 0; at(x0 + 8, y0 + 8); const c = { d: E.wd }; if (c.d > 60 && E.wet < .5 || c.d < -90) return 0;
  const put = (id, x, y, yaw, sc, seed) => { if (n < NEAR_MAX) rec(out, n++ * ST, id, x, y, yaw, sc, seed, hash(Math.floor(x * 32), Math.floor(y * 32), 77)); };
  const cells = (N, k, f) => { const s = NEAR / N; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = ti * N + i, b = tj * N + j, u = (i + .08 + .84 * hash(a, b, k)) / N, v = (j + .08 + .84 * hash(a, b, k + 1)) / N, x = x0 + u * NEAR, y = y0 + v * NEAR; at(x, y); f(x, y, hash(a, b, k + 2), hash(a, b, k + 3), hash(a, b, k + 4)); } };
  cells(12, 100, (x, y, r, a, b) => { const t = tall(x, y, r); if (t < 0) return; const v = TWetlandPlace.h * (.80 + .40 * b) - .3 * E.wear; let id;
    if (t === 0) id = a < .14 ? IDWetlandPlace.cattailDead : a < .44 ? IDWetlandPlace.cattailHead : IDWetlandPlace.cattail; else id = [0, IDWetlandPlace.softstem, IDWetlandPlace.riverBulrush, IDWetlandPlace.rice, IDWetlandPlace.reed][t]; put(id, x, y, b * 6.283, v, a); });
  const L = NEAR_MAX - 60;
  cells(10, 200, (x, y, r, a, b) => { if (n > L) return; const D = E.D, up = E.h - E.wl; if (D > 1.8 || D < -3.6 || E.wear > .7 || E.sand > .6) return; const patch = k => ssWetlandPlace(.50, .68, n2(x / 13, y / 13, k)), yaw = b * 6.283, z = .75 + .5 * a, nb = E.wd < 40 ? 1 : 0; let q = r; const tr = (p, k, id, s = z) => { if (q < 0 || p * 1 <= 0 || q > 3) return; p *= patch(k); if (q >= 0) { q -= p * (1 - E.wear); if (q < 0) put(id, x, y, yaw, s, a); } };
    const sun = 1 - ssWetlandPlace(.3, .8, E.can);
    if (D > -.5) { const w = ssWetlandPlace(-.35, 0, D); tr(.75 * w * (1 - ssWetlandPlace(.7, 1.4, D)) * sun, 71, IDWetlandPlace.arrowhead); tr(.7 * w * ssWetlandPlace(-.1, .3, D) * (1 - ssWetlandPlace(1.1, 1.7, D)) * sun, 72, IDWetlandPlace.pickerel); }
    if (D < .25) { const mud = ssWetlandPlace(-1.5, -.5, D), sedge = ssWetlandPlace(.60, .72, E.wet), damp = Math.max(sedge * .5, nb * ssWetlandPlace(-2.6, -1, D)); 
      tr(.55 * mud, 73, IDWetlandPlace.smartweed); tr(.42 * damp * ssWetlandPlace(-2.4, -.9, D) * (.5 + .9 * E.can), 74, IDWetlandPlace.jewelweed); tr(.35 * damp * sun, 75, IDWetlandPlace.iris); tr(.45 * damp * mud, 76, IDWetlandPlace.marigold); tr(.30 * damp * (.6 + .8 * E.can), 77, IDWetlandPlace.fern);
      tr((.12 * damp + .03 * ssWetlandPlace(.55, .62, E.wet)) * sun, 78, IDWetlandPlace.milkweed); tr((.14 * damp + .02 * ssWetlandPlace(.55, .62, E.wet)), 79, IDWetlandPlace.joepye); tr(.09 * damp, 80, IDWetlandPlace.cardinal); } });
  cells(5, 300, (x, y, r, a, b) => { const t = lilies(x, y); if (t >= 0) put(t ? IDWetlandPlace.lilyYellow : IDWetlandPlace.lilyWhite, x, y, b * 6.283, .8 + .4 * a, a); });
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const u = .25 + i * .5, v = .25 + j * .5, x = x0 + u * 16, y = y0 + v * 16; at(x, y); if (E.wd < 6 && E.wd > -34) put(IDWetlandPlace.duckweed, x, y, 0, 1, .5); }
  // slumping sod: cells near the edge slide onto the shoreline and turn to face the water
  if (Math.abs(c.d) < 18) cells(4, 400, (x, y, r, a, b) => { if (Math.abs(E.wd) > 2.4 || r > .9) return; const cut = n2(x / 44, y / 44, 81); if (cut < .53 || E.sand > .5) return; const e = 1.5, wd = E.wd, wdAt = (x, y) => (at(x, y), E.wd), gx = wdAt(x + e, y) - wdAt(x - e, y), gy = wdAt(x, y + e) - wdAt(x, y - e), l = Math.hypot(gx, gy) || 1, m = .35 - wd, X = x + gx / l * m, Y = y + gy / l * m; at(X, Y); put(IDWetlandPlace.sod, X, Y, Math.atan2(gx, -gy), .7 + .5 * a, a); });
  return n; }
/** coarse clumps for the distance; kind 0..5 tall, 6 floating pads */
function farTile(field, land, size, N, ti, tj, out, max) { let n = 0; const x0 = ti * size, y0 = tj * size; if (!load(field, land, 1, x0, y0, size, size > 200 ? 2 : 1)) return 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = ti * N + i, b = tj * N + j, k = size, x = x0 + (i + .02 + .96 * hash(a, b, k)) / N * size, y = y0 + (j + .02 + .96 * hash(a, b, k + 1)) / N * size; if (!live[((y - Y0) / CELL | 0) * GM + ((x - X0) / CELL | 0)]) continue; at(x, y); if (E.D < -1.5 || E.D > 7 || E.wd < -70 || E.wd > 25 && E.wet < .74 + .05 * (hash(a, b, k + 5) - .5)) continue; TWetlandPlace.h = 1; const r = hash(a, b, k + 2), z = hash(a, b, k + 3); let t = tall(x, y, r / 1.15), id = -1;
    if (t >= 0) id = t === 0 && z < .13 ? 5 : t; else { t = lilies(x, y); if (t >= 0) id = 6; } if (id < 0 || n >= max) continue;
    rec(out, n++ * ST, id, x, y, z * 6.283, [1, .88, .68, .95, 1.3, .8, 1][id] * (id === 6 ? 1 : TWetlandPlace.h) * (.72 + .5 * r), z * .999, hash(a, b, k + 4)); }
  return n; }

/* ============ Marsh ========================================================================================================= */
// Wetland plants: cattail, bulrushes, wild rice, reed, floating leaves, marsh and bank herbs, slumping banks. See place.js for where, plants.js for shapes.
// Distances in feet. `tris` are hard ceilings per group: where a stand is too dense for them it is thinned from the far end inwards and the rest gets wider.
// detail: full shapes; mid: lighter shapes; past that about a dozen blades a plant; farIn: clumps take over
const LEVELSWetland = [
  { detail: 6, detailSmall: 5, mid: 15, midSmall: 11, fade: [55, 92], fadeSmall: [26, 48], fadeFloat: [60, 110], thinMid: 21, thinSmall: 13, farIn: [44, 84], farOut: [420, 600], vastIn: [380, 580], vastOut: [1300, 1950], vastN: 20, thin: 200, thinVast: 900, reflect: 40, farRefl: 0, lite: 1, tris: { plants: 30000, refl: 4500, far: 15500, farR: 0, pads: 2000, vast: 7000 } },
  { detail: 12, detailSmall: 8, mid: 38, midSmall: 24, fade: [85, 135], fadeSmall: [34, 66], fadeFloat: [85, 145], thinMid: 26, thinSmall: 15, farIn: [70, 125], farOut: [540, 760], vastIn: [490, 740], vastOut: [2000, 2900], vastN: 26, thin: 280, thinVast: 1200, reflect: 52, farRefl: 260, lite: 1, tris: { plants: 84000, refl: 10000, far: 39000, farR: 4000, pads: 4000, vast: 17500 } },
  { detail: 18, detailSmall: 13, mid: 75, midSmall: 45, fade: [115, 172], fadeSmall: [40, 85], fadeFloat: [105, 170], thinMid: 31, thinSmall: 16, farIn: [95, 165], farOut: [600, 820], vastIn: [540, 800], vastOut: [2500, 3400], vastN: 34, thin: 330, thinVast: 1500, reflect: 62, farRefl: 380, lite: 0, tris: { plants: 160000, refl: 18000, far: 70000, farR: 9000, pads: 8000, vast: 30000 } }];
let QWetland = { ...LEVELSWetland[2], near: 1, reflections: true, fillMs: 1.6, jumpMs: 25 }; // near .6..1.5 stretches the full-detail distance; fillMs = tile building per frame, jumpMs = once on arrival, when the field is filled too
const CH = 8; // quads per chunk: every plant, near or mid, is drawn as chunks of 8 quads read from one texture, so all species share a draw
const VERT = /* glsl */`
#ifdef CHUNK
uniform highp usampler2D uPlants;
vec4 un4(uint q){ return vec4(q&255u,(q>>8)&255u,(q>>16)&255u,q>>24)/255.; }
vec4 sn4(uint q){ ivec4 i=ivec4(int(q<<24)>>24,int(q<<16)>>24,int(q<<8)>>24,int(q)>>24); return max(vec4(i)/127.,-1.); }
#else
attribute vec3 aS; attribute vec4 aC, aF; attribute vec3 aT;
#endif
attribute vec4 iA, iB, iC; // x, y, water level, yaw | scale, species + seed, sun * .99 + rank (whole 0..63), canopy + chunk | ground, tone, warmth, time it was planted
uniform vec4 uRange; uniform float uPx, uThin, uWide, uNow; uniform vec4 uSp[${SPECIESWetlandPlants.length}], uRg[${SPECIESWetlandPlants.length}]; uniform vec4 uPal[7];
#ifdef LITE
varying vec4 vFog; // haze worked out per vertex: rgb to add, share of colour left
// windAt() of env.js with the two octaves that carry the gust fronts, so reeds and grass still lean together
vec2 windL(vec2 p){ float sp=length(uWind); vec2 d=uWind/max(sp,.01), n=vec2(-d.y,d.x), q=vec2(dot(p-uWindRun*1.6,uGustDir),dot(p-uWindRun*1.6,vec2(-uGustDir.y,uGustDir.x)))*vec2(.022,.009); float g=vn(q)*.57+vn(mat2(1.6,1.2,-1.2,1.6)*q)*.27+.08; return d*(.42+1.5*g*g)*clamp(sp/34.,0.,1.); }
#else
#define windL windAt
#endif
#ifdef FAR
#define WMAX mix(1.7,3.6,smoothstep(60.,240.,d))
#define SPREAD min(2.1,inversesqrt(th))
#else
#define WMAX 1.75
#define SPREAD 1.
#endif
varying vec3 vW, vN, vC; varying vec4 vL; varying vec4 vT; varying vec2 vP; // vL: ao, sun, trans, height above water
void main(){ float spf=floor(iB.y), seed=fract(iB.y), rank=floor(iB.z)/64., sun=fract(iB.z)/.99, can=fract(iB.w); vec2 P=iA.xy;
#ifdef CHUNK
  int vi=(int(iB.w)*${CH * 4}+gl_VertexID)*3; ivec2 tc=ivec2(vi%1536,vi/1536); uvec4 q0=texelFetch(uPlants,tc,0), q1=texelFetch(uPlants,tc+ivec2(1,0),0), q2=texelFetch(uPlants,tc+ivec2(2,0),0);
  vec3 pos=uintBitsToFloat(q0.xyz), aS=uintBitsToFloat(q1.xyz), nor=sn4(q0.w).xyz; vec4 aF=un4(q1.w), aC=vec4(uintBitsToFloat(q2.xy),0.,0.); vec4 e=un4(q2.w); aC.z=uintBitsToFloat(q2.z); aC.w=e.w; vec3 aT=e.xyz;
#else
  vec3 pos=position, nor=normal;
#endif
#ifdef FAR
  vec4 sp=vec4(6.,.13,.08,spf>5.5?1.:0.); vec3 tint=uPal[int(spf)].rgb; float fh=uPal[int(spf)].a;
#else
  vec4 sp=uSp[int(spf)]; vec3 tint=vec3(1.); float fh=1.;
#endif
  float d=distance(uCam,vec3(P.x,iA.z,-P.y)); 
#ifdef CHUNK
  vec4 rg=uRg[int(spf)];
#ifdef REFL
  rg.xy=uRange.zw;
#endif
  float keep=1.-smoothstep(rg.x,rg.y,d), th=min(1.,rg.z*uThin/d);
#else
  float keep=smoothstep(uRange.x,uRange.y,d)*(1.-smoothstep(uRange.z,uRange.w,d)), th=min(1.,uThin/d);
#endif
  keep*=th; float grow=smoothstep(0.,.16,keep*1.16-rank)*smoothstep(-.05,.9,uNow-iC.w);
#ifndef FAR
  if(sp.w<.5) grow*=smoothstep(1.1,2.9,distance(uCam.xz,vec2(P.x,-P.y))+max(0.,uCam.y-max(iC.x,iA.z-.7)-sp.x*iB.x)); // nothing grows into the eye
#endif
   if(grow<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float g=iC.x, base=sp.w>.5?iA.z:max(g-.06,iA.z-.7), k=iB.x*fh*(.35+.65*grow), h=aF.x, cy=cos(iA.w), sy=sin(iA.w); mat2 R=mat2(cy,sy,-sy,cy); float wide=uWide;
  vec3 p=vec3(R*(pos.xy*k*wide*SPREAD),pos.z*k), s=vec3(R*aS.xy,aS.z)*wide*min(1.,grow*2.)*min(WMAX,1./th), n=vec3(R*nor.xy,nor.z);
#ifdef CHUNK
  // round stalks are flat strips in the lighter shapes: turn those to the eye, or they vanish edge-on and leave seed heads hanging in the air
  if(aC.w<.19&&sp.w<.5&&dot(aS,aS)>0.&&dot(aS,nor)<.9*length(aS)){ vec2 tv=normalize(uCam.xz*vec2(1.,-1.)-P+vec2(.001,0.)); float si=aT.x*2.-1.; s=vec3(-tv.y,tv.x,0.)*si*length(s); n=normalize(vec3(tv+vec2(-tv.y,tv.x)*si*.8,.15)); }
#endif
  if(uFlat>.5) p.z=pos.z*k;
  // stand: a small lasting lean, a bend that runs with the gusts, and quick rustle at the blade tips
  vec2 w=windL(P), lean=(vec2(fract(seed*17.3),fract(seed*41.7))-.5)*.16*step(sp.w,.5)*step(.001,sp.y); float hh=h*h; float sway=1.+.35*sin(uTime*(1.6+seed)+seed*40.+h*1.5);
  vec2 off=lean*p.z+w*sp.y*sp.x*k*hh*sway; if(fh<.03) { gl_Position=vec4(2.,2.,2.,1.); return; } float a=aF.w*43.+seed*61., ru=sp.z*aF.y*(.12+length(w)); vec2 rd=vec2(cos(a),sin(a)); off+=rd*ru*sin(uTime*(6.+5.*aF.w)+a)*k; p.xy+=off; p.z-=dot(off,off)/(2.*max(p.z,.6)); p.z+=ru*.25*sin(uTime*(7.+4.*aF.w)+a*1.7);
  if(uDuckQ>.5) p.z=.02; else if(sp.w>.5) p.z+=.012*sin(uTime*1.1+P.x*.23+pos.x*.7)*(1.+2.*length(w))+.008*sin(uTime*1.7+P.y*.31+pos.y);
  float sl=length(s), minw=.36*uPx*d; if(sl>1e-5) s*=clamp(minw/sl,1.,7.);
  p+=s; vec3 W=vec3(P.x+p.x,base+p.z,-(P.y+p.y)); 
  vC=aC.rgb*tint*iC.y*mix(vec3(1.),mix(vec3(.84,.98,.96),vec3(1.24,1.04,.70),iC.z),sp.y>0.?.8:.25)*(.86+.28*fract(aF.w*7.3+seed*5.1));
  float inStand=smoothstep(.0,.72,h), low=sp.x<4.?.55:.24; if(sp.w>.5){ inStand=1.; }
  vL=vec4(aF.z*mix(low,1.,inStand),sun*dapple(P,W.y,can)*mix(low*.9,1.,smoothstep(.05,.62,h+(aF.w-.5)*.25+sp.w)),aC.w,iA.z-.02<g?9.:W.y-iA.z);
  vN=normalize(vec3(n.x,n.z,-n.y)); vT=vec4(aT,aF.w); vP=vec2(W.x,-W.z);
#ifdef REFL
  float up=max(W.y-iA.z,0.); vL.w=up; vec3 M=vec3(W.x,iA.z-up,W.z); float t=(uCam.y-iA.z)/max(uCam.y-M.y,.001); vec3 S=mix(uCam,M,t); S.xz+=(vec2(vn(S.xz*1.1+uTime*.5),vn(S.zx*1.1-uTime*.4))-.5)*min(up,3.)*.10; W=S;
#endif
  vW=W;
#ifdef LITE
  vec3 f0=airFog(vec3(0.),W); vFog=vec4(f0,airFog(vec3(1.),W).g-f0.g);
#endif
  vec4 vp=viewMatrix*vec4(W,1.);
#ifdef REFL
  vp.xyz*=.997;
#else
  if(sp.w>.5) vp.xyz*=.994-.001*step(.05,pos.z);
#endif
  gl_Position=projectionMatrix*vp; }`;
const FRAG = /* glsl */`
varying vec3 vW, vN, vC; varying vec4 vL; varying vec4 vT; varying vec2 vP;
#ifdef LITE
varying vec4 vFog;
#endif
// env's leafLight with a broad, weak sheen (reeds and sedges are matt, their gloss is spread by ribs) and a less electric glow through the leaf
vec3 reedLight(vec3 alb, vec3 tr, vec3 n, vec3 v, float ao, float sh, float gloss){ float nl=dot(n,uSunDir), dif=max(0.,(nl+.35)/1.35), back=max(0.,(-nl+.45)/1.45), f=max(dot(-v,uSunDir),0.); f*=f; float thru=back*(.42+.95*f*f);
  if(uWet+uFrost+uSnow>0.){ alb=weatherHard(weather(alb,-1.),n,vW,.8); tr*=1.-.8*max(uSnow,uFrost*.6); gloss*=1.+3.*uWet*(1.-uSnow); }
  float sp=max(dot(n,normalize(v+uSunDir)),0.); sp*=sp; sp*=sp; sp*=sp; return alb*(uSunCol*dif*sh*.8+mix(uBounceCol,uSkyCol,n.y*.5+.5)*ao)+tr*uSunCol*thru*sh*mix(.45,1.,ao)+uSunCol*sp*sp*gloss*sh*ao; }
void main(){ vec3 v=normalize(uCam-vW), n=normalize(vN), c=vC; float tr=vL.z, kd=vT.z*255.; float dist=length(uCam-vW), nearK=1.-smoothstep(14.,45.,dist), alpha=1.;
#ifdef DUCK
  float f=uDuckF(vP)*(1.-smoothstep(.1,.6,uSnow)); if(f<.02) discard; float cell=vn(vP*13.)*.55+vn(vP*34.)*.45, kk=1.-smoothstep(14.,45.,dist), th=.78-f*.72; float ed=mix(f*f,smoothstep(th-.05,th+.05,cell),kk); alpha=ed; if(alpha<.03) discard; c*=(.55+.75*mix(.5,cell,nearK))*(.62+.55*vn(vP*1.1)); n=vec3(0.,1.,0.);
#else
  if(uSnow>0.&&(kd>30.&&kd<60.||kd>=100.&&kd<150.)&&vT.w<uSnow*1.6) discard; // lily pads die back under the ice
#ifdef LITE
  if(kd<20.){ float m=abs(vT.x-.5), b=vn(vec2(vT.y*7.+vT.w*50.,vT.x*2.+vT.w*31.)); c*=.82+.34*b-.16*smoothstep(.14,.0,m)*nearK; if(nearK>0.) c*=1.+nearK*.55*(vn(vec2(vT.x*8.+vT.w*70.,vT.y*1.5))-.5); c=mix(c,c*vec3(1.5,1.1,.62),smoothstep(.62,.95,b*.55+vT.y*.5)*.6); }
  else if(kd<60.) c*=.9+.2*vn(vP*7.);
  else if(kd<100.) c*=.72+.56*vn(vec2(vT.x*26.,vT.y*70.)+vT.w*50.);
  else if(kd<140.) c*=.80+.30*vn(vT.xy*vec2(5.,9.)+vT.w*40.)-.10*smoothstep(.09,.0,abs(vT.x-.5));
  else if(kd>180.){ c*=.5+.9*vn(vec2(vP.x+vP.y,vW.y*2.3)*4.); c=mix(c,c*.5,smoothstep(.45,.0,vL.w)); }
#else
  if(kd<20.){ float q=vT.x*9.+vT.w*7., k=1.-smoothstep(.2,.6,fwidth(q)); c*=1.+k*.20*(vn(vec2(q,vT.y*1.5))+.5*vn(vec2(q*2.7,vT.y*4.))-.75)-.10*smoothstep(.12,.0,abs(vT.x-.5))*k+.08*(vn(vP*3.+vW.y*2.)-.5); float b=vn(vec2(vT.y*6.+vT.w*50.,vT.x*1.6+vT.w*31.)), sp=vn(vec2(vT.y*46.+vT.w*90.,vT.x*5.)); c*=.86+.26*b; c=mix(c,c*vec3(1.55,1.1,.6),smoothstep(.62,.98,b*.5+vT.y*.5)*.7); c=mix(c,vec3(.10,.07,.035),smoothstep(.80,.93,sp*.8+b*.25)*.45*nearK); } // ribs, blotches, rusty spots, browning towards the tip
  else if(kd<60.){ float a=vT.x*6.2832, vein=smoothstep(.86,1.,abs(sin(a*7.+vT.w*9.)))*vT.y; c*=1.+nearK*(vein*.28-.05)+.2*(vn(vP*7.)-.5); }
  else if(kd<100.) c*=.72+.56*vn(vec2(vT.x*26.,vT.y*70.)+vT.w*50.);
  else if(kd<140.){ float m=abs(vT.x-.5); c*=1.+nearK*(.35*smoothstep(.07,.0,m)-.12*smoothstep(.4,1.,sin((vT.y-m*.6)*60.))); float b=vn(vT.xy*vec2(4.,7.)+vT.w*40.), e=vn(vT.xy*vec2(16.,30.)+vT.w*70.); c*=.80+.36*b; c=mix(c,c*vec3(1.6,1.05,.55),smoothstep(.55,.85,m*1.1+e*.5)*.6); }
  else if(kd>180.){ float q=fbm(vec2(vP.x+vP.y,vW.y*2.3)*3.1), q2=vn(vec2(vP.x-vP.y,vW.y*3.)*9.); c*=.45+.75*q+.35*q2; c=mix(c,c*.5,smoothstep(.45,.0,vL.w)); }
#endif
#endif
  #ifdef REFL
  bool back=gl_FrontFacing;
#else
  bool back=!gl_FrontFacing;
#endif
  if(kd>150.||kd>30.&&kd<60.) back=dot(n,v)<0.; if(back) n=-n;
#ifndef DUCK
  float wl=vL.w; c*=mix(.42,1.,smoothstep(-.02,.20,wl)); if(wl<-.03) c*=.5; // stems are dark and wet at the waterline, darker below it
#endif
  vec3 t=c*vec3(1.18,1.12,.52)*tr; vec3 o=reedLight(c,t,n,v,vL.x,vL.y,kd>150.?.05:kd>30.&&kd<60.?.08:.03);
#ifdef REFL
  if(wl<.004) discard; float fr=.30+.62*pow(1.-max(v.y,0.),4.); o=o*.62+vec3(.004,.006,.004); alpha=fr*(1.-smoothstep(3.5,8.,wl)*.45);
#else
  if(kd>30.&&kd<60.){ vec3 h=normalize(v+uSunDir); o+=uSkyCol*.10*pow(1.-max(dot(n,v),0.),3.)+uSunCol*.05*pow(max(dot(n,h),0.),60.)*vL.y; } // waxy pads
#endif
  #ifdef LITE
  gl_FragColor=vec4(o*vFog.a+vFog.rgb,alpha);
#else
  gl_FragColor=vec4(airFog(o,vW),alpha);
#endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const DUCK_GLSL = `float uDuckF(vec2 p){ vec4 b=fB(p); float dep=b.y-fH(p); if(dep<.02) return 0.; float still=(1.-smoothstep(.45,.75,b.z))*(1.-smoothstep(.4,.7,fA(p).z)); float m=fbm(p*.052+3.), q=vn(p*.6); return smoothstep(.08,.3,uSeason)*still*smoothstep(.55,.74,m+.26*(q-.5)+.16*(vn(p*2.3)-.5)+.10*(1.-smoothstep(.2,1.6,dep)))*(1.-smoothstep(1.8,3.2,dep)); }`;
async function createWetland({ scene, env, field, land, camera, renderer, THREE, quality = 2 }) {
  Object.assign(QWetland, LEVELSWetland[Math.max(0, Math.min(2, quality | 0))]); const LITE = QWetland.lite ? { LITE: 1 } : {};
  const root = new THREE.Group(); root.name = 'wetland'; scene.add(root); const NS = SPECIESWetlandPlants.length;
  const isTall = SPECIESWetlandPlants.map(s => !!(s.tall || s.sod)), outs = SPECIESWetlandPlants.map((s, i) => s.float ? QWetland.fadeFloat : isTall[i] ? QWetland.fade : QWetland.fadeSmall), thins = SPECIESWetlandPlants.map(s => s.float ? 60 : s.tall ? QWetland.thinMid : s.sod ? 1e4 : QWetland.thinSmall);
  const wetSeason = () => { const s = env.uSeason.value; return s > .5 ? .5 + (s - .5) * .2 : s; }; // plants with their feet in water stay green while the open prairie ripens
  const pal = s => farPalette(s).map((c, i) => new THREE.Vector4(...c, farHeight(s)[i]));
  const shared = { ...env, ...field.uniforms, uPx: { value: .002 }, uNow: { value: 0 }, uSp: { value: SPECIESWetlandPlants.map(s => new THREE.Vector4(s.H, s.flex, s.rust, s.float ? 1 : 0)) }, uRg: { value: SPECIESWetlandPlants.map((s, i) => new THREE.Vector4(...outs[i], thins[i], 0)) }, uPal: { value: pal(wetSeason()) }, uPlants: { value: null }, uFlat: { value: 0 }, uDuckQ: { value: 0 } };
  const mat = (range, defs, o = {}) => new THREE.ShaderMaterial({ uniforms: { ...shared, uRange: { value: new THREE.Vector4(...range) }, uThin: { value: 1 }, uWide: { value: o.wide || 1 }, uDuckQ: { value: defs.DUCK ? 1 : 0 }, uFlat: { value: o.flat ? 1 : 0 } }, defines: { ...LITE, ...defs }, side: THREE.DoubleSide, vertexShader: ENV_GLSL + FIELD_GLSL + 'uniform float uFlat, uDuckQ;\n' + VERT, fragmentShader: ENV_GLSL + (defs.DUCK ? FIELD_GLSL + DUCK_GLSL : '') + FRAG, ...(o.m || {}) });
  // One drawer = one draw. thin = how far the group stays at full density; press falls below 1 when the triangle ceiling is reached
  const drawers = [], BINS = 96;
  const mk = (name, geo, material, tris, order = 0, thin = 1) => { const per = geo.index.count / 3, cap = Math.max(1, Math.ceil(tris / per)), data = new Float32Array(cap * ST), ib = new THREE.InstancedInterleavedBuffer(data, ST); ib.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iA', new THREE.InterleavedBufferAttribute(ib, 4, 0)); geo.setAttribute('iB', new THREE.InterleavedBufferAttribute(ib, 4, 4)); geo.setAttribute('iC', new THREE.InterleavedBufferAttribute(ib, 4, 8)); geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, material); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; root.add(mesh); const D = { name, data, ib, cap, per, n: 0, mesh, thin, press: 1, want: 1, hist: new Float32Array(BINS) }; drawers.push(D); return D; };
  const inst = g => { const o = new THREE.InstancedBufferGeometry(); o.index = g.index; for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); return o; };
  const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(), ix = []; for (let i = 0; i < CH; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CH * 12), 3)); g.setIndex(ix); return g; };
  const plants = mk('plants', quadGeo(), mat([0, 0, 0, 0], { CHUNK: 1 }), QWetland.tris.plants + QWetland.tris.refl), clump = FAR.clump(), farRange = [...QWetland.farIn, ...QWetland.farOut];
  const far = mk('far', inst(clump), mat(farRange, { FAR: 1 }), QWetland.tris.far, 0, QWetland.thin), vast = mk('vast', FAR.clump(true), mat([...QWetland.vastIn, ...QWetland.vastOut], { FAR: 1 }, { wide: 2.1 }), QWetland.tris.vast, 0, QWetland.thinVast), pads = mk('far pads', FAR.pads(), mat(farRange, { FAR: 1 }, { flat: 1 }), QWetland.tris.pads, 0, QWetland.thin);
  const DUCK = SPECIESWetlandPlants.findIndex(s => s.duck), duck = mk('duckweed', inst(SPECIESWetlandPlants[DUCK].make(wetSeason(), 0)), mat([-2, -1, ...QWetland.fadeFloat], { DUCK: 1 }, { m: { alphaToCoverage: true } }), 4400, 0, 1e4);
  const refl = mk('reflection', quadGeo(), mat([-2, -1, QWetland.reflect * .55, QWetland.reflect], { CHUNK: 1, REFL: 1 }, { m: { transparent: true } }), QWetland.tris.refl, 5), farR = QWetland.farRefl ? mk('far reflection', inst(clump), mat([...QWetland.farIn, QWetland.farRefl * .6, QWetland.farRefl], { FAR: 1, REFL: 1 }, { m: { transparent: true } }), QWetland.tris.farR, 5, QWetland.thin) : null;
  // every shape at three weights in one texture, cut into chunks. Built a species at a time when the season moves
  let chunks = null, plantTex = null, build = null, built = wetSeason(); const begin = s => ({ s, id: 0, quads: [], ch: [[], [], []] });
  function buildStep() { const B = build; for (let l = 0; l < 3; l++) { const g = SPECIESWetlandPlants[B.id].make(B.s, l), ix = g.index.array, quads = B.quads, start = quads.length / CH; for (let i = 0; i < ix.length;) { const a = ix[i], b = ix[i + 1], c = ix[i + 2]; if (i + 5 < ix.length && ix[i + 3] === b && ix[i + 5] === c) { quads.push([g, a, b, c, ix[i + 4]]); i += 6; } else if (i + 5 < ix.length && ix[i + 3] === a && ix[i + 4] === c) { quads.push([g, b, a, c, ix[i + 5]]); i += 6; } else { quads.push([g, a, b, c, c]); i += 3; } } while (quads.length % CH) quads.push(null); B.ch[l][B.id] = [start, quads.length / CH - start]; }
    if (++B.id < NS) return; const quads = B.quads, rows = Math.ceil(quads.length * 12 / 1536), f = new Float32Array(1536 * rows * 4), u = new Uint32Array(f.buffer), b8 = new Uint8Array(f.buffer), i8 = new Int8Array(f.buffer); quads.forEach((q, qi) => { if (!q) return; const A = q[0].attributes; for (let k = 0; k < 4; k++) { const v = q[k + 1], o = (qi * 4 + k) * 12; for (let j = 0; j < 3; j++) { f[o + j] = A.position.array[v * 3 + j]; f[o + 4 + j] = A.aS.array[v * 3 + j]; f[o + 8 + j] = A.aC.array[v * 4 + j]; i8[(o + 3) * 4 + j] = A.normal.array[v * 3 + j]; b8[(o + 11) * 4 + j] = A.aT.array[v * 3 + j]; } for (let j = 0; j < 4; j++) b8[(o + 7) * 4 + j] = A.aF.array[v * 4 + j]; b8[(o + 11) * 4 + 3] = Math.min(1, A.aC.array[v * 4 + 3]) * 255; } });
    plantTex?.dispose(); plantTex = new THREE.DataTexture(u, 1536, rows, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); plantTex.internalFormat = 'RGBA32UI'; plantTex.needsUpdate = true; shared.uPlants.value = plantTex; chunks = B.ch; pal(B.s).forEach((c, i) => shared.uPal.value[i].copy(c)); build = null; dirty = true; }
  let first = true, dirty = true, clock = 10, last = performance.now(); build = begin(built); while (build) buildStep();
  // ---- tiles: filled once from the pure functions in place.js, buffers reused through a pool ----
  const layer = (size, radius, max, fill) => ({ size, radius, max, fill, map: new Map(), pool: [], cx: 1e9, cy: 1e9, todo: [], fresh: 0, wait: 0, ms: 0, made: 0, p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), scratch: new Float32Array(max * ST) });
  const VN = QWetland.vastN, LN = layer(NEAR, Math.max(QWetland.fade[1], QWetland.fadeFloat[1]) + 12, NEAR_MAX, (i, j, o) => nearTile(field, land, i, j, o)), LF = layer(64, QWetland.farOut[1] + 64, 324, (i, j, o) => farTile(field, land, 64, 18, i, j, o, 324)), LV = layer(256, QWetland.vastOut[1] + 256, VN * VN, (i, j, o) => farTile(field, land, 256, VN, i, j, o, VN * VN)), layers = [LN, LF, LV];
  const key = (i, j) => (i + 32768) * 65536 + j + 32768;
  const look = new THREE.Vector3(); let fx = 0, fy = 1; // tiles in view come first
  function aimTiles(L, x, y) { const s = L.size, cx = Math.floor(x / s), cy = Math.floor(y / s); if (cx === L.cx && cy === L.cy) return; L.cx = cx; L.cy = cy; const r = Math.ceil(L.radius / s) + 1; for (const [k, t] of L.map) if (Math.hypot((t.i + .5) * s - x, (t.j + .5) * s - y) > L.radius + s * 2) { L.map.delete(k); if (t.data) L.pool.push(t.data); } if (L.pool.length > 60) L.pool.length = 60;
    L.todo.length = 0; for (let j = cy - r; j <= cy + r; j++) for (let i = cx - r; i <= cx + r; i++) if (Math.hypot((i + .5) * s - x, (j + .5) * s - y) < L.radius + s && !L.map.has(key(i, j))) { const u = i - cx, v = j - cy, l = Math.hypot(u, v); L.todo.push([i, j, l < 1.5 ? l : l * (1.6 - (u * fx + v * fy) / l)]); }; L.todo.sort((a, b) => b[2] - a[2]); }
  const order = new Float64Array(1600);
  function buildTiles(L, end, born) { while (L.todo.length) { if (performance.now() >= end) return false; const t0 = performance.now(), [i, j] = L.todo.pop(), n = L.fill(i, j, L.scratch); L.ms += performance.now() - t0; L.made++; let data = null; if (n) { const at = L.pool.findIndex(p => p.length >= n * ST); data = at >= 0 ? L.pool.splice(at, 1)[0] : new Float32Array(Math.min(L.max, Math.ceil(n / 32) * 32) * ST); for (let k = 0; k < n; k++) order[k] = Math.floor(L.scratch[k * ST + 6] * 1048576) * 4096 + k; order.subarray(0, n).sort(); for (let k = 0; k < n; k++) { const o = order[k] % 4096 * ST, q = k * ST; for (let i = 0; i < ST; i++) data[q + i] = L.scratch[o + i]; } L.fresh++; } /* lowest rank first: those last into the distance */ L.map.set(key(i, j), { i, j, n, data, born, d: 0, sun: null, ver: -1 }); } return true; }
  // field.js's height lookup on the CPU with the same fades between its windows, once per plant instead of once per vertex
  const hAt = (l, x, y) => { const L = field.lv[l], c = L.cell, gx = x / c - .5, gy = y / c - .5, i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, A = L.a.image.data, a = (j & 255) * N, b = (j + 1 & 255) * N, p = i & 255, q = i + 1 & 255; return (A[(a + p) * 4] * (1 - u) + A[(a + q) * 4] * u) * (1 - v) + (A[(b + p) * 4] * (1 - u) + A[(b + q) * 4] * u) * v; };
  const inL = (l, x, y) => { const L = field.lv[l], c = L.cell; return 1 - ss(.78, .93, Math.max(Math.abs(x - L.cx * c), Math.abs(y - L.cy * c)) / (N / 2 * c)); };
  const cpuH = (x, y) => { const k = inL(0, x, y); if (k >= 1) return hAt(0, x, y); const m = inL(1, x, y); let o = m > 0 ? hAt(1, x, y) : 0; if (m < 1) { const z = hAt(2, x, y); o = z + (o - z) * m; } return k > 0 ? o + (hAt(0, x, y) - o) * k : o; };
  const sunAt = (x, y) => { const S = env.uSunDir.value, z = cpuH(x, y) + 3; let s = 1, t = 30; for (let i = 0; i < 7; i++) { const g = z + S.y * t + 1.5 - cpuH(x + S.x * t, y - S.z * t), a = -t * .03 - 1, b = t * .03; let q = Math.min(1, Math.max(0, (g - a) / (b - a))); s = Math.min(s, q * q * (3 - 2 * q)); t *= 1.9; } return s; };
  const lastSun = new THREE.Vector3(9, 9, 9); let sunVer = 0, turn = 0, settle = 0;
  const sunTile = (L, t) => { if (t.ver === sunVer) return; t.ver = sunVer; const s = L.size, a = t.sun || (t.sun = new Float32Array(4)); for (let k = 0; k < 4; k++) a[k] = sunAt((t.i + (k & 1)) * s, (t.j + (k >> 1)) * s); };
  // ---- pack what the camera can see into the instance buffers, near to far; runs only after it has moved or turned a little ----
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); }, seen = [];
  const emit = (D, a, o, sun, tail, g, born) => { if (D.n >= D.cap) return; const q = D.n++ * ST, b = D.data; for (let i = 0; i < 6; i++) b[q + i] = a[o + i]; b[q + 6] = Math.floor(a[o + 6] * 63.99) + sun; b[q + 7] = tail; b[q + 8] = g; b[q + 9] = a[o + 9]; b[q + 10] = a[o + 10]; b[q + 11] = born; };
  // a plant is drawn while fade * min(1, thin * press / d) * 1.16 > rank. hist counts what each value of press adds, which gives the press that just fits the ceiling
  let spare = 0; // triangles the reflections left over go to the plants
  function solve(D, room = D.cap * .97) { let s = 0, i = 0; for (; i < BINS; i++) { s += D.hist[i]; if (s > room) break; } D.want = i >= BINS ? 1 : Math.max(.02, i / BINS); D.hist.fill(0); return Math.min(s, room); }
  // candidates of one layer: tile, offset, press needed (plants, reflection), shape weight
  let C = 0, cT = [], cO = new Int32Array(4096), cP = new Float32Array(4096), cR = new Float32Array(4096), cL = new Uint8Array(4096); const wider = () => { const g = (A, T) => { const B = new T(A.length * 2); B.set(A); return B; }; cO = g(cO, Int32Array); cP = g(cP, Float32Array); cR = g(cR, Float32Array); cL = g(cL, Uint8Array); };
  const f0 = Float32Array.from(outs, o => o[0]), f1 = Float32Array.from(outs, o => o[1]), thA = Float32Array.from(thins), lodN = SPECIESWetlandPlants.map((s, i) => (isTall[i] ? QWetland.detail : QWetland.detailSmall) * QWetland.near * (s.near || 1)), lodM = SPECIESWetlandPlants.map((s, i) => (isTall[i] ? QWetland.mid : QWetland.midSmall) * (s.near || 1)), rise = SPECIESWetlandPlants.map(s => !!s.tall);
  function gather(L, c) { const s = L.size, cz = c.y; seen.length = 0; for (const t of L.map.values()) { if (!t.n) continue; const tx = (t.i + .5) * s, ty = (t.j + .5) * s, td = Math.hypot(tx - c.x, ty + c.z); if (td > L.radius + s) continue; sph.center.set(tx, t.data[2] + 2, -ty); sph.radius = s * .75 + 9 + td * .13; if (td > s && !fr.intersectsSphere(sph)) continue; t.d = td; sunTile(L, t); seen.push(t); } seen.sort((a, b) => a.d - b.d); C = 0; cT.length = 0;
    const A = L === LV ? vast : far, top = L === LN ? 9e3 : A.thin * Math.max(A.press, Math.min(1, A.want * 1.6 + .1)), r = L === LV ? rV : rF, near = L === LN, SL = near ? 3 : 8;
    for (const t of seen) { const a = t.data, n = t.n, lim = near ? 1.16 * Math.min(1, 62 / Math.max(1, t.d - 16)) : 1.16 * Math.min(1, top / Math.max(1, t.d - s * .75 - 8)); // sorted by rank: past lim nothing in this tile can show
      for (let k = 0, o = 0; k < n; k++, o += ST) { const rk = a[o + 6]; if (rk > lim) break; const dx = a[o] - c.x, dy = a[o + 1] + c.z, dz = a[o + 2] - cz, d = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz) - SL), id = a[o + 5] | 0; let p, pr = 9, l = 0;
        if (near) { const f = 1 - ss(f0[id], f1[id], d); if (f * 1.16 <= rk) continue; if (id === DUCK) p = 0; else { p = rk / (1.16 * f) * d / thA[id]; if (p >= 1) continue; const j = .8 + .4 * rk; l = d < lodN[id] * j ? 0 : d < lodM[id] * j ? 1 : 2; const ch = chunks[l][id][1]; plants.hist[p * BINS | 0] += ch;
            if (QWetland.reflections && rise[id] && rk < .7 && a[o + 8] < a[o + 2] + .1 && d < QWetland.reflect) { pr = rk / (1.16 * (1 - ss(QWetland.reflect * .55, QWetland.reflect, d))) * d / thA[id]; if (pr < 1) refl.hist[pr * BINS | 0] += chunks[2][id][1]; } } }
        else { if (id === 6 && L === LV) continue; const D = id === 6 ? pads : A, f = ss(r[0], r[1], d + 16) * (1 - ss(r[2], r[3], d)) * 1.16; if (f <= rk) continue; p = rk / f * d / D.thin; if (p >= 1) continue; D.hist[p * BINS | 0]++; if (farR && D === far && d < QWetland.farRefl && a[o + 8] < a[o + 2] + .1) { pr = rk / (1.16 * ss(r[0], r[1], d + 16) * (1 - ss(QWetland.farRefl * .6, QWetland.farRefl, d))) * d / D.thin; if (pr < 1) farR.hist[pr * BINS | 0]++; } }
        if (C >= cO.length) wider(); cT[C] = t; cO[C] = o; cP[C] = p; cR[C] = pr; cL[C++] = l; } } }
  function fill(L, c, snap) { const near = L === LN, s = L.size, groups = near ? [refl, plants, duck] : L === LF ? [far, pads, farR] : [vast]; for (const D of groups) if (D) { if (D === refl) spare = D.cap * .97 - solve(D); else if (D === plants) solve(D, (QWetland.tris.plants / D.per) * .97 + spare); else solve(D); if (snap) D.press = D.want; D.n = 0; }
    const P = near ? Math.max(plants.press, plants.want) : 0, PR = near ? Math.max(refl.press, refl.want) : farR ? Math.max(farR.press, farR.want) : 0;
    for (let i = 0; i < C; i++) { const t = cT[i], a = t.data, o = cO[i], p = cP[i], id = a[o + 5] | 0, can = a[o + 7], D = near ? id === DUCK ? duck : plants : L === LV ? vast : id === 6 ? pads : far; if (!near && p >= Math.max(D.press, D.want) || near && p >= P && cR[i] >= PR) continue; const sun = sunIn(a, o, t, s);
      if (near) { const g = a[o + 8]; if (D === duck) { emit(duck, a, o, sun, can, g, t.born); continue; } if (p < P) { const ch = chunks[cL[i]][id]; for (let q = 0; q < ch[1]; q++) emit(plants, a, o, sun, can + ch[0] + q, g, t.born); } if (cR[i] < PR) { const ch = chunks[2][id]; for (let q = 0; q < ch[1]; q++) emit(refl, a, o, sun, can + ch[0] + q, g, t.born); } }
      else { const d = Math.hypot(a[o] - c.x, a[o + 1] + c.z), g = L === LF ? d < 250 ? cpuH(a[o], a[o + 1]) : a[o + 8] : d > 1500 ? cpuH(a[o], a[o + 1]) : a[o + 8]; emit(D, a, o, sun, can, g, t.born); if (cR[i] < PR) emit(farR, a, o, sun, can, g, t.born); } }
    for (const D of groups) if (D) { D.mesh.visible = D.n > 0; D.mesh.geometry.instanceCount = D.n; if (D.n) { D.ib.clearUpdateRanges?.(); D.ib.addUpdateRange?.(0, D.n * ST); D.ib.needsUpdate = true; } } }
  function pack(L, c, snap) { camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); gather(L, c); fill(L, c, snap); L.p.copy(c); L.q.copy(camera.quaternion); L.fresh = 0; L.wait = 0; }
  const sunIn = (a, o, t, s) => { const S = t.sun, u = a[o] / s - t.i, v = a[o + 1] / s - t.j; return .99 * ((S[0] * (1 - u) + S[1] * u) * (1 - v) + (S[2] * (1 - u) + S[3] * u) * v); };
  const rF = farRange, rV = [...QWetland.vastIn, ...QWetland.vastOut], size = new THREE.Vector2(); const lp = new THREE.Vector3(1e9, 0, 0);
  return { Q: QWetland, stats: () => Object.fromEntries(drawers.filter(D => D.n).map(D => [D.name, [D.n, D.n * D.per, +D.press.toFixed(2)]])), busy: () => settle > 0 || layers.some(L => L.todo.length || L.fresh), times: {}, cost: () => layers.map(L => { const r = [L.made, +L.ms.toFixed(1)]; L.made = L.ms = 0; return r; }),
    refresh() { for (const L of layers) { L.map.clear(); L.cx = 1e9; } first = true; }, // call after the land or the wear changes
    update({ x, y }) { const now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now; clock += dt; shared.uNow.value = clock; renderer.getDrawingBufferSize(size); shared.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / size.y;
      if (!build && Math.abs(wetSeason() - built) > .02) { built = wetSeason(); build = begin(built); } if (build) { do buildStep(); while (build && first); }
      const jump = first || Math.hypot(x - lp.x, y + lp.z) > 60; camera.getWorldDirection(look); { const l = Math.hypot(look.x, look.z) || 1; fx = look.x / l; fy = -look.z / l; } for (const L of layers) aimTiles(L, x, y);
      const end = first ? 1e15 : performance.now() + (jump ? QWetland.jumpMs : QWetland.fillMs), born = jump ? -9 : clock; for (const L of layers) if (!buildTiles(L, end, born)) break;
      if (lastSun.distanceTo(env.uSunDir.value) > .012) { lastSun.copy(env.uSunDir.value); sunVer++; dirty = true; }
      // one layer a frame, except on arrival: near when the eye moved 2 ft, the distance when it moved 7 or 30
      if (jump || first) settle = 3; const snap = settle > 0, idle = !layers.some(L => L.todo.length), c = camera.position; lp.copy(c); let did = false; const t = performance.now(); for (let k = 0; k < 3; k++) { const L = layers[(k + turn) % 3], turned = L.q.angleTo(camera.quaternion) > .1, far = L.p.distanceTo(c) > (L === LN ? 2 : L === LF ? 7 : 30), news = L.fresh && (!L.todo.length || ++L.wait > 20); if (dirty || jump || settle === 1 || turned || far || news) { if (did && !jump && settle !== 1 && !dirty) break; pack(L, c, snap); did = true; } } dirty = false; if (settle && idle) settle--; turn = (turn + 1) % 3; if (did) this.times.pack = performance.now() - t; first = false;
      for (const D of drawers) { const g = D.want - D.press; D.press = Math.abs(g) < .004 ? D.want : D.press + g * Math.min(1, dt * 3); D.mesh.material.uniforms.uThin.value = D.press * D.thin; } },
    dispose() { scene.remove(root); for (const D of drawers) { D.mesh.geometry.dispose(); D.mesh.material.dispose(); } plantTex?.dispose(); } };
}

const wetland = {
__proto__: null,
Q: QWetland,
create: createWetland
};

/* ============ Low plant shapes ============================================================================================== */
// Leaf, stem and flower builder. All sizes in feet, plant-local axes: x,y ground, z up. Two detail levels: q=0 close, q=1 mid.
const PART = { leaf: 0, stem: 1, flower: 2, accent: 3 };
const KIND = { pinnate: 0, parallel: 1, clover: 2, felt: 3, plain: 4, petal: 5, umbel: 6, spots: 7, comb: 8, seed: 9, moss: 10, entire: 11 };
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// A shape is the right half of the outline, rows [midrib y, edge x, edge y], length 1. `lo` rows are used at q=1.
const SLowplantsGeo = (rows, lo) => ({ rows, lo: lo || [rows[0], rows.reduce((a, b) => b[1] > a[1] ? b : a), rows[rows.length - 1]] });
const oval = (w, at, n = 5, base = 0, tip = 1) => { const r = []; for (let i = 0; i <= n; i++) { const t = i / n, u = t < at ? t / at : (1 - t) / (1 - at); r.push([t, i === 0 ? base : i === n ? 0 : w * Math.pow(Math.sin(u * Math.PI / 2), t < at ? .8 : tip), t]); } return SLowplantsGeo(r); };
const toothed = (w, at, n, d) => { const r = [[0, 0, 0]], W = t => { const u = t < at ? t / at : (1 - t) / (1 - at); return w * Math.sin(u * Math.PI / 2); }; for (let i = 0; i < n; i++) { const a = (i + .1) / n, b = (i + .85) / n; r.push([a, W(a) * (1 - d), a]); r.push([b, W(b), b + .02]); } r.push([1, 0, 1]); return SLowplantsGeo(r); };
const lobed = (w, at, n, d, back) => { const r = [[0, .03, 0]], W = t => { const u = t < at ? t / at : (1 - t) / (1 - at); return w * Math.sin(Math.min(1, u + .08) * Math.PI / 2); }; for (let i = 0; i < n; i++) { const a = (i + .35) / (n + .4), b = (i + .95) / (n + .4); r.push([a, W(a) * (1 - d), a]); r.push([b, W(b), b - back / n]); } r.push([1, 0, 1]); const lo = [r[0]]; for (let i = 1; i < r.length - 1; i += 2) if (((i - 1) / 2) % 2 === 0) lo.push(r[i], r[i + 1]); lo.push(r[r.length - 1]); return SLowplantsGeo(r, lo); };
// round out a hand-drawn outline: one extra point between each pair (Catmull-Rom)
const soft = sh => { const r = sh.rows, o = []; const f = (a, b, c, d) => (-a + 9 * b + 9 * c - d) / 16; for (let i = 0; i < r.length - 1; i++) { o.push(r[i]); const a = r[Math.max(0, i - 1)], b = r[i], c = r[i + 1], d = r[Math.min(r.length - 1, i + 2)]; if (i > 0) o.push([0, 1, 2].map(k => Math.max(k === 1 ? .001 : -1, f(a[k], b[k], c[k], d[k])))); } o.push(r[r.length - 1]); return { rows: o, lo: sh.lo }; };
const SH = {
  oval: oval(.26, .5, 3), broad: oval(.34, .42, 4), narrow: oval(.13, .4), lance: oval(.1, .3, 4), blade: SLowplantsGeo([[0, .5, 0], [.4, .5, .4], [.75, .34, .75], [1, 0, 1]], [[0, .5, 0], [.55, .46, .55], [1, 0, 1]]),
  obovate: SLowplantsGeo([[0, 0, 0], [.6, .4, .62], [.9, .3, .98], [.94, 0, .94]], [[0, 0, 0], [.6, .42, .72], [.96, 0, .96]]),
  strawb: { ...oval(.38, .58, 4, 0, .6), lo: oval(.37, .58, 2).rows }, toothOval: { ...oval(.35, .34, 6, 0, 1.25), lo: oval(.34, .36, 3).rows }, toothLance: { ...oval(.21, .32, 5, 0, 1.2), lo: oval(.2, .34, 3).rows }, pinna: oval(.17, .25, 3), leaflet: oval(.27, .5, 2), leafT: { ...oval(.3, .56, 4, 0, .8), lo: oval(.29, .56, 2).rows },
  heart: soft(SLowplantsGeo([[0, 0, 0], [.03, .2, -.16], [.08, .42, -.1], [.2, .5, .12], [.42, .43, .42], [.68, .25, .7], [1, 0, 1]], [[0, 0, 0], [.08, .42, -.12], [.3, .46, .3], [1, 0, 1]])),
  kidney: soft(SLowplantsGeo([[0, 0, 0], [.02, .22, -.3], [.06, .52, -.28], [.2, .68, .05], [.45, .6, .42], [.72, .32, .78], [.92, 0, .92]], [[0, 0, 0], [.06, .5, -.28], [.3, .66, .2], [.92, 0, .92]])),
  bigHeart: soft(SLowplantsGeo([[0, 0, 0], [.02, .16, -.14], [.06, .34, -.12], [.16, .42, .06], [.3, .43, .26], [.46, .38, .46], [.62, .29, .64], [.8, .17, .82], [1, 0, 1]], [[0, 0, 0], [.03, .22, -.14], [.1, .39, -.05], [.3, .43, .26], [.62, .29, .64], [1, 0, 1]])),
  plantain: SLowplantsGeo([[0, .035, 0], [.24, .05, .24], [.36, .2, .36], [.52, .31, .52], [.7, .29, .7], [.88, .15, .88], [1, 0, 1]], [[0, .035, 0], [.26, .06, .26], [.58, .32, .58], [1, 0, 1]]),
  dandel: { ...lobed(.17, .74, 6, .68, .75), lo: lobed(.16, .7, 2, .5, .4).rows }, chic: lobed(.14, .7, 5, .55, .5), thistle: { ...lobed(.2, .5, 7, .66, -.35), lo: lobed(.19, .5, 2, .5, -.2).rows }, lace: lobed(.34, .3, 3, .7, -.3), wleaf: { ...lobed(.4, .45, 3, .62, -.25), lo: oval(.36, .45, 3).rows }, oxe: SLowplantsGeo([[0, .03, 0], [.4, .04, .4], [.55, .12, .57], [.64, .1, .64], [.78, .19, .8], [.86, .14, .86], [.95, .1, 1], [.98, 0, .98]], [[0, .03, 0], [.5, .06, .5], [.78, .19, .8], [.98, 0, .98]]),
  mullein: oval(.2, .58, 6, .05), mayL: SLowplantsGeo([[0, .03, 0], [.3, .09, .3], [.62, .22, .62], [.8, .21, .84], [.92, .12, 1], [.88, .05, .93], [.9, 0, .9]], [[0, .03, 0], [.7, .22, .72], [.95, .1, 1], [.88, 0, .88]]),
  petal: oval(.24, .62, 2, .06, .6), petalW: oval(.36, .55, 3, .05, .7), ray: SLowplantsGeo([[0, 0, 0], [.62, .11, .62], [1, 0, 1]]),
};
class Geo {
  constructor(q, seed) { this.q = q; this.r = rng(seed); this.p = []; this.n = []; this.a = []; this.g = []; this.m = []; this.u = []; this.i = []; this.root = [0, 0]; this.rnd = .5; this.flex = 0; this.stalk = 0; this.o = []; this.oid = 0; this.far = 0; }
  R(a, b) { return a + (b - a) * this.r(); }
  v(p, n, anc, u, v, part, kind, ao) { this.p.push(...p); this.n.push(...n); this.a.push(...anc); this.g.push(this.root[0], this.root[1], ao, this.stalk); this.u.push(u, v); this.m.push(part, kind, this.rnd, this.flex); this.o.push(this.oid); return this.p.length / 3 - 1; }
  // new plantlet or organ: shares ground root and random number (used for thinning, tint, blooming)
  organ(root, rnd = this.r(), stalk = 0) { this.root = root; this.rnd = rnd; this.stalk = stalk; }
  leaf(sh, o) { this.oid++; const rows = this.q ? sh.lo : sh.rows, { p, az, el = .3, len, w = 1, bend = 0, cup = .25, roll = 0, part = 0, kind = 0, ao0 = .55, ao1 = 1, wave = 0 } = o, anc = o.anc || p;
    const cz = Math.cos(az), sz = Math.sin(az), cr = Math.cos(roll), sr = Math.sin(roll); // bend = total change of slope along the leaf, radians
    const C = l => { const e = el - bend * Math.max(l, 0) * .5, e2 = el - bend * Math.max(l, 0); return [Math.cos(e) * l * len, Math.sin(e) * l * len, e2]; };
    const pt = (l, x, s, wv) => { const [h, z, e] = C(l), Nh = -Math.sin(e), Nz = Math.cos(e); let c = Math.cos(cup * s), k = Math.sin(cup * Math.abs(s)); const X = x * w * len; let rx = X * c, up = Math.abs(X) * k + wv * len; const ax = rx * cr + up * sr, au = up * cr - rx * sr; // ax: along right, au: along normal
      const H = h + Nh * au, Z = z + Nz * au, P = [p[0] + cz * H + sz * ax, p[1] + sz * H - cz * ax, p[2] + Z];
      const t = cup * s + s * .22, nr = -Math.sin(t), nu = Math.cos(t), nr2 = nr * cr + nu * sr, nu2 = nu * cr - nr * sr; return [P, [cz * Nh * nu2 + sz * nr2, sz * Nh * nu2 - cz * nr2, Nz * nu2]]; };
    const M = [], A = [], B = [], n = rows.length;
    if ((this.q || sh === SH.ray) && n === 3 && !rows[0][1]) { const f = (l, x, s) => { const [P, N] = pt(l, x, s, 0); return this.v(P, N, anc, Math.sign(x), l, part, kind, ao0 + (ao1 - ao0) * l); }; const a = f(rows[0][0], 0, 0), b = f(rows[1][2], rows[1][1], 1), c = f(1, 0, 0), d = f(rows[1][2], -rows[1][1], -1); this.i.push(a, b, c, a, c, d); return; }
    rows.forEach(([m, x, y], i) => { const ao = l => ao0 + (ao1 - ao0) * Math.min(1, Math.max(0, l)); let [P, N] = pt(m, 0, 0, 0); M.push(this.v(P, N, anc, 0, m, part, kind, ao(m) * .97));
      if (i === n - 1 && !x) { A.push(M[i]); B.push(M[i]); return; } const wv = wave * Math.sin(i * 2.3 + this.rnd * 20); [P, N] = pt(y, x, 1, wv); A.push(this.v(P, N, anc, Math.sign(x), y, part, kind, ao(y))); [P, N] = pt(y, -x, -1, wave * Math.sin(i * 2.7 + this.rnd * 31)); B.push(this.v(P, N, anc, -Math.sign(x), y, part, kind, ao(y))); });
    for (let i = 0; i < n - 1; i++) { this.i.push(M[i], A[i], M[i + 1], M[i], M[i + 1], B[i]); if (A[i + 1] !== M[i + 1]) this.i.push(A[i], A[i + 1], M[i + 1], B[i], M[i + 1], B[i + 1]); } }
  // tapered stem through points; 3-sided close, ribbon at mid distance or when flat
  stem(pts, r0, r1, part = 1, { flat = false, ao0 = .3, ao1 = .9, anc = pts[0], kind = 4 } = {}) { this.oid++; const n = pts.length, sides = flat || this.q ? 2 : 3, rot = this.r() * 6.28, rg = [];
    for (let i = 0; i < n; i++) { const t = i / (n - 1), rad = (r0 + (r1 - r0) * t) * (this.q ? 1.25 : 1), ro = []; for (let k = 0; k < sides; k++) { const a = rot + k * 6.283 / sides, c = Math.cos(a), s = Math.sin(a); ro.push(this.v([pts[i][0] + c * rad, pts[i][1] + s * rad, pts[i][2]], sides === 2 ? [-s * .6 , c * .6, .5] : [c * .9, s * .9, .3], anc, k / sides * 2 - 1, t, part, kind, ao0 + (ao1 - ao0) * t)); } rg.push(ro); }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < (sides === 2 ? 1 : 3); k++) { const a = rg[i][k], b = rg[i][(k + 1) % sides], c = rg[i + 1][k], d = rg[i + 1][(k + 1) % sides]; this.i.push(a, b, d, a, d, c); } }
  disc(p, rad, nor, part, kind, n = 6, dome = .3, ao = 1) { this.oid++; n = this.q ? 4 : n; const anc = p, [nx, ny, nz] = nor, L = Math.hypot(nx, ny, nz), N = [nx / L, ny / L, nz / L]; let U = Math.abs(N[2]) > .9 ? [1, 0, 0] : [-N[1], N[0], 0]; const d = U[0] * N[0] + U[1] * N[1]; U = U.map((v, i) => v - N[i] * d); const l = Math.hypot(...U); U = U.map(v => v / l); const V = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]];
    const c = this.v(p.map((v, i) => v + N[i] * rad * dome), N, anc, 0, 0, part, kind, ao), ring = []; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + this.rnd * 6, x = Math.cos(a), y = Math.sin(a); ring.push(this.v(p.map((v, i) => v + (U[i] * x + V[i] * y) * rad), N.map((v, i) => v * .6 + (U[i] * x + V[i] * y) * .7), anc, x, y, part, kind, ao * .8)); } for (let k = 0; k < n; k++) this.i.push(c, ring[k], ring[(k + 1) % n]); }
  // flower facing `nor`-ish up with n petals
  bloom(p, n, len, sh, o = {}) { const { el = .35, part = 2, kind = 5, w = 1, bend = .3, ctr = 0, rows = 1, cup = .2, tilt = 0, taz = 0 } = o; n = this.q ? Math.max(4, Math.min(n, 6)) : n; const wk = this.q && o.n0 !== 0 ? w * (o.lowW || 1) : w, a0 = this.r() * 6.28;
    for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { const a = a0 + (k + j * .5) / n * 6.283; this.leaf(sh, { p, az: a, el: el + j * .45 + tilt * Math.cos(a - taz), len: len * (1 - j * .22) * this.R(.9, 1.08), w: wk, bend, cup, part, kind, ao0: .8 }); }
    if (ctr) this.disc([p[0], p[1], p[2] + ctr * .2], ctr, [Math.cos(taz) * -Math.sin(tilt), Math.sin(taz) * -Math.sin(tilt), 1], 3, KIND.seed, 6, .5); }
  ball(p, rad, part, kind, n = 14, pl = .55, w = 1.3) { n = this.q ? Math.min(n, 6) : n; const sh = SH.ray; for (let k = 0; k < n; k++) { const t = (k + .5) / n, a = k * 2.4 + this.rnd * 9, e = Math.asin(1 - 1.75 * t); this.leaf(sh, { p: [p[0] + Math.cos(a) * Math.cos(e) * rad * (1 - pl), p[1] + Math.sin(a) * Math.cos(e) * rad * (1 - pl), p[2] + Math.sin(e) * rad * (1 - pl)], anc: p, az: a, el: e, len: rad * pl * 1.5, w: this.q ? 6 * w : 3.2 * w, bend: .3, part, kind, ao0: .55, ao1: .7 + .35 * Math.sin(e) }); } }
  build() { const g = new THREE.InstancedBufferGeometry(); const f = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); f('position', this.p, 3); f('normal', this.n, 3); f('aAnc', this.a, 3); f('aRoot', this.g, 4); f('aUV', this.u, 2); f('aM', this.m, 4); 
    // flower triangles go last, so that they can be left out when nothing is in bloom
    const a = [], b = []; for (let k = 0; k < this.i.length; k += 3) { const v = this.i[k] * 4, fl = (this.m[v] === 2 && this.m[v + 1] !== KIND.seed) || (this.m[v] === 3 && this.m[v + 1] === KIND.seed); (fl ? b : a).push(this.i[k], this.i[k + 1], this.i[k + 2]); }
    g.setIndex(a.concat(b)); g.userData.green = a.length; g.userData.all = this.i.length; return g; }
  // For the one-draw path: triangles paired into quads, sorted so that dropping the last ones thins the plant evenly, in groups [always there, only on plants with a flower stalk, flowers].
  // Writes 16 floats per vertex into out: position + packed normal, anchor + shade, root + random + stiffness, uv + part and kind + drop order. Returns [first cluster, count] per group.
  pack(out, mat) { const T = [[], [], []], ix = this.i, m = this.m; for (let k = 0; k < ix.length; k += 3) { const v = ix[k], fl = (m[v * 4] === 2 && m[v * 4 + 1] !== KIND.seed) || (m[v * 4] === 3 && m[v * 4 + 1] === KIND.seed); T[this.far ? 0 : fl ? 2 : this.g[v * 4 + 3] ? 1 : 0].push([ix[k], ix[k + 1], ix[k + 2]]); }
    const h = i => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
    return T.map(t => { const quads = [], used = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) { if (used[i]) continue; let q = null; const a = t[i]; for (let j = i + 1; j < Math.min(t.length, i + 8) && !q; j++) { if (used[j] || this.o[t[j][0]] !== this.o[a[0]]) continue; const b = t[j]; for (let e = 0; e < 3; e++) { const u = a[e], v = a[(e + 1) % 3], w = a[(e + 2) % 3]; if (b.includes(u) && b.includes(v)) { q = [v, w, u, b.find(x => x !== u && x !== v)]; used[j] = 1; break; } } } quads.push(q || [a[0], a[1], a[2], a[2]]); }
      const key = q => { const v = q[0], stem = m[v * 4] === 1 && m[v * 4 + 1] !== KIND.seed; return (stem ? (mat ? 2 : -1) : 0) + h(this.o[v]); }; quads.forEach(q => q.key = key(q)); quads.sort((a, b) => a.key - b.key || this.o[a[0]] - this.o[b[0]]);
      const first = out.length / 16 / 64, nq = quads.length, nc = Math.ceil(nq / 16); let ord = 0, last = -1; for (let i = 0; i < nc * 16; i++) { const q = quads[i] || [0, 0, 0, 0]; if (this.o[q[0]] !== last) { last = this.o[q[0]]; ord = i / Math.max(nq, 1); } for (const v of q) { const n = this.n.slice(v * 3, v * 3 + 3), l = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1; let x = n[0] / l, y = n[1] / l; if (n[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; const f = c => Math.round((c * .5 + .5) * 4095);
        out.push(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2], f(x) * 4096 + f(y), this.a[v * 3], this.a[v * 3 + 1], this.a[v * 3 + 2], this.g[v * 4 + 2], this.g[v * 4], this.g[v * 4 + 1], m[v * 4 + 2], m[v * 4 + 3], this.u[v * 2], this.u[v * 2 + 1], m[v * 4] + 4 * m[v * 4 + 1], ord); } }
      return [first, nc]; }); }
}

/* ============ Kinds of low plants =========================================================================================== */
// The plants: shape builders and the table of what each one is. Sizes in feet, from field-guide ranges.
const { cos, sin, PI } = Math, T = 2 * PI;
// stem curve from root, leaning by `lean` feet at height h
const arc = (x, y, h, a, lean, n = 3, z0 = 0) => { const r = []; for (let i = 0; i <= n; i++) { const t = i / n; r.push([x + cos(a) * lean * t * t, y + sin(a) * lean * t * t, z0 + (h - z0) * t]); } return r; };
const spot = (g, R) => { const a = g.r() * T, d = Math.sqrt(g.r()) * R; return [cos(a) * d, sin(a) * d]; };
const petiole = (g, x, y, h, a, lean, r = .004) => { const p = arc(x, y, h, a, lean, g.q ? 1 : 2); g.stem(p, r * 1.2, r, 1, { flat: true, ao0: .15, ao1: .8 }); return p[p.length - 1]; };

const B = {
  clover(g) { for (let i = 0; i < 38; i++) { const [x, y] = spot(g, .62); g.organ([x, y]); g.flex = .5; const h = g.R(.09, .26), a = g.r() * T, t = !g.q || i % 2 ? petiole(g, x, y, h, a, .05, .0035) : [x + cos(a) * .05, y + sin(a) * .05, h], a0 = g.r() * T, L = g.R(.036, .074);
      for (let k = 0; k < 3; k++) g.leaf(SH.obovate, { p: t, anc: [x, y, 0], az: a0 + k * T / 3 + g.R(-.15, .15), el: g.R(.0, .35), len: L, w: 1.12, cup: .2, bend: .25, kind: KIND.clover, ao0: .5 + h, ao1: .72 + h }); }
    for (let i = 0; i < 5; i++) { const [x, y] = spot(g, .55); g.organ([x, y]); g.flex = .7; const t = petiole(g, x, y, g.R(.24, .38), g.r() * T, .06, .004); g.ball(t, .034, 2, KIND.petal, 18); } },
  knotweed(g) { for (let s = 0; s < 12; s++) { const [cx, cy] = spot(g, .42), a = g.r() * T, len = g.R(.3, .62), pts = [], cv = g.R(-1.2, 1.2), hh = g.r(); let x = cx, y = cy; const n = 9; for (let i = 0; i <= n; i++) { const aa = a + cv * i / n; pts.push([x, y, .02 + (.03 + .11 * hh) * sin(PI * Math.min(1, i / n * 1.15)) + .07 * hh * i / n]); x += cos(aa) * len / n; y += sin(aa) * len / n; }
      const rn = g.r(); g.organ([cx, cy], rn); g.flex = .1; if (!g.q || s % 2) g.stem(g.q ? pts.filter((_, i) => i % 3 === 0) : pts, .0045, .002, 1, { flat: true, ao0: .4 });
      for (let i = 1; i <= n; i++) for (const sd of [-1, 1]) { const q = pts[i]; g.organ([cx, cy], rn * .6 + .4 * i / n); g.leaf(SH.leaflet, { p: q, az: a + cv * i / n + sd * g.R(.5, 1.2), el: g.R(.15, .7), len: g.R(.034, .078), w: .85, cup: .3, bend: .4, kind: KIND.plain, ao0: .55, ao1: .95 }); } } },
  strawberry(g) { for (let i = 0; i < 15; i++) { const [x, y] = spot(g, .62); g.organ([x, y]); g.flex = .5; const a = g.r() * T, h = g.R(.14, .36), t = petiole(g, x, y, h, a, .1, .005), L = g.R(.075, .16);
      for (const k of [-1.45, 0, 1.45]) g.leaf(SH.strawb, { p: t, anc: [x, y, 0], az: a + k, el: g.R(.1, .45), len: L * (k ? .94 : 1), cup: .35, bend: .5, kind: KIND.pinnate, wave: .02, ao0: .5 + h * .5, ao1: .75 + h * .6 }); }
    for (let i = 0; i < 3; i++) { const [x, y] = spot(g, .4), a = g.r() * T, L = g.R(.4, .8); g.organ([x, y]); g.flex = 0; g.stem([[x, y, .02], [x + cos(a) * L * .5, y + sin(a) * L * .5, .07], [x + cos(a + .2) * L, y + sin(a + .2) * L, .01]], .0035, .003, 3, { flat: true, ao0: .7 }); }
    for (let i = 0; i < 4; i++) { const [x, y] = spot(g, .5); g.organ([x, y]); g.flex = .6; const t = petiole(g, x, y, g.R(.18, .3), g.r() * T, .08); g.bloom(t, 5, .038, SH.petalW, { ctr: .014 }); } },
  violet(g) { for (let c = 0; c < 3; c++) { const [cx, cy] = spot(g, .5); for (let i = 0; i < 7; i++) { const a = i * 2.4 + g.R(-.3, .3); g.organ([cx, cy]); g.flex = .4; const h = g.R(.12, .34), t = petiole(g, cx, cy, h, a, g.R(.1, .24), .006); g.leaf(SH.heart, { p: t, anc: [cx, cy, 0], az: a, el: g.R(-.15, .35), len: g.R(.1, .23), w: .95, cup: g.R(.1, .45), bend: .7, kind: KIND.entire, wave: .012, ao0: .45 + h, ao1: .7 + h }); }
      for (let i = 0; i < 4; i++) { g.organ([cx, cy]); const t = petiole(g, cx, cy, g.R(.26, .4), g.r() * T, .12, .004); g.bloom(t, 5, .042, SH.petalW, { tilt: 1.0, taz: g.r() * T, ctr: .01 }); } } },
  plantain(g) { for (let c = 0; c < 3; c++) { const [cx, cy] = c ? spot(g, .55) : [0, 0], s = c ? g.R(.35, .7) : 1, n = c ? 5 : 9; g.organ([cx, cy], c ? g.R(.35, 1) : g.R(0, .35)); const rn = g.rnd; for (let i = 0; i < n; i++) { g.rnd = rn * .85 + g.r() * .15; g.flex = .12; g.leaf(SH.plantain, { p: [cx, cy, .01], az: i * 2.4 + g.R(-.2, .2), el: g.R(.35, .95), len: g.R(.36, .52) * s, w: .92, cup: .28, bend: g.R(.7, 1.3), kind: KIND.parallel, wave: .015, ao0: .35, ao1: 1 }); }
      if (!c) for (let i = 0; i < 4; i++) { g.organ([cx, cy]); g.flex = .5; const a = g.r() * T, h = g.R(.45, .85), pts = arc(cx, cy, h, a, .14, 3), k = pts[2]; g.stem([pts[0], pts[1], k], .005, .004, 1, { flat: !!g.q }); g.stem([k, [(k[0] + pts[3][0]) / 2, (k[1] + pts[3][1]) / 2, (k[2] + pts[3][2]) / 2], pts[3]], .013, .006, 2, { kind: KIND.seed }); } } },
  rush(g) { for (let i = 0; i < (g.q ? 30 : 46); i++) { const c = i % 3, a = g.r() * T, x = [0, .3, -.22][c] + g.R(-.05, .05), y = [0, .18, .3][c] + g.R(-.05, .05); g.organ([x, y], c * .3 + g.r() * .3); g.flex = .9; const h = g.R(.4, .85), L = g.R(.05, .3); g.leaf(SH.blade, { p: [x, y, 0], az: a, el: 1.5 - L, len: h, w: .016 / h * (g.q ? 1.5 : 1), bend: L * 2.2, kind: KIND.parallel, cup: .2, ao0: .15 });
      if (i % 5 === 0) { const e = 1.5 - L, bn = L * 1.1, t = [x + cos(a) * cos(e - bn * .7) * h * .7, y + sin(a) * cos(e - bn * .7) * h * .7, sin(e - bn * .7) * h * .7]; g.leaf(SH.oval, { p: t, az: a + 1, el: 1.1, len: .06, w: .5, part: 2, kind: KIND.seed }); } } },
  sedge(g) { for (let i = 0; i < 44; i++) { const c = i % 4, a = g.r() * T, x = [0, .35, -.3, .05][c] + g.R(-.06, .06), y = [0, .15, .2, -.36][c] + g.R(-.06, .06); g.organ([x, y], c * .22 + g.r() * .3); g.flex = .8; const h = g.R(.5, 1); g.leaf(SH.blade, { p: [x, y, 0], az: a, el: g.R(.95, 1.45), len: h, w: .026 / h * (g.q ? 1.3 : 1), bend: g.R(.9, 2.1), kind: KIND.parallel, cup: .4, ao0: .15 }); } },
  dandelion(g) { const n = 13; for (let i = 0; i < n; i++) { g.organ([0, 0], g.R(0, .4)); g.flex = .1; g.leaf(SH.dandel, { p: [0, 0, .02], az: i * 2.4 + g.R(-.2, .2), el: g.R(.15, .8), len: g.R(.38, .62), w: 1.1, cup: .25, bend: g.R(.5, 1.1), wave: .012, roll: g.R(-.3, .3), kind: KIND.plain, ao0: .4 }); }
    for (let i = 0; i < 4; i++) { g.organ([0, 0]); g.flex = .8; const t = petiole(g, 0, 0, g.R(.25, .55), g.r() * T, .12, .007); g.bloom(t, 16, .065, SH.ray, { w: 1.4, lowW: 2.6, rows: g.q ? 1 : 3, el: .25 }); } },
  chicory(g) { for (let i = 0; i < 11; i++) { g.organ([0, 0], g.R(0, .5)); g.flex = .1; g.leaf(SH.chic, { p: [0, 0, .02], az: i * 2.4, el: g.R(.3, .9), len: g.R(.4, .7), cup: .25, bend: .9, wave: .012, kind: KIND.plain, ao0: .35 }); }
    for (let s = 0; s < 3; s++) { const a = g.r() * T, h = g.R(1.5, 2.6), pts = arc(g.R(-.06, .06), g.R(-.06, .06), h, a, g.R(.2, .5), 5), rn = g.R(.1, .9); g.organ([0, 0], rn, 1); g.flex = .8; g.stem(pts, .011, .004, 1, { ao0: .3 });
      for (let b = 1; b < 6; b++) { const q = pts[b], aa = b * 2.4 + s, L = b < 5 ? g.R(.25, .55) : .02, e = [q[0] + cos(aa) * L * .6, q[1] + sin(aa) * L * .6, q[2] + L * .8]; if (b < 5) g.stem([q, e], .006, .003, 1, { flat: true, ao0: .8 }); g.leaf(SH.lance, { p: q, az: aa, el: .6, len: .17, kind: KIND.plain }); g.organ([0, 0], g.r(), 1); g.bloom([q[0] + (e[0] - q[0]) * .6, q[1] + (e[1] - q[1]) * .6, q[2] + (e[2] - q[2]) * .6], 12, .06, SH.ray, { tilt: g.R(.3, 1.2), taz: aa, w: 1.5, lowW: 2.2, el: .15, ctr: .01 }); } } },
  qal(g) { for (let i = 0; i < 7; i++) { g.organ([0, 0], g.R(0, .5)); fern(g, [0, 0, .02], i * 2.4, 1.05, g.R(.6, .9), 7, .46, .9, KIND.plain); }
    for (let s = 0; s < 3; s++) { const a = g.r() * T, h = g.R(1.5, 2.7), pts = arc(g.R(-.1, .1), g.R(-.1, .1), h, a, g.R(.1, .45), 4); g.organ([0, 0], g.R(.1, .9), 1); g.flex = .75; g.stem(pts, .008, .005, 1); fern(g, pts[1], a + 2, .8, .45, 5, .5, .8, KIND.plain); fern(g, pts[2], a - 1.4, .8, .35, 4, .5, .8, KIND.plain);
      g.organ([0, 0], g.r(), 1); const c = pts[4], R = g.R(.09, .16), n = g.q ? 11 : 24; for (let k = 0; k < n; k++) { const aa = k * 2.4, d = Math.sqrt((k + .3) / n) * R, e = [c[0] + cos(aa) * d, c[1] + sin(aa) * d, c[2] + .1 + d * .12]; if (!g.q) g.stem([c, e], .002, .002, 1, { flat: true, ao0: .7 }); { g.rnd = g.r(); e[2] += g.R(-.012, .012); g.disc(e, R * (g.q ? .27 : g.R(.15, .21)), [cos(aa) * d * 3 + g.R(-.3, .3), sin(aa) * d * 3 + g.R(-.3, .3), 1], 2, KIND.umbel, 7, .45); } } } },
  oxeye(g) { for (let c = 0; c < 2; c++) { const [cx, cy] = c ? [.4, .2] : [0, 0]; for (let i = 0; i < 9; i++) { g.organ([cx, cy], g.R(0, .5)); g.flex = .15; g.leaf(SH.oxe, { p: [cx, cy, .01], az: i * 2.4, el: g.R(.3, 1), len: g.R(.18, .34), bend: .8, kind: KIND.plain, ao0: .4 }); }
      for (let s = 0; s < 4; s++) { const a = g.r() * T, pts = arc(cx + g.R(-.08, .08), cy + g.R(-.08, .08), g.R(1, 1.9), a, g.R(.1, .3), 3); g.organ([cx, cy], g.r(), 1); g.flex = .8; g.stem(pts, .007, .004, 1); for (let k = 1; k < 3; k++) g.leaf(SH.lance, { p: pts[k], az: k * 2.5 + s, el: .8, len: .16, kind: KIND.plain }); g.bloom(pts[3], 18, .085, SH.ray, { w: 1.15, lowW: 2.8, el: .1, bend: .3, ctr: .03, tilt: .3, taz: a }); } } },
  burdock(g) { for (let i = 0; i < 11; i++) { const a = i * 2.4 + g.R(-.2, .2); g.organ([0, 0], g.R(0, .7)); g.flex = .25; const h = i < 5 ? g.R(.25, .6) : g.R(.7, 1.2), t = arc(cos(a) * .04, sin(a) * .04, h, a, g.R(.35, .75), 2); g.stem(t, .03, .018, 1, { ao0: .3 }); g.leaf(SH.bigHeart, { p: t[2], az: a, el: g.R(0, .5), len: g.R(.45, 1.05), w: .9, cup: g.R(.1, .45), bend: g.R(.8, 1.7), wave: .055, roll: g.R(-.35, .35), kind: KIND.entire, ao0: .35 + h * .3, ao1: .7 + h * .3 }); }
    const pts = arc(0, 0, 3.3, 2, .35, 6), rn = .3; g.organ([0, 0], rn, 1); g.flex = .3; g.stem(pts, .03, .012, 1); for (let k = 1; k < 9; k++) { const q = pts[Math.min(6, 2 + (k >> 1))], a = k * 2.4, L = g.R(.3, .6) * (1 - k * .05), e = [q[0] + cos(a) * L * .75, q[1] + sin(a) * L * .75, q[2] + L * .6]; g.organ([0, 0], rn, 1); g.stem([q, e], .011, .007, 1); g.leaf(SH.heart, { p: q, az: a, el: .3, len: g.R(.22, .4) * (1.2 - k * .08), bend: .9, wave: .04, kind: KIND.entire, ao0: .6 });
      for (let b = 0; b < 3; b++) { const c = [e[0] + (b - 1) * .07 * sin(a), e[1] - (b - 1) * .07 * cos(a), e[2] + .03 * (b % 2) + g.R(-.02, .03)]; g.organ([0, 0], rn, 1); g.ball(c, .03, 1, KIND.seed, g.q ? 0 : 7, .3, 2); g.ball(c, .052, 1, KIND.seed, g.q ? 5 : 20, .7, g.q ? .8 : .4); g.organ([0, 0], g.r(), 1); for (let j = 0; j < (g.q ? 2 : 6); j++) g.leaf(SH.ray, { p: [c[0], c[1], c[2] + .03], az: j * 2.4, el: 1.2, len: .045, w: g.q ? 3 : 1.4, part: 2, kind: KIND.petal }); } } },
  thistle(g) { for (let i = 0; i < 14; i++) { g.organ([0, 0], g.R(0, .4)); g.flex = .08; g.leaf(SH.thistle, { p: [0, 0, .03], az: i * 2.4, el: g.R(.1, .85), len: g.R(.5, .85), w: .95, cup: .35, bend: .75, wave: .05, kind: KIND.pinnate, ao0: .35 }); }
    const a = 1, pts = arc(0, 0, 2.7, a, .25, 6); g.organ([0, 0], .3, 1); g.flex = .35; g.stem(pts, .028, .014, 1); for (let k = 1; k < 24; k++) { const t = k / 24 * 5.6, i = Math.floor(t), f = t - i, q = pts[i].map((v, j) => v + (pts[i + 1][j] - v) * f); g.leaf(SH.thistle, { p: q, az: k * 2.4, el: g.R(.4, .8), len: .52 * (1 - k / 40), cup: .35, bend: .8, wave: .05, kind: KIND.pinnate, ao0: .5 }); }
    for (let k = 0; k < 6; k++) { const q = pts[k < 1 ? 6 : 3 + k % 3], aa = k * 2.1, L = k ? .42 : .02, e = [q[0] + cos(aa) * L * .6, q[1] + sin(aa) * L * .6, q[2] + L * .85]; g.organ([0, 0], .3, 1); if (k) { g.stem([q, e], .012, .01, 1); g.leaf(SH.thistle, { p: q, az: aa, el: .7, len: .3, kind: KIND.pinnate, wave: .04 }); } g.ball(e, .05, 1, KIND.seed, 9, .3, 1.8); g.ball(e, .078, 1, KIND.seed, g.q ? 6 : 26, .62, g.q ? .5 : .42); g.organ([0, 0], g.r(), 1); for (let j = 0; j < (g.q ? 8 : 30); j++) g.leaf(SH.ray, { p: [e[0], e[1], e[2] + .035], az: j * 2.4, el: 1.5 - Math.sqrt((j + .5) / (g.q ? 8 : 30)) * 1.05, len: g.R(.07, .125), w: g.q ? 1.7 : .62, part: 2, kind: KIND.petal, bend: -.35, ao0: .45 }); } },
  mullein(g) { for (let i = 0; i < 17; i++) { g.organ([0, 0], g.R(0, .4)); g.flex = .06; g.leaf(SH.mullein, { p: [0, 0, .03], az: i * 2.4, el: .15 + i * .062, len: .95 - i * .035, w: 1.15, cup: .4, bend: .55, wave: .01, kind: KIND.felt, ao0: .45 }); }
    const pts = arc(0, 0, 4.2, 2, .12, 6); g.organ([0, 0], .3, 1); g.flex = .2; g.stem(pts, .035, .026, 0, { kind: KIND.felt }); for (let k = 1; k < 26; k++) { const t = k / 26 * 3.4, i = Math.floor(t), f = t - i, q = pts[i].map((v, j) => v + (pts[i + 1][j] - v) * f); g.leaf(SH.mullein, { p: q, az: k * 2.4, el: .7, len: .62 * (1 - k / 36), cup: .3, bend: .7, kind: KIND.felt }); }
    g.stem([pts[4], [pts[5][0], pts[5][1], 3.6], pts[6]], .05, .02, 0, { kind: KIND.seed }); for (let k = 0; k < 22; k++) { g.organ([0, 0], g.r(), 1); const z = 3 + 1 * g.r(), aa = k * 2.4; g.bloom([cos(aa) * .045 + pts[5][0], sin(aa) * .045 + pts[5][1], z], 5, .035, SH.petalW, { tilt: 1.3, taz: aa }); } },
  mayapple(g) { for (let s = 0; s < 6; s++) { const a0 = s * 1.05 + g.R(-.3, .3), d0 = s ? g.R(.55, 1.05) : .1, x = cos(a0) * d0, y = sin(a0) * d0, h = g.R(.85, 1.35), two = s % 3 === 0, a = g.r() * T, z = h - (two ? .22 : 0); g.organ([x, y]); const rn = g.rnd; g.flex = .22; const pts = arc(x, y, z, a, .08, 3); g.stem(pts, .014, .011, 1); for (let u = 0; u < (two ? 2 : 1); u++) { const aa = a + u * PI, c = two ? [pts[3][0] + cos(aa) * .24, pts[3][1] + sin(aa) * .24, h] : pts[3]; if (two) g.stem([pts[3], c], .009, .008, 1); g.organ([x, y], rn); const n = g.q ? 6 : 7, R = g.R(.3, .44) * (two ? .92 : 1.06), tl = g.R(-.2, .2); for (let k = 0; k < n; k++) { const b = aa + (k + .5) / n * T; g.leaf(SH.mayL, { p: c, anc: [x, y, 0], az: b, el: -.12 + tl * cos(b), len: R * (two && k === 3 ? .7 : g.R(.92, 1.05)), w: (g.q ? 1.02 : .92) * g.R(.88, 1.1), cup: -.3, bend: .8, roll: g.R(-.12, .12), wave: .012, kind: KIND.entire, ao0: .6, ao1: 1 }); } }
      if (two) { g.organ([x, y]); g.bloom([pts[3][0], pts[3][1], z - .08], 7, .08, SH.petalW, { el: -.2, ctr: .02 }); } } },
  ginger(g) { for (let i = 0; i < 16; i++) { const [x, y] = spot(g, .62); g.organ([x, y]); g.flex = .25; const a = g.r() * T, h = g.R(.2, .45), t = petiole(g, x, y, h, a, .1, .008); g.leaf(SH.kidney, { p: t, anc: [x, y, 0], az: a, el: g.R(-.25, .2), len: g.R(.2, .34), w: .92, cup: .2, bend: .7, kind: KIND.entire, ao0: .5 + h, ao1: .6 + h }); } },
  trillium(g) { for (let s = 0; s < 3; s++) { const [x, y] = s ? spot(g, .6) : [0, 0], h = g.R(.55, 1.05), t = arc(x, y, h, g.r() * T, .06, 2), a = g.r() * T; g.organ([x, y]); const rn = g.rnd; g.flex = .3; g.stem(t, .011, .008, 1); for (let k = 0; k < 3; k++) g.leaf(SH.broad, { p: t[2], anc: [x, y, 0], az: a + k * T / 3, el: g.R(.1, .3), len: g.R(.3, .42), w: 1.05, cup: .2, bend: .6, kind: KIND.entire, wave: .012, ao0: .8 }); g.organ([x, y], rn * .8); const c = [t[2][0], t[2][1], h + .12]; g.stem([t[2], c], .006, .005, 1, { flat: true }); g.bloom(c, 3, .2, SH.petalW, { el: .55, bend: .7, w: 1.1, ctr: .025 }); } },
  springbeauty(g) { for (let i = 0; i < 11; i++) { const [x, y] = spot(g, .6), h = g.R(.2, .4), a = g.r() * T, t = petiole(g, x, y, h, a, .08, .004); g.organ([x, y]); for (const k of [0, PI]) g.leaf(SH.lance, { p: [x, y, h * .4], az: a + k + 1, el: .5, len: .26, w: .55, bend: .5, kind: KIND.parallel }); g.bloom(t, 5, .034, SH.petalW, { ctr: .008 }); g.bloom([t[0] + .06, t[1] + .03, t[2] - .03], 5, .032, SH.petalW, { ctr: .008 }); } },
  bloodroot(g) { for (let i = 0; i < 9; i++) { const [x, y] = spot(g, .65), a = g.r() * T, h = g.R(.25, .55), t = petiole(g, x, y, h, a, .08, .008); g.organ([x, y]); g.flex = .25; const L = g.R(.18, .3); for (let k = 0; k < 7; k++) g.leaf(SH.mayL, { p: t, anc: [x, y, 0], az: a + (k - 3) * .8, el: .15, len: L * (1 - Math.abs(k - 3) * .04), w: 1.55, cup: .1, bend: .2, kind: KIND.entire, ao0: .8 }); if (i % 2) { g.organ([x, y]); const c = petiole(g, x + .05, y, h + .1, a, .02); g.bloom(c, 9, .085, SH.petal, { ctr: .018, el: .3 }); } } },
  waterleaf(g) { for (let i = 0; i < 13; i++) { const [x, y] = spot(g, .8), a = g.r() * T, h = g.R(.4, 1), t = petiole(g, x, y, h, a, .18, .008); g.organ([x, y]); g.flex = .35; const L = g.R(.18, .28), c = cos(a), s = sin(a), ax = b => [t[0] + c * b * L, t[1] + s * b * L, t[2] + b * .05]; g.leaf(SH.wleaf, { p: ax(1), anc: [x, y, 0], az: a, el: .05, len: L * 1.15, cup: .2, bend: .5, kind: KIND.spots, ao0: .5 + h * .4, ao1: .6 + h * .4 }); for (const [b, z] of [[.95, .95], [.25, .8]]) for (const sd of [-1, 1]) g.leaf(SH.wleaf, { p: ax(b), anc: [x, y, 0], az: a + sd * 1.05, el: .1, len: L * z, w: .85, cup: .2, bend: .5, kind: KIND.spots, ao0: .5 + h * .4, ao1: .6 + h * .4 }); if (!g.q) g.stem([t, ax(1)], .004, .003, 1, { flat: true }); }
    for (let i = 0; i < 4; i++) { const [x, y] = spot(g, .6); g.organ([x, y]); const t = petiole(g, x, y, g.R(.9, 1.15), 1, .1, .006); g.ball(t, .075, 2, KIND.petal, 18, .5); } },
  sunflower(g) { for (let s = 0; s < 5; s++) { const [x, y] = spot(g, .6), a = g.r() * T, h = g.R(1.5, 2.9), n = 7, pts = arc(x, y, h, a, g.R(.1, .4), n); g.organ([x, y]); const rn = g.rnd; g.flex = .5; g.stem(g.q ? pts.filter((_, i) => i % 3 !== 1 || i === n) : pts, .012, .006, 1); for (let k = 1; k <= n; k++) for (const d of [0, PI]) g.leaf(SH.toothLance, { p: pts[k], anc: pts[k], az: a + k * 1.57 + d, el: g.R(.2, .6), len: .52 * (1 - .45 * k / n) * g.R(.85, 1.1), w: 1.1, cup: .3, bend: .9, kind: KIND.pinnate, ao0: .3 + .5 * k / n, ao1: .4 + .6 * k / n }); g.organ([x, y], rn); g.bloom([pts[n][0], pts[n][1], h + .06], 11, .13, SH.petal, { ctr: .035, tilt: .5, taz: a, el: .15, w: .8, lowW: 1.4 }); } },
  snakeroot(g) { for (let s = 0; s < 5; s++) { const [x, y] = spot(g, .55), a = g.r() * T, h = g.R(1.1, 2.4), n = 6, pts = arc(x, y, h, a, g.R(.1, .35), n); g.organ([x, y]); const rn = g.rnd; g.flex = .5; g.stem(g.q ? [pts[0], pts[3], pts[6]] : pts, .01, .005, 1); for (let k = 1; k <= n; k++) for (const d of [0, PI]) { const az = a + k * 1.57 + d, q = pts[k], L = .1 * (1 - k / 9), e = [q[0] + cos(az) * L, q[1] + sin(az) * L, q[2] + L * .5]; g.leaf(SH.toothOval, { p: e, anc: q, az, el: g.R(-.05, .3), len: .38 * (1 - .5 * k / n) * g.R(.85, 1.1), w: 1.12, cup: .22, bend: .7, kind: KIND.pinnate, ao0: .3 + .5 * k / n, ao1: .4 + .6 * k / n }); }
      for (let k = 0; k < (g.q ? 5 : 9); k++) { g.organ([x, y], rn * .8 + .2 * g.r()); const aa = k * 2.4, R = .03 + .022 * k, c = [pts[n][0] + cos(aa) * R, pts[n][1] + sin(aa) * R, h + .13 - R * .2]; g.stem([pts[n], c], .003, .002, 1, { flat: true }); g.disc(c, g.R(.045, .065), [cos(aa) * .4, sin(aa) * .4, 1], 2, KIND.umbel, 7, .7); } } },
  creeper(g) { for (let s = 0; s < 4; s++) { let a = g.r() * T; let [x, y] = spot(g, .5); const pts = [], n = 8; for (let i = 0; i <= n; i++) { pts.push([x, y, .02 + .05 * (i % 2)]); a += g.R(-.45, .45); x += cos(a) * .2; y += sin(a) * .2; } const rn = g.r() * .6; g.organ([pts[0][0], pts[0][1]], rn); g.flex = 0; g.stem(pts, .009, .004, 3, { flat: !!g.q, ao0: .6 }); for (let i = 1; i <= n; i++) { const q = pts[i], b = a + (i % 2 ? 1 : -1) * g.R(.6, 1.6), h = g.R(.12, .36), root = [q[0], q[1]]; g.organ(root, rn + .4 * i / n * g.r()); g.flex = .35; const t = petiole(g, q[0], q[1], h, b, .16, .005), L = g.R(.2, .34); for (let k = 0; k < 5; k++) g.leaf(SH.leafT, { p: t, anc: [q[0], q[1], 0], az: b + (k - 2) * 1.0, el: -.12, len: L * (1 - Math.abs(k - 2) * .13), w: .92, cup: .22, bend: .55, kind: KIND.pinnate, ao0: .5 + h, ao1: .65 + h }); } } },
  ladyfern(g) { for (let i = 0; i < 8; i++) { g.organ([0, 0], g.R(0, .8)); fern(g, [cos(i * 2.4) * .04, sin(i * 2.4) * .04, 0], i * 2.4 + g.R(-.2, .2), g.R(1.05, 1.4), g.R(1.5, 2.3), 17, .24, 1.35, KIND.comb, SH.pinna); } },
  bracken(g) { for (let s = 0; s < 3; s++) { const [x, y] = spot(g, .8), a = g.r() * T, h = g.R(1.3, 2.2), t = arc(x, y, h, a, .25, 3); g.organ([x, y], g.r()); const rn = g.rnd; g.flex = .4; g.stem(t, .016, .011, 1); for (const [b, l, e] of [[-1.05, .95, .2], [1.05, .95, .2], [0, 1.35, .35]]) { g.rnd = rn; fern(g, t[3], a + b, e, l, 11, .4, .75, KIND.comb, SH.pinna, 0); } } },
  moss(g) { g.organ([0, 0], .2); g.flex = 0; const n = g.q ? 12 : 18, rn = g.q ? 2 : 4; const R = .5, c = g.v([0, 0, .07], [0, 0, 1], [0, 0, 0], 0, 0, 0, KIND.moss, 1); let prev = null; for (let r = 1; r <= rn; r++) { const row = []; for (let k = 0; k < n; k++) { const a = k / n * T, d = r / rn, w = R * d * (1 + .22 * sin(a * 2 + 1) + .13 * sin(a * 3 + 4) + .06 * sin(a * 7)), z = .06 * Math.sqrt(Math.max(0, 1 - d * d)) + .02 * sin(a * 4 + r * 2) * (1 - d) - (r === rn ? .05 : 0); g.root = [cos(a) * w, sin(a) * w]; row.push(g.v([cos(a) * w, sin(a) * w, z], [cos(a) * d * .75, sin(a) * d * .75, 1 - d * .45], [0, 0, 0], cos(a) * d, sin(a) * d, 0, KIND.moss, 1 - .5 * d * d)); } for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; if (!prev) g.i.push(c, row[k], row[k1]); else g.i.push(prev[k], row[k], row[k1], prev[k], row[k1], prev[k1]); } prev = row; } },
};
// one feathery frond: a curved midrib with paired leaflets
function fern(g, p, az, el, len, n, spread, bend, kind, sh = SH.lace, bare = .16) { const lace = sh === SH.lace; if (lace && g.q) sh = SH.narrow; g.flex = .45; const c = cos(az), s = sin(az), N = g.q ? Math.ceil(n * .55) : n, pts = [], m = 6, at = t => { const e = el - bend * t * .5; return [p[0] + c * cos(e) * t * len, p[1] + s * cos(e) * t * len, p[2] + sin(e) * t * len]; }; for (let i = 0; i <= m; i++) pts.push(at(i / m)); g.stem(g.q ? [pts[0], pts[2], pts[4], pts[6]] : pts, .008, .002, 1, { flat: true, anc: p, ao0: .3 });
  for (let i = 0; i < N; i++) { const t = bare + (1 - bare) * (i + .4) / N, w = Math.pow(sin(PI * Math.min(1, (t - bare * .6) * .8 + .22)), .9) * spread * len * (1 - t * .55), q = at(t); for (const sd of [-1, 1]) g.leaf(sh, { p: q, anc: p, az: az + sd * (1.35 - t * .5), el: (el - bend * t) * .35 + .05, len: Math.max(.04, w), w: (lace ? (g.q ? 1.5 : 1) : 1.15) * (g.q ? 1.7 : 1), cup: .1, bend: .45, kind, ao0: .4 + .3 * t, ao1: .6 + .4 * t }); } }

// curves over the season: values at April, May, June, July, August, September, October
const S = {
  all: [.75, 1, 1, 1, 1, .95, .8], spring: [.8, 1, .9, .55, .1, 0, 0], eph: [1, .8, .05, 0, 0, 0, 0], early: [.6, 1, 1, .9, .55, .2, .05], summer: [.2, .55, .85, 1, 1, 1, .85], fern: [.15, .7, 1, 1, 1, .85, .6] };
const none = [0, 0, 0, 0, 0, 0, 0];
// c: sRGB hex for [spring, summer, autumn] of leaf, stem, flower, accent.  mat 1 = small-plant carpet, 0 = upright plant.  h,w = size seen from afar.  stalk = share of plants with a flower stalk.
const sp = (name, mat, h, w, grow, bloom, leaf, stem, flower, accent, o = {}) => ({ name, mat, h, w, grow, bloom, c: [leaf, stem, flower, accent], stalk: 1, gloss: 1, ...o });
const G = ['#7a9a52', '#76904e', '#8a7a4c'], R = ['#8a5a4a', '#8d6a4c', '#8a5a40'], W = ['#f4f3ec', '#f2f0e8', '#d8cfbc'], Y = ['#f0c820', '#efc31c', '#c8a040'];
const SPECIES = [
  sp('clover', 1, .24, 1.2, S.all, [.1, .6, .9, .7, .6, .5, .15], ['#6b9c46', '#668f42', '#7d8c46'], G, ['#f2efe6', '#efece0', '#c0a888'], R),
  sp('knotweed', 1, .1, 1.1, [.1, .5, .9, 1, 1, 1, .5], none, ['#7ba05e', '#6f9560', '#a08a58'], ['#8a8a5a', '#97805c', '#a06a48'], W, R),
  sp('strawberry', 1, .3, 1.2, S.all, [.6, .9, .2, 0, 0, 0, 0], ['#72a24a', '#5c8c44', '#96603c'], ['#94985c', '#96805a', '#a05a48'], W, ['#b0584a', '#a8564a', '#a04a40']),
  sp('violet', 1, .32, 1.2, S.all, [.9, .9, .1, 0, 0, 0, 0], ['#6ea044', '#4f8638', '#8a9044'], G, ['#6a4aa8', '#6a4aa8', '#6a4aa8'], W),
  sp('plantain', 1, .4, .9, S.all, [0, .2, .7, 1, 1, .9, .6], ['#6ba048', '#639644', '#94864a'], ['#94985c', '#96785a', '#957050'], ['#8a9a5a', '#8f8f5c', '#7a6040'], R),
  sp('rush', 1, .6, .8, S.all, [0, 0, .6, 1, 1, 1, 1], ['#6f9a50', '#6c8c4c', '#a8945c'], G, ['#a8a868', '#a8905c', '#a07c50'], R, { gloss: 1.4 }),
  sp('sedge', 1, .5, 1.1, S.all, none, ['#83ad4a', '#6f9a42', '#b7a764'], G, Y, R),
  sp('dandelion', 1, .3, 1.1, S.all, [.7, .8, .15, .06, .05, .15, .2], ['#68a040', '#5f953c', '#8c8a48'], ['#a8a878', '#a89878', '#a07860'], ['#f7d21c', '#f7d21c', '#f0c820'], Y),
  sp('ginger', 1, .36, 1.3, S.summer.map((v, i) => i < 2 ? v + .3 : v), none, ['#7aa552', '#5a8c40', '#b39e58'], ['#9aa878', '#8a9a68', '#a08a60'], R, R),
  sp('springbeauty', 1, .3, 1.1, S.eph, [1, .8, 0, 0, 0, 0, 0], ['#6f9f54', '#6f9f54', '#6f9f54'], ['#a08a68', '#a08a68', '#a08a68'], ['#f3dbe4', '#f3dbe4', '#f3dbe4'], ['#e0a0b8', '#e0a0b8', '#e0a0b8']),
  sp('bloodroot', 1, .4, 1.2, S.spring, [1, .15, 0, 0, 0, 0, 0], ['#8aa878', '#7f9c62', '#b0a058'], ['#a88468', '#a88468', '#a88468'], W, Y),
  sp('moss', 1, .06, .8, [1, 1, .95, .85, .85, .95, 1], none, ['#6f8e2c', '#5d7a28', '#66802c'], G, G, G, { gloss: 0 }),
  sp('mayapple', 0, 1.25, 2.1, S.early, [.1, .9, .1, 0, 0, 0, 0], ['#72a644', '#5c9038', '#b89c58'], ['#9ab070', '#94a468', '#a89860'], W, Y),
  sp('trillium', 0, .9, 1.2, [.7, 1, .9, .6, .2, 0, 0], [.6, 1, .05, 0, 0, 0, 0], ['#6f9a50', '#688a48', '#b39a58'], ['#94805c', '#94805c', '#94805c'], W, Y),
  sp('waterleaf', 0, .85, 1.6, [.7, 1, 1, .8, .55, .5, .4], [0, .8, .6, 0, 0, 0, 0], ['#74a44e', '#5f8f44', '#a89a54'], G, ['#cdbbe0', '#c8b8d8', '#c8b8d8'], W),
  sp('sunflower', 0, 2.2, 1.6, S.summer, [0, 0, 0, .45, 1, .8, .1], ['#7aa04c', '#66904a', '#a88a4a'], ['#8a9060', '#8a7c58', '#8a6a4a'], ['#f2c21c', '#f2c21c', '#d0a030'], ['#c0982c', '#b88a28', '#6a4a2c']),
  sp('snakeroot', 0, 1.9, 1.5, S.summer, [0, 0, 0, .05, .7, 1, .8], ['#78a650', '#5c8c42', '#a8984e'], G, W, W),
  sp('creeper', 0, .32, 2.2, S.summer, none, ['#a08a4c', '#547f3a', '#96382c'], ['#a0704c', '#906a4c', '#a04038'], W, ['#8a6a4c', '#86684c', '#7c5a44']),
  sp('ladyfern', 0, 1.5, 2.6, S.fern, none, ['#8fba54', '#76a048', '#bba85a'], ['#a0a060', '#94945a', '#a08850'], G, G),
  sp('bracken', 0, 1.9, 2.8, S.fern, none, ['#93b85a', '#789a48', '#b3743a'], ['#a8b06c', '#98a05c', '#a8743c'], G, G),
  sp('burdock', 0, 1.1, 2.6, [.45, .8, 1, 1, 1, .95, .6], [0, 0, 0, .45, .9, .6, .15], ['#6f9c58', '#5c8a4c', '#8a8650'], ['#a08a70', '#8c8460', '#8a6a4c'], ['#a45c9c', '#a45c9c', '#9a7a68'], R, { stalk: .4 }),
  sp('thistle', 0, 1.6, 1.4, S.all, [0, 0, .2, .7, .9, .5, .1], ['#7a9c62', '#6c8c58', '#8a7a5c'], ['#8a9a6c', '#87946a', '#8a7a5c'], ['#b85aa8', '#b85aa8', '#d8d0c0'], R, { stalk: .45 }),
  sp('mullein', 0, 1.6, 1.4, S.all, [0, 0, .15, .5, .5, .2, 0], ['#a4b494', '#9cac88', '#a8a888'], ['#a8b090', '#a4a884', '#a09878'], Y, Y, { stalk: .3, gloss: 0 }),
  sp('chicory', 0, 1.8, 1.2, S.summer, [0, 0, .2, .8, .9, .7, .3], ['#74a04c', '#688e4a', '#94844c'], ['#7f8f5c', '#7c8058', '#80684a'], ['#7a94e0', '#7a94e0', '#7a94e0'], ['#5a74c0', '#5a74c0', '#5a74c0'], { stalk: .75, later: 1 }),
  sp('qal', 0, 1.9, 1.4, S.summer, [0, 0, .25, .9, 1, .8, .3], ['#78a24e', '#6a9248', '#9a8a4c'], G, W, W, { stalk: .7, later: 1 }),
  sp('oxeye', 0, 1.3, 1.1, S.all, [0, .5, 1, .6, .2, .1, 0], ['#5f9040', '#558240', '#857a48'], G, W, Y, { stalk: .85, later: 1 }),
];
SPECIES.forEach((s, i) => s.id = i);
const ID = Object.fromEntries(SPECIES.map(s => [s.name, s.id]));
const buildPlant = (name, q) => { const g = new Geo(q, 1000 + ID[name] * 77); B[name](g); return g; };
// what upright plants look like from afar: 16 quads, unit size, scaled by the species' h and w. Umbrellas for mayapple and trillium, arching fronds for ferns, big low leaves for burdock, a leafy tuft for the rest.
function buildFar(name) { const g = new Geo(1, 5 + ID[name]); g.far = 1; const F = name === 'ladyfern' || name === 'bracken', U = name === 'mayapple' || name === 'trillium', D = name === 'burdock' || name === 'mullein' || name === 'thistle'; g.flex = .5;
  const L = (p, az, el, len, w, z, bend = .6) => { g.organ([0, 0], g.r()); g.leaf(SH.broad, { p, az, el, len, w, bend, ao0: .3 + z * .4, ao1: .45 + z * .55 }); };
  if (U) for (let s = 0; s < 4; s++) { const a = s * 1.7, d = s ? .3 : .06, z = [1, .85, .92, .76][s]; for (let k = 0; k < 4; k++) L([cos(a) * d, sin(a) * d, z], a + k * 1.571, -.1, .185, 1.25, .95, .7); }
  else if (F) for (let i = 0; i < 16; i++) { const a = i * 2.4, o = i % 2; L([cos(a) * .03 + (o ? cos(a) * .2 : 0), sin(a) * .03 + (o ? sin(a) * .2 : 0), o ? .55 : .05], a, o ? .3 : 1.0, (o ? .3 : .5) * g.R(.8, 1.1), .38, o ? .9 : .5, 1.2); }
  else for (let i = 0; i < 13; i++) { const a = i * 2.4, d = Math.sqrt((i + .5) / 13) * (D ? .22 : .3), z = D ? .1 + .5 * (i % 3) / 3 : (1 - i / 13) * .8 + .12; L([cos(a) * d, sin(a) * d, z * .85], a + g.R(-.5, .5), D ? .5 : g.R(0, .6), (D ? .42 : .3) * g.R(.75, 1.15), D ? .85 : .95, z); }
  if (!U && !F) for (let i = 0; i < 3; i++) { const a = i * 1.9, d = i * .1; g.organ([0, 0], (i + .5) / 3); g.flex = .8; g.leaf(SH.broad, { p: [cos(a) * d - .05, sin(a) * d, 1.02 - i * .05], az: a, el: .15, len: .1, w: 1.3, part: 2, kind: 5 }); }
  return g; }

/* ============ Low plant drawing ============================================================================================= */
// Shaders for the low plants: PLANT (instanced geometry), BAKE (renders mats from above once at start) and CARPET (that picture laid on the ground, dissolved leaf by leaf).
const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DArray;
`;
const VEIN = /* glsl */`
// brightness and paleness of a leaf at (u across -1..1, v along 0..1). x: tone multiplier, y: pale vein amount
vec2 leafDetail(vec2 uv, float kind, float rnd, float px){ float u=uv.x, v=uv.y, au=abs(u), t=1., pale=0.; int k=int(kind+.5); float w=max(px*1.4,.03);
  if(k==0||k==7||k==8||k==11){ float mid=1.-smoothstep(w*.6,w*1.6,au); float f=fract((v-au*.28)*(k==8?11.:6.5)+rnd); float lw=clamp(px*5.,.10,.5); float lat=(1.-smoothstep(0.,lw,min(f,1.-f)))*(1.-smoothstep(.05,.16,px)); float bulge=sin(f*3.1416); t=mix(k==11?.84:.92,1.08,bulge)*(1.-.14*au*au); pale=max(mid*.9,lat*(k==11?.75:.5)); if(k==7){ vec2 q=vec2(au*2.2,v*5.); float s=vn(q*1.6+rnd*30.); pale=max(pale,smoothstep(.62,.74,s)*.7); } }
  else if(k==1){ float f=abs(fract(u*2.5+.5)-.5)*2.; t=.92+.16*(1.-f)*(1.-smoothstep(.1,.35,px)); pale=(1.-smoothstep(0.,.25,1.-f))*.22*(1.-smoothstep(.1,.3,px)); }
  else if(k==2){ float ch=v-.5+au*.22; pale=(smoothstep(-.12,-.03,ch)*(1.-smoothstep(.02,.1,ch)))*.62+(1.-smoothstep(w*.4,w,au))*.3; t=1.-.1*au; }
  else if(k==3){ t=.95+.12*vn(vec2(u*9.,v*30.)+rnd*50.)*(1.-smoothstep(.1,.4,px)); pale=(1.-smoothstep(w,w*3.,au))*.35+.1; }
  else if(k==4){ pale=(1.-smoothstep(w*.7,w*2.,au))*.6; t=1.; }
  else if(k==5){ t=mix(.86,1.05,v)*(1.-.10*smoothstep(.3,1.,abs(fract(u*2.)-.5)*2.)); }
  else if(k==6){ float q=vn(uv*7.+rnd*90.); t=mix(.86,.30+.9*smoothstep(.25,.6,q),1.-smoothstep(.2,.7,px)); }
  else if(k==9){ t=.6+.7*vn(vec2(u*4.,v*26.)+rnd*9.); }
  return vec2(t,pale); }
`;
// teeth, comb-cut fern leaflets, ragged moss rims and lacy flower heads, cut from the leaf's own coordinates (close detail step only)
const CUT = /* glsl */`
bool cutAway(vec2 uv, float kind, float rnd, float px){ int k=int(kind+.5); float au=abs(uv.x), f=1.-smoothstep(.10,.45,px);
  if(k==0||k==7) return au>1.-f*.16*fract(uv.y*9.+rnd); if(k==8) return au>1.-f*.8*smoothstep(.15,1.,abs(fract((uv.y-au*.22)*8.)*2.-1.)); if(k==10) return length(uv)>.72+.30*vn(uv*6.+rnd*20.); if(k==6) return length(uv)>.35+.75*vn(uv*4.5+rnd*40.)||f>.3&&vn(uv*7.+rnd*90.)<.30; return false; }
`;
const SPEC = /* glsl */`
uniform highp sampler2D uSpec; // per species: 0 leaf now, 1 stem, 2 flower, 3 accent, 4 (h,w,grow,bloom), 5 (gloss,mat,tolerance,swap distance), 6 leaf when old
vec3 dusty(vec3 c, float wear, float n){ float l=dot(c,vec3(.3,.6,.1)); float k=smoothstep(.05,.5,wear)*(.15+.5*n); return mix(c,vec3(1.32,1.24,.50)*l*1.12+vec3(.012,.009,.004),k); } // trodden leaves: yellower, paler, soil on them
vec4 spec(float id, int c){ return texelFetch(uSpec,ivec2(c,int(id+.5)),0); }
`;
// Work done once per plant: a small off-screen pass writes ground, wind, light and size for each plant in the list. uPl holds 4 texels per plant: (x,y,turn,size) (seed,code,packed,cover) (lean xy,-,-).
const PLANT_REC = /* glsl */`
uniform highp sampler2D uPl; // code = species + 64 far shape + 128 mat; packed = wear, patch tone, density as three bytes
struct Rec { vec4 a; float seed, wear, tone, den, can; int id; bool far, mat; };
Rec rec(int s, out ivec2 px){ px=ivec2((s&127)*4,s>>7); Rec r; r.a=texelFetch(uPl,px,0); vec4 b=texelFetch(uPl,px+ivec2(1,0),0); int c=int(b.y+.5), k=int(b.z+.5); r.seed=b.x; r.id=c&63; r.far=(c&64)!=0; r.mat=(c&128)!=0; r.wear=float(k>>16)/255.; r.tone=float((k>>8)&255)/255.; r.den=float(k&255)/255.; r.can=b.w; return r; }
`;
const PREP_FRAG = /* glsl */`
uniform vec4 uLod; uniform int uN; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); int s=q.y*128+q.x; o0=o1=o2=vec4(0); if(s>=uN) return; ivec2 px; Rec r=rec(s,px); vec2 p=r.a.xy, lean=texelFetch(uPl,px+ivec2(2,0),0).xy; vec4 q4=spec(float(r.id),4);
  float gz=fH(p); vec2 sl=(vec2(fH(p+vec2(.6,0)),fH(p+vec2(0,.6)))-vec2(fH(p-vec2(.6,0)),fH(p-vec2(0,.6))))/1.2;
  vec2 dc=p-vec2(uCam.x,-uCam.z); float up=uCam.y-gz, d=length(vec3(dc,up)); float sw=(r.mat?uLod.x:uLod.y)*spec(float(r.id),5).w*(.8+.4*fract(r.seed*13.7)), lod=r.mat?1.:r.far?smoothstep(sw*.82,sw,d):1.-smoothstep(sw,sw*1.12,d);
  float reach=(r.mat?uLod.z:uLod.w)*mix(1.,.28,pow(r.seed,.55)), fade=1.-smoothstep(reach*.72,reach,length(dc)), grow=q4.z, size=mix(.55,1.,grow)*smoothstep(r.seed*.55,r.seed*.55+.25,grow+.001);
  float e=length(vec2(max(length(dc)-.2*q4.y*r.a.w,0.),max(up-q4.x*r.a.w,0.))); fade*=smoothstep(.8,1.6,e); // keep leaves off the lens
  float k=size*fade*lod; o0=vec4(gz-uCam.y,sl,r.a.w*k*(r.mat?1.-.38*smoothstep(.12,.5,r.wear):1.));
  vec2 w=windAt(p); o1=vec4(w,lean); float b=r.mat?.45:.4*q4.y*r.a.w, z=gz; vec4 dp=vec4(1); if(r.can>.01) dp=vec4(dapple(p+vec2(b,0),z,r.can),dapple(p-vec2(b,0),z,r.can),dapple(p+vec2(0,b),z,r.can),dapple(p-vec2(0,b),z,r.can)); dp*=sunVis(p,z);
  o2=vec4(dot(dp,vec4(.25)),(dp.x-dp.y)/(2.*b),(dp.z-dp.w)/(2.*b),k); }
`;
// One draw for every plant: an instance is a cluster of 16 leaf quads (64 vertices) read from the shape texture.
const PLANT_VERT = /* glsl */`
precision highp int;
attribute vec4 iK; // plant number, first vertex, share of leaves kept, leaf growth to make up for it
uniform highp sampler2D uGeo, uR0, uR1, uR2;
varying vec3 vW, vN, vC, vT; varying vec2 vUV; varying vec4 vI; varying vec2 vG;
vec2 unoct8(float f){ return vec2(floor(f/4096.),mod(f,4096.))/4095.*2.-1.; }
void main(){ int vi=int(iK.y)+gl_VertexID, si=int(iK.x); ivec2 gp=ivec2((vi&511)*4,vi>>9), px; vec4 g0=texelFetch(uGeo,gp,0), g1=texelFetch(uGeo,gp+ivec2(1,0),0), g2=texelFetch(uGeo,gp+ivec2(2,0),0), g3=texelFetch(uGeo,gp+ivec2(3,0),0);
  Rec I=rec(si,px); ivec2 rp=ivec2(si&127,si>>7); vec4 R0=texelFetch(uR0,rp,0); gl_Position=vec4(2.,2.,2.,1.); vW=vN=vC=vT=vec3(0); vUV=g3.xy; vI=vec4(0); vG=vec2(0); if(R0.w<.004) return;
  vec4 R1=texelFetch(uR1,rp,0), R2=texelFetch(uR2,rp,0); int pk=int(g3.z+.5), pt=pk&3; float part=float(pt), kind=float(pk>>2), s=I.a.w, r=fract(g2.z+I.seed*7.31), id=float(I.id); bool mat=I.mat;
  float ca=cos(I.a.z), sa=sin(I.a.z); mat2 R=mat2(ca,sa,-sa,ca); vec3 f=vec3(1); if(I.far){ vec4 q4=spec(id,4); f=q4.yyx; }
  vec3 P=g0.xyz*f, A=g1.xyz*f; vec2 rr=R*(g2.xy*f.xy)*s; float wear=mat?clamp(I.wear-dot(R1.zw,rr)*.55,0.,1.):I.wear;
  // which leaves are there: thinned by trampling and with distance leaf by leaf, petals by season
  float F=iK.z, k=smoothstep(g3.w,g3.w+.12,F*1.15); vec4 c0=spec(id,pt); // c0.w: leaf row gloss, stem row tolerance, flower row bloom
  if(mat){ float tol=spec(id,1).w, cov=1.15*(1.-smoothstep(tol-.45,tol+.02,wear))*smoothstep(.0,.42,I.den+.12); k*=smoothstep(r*.92,r*.92+.14,cov); } else k*=1.-smoothstep(.5,.8,wear);
  bool petal=(pt==2&&abs(kind-9.)>.5)||(pt==3&&abs(kind-9.)<.5); if(petal) k*=smoothstep(0.,.12,spec(id,2).w-r*.98);
  if(k<.02) return; k*=pt==1?1.:iK.w;
  P=A+(P-A)*k; float crush=mat?1.-.5*smoothstep(.2,.65,I.wear):1.-.35*smoothstep(.15,.5,I.wear); float S=R0.w; P.xy=R*P.xy*S+rr*(1.-R2.w); P.z*=S*crush; // plants shrink towards their own roots
  vec3 n=vec3(unoct8(g0.w),0.); n.z=1.-abs(n.x)-abs(n.y); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.); n=normalize(n); n.xy=R*n.xy;
  float h=max(P.z,0.), fx=g2.w; vec2 w=R1.xy, off=w*fx*h*(mat?.55:.26*h)+R1.zw*h*.45*(mat?1.:.7); float fl=sin(uTime*(5.+4.*r)+r*40.+rr.x*3.)*length(w)*fx*.05*length(g0.xyz-g1.xyz);
  P.xy+=off; if(h>.02){ P.z-=dot(off,off)/max(h*2.,.05); n.xy+=off*.5/max(h,.1); } P.z+=fl; n.z+=fl*3.; vec2 at=mat?rr:vec2(0); 
  float gz=R0.x+uCam.y+dot(R0.yz,at); vec2 xy=I.a.xy+P.xy; vW=vec3(xy.x,gz+P.z,-xy.y); vN=normalize(vec3(n.x,n.z,-n.y)+1e-4);
  // colour: species, patch of ground, plant, leaf
  vec3 c=c0.rgb; float r2=fract(g2.z*17.3+I.seed*3.1), age=0.;
  if(pt==0){ vec3 old=spec(id,6).rgb; float al=mix(.88,.62,smoothstep(.55,1.,uSeason)); age=smoothstep(al,al+.22,r2+.10*wear+(g1.w<.45?.08:0.)); c=mix(c,old,age*.75); c*=mix(vec3(.86,.92,.94),vec3(1.20,1.06,.90),I.tone); c*=mix(vec3(.66,.74,.82),vec3(1.26,1.18,1.04),fract(r2*5.7)); c*=mix(.84,1.12,fract(I.seed*5.13)); }
  else c*=.85+.3*r2;
  if(pt<2) c=dusty(c,wear*(mat?.7:.4),fract(r*3.7));
  vC=c; bool thin=pt==0||pt==2; vT=thin?c*(pt==0?vec3(1.35,1.45,.45):vec3(.45)):c*.1;
  float ao=mix(g1.w,1.,mat?.45:.3), sh=clamp(R2.x+dot(R2.yz,xy-I.a.xy),0.,1.)*mix(.3,1.,smoothstep(.1,.75,g1.w)); // leaves above shade the ones below
  vI=vec4(kind,r,ao*mix(1.,.86,I.can),sh); vG=vec2(pt==0?c0.w:1.,I.can); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }
`;
// light under trees is green and warm from the leaves overhead, not blue sky
const SHADE = /* glsl */`
vec3 plantLight(vec3 c, vec3 t, vec3 n, vec3 wp, float ao, float sh, float can, float gloss){ vec3 col=leafLight(c,t,n,wp,ao,sh); col+=c*ao*(uSkyCol.g*(.30+.70*can))*vec3(.62,.58,.14)*(.6+.4*n.y)*(1.-.8*max(uSnow,uFrost*.5)); if(gloss>1.){ vec3 h=normalize(normalize(uCam-wp)+uSunDir); float q=max(dot(n,h),0.); col+=(uSunCol*pow(q,40.)*.16*sh+uSkyCol*pow(1.-abs(dot(n,normalize(uCam-wp))),3.)*.10)*(gloss-1.)*ao; } return col; }
`;
const PLANT_FRAG = /* glsl */`
varying vec3 vW, vN, vC, vT; varying vec2 vUV; varying vec4 vI; varying vec2 vG;
void main(){ vec3 v=normalize(uCam-vW), n=normalize(vN); if(dot(n,v)<0.) n=-n; float px=fwidth(vUV.x);
  #ifdef CLOSE
  if(cutAway(vUV,vI.x,vI.y,px)) discard;
  #endif
  #ifdef LITE
  { float au=abs(vUV.x), mid=1.-smoothstep(px*.8,px*2.,au); vec3 c=vC*(1.08-.2*au*au); c*=1.+.35*mid*step(vI.x,8.5)*step(px,.5); if(vI.x>5.5&&vI.x<6.5||vI.x>8.5&&vI.x<10.5) c*=.62+.75*h12(floor(vUV*7.+vI.y*40.));
    gl_FragColor=vec4(airFog(plantLight(c,vT,n,vW,vI.z,vI.w,vG.y,vG.x),vW),1.); }
  #else
  if(vI.x>9.5&&vI.x<10.5){ float g=vn(vW.xz*38.)*.55+vn(vW.xz*110.)*.45; float dd=length(uCam-vW); g=mix(.5,g,1.-smoothstep(8.,30.,dd)); n=normalize(n+vec3(vn(vW.xz*70.)-.5,0.,vn(vW.zx*70.+9.)-.5)*.9*(1.-smoothstep(6.,24.,dd))); vec3 c=weather(vC*mix(.45,1.35,g),n.y); vec3 col=c*(uSunCol*max(0.,(dot(n,uSunDir)+.2)/1.2)*vI.w*.8+mix(uBounceCol,uSkyCol,n.y*.5+.5)*vI.z)+c*vec3(1.1,1.2,.5)*pow(1.-max(dot(n,v),0.),3.)*uSunCol*vI.w*.35;
    gl_FragColor=vec4(airFog(col,vW),1.); }
  else { vec2 dt=leafDetail(vUV,vI.x,vI.y,px); vec3 c=vC*dt.x; c=mix(c,vC*vec3(1.45,1.35,1.25)+.012,dt.y*.55);
    if(vI.x<.5||vI.x>1.5&&(vI.x<8.5||vI.x>10.5)&&abs(vI.x-5.)>.5) { float m=vn(vUV*vec2(3.,5.)+vI.y*60.); c*=.86+.28*m; c=mix(c,vec3(.16,.10,.045),smoothstep(.80,.88,m)*step(.6,vI.y)*.7); } // blotches, a few brown bites
    vec3 col=plantLight(c,vT*(1.-.35*dt.y),n,vW,vI.z,vI.w,vG.y,vG.x); if(vG.x<.5) col+=c*pow(1.-max(dot(n,v),0.),2.5)*(uSkyCol+uSunCol*vI.w*.3)*.5; // down on mullein
    gl_FragColor=vec4(airFog(col,vW),1.); }
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const BAKE_VERT = /* glsl */`
attribute vec4 aRoot, aM; attribute vec2 aUV; attribute vec4 iA; varying vec3 vN; varying vec2 vUV; varying vec4 vM; uniform float uTile;
void main(){ float ca=cos(iA.z),sa=sin(iA.z); mat2 R=mat2(ca,sa,-sa,ca); vec3 p=position*iA.w; p.xy=R*p.xy+iA.xy; vN=vec3(R*normal.xy,normal.z); vUV=aUV; vM=vec4(aM.x,aM.y,fract(aM.z+iA.z*1.37),aRoot.z); gl_Position=vec4(p.xy/uTile*2.-1.,.5-p.z,1.); }
`;
const BAKE_FRAG = /* glsl */`
uniform float uMode; varying vec3 vN; varying vec2 vUV; varying vec4 vM;
void main(){ vec3 n=normalize(vN); if(cutAway(vUV,vM.y,vM.z,fwidth(vUV.x))) discard; if(n.z<0.) n=-n; vec2 d=leafDetail(vUV,vM.y,vM.z,fwidth(vUV.x)); if(uMode<.5) gl_FragColor=vec4(n.xy*.5+.5,(d.x+d.y*.4)*.6,1.); else gl_FragColor=vec4(vM.z,step(1.5,vM.x)*step(vM.x,2.5),step(.5,vM.x)*step(vM.x,1.5),vM.w); }
`;
const CARPET_VERT = /* glsl */`
attribute vec4 iT; // corner x, y, cell size, layer
varying vec3 vW; varying vec2 vP; varying vec4 vF; varying vec4 vK; varying vec3 vFar; varying vec3 vNg; flat varying float vS; varying float vSun;
void main(){ vec2 P=iT.xy+position.xy*iT.z; vS=iT.w; Fld f=fld(P); float r[11]; communities(f,r); vec4 k; float moss; float cov=matCover(f,r,P,k,moss); vK=k; vF=vec4(f.wear,f.canopy,cov,moss);
  vFar=coverColorR(r,P); vNg=fN(P); vec3 W=vec3(P.x,f.h,-P.y); float d=length(W-uCam); W.y+=mix(.018,.085,vS)*mix(1.,.5,smoothstep(.2,.6,f.wear))+d*.0012; vSun=sunVis(P,W.y); vW=W; vP=P; gl_Position=projectionMatrix*viewMatrix*vec4(W,1.); }
`;
// how much of the ground the small mats hide, and which kinds: k = clover, knotweed, strawberry, violet. Twin of matWeights() in lowplants.js
const COVER_FN = /* glsl */`
uniform sampler2D uSettled; float settled(vec2 p){ return texture2D(uSettled,p/2048.).r; }
float matCover(Fld f, float r[11], vec2 p, out vec4 k, out float moss){ float land=step(0.,f.wd), w=f.wear, s=settled(p), m=smoothstep(.05,.2,w)*(1.-smoothstep(.55,.8,w)), shade=f.canopy, dry=1.-smoothstep(.7,.85,f.wet), sandy=1.-smoothstep(.22,.5,f.sand);
  k=vec4(m*s*(1.-.5*shade)*1.1+r[10]*.6, smoothstep(.16,.34,w)*(1.-smoothstep(.62,.8,w))*(.6+.4*s)*(1.-.35*shade), m*.45+r[8]*.2+r[9]*.11+r[3]*.03+r[2]*.03, m*(.12+.2*shade)*(1.-.6*smoothstep(.2,.4,w))+r[9]*.27+r[8]*.13+r[10]*.05)*land*dry*sandy*(1.-.97*smoothstep(.4,.7,f.pasture)); // a mown lawn is grass, with a little clover
  moss=smoothstep(.45,.8,shade)*smoothstep(.3,.5,f.wet)*(1.-smoothstep(.3,.6,w))*.5*land; return clamp(max(max(k.x,k.y),max(k.z,k.w))+.35*(k.x+k.y+k.z+k.w-max(max(k.x,k.y),max(k.z,k.w))),0.,1.)*(1.-smoothstep(.5,.78,w)); }
`;
const CARPET_FRAG = /* glsl */`
uniform sampler2DArray uM0, uM1; uniform sampler2D uNz; uniform vec4 uReach; varying vec3 vW; varying vec2 vP; varying vec4 vF; varying vec4 vK; varying vec3 vFar; varying vec3 vNg; flat varying float vS; varying float vSun;
void main(){ float d=length(uCam-vW); if(vF.z<.015&&vF.w<.05||d>uReach.x) discard;
  // the kind that wins here: patches a few feet across with ragged borders. Same noise picture as nz() in lowplants.js
  vec4 n1=texture(uNz,vP*(.16/32.)), n2=texture(uNz,vP*(1.1/32.)+.31), n3=texture(uNz,vP*(3.7/32.)+.7); vec4 nz=smoothstep(.28,.72,n1*.75+.25*n2); vec4 sc=vK*(.05+1.8*nz); if(vS>.5) sc*=vec4(1.,.7,.8,.9); int l=0; float b=sc.x; if(sc.y>b){b=sc.y;l=1;} if(sc.z>b){b=sc.z;l=2;} if(sc.w>b){b=sc.w;l=3;}
  float patchy=smoothstep(.30,.62,n2.y*.5+n3.z*.28+n1.w*.22), track=max(smoothstep(.04,.16,vF.x),.8*smoothstep(.25,.55,vK.x)), cov=clamp(vF.z*mix(1.,1.7,track),0.,1.)*mix(mix(.25,.72,track),1.,patchy)*(1.-.6*smoothstep(.40,.66,vF.x+.34*(n3.x-.5))); cov*=vS>.5?.62:.96; cov*=smoothstep(.76,.90,vNg.y); if(cov<.01&&vF.w<.05) discard; // no flat mat on a steep bank: seen side-on its leaves are only specks
 
  vec2 q=vS>.5?mat2(.8,.6,-.6,.8)*vP/2.7+.37:vP/3.; vec4 a=texture(uM0,vec3(q,float(l))), e=texture(uM1,vec3(q,float(l))); float fw=length(fwidth(q))*512.; float mip=smoothstep(1.5,6.,fw);
  float al=clamp(a.a*(1.+.35*log2(max(fw,1.))),0.,1.); float hs=h12(floor(vP*mix(90.,24.,mip))); float er=texelFetch(uM1,ivec3(ivec2(fract(q)*float(textureSize(uM1,0).x)),l),0).r; er=mix(er,e.r,mip); float id=mix(er,hs,mip*.85);
  float keep=al*smoothstep(-.05,.05,cov*1.08-id)*(1.-smoothstep(uReach.x*.45,uReach.x,d+(hs-.5)*25.));
  float id0=float(l); bool under=false; vec3 n=normalize(vec3((a.x*2.-1.)*1.,.7,-(a.y*2.-1.))); if(vS>.5) n.xz=mat2(.8,-.6,.6,.8)*n.xz; 
  #ifdef MSAA
  float A=clamp((keep-.5)/max(fwidth(keep),.02)+.5,0.,1.); // soft leaf edges through alpha-to-coverage
  #else
  float A=step(.5,keep);
  #endif
  if(A<.08){ A=1.; if(vS>.5) discard; // deep shade between dense leaves, moss on damp bare soil
    float mo=0.; if(vF.w>.05) mo=1.-smoothstep(vF.w*1.05-.04,vF.w*1.05,n1.z*.35+n2.x*.37+.28*n3.w+.02); float un=smoothstep(.40,.62,cov-.18*n3.y+.10*track)*(1.-smoothstep(uReach.x*.3,uReach.x*.6,d)); if(mo>.5) { under=true; id0=11.; } else if(un>.5) under=true; else discard; }
  vec3 c; float ao, sh=vSun*dapple(vP,vW.y,vF.y); vec3 trans=vec3(0);
  if(under&&id0>10.5){ float g=vn(vP*34.)*.6+vn(vP*95.)*.4; c=spec(11.,0).rgb*mix(.4,1.25,g); ao=.8; n=normalize(vec3(vn(vP*50.)-.5,1.,vn(vP*50.+7.)-.5)); }
  else if(under){ vec4 a2=texture(uM0,vec3(q*1.31+.43,float(l))); c=mix(vec3(.040,.032,.018),spec(id0,0).rgb*(.35+.55*a2.z),a2.a*.85); ao=.6; sh*=.32; n=normalize(vec3(a2.x*2.-1.,.8,1.-a2.y*2.)+vec3(fract(a2.z*37.)-.5,0.,.3)); }
  else { c=spec(id0,0).rgb; vec3 old=spec(id0,6).rgb; float r2=fract(er*17.3); c=mix(c,old,smoothstep(mix(.88,.6,smoothstep(.55,1.,uSeason)),1.,r2)*.7*(1.-mip)); float lv=mix(fract(r2*5.7),hs,mip); c*=mix(vec3(.88,.93,.92),vec3(1.30,1.08,.84),clamp(n2.z*.6+n1.x*.7-.15,0.,1.)); c*=mix(vec3(.50,.58,.66),vec3(1.50,1.40,1.20),lv*lv*.6+.4*lv); n=normalize(n+vec3(fract(er*31.7)-.5,0.,fract(er*57.3)-.5)*.9*(1.-.6*mip)); float fl=e.g*step(er*1.5,spec(id0,4).w)*step(.34,n2.w); c=mix(c,spec(id0,2).rgb,fl); c=mix(c,spec(id0,1).rgb,e.b*(1.-mip)); c=dusty(c,vF.x*.7*(1.-fl),n3.x); c*=a.z/.6*mix(.72,1.18,n3.y); trans=c*vec3(1.2,1.3,.45)*(1.-fl); ao=mix(.5,.9,e.a)*mix(.75,1.,vS); sh*=mix(.45,1.,max(vS*.9,smoothstep(.25,.6,n3.y)))*mix(.55,1.,smoothstep(.1,.5,e.a)); }
  // low mounds, so that the mat is not a flat sheet under a low sun
  n.xz+=vec2(n2.y-texture(uNz,(vP+vec2(.35,0))*(1.1/32.)+.31).y,-(n2.y-texture(uNz,(vP+vec2(0,.35))*(1.1/32.)+.31).y))*1.6; n=normalize(n+vNg-vec3(0,1,0)); if(dot(n,normalize(uCam-vW))<.0) n=normalize(n+vec3(0,1.2,0)); vec3 col=plantLight(c,trans,n,vW,ao*mix(1.,.86,vF.y),sh,vF.y,1.);
  float fb=smoothstep(uReach.x*.3,uReach.x*.9,d); col=mix(col,vFar*(uSunCol*max(dot(vNg,uSunDir),0.)*sh+uSkyCol*.8),fb*.7);
  gl_FragColor=vec4(airFog(col,vW),A);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* ============ Low plants ==================================================================================================== */
// Low plants: woodland floor, track and trail margins, pasture weeds and small mats. See the contract for the interface.
// How it works: plants sit in endless hashed world cells, chosen on the CPU from the same Field data the ground uses. All shapes live in one texture, cut into clusters of 16 leaf
// quads, so near and mid plants of every kind go out in one draw (plus one for the closest, with toothed edges). A small off-screen pass works out wind, light and ground once per plant.
// Further off a plant keeps fewer, wider leaves. Under them lies a carpet of the same mats, baked once from their own geometry, on 16 ft tiles only where mats grow.
// Distances in feet from the eye. Full = every leaf is drawn up to here, Swap = thinned to `thin` (mats) or changed for the far shape (plants), cap = most clusters of 32 triangles per frame.
const LEVELS = [
  { matClose: 0, matFull: 3, matSwap: 8, matReach: 27, plantClose: 0, plantFull: 4.5, plantSwap: 12, plantReach: 72, thin: .10, plantThin: .5, carpetReach: 64, carpetNear: 16, layers: 1, cap: 1250, plants: 1536, bake: 256, lite: 1 },
  { matClose: 3, matFull: 4.5, matSwap: 11, matReach: 40, plantClose: 3.5, plantFull: 7, plantSwap: 17, plantReach: 118, thin: .17, plantThin: .6, carpetReach: 100, carpetNear: 24, layers: 2, cap: 4000, plants: 3072, bake: 512, lite: 0 },
  { matClose: 5, matFull: 6, matSwap: 15, matReach: 62, plantClose: 6, plantFull: 9, plantSwap: 24, plantReach: 200, thin: .20, plantThin: .72, carpetReach: 120, carpetNear: 28, layers: 2, cap: 8400, plants: 5120, bake: 512, lite: 0 }];
const Q = { density: 1, only: '' /* test: show one kind everywhere */, laterWeeds: true /* chicory, Queen Anne's lace, oxeye: on settlers' pasture only */ };
const fr = Math.fround, fract = v => v - Math.floor(v), ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const h12 = (x, y) => { let a = fract(x * .1031), b = fract(y * .1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fract((a + b) * c); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h12(i, j) * (1 - u) + h12(i + 1, j) * u) * (1 - v) + (h12(i, j + 1) * (1 - u) + h12(i + 1, j + 1) * u) * v; };
const NS = SPECIES.length, F = 12;

async function create({ scene, env, field, land, renderer, quality = 2 }) {
  const V = LEVELS[Math.max(0, Math.min(2, Math.round(quality)))];
  // --- species table texture ---
  const specData = new Float32Array(NS * 8 * 4), uSpec = { value: new THREE.DataTexture(specData, 8, NS, THREE.RGBAFormat, THREE.FloatType) }; uSpec.value.needsUpdate = true;
  const lin = SPECIES.map(s => s.c.map((p, pi) => p.map(h => { const c = new THREE.Color(h), k = pi === 0 ? (s.mat ? .72 : .62) : pi === 2 ? .85 : .6, l = c.r * .3 + c.g * .6 + c.b * .1, d = pi === 0 ? .1 : 0; return [c.r, c.g, c.b].map((v, i) => (v + (l - v) * d) * k * (pi ? 1 : [1.12, .98, .74][i])); }))), growNow = new Float32Array(NS), bloomNow = new Float32Array(NS); let lastSeason = -1;
  const curve = (a, s) => { const t = Math.min(5.999, Math.max(0, s * 6)), i = Math.floor(t); return a[i] + (a[i + 1] - a[i]) * (t - i); };
  const SWAP = SPECIES.map(p => /fern|bracken/.test(p.name) ? 1.9 : 1); // ferns keep their own shape further out
  const TOL = { knotweed: .82, plantain: .8, rush: .8, clover: .74, dandelion: .72 };
  function season(s) { lastSeason = s; SPECIES.forEach((p, i) => { const put = (c, v) => specData.set(v, (i * 8 + c) * 4); const a = s < .5 ? 0 : 1, k = s < .5 ? ss(0, .55, s) : ss(.62, 1, s); const col = (pi, t = k, b = a) => lin[i][pi][b].map((v, j) => v + (lin[i][pi][b + 1][j] - v) * t);
      for (let pi = 0; pi < 4; pi++) put(pi, [...col(pi), pi === 0 ? p.gloss : pi === 1 ? TOL[p.name] || .66 : pi === 2 ? curve(p.bloom, s) : 1]); growNow[i] = p.later && !Q.laterWeeds ? 0 : curve(p.grow, s); put(4, [p.h, p.w, growNow[i], curve(p.bloom, s)]); put(5, [p.gloss, p.mat, TOL[p.name] || .66, SWAP[i]]); put(6, [...col(0, Math.min(1, .55 + ss(.5, 1, s) * .5), 1), 1]); }); SPECIES.forEach((p, i) => bloomNow[i] = curve(p.bloom, s)); uSpec.value.needsUpdate = true; dirty = true; }
  // --- distance to farms: weeds spread out from pasture and yards along the tracks. land.settled(x,y) 0..1 may override ---
  const SN = 64, SC = 32, setA = new Uint8Array(SN * SN), setK = new Int32Array(SN * SN).fill(1 << 30), uSettled = { value: new THREE.DataTexture(setA, SN, SN, THREE.RedFormat, THREE.UnsignedByteType) }; { const t = uSettled.value; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; }
  let sx = 1e9, sy = 1e9;
  function settle(x, y) { const ci = Math.floor(x / SC / 4) * 4, cj = Math.floor(y / SC / 4) * 4; if (ci === sx && cj === sy) return; sx = ci; sy = cj; const H = 12; // +-384 ft
    for (let j = cj - H; j < cj + H; j++) for (let i = ci - H; i < ci + H; i++) { const k = ((j % SN) + SN) % SN * SN + ((i % SN) + SN) % SN, key = i * 65536 + j | 0; if (setK[k] === key) continue; setK[k] = key; const X = (i + .5) * SC, Y = (j + .5) * SC; let v = 0; if (land.settled) v = land.settled(X, Y); else if (land.pasture) for (let r = 0; r <= 9 && v === 0; r++) { const n = r ? r * 5 : 1; for (let a = 0; a < n; a++) if (land.pasture(X + Math.cos(a / n * 6.283) * r * 40, Y + Math.sin(a / n * 6.283) * r * 40) > .5) { v = 1 - ss(4, 10, r) * .95; break; } } setA[k] = v * 255; }
    uSettled.value.needsUpdate = true; }
  const settledAt = (x, y) => { x = x / SC - .5; y = y / SC - .5; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, g = (a, b) => setA[(b & 63) * SN + (a & 63)] / 255; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
  // --- read the finest Field window on the CPU, same values the shaders see ---
  const fA = field.lv[0].a.image.data, NN = N * N * 4;
  const rd = (x, y, row, ch) => { x = x / 2 - .5; y = y / 2 - .5; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, o = row * NN + ch, k = (a, b) => fA[o + (((b & 255) * N) + (a & 255)) * 4]; return (k(i, j) * (1 - u) + k(i + 1, j) * u) * (1 - v) + (k(i, j + 1) * (1 - u) + k(i + 1, j + 1) * u) * v; };
  const g = { wet: 0, sand: 0, shelter: 0, flow: 0, slope: 0 }, W = new Float32Array(NS); let wear = 0, can = 0, gx = 0, gy = 0;
  // a repeating noise picture (32 waves across, four channels) read by the carpet shader and by the CPU, so that plants and carpet agree on the patches
  const NZ = 256, nzD = new Uint8Array(NZ * NZ * 4); for (let j = 0; j < NZ; j++) for (let i = 0; i < NZ; i++) for (let c = 0; c < 4; c++) { const x = i / 8, y = j / 8, a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const h = (p, q) => h12((p & 31) + c * 57.3, (q & 31) + c * 23.9); nzD[(j * NZ + i) * 4 + c] = 255 * ((h(a, b) * (1 - u) + h(a + 1, b) * u) * (1 - v) + (h(a, b + 1) * (1 - u) + h(a + 1, b + 1) * u) * v); }
  const uNz = { value: new THREE.DataTexture(nzD, NZ, NZ, THREE.RGBAFormat, THREE.UnsignedByteType) }; { const t = uNz.value; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; }
  const nq = (x, y, f, o, c) => nzD[((Math.floor((y * f + o * 32) * 8) & 255) * NZ + (Math.floor((x * f + o * 32) * 8) & 255)) * 4 + c] / 255;
  const nz = (x, y, k) => k < 4 ? nq(x, y, .16, 0, k) * .75 + .25 * nq(x, y, 1.1, .31, k) : vn(x * .16 + 3 + 17 * k, y * .16 + 3 + 17 * k);
  // colony noise for plant kind k, spread `f` per foot, `a..b` where it switches on
  const col = (x, y, k, f, a, b) => ss(a, b, vn(x * f + k * 31.7, y * f + k * 12.3) * .75 + .25 * vn(x * f * 3.1 + k, y * f * 3.1));
  function weights(x, y, mat) { W.fill(0); const wd = rd(x, y, 1, 0); if (wd < 1) return 0; wear = rd(x, y, 1, 3); if (wear > .8) return 0; g.wet = rd(x, y, 0, 1); g.sand = rd(x, y, 0, 2); g.shelter = rd(x, y, 0, 3); g.flow = rd(x, y, 1, 2); can = rd(x, y, 2, 0); const pa = rd(x, y, 2, 1), r = communities(g, wd, 0, can, pa), s = settledAt(x, y), w = wear;
    gx = rd(x + 1, y, 1, 3) - rd(x - 1, y, 1, 3); gy = rd(x, y + 1, 1, 3) - rd(x, y - 1, 1, 3); const m = ss(.05, .2, w) * (1 - ss(.55, .8, w)) * (land?.roads?.any(x, y) ? .22 : 1), dry = (1 - ss(.7, .85, g.wet)) * (1 - ss(.22, .5, g.sand)), wood = r[9], sav = r[8], moist = ss(.3, .5, g.wet);
    if (mat) { const q = k => .05 + 1.8 * ss(.28, .72, nz(x, y, k));
      W[ID.clover] = (m * s * (1 - .5 * can) * 1.1 + pa * .6) * dry * q(0); W[ID.knotweed] = ss(.16, .34, w) * (1 - ss(.62, .8, w)) * (.6 + .4 * s) * (1 - .35 * can) * dry * q(1) * .8;
      W[ID.strawberry] = (m * .45 + sav * .2 + wood * .11 + (r[2] + r[3]) * .03) * dry * q(2); W[ID.violet] = (m * (.12 + .2 * can) * (1 - .6 * ss(.2, .4, w)) + wood * .27 + sav * .13 + pa * .05) * dry * q(3);
      W[ID.plantain] = (ss(.12, .35, w) * (1 - ss(.62, .8, w)) * .28 + pa * .06) * dry * (.4 + nz(x, y, 5)); W[ID.rush] = ss(.15, .3, w) * (1 - ss(.6, .78, w)) * .26 * (.3 + 1.4 * nz(x, y, 6)); W[ID.sedge] = (wood * .3 + sav * .34 + m * .16 * (1 - .5 * s) + r[4] * .02) * (.2 + 1.5 * nz(x, y, 7)) * dry;
      W[ID.dandelion] = (m * s * .16 + pa * .1) * dry; const f = 1 - ss(.15, .4, w); W[ID.ginger] = wood * f * (.3 + .7 * moist) * col(x, y, 9, .11, .56, .66) * .9; W[ID.springbeauty] = (wood * .5 + sav * .15) * f * col(x, y, 10, .1, .4, .6); W[ID.bloodroot] = wood * f * col(x, y, 11, .13, .6, .7) * .6; W[ID.moss] = (ss(.45, .8, can) * moist * .1) * (1 - ss(.3, .6, w)) * (.3 + 1.6 * nz(x, y, 12)); }
    else { const f = 1 - ss(.12, .34, w), edge = ss(.03, .15, w) * (1 - ss(.3, .5, w)), clump = ss(.47, .60, vn(x * .085 + 5, y * .085) * .8 + .2 * vn(x * .4, y * .4)), pw = pa * (.04 + .96 * clump) * (1 - ss(.75, .95, pa)); // ungrazed clumps in pasture
      W[ID.mayapple] = wood * .95 * ss(.5, .72, can) * (1 - ss(.02, .07, w)) * (.4 + .6 * moist) * col(x, y, 12, .055, .57, .62); W[ID.trillium] = wood * f * .10 * (.3 + nz(x, y, 13)); W[ID.waterleaf] = (wood * .8 + sav * .1) * f * (.25 + .75 * moist) * col(x, y, 14, .07, .52, .62);
      W[ID.sunflower] = (sav * .4 + wood * .05 + edge * can * .2) * f * col(x, y, 15, .08, .54, .64); W[ID.snakeroot] = (wood * .4 + sav * .18 + edge * can * .35) * f * col(x, y, 16, .09, .5, .62); W[ID.creeper] = (wood * .24 + sav * .1 + edge * can * .4) * (1 - ss(.12, .32, w)) * col(x, y, 17, .07, .44, .6);
      W[ID.ladyfern] = wood * f * moist * .5 * col(x, y, 18, .07, .5, .62); W[ID.bracken] = (sav * .4 + wood * .2) * f * (.12 + .88 * ss(.3, .6, g.sand)) * (1 - ss(.4, .55, g.wet)) * col(x, y, 19, .05, .56, .62);
      W[ID.burdock] = (edge * s * .05 * (.4 + can) + pw * .05) * dry; W[ID.thistle] = (pw * .30 + edge * s * .05) * dry; W[ID.mullein] = (pw * .06 + edge * s * .035 + pa * .008) * (1 - can) * (1 - ss(.35, .55, g.wet)); const L = Q.laterWeeds && pa > 0 ? ss(0, .3, pa) : 0; // settlers' fields only
      W[ID.chicory] = (edge * .24 * (1 - .7 * can) + pw * .10) * dry * L; W[ID.qal] = (edge * .16 * (1 - .7 * can) + pw * .32) * dry * L; W[ID.oxeye] = (edge * .12 * (1 - .6 * can) + pw * .20 + pa * .012) * dry * L; }
    if (Q.only) { W.fill(0); const s = SPECIES[ID[Q.only]]; if (!!s.mat === !!mat) W[s.id] = .5; } if (pa > .8) for (let i = 0; i < NS; i++) W[i] *= i === ID.clover ? .04 : i === ID.dandelion ? .15 : 0; /* mown lawn */ let t = 0; for (let i = 0; i < NS; i++) t += W[i]; return t; }
  // --- wrap-around tile store: filled once per tile, never grows ---
  const mkLayer = (mat, tile, cell, T) => { const n = tile / cell; return { mat, tile, cell, T, n, key: new Int32Array(T * T * 2).fill(1 << 30), cnt: new Uint8Array(T * T), z: new Float32Array(T * T), d: new Float32Array(T * T * n * n * F) }; };
  const layers = [mkLayer(1, 8, 1, 18), mkLayer(0, 16, 2, 28)];
  function fill(L, ti, tj, k) { const o0 = k * L.n * L.n * F; let c = 0; L.key[k * 2] = ti; L.key[k * 2 + 1] = tj; L.z[k] = rd((ti + .5) * L.tile, (tj + .5) * L.tile, 0, 0);
    for (let b = 0; b < L.n; b++) for (let a = 0; a < L.n; a++) { const ci = ti * L.n + a, cj = tj * L.n + b, s = L.mat ? 0 : 517.3; const h1 = h12(ci + s, cj), h2 = h12(ci + 71.7 + s, cj + 13.1), h3 = h12(ci + 9.2, cj + 157.3 + s), h4 = h12(ci + 33.9 + s, cj + 91.7), x = (ci + .5 + (h1 - .5) * .95) * L.cell, y = (cj + .5 + (h2 - .5) * .95) * L.cell;
      const tot = weights(x, y, L.mat) * Q.density; if (tot < .004) continue; const cap = Math.min(tot, .97); if (h3 > cap) continue; let pick = h12(ci * 1.7 + 5.5, cj * 1.3 + 8.8 + s) * tot / Q.density, sp = 0; for (; sp < NS - 1; sp++) { pick -= W[sp]; if (pick <= 0) break; }
      const o = o0 + c * F, hs = h12(ci + 3.3, cj + 6.6 + s), sc = (.58 + .75 * hs * (.6 + .4 * hs)) * (L.mat ? 1 : 1.04); L.d.set([x, y, h4 * 6.2832, sc, h12(ci + 21.1 + s, cj + 45.4), sp, -gx * .9, -gy * .9, wear, can, L.mat ? Math.min(1, tot) : .5, Math.min(1, Math.max(0, vn(x * .13 + sp * 9.1, y * .13 + sp * 3.7) * .75 + .25 * h1))], o); c++; } L.cnt[k] = c; }
  // --- shapes: every plant in two detail steps and a far shape, as clusters in one texture ---
  const verts = [], shape = lv => SPECIES.map(p => (lv === 2 ? (p.mat ? null : buildFar(p.name)) : lv === 0 && V.lite ? null : buildPlant(p.name, lv))?.pack(verts, p.mat)), SH = [shape(0), shape(1), shape(2)]; const GW = 2048, GH = Math.ceil(verts.length / 4 / GW), gd = new Float32Array(GW * GH * 4); gd.set(verts); verts.length = 0;
  const near = (d, w) => { const t = new THREE.DataTexture(d, w, d.length / 4 / w, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, uGeo = { value: near(gd, GW) };
  const rows = Math.ceil(V.plants / 128), PL = new Float32Array(512 * rows * 4), uPl = { value: near(PL, 512) }; let nP = 0;
  const rt = new THREE.WebGLMultipleRenderTargets(128, rows, 3, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const shared = { ...env, ...field.uniforms, uSpec, uSettled, uPl, uLod: { value: new THREE.Vector4(V.matSwap, V.plantSwap, V.matReach, V.plantReach) } }, head = ENV_GLSL + FIELD_GLSL, side = THREE.DoubleSide, uN = { value: 0 };
  const prep = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { ...shared, uN }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'precision highp float; precision highp int;\n' + head + SPEC + PLANT_REC + PREP_FRAG })), ps = new THREE.Scene(), pc = new THREE.Camera(); prep.frustumCulled = false; ps.add(prep);
  const root = new THREE.Group(); root.name = 'lowplants'; scene.add(root); const index = []; for (let i = 0; i < 16; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  const pack = (name, cap, defines) => { const arr = new Float32Array(cap * 4), ib = new THREE.InstancedBufferAttribute(arr, 4), geo = new THREE.InstancedBufferGeometry(); ib.setUsage(THREE.DynamicDrawUsage); geo.setIndex(index); geo.setAttribute('iK', ib); geo.instanceCount = 0;
    const me = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side, defines, uniforms: { ...shared, uGeo, uR0: { value: rt.texture[0] }, uR1: { value: rt.texture[1] }, uR2: { value: rt.texture[2] } }, vertexShader: ENV_GLSL + SPEC + PLANT_REC + PLANT_VERT, fragmentShader: ENV_GLSL + VEIN + CUT + SHADE + PLANT_FRAG })); me.name = name; me.frustumCulled = false; me.visible = false; root.add(me); return { me, geo, arr, ib, n: 0, cap }; };
  const NEAR = V.lite ? null : pack('close plants', V.cap, { CLOSE: 1 }), MAIN = pack('plants', V.cap, V.lite ? { LITE: 1 } : {}), bins = NEAR ? [NEAR, MAIN] : [MAIN];
  // --- bake the four mats from above ---
  const CARPET = ['clover', 'knotweed', 'strawberry', 'violet'], TILE = 3, B = V.bake; const m0 = new Uint8Array(B * B * 4 * 4), m1 = new Uint8Array(B * B * 4 * 4);
  { const rt = new THREE.WebGLRenderTarget(B, B, { depthBuffer: true }), sc = new THREE.Scene(), cam = new THREE.Camera(), um = { uMode: { value: 0 }, uTile: { value: TILE } }, bm = new THREE.ShaderMaterial({ side, uniforms: um, vertexShader: BAKE_VERT, fragmentShader: ENV_GLSL + VEIN + CUT + BAKE_FRAG, }); Object.assign(um, env);
    const old = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), buf = new Uint8Array(B * B * 4), hit = new Uint8Array(B * B);
    CARPET.forEach((n, li) => { const geo = buildPlant(n, 0).build(), I = [], cnt = { clover: 40, knotweed: 48, strawberry: 30, violet: 32 }[n]; for (let i = 0; i < cnt; i++) { const x = h12(i, li * 9 + 1) * TILE, y = h12(i + 50, li * 9 + 2) * TILE, r = h12(i, li + 77) * 6.283, s = .55 + .55 * h12(i + 9, li); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const X = x + a * TILE, Y = y + b * TILE; if (X > -1 && X < TILE + 1 && Y > -1 && Y < TILE + 1) I.push(X, Y, r, s); } }
      geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(I), 4)); geo.instanceCount = I.length / 4; const me = new THREE.Mesh(geo, bm); me.frustumCulled = false; sc.add(me);
      [m0, m1].forEach((M, mode) => { um.uMode.value = mode; renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, B, B, buf); if (!mode) for (let i = 0; i < hit.length; i++) hit[i] = buf[i * 4 + 3]; for (let i = 0; i < hit.length; i++) if (hit[i] < 128) { buf[i * 4] = 128; buf[i * 4 + 1] = mode ? 0 : 128; buf[i * 4 + 2] = mode ? 0 : 150; buf[i * 4 + 3] = mode ? 150 : 0; } M.set(buf, li * B * B * 4); }); sc.remove(me); geo.dispose(); });
    renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); rt.dispose(); bm.dispose(); }
  const arrTex = d => { const t = new THREE.DataArrayTexture(d, B, B, 4); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const uM0 = { value: arrTex(m0) }, uM1 = { value: arrTex(m1) }, uReach = { value: new THREE.Vector4(V.carpetReach, 0, 0, 0) };
  const aa = !V.lite && !!renderer.getContext().getContextAttributes()?.antialias, cmat = new THREE.ShaderMaterial({ defines: aa ? { MSAA: 1 } : {}, alphaToCoverage: aa, uniforms: { ...shared, uM0, uM1, uNz, uReach }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, vertexShader: head + RULES_GLSL + COVER_GLSL + COVER_FN + CARPET_VERT, fragmentShader: COMMON + head + SPEC + SHADE + CARPET_FRAG });
  // tiles of ground that have mats on them: 1 ft mesh nearby (the ground's own), 2 ft and 4 ft further out
  const CT = 16, CN = 16, cKey = new Int32Array(CN * CN * 2).fill(1 << 30), cHas = new Uint8Array(CN * CN), cZ = new Float32Array(CN * CN), carpet = new THREE.Group(); carpet.name = 'carpet'; scene.add(carpet);
  const grids = [16, 8, 4].map((n, i) => { const v = [], ix = []; for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) v.push(k, j, 0); for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const a = j * (n + 1) + k; ix.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
    const geo = new THREE.InstancedBufferGeometry(), arr = new Float32Array(4 * 2 * 160), ib = new THREE.InstancedBufferAttribute(arr, 4); ib.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex(ix); geo.setAttribute('iT', ib); const me = new THREE.Mesh(geo, cmat); me.frustumCulled = false; me.visible = false; me.renderOrder = 5; me.name = 'carpet ' + CT / n + ' ft'; carpet.add(me); return { me, geo, arr, ib, n: 0, cell: CT / n }; });
  const hasMat = (ti, tj, k) => { cKey[k * 2] = ti; cKey[k * 2 + 1] = tj; cZ[k] = rd((ti + .5) * CT, (tj + .5) * CT, 0, 0); let m = 0; for (let b = 0; b <= 6 && !m; b++) for (let a = 0; a <= 6 && !m; a++) { const x = (ti + a / 6) * CT, y = (tj + b / 6) * CT; W.fill(0); if (weights(x, y, 1) && (Math.max(W[0], W[1], W[2], W[3]) > .07 || W[ID.moss] > .03)) m = 1; } cHas[k] = m; };
  const HI = 7, tiles = []; for (let j = -HI; j <= HI; j++) for (let i = -HI; i <= HI; i++) tiles.push([i, j]); tiles.splice(0, tiles.length, ...tiles.filter(a => Math.hypot(...a) * CT < V.carpetReach + CT * 1.2).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)));
  function lay(x, y, z) { for (const g of grids) g.n = 0; const ci = Math.floor(x / CT), cj = Math.floor(y / CT); for (const [i, j] of tiles) { const ti = ci + i, tj = cj + j, mx = (ti + .5) * CT, my = (tj + .5) * CT, d = Math.max(0, Math.hypot(mx - x, my - y) - CT * .71); if (d > V.carpetReach) continue; const k = ((tj % CN) + CN) % CN * CN + ((ti % CN) + CN) % CN; if (cKey[k * 2] !== ti || cKey[k * 2 + 1] !== tj || !cHas[k]) continue;
      sph.center.set(mx, cZ[k], -my); sph.radius = CT * .8; if (!fru.intersectsSphere(sph)) continue; const g = grids[d < 8 || Math.max(Math.abs(mx - x), Math.abs(my - y)) < V.carpetNear ? 0 : d < 52 ? 1 : 2]; for (let l = 0; l < (d < V.carpetNear * 1.5 ? V.layers : 1); l++) if (g.n < 320) { const o = g.n++ * 4; g.arr[o] = ti * CT; g.arr[o + 1] = tj * CT; g.arr[o + 2] = g.cell; g.arr[o + 3] = l; } }
    for (const g of grids) { g.geo.instanceCount = g.n; g.me.visible = g.n > 0; if (g.n) { g.ib.updateRanges.length = 0; g.ib.addUpdateRange(0, g.n * 4); g.ib.needsUpdate = true; } } }
  // --- each frame: sort visible plants into detail steps ---
  let dirty = true, over = 0; const last = new Float64Array(16), fru = new THREE.Frustum(), M4 = new THREE.Matrix4(), sph = new THREE.Sphere(), src = { a: null, o: 0 };
  const GROW = SPECIES.map(p => /clover|knotweed|strawberry|violet|spring/.test(p.name) ? .36 : /plantain|dandelion|bloodroot|ginger/.test(p.name) ? .12 : .25), put = (b, r, n, F, sp) => { const [first, count] = r, m = Math.min(count, Math.max(1, Math.ceil(count * Math.min(1, F * 1.15)))); if (!count) return; if (NTRI + m > V.cap) { over++; return; } NTRI += m; const a = b.arr; for (let i = 0; i < m; i++) { const o = b.n++ * 4; a[o] = n; a[o + 1] = (first + i) * 64; a[o + 2] = F; a[o + 3] = Math.pow(Math.max(F, .1), -GROW[sp]); } }; let NTRI = 0;
  const plant = (b, g, d, o, mat, far, F, petals = true) => { if (nP >= V.plants) { over++; return; } const n = nP++, q = n * 16, sp = d[o + 5]; for (let i = 0; i < 4; i++) PL[q + i] = d[o + i]; PL[q + 4] = d[o + 4]; PL[q + 5] = sp + (far ? 64 : 0) + (mat ? 128 : 0); PL[q + 6] = (Math.round(d[o + 8] * 255) << 16) + (Math.round(d[o + 11] * 255) << 8) + Math.round(d[o + 10] * 255); PL[q + 7] = d[o + 9]; PL[q + 8] = d[o + 6]; PL[q + 9] = d[o + 7];
    const st = fract(d[o + 4] * 29.3) <= SPECIES[sp].stalk, fl = petals && bloomNow[sp] > .004; put(b, g[0], n, F, sp); if (st) put(b, g[1], n, F, sp); if (fl && (st || !g[1][1])) put(b, g[2], n, F, sp); };
  const order = layers.map(L => { const H = L.T >> 1, r = []; for (let j = -H; j < H; j++) for (let i = -H; i < H; i++) r.push([i, j]); return r.filter(a => Math.hypot(...a) * L.tile < (L.mat ? V.matReach : V.plantReach) + L.tile * 1.5).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); });
  // work out new tiles a few per frame, all round and nearest first, so that walking and turning never stall; everything at once after a jump
  let fx = 1e9, fy = 1e9, fmin = true; function prepare(x, y) { const jump = Math.hypot(x - fx, y - fy) > 40; fx = x; fy = y; const key = Math.floor(x / 8) * 65536 + Math.floor(y / 8); if (key === fkey && !fmin && !jump) return; fkey = key; fmin = false; const t0 = performance.now(), late = () => !jump && performance.now() - t0 > 1.5;
    for (let li = 1; li >= 0; li--) { const L = layers[li], ci = Math.floor(x / L.tile), cj = Math.floor(y / L.tile); for (const [i, j] of order[li]) { const ti = ci + i, tj = cj + j, k = ((tj % L.T) + L.T) % L.T * L.T + ((ti % L.T) + L.T) % L.T; if (L.key[k * 2] === ti && L.key[k * 2 + 1] === tj) continue; if (late()) { fmin = true; return; } fill(L, ti, tj, k); dirty = true; } }
    const ci = Math.floor(x / CT), cj = Math.floor(y / CT); for (const [i, j] of tiles) { const ti = ci + i, tj = cj + j, k = ((tj % CN) + CN) % CN * CN + ((ti % CN) + CN) % CN; if (cKey[k * 2] === ti && cKey[k * 2 + 1] === tj) continue; if (late()) { fmin = true; return; } hasMat(ti, tj, k); dirty = true; } }
  let fkey = NaN; function sort(x, y, camera) { M4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); let ch = dirty; for (let i = 0; i < 16; i++) if (Math.abs(M4.elements[i] - last[i]) > 1e-5) ch = true; if (!ch) return; for (let i = 0; i < 16; i++) last[i] = M4.elements[i]; dirty = false; over = 0; nP = NTRI = 0; fru.setFromProjectionMatrix(M4); for (const b of bins) b.n = 0; const ez = camera.position.y; lay(x, y, ez);
    for (let pass = 0; pass < 3; pass++) { const li = pass === 1 ? 0 : 1, L = layers[li], mat = L.mat, // near plants, mats, then far plants: when the cap is reached the farthest go missing
      R = mat ? V.matReach : V.plantReach, sw = mat ? V.matSwap : V.plantSwap, cl = mat ? V.matClose : V.plantClose, full = mat ? V.matFull : V.plantFull, ci = Math.floor(x / L.tile), cj = Math.floor(y / L.tile);
      for (const [ii, jj] of order[li]) { const ti = ci + ii, tj = cj + jj, mx = (ti + .5) * L.tile, my = (tj + .5) * L.tile; if (Math.hypot(mx - x, my - y) > R + L.tile * .71) continue; const k = ((tj % L.T) + L.T) % L.T * L.T + ((ti % L.T) + L.T) % L.T; if (L.key[k * 2] !== ti || L.key[k * 2 + 1] !== tj) continue; const n = L.cnt[k]; if (!n) continue;
        sph.center.set(mx, L.z[k] + 1, -my); sph.radius = L.tile * .75 + 3; if (!fru.intersectsSphere(sph)) continue; const d = L.d, o0 = k * L.n * L.n * F, up = ez - L.z[k];
        for (let i = 0; i < n; i++) { const o = o0 + i * F, sd = d[o + 4], sp = d[o + 5], dh = Math.hypot(d[o] - x, d[o + 1] - y); if (dh > R * (1 - .72 * Math.pow(sd, .55)) || growNow[sp] < sd * .55 + .002) continue; const di = Math.hypot(dh, up), s = sw * SWAP[sp] * (.8 + .4 * fract(sd * 13.7)), t = Math.min(1, Math.max(0, (di - full) / Math.max(s - full, .1)));
          if (pass < 2 && (mat || di < s * 1.12)) { const c = di < cl * (.8 + .4 * fract(sd * 5.3)); plant(c ? NEAR : MAIN, SH[c ? 0 : 1][sp], d, o, mat, 0, c ? 1 : 1 - (1 - (mat ? V.thin * (di > s ? Math.max(.35, 1 - (di - s) / R) : 1) : V.plantThin)) * t, !mat || di < s * 1.05); } if (pass === 2 && di > s * .82) plant(MAIN, SH[2][sp], d, o, 0, 1, 1); } } }
    uPl.value.needsUpdate = true; uN.value = nP; for (const b of bins) { b.geo.instanceCount = b.n; b.me.visible = b.n > 0; if (b.n) { b.ib.updateRanges.length = 0; b.ib.addUpdateRange(0, b.n * 4); b.ib.needsUpdate = true; } } }
  function light() { if (!nP) return; const old = renderer.getRenderTarget(), ac = renderer.autoClear, r = Math.ceil(nP / 128); renderer.autoClear = false; rt.scissorTest = true; rt.scissor.set(0, 0, 128, r); renderer.setRenderTarget(rt); renderer.render(ps, pc); renderer.setRenderTarget(old); renderer.autoClear = ac; }
  const refresh = () => { layers.forEach(L => L.key.fill(1 << 30)); cKey.fill(1 << 30); setK.fill(1 << 30); sx = fx = 1e9; dirty = true; };
  return { Q, level: V, root, carpet, refresh, // call refresh() after the land, the wear or Q.density changes
    stats: () => ({ plants: nP, left_out: over, triangles: bins.reduce((a, b) => a + b.n * 32, 0) + grids.reduce((a, g) => a + g.n * g.geo.index.count / 3, 0) + 1, draws: bins.filter(b => b.n).length + grids.filter(g => g.n).length + 1, close: NEAR ? NEAR.n * 32 : 0, carpet: grids.map(g => g.n) }),
    update({ x, y, camera }) { if (env.uSeason.value !== lastSeason) season(env.uSeason.value); settle(x, y); prepare(x, y); sort(x, y, camera); light(); },
    dispose() { scene.remove(root, carpet); [...bins, ...grids].forEach(b => b.geo.dispose()); bins.forEach(b => b.me.material.dispose()); cmat.dispose(); prep.geometry.dispose(); prep.material.dispose(); rt.dispose(); [uSpec, uSettled, uM0, uM1, uNz, uGeo, uPl].forEach(u => u.value.dispose()); } };
}

const lowplants = {
__proto__: null,
LEVELS,
Q,
create
};

export { corn, forbs, grass, lowplants, wetland };

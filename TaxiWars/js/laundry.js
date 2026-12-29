/* Taxi Wars: wash on the lines. Clothes lines between the back porches and walls of the tenements, with sheets, shirts and long johns that hang,
   blow in the wind, wrap round whoever falls into them and break the fall. One can hang on a line, swing, and bring it down.
   Sections: 1 numbers; 2 where the lines hang; 3 what hangs on them; 4 the still wash (all lines near and far, moved by the wind in the shader)
   and the light that comes through it;
   5 ropes and cloth that really move (the few lines round the player); 6 what the player can do: touch, pull, ray, near; 7 the part for the game.
   Feet, seconds, pounds; x east, y north, z up. Which yard had which wash is a guess; that Chicago's back porches were strung with it is not. */

/* ---------- 1 numbers ---------- */
const { min, max, abs, floor, ceil, round, sin, cos, sqrt, hypot, PI } = Math;
const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0, s ^= s + Math.imul(s ^ s >>> 7, 61 | s)), ((s ^ s >>> 14) >>> 0) / 4294967296);
const G = 32.2, CLING = .8, PEG = 34, HOOK = .7;                                   // gravity; how much of a body's speed wet cloth takes on; pounds a clothes peg holds; how much of the body hangs on the arm or leg a rope has caught
const ROPE = { weight: .022, stretch: 15000, damp: 5, radius: .019 };     // lb a foot; pull in lb that would stretch it to double; how many times softer it is on the way back
const CELL = 300;                                 // the still wash is drawn in squares of this size
// kind: [name, width, drop, columns, rows, how often, paints]
const LINEN = ['#dcd7ca', '#cfc9b9', '#e4e0d5', '#bfb8a6', '#d3ccba', '#c9c6bd', '#b5ad9a'], WORK = ['#5c6675', '#4a525e', '#7d8590', '#857f71', '#5f5344', '#b9b3a4'], GAY = ['#7e4a42', '#9c7f82', '#7f8b96', '#a5946e', '#87907c', '#cfcabb', '#625560'];
const KINDS = [
  { name: 'sheet', w: 5.6, h: 6.4, nx: 6, ny: 6, often: 34, paint: LINEN, cut: 0 },
  { name: 'shirt', w: 3.1, h: 2.9, nx: 5, ny: 5, often: 22, paint: [...LINEN, ...LINEN, ...WORK], cut: 1 },
  { name: 'long johns', w: 2.1, h: 4.4, nx: 4, ny: 6, often: 11, paint: ['#ddd6c4', '#d8cdb6', '#c2bba8', '#8a4a40', '#cfc8b8'], cut: 2 },
  { name: 'trousers', w: 1.8, h: 3.3, nx: 4, ny: 5, often: 8, paint: WORK, cut: 3 },
  { name: 'dress', w: 2.7, h: 3.7, nx: 5, ny: 5, often: 6, paint: GAY, cut: 4 },
  { name: 'towel', w: 1.7, h: 2.7, nx: 3, ny: 4, often: 13, paint: [...LINEN, '#b9c2c4', '#c7a9a0'], cut: 0 },
  { name: 'stockings', w: 1.0, h: 2.1, nx: 3, ny: 4, often: 8, paint: ['#3b3734', '#57504a', '#cfc8b8', '#7a6a58'], cut: 5 },
  { name: 'quilt', w: 5.8, h: 5.4, nx: 6, ny: 5, often: 1.5, paint: GAY, cut: 6 }];
const SUM = KINDS.reduce((a, k) => a + k.often, 0);

/* ---------- 2 where the lines hang ---------- */
/** All lines of one house. yard = { id, z height of its street, means 0 poor .. 1 rich, walls: from houses.js hooks() }; roofAt(x, y) height of the roof there, -1e9 where the sky is open;
 *  free(x, y) no street, no walk; shift(x, y, nx, ny) how far a porch stands out before the wall at that point. Lines: { a, b ends, old 0..1, pole: { x, y, top } or null } */
function linesOf(yard, roofAt, free, shift, floorAt, thick = 1) {
  const r = rng(yard.id * 11 + 5), poor = 1 - min(1, yard.means / .72), out = [], cross = [], mood = r() + (poor - .5) * .24, most = mood < .34 ? 0 : mood < .78 ? 1 + floor(r() * 2.4) : 3 + floor(r() * 4); let poles = 0;
  for (const W of yard.walls) {
    const ux = (W.b[0] - W.a[0]) / W.l, uy = (W.b[1] - W.a[1]) / W.l, [nx, ny] = W.n, P = (u, v) => [W.a[0] + ux * u + nx * v, W.a[1] + uy * u + ny * v];
    const spots = []; for (const p of W.porch) for (const u of p.z - p.a > 15 ? [p.a + 1.6, (p.a + p.z) / 2 - 1.1, p.z - 1.6] : [p.a + 1.2, p.z - 1.2]) spots.push([u, p.out + .15, 1]); for (let u = 3 + r() * 5; u < W.l - 2.5; u += 8.5 + r() * 5) if (!W.porch.some(p => u > p.a - 4.5 && u < p.z + 4.5)) spots.push([u, .1, 0]);
    for (const [u, v0, porch] of spots) {
      // how far to the next wall
      let t = 0, roof = -1e9; const sl = (r() - .5) * (r() < .4 ? 1.1 : .35), S = v => u + sl * (v - v0); for (let v = v0 + 6; v < 74; v += 1.5) { const [x, y] = P(S(v), v); if (!free(x, y)) break; const z = roofAt(x, y); if (z > -1e8) { t = v; roof = z; break; } } if (t) for (let k = 0; k < 6; k++) { const [x, y] = P(S(t - .25), t - .25); if (roofAt(x, y) > -1e8) t -= .25; else break; }
      const A = P(u, v0), low = yard.z + (W.sills[0] || 0);
      if (t && t - v0 > 11.5) {
        const B0 = P(S(t), t), out_ = shift(B0[0], B0[1], -nx, -ny), B = P(S(t), t - max(.1, out_)); if (t - out_ - v0 < 11) continue;
        W.sills.forEach((s, i) => { const z = yard.z + s + (porch ? 2.7 : .5); if (z > roof - 1.5 || z > yard.z + W.top - .5 || (i === 0 && s < 4.6 && !porch) || r() > .75) return; const gz = floorAt((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); const zb = z + (r() - .5) * (r() < .4 ? 7 : 1.6); if (z < gz + 6 || zb < gz + 6 || zb > roof - 1) return; cross.push({ k: r(), a: [A[0] + ux * (r() - .5), A[1] + uy * (r() - .5), z], b: [B[0] + ux * (r() - .5) * 1.5, B[1] + uy * (r() - .5) * 1.5, zb], old: r(), pole: null, twin: !porch && r() < .5 }); });
      } else if (!t && W.back && poles < 1 && (porch || W.sills.length === 1) && most && r() < (.24 + .45 * poor) * thick) {
        // an open yard: a pole at its far end, as high as the top porch, one line to each floor
        const v = v0 + 19 + r() * 15, [x, y] = P(u, v), gz = floorAt(x, y); if (!free(x, y) || roofAt(x, y) > -1e8) continue; const H = W.sills.map(s => yard.z + s + (porch ? 2.7 : 3.4)); if (!H.length || !H.every(Number.isFinite) || !Number.isFinite(gz)) continue; poles++; const pole = { x, y, z: gz, top: max(...H) + 1.4 }; pole.top += r() * 3; for (const [u2, v2, p2] of spots) { if (abs(u2 - u) > 26) continue; const A2 = P(u2, v2); H.forEach((z, i) => { if (z < gz + 6 || r() > (u2 === u ? .8 : .32 * thick)) return; const a = [...A2, yard.z + W.sills[i] + (p2 ? 2.7 : 3.4)]; out.push({ a, b: [x - nx * .35, y - ny * .35, z - .1 + (r() - .5) * 1.6], old: r(), pole: null, twin: !p2 && r() < .4 }); }); } const first = out.find(l => l.b[0] === x - nx * .35); if (first) first.pole = pole;
        if (!out.some(l => l.pole === pole) && out.length) out[out.length - 1].pole = pole;
      }
    }
  }
  cross.sort((a, b) => a.k - b.k); for (const l of cross.slice(0, thick < 1 ? Math.ceil(most * .6) : most)) out.push(l);
  return out;
}

/* ---------- 3 what hangs on them ---------- */
/** hangs the wash on a line: kind, place along the rope in feet, size, paint, dice */
function load(l, r) {
  const T = l.T = hypot(l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]); l.wash = []; l.sag = T * (.022 + .028 * l.old); if (r() < .22) return; const full = r() < .25 ? .3 : .86; let s = 1.6 + r() * r() * T * .6, end = s + 5 + T * (.12 + .75 * r()), kind = null;
  while (s < T - 3) { if (s > end) { if (r() < .6) break; s += 4 + r() * T * .3; end = s + 4 + r() * T * .3; continue; } if (r() > full) { s += 1.5 + r() * 4; continue; } if (!kind || r() < .55) { let d = r() * SUM; kind = KINDS.find(k => (d -= k.often) < 0) || KINDS[0]; } const k = .9 + r() * .2, w = kind.w * k; if (s + w > T - 1.6) { s += 1; kind = null; continue; } l.wash.push({ kind, s, w, h: kind.h * (.9 + r() * .2), paint: kind.paint[floor(r() * kind.paint.length)], stripe: r() < .11 ? 1 + floor(r() * 2.99) : 0, dice: r() }); s += w + .15 + r() * .7; }
}
/** the rope at rest, t 0..1 */
const ropeAt = (l, t) => [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t, l.a[2] + (l.b[2] - l.a[2]) * t - 4 * l.sag * t * (1 - t)];
/** how far the wind moves a point that hangs d feet below its rope; the shader has the same lines (SWAY) */
const sway = (d, ph, x, y, t, wx, wy) => { const k = d * d * .021 * (1 - .03 * d), g = .55 + .45 * sin(t * .9 + x * .06 + y * .05) + .30 * sin(t * 2.3 + ph * 6.28 + x * .4), f = .11 * d * sin(t * 3.1 + ph * 9. + d * .9); return [wx * k * g + f * wy * .05, wy * k * g - f * wx * .05, (wx * wx + wy * wy) * k * k * g * g * .10]; };
/** the still shape of a piece: column i, row j. A few soft folds between the pegs */
function rest(l, w, i, j) { const K = w.kind, u = i / (K.nx - 1), v = j / (K.ny - 1), T = l.T, p = ropeAt(l, (w.s + w.w * u * (1 - .035 * v)) / T), dx = (l.b[0] - l.a[0]) / T, dy = (l.b[1] - l.a[1]) / T, f = sin(u * 9.4 + w.dice * 30) * .16 * (.25 + v) + sin(u * 4.1 + v * 2 + w.dice * 11) * .12 * v; return [p[0] - dy * f, p[1] + dx * f, p[2] - .02 - w.h * v]; }

/* ---------- 4 the still wash ---------- */
const VERT = `attribute vec4 hang;  // feet below the rope, dice, cut and stripes, 1 = shown
attribute vec2 piece; uniform vec2 uWind; uniform float uTime; varying vec4 vHang; varying vec2 vPiece; varying float vRope; varying vec3 vAt;
vec3 sway(float d, float ph, vec2 p){ float k = d * d * .021 * (1. - .03 * d), g = .55 + .45 * sin(uTime * .9 + p.x * .06 + p.y * .05) + .30 * sin(uTime * 2.3 + ph * 6.28 + p.x * .4), f = .11 * d * sin(uTime * 3.1 + ph * 9. + d * .9); return vec3(uWind.x * k * g + f * uWind.y * .05, uWind.y * k * g - f * uWind.x * .05, dot(uWind, uWind) * k * k * g * g * .10); }`;
const MAIN = `vHang = hang; vPiece = piece; vRope = step(6.5, hang.z); { vec3 at = (modelMatrix * vec4(transformed, 1.)).xyz; float far = distance(at, cameraPosition);
 
 #ifdef SHADE
 if (hang.z > 6.5 && hang.z < 7.5) transformed += normal * .05;
 #else
 if (hang.z > 6.5 && hang.z < 7.5) transformed += normal * max(${ROPE.radius}, far * .00075) * step(far, 330.);           // ropes never get thinner than the eye can hold
 #endif
 if (hang.x > 0.) { vec2 g = vec2(at.x, -at.z); vec3 s = sway(hang.x, hang.y, g); transformed += vec3(s.x, s.z, -s.y);
  #ifndef SHADE
  vec3 al = normalize(cross(vec3(0., 1., 0.), normal) + 1e-6), d1 = (sway(hang.x + .2, hang.y, g) - s) / .2, d2 = (sway(hang.x, hang.y, g + vec2(al.x, -al.z) * .3) - s) / .3, N = cross(vec3(0., -1., 0.) + vec3(d1.x, d1.z, -d1.y), al + vec3(d2.x, d2.z, -d2.y)); vNormal = normalize(normalMatrix * (dot(N, normal) < 0. ? -N : N));
  #endif
 }
 if (hang.w < .5) transformed = vec3(0., -9000., 0.); vAt = (modelMatrix * vec4(transformed, 1.)).xyz; }`;
const FRAG = `varying vec4 vHang; varying vec2 vPiece; varying float vRope; varying vec3 vAt;
/** the outline of each kind of clothes in its square: x across, y down from the rope. > 0 = cloth */
float cloth(int k, vec2 p){ float x = abs(p.x - .5), y = p.y;
 if (k == 1) { float body = .27 - x, neck = max(.10 - x, 0.) * .5; float arm = min(.13 - abs(x - .36 - y * .06), min(y + .02, .84 - y)); float top = y - .02 - neck * .6; return max(min(min(body, 1. - y), top + .02), arm); }           // shirt, by the shoulders, arms down
 if (k == 2) { float leg = min(.17 - abs(x - .19), y), body = min(.36 - x, .46 - y), arm = min(.07 - abs(x - .42 - y * .10), .40 - y); return max(max(leg, body), arm); }                                                     // long johns
 if (k == 3) { return max(min(.36 - x + y * .06, .30 - y), .19 - abs(x - .24 - y * .04)); }                                                                                                                                  // trousers
 if (k == 4) { float skirt = .17 + .30 * smoothstep(.30, 1., y) - x, arm = min(.09 - abs(x - .27 - y * .5), .26 - y); return max(min(skirt, .985 - y + .02 * sin(p.x * 40.)), arm); }                                       // dress
 if (k == 5) { return min(.17 - abs(x - .27) + (y > .82 ? .06 : 0.), 1.); }                                                                                                                                                 // stockings
 return 1.; }
float gLay = 1., gHid = 0.;   // layers of cloth the light has to pass here; how much of the light something behind this cloth holds back
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
/** the small folds that run down from the pegs: how steep they are */
float fold(vec2 q, float d){ return (cos(q.x * 17. + d * 30. + sin(q.y * 5. + d * 9.) * 1.6) * .6 + cos(q.x * 31. + d * 70. - q.y * 3.) * .4) * (1. - .4 * q.y); }
/** layers of cloth at q. A sheet has hems, some a seam down the middle (a worn sheet was cut there and sewn together the other way round), a patch, or hang doubled over the rope */
float layers(int k, vec2 q, float d){ float a = fract(d * 7.13), b = fract(d * 13.7), c = fract(d * 29.3), e = fwidth(q.x) + 1e-5, ey = fwidth(q.y) + 1e-5, f = fold(q, d);
 float n = .80 + .34 * vn(q * vec2(4., 5.) + d * 40.) + .16 * vn(q * vec2(15., 19.) + d * 90.), close = smoothstep(.0016, .0005, max(e, ey)), mid = smoothstep(.007, .002, max(e, ey));
 if (close > 0.) { float ty = floor(q.y * 520.), tx = floor(q.x * 460.); n += close * ((h1(vec2(ty, d * 60.)) - .5) * .8 * vn(vec2(q.x * 9., ty * 3.)) + (h1(vec2(tx, d * 80.)) - .5) * .6 * vn(vec2(tx * 3., q.y * 8.))); }           // thick and thin threads
 n += mid * .5 * (vn(vec2(q.x * 5. + d * 70., q.y * 130.)) + vn(vec2(q.x * 120., q.y * 6. + d * 50.)) - 1.) * .55;
 if (k == 0) { float side = min(q.x, 1. - q.x), low = 1. - q.y; n -= .34 * a * exp(-dot((q - .5) * vec2(2.7, 2.1), (q - .5) * vec2(2.7, 2.1)) * 2.); n += 1.5 * (1. - smoothstep(.005, .005 + e, side)) + 2. * (1. - smoothstep(.013, .013 + ey, low)); n += .9 * (1. - smoothstep(.03 + .03 * b, .034 + .03 * b + ey, q.y + .006 * sin(q.x * 9. + d * 50.)));
  if (b < .24) { float l = .76 + .16 * c + .012 * sin(q.x * 5. + d * 20.); n += (1. - smoothstep(l, l + ey, q.y)) * (1. + 1.4 * smoothstep(l - .015 - ey, l - .015, q.y)); }
  else if (b > .78) n += 1.6 * (1. - smoothstep(.004, .004 + e, abs(q.x - .5 - .004 * sin(q.y * 7.))));
  if (c > .84) { vec2 g = abs(q - vec2(.28 + .44 * a, .42 + .36 * b)); float r = max(g.x - .075, g.y - .065); n += (1. - smoothstep(0., e, r)) * (.7 + .5 * smoothstep(-.010 - e, -.010, r)); } }
 else if (k == 1) { float x = abs(q.x - .5); n = n * 1.65 + 1.2 * (1. - smoothstep(.022, .022 + e, x)) + 1.5 * smoothstep(.10 + ey, .10, q.y) * step(x, .2) + 1.2 * (1. - smoothstep(.006, .006 + e, abs(x - .27))); }
 else if (k == 2) n = n * 2. + 1.2 * (1. - smoothstep(.012, .012 + e, abs(q.x - .5)));
 else if (k == 4) n = n * 1.7 + 1.4 * (1. - smoothstep(.012, .012 + ey, abs(q.y - .31)));
 else n *= k == 3 ? 4. : k == 5 ? 2.2 : 5.;
 return max(.45, n) * sqrt(1. + 1.7 * f * f); }`;
const PAINT = `{ int k = int(floor(vHang.z + .01)); float st = fract(vHang.z + .01) * 10.; if (k < 7) { if (cloth(k, vPiece) < 0.) discard; vec2 q = vPiece; vec3 c = diffuseColor.rgb; gLay = layers(k, q, vHang.y);
  if (k == 6) { vec2 g = floor(q * vec2(6., 6.)); float a = fract(sin(dot(g, vec2(12.98, 78.2)) + vHang.y * 40.) * 43758.5); c = mix(c, vec3(.80, .76, .66), step(.5, fract((g.x + g.y) * .5)) * .75) * (.65 + .55 * a); }
  else if (st > 2.5) c *= 1. - .42 * smoothstep(.42, .5, abs(fract(q.x * 9.) - .5)) - .35 * smoothstep(.42, .5, abs(fract(q.y * 9.) - .5));
  else if (st > 1.5) c = mix(c, vec3(.16, .22, .34), smoothstep(.36, .40, abs(fract(q.x * 14.) - .5)) * .7);
  else if (st > .5) c = mix(c, vec3(.45, .12, .10), (smoothstep(.02, .0, abs(q.y - .93)) + smoothstep(.015, .0, abs(q.y - .88))) * .8);
  float hem = k == 0 ? smoothstep(.022, .012, min(min(q.x, 1. - q.x), 1. - q.y)) : 0.; c *= 1. - .10 * hem; c *= .93 + .07 * sin(q.x * 60. + vHang.y * 20. + sin(q.y * 7.) * 2.) * exp(-q.y * 3.); float di = fract(vHang.y * 17.3), sp = sin(q.x * 11. + vHang.y * 50.) * sin(q.y * 9. + vHang.y * 31.) + .6 * sin(q.x * 23. - q.y * 17. + vHang.y * 9.); c *= mix(vec3(1.), vec3(.80, .75, .64), di * .45); c *= 1. - .07 * smoothstep(.55, 1.2, sp) * step(.35, di); diffuseColor.rgb = c; } }`;
const SHADE_N = 1024, SHADE_R = 44;               // the picture of what hangs before the moon: dots, and feet to each side of the viewer
const NORMAL = `if (vRope < .5) { float a = fold(vPiece, vHang.y) * .17; vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); vec2 dx = vec2(dFdx(vPiece.x), dFdy(vPiece.x)); vec3 along = normalize(px * dx.x + py * dx.y + 1e-9); normal = normalize(normal + along * a); }
#ifdef WASH_SHADE
 if (uShadeOn > 0.) { vec3 m = (uShadeM * vec4(vAt, 1.)).xyz * .5 + .5; vec2 e = abs(m.xy - .5); float in_ = smoothstep(.5, .46, max(e.x, e.y)); if (in_ > 0.) { float me = dot(vAt - uShadeA, uShadeL), t = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))), o = 0.; for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + .5) / 8.), w = float(i) * 2.4 + t; vec2 q = textureLod(uShade, m.xy + vec2(cos(w), sin(w)) * r * 1.7 / ${SHADE_N}., 0.).rg; o += q.g * smoothstep(.35, .75, q.r - me); } gHid = o / 8. * in_ * uShadeOn; } }
#endif`;
/** Light of the moon or the sun that comes through the cloth from behind. A cotton sheet lets about four tenths of it pass. Part of that keeps its way and only spreads a little, so the cloth is
 *  brightest where the moon stands behind it; the rest leaves in all directions. Each layer more lets less pass, and above all less of the part that keeps its way. Light that has come through another
 *  sheet first has lost its direction. Between the threads the moon itself shows, drawn out along the threads into a faint cross. */
const THROUGH = `#if NUM_DIR_LIGHTS > 0
 if (vRope < .5) { vec3 to = directLight.direction, look = -normalize(vViewPosition); float mu = max(0., dot(-normal, to)); if (mu > 0.) { float n = gLay * mix(1., 1. / max(mu, .3), .4), T = 1. / (1. + 1.25 * n), ahead = .64 * exp(-1.1 * max(0., n - .8)) * (1. - gHid) * (1. - gHid), an = 2. * (1. - dot(look, to));
  float lobe = .10 * exp(-an / .8) + .86 * exp(-an / .28) + 1.5 * exp(-an / .06) + 1.7 * exp(-an / .008); vec3 c = diffuseColor.rgb, dye = pow(c, vec3(.45 + .55 * n)), thin = pow(c, vec3(.22 * n));
  reflectedLight.directDiffuse += directLight.color * mu * T * (dye * (1. - ahead) * RECIPROCAL_PI + thin * ahead * lobe);
  if (an < .02) { vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); vec2 dx = vec2(dFdx(vPiece.x), dFdy(vPiece.x)); vec3 weft = normalize(px * dx.x + py * dx.y + 1e-9), warp = normalize(cross(normal, weft)), o = look - to; float u = abs(dot(o, weft)), v = abs(dot(o, warp)), disc = smoothstep(.0085, .0035, sqrt(an)), cross_ = exp(-u * u / 1.6e-5) / (1. + v * v / 3e-4) + exp(-v * v / 1.6e-5) / (1. + u * u / 3e-4); reflectedLight.directDiffuse += directLight.color * thin * (disc * 2.2 + cross_ * .5 * exp(-an / .004)) * exp(-1.5 * max(0., n - .7)) * pow(1. - gHid, 4.); } }
  #ifdef USE_LIGHT_PROBES
  { float T = .8 / (1. + 1.55 * gLay); reflectedLight.indirectDiffuse *= .78;  vec3 back = max(vec3(0.), getLightProbeIrradiance(lightProbe, -normal));
  #ifdef USE_FOG
  back *= shO;
  #endif
  reflectedLight.indirectDiffuse += RECIPROCAL_PI * pow(diffuseColor.rgb, vec3(.45 + .55 * gLay)) * T * back; }
  #endif
 }
#endif`;
/** S: uniforms of that picture, or null where it is left out (phones, fast setting) */
function washMaterial(THREE, U, S) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); if (S) m.defines = { WASH_SHADE: 1 }; m.onBeforeCompile = s => { Object.assign(s.uniforms, U, S || {}); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + MAIN);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (S ? 'uniform sampler2D uShade; uniform mat4 uShadeM; uniform vec3 uShadeA, uShadeL; uniform float uShadeOn;\n' : '') + FRAG).replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL).replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= 1. - gHid;')).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + THROUGH); };
  return m;
}
/** What hangs between the moon and the cloth: the wash near the viewer seen from the moon, once a frame. Red = how far toward the moon, green = how much light it holds back. */
function washShade(THREE, group, U) {
  const t = new THREE.WebGLRenderTarget(SHADE_N, SHADE_N, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), cam = new THREE.OrthographicCamera(-SHADE_R, SHADE_R, SHADE_R, -SHADE_R, 1, 420), S = { uShade: { value: t.texture }, uShadeM: { value: new THREE.Matrix4() }, uShadeA: { value: new THREE.Vector3() }, uShadeL: { value: new THREE.Vector3(0, 1, 0) }, uShadeOn: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ defines: { SHADE: 1 }, uniforms: { ...U, uShadeA: S.uShadeA, uShadeL: S.uShadeL }, side: THREE.DoubleSide, blending: THREE.NoBlending, vertexShader: VERT + '\nvoid main(){ vec3 transformed = position;\n' + MAIN + '\ngl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }', fragmentShader: 'uniform vec3 uShadeA, uShadeL;\n' + FRAG + '\nvoid main(){ int k = int(floor(vHang.z + .01)); if (k < 7 && cloth(k, vPiece) < 0.) discard; gl_FragColor = vec4(dot(vAt - uShadeA, uShadeL), k == 0 ? .66 : k == 7 ? .4 : k == 3 || k > 5 ? .96 : .82, 0., 1.); }' });
  // a triangle nobody sees, first in line: when its turn comes, the picture is made
  const first = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); first.frustumCulled = false; first.renderOrder = -1e4; first.name = 'wash before the moon'; group.add(first); let due = false; const old = new THREE.Color(), right = new THREE.Vector3(), up = new THREE.Vector3();
  first.onBeforeRender = (renderer, scene, camera) => { if (!due) return; due = false; const list = group.children.filter(o => o !== first && o.visible); if (!S.uShadeOn.value || !list.length) return; const was = list.map(o => o.material), hid = first.visible, rt = renderer.getRenderTarget(), a = renderer.autoClear, sh = renderer.shadowMap.autoUpdate, alpha = renderer.getClearAlpha(); renderer.getClearColor(old);
    first.visible = false; for (const o of list) o.material = mat; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.setClearColor(0, 0); renderer.setRenderTarget(t); renderer.render(group, cam); renderer.setRenderTarget(rt); renderer.setClearColor(old, alpha); renderer.autoClear = a; renderer.shadowMap.autoUpdate = sh; list.forEach((o, i) => { o.material = was[i]; }); first.visible = hid; };
  return { S, mat, aim(camera, L, on) { S.uShadeOn.value = on; if (!on) return; due = true; const A = S.uShadeA.value.copy(camera.position); S.uShadeL.value.copy(L); cam.up.set(0, 1, 0); if (abs(L.y) > .98) cam.up.set(1, 0, 0); cam.position.copy(A).addScaledVector(L, 210); cam.lookAt(A); cam.updateMatrixWorld(); const d = 2 * SHADE_R / SHADE_N; right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1); cam.position.addScaledVector(right, round(A.dot(right) / d) * d - A.dot(right)).addScaledVector(up, round(A.dot(up) / d) * d - A.dot(up)); cam.updateMatrixWorld(); S.uShadeM.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse.copy(cam.matrixWorld).invert()); }, dispose() { t.dispose(); mat.dispose(); first.geometry.dispose(); } };
}
/** collects corners for one mesh. ox, oy, oz: the mesh's own place, so that numbers stay small */
class Heap {
  constructor(ox, oy, oz) { Object.assign(this, { o: [ox, oy, oz], p: [], n: [], c: [], h: [], q: [], i: [], f: [] }); }
  get size() { return this.p.length / 3; }
  corner(x, y, z, nx, ny, nz, c, h, u = 0, v = 0) { this.p.push(x - this.o[0], z - this.o[2], -(y - this.o[1])); this.n.push(nx, nz, -ny); this.c.push(...c); this.h.push(...h, 1); this.q.push(u, v); }
  mesh(THREE, m, dynamic) { const g = new THREE.BufferGeometry(), f = (a, k, A = Float32Array) => { const b = new THREE.BufferAttribute(new A(a), k); if (dynamic) b.setUsage(THREE.DynamicDrawUsage); return b; }; g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('hang', f(this.h, 4)); g.setAttribute('piece', f(this.q, 2)); g.setIndex([...this.i, ...this.f]); g.setDrawRange(0, this.i.length); const o = new THREE.Mesh(g, m); o.position.set(this.o[0], this.o[2], -this.o[1]); g.computeBoundingSphere(); g.boundingSphere.radius += 6; o.updateMatrix(); o.matrixAutoUpdate = false; return o; }
}
// every piece has two lists of triangles over the same corners: i for close by, f with every second corner left out for farther off
const SIDES = [0, 1, 2].map(k => [cos(k * 2 * PI / 3 + .5), sin(k * 2 * PI / 3 + .5)]);
/** the corners of a rope, three round each knot: the shader blows them up to the rope's thickness */
function ropeCorners(H, l, N, at, paint) { const dx = (l.b[0] - l.a[0]) / l.T, dy = (l.b[1] - l.a[1]) / l.T, k0 = H.size; for (let i = 0; i <= N; i++) { const p = at(i); for (const [a, b] of SIDES) H.corner(p[0], p[1], p[2], -dy * a, dx * a, b, paint, [0, 0, 7]); } for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const a = k0 + i * 3 + k, b = k0 + i * 3 + (k + 1) % 3; H.i.push(a, b, b + 3, a, b + 3, a + 3); } for (let i = 0; i < N; i += 2) { const j = min(N, i + 2), a = k0 + i * 3, b = k0 + j * 3; for (const [u, v] of [[0, 1], [1, 2]]) H.f.push(a + u, a + v, b + v, a + u, b + v, b + u); } }
function clothCorners(H, l, w, lin) { const K = w.kind, k0 = H.size, T = l.T, dx = (l.b[0] - l.a[0]) / T, dy = (l.b[1] - l.a[1]) / T, c = lin(w.paint); for (let j = 0; j < K.ny; j++) for (let i = 0; i < K.nx; i++) { const p = rest(l, w, i, j); H.corner(...p, -dy, dx, 0, c, [w.h * j / (K.ny - 1), w.dice, K.cut + w.stripe / 10], i / (K.nx - 1), j / (K.ny - 1)); } for (let j = 0; j < K.ny - 1; j++) for (let i = 0; i < K.nx - 1; i++) { const a = k0 + j * K.nx + i, b = a + 1, d = a + K.nx, e = d + 1; (i + j) & 1 ? H.i.push(a, d, b, b, d, e) : H.i.push(a, d, e, a, e, b); } const m = K.nx - 1, r = K.ny - 1, X = K.nx > 4 ? [0, m >> 1, m] : [0, m], Y = K.ny > 5 ? [0, r >> 1, r] : [0, r]; for (let j = 1; j < Y.length; j++) for (let i = 1; i < X.length; i++) { const a = k0 + Y[j - 1] * K.nx, d = k0 + Y[j] * K.nx; H.f.push(a + X[i - 1], d + X[i - 1], d + X[i], a + X[i - 1], d + X[i], a + X[i]); } }
/** the same piece with f times finer squares, for the cloth close by. The points themselves are put in every frame (draw) */
function fineCorners(H, l, w, lin, f) { const K = w.kind, k0 = H.size, nx = (K.nx - 1) * f + 1, ny = (K.ny - 1) * f + 1, c = lin(w.paint); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) H.corner(...l.a, 0, 1, 0, c, [0, w.dice, K.cut + w.stripe / 10], i / (nx - 1), j / (ny - 1)); for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = k0 + j * nx + i, b = a + 1, d = a + nx, e = d + 1; (i + j) & 1 ? H.i.push(a, d, b, b, d, e) : H.i.push(a, d, e, a, e, b); } }
/** a round curve through the knots: the shares of the four knots round each of the f steps between two */
const SPLINE = f => Array.from({ length: f }, (_, i) => { const t = i / f, u = t * t, v = u * t; return [(-t + 2 * u - v) / 2, (2 - 5 * u + 3 * v) / 2, (t + 4 * u - 3 * v) / 2, (v - u) / 2]; });
function poleCorners(H, P, lin) { const c = lin('#6d6252'), c2 = lin('#56504a'), n = 6; const ring = (z, r) => { const k = H.size; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; H.corner(P.x + cos(a) * r, P.y + sin(a) * r, z, cos(a), sin(a), 0, c, [0, 0, 8]); } return k; }; const a = ring(P.z - 1.5, .36), b = ring(P.top, .24); for (let i = 0; i < n; i++) { const j = (i + 1) % n; H.i.push(a + i, a + j, b + j, a + i, b + j, b + i); if (!(i % 2)) { const u = (i + 2) % n; H.f.push(a + i, a + u, b + u, a + i, b + u, b + i); } }
  for (let z = P.z + 3; z < P.top - 1; z += 1.35) { const s = round((z - P.z) / 1.35) % 2 ? 1 : -1, k = H.size; for (const [u, v] of [[0, -.05], [.85, -.05], [.85, .05], [0, .05]]) H.corner(P.x + s * u, P.y, z + v, 0, -1, 0, c2, [0, 0, 8]); H.i.push(k, k + 1, k + 2, k, k + 2, k + 3); } }

/* ---------- 5 ropes and cloth that really move ---------- */
/** One line as a chain of weights and springs. Every step: move, pull each spring back towards its length, repeat with short steps. The pull on the rope comes out in pounds, so it can break. */
class Live {
  constructor(l, sky, floorZ) {
    this.l = l; this.floor = floorZ; const N = this.N = max(6, min(18, round(l.T / 2.6))), n0 = N + 1; let n = n0; this.wash = l.wash.map(w => { const o = { w, k: n, nx: w.kind.nx, ny: w.kind.ny, pegs: [], on: 0, was: 0, tug: 0 }; n += o.nx * o.ny; return o; }); this.n = n;
    const X = this.x = new Float64Array(n * 3), P = this.p = new Float64Array(n * 3); this.im = new Float64Array(n); const len = this.len = new Float64Array(N); this.gone = new Uint8Array(N); this.strength = 640 - 330 * l.old; this.over = 0; this.load = 0; this.quiet = 0; this.t = 0; this.pull = null;
    for (let i = 0; i <= N; i++) { const q = ropeAt(l, i / N); X.set(q, i * 3); this.im[i] = i && i < N ? G / (ROPE.weight * l.T / N + .02) : 0; } for (let i = 0; i < N; i++) len[i] = hypot(X[i * 3 + 3] - X[i * 3], X[i * 3 + 4] - X[i * 3 + 1], X[i * 3 + 5] - X[i * 3 + 2]) * .9985;
    const S = []; for (const o of this.wash) { const { w, k, nx, ny } = o, m = w.w * w.h * .055 / (nx * ny) * (w.kind.cut === 6 ? 3 : 1); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = rest(l, w, i, j), a = k + j * nx + i, d = w.h * j / (ny - 1), s = sway(d, w.dice, q[0], q[1], sky.t, sky.wx, sky.wy); X[a * 3] = q[0] + s[0]; X[a * 3 + 1] = q[1] + s[1]; X[a * 3 + 2] = q[2] + s[2]; this.im[a] = G / max(m, .012);
        const add = (b, c) => S.push(a, b, c); const lw = w.w / (nx - 1), lh = w.h / (ny - 1); if (i) add(a - 1, lw); if (j) add(a - nx, lh); if (i && j) { add(a - nx - 1, hypot(lw, lh)); S.push(a - 1, a - nx, hypot(lw, lh)); } }
      for (let i = 0; i < nx; i += max(1, nx === 3 || nx === 5 ? 2 : nx === 4 ? 3 : 1)) { const t = (w.s + w.w * i / (nx - 1)) / l.T * N, e = min(N - 1, floor(t)); o.pegs.push({ a: k + i, e, f: t - e, on: true }); } }
    P.set(X); this.S = new Float64Array(S); this.lam = new Float64Array(N); this.im0 = this.im.slice(); this.dir = new Float64Array(N * 3); this.A = new Float64Array(N); this.C = new Float64Array(N); this.D = new Float64Array(N); this.held = new Float64Array(N + 1); this.before = new Float64Array(N * 3 + 3); this.rests = []; this.hooks = [];
  }
  /** h seconds; pts: the body's points or null. Points move with their speeds; what stops them changes these speeds */
  step(h, wind, pts, hit) {
    const { x: X, p: P, im, N, n, len, S, gone, lam, l } = this, ih = 1 / h, g = G * h * h, ago = this.h || h, same = h / ago; this.h = h;   // steps of changing length: the speed stays, not the way
    for (let i = 0; i < n; i++) { const a = i * 3; if (!im[i]) continue; const cloth = i > N, V = hypot(X[a] - P[a], X[a + 1] - P[a + 1], X[a + 2] - P[a + 2]) / ago, d = cloth ? 1 - 1.4 * h : 1 - min(.5, (.55 + V * V * .012) * h); for (let k = 0; k < 3; k++) { const v = (X[a + k] - P[a + k]) * d * same; P[a + k] = X[a + k]; X[a + k] += v; } X[a + 2] -= g; }
    // wind on the cloth, square to each patch
    for (const o of this.wash) for (let j = 1; j < o.ny; j++) for (let i = 0; i < o.nx; i++) { const a = (o.k + j * o.nx + i) * 3, b = a - o.nx * 3, c = i ? a - 3 : a + 3, s = i ? 1 : -1; const ux = (X[a] - X[c]) * s, uy = (X[a + 1] - X[c + 1]) * s, uz = (X[a + 2] - X[c + 2]) * s, vx = X[a] - X[b], vy = X[a + 1] - X[b + 1], vz = X[a + 2] - X[b + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
      const gu = .75 + .5 * sin(this.t * 2.1 + X[a] * .35 + o.w.dice * 6) + .25 * sin(this.t * 5.3 + X[a + 2] * .8 + i), wx = wind[0] * gu - (X[a] - P[a]) * ih, wy = wind[1] * gu - (X[a + 1] - P[a + 1]) * ih, wz = -(X[a + 2] - P[a + 2]) * ih, f = (wx * nx + wy * ny + wz * nz), k = f * abs(f) * .0016 * L * im[a / 3] * h * h, lim = max(-.12, min(.12, k)); X[a] += nx * lim; X[a + 1] += ny * lim; X[a + 2] += nz * lim; }
    this.t += h; const soft = ih * ih; let most = 0, at = -1;
    if (this.pull) { const q = this.pull, a = q.i * 3; X[a] += q.f[0] * im[q.i] * h * h; X[a + 1] += q.f[1] * im[q.i] * h * h; X[a + 2] += q.f[2] * im[q.i] * h * h; }
    const held = this.held, rests = this.rests; if (pts) { held.fill(0); rests.length = 0; for (const o of this.wash) { o.was = o.on; o.on = 0; } this.meet(h, pts, hit); } const heavy = rests.length > 0, B = heavy ? this.before : null; if (heavy) { const share = hit.mass * HOOK / (rests.length / 6); for (let q = 0; q < rests.length; q += 6) { const m = max(rests[q].m, share), i = rests[q + 1], t = rests[q + 2]; held[i] += m * (1 - t); held[i + 1] += m * t; } for (let i = 1; i < N; i++) if (held[i]) im[i] = G / (held[i] + G / im[i]); B.set(X.subarray(0, N * 3 + 3)); }
    // the rope
    this.taut(h, soft); for (let i = 0; i < N; i++) if (lam[i] * soft > most) { most = lam[i] * soft; at = i; }
    if (heavy) { for (let i = 0; i <= N; i++) im[i] = this.im0[i]; const share = hit.mass * HOOK / (rests.length / 6); for (let q = 0; q < rests.length; q += 6) { const b = rests[q], i = rests[q + 1], t = rests[q + 2], a = i * 3, d = [0, 1, 2].map(k => (X[a + k] - B[a + k]) * (1 - t) + (X[a + 3 + k] - B[a + 3 + k]) * t), n = d[0] * rests[q + 3] + d[1] * rests[q + 4] + d[2] * rests[q + 5]; if (n > 0) { const k = max(0, share - b.m) / hit.mass; for (const o of pts) { const f = o === b ? 1 : k; o.vx += d[0] * ih * f; o.vy += d[1] * ih * f; o.vz += d[2] * ih * f; o.x += d[0] * f; o.y += d[1] * f; o.z += d[2] * f; } } } rests.length = 0; }
    this.load = most; this.over = most > this.strength ? this.over + h : max(0, this.over - h); if (at >= 0 && (this.over > .16 || most > this.strength * 3)) { this.snap(at); if (hit) hit.broke = this; }
    // pegs, then the cloth itself
    for (const o of this.wash) for (const q of o.pegs) { if (!q.on) continue; if (gone[q.e]) { const v = q.f < .5 ? q.e : q.e + 1; q.e = v; q.f = 0; if (v >= N) { q.e = N - 1; q.f = 1; } } const a = q.a * 3, e = q.e * 3, u = 1 - q.f, v = q.f, w0 = im[q.a], w1 = im[q.e], w2 = im[q.e + 1], W = w0 + u * u * w1 + v * v * w2; const dx = X[a] - u * X[e] - v * X[e + 3], dy = X[a + 1] - u * X[e + 1] - v * X[e + 4], dz = X[a + 2] + .02 - u * X[e + 2] - v * X[e + 5], f = hypot(dx, dy, dz) / W * soft; if (f > PEG && this.t > .5) { q.on = false; this.quiet = 0; this.torn = true; continue; } const k = 1 / W; X[a] -= dx * k * w0; X[a + 1] -= dy * k * w0; X[a + 2] -= dz * k * w0; X[e] += dx * k * u * w1; X[e + 1] += dy * k * u * w1; X[e + 2] += dz * k * u * w1; X[e + 3] += dx * k * v * w2; X[e + 4] += dy * k * v * w2; X[e + 5] += dz * k * v * w2; }
    for (let q = 0; q < S.length; q += 3) { const i = S[q], j = S[q + 1], a = i * 3, b = j * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], L = hypot(dx, dy, dz) || 1e-6, C = L - S[q + 2]; if (C < 0) continue; const s = C / (L * (im[i] + im[j])), A = s * im[i], B = s * im[j]; X[a] += dx * A; X[a + 1] += dy * A; X[a + 2] += dz * A; X[b] -= dx * B; X[b + 1] -= dy * B; X[b + 2] -= dz * B; }
    // cotton bends round, not sharp: every second knot is kept from coming too near
    if ((this.turns = (this.turns || 0) + 1) % 2) for (const o of this.wash) { const lw = o.w.w / (o.nx - 1) * 1.64, lh = o.w.h / (o.ny - 1) * 1.64, stiff = (a, b, L0) => { const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], L = hypot(dx, dy, dz); if (L > L0 || L < 1e-4) return; const s = (L - L0) / L * .06, u = im[a / 3] ? s : 0, w = im[b / 3] ? s : 0; X[a] += dx * u; X[a + 1] += dy * u; X[a + 2] += dz * u; X[b] -= dx * w; X[b + 1] -= dy * w; X[b + 2] -= dz * w; }; for (let j = 1; j < o.ny; j++) for (let i = 0; i < o.nx; i++) { const a = (o.k + j * o.nx + i) * 3; if (i < o.nx - 2) stiff(a, a + 6, lw); if (j < o.ny - 2) stiff(a, a + o.nx * 6, lh); } }
    // the ground
    const fl = this.floor + .06; for (let i = 0; i < n; i++) if (X[i * 3 + 2] < fl) { X[i * 3 + 2] = fl; X[i * 3] = P[i * 3] + (X[i * 3] - P[i * 3]) * .5; X[i * 3 + 1] = P[i * 3 + 1] + (X[i * 3 + 1] - P[i * 3 + 1]) * .5; }
  }
  /** the whole rope at once: every piece pulls on its neighbours, so all pulls are worked out together (three numbers a row, from one end to the other and back). A rope gives back less than it took */
  taut(h, soft) {
    const { x: X, p: P, im, N, len, gone, lam, dir, A, C, D } = this; lam.fill(0);
    for (let turn = 0; turn < 3; turn++) { let slack = 0;
      for (let i = 0; i < N; i++) { const a = i * 3; let dx = X[a + 3] - X[a], dy = X[a + 4] - X[a + 1], dz = X[a + 5] - X[a + 2]; const L = hypot(dx, dy, dz) || 1e-6; dx /= L; dy /= L; dz /= L; dir[a] = dx; dir[a + 1] = dy; dir[a + 2] = dz; const back = (X[a + 3] - P[a + 3] - X[a] + P[a]) * dx + (X[a + 4] - P[a + 4] - X[a + 1] + P[a + 1]) * dy + (X[a + 5] - P[a + 5] - X[a + 2] + P[a + 2]) * dz < 0, al = len[i] / ROPE.stretch * soft * (back ? ROPE.damp : 1), c = L - len[i]; if (gone[i] || c - al * lam[i] < 0 && lam[i] <= 0) { A[i] = 1; C[i] = 0; D[i] = 0; continue; } A[i] = im[i] + im[i + 1] + al; D[i] = c - al * lam[i]; C[i] = 1; }
      for (let i = 0; i < N - 1; i++) { const a = i * 3; C[i] = C[i] && (C[i + 1] || 0) && !gone[i] && !gone[i + 1] ? -im[i + 1] * (dir[a] * dir[a + 3] + dir[a + 1] * dir[a + 4] + dir[a + 2] * dir[a + 5]) : 0; } C[N - 1] = 0;
      for (let i = 1; i < N; i++) { const m = C[i - 1] / A[i - 1]; A[i] -= m * C[i - 1]; D[i] -= m * D[i - 1]; } for (let i = N - 1; i >= 0; i--) { D[i] = (D[i] - (i < N - 1 ? C[i] * D[i + 1] : 0)) / A[i]; }
      for (let i = 0; i < N; i++) { let d = D[i]; if (lam[i] + d < 0) { d = -lam[i]; slack++; } lam[i] += d; const a = i * 3, u = d * im[i], v = d * im[i + 1]; for (let k = 0; k < 3; k++) { X[a + k] += dir[a + k] * u; X[a + 3 + k] -= dir[a + k] * v; } }
      if (!slack && turn) break; }
  }
  snap(i) { this.gone[i] = 1; this.over = 0; this.torn = true; this.pull = null; }
  /** the body's points against rope and cloth: both give way by their weights */
  meet(h, pts, hit) {
    const { x: X, p: P, im, N, gone } = this;
    for (const b of pts) { if (b.x < this.box[0] - b.r || b.x > this.box[3] + b.r || b.y < this.box[1] - b.r || b.y > this.box[4] + b.r || b.z < this.box[2] - b.r || b.z > this.box[5] + b.r) continue; const w = G / b.m; let x = b.x, y = b.y, z = b.z; const x0 = x, y0 = y, z0 = z;
      const R = max(b.r, .32) + .05; /* the points stand up to .6 ft apart: nothing slips between them */ for (let i = 0; i < N; i++) { if (gone[i]) continue; const a = i * 3, dx = X[a + 3] - X[a], dy = X[a + 4] - X[a + 1], dz = X[a + 5] - X[a + 2], L2 = dx * dx + dy * dy + dz * dz; let t = ((x - X[a]) * dx + (y - X[a + 1]) * dy + (z - X[a + 2]) * dz) / L2; if (t < (i ? 0 : .02) || t > (i < N - 1 ? 1 : .98)) continue; const px = x - X[a] - dx * t, py = y - X[a + 1] - dy * t, pz = z - X[a + 2] - dz * t, d = hypot(px, py, pz); if (d >= R || d < 1e-6) continue;
        // the rope gives way to the body, and from now on carries it: its knots weigh what lies on them, so that the pull of the rope stops the body and not only the rope
        const s = (R - d) / d / ((1 - t) * (1 - t) + t * t), wa = i ? 1 - t : 0, wb = i < N - 1 ? t : 0; for (let k = 0; k < 3; k++) { const q = k === 0 ? px : k === 1 ? py : pz, v = (k === 0 ? b.vx : k === 1 ? b.vy : b.vz) * h; X[a + k] -= q * s * wa; X[a + 3 + k] -= q * s * wb; P[a + k] += (X[a + k] - v - P[a + k]) * wa; P[a + 3 + k] += (X[a + 3 + k] - v - P[a + 3 + k]) * wb; }
        this.rests.push(b, i, t, px / d, py / d, pz / d); hit.rope = true; if (pz > d * .25 && b.vz < -9 && this.hooks.length < 3 && !this.hooks.some(q => q.b === b)) this.hooks.push({ b, s: i + t, left: .5 + (b.m > 20 ? .15 : 0) }); }
      // a rope that has caught an arm or a chest from below stays there for a moment; then the body slides off it
      for (const q of this.hooks) { if (q.b !== b || (q.left -= h) < 0) continue; const i = min(N - 1, floor(q.s)), t = q.s - i, a = i * 3; if (gone[i] || b.vz > 2) { q.left = -1; continue; } const g = 1 / ((1 - t) * (1 - t) + t * t), wa = i ? 1 - t : 0, wb = i < N - 1 ? t : 0, to = [x, y, z - R]; if (this.rests.length > 5 && this.rests.at(-6) === b) { this.rests.length -= 6; } for (let k = 0; k < 3; k++) { const e = (to[k] - X[a + k] * (1 - t) - X[a + 3 + k] * t) * g * .8, v = (k === 0 ? b.vx : k === 1 ? b.vy : b.vz) * h; X[a + k] += e * wa; X[a + 3 + k] += e * wb; P[a + k] += (X[a + k] - v - P[a + k]) * wa; P[a + 3 + k] += (X[a + 3 + k] - v - P[a + 3 + k]) * wb; } this.rests.push(b, i, t, 0, 0, 1); hit.rope = true; }
      const Rc = max(b.r, .32) + .10; for (const o of this.wash) { const B = o.box, nx = o.nx; if (x < B[0] - Rc || x > B[3] + Rc || y < B[1] - Rc || y > B[4] + Rc || z < B[2] - Rc || z > B[5] + Rc) continue;
        // the nearest patch of the cloth
        let best = Rc, at = -1, bu = 0, bv = 0, n0 = 0, n1 = 0, n2 = 0; for (let j = 0; j < o.ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = (o.k + j * nx + i) * 3, c = a + 3, e = a + nx * 3, ux = X[c] - X[a], uy = X[c + 1] - X[a + 1], uz = X[c + 2] - X[a + 2], vx = X[e] - X[a], vy = X[e + 1] - X[a + 1], vz = X[e + 2] - X[a + 2], px = x - X[a], py = y - X[a + 1], pz = z - X[a + 2], uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz, pu = px * ux + py * uy + pz * uz, pv = px * vx + py * vy + pz * vz, D = uu * vv - uv * uv; if (D < 1e-9) continue; let u = (pu * vv - pv * uv) / D, v = (pv * uu - pu * uv) / D; if (u < -.1 || u > 1.1 || v < -.1 || v > 1.1) continue; u = max(0, min(1, u)); v = max(0, min(1, v)); const qx = px - ux * u - vx * v, qy = py - uy * u - vy * v, qz = pz - uz * u - vz * v, d = hypot(qx, qy, qz); if (d < best) { best = d; at = a; bu = u; bv = v; n0 = qx; n1 = qy; n2 = qz; } }
        if (at < 0) continue; const c = [at, at + 3, at + nx * 3, at + nx * 3 + 3], g = [(1 - bu) * (1 - bv), bu * (1 - bv), (1 - bu) * bv, bu * bv]; hit.cloth++; o.on++;
        // the patch is pushed aside and goes along with the body; what holds it back are its pegs, as long as they last
        const s = best > 1e-6 ? (Rc - best) / best : 0; for (let q = 0; q < 4; q++) { const a = c[q], m = min(1, g[q] * 1.6); X[a] += (b.vx * h - (X[a] - P[a])) * m * CLING - n0 * s * m; X[a + 1] += (b.vy * h - (X[a + 1] - P[a + 1])) * m * CLING - n1 * s * m; X[a + 2] += (b.vz * h - (X[a + 2] - P[a + 2])) * m * CLING - n2 * s * m; }
        const pegs = o.pegs.reduce((q, p) => q + (p.on ? 1 : 0), 0), v = hypot(b.vx, b.vy, b.vz); if (pegs && v > 2) { const F = min(pegs * PEG, 46 * max(1, o.was)) / max(1, o.was), dv = min(v * .5, F * w * h) / v; x -= b.vx * dv * h; y -= b.vy * dv * h; z -= b.vz * dv * h; o.tug += F * h; const f = F * h * h * CLING / v; for (const q of o.pegs) if (q.on) { const e = (q.f < .5 ? q.e : q.e + 1), k = im[e] * f / pegs; X[e * 3] += b.vx * k; X[e * 3 + 1] += b.vy * k; X[e * 3 + 2] += b.vz * k; } if (o.tug > pegs * PEG * .055) { const q = o.pegs.find(p => p.on); q.on = false; o.tug = 0; this.torn = true; } } }
      const ih = 1 / h; if (x !== x0) { b.vx += (x - x0) * ih; b.x = x; } if (y !== y0) { b.vy += (y - y0) * ih; b.y = y; } if (z !== z0) { b.vz += (z - z0) * ih; b.z = z; } }
  }
  /** boxes round the line and each piece, once a frame */
  bounds(grow = 0) { if (this.hooks.length) this.hooks = this.hooks.filter(q => q.left > 0); const X = this.x, B = (a, n) => { const o = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = a; i < a + n; i++) for (let k = 0; k < 3; k++) { const v = X[i * 3 + k]; if (v < o[k]) o[k] = v; if (v > o[k + 3]) o[k + 3] = v; } for (let k = 0; k < 3; k++) { o[k] -= grow; o[k + 3] += grow; } return o; }; this.box = B(0, this.n); for (const o of this.wash) o.box = B(o.k, o.nx * o.ny); }
}

/* ---------- 7 the part for the game ---------- */
/** neighborhoods: the houses (yards(x, y, r), roofAt, porchAt, level, road); climbs, collisions: lists of js/player.js and js/collisions.js, may be left out */
export async function mount({ THREE, scene, sky, neighborhoods, quality = 1, phone = false, climbs = null, collisions = null }) {
  const group = new THREE.Group(); group.name = 'laundry'; scene.add(group); const SHOWN = phone ? 260 : quality ? 700 : 420, FULL = phone ? 40 : quality ? 160 : 70, LIVE = phone ? 5 : quality ? 14 : 8, AWAKE = phone ? 40 : 60;
  const U = { uWind: { value: new THREE.Vector2(3, 1) }, uTime: { value: 0 } }, shade = quality && !phone ? washShade(THREE, group, U) : null, still = washMaterial(THREE, U, shade?.S), moving = washMaterial(THREE, U, shade?.S), FINE = phone ? 1 : quality ? 3 : 2, CURVE = SPLINE(FINE), lin = (m => h => { let c = m.get(h); if (!c) { const q = new THREE.Color(h); m.set(h, c = [q.r, q.g, q.b]); } return c; })(new Map()), twine = lin('#b9b09a');
  const cells = new Map(), live = new Map(), broken = new Map(), stats = { triangles: 0, calls: 0, lines: 0, pieces: 0, live: 0, ms: 0 }; let year = neighborhoods.year, wind = [3, 1];

  // ----- the still wash, square by square
  function string(i, j) {
    const cx = (i + .5) * CELL, cy = (j + .5) * CELL, c = { i, j, lines: [], mesh: null, ids: [] }, z0 = neighborhoods.level(cx, cy); const H = new Heap(cx, cy, z0);
    for (const y of neighborhoods.yards(i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL)) { const r = rng(y.id * 7 + 1); let n = 0; for (const l of linesOf(y, neighborhoods.roofAt, neighborhoods.open, neighborhoods.porchAt, neighborhoods.groundAt, quality ? 1 : .62)) { l.id = y.id + ':' + n++; load(l, r); l.floor = neighborhoods.groundAt((l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2); l.from = H.size; ropeCorners(H, l, max(3, min(8, round(l.T / 6))), k => ropeAt(l, k / max(3, min(8, round(l.T / 6)))), twine); for (const w of l.wash) clothCorners(H, l, w, lin); if (l.twin) ropeCorners(H, l, 2, k => { const p = ropeAt({ ...l, sag: l.T * .012 }, k / 2); p[2] += .42; return p; }, twine); l.to = H.size; if (l.pole) { poleCorners(H, l.pole, lin); const P = l.pole; if (climbs) c.climb = [...(c.climb || []), climbs.add([{ kind: 'ladder', a: [P.x, P.y - .4, P.z + 3], b: [P.x, P.y - .4, P.top - 1.2], face: [0, 1], width: 1.4, rung: 1.35, over: false }])]; if (collisions) c.ids.push(collisions.add({ kind: 'post', line: [[P.x, P.y]], z0: P.z - 1, z1: P.top, thick: .6 })); } c.lines.push(l); stats.pieces += l.wash.length; } }
    stats.lines += c.lines.length; if (H.i.length) { c.mesh = H.mesh(THREE, still); c.near = H.i.length; c.far = H.f.length; c.tris = c.near / 3; group.add(c.mesh); for (const l of c.lines) if (broken.has(l.id) || live.has(l.id)) hide(c, l, true); } return c;
  }
  const hide = (c, l, off) => { if (!c.mesh) return; const a = c.mesh.geometry.attributes.hang; for (let k = l.from; k < l.to; k++) a.array[k * 4 + 3] = off ? 0 : 1; a.needsUpdate = true; };
  const forget = c => { if (c.mesh) { group.remove(c.mesh); c.mesh.geometry.dispose(); } for (const id of c.ids) collisions?.remove(id); for (const id of c.climb || []) climbs?.remove(id); stats.lines -= c.lines.length; for (const l of c.lines) stats.pieces -= l.wash.length; };

  // ----- the lines that move: one mesh with room for all of them
  const ROOM = LIVE + 6, VN = 700 * [0, 1, 3, 6][FINE] | 0, IN = 3600 * [0, 1, 4, 8][FINE] | 0, pool = { p: new Float32Array(ROOM * VN * 3), n: new Float32Array(ROOM * VN * 3), c: new Float32Array(ROOM * VN * 3), h: new Float32Array(ROOM * VN * 4), q: new Float32Array(ROOM * VN * 2), i: new Uint32Array(ROOM * IN) }, slots = Array.from({ length: ROOM }, () => null), pg = new THREE.BufferGeometry();
  for (const [k, a, s] of [['position', pool.p, 3], ['normal', pool.n, 3], ['color', pool.c, 3], ['hang', pool.h, 4], ['piece', pool.q, 2]]) pg.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage)); pg.setIndex(new THREE.BufferAttribute(pool.i, 1).setUsage(THREE.DynamicDrawUsage)); const mover = new THREE.Mesh(pg, moving); mover.frustumCulled = false; mover.visible = false; mover.matrixAutoUpdate = false; group.add(mover); let ox = 0, oy = 0, oz = 0;
  function wake(c, l) { const s = slots.indexOf(null); if (s < 0) return null; const L = new Live(l, { t: U.uTime.value, wx: wind[0], wy: wind[1] }, l.floor), H = new Heap(0, 0, 0); ropeCorners(H, l, L.N, () => l.a, twine); for (const w of l.wash) fineCorners(H, l, w, lin, FINE); if (H.size > VN || H.i.length > IN) return null; L.slot = s; L.cell = c; L.count = H.size; slots[s] = L; for (let k = 0; k < H.size; k++) H.h[k * 4] = 0; pool.c.set(H.c, s * VN * 3); pool.h.set(H.h, s * VN * 4); pool.q.set(H.q, s * VN * 2); pool.i.fill(s * VN, s * IN, (s + 1) * IN); H.i.forEach((v, k) => pool.i[s * IN + k] = v + s * VN); for (const k of ['color', 'hang', 'piece']) pg.attributes[k].needsUpdate = true; pg.index.needsUpdate = true; L.bounds(); live.set(l.id, L); hide(c, l, true); return L; }
  function sleep(L) { slots[L.slot] = null; pool.i.fill(L.slot * VN, L.slot * IN, (L.slot + 1) * IN); pg.index.needsUpdate = true; live.delete(L.l.id); if (L.torn) broken.set(L.l.id, 1); else hide(L.cell, L.l, false); }
  let row = new Float64Array(0), net = new Float64Array(0);
  /** writes a moving line into the common mesh, with the directions of its cloth */
  function draw(L) {
    const X = L.x, l = L.l, s = L.slot * VN, p = pool.p, n = pool.n, dx = (l.b[0] - l.a[0]) / l.T, dy = (l.b[1] - l.a[1]) / l.T; let v = s; const put = (a, nx, ny, nz) => { const k = v * 3; p[k] = X[a] - ox; p[k + 1] = X[a + 2] - oz; p[k + 2] = -(X[a + 1] - oy); n[k] = nx; n[k + 1] = nz; n[k + 2] = -ny; v++; };
    for (let i = 0; i <= L.N; i++) { const off = L.gone[i] || i && L.gone[i - 1]; for (const [a, b] of SIDES) put(i * 3, -dy * a, dx * a, off ? b : b); } for (let i = 0; i < L.N; i++) if (L.gone[i] && !L['cut' + i]) { L['cut' + i] = 1; const at = L.slot * IN + i * 18; pool.i.fill(s, at, at + 18); pg.index.needsUpdate = true; }
    for (const o of L.wash) { const f = FINE, nx = (o.nx - 1) * f + 1, ny = (o.ny - 1) * f + 1; if (row.length < nx * o.ny * 3) row = new Float64Array(nx * o.ny * 3); if (net.length < nx * ny * 3) net = new Float64Array(nx * ny * 3);
      // round curves through the knots, first along, then down; past an edge the cloth is taken to go straight on
      for (let j = 0; j < o.ny; j++) for (let i = 0; i < nx; i++) { const u = min(o.nx - 2, i / f | 0), g = i - u * f, k = (o.k + j * o.nx + u) * 3, q = (j * nx + i) * 3; if (g === f) { row[q] = X[k + 3]; row[q + 1] = X[k + 4]; row[q + 2] = X[k + 5]; continue; } const c = CURVE[g], l0 = u > 0, r0 = u < o.nx - 2; for (let e = 0; e < 3; e++) { const B = X[k + e], C = X[k + 3 + e], A = l0 ? X[k - 3 + e] : 2 * B - C, D = r0 ? X[k + 6 + e] : 2 * C - B; row[q + e] = A * c[0] + B * c[1] + C * c[2] + D * c[3]; } }
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const v = min(o.ny - 2, j / f | 0), g = j - v * f, k = (v * nx + i) * 3, w = nx * 3, q = (j * nx + i) * 3; if (g === f) { net[q] = row[k + w]; net[q + 1] = row[k + w + 1]; net[q + 2] = row[k + w + 2]; continue; } const c = CURVE[g], l0 = v > 0, r0 = v < o.ny - 2; for (let e = 0; e < 3; e++) { const B = row[k + e], C = row[k + w + e], A = l0 ? row[k - w + e] : 2 * B - C, D = r0 ? row[k + 2 * w + e] : 2 * C - B; net[q + e] = A * c[0] + B * c[1] + C * c[2] + D * c[3]; } }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = (j * nx + i) * 3, b = i ? a - 3 : a, c = i < nx - 1 ? a + 3 : a, d = j ? a - nx * 3 : a, e = j < ny - 1 ? a + nx * 3 : a, ux = net[c] - net[b], uy = net[c + 1] - net[b + 1], uz = net[c + 2] - net[b + 2], vx = net[d] - net[e], vy = net[d + 1] - net[e + 1], vz = net[d + 2] - net[e + 2], nx_ = uy * vz - uz * vy, ny_ = uz * vx - ux * vz, nz_ = ux * vy - uy * vx, q = 1 / (hypot(nx_, ny_, nz_) || 1), k = v * 3; p[k] = net[a] - ox; p[k + 1] = net[a + 2] - oz; p[k + 2] = -(net[a + 1] - oy); n[k] = nx_ * q; n[k + 1] = nz_ * q; n[k + 2] = -ny_ * q; v++; } }
  }

  /* ---------- 6 what the player can do ---------- */
  const active = []; const lineOf = (L, i, t) => { const X = L.x, a = i * 3; return { x: X[a] + (X[a + 3] - X[a]) * t, y: X[a + 1] + (X[a + 4] - X[a + 1]) * t, z: X[a + 2] + (X[a + 5] - X[a + 2]) * t, dx: (L.l.b[0] - L.l.a[0]) / L.l.T, dy: (L.l.b[1] - L.l.a[1]) / L.l.T, live: L, node: max(1, min(L.N - 1, t < .5 ? i : i + 1)) }; };
  /** the nearest rope to a point, within r feet */
  function near(x, y, z, r = 2) { let best = null, bd = r * r; for (const L of live.values()) { if (L.box && (x < L.box[0] - r || x > L.box[3] + r || y < L.box[1] - r || y > L.box[4] + r || z > L.box[5] + r || z < L.box[2] - r)) continue; const X = L.x; for (let i = 0; i < L.N; i++) { if (L.gone[i]) continue; const a = i * 3, dx = X[a + 3] - X[a], dy = X[a + 4] - X[a + 1], dz = X[a + 5] - X[a + 2]; let t = ((x - X[a]) * dx + (y - X[a + 1]) * dy + (z - X[a + 2]) * dz) / (dx * dx + dy * dy + dz * dz); t = max(0, min(1, t)); const d = (X[a] + dx * t - x) ** 2 + (X[a + 1] + dy * t - y) ** 2 + (X[a + 2] + dz * t - z) ** 2; if (d < bd) { bd = d; best = lineOf(L, i, t); } } } return best; }
  /** points: [{ x, y, z, vx, vy, vz, r, m }], hands first if they carry hand: true. Changes their speeds. dt in seconds, cut into short steps here */
  let clothOn = 0, done = false;
  function touch(points, dt) {
    let sp = 0, cx = 0, cy = 0, cz = 0; for (const b of points) { sp = max(sp, hypot(b.vx, b.vy, b.vz)); cx += b.x; cy += b.y; cz += b.z; } cx /= points.length; cy /= points.length; cz /= points.length; let any = false; const reach = 5 + sp * dt; for (const L of live.values()) { const B = L.box; L.touched = B && cx > B[0] - reach && cx < B[3] + reach && cy > B[1] - reach && cy < B[4] + reach && cz > B[2] - reach && cz < B[5] + reach; any ||= L.touched; }
    let line = null; if (any) { const hit = { rope: false, cloth: 0, broke: null, mass: points.reduce((a, b) => a + b.m, 0) }, n = max(4, min(16, ceil(dt * max(240, sp * 7)))), h = dt / n, keep = points.map(b => [b.x, b.y, b.z]); for (const L of live.values()) if (L.touched) { L.bounds(sp * dt + .6); L.quiet = 0; L.stepped = true; } for (let k = 0; k < n; k++) { for (const b of points) { b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; } for (const L of live.values()) if (L.touched) L.step(h, wind, points, hit); } points.forEach((b, i) => { [b.x, b.y, b.z] = keep[i]; }); done = true; clothOn = max(clothOn * max(0, 1 - dt * 1.2), min(1, hit.cloth / n / 26)); let bd = 1e9; for (const b of points) if (b.hand || points.length < 6) { const q = near(b.x, b.y, b.z, 2); if (q) { const d = hypot(q.x - b.x, q.y - b.y, q.z - b.z); if (d < bd) { bd = d; line = q; } } } return { touching: hit.rope || hit.cloth > 0, line, cloth: clothOn, broke: !!hit.broke }; }
    clothOn *= max(0, 1 - dt * 1.2); return { touching: false, line: null, cloth: clothOn, broke: false };
  }
  /** hanging on a line: the force of the hands in pounds, each step. The line's x, y, z follow the rope */
  function pull(line, fx, fy, fz) { const L = line.live; if (!L || !live.has(L.l.id) || L.gone[line.node] || L.gone[line.node - 1]) { if (L) L.pull = null; return { broke: true }; } L.pull = { i: line.node, f: [fx, fy, fz], t: 0 }; L.quiet = 0; const a = line.node * 3; line.x = L.x[a]; line.y = L.x[a + 1]; line.z = L.x[a + 2]; return { broke: false, load: L.load, strength: L.strength }; }
  /** a straight look or shot from x, y, z: the first piece of cloth in its way, or null */
  function ray(x, y, z, dx, dy, dz, far = 1e9) {
    let best = far; const quad = (A, B, C) => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, q = nx * dx + ny * dy + nz * dz; if (abs(q) < 1e-9) return; const t = ((A[0] - x) * nx + (A[1] - y) * ny + (A[2] - z) * nz) / q; if (t < 0 || t >= best) return; const px = x + dx * t - A[0], py = y + dy * t - A[1], pz = z + dz * t - A[2], uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, a = (px * ux + py * uy + pz * uz) / uu, b = (px * vx + py * vy + pz * vz) / vv; if (a > 0 && a < 1 && b > 0 && b < 1) best = t; };
    for (const c of cells.values()) { const r = CELL * .75 + 40, ex = (c.i + .5) * CELL - x, ey = (c.j + .5) * CELL - y, s = max(0, min(best, ex * dx + ey * dy)); if (hypot(ex - dx * s, ey - dy * s) > r) continue; for (const l of c.lines) { if (broken.has(l.id)) continue; const L = live.get(l.id); l.wash.forEach((w, k) => { if (w.kind.cut === 5) return; if (L) { const o = L.wash[k], p = i => [L.x[i * 3], L.x[i * 3 + 1], L.x[i * 3 + 2]]; quad(p(o.k), p(o.k + o.nx - 1), p(o.k + (o.ny - 1) * o.nx)); } else quad(rest(l, w, 0, 0), rest(l, w, w.kind.nx - 1, 0), rest(l, w, 0, w.kind.ny - 1)); }); } }
    return best < far ? { t: best } : null;
  }

  // ----- every frame
  let turn = 0; const todo = [];
  function update(dt, camera, who = null) {
    const t0 = performance.now(), x = who ? who.x : camera.position.x, y = who ? who.y : -camera.position.z, z = who ? who.z : camera.position.y, ex = camera.position.x, ey = -camera.position.z; dt = min(dt, .1); U.uTime.value = (U.uTime.value + dt) % 7200; const w = sky.env?.wind; if (w) wind = [w.x * .42 || 0, -w.y * .42 || 0]; { const s = hypot(...wind), k = s > 13 ? 13 / s : 1; wind = [wind[0] * k, wind[1] * k]; } U.uWind.value.set(wind[0], wind[1]);
    shade?.aim(camera, sky.env.keyDir, sky.env.keyColor.g > 1e-3 && sky.env.keyDir.y > .03 && camera.position.y - neighborhoods.level(ex, ey) < 160 ? 1 : 0);
    if (neighborhoods.year !== year) { year = neighborhoods.year; for (const L of [...live.values()]) sleep(L); for (const c of cells.values()) forget(c); cells.clear(); broken.clear(); }
    // squares come one a frame, nearest first
    if (turn++ % 6 === 0) { const n = ceil(SHOWN / CELL), i0 = floor(ex / CELL), j0 = floor(ey / CELL), h = max(0, camera.position.y - neighborhoods.level(ex, ey)); todo.length = 0; for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { const d = hypot(max(0, abs((i + .5) * CELL - ex) - CELL / 2), max(0, abs((j + .5) * CELL - ey) - CELL / 2), h * .8), c = cells.get(i + ',' + j); if (c?.mesh) { c.mesh.visible = d < SHOWN; const full = d < FULL; c.mesh.geometry.setDrawRange(full ? 0 : c.near, full ? c.near : c.far); c.tris = (full ? c.near : c.far) / 3; } if (!c && d < SHOWN && neighborhoods.ready(i * CELL, j * CELL, (i + 1) * CELL, (j + 1) * CELL)) todo.push([d, i, j]); } todo.sort((a, b) => b[0] - a[0]); for (const [k, c] of cells) if (hypot((c.i + .5) * CELL - ex, (c.j + .5) * CELL - ey) > SHOWN * 1.6 + CELL) { for (const l of c.lines) { const L = live.get(l.id); if (L) sleep(L); } forget(c); cells.delete(k); } }
    if (todo.length) { const [, i, j] = todo.pop(); if (!cells.has(i + ',' + j)) cells.set(i + ',' + j, string(i, j)); }
    // the lines round the player wake up
    active.length = 0; for (const c of cells.values()) if (hypot(max(0, abs((c.i + .5) * CELL - x) - CELL / 2), max(0, abs((c.j + .5) * CELL - y) - CELL / 2)) < AWAKE) for (const l of c.lines) { if (broken.has(l.id)) continue; const T = l.T || 1, ux = (l.b[0] - l.a[0]) / T, uy = (l.b[1] - l.a[1]) / T, s = max(0, min(T, (x - l.a[0]) * ux + (y - l.a[1]) * uy)), dh = z - l.a[2], d = hypot(x - l.a[0] - ux * s, y - l.a[1] - uy * s, dh > 0 ? dh * .45 : dh); if (d < AWAKE) active.push([d, c, l]); } active.sort((a, b) => a[0] - b[0]);
    const want = new Set(active.slice(0, LIVE).map(a => a[2].id)); for (const L of [...live.values()]) if (!want.has(L.l.id) && !(L.torn && hypot(L.l.a[0] - x, L.l.a[1] - y) < 220 && L.quiet < 60) && L.quiet > .4) sleep(L); let woke = 0; for (const [, c, l] of active.slice(0, LIVE)) if (!live.has(l.id) && woke < 2) { if (wake(c, l)) woke++; else break; }
    // their physics
    if (live.size) { ox = round(x); oy = round(y); oz = round(z); mover.position.set(ox, oz, -oy); mover.updateMatrix(); mover.updateMatrixWorld(true); for (const L of live.values()) { L.quiet += dt; if (!L.stepped && !(L.torn && L.quiet > 9)) { const n = max(2, ceil(dt * 150)), h = dt / n; for (let k = 0; k < n; k++) L.step(h, wind, null, null); } L.stepped = false; if (L.pull && (L.pull.t += dt) > .12) L.pull = null; L.bounds(); draw(L); } pg.attributes.position.needsUpdate = true; pg.attributes.normal.needsUpdate = true; } mover.visible = live.size > 0; stats.live = live.size; stats.ms = performance.now() - t0; stats.calls = 0; stats.triangles = 0; for (const c of cells.values()) if (c.mesh?.visible) { stats.calls++; stats.triangles += c.tris; }
  }
  return { group, update, touch, pull, ray, near, stats, cells, live, shade, setYear() {}, dispose() { for (const c of cells.values()) forget(c); shade?.dispose(); pg.dispose(); still.dispose(); moving.dispose(); scene.remove(group); } };
}

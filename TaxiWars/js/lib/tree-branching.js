// How a trunk carries limbs, a limb its forks, and a fork its leafy shoots.
//
// The branching math is taken from ProcThreeTree (TreeGen Studio 2.30.2, https://github.com/samg-coder/ProcThreeTree, src/grow.js,
// src/plants/woodlands.js), rewritten here to give a light skeleton of points instead of a finished mesh. Its license:
//
//   MIT License. Copyright (c) 2026 SamG-Coder and contributors
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
//   "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
//   distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to
//   the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions
//   of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
//   WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS
//   BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
//   CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

const { sin, cos, exp, sqrt, pow, min, max, hypot, floor, round, PI } = Math;

/** the same row of dice for the same seed, 0..1 */
function random(seed) {
  return () => { let t = (seed = (seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const radial = (a, l = 1, y = 0) => [cos(a) * l, y, sin(a) * l];
const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const long = v => hypot(v[0], v[1], v[2]);

/** the reach of the limbs at height u of the crown, 0 the lowest to 1 the top, from five numbers */
function reachAt(widths, u) { const t = u * (widths.length - 1), i = min(floor(t), widths.length - 2); return widths[i] + (t - i) * (widths[i + 1] - widths[i]); }

/** A crown is an egg, widest below its middle. Limbs are spread evenly over it, and what sticks out is drawn back. */
function shell(H, foot, wide, axis) {
  const top = H * 0.965, middle = foot + (top - foot) * 0.4, depth = 1.5 * (middle - foot);
  return {
    limb(a, u, jitter) {
      jitter = min(1.08, max(0.84, jitter)); const s = min(0.97, 1.4 * u - 0.42), peak = max(0, (u - 0.75) / 0.25);
      const k = 0.77 * jitter * (1 - 0.24 * pow(1 - u, 7)) * (1 - peak) + 0.9 * peak, r = wide * sqrt(1 - s * s) * k * (1 - 0.55 * peak);
      return [axis[0] + cos(a) * r, middle + s * k * (s > 0 ? top - middle : depth), axis[2] + sin(a) * r];
    },
    trim(p, limit = 1) {
      const x = p[0] - axis[0], y = p[1] - middle, z = p[2] - axis[2], far = hypot(x / wide, z / wide, y / (y > 0 ? top - middle : depth));
      if (far <= limit) return p; const k = limit / far; return [axis[0] + x * k, middle + y * k, axis[2] + z * k];
    },
  };
}

/**
 * S: H height, R half width of the crown, base where the crown begins (share of H), trunk radius at breast height, all in feet, and
 *    branch: { stem: height of the trunk, share of H; widths: reach of the limbs at five heights; arch, forkLift, dome: 0 open vase to 1 round;
 *    lift, droop, bend, twist, uneven; heavy: how thick the lowest limbs are; limbs, forks, shoots: how many on the trunk, on a limb, on a fork }
 * -> { X, Y, Z: points, PA: the point each grows from, main: the next point of the same limb or -1, r: radius, level: 0 trunk, 1 limb, 2 fork,
 *      shoots: [{ node, p, d: direction and length, fork, light }], boughs: [{ p, r }] the leafy mass each limb holds out, base: a point on every limb }
 */
export function branchTree(S, seed) {
  const { H, R, base, trunk } = S, B = { stem: 0.8, widths: [0.8, 1, 0.9, 0.65, 0.25], arch: 0.1, forkLift: 0.9, dome: 0.7, lift: 0.6, droop: 0.2, bend: 0.3, twist: 0.5, uneven: 0.5, heavy: 1, limbs: 18, forks: 7, shoots: 6, ...S.branch };
  const rng = random(seed), r = () => rng() * 2 - 1, step = max(H / 44, 0.22), tip = 0.027;
  const X = [], Y = [], Z = [], PA = [], main = [], rad = [], level = [], shoots = [], boughs = [];
  const add = (p, from, radius, lv) => { X.push(p[0]); Y.push(p[1]); Z.push(p[2]); PA.push(from); main.push(-1); rad.push(radius); level.push(lv); return X.length - 1; };

  // the line of one stem: it bows up or down, wavers and corrects itself, and never doubles back
  function line(origin, d, n, lv, arch) {
    const len = long(d), l = hypot(d[0], d[2]) || 1, side = lv && l > 1e-3 * len ? [-d[2] / l, 0, d[0] / l] : [0, 0, 0], phase = r() * PI, rough = B.twist * (lv ? 0.075 : 0.017), P = [origin];
    for (let i = 1; i <= n; i++) {
      const t = i / n; let p = plus(origin, d, t); p[1] += len * arch * sin(t * PI); p = plus(p, side, len * rough * (sin(5 * t + phase) - sin(phase)) * 0.65);
      const f = (lv ? 1 : B.bend) * len * rough * 0.32 * min(1, 6 / n); p = plus(p, [r(), r() * 0.6, r()], f);
      if (!lv) { p = plus(p, radial(phase + 6 * t), len * B.bend * 0.06 * t); p[0] += len * (sin(8 * t + phase) - sin(phase)) * 0.013 * B.bend; }
      P.push(p);
    }
    const Q = P.map(p => [...p]); for (let i = 1; i < n; i++) P[i] = [0, 1, 2].map(k => Q[i][k] * 0.48 + (Q[i - 1][k] + Q[i + 1][k]) * 0.26);
    return P;
  }
  // how a stem thins: a swelling where it leaves its parent, then evenly to a tip
  const thin = (radius, t, lv) => radius * (lv ? 1 + 0.28 * exp(-t * 15) : 1) * (tip + (1 - tip) * pow(1 - t, lv ? 0.86 : 0.76));
  const cap = (at, share = 0.9) => at * share / 1.28;
  // puts a line into the tree -> its points
  function stem(P, from, radius, lv) { const N = []; let q = from; for (let i = 1; i < P.length; i++) { const k = add(P[i], q, thin(radius, i / (P.length - 1), lv), lv); if (N.length) main[q] = k; N.push(k); q = k; } return N; }
  const nodeAt = (N, t) => N[max(0, min(N.length - 1, round(t * N.length) - 1))], at = i => [X[i], Y[i], Z[i]];

  // ---- the trunk
  const tall = H * B.stem, lean = S.skew ? radial(rng() * 2 * PI, S.skew * R * 0.5) : [0, 0, 0], T = line([0, 0, 0], [lean[0], tall, lean[2]], round(tall / step), 0, 0), flare = y => 1 + 0.55 * exp(-max(0, y) / (0.9 * trunk));
  const foot = add([0, -0.8, 0], -1, trunk * 1.6, 0), ground = add([0, 0, 0], foot, trunk, 0); main[foot] = ground; const bole = [ground, ...stem(T, ground, trunk, 0)]; main[ground] = bole[1];
  for (const i of bole) rad[i] *= flare(Y[i]);
  const along = t => { const x = t * (T.length - 1), i = min(T.length - 2, floor(x)); return mix(T[i], T[i + 1], x - i); };

  // ---- limbs all round it, each a golden turn on from the one below
  const start = base * H / tall, egg = B.dome > 0 ? shell(H, base * H, R, along(0.7)) : null, offset = r() * PI;
  for (let i = 0; i < B.limbs; i++) {
    const u = (i + 0.5 + r() * 0.32) / B.limbs, a = i * 2.39996 + offset + r() * 0.44, last = i === B.limbs - 1, t = start + (0.986 - start) * u, from = bole[max(1, min(bole.length - 1, round(t * (bole.length - 1))))], o = at(from);
    const wide = reachAt(B.widths, u), reach = R * wide * (0.87 + (0.11 + 0.28 * B.uneven) * r()); let rise = (H - o[1]) * (B.lift * (0.71 + 0.27 * u) + 0.15 * u + 0.115 * r()) * (1 - 0.52 * B.dome * pow(1 - u, 1.4));
    let d = radial(a, reach * 0.77, rise * 0.83); if (egg) { d = mix(d, plus(egg.limb(a, u, reach / (R * wide)), o, -1), B.dome); d = plus(egg.trim(plus(o, d)), o, -1); }
    const len = long(d), girth = min(trunk * (0.48 - 0.405 * u) * (1 + (B.heavy - 1) * (1 - u)) * (1 + 0.35 * B.uneven * r()), cap(rad[from], 1.08)), L = stem(line(o, d, max(4, round(len / step)), 1, B.arch * (1 - 0.55 * u) + 0.027 * r()), from, girth, 1), mass = [0, 0, 0]; let leafy = 0;
    // ---- forks to the left and right of a limb, the last one carries it on
    for (let f = 0; f < B.forks; f++) {
      const v = (f + 0.6 + r() * 0.31) / B.forks, ta = min(0.99, 0.17 + 0.83 * v), n = f === B.forks - 1 ? L[L.length - 2] : nodeAt(L, ta), q = at(n), phi = a + (f % 2 ? 1 : -1) * (f === B.forks - 1 ? 0.25 * r() : 0.32 + (1 - v) * 1.19 + r() * 0.35);
      const ext = max(0.046 * H, len * (0.21 + 0.17 * (1 - v))) * (0.98 + 0.28 * r()); let y = ext * (0.47 + B.lift * 0.55 + r() * 0.52) * B.forkLift * (1 - 0.55 * B.dome * (1 - u)); if (last) y *= 0.5;
      let e = radial(phi, ext * 0.87, y); const el = long(e); if (el > 1.25 * ext) e = e.map(c => c * 1.25 * ext / el); if (egg) e = plus(egg.trim(plus(q, e), 0.95), q, -1);
      const K = stem(line(q, e, max(3, round(long(e) / step)), 2, -0.047 + r() * 0.13), n, min(girth * (0.46 - 0.26 * v), cap(rad[n])), 2), light = 0.68 + 0.39 * rng() + 0.27 * u;
      // ---- leafy shoots along the outer part of a fork, turned to both sides
      for (let m = 0; m < B.shoots; m++) {
        const w = (m + 0.88 + r() * 0.115) / B.shoots, k = nodeAt(K, w), p = at(k), h = phi + (m % 2 ? -1 : 1) * (m === B.shoots - 1 ? 0.3 * r() : 1.2 + r() * 0.95) * (1.15 - 0.45 * w), l = (0.029 * H + 0.28 * ext) * (1 + 0.42 * r());
        let s = radial(h, l, l * (0.48 + 0.8 * r() - B.droop * 1.8)); if (egg) s = plus(egg.trim(plus(p, s)), p, -1);
        shoots.push({ node: k, p, d: s, fork: i * B.forks + f, light }); for (let c = 0; c < 3; c++) mass[c] += p[c] + s[c] * 0.5; leafy++;
      }
    }
    boughs.push({ p: mass.map(c => c / leafy), r: 0.5 * len });
  }
  // the leaves reach the height and the width that were asked for
  let top = 0, out = 0; for (const s of shoots) { top = max(top, s.p[1] + s.d[1]); out = max(out, hypot(s.p[0] + s.d[0], s.p[2] + s.d[2])); }
  const y0 = base * H * 0.8, up = min(1.3, max(0.9, (H * 0.97 - y0) / (top - y0))), wide = min(1.3, max(0.85, R * 0.97 / out)), high = y => y > y0 ? y0 + (y - y0) * up : y, spread = y => 1 + (wide - 1) * min(1, max(0, (y - y0) / (0.25 * H)));
  for (let i = 0; i < X.length; i++) { const k = level[i] ? wide : spread(Y[i]); X[i] *= k; Z[i] *= k; Y[i] = high(Y[i]); }
  for (const s of shoots) { s.p = [X[s.node], Y[s.node], Z[s.node]]; s.d[1] *= up; } for (const b of boughs) b.p = [b.p[0] * wide, high(b.p[1]), b.p[2] * wide];
  return { X, Y, Z, PA, main, rad, level, shoots, boughs };
}

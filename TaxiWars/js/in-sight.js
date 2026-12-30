// What can be seen from where the eye is, and what stands hidden behind other houses. Downtown the walls of a street hide nine tenths of the town; before, all of it was drawn again and again behind them.
// The outlines and heights of the ordinary downtown houses (map-data/downtown/houses.json) are the walls. Round the eye lie BINS directions. From near to far every wall raises the skyline of the directions
// it covers; a thing whose highest point stays under the skyline of all its directions, the skyline of what stands nearer, cannot be seen. Nothing is guessed from a picture and nothing appears late:
// the sums are done for several places round the eye, farther out than it gets until the next answer, and what one of them sees is drawn.
// The same file is the module and the worker it starts, so the sums run beside the picture.
//   const S = createSight({ walls: [{ P: [[x, y], ...], z, top }], things: [[x0, y0, x1, y1, top], ...] })    feet, map directions
//   S.update(x, y, z)  each picture;  S.sees(i)  thing i;  S.version counts the answers. S.on = false: everything is seen
const BINS = 2048, REACH = 4200, RING = 40, { floor, ceil, min, max, hypot, atan2, PI, abs } = Math, TAU = 2 * PI, STEP = TAU / BINS;
const DX = new Float64Array(BINS), DY = new Float64Array(BINS); for (let i = 0; i < BINS; i++) { DX[i] = Math.cos((i + .5) * STEP); DY[i] = Math.sin((i + .5) * STEP); }

/** walls and things as flat numbers. W: start and count of the corners, foot, top, box; C: corners; T: things */
function flat(walls, things) { let n = 0; for (const w of walls) n += w.P.length; const W = new Float64Array(walls.length * 8), C = new Float64Array(n * 2), T = new Float64Array(things.length * 5); let c = 0; walls.forEach((w, i) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const at = c; let A = 0; w.P.forEach((p, k) => { const q = w.P[(k + 1) % w.P.length]; A += p[0] * q[1] - q[0] * p[1]; }); for (const [x, y] of A > 0 ? [...w.P].reverse() : w.P) {      /* clockwise, so that the sides that face an eye outside run from right to left */  C[c * 2] = x; C[c * 2 + 1] = y; c++; x0 = min(x0, x); y0 = min(y0, y); x1 = max(x1, x); y1 = max(y1, y); } W.set([at, w.P.length, w.z, w.top, x0, y0, x1, y1], i * 8); }); things.forEach((t, i) => T.set(t, i * 5)); return { W, C, T }; }

/** marks in out (one byte a thing) all that is seen from x, y, z */
function look({ W, C, T }, x, y, z, out, H, rings) {
  const nw = W.length / 8, nt = T.length / 5, R = ceil(REACH / RING) + 1; for (const r of rings) r.length = 0;
  for (let i = 0; i < nw; i++) { const o = i * 8, foot = W[o + 2], top = W[o + 3]; if (top <= z || z < foot - 1) continue;      // a roof under the eye hides nothing worth the sums; an eye under the street sees past the feet of the houses
    const bx = max(W[o + 4] - x, 0, x - W[o + 6]), by = max(W[o + 5] - y, 0, y - W[o + 7]); if (bx * bx + by * by > REACH * REACH) continue; const a = W[o], n = W[o + 1]; let hit = false;
    for (let k = 0, j = n - 1; k < n; j = k++) { const ax = C[(a + j) * 2] - x, ay = C[(a + j) * 2 + 1] - y, ex = C[(a + k) * 2] - x, ey = C[(a + k) * 2 + 1] - y, side = ax * ey - ay * ex; if (side <= 1e-6) continue;      // only the sides that face the eye
      let b0 = atan2(ay, ax), b1 = atan2(ey, ex); if (b0 < 0) b0 += TAU; if (b1 < b0) b1 += TAU; if (b1 - b0 > PI) continue; const vx = ex - ax, vy = ey - ay; for (let q = ceil(b0 / STEP - .5); q <= floor(b1 / STEP - .5); q++) { const m = q % BINS, dx = DX[m], dy = DY[m], den = dx * vy - dy * vx; if (abs(den) < 1e-9) continue; const d = (ax * vy - ay * vx) / den; if (d < .5) continue; const r = min(R - 1, floor(d / RING)); rings[r].push(m, (top - z) / d); } } }
  H.fill(-1e9); const byRing = look.rings ||= new Map(), order = []; for (let i = 0; i < nt; i++) { if (out[i]) continue; const o = i * 5, bx = max(T[o] - x, 0, x - T[o + 2]), by = max(T[o + 1] - y, 0, y - T[o + 3]), d = hypot(bx, by); if (d < 60) { out[i] = 1; continue; } order.push(i, d); }
  const at = Array.from({ length: R }, () => []); for (let q = 0; q < order.length; q += 2) at[min(R - 1, floor(order[q + 1] / RING))].push(order[q], order[q + 1]);
  for (let r = 0; r < R; r++) { const L = at[r]; for (let q = 0; q < L.length; q += 2) { const o = L[q] * 5, dn = L[q + 1], x0 = T[o] - x, y0 = T[o + 1] - y, x1 = T[o + 2] - x, y1 = T[o + 3] - y, h = T[o + 4] - z, far = hypot(max(abs(x0), abs(x1)), max(abs(y0), abs(y1))), s = h > 0 ? h / dn : h / far;
      const mid = atan2((y0 + y1) / 2, (x0 + x1) / 2); let lo = 0, hi = 0; for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { let d = atan2(cy, cx) - mid; if (d > PI) d -= TAU; else if (d < -PI) d += TAU; lo = min(lo, d); hi = max(hi, d); }
      for (let b = floor((mid + lo) / STEP) - 1, e = floor((mid + hi) / STEP) + 1; b <= e; b++) if (H[(b % BINS + BINS) % BINS] < s) { out[L[q]] = 1; break; } }
    const E = rings[r]; for (let q = 0; q < E.length; q += 2) if (E[q + 1] > H[E[q]]) H[E[q]] = E[q + 1]; }
}
/** from several places round the eye */
function around(F, x, y, z, r, places) { const out = new Uint8Array(F.T.length / 5), H = around.H ||= new Float64Array(BINS), rings = around.rings ||= Array.from({ length: ceil(REACH / RING) + 1 }, () => []); look(F, x, y, z, out, H, rings); for (let k = 0; k < places; k++) { const a = k / places * TAU + .4; look(F, x + Math.cos(a) * r, y + Math.sin(a) * r, z + (k & 1 ? 1.5 : 0), out, H, rings); } return out; }

function createSight({ walls, things }) {
  const F = flat(walls, things); let worker = null, sent = false, bits = null, at = [1e9, 1e9, 1e9], ok = null, id = 0; const M = { on: true, T: things, version: 0, share: 1, get bits() { return bits; }, sees: i => !M.on || !ok || !bits || bits[i] === 1,
    /** where the eye is. An answer holds for SAFE feet round the place it was asked for; outside of it everything counts as seen until the next one comes */
    update(x, y, z) { if (!M.on) return; const d = ok ? hypot(x - ok[0], y - ok[1]) : 1e9, dz = ok ? abs(z - ok[2]) : 1e9; if (ok && (d > M.safe || dz > 4)) { ok = null; M.version++; } if (sent || ok && d < M.safe * .3 && dz < 1.5) return; if (z > 400) return; sent = true; const p = [x, y, z]; if (worker) worker.postMessage({ p, r: M.safe, places: 6 }); else take(p, around(F, x, y, z, M.safe, 6)); }, safe: 30, dispose() { worker?.terminate?.(); } };
  const take = (p, b) => { sent = false; bits = b; ok = p; M.version++; let n = 0; for (const v of b) n += v; M.share = n / b.length; };
  try { if (typeof Worker !== 'undefined') { worker = new Worker(new URL('./in-sight.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => take(data.p, data.b); worker.onerror = e => { console.warn('in sight:', e.message); M.on = false; }; worker.postMessage({ F }); } else M.on = false; } catch { M.on = false; } return M; }

export { createSight, flat, around };
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) { let F = null; self.onmessage = ({ data }) => { if (data.F) { F = data.F; return; } const [x, y, z] = data.p, b = around(F, x, y, z, data.r, data.places); self.postMessage({ p: data.p, b }, [b.buffer]); }; }

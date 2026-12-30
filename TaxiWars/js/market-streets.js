// The market streets of 1928: Randolph Street west of Desplaines (the old Haymarket), Fulton Market and Maxwell Street by Halsted.
// The wagons, horses and goods are those of South Water Street about 1906 (market-goods.js, market-wagons.js), with large delivery trucks among them.
// How they stand is a guess: kerbs on both sides, a free lane in the middle. Coordinates in feet, x east, y north.
import * as THREE from 'three';
import { modelFile, textureFile } from './files.js';
import { openMarket, dress, cornersOf, clash } from './market-wagons.js';
import { MODELS, rng } from './market-goods.js';
// line: middle of the street; half: middle to kerb; lane: half the free roadway; crossing streets are kept clear (CROSS, x)
export const STREETS = [
  { name: 'Randolph Street', line: [[-5092, -772], [-5915.7, -781.6], [-5959.5, -784.5], [-6108, -796.1], [-6246.1, -798.7], [-6521.8, -805.6], [-6654.3, -808.9], [-6785.7, -814.1]], half: 40.5, lane: 13, trucks: .5, slant: 1 },
  { name: 'Fulton Market', line: [[-5119, 97], [-5507, 92], [-5986.2, 87.5]], half: 18.5, lane: 9.2, trucks: .62 },
  { name: 'Maxwell Street', line: [[-5285, -7905.4], [-5720.1, -7917]], half: 18.6, lane: 8, trucks: .15, carts: 1 }];
const CROSS = [-5092, -5507, -5959, -5986, -6246, -6522, -6786], NEAR = 1300;
const SHARE = { grocery: 9, market: 7, hood: 5, dip: 5, canopy: 7, crates: 10, steep: 5, sacks: 8, bales: 4, baskets: 8, tarp: 7, express: 10, rack: 4 };
// The motor trucks among them are the traffic's own (js/traffic.js): parked there, so they look like every other car and can be driven away. Long ones first, then the small ones that had taken the place of half of the wagons by 1928.
const TRUCKS = ['mack_van', 'aa_lorry', 'mack_van', 'aa_lorry', 'a_van', 'a_pickup', 'aa_lorry'], SIZE = { mack_van: { len: 23.4, wide: 7.2 }, aa_lorry: { len: 18, wide: 7 }, a_van: { len: 13.4, wide: 6.2 }, a_pickup: { len: 13.8, wide: 6.2 } };
export function place(density = 1) { const items = [], all = [], r = rng(1928), sum = Object.values(SHARE).reduce((a, b) => a + b), pick = t => { if (r() < t) return TRUCKS[r() * 5 | 0]; if (r() < .48) return TRUCKS[3 + r() * 4 | 0]; let q = r() * sum; for (const m in SHARE) if ((q -= SHARE[m]) <= 0) return m; return 'express'; }, piles = ['pile_low', 'pile_tall', 'pile_tall', 'pile_barrels', 'pile_sacks', 'pile_baskets', 'pile_mixed'];
  for (const S of STREETS) { const P = S.line, C = [0]; for (let i = 1; i < P.length; i++) C.push(C[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = C.at(-1);
    const at = (s, o) => { let i = 1; while (i < P.length - 1 && C[i] < s) i++; const [a, b] = [P[i - 1], P[i]], L = C[i] - C[i - 1], t = (s - C[i - 1]) / L, dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L; return { x: a[0] + (b[0] - a[0]) * t - dy * o, y: a[1] + (b[1] - a[1]) * t + dx * o, yaw: Math.atan2(dx, dy) }; }; // o: to the left of the line
    const open = s => { const x = at(s, 0).x; return s > 12 && s < len - 12 && (S.carts || CROSS.every(c => Math.abs(x - c) > 44)); };
    const add = (m, s, o, turn, walk) => { const p = at(s, o), M = SIZE[m] || MODELS[m], yaw = p.yaw + turn, K = cornersOf(p.x, p.y, yaw, M.len - .4, M.wide - .3); if (!open(s)) return; for (const q of all) if (Math.abs(q.x - p.x) < 27 && clash(q.C, K)) return; const it = { m, x: p.x, y: p.y, yaw, z: 14, C: K, len: M.len, wide: M.wide, walk, street: S }; all.push(it); items.push(it); };
    for (const e of [1, -1]) { let s = 30; while (s < len - 20) { const n = 3 + (r() * 5 | 0), slant = S.slant && r() < .82 ? (r() < .5 ? 1 : -1) * (4 + r() * 30) * Math.PI / 180 : 0, dir = r() < .7 ? 0 : Math.PI;
          for (let i = 0; i < n && s < len - 20; i++) { const cart = S.carts && r() < .86, m = cart ? (r() < .5 ? 'pushcart' : 'pile_stall') : pick(S.trucks), M = SIZE[m] || MODELS[m]; let turn, deep, step; if (slant) { turn = (e > 0 ? Math.PI / 2 : -Math.PI / 2) + slant + (r() - .5) * .1; deep = Math.abs(Math.sin(turn)) * M.len / 2 + Math.abs(Math.cos(turn)) * M.wide / 2; step = M.wide / Math.abs(Math.sin(turn)) + .5 + r() * 1.8; } else { turn = (m === 'pile_stall' ? (e > 0 ? 0 : Math.PI) : dir) + (r() - .5) * .08; deep = M.wide / 2 + .3; step = M.len + 1.2 + r() * 4; }
            if (r() < Math.min(1, density) * .95 && S.half - deep * 2 - 1.1 > S.lane) add(m, s + step / 2, e * (S.half - deep - .7 - r() * .4), turn); s += step; } s += r() < .3 ? 6 + r() * 16 : 0; }
      for (let s = 40; s < len - 30; s += 10 + r() * 6) { if (r() < density * .75) { const m = S.carts && r() < .5 ? 'pile_stall' : piles[r() * piles.length | 0]; add(m, s, e * (S.half + 1 + MODELS[m].wide / 2), m === 'pile_stall' ? (e > 0 ? 0 : Math.PI) : (r() < .5 ? 0 : Math.PI) + (r() - .5) * .1, 1); } } } }
  dress(items.filter(it => !SIZE[it.m])); return items; }
export async function mount({ scene, land, quality = 0, phone = false, year = 1928, top, traffic = null }) {
  const group = new THREE.Group(); group.name = 'market streets'; scene.add(group);
  const trucks = [], M = await openMarket({ THREE, group, base: '', quality: Math.min(quality, 2), phone, year, fine: quality > 0 && !phone, span: [1926, 1932], middle: [-6000, -600], files: [modelFile('market/horse.bin'), textureFile('market/market.webp'), textureFile('market/market-mask.webp')], items: d => { const L = []; for (const it of place(d)) if (SIZE[it.m]) trucks.push(it); else { it.i = L.length; L.push(it); } return L; }, limits: phone ? {} : quality > 1 ? { near: 130, nTri: 420000, mTri: 200000 } : quality ? { near: 90, nTri: 220000, mTri: 120000 } : { density: .92, nTri: 28000, mTri: 24000 } });
  const mids = STREETS.map(S => ({ S, L: M.items.filter(i => i.street === S), ok: 0 })), grid = new Map(); for (const it of M.items) { const k = Math.floor(it.x / 40) + ',' + Math.floor(it.y / 40); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(it); }
  M.reground(it => land.height(it.x, it.y)); let wait = 0;
  if (traffic?.park) for (const it of trucks) { it.car = traffic.park(it.m, it.x, it.y, land.height(it.x, it.y), it.yaw); }
  // the paving comes in squares while one travels: ask how high it lies as long as somebody is near
  const ask = (x, y) => { const a = top?.(x, y); return a > -1e8 ? a : null; };
  const near = (x, y) => STREETS.some(S => S.line.some(p => Math.hypot(p[0] - x, p[1] - y) < NEAR));
  const update = (dt, camera) => { const x = camera.position.x, y = -camera.position.z; group.visible = STREETS.some(S => S.line.some(p => Math.hypot(p[0] - x, p[1] - y) < 5200)); if (!group.visible) { M.stats.triangles = M.stats.calls = M.stats.loading = 0; return; } M.update(camera, dt); if ((wait -= dt) < 0 && near(x, y)) { wait = 2.5; M.reground(it => Math.hypot(it.x - x, it.y - y) < NEAR ? ask(it.x, it.y) : null); for (const { car } of trucks) if (car?.parked && Math.hypot(car.v.x - x, car.v.y - y) < NEAR) { const z = ask(car.v.x, car.v.y); if (z !== null) car.v.z = z; } } };
  // walls: every wagon, truck and pile is a long box
  const solid = (x, y, z, r = 1.2) => { if (!group.visible) return false; const a = Math.floor(x / 40), b = Math.floor(y / 40); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const it of grid.get(i + ',' + j) || []) { const dx = x - it.x, dy = y - it.y, c = Math.cos(it.yaw), s = Math.sin(it.yaw), u = dx * c - dy * s, v = dx * s + dy * c; if (Math.abs(u) < it.wide / 2 - .3 + r && Math.abs(v) < it.len / 2 - .3 + r && !(z > it.z + 12)) return true; } return false; };
  /** the same boxes for the collisions list: for (const w of city.mods.markets.walls()) collisions.add(w); ask again when version has gone up (heights follow the paving) */
  const walls = () => M.solids().map(q => ({ kind: 'cart', line: [q.a, q.b], thick: 2 * q.half, z0: q.z0, z1: q.z1 }));
  return { group, update, solid, walls, setYear: M.setYear, stats: M.stats, items: M.items, market: M, dispose: M.dispose }; }

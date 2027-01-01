/** The finished pieces of the opening, kept in this browser. Working out the ground, the far country and the rivers takes a good part of every start, and it comes out the same each time: the first start keeps what it worked out, the next ones read it.
 *  A piece belongs to one version of the site: GitHub gives all files of a version the same date, and with the next push every kept piece is thrown away and made anew. Anywhere else (a copy on your own computer, where a file may change without its date telling) nothing is kept.
 *  ?keep=0 switches it off. Nothing here may ever stop the game: whatever goes wrong, the piece is simply worked out. */
const Q = new URLSearchParams(location.search), TEST = globalThis.__keep, NAME = 'taxi-wars-opening', MOST = 9e7;
let what = '', version = '', young = false, sum = 0, hits = 0;
const ask = r => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); }), within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('too slow')), ms))]);
const open = (async () => { try { if (Q.get('keep') === '0') return null; if (TEST) { version = 'test'; return TEST; } if (!globalThis.indexedDB) return null;
    const r = await within(fetch(new URL('main.js', import.meta.url), { method: 'HEAD', cache: 'no-store' }), 4000), tag = r.headers.get('etag'), day = r.headers.get('last-modified'), when = Date.parse(day || '');
    if (!r.ok || !tag || !when || !(/github/i.test(r.headers.get('server') || '') || r.headers.get('x-github-request-id'))) return null; version = `${day} ${tag}`; young = Date.now() - when < 18e5;      // right after a push the browser may still hold old files for ten minutes: what they make is not kept
    const o = indexedDB.open(NAME, 1); o.onupgradeneeded = () => o.result.createObjectStore('pieces'); const db = await within(ask(o), 4000); db.onversionchange = () => db.close();
    const old = db.transaction('pieces', 'readwrite').objectStore('pieces'); ask(old.getAllKeys()).then(K => { for (const k of K) if (!k.startsWith(version + '|')) old.delete(k); }).catch(() => {});
    return { get: k => ask(db.transaction('pieces').objectStore('pieces').get(k)), put: (k, v) => ask(db.transaction('pieces', 'readwrite').objectStore('pieces').put(v, k)) }; } catch (e) { console.info('nothing is kept:', e?.message || e); return null; } })();
const size = v => ArrayBuffer.isView(v) ? v.byteLength : v && typeof v === 'object' ? Object.values(v).reduce((a, x) => a + size(x), 0) : 8;
/** how this start differs from others of the same version: year, level, device */ export const opening = s => { what = s; };
/** the piece `name` as it was kept, or else make() and keep that. `sign` says for what it holds (the spot, the sun): another sign, another piece. What make() gives may only hold numbers, words, lists and typed arrays */
export async function kept(name, sign, make) { const S = await open, k = `${version}|${what}|${name}`; if (!S || !what) return make();
  try { const v = await within(S.get(k), 3000); if (v && v.sign === sign) { hits++; return v.piece; } } catch { /* then it is made */ }
  const piece = await make(); if (piece && !young && (sum += size(piece)) < MOST) try { S.put(k, { sign, piece })?.catch?.(() => {}); } catch { /* no room, private window */ } return piece; }
export const keptCount = () => hits;

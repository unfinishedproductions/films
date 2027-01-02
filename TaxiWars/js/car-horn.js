// Horns of the twenties. No recordings: each is built from the way the real thing works, after the pitch and the overtones read off recordings of two old horns (a motor-driven "ahooga" at 360 Hz, a rubber-bulb taxi horn at 243 Hz).
//   const h = createHorn({ audio });   audio() gives the AudioContext that the tyres use, or null before the first touch
//   h.blow(name)                       one tap: the horn of that vehicle (names of js/traffic.js)
//   h.press(name)   h.release()        for as long as the finger stays on it (a bulb runs out of air by itself)
//   blow(name, { far })                far: feet away, for somebody else's horn
// All of them stay below 400 Hz, lose what lies over 1,700 Hz and swell up instead of starting hard.
const KIND = {
  /* rubber bulb and a brass reed, the taxi horn: a puff of air, then two short honks */ bulb: { hz: 243, tones: [.35, 1, .9, .55, .42, .2, .1], tap: [[0, .15], [.23, .24]], most: .55, up: .022, down: .07, bend: .03, air: .5, loud: 1, body: 520 },
  /* an electric motor drives a toothed wheel over a steel plate: it runs up, sings and runs down. Model A and others */ ahooga: { hz: 318, tones: [1, .62, .5, .2, .12, .08], tap: [[0, .62]], most: 3, up: .05, down: .30, run: [.62, .17, .64], air: .32, rattle: 24, loud: .72, body: 620 },
  /* the magneto horn of the Model T: a hoarse buzz that hangs on the engine */ buzz: { hz: 176, tones: [.5, .8, 1, .7, .6, .3, .25, .1], tap: [[0, .34]], most: 3, up: .05, down: .06, bend: .02, air: .18, rattle: 31, loud: .72, body: 560 },
  /* an electric hammer on a plate with a short trumpet, one steady note */ note: { hz: 277, tones: [1, .7, .42, .3, .12, .06], tap: [[0, .38]], most: 3, up: .035, down: .09, bend: .012, air: .06, loud: .74, body: 480 },
  /* two long trumpets a third apart, for dear cars */ pair: { hz: 233, also: 1.26, tones: [1, .6, .3, .14, .06], tap: [[0, .46]], most: 3, up: .05, down: .14, bend: .01, air: .05, loud: .66, body: 420 },
  /* trucks and buses: a big bulb or the air of the brakes */ deep: { hz: 147, also: 1.5, tones: [.7, 1, .8, .5, .3, .18, .08], tap: [[0, .5]], most: 1.4, up: .06, down: .13, bend: .03, air: .35, loud: .9, body: 340 } };
// which vehicle has which, and how far its own horn is off the pitch of its kind
const OF = { yellowcab: ['bulb', 1], yellow25: ['bulb', .93], checker22: ['bulb', 1.08], checker23: ['bulb', 1.03], stude_cab: ['bulb', .88], a_tudor: ['ahooga', 1], a_coupe: ['ahooga', 1.05], a_phaeton: ['ahooga', .96], a_pickup: ['ahooga', .92], a_van: ['ahooga', .9], a_police: ['ahooga', .84], aa_lorry: ['ahooga', .78], t_touring: ['buzz', 1], t_coupe: ['buzz', 1.08], chevrolet: ['note', 1], studebaker: ['note', .89], packard: ['pair', .94], duesenberg: ['pair', .84], racer: ['pair', 1.06], mack_van: ['deep', 1], mack_coal: ['deep', .89], bus_open: ['deep', 1.12], bus_roofed: ['deep', 1.06] };
export const hornOf = name => { const [k, f] = OF[name] || OF.yellowcab, K = KIND[k]; return { ...K, kind: k, hz: K.hz * f, f }; };
export function createHorn({ audio }) {
  let A = null, out = null, white = null, held = null; const waves = {};
  const wake = () => { const a = audio(); if (!a) return false; if (A === a) return true; A = a; out = A.createGain(); out.gain.value = .085; const top = A.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 1700; out.connect(top); top.connect(A.destination); const n = A.sampleRate; white = A.createBuffer(1, n, n); const d = white.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return true; };
  const wave = (k, K) => waves[k] ||= (() => { const n = K.tones.length + 1, re = new Float32Array(n), im = new Float32Array(n); K.tones.forEach((v, i) => { im[i + 1] = v * (i & 1 ? 1 : -1); }); return A.createPeriodicWave(re, im); })();
  /** one honk from t to t + len; len Infinity: until end() is called */
  function honk(H, t, len, loud) {
    const K = H, f = K.hz, g = A.createGain(), body = A.createBiquadFilter(), P = []; g.gain.value = 0; body.type = 'peaking'; body.frequency.value = K.body; body.Q.value = 1.2; body.gain.value = 5; g.connect(body); body.connect(out);
    for (const r of K.also ? [1, K.also] : [1]) { const o = A.createOscillator(); o.setPeriodicWave(wave(H.kind, K)); const hz = f * r; o.frequency.value = hz * (K.run ? K.run[0] : 1 - K.bend); if (K.run) o.frequency.setTargetAtTime(hz, t + .03, K.run[1] * .55); else o.frequency.setTargetAtTime(hz, t, .035); o.connect(g); o.start(t); P.push([o, hz]); }
    if (K.rattle) { const l = A.createOscillator(), d = A.createGain(); l.type = 'triangle'; l.frequency.value = K.rattle * H.f; d.gain.value = .16; const a = A.createGain(); a.gain.value = 1; l.connect(d); d.connect(a.gain); g.disconnect(); g.connect(a); a.connect(body); l.start(t); P.push([l, 0]); }
    const s = A.createBufferSource(), b = A.createBiquadFilter(), a = A.createGain(); s.buffer = white; s.loop = true; b.type = 'bandpass'; b.frequency.value = K.body * 1.5; b.Q.value = .7; a.gain.value = 0; s.connect(b); b.connect(a); a.connect(body); s.start(t, Math.random() * .6); a.gain.setTargetAtTime(K.air * .5 * loud, t, .03); a.gain.setTargetAtTime(K.air * .22 * loud, t + .09, .05); P.push([s, 0]);
    g.gain.setTargetAtTime(K.loud * loud, t + .01, K.up);
    const end = at => { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(0, at, K.down * (K.run ? .55 : .5)); a.gain.cancelScheduledValues(at); a.gain.setTargetAtTime(0, at, K.down * .6); for (const [o, hz] of P) { if (hz) o.frequency.setTargetAtTime(hz * (K.run ? K.run[2] : 1 - K.bend * 1.6), at, K.down * (K.run ? .5 : 1)); o.stop(at + K.down * 6 + .1); } };
    if (len < 99) end(t + len); return end; }
  return {
    blow(name, { far = 0 } = {}) { if (!wake()) return false; const H = hornOf(name), t = A.currentTime + .005, loud = 1 / (1 + (far / 30) ** 1.5); if (loud < .02) return false; for (const [at, len] of H.tap) honk(H, t + at, len, loud); return true; },
    press(name) { if (!wake()) return false; this.release(); const H = hornOf(name), t = A.currentTime + .005; held = { end: honk(H, t, Infinity, 1), t, H }; held.timer = setTimeout(() => this.release(), H.most * 1000); return true; },
    release() { if (!held) return; const { end, t, H } = held; clearTimeout(held.timer); held = null; end(Math.max(A.currentTime, t + H.tap[H.tap.length - 1][1] * .8)); } };
}

// The voice of the four tyres of the car you drive. Nothing is a recording that starts and stops: every wheel sounds as its own rubber moves over the road, taken from the springs' sums in cab.js.
//   const s = createTireSound();   s.update(wheels, dt, on)    each frame; wheels: S.wheels of js/cab.js: rub (m/s of sliding), skid (W that go into it), use (share of the grip asked for, 1 = all), load (N), lock, kind, soft, water, v
// Rubber on hard, dry paving sticks and slips some 500 to 1,100 times a second: that is the squeal.
//   a wheel close to its limit sings thin and high; one that slides howls lower and rougher; the more weight on it the lower; a locked wheel screeches lowest and steadily; a spinning one climbs with its speed
//   setts chop it into beats, one a stone; wet paving hisses; on dirt loose stones rattle and crunch, grass swishes, mud slaps and sucks. None of these squeal
const cl = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// by kind: 0 unknown, 1 paving, 2 setts, 3 dirt, 4 grass, 5 mud, 6 water. squeal: how much of it sings; hiss: loudness of the loose noise, hz and q its colour, roll: what is heard of it when the wheel only rolls
export const VOICE = [[.8, .3, 1500, .6, .02], [1, .34, 1700, .6, .02], [.5, .55, 900, .7, .10], [0, .85, 1250, .5, .12], [0, .42, 2600, .4, .05], [0, .7, 420, .7, .12], [0, .6, 900, .4, .2]].map(([squeal, hiss, hz, q, roll]) => ({ squeal, hiss, hz, q, roll }));
/** what one wheel should sound like now: tone 0..1 and its pitch, rough 0..1 (how unsteady), noise 0..1 and its colour. heat: 0..1, warm rubber is softer and sounds lower */
export function tireVoice(w, i, rest, heat = 0, out = {}) {
  const k = VOICE[w.kind] || VOICE[0], v = Math.abs(w.v || 0), rub = w.rub || 0, load = cl((w.load || 0) / rest, 0, 2.5), touch = ss(.05, .3, load), wet = ss(.001, .008, w.water || 0), use = w.use || 0;
  const slide = ss(.9, 1.25, use), sing = ss(.74, .98, use) * (1 - slide), move = ss(.35, 1.6, rub), power = Math.sqrt(cl((w.skid || 0) / 16000, 0, 1.6));
  out.tone = k.squeal * touch * (1 - wet * .85) * (sing * .22 * ss(2.5, 7, v) * ss(.25, 1, rub + .1 * v * sing) + slide * move * (.25 + .75 * power));
  const front = i < 2 ? 1 : .88, own = 1 + (i & 1 ? .027 : -.021);
  out.hz = front * own * (sing > slide ? 1010 : w.lock ? 610 : 700 + 150 * ss(1, 9, rub)) * (1.14 - .15 * load) * (1 - .1 * heat) + (w.lock ? 0 : 11 * Math.min(v, 14));
  out.rough = cl((w.lock ? .25 : .35) + .5 * slide * ss(3, 10, rub) + (w.kind === 2 ? .5 : 0), 0, 1);
  out.noise = touch * (k.hiss * (slide * move * (.3 + .7 * power) + .25 * (1 - slide) * ss(.3, 1.5, rub)) + k.roll * ss(1, 14, v) * Math.min(1.2, load) + wet * .22 * ss(3, 15, v));
  out.color = k.hz * (1 + .35 * ss(2, 12, Math.max(v, rub))) * (wet ? 1.5 : 1); out.q = k.q; out.beat = w.kind === 2 ? Math.max(v, rub) / .33 : 0; return out;
}
export function createTireSound({ rest = [2700, 3200], context = null, few = false } = {}) {
  let A = context, out = null, voices = null, noises = null; const V = {}, heat = [0, 0, 0, 0];
  let dead = false; const start = () => { if (dead) return false; try { A ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); if (A.state === 'suspended') A.resume(); } catch { dead = true; return false; } if (out) return true;
    out = A.createGain(); out.gain.value = 0; const lid = A.createDynamicsCompressor(); lid.threshold.value = -16; lid.ratio.value = 5; out.connect(lid); lid.connect(A.destination);
    // saw-toothed, as rubber that sticks and lets go, with two of its upper tones stronger: the body of the tyre rings there
    const N = 14, re = new Float32Array(N), im = new Float32Array(N); for (let k = 1; k < N; k++) im[k] = (k === 2 ? .85 : k === 3 ? .6 : k === 5 ? .4 : 1 / k ** 1.15) * (k & 1 ? 1 : -1); const wave = A.createPeriodicWave(re, im);
    const n = A.sampleRate * 2, white = A.createBuffer(1, n, A.sampleRate), slow = A.createBuffer(1, n, A.sampleRate), a = white.getChannelData(0), b = slow.getChannelData(0); let l = 0, m = 0; for (let i = 0; i < n; i++) { a[i] = Math.random() * 2 - 1; l += (a[i] - l) * .012; m += (l - m) * .03; b[i] = (l * 7 + m * 9) * Math.min(1, i / 2000, (n - i) / 2000); }
    const loop = (buf, at) => { const s = A.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, at); return s; }, pan = x => { const p = A.createStereoPanner?.() || A.createGain(); if (p.pan) p.pan.value = x; p.connect(out); return p; };
    voices = (few ? [0, 2] : [0, 1, 2, 3]).map(i => { const o = A.createOscillator(), wob = A.createGain(), g = A.createGain(), rough = A.createGain(), amp = A.createGain(), f = A.createBiquadFilter(), top = A.createBiquadFilter(); o.setPeriodicWave(wave); o.frequency.value = 800; const j = loop(slow, i * .47); wob.gain.value = 0; j.connect(wob); wob.connect(o.frequency); g.gain.value = 0; amp.gain.value = 1; rough.gain.value = 0; j.connect(rough); rough.connect(amp.gain);
      f.type = 'peaking'; f.frequency.value = 1500; f.gain.value = 7; f.Q.value = 1.1; top.type = 'lowpass'; top.frequency.value = 4200; o.connect(f); f.connect(top); top.connect(amp); amp.connect(g); g.connect(pan((i & 1 ? .4 : -.4) * (few ? 0 : 1))); o.start(); return { i, o, wob, g, rough, f }; });
    noises = [0, 1].map(e => { const s = loop(white, e * .8), f = A.createBiquadFilter(), g = A.createGain(), b = A.createOscillator(), d = A.createGain(), mid = A.createGain(); f.type = 'bandpass'; g.gain.value = 0; b.type = 'square'; b.frequency.value = 20; d.gain.value = 0; mid.gain.value = 1; b.connect(d); d.connect(mid.gain); s.connect(f); f.connect(mid); mid.connect(g); g.connect(out); b.start(); return { f, g, b, d }; }); return true; };
  return { get context() { return A; },
    /** loud: the game's own volume, 0..1 */ update(W, dt, on = true, loud = 1) {
      if (!on) return;
      if (!start()) return; if (A.state === 'suspended' && !context) return; const t = A.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(.5 * loud, t, .06); out.gain.setTargetAtTime(0, t + .4, .08);      // no news for .4 s (a pause, another tab, out of the car): silence
      const N = [0, 0], C = [0, 0], Q = [.6, .6], B = [0, 0];
      for (let i = 0; i < 4; i++) { const w = W[i], f = i >> 1; heat[i] += ((w.skid > 2500 ? 1 : 0) - heat[i]) * Math.min(1, dt * (w.skid > 2500 ? .7 : .35)); tireVoice(w, i, rest[f], heat[i], V); if (V.noise > N[f]) { C[f] = V.color; Q[f] = V.q; B[f] = V.beat; } N[f] = Math.hypot(N[f], V.noise);
        const o = voices.find(q => q.i === i); if (!o) continue; let tone = V.tone; if (few) tone = Math.max(tone, tireVoice(W[i + 1], i + 1, rest[f], heat[i + 1], {}).tone); o.g.gain.setTargetAtTime(tone * .2, t, tone > o.was ? .018 : .05); o.was = tone; if (tone > .004) { o.o.frequency.setTargetAtTime(V.hz, t, .03); o.wob.gain.setTargetAtTime(V.hz * (.03 + .12 * V.rough), t, .05); o.rough.gain.setTargetAtTime(.35 + 1.1 * V.rough, t, .05); o.f.frequency.setTargetAtTime(V.hz * 2.1, t, .05); } }
      noises.forEach((q, f) => { q.g.gain.setTargetAtTime(Math.min(1.1, N[f]) * .28, t, .04); if (N[f] > .004) { q.f.frequency.setTargetAtTime(C[f], t, .06); q.f.Q.setTargetAtTime(Q[f], t, .1); } q.d.gain.setTargetAtTime(B[f] ? .45 : 0, t, .05); if (B[f]) q.b.frequency.setTargetAtTime(cl(B[f], 3, 70), t, .05); }); } };
}

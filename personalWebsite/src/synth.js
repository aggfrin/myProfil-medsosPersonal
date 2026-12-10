// Sintesis suara prosedural: tidak butuh file audio. Output: Float32Array mono 22.05 kHz.
export const SR = 22050;
const TAU = Math.PI * 2;

let seed = 1337;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
const gen = (dur, fn) => { const n = Math.floor(dur * SR), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = fn(i / SR, i); return o; };
const lp = (a, k) => { let y = 0; for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] = y; } return a; };
const mix = (...l) => { const o = new Float32Array(Math.max(...l.map(a => a.length))); for (const a of l) for (let i = 0; i < a.length; i++) o[i] += a[i]; return o; };
const gain = (a, g) => { for (let i = 0; i < a.length; i++) a[i] *= g; return a; };
const sine = (f, t) => Math.sin(TAU * f * t);

export function makeSounds() {
  const step = mix(
    gain(lp(gen(.14, t => rnd() * Math.exp(-t * 36)), .3), 2.6),
    gen(.14, t => sine(85, t) * Math.exp(-t * 45) * .55));
  const land = mix(
    gen(.34, t => sine(52, t) * Math.exp(-t * 11) * .9),
    gain(lp(gen(.34, t => rnd() * Math.exp(-t * 26)), .25), 1.8));
  const jump = gain(lp(gen(.24, t => rnd() * Math.sin(Math.PI * t / .24)), .38), 1.7);
  const ladder = gen(.14, t => (sine(520 - 1500 * t, t) * Math.exp(-t * 34) + sine(780, t) * Math.exp(-t * 52) * .4) * .8);
  const tick = gen(.07, t => (rnd() * .6 + sine(1900 + rnd() * 900, t)) * Math.exp(-t * 85));
  const open = gen(1.0, t => (sine(660, t) + sine(990, t) * .5 + sine(1320, t) * .25) * Math.exp(-t * 4.5) * (1 - Math.exp(-t * 250)) * .35);

  // Ambien 8 detik, loop mulus: sinus berkelipatan siklus bulat + angin berfilter yang di-crossfade.
  const D = 8, N = D * SR, F = SR; // F = panjang crossfade
  const wind = new Float32Array(N + F); for (let i = 0; i < wind.length; i++) wind[i] = rnd();
  lp(wind, .02);
  for (let i = 0; i < F; i++) { const w = i / F; wind[i] = wind[i] * w + wind[N + i] * (1 - w); }
  const amb = gen(D, (t, i) =>
    sine(41.25, t) * .22 + sine(55, t) * .2 * (.7 + .3 * sine(1 / D, t)) + sine(82.5, t) * .08 * (.6 + .4 * sine(2 / D, t)) + wind[i] * 7.5);
  const norm = (a, peak) => { let m = 1e-9; for (const v of a) m = Math.max(m, Math.abs(v)); return gain(a, peak / m); };
  return { tick: norm(tick, .6), step: norm(step, .9), land: norm(land, .95), jump: norm(jump, .7), ladder: norm(ladder, .8), open: norm(open, .6), amb: norm(amb, .7) };
}

export function toWavBlobURL(samples) {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const tag = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tag(8, 'WAVE'); tag(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  tag(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return { buffer: buf, url: () => URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })) };
}

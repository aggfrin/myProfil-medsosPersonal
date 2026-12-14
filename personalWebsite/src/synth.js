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


/* ---------- Suara PEMBUKAAN (jangkrik, gemerisik rumput, desir) & langkah per permukaan (rumput/kayu/batu/logam) ---------- */
export function makeOpeningSounds() {
  const crickets = (() => {                                      // beberapa jangkrik berbeda: kicau 3 denyut berulang, loop 8 dtk (kelipatan bulat)
    const D = 8, N = D * SR, o = new Float32Array(N);
    const voices = [[4180, 2.0, 0.0, .6], [4620, 1.5, 0.37, .45], [3890, 2.5, 0.71, .4], [5010, 1.0, 0.19, .3]];
    for (let i = 0; i < N; i++) { const t = i / SR; let v = 0;
      for (const [f, rate, ph, g] of voices) { const u = (t * rate + ph) % 1, gate = u < 0.34 ? Math.pow(Math.max(0, Math.sin(Math.PI * ((u * 3 * 3) % 1))), 1.2) : 0; const slow = 0.5 + 0.5 * Math.sin(TAU * (t / D) * 1 + ph * 6); v += Math.sin(TAU * f * t) * gate * g * slow; }
      o[i] = v * 0.4; }
    return o; })();
  const rustle = gen(1.6, t => rnd() * (0.5 + 0.5 * Math.sin(TAU * 9 * t + 1.3 * Math.sin(TAU * 3 * t))) * Math.sin(Math.PI * Math.min(1, t / 1.6)) ** 1.2);
  const rustleF = svf(rustle, () => 3200, 0.9, 'bp');
  const whoosh = (() => { const n = Math.floor(1.8 * SR), raw = new Float32Array(n); for (let i = 0; i < n; i++) raw[i] = rnd();
    const y = svf(raw, i => 260 + 1900 * Math.sin(Math.PI * i / n), 1.6, 'bp'); for (let i = 0; i < n; i++) y[i] *= Math.pow(Math.sin(Math.PI * i / n), 1.6); return y; })();
  const stepGrass = mix(gain(lp(gen(.2, t => rnd() * Math.exp(-t * 20)), .12), 3.2), gen(.2, t => sine(70, t) * Math.exp(-t * 34) * .4));
  const stepWood = mix(gen(.3, t => (sine(165, t) + sine(310, t) * .55) * Math.exp(-t * 22) * .8), gain(lp(gen(.3, t => rnd() * Math.exp(-t * 70)), .4), 1.1));
  const stepStone = mix(gen(.22, t => sine(95, t) * Math.exp(-t * 38) * .7), gain(lp(gen(.22, t => rnd() * Math.exp(-t * 90)), .7), 1.4), gen(.22, t => sine(1450, t) * Math.exp(-t * 60) * .18));
  const stepMetal = mix(gen(.5, t => (sine(690, t) + sine(1130, t) * .6 + sine(1710, t) * .35) * Math.exp(-t * 14) * .35), gen(.5, t => sine(110, t) * Math.exp(-t * 30) * .6), gain(lp(gen(.5, t => rnd() * Math.exp(-t * 80)), .6), 1));
  fade(rustleF, .05, .3); fade(whoosh, .05, .3); fade(stepGrass, .002, .03); fade(stepWood, .002, .04); fade(stepStone, .001, .03); fade(stepMetal, .001, .08);
  return { crickets: normA(crickets, .6), rustle: normA(rustleF, .7), whoosh: normA(whoosh, .6), step_grass: normA(stepGrass, .85), step_wood: normA(stepWood, .9), step_stone: normA(stepStone, .9), step_metal: normA(stepMetal, .9) };
}

/* ---------- Suara PERAYAAN & MESIN (kemenangan: fanfare, tepuk tangan, kembang api, konfeti, mesin penurun indeks) ---------- */
export function makeCelebrationSounds() {
  const note = (f, t0, d, g = 1) => t => { const u = t - t0; if (u < 0 || u > d) return 0; let v = 0; for (let k = 1; k <= 8; k++) v += Math.sin(TAU * f * k * u + 0.3 * k) / k * (k < 5 ? 1.2 : 0.6);
    const vib = 1 + 0.004 * Math.sin(TAU * 5.5 * u); void vib; return v * g * Math.min(1, u / 0.015) * Math.exp(-Math.max(0, u - d * 0.55) * 5 / d) * 0.5; };
  const notes = [[392, 0.0, 0.16], [523.25, 0.16, 0.16], [659.25, 0.32, 0.16], [783.99, 0.48, 0.5], [659.25, 1.02, 0.14], [783.99, 1.16, 0.14], [1046.5, 1.32, 1.5]]
    .flatMap(([f, t0, d]) => [note(f, t0, d), note(f / 2, t0, d, 0.6), note(f * 1.5, t0, d, 0.35)]);
  const fanfare = lp(gen(3.1, t => { let v = 0; for (const n of notes) v += n(t); return v; }), 0.45);
  const applause = (() => {                                       // ratusan tepukan acak, ramai lalu surut
    const D = 4.2, o = new Float32Array(Math.floor(D * SR)); const N = 520;
    for (let c = 0; c < N; c++) { const u = (rnd() + 1) / 2, t0 = Math.pow(u, 1.3) * (D - 0.2) * 0.92, a = (0.25 + (rnd() + 1) * 0.35) * Math.sin(Math.PI * Math.min(1, t0 / D) ** 0.6), len = Math.floor((0.008 + (rnd() + 1) * 0.01) * SR), s0 = Math.floor(t0 * SR);
      let y = 0; for (let i = 0; i < len && s0 + i < o.length; i++) { y += 0.35 * (rnd() - y); o[s0 + i] += (rnd() - y * 0.6) * a * Math.exp(-i / (len * 0.35)); } }
    return o;
  })();
  const pop = mix(gen(.5, t => rnd() * Math.exp(-t * 38)), gen(.5, t => sine(130 * Math.exp(-t * 7), t) * Math.exp(-t * 16) * .9), gen(.5, t => t > .02 ? (rnd() * .35) * Math.exp(-(t - .02) * 12) : 0));
  const firework = (() => { let p = 0; const o = gen(1.9, t => {
      const w = t < .55 ? (p += TAU * (500 + 2100 * t / .55) / SR, Math.sin(p) * .25 * (t / .55)) : 0, b = t > .55 ? (t - .55) : -1;
      return w + (b >= 0 ? (rnd() * Math.exp(-b * 6) * .9 + sine(58, b) * Math.exp(-b * 4.5) * .9 + (rnd() * Math.exp(-(((b * 25) % 1)) * 9) * Math.exp(-b * 1.4) * .25)) : 0); });
    return lp(o, .5); })();
  const machine = (() => { const D = 3, N = D * SR, o = new Float32Array(N);        // motor + roda gigi + rantai, loop mulus (frekuensi = kelipatan bulat)
    for (let i = 0; i < N; i++) { const t = i / SR; let v = 0; for (let k = 1; k <= 7; k++) v += Math.sin(TAU * 56 * k * t + k) / k * (0.9 - 0.1 * k);
      v *= 0.55 + 0.3 * Math.sin(TAU * 4 * t); const tk = (t * 8) % 1; v += (rnd() * Math.exp(-tk * 55) * 0.8) + Math.sin(TAU * 140 * t) * Math.exp(-tk * 30) * 0.4; const ch = (t * 14) % 1; v += rnd() * Math.exp(-ch * 90) * 0.22; o[i] = v; }
    return lp(o, 0.5); })();
  const clank = mix(gen(1.3, t => sine(72, t) * Math.exp(-t * 7) * .9), gen(1.3, t => (sine(1210, t) + sine(1830, t) * .7 + sine(2740, t) * .45) * Math.exp(-t * 6.5) * .25), gain(lp(gen(1.3, t => rnd() * Math.exp(-t * 28)), .35), 1.6));
  const chime = gen(2.4, t => { let v = 0; for (const [f, d] of [[880, 0], [1318.5, .12], [1760, .26], [2637, .42]]) { const u = t - d; if (u > 0) v += sine(f, u) * Math.exp(-u * 2.6) * .35; } return v; });
  fade(fanfare, .005, .4); fade(applause, .05, .8); fade(pop, .001, .05); fade(firework, .005, .3); fade(clank, .001, .1); fade(chime, .002, .5);
  return { fanfare: normA(fanfare, .85), applause: normA(applause, .8), pop: normA(pop, .9), firework: normA(firework, .85), machine: normA(machine, .8), clank: normA(clank, .95), chime: normA(chime, .7) };
}

/* ---------- Suara khusus MODE ATMOSFER: angin, derit, tetesan, gagak jauh, jebakan, gerbang, tuas, dll. ---------- */
const normA = (a, peak) => { let m = 1e-9; for (const v of a) m = Math.max(m, Math.abs(v)); return gain(a, peak / m); };
const fade = (a, i, o) => { const n = a.length, fi = Math.floor(i * SR), fo = Math.floor(o * SR); for (let k = 0; k < Math.min(fi, n); k++) a[k] *= k / fi; for (let k = 0; k < Math.min(fo, n); k++) a[n - 1 - k] *= k / fo; return a; };
/* filter state-variable (Chamberlin): fc (Hz) boleh berubah tiap sampel; mode 'bp' | 'lp' */
function svf(src, fcFn, q, mode) {
  const o = new Float32Array(src.length); let low = 0, band = 0;
  for (let i = 0; i < src.length; i++) {
    const f = 2 * Math.sin(Math.PI * Math.min(fcFn(i), 3500) / SR), high = src[i] - low - band / q;
    band += f * high; low += f * band; o[i] = mode === 'lp' ? low : band;
  }
  return o;
}
function loopWind(D, mk) {                 // loop mulus: LFO berkelipatan siklus bulat + sambungan crossfade
  const N = D * SR, F = Math.floor(SR * 1.5), raw = new Float32Array(N + F); for (let i = 0; i < raw.length; i++) raw[i] = rnd();
  const out = mk(raw, N), r = new Float32Array(N);
  for (let i = 0; i < N; i++) r[i] = out[i];
  for (let i = 0; i < F; i++) { const w = i / F; r[i] = r[i] * w + out[N + i] * (1 - w); }
  return r;
}
export function makeAtmosphereSounds() {
  const wind = loopWind(12, (raw, N) => {      // gemuruh angin rendah, mengembang & surut
    const lf = (i, n, ph) => Math.sin(Math.PI * 2 * n * i / N + ph);
    const y = svf(raw, i => 150 + 110 * (0.5 + 0.5 * lf(i, 1, 0.4)) + 60 * (0.5 + 0.5 * lf(i, 3, 1.1)), 0.9, 'lp');
    for (let i = 0; i < y.length; i++) y[i] *= 0.55 + 0.45 * lf(i, 1, 2.0) * (0.7 + 0.3 * lf(i, 2, 0.3));
    return y;
  });
  const howl = loopWind(10, (raw, N) => {      // siulan tipis (bandpass sempit) yang menyapu naik-turun
    const lf = (i, n, ph) => Math.sin(Math.PI * 2 * n * i / N + ph);
    const y = svf(raw, i => 520 + 230 * lf(i, 1, 0.2) + 80 * lf(i, 4, 1.3), 22, 'bp');
    let ph = 0;
    for (let i = 0; i < y.length; i++) {
      const g = Math.pow(Math.max(0, 0.5 + 0.5 * lf(i, 2, 0.9)), 2), f = 520 + 230 * lf(i, 1, 0.2);
      ph += Math.PI * 2 * (f * 1.5 + 6 * lf(i, 37, 0)) / SR; y[i] = (y[i] * 5 + Math.sin(ph) * 0.12) * g;
    }
    return y;
  });
  let ph = 0;
  const creak = gen(1.2, t => {
    const f = 78 + 46 * Math.sin(t * 5.1) + 30 * t + rnd() * 6; ph += TAU * f / SR;
    const stick = Math.pow(Math.abs(Math.sin(TAU * (13 + 6 * t) * t)), 2.5);
    return (Math.sin(ph) + 0.55 * Math.sin(2 * ph + 1) + 0.35 * Math.sin(3 * ph)) * stick * Math.sin(Math.PI * t / 1.2) * 0.8;
  });
  lp(creak, 0.35);
  const drip = gen(0.9, t => (sine(1400 * Math.exp(-t * 9) + 420, t) * Math.exp(-t * 16) + (t > 0.21 ? sine(1100 * Math.exp(-(t - .21) * 9) + 350, t) * Math.exp(-(t - .21) * 16) * .3 : 0)) * .9);
  let cp = 0;
  const caw = (t0, len, f0) => t => {
    const t1 = t - t0; if (t1 < 0 || t1 > len) return 0;
    const f = f0 * (1.15 - 0.45 * t1 / len); cp += TAU * f / SR; let v = 0; for (let k = 1; k <= 7; k++) v += Math.sin(k * cp) / k * (k > 2 && k < 6 ? 1.4 : 0.8);
    return v * (0.55 + 0.45 * Math.sin(TAU * 85 * t1)) * Math.sin(Math.PI * t1 / len) * 0.7;
  };
  const c1 = caw(0.05, 0.22, 520), c2 = caw(0.42, 0.26, 470), c3 = caw(0.82, 0.3, 440);
  const crow = lp(gen(1.3, t => c1(t) + c2(t) + c3(t)), 0.22);
  const thump = mix(gen(1.4, t => sine(38 + 12 * Math.exp(-t * 4), t) * Math.exp(-t * 3.2)), gain(lp(gen(1.4, t => rnd() * Math.exp(-t * 6)), .05), 2.2));
  const chain = gen(1.0, t => { let v = 0; for (let k = 0; k < 9; k++) { const t0 = k * .095 + (k % 3) * .012, d = t - t0; if (d > 0) v += (sine(2100 + k * 170, d) + .6 * sine(3300 - k * 90, d)) * Math.exp(-d * 70) * (.5 + (k % 3) * .25); } return v; });
  const snap = mix(gen(.6, t => (rnd() * .8 + sine(1900, t) * .5) * Math.exp(-t * 55)), gen(.6, t => sine(170, t) * Math.exp(-t * 18) * .9), gen(.6, t => (sine(2650, t) + sine(3900, t) * .4) * Math.exp(-t * 9) * .22));
  const plate = mix(gen(.35, t => sine(110 - 40 * t, t) * Math.exp(-t * 20) * .9), gain(lp(gen(.35, t => rnd() * Math.exp(-t * 60)), .5), 1.2));
  const lever = mix(gen(.7, t => sine(92, t) * Math.exp(-t * 16) * .9 + (t > .32 ? sine(70, t) * Math.exp(-(t - .32) * 14) * .8 : 0)), gain(lp(gen(.7, t => rnd() * (Math.exp(-t * 70) + (t > .32 ? Math.exp(-(t - .32) * 70) : 0))), .45), 1.4));
  const rock = mix(gen(1.1, t => sine(46 + 10 * Math.exp(-t * 6), t) * Math.exp(-t * 4.5)), gain(lp(gen(1.1, t => rnd() * Math.exp(-t * 8)), .12), 2.4),
    gen(1.1, t => t > .25 ? rnd() * Math.exp(-((t * 17) % 1) * 12) * Math.exp(-t * 3) * .3 : 0));
  const gate = lp(gen(1.7, t => (((48 * t) % 1) * 2 - 1) * .5 * (0.7 + 0.3 * sine(7, t)) + rnd() * .35), .06);
  const reveal = gen(3.6, t => {
    const env = Math.min(1, t / 1.3) * Math.exp(-Math.max(0, t - 1.3) / 1.2), shimmer = 0.6 + 0.4 * sine(5, t);
    return ((sine(196, t) + sine(294, t) * .8 + sine(392, t) * .6 + sine(588, t) * .35) * .5 + sine(1176, t) * .05 * shimmer) * env;
  });
  const sawl = gen(1, t => { let v = 0; for (let k = 1; k <= 9; k++) v += sine(118 * k, t) / k; return v * (0.7 + 0.3 * sine(6, t)) + sine(2360, t) * .06; });
  const beat = gen(1.1, t => sine(52, t) * Math.exp(-t * 26) + .8 * (t > .27 ? sine(46, t) * Math.exp(-(t - .27) * 30) : 0));
  let sp = 0;                                                       // "crot": semburan basah + gelembung + cipratan jatuh
  const splat = mix(
    gain(lp(gen(.7, t => rnd() * Math.exp(-t * 14)), .22), 3.2),
    gen(.7, t => { sp += TAU * (260 * Math.exp(-t * 9) + 55) / SR; return Math.sin(sp) * Math.exp(-t * 11) * .9; }),
    gen(.7, t => { let v = 0; for (const [t0, f] of [[.07, 420], [.15, 330], [.26, 260], [.4, 210]]) { const d = t - t0; if (d > 0) v += Math.sin(TAU * (f + 900 * d) * d) * Math.exp(-d * 55) * .5; } return v; }),
    gain(lp(gen(.7, t => t > .3 ? rnd() * Math.exp(-((t - .3) * 22 % 1) * 14) * Math.exp(-(t - .3) * 6) : 0), .3), 1.4));
  fade(splat, .001, .08); fade(creak, .02, .15); fade(drip, .003, .05); fade(crow, .02, .2); fade(chain, .002, .05); fade(gate, .25, .4); fade(rock, .002, .1); fade(snap, .001, .05);
  return { wind: normA(wind, .8), howl: normA(howl, .6), creak: normA(creak, .8), drip: normA(drip, .7), crow: normA(crow, .7), thump: normA(thump, .9), chain: normA(chain, .7),
    snap: normA(snap, .95), plate: normA(plate, .8), lever: normA(lever, .85), rock: normA(rock, .95), gate: normA(gate, .7), reveal: normA(reveal, .7), splat: normA(splat, .95), sawl: normA(sawl, .5), beat: normA(beat, .9) };
}

export function toWavBlobURL(samples, sr = SR) {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const tag = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tag(8, 'WAVE'); tag(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  tag(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return { buffer: buf, url: () => URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })) };
}


/* ---------- MUSIK SUNDA (prosedural, 44,1 kHz): kacapi petik, suling bambu, goong. Laras pelog degung (da-mi-na-ti-la, perkiraan),
   irama bebas ala tembang Sunda, tempo sangat pelan, dengan gema ruang. Dibuat bertahap (async) supaya tidak membekukan halaman. ---------- */
export const MUSIC_SR = 44100;
export const MUSIC_DUR = 72;
export async function makeSundaMusic() {
  const R = MUSIC_SR, N = MUSIC_DUR * R, buf = new Float32Array(N), T2 = Math.PI * 2;
  let sd = 20260601; const r2 = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296 * 2 - 1; };
  const yieldUI = () => new Promise(res => setTimeout(res, 0));
  const CENTS = [0, 130, 540, 700, 830], F0 = 146.83;                       // da mi na ti la (perkiraan degung), da = D3
  const fz = (d, base = F0) => base * Math.pow(2, (CENTS[((d % 5) + 5) % 5] + 1200 * Math.floor(d / 5)) / 1200);
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function pluck(t0, f, g, dur = 5) {                                       // kacapi: Karplus-Strong, senar berlogam lembut
    const P = Math.max(2, Math.round(R / f)), line = new Float32Array(P); let prev = 0;
    for (let i = 0; i < P; i++) { prev += 0.5 * (r2() - prev); line[i] = prev * 1.6; }
    const n = Math.floor(dur * R), s0 = Math.floor(t0 * R); let idx = 0;
    for (let i = 0; i < n && s0 + i < N; i++) {
      const a = line[idx], b = line[(idx + 1) % P]; line[idx] = (a + b) * 0.5 * 0.9972; idx = (idx + 1) % P;
      buf[s0 + i] += a * g * Math.min(1, i / 40) * Math.exp(-i / (R * dur * 0.55));
    }
  }
  function flute(t0, f, dur, g, glide = 0.975) {                            // suling bambu: napas, vibrato yang tumbuh perlahan
    const n = Math.floor((dur + 0.9) * R), s0 = Math.floor(t0 * R); let ph = 0, nz = 0;
    for (let i = 0; i < n && s0 + i < N; i++) {
      const t = i / R, att = sstep(0, 0.28, t), rel = t < dur ? 1 : Math.exp(-(t - dur) * 5.5);
      const swell = 1 + 0.1 * Math.sin(T2 * 0.45 * t), vib = 0.0058 * sstep(0.5, 1.6, t) * Math.sin(T2 * 5.0 * t);
      const fi = f * (glide + (1 - glide) * sstep(0, 0.16, t)) * (1 + vib); ph += T2 * fi / R;
      nz += 0.3 * (r2() - nz); const breath = (r2() - nz) * (0.07 + 0.1 * Math.exp(-t * 7));
      buf[s0 + i] += (Math.sin(ph) + 0.2 * Math.sin(2 * ph + 0.4) + 0.06 * Math.sin(3 * ph) + breath) * att * rel * swell * g;
    }
  }
  function gong(t0, f, g, dur = 11) {                                       // goong: sebagian nada tidak harmonis, surut sangat lambat
    const n = Math.floor(dur * R), s0 = Math.floor(t0 * R), P = [[1, 1, 0.45], [1.51, 0.55, 0.7], [2.43, 0.3, 1.1], [3.2, 0.18, 1.6], [4.16, 0.1, 2.2]];
    for (let i = 0; i < n && s0 + i < N; i++) {
      const t = i / R; let v = 0; for (const [m, a, d] of P) v += Math.sin(T2 * f * m * t + (m > 1.2 ? 0.3 * Math.sin(T2 * 0.7 * t) : 0)) * a * Math.exp(-t * d * 0.7);
      buf[s0 + i] += v * g * Math.min(1, t / 0.012);
    }
  }
  // --- lapisan 1: goong + dengung rendah
  gong(0.4, 73.4, 0.5); gong(27, 73.4, 0.34); gong(55.5, 73.4, 0.4, 14); await yieldUI();
  for (let i = 0; i < N; i++) { const t = i / R, e = sstep(0, 9, t) * (1 - sstep(54, 68, t)); buf[i] += (Math.sin(T2 * 73.4 * t) * 0.05 + Math.sin(T2 * 73.4 * 1.498 * t + 1) * 0.022) * e * (0.8 + 0.2 * Math.sin(T2 * 0.09 * t)); }
  await yieldUI();
  // --- lapisan 2: kacapi, arpeggio sangat pelan, tidak persis rata
  const PAT = [0, 4, 3, 2, 3, 2, 1, 2];
  for (let k = 0, t = 2.2; t < 62; k++) {
    const step = k % 8, vol = (1 - 0.8 * sstep(44, 60, t)), hum = r2() * 0.05;
    if (k > 40 && k % 2) { t += 1.0; continue; }                            // menjelang akhir: makin jarang
    if (step === 0) pluck(t + hum, fz(0), 0.5 * vol, 6.5);                  // bunyi bas
    if (step === 4) pluck(t + hum, fz(3), 0.38 * vol, 6);
    pluck(t + 0.04 + hum, fz(PAT[step] + 5), (step % 2 ? 0.22 : 0.3) * vol, 4.6);
    if (k % 16 === 6) pluck(t + 0.5, fz(PAT[step] + 10), 0.12 * vol, 3.4);   // percikan nada tinggi
    t += 0.92 + (step === 7 ? 0.35 : 0) + r2() * 0.03;
    if (k % 6 === 5) await yieldUI();
  }
  // --- lapisan 3: suling, melodi bebas (tembang), masuk perlahan
  const MEL = [
    [9.5, 4 + 5, 3.4, .0], [13.3, 3 + 5, 2.2, 0], [15.7, 2 + 5, 1.8, 0], [17.7, 3 + 5, 1.3, 0], [19.2, 1 + 5, 4.6, 0],
    [25.2, 5 + 5, 2.6, 0], [28.0, 4 + 5, 1.7, 0], [29.9, 3 + 5, 1.5, 0], [31.6, 4 + 5, 2.2, 0], [34.0, 2 + 5, 4.2, 0],
    [40.2, 6 + 5, 3.2, 0], [43.6, 5 + 5, 2.2, 0], [46.0, 4 + 5, 2.6, 0], [48.8, 2 + 5, 1.6, 0], [50.6, 3 + 5, 1.6, 0], [52.5, 0 + 5, 8.0, 0],
  ];
  for (const [t0, d, dur] of MEL) {
    flute(t0, fz(d), dur, 0.2 * (1 - 0.5 * sstep(50, 66, t0)));
    if (dur > 2 && d % 2) flute(t0 - 0.2, fz(d + 1), 0.2, 0.09, 1);          // hiasan (cecegan) singkat sebelum nada panjang
  }
  await yieldUI();
  // --- gema ruang (Schroeder): comb paralel + allpass, tail panjang
  const wet = new Float32Array(N), combs = [[0.0297, 0.84], [0.0371, 0.83], [0.0411, 0.82], [0.0437, 0.81], [0.0533, 0.8]];
  for (const [dl, fb] of combs) { const D = Math.floor(dl * R), line = new Float32Array(D); let p = 0, lpv = 0;
    for (let i = 0; i < N; i++) { const y = line[p]; lpv += 0.35 * (y - lpv); line[p] = buf[i] + lpv * fb; wet[i] += y * 0.22; p = (p + 1) % D; } await yieldUI(); }
  for (const [dl, gA] of [[0.005, 0.7], [0.0017, 0.7]]) { const D = Math.floor(dl * R), line = new Float32Array(D); let p = 0;           // allpass: y = -g*x + tertunda; tertunda' = x + g*y
    for (let i = 0; i < N; i++) { const x = wet[i], dly = line[p], y = -gA * x + dly; line[p] = x + gA * y; wet[i] = y; p = (p + 1) % D; } }
  let peak = 1e-9; for (let i = 0; i < N; i++) { buf[i] = buf[i] * 0.78 + wet[i] * 0.9; }
  const FADE = 3.5 * R; for (let i = 0; i < N; i++) { if (i > N - FADE) buf[i] *= (N - i) / FADE; peak = Math.max(peak, Math.abs(buf[i])); }
  const g = 0.86 / peak; for (let i = 0; i < N; i++) buf[i] *= g;
  return buf;
}

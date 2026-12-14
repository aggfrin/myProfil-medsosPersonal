// Howler.js sebagai mesin audio. Sumber suara dibuat prosedural (synth.js), jadi tanpa file aset.
// Mode atmosfer menambah: angin berlapis (gemuruh + siulan) yang mengikuti hembusan, derit/tetesan/gagak jauh acak,
// detak jantung saat dekat bahaya, dengung gergaji, serta efek jebakan/gerbang/tuas. Di mode terang semuanya diam (volume 0).
import * as H from 'howler';
import { makeSounds, makeAtmosphereSounds, makeCelebrationSounds, makeOpeningSounds, makeSundaMusic, toWavBlobURL, MUSIC_SR } from './synth.js';

const Howl = H.Howl || (H.default && H.default.Howl);
const Howler = H.Howler || (H.default && H.default.Howler);
const BASE = { tick: .35, step: .5, land: .7, jump: .4, ladder: .5, open: .6, amb: .42,
  wind: .55, howl: .3, creak: .5, drip: .4, crow: .3, thump: .6, chain: .5, snap: .8, plate: .6, lever: .7, rock: .9, gate: .6, reveal: .7, splat: .9, sawl: .5, beat: .6, crickets: .22, rustle: .6, whoosh: .45, step_grass: .5, step_wood: .55, step_stone: .55, step_metal: .5, fanfare: .8, applause: .7, pop: .7, firework: .7, machine: .6, clank: .8, chime: .6, sunda: .85 };
const LOOPS = new Set(['amb', 'wind', 'howl', 'sawl', 'beat', 'machine', 'crickets']);
const ATM_ONLY = new Set(['wind', 'howl', 'sawl', 'beat', 'machine', 'crickets']);          // loop yang volumenya dikendalikan per frame
const rr = (a, b) => a + Math.random() * (b - a);

export function createAudio() {
  let ready = false, muted = false, envK = 1, ambFrom = 0, musicWant = null, musicBuilding = false; const snd = {};
  const cd = { creak: rr(5, 10), drip: rr(2, 5), crow: rr(14, 30), thump: rr(30, 60) }, last = {};
  try { muted = localStorage.getItem('limbo3d-mute') === '1'; } catch (e) {}

  /* Penyusunan suara BERTAHAP: sintesis ~60 detik audio sekaligus membekukan halaman (terutama di HP) dan membuat suara telat/patah-patah.
     Sekarang: suara inti dulu, sisanya dikerjakan di sela-sela frame. Master diberi kompresor supaya lapisan suara tidak saling menumpuk & pecah. */
  const add = (set, atm = false) => {
    for (const k of Object.keys(set)) {
      if (snd[k]) continue;
      snd[k] = new Howl({ src: [toWavBlobURL(set[k]).url()], format: ['wav'], volume: ATM_ONLY.has(k) ? 0 : BASE[k], loop: LOOPS.has(k) });
    }
    for (const k of ATM_ONLY) if (set[k] && snd[k]) { snd[k].volume(0); snd[k].play(); }
  };
  function master() {
    try {
      const ctx = Howler.ctx, mg = Howler.masterGain; if (!ctx || !mg) return;
      const c = ctx.createDynamicsCompressor(); c.threshold.value = -16; c.knee.value = 18; c.ratio.value = 4; c.attack.value = 0.004; c.release.value = 0.25;
      mg.disconnect(); mg.connect(c); c.connect(ctx.destination);
    } catch (e) {}
  }
  function start() {                       // panggil dari gestur pengguna pertama (aturan autoplay browser)
    if (ready || !Howl) return; ready = true;
    add(makeSounds()); master(); Howler.mute(muted); ambFrom = performance.now();
    snd.amb.fade(0, BASE.amb, 2500); snd.amb.play();
    const later = [() => add(makeOpeningSounds()), () => add(makeAtmosphereSounds()), () => add(makeCelebrationSounds()), buildMusic];
    const run = () => { const f = later.shift(); if (f) { f(); setTimeout(run, 60); } };
    setTimeout(run, 120);
  }
  async function buildMusic() {            // musik Sunda dibuat async (tidak memblokir), siap sebelum ending
    if (musicBuilding || snd.sunda) return; musicBuilding = true;
    try {
      const pcm = await makeSundaMusic();
      snd.sunda = new Howl({ src: [toWavBlobURL(pcm, MUSIC_SR).url()], format: ['wav'], volume: 0, loop: false, html5: false });
      if (musicWant) musicStart();
    } catch (e) { console.warn('[audio] musik gagal dibuat', e); }
  }
  /* musik ending: start sekali; music(v, rate) mengatur volume 0..1 dan kecepatan (turun = melambat & merendah); musicStop() mematikan total */
  function musicStart() { musicWant = true; const h = snd.sunda; if (!ready || !h || h._on) return; h._on = true; h.volume(0); h.rate(1); h.play(); }
  function music(v, rate = 1) { const h = snd.sunda; if (!h || !h._on) return; const c = Math.round(Math.max(0, v) * BASE.sunda * 400) / 400; if (h._lv !== c) { h._lv = c; h.volume(c); } if (h._rt !== rate) { h._rt = rate; h.rate(rate); } }
  function musicStop() { musicWant = null; const h = snd.sunda; if (!h) return; try { h.stop(); } catch (e) {} h._on = false; h._lv = -1; h.volume(0); }
  const setEnv = k => { envK = clamp01(k); };
  document.addEventListener('visibilitychange', () => { if (ready) Howler.mute(document.hidden ? true : muted); });
  function play(name, { rate = 1, vol = 1, pan = 0 } = {}) {
    const h = snd[name]; if (!ready || muted || !h || name === 'sunda') return;
    const now = performance.now(); if (last[name] && now - last[name] < 40) return; last[name] = now;   // cegah tumpukan suara identik
    const id = h.play(); h.rate(rate, id); h.volume(BASE[name] * vol * (ATM_ONLY.has(name) ? 1 : (name === 'tick' || name.startsWith('step') ? 1 : 0.4 + 0.6 * envK)), id);
    if (pan) { try { h.stereo(pan, id); } catch (e) {} }
  }
  function toggleMute() {
    muted = !muted; try { localStorage.setItem('limbo3d-mute', muted ? '1' : '0'); } catch (e) {}
    if (ready) Howler.mute(muted); return muted;
  }
  // Angin ambien sedikit menguat saat karakter bergerak/memanjat.
  function energy(v) { if (!ready || !snd.amb || performance.now() - ambFrom < 2600) return; const c = Math.round(BASE.amb * (0.8 + 0.5 * v) * envK * 200) / 200; if (snd.amb._lv !== c) { snd.amb._lv = c; snd.amb.volume(c); } }
  const set = (k, v) => { const h = snd[k]; if (!h) return; const c = Math.round(v * 200) / 200; if (h._lv !== c) { h._lv = c; h.volume(c); } };
  /* v: tingkat mode atmosfer 0..1, gust: hembusan 0..1 (sama dengan yang dipakai latar visual) */
  function atmosphere(v, gust) {
    if (!ready) return;
    v *= envK;
    set('wind', BASE.wind * v * (0.45 + 0.75 * gust));
    set('howl', BASE.howl * v * Math.pow(gust, 1.6));
    if (snd.wind) snd.wind.rate(0.92 + 0.14 * gust);
    set('crickets', BASE.crickets * v * (1 - 0.7 * gust));       // jangkrik sunyi saat angin kencang
  }
  const machine = v => { if (ready) set('machine', BASE.machine * clamp01(v) * envK); if (ready && snd.machine) snd.machine.rate(0.8 + 0.5 * clamp01(v)); };
  const saw = v => { if (ready) set('sawl', BASE.sawl * clamp01(v) * envK); };
  const beat = v => { if (ready) set('beat', BASE.beat * clamp01(v) * envK); };
  /* suara latar acak (hanya mode atmosfer): derit kayu, tetes air, gagak jauh, dentum jauh */
  function ambient(dt, v) {
    if (!ready || v < 0.5 || envK < 0.2) return;
    cd.creak -= dt; cd.drip -= dt; cd.crow -= dt; cd.thump -= dt;
    if (cd.creak < 0) { cd.creak = rr(7, 16); play('creak', { rate: rr(0.7, 1.15), vol: rr(0.3, 0.7), pan: rr(-0.8, 0.8) }); }
    if (cd.drip < 0) { cd.drip = rr(2.5, 9); play('drip', { rate: rr(0.8, 1.3), vol: rr(0.3, 0.8), pan: rr(-0.9, 0.9) }); }
    if (cd.crow < 0) { cd.crow = rr(18, 40); play('crow', { rate: rr(0.85, 1.1), vol: rr(0.35, 0.7), pan: rr(-0.9, 0.9) }); }
    if (cd.thump < 0) { cd.thump = rr(35, 80); play('thump', { rate: rr(0.8, 1.0), vol: rr(0.3, 0.6) }); }
  }
  return { start, play, toggleMute, energy, atmosphere, saw, beat, machine, ambient, musicStart, music, musicStop, setEnv, get musicReady() { return !!snd.sunda; }, get muted() { return muted; } };
}
const clamp01 = v => Math.max(0, Math.min(1, v));

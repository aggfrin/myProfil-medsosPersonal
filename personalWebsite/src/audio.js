// Howler.js sebagai mesin audio. Sumber suara dibuat prosedural (synth.js), jadi tanpa file aset.
import * as H from 'howler';
import { makeSounds, toWavBlobURL } from './synth.js';

const Howl = H.Howl || (H.default && H.default.Howl);
const Howler = H.Howler || (H.default && H.default.Howler);
const BASE = { tick: .35, step: .5, land: .7, jump: .4, ladder: .5, open: .6, amb: .42 };

export function createAudio() {
  let ready = false, muted = false; const snd = {};
  try { muted = localStorage.getItem('limbo3d-mute') === '1'; } catch (e) {}

  function start() {                       // panggil dari gestur pengguna pertama (aturan autoplay browser)
    if (ready || !Howl) return; ready = true;
    const s = makeSounds();
    for (const k of Object.keys(s)) {
      snd[k] = new Howl({ src: [toWavBlobURL(s[k]).url()], format: ['wav'], volume: BASE[k], loop: k === 'amb' });
    }
    Howler.mute(muted);
    snd.amb.fade(0, BASE.amb, 2500); snd.amb.play();
  }
  function play(name, { rate = 1, vol = 1 } = {}) {
    const h = snd[name]; if (!ready || muted || !h) return;
    const id = h.play(); h.rate(rate, id); h.volume(BASE[name] * vol, id);
  }
  function toggleMute() {
    muted = !muted; try { localStorage.setItem('limbo3d-mute', muted ? '1' : '0'); } catch (e) {}
    if (ready) Howler.mute(muted); return muted;
  }
  // Angin ambien sedikit menguat saat karakter bergerak/memanjat.
  function energy(v) { if (ready && snd.amb) snd.amb.volume(BASE.amb * (0.8 + 0.5 * v)); }
  return { start, play, toggleMute, energy, get muted() { return muted; } };
}

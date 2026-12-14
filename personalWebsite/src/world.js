// Memetakan DOM halaman menjadi dunia game (koordinat halaman, px, y ke bawah):
// kartu + gambar (foto profil, ikon) = pijakan, duri lantai,
// pintu atas (kiri atas) = tempat respawn di semua mode, pintu bawah (kanan bawah) = satu-satunya tempat ganti mode, ledge awal di bawah pintu atas.
import { camNow, toW } from './view.js';
const root = document.documentElement;

export const DOOR_W = 32, DOOR_H = 60;                         // ~1,5x tinggi karakter (40 px)
const START_TOP = 150;                                         // puncak ledge awal (px dari atas dokumen)

/* ----- pijakan tambahan khusus MODE TERANG: setiap kata, tombol, & garis di halaman bisa diinjak / dipegang tepinya -----
   Tiap kata = satu pijakan datar setinggi huruf kapital (semua huruf dalam satu kata rata, jadi jalan di atas teks mulus).
   Hasil ukur disimpan sebentar (koordinat dokumen) agar tidak mengukur ulang tata letak tiap frame. */
const TXT = '.profile-title,.intro p,.social-type,.social-info h2,.main-footer p,.footer-caption,#copy-message';
const PILL = '.follow-link,#copy-link-button,.footer-line';
let fhCache = { at: -9, key: '', list: [] };
function footholds(t, key) {
  if (key === fhCache.key && t - fhCache.at < 0.3) return fhCache.list;
  const sx = window.scrollX, sy = window.scrollY, list = [], rg = document.createRange();
  const shown = el => { const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none'; };
  let n = 0;
  document.querySelectorAll(PILL).forEach(el => {                         // tombol berbentuk pil & garis footer
    if (!shown(el)) return; const r = el.getBoundingClientRect(); if (r.width < 3 || r.height < 1) return;
    list.push({ id: 'btn' + n++, type: 'btn', l: r.left + sx, r: r.right + sx, t: r.top + sy, b: r.bottom + sy });
  });
  document.querySelectorAll(TXT).forEach(el => {                          // teks: pijakan per kata
    if (!shown(el)) return;
    const fs = parseFloat(getComputedStyle(el).fontSize) || 12, tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) {
      const nd = tw.currentNode, re = /\S+/g; let m;
      while ((m = re.exec(nd.nodeValue))) {
        rg.setStart(nd, m.index); rg.setEnd(nd, m.index + m[0].length);
        const r = rg.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
        list.push({ id: 'txt' + n++, type: 'txt', l: r.left + sx, r: r.right + sx, t: r.top + sy + fs * 0.27, b: r.bottom + sy });   // 0.27em = tinggi huruf kapital dari tepi atas kotak teks
      }
    }
  });
  fhCache = { at: t, key, list }; return list;
}

export function collectWorld({ cards, vw, vh, t, dark = true, sealed = false }) {   // dark=false: mode terang, tanpa duri
  const { x: sx, y: sy } = camNow(), bd = document.body;            // mode atmosfer: ukuran dokumen dari body (transform tidak ikut), koordinat dari kamera virtual
  const docH = dark ? Math.max(bd.offsetHeight, vh) : Math.max(root.scrollHeight, vh), docW = dark ? Math.max(bd.offsetWidth, root.clientWidth) : root.clientWidth, floor = docH - 16;
  const R = el => { const r = toW(el.getBoundingClientRect()); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
  const plats = [], spikes = [], doors = [];
  const spawnX = Math.min(90, Math.max(40, docW * 0.1));
  // (titik lantai kiri lama di atas dipakai main.js versi sekarang)
  if (!dark) for (const f of footholds(t, docW + 'x' + docH)) plats.push(f);          // mode terang: semua yang terlihat bisa dipanjat

  const cardR = cards.map((c, i) => { const r = R(c); plats.push({ id: 'card' + i, type: 'card', i, ...r }); return r; });
  if (!(dark && sealed)) document.querySelectorAll('.social-icon').forEach((el, k) => plats.push({ id: 'img' + k, type: 'img', ...R(el) }));   // setiap gambar = pijakan (mode atmosfer: baru ada setelah teka-teki selesai)

  let prof = null, profBox = null, profInfo = null;
  const pe = document.querySelector('.profile-picture');
  if (pe) {                                                    // lingkaran -> tutup datar selebar 62% di puncaknya
    const r = R(pe), cx = (r.l + r.r) / 2, hw = (r.r - r.l) * 0.31; profBox = r;
    prof = { id: 'prof', type: 'prof', l: cx - hw, r: cx + hw, t: r.t + 2, b: r.b, cx };
    profInfo = { cx, l: cx - hw, r: cx + hw, t: r.t + 2 };
    if (!(dark && sealed)) plats.push(prof);
  }

  /* ----- ledge awal + pintu kiri atas (mode terang: karakter muncul membelakangi pintu ini) ----- */
  const sl = 16;
  let sr = sl + Math.max(96, Math.min(190, docW * 0.24));
  if (profBox && profBox.t < START_TOP + 16 && profBox.b > START_TOP - DOOR_H) sr = Math.min(sr, profBox.l - 10);   // jangan menutupi foto profil
  sr = Math.max(sr, sl + DOOR_W + 20);
  if (dark) sr = sl + DOOR_W + 64;                              // mode atmosfer: ledge pendek di kiri, lalu turun ke koridor di dasar
  if (!dark) plats.push({ id: 'start', type: 'ledge', l: sl, r: sr, t: START_TOP, b: START_TOP + 16 });   // mode atmosfer: tanpa ledge & pintu awal
  const dl = sl + 12, startDoor = { id: 'door-top', l: dl, r: dl + DOOR_W, t: START_TOP - DOOR_H, b: START_TOP, cx: dl + DOOR_W / 2, to: null, inner: dark ? 'dark' : 'light' };   // pintu atas: tempat respawn (semua mode), tidak mengganti mode

  /* ----- pintu bawah (kanan bawah): satu-satunya tempat mengganti mode (terang <-> gelap) ----- */
  const er = docW - 20, toMode = dark ? 'light' : 'dark', exitDoor = { id: 'door-bottom', l: er - DOOR_W, r: er, t: floor - DOOR_H, b: floor, cx: er - DOOR_W / 2, to: toMode, inner: toMode };
  if (!dark) doors.push(startDoor);
  doors.push(exitDoor);

  const top = { x: startDoor.cx, feet: START_TOP, face: 1 };   // respawn SELALU di pintu atas (mode terang maupun gelap)
  const spawn = { light: top, dark: { x: 96, feet: floor, face: 1 } };   // mode atmosfer: titik respons di BAWAH (dasar koridor, kiri), bukan di pintu atas

  return { sx, sy, vw, vh, docH, docW, floor, spawnX, spawn, doors, plats, cards: plats.filter(p => p.type === 'card'), spikes, prof, profInfo };
}

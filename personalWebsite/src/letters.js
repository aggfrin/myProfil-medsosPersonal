// Setiap huruf di halaman = DOM biasa (tampilan asli utuh) sampai terkena: diinjak, ditendang, atau kena gelombang pendaratan.
// Saat lepas, huruf menjadi klon yang digerakkan benda dinamis Rapier; huruf asli disembunyikan sebagai penahan tata letak.
import { PPU } from './physics.js';
import { camNow, toW } from './view.js';

const SEL = '.profile-title,.intro p,.social-type,.social-info h2,.follow-link,.main-footer p,.footer-caption,#copy-link-button,#copy-message';
const DYN = '#copy-link-button,#copy-message';          // teksnya ditulis ulang oleh skrip halaman -> dibungkus ulang otomatis
const MAX_FREE = 420;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

export function createLetters(phys, onScatter) {
  const layer = document.createElement('div'); layer.id = 'limbo-letters'; document.body.appendChild(layer);
  let list = [], nFree = 0, busy = false, timer = 0;

  function wrapEl(el) {
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode);
    const added = [];
    for (const n of nodes) {
      if (!n.nodeValue.trim() || (n.parentElement && n.parentElement.closest('.lw'))) continue;
      const frag = document.createDocumentFragment();
      n.nodeValue.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        const w = document.createElement('span'); w.className = 'lw'; w.setAttribute('aria-hidden', 'true');
        for (const ch of part) {
          const s = document.createElement('span'); s.className = 'lt'; s.textContent = ch; w.appendChild(s);
          const L = { el: s, ch, owner: el, st: 0, cx: 0, cy: 0, w: 0, h: 0 }; list.push(L); added.push(L);
        }
        frag.appendChild(w);
      });
      n.parentNode.replaceChild(frag, n);
    }
    if (!el.getAttribute('aria-label') && /^(H[1-6]|A|BUTTON)$/.test(el.tagName)) el.setAttribute('aria-label', el.textContent.trim());
    return added;
  }

  function measure(Ls) {
    for (const L of Ls) { const r = toW(L.el.getBoundingClientRect()); L.cx = r.left + r.width / 2; L.cy = r.top + r.height / 2; L.w = r.width; L.h = r.height; }
  }

  const mo = new MutationObserver(recs => {                 // tombol/pesan salin-tautan menulis ulang teksnya
    if (busy) return;
    const els = new Set(recs.map(r => r.target.nodeType === 1 ? r.target.closest(SEL) : r.target.parentElement && r.target.parentElement.closest(SEL)).filter(Boolean));
    busy = true;
    els.forEach(el => {
      list = list.filter(L => { if (L.owner !== el) return true; if (L.st === 1) { phys.removeBody(L.body); L.clone.remove(); nFree--; } return false; });
      measure(wrapEl(el));
    });
    busy = false; mo.takeRecords();
  });

  function build() {
    busy = true; document.querySelectorAll(SEL).forEach(wrapEl); busy = false;
    document.querySelectorAll(DYN).forEach(el => mo.observe(el, { childList: true, characterData: true, subtree: true }));
    mo.takeRecords(); recache();
  }
  /* Kembalikan teks asli (dipakai saat kembali ke mode terang): span per huruf dilepas, klon & benda fisika dihapus. */
  function unbuild() {
    clearTimeout(timer); mo.disconnect();
    for (const L of list) if (L.st === 1 || L.st === 2) { if (L.st === 1) phys.removeBody(L.body); L.clone.remove(); }
    busy = true;
    const parents = new Set();
    document.querySelectorAll('.lw').forEach(w => { parents.add(w.parentNode); w.replaceWith(document.createTextNode(w.textContent)); });
    parents.forEach(p => p && p.normalize());
    busy = false; list = []; nFree = 0;
  }
  function recache() { measure(list.filter(L => L.st === 0)); }

  function detach(L, vx, vy, spin) {
    if (L.st !== 0 || nFree >= MAX_FREE) return false;
    if (document.documentElement.classList.contains('limbo-sealed')) return false;   // indeks masih tersegel (tersembunyi): hurufnya tidak boleh muncul sendiri
    const r = toW(L.el.getBoundingClientRect()), cs = getComputedStyle(L.el);
    L.cx = r.left + r.width / 2; L.cy = r.top + r.height / 2;
    const c = document.createElement('span'); c.className = 'fl'; c.textContent = L.ch;
    Object.assign(c.style, { left: r.left + 'px', top: r.top + 'px', fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight,
      color: cs.color, letterSpacing: cs.letterSpacing, textTransform: cs.textTransform, lineHeight: r.height + 'px', width: r.width + 'px', textAlign: 'center' });
    layer.appendChild(c); L.el.style.visibility = 'hidden';
    const fs = parseFloat(cs.fontSize) || 12;
    L.body = phys.addLetter(L.cx, L.cy, Math.max(r.width, fs * 0.5), fs, vx, vy, spin);
    L.clone = c; L.st = 1; L.slept = false; nFree++; onScatter && onScatter(); return true;
  }

  /* Tendangan: tubuh pemain menabrak huruf saat bergerak cepat. */
  function kick(px, feet, heightPx, vx, vy) {
    const top = feet - heightPx;
    for (const L of list) {
      if (L.st !== 0 || Math.abs(L.cx - px) > 11 + L.w / 2 || L.cy < top - L.h / 2 || L.cy > feet + L.h / 2) continue;
      const d = Math.sign(L.cx - px) || (vx >= 0 ? 1 : -1);
      detach(L, clamp(vx * 0.85, -380, 380) + d * rnd(60, 200), rnd(120, 420) + Math.max(0, -vy) * 0.25, rnd(-11, 11));
    }
  }

  /* Injakan / gelombang pendaratan: huruf dalam radius r terlempar menjauhi titik (x, y). */
  function disturb(x, y, r, power, max = 99) {
    const hit = [];
    for (const L of list) { if (L.st !== 0) continue; const d = Math.hypot(L.cx - x, L.cy - y); if (d < r) hit.push([d, L]); }
    hit.sort((a, b) => a[0] - b[0]);
    for (const [d, L] of hit.slice(0, max)) {
      const dx = L.cx - x, dy = L.cy - y, k = 1 - d / (r * 1.25), n = Math.hypot(dx, dy) || 1;
      detach(L, (dx / n) * rnd(160, 420) * power * k + rnd(-60, 60), -(dy / n) * rnd(120, 300) * power * k + rnd(120, 340) * power, rnd(-14, 14));
    }
  }

  function update() {                                       // sinkronkan klon DOM dengan benda Rapier
    for (const L of list) {
      if (L.st !== 1) continue;
      const b = L.body, slp = b.isSleeping(); if (slp && L.slept) continue;
      const p = b.translation();
      L.clone.style.transform = `translate(${(p.x * PPU - L.cx).toFixed(1)}px,${(-p.y * PPU - L.cy).toFixed(1)}px) rotate(${(-b.rotation()).toFixed(3)}rad)`;
      L.slept = slp;
    }
  }

  function reset() {                                        // RAPIKAN: semua huruf melayang kembali ke tempatnya
    const back = list.filter(L => L.st === 1);
    for (const L of back) {
      phys.removeBody(L.body); L.st = 2;
      L.clone.style.transition = 'transform .75s cubic-bezier(.2,.9,.2,1)'; L.clone.style.transform = 'translate(0px,0px) rotate(0rad)';
    }
    nFree = 0; clearTimeout(timer);
    timer = setTimeout(() => { for (const L of back) { L.clone.remove(); L.el.style.visibility = ''; L.st = 0; } recache(); }, 800);
  }

  return { build, unbuild, recache, kick, disturb, update, reset, get free() { return nFree; }, get total() { return list.length; } };
}

// MODE ATMOSFER (pengganti mode gelap) — gaya Limbo:
//  - latar berlapis dengan parallax (gunung -> reruntuhan -> hutan pinus -> pohon -> pohon dekat), makin dekat makin gelap & tajam
//  - kabut bergerak di antara lapisan, sinar bulan volumetrik, partikel debu, vignette, film grain
//  - benda depan (karakter, tanah, rintangan) hitam pekat digambar oleh main.js / CSS; modul ini hanya latar & efek.
// Semua digambar prosedural di kanvas 2D: tanpa aset gambar.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- bentuk lapisan (digambar di kanvas LW x LH; garis tanah = sisi bawah) ---------- */
function drawCliffs(g, W, H, r, sc) {
  const p1 = r() * 6, p2 = r() * 6, p3 = r() * 6, step = 10 * sc;
  g.beginPath(); g.moveTo(0, H + 30);
  for (let x = 0; x <= W + step; x += step) {
    const u = x / W; let h = 0.5 + 0.22 * Math.sin(u * TAU * 1.3 + p1) + 0.14 * Math.sin(u * TAU * 3.1 + p2) + 0.08 * Math.sin(u * TAU * 7.7 + p3) + (r() - 0.5) * 0.05;
    g.lineTo(x, H * (0.86 - 0.4 * h));
  }
  g.lineTo(W, H + 30); g.closePath(); g.fill();
  for (let i = 0; i < 8; i++) {                                                // menara batu / pilar tebing
    const x = r() * W, w = (18 + r() * 34) * sc, h = (120 + r() * 200) * sc, y0 = H * 0.76;
    g.beginPath(); g.moveTo(x - w, y0); g.lineTo(x - w * 0.35, y0 - h * 0.8); g.lineTo(x + w * 0.05, y0 - h); g.lineTo(x + w * 0.45, y0 - h * 0.7); g.lineTo(x + w, y0); g.closePath(); g.fill();
  }
}

function drawRuins(g, W, H, r, sc) {
  const cut = fn => { g.globalCompositeOperation = 'destination-out'; fn(); g.globalCompositeOperation = 'source-over'; };
  const win = (x, y, w, h) => { g.beginPath(); g.rect(x, y + w / 2, w, h); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.fill(); };
  let x = 70 * sc;
  while (x < W - 80 * sc) {
    const k = r();
    if (k < 0.3) {                                                              // kolom patah
      const w = (14 + r() * 10) * sc, h = (70 + r() * 120) * sc;
      g.beginPath(); g.moveTo(x - w / 2, H + 20); g.lineTo(x - w / 2, H - h * 0.85); g.lineTo(x - w * 0.2, H - h); g.lineTo(x + w * 0.05, H - h * 0.9); g.lineTo(x + w / 2, H - h * 0.97); g.lineTo(x + w / 2, H + 20); g.closePath(); g.fill();
      g.fillRect(x - w * 0.8, H - h * 0.08, w * 1.6, h * 0.08 + 20);
    } else if (k < 0.55) {                                                      // lengkungan
      const w = (14 + r() * 8) * sc, gap = (56 + r() * 40) * sc, h = (110 + r() * 70) * sc;
      g.fillRect(x - w / 2, H - h, w, h + 20); g.fillRect(x + gap - w / 2, H - h * (0.7 + r() * 0.3), w, h + 20);
      g.lineWidth = w; g.beginPath(); g.arc(x + gap / 2, H - h, gap / 2, Math.PI, r() < 0.6 ? 0 : Math.PI * 1.55); g.stroke();
    } else if (k < 0.8) {                                                       // tembok runtuh berjendela
      const ww = (100 + r() * 160) * sc, hb = (60 + r() * 60) * sc, s = 12 * sc;
      g.beginPath(); g.moveTo(x, H + 20);
      for (let i = 0; i <= ww; i += s) g.lineTo(x + i, H - hb * (0.55 + 0.45 * r()));
      g.lineTo(x + ww, H + 20); g.closePath(); g.fill();
      cut(() => { win(x + ww * 0.22, H - hb * 0.62, 13 * sc, 22 * sc); if (ww > 170 * sc) win(x + ww * 0.6, H - hb * 0.62, 13 * sc, 22 * sc); });
    } else {                                                                    // menara bergerigi
      const tw = (36 + r() * 20) * sc, th = (170 + r() * 110) * sc;
      g.fillRect(x - tw / 2, H - th, tw, th + 20);
      cut(() => { for (let i = 0; i < 3; i++) g.fillRect(x - tw / 2 + i * tw / 3 + tw / 9, H - th - 1, tw / 9, 15 * sc); win(x - 6 * sc, H - th * 0.7, 12 * sc, 26 * sc); });
    }
    x += (190 + r() * 330) * sc;
  }
}

function drawPines(g, W, H, r, sc) {
  const n = Math.floor(W / (26 * sc));
  for (let i = 0; i < n; i++) {
    const x = r() * W, h = (90 + r() * 190) * sc, hw = (12 + r() * 12) * sc * (h / (180 * sc)), tiers = 4 + ((r() * 3) | 0), top = H - h, s = h / tiers, R = [];
    for (let t = 1; t <= tiers; t++) { const y = top + s * t * 0.92, w = hw * t / tiers; R.push([w, y], [w * 0.4, y - s * 0.3]); }
    g.beginPath(); g.moveTo(x, top);
    for (const [w, y] of R) g.lineTo(x + w, y);
    g.lineTo(x + hw * 0.1, H + 20); g.lineTo(x - hw * 0.1, H + 20);
    for (let k = R.length - 1; k >= 0; k--) g.lineTo(x - R[k][0], R[k][1]);
    g.closePath(); g.fill();
  }
}

function branch(g, x, y, a, len, w, d, r) {                                       // pohon gundul: cabang rekursif meruncing
  const x2 = x + Math.sin(a) * len, y2 = y - Math.cos(a) * len;
  g.lineWidth = Math.max(0.8, w); g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
  if (d <= 0) return;
  const n = r() < 0.3 ? 3 : 2;
  for (let i = 0; i < n; i++) branch(g, x2, y2, a + (i - (n - 1) / 2) * (0.5 + r() * 0.35) + (r() - 0.5) * 0.3, len * (0.66 + r() * 0.12), w * 0.66, d - 1, r);
}
function drawTrees(g, W, H, r, sc) {
  for (let x = 20 * sc; x < W; x += (70 + r() * 90) * sc) branch(g, x, H + 12, (r() - 0.5) * 0.25, (100 + r() * 80) * sc, (8 + r() * 5) * sc, 5, r);
}
function drawNear(g, W, H, r, sc) {
  for (const u of [0.02, 0.1, 0.5, 0.9, 0.98]) {                                  // batang besar, condong ke tepi layar
    const x = W * u + (r() - 0.5) * 60 * sc, bw = (38 + r() * 26) * sc, lean = (r() - 0.5) * 50 * sc;
    g.beginPath(); g.moveTo(x - bw, H + 20); g.quadraticCurveTo(x - bw * 0.5 + lean * 0.4, H * 0.5, x - bw * 0.3 + lean, -10); g.lineTo(x + bw * 0.3 + lean, -10); g.quadraticCurveTo(x + bw * 0.5 + lean * 0.4, H * 0.5, x + bw, H + 20); g.closePath(); g.fill();
    for (let k = 0; k < 2; k++) branch(g, x + lean * (0.3 + 0.3 * k), H * (0.55 - 0.2 * k), (u < 0.5 ? 1 : -1) * (0.5 + r() * 0.4) * (k ? -0.6 : 1), (110 + r() * 60) * sc, (13 + r() * 5) * sc, 3, r);
  }
  for (let x = 0; x < W; x += (5 + r() * 8) * sc) {                               // rumput tinggi di garis tanah
    const h = (14 + r() * 34) * sc, w = (3 + r() * 3) * sc;
    g.beginPath(); g.moveTo(x - w, H + 20); g.lineTo(x + (r() - 0.5) * 8 * sc, H - h); g.lineTo(x + w, H + 20); g.closePath(); g.fill();
  }
}

/* Siluet DEPAN yang sangat blur (di depan kamera, di luar fokus): rumput tipis di dasar & ranting menggantung di atas.
   Ciri khas Limbo: kedalaman bidang ekstrem — benda terdekat jadi bayangan kabur yang membingkai layar. */
function drawFgBottom(g, W, H, r, sc) {
  for (let x = 0; x < W; x += (16 + r() * 30) * sc) {
    const h = (H * 0.6) * (0.35 + r() * 0.65), w = (2.5 + r() * 3) * sc, lean = (r() - 0.5) * 16 * sc;
    g.beginPath(); g.moveTo(x - w, H + 10); g.quadraticCurveTo(x - w * 0.4 + lean * 0.3, H - h * 0.55, x + lean, H - h); g.quadraticCurveTo(x + w * 0.4 + lean * 0.3, H - h * 0.5, x + w, H + 10); g.closePath(); g.fill();
  }
}
/* top/bot: gradasi vertikal tiap lapisan (bawah lebih terang = kabut menggenang). base: tinggi garis tanah (x tinggi layar). f: parallax vertikal, fx: horizontal. */
const SPECS = [
  { top: '#6c7073', bot: '#b2b5b8', base: 0.78, f: 0.03, fx: 0.05, blur: 4, draw: drawCliffs },
  { top: '#64686b', bot: '#9a9da0', base: 0.82, f: 0.06, fx: 0.09, blur: 3, draw: drawRuins },
  { top: '#4c4f52', bot: '#82868a', base: 0.87, f: 0.10, fx: 0.15, blur: 2.2, draw: drawPines },
  { top: '#2f3133', bot: '#585b5e', base: 0.93, f: 0.16, fx: 0.24, blur: 1.2, draw: drawTrees },
  { top: '#0e0f10', bot: '#27282a', base: 1.0, tall: 1.2, f: 0.24, fx: 0.36, blur: 0.7, draw: drawNear },
];

export function createAtmosphere() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const make = (tag, id, cls) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; return e; };
  const bg = make('canvas', 'limbo-bg'), bx = bg.getContext('2d');
  const fx = make('div', 'limbo-fx'), fc = make('canvas', '', 'fx-c'), fcx = fc.getContext('2d');
  const vig = make('div', '', 'fx-vig'), grain = make('div', '', 'fx-grain');
  fx.append(fc, vig, grain); document.body.append(bg, fx);

  {                                                                                // tile film grain (bintik terang & gelap)
    const n = 192, c = make('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), r = Math.random;
    for (let i = 0; i < n * n; i++) { const w = r() < 0.5, v = w ? 255 : 0; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = r() * (w ? 55 : 90); }
    g.putImageData(im, 0, 0); grain.style.backgroundImage = `url(${c.toDataURL()})`;
  }

  /* ----- EFEK PARTIKEL (koordinat dunia; digambar di kanvas depan dengan zoom kamera) -----
     splash: cipratan HITAM saat mati (tanpa bekas) | puff: debu | spark: percikan | chip: serpihan batu */
  const P = [], rnd2 = (a, b) => a + Math.random() * (b - a);
  function splash(x, y, dir, gy) {
    for (let i = 0; i < 120; i++) {
      const big = i < 22, a = -Math.PI / 2 + rnd2(-1.5, 1.5) + dir * 0.3, sp = rnd2(80, 520) * (big ? 1.15 : 1);
      P.push({ k: 'drop', x: x + rnd2(-6, 6), y: y + rnd2(-9, 9), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: big ? rnd2(3, 6.5) : rnd2(1, 3.4), gy, life: 1.4, age: 0 });
    }
    for (let i = 0; i < 26; i++) P.push({ k: 'mist', x: x + rnd2(-8, 8), y: y + rnd2(-10, 8), vx: rnd2(-90, 90), vy: rnd2(-140, -10), r: rnd2(6, 15), life: rnd2(0.5, 1.0), age: 0 });
  }
  function puff(x, y, n = 4, power = 1) {
    for (let i = 0; i < n; i++) P.push({ k: 'puff', x: x + rnd2(-5, 5) * power, y: y + rnd2(-2, 1), vx: rnd2(-26, 26) * power, vy: rnd2(-22, -4) * power, r: rnd2(2.5, 5.5) * (0.7 + 0.4 * power), life: rnd2(0.55, 1.1), age: 0 });
  }
  function sparks(x, y, n = 8, power = 1, dir = 0) {
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + rnd2(-1.1, 1.1) + dir * 0.9, sp = rnd2(70, 300) * power; P.push({ k: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd2(0.25, 0.7), age: 0, gy: y + 4 }); }
  }
  function chips(x, y, n = 10) {
    for (let i = 0; i < n; i++) P.push({ k: 'chip', x: x + rnd2(-14, 14), y, vx: rnd2(-170, 170), vy: rnd2(-380, -90), r: rnd2(1.2, 3.2), life: 1.2, age: 0, gy: y + 8 });
  }
  function clearFx() { P.length = 0; }
  function drawFx(ctx, dt, cam) {
    const z = cam.z, sxp = x => (x - cam.x) * z, syp = y => (y - cam.y) * z;
    ctx.lineCap = 'round';
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i]; q.age += dt; if (q.age >= q.life) { P.splice(i, 1); continue; }
      const f = q.age / q.life;
      if (q.k === 'puff') {
        q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.97; q.vy *= 0.96; const r = q.r * (1 + f * 2.2) * z;
        const g = ctx.createRadialGradient(sxp(q.x), syp(q.y), 0, sxp(q.x), syp(q.y), r); g.addColorStop(0, `rgba(205,209,213,${0.34 * (1 - f)})`); g.addColorStop(1, 'rgba(205,209,213,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sxp(q.x), syp(q.y), r, 0, TAU); ctx.fill();
      } else if (q.k === 'mist') {
        q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; const r = q.r * (1 + f) * z;
        ctx.globalAlpha = 0.55 * (1 - f); ctx.fillStyle = '#020203'; ctx.beginPath(); ctx.arc(sxp(q.x), syp(q.y), r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      } else if (q.k === 'drop') {
        q.vy += 1500 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.y >= q.gy) { q.y = q.gy; q.vy = 0; q.vx = 0; q.age = Math.max(q.age, q.life - 0.18); }     // jatuh ke tanah: lenyap cepat, tidak meninggalkan bekas
        ctx.globalAlpha = Math.min(1, (1 - f) * 2.2); ctx.strokeStyle = '#030304'; ctx.lineWidth = Math.max(1, q.r * 2 * z);
        ctx.beginPath(); ctx.moveTo(sxp(q.x), syp(q.y)); ctx.lineTo(sxp(q.x - q.vx * 0.024), syp(q.y - q.vy * 0.024)); ctx.stroke(); ctx.globalAlpha = 1;
      } else if (q.k === 'spark') {
        q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.y > q.gy) { q.y = q.gy; q.vy *= -0.3; q.vx *= 0.6; }
        ctx.globalAlpha = 1 - f; ctx.strokeStyle = f < 0.4 ? '#fff6d8' : '#ffb347'; ctx.lineWidth = Math.max(1, 1.6 * z * (1 - f * 0.5));
        ctx.beginPath(); ctx.moveTo(sxp(q.x), syp(q.y)); ctx.lineTo(sxp(q.x - q.vx * 0.035), syp(q.y - q.vy * 0.035)); ctx.stroke(); ctx.globalAlpha = 1;
      } else {                                                                                            // chip
        q.vy += 1700 * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.y > q.gy) { q.y = q.gy; q.vy *= -0.35; q.vx *= 0.7; }
        ctx.globalAlpha = Math.min(1, (1 - f) * 2); ctx.fillStyle = '#050506'; ctx.beginPath(); ctx.arc(sxp(q.x), syp(q.y), q.r * z, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      }
    }
  }

  let hookT = -1;                                                // pancingan visual: cahaya redup melesat di kejauhan lalu hilang di balik pepohonan
  const hook = () => { if (hookT === -1) hookT = 0; }, resetHook = () => { hookT = -1; };
  let W = 0, H = 0, layers = [], fog = null, dust = [], dirty = true, timer = 0, gT = 0, fogT = 0, dustT = 0, gustX = 0, fgB = null, fgT = null, scratch = { x: 0, life: 0 }, flick = 0;

  function build() {
    dirty = false; if (!W || !H) return;
    const sc = clamp(H / 720, 0.5, 1.4), LW = Math.ceil(W * 1.6), PAD = 48;
    layers = SPECS.map((sp, i) => {
      const LH = Math.ceil(H * (sp.tall || 0.95)), t = make('canvas'), c = make('canvas'); t.width = c.width = LW; t.height = c.height = LH + PAD;
      const g = t.getContext('2d'), grd = g.createLinearGradient(0, LH * 0.05, 0, LH);
      grd.addColorStop(0, sp.top); grd.addColorStop(1, sp.bot);
      g.fillStyle = grd; g.strokeStyle = grd; g.lineCap = 'round'; g.lineJoin = 'round';
      sp.draw(g, LW, LH, mulberry(101 + i * 17), sc);
      g.fillStyle = sp.bot; g.fillRect(0, LH - 10, LW, PAD + 10);                 // tanah solid di bawah garis lapisan (tepi blur tersembunyi)
      const o = c.getContext('2d');
      if ('filter' in o) { o.filter = `blur(${(sp.blur * sc).toFixed(1)}px)`; o.drawImage(t, 0, 0); }   // kedalaman bidang (depth of field)
      else { const k = 1 / (1 + sp.blur * sc * 0.6), s = make('canvas'); s.width = Math.ceil(LW * k); s.height = Math.ceil((LH + PAD) * k); s.getContext('2d').drawImage(t, 0, 0, s.width, s.height); o.drawImage(s, 0, 0, LW, LH + PAD); }
      return { ...sp, c, LW, LH, PAD };
    });
    const blurTo = (src, px) => { const c = make('canvas'); c.width = src.width; c.height = src.height; const o = c.getContext('2d');
      if ('filter' in o) { o.filter = `blur(${px.toFixed(1)}px)`; o.drawImage(src, 0, 0); } else { const k = 0.18, s = make('canvas'); s.width = Math.ceil(src.width * k); s.height = Math.ceil(src.height * k); s.getContext('2d').drawImage(src, 0, 0, s.width, s.height); o.drawImage(s, 0, 0, src.width, src.height); } return c; };
    { const bh = Math.ceil(H * 0.2), th = Math.ceil(H * 0.34), a = make('canvas'), b = make('canvas'); a.width = b.width = LW; a.height = bh; b.height = th;
      let g0 = a.getContext('2d'); g0.fillStyle = '#030304'; drawFgBottom(g0, LW, bh, mulberry(51), sc); fgB = blurTo(a, 7 * sc);
      fgT = null; }                                                       // ranting menggantung di atas dihapus
    const FW = Math.ceil(W * 2), FH = Math.ceil(H * 0.45), r = mulberry(9);        // tekstur kabut yang bisa diulang horizontal
    fog = make('canvas'); fog.width = FW; fog.height = FH; const g = fog.getContext('2d');
    for (let i = 0; i < 18; i++) {
      const x = r() * FW, y = FH * (0.3 + 0.4 * r()), rx = (180 + r() * 340) * sc, ry = (26 + r() * 50) * sc, a = 0.1 + 0.16 * r();
      for (const dx of [-FW, 0, FW]) {
        g.save(); g.translate(x + dx, y); g.scale(1, ry / rx);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, `rgba(205,209,213,${a})`); gr.addColorStop(1, 'rgba(205,209,213,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill(); g.restore();
      }
    }
  }

  function resize(w, h) {
    if (w === W && h === H) return;
    W = w; H = h; bg.width = fc.width = w; bg.height = fc.height = h; dirty = true;
    const r = mulberry(33), n = Math.round(clamp(w * h / 16000, 30, 90));
    dust = Array.from({ length: n }, () => { const z = 0.2 + r() * 0.8; return { x: r(), y: r(), z, vx: (r() * 14 - 4) * z, vy: (r() * 7 - 3.5) * z, ph: r() * TAU }; });
    clearTimeout(timer); timer = setTimeout(() => { if (dirty) build(); }, 400);
  }

  const fogBand = (ctx, y, alpha, speed, t, par, hs = 1) => {
    if (!fog) return;
    const FW = fog.width, m = (((t * speed + par) % FW) + FW) % FW;
    ctx.globalAlpha = alpha; ctx.drawImage(fog, -m, y, FW, fog.height * hs); ctx.drawImage(fog, -m + FW, y, FW, fog.height * hs); ctx.globalAlpha = 1;
  };

  /* t: detik, dt: selang frame, sy: scrollY, px: posisi x pemain (px halaman), docW: lebar dokumen */
  function drawHook(dt) {
    if (hookT < 0) return; hookT += dt; const D = 2.2, u = hookT / D; if (u >= 1) { hookT = -2; return; }
    const e = u * u * (3 - 2 * u), x = W * (0.58 + 0.56 * e), y = H * 0.5 + Math.sin(u * 11) * H * 0.012 - u * H * 0.03, a = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.5;
    bx.save(); bx.globalCompositeOperation = 'screen';
    for (let k = 0; k < 9; k++) {                                                    // jejak
      const f = k / 9, tx = x - f * W * 0.07 * (0.4 + u), g = bx.createRadialGradient(tx, y, 0, tx, y, (34 - 24 * f) * (H / 720));
      g.addColorStop(0, `rgba(236,242,250,${0.34 * a * (1 - f)})`); g.addColorStop(1, 'rgba(236,242,250,0)'); bx.fillStyle = g; bx.beginPath(); bx.arc(tx, y, 40 * (H / 720), 0, TAU); bx.fill();
    }
    const g2 = bx.createRadialGradient(x, y, 0, x, y, 9 * (H / 720)); g2.addColorStop(0, `rgba(255,255,255,${0.95 * a})`); g2.addColorStop(1, 'rgba(255,255,255,0)'); bx.fillStyle = g2; bx.beginPath(); bx.arc(x, y, 12 * (H / 720), 0, TAU); bx.fill();
    bx.restore();
  }
  /* wind: hembusan 0..1 (fog & debu bergerak lebih cepat), boost: kilau bulan sesaat (mis. saat teka-teki selesai) */
  function draw(t, dt, sy, px, docW, wind = 0, boost = 0, cam = { x: 0, y: 0, z: 1 }) {
    if (!W || !H) return;
    fogT += dt * (1 + 3.2 * wind) * (reduce ? 0 : 1); dustT += dt * (reduce ? 0 : 1); gustX += dt * wind * wind * 120 * (reduce ? 0 : 1);
    if (dirty) build();
    const sc = clamp(H / 720, 0.5, 1.4), u = clamp(px / Math.max(1, docW) - 0.5, -0.5, 0.5), mo = reduce ? 0 : 1;
    const sk = bx.createLinearGradient(0, 0, 0, H);                                // langit
    sk.addColorStop(0, '#0e1012'); sk.addColorStop(0.3, '#25282b'); sk.addColorStop(0.5, '#575b5e'); sk.addColorStop(0.7, '#8e9295'); sk.addColorStop(0.85, '#a9acaf'); sk.addColorStop(1, '#7b7e81');
    bx.fillStyle = sk; bx.fillRect(0, 0, W, H);

    const mx = W * 0.78 - u * W * 0.02, my = H * 0.2 - Math.min(sy * 0.02, H * 0.05), pulse = 0.94 + 0.06 * Math.sin(t * 0.7);
    bx.save(); bx.globalCompositeOperation = 'screen';                              // bulan + cahaya langit
    let gr = bx.createRadialGradient(mx, my, 0, mx, my, H * 0.7); gr.addColorStop(0, `rgba(235,240,246,${Math.min(0.9, 0.3 * pulse * (1 + 1.6 * boost))})`); gr.addColorStop(1, 'rgba(235,240,246,0)');
    bx.fillStyle = gr; bx.fillRect(0, 0, W, H);
    gr = bx.createRadialGradient(mx, my, 0, mx, my, 30 * sc); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    bx.fillStyle = gr; bx.beginPath(); bx.arc(mx, my, 30 * sc, 0, TAU); bx.fill(); bx.restore();

    const rays = () => {                                                            // sinar bulan volumetrik
      bx.save(); bx.globalCompositeOperation = 'screen'; const len = H * 1.7;
      for (let i = 0; i < 7; i++) {
        const a = 0.28 + i * 0.1 + Math.sin(t * 0.08 * mo + i * 1.7) * 0.02, wd = 0.016 + 0.011 * (i % 3), al = 0.07 * (0.6 + 0.4 * Math.sin(t * 0.3 * mo + i * 2.1)) * (1 + 3 * boost);
        const ex = mx - Math.sin(a) * len, ey = my + Math.cos(a) * len, g2 = bx.createLinearGradient(mx, my, ex, ey);
        g2.addColorStop(0, `rgba(238,243,248,${al * 2})`); g2.addColorStop(1, 'rgba(238,243,248,0)');
        bx.fillStyle = g2; bx.beginPath(); bx.moveTo(mx, my);
        bx.lineTo(mx - Math.sin(a - wd) * len, my + Math.cos(a - wd) * len); bx.lineTo(mx - Math.sin(a + wd) * len, my + Math.cos(a + wd) * len); bx.closePath(); bx.fill();
      }
      bx.restore();
    };

    for (let i = 0; i < layers.length; i++) {
      const L = layers[i], yb = L.base * H - Math.min(sy * L.f, H * 0.22), x0 = -(L.LW - W) / 2 - u * W * L.fx;
      bx.drawImage(L.c, x0, yb - L.LH);
      bx.fillStyle = L.bot; bx.fillRect(0, yb + L.PAD - 14, W, H);                  // tanah di bawah lapisan
      if (i === 0) fogBand(bx, yb - fog.height * 0.62, 0.55, 5 * mo, fogT, u * W * 0.1);
      else if (i === 1) fogBand(bx, yb - fog.height * 0.6, 0.4, 8 * mo, fogT, u * W * 0.16);
      else if (i === 2) { rays(); drawHook(dt); fogBand(bx, yb - fog.height * 0.62, 0.5, 12 * mo, fogT, u * W * 0.25); }
      else if (i === 3) fogBand(bx, yb - fog.height * 0.55, 0.35, 18 * mo, fogT, u * W * 0.4);
    }

    /* ----- efek depan (di atas karakter): kabut rendah + debu melayang ----- */
    fcx.clearRect(0, 0, W, H);
    fogBand(fcx, H * 0.72 - Math.min(sy * 0.1, H * 0.15), 0.13, 24 * mo, fogT, u * W * 0.6, 1.25);
    fcx.fillStyle = '#fff';
    for (const d of dust) {
      const x = (((d.x * W + d.vx * dustT * mo + gustX * d.z - u * W * 0.2 * d.z) % W) + W) % W, y = (((d.y * H + d.vy * dustT * mo - sy * 0.15 * d.z) % H) + H) % H;
      const a = (0.1 + 0.45 * d.z) * (0.55 + 0.45 * Math.sin(t * 0.6 + d.ph)), r = (0.6 + 1.8 * d.z) * sc;
      fcx.globalAlpha = a; fcx.beginPath(); fcx.arc(x, y, r, 0, TAU); fcx.fill();
      if (d.z > 0.75) { fcx.globalAlpha = a * 0.14; fcx.beginPath(); fcx.arc(x, y, r * 3.2, 0, TAU); fcx.fill(); }
    }
    fcx.globalAlpha = 1;
    /* ----- lensa & film (Playdead): siluet depan kabur, bloom cahaya bulan, kedip eksposur, goresan film ----- */
    if (fgB) {
      const x0 = -(fgB.width - W) / 2 - u * W * 0.55, sway = Math.sin(t * 0.5 * mo) * 2 * sc;
      fcx.globalAlpha = 0.8; fcx.drawImage(fgB, x0 * 1.15 - sway, H - fgB.height * 0.65);
      fcx.globalAlpha = 1;
    }
    fcx.save(); fcx.globalCompositeOperation = 'screen';                                // bloom: cahaya merembes melewati siluet (light bleeding)
    const bl = fcx.createRadialGradient(mx, my, 0, mx, my, H * 0.85); bl.addColorStop(0, `rgba(226,232,240,${0.09 * pulse * (1 + 2 * boost)})`); bl.addColorStop(1, 'rgba(226,232,240,0)');
    fcx.fillStyle = bl; fcx.fillRect(0, 0, W, H); fcx.restore();
    if (!reduce) {
      flick += (Math.random() - 0.5) * 0.5 - flick * 0.35; fcx.fillStyle = '#000'; fcx.globalAlpha = clamp(0.03 + flick * 0.05, 0, 0.12); fcx.fillRect(0, 0, W, H);   // kedip proyektor 16mm
      if (scratch.life <= 0 && Math.random() < 0.012) { scratch.x = Math.random() * W; scratch.life = 2 + ((Math.random() * 3) | 0); }
      if (scratch.life > 0) { scratch.life--; fcx.globalAlpha = 0.16; fcx.fillStyle = '#e8ecef'; fcx.fillRect(scratch.x, 0, 1, H); }                                  // goresan vertikal
      fcx.globalAlpha = 1;
    }
    drawFx(fcx, dt, cam);

    gT += dt; if (gT > 0.085 && !reduce) { gT = 0; grain.style.backgroundPosition = `${(Math.random() * 192) | 0}px ${(Math.random() * 192) | 0}px`; }   // grain "berkedip" seperti film
  }

  return { resize, draw, splash, puff, sparks, chips, clearFx, hook, resetHook };
}

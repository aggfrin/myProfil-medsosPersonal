// PERAYAAN: konfeti dari dua meriam, kembang api, dan spanduk "CONGRATULATIONS" saat semua teka-teki selesai.
const COLORS = ['#e9b44c', '#f25f5c', '#50b2c0', '#9bc53d', '#f7f3e3', '#c77dff', '#ff9f1c', '#2ec4b6', '#ffd166'];
const rr = (a, b) => a + Math.random() * (b - a);

export function createCelebration({ onPop, onRocket, onBoom } = {}) {
  const cv = document.createElement('canvas'); cv.id = 'limbo-confetti'; document.body.appendChild(cv);
  const g = cv.getContext('2d');
  const banner = document.createElement('div'); banner.className = 'vic-banner';
  banner.innerHTML = '<div class="vb-stars">★ ★ ★</div><h2>CONGRATULATIONS!</h2><p>SELAMAT! Kamu berhasil melewati semua rintangan &amp; teka-teki.</p><small>Halaman profil sedang diturunkan…</small>';
  document.body.appendChild(banner);
  let W = 0, H = 0, dpr = 1, on = false, t = 0, conf = [], rockets = [], sparks = [], nextRocket = 0, trickle = 0;
  function resize() { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0); }
  addEventListener('resize', resize); resize();
  const piece = (x, y, vx, vy) => conf.push({ x, y, vx, vy, w: rr(6, 12), h: rr(3, 7), rot: rr(0, 6.28), vr: rr(-9, 9), ph: rr(0, 6.28), c: COLORS[(Math.random() * COLORS.length) | 0], ribbon: Math.random() < 0.18 });
  function cannon(side) {
    const x = side < 0 ? -10 : W + 10, y = H * 0.92;
    const dx = side < 0 ? 1 : -1;
    for (let i = 0; i < 90; i++) { const a = rr(0.5, 1.25), sp = rr(520, 1250); piece(x, y, dx * Math.cos(a) * sp, -Math.sin(a) * sp); }
  }
  function boom(x, y) {
    const col = COLORS[(Math.random() * COLORS.length) | 0], col2 = COLORS[(Math.random() * COLORS.length) | 0], n = 80;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rr(-.03, .03), sp = rr(90, 330) * (i % 2 ? 1 : 0.62); sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rr(0.9, 1.7), age: 0, c: i % 3 ? col : col2 }); }
    onBoom && onBoom();
  }
  function start() {
    on = true; t = 0; nextRocket = 0.9; trickle = 0; conf = []; rockets = []; sparks = [];
    banner.classList.remove('out'); banner.classList.add('show');
    setTimeout(() => { cannon(-1); onPop && onPop(); }, 60);
    setTimeout(() => { cannon(1); onPop && onPop(); }, 260);
    setTimeout(() => { cannon(-1); cannon(1); onPop && onPop(); }, 1500);
  }
  function stopSoft() { banner.classList.add('out'); banner.classList.remove('show'); }
  function stopAll() { on = false; banner.classList.remove('show', 'out'); conf = []; rockets = []; sparks = []; g.clearRect(0, 0, W, H); }
  function update(dt) {
    if (!on && !conf.length && !sparks.length && !rockets.length) return;
    t += dt;
    if (on) {
      trickle -= dt; if (trickle < 0) { trickle = 0.05; for (let i = 0; i < 3; i++) piece(rr(0, W), -12, rr(-60, 60), rr(40, 160)); }
      nextRocket -= dt; if (nextRocket < 0 && t < 6.5) { nextRocket = rr(0.45, 0.95); rockets.push({ x: rr(W * .12, W * .88), y: H + 6, vy: -rr(520, 760), ty: rr(H * 0.14, H * 0.46) }); onRocket && onRocket(); }
    }
    g.clearRect(0, 0, W, H);
    for (let i = rockets.length - 1; i >= 0; i--) { const r = rockets[i]; r.y += r.vy * dt; r.vy *= 0.992; g.globalAlpha = 1; g.fillStyle = '#fff3c4'; g.fillRect(r.x - 1.5, r.y, 3, 14);
      if (r.y <= r.ty) { boom(r.x, r.y); rockets.splice(i, 1); } }
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.age += dt; if (s.age > s.life) { sparks.splice(i, 1); continue; }
      s.vy += 170 * dt; s.vx *= 0.985; s.vy *= 0.985; s.x += s.vx * dt; s.y += s.vy * dt; const a = 1 - s.age / s.life;
      g.globalAlpha = a; g.strokeStyle = s.c; g.lineWidth = 2.2 * a + 0.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * 0.045, s.y - s.vy * 0.045); g.stroke(); }
    for (let i = conf.length - 1; i >= 0; i--) { const p = conf[i];
      p.vy += 620 * dt; p.vx *= 0.992; p.vy *= (p.vy > 140 ? 0.965 : 0.995); p.x += (p.vx + Math.sin(t * 3 + p.ph) * 40) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > H + 30 || p.x < -60 || p.x > W + 60) { conf.splice(i, 1); continue; }
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(t * 7 + p.ph)); g.fillStyle = p.c; g.globalAlpha = 0.95;
      if (p.ribbon) g.fillRect(-p.w, -1.5, p.w * 2.6, 3); else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore(); }
    g.globalAlpha = 1;
    if (!on && !conf.length && !sparks.length) g.clearRect(0, 0, W, H);
  }
  return { start, update, stopSoft, stopAll, get active() { return on; }, stop() { on = false; } };
}

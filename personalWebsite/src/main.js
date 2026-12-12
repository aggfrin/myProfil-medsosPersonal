// LIMBO 3D — halaman index.html itu sendiri menjadi dunia game.
// three.js (WebGPU + TSL) menggambar | Rapier memegang fisika | Howler memegang suara | karakter dari Blender.
//
// Alur pembuka:
//   1. splash foto profil (markup di index.html, tampil sebelum modul selesai dimuat)
//   2. layar gelap: karakter di-zoom besar, berdiri membelakangi pintu kiri atas + teks "TAP DISINI"
//   3. tap / klik / tombol apa saja -> zoom-out ke halaman utuh dalam mode terang
// Mode diganti (terang <-> gelap) hanya lewat pintu di pojok kanan bawah; pintu kiri atas = tempat respawn di semua mode.
// Mode terang = tampilan asli halaman (kartu, tulisan, gambar tidak bergeser dan teks tidak berhamburan).
// Tata letak lebar + jalur rintangan + huruf fisika hanya ada di mode gelap (class html.limbo-dark).
import * as THREE from 'three';
import { U, blackoutMaterial, glowMaterial, spikeMaterial, doorMaterial, silhouette } from './shaders.js';
import { createPhysics, PPU, HALF, HEIGHT_PX } from './physics.js';
import { createCharacter } from './character.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { collectWorld, DOOR_W, DOOR_H } from './world.js';
import { createLetters } from './letters.js';
import { createAtmosphere } from './atmosphere.js';

const root = document.documentElement;
root.classList.add('limbo-boot', 'limbo-intro');
const page = document.querySelector('.page');
const cards = [...document.querySelectorAll('.social-card')];
const names = cards.map(c => (c.querySelector('.social-type') || {}).textContent || 'LINK');
const coarse = matchMedia('(pointer:coarse)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STEP = 1 / 60, WALK = 125, RUN = 245, GRAV = 2230, JUMP = 840;
const INTRO_Z = 3.6, ZOOM_T = reduce ? 0.05 : 1.9, TRANS_T = 1.6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const NO_INPUT = { ax: 0, ay: 0, run: false, jumpHeld: false, jump: false, release: false, up: false, act: false };

const mk = (cls, text = '') => { const e = document.createElement('div'); e.className = cls; e.textContent = text; document.body.appendChild(e); return e; };
const splash = document.getElementById('limbo-splash');
const veil = mk('limbo-veil'), fadeEl = mk('limbo-fade'), tapEl = mk('limbo-tap', 'TAP DISINI');

const audio = createAudio();
audio.start();   // suara aktif sejak website berjalan: dibuat & diantrekan sekarang, berbunyi begitu browser mengizinkan (otomatis atau saat interaksi pertama)
let letters = null;
const input = createInput({
  isMuted: () => audio.muted, onMute: () => audio.toggleMute(), onGesture: () => audio.start(), onReset: () => letters && letters.reset(),
});

function hideSplash() {
  if (!splash || !splash.isConnected || splash.classList.contains('hide')) return;

  splash.classList.add('hide');
  setTimeout(() => splash.remove(), 900);
}
function endIntroDom() {
  root.classList.remove('limbo-intro'); veil.remove(); tapEl.remove();
  if (page) page.style.transform = page.style.transformOrigin = '';
}

function fail(msg, e) {
  console.error('[limbo]', msg, e);
  endIntroDom(); fadeEl.remove(); hideSplash();
  root.classList.remove('limbo-on'); document.querySelector('.limbo-canvas')?.remove();
  document.getElementById('limbo-letters')?.remove();
  input.setHud(msg + ' — halaman ditampilkan normal.'); setTimeout(() => input.setHud(''), 6000);
}

async function boot() {
  let renderer;
  try { renderer = new THREE.WebGPURenderer({ antialias: true, alpha: true }); await renderer.init(); }
  catch (e) { return fail('Mode gelap tidak didukung perangkat ini', e); }
  try { await run(renderer); } catch (e) { fail('Game gagal dimulai', e); }
}

async function run(renderer) {
  const cv = renderer.domElement; cv.className = 'limbo-canvas'; document.body.appendChild(cv);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setClearColor(0x000000, 0);

  const S = { atmV: 0, climb: null, noGrab: 0, init: false, vx: 0, vy: 0, grounded: false, ax: 0, coyote: 0, buf: 0, drop: 0, face: 1, near: -1,
    moved: false, moveT: 0, relayout: false, settle: 2, x: 0, feet: 0, landV: 0, lx: 0, ly: 0, glow: [0, 0, 0, 0], support: null, supType: null, cp: { x: 0, feet: 0 },
    dead: 0, respawned: true, goal: false, msgT: 0, rp: { x: 0, feet: 0 }, supMoving: false, immune: 0,
    // alur pembuka & mode
    phase: 'tap', introE: 0, front: true, F: { x: 0, y: 0 },
    mode: 'light', darkV: 1, nearDoor: null, trans: null, hidden: false, visitedDark: false, snapScroll: false, paused: false, wasMuted: false };
  let nowT = 0;

  /* ----- scene, kamera ortografis (1 unit = 1 piksel viewport, y ke atas), cahaya ----- */
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 1200); cam.position.z = 600;
  scene.add(new THREE.HemisphereLight(0x8fa0b8, 0x000000, 0.7));
  const key = new THREE.DirectionalLight(0xe6eeff, 2.6); key.position.set(-180, 260, 520); scene.add(key);
  const plane = new THREE.PlaneGeometry(1, 1), box = new THREE.BoxGeometry(1, 1, 1);
  const quad = (mat, order, z = 0) => { const m = new THREE.Mesh(plane, mat); m.renderOrder = order; m.position.z = z; m.frustumCulled = false; scene.add(m); return m; };

  const phys = await createPhysics();
  let lastTick = 0;
  letters = createLetters(phys, () => { const n = performance.now(); if (n - lastTick > 45) { lastTick = n; audio.play('tick', { rate: 0.8 + Math.random() * 0.7, vol: 0.7 }); } });
  const ch = await createCharacter({ heightPx: HEIGHT_PX, onStep: run_ => {
    audio.play('step', { rate: 0.88 + Math.random() * 0.25, vol: run_ ? 1 : 0.7 });
    if (S.mode === 'dark') letters.disturb(S.x, S.feet + 85, 75, 0.35, 2);   // injakan: teks tepat di bawah pijakan goyah
  } });
  scene.add(ch.holder);
  console.info('[limbo] karakter:', ch.kind);
  const atm = createAtmosphere();                                    // mode atmosfer: latar parallax berlapis + kabut + debu + vignette + grain
  const blackMat = new THREE.MeshBasicNodeMaterial({ color: 0x000000 });   // siluet hitam pekat untuk rintangan di mode atmosfer

  const shadow = glowMaterial([0, 0, 0], 1.4, true), shadowQ = quad(shadow.material, 1, -20);
  const floorMat = new THREE.MeshBasicNodeMaterial({ color: 0x050607 }), floorQ = quad(floorMat, 1, -30);
  const crateMat = silhouette(0x1a120b, 0.8), crateMeshes = [];
  const ledgeMat = silhouette(0x1d140d, 1), ledgeM = new Map(), spikeQ = [];
  const doorInner = { light: [0.93, 0.91, 0.84], dark: [0.006, 0.008, 0.012] };   // di balik pintu: terang / gelap
  const doorQ = new Map(), doorOpen = {};
  const dark = quad(blackoutMaterial(), 20, 300);
  const flies = [0, 1, 2, 3, 4].map(() => { const g = glowMaterial([0.86, 0.88, 0.9], 2.0); return { ...g, q: quad(g.material, 21, 310) }; });

  let M = null, resizeT = 0, baseR = 220;
  function resize(fromEvent) {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
    dark.position.set(w / 2, h / 2, 300); dark.scale.set(w * 3, h * 3, 1);      // lebih lebar dari layar: tetap menutup saat kamera di-zoom
    baseR = clamp(Math.min(w, h) * 0.42, 170, 290);
    atm.resize(w, h);
    if (!fromEvent) return;

// Rotasi HP saat opening tidak boleh memaksa masuk ke permainan.
if (S.phase === 'tap' && S.init) {
  M = world();

  const sp = M.spawn.light;

  S.F = {
    x: sp.x - M.sx,
    y: sp.feet - HEIGHT_PX * 0.5 - M.sy
  };

  if (page) {
    const pr = page.getBoundingClientRect();
    page.style.transformOrigin =
      `${S.F.x - pr.left}px ${S.F.y - pr.top}px`;
  }

  return;
}

// Jika sedang zoom, biarkan animasi menyelesaikan transisinya.
if (S.phase !== 'play') return;

clearTimeout(resizeT); resizeT = setTimeout(() => { letters.reset(); S.relayout = true; }, 250);   // tata letak berubah -> huruf & pemain kembali ke awal
  }
  addEventListener('resize', () => resize(true)); resize(false);

  const world = () => collectWorld({ cards, vw: cv.clientWidth, vh: cv.clientHeight, t: nowT, dark: S.mode === 'dark' });
  const resetCrates = () => phys.crates.forEach((c, i) => {        // peti kembali ke lantai kiri (lantai berpindah saat tata letak berganti)
    c.b.setTranslation({ x: (M.spawnX + [60, 105][i]) / PPU, y: -M.floor / PPU + c.size / 2 / PPU + 0.03 }, true); c.b.setLinvel({ x: 0, y: 0 }, true);
  });
  const place = sp => { S.climb = null; phys.teleport(sp.x / PPU, -sp.feet / PPU + HALF); S.vx = S.vy = 0; S.x = sp.x; S.feet = sp.feet; if (sp.face) S.face = sp.face; };

  function init(t) {
    root.classList.add('limbo-on'); root.classList.remove('limbo-dark'); window.scrollTo(0, 0);   // mulai di mode terang (tata letak asli)...
    M = world();                                                    // ...lalu ukur ulang sebelum menaruh pemain
    const sp = M.spawn.light; place(sp);
    (M.docW >= 700 ? [[M.spawnX + 60, 39], [M.spawnX + 105, 29]] : []).forEach(([x, s]) => { phys.addCrate(x, -M.floor / PPU + s / 2 / PPU + 0.03, s); });
    phys.crates.forEach(() => { const m = new THREE.Mesh(box, crateMat); m.renderOrder = 3; scene.add(m); crateMeshes.push(m); });
    S.cp = { x: sp.x, feet: sp.feet }; S.lx = sp.x; S.ly = sp.feet - 40; S.init = true;
    S.F = { x: sp.x - M.sx, y: sp.feet - HEIGHT_PX * 0.5 - M.sy };   // titik fokus zoom = tengah badan karakter (koordinat viewport)
    if (page) { const pr = page.getBoundingClientRect(); page.style.transformOrigin = `${S.F.x - pr.left}px ${S.F.y - pr.top}px`; }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (S.phase === 'play') letters.recache(); });
  }

  /* ----- alur pembuka ----- */
  function beginZoom(e) {
  if (S.phase !== 'tap') return;

  if (e && e.type === 'keydown' &&
      (e.repeat || e.metaKey || e.ctrlKey || e.altKey)) return;

  hideSplash();

  S.phase = 'zoom';
  S.introE = 0;

  tapEl.classList.remove('show');

  audio.start();
  audio.play('open', { vol: 0.7 });
}
  addEventListener('pointerdown', beginZoom); addEventListener('keydown', beginZoom);

  function finishIntro() {
    if (S.phase === 'play') return;
    removeEventListener('pointerdown', beginZoom); removeEventListener('keydown', beginZoom);
    S.phase = 'play'; S.front = false; S.settle = 0.6; endIntroDom(); hideSplash();
    if (letters) letters.recache();                                // ukur huruf setelah transform zoom dilepas
  }

  function intro(dt) {
  if (S.phase === 'tap') {
    tapEl.classList.add('show');
  }

  if (S.phase === 'zoom') {
    S.introE += dt;

    if (S.introE >= ZOOM_T) {
      finishIntro();
    }
  }
}

  /* Zoom pembuka: halaman (CSS) dan kamera (three.js) memakai transformasi yang sama,
     layar = (p - F) * Z + F + T, sehingga karakter, pintu dan halaman tetap menyatu selama zoom-out. */
  function setView() {
    const w = M.vw, h = M.vh;
    if (S.phase === 'play') { cam.left = 0; cam.right = w; cam.bottom = 0; cam.top = h; cam.updateProjectionMatrix(); return 1; }
    const e = S.phase === 'zoom' ? ease(clamp(S.introE / ZOOM_T, 0, 1)) : 0;
    const Z = lerp(INTRO_Z, 1, e), Tx = lerp(w / 2 - S.F.x, 0, e), Ty = lerp(h / 2 - S.F.y, 0, e);
    if (page) page.style.transform = `translate(${Tx.toFixed(2)}px, ${Ty.toFixed(2)}px) scale(${Z.toFixed(4)})`;
    const fy = h - S.F.y;
    cam.left = S.F.x - (S.F.x + Tx) / Z; cam.right = cam.left + w / Z;
    cam.bottom = fy - (fy - Ty) / Z; cam.top = cam.bottom + h / Z; cam.updateProjectionMatrix();
    return e;
  }

  /* ----- pintu: pindah mode ----- */
  function enterDoor(d) { S.trans = { t: 0, from: d.id, to: d.to, switched: false }; S.vx = 0; audio.play('open', { vol: 0.5, rate: 0.8 }); }
  function updateTrans(dt) {
    const T = S.trans; if (!T) return 0; T.t += dt;
    const arrive = 'door-top';                                       // tiba selalu di pintu atas
    if (!T.switched) {
      doorOpen[T.from] = smooth(0, 0.35, T.t);
      S.hidden = T.t > 0.45;
      if (T.t >= 0.85) {                                             // layar hitam penuh: ganti mode & pindahkan pemain
        T.switched = true; S.mode = T.to; S.atmV = T.to === 'dark' ? 1 : 0; S.darkV = 0; S.visitedDark ||= T.to === 'dark';
        root.classList.toggle('limbo-dark', T.to === 'dark');          // ganti tata letak: asli (terang) <-> lebar dengan rintangan (gelap)
        if (T.to === 'dark') letters.build(); else letters.unbuild();   // huruf fisika hanya di mode gelap
        M = world(); resetCrates();
        doorOpen[T.from] = 0; doorOpen[arrive] = 1;
        place(M.spawn[T.to]); S.cp = { x: M.spawn[T.to].x, feet: M.spawn[T.to].feet }; S.snapScroll = true; S.settle = 0.5;
      }
      return smooth(0.35, 0.8, T.t);
    }
    S.hidden = T.t < 1.0;
    doorOpen[arrive] = 1 - smooth(1.15, 1.5, T.t);
    if (T.t >= TRANS_T) { S.trans = null; doorOpen[arrive] = 0; }
    return 1 - smooth(0.95, 1.35, T.t);
  }

  function pauseGame() {
  if (S.paused) return;

  S.paused = true;
  S.wasMuted = audio.muted;

  // Matikan seluruh suara game
  if (!audio.muted) audio.toggleMute();

  // Hentikan rendering, fisika, dan animasi
  renderer.setAnimationLoop(null);
}

function resumeGame() {
  if (!S.paused || document.hidden) return;

  S.paused = false;

  // Pulihkan kondisi suara sebelumnya
  if (!S.wasMuted && audio.muted) audio.toggleMute();

  // Reset waktu agar tidak terjadi lonjakan gerakan
  last = performance.now();
  acc = 0;

  // Jalankan kembali game
  renderer.setAnimationLoop(frame);
}

function openCard(i) {
  const a = cards[i].querySelector('.follow-link');
  if (!a) return;

  cards[i].classList.add('limbo-hit');

  // Hentikan game sebelum membuka tautan
  pauseGame();

  window.open(a.href, '_blank', 'noopener');
}
  /* mati kena duri: karakter ambruk, layar meredup, lalu kembali ke checkpoint (pintu atas) */
  function die() {
    if (S.dead > 0) return;
    S.climb = null; S.dead = 1.1; S.respawned = false; S.rp = { x: S.cp.x, feet: S.cp.feet };
    S.vx = S.vy = 0; audio.play('land', { vol: 0.8, rate: 0.7 });
  }
  /* ----- MEMANJAT TEPIAN ala Limbo (mode terang): tangan meraih tepi pijakan di depan -> menggantung -> badan ditarik naik pelan -> berdiri di atasnya.
     Berlaku untuk semua pijakan: kartu, gambar/ikon, foto profil, tombol, garis, dan setiap kata/huruf. ----- */
  const HAND = 37, GRAB_T = 0.14, PULL_T = 1.0;                      // HAND: tinggi tangan saat lengan lurus ke atas (px di atas telapak kaki)
  const eio = x => x * x * (3 - 2 * x);
  function tryGrab(I) {
    if (S.mode !== 'light' || S.phase !== 'play' || S.noGrab > 0 || S.grounded || S.vy > 160) return false;
    if (!(I.jumpHeld || I.ay > 0.4 || I.ax * S.face > 0.2)) return false;   // harus menghadap/menuju tepi atau menahan lompat/atas
    const f = S.face, hand = S.feet - HAND; let best = null, bd = 99;
    for (const q of M.plats) {
      if (q.r - q.l < 5) continue;
      const edge = f > 0 ? q.l : q.r, dx = (S.x - edge) * f, dy = Math.abs(hand - q.t);   // dx < 0: badan masih di luar tepi (sisi sebelum tepi)
      if (dx > 3 || dx < -20 || dy > 9 || dy >= bd) continue;
      best = q; bd = dy;
    }
    if (!best) return false;
    S.climb = { id: best.id, f, phase: 'hang', t: 0, pt: 0, k: 0, x0: S.x, y0: S.feet };
    S.vx = S.vy = 0; S.buf = 0; S.coyote = 0; audio.play('land', { vol: 0.35, rate: 1.4 });
    return true;
  }
  function climbStep(dt, I) {                                        // true = frame ini dipakai memanjat
    const C = S.climb, q = M.plats.find(p => p.id === C.id);
    if (!q) { S.climb = null; S.noGrab = 0.4; return false; }        // tata letak berubah: lepas
    const f = C.f, edge = f > 0 ? q.l : q.r, top = q.t, xh = edge - f * 7, fh = top + HAND, x1 = edge + f * Math.min(12, (q.r - q.l) / 2);
    C.t += dt; S.face = f; let x, feet;
    if (C.phase === 'hang') {                                        // menggantung: tangan di tepi, badan menjuntai
      const a = eio(clamp(C.t / GRAB_T, 0, 1)); x = lerp(C.x0, xh, a); feet = lerp(C.y0, fh, a); C.k = 0;
      if (C.t > 0.2) {
        if (I.jump || I.up || I.ay > 0.6) { C.phase = 'pull'; C.pt = 0; audio.play('ladder', { vol: 0.5, rate: 0.7 }); }   // tarik naik
        else if (I.ay < -0.6) { S.climb = null; S.noGrab = 0.4; S.vy = 0; return false; }                              // lepas pegangan
      }
    } else {                                                         // menarik badan: naik dulu, baru melangkah ke atas pijakan
      C.pt += dt; const k = clamp(C.pt / PULL_T, 0, 1); C.k = k;
      feet = lerp(fh, top, eio(k)); x = lerp(xh, x1, eio(clamp((k - 0.35) / 0.57, 0, 1)));
      if (k >= 1) {                                                  // selesai: berdiri di atas pijakan
        S.climb = null; S.noGrab = 0.3; S.vx = S.vy = 0; S.grounded = true; audio.play('step', { vol: 0.8, rate: 0.8 });
        x = x1; feet = top - 0.3;
      }
    }
    phys.teleport(x / PPU, -feet / PPU + HALF); phys.step();
    S.x = x; S.feet = feet; S.vx = S.vy = 0; if (S.climb) S.grounded = false;
    S.near = -1; S.support = null; S.supType = null; S.nearDoor = null;
    return true;
  }
  function simulate(dt) {
    const raw = input.read(), I = S.phase !== 'play' || S.trans ? NO_INPUT : raw;
    if (S.dead > 0) {                                               // mati: lentera padam / layar meredup, lalu kembali ke checkpoint
      S.dead -= dt;
      if (S.dead <= 0.55 && !S.respawned) { phys.teleport(S.rp.x / PPU, -S.rp.feet / PPU + HALF); S.vx = S.vy = 0; S.respawned = true; S.immune = 1; }
      phys.step(); const q = phys.pos(); S.x = q.x * PPU; S.feet = -(q.y - HALF) * PPU; return;
    }
    let p = phys.pos(), x = p.x * PPU, feet = -(p.y - HALF) * PPU;
    S.noGrab = Math.max(0, S.noGrab - dt);
    if (S.climb && climbStep(dt, I)) return;
    if (I.act) {
  if (S.near >= 0) {
    openCard(S.near);
    return;
  } else if (S.nearDoor) {
    enterDoor(S.nearDoor);
    return;
  }
}
    if (!S.moved && S.phase === 'play' && Math.abs(x - M.spawn.light.x) > 70) S.moved = true;

    if (I.jump || I.up) S.buf = 0.12;
    S.ax = I.ax;
    {
      const run_ = I.run, target = I.ax * (run_ ? RUN : WALK);
      S.vx += (target - S.vx) * Math.min(1, (S.grounded ? 16 : 9) * dt);
      if (Math.abs(I.ax) < 0.05 && S.grounded) S.vx *= Math.exp(-12 * dt);          // berhenti dengan sedikit tergelincir (seperti di Limbo)
      if (I.ax > 0.12) S.face = 1; else if (I.ax < -0.12) S.face = -1;
      S.vy = Math.max(S.vy - GRAV * dt, -1500);
      S.coyote = S.grounded ? 0.1 : S.coyote - dt; S.buf -= dt;
      if (S.buf > 0 && S.coyote > 0) { S.vy = JUMP; S.buf = 0; S.coyote = 0; audio.play('jump'); }
      if (I.release && S.vy > 220 && !S.grounded) S.vy *= 0.45;
      if (S.grounded && I.ay < -0.7) S.drop = 0.22; S.drop = Math.max(0, S.drop - dt);
      const wasAir = !S.grounded, vyB = S.vy;
      const r = phys.move(S.vx, S.vy, dt, S.drop > 0);
      S.grounded = r.grounded && S.vy <= 1;
      if (S.grounded && S.vy < 0) S.vy = 0;
      if (r.dy < r.wantY - 1e-5 && S.vy > 0) S.vy = 0;
      if (Math.abs(r.dx) < Math.abs(r.wantX) * 0.4 && Math.abs(S.vx) > 20) S.vx *= 0.2;
      if (wasAir && S.grounded && vyB < -250) {
        S.landV = vyB; audio.play('land', { vol: clamp(-vyB / 900, 0.3, 1) });
        if (S.settle <= 0 && S.mode === 'dark') letters.disturb(x, feet + 90, 170, clamp(-vyB / 700, 0.4, 1.2));   // terpijak keras: teks di sekitar berhamburan
      }
    }
    phys.step();

    p = phys.pos(); S.x = p.x * PPU; S.feet = -(p.y - HALF) * PPU;
    if (p.y < -(M.floor + 500) / PPU) phys.teleport(S.cp.x / PPU, -S.cp.feet / PPU + HALF);
    if (!S.grounded) tryGrab(I);                                      // meraih tepi bila tangan sejajar bibir pijakan di depan
    S.near = -1; S.support = null; S.supType = null; S.supMoving = false;
    if (S.grounded) for (const q of M.plats) {
      if (Math.abs(S.feet - q.t) < 5 && S.x > q.l - 4 && S.x < q.r + 4 && q.type !== 'img') { S.support = q.id; S.supType = q.type; S.supMoving = !!q.moving; if (q.type === 'card') S.near = q.i; }
    }
    S.nearDoor = S.grounded && S.phase === 'play'                 // pintu yang membawa ke mode lain
      ? M.doors.find(d => d.to && d.to !== S.mode && Math.abs(S.x - d.cx) < 30 && Math.abs(S.feet - d.b) < 6) || null : null;
    if (S.supType === 'prof' && !S.goal) { S.goal = true; S.msgT = 5; audio.play('open'); if (S.mode === 'dark') letters.disturb(S.x, S.feet + 60, 430, 1.1, 90); }
    if (S.immune <= 0 && S.settle <= 0) for (const sp of M.spikes) if (S.x > sp.l - 6 && S.x < sp.r + 6 && S.feet > sp.t - sp.h * 0.65 && S.feet < sp.t + 8) { die(sp); break; }
  }

  /* ----- gambar ----- */
  function render(dt, t, transFade) {
    const e = setView();                                            // e: progres zoom-out (1 = tampilan normal)
    if (S.phase === 'play') {
      const tgt = clamp(S.feet - M.vh * 0.62, 0, Math.max(0, M.docH - M.vh));
      if (S.snapScroll) { window.scrollTo(0, tgt); S.snapScroll = false; }
      else if (Math.abs(tgt - M.sy) > 0.4) window.scrollTo(0, M.sy + (tgt - M.sy) * Math.min(1, dt * 6));
    }
    const sx = window.scrollX, sy = window.scrollY, X = px => px - sx, Y = py => M.vh - (py - sy);

    /* tingkat kegelapan: pembuka = gelap -> terang mengikuti zoom; permainan = mengikuti mode */
    if (S.phase !== 'play') {
      S.darkV = 1 - smooth(0.3, 0.95, e);
      veil.style.opacity = (1 - smooth(0.2, 0.8, e)).toFixed(3);
      U.radius.value = lerp(110, baseR, e);
    } else {
      S.darkV = lerp(S.darkV, 0, 1 - Math.exp(-dt * 6)); U.radius.value = baseR;                      // lentera/blackout lama tidak dipakai lagi
      S.atmV = lerp(S.atmV, S.mode === 'dark' ? 1 : 0, 1 - Math.exp(-dt * 6));
    }
    U.dark.value = S.darkV;
    const dv = S.darkV, av = S.atmV, atmOn = av > 0.5;               // atmOn: mode atmosfer aktif

    let push = false;                                               // mendorong peti: bergerak ke arah peti yang menempel di badan
    if (S.grounded && Math.abs(S.ax) > 0.3) for (const c of phys.crates) {
      const q = c.b.translation(), cy = -q.y * PPU, h = c.size / 2, dx = q.x * PPU - S.x;
      if (Math.sign(dx) === Math.sign(S.ax) && Math.abs(dx) < h + 22 && cy - h < S.feet - 8 && cy + h > S.feet - 36) push = true;
    }
    const state = S.climb ? 'climb' : !S.grounded ? 'air' : push || Math.abs(S.vx) > 12 ? 'walk' : 'idle';
    const brake = S.grounded && Math.abs(S.ax) < 0.05 && Math.abs(S.vx) > 40, dying = S.dead > 0 && !S.respawned;
    let yaw = null;
    if (S.phase !== 'play') yaw = e < 0.75 ? 0 : null;              // pembuka: membelakangi pintu, lalu menoleh ke halaman
    if (S.trans) yaw = S.trans.t < 0.85 ? Math.PI : S.trans.t < 1.4 ? 0 : null;   // masuk pintu (membelakangi layar), keluar membelakangi pintu
    ch.holder.visible = !S.hidden;
    ch.holder.position.set(X(S.x), Y(S.feet), 0);
    ch.update(dt, { state, vx: S.vx, vy: S.vy, face: S.face, grounded: S.grounded, landV: S.landV, yaw, push, brake, dead: dying, climb: S.climb ? { phase: S.climb.phase, k: S.climb.k, t: S.climb.t } : null }); S.landV = 0;
    audio.energy(clamp(Math.abs(S.vx) / RUN, 0, 1));

    const k = 1 - Math.exp(-dt * 9); S.lx = lerp(S.lx, S.x + S.face * 8, k); S.ly = lerp(S.ly, S.feet - HEIGHT_PX * 0.55, k);
    U.lantern.value.set(X(S.lx), Y(S.ly));
    const deadK = S.dead > 0 ? clamp(Math.abs(S.dead - 0.55) / 0.55, 0, 1) : 1;
    U.power.value = deadK * (S.hidden ? 0.35 : 1);
    fadeEl.style.opacity = Math.max(transFade, (1 - deadK) * 0.85 * (1 - dv)).toFixed(3);   // mode terang: mati = layar meredup sesaat

    let g = M.floor; for (const q of M.plats) if (q.type !== 'img' && S.x > q.l && S.x < q.r && q.t >= S.feet - 3 && q.t < g) g = q.t;
    const sk = clamp(1 - Math.max(0, g - S.feet) / 240, 0.15, 1);
    shadowQ.position.set(X(S.x), Y(g) - 1, -20); shadowQ.scale.set(33 * sk, 9 * sk, 1); shadow.strength.value = S.hidden ? 0 : 0.6 * sk;
    {                                                               // tanah: garis tipis di mode terang, massa hitam pekat di mode atmosfer
      const fh = atmOn ? 700 : 8; floorQ.position.set(X(M.docW / 2), Y(M.floor) - fh / 2, -30); floorQ.scale.set(M.docW, fh, 1);
      floorMat.color.setHex(atmOn ? 0x000000 : 0x050607);
    }


    for (const o of doorQ.values()) o.q.visible = false;
    for (const d of M.doors) {                                        // pintu kayu (kiri atas = respawn, kanan bawah = ganti mode)
      const dk = d.id + ':' + d.inner;                                 // satu kuad per (pintu, warna di baliknya)
      let o = doorQ.get(dk); if (!o) { const m = doorMaterial(doorInner[d.inner] || [0, 0, 0]); o = { q: quad(m.material, 2, -10), open: m.open }; doorQ.set(dk, o); }
      o.q.visible = true; o.q.position.set(X(d.cx), Y((d.t + d.b) / 2), -10); o.q.scale.set(DOOR_W, DOOR_H, 1); o.open.value = doorOpen[d.id] || 0;
    }
    for (const m of ledgeM.values()) m.visible = false;
    for (const p of M.plats) if (p.type === 'ledge') {                // ledge (papan kayu 3D), termasuk ledge awal di kiri atas
      let m = ledgeM.get(p.id); if (!m) { m = new THREE.Mesh(box, ledgeMat); m.renderOrder = 3; scene.add(m); ledgeM.set(p.id, m); }
      if (m.material !== (atmOn ? blackMat : ledgeMat)) m.material = atmOn ? blackMat : ledgeMat;
      m.visible = true; m.position.set(X((p.l + p.r) / 2), Y(p.t + 8), 0); m.scale.set(p.r - p.l, 16, 36);
    }
    spikeQ.forEach((q, i) => { q.visible = i < M.spikes.length; });
    M.spikes.forEach((sp, i) => {
      if (!spikeQ[i]) spikeQ[i] = quad(spikeMaterial(Math.max(2, Math.round((sp.r - sp.l) / 11))), 4, -4);
      spikeQ[i].visible = true; spikeQ[i].position.set(X((sp.l + sp.r) / 2), Y(sp.t - sp.h / 2), -4); spikeQ[i].scale.set(sp.r - sp.l, sp.h, 1);
    });
    crateMeshes.forEach(cm => { const mt = atmOn ? blackMat : crateMat; if (cm.material !== mt) cm.material = mt; });
    phys.crates.forEach((c, i) => { const p = c.b.translation(); crateMeshes[i].position.set(X(p.x * PPU), Y(-p.y * PPU), 0); crateMeshes[i].scale.set(c.size, c.size, c.size * 0.7); });

    M.cards.forEach((q, i) => {
      S.glow[i] = lerp(S.glow[i], S.near === i ? 0.9 : 0, 1 - Math.exp(-dt * 8));
      U.stations[i].value.set(X((q.l + q.r) / 2), Y((q.t + q.b) / 2), Math.max(q.r - q.l, q.b - q.t) * 0.8, S.glow[i]);
    });
    const beacons = [...M.cards.map(q => ({ cx: (q.l + q.r) / 2, t: q.t })), ...(M.prof ? [{ cx: M.prof.cx, t: M.prof.t }] : [])];
    flies.forEach((f, i) => {                                         // kunang-kunang penunjuk (hanya terasa di mode gelap)
      const b = beacons[i]; if (!b || av < 0.02) { f.q.visible = false; return; } f.q.visible = true;
      const near = S.near === i; f.q.position.set(X(b.cx), Y(b.t) + 30 + Math.sin(t * 1.6 + i * 1.7) * 7, 310);
      f.q.scale.setScalar(near ? 54 : i === 4 ? 44 : 34); f.strength.value = (0.5 + 0.35 * Math.sin(t * 2.3 + i * 2.1) + (near ? 0.2 : 0)) * av * 0.8;
    });

    /* mode atmosfer: kartu terdekat menyala, karakter hitam pekat bermata menyala, lalu latar & efek digambar */
    cards.forEach((c, i) => c.classList.toggle('limbo-near', atmOn && S.near === i));
    ch.setPure(atmOn);
    // mata: hanya bola mata putih solid milik karakter (tanpa halo), jadi cahaya tidak melebihi bulatan matanya
    if (root.classList.contains('limbo-dark')) atm.draw(t, dt, sy, S.x, M.docW);
    S.msgT = Math.max(0, S.msgT - dt);
    if (S.moved) S.moveT += dt;
    S.darkT = S.mode === 'dark' && S.phase === 'play' ? (S.darkT || 0) + dt : 0;
    const doorHint = d => d.to === 'dark' ? (coarse ? 'MASUK · MODE ATMOSFER' : 'ENTER · MASUK MODE ATMOSFER') : (coarse ? 'MASUK · KEMBALI KE MODE TERANG' : 'ENTER · KEMBALI KE MODE TERANG');
    input.setHud(S.phase !== 'play' || S.trans || S.dead > 0 ? ''
      : S.climb && S.climb.phase === 'hang' ? (coarse ? 'ANALOG ATAS / LOMPAT · NAIK   ·   ANALOG BAWAH · LEPAS' : 'W / SPASI · TARIK NAIK   ·   S · LEPAS')
      : S.msgT > 0 ? '✦ PUNCAK PROFIL! TEKAN R UNTUK MERAPIKAN TEKS ✦'
      : S.near >= 0 ? `ENTER · BUKA ${names[S.near]}`
      : S.nearDoor ? doorHint(S.nearDoor)
      : !S.moved ? (coarse ? 'GESER ANALOG · LOMPAT · MASUK PINTU' : 'A D JALAN · SHIFT LARI · SPASI LOMPAT · S TURUN · ENTER BUKA / MASUK')
      : !S.visitedDark && S.mode === 'light' && S.moveT > 3 && S.moveT < 10 ? 'PINTU DI POJOK KANAN BAWAH → MODE ATMOSFER'
      : S.mode === 'dark' && S.darkT > 2 && S.darkT < 8 ? 'PINTU DI KANAN BAWAH → KEMBALI KE MODE TERANG'
      : S.mode === 'dark' && letters.free > 15 ? 'TEKAN R / RAPIKAN TEKS UNTUK MERAPIKAN' : '');
    input.setReady(S.near >= 0 || !!S.nearDoor);
    renderer.render(scene, cam);
  }

  /* ----- loop ----- */
  let last = performance.now(), acc = 0;

  const frame = now => {
    try {
      const dt = Math.min((now - last) / 1000, 0.05); last = now; acc += dt; nowT = now / 1000;
      if (!S.init) init(nowT);
      if (S.phase === 'play') M = world();   // selama pembuka dunia dibekukan (halaman sedang di-transform)
      else intro(dt);
      if (S.relayout) { S.relayout = false; S.settle = 1; const sp = M.spawn[S.mode]; place(sp); S.cp = { x: sp.x, feet: sp.feet }; }
      S.settle = Math.max(0, S.settle - dt); S.immune = Math.max(0, S.immune - dt);
      phys.setPlatforms({ docW: M.docW, floorY: M.floor, plats: M.plats });
      const mp = M.plats.find(p => p.moving);                         // papan bergerak membawa pemain
      if (mp && S.support === mp.id && S.grounded && S.dead <= 0 && mp.dx) { const q = phys.pos(); phys.teleport(q.x + mp.dx / PPU, q.y); }
      for (let n = 0; acc >= STEP && n < 4; n++, acc -= STEP) simulate(STEP);
      const transFade = updateTrans(dt);
      if (S.phase === 'play' && S.mode === 'dark' && !S.trans && S.dead <= 0 && S.settle <= 0 && (Math.abs(S.vx) > 60 || Math.abs(S.vy) > 150)) letters.kick(S.x, S.feet, HEIGHT_PX, S.vx, S.vy);   // tendangan
      letters.update();
      render(dt, nowT, transFade);
    } catch (e) { renderer.setAnimationLoop(null); fail('Kesalahan saat game berjalan', e); }
  };

renderer.setAnimationLoop(frame);

// Berhenti ketika website ditinggalkan atau disembunyikan
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
  else resumeGame();
});

window.addEventListener('pagehide', pauseGame);
}

boot();

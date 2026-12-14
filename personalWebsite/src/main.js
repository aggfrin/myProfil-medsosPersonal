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
import { U, blackoutMaterial, glowMaterial, spikeMaterial, doorMaterial, silhouette, ladderMaterial, grassMaterial } from './shaders.js';
import { createPhysics, PPU, HALF, HEIGHT_PX } from './physics.js';
import { createCharacter } from './character.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { collectWorld, DOOR_W, DOOR_H } from './world.js';
import { createLetters } from './letters.js';
import { createAtmosphere } from './atmosphere.js';
import { createPuzzles, CRATE_SIZE, LEVEL_W } from './puzzles.js';
import { V } from './view.js';
import { createChainSet } from './grass.js';
import { createCelebration } from './celebrate.js';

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
let letters = null, retryPuzzle = () => {};
const input = createInput({
  isMuted: () => audio.muted, onMute: () => audio.toggleMute(), onGesture: () => audio.start(), onReset: () => letters && letters.reset(), onRetry: () => retryPuzzle(),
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
    open: null, gcrate: null, windup: 0, ropeSwing: 0, deathKind: '', surface: 'grass', dieVx: 0, dieVy: 0, dieGround: 0, kick: -1, vic: null, shake: 0, machineV: 0, stage: 0, revealed: false, lad: null, ladP: 0, noLad: 0, caution: 0, boost: 0, msg: '', stuckT: 0, stX: 0, stS: 0, msgT2: 0,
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
  const puz = createPuzzles((n, o) => audio.play(n, o));      // rintangan & teka-teki mode atmosfer
  let lastTick = 0;
  letters = createLetters(phys, () => { const n = performance.now(); if (n - lastTick > 45) { lastTick = n; audio.play('tick', { rate: 0.8 + Math.random() * 0.7, vol: 0.7 }); } });
  const ch = await createCharacter({ heightPx: HEIGHT_PX, onStep: run_ => {
    if (S.mode === 'dark') audio.play('step_' + S.surface, { rate: 0.85 + Math.random() * 0.25, vol: 0.55 + 0.3 * (1 - S.caution) });   // langkah menurut permukaan: rumput / kayu / batu / logam
    else audio.play('step', { rate: 0.88 + Math.random() * 0.25, vol: run_ ? 1 : 0.7 });
    if (S.mode === 'dark') { letters.disturb(S.x, S.feet + 85, 75, 0.35, 2); atm.puff(S.x - S.face * 4, S.feet - 1, run_ ? 3 : 2, run_ ? 0.8 : 0.45); }   // injakan: teks goyah + debu tipis
  } });
  scene.add(ch.holder);
  console.info('[limbo] karakter:', ch.kind);
  const atm = createAtmosphere();                                    // mode atmosfer: latar parallax berlapis + kabut + debu + vignette + grain
  const blackMat = new THREE.MeshBasicNodeMaterial({ color: 0x000000, side: THREE.DoubleSide });   // siluet hitam pekat untuk rintangan di mode atmosfer

  const shadow = glowMaterial([0, 0, 0], 1.4, true), shadowQ = quad(shadow.material, 1, -20);
  const floorMat = new THREE.MeshBasicNodeMaterial({ color: 0x050607 }), floorQ = quad(floorMat, 1, -30);
  /* tanah mode atmosfer: permukaan bergelombang + gundukan + rumput (belakang tinggi, depan pendek menutupi kaki) — bukan garis lurus */
  const gMat = new THREE.MeshBasicNodeMaterial({ color: 0x000000, side: THREE.DoubleSide });
  const gBack = new THREE.Mesh(new THREE.BufferGeometry(), gMat), gFront = new THREE.Mesh(new THREE.BufferGeometry(), gMat);
  for (const m of [gBack, gFront]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
  gBack.renderOrder = 1; gFront.renderOrder = 4; let groundKey = '';
  const rimMat = new THREE.MeshBasicNodeMaterial({ color: 0x8c969f, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });   // cahaya bulan di tepi siluet
  const rimOf = m => { const r = new THREE.Mesh(m.geometry, rimMat); r.renderOrder = 2; r.frustumCulled = false; r.visible = false; scene.add(r); m.userData.rim = r; return m; };
  const gRim = new THREE.Mesh(gBack.geometry, rimMat); gRim.renderOrder = 0; gRim.frustumCulled = false; gRim.visible = false; scene.add(gRim);
  /* helai rumput / rambat dinamis: tiap himpunan punya vertex buffer yang ditulis ulang tiap frame */
  const gsBack = createChainSet(3), gsFront = createChainSet(2), gsVine = createChainSet(6, { ks: 55, kd: 3.2, push: 150, hang: true });
  const dyn = (set, z, order, cap, rimOn) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3)); g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, gMat); m.frustumCulled = false; m.visible = false; m.renderOrder = order; scene.add(m);
    const rm = rimOn ? new THREE.Mesh(g, rimMat) : null; if (rm) { rm.frustumCulled = false; rm.visible = false; rm.renderOrder = order - 1; scene.add(rm); }
    return { set, m, rm, z, g, arr: g.attributes.position.array };
  };
  const dBack = dyn(gsBack, -30, 1, 45000, true), dFront = dyn(gsFront, 14, 4, 20000, false), dVine = dyn(gsVine, -29, 1, 40000, true);
  let groundH = () => 3;
  function buildGround(W, zones, terr = { pits: [], raises: [] }) {
    let sd = 7; const r = () => { sd |= 0; sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const mounds = [[96, 62, 6]]; for (let x = 220; x < W; x += 140 + r() * 200) mounds.push([x, 40 + r() * 70, 3 + r() * 5]);   // gundukan di titik bangun
    const stones = []; for (let x = 60; x < W; x += 24 + r() * 60) stones.push([x, 3 + r() * 6, 1.2 + r() * 3.2]);               // batu kecil & bonggol tanah (kekasaran permukaan)
    const zone = x => zones.find(z => x > z.x0 && x < z.x1);
    const bump = x => {
      let h = 4 + 2.6 * Math.sin(x * 0.013 + 1) + 1.8 * Math.sin(x * 0.041) + 1.1 * Math.sin(x * 0.11 + 2);
      for (const [c, w, a] of mounds) h += a * Math.exp(-(((x - c) / w) ** 2));
      for (const [c, w, a] of stones) { const d = (x - c) / w; if (d > -2.5 && d < 2.5) h += a * Math.exp(-d * d); }
      h += 0.5 * Math.sin(x * 0.53 + 0.7) + 0.35 * Math.sin(x * 0.91);
      const z = zone(x); h = Math.max(1.5, Math.min(12, h)); return z ? Math.min(h, 2) : h;
    };
    const inPit = x => terr.pits.find(p => x >= p.l && x < p.r), inRaise = x => terr.raises.find(p => x >= p.l && x < p.r);
    const sm = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
    /* permukaan penuh. Tebing = q.h + bump(x) (SAMA dengan fisika + pengangkat kaki), jadi kaki tidak lagi terkubur di puncak tebing.
       Tepi jurang & bahu tebing dibulatkan (tidak lagi tembok vertikal bergerigi); dasar jurang bergelombang seperti batu. */
    const hAt = x => {
      const p = inPit(x);
      if (p) { const e = Math.min(x - p.l, p.r - x), t = 1 - Math.pow(1 - sm(e / 9), 2); return bump(x) * (1 - t) - (p.d + 6 * Math.sin(x * 0.21)) * t; }
      const q = inRaise(x); if (!q) return bump(x);
      const e = x - q.l, sh = e < 6 ? (1 - sm(e / 6)) * 3.2 : 0;                                  // bahu tebing membulat 3px (kaki tetap pada ketinggian fisika)
      return q.h + bump(x) - sh;
    };
    groundH = bump;                                                                                                   // kemiringan/angkat karakter hanya pakai gelombang lokal
    const back = [], front = [], tri = (a, x0, y0, x1, y1, x2, y2) => a.push(x0, y0, 0, x1, y1, 0, x2, y2, 0);
    for (let x = -3600; x < W + 3600; x += 3) { const h0 = hAt(x), h1 = hAt(x + 3); tri(back, x, h0, x, -700, x + 3, h1); tri(back, x + 3, h1, x, -700, x + 3, -700); }
    /* rumput & rambat: tidak lagi digambar statis — daftar helai diserahkan ke simulasi pegas (grass.js) yang di-stream tiap frame */
    const mkList = (step, hMin, hVar, wMin, reedP) => {
      const list = [];
      for (let x = -3600 + r() * step; x < W + 3600; x += step * (0.65 + r() * 0.7)) {
        if (inPit(x)) continue;
        const z = zone(x), cap = z ? z.cap : 99; let h = hMin + Math.pow(r(), 2.3) * hVar; if (r() < reedP) h = 14 + r() * 8; h = Math.min(h, cap);
        list.push({ x, y: hAt(x) - 1, h, w: wMin + r() * 0.8, lean: (r() - 0.5) * 0.55 });
        if (r() < 0.3) list.push({ x: x + 1.4, y: hAt(x + 1.4) - 1, h: h * 0.72, w: wMin * 0.9, lean: (r() - 0.5) * 0.7 });                 // rumpun
      }
      return list;
    };
    gsBack.build(mkList(3.4, 4.5, 8.5, 0.85, 0.05)); gsFront.build(mkList(7.5, 2.8, 4.8, 0.75, 0));
    gsVine.build([]);                                                   // tanaman rambat yang menggantung dihapus (merusak kesan realistis)
    const mk = a => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); return g; };
    gBack.geometry.dispose(); gBack.geometry = mk(back); gRim.geometry = gBack.geometry;
  }
  const crateMat = silhouette(0x1a120b, 0.8), crateMeshes = [];
  const ledgeMat = silhouette(0x1d140d, 1), ledgeM = new Map(), spikeQ = [];
  const doorInner = { light: [0.93, 0.91, 0.84], dark: [0.006, 0.008, 0.012] };   // di balik pintu: terang / gelap
  const doorQ = new Map(), doorOpen = {};
  const dark = quad(blackoutMaterial(), 20, 300);
  const eyeGlow = [0, 1].map(() => { const g = glowMaterial([1, 1, 1], 1.7); const q = quad(g.material, 22, 14); q.visible = false; return { ...g, q }; }), eA = new THREE.Vector3(), eB = new THREE.Vector3();
  const flies = [0, 1, 2, 3, 4].map(() => { const g = glowMaterial([0.86, 0.88, 0.9], 2.0); return { ...g, q: quad(g.material, 21, 310) }; });

  /* ----- properti teka-teki: semua siluet hitam pekat (perangkap, dinding, batu, gergaji, gerbang, tuas, tangga tali) ----- */
  const pg = (pts, holes = []) => { const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); holes.forEach(h => sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))))); return new THREE.ShapeGeometry(sh); };
  const meshOf = (geo, z = -3) => { const m = new THREE.Mesh(geo, blackMat); m.renderOrder = 3; m.position.z = z; m.frustumCulled = false; m.visible = false; scene.add(m); return rimOf(m); };
  const circ = (r, n, f = 0, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * Math.PI * 2 + f) * r, cy + Math.sin(i / n * Math.PI * 2 + f) * r]);
  const pivotPlane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const PG = {
    saw: pg(Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, r = i % 2 ? 0.76 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; }), [0, 1, 2, 3].map(k => circ(0.15, 10, 0, Math.cos(k * 1.5708) * 0.5, Math.sin(k * 1.5708) * 0.5))),
    jaw: pg([[0, 0], [28, 0], [28, 3], [25, 10], [22, 3], [19, 10], [16, 3], [13, 10], [10, 3], [7, 10], [4, 3], [0, 3]]),
    wall: pg([[-13, 0], [-13, 168], [-9, 177], [-12, 186], [-5, 192], [3, 187], [8, 192], [13, 181], [10, 172], [13, 160], [13, 0]]),
    rock: pg([[1, 0.1], [0.74, 0.62], [0.2, 0.98], [-0.45, 0.88], [-0.95, 0.4], [-0.9, -0.25], [-0.5, -0.8], [0.1, -1], [0.7, -0.74], [0.98, -0.3]]),
    gate: pg([[-10, 230], [10, 230], [10, 10], [6, 0], [2, 10], [-2, 0], [-6, 10], [-10, 0]], [[-7, 20, -4, 220], [-1.5, 20, 1.5, 220], [4, 20, 7, 220]].map(([a, y0, b, y1]) => [[a, y0], [b, y0], [b, y1], [a, y1]])),
  };
  const pool = {}, usedN = {};
  const take = (kind, make) => { const arr = pool[kind] || (pool[kind] = []), i = usedN[kind] = (usedN[kind] || 0); usedN[kind]++; const m = arr[i] || (arr[i] = make()); m.visible = true; return m; };
  const boxM = () => meshOf(plane), setBox = (m, cx, cy, w, h) => { m.position.set(cx, cy, -3); m.scale.set(w, h, 1); m.rotation.z = 0; };
  /* ----- TALI GANTUNG (bukan tangga): rantai verlet fisik, tergantung dari panggung. Tertiup angin, berayun ketika dipanjat, ujungnya menyapu tanah. ----- */
  const RSEG = 12, ropes = {};
  function ropeGet(l) {
    let r = ropes[l.id];
    if (!r || r.top !== l.top || r.bottom !== l.bottom || Math.abs(r.x0 - l.x) > 0.5) {
      const n = Math.ceil((l.bottom - l.top) / RSEG) + 1, nodes = [];
      for (let i = 0; i < n; i++) nodes.push({ x: l.x, y: l.top + i * RSEG, px: l.x, py: l.top + i * RSEG });
      r = ropes[l.id] = { id: l.id, top: l.top, bottom: l.bottom, x0: l.x, nodes, hand: -1 };
    }
    return r;
  }
  function stepRopes(dt) {
    const g = S.gust || 0, h = Math.min(dt, 1 / 30) / 2;
    for (const l of M.ladders || []) {
      const r = ropeGet(l), N = r.nodes;
      for (let sub = 0; sub < 2; sub++) {
        for (let i = 1; i < N.length; i++) {
          const p = N[i], vx = (p.x - p.px) * 0.992, vy = (p.y - p.py) * 0.992; p.px = p.x; p.py = p.y;
          const w = (0.25 + 0.75 * Math.sin(nowT * 1.3 + i * 0.22) ** 2) * g * 420 * (i / N.length);                  // angin makin kencang ke ujung bawah
          p.x += vx + w * h * h; p.y += vy + 1900 * h * h;
        }
        N[0].x = l.x; N[0].y = l.top; N[0].px = l.x; N[0].py = l.top;
        for (let it = 0; it < 8; it++) {
          for (let i = 0; i < N.length - 1; i++) {
            const a = N[i], b = N[i + 1], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, f = (d - RSEG) / d, wa = i === 0 ? 0 : 0.5, wb = i === 0 ? 1 : 0.5;
            a.x += dx * f * wa; a.y += dy * f * wa; b.x -= dx * f * wb; b.y -= dy * f * wb;
          }
          for (const p of N) if (p.y > r.bottom) { p.y = r.bottom; p.px = p.x - (p.x - p.px) * 0.6; }                  // ujung tali menyapu lantai
        }
      }
    }
  }
  const ropeX = (l, y) => {                                                    // x tali pada ketinggian y (interpolasi antar simpul)
    const N = ropeGet(l).nodes, f = clamp((y - l.top) / RSEG, 0, N.length - 1.001), i = Math.floor(f), t = f - i; return lerp(N[i].x, N[i + 1].x, t);
  };
  const ropeKick = (l, y, v) => { const N = ropeGet(l).nodes, i = clamp(Math.round((y - l.top) / RSEG), 1, N.length - 1); for (let k = -3; k <= 3; k++) { const j = i + k; if (j > 0 && j < N.length) N[j].px -= v * (1 - Math.abs(k) / 4) / 60; } };   // dorongan sisi (px/dtk)
  const makeRope = () => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((6 * 400 + 6 * 140 + 120) * 3), 3));
    const m = new THREE.Mesh(g, blackMat); m.renderOrder = 3; m.frustumCulled = false; m.position.z = -3; scene.add(m); return rimOf(m);
  };
  function fillRope(m, p, X, Y) {
    const r = ropeGet(p), N = r.nodes, a = m.geometry.attributes.position.array; let k = 0;
    const v = (x, y) => { a[k++] = x; a[k++] = y; a[k++] = 0; }, q = (x0, y0, x1, y1, x2, y2, x3, y3) => { v(x0, y0); v(x1, y1); v(x2, y2); v(x0, y0); v(x2, y2); v(x3, y3); };
    for (let i = 0; i < N.length - 1; i++) {                                    // batang tali: ketebalan sedikit berubah (serat terpilin)
      const A = N[i], B = N[i + 1], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, w = 1.35 + 0.25 * Math.sin(i * 1.7);
      q(X(A.x + nx * w), Y(A.y + ny * w), X(A.x - nx * w), Y(A.y - ny * w), X(B.x - nx * w), Y(B.y - ny * w), X(B.x + nx * w), Y(B.y + ny * w));
    }
    for (let i = 2; i < N.length - 1; i += 4) {                                 // simpul tiap ~48px (pijakan tangan/kaki)
      const A = N[i], ang = Math.atan2(N[i + 1].y - N[i - 1].y, N[i + 1].x - N[i - 1].x), c = Math.cos(ang), sn = Math.sin(ang), kx = (u, w) => X(A.x + u * c - w * sn), ky = (u, w) => Y(A.y + u * sn + w * c);
      q(kx(-4, -3.4), ky(-4, -3.4), kx(4, -3.4), ky(4, -3.4), kx(4.6, 3.4), ky(4.6, 3.4), kx(-4.6, 3.4), ky(-4.6, 3.4));
    }
    const hx0 = X(p.x - 14), hx1 = X(p.x + 14), hy0 = Y(p.top - 5), hy1 = Y(p.top + 3); q(hx0, hy0, hx1, hy0, hx1, hy1, hx0, hy1);          // pengait besi di atas
    const E = N[N.length - 1]; q(X(E.x - 3), Y(E.y - 2), X(E.x + 3), Y(E.y - 2), X(E.x + 5), Y(E.y + 6), X(E.x - 5), Y(E.y + 6));            // ujung tali berjumbai
    m.geometry.setDrawRange(0, k / 3); m.geometry.attributes.position.needsUpdate = true;
  }
  const lineMat = new THREE.MeshBasicNodeMaterial({ color: 0x252b30, transparent: true, opacity: 0.92, depthWrite: false });
  const makeLine = () => { const m = new THREE.Mesh(plane, lineMat); m.renderOrder = 4; m.frustumCulled = false; scene.add(m); return m; };
  function drawProps(props, X, Y, crates = []) {
    for (const k in pool) for (const m of pool[k]) m.visible = false;
    for (const k in usedN) usedN[k] = 0;
    for (const p of props) {
      if (p.k === 'box') setBox(take('box', boxM), X((p.l + p.r) / 2), Y((p.t + p.b) / 2), p.r - p.l, p.b - p.t);
      else if (p.k === 'plate') { const h = 6 - 3.2 * p.press; setBox(take('box', boxM), X(p.x), Y(p.y - h / 2), p.w, h); }
      else if (p.k === 'chain') setBox(take('box', boxM), X(p.x), Y((p.y1 + p.y2) / 2), 3, Math.abs(p.y2 - p.y1));
      else if (p.k === 'wall') { const m = take('wall', () => meshOf(PG.wall)); m.position.set(X(p.x), Y(p.y), -3); }
      else if (p.k === 'gate') { const m = take('gate', () => meshOf(PG.gate)); m.position.set(X(p.x), Y(p.y), -3); }
      else if (p.k === 'rock') { const m = take('rock', () => meshOf(PG.rock)); m.position.set(X(p.x), Y(p.y), -3); m.scale.set(p.r, p.r, 1); m.rotation.z = p.y * 0.012; }
      else if (p.k === 'saw') { const m = take('saw', () => meshOf(PG.saw)); m.position.set(X(p.x), Y(p.y), -3); m.scale.set(p.r, p.r, 1); m.rotation.z = -p.ang; }
      else if (p.k === 'trap') {
        setBox(take('box', boxM), X(p.x), Y(p.y - 2), 12, 4);
        const th = 0.1 + 1.38 * p.snap;
        for (const sd of [1, -1]) { const m = take('jaw', () => meshOf(PG.jaw)); m.position.set(X(p.x + sd * 4), Y(p.y - 3), -3); m.scale.set(sd, 1, 1); m.rotation.z = sd * th; }
      } else if (p.k === 'lever') {
        setBox(take('box', boxM), X(p.x), Y(p.y - 4), 28, 8);
        const m = take('lev', () => meshOf(pivotPlane)); m.position.set(X(p.x), Y(p.y - 8), -3); m.scale.set(4, 34, 1); m.rotation.z = -p.a;
        setBox(take('box', boxM), X(p.x + Math.sin(p.a) * 35), Y(p.y - 8 - Math.cos(p.a) * 35), 10, 10);
      } else if (p.k === 'rope') fillRope(take('rope', makeRope), p, X, Y);
    }
    for (const c of crates) {                                          // detail peti: bingkai papan + palang silang (garis tipis di muka depan)
      if (c.on === false) continue;
      const t = c.b.translation(), cx = X(t.x * PPU), cy = Y(-t.y * PPU), s = c.size, hh = s / 2 - 3.5, z = s * 0.35 + 0.5, L = (x, y, w, h, r = 0) => { const m = take('cline', makeLine); m.position.set(cx + x, cy + y, z); m.scale.set(w, h, 1); m.rotation.z = r; };
      L(0, hh, s - 7, 2.4); L(0, -hh, s - 7, 2.4); L(-hh, 0, 2.4, s - 7); L(hh, 0, 2.4, s - 7); L(0, 0, (s - 7) * 1.414, 2, Math.PI / 4); L(0, 0, (s - 7) * 1.414, 2, -Math.PI / 4);
    }
    for (const k in pool) for (const m of pool[k]) {                  // tepi terang (cahaya bulan dari kanan atas) di tiap siluet
      const r = m.userData.rim; if (!r) continue; r.visible = m.visible;
      if (m.visible) { r.position.set(m.position.x + 1.3, m.position.y + 1.4, m.position.z - 0.1); r.scale.copy(m.scale); r.rotation.copy(m.rotation); }
    }
  }
  const gustAt = t => { const a = Math.sin(t * 0.23 + Math.sin(t * 0.071) * 2.4), b = Math.sin(t * 0.51 + 1.3) * 0.5 + Math.sin(t * 1.7) * 0.12; return clamp(Math.pow(clamp(0.5 + 0.35 * a + 0.25 * b, 0, 1), 2.2) * 1.5, 0, 1); };

  let M = null, resizeT = 0, baseR = 220;
  let lastW = innerWidth, lastH = innerHeight;
  function resize(fromEvent) {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
    const minor = fromEvent && w === lastW && Math.abs(h - lastH) < 160;      // bar alamat HP muncul/hilang: bukan perubahan tata letak -> jangan reset pemain
    lastW = w; lastH = h;
    root.style.setProperty('--limbo-w', Math.max(w, LEVEL_W) + 'px');                // mode atmosfer: dokumen lebih lebar, kamera menggulir horizontal
    dark.position.set(w / 2, h / 2, 300); dark.scale.set(w * 3, h * 3, 1);      // lebih lebar dari layar: tetap menutup saat kamera di-zoom
    baseR = clamp(Math.min(w, h) * 0.42, 170, 290);
    atm.resize(w, h);
    if (!fromEvent || minor) return;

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

  const world = () => {
    const dk = S.mode === 'dark', zz = V.on ? V.az : 1, m = collectWorld({ cards, vw: cv.clientWidth / zz, vh: cv.clientHeight / zz, t: nowT, dark: dk, sealed: !S.revealed });
    if (dk) puz.augment(m);                                          // rintangan & teka-teki (hanya mode atmosfer)
    return m;
  };
  const resetCrates = () => phys.crates.forEach((c, i) => {        // peti kembali ke tempatnya (lantai berpindah saat tata letak berganti)
    const dk = S.mode === 'dark', pz = i >= 2, on = dk ? pz : !!c.light;   // mode terang: 2 peti lama; mode atmosfer: 2 peti teka-teki
    phys.setCrateEnabled(i, on); if (!on) return;
    if (pz) { const h = puz.crateHome(i - 2); if (h) phys.placeCrate(i, h.x, h.y); return; }
    c.b.setTranslation({ x: (M.spawnX + [60, 105][i]) / PPU, y: -M.floor / PPU + c.size / 2 / PPU + 0.03 }, true); c.b.setLinvel({ x: 0, y: 0 }, true);
  });
  const crateInfo = () => phys.crates.slice(2).map(c => { const t = c.b.translation(); return { x: t.x * PPU, y: -t.y * PPU, size: c.size, on: c.on }; });
  const place = sp => { S.climb = null; S.lad = null; phys.teleport(sp.x / PPU, -sp.feet / PPU + HALF); S.vx = S.vy = 0; S.x = sp.x; S.feet = sp.feet; if (sp.face) S.face = sp.face; };

  function init(t) {
    root.classList.add('limbo-on'); root.classList.remove('limbo-dark'); window.scrollTo(0, 0);   // mulai di mode terang (tata letak asli)...
    M = world();                                                    // ...lalu ukur ulang sebelum menaruh pemain
    const sp = M.spawn.light; place(sp);
    const lightCrates = M.docW >= 700;
    [[M.spawnX + 60, 39], [M.spawnX + 105, 29]].forEach(([x, s]) => { phys.addCrate(x, -M.floor / PPU + s / 2 / PPU + 0.03, s); });
    CRATE_SIZE.forEach(sz => phys.addCrate(-500, -M.floor / PPU + sz / 2 / PPU + 0.03, sz, { damp: 4, density: 0.35, friction: 0.5 }));   // peti teka-teki (hanya mode atmosfer)
    phys.crates.forEach((c, i) => { c.light = i < 2 && lightCrates; phys.setCrateEnabled(i, c.light); });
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
      if (T.from) doorOpen[T.from] = smooth(0, 0.35, T.t);
      if (!T.vic) S.hidden = T.t > 0.45;
      if (T.t >= 0.85) {                                             // layar hitam penuh: ganti mode & pindahkan pemain
        T.switched = true; S.mode = T.to; S.atmV = T.to === 'dark' ? 1 : 0; S.darkV = 0; S.visitedDark ||= T.to === 'dark';
        root.classList.toggle('limbo-dark', T.to === 'dark');          // ganti tata letak: asli (terang) <-> lebar dengan rintangan (gelap)
        root.classList.toggle('limbo-sealed', T.to === 'dark' && !S.revealed);   // foto, ikon & tautan tersegel sampai teka-teki selesai
        atm.clearFx(); root.classList.toggle('limbo-revealed', S.revealed);
        if (T.to === 'dark') { S.stage = 0; S.lad = null; S.msgT = 0; if (!S.revealed) puz.resetAll(); }
        if (T.to === 'dark') letters.build(); else letters.unbuild();   // huruf fisika hanya di mode gelap
        M = world(); resetCrates();
        if (T.from) doorOpen[T.from] = 0; doorOpen[arrive] = 1;
        if (T.vic) startDescend();
        place(M.spawn[T.to]); S.cp = { x: M.spawn[T.to].x, feet: M.spawn[T.to].feet }; S.snapScroll = true; S.settle = 0.5;
        S.open = null; titleEl.className = ''; if (T.to === 'dark') { S.hooked = S.revealed; if (!S.revealed) startOpening(); }
      }
      return smooth(0.35, 0.8, T.t);
    }
    const dkA = T.to === 'dark' && !T.vic;                           // tiba di mode atmosfer: tanpa pintu, layar membuka sangat perlahan dari hitam
    S.hidden = dkA ? false : T.t < 1.0;
    if (!dkA) doorOpen[arrive] = 1 - smooth(1.15, 1.5, T.t);
    if (T.t >= (dkA ? 7.6 : TRANS_T)) { S.trans = null; doorOpen[arrive] = 0; }
    return dkA ? 1 - smooth(0.8, 7.0, T.t) : 1 - smooth(0.95, 1.35, T.t);       // mode atmosfer: layar membuka dari hitam selama ~7 detik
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
  function die(kind) {
    if (S.dead > 0) return;
    S.deathKind = typeof kind === 'string' ? kind : 'spike'; S.gcrate = null; S.windup = 0;
    S.climb = null; S.lad = null; S.dead = 1.1; S.respawned = false; S.rp = { x: S.cp.x, feet: S.cp.feet };
    S.dieVx = S.vx; S.dieVy = S.vy; S.dieGround = Math.max(0, (M.floor + (S.deathKind === 'pit' ? 170 : 0)) - S.feet); S.kick = -S.face;     // untuk ragdoll
    S.vx = S.vy = 0; audio.play('land', { vol: 0.8, rate: 0.7 });
    if (S.mode === 'dark') { atm.splash(S.x, S.feet - 22, S.face, S.feet + 1); S.shake = Math.max(S.shake, 5); audio.play('splat', { rate: 0.9 + Math.random() * 0.2 }); }   // crot! cipratan hitam
  }
  /* ----- MEMANJAT TEPIAN ala Limbo (mode terang): tangan meraih tepi pijakan di depan -> menggantung -> badan ditarik naik pelan -> berdiri di atasnya.
     Berlaku untuk semua pijakan: kartu, gambar/ikon, foto profil, tombol, garis, dan setiap kata/huruf. ----- */
  const HAND = 37, GRAB_T = 0.14, PULL_T = 1.0;                      // HAND: tinggi tangan saat lengan lurus ke atas (px di atas telapak kaki)
  const eio = x => x * x * (3 - 2 * x);
  function tryGrab(I) {
    if (S.phase !== 'play' || S.noGrab > 0 || S.grounded || S.vy > 160) return false;
    if (!(I.jumpHeld || I.ay > 0.4 || I.ax * S.face > 0.2)) return false;   // harus menghadap/menuju tepi atau menahan lompat/atas
    const f = S.face, hand = S.feet - HAND; let best = null, bd = 99;
    for (const q of M.plats) {
      if (q.r - q.l < 5 || (S.mode === 'dark' ? !q.grab : q.nograb)) continue;               // mode atmosfer: hanya tebing yang bisa diraih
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
  /* ----- TALI GANTUNG (mode atmosfer): W/S memanjat tangan-ganti-tangan, lompat melepas; bisa diraih saat melompat ----- */
  function tryLadder(I) {
    for (const l of M.ladders || []) {
      const rx = ropeX(l, S.feet - 24);
      if (!l.ok || Math.abs(S.x - rx) > 15 || S.feet < l.top - 2 || S.feet > l.bottom + 3) continue;
      const up = I.ay > 0.55 && S.feet > l.top + 6, down = I.ay < -0.55 && S.grounded && S.feet <= l.top + 4;
      if (!up && !down) continue;
      ropeKick(l, S.feet - 24, S.face * 90 + S.vx * 0.5); S.lad = { id: l.id, t: 0 }; S.ladP = 0.25; S.vx = S.vy = 0; S.grounded = false; S.drop = 0; audio.play('ladder', { vol: 0.5, rate: 0.7 });
      return true;
    }
    return false;
  }
  function ladderStep(dt, I) {
    const l = (M.ladders || []).find(q => q.id === S.lad.id);
    if (!l || !l.ok) { S.lad = null; return false; }
    if (I.jump && S.lad.t > 0.2) { ropeKick(l, S.feet - 24, S.face * 160); S.lad = null; S.noLad = 0.4; S.vy = 330; S.vx = (Math.abs(I.ax) > 0.2 ? Math.sign(I.ax) : S.face) * 75; S.grounded = false; S.buf = 0; return false; }
    S.lad.t += dt;
    const prev = S.feet, ay = clamp(I.ay, -1, 1), ph0 = S.ladP;
    if (Math.abs(ay) > 0.15) S.ladP += dt * 1.5 * Math.sign(ay);                                             // siklus tangan: ~1,5 tarikan/detik
    const pull = Math.max(0, Math.sin(Math.PI * 2 * S.ladP)) ** 0.8, speed = ay > 0 ? 165 * pull : -90 * (0.6 + 0.4 * pull);   // naik: bergerak hanya saat menarik; turun: merosot terkendali
    let feet = prev - (Math.abs(ay) > 0.15 ? speed * Math.abs(ay) * dt : 0);
    if (Math.floor(S.ladP * 2) !== Math.floor(ph0 * 2)) { audio.play('ladder', { vol: 0.32, rate: 0.55 + Math.random() * 0.25 }); audio.play('rustle', { vol: 0.18, rate: 0.7 }); ropeKick(l, feet - 24, (Math.floor(S.ladP * 2) % 2 ? 1 : -1) * 55); atm.puff(S.x, feet - 30, 1, 0.3); }
    const x = S.x + (ropeX(l, feet - 24) - 4 - S.x) * Math.min(1, dt * 16);
    if (feet <= l.top) { feet = l.top - 0.3; S.lad = null; S.noLad = 0.4; S.grounded = true; audio.play('step_wood', { vol: 0.7, rate: 0.8 }); }                  // tiba di atas panggung
    else if (feet >= l.bottom - 0.5) { feet = l.bottom - 0.3; S.lad = null; S.noLad = 0.4; S.grounded = true; }                                            // tiba di bawah
    phys.teleport(x / PPU, -feet / PPU + HALF); phys.step();
    S.x = x; S.feet = feet; S.vx = S.vy = 0; if (S.lad) { S.grounded = false; S.ropeSwing = clamp((ropeX(l, feet - 60) - ropeX(l, feet + 6)) / 66, -0.5, 0.5); }
    S.near = -1; S.support = null; S.supType = null; S.nearDoor = null;
    return true;
  }
  retryPuzzle = () => { if (S.mode === 'dark' && S.phase === 'play' && !S.trans && S.dead <= 0 && !S.lad && !S.open && !S.vic) die(); };

  function updateGrab(I) {                                          // menemukan peti yang menempel di depan, lalu mengunci pegangan selama tombol ditahan
    if (!(S.grounded && I.grab && !S.open && !S.lad && !S.vic)) { S.gcrate = null; return null; }
    if (!S.gcrate) {
      let best = null;
      phys.crates.forEach((c, i) => {
        if (i < 2 || c.on === false) return;
        const t = c.b.translation(), cx = t.x * PPU, cy = -t.y * PPU, h = c.size / 2, gap = Math.abs(cx - S.x) - h - 9;
        if (gap < 14 && Math.abs(cy + h - S.feet) < 8 && (!best || gap < best.gap)) best = { i, dir: Math.sign(cx - S.x) || S.face, gap };
      });
      if (best) { S.gcrate = { i: best.i, dir: best.dir, gap0: Math.max(0, best.gap) }; audio.play('creak', { vol: 0.4, rate: 1.35 }); }
    }
    return S.gcrate;
  }
  function simulate(dt) {
    const raw = input.read(), dk = S.mode === 'dark'; let I = S.phase !== 'play' || S.trans || S.vic ? NO_INPUT : raw;
    if (S.open) { openStep(dt, raw); I = NO_INPUT; }                 // adegan pembuka: kendali baru diberikan setelah karakter berdiri
    if (S.dead > 0) {                                               // mati: lentera padam / layar meredup, lalu kembali ke checkpoint
      S.dead -= dt;
      if (S.dead <= 0.55 && !S.respawned) {
        if (dk) { puz.resetStage(S.stage); for (const i of puz.takeCrateResets()) { const h = puz.crateHome(i); if (h) phys.placeCrate(i + 2, h.x, h.y); } }
        phys.teleport(S.rp.x / PPU, -S.rp.feet / PPU + HALF); S.vx = S.vy = 0; S.respawned = true; S.immune = 1;
      }
      phys.step(); const q = phys.pos(); S.x = q.x * PPU; S.feet = -(q.y - HALF) * PPU;
      if (dk && S.phase === 'play') puz.update(dt, { x: S.x, feet: S.feet, grounded: false, alive: false }, crateInfo());
      return;
    }
    let p = phys.pos(), x = p.x * PPU, feet = -(p.y - HALF) * PPU;
    S.noGrab = Math.max(0, S.noGrab - dt); S.noLad = Math.max(0, S.noLad - dt);
    if (S.climb && climbStep(dt, I)) return;
    if (S.lad && ladderStep(dt, I)) return;
    if (I.act) {
      if (dk && puz.canPull(S.x, S.feet, S.grounded)) { puz.pull(); return; }                  // tuas
      if (S.near >= 0 && (!dk || S.revealed)) { openCard(S.near); return; }                      // tautan baru bisa dibuka setelah teka-teki selesai
      if (S.nearDoor) { enterDoor(S.nearDoor); return; }
    }
    if (dk && S.noLad <= 0 && S.phase === 'play' && tryLadder(I)) { ladderStep(dt, I); return; }
    if (!S.moved && S.phase === 'play' && Math.abs(x - M.spawn.light.x) > 70) S.moved = true;

    if (I.jump || I.up) S.buf = 0.12;
    S.ax = I.ax;
    {
      /* mode atmosfer: jalan pelan & hati-hati (makin pelan dekat bahaya), lari tidak seganas mode terang */
      const gcr = dk ? updateGrab(I) : null;                                          // PEGANG peti (tahan F / Ctrl): tarik & dorong
      const walkV = (dk ? 84 * (1 - 0.38 * S.caution) : WALK) * (gcr ? 0.6 : 1), runV = gcr ? walkV : dk ? 172 * (1 - 0.3 * S.caution) : RUN;
      const run_ = !gcr, target = (gcr ? I.ax : Math.abs(I.ax) > 0.12 ? Math.sign(I.ax) : 0) * (run_ ? runV : walkV);   // karakter HANYA berlari (jalan pelan hanya saat memegang peti)
      let pushing = !!gcr;
      if (dk && !gcr && S.grounded && Math.abs(I.ax) > 0.3) {                                // mendorong peti teka-teki
        pushing = phys.pushCrates(S.x, S.feet, Math.sign(I.ax), Math.abs(target) * 0.92);
        if (pushing && Math.random() < 0.18) atm.puff(S.x + Math.sign(I.ax) * 14, S.feet - 1, 2, 0.7);   // debu terseret di dasar peti
        if (pushing && Math.abs(S.vx) < Math.abs(target) * 0.9) S.vx = target * 0.9;
      }
      S.vx += (target - S.vx) * Math.min(1, (S.grounded ? (dk ? 7 : 16) : 9) * dt);                    // mode atmosfer: tubuh terasa berat (percepatan lambat)
      if (Math.abs(I.ax) < 0.05 && S.grounded) S.vx *= Math.exp(-(dk ? 8.5 : 12) * dt);                // ...dan meluncur sedikit sebelum berhenti          // berhenti dengan sedikit tergelincir (seperti di Limbo)
      if (gcr) { S.face = gcr.dir; const c = phys.crates[gcr.i], ct = c.b.translation(), gapNow = (ct.x * PPU - S.x) * gcr.dir - c.size / 2 - 9; phys.setCrateVx(gcr.i, S.vx + (gcr.gap0 - gapNow) * 6); if (Math.abs(S.vx) > 14 && Math.random() < 0.05) audio.play('creak', { vol: 0.28, rate: 1.2 + Math.random() * 0.3 }); }
      else if (I.ax > 0.12) S.face = 1; else if (I.ax < -0.12) S.face = -1;
      S.vy = Math.max(S.vy - GRAV * dt, -1500);
      S.coyote = S.grounded ? 0.1 : S.coyote - dt; S.buf -= dt;
      if (dk && S.grounded && S.buf > 0 && S.windup === 0 && !gcr) S.windup = 0.075;                     // antisipasi lompat: berjongkok sesaat sebelum menolak
      const wait = S.windup > 0; if (wait) { S.windup -= dt; S.buf = Math.max(S.buf, 0.06); if (S.windup <= 0) S.windup = -1; } else if (S.windup < 0 && S.buf <= 0) S.windup = 0;
      if (S.buf > 0 && S.coyote > 0 && !wait && !gcr) { S.vy = JUMP; S.buf = 0; S.coyote = 0; S.windup = 0; audio.play('jump'); }
      if (I.release && S.vy > 220 && !S.grounded) S.vy *= 0.45;
      if (S.grounded && I.ay < -0.7) S.drop = 0.22; S.drop = Math.max(0, S.drop - dt);
      const wasAir = !S.grounded, vyB = S.vy;
      const r = phys.move(S.vx, S.vy, dt, S.drop > 0);
      S.grounded = r.grounded && S.vy <= 1;
      if (S.grounded && S.vy < 0) S.vy = 0;
      if (r.dy < r.wantY - 1e-5 && S.vy > 0) S.vy = 0;
      if (!pushing && Math.abs(r.dx) < Math.abs(r.wantX) * 0.4 && Math.abs(S.vx) > 20) S.vx *= 0.2;
      if (wasAir && S.grounded && vyB < -250) {
        S.landV = vyB; audio.play('land', { vol: clamp(-vyB / 900, 0.3, 1) * (dk ? 0.8 : 1) });
        if (dk) audio.play('step_' + S.surface, { vol: clamp(-vyB / 700, 0.5, 1.3), rate: 0.7 });
        if (dk) { atm.puff(S.x, S.feet - 1, 5 + Math.round(clamp(-vyB / 300, 0, 6)), 0.9 + clamp(-vyB / 900, 0, 1)); if (vyB < -700) S.shake = Math.max(S.shake, 2.5); }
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
    if (S.grounded && dk) S.surface = surfaceUnder();
    S.nearDoor = S.grounded && S.phase === 'play'                 // pintu yang membawa ke mode lain
      ? M.doors.find(d => d.to && d.to !== S.mode && Math.abs(S.x - d.cx) < 30 && Math.abs(S.feet - d.b) < 6) || null : null;
    if (S.supType === 'prof' && !S.goal) { S.goal = true; S.msg = '✦ PUNCAK PROFIL! TEKAN R UNTUK MERAPIKAN TEKS ✦'; S.msgT = 5; audio.play('open'); if (S.mode === 'dark') letters.disturb(S.x, S.feet + 60, 430, 1.1, 90); }
    const alive = S.immune <= 0 && S.settle <= 0 && !S.vic;
    if (alive) for (const sp of M.spikes) if (S.x > sp.l - 6 && S.x < sp.r + 6 && S.feet > sp.t - sp.h * 0.65 && S.feet < sp.t + 8) { die(sp); break; }
    if (dk && S.phase === 'play') {                                  // rintangan: perangkap, gergaji, batu, gerbang, pelat, tuas + checkpoint + kewaspadaan
      const ev = puz.update(dt, { x: S.x, feet: S.feet, grounded: S.grounded, alive: alive && S.dead <= 0 }, crateInfo());
      if (ev.kill && S.dead <= 0) die(ev.kind || 'spike');
      for (const f of ev.fx) { if (f.k === 'puff') atm.puff(f.x, f.y, f.n, f.p); else if (f.k === 'spark') atm.sparks(f.x, f.y, f.n, f.p, f.dir || 0); else atm.chips(f.x, f.y, f.n); }
      if (ev.shake) S.shake = Math.max(S.shake, ev.shake);
      if (ev.solvedNow) onSolved();
      const c = puz.checkpointFor(S.x, S.feet, S.grounded, S.stage);
      if (c && S.dead <= 0) { S.stage = c.i; S.cp = { x: c.x, feet: c.feet }; }
      S.caution += (clamp(1 - (puz.hazardDist(S.x) - 20) / 90, 0, 1) - S.caution) * Math.min(1, dt * 5);
      if (!S.open && !S.hooked && S.x > M.spawn.dark.x + 230) { S.hooked = true; atm.hook(); audio.play('whoosh', { vol: 0.8 }); }   // pancingan: cahaya redup melesat di kejauhan
    } else S.caution = 0;
  }

  /* ----- kamera zoom mode atmosfer: terapkan transform ke halaman & lapisan huruf ----- */
  const zoomFor = (h, w = 9999) => clamp(Math.min(clamp(h / 430, 1.1, 2.7), w / 620), 0.6, 2.7);   // adaptif: tinggi layar DAN lebar layar (HP portrait tetap melihat ~620px dunia)
  const applyDom = () => {
    const z = V.az; if (page) { page.style.transformOrigin = '0 0'; page.style.transform = `translate(${((z - 1) * page.offsetLeft - z * V.ax).toFixed(2)}px, ${((z - 1) * page.offsetTop - z * V.ay).toFixed(2)}px) scale(${z.toFixed(4)})`; }
    const ly = document.getElementById('limbo-letters'); if (ly) { ly.style.transformOrigin = '0 0'; ly.style.transform = `translate(${(-z * V.ax).toFixed(2)}px, ${(-z * V.ay).toFixed(2)}px) scale(${z.toFixed(4)})`; }
  };
  const clearDom = () => { if (page) page.style.transform = page.style.transformOrigin = ''; const ly = document.getElementById('limbo-letters'); if (ly) ly.style.transform = ly.style.transformOrigin = ''; };

  /* ----- PERAYAAN (setelah tuas ditarik): konfeti, kembang api, ucapan selamat, warna kembali terang, lalu halaman indeks diturunkan oleh mesin ----- */
  const groundSlope = x => (groundH(x + 8) - groundH(x - 8)) / 16;
  const groundLift = (x, grounded) => { const tg = grounded ? Math.max(0, groundH(x) - 1.5) : S.gLift || 0; S.gLift = (S.gLift || 0) + (tg - (S.gLift || 0)) * 0.3; return S.gLift; };
  function surfaceUnder() {                                        // permukaan di bawah kaki -> jenis suara langkah
    if (S.support === 'scaf') return 'wood';
    for (const c of phys.crates.slice(2)) if (c.on !== false) { const t = c.b.translation(), cy = -t.y * PPU, h = c.size / 2; if (Math.abs(S.feet - (cy - h)) < 5 && Math.abs(S.x - t.x * PPU) < h + 6) return 'wood'; }
    for (const o of M.solids || []) if (Math.abs(S.feet - o.t) < 5 && S.x > o.l - 6 && S.x < o.r + 6) return o.id === 'gate' ? 'metal' : 'stone';
    const PL = puz.layout; if (PL && Math.abs(S.x - PL.plate.x) < PL.plate.w / 2 && Math.abs(S.feet - PL.F) < 6) return 'metal';
    return S.feet < M.floor - 6 ? 'wood' : 'grass';
  }

  /* ----- PEMBUKAAN mode atmosfer ala Limbo: judul menyatu dengan layar, anak terbaring diam di rumput; tekan kanan/Start -> judul memudar,
     mata terbuka, bangkit terhuyung, kamera mendekat, kendali diberikan. Tanpa dialog, tanpa tutorial, tanpa musik. ----- */
  const titleEl = document.createElement('div'); titleEl.id = 'limbo-title';
  titleEl.innerHTML = '<h1>NOTHING TOO FANCY</h1><p>AGUNG FAJRIN</p><i class="lt-hint">›</i>'; document.body.appendChild(titleEl);
  function startOpening() { S.open = { phase: 'title', t: 0, eyes: 0, rise: 0, frame: 1, shown: false }; titleEl.className = ''; atm.resetHook(); }
  function openStep(dt, raw) {
    const o = S.open; o.t += dt;
    if (o.phase === 'title') {
      if (o.t > 4.6 && !o.shown) { o.shown = true; titleEl.classList.add('show'); }
      if (o.t > 16) titleEl.classList.add('hint');                                    // sangat samar: petunjuk arah kanan
      if (o.t > 7.2 && (raw.ax > 0.3 || raw.jump || raw.act || raw.up)) { o.phase = 'wake'; o.t = 0; titleEl.classList.remove('show', 'hint'); titleEl.classList.add('out'); }
    } else {
      if (o.t > 0.8) o.eyes = Math.min(1, (o.t - 0.8) / 0.22);                          // sepasang titik putih terbuka tiba-tiba
      if (o.t > 1.7) { if (!o.rs) { o.rs = true; audio.play('rustle', { vol: 1 }); } o.rise = clamp((o.t - 1.7) / 4.6, 0, 1); }
      o.frame = 1 - smooth(0, 1, o.rise);
      if (o.rise > 0.02 && o.rise < 0.85 && Math.random() < 0.35) { atm.chips(S.x - 14 + Math.random() * 40, S.feet - 8, 1); if (Math.random() < 0.4) atm.puff(S.x - 10 + Math.random() * 36, S.feet - 4, 1, 0.5); }   // tanah & daun berjatuhan dari tubuhnya
      if (o.rise > 0.5 && !o.pf) { o.pf = true; atm.puff(S.x, S.feet - 2, 9, 1.3); audio.play('rustle', { vol: 0.6, rate: 1.15 }); }
      if (o.rise >= 1) { S.open = null; titleEl.className = ''; S.settle = 0; }
    }
  }
  const nearCrate = () => S.grounded && phys.crates.some((c, i) => { if (i < 2 || c.on === false) return false; const t = c.b.translation(), h = c.size / 2; return Math.abs(t.x * PPU - S.x) - h - 9 < 16 && Math.abs(-t.y * PPU + h - S.feet) < 8; });
  const warm = document.createElement('div'); warm.id = 'limbo-warm'; document.body.appendChild(warm);
  const cele = createCelebration({
    onPop: () => { audio.play('pop', { vol: 1 }); setTimeout(() => audio.play('pop', { rate: 1.25, vol: 0.8 }), 90); setTimeout(() => audio.play('pop', { rate: 0.85, vol: 0.9 }), 200); },
    onRocket: () => audio.play('firework', { rate: 0.95 + Math.random() * 0.25, vol: 0.5 }),
  });
  /* ===== ENDING MISTERIUS ===== kamera menjauh sangat pelan -> musik Sunda muncul -> layar memudar ke hitam dari SELURUH TEPI menuju tengah,
     yang terakhir terlihat hanya bola mata yang masih berkedip -> hitam total, musik mati. Semua dalam detik. */
  const END = { zoom: 17, music: 3.5, v0: 13, v1: 45, hold: 11, close: 4.6 };
  const endPh = v => !!v && (v.phase === 'end' || v.phase === 'endwait');
  function onSolved() {
    S.revealed = true; S.vic = { t: 0, phase: 'end', z0: null, u: 0, cl: 0 }; S.msgT = 0; S.endBlack = 0;
    root.classList.add('limbo-ending');
  }
  function endStep(v) {
    const T = v.t, tClose = END.v1 + END.hold, tBlack = tClose + END.close;
    v.u = smooth(END.v0, END.v1, T); v.cl = smooth(tClose, tBlack, T);
    S.endBlack = smooth(tBlack - 1.6, tBlack, T);
    if (!v.musicOff) {
      if (T > END.music) audio.musicStart();
      audio.music(smooth(END.music, END.music + 7, T) * (1 - 0.8 * v.u) * (1 - v.cl), 1 - 0.18 * v.u);   // musik ikut memelan (volume & kecepatan) mengikuti efek kamera
    }
    audio.setEnv(1 - smooth(1, 12, T));
    if (v.phase === 'end' && !v.musicOff && T > tBlack + 0.5) { v.musicOff = true; audio.musicStop(); audio.setEnv(0); }   // hitam semua -> musik mati
    if (v.phase === 'end' && T > tBlack + 2.6 && !S.trans) { v.phase = 'endwait'; S.trans = { t: 0, from: null, to: 'light', switched: false, vic: true }; }   // lalu menuju halaman profil
  }
  function startDescend() {                                        // dipanggil saat tiba di mode terang setelah menang
    root.classList.remove('limbo-warm', 'limbo-ending'); root.classList.add('limbo-descend'); S.vic = { t: 0, phase: 'descend' }; S.endBlack = 0; audio.setEnv(1);
    for (const id of ['limbo-bg', 'limbo-fx']) { const el = document.getElementById(id); if (el) el.style.opacity = ''; }
    const at = (ms, fn) => setTimeout(fn, ms);
    at(1500, () => { audio.play('clank', { vol: 0.55, rate: 0.95 }); }); at(2700, () => { audio.play('clank', { vol: 0.6, rate: 0.85 }); }); at(4060, () => { audio.play('clank', { vol: 0.7, rate: 0.8 }); });
    at(4750, () => { audio.play('clank', { vol: 1, rate: 0.7 }); audio.play('chime', { vol: 0.5, rate: 0.8 }); });
    at(5700, () => { root.classList.remove('limbo-descend'); S.vic = null; cele.stopAll(); fadeEl.style.background = ''; S.msg = '✦ SELAMAT DATANG DI HALAMAN PROFIL ✦'; S.msgT = 6; if (letters) letters.recache(); });
  }
  function updateVic(dt) {
    cele.update(dt); const v = S.vic;
    S.machineV = v && v.phase === 'descend' ? clamp(Math.min(v.t / 0.5, (5.0 - v.t) / 0.5), 0, 1) : 0;
    audio.machine(S.machineV);
    if (!v) return; v.t += dt;
    if (endPh(v)) endStep(v);
    if (v.phase === 'cele' && v.t > 6.2 && !S.trans) {
      cele.stopSoft(); fadeEl.style.background = '#f4f6ee';
      S.trans = { t: 0, from: null, to: 'light', switched: false, vic: true }; audio.play('open', { vol: 0.5, rate: 0.8 });
    }
  }

  /* ----- gambar ----- */
  function render(dt, t, transFade) {
    const e = setView();                                            // e: progres zoom-out (1 = tampilan normal)
    const dkv = S.phase === 'play' && S.mode === 'dark';
    let wvh = M.vh;
    if (S.phase === 'play') {
      if (dkv) {                                                    // MODE ATMOSFER: kamera virtual ber-ZOOM (halaman & huruf di-transform CSS), ikut karakter + sedikit mengintip ke arah hadap
        const SWd = cv.clientWidth, SHd = cv.clientHeight;
        if (!V.on) { V.on = true; V.x = V.ax = window.scrollX; V.y = V.ay = window.scrollY; V.z = V.az = 1; window.scrollTo(0, 0); S.snapScroll = true; }
        const fr = S.open ? S.open.frame : 0, tzv = zoomFor(SHd, SWd) * lerp(1, 1.28, fr);        // adegan pembuka: kamera lebar, lalu mendekat saat karakter bangkit
        if (S.snapScroll) V.z = tzv; else V.z += (tzv - V.z) * Math.min(1, dt * 2.4);
        const EN = endPh(S.vic) ? S.vic : null;                  // ENDING: kamera menjauh sangat pelan (ease kubik), karakter di tengah layar
        if (EN) { if (EN.z0 == null) EN.z0 = V.z; V.z = lerp(EN.z0, EN.z0 * 0.42, ease(clamp(EN.t / END.zoom, 0, 1))); }
        const wvw = SWd / V.z; wvh = SHd / V.z;
        const tgx = EN ? S.x - wvw * 0.5 : clamp(S.x + S.face * 38 * (1 - fr) - wvw * lerp(0.42, 0.5, fr), -wvw * 0.5 * fr, Math.max(0, M.docW - wvw)), tgy = EN ? S.feet - 22 - wvh * 0.5 : clamp(S.feet - wvh * lerp(0.7, 0.5, fr), 0, Math.max(0, M.docH - wvh * lerp(0.66, 0.4, fr)));   // adegan bangun: karakter tepat di tengah layar (kamera boleh melewati tepi kiri/bawah dokumen)
        if (S.snapScroll) { V.x = tgx; V.y = tgy; S.snapScroll = false; } else { const kk = 1 - Math.exp(-dt * (EN ? 1.1 : 4.2)); V.x += (tgx - V.x) * kk; V.y += (tgy - V.y) * kk; }
        S.shake = Math.max(0, S.shake - dt * 16); const shk = S.shake;
        V.ax = V.x + (Math.random() - 0.5) * 2 * shk; V.ay = V.y + (Math.random() - 0.5) * 2 * shk; V.az = V.z;
        cam.left = 0; cam.right = wvw; cam.bottom = 0; cam.top = wvh; cam.updateProjectionMatrix();
        applyDom();
      } else {
        if (V.on) { V.on = false; V.z = V.az = 1; clearDom(); S.snapScroll = true; }
        const tgt = clamp(S.feet - M.vh * 0.62, 0, Math.max(0, M.docH - M.vh));
        if (S.snapScroll) { window.scrollTo(0, tgt); S.snapScroll = false; }
        else if (Math.abs(tgt - M.sy) > 0.4) window.scrollTo(0, M.sy + (tgt - M.sy) * Math.min(1, dt * 6));
      }
    }
    const sx = dkv ? V.ax : window.scrollX, sy = dkv ? V.ay : window.scrollY, X = px => px - sx, Y = py => wvh - (py - sy), camObj = { x: sx, y: sy, z: dkv ? V.az : 1 };

    /* tingkat kegelapan: pembuka = gelap -> terang mengikuti zoom; permainan = mengikuti mode */
    if (S.phase !== 'play') {
      S.darkV = 1 - smooth(0.3, 0.95, e);
      veil.style.opacity = (1 - smooth(0.2, 0.8, e)).toFixed(3);
      U.radius.value = lerp(110, baseR, e);
    } else {
      S.darkV = lerp(S.darkV, 0, 1 - Math.exp(-dt * 6)); U.radius.value = baseR;                      // lentera/blackout lama tidak dipakai lagi
      S.atmV = lerp(S.atmV, S.mode === 'dark' ? 1 : 0, 1 - Math.exp(-dt * 6));
    }
    dark.position.set((cam.left + cam.right) / 2, (cam.bottom + cam.top) / 2, 300);            // lapisan gelap SELALU menutup seluruh pandangan kamera (termasuk saat ending menjauh jauh)
    dark.scale.set((cam.right - cam.left) * 1.25, (cam.top - cam.bottom) * 1.25, 1);
    U.dark.value = S.darkV;
    const dv = S.darkV, av = S.atmV, atmOn = av > 0.5;               // atmOn: mode atmosfer aktif

    let push = false;                                               // mendorong peti: bergerak ke arah peti yang menempel di badan
    if (S.grounded && Math.abs(S.ax) > 0.3) for (const c of phys.crates) {
      if (c.on === false) continue;
      const q = c.b.translation(), cy = -q.y * PPU, h = c.size / 2, dx = q.x * PPU - S.x;
      if (Math.sign(dx) === Math.sign(S.ax) && Math.abs(dx) < h + 22 && cy - h < S.feet - 8 && cy + h > S.feet - 36) push = true;
    }
    const state = S.climb ? 'climb' : S.lad ? 'ladder' : !S.grounded ? 'air' : push || Math.abs(S.vx) > 12 ? 'walk' : 'idle';
    const brake = S.grounded && Math.abs(S.ax) < 0.05 && Math.abs(S.vx) > 40, dying = S.dead > 0 && !S.respawned;
    let yaw = null;
    if (S.phase !== 'play') yaw = e < 0.75 ? 0 : null;              // pembuka: membelakangi pintu, lalu menoleh ke halaman
    if (S.trans && !(S.trans.to === 'dark' && S.trans.switched)) yaw = S.trans.t < 0.85 ? Math.PI : S.trans.t < 1.4 ? 0 : null;   // masuk pintu (membelakangi layar), keluar membelakangi pintu
    ch.holder.visible = !S.hidden;
    ch.holder.position.set(X(S.x), Y(S.feet) + (dkv && atmOn && !dying ? groundLift(S.x, S.grounded) : 0) - (S.open ? (1 - smooth(0, 0.35, S.open.rise)) * 5 : 0), 0);
    eyeGlow.forEach(g => { g.q.visible = false; });                     // mata = hanya bola mata putih milik karakter (character.js); tidak ada halo yang melebihi kepala
    ch.update(dt, { pre: S.windup > 0 ? 1 : 0, grab: S.gcrate ? { f: Math.abs(S.vx) < 6 ? 0 : Math.sign(S.vx * S.gcrate.dir) } : null, ropeSwing: S.ropeSwing, deathKind: S.deathKind, rise: S.open ? S.open.rise : null, eyesOpen: S.open ? S.open.eyes : 1, ragdoll: dying && S.mode === 'dark', kick: S.kick, groundPx: S.dieGround, slope: dkv && atmOn ? groundSlope(S.x) * S.face : 0, state, vx: dying ? S.dieVx : S.vx, vy: dying ? S.dieVy : S.vy, face: S.face, grounded: S.grounded, landV: S.landV, yaw, push, brake, dead: dying, caution: S.caution, ladP: S.ladP, climb: S.climb ? { phase: S.climb.phase, k: S.climb.k, t: S.climb.t } : null }); S.landV = 0;
    audio.energy(clamp(Math.abs(S.vx) / RUN, 0, 1));

    const k = 1 - Math.exp(-dt * 9); S.lx = lerp(S.lx, S.x + S.face * 8, k); S.ly = lerp(S.ly, S.feet - HEIGHT_PX * 0.55, k);
    U.lantern.value.set(X(S.lx), Y(S.ly));
    const deadK = S.dead > 0 ? clamp(Math.abs(S.dead - 0.55) / 0.55, 0, 1) : 1;
    U.power.value = deadK * (S.hidden ? 0.35 : 1);
    fadeEl.style.opacity = Math.max(transFade, (1 - deadK) * 0.85 * (1 - dv), S.endBlack || 0).toFixed(3);   // mode terang: mati = layar meredup sesaat

    let g = M.floor; for (const q of M.plats) if (q.type !== 'img' && S.x > q.l && S.x < q.r && q.t >= S.feet - 3 && q.t < g) g = q.t;
    const sk = clamp(1 - Math.max(0, g - S.feet) / 240, 0.15, 1);
    shadowQ.position.set(X(S.x), Y(g) - 1, -20); shadowQ.scale.set(33 * sk, 9 * sk, 1); shadow.strength.value = S.hidden ? 0 : 0.6 * sk;
    {                                                               // tanah: garis tipis di mode terang, massa hitam pekat di mode atmosfer
      floorQ.visible = !atmOn;                                                // mode atmosfer: tanah digambar oleh mesh medan (ada jurang & tebing)
      const fh = atmOn ? 700 : 8; floorQ.position.set(X(M.docW / 2), Y(M.floor) - fh / 2, -30); floorQ.scale.set(M.docW, fh, 1);
      floorMat.color.setHex(atmOn ? 0x000000 : 0x050607);
      gBack.visible = atmOn; gFront.visible = false; if (!atmOn) gRim.visible = false;
      for (const d of [dBack, dFront, dVine]) { d.m.visible = atmOn && gsBack.count > 0; if (d.rm) d.rm.visible = d.m.visible; }
      if (atmOn) {
        const zones = puz.flatZones(), terr = puz.terrain(), gk = M.docW + '|' + zones.map(z => z.x0 | 0).join(',') + '|' + terr.pits.length;
        if (gk !== groundKey) { groundKey = gk; buildGround(M.docW, zones, terr); }
        gBack.position.set(X(0), Y(M.floor), -30);
        {                                                              // RUMPUT DINAMIS: simulasi pegas + tulis ulang vertex buffer tiap frame (hanya yang dekat kamera)
          const Fl = M.floor, wv = cv.clientWidth / (dkv ? V.az : 1), cx0 = sx - 70, cx1 = sx + wv + 70, lift = groundLift(S.x, S.grounded);
          const bodies = [{ x: S.x, y0: Fl - S.feet + lift - 4, y1: Fl - S.feet + lift + 44, hw: 11, vx: S.vx, face: S.face }];
          for (const c of phys.crates.slice(2)) if (c.on !== false) { const t = c.b.translation(), h = c.size / 2, cy = -t.y * PPU, v = c.b.linvel(); bodies.push({ x: t.x * PPU, y0: Fl - (cy + h) - 2, y1: Fl - (cy - h), hw: h + 3, vx: v.x * PPU, face: 1, flat: true }); }
          for (const d of [dBack, dFront, dVine]) {
            d.set.step(dt, cx0, cx1, bodies, S.gust || 0, nowT);
            const nv = d.set.fill(d.arr, cx0, cx1); d.g.setDrawRange(0, nv); d.g.attributes.position.needsUpdate = true;
            d.m.position.set(X(0), Y(Fl), d.z); if (d.rm) d.rm.position.set(X(0) + 1.1, Y(Fl) + 1.25, d.z - 0.2);
          }
        } gRim.visible = true; gRim.position.set(X(0) + 1.2, Y(M.floor) + 1.3, -30.2);
      }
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
    if (S.mode === 'dark') stepRopes(dt);
    drawProps(S.mode === 'dark' ? puz.props() : [], X, Y, S.mode === 'dark' && atmOn ? phys.crates.slice(2) : []);            // rintangan & teka-teki mode atmosfer
    crateMeshes.forEach(cm => { const mt = atmOn ? blackMat : crateMat; if (cm.material !== mt) cm.material = mt; });
    phys.crates.forEach((c, i) => { crateMeshes[i].visible = c.on !== false; const p = c.b.translation(); crateMeshes[i].position.set(X(p.x * PPU), Y(-p.y * PPU), 0); crateMeshes[i].scale.set(c.size, c.size, c.size * 0.7); });

    M.cards.forEach((q, i) => {
      S.glow[i] = lerp(S.glow[i], S.near === i ? 0.9 : 0, 1 - Math.exp(-dt * 8));
      U.stations[i].value.set(X((q.l + q.r) / 2), Y((q.t + q.b) / 2), Math.max(q.r - q.l, q.b - q.t) * 0.8, S.glow[i]);
    });
    if (endPh(S.vic)) {                                              // vinyet sinematik: hitam merayap dari seluruh tepi ke mata karakter (shader blackout, halus & resolusi penuh)
      const E = S.vic, T = E.t, diag = Math.hypot(cv.clientWidth, cv.clientHeight) / V.az, eg = ch.eyesAtmWorld(eA, eB);
      const R0 = diag * 2.2, R = R0 * Math.pow(9 / R0, E.u || 0);
      for (const st of U.stations) st.value.w = 0;
      U.dark.value = smooth(END.v0 - 1, END.v0 + 6, T); U.power.value = 1;
      U.lantern.value.set((eA.x + eB.x) / 2, (eA.y + eB.y) / 2);
      U.radius.value = Math.max(0.0005, R * (1 - (E.cl || 0)) ** 2);
      const fb = (1 - smooth(END.v1 - 8, END.v1 + 2, T)).toFixed(3);   // latar & kabut memudar duluan, jadi yang tersisa hanya mata putih di atas hitam
      for (const id of ['limbo-bg', 'limbo-fx']) { const el = document.getElementById(id); if (el) el.style.opacity = fb; }
    }
    const beacons = [...M.cards.map(q => ({ cx: (q.l + q.r) / 2, t: q.t })), ...(M.prof ? [{ cx: M.prof.cx, t: M.prof.t }] : [])];
    let beacons2 = beacons;
    if (S.mode === 'dark' && !S.revealed) { const bc = puz.beacon(S.stage); beacons2 = bc ? [{ cx: bc.x, t: bc.y }] : []; }   // tersegel: hanya tuas yang berpendar
    flies.forEach((f, i) => {                                         // kunang-kunang penunjuk (hanya terasa di mode gelap)
      const b = beacons2[i]; if (!b || av < 0.02) { f.q.visible = false; return; } f.q.visible = true;
      const near = S.near === i; f.q.position.set(X(b.cx), Y(b.t) + 30 + Math.sin(t * 1.6 + i * 1.7) * 7, 310);
      f.q.scale.setScalar(near ? 54 : i === 4 ? 44 : 34); f.strength.value = (0.5 + 0.35 * Math.sin(t * 2.3 + i * 2.1) + (near ? 0.2 : 0)) * av * 0.8;
    });

    /* mode atmosfer: kartu terdekat menyala, karakter hitam pekat bermata menyala, lalu latar & efek digambar */
    cards.forEach((c, i) => c.classList.toggle('limbo-near', atmOn && S.revealed && S.near === i));
    ch.setPure(atmOn);
    // mata: hanya bola mata putih solid milik karakter (tanpa halo), jadi cahaya tidak melebihi bulatan matanya
    const gust = gustAt(t), dkOn = S.mode === 'dark';
    audio.atmosphere(av, gust); audio.ambient(dt, av);                 // angin berlapis mengikuti hembusan + derit/tetes/gagak jauh
    audio.saw(dkOn ? clamp(1 - puz.sawDist(S.x) / 280, 0, 1) * 0.9 * av : 0); audio.beat(dkOn ? S.caution * 0.85 * av : 0);
    S.boost = Math.max(0, S.boost - dt * 0.3);
    if (root.classList.contains('limbo-dark')) atm.draw(t, dt, sy, S.x, M.docW, gust * av, S.boost, camObj); S.gust = gust * av;
    S.msgT = Math.max(0, S.msgT - dt);
    if (S.moved) S.moveT += dt;
    S.darkT = S.mode === 'dark' && S.phase === 'play' ? (S.darkT || 0) + dt : 0;
    const doorHint = d => d.to === 'dark' ? (coarse ? 'MASUK · MODE ATMOSFER' : 'ENTER · MASUK MODE ATMOSFER') : (coarse ? 'MASUK · KEMBALI KE MODE TERANG' : 'ENTER · KEMBALI KE MODE TERANG');
    if (dkOn && S.phase === 'play') { S.stuckT += dt; if (Math.abs(S.x - S.stX) > 60 || S.stage !== S.stS) { S.stuckT = 0; S.stX = S.x; S.stS = S.stage; } } else S.stuckT = 0;
    const hudDark = () => {
      if (S.lad) return coarse ? 'ANALOG ATAS / BAWAH · PANJAT   ·   LOMPAT · LEPAS' : 'W / S · PANJAT   ·   SPASI · LEPAS';
      if (puz.canPull(S.x, S.feet, S.grounded)) return coarse ? 'MASUK · TARIK TUAS' : 'ENTER · TARIK TUAS';
      if (S.msgT > 0) return S.msg;
      if (S.near >= 0 && S.revealed) return `ENTER · BUKA ${names[S.near]}`;
      if (S.gcrate) return coarse ? 'LEPAS TOMBOL PEGANG UNTUK MELEPAS' : 'LEPAS F / CTRL UNTUK MELEPAS PETI';
      if (nearCrate()) return coarse ? 'TAHAN PEGANG · TARIK / DORONG PETI' : 'TAHAN F / CTRL · TARIK / DORONG PETI';
      if (S.nearDoor) return doorHint(S.nearDoor);
      if ((M.ladders || []).some(l => l.ok && Math.abs(S.x - l.x) < 18 && S.feet > l.top && S.feet <= l.bottom + 3)) return coarse ? 'ANALOG ATAS · PANJAT TANGGA' : 'W · PANJAT TANGGA';
      if (S.stuckT > 18 && !S.revealed) return coarse ? 'TOMBOL ULANGI TEKA-TEKI (KANAN ATAS)' : 'T · ULANGI TEKA-TEKI INI';
      if (S.darkT > 1 && S.darkT < 7 && !S.revealed) return coarse ? 'GESER ANALOG · LOMPAT · MASUK PINTU' : 'A D · LARI   SPASI · LOMPAT   W / S · TANGGA';
      if (S.revealed && letters.free > 15) return 'TEKAN R / RAPIKAN TEKS UNTUK MERAPIKAN';
      return '';
    };
    input.setHud(S.phase !== 'play' || S.trans || S.dead > 0 || S.vic || S.open ? '' : dkOn ? hudDark()
      : S.climb && S.climb.phase === 'hang' ? (coarse ? 'ANALOG ATAS / LOMPAT · NAIK   ·   ANALOG BAWAH · LEPAS' : 'W / SPASI · TARIK NAIK   ·   S · LEPAS')
      : S.msgT > 0 ? S.msg
      : S.near >= 0 ? `ENTER · BUKA ${names[S.near]}`
      : S.nearDoor ? doorHint(S.nearDoor)
      : !S.moved ? (coarse ? 'GESER ANALOG · LOMPAT · MASUK PINTU' : 'A D LARI · SPASI LOMPAT · S TURUN · ENTER BUKA / MASUK')
      : !S.visitedDark && S.mode === 'light' && S.moveT > 3 && S.moveT < 10 ? 'PINTU DI POJOK KANAN BAWAH → MODE ATMOSFER'
      : S.mode === 'dark' && S.darkT > 2 && S.darkT < 8 ? 'PINTU DI KANAN BAWAH → KEMBALI KE MODE TERANG'
      : S.mode === 'dark' && letters.free > 15 ? 'TEKAN R / RAPIKAN TEKS UNTUK MERAPIKAN' : '');
    input.setReady((S.near >= 0 && (!dkOn || S.revealed)) || !!S.nearDoor || (dkOn && puz.canPull(S.x, S.feet, S.grounded)));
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
      if (S.relayout) {
        S.relayout = false;
        if (!endPh(S.vic)) {                                                    // memutar HP / mengubah ukuran jendela: kembali ke CHECKPOINT terakhir (bukan awal), kemajuan teka-teki tetap
          S.settle = 1; const ck = S.mode === 'dark' && puz.layout && puz.layout.cps[S.stage], sp = ck ? { x: ck.x, feet: ck.y, face: 1 } : M.spawn[S.mode];
          place(sp); S.cp = { x: sp.x, feet: sp.feet };
          if (S.mode === 'dark') { if (!S.revealed) puz.resetStage(S.stage); resetCrates(); }
        }
      }
      S.settle = Math.max(0, S.settle - dt); S.immune = Math.max(0, S.immune - dt);
      phys.setPlatforms({ docW: M.docW, floorY: M.floor, plats: M.plats, pits: M.pits || [] }); phys.setSolids(M.solids || []);
      if (S.mode === 'dark') for (const i of puz.takeCrateResets()) { const h = puz.crateHome(i); if (h) phys.placeCrate(i + 2, h.x, h.y); }
      const mp = M.plats.find(p => p.moving);                         // papan bergerak membawa pemain
      if (mp && S.support === mp.id && S.grounded && S.dead <= 0 && mp.dx) { const q = phys.pos(); phys.teleport(q.x + mp.dx / PPU, q.y); }
      for (let n = 0; acc >= STEP && n < 4; n++, acc -= STEP) simulate(STEP);
      const transFade = updateTrans(dt); updateVic(dt);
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

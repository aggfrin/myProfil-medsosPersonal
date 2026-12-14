// Karakter anak laki-laki ala LIMBO — MURNI 2D (siluet datar, pandangan samping).
// Tubuh dirangkai dari bagian terpisah (kepala, badan, lengan atas/bawah, paha, betis, kaki) pada rangka tulang 2D:
// tiap sendi hanya berputar pada sumbu Z, digerakkan pegas (overshoot + follow-through) supaya gerakannya ringkih dan luwes.
// Semua bentuk = poligon hitam pekat (tanpa model 3D / GLB); mata putih kecil yang menyala adalah satu-satunya warna.
// Antarmuka ke main.js tidak berubah: createCharacter({heightPx,onStep}) -> { holder, update, eyeWorld, kind, scale }.
import * as THREE from 'three';
import { eyeMaterial } from './shaders.js';

const TAU = Math.PI * 2;
const RUN0 = 130, RUN1 = 245;                                 // kecepatan (px/dtk) di mana gaya jalan mulai berubah menjadi lari penuh
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const kfv = (tab, k) => { const n = tab.length - 1, x = clamp(k, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i; return lerp(tab[i], tab[i + 1], f * f * (3 - 2 * f)); };   // interpolasi keyframe halus
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* Ukuran (satuan model; kaki menapak di y = 0, depan = +x). Pinggul saat berdiri tegak = REST_Y. */
const TH = 0.5, SH = 0.5, HIP_OFF = 0.03, ANKLE_H = 0.07;
const REST_Y = HIP_OFF + TH + SH + ANKLE_H;                 // 1.10
const HEEL = [-0.07, -0.05], TOE = [-0.07, 0.17];             // [y, x] titik tumit & ujung kaki relatif pergelangan
const DEPTH = 2;                                              // karakter digeser ke depan papan/peti (z) supaya tidak tertutup

/* ---------- Bentuk 2D (poligon) ---------- */
const shape = pts => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const ellPts = (rx, ry, n = 24) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * rx, Math.sin(i / n * TAU) * ry]);
const limbPts = (r0, r1, len, up) => {                        // ruas ramping: lebar r0 di sendi, r1 di ujung, ujung membulat
  const p = [], n = 10;
  for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; p.push([r0 * Math.cos(a), r0 * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI * i / n; p.push([r1 * Math.cos(a), -len + r1 * Math.sin(a)]); }
  return up ? p.map(([x, y]) => [x, -y]) : p;
};

const rr = (x0, y0, x1, y1, r, n = 5) => {                                // persegi panjang bersudut membulat (kain: kaos, ban pinggang)
  const p = [], arc = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  arc(x1 - r, y1 - r, 0); arc(x0 + r, y1 - r, Math.PI / 2); arc(x0 + r, y0 + r, Math.PI); arc(x1 - r, y0 + r, Math.PI * 1.5);
  return p;
};

/* Helai rambut: sumbu melengkung sepanjang +y (menyimpang ke +x sebesar bend), lebar mengecil ke ujung yang MEMBULAT (bukan runcing). */
const lockPts = (len, rad, bend) => {
  const n = 7, cx = t => bend * len * t * t, w = t => rad * (1 - 0.62 * Math.pow(t, 1.15)), L = [], R = [];
  for (let i = 0; i <= n; i++) { const t = i / n; L.push([cx(t) - w(t), t * len]); R.push([cx(t) + w(t), t * len]); }
  const tip = [], wt = w(1), m = 6;                                    // tutup ujung: setengah lingkaran
  for (let i = 1; i < m; i++) { const a = Math.PI * i / m; tip.push([cx(1) + wt * Math.cos(a), len + wt * 0.8 * Math.sin(a)]); }
  return [...L, ...tip.reverse(), ...R.reverse()];
};

/* ---------- Model ---------- */
function buildBoy() {
  const rnd = mulberry(7);
  const blk = new THREE.MeshBasicNodeMaterial({ color: 0x020203, side: THREE.DoubleSide });   // satu bahan hitam pekat untuk seluruh tubuh
  const eyeM = eyeMaterial(); eyeM.side = THREE.DoubleSide;
  const J = {}, eyesFront = [], eyesSide = [], dang = [];
  const model = new THREE.Group();

  const joint = (par, name, x, y) => { const o = new THREE.Object3D(); o.position.set(x, y, 0); par.add(o); J[name] = o; return o; };
  const put = (par, pts, x = 0, y = 0, mat = blk) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(shape(pts)), mat); m.position.set(x, y, 0); par.add(m); return m; };
  const ell = (par, mat, x, y, rx, ry) => put(par, ellPts(rx, ry), x, y, mat);
  const limb = (par, r0, r1, len, up = false) => put(par, limbPts(r0, r1, len, up));

  /* Benda pegas (rambut, ujung kaos): pivot di (x,y) menghadap arah dir; ujungnya berayun mengikuti pegas di update(). */
  const dangle = (frame, which, x, y, dir, pts, o) => {
    const pivot = new THREE.Object3D(); pivot.position.set(x, y, 0); pivot.rotation.z = Math.atan2(-dir[0], dir[1]);
    const sway = new THREE.Object3D(); pivot.add(sway); put(sway, pts); frame.add(pivot);
    dang.push({ which, sway, base: pivot.rotation.z, p: 0, v: 0, ...o });
  };

  /* badan: kurus, punggung sedikit membungkuk. Pakaian = kaos hitam lengan pendek + celana kolor sampai dengkul. */
  const root = joint(model, 'root', 0, REST_Y);
  put(root, rr(-0.14, -0.08, 0.13, 0.1, 0.04));                                // ban pinggang celana kolor
  const spine = joint(root, 'spine', 0, 0.04);
  put(spine, rr(-0.15, -0.1, 0.13, 0.4, 0.06));                                // kaos: badan bawah (menutupi pinggul)
  const chest = joint(spine, 'chest', 0, 0.36);
  put(chest, rr(-0.165, -0.08, 0.135, 0.44, 0.08));                            // kaos: dada & bahu (agak ke belakang = punggung bungkuk)
  dangle(spine, 'spine', 0, -0.1, [0, -1], rr(-0.145, 0, 0.13, 0.11, 0.03),
    { k: 60, z: 0.4, gain: 1.5, acc: 0.5, droop: 0.2, lim: 0.6 });                         // ujung bawah kaos (goyangan sama seperti sebelumnya)
  const neck = joint(chest, 'neck', 0.0, 0.42); limb(neck, 0.05, 0.048, 0.1, true);
  ell(neck, blk, 0.005, 0.0, 0.085, 0.04);                                     // kerah kaos
  const head = joint(neck, 'head', 0.01, 0.09);

  /* kepala kecil & bulat + rahang */
  ell(head, blk, 0, 0.25, 0.19, 0.235);
  ell(head, blk, 0.05, 0.13, 0.12, 0.11);
  for (const sd of [1, -1]) eyesFront.push(ell(head, eyeM, sd * 0.075, 0.26, 0.028, 0.045));   // mata depan (saat pembuka / masuk pintu)
  eyesSide.push(ell(head, eyeM, 0.125, 0.27, 0.02, 0.052));                                    // mata samping: satu-satunya yang tampak pada profil
  const EYE_R = 0.042, EYE_X = [0.065, 0.128], EYE_Y = 0.27;                                              // tepi depan kepala di y=0.27 ≈ 0.189 -> mata (maks 0.128+0.042+gerak) selalu di DALAM kepala
  const eyesAtm = EYE_X.map(x => ell(head, eyeM, x, EYE_Y, EYE_R, EYE_R * 1.1));                          // mode atmosfer: dua bola mata putih kecil & bulat, tanpa halo
  for (const e of [...eyesFront, ...eyesSide, ...eyesAtm]) e.position.z = 0.06;
  for (const e of eyesAtm) e.visible = false;

  /* rambut: massa halus yang mengikuti tengkorak + helai pendek yang REBAH menyusuri kepala (tersapu ke belakang, ujung membulat sedikit menyembul)
     dan satu poni jatuh ke dahi. Tiap helai = pegas: ikut gravitasi & tersapu saat bergerak. */
  const C = [-0.03, 0.31], RX = 0.225, RY = 0.2;
  ell(head, blk, C[0], C[1], RX, RY);                                     // tempurung rambut
  ell(head, blk, -0.1, 0.23, 0.13, 0.18);                                 // massa di belakang kepala
  const lock = (deg, len, rad, along, out, bend) => {                    // along: ke arah tersapu (belakang), out: menyembul keluar
    const th = deg * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
    const dir = [-sn * along + c * out, c * along + sn * out];            // singgung kepala (berlawanan jarum jam = ke belakang) + normal
    dangle(head, 'head', C[0] + RX * c * 0.8, C[1] + RY * sn * 0.8, dir, lockPts(len, rad, bend),
      { k: lerp(110, 45, clamp((len - 0.1) / 0.08, 0, 1)), z: 0.3, gain: 1.4, acc: 0.5, droop: 0.6 * len, lim: 0.7 });
  };
  lock(62, 0.17, 0.055, -0.9, 0.35, 0.25);                                // poni: rebah ke depan-bawah menutup dahi
  lock(88, 0.11, 0.05, 0.9, 0.3, -0.15);                                  // puncak: menyembul tipis ke atas-belakang
  lock(112, 0.16, 0.055, 0.85, 0.4, -0.2);
  lock(138, 0.17, 0.055, 0.9, 0.35, -0.15);
  lock(164, 0.17, 0.055, 0.9, 0.3, -0.12);
  lock(192, 0.16, 0.05, 0.9, 0.3, -0.1);                                  // tengkuk
  lock(220, 0.13, 0.045, 0.85, 0.25, -0.08);

  /* lengan & kaki: tipis dan panjang (dua sisi; di 2D saling menimpa dengan warna sama = satu siluet) */
  for (const n of ['L', 'R']) {
    const arm = joint(chest, 'arm' + n, 0, 0.27); ell(arm, blk, 0, 0, 0.06, 0.06); limb(arm, 0.045, 0.036, 0.38);
    put(arm, [[-0.075, 0.06], [0.075, 0.06], [0.092, -0.14], [0.088, -0.19], [-0.088, -0.19], [-0.092, -0.14]]);   // lengan kaos pendek (sampai tengah lengan atas)
    const fore = joint(arm, 'fore' + n, 0, -0.38); limb(fore, 0.036, 0.028, 0.36);
    const hand = joint(fore, 'hand' + n, 0, -0.36);
    ell(hand, blk, 0.004, -0.06, 0.028, 0.07); ell(hand, blk, 0.03, -0.04, 0.026, 0.014);                // telapak + ibu jari
    const thigh = joint(root, 'thigh' + n, 0, -HIP_OFF); limb(thigh, 0.075, 0.056, TH);
    put(thigh, [[-0.105, 0.06], [0.105, 0.06], [0.118, -0.42], [0.114, -0.47], [-0.114, -0.47], [-0.118, -0.42]]);   // celana kolor: longgar, ujung lurus tepat di atas dengkul
    const shin = joint(thigh, 'shin' + n, 0, -TH); limb(shin, 0.056, 0.04, SH);
    const foot = joint(shin, 'foot' + n, 0, -SH); ell(foot, blk, 0.05, -0.035, 0.12, 0.04);
  }
  return { model, J, eyes: [...eyesFront, ...eyesSide, ...eyesAtm], eyesFront, eyesSide, eyesAtm, head, dang, height: 2.8, blk };
}

/* ---------- Siklus jalan/lari berbasis pola gerak manusia (bidang sagital).
   g = fase siklus 0..1 (0 = tumit menapak). Konvensi: th + = paha ke belakang, sh + = lutut menekuk, pt + = ujung kaki turun.
   k = skala langkah (kecil saat mulai/berhenti), run = 0 (jalan) .. 1 (lari). ---------- */
const wrap1 = x => x - Math.floor(x + 0.5);
const bump = (g, c, w) => { const d = wrap1(g - c) / w; return Math.exp(-d * d); };
function gait(g, run, k) {
  const flex = lerp(0.74, 1.0, run), ext = lerp(-0.4, -0.62, run);
  const hip = ((flex + ext) / 2 + (flex - ext) / 2 * Math.cos(TAU * (g - 0.03))) * k;      // fleksi pinggul: maks sekitar tumit menapak
  const kn = (lerp(0.08, 0.16, run)                                                           // lutut hampir lurus saat tumit menapak
    + lerp(0.25, 0.6, run) * bump(g, 0.13, lerp(0.09, 0.1, run))                            // menekuk sedikit meredam beban
    + lerp(1.0, 1.85, run) * bump(g, lerp(0.72, 0.7, run), lerp(0.12, 0.15, run))) * lerp(0.55, 1, k);   // tekukan besar saat kaki diayun
  let pt;                                                                                     // kemiringan telapak: tumit -> rata -> tumit naik -> ayun
  if (g < 0.08) pt = lerp(lerp(-0.3, -0.05, run), 0, sstep(0, 0.08, g));
  else if (g < 0.42) pt = 0;
  else if (g < 0.62) pt = 0.85 * sstep(0.42, 0.62, g);
  else if (g < 0.75) pt = lerp(0.85, -0.2, sstep(0.62, 0.75, g));
  else pt = lerp(-0.2, lerp(-0.3, -0.05, run), sstep(0.75, 1, g));
  return { th: -hip, sh: kn, pt };
}

/* Kekakuan pegas tiap kelompok sendi: [awalan kunci, k, rasio redaman]. Rasio kecil = lebih "lentur" (overshoot). */
const CFG = [['root', 300, 0.9], ['sp', 130, 0.65], ['ch', 110, 0.55], ['nk', 100, 0.6], ['hd', 90, 0.45], ['ar', 95, 0.45],
  ['fo', 75, 0.4], ['hn', 60, 0.35], ['th', 1200, 0.85], ['sh', 1200, 0.85], ['ft', 1000, 0.8]];
const cfgCache = {}; const cfgOf = key => cfgCache[key] || (cfgCache[key] = CFG.find(c => key.startsWith(c[0])));

/* ---------- Pabrik karakter ---------- */
export async function createCharacter({ heightPx, onStep }) {
  const { model, J, eyes, eyesFront, eyesSide, eyesAtm, head, dang, height, blk } = buildBoy();
  let pure = false, wary = 0;                       // pure: mode atmosfer aktif; wary: 0..1 halus -> gerak lebih berat & waspada
  /* holder.children[0] = proksi arah hadap (main.js membaca rotation.y-nya untuk kekuatan cahaya mata; tidak memutar apa pun),
     holder.children[1] = kelompok visual 2D: dibalik dengan scale.x supaya karakter menghadap kiri/kanan. */
  const holder = new THREE.Group(), yawG = new THREE.Object3D(), vis = new THREE.Group();
  holder.add(yawG); holder.add(vis); vis.add(model); vis.position.z = DEPTH;
  const S = heightPx / height; holder.scale.setScalar(S);
  holder.traverse(o => { if (o.isMesh) o.renderOrder = 5; });
  for (const e of eyes) e.renderOrder = 6;
  const eyeBase = eyes.map(e => e.scale.y), eyeSideX = eyesSide[0].position.x;

  const cur = {}, vel = {};
  const st = { tAir: 0, sqv: 0, pSpeed: 0, acc: 0, prevStep: 0, lift: 0, t: 0, ph: 0, yaw: Math.PI / 2, side: true, front: true, sq: 0, wasAir: false, prevC: 0, airW: 0, deadK: 0, idleT: 0, nextLook: 3,
    look: { t: 0, dur: 1, hx: 0, vx: 0 }, blinkT: 3, blink: 0, hp: new THREE.Vector3(), hv: new THREE.Vector3(), pv: new THREE.Vector3(), ha: new THREE.Vector3(), hasHp: false };
  const v3 = new THREE.Vector3(), vl = new THREE.Vector3();

  /* ===== RAGDOLL (verlet 2D di ruang model): saat mati tubuh jatuh & terbentur mengikuti fisika, bukan pose animasi ===== */
  const rag = { on: false, wasDead: false, p: {}, len: [], g: 0, gy: 0, t: 0 };
  const RJ = { hip: 'root', sho: 'armL', head: 'head', elbL: 'foreL', handL: 'handL', elbR: 'foreR', handR: 'handR', knL: 'shinL', ankL: 'footL', knR: 'shinR', ankR: 'footR' };
  const RC = [['hip', 'sho', 0.67], ['sho', 'head', 0.36], ['sho', 'elbL', 0.38], ['elbL', 'handL', 0.36], ['sho', 'elbR', 0.38], ['elbR', 'handR', 0.36], ['hip', 'knL', 0.5], ['knL', 'ankL', 0.5], ['hip', 'knR', 0.5], ['knR', 'ankR', 0.5], ['hip', 'head', 0.99]];
  function ragStart(s, S_) {
    holder.updateMatrixWorld(true); rag.p = {}; rag.t = 0; rag.on = true;
    const dir = s.kick || -s.face || 1, kd = s.deathKind || '', kx = kd === 'saw' ? 430 : kd === 'trap' ? 40 : kd === 'rock' || kd === 'gate' ? 0 : 70, ky = kd === 'saw' ? 330 : kd === 'trap' ? 120 : kd === 'rock' || kd === 'gate' ? -60 : kd === 'pit' ? 0 : 160;
    rag.kind = kd;
    const vx = (s.vx || 0) * s.face / S_ + dir * s.face * kx / S_, vy = (s.vy || 0) / S_ + ky / S_, dt0 = 1 / 120;
    for (const k in RJ) {
      J[RJ[k]].getWorldPosition(v3); model.worldToLocal(v3);
      const j = (Math.random() - 0.5) * 120 / S_, head = k === 'head' || k.startsWith('hand') ? 1.6 : 1;
      rag.p[k] = { x: v3.x, y: v3.y, px: v3.x - (vx + j * head) * dt0, py: v3.y - (vy + Math.abs(j) * 0.6) * dt0 };
    }
    rag.g = 2230 / S_; rag.gy = -(s.groundPx || 0) / S_;
  }
  function ragStep(dt) {
    rag.t += dt; const n = 4, h = dt / n, P = rag.p;
    for (let it = 0; it < n; it++) {
      for (const k in P) {
        const p = P[k]; const vx = (p.x - p.px) * 0.996, vy = (p.y - p.py) * 0.996; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy - rag.g * h * h;
        if (p.y < rag.gy + 0.04) { p.y = rag.gy + 0.04; p.py = p.y + (vy < 0 ? -vy * 0.18 : 0); p.px = p.x - (p.x - p.px) * 0.55; }    // tanah: pantulan kecil + gesekan
      }
      for (let r = 0; r < 7; r++) {
        for (const [a, b, L] of RC) {
          const A = P[a], B = P[b], dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1e-6, f = (d - L) / d * (a === 'hip' && b === 'head' ? 0.18 : 0.5);
          A.x += dx * f; A.y += dy * f; B.x -= dx * f; B.y -= dy * f;
        }
        for (const k in P) if (P[k].y < rag.gy + 0.04) P[k].y = rag.gy + 0.04;
      }
      for (const sd of ['L', 'R']) {                                                      // batas sendi: lutut menekuk ke belakang, siku ke depan
        const hip = P.hip, kn = P['kn' + sd], an = P['ank' + sd], cr = (kn.x - hip.x) * (an.y - kn.y) - (kn.y - hip.y) * (an.x - kn.x);
        if (cr > 0.02) { const dx = kn.x - hip.x, dy = kn.y - hip.y, d = Math.hypot(dx, dy) || 1; an.x = kn.x + dx / d * 0.5; an.y = kn.y + dy / d * 0.5; }
        const sho = P.sho, el = P['elb' + sd], hn = P['hand' + sd], ce = (el.x - sho.x) * (hn.y - el.y) - (el.y - sho.y) * (hn.x - el.x);
        if (ce < -0.02) { const dx = el.x - sho.x, dy = el.y - sho.y, d = Math.hypot(dx, dy) || 1; hn.x = el.x + dx / d * 0.36; hn.y = el.y + dy / d * 0.36; }
      }
    }
  }
  function ragApply() {
    const P = rag.p, ang = (a, b, up) => { const dx = b.x - a.x, dy = b.y - a.y; return up ? Math.atan2(-dx, dy) : Math.atan2(dx, -dy); };
    const tR = ang(P.hip, P.sho, true);
    J.root.position.set(P.hip.x, P.hip.y, 0); J.root.rotation.z = tR; J.spine.rotation.z = J.chest.rotation.z = J.neck.rotation.z = 0;
    J.head.rotation.z = ang(P.sho, P.head, true) - tR;
    for (const n of ['L', 'R']) {
      const thA = ang(P.hip, P['kn' + n], false), shA = ang(P['kn' + n], P['ank' + n], false), arA = ang(P.sho, P['elb' + n], false), foA = ang(P['elb' + n], P['hand' + n], false);
      J['thigh' + n].rotation.z = thA - tR; J['shin' + n].rotation.z = shA - thA;
      J['foot' + n].rotation.z = (P['ank' + n].y < rag.gy + 0.12 ? 0 : shA * 0.4) - shA;
      J['arm' + n].rotation.z = arA - tR; J['fore' + n].rotation.z = foA - arA; J['hand' + n].rotation.z = 0;
    }
  }

  function drive(key, target, dt) {               // pegas teredam: nilai mengejar target dengan overshoot
    const c0 = cfgOf(key), k = c0[1], z = c0[2];
    if (cur[key] === undefined) { cur[key] = target; vel[key] = 0; return; }
    const c = 2 * z * Math.sqrt(k); let v = vel[key], p = cur[key];
    v += (k * (target - p) - c * v) * dt; p += v * dt; cur[key] = p; vel[key] = v;
  }

  function update(dt, s) {                        // s: {state, vx, vy, face, grounded, landV, yaw?, push, brake, dead}
    dt = Math.min(dt, 0.05); st.t += dt; const t = st.t;
    const speed = Math.abs(s.vx), run = clamp((speed - RUN0) / (RUN1 - RUN0), 0, 1);
    const op = s.rise != null && !s.dead, eo = s.eyesOpen == null ? 1 : s.eyesOpen;                 // op: adegan bangun (berbaring -> berdiri), eo: mata terbuka 0..1
    const dead = !!s.dead, climb = s.state === 'climb' && !!s.climb && !dead, air = s.state === 'air' && !dead, walking = s.state === 'walk' && !dead, lad = s.state === 'ladder' && !dead, push = !!s.push && walking;
    const brake = s.brake && !air && !climb && !dead && !walking ? clamp(speed / 260, 0, 1) : 0;

    /* arah hadap: kartu datar "berputar" (scale.x = sin(yaw)); pandangan depan/belakang = siluet menyempit */
    const targetYaw = s.yaw != null ? s.yaw : s.face * Math.PI / 2, yawErr = targetYaw - st.yaw;
    st.yaw += yawErr * Math.min(1, dt * 16); yawG.rotation.y = st.yaw;
    const sn = Math.sin(st.yaw); st.side = Math.abs(sn) > 0.6; st.front = Math.cos(st.yaw) > 0;
    vis.scale.x = (sn >= 0 ? 1 : -1) * Math.max(Math.abs(sn), 0.42);
    for (const e of eyesFront) e.visible = !st.side && st.front; for (const e of eyesSide) e.visible = st.side && !pure; for (const e of eyesAtm) e.visible = st.side && pure && eo > 0.03;
    wary += ((pure ? 1 : 0) - wary) * Math.min(1, dt * 3);
    st.deadK += ((dead ? 1 : 0) - st.deadK) * Math.min(1, dt * (dead ? 6 : 10));
    holder.rotation.z = -clamp(s.vx / 330, -1, 1) * 0.03 - s.face * (rag.on ? 0 : st.deadK) * 0.9 - (lad ? (s.ropeSwing || 0) * s.face * 0.9 : 0);
    const sy = air ? 1 + clamp(Math.abs(s.vy) / 7000, 0, 0.08) : 1; holder.scale.set(S / sy, S * sy, S);

    /* mendarat: lutut menekuk cepat seperti pegas, lalu memantul sedikit saat bangun */
    const flying = air || climb || lad;
    if (flying) { st.tAir += dt; st.sq = 0; st.sqv = 0; } else st.tAir = 0;
    if (st.wasAir && !flying && !dead) { const imp = clamp(Math.abs(s.landV || 0) / 650, 0.12, 1) * lerp(1, 0.55, run); st.sq = imp * (0.75 + 0.2 * wary); st.sqv = imp * 9; }
    st.wasAir = flying;
    st.sqv += (-(380 - 90 * wary) * st.sq - (20 - 2 * wary) * st.sqv) * dt; st.sq = clamp(st.sq + st.sqv * dt, -0.14, 1.1); const sq = st.sq;
    st.airW += ((climb ? 1 - sstep(0.72, 0.95, s.climb.phase === 'pull' ? s.climb.k : 0) : air || lad ? 1 : 0) - st.airW) * Math.min(1, dt * 14);   // saat memanjat pinggul bebas, lalu kembali menapak di akhir tarikan

    /* fase langkah: panjang siklus mengikuti ukuran tubuh supaya kaki tidak meluncur di lantai */
    const cau = clamp(s.caution || 0, 0, 1) * wary;                                       // mode atmosfer: waspada bahaya di dekat kaki
    const stridePx = S * lerp(5.0, 7.0, run) * (push ? 0.75 : 1) * (1 - 0.18 * wary - 0.08 * cau);   // langkah lebih pendek = hati-hati
    if (walking) st.ph += Math.max(speed, push ? 40 : 0) * dt / stridePx;
    const g0 = st.ph - Math.floor(st.ph), kAmp = lerp(0.4, 1, sstep(10, 110, speed)) * (push ? 0.8 : 1) * (1 - 0.2 * wary - 0.1 * cau);
    const stepN = Math.floor(st.ph * 2);                                       // tiap setengah siklus = satu tumit menapak
    if (walking && s.grounded && stepN !== st.prevStep) onStep && onStep(run);
    st.prevStep = stepN;
    const acc = (speed - st.pSpeed) / Math.max(dt, 1e-3); st.pSpeed = speed; st.acc += (acc - st.acc) * Math.min(1, dt * 10);

    /* menoleh & berkedip saat diam */
    const idle = !air && !climb && !walking && !dead && !lad && !op;
    if (idle) {
      st.idleT += dt;
      if (st.look.t <= 0 && st.idleT > st.nextLook) {
        const L = st.look; L.dur = 1.4 + Math.random() * 1.2; L.t = L.dur; L.hx = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.3); L.vx = -0.25 + Math.random() * 0.4;
        st.nextLook = 3 + Math.random() * 4; st.idleT = 0;
      }
    } else { st.idleT = 0; }
    const Lk = st.look, la = Lk.t > 0 ? Math.pow(Math.sin(Math.PI * (1 - Lk.t / Lk.dur)), 0.7) : 0; Lk.t = Math.max(0, Lk.t - dt);
    const bd = pure ? 0.24 : 0.14;                                                // atmosfer: kedipan lebih lambat & dalam
    st.blinkT -= dt; if (st.blinkT <= 0) { st.blink = bd; st.blinkT = 2.5 + Math.random() * 3.5; }
    st.blink = Math.max(0, st.blink - dt); const bl = st.blink > 0 ? Math.sin(Math.PI * (1 - Math.min(1, st.blink / bd))) : 0; st.bl = bl;
    eyes.forEach((e, i) => { e.scale.y = eyeBase[i] * (1 - (pure ? 0.96 : 0.9) * bl) * (eo < 1 ? Math.max(0.02, eo) : 1); });
    eyesSide[0].position.x = eyeSideX + 0.045 * la * Lk.hx;                    // menoleh di 2D: mata bergeser di wajah
    eyesAtm[0].position.x = 0.065 + 0.014 * la * Lk.hx; eyesAtm[1].position.x = 0.128 + 0.014 * la * Lk.hx;   // bergeser tipis; tetap di dalam kepala

    /* ===== target pose (sudut dalam konvensi "ayun + = ke belakang"; diubah ke rotasi Z saat diterapkan) ===== */
    const T = { rootX: 0, rootRx: 0, spRx: 0, chRx: 0, nkRx: 0, hdRx: 0 };
    const A = { L: {}, R: {} };                  // per sisi: ar, fo, hn, th, sh, pt
    const br = Math.sin(t * 1.9);                // napas
    const u = clamp(s.vy / 840, -1, 1), rise = sstep(-0.3, 0.6, u), fast = sstep(500, 1300, -s.vy), fall = sstep(0, 0.7, -u);
    const aLean = walking ? clamp(st.acc / 1400, -0.2, 0.22) : 0;            // condong ke depan saat mempercepat, ke belakang saat melambat

    if (op) {                                    // BANGUN: berbaring telentang (mata tertutup) -> duduk -> jongkok -> berdiri sedikit terhuyung
      const k = clamp(s.rise, 0, 1), wob = Math.sin(t * 7) * 0.07 * sstep(0.7, 0.88, k) * (1 - sstep(0.92, 1, k)), tbl = (a, b = 0) => kfv(a, k) + b;
      const thAbsL = kfv([-1.57, -1.55, -1.42, -0.95, -0.25, 0], k), thAbsR = kfv([-1.5, -1.5, -1.3, -0.85, -0.2, 0], k), rt = kfv([-1.57, -1.2, -0.5, 0.1, 0.1, 0], k) + wob;
      A.L = { ar: tbl([0.15, 0.9, 1.4, -0.3, -0.3, 0]), fo: tbl([-0.1, -0.2, -0.35, -0.9, -0.4, -0.1]), hn: 0.1, th: thAbsL - rt, sh: tbl([0.0, 0.15, 0.55, 1.15, 0.35, 0]), pt: tbl([-1.2, -1.1, -0.6, 0, 0, 0]) };
      A.R = { ar: tbl([0.25, 1.0, 1.25, -0.5, -0.25, 0]), fo: tbl([-0.15, -0.25, -0.4, -1.0, -0.4, -0.1]), hn: 0.1, th: thAbsR - rt, sh: tbl([0.05, 0.2, 0.7, 1.25, 0.4, 0]), pt: tbl([-1.15, -1.0, -0.5, 0, 0, 0]) };
      Object.assign(T, { rootRx: rt, spRx: tbl([0, 0.12, 0.42, 0.55, 0.2, 0.02]), chRx: tbl([0, 0.1, 0.3, 0.42, 0.15, 0.02]), nkRx: tbl([0.12, 0.3, 0.3, 0.12, 0.04, 0]), hdRx: tbl([0.1, 0.22, 0.2, 0.05, -0.03, 0]) });
    } else if (dead) {                           // ambruk lemas (cadangan bila ragdoll belum aktif)
      A.L = { ar: 0.5, fo: -0.1, hn: 0.2, th: -1.15, sh: 2.0, pt: 0.5 };
      A.R = { ar: 0.2, fo: -0.2, hn: 0.3, th: -0.9, sh: 1.85, pt: 0.5 };
      Object.assign(T, { rootRx: 0.3, spRx: 0.5, chRx: 0.5, nkRx: 0.3, hdRx: 0.5 });
    } else if (climb) {                          // MEMANJAT: menggantung di tepi -> menarik badan naik -> berdiri (berat & hati-hati)
      const C = s.climb, sw = Math.sin(t * 1.9), hs = 0.45 * Math.exp(-2.6 * C.t) * Math.cos(C.t * 7);   // hs: ayunan kaki setelah meraih tepi
      if (C.phase === 'hang') {
        A.L = { ar: -3.02 + 0.03 * sw, fo: -0.04, hn: -0.1, th: 0.12 + 0.07 * sw + hs, sh: 0.3 + 0.08 * sw, pt: 0.9 };
        A.R = { ar: -2.9, fo: -0.08, hn: -0.1, th: -0.05 - 0.06 * sw + hs * 0.6, sh: 0.45 + 0.08 * Math.sin(t * 1.9 + 1), pt: 0.9 };
        Object.assign(T, { rootRx: 0, spRx: -0.06, chRx: -0.08, nkRx: -0.12, hdRx: -0.2 });
      } else {
        const k = C.k;
        A.L = { ar: kfv([-3.02, -2.5, -1.3, 0.3, 0.25, 0.05], k), fo: kfv([-0.04, -0.7, -1.7, -1.6, -0.6, -0.2], k), hn: -0.1,
          th: kfv([0.12, -0.15, -1.1, -1.1, -0.6, 0.02], k), sh: kfv([0.3, 0.9, 1.75, 1.5, 0.95, 0.07], k), pt: kfv([0.9, 0.6, 0.2, 0, 0, 0], k) };
        A.R = { ar: kfv([-2.9, -2.45, -1.15, 0.45, 0.3, 0.02], k), fo: kfv([-0.08, -0.8, -1.75, -1.6, -0.6, -0.2], k), hn: -0.1,
          th: kfv([-0.05, 0.2, 0.15, -0.5, -0.55, -0.02], k), sh: kfv([0.45, 0.6, 1.0, 1.25, 0.95, 0.07], k), pt: kfv([0.9, 0.85, 0.6, 0, 0, 0], k) };
        Object.assign(T, { rootRx: kfv([0, 0.02, 0.1, 0.2, 0.15, 0], k), spRx: kfv([-0.06, 0.04, 0.3, 0.45, 0.25, 0.05], k), chRx: kfv([-0.08, 0.04, 0.25, 0.35, 0.2, 0.04], k),
          nkRx: kfv([-0.12, 0, 0.08, 0.1, 0.12, 0.14], k), hdRx: kfv([-0.2, -0.1, -0.1, -0.05, 0.05, 0.08], k) });
      }
    } else if (lad) {                            // TALI GANTUNG: tangan-ganti-tangan, lutut terangkat bergantian, kaki menjepit tali, badan ikut berayun
      const p = TAU * (s.ladP || 0), uL = Math.sin(p), uR = -uL, pl = Math.max(0, uL), pr = Math.max(0, uR);
      A.L = { ar: -3.0 + 0.8 * pl, fo: -0.05 - 1.25 * pl, hn: -0.1, th: 0.12 - 0.95 * pr, sh: 0.3 + 1.45 * pr, pt: 0.9 - 0.4 * pr };
      A.R = { ar: -3.0 + 0.8 * pr, fo: -0.05 - 1.25 * pr, hn: -0.1, th: 0.12 - 0.95 * pl, sh: 0.3 + 1.45 * pl, pt: 0.9 - 0.4 * pl };
      Object.assign(T, { rootRx: -0.06 + 0.04 * (pl + pr), spRx: -0.1 + 0.05 * (pl - pr), chRx: -0.08, nkRx: -0.2, hdRx: -0.3 });
    } else if (air) {
      const jr = sstep(30, 130, speed);                                          // 0 = lompat diam (dua kaki), 1 = lompat sambil berlari (satu kaki memimpin)
      const tk = s.vy > 0 ? 1 - sstep(0, 0.11, st.tAir) : 0;                     // dorongan lepas landas: kaki tolak lurus, jinjit
      const pick = (r, f) => lerp(f, r, rise);                                   // r = pose naik, f = pose jatuh
      const upL = { th: lerp(-0.55, -1.0, jr), sh: lerp(1.05, 1.35, jr), pt: lerp(0.4, 0.5, jr) };
      const upR = { th: lerp(-0.4, 0.35, jr), sh: lerp(0.95, 1.1, jr), pt: 0.6 };
      const dnL = { th: -0.45 - 0.2 * fast - 0.1 * jr, sh: lerp(0.7, 0.25, fall), pt: 0.45 };   // turun: kaki menjulur mencari tanah
      const dnR = { th: lerp(0.1, -0.2, fall), sh: lerp(0.6, 0.2, fall), pt: 0.45 };
      A.L = { th: pick(upL.th, dnL.th), sh: pick(upL.sh, dnL.sh), pt: pick(upL.pt, dnL.pt) };
      A.R = { th: pick(upR.th, dnR.th), sh: pick(upR.sh, dnR.sh), pt: pick(upR.pt, dnR.pt) };
      A.L.th = lerp(A.L.th, -0.45, tk); A.L.sh = lerp(A.L.sh, 0.7, tk); A.L.pt = lerp(A.L.pt, 0.4, tk);
      A.R.th = lerp(A.R.th, 0.2, tk); A.R.sh = lerp(A.R.sh, 0.04, tk); A.R.pt = lerp(A.R.pt, 1.0, tk);
      A.L.ar = pick(lerp(-2.4, 0.2, jr), lerp(-1.1, -1.9, fast)); A.R.ar = pick(lerp(-2.4, -1.7, jr), lerp(-1.1, -1.9, fast));   // lengan: terayun naik, lalu terbuka untuk menyeimbangkan
      A.L.ar = lerp(A.L.ar, 0.5, tk * 0.6); A.R.ar = lerp(A.R.ar, 0.5, tk * 0.6);
      A.L.fo = A.R.fo = pick(-0.3, -0.35); A.L.hn = A.R.hn = -0.2;
      Object.assign(T, { spRx: pick(-0.06, 0.1) + 0.12 * jr, chRx: pick(-0.05, 0.06) + 0.08 * jr, nkRx: 0.02, hdRx: pick(-0.1, 0.05) - 0.08 * jr, rootRx: pick(0.04, 0) });
    } else if (walking) {
      const lg = { L: gait(g0, run, kAmp), R: gait(g0 + 0.5, run, kAmp) };
      for (const [n, o] of [['L', 'R'], ['R', 'L']]) {                       // lengan berayun berlawanan dengan kaki sisi yang sama
        const swing = lg[o].th * lerp(0.55, 0.95, run) * (1 - 0.3 * wary), fwd = Math.max(0, -swing);
        A[n] = { ...lg[n], ar: swing, fo: -lerp(0.18, 1.2, run) - lerp(0.25, 0.5, run) * fwd - 0.12 * wary, hn: -0.1 - 0.15 * run };
      }
      const lean = lerp(0.07, 0.3, run) + (push ? 0.3 : 0) + aLean + 0.05 * wary, w2 = Math.cos(4 * Math.PI * g0);    // w2: goyang panggul 2x per siklus
      Object.assign(T, { rootRx: lean * 0.2, spRx: lean * 0.4 + 0.015 * w2, chRx: lean * 0.4, nkRx: 0.06 + 0.2 * lean + 0.07 * wary, hdRx: 0.04 - 0.75 * lean + 0.02 * w2 });   // kepala tetap stabil memandang ke depan
      for (const n of ['L', 'R']) { A[n].ar -= 0.35 * cau; A[n].fo -= 0.3 * cau; }   // lengan sedikit terangkat untuk menjaga keseimbangan
      T.hdRx += 0.12 * cau; T.nkRx += 0.06 * cau;                                  // kepala menunduk menatap tanah di depan
      if (push) for (const n of ['L', 'R']) { Object.assign(A[n], { ar: n === 'L' ? -1.4 : -1.5, fo: -0.1, hn: -0.2 }); T.hdRx += 0.08; }
    } else {                                     // diam (napas, bergeser bobot, sesekali menoleh)
      const w = Math.sin(t * 0.7);
      A.L = { th: 0.02 + 0.025 * w, sh: 0.07 - 0.03 * w, pt: 0, ar: 0.04 + 0.02 * br, fo: -0.2, hn: -0.08 };
      A.R = { th: -0.02 - 0.025 * w, sh: 0.07 + 0.03 * w, pt: 0, ar: 0.02 - 0.02 * br, fo: -0.2, hn: -0.08 };
      Object.assign(T, { spRx: 0.05 + 0.012 * br, chRx: 0.04 + 0.01 * br, nkRx: 0.14 + 0.05 * wary, hdRx: 0.08 + 0.015 * Math.sin(t * 0.5) });
    }
    if (!air && !climb && !dead && !lad && !op) {       // jongkok pendaratan + mengerem (telapak rata saat menekuk); mode atmosfer: selalu sedikit merunduk
      const sq = st.sq + 0.1 * wary + 0.16 * cau + 0.62 * (s.pre || 0);
      for (const n of ['L', 'R']) {
        A[n].th -= 0.85 * sq + 0.22 * brake; A[n].sh += 1.45 * sq + 0.2 * brake; A[n].ar -= 0.5 * sq + 0.2 * brake;
        A[n].pt = lerp(A[n].pt, 0, clamp(sq * 3, 0, 1));
      }
      T.spRx += 0.3 * sq - 0.22 * brake; T.chRx += 0.25 * sq - 0.1 * brake; T.hdRx += -0.3 * sq + 0.12 * brake; T.rootRx += 0.15 * sq - 0.08 * brake;
    }
    T.hdRx += la * Lk.vx * 0.7; T.nkRx += la * Lk.vx * 0.3;

    if (s.grab && !air && !climb && !lad && !dead && !op) {                         // MEMEGANG PETI: lengan lurus ke depan, badan condong (dorong) / bersandar ke belakang (tarik), kaki dikuatkan
      const gd = s.grab.f;
      for (const n of ['L', 'R']) { A[n].ar = -1.5 + (n === 'L' ? 0.06 : -0.04); A[n].fo = -0.12; A[n].hn = 0; }
      T.rootRx += gd < 0 ? -0.2 : gd > 0 ? 0.16 : 0.04; T.spRx += gd < 0 ? -0.18 : gd > 0 ? 0.2 : 0.05; T.chRx += gd < 0 ? -0.1 : 0.08; T.hdRx += gd < 0 ? 0.1 : -0.1;
      if (!walking) { A.L.th -= 0.34; A.L.sh += 0.3; A.R.th += 0.42; A.R.sh += 0.35; T.rootRx += 0.05; }
    }
    if (s.slope && !air && !climb && !lad && !dead && !op) {                     // IK sederhana: telapak & badan mengikuti kemiringan tanah (+ = menanjak ke depan)
      const sl = clamp(s.slope, -0.5, 0.5); for (const n of ['L', 'R']) A[n].pt -= sl * 0.9; T.rootRx += sl * 0.28; T.hdRx -= sl * 0.2;
    }
    /* ===== pegas (dua sub-langkah supaya stabil) ===== */
    for (const n of ['L', 'R']) A[n].ft = A[n].pt - T.rootRx - A[n].th - A[n].sh;           // telapak mengikuti kemiringan target
    for (let i = 0; i < 3; i++) {
      const h = dt / 3;
      for (const k in T) drive(k, T[k], h);
      for (const n of ['L', 'R']) {
        const a = A[n];
        drive('ar' + n, a.ar, h); drive('fo' + n, a.fo, h); drive('hn' + n, a.hn, h);
        drive('th' + n, a.th, h); drive('sh' + n, a.sh, h); drive('ft' + n, a.ft, h);
      }
    }

    /* ===== terapkan ke sendi: rotasi Z = -(sudut ayun) ===== */
    const c = cur;
    J.root.rotation.z = -c.rootRx; J.root.position.x = c.rootX;
    J.spine.rotation.z = -c.spRx; J.chest.rotation.z = -c.chRx; J.neck.rotation.z = -c.nkRx; J.head.rotation.z = -c.hdRx;
    let need = 0;
    for (const n of ['L', 'R']) {
      J['arm' + n].rotation.z = -c['ar' + n]; J['fore' + n].rotation.z = -c['fo' + n]; J['hand' + n].rotation.z = -c['hn' + n];
      J['thigh' + n].rotation.z = -c['th' + n]; J['shin' + n].rotation.z = -c['sh' + n]; J['foot' + n].rotation.z = -c['ft' + n];
      /* kaki yang paling rendah harus menapak (y = 0): hitung dari kinematika maju */
      const th = c.rootRx + c['th' + n], sh = th + c['sh' + n], P = sh + c['ft' + n];
      const low = Math.min(HEEL[0] * Math.cos(P) - HEEL[1] * Math.sin(P), TOE[0] * Math.cos(P) - TOE[1] * Math.sin(P));
      need = Math.max(need, HIP_OFF + TH * Math.cos(th) + SH * Math.cos(sh) - low);
    }
    const liftT = walking ? run * 0.1 * Math.pow(Math.max(0, Math.cos(4 * Math.PI * (g0 - 0.72))), 1.5) : 0;   // fase melayang saat berlari
    st.lift += (liftT - st.lift) * Math.min(1, dt * 20);
    J.root.position.y = lerp(need + st.lift, REST_Y + 0.02, st.airW);                      // di udara pinggul tidak dipaksa menapak
    J.chest.scale.y = 1 + 0.012 * br;

    if (dead && s.ragdoll) {                                                          // ragdoll menimpa pose pegas
      if (!rag.on) ragStart(s, S); ragStep(dt); ragApply();
      if (rag.kind === 'rock' || rag.kind === 'gate') { const k = clamp(rag.t / 0.1, 0, 1); holder.scale.set(S * (1 + 0.45 * k), S * (1 - 0.7 * k), S); }   // tertimpa: tubuh gepeng
    } else rag.on = false;
    /* ===== rambut & ujung kaos (pegas fisik 2D) ===== */
    holder.updateMatrixWorld(true);
    head.getWorldPosition(v3);
    if (st.hasHp) { vl.copy(v3).sub(st.hp).multiplyScalar(1 / dt); if (vl.length() > 5000) vl.set(0, 0, 0); st.pv.copy(st.hv); st.hv.lerp(vl, Math.min(1, dt * 18)); vl.copy(st.hv).sub(st.pv).multiplyScalar(1 / dt); st.ha.lerp(vl, Math.min(1, dt * 20)); }
    st.hp.copy(v3); st.hasHp = true;
    const flip = vis.scale.x < 0 ? -1 : 1, vx = st.hv.x * flip, vy = st.hv.y, ax = st.ha.x * flip, ay = st.ha.y;       // kecepatan dalam ruang model (tanpa cermin)
    const Fs = J.root.rotation.z + J.spine.rotation.z, Fh = Fs + J.chest.rotation.z + J.neck.rotation.z + J.head.rotation.z;
    const KV = 0.0022, KA = 0.00022, h2 = dt * 0.5;
    for (const d of dang) {
      const a = (d.which === 'head' ? Fh : Fs) + d.base, ca = Math.cos(a), sa = Math.sin(a);
      const lvx = vx * ca + vy * sa, lax = ax * ca + ay * sa;                      // kecepatan & percepatan di bingkai jumput (sumbu x lokal)
      const tg = clamp(lvx * KV * d.gain * 0.5 + lax * KA * d.acc * d.gain + sa * d.droop, -d.lim, d.lim);   // lawan gerak + tersentak saat berakselerasi + gravitasi
      const cc = 2 * d.z * Math.sqrt(d.k);
      for (let i = 0; i < 2; i++) { d.v += (d.k * (tg - d.p) - cc * d.v) * h2; d.p += d.v * h2; }
      d.sway.rotation.z = d.p;
    }
  }

  function eyeWorld(out) {                        // posisi mata yang tampak (ruang scene, px)
    holder.updateMatrixWorld(true);
    if (st.side) return eyesSide[0].getWorldPosition(out);
    if (st.front) { out.set(0, 0, 0); for (const e of eyesFront) { e.getWorldPosition(v3); out.add(v3); } return out.multiplyScalar(0.5); }
    return head.getWorldPosition(out).add(v3.set(0, heightPx * 0.08, 0));          // membelakangi layar: tidak ada mata
  }
  function eyesAtmWorld(a, b) {                   // posisi dua bola mata (px scene) + tinggi mata (px) + tingkat kedip 0..1
    holder.updateMatrixWorld(true); eyesAtm[0].getWorldPosition(a); eyesAtm[1].getWorldPosition(b);
    return { h: 0.066 * S, blink: st.bl || 0 };
  }
  const setPure = on => { if (on === pure) return; pure = on; blk.color.setHex(on ? 0x000000 : 0x020203); };   // mode atmosfer: siluet hitam solid #000000
  return { holder, update, eyeWorld, eyesAtmWorld, setPure, kind: 'limbo-2d', scale: S };
}

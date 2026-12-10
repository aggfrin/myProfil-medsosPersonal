// Karakter anak laki-laki ala LIMBO — MURNI 2D (siluet datar, pandangan samping).
// Tubuh dirangkai dari bagian terpisah (kepala, badan, lengan atas/bawah, paha, betis, kaki) pada rangka tulang 2D:
// tiap sendi hanya berputar pada sumbu Z, digerakkan pegas (overshoot + follow-through) supaya gerakannya ringkih dan luwes.
// Semua bentuk = poligon hitam pekat (tanpa model 3D / GLB); mata putih kecil yang menyala adalah satu-satunya warna.
// Antarmuka ke main.js tidak berubah: createCharacter({heightPx,onStep}) -> { holder, update, eyeWorld, kind, scale }.
import * as THREE from 'three';
import { eyeMaterial } from './shaders.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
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
  for (const e of [...eyesFront, ...eyesSide]) e.position.z = 0.06;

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
  return { model, J, eyes: [...eyesFront, ...eyesSide], eyesFront, eyesSide, head, dang, height: 2.8 };
}

/* ---------- Siklus langkah satu kaki. phi = fase (rad); th: ayunan paha (+ = ke belakang), sh: tekukan lutut,
   pt: kemiringan telapak absolut (+ = ujung kaki turun) ---------- */
function stride(phi, A, knee, run) {
  const s = Math.sin(phi), c = Math.cos(phi);
  const th = s * A - 0.04;
  const sh = 0.1 + knee * Math.pow(Math.max(0, -Math.cos(phi + 0.35)), 1.15);
  let pt = 0.6 * sstep(0.2, 1, s) - 0.3 * sstep(0.1, 1, -s);                 // tumit menapak -> telapak rata -> tumit terangkat
  pt = lerp(pt, -0.15 - 0.15 * run, sstep(0, 0.6, -c));                      // fase ayun: ujung kaki sedikit terangkat
  return { th, sh, pt };
}

/* Kekakuan pegas tiap kelompok sendi: [awalan kunci, k, rasio redaman]. Rasio kecil = lebih "lentur" (overshoot). */
const CFG = [['root', 300, 0.9], ['sp', 130, 0.65], ['ch', 110, 0.55], ['nk', 100, 0.6], ['hd', 90, 0.45], ['ar', 95, 0.45],
  ['fo', 75, 0.4], ['hn', 60, 0.35], ['th', 320, 0.9], ['sh', 320, 0.9], ['ft', 320, 0.85]];
const cfgCache = {}; const cfgOf = key => cfgCache[key] || (cfgCache[key] = CFG.find(c => key.startsWith(c[0])));

/* ---------- Pabrik karakter ---------- */
export async function createCharacter({ heightPx, onStep }) {
  const { model, J, eyes, eyesFront, eyesSide, head, dang, height } = buildBoy();
  /* holder.children[0] = proksi arah hadap (main.js membaca rotation.y-nya untuk kekuatan cahaya mata; tidak memutar apa pun),
     holder.children[1] = kelompok visual 2D: dibalik dengan scale.x supaya karakter menghadap kiri/kanan. */
  const holder = new THREE.Group(), yawG = new THREE.Object3D(), vis = new THREE.Group();
  holder.add(yawG); holder.add(vis); vis.add(model); vis.position.z = DEPTH;
  const S = heightPx / height; holder.scale.setScalar(S);
  holder.traverse(o => { if (o.isMesh) o.renderOrder = 5; });
  for (const e of eyes) e.renderOrder = 6;
  const eyeBase = eyes.map(e => e.scale.y), eyeSideX = eyesSide[0].position.x;

  const cur = {}, vel = {};
  const st = { t: 0, ph: 0, yaw: Math.PI / 2, side: true, front: true, sq: 0, wasAir: false, prevC: 0, airW: 0, deadK: 0, idleT: 0, nextLook: 3,
    look: { t: 0, dur: 1, hx: 0, vx: 0 }, blinkT: 3, blink: 0, hp: new THREE.Vector3(), hv: new THREE.Vector3(), pv: new THREE.Vector3(), ha: new THREE.Vector3(), hasHp: false };
  const v3 = new THREE.Vector3(), vl = new THREE.Vector3();

  function drive(key, target, dt) {               // pegas teredam: nilai mengejar target dengan overshoot
    const c0 = cfgOf(key), k = c0[1], z = c0[2];
    if (cur[key] === undefined) { cur[key] = target; vel[key] = 0; return; }
    const c = 2 * z * Math.sqrt(k); let v = vel[key], p = cur[key];
    v += (k * (target - p) - c * v) * dt; p += v * dt; cur[key] = p; vel[key] = v;
  }

  function update(dt, s) {                        // s: {state, vx, vy, face, grounded, landV, yaw?, push, brake, dead}
    dt = Math.min(dt, 0.05); st.t += dt; const t = st.t;
    const speed = Math.abs(s.vx), run = clamp((speed - 190) / 130, 0, 1);
    const dead = !!s.dead, air = s.state === 'air' && !dead, walking = s.state === 'walk' && !dead, push = !!s.push && walking;
    const brake = s.brake && !air && !dead && !walking ? clamp(speed / 260, 0, 1) : 0;

    /* arah hadap: kartu datar "berputar" (scale.x = sin(yaw)); pandangan depan/belakang = siluet menyempit */
    const targetYaw = s.yaw != null ? s.yaw : s.face * Math.PI / 2, yawErr = targetYaw - st.yaw;
    st.yaw += yawErr * Math.min(1, dt * 16); yawG.rotation.y = st.yaw;
    const sn = Math.sin(st.yaw); st.side = Math.abs(sn) > 0.6; st.front = Math.cos(st.yaw) > 0;
    vis.scale.x = (sn >= 0 ? 1 : -1) * Math.max(Math.abs(sn), 0.42);
    for (const e of eyesFront) e.visible = !st.side && st.front; for (const e of eyesSide) e.visible = st.side;
    st.deadK += ((dead ? 1 : 0) - st.deadK) * Math.min(1, dt * (dead ? 6 : 10));
    holder.rotation.z = -clamp(s.vx / 330, -1, 1) * 0.03 - s.face * st.deadK * 0.9;
    const sy = air ? 1 + clamp(Math.abs(s.vy) / 7000, 0, 0.08) : 1; holder.scale.set(S / sy, S * sy, S);

    /* mendarat -> jongkok sesaat (dipulihkan pegas) */
    if (st.wasAir && !air && !dead) st.sq = Math.max(st.sq, clamp(Math.abs(s.landV || 0) / 650, 0.12, 1));
    st.wasAir = air; st.sq *= Math.exp(-dt * 6.5); const sq = st.sq;
    st.airW += ((air ? 1 : 0) - st.airW) * Math.min(1, dt * 14);

    /* fase langkah */
    if (walking) st.ph += (push ? Math.max(speed, 70) : speed) * dt / (push ? 95 : lerp(100, 125, run));
    const phi = st.ph * TAU, cs = Math.cos(phi);
    if (walking && s.grounded && st.prevC !== 0 && Math.sign(cs) !== Math.sign(st.prevC)) onStep && onStep(run);   // tumit menapak
    st.prevC = cs;

    /* menoleh & berkedip saat diam */
    const idle = !air && !walking && !dead;
    if (idle) {
      st.idleT += dt;
      if (st.look.t <= 0 && st.idleT > st.nextLook) {
        const L = st.look; L.dur = 1.4 + Math.random() * 1.2; L.t = L.dur; L.hx = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.3); L.vx = -0.25 + Math.random() * 0.4;
        st.nextLook = 3 + Math.random() * 4; st.idleT = 0;
      }
    } else { st.idleT = 0; }
    const Lk = st.look, la = Lk.t > 0 ? Math.pow(Math.sin(Math.PI * (1 - Lk.t / Lk.dur)), 0.7) : 0; Lk.t = Math.max(0, Lk.t - dt);
    st.blinkT -= dt; if (st.blinkT <= 0) { st.blink = 0.14; st.blinkT = 2.5 + Math.random() * 3.5; }
    st.blink = Math.max(0, st.blink - dt); const bl = st.blink > 0 ? Math.sin(Math.PI * (1 - st.blink / 0.14)) : 0;
    eyes.forEach((e, i) => { e.scale.y = eyeBase[i] * (1 - 0.9 * bl); });
    eyesSide[0].position.x = eyeSideX + 0.045 * la * Lk.hx;                    // menoleh di 2D: mata bergeser di wajah

    /* ===== target pose (sudut dalam konvensi "ayun + = ke belakang"; diubah ke rotasi Z saat diterapkan) ===== */
    const T = { rootX: 0, rootRx: 0, spRx: 0, chRx: 0, nkRx: 0, hdRx: 0 };
    const A = { L: {}, R: {} };                  // per sisi: ar, fo, hn, th, sh, pt
    const br = Math.sin(t * 1.9);                // napas
    const u = clamp(s.vy / 840, -1, 1), rise = sstep(-0.3, 0.6, u), fast = sstep(500, 1300, -s.vy);

    if (dead) {                                  // ambruk lemas
      A.L = { ar: 0.5, fo: -0.1, hn: 0.2, th: -1.15, sh: 2.0, pt: 0.5 };
      A.R = { ar: 0.2, fo: -0.2, hn: 0.3, th: -0.9, sh: 1.85, pt: 0.5 };
      Object.assign(T, { rootRx: 0.3, spRx: 0.5, chRx: 0.5, nkRx: 0.3, hdRx: 0.5 });
    } else if (air) {
      const pick = (r, f) => lerp(f, r, rise);   // r = pose naik, f = pose jatuh
      A.L = { th: pick(-0.95, -0.5 - 0.25 * fast), sh: pick(1.35, 0.55), pt: pick(0.55, 0.3) };
      A.R = { th: pick(0.3, -0.1 + 0.1 * fast), sh: pick(1.0, 0.3), pt: pick(0.55, 0.3) };
      A.L.ar = pick(-2.2, lerp(-0.7, -2.0, fast)); A.R.ar = pick(-1.8, lerp(-0.7, -1.8, fast));
      A.L.fo = A.R.fo = pick(-0.25, -0.2); A.L.hn = A.R.hn = -0.2;
      Object.assign(T, { spRx: pick(-0.12, 0.08), chRx: pick(-0.1, 0.05), nkRx: pick(-0.1, 0.05), hdRx: pick(-0.15, 0.1), rootRx: pick(0.05, 0) });
    } else if (walking) {
      const Aw = lerp(0.56, 0.86, run) * (push ? 0.78 : 1), kn = lerp(0.85, 1.5, run) * (push ? 0.7 : 1);
      const lg = { L: stride(phi, Aw, kn, run), R: stride(phi + Math.PI, Aw, kn, run) };
      for (const [n, o] of [['L', 'R'], ['R', 'L']]) {                       // lengan berayun searah kaki sisi seberang
        const swing = lg[o].th * (0.7 + 0.5 * run), fwd = Math.max(0, -swing);
        A[n] = { ...lg[n], ar: swing - 0.04, fo: -(0.2 + 0.35 * run) - (0.3 + 0.5 * run) * fwd, hn: -0.12 - 0.2 * run };
      }
      const lean = 0.1 + 0.2 * run + (push ? 0.3 : 0);                        // membungkuk, kepala menjulur ke depan
      Object.assign(T, { spRx: lean * 0.5, chRx: lean * 0.5, nkRx: 0.1, hdRx: 0.08 - lean * 0.5 + 0.03 * Math.cos(2 * phi) });
      if (push) for (const n of ['L', 'R']) { Object.assign(A[n], { ar: n === 'L' ? -1.4 : -1.5, fo: -0.1, hn: -0.2 }); T.hdRx += 0.08; }
    } else {                                     // diam (napas, bergeser bobot, sesekali menoleh)
      const w = Math.sin(t * 0.7);
      A.L = { th: 0.02 + 0.025 * w, sh: 0.07 - 0.03 * w, pt: 0, ar: 0.04 + 0.02 * br, fo: -0.2, hn: -0.08 };
      A.R = { th: -0.02 - 0.025 * w, sh: 0.07 + 0.03 * w, pt: 0, ar: 0.02 - 0.02 * br, fo: -0.2, hn: -0.08 };
      Object.assign(T, { spRx: 0.05 + 0.012 * br, chRx: 0.04 + 0.01 * br, nkRx: 0.14, hdRx: 0.08 + 0.015 * Math.sin(t * 0.5) });
    }
    if (!air && !dead) {                         // jongkok pendaratan + mengerem
      for (const n of ['L', 'R']) {
        A[n].th -= 0.85 * sq + 0.22 * brake; A[n].sh += 1.45 * sq + 0.2 * brake; A[n].ar -= 0.5 * sq + 0.2 * brake;
      }
      T.spRx += 0.3 * sq - 0.22 * brake; T.chRx += 0.25 * sq - 0.1 * brake; T.hdRx += -0.3 * sq + 0.12 * brake; T.rootRx += 0.15 * sq - 0.08 * brake;
    }
    T.hdRx += la * Lk.vx * 0.7; T.nkRx += la * Lk.vx * 0.3;

    /* ===== pegas (dua sub-langkah supaya stabil) ===== */
    for (const n of ['L', 'R']) A[n].ft = A[n].pt - T.rootRx - A[n].th - A[n].sh;           // telapak mengikuti kemiringan target
    for (let i = 0; i < 2; i++) {
      const h = dt * 0.5;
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
    J.root.position.y = lerp(need, REST_Y + 0.02, st.airW);                      // di udara pinggul tidak dipaksa menapak
    J.chest.scale.y = 1 + 0.012 * br;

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
  return { holder, update, eyeWorld, kind: 'limbo-2d', scale: S };
}
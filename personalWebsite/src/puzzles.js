// LIMBO — rintangan & teka-teki MODE ATMOSFER (logika murni: tanpa three.js, tanpa DOM).
// PEMBUKAAN: jalan lurus jauh -> lompati jurang kecil -> panjat tebing rendah -> TARIK peti ke bawah rak kayu -> naik rak -> turun ke seberang jurang besar.
// Lalu koridor teka-teki, kiri -> kanan:
//   0  perangkap beruang tersembunyi + duri lantai       (lompati)
//   1  peti + dinding tinggi                              (dorong peti, naiki dinding)
//   2  tali pemicu -> batu jatuh, lalu dua gergaji        (lari saat tali terinjak, lompati gergaji)
//   3  peti + pelat tekan + gerbang besi                  (dorong peti ke pelat agar gerbang tetap terangkat)
//   4  tangga gantung -> panggung kayu -> tuas             (panjat, lalu tarik tuas: perayaan & halaman indeks turun)
// Semua koordinat = piksel halaman (y ke bawah).
export const LEVEL_W = 4000;               // lebar minimum dokumen di mode atmosfer (kamera menggulir horizontal)
export const CRATE_SIZE = [56, 52, 56];                      // A: dinding | B: gerbang | C: pembuka (panggung kayu)
const NSAW = 1, G = 2230, HW = 7, HH = 38, RR = 26, SAW_R = 26, SAW_V = 66, OPEN = 96;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const tri = u => 1 - Math.abs((u - Math.floor(u)) * 2 - 1);
const circleHit = (cx, cy, r, x, feet) => {
  const px = clamp(cx, x - HW, x + HW), py = clamp(cy, feet - HH, feet);
  return (cx - px) ** 2 + (cy - py) ** 2 < r * r;
};

export function createPuzzles(sfx = () => {}) {
  const s = { solved: false, lever: 0, leverT: -1, ext: 0, trap: { armed: true, snap: 0 },
    rock: { fired: false, t: 0, y: 0, vy: 0, st: 0 }, sawT: 0, gate: 0, gDir: 0, plate: false, t: 0, pend: [], wasPlate: false };
  let L = null, key = '';

  function build(M) {
    const F = M.floor, W = M.docW, HT = 300, P = F - 175;
    const pre = {
      pits: [{ l: 880, r: 940, d: 140 }, { l: 1780, r: 1930, d: 170 }],               // jurang kecil (bisa dilompati) & jurang besar (hanya bisa dilewati lewat rak kayu)
      cliff: { l: 1160, r: 1780, t: P },                                                // tebing rendah: dipanjat dengan tangan
      low: { l: 1220, r: 1470, t: P - 200 }, high: { l: 1470, r: 2000, t: P - 290 },    // rak kayu rendah (butuh peti) & rak tinggi (jembatan di atas jurang besar)
    };
    const XA = 2100, k = clamp((W - 420 - XA) / 1470, 0.62, 1.7), X = d => XA + d * k;
    const lane = { a: X(800), b: X(800) + Math.max(170, 220 * k) }, ladX = X(1470);
    L = { F, W, k, XA, P, pre, trap: { x: X(100) }, spike: { l: X(200), r: X(200) + 30 },
      crates: [{ x: X(350), size: CRATE_SIZE[0] }, { x: X(1110), size: CRATE_SIZE[1] }, { x: 1655, size: CRATE_SIZE[2], y: P }],
      wall: { x: X(500), w: 26, h: 192 }, trip: X(640), rockX: X(640) + 60, lane,
      plate: { x: X(1230), w: 84 }, gate: { x: X(1350), w: 20, h: 230 },
      ladder: { id: 'lad1', x: ladX, top: F - HT, bottom: F }, scaf: { l: ladX - 26, r: ladX + 190, t: F - HT }, lever: { x: ladX + 140, y: F - HT },
      cps: [{ x: 150, y: F }, { x: 985, y: F }, { x: 1205, y: P }, { x: 2030, y: F }, { x: X(20), y: F }, { x: X(290), y: F }, { x: X(590), y: F }, { x: X(1060), y: F }, { x: X(1400), y: F }] };
    if (!s.rock.fired && s.rock.st === 0) s.rock.y = F - 300;
  }
  function ensure(M) {
    const k = [M.docW, M.floor].join('|');
    if (k !== key || !L) { key = k; build(M); }
  }
  const sawX = (i, dT = 0) => { const len = L.lane.b - L.lane.a - 2 * SAW_R; return L.lane.a + SAW_R + tri((s.sawT + dT) * SAW_V / (2 * len) + i * 0.5) * len; };
  const resetRock = () => { Object.assign(s.rock, { fired: false, t: 0, vy: 0, st: 0, y: L ? L.F - 300 : 0 }); };

  const api = {
    get solved() { return s.solved; },
    get ext() { return 1; },
    get layout() { return L; },
    ensure,
    crateHome(i) { return L && L.crates[i] ? { x: L.crates[i].x, y: (L.crates[i].y || L.F) - L.crates[i].size / 2 - 1, size: L.crates[i].size } : null; },
    takeCrateResets() { const p = s.pend; s.pend = []; return p; },
    resetStage(i) {                                                // i = indeks checkpoint: 2 plataran | 4 perangkap+duri | 5 peti A+dinding | 6 batu+gergaji | 7 peti B+gerbang
      if (!L) return;
      if (i === 2) s.pend.push(2);
      if (i === 4) { s.trap.armed = true; s.trap.snap = 0; }
      if (i === 5) s.pend.push(0);
      if (i === 6) { resetRock(); s.sawT = 0; }
      if (i === 7) { s.pend.push(1); if (!s.solved) { s.gate = 0; s.gDir = 0; } }
    },
    resetAll() {
      s.trap.armed = true; s.trap.snap = 0; resetRock(); s.sawT = 0; s.pend.push(0, 1, 2); s.leverT = -1; s.lever = 0;
      if (!s.solved) { s.gate = 0; s.ext = 0; }
    },
    canPull(x, feet, grounded) { return !!L && !s.solved && s.leverT < 0 && grounded && Math.abs(x - L.lever.x) < 30 && Math.abs(feet - L.lever.y) < 6; },
    pull() { if (s.leverT < 0 && !s.solved) { s.leverT = 0; sfx('lever'); } },
    checkpointFor(x, feet, grounded, stage) {
      if (!L || !grounded) return null;
      let best = -1; L.cps.forEach((c, i) => { if (i > stage && x >= c.x && Math.abs(feet - c.y) < 6) best = i; });
      return best < 0 ? null : { i: best, x: L.cps[best].x, feet: L.cps[best].y };
    },
    beacon(stage) { return L && !s.solved && stage >= 8 ? { x: L.lever.x, y: L.lever.y - 62 } : null; },
    hazardDist(x) {
      if (!L) return 1e9; let d = 1e9;
      if (s.trap.armed) d = Math.min(d, Math.abs(x - L.trap.x) - 4);
      d = Math.min(d, Math.abs(x - (L.spike.l + L.spike.r) / 2) - 14);
      for (const p of L.pre.pits) d = Math.min(d, Math.abs(x - p.l) - 2, Math.abs(x - p.r) - 2);
      if (!s.rock.fired) d = Math.min(d, Math.abs(x - (L.trip + 9)) - 4);
      if (!s.solved) { d = Math.min(d, Math.abs(x - sawX(0)) - 16); }
      return d;
    },
    /* bagian lantai yang dirata & rumputnya dipendekkan agar pelat, perangkap, tuas, dsb. tetap terlihat */
    vineSpots() {                                                     // akar tanaman rambat: sisi bawah rak kayu & panggung, serta tepi atas tebing
      if (!L) return []; const out = [], F = L.F, { low, high, cliff } = L.pre;
      for (const pl of [low, high, { l: L.scaf.l, r: L.scaf.r, t: L.scaf.t }]) for (let x = pl.l + 14; x < pl.r - 10; x += 34 + (x * 7 % 13)) out.push({ x, yUp: F - (pl.t + 14) });
      for (let i = 0; i < 7; i++) out.push({ x: cliff.l - 2 - i * 4.5, yUp: F - cliff.t, face: true });
      return out;
    },
    terrain() { return L ? { pits: L.pre.pits, raises: [{ l: L.pre.cliff.l, r: L.pre.cliff.r, h: 175 }] } : { pits: [], raises: [] }; },
    flatZones() {
      if (!L) return []; const z = (x, w, cap) => ({ x0: x - w, x1: x + w, cap });
      return [z(L.trap.x, 24, 7), z((L.spike.l + L.spike.r) / 2, 24, 6), z(L.plate.x, 50, 4), z(L.ladder.x, 26, 6), z(L.gate.x, 18, 5), z(L.wall.x, 20, 8), z(L.lane.a - 18, 14, 5), z(L.lane.b + 18, 14, 5), z(L.scaf.r - 20, 18, 6)];
    },
    sawDist(x) { return L ? Math.abs(x - sawX(0)) : 1e9; },

    update(dt, P, crates = []) {
      const out = { kill: false, solvedNow: false, fx: [], shake: 0 };
      if (!L) return out;
      s.t += dt; s.sawT += dt;
      const F = L.F, x = P.x, feet = P.feet, alive = !!P.alive, low = feet > F - 12;
      if (alive && feet > F + 46 && L.pre.pits.some(p => x > p.l - 16 && x < p.r + 16)) { out.kill = true; out.kind = 'pit'; }   // jatuh ke jurang
      const tp = s.trap;                                              // perangkap beruang
      if (tp.snap > 0 && tp.snap < 1) tp.snap = Math.min(1, tp.snap + dt * 8);
      if (alive && tp.armed && low && Math.abs(x - L.trap.x) < 20) { tp.armed = false; tp.snap = 0.01; sfx('snap'); out.kill = true; out.kind = 'trap'; out.shake = 5; out.fx.push({ k: 'spark', x: L.trap.x, y: F - 5, n: 20, p: 1 }, { k: 'puff', x: L.trap.x, y: F - 2, n: 7, p: 0.8 }); }
      const r = s.rock;                                               // tali pemicu & batu jatuh
      if (!r.fired && alive && P.grounded && low && x > L.trip && x < L.trip + 18) { r.fired = true; r.t = 0; sfx('creak', { rate: 0.9 }); }
      if (r.fired && r.st < 2) {
        r.t += dt;
        if (r.t > 0.3) {
          r.st = 1; r.vy += G * dt; r.y += r.vy * dt;
          if (alive && circleHit(L.rockX, r.y, RR * 0.95, x, feet)) { out.kill = true; out.kind = 'rock'; }
          if (r.y >= F - RR) {
            r.y = F - RR; r.st = 2; sfx('rock'); sfx('thump', { vol: 0.7, rate: 1.1 }); out.shake = 9; out.fx.push({ k: 'puff', x: L.rockX, y: F - 2, n: 28, p: 1.5 }, { k: 'chip', x: L.rockX, y: F - 6, n: 18, p: 1 });
            if (alive && Math.abs(x - L.rockX) < RR + HW + 4 && feet > F - 2 * RR + 2) { out.kill = true; out.kind = 'rock'; }
          }
        }
      }
      for (let i = 0; i < NSAW; i++) {                                                                       // gergaji
        if (alive && circleHit(sawX(i), F - SAW_R, SAW_R - 2, x, feet)) { out.kill = true; out.kind = 'saw'; }
        if (!s.solved && Math.random() < 0.16) { const dirS = Math.sign(sawX(i) - sawX(i, -0.02)) || 1; out.fx.push({ k: 'spark', x: sawX(i) - dirS * 14, y: F - 3, n: 2, p: 0.55, dir: -dirS }); }
      }
      let pressed = alive && P.grounded && low && Math.abs(x - L.plate.x) < L.plate.w / 2 - 4;   // pelat tekan: pemain atau peti
      for (const c of crates) if (c.on !== false && Math.abs(c.x - L.plate.x) < L.plate.w / 2 - 6 && Math.abs(c.y + c.size / 2 - F) < 9) pressed = true;
      if (pressed !== s.wasPlate) { s.wasPlate = pressed; sfx('plate', { rate: pressed ? 1 : 0.8 }); out.fx.push({ k: 'puff', x: L.plate.x, y: F - 2, n: 7, p: 0.7 }); }
      s.plate = pressed;
      const want = pressed || s.solved ? 1 : 0, prev = s.gate;       // gerbang
      s.gate = clamp(s.gate + Math.sign(want - s.gate) * (want > s.gate ? 120 : 380) * dt / OPEN, 0, 1);
      if (Math.abs(want - s.gate) < 1e-3) s.gate = want;
      const dir = s.gate > prev ? 1 : s.gate < prev ? -1 : 0;
      if (dir !== 0 && dir !== s.gDir) { sfx('gate', { rate: dir > 0 ? 1 : 1.3 }); out.fx.push({ k: 'puff', x: L.gate.x, y: F - s.gate * OPEN, n: 8, p: 0.8 }); }
      if (prev > 0 && s.gate === 0) { out.shake = Math.max(out.shake, 4); sfx('rock', { vol: 0.5, rate: 1.5 }); out.fx.push({ k: 'puff', x: L.gate.x, y: F - 2, n: 12, p: 1.1 }); }
      if (dir !== 0 || s.gate === want) s.gDir = dir;
      if (alive && s.gate < prev) {
        const gb = F - s.gate * OPEN;
        if (Math.abs(x - L.gate.x) < L.gate.w / 2 + HW && feet - HH < gb && feet > gb - L.gate.h) { out.kill = true; out.kind = 'gate'; }
      }
      if (s.leverT >= 0 && !s.solved) {                              // tuas
        s.leverT += dt; s.lever = clamp(s.leverT / 0.7, 0, 1);
        if (Math.random() < 0.5) out.fx.push({ k: 'spark', x: L.lever.x, y: L.lever.y - 8, n: 2, p: 0.7 });
        if (s.leverT >= 0.75) { s.solved = true; out.solvedNow = true; }
      }
      return out;
    },

    /* menambahkan dunia puzzle ke hasil collectWorld (dipanggil tiap frame, hanya mode atmosfer) */
    augment(M) {
      ensure(M); const F = L.F, pre = L.pre;
      M.spikes.push({ l: L.spike.l, r: L.spike.r, t: F, h: 18 });
      const w = L.wall, g = L.gate, gb = F - s.gate * OPEN;
      M.pits = pre.pits;
      M.solids = [{ id: 'wall', l: w.x - w.w / 2, r: w.x + w.w / 2, t: F - w.h, b: F }, { id: 'gate', l: g.x - g.w / 2, r: g.x + g.w / 2, t: gb - g.h, b: gb },
        { id: 'cliff', l: pre.cliff.l, r: pre.cliff.r, t: pre.cliff.t, b: F + 400 }];
      if (s.rock.st === 2) M.solids.push({ id: 'rock', l: L.rockX - RR, r: L.rockX + RR, t: F - 2 * RR, b: F });
      M.plats.push({ id: 'cliffTop', type: 'cliff', grab: true, l: pre.cliff.l, r: pre.cliff.r, t: pre.cliff.t, b: pre.cliff.t + 10 },
        { id: 'low', type: 'ledge', nograb: true, l: pre.low.l, r: pre.low.r, t: pre.low.t, b: pre.low.t + 14 },
        { id: 'high', type: 'ledge', nograb: true, l: pre.high.l, r: pre.high.r, t: pre.high.t, b: pre.high.t + 14 },
        { id: 'scaf', type: 'ledge', l: L.scaf.l, r: L.scaf.r, t: L.scaf.t, b: L.scaf.t + 16 });
      M.ladders = [{ ...L.ladder, ext: 1, ok: true }];
      M.cps = L.cps;
    },

    props() {
      if (!L) return []; const F = L.F, p = [];
      p.push({ k: 'trap', x: L.trap.x, y: F, snap: s.trap.snap });
      p.push({ k: 'wall', x: L.wall.x, y: F });
      const r = s.rock;
      p.push({ k: 'rock', x: L.rockX, y: r.y, r: RR });
      if (r.st < 2) p.push({ k: 'chain', x: L.rockX, y1: r.y - RR, y2: r.y - 1400 });
      for (let i = 0; i < NSAW; i++) p.push({ k: 'saw', x: sawX(i), y: F - SAW_R, r: SAW_R, ang: s.sawT * (i ? -7 : 7) });
      p.push({ k: 'box', l: L.lane.a - 16, r: L.lane.a - 2, t: F - 16, b: F }, { k: 'box', l: L.lane.b + 2, r: L.lane.b + 16, t: F - 16, b: F });
      p.push({ k: 'plate', x: L.plate.x, y: F, w: L.plate.w, press: s.plate ? 1 : 0 });
      p.push({ k: 'gate', x: L.gate.x, y: F - s.gate * OPEN });
      p.push({ k: 'lever', x: L.lever.x, y: L.lever.y, a: lerp(-0.7, 0.7, s.lever) });
      const sc = L.scaf;                                                                                  // panggung kayu: dua tiang + palang silang
      p.push({ k: 'box', l: sc.l + 3, r: sc.l + 11, t: sc.t, b: F }, { k: 'box', l: sc.r - 11, r: sc.r - 3, t: sc.t, b: F },
        { k: 'box', l: sc.l + 3, r: sc.r - 3, t: sc.t + 120, b: sc.t + 126 }, { k: 'box', l: sc.r - 40, r: sc.r + 2, t: sc.t - 3, b: sc.t });
      p.push({ k: 'rope', id: L.ladder.id, x: L.ladder.x, top: L.ladder.top, bottom: L.ladder.bottom });
      const { low, high } = L.pre;                                                                          // rak kayu tergantung tali dari atas
      for (const [x, t] of [[low.l + 5, low.t], [low.r - 5, low.t], [high.r - 5, high.t], [high.l + 90, high.t]]) p.push({ k: 'chain', x, y1: t, y2: t - 1600 });
      return p;
    },
  };
  return api;
}

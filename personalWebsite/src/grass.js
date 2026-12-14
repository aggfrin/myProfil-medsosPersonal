// RUMPUT & TANAMAN RAMBAT DINAMIS — simulasi pegas + vertex streaming.
// Setiap helai = rantai n segmen dengan titik tumpu (pivot) di akar. Tiap sendi punya pegas sudut + peredam; melengkung saat hitbox
// (karakter / peti) menyentuhnya, tertiup angin, lalu kembali tegak dengan sedikit bergoyang (underdamped). Hanya helai di sekitar kamera
// yang disimulasikan & ditulis ke vertex buffer setiap frame (streaming).
// Koordinat lokal: x = x dunia (px), y = tinggi ke atas dari garis lantai (px). base: 0 = tumbuh ke atas, PI = menggantung ke bawah.
export function createChainSet(n, opts = {}) {
  const KS = opts.ks || 120, KD = opts.kd || 6.5, PUSH = opts.push || 100, DRAG = opts.drag || 0.5, HANG = !!opts.hang;
  let N = 0, rx, ry, base, len, wid, rest, phi, om;
  const vertsPer = (n - 1) * 6 + 3;
  const sorted = [];
  function build(list) {
    list.sort((a, b) => a.x - b.x); N = list.length;
    rx = new Float32Array(N); ry = new Float32Array(N); base = new Float32Array(N); len = new Float32Array(N); wid = new Float32Array(N);
    rest = new Float32Array(N * n); phi = new Float32Array(N * n); om = new Float32Array(N * n);
    list.forEach((b, i) => {
      rx[i] = b.x; ry[i] = b.y; base[i] = b.base || 0; len[i] = b.h; wid[i] = b.w;
      for (let j = 0; j < n; j++) { const f = (j + 1) / n; rest[i * n + j] = b.lean * (j === 0 ? 0.45 : 0.3 + 0.25 * f); phi[i * n + j] = rest[i * n + j]; }   // lengkung alami: makin ke ujung makin condong
    });
  }
  const lower = x => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (rx[m] < x) lo = m + 1; else hi = m; } return lo; };
  /* bodies: [{ x, y0, y1, hw, vx, face }] (lokal); wind: 0..1; t: detik */
  function step(dt, x0, x1, bodies, wind, t) {
    const h = Math.min(dt, 1 / 30) / 2, a = lower(x0), b = lower(x1);
    for (let sub = 0; sub < 2; sub++) {
      for (let i = a; i < b; i++) {
        let ang = base[i], px = rx[i], py = ry[i]; const L = len[i] / n;
        for (let j = 0; j < n; j++) {
          const k = i * n + j, ks = KS * (j === 0 ? 1.5 : j === n - 1 ? 0.75 : 1);
          let tq = -ks * (phi[k] - rest[k]) - KD * om[k];
          const gust = (0.12 + wind * 1.5) * Math.sin(t * 1.7 + px * 0.021 + j * 0.9) + 0.07 * Math.sin(t * 4.3 + px * 0.057);       // angin: sapuan lambat + getaran halus
          tq += gust * 18 * (j + 1) / n * (HANG ? 0.7 : 1);
          ang += phi[k];
          const s = Math.sin(ang), c = Math.cos(ang), mx = px + s * L * 0.5, my = py + c * L * 0.5;
          for (const bd of bodies) {                                                                                                // tabrakan hitbox: tekuk menjauhi pusat tubuh
            const dx = mx - bd.x, ad = Math.abs(dx);
            if (ad < bd.hw && my > bd.y0 && my < bd.y1) {
              const push = 1 - ad / bd.hw, dir = ad < 0.8 ? bd.face || 1 : Math.sign(dx);
              tq += dir * push * PUSH * (HANG ? 1.2 : 1) + bd.vx * DRAG * 0.06 * push;
              if (bd.flat) tq += dir * push * PUSH * 2.5;                                                                            // tertindih peti: rebah
            }
          }
          om[k] += tq * h; phi[k] += om[k] * h;
          if (phi[k] > 1.35) { phi[k] = 1.35; om[k] *= -0.3; } else if (phi[k] < -1.35) { phi[k] = -1.35; om[k] *= -0.3; }
          px += s * L; py += c * L;
        }
      }
    }
  }
  /* menulis segitiga ke vertex buffer (x, y, z=0). Mengembalikan jumlah vertex. */
  function fill(out, x0, x1) {
    const a = lower(x0), b = lower(x1); let k = 0;
    const cap = out.length - vertsPer * 3;
    for (let i = a; i < b && k < cap; i++) {
      let ang = base[i], px = rx[i], py = ry[i]; const L = len[i] / n, w0 = wid[i];
      let lx = 0, ly = 0, rxp = 0, ryp = 0, first = true;
      const put = (x, y) => { out[k++] = x; out[k++] = y; out[k++] = 0; };
      for (let j = 0; j <= n; j++) {
        const w = j === n ? 0 : w0 * (1 - 0.72 * j / n), nx = Math.cos(ang), ny = -Math.sin(ang);          // normal terhadap arah batang
        const Lx = px - nx * w, Ly = py - ny * w, Rx = px + nx * w, Ry = py + ny * w;
        if (!first) {
          if (j === n) { put(lx, ly); put(rxp, ryp); put(px, py); }
          else { put(lx, ly); put(rxp, ryp); put(Lx, Ly); put(rxp, ryp); put(Rx, Ry); put(Lx, Ly); }
        }
        first = false; lx = Lx; ly = Ly; rxp = Rx; ryp = Ry;
        if (j < n) { ang += phi[i * n + j]; px += Math.sin(ang) * L; py += Math.cos(ang) * L; }
      }
    }
    return k / 3;
  }
  return { build, step, fill, get count() { return N; }, vertsPer, _phi: () => phi, _lower: lower };
}

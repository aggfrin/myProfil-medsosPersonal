// Semua efek visual ditulis dengan TSL (Three Shading Language), jalan di WebGPU maupun fallback WebGL2.
import * as THREE from 'three';
import * as T from 'three/tsl';

const { uniform, float, vec2, vec3, vec4, smoothstep, length, sin, fract, dot, pow, saturate, max, step, abs, mix, time, positionWorld, normalView, uv } = T;
const hasNoise = typeof T.mx_noise_float === 'function';

/* Uniform bersama: diisi setiap frame oleh main.js (koordinat = piksel viewport, y ke atas). */
export const U = {
  lantern: uniform(new THREE.Vector2(-999, -999)),
  radius: uniform(220),
  power: uniform(1),
  dark: uniform(0),            // 0 = mode terang (halaman terlihat utuh), 1 = mode gelap penuh; nilai antara = transisi
  stations: Array.from({ length: 4 }, () => uniform(new THREE.Vector4(-999, -999, 1, 0))),   // x, y, radius, intensitas
};

/* Layar mati lampu: gelap hampir total, berlubang halus di sekitar lentera + sorot kartu yang dihampiri.
   Seluruh kegelapan dikalikan U.dark, jadi di mode terang lapisan ini transparan. */
export function blackoutMaterial() {
  const p = positionWorld.xy;
  const flick = hasNoise ? T.mx_noise_float(vec3(p.mul(0.015), time.mul(0.7))) : sin(time.mul(2.3)).mul(0.5);
  const R = U.radius.mul(float(1).add(flick.mul(0.07)));
  const d = length(p.sub(U.lantern));
  let light = pow(float(1).sub(smoothstep(R.mul(0.12), R, d)), 1.35);
  for (const s of U.stations) {
    const sd = length(p.sub(s.xy));
    light = max(light, float(1).sub(smoothstep(s.z.mul(0.15), s.z, sd)).mul(s.w));
  }
  const grain = fract(sin(dot(p.add(time.mul(53.0)), vec2(12.9898, 78.233))).mul(43758.5453));
  const a = float(0.978).mul(float(1).sub(light.mul(U.power))).add(grain.sub(0.5).mul(0.025));
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false });
  m.fragmentNode = vec4(vec3(0.004, 0.006, 0.010), saturate(a).mul(U.dark));
  return m;
}

/* Cahaya radial lembut: mata, kunang-kunang, bayangan kontak (rgb hitam + depth = bayangan). */
export function glowMaterial(rgb = [1, 1, 1], power = 2.2, depth = false) {
  const strength = uniform(1);
  const r = length(uv().sub(0.5)).mul(2.0);
  const a = pow(saturate(float(1).sub(r)), power).mul(strength);
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: depth, depthWrite: false });
  material.fragmentNode = vec4(vec3(rgb[0], rgb[1], rgb[2]), saturate(a));
  return { material, strength };
}

/* Tangga kayu prosedural: dua rel + anak tangga, semuanya dihitung di shader. */
export function ladderMaterial() {
  const rungs = uniform(10);
  const u = uv().x, v = uv().y;
  const rail = step(abs(u.sub(0.12)), 0.07).max(step(abs(u.sub(0.88)), 0.07));
  const rung = step(fract(v.mul(rungs)), 0.17).mul(step(0.1, u)).mul(step(u, 0.9));
  const grain = fract(sin(dot(uv().mul(vec2(40.0, 900.0)), vec2(12.9898, 78.233))).mul(43758.5453)).mul(0.03);
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.fragmentNode = vec4(vec3(0.04, 0.032, 0.026).add(grain), saturate(rail.max(rung)));
  return { material, rungs };
}

/* Deretan duri hitam: segitiga dihitung di shader (n = jumlah duri). */
export function spikeMaterial(n) {
  const v = uv().y, tri = float(1).sub(abs(fract(uv().x.mul(n)).mul(2.0).sub(1.0)));
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.fragmentNode = vec4(vec3(0.0, 0.0, 0.0), step(v, tri.mul(0.98)));
  return material;
}

/* Pintu kayu berlengkung: kusen + daun pintu berpapan + gagang.
   open (0..1) = seberapa jauh daun pintu terbuka (engsel di kanan), memperlihatkan warna `inner` di baliknya. */
export function doorMaterial(inner = [0, 0, 0]) {
  const open = uniform(0);
  const u = uv().x, v = uv().y;
  const outer = step(v, 0.8).max(step(length(vec2(u.sub(0.5).div(0.5), v.sub(0.8).div(0.2))), 1.0));
  const hole = step(0.1, u).mul(step(u, 0.9)).mul(step(0.03, v))
    .mul(step(v, 0.78).max(step(length(vec2(u.sub(0.5).div(0.4), v.sub(0.78).div(0.17))), 1.0)));
  const iu = u.sub(0.1).div(0.8);                                     // koordinat di dalam lubang pintu (0..1)
  const leaf = step(open, iu);                                         // bagian daun yang masih menutup
  const plank = step(0.93, fract(iu.mul(4.0))).mul(0.025);
  const knob = float(1).sub(step(0.035, length(vec2(iu.sub(0.16).mul(0.8), v.sub(0.42)))));
  const grain = fract(sin(dot(uv().mul(vec2(30.0, 700.0)), vec2(12.9898, 78.233))).mul(43758.5453)).mul(0.02);
  const frameC = vec3(0.045, 0.034, 0.025), leafC = vec3(0.10, 0.072, 0.048).sub(plank).add(grain).add(vec3(0.12, 0.09, 0.05).mul(knob));
  const rgb = mix(frameC, mix(vec3(inner[0], inner[1], inner[2]), leafC, leaf), hole);
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  material.fragmentNode = vec4(rgb, outer);
  return { material, open };
}

/* Material siluet Limbo: hampir hitam, hanya tepi (fresnel) yang diterangi biru pucat. */
export function silhouette(color = 0x07090c, k = 1) {
  const m = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.55, metalness: 0 });
  const fres = pow(saturate(float(1).sub(normalView.z)), 2.3);
  m.emissiveNode = vec3(0.34, 0.40, 0.52).mul(fres).mul(k);
  return m;
}
export const eyeMaterial = () => new THREE.MeshBasicNodeMaterial({ color: 0xffffff });

/* Rumput & tanah siluet: ujung helai bergoyang tertiup angin (hanya titik di atas permukaan yang bergerak). wind: 0..1 */
export function grassMaterial() {
  const wind = uniform(0);
  const m = new THREE.MeshBasicNodeMaterial({ color: 0x000000, side: THREE.DoubleSide });
  if (T.positionLocal) {
    const p = T.positionLocal, h = max(p.y.sub(7.0), 0.0);
    const sway = sin(time.mul(1.9).add(p.x.mul(0.05))).add(sin(time.mul(3.3).add(p.x.mul(0.13))).mul(0.4));
    m.positionNode = vec3(p.x.add(sway.mul(h).mul(wind.mul(0.2).add(0.035))), p.y, p.z);
  }
  return { material: m, wind };
}

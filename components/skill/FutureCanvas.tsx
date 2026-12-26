"use client";
// Titik 04: jaringan otak dan hati, globe, hujan biner, dan gelombang dari sentuhan
import { useEffect, useRef } from "react";
import { brain, folds, heart, vessel } from "./data";
import s from "./skill.module.css";

type N = { x: number; y: number; c: number };
export default function FutureCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const waves = useRef<{ x: number; y: number; t: number }[]>([]);

  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0, h = 0, raf = 0, last = 0, nodes: N[] = [], links: [N, N][] = [];
    const organ = [new Path2D(brain), new Path2D(heart)], detail = [new Path2D(folds), new Path2D(vessel)];
    let place = [[0, 0, 1], [0, 0, 1]];
    const build = () => {
      w = c.clientWidth; h = c.clientHeight;
      const d = Math.min(devicePixelRatio || 1, 1.5);
      c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
      const R = Math.min(w * 0.27, h * 0.22);
      place = [[w / 2 - R * 0.56, h * 0.42, R / 68], [w / 2 + R * 0.6, h * 0.46, R / 68]];
      nodes = [];
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      // Titik saraf diambil dari dalam siluet otak dan hati
      [[150, 50, 30, 150, 125, 120, 95], [110, 248, 68, 96, 96, 296, 112]].forEach(([count, x0, y0, bw, bh, mx, my], o) => {
        for (let n = 0, tries = 0; n < count && tries < 9000; tries++) {
          const x = x0 + Math.random() * bw, y = y0 + Math.random() * bh;
          if (g.isPointInPath(organ[o], x, y)) { const [cx, cy, k] = place[o]; nodes.push({ x: cx + (x - mx) * k, y: cy + (y - my) * k, c: o }); n++; }
        }
      });
      g.restore();
      links = [];
      nodes.forEach(a => nodes.map(b => [b, Math.hypot(a.x - b.x, a.y - b.y)] as const).filter(q => q[1] > 0).sort((p, q) => p[1] - q[1]).slice(0, 3).forEach(q => links.push([a, q[0]])));
      for (let i = 0; i < 14; i++) links.push([nodes[i * 9], nodes[150 + i * 7]]); // serat saraf penghubung
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 32) return;
      last = now;
      const soft = document.documentElement.dataset.theme === "light"; // mode terang = efek lembut
      const t = still.matches ? 0 : now / 1000;
      g.globalCompositeOperation = "source-over";
      const C = soft ? "49,82,112" : "60,220,255", A = soft ? "133,92,34" : "255,184,64";
      g.fillStyle = soft ? "#f2eadb" : "#03060c"; g.fillRect(0, 0, w, h);
      if (!soft) g.globalCompositeOperation = "lighter";
      waves.current = waves.current.filter(v => now - v.t < 1800);
      const lit = (x: number, y: number) => waves.current.reduce((m, v) => {
        const age = now - v.t, gap = Math.abs(Math.hypot(x - v.x, y - v.y) - age * 0.55);
        return Math.max(m, gap < 55 ? (1 - gap / 55) * (1 - age / 1800) : 0);
      }, 0);
      const line = (x1: number, y1: number, x2: number, y2: number, rgb: string, a: number) => {
        const k = lit((x1 + x2) / 2, (y1 + y2) / 2);
        g.strokeStyle = `rgba(${k > 0.3 ? (soft ? "20,20,20" : "235,255,255") : rgb},${Math.min(1, a + k)})`;
        g.lineWidth = 0.8 + k * 2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      };
      g.font = "12px monospace"; g.fillStyle = `rgba(${C},.22)`;
      for (let x = 8, i = 0; x < w; x += soft ? 56 : 28, i++)
        for (let j = 0; j < 8; j++) g.fillText((i + j + Math.floor(t * 2)) % 3 ? "0" : "1", x, ((t * (20 + (i % 5) * 12) + i * 97 + j * 16) % (h + 140)) - j);
      // Jalur sirkuit
      for (let i = 0; i < 12; i++) {
        const y = (h / 12) * i + 20, x = (i * 137) % (w * 0.3);
        line(0, y, x, y, A, 0.18); line(x, y, x + 24, y + 24, A, 0.18);
        line(w, y, w - x, y, C, 0.18); line(w - x, y, w - x - 24, y - 24, C, 0.18);
      }
      // Globe wireframe
      const gr = Math.min(w, h) * 0.14, gy = h * 0.68;
      g.strokeStyle = `rgba(${C},${0.25 + lit(w / 2, gy)})`; g.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        g.beginPath(); g.ellipse(w / 2, gy, gr * Math.abs(Math.cos(t * 0.3 + i * 0.52)), gr, 0, 0, 7); g.stroke();
        g.beginPath(); g.ellipse(w / 2, gy - gr + (gr / 3) * (i + 0.5), gr * Math.sin(((i + 0.5) / 6) * Math.PI), 4, 0, 0, 7); g.stroke();
      }
      const beat = 1 + 0.025 * Math.sin(t * 5);
      links.forEach(([a, b]) => line(a.x, a.y, b.x, b.y, a.c ? A : C, soft ? 0.25 : 0.34));
      // Siluet tembus cahaya
      place.forEach(([cx, cy, k], o) => {
        const rgb = o ? A : C, glow = lit(cx, cy);
        g.save(); g.translate(cx, cy); g.scale(k * (o ? beat : 1), k * (o ? beat : 1)); g.translate(o ? -296 : -120, o ? -112 : -95);
        g.fillStyle = `rgba(${rgb},.07)`; g.fill(organ[o]);
        for (const [width, a] of [[soft ? 0 : 10, soft ? 0 : 0.14], [1.8, 0.85]]) {
          g.lineWidth = width / k; g.strokeStyle = `rgba(${rgb},${a + glow})`; if (width) { g.stroke(organ[o]); g.stroke(detail[o]); }
        }
        g.restore();
      });
      nodes.forEach((n, i) => {
        const k = lit(n.x, n.y);
        g.fillStyle = n.c ? `rgba(${A},${0.7 + k})` : `rgba(${C},${0.7 + k})`;
        g.beginPath(); g.arc(n.x, n.y, (1.3 + k * 3) * (n.c ? beat : 1), 0, 7); g.fill();
        if (!soft && i % 6 === 0) { g.globalAlpha = 0.07; g.beginPath(); g.arc(n.x, n.y, 14, 0, 7); g.fill(); g.globalAlpha = 1; }
      });
      for (let i = 0; i < (soft ? 30 : 110); i++) {
        const x = (i * 173.3 + t * (4 + (i % 7))) % w, y = (i * 91.7) % h, k = lit(x, y);
        g.fillStyle = `rgba(${C},${0.25 + k})`; g.fillRect(x, y, 1.5 + k * 3, 1.5 + k * 3);
      }
      waves.current.forEach(v => {
        const age = now - v.t;
        g.strokeStyle = `rgba(${C},${0.6 * (1 - age / 1800)})`; g.beginPath(); g.arc(v.x, v.y, Math.max(0, age) * 0.55, 0, 7); g.stroke();
      });
      g.fillStyle = `rgba(${C},.07)`; g.fillRect(0, (t * 90) % h, w, 3); // garis pindai
    };
    build(); raf = requestAnimationFrame(frame);
    const watch = new ResizeObserver(build);
    watch.observe(c);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); };
  }, []);

  return <canvas ref={ref} className={s.future} aria-label="Digital brain and heart" onPointerDown={e => {
    waves.current = [...waves.current.slice(-5), { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY, t: performance.now() }];
  }} />;
}

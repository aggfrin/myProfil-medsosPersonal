"use client";
import { useEffect, useRef } from "react";
import s from "@/app/home.module.css";

export default function Sky() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const moon = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = canvas.current!, m = moon.current!, g = c.getContext("2d");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const weak = (navigator.hardwareConcurrency || 4) <= 4;
    let w = 0, h = 0, raf = 0, last = 0;
    let stars: { x: number; y: number; r: number; a: number; p: number; f: number }[] = [];
    const home = () => ({ x: w * 0.68, y: h * 0.3 });
    let pos = { x: 0, y: 0 }, target = pos;

    const draw = (time: number) => {
      if (!g) return;
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#e8ecf5";
      for (const st of stars) {
        const t = still.matches ? 0 : time / 1000;
        const x = (st.x * w + t * st.r * 1.2) % w, y = st.y * h;
        // Redupkan bintang di belakang tulisan
        const centre = Math.hypot((x - w / 2) / (w * 0.42), (y - h * 0.55) / (h * 0.18)) < 1 ? 0.35 : 1;
        g.globalAlpha = st.a * centre * (still.matches ? 1 : 0.65 + 0.35 * Math.sin(t * st.f + st.p));
        g.beginPath(); g.arc(x, y, st.r, 0, 7); g.fill();
      }
    };
    const place = () => { m.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`; };
    const frame = (time: number) => {
      raf = requestAnimationFrame(frame);
      const dt = time - last;
      if (dt < 32) return; // ±30 fps cukup untuk gerak selambat ini
      last = time;
      const k = 1 - Math.exp(-Math.min(dt, 100) / 420); // smoothing
      pos = { x: pos.x + (target.x - pos.x) * k, y: pos.y + (target.y - pos.y) * k };
      place(); draw(time);
    };
    const resize = () => {
      const widthChanged = c.clientWidth !== w;
      w = c.clientWidth; h = c.clientHeight;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      c.width = w * dpr; c.height = h * dpr; g?.scale(dpr, dpr);
      // Bilah alamat ponsel hanya mengubah tinggi: bintang jangan diacak ulang
      if (widthChanged) {
        const n = Math.min(Math.round((w * h) / 5000), weak ? 180 : 260);
        stars = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), r: 0.9 + Math.random() ** 3 * 1.3, a: 0.65 + Math.random() * 0.35, p: Math.random() * 7, f: 0.35 + Math.random() * 1.1 }));
        pos = target = home(); place();
      }
      draw(performance.now());
    };
    const start = () => {
      cancelAnimationFrame(raf);
      if (still.matches) { pos = target = home(); place(); draw(0); }
      else raf = requestAnimationFrame(frame);
    };
    const follow = (x: number, y: number) => { if (!still.matches) target = { x, y }; };
    const mouse = (e: PointerEvent) => follow(e.clientX, e.clientY);
    // Listener pasif: scroll tetap normal
    const touch = (e: TouchEvent) => follow(e.touches[0].clientX, e.touches[0].clientY);

    resize(); start();
    addEventListener("resize", resize);
    addEventListener("pointermove", mouse, { passive: true });
    addEventListener("touchstart", touch, { passive: true });
    addEventListener("touchmove", touch, { passive: true });
    still.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
      removeEventListener("pointermove", mouse);
      removeEventListener("touchstart", touch);
      removeEventListener("touchmove", touch);
      still.removeEventListener("change", start);
    };
  }, []);

  return (
    <div className={s.sky} aria-hidden>
      <div ref={moon} className={s.moon} />
      <canvas ref={canvas} />
    </div>
  );
}

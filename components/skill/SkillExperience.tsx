"use client";
// Perjalanan ide: IMAGE → CODE → UI, diatur oleh satu nilai penggeser (0-100)
import { useEffect, useRef, useState } from "react";
import { useSite } from "@/components/Providers";
import { code, text, Visual } from "./data";
import SkillUI from "./SkillUI";
import s from "./skill.module.css";

const stages = ["IMAGE", "CODE", "UI"];
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export default function SkillExperience() {
  const { lang } = useSite();
  const t = text[lang], dir = lang === "ar" ? "rtl" : "ltr";
  const [active, setActive] = useState(0);
  const [mix, setMix] = useState(0);
  const [way, setWay] = useState(0); // arah gerak: 1 maju, -1 mundur, 0 diam
  const [nav, setNav] = useState(110);
  const timer = useRef(0);
  const pos = mix / 50, level = Math.round(pos);
  const a = clamp(pos), b = clamp(pos - 1); // kemajuan IMAGE→CODE dan CODE→UI
  const moving = a > 0 && a < 1 ? 1 - a : b > 0 && b < 1 ? b : null; // letak tepi sapuan
  const beam = moving ?? (level === 0 ? 1 : level === 1 ? 0 : 1);

  useEffect(() => {
    const header = document.querySelector("header")!;
    const watch = new ResizeObserver(() => setNav(header.offsetHeight));
    watch.observe(header);
    scrollTo(0, 0);
    return () => { watch.disconnect(); clearTimeout(timer.current); };
  }, []);

  const slide = (v: number) => {
    setWay(Math.sign(v - mix));
    setMix(v);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setWay(0), 650);
  };
  // Cahaya mengikuti kursor atau sentuhan
  const light = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  const layer = (n: number, clip: string, scale: number) => (
    <div className={s.layer} inert={level !== n} style={{ clipPath: clip, ["--p" as string]: n === 1 ? a : b }}>
      {t.steps.map((_, i) => (
        <figure key={i} data-on={active === i || undefined} onPointerDown={() => setActive(i)}>
          <div style={{ scale: String(scale) }}>
            {n === 0 && <Visual step={i} />}
            {n === 1 && <pre>{code[i][1].split("\n").map((line, k) => <span key={k} style={{ ["--i" as string]: k }}>{line || " "}</span>)}</pre>}
            {n === 2 && <SkillUI step={i} live={b > 0} />}
          </div>
          <figcaption dir={dir}>{t.steps[i][0]}</figcaption>
        </figure>
      ))}
    </div>
  );

  return (
    <main className={s.page} dir="ltr" data-level={level} data-way={way} onPointerMove={light} onPointerDown={light}
      style={{ height: `calc(100dvh - ${nav}px)`, ["--beam" as string]: `${beam * 100}%` }}>
      <div className={s.ambient} aria-hidden />
      <div key={level} className={s[`burst${level}`]} aria-hidden />

      <div className={s.thread}>
        {t.steps.map(([name], i) => (
          <button key={i} aria-pressed={active === i} onClick={() => setActive(i)}>
            <b aria-hidden>0{i + 1}</b>
            {level === 1 ? <code key="c" className={s.rise}>{code[i][0]}</code> : <span key="n" className={s.rise} dir={dir}>{name}</span>}
          </button>
        ))}
      </div>

      <div className={s.stage}>
        {layer(0, `inset(0 ${a * 100}% 0 0)`, 1 - 0.1 * a)}
        {layer(1, b > 0 ? `inset(0 0 0 ${b * 100}%)` : `inset(0 0 0 ${(1 - a) * 100}%)`, 1.1 - 0.1 * a - 0.08 * b)}
        {layer(2, `inset(0 ${(1 - b) * 100}% 0 0)`, 1.1 - 0.1 * b)}
        <div className={s.beam} data-live={moving !== null || way !== 0 || undefined} aria-hidden />
      </div>

      <div className={s.control}>
        <input type="range" min="0" max="100" step="any" value={mix} onChange={e => slide(+e.target.value)} aria-label={t.slider} aria-valuetext={stages[level]} />
        <div className={s.points}>
          {stages.map((name, i) => (
            <button key={name} style={{ ["--n" as string]: i }} aria-pressed={level === i} onClick={() => slide(i * 50)}><i aria-hidden />{name}</button>
          ))}
        </div>
      </div>
    </main>
  );
}

"use client";
// Tambahan isi drawer: waktu berjalan dan penjelasan teknologi
import localFont from "next/font/local";
import type { Lang } from "@/lib/site";
import { useSite } from "./Providers";
import { useClock } from "./useClock";
import s from "./drawer.module.css";

const serif = localFont({ src: "../app/fonts/playfair-display-latin-400-normal.woff2", weight: "400" });

export function DrawerClock() {
  const { lang } = useSite();
  const { now, date, time } = useClock(lang);
  return (
    <div className={s.clock}>
      <time className={`${s.time} ${serif.className}`} dateTime={now?.toISOString()} dir="ltr">{time ?? "\u00a0"}</time>
      <p>{date ?? "\u00a0"}</p>
    </div>
  );
}

// Hanya teknologi yang ada di package.json dan kode proyek
const tools = [
  "Next.js 15 · App Router · Static Export",
  "TypeScript · TSX · CSS",
  "CSS Modules · Custom Properties · Playfair Display",
  "React 19 · Context · Native Dialog · Canvas 2D · SVG",
  "next/font · Intersection & Resize Observer · Responsive CSS",
  "Intl API · Local Storage · Cloudflare Pages-ready",
];
const words: Record<Lang, { lead: string; areas: string[]; end: string }> = {
  id: { lead: "Sederhana di permukaan, terukur di dalamnya.", areas: ["Arsitektur", "Bahasa", "Antarmuka", "Interaksi", "Performa", "Pendukung"], end: "Setiap lapisan dirancang agar bekerja tanpa perlu terlihat." },
  en: { lead: "Simple on the surface, deliberate underneath.", areas: ["Architecture", "Languages", "Interface", "Interaction", "Performance", "Foundations"], end: "Every layer is designed to work without needing to be seen." },
  ar: { lead: "بساطة في الظاهر، ودقّة في الداخل.", areas: ["البنية", "اللغات", "الواجهة", "التفاعل", "الأداء", "الدعائم"], end: "صُمّمت كل طبقة لتعمل دون أن تحتاج إلى أن تُرى." },
};

export function HowItWorks() {
  const { lang } = useSite();
  const t = words[lang];
  return (
    <div className={s.how}>
      <p className={`${s.lead} ${serif.className}`}>{t.lead}</p>
      <dl>
        {tools.map((value, i) => (
          <div key={value}><dt>{t.areas[i]}</dt><dd dir="ltr">{value}</dd></div>
        ))}
      </dl>
      <p className={s.end}>{t.end}</p>
    </div>
  );
}

"use client";
// Footer: nama "TITIK TEMU", tanggal, identitas, dan jam perangkat pengunjung
import localFont from "next/font/local";
import { useSite } from "./Providers";
import { useClock } from "./useClock";
import s from "./footer.module.css";

const serif = localFont({ src: "../app/fonts/playfair-display-latin-400-normal.woff2", weight: "400" });

export default function Footer() {
  const { lang } = useSite();
  const { now, date, time } = useClock(lang);

  return (
    <footer className={`${s.footer} ${serif.className}`} dir="ltr">
      <div className={s.center}>
        <p className={s.name}>TITIK TEMU</p>
        <p className={s.date} dir={lang === "ar" ? "rtl" : "ltr"}>{date ?? "\u00a0"}</p>
      </div>
      <p className={s.identity}>Agung.pages.dev</p>
      <time className={s.clock} dateTime={now?.toISOString()}>{time ?? "\u00a0"}</time>
    </footer>
  );
}

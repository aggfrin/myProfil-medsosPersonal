"use client";
// Section beranda setelah cuplikan Tentang: empat pintu menuju halaman karya
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import s from "./portofolio-sections.module.css";

// Ubah judul, deskripsi, ikon (path SVG 24x24), dan tautan di daftar ini
const sections = [
  { href: "/artikel/", title: "Artikel", icon: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7",
    text: "Gagasan, pemikiran, catatan, dan tulisan yang lahir dari perjalanan intelektual dan kreativitas." },
  { href: "/skill/", title: "Skill", icon: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16",
    text: "Kemampuan, teknologi, dan keahlian yang menjadi fondasi dalam membangun karya digital." },
  { href: "/foto/", title: "Foto", icon: "M3 7h4l2-3h6l2 3h4v13H3zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z",
    text: "Kumpulan dokumentasi visual, momen, dan perspektif yang terekam dalam perjalanan." },
  { href: "/video/", title: "Video", icon: "M3 5h18v14H3zM10 9l5 3-5 3z",
    text: "Kumpulan dokumentasi audiovisual, proses kreatif, dan cerita dalam bentuk gerak." },
];

export default function PortfolioSections() {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState(""); // kosong = tanpa JS, kotak tetap tampil

  // Animasi masuk dijalankan sekali saat section terlihat
  useEffect(() => {
    setState(s.wait);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setState(s.show); io.disconnect(); }
    }, { threshold: 0.1 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={ref} lang="id" dir="ltr" className={`${s.section} ${state}`} aria-labelledby="jelajah">
      <h2 id="jelajah">Bab berikutnya</h2>
      <ul className={s.grid}>
        {sections.map((x, i) => (
          <li key={x.href} style={{ transitionDelay: `${i * 0.12}s` }}>
            {/* Seluruh kotak adalah tautan */}
            <Link href={x.href} className={s.card}>
              <span className={s.top}>
                <span>0{i + 1}</span>
                <svg aria-hidden width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"><path d={x.icon} /></svg>
              </span>
              <h3>{x.title}</h3>
              <p>{x.text}</p>
              <span className={s.arrow} aria-hidden>→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

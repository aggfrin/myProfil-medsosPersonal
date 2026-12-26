"use client";
// Indikator baca, navigasi bagian, tombol ke atas, dan animasi muncul saat terlihat
import { useEffect, useState } from "react";
import { ArrowUp } from "./icons";
import s from "@/app/tentang/about.module.css";

const sections = [["pembuka", "Pembuka"], ["dunia", "Dunia"], ["potret", "Potret"], ["aksara", "Aksara"], ["karya", "Karya"], ["ajakan", "Ajakan"]];

export default function PageEffects() {
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState("pembuka");
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      setProgress(max > 0 ? Math.min(1, scrollY / max) : 0);
      let now = "pembuka";
      sections.forEach(([id]) => { if (document.getElementById(id)!.getBoundingClientRect().top < innerHeight * 0.5) now = id; });
      setActive(now);
    };
    const seen = new IntersectionObserver(list => list.forEach(e => {
      if (e.isIntersecting) { e.target.setAttribute("data-in", ""); seen.unobserve(e.target); }
    }), { threshold: 0.12 });
    document.querySelectorAll("[data-reveal]").forEach(el => seen.observe(el));
    document.getElementById("atas")!.setAttribute("data-ready", ""); // tanpa JS teks tetap tampil
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => { removeEventListener("scroll", onScroll); seen.disconnect(); };
  }, []);
  return (
    <>
      <div className={s.progress} style={{ transform: `scaleX(${progress})` }} aria-hidden />
      <div role="navigation" className={s.toc} aria-label="Bagian halaman">
        {sections.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={active === id}>{label}</a>)}
      </div>
      {progress > 0.1 && <a href="#atas" className={s.top} aria-label="Kembali ke atas"><ArrowUp /></a>}
    </>
  );
}

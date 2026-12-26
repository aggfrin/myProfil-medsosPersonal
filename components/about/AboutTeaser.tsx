"use client";
// Cuplikan Tentang di bawah layar pertama beranda; muncul saat digulir
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import s from "./teaser.module.css";

export default function AboutTeaser() {
  const ref = useRef<HTMLElement>(null);
  const [state, setState] = useState(""); // kosong = tanpa JS, teks tetap tampil

  useEffect(() => {
    setState(s.wait);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setState(s.show); io.disconnect(); }
    }, { threshold: 0.3 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);

  return (
    <section ref={ref} id="tentang" lang="id" dir="ltr" className={`${s.teaser} ${state}`}>
      <h2>Tentang</h2>
      <p className={s.lead}>Dari keindahan rima hingga ketajaman sintaks.</p>
      <p>Bagi saya, merangkai baris kode tak ubahnya memahat kata dalam sastra: butuh kejernihan rasa, harmoni bahasa, dan ketulusan jiwa.</p>
      <Link href="/tentang/" className={s.more}>Baca Selengkapnya</Link>
    </section>
  );
}

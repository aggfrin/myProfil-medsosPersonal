"use client";
// Bagian 2: empat penanda yang terhubung satu benang; klik untuk membaca petikan narasi
import { useState } from "react";
import s from "@/app/tentang/about.module.css";

const world = [
  ["✒", "Sastra", "Dari keindahan rima hingga ketajaman sintaks."],
  ["❧", "Tradisi", "Akar tradisi pesantren salaf yang membentuk cara pandang saya."],
  ["◐", "Refleksi", "Kesadaran penuh atas banyaknya khilaf diri—namun selalu tenggelam dalam syukur."],
  ["{ }", "Kode", "Merangkai baris kode tak ubahnya memahat kata dalam sastra."],
];

export default function PersonalWorld() {
  const [open, setOpen] = useState(0);
  return (
    <section id="dunia" className={s.section} data-reveal>
      <h2>Ruang tempat kata dan kode bertemu</h2>
      <div className={s.thread}>
        {world.map(([mark, name], i) => (
          <button key={name} aria-pressed={open === i} onClick={() => setOpen(i)}><b aria-hidden>{mark}</b>{name}</button>
        ))}
      </div>
      <blockquote key={open} className={s.excerpt} aria-live="polite">{world[open][2]}</blockquote>
    </section>
  );
}

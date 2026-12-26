"use client";
// Bagian 4: geser untuk mengubah lembar naskah menjadi kode
import { useState } from "react";
import s from "@/app/tentang/about.module.css";

export default function LiteratureCode() {
  const [mix, setMix] = useState(35);
  return (
    <section id="aksara" className={s.section} data-reveal>
      <h2>Dari naskah ke sintaks</h2>
      <div className={s.sheets}>
        <div className={s.verse}>kejernihan rasa,<br />harmoni bahasa,<br />ketulusan jiwa.</div>
        <pre className={s.code} style={{ clipPath: `inset(0 0 0 ${100 - mix}%)` }}>{`const karya = {
  rasa: "jernih",
  bahasa: "harmonis",
  jiwa: "tulus",
};`}</pre>
      </div>
      <input type="range" min="0" max="100" value={mix} onChange={e => setMix(+e.target.value)} aria-label="Geser dari naskah ke kode" />
    </section>
  );
}

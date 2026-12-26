"use client";
// Bagian 3: foto pemilik (PNG transparan) di public/images/owner-writing.png
import { useEffect, useRef, useState } from "react";
import s from "@/app/tentang/about.module.css";

export default function WritingPortrait() {
  const img = useRef<HTMLImageElement>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { const el = img.current; if (el?.complete && !el.naturalWidth) setMissing(true); }, []);
  return (
    <section id="potret" className={`${s.section} ${s.portrait}`} data-reveal>
      <figure>
        {missing
          ? <div className={s.placeholder}>Letakkan foto di<br />public/images/owner-writing.png</div>
          : <img ref={img} src="/images/owner-writing.png" alt="Pemilik website sedang menulis di meja kerja" onError={() => setMissing(true)} />}
      </figure>
      <p>Butuh kejernihan rasa, harmoni bahasa, dan ketulusan jiwa.</p>
    </section>
  );
}

"use client";
// Tahap UI: antarmuka hidup untuk tiap keahlian
import { useState } from "react";
import FutureCanvas from "./FutureCanvas";
import s from "./skill.module.css";

// Simulator SR latch: tekan S atau R, keluaran Q berubah
function Latch() {
  const [q, setQ] = useState(false);
  return (
    <div className={s.app}>
      <svg className={s.wave} viewBox="0 0 200 50" preserveAspectRatio="none" aria-hidden>
        <path d={q ? "M0 40H40V10H80V40H120V10H200" : "M0 40H40V10H80V40H200"} />
      </svg>
      <div className={s.row}>
        <button onClick={() => setQ(true)}>S</button>
        <button onClick={() => setQ(false)}>R</button>
        <output className={q ? s.led : s.off} aria-live="polite">Q = {q ? 1 : 0}</output>
      </div>
    </div>
  );
}

function System() {
  return (
    <div className={s.app} aria-hidden>
      <div className={s.dots}><i /><i /><i /><b /></div>
      <div className={s.cards}><i /><i /><i /></div>
      <div className={s.bars}>{[45, 70, 52, 88, 63, 96, 74].map((v, i) => <i key={i} style={{ height: `${v}%`, animationDelay: `${i * 0.15}s` }} />)}</div>
    </div>
  );
}

export default function SkillUI({ step, live }: { step: number; live: boolean }) {
  if (step === 0) return <Latch />;
  if (step === 2) return <System />;
  return <div className={s.app}>{live && <FutureCanvas />}</div>;
}

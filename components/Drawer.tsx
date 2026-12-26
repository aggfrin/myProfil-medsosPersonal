"use client";
import { forwardRef, useState } from "react";
import type { Lang } from "@/lib/site";
import { useSite } from "./Providers";
import Icon from "./Icon";
import { DrawerClock, HowItWorks } from "./DrawerExtras";

const langs: [Lang, string][] = [["id", "Indonesia (ID)"], ["en", "English (EN)"], ["ar", "العربية (AR)"]];

// <dialog> bawaan menangani fokus, Escape, dan lapisan paling atas
export default forwardRef<HTMLDialogElement>(function Drawer(_, ref) {
  const { lang, setLang, t } = useSite();
  const [how, setHow] = useState(false);
  return (
    <dialog ref={ref} className="drawer" aria-label={t.menu}
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div dir={lang === "ar" ? "rtl" : "ltr"}>
        <form method="dialog"><button className="btn" aria-label={t.close}><Icon name="x" /></button></form>
        <DrawerClock />
        <button className="row" aria-expanded={how} onClick={() => setHow(!how)}>{t.how}</button>
        {how && <HowItWorks />}
        <h2>{t.language}</h2>
        {langs.map(([code, label]) => (
          <button key={code} lang={code} className="row" aria-pressed={lang === code} onClick={() => setLang(code)}>{label}</button>
        ))}
      </div>
    </dialog>
  );
});

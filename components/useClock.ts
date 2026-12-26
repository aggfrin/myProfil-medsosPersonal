"use client";
// Tanggal dan jam perangkat pengunjung, dipakai footer dan drawer
import { useEffect, useState } from "react";
import type { Lang } from "@/lib/site";

// ar-EG memakai kalender Masehi; jam memakai en-GB agar formatnya HH:MM:SS
const dateLocale: Record<Lang, string> = { id: "id-ID", en: "en-GB", ar: "ar-EG" };
const timeLocale: Record<Lang, string> = { id: "en-GB", en: "en-GB", ar: "ar-EG" };

export function useClock(lang: Lang) {
  const [now, setNow] = useState<Date | null>(null); // diisi di browser agar tidak hydration mismatch
  useEffect(() => {
    let timer: number;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return {
    now,
    date: now && new Intl.DateTimeFormat(dateLocale[lang], { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now),
    time: now && new Intl.DateTimeFormat(timeLocale[lang], { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(now),
  };
}

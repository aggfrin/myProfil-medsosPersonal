"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { dict, type Lang } from "@/lib/site";

const Ctx = createContext({ lang: "id" as Lang, setLang: (_: Lang) => {}, t: dict.id });
export const useSite = () => useContext(Ctx);
export const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };

export default function Providers({ children }: { children: React.ReactNode }) {
  const [lang, set] = useState<Lang>("id");
  // Dibaca setelah mount supaya tidak terjadi hydration mismatch
  useEffect(() => {
    try { const l = localStorage.getItem("lang"); if (l === "en" || l === "ar") set(l); } catch {}
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = (l: Lang) => { set(l); save("lang", l); };
  return <Ctx.Provider value={{ lang, setLang, t: dict[lang] }}>{children}</Ctx.Provider>;
}

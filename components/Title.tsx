"use client";
import { pages } from "@/lib/site";
import { useSite } from "./Providers";
export default function Title({ path }: { path: string }) {
  const { lang, t } = useSite();
  const page = pages.find(x => x.path === path);
  return <main className="content" dir={lang === "ar" ? "rtl" : "ltr"}><h1>{page?.title[lang]}</h1><p>{t.soon}</p></main>;
}

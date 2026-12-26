"use client";
// Isi halaman Artikel, Kontak & Layanan, Foto, dan Video
import localFont from "next/font/local";
import type { Lang } from "@/lib/site";
import Services from "./about/Services";
import { useSite } from "./Providers";
import s from "./editorial.module.css";

const serif = localFont({ variable: "--serif", src: "../app/fonts/playfair-display-latin-400-normal.woff2", weight: "400" });

const words: Record<Lang, { artikel: string; kontak: string; foto: string; video: string; none: string; more: string; noPhoto: string; noVideo: string }> = {
  id: { artikel: "Artikel", kontak: "Kontak & Layanan", foto: "Foto", video: "Video", none: "Belum ada artikel yang dipublikasikan.", more: "Beberapa cerita masih sedang dirangkai. Ada gagasan yang membutuhkan waktu sebelum akhirnya menemukan tempat untuk dibagikan.", noPhoto: "Belum ada foto yang dipublikasikan.", noVideo: "Belum ada video yang dipublikasikan." },
  en: { artikel: "Articles", kontak: "Contact & Services", foto: "Photos", video: "Videos", none: "No articles have been published yet.", more: "Some stories are still being written. Some ideas need time before they find a place to be shared.", noPhoto: "No photos have been published yet.", noVideo: "No videos have been published yet." },
  ar: { artikel: "المقالات", kontak: "التواصل والخدمات", foto: "الصور", video: "الفيديو", none: "لم تُنشر أي مقالات بعد.", more: "بعض الحكايات ما زالت تُنسج، وبعض الأفكار تحتاج إلى وقت قبل أن تجد مكانًا تُشارَك فيه.", noPhoto: "لم تُنشر أي صور بعد.", noVideo: "لم تُنشر أي مقاطع فيديو بعد." },
};
const links = [
  ["Instagram", "https://www.instagram.com/agungfajrin.dev/"],
  ["Facebook", "https://www.facebook.com/share/19wFxT5Kg1/"],
  ["GitHub", "https://github.com/aggfrin"],
];
// Isi nomor dalam format 628xxxxxxxxxx agar tautan WhatsApp muncul
const whatsapp = "";

export default function Editorial({ kind }: { kind: "artikel" | "kontak" | "foto" | "video" }) {
  const { lang } = useSite();
  const t = words[lang], dir = lang === "ar" ? "rtl" : "ltr";
  return (
    <main className={`${s.page} ${serif.variable}`} dir={dir}>
      <h1 className={s.label}>{t[kind]}</h1>
      {kind === "artikel" && (
        <>
          <img className={s.photo} src="/images/owner-writing.png" alt="Seseorang sedang menulis di meja kerja" />
          <p className={s.notice}>{t.none}</p>
          <p className={s.more}>{t.more}</p>
        </>
      )}
      {(kind === "foto" || kind === "video") && <p className={s.notice}>{kind === "foto" ? t.noPhoto : t.noVideo}</p>}
      {kind === "kontak" && (
        <>
          <a className={s.mail} href="mailto:aggfrin@gmail.com" dir="ltr">aggfrin@gmail.com</a>
          <ul className={s.links} dir="ltr">
            {[...(whatsapp ? [["WhatsApp", `https://wa.me/${whatsapp}`]] : []), ...links].map(([name, href]) => (
              <li key={name}><a href={href} target="_blank" rel="noreferrer">{name}</a></li>
            ))}
          </ul>
          <div className={s.services} lang="id" dir="ltr"><Services /></div>
        </>
      )}
    </main>
  );
}

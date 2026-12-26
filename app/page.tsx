import localFont from "next/font/local";
import AboutTeaser from "@/components/about/AboutTeaser";
import PortfolioSections from "@/components/home/PortofolioSections";
import s from "./home-luxe.module.css";

const playfair = localFont({ src: "./fonts/playfair-display-latin-400-normal.woff2", weight: "400", display: "swap" });

export default function Home() {
  return (
    <>
      {/* Layar pertama: potret dan nama */}
      <main className={s.hero}>
        <h1 className={`${playfair.className} ${s.title}`}><span>Salik</span> <span>Mubtadi</span></h1>
        <div className={s.portrait}><img src="/image/potret-transparan.webp" alt="" width={1122} height={1402} fetchPriority="high" /></div>
      </main>
      {/* Bagian yang sudah ada, hanya warnanya diselaraskan */}
      <div className={`${s.rest} ${playfair.className}`}>
        <AboutTeaser />
        <PortfolioSections />
      </div>
    </>
  );
}

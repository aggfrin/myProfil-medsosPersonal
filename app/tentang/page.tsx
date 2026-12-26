import localFont from "next/font/local";
import PageEffects from "../../components/about/PageEffetcs";
import AboutHero from "../../components/about/AboutHero";
import PersonalWorld from "../../components/about/PersonalWorld";
import WritingPortrait from "../../components/about/WritingPortrait";
import LiteratureCode from "../../components/about/LiteratureCode";
import Services from "../../components/about/Services";
import AboutContact from "../../components/about/AboutContact";
import s from "./about.module.css";

const serif = localFont({ variable: "--serif", src: [
  { path: "../fonts/playfair-display-latin-400-normal.woff2", style: "normal" },
  { path: "../fonts/playfair-display-latin-400-italic.woff2", style: "italic" },
] });
export const metadata = { title: "Tentang | Agung Fajrin" };

export default function Tentang() {
  return (
    <main id="atas" lang="id" dir="ltr" className={`${s.page} ${serif.variable}`}>
      <PageEffects />
      <AboutHero /><PersonalWorld /><WritingPortrait /><LiteratureCode /><Services /><AboutContact />
    </main>
  );
}

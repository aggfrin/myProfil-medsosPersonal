// Bagian 1: judul, lalu narasi muncul kalimat demi kalimat
import s from "@/app/tentang/about.module.css";

const narrative = [
  "Dari keindahan rima hingga ketajaman sintaks.",
  "Di usia 26 tahun, dengan akar tradisi pesantren salaf yang membentuk cara pandang saya, saya berjalan dengan kesadaran penuh atas banyaknya khilaf diri—namun selalu tenggelam dalam syukur atas nikmat Allah yang begitu luar biasa dan tak pernah putus.",
  "Bagi saya, merangkai baris kode tak ubahnya memahat kata dalam sastra: butuh kejernihan rasa, harmoni bahasa, dan ketulusan jiwa.",
  "Saya menerima berbagai jasa pemrograman untuk mewujudkan karya digital Anda.",
  "Mari hubungi saya untuk mulai merancang proyek Anda.",
];

export default function AboutHero() {
  return (
    <section id="pembuka" className={s.section}>
      <h1 className={s.title} lang="en">Between Literature, Faith, <em>and Digital Architecture.</em></h1>
      <p className={s.story}>
        {narrative.map((line, i) => <span key={i} style={{ animationDelay: `${0.8 + i * 0.9}s` }}>{line} </span>)}
      </p>
    </section>
  );
}

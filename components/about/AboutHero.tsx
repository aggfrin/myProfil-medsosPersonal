// Bagian 1: judul, lalu narasi muncul kalimat demi kalimat
import s from "@/app/tentang/about.module.css";

const narrative = [
  "Dari keindahan rima hingga ketajaman sintaks.",
  "Di usia 26 tahun, dengan akar tradisi pesantren salaf yang membentuk cara pandang, Aku berjalan dengan kesadaran penuh atas banyaknya khilaf diri—namun selalu tenggelam dalam syukur atas nikmat Allah yang begitu luar biasa dan tak pernah putus.",
  "Bagi ku, merangkai baris kode tak ubahnya memahat kata dalam sastra: butuh kejernihan rasa, harmoni bahasa, dan ketulusan jiwa.",
   `Mengandalkan cara lama hanya akan memperlambat ide besar Anda. Teknologi adalah kunci agar visi Anda tetap relevan dan melaju lebih cepat.
Terbuka untuk merancang berbagai proyek digital—fleksibel tanpa batas lokasi maupun waktu. Hubungi saat konsep Anda siap dieksekusi.`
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

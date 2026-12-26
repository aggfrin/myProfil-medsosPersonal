// Bagian 5: daftar isi layanan. <details name> membuat hanya satu yang terbuka
import s from "@/app/tentang/about.module.css";

const services = [
  ["Website Development", "Pembuatan website yang rapi, responsif, dan mudah dikembangkan."],
  ["Web Application", "Aplikasi berbasis web sesuai alur kerja Anda."],
  ["Business Website", "Website untuk memperkenalkan usaha, produk, dan cara menghubungi Anda."],
  ["School & Institutional Website", "Website sekolah, pesantren, atau lembaga untuk profil dan informasi."],
  ["Custom Digital Solutions", "Solusi khusus setelah kebutuhan Anda dibahas bersama."],
];

export default function Services() {
  return (
    <section id="karya" className={s.section} data-reveal>
      <h2>Yang saya kerjakan</h2>
      {services.map(([name, detail]) => (
        <details key={name} name="layanan" className={s.service}><summary>{name}</summary><p>{detail}</p></details>
      ))}
    </section>
  );
}

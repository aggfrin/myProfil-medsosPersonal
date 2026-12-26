// Bagian 6: tautan kontak diambil dari website yang sedang tayang
import s from "@/app/tentang/about.module.css";

export default function AboutContact() {
  return (
    <section id="ajakan" className={`${s.section} ${s.invite}`} data-reveal>
      <h2>Mari mulai merangkai sesuatu yang bermakna.</h2>
      <p>
        <a href="https://www.instagram.com/agungfajrin.dev/" target="_blank" rel="noreferrer">Let’s Create Together</a>
        <a href="https://www.facebook.com/share/19wFxT5Kg1/" target="_blank" rel="noreferrer">Contact Me</a>
      </p>
      <small>Instagram · Facebook · <a href="https://github.com/aggfrin" target="_blank" rel="noreferrer">GitHub</a></small>
    </section>
  );
}

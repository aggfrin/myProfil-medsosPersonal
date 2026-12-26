"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { pages } from "@/lib/site";
import { save, useSite } from "./Providers";
import Search from "./Search";
import Drawer from "./Drawer";
import Icon from "./Icon";

export default function Navbar() {
  const { lang, t } = useSite();
  const path = usePathname().replace(/^\/|\/$/g, "");
  const drawer = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [light, setLight] = useState(false);

  useEffect(() => setLight(document.documentElement.dataset.theme === "light"), []);
  useEffect(() => {
    list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [path, lang]);
  // Roda mouse vertikal menggeser menu secara horizontal
  useEffect(() => {
    const el = list.current!;
    const wheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault(); el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const toggle = () => {
    const theme = light ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    save("theme", theme); setLight(!light);
  };
  // Cahaya mengikuti kursor / sentuhan tanpa re-render React
  const glow = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--y", `${e.clientY - r.top}px`);
  };

  return (
    <>
      <header className="nav">
        <div className="bar" onPointerMove={glow} onPointerDown={glow}>
          <div className="orbs" aria-hidden />
          <Link href="/" className="btn home" aria-label={t.home}><Icon name="home" /></Link>
          <Link href="/" className="brand">
            <span>agungfajrin.pages.dev</span>
            <i className="avatar" aria-hidden>AF<b /></i>
          </Link>
          <nav aria-label={t.nav}>
            <ul ref={list}>
              {pages.filter(x => x.menu).map(x => (
                <li key={x.path}>
                  <Link href={`/${x.path}/`} dir={lang === "ar" ? "rtl" : "ltr"}
                    aria-current={path === x.path || path.startsWith(x.path + "/") ? "page" : undefined}>{x.title[lang]}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="controls">
            <button className="btn" onClick={toggle} aria-label={t.theme} aria-pressed={light}><Icon name={light ? "sun" : "moon"} /></button>
            <Search />
            <button className="btn" onClick={() => drawer.current?.showModal()} aria-label={t.menu} aria-haspopup="dialog">
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </header>
      <Drawer ref={drawer} />
    </>
  );
}

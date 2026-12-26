"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { pages } from "@/lib/site";
import { useSite } from "./Providers";
import Icon from "./Icon";

export default function Search() {
  const { lang, t } = useSite();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const needle = q.trim().toLowerCase();
  const found = pages.filter(x => `${x.title[lang]} ${x.title.id} ${x.keywords}`.toLowerCase().includes(needle));

  const close = () => { setOpen(false); setQ(""); input.current?.blur(); };
  const go = (path: string) => { close(); router.push(`/${path}/`); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); setOpen(true);
      const n = found.length || 1;
      setI((i + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
    } else if (e.key === "Enter" && open && found[i]) go(found[i].path);
  };

  return (
    <div className={`search${open ? " open" : ""}`}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button className="btn search-toggle" aria-label={t.search}
        onClick={() => { setOpen(true); requestAnimationFrame(() => input.current?.focus()); }}>
        <Icon name="search" />
      </button>
      <div className="field">
        <Icon name="search" />
        <input ref={input} value={q} dir={lang === "ar" ? "rtl" : "ltr"} placeholder={t.search}
          role="combobox" aria-label={t.search} aria-expanded={open} aria-controls="results"
          aria-activedescendant={open && found[i] ? `r${i}` : undefined}
          onFocus={() => setOpen(true)} onKeyDown={onKey}
          onChange={e => { setQ(e.target.value); setI(0); setOpen(true); }} />
        <button className="clear" aria-label={q ? t.clear : t.close}
          onClick={() => { if (q) { setQ(""); input.current?.focus(); } else close(); }}>
          <Icon name="x" />
        </button>
      </div>
      {open && (
        <div className="panel" dir={lang === "ar" ? "rtl" : "ltr"}>
          <ul id="results" role="listbox">
            {found.map((x, n) => (
              <li key={x.path} id={`r${n}`} role="option" aria-selected={n === i}
                onMouseDown={e => e.preventDefault()} onClick={() => go(x.path)}>
                {x.title[lang]}<small dir="ltr">/{x.path}</small>
              </li>
            ))}
          </ul>
          {!found.length && <p role="status">{t.empty}</p>}
        </div>
      )}
    </div>
  );
}

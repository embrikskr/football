"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "./icons";
import { useEffect, useRef, useState } from "react";
import { useWorld } from "@/ui/state/world";
import { onlineAvailable } from "@/ui/online/api";
import { nf } from "@/ui/kit/ui";

export const NAV = [
  { href: "/", label: "Klubb" },
  { href: "/stall", label: "Stall" },
  { href: "/taktikk", label: "Taktikk" },
  { href: "/marked", label: "Marked" },
  { href: "/okonomi", label: "Økonomi" },
  { href: "/liga", label: "Liga" },
  { href: "/pass", label: "Sesongpass" },
] as const;

export function TopNav() {
  const path = usePathname();
  const { world, online, account } = useWorld();
  const [open, setOpen] = useState(false);
  const seenKey = "femmer:news-seen";
  const [seen, setSeen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setSeen(localStorage.getItem(seenKey)), []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  const news = world.news;
  const fresh = news.length > 0 && news[0]!.id !== seen;
  const name = world.me?.name ?? online?.email ?? "Manager";
  const toggle = () => {
    setOpen(!open);
    if (news[0]) {
      localStorage.setItem(seenKey, news[0].id);
      setSeen(news[0].id);
    }
  };
  return (
    <header className="topbar">
      <Link href="/" className="logo" aria-label="Femmer">
        <span className="logo__mark" />
        <span>Femmer</span>
      </Link>
      <nav className="topnav" aria-label="Hovedmeny">
        {NAV.map((item) => {
          const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} className={`topnav__item${active ? " is-active" : ""}`}>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="topbar__right">
        {onlineAvailable() && (
          <Link href="/logg-inn" className={`netchip${online ? " is-on" : ""}`} title={online ? "Du spiller i en online liga" : "Logg inn for å spille mot andre managere"}>
            {online ? "Online" : account?.paused ? "Pause" : account?.needsClub ? "Start klubb" : "Logg inn"}
          </Link>
        )}
        <span className="cash" title="Spillpenger. Kan ikke kjøpes eller tas ut.">
          {nf.format(world.cash)} <span className="muted">kr</span>
        </span>
        <div className="notes" ref={box}>
          <button className="iconbtn" title="Siste nytt" aria-label="Siste nytt" aria-expanded={open} onClick={toggle}>
            {icons.bell}
            {fresh && <span className="iconbtn__dot" />}
          </button>
          {open && (
            <div className="notes__pop" role="dialog" aria-label="Siste nytt">
              <span className="eyebrow">Siste nytt</span>
              {news.length === 0 ? (
                <p className="muted small">Ingenting nytt ennå.</p>
              ) : (
                news.slice(0, 8).map((n) => (
                  <div key={n.id} className="note">
                    <b>{n.title}</b>
                    {n.detail && <small>{n.detail}</small>}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
        <Link href="/profil" className="avatar" title={name} aria-label="Profil">
          {name.slice(0, 1).toUpperCase()}
        </Link>
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "./icons";
import { manager } from "@/ui/mock/club";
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
            {online ? "Online" : account?.needsClub ? "Start klubb" : "Logg inn"}
          </Link>
        )}
        <span className="cash" title="Spillpenger. Kan ikke kjøpes eller tas ut.">
          {nf.format(world.cash)} <span className="muted">kr</span>
        </span>
        <button className="iconbtn" title="Varsler" aria-label="Varsler">
          {icons.bell}
          <span className="iconbtn__dot" />
        </button>
        <Link href="/profil" className="avatar" title={online?.email || manager.name} aria-label="Profil">
          {(online?.email || manager.name).slice(0, 1).toUpperCase()}
        </Link>
      </div>
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "./icons";
import { club } from "@/ui/mock/club";

export const NAV = [
  { href: "/", label: "Klubb", icon: icons.klubb },
  { href: "/stall", label: "Stall", icon: icons.stall },
  { href: "/taktikk", label: "Taktikk", icon: icons.taktikk },
  { href: "/marked", label: "Marked", icon: icons.marked },
  { href: "/liga", label: "Liga", icon: icons.liga },
  { href: "/pass", label: "Pass", icon: icons.pass },
  { href: "/profil", label: "Profil", icon: icons.profil },
] as const;

const nf = new Intl.NumberFormat("nb-NO");

export function TopNav() {
  const path = usePathname();
  return (
    <header className="topbar">
      <nav className="topnav" aria-label="Hovedmeny">
        {NAV.map((item) => {
          const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} className={`topnav__item${active ? " is-active" : ""}`}>
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="topbar__right">
        <div className="chip" title="Spillpenger. Kan ikke kjøpes eller tas ut.">
          <span className="chip__icon">{icons.coin}</span>
          <span className="chip__value">{nf.format(club.cash)}</span>
        </div>
        <button className="chip chip--icon" title={`${club.members} medlemmer i klubben`}>
          {icons.members}
          <span className="chip__badge">{club.members}</span>
        </button>
        <button className="chip chip--menu">
          {icons.menu}
          <span>Meny</span>
          <kbd>Esc</kbd>
        </button>
      </div>
    </header>
  );
}

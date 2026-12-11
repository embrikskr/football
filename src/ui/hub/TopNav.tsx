"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "./icons";
import { club } from "@/ui/mock/club";
import { nf } from "@/ui/kit/ui";

export const NAV = [
  { href: "/", label: "Klubb", icon: icons.klubb },
  { href: "/stall", label: "Stall", icon: icons.stall },
  { href: "/taktikk", label: "Taktikk", icon: icons.taktikk },
  { href: "/marked", label: "Marked", icon: icons.marked },
  { href: "/liga", label: "Liga", icon: icons.liga },
  { href: "/pass", label: "Pass", icon: icons.pass },
  { href: "/profil", label: "Profil", icon: icons.profil },
] as const;

export function TopNav() {
  const path = usePathname();
  return (
    <header className="topbar">
      <Link href="/" className="logo" aria-label="Femmerfotball">
        <span className="logo__mark">5</span>
        <span className="logo__text">
          Femmer
          <small>fotball</small>
        </span>
      </Link>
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
        <div className="chip chip--cash" title="Spillpenger. Kan ikke kjøpes eller tas ut.">
          <span className="coin">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
              <circle cx="12" cy="12" r="10" fill="#ffd54a" stroke="#0b1230" strokeWidth="2" />
              <path d="M9 9.5h4.5a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3H15M12 7.5v1.5M12 15v1.5" stroke="#0b1230" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            </svg>
          </span>
          <span className="chip__value">{nf.format(club.cash)}</span>
        </div>
        <button className="chip chip--icon" title="Varsler">
          {icons.bell}
          <span className="chip__badge chip__badge--coral">3</span>
        </button>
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

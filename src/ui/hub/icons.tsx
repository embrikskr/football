/** Simple stroke icons, 24x24, inherit currentColor. */
import type { ReactNode } from "react";

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

export const icons = {
  klubb: (
    <Icon>
      <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" />
    </Icon>
  ),
  stall: (
    <Icon>
      <path d="M8 3l-4 3 2 4 2-1v12h8V9l2 1 2-4-4-3h-2a2 2 0 01-4 0H8z" />
    </Icon>
  ),
  taktikk: (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M12 4v16" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  ),
  marked: (
    <Icon>
      <path d="M14 3l7 7-9 9-7-7V3h9z" />
      <circle cx="8.5" cy="7.5" r="1.5" />
    </Icon>
  ),
  liga: (
    <Icon>
      <path d="M7 4h10v4a5 5 0 01-10 0V4z" />
      <path d="M7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 13v4M8 21h8M9 17h6" />
    </Icon>
  ),
  pass: (
    <Icon>
      <path d="M3 8a2 2 0 002-2h14a2 2 0 002 2v8a2 2 0 00-2 2H5a2 2 0 00-2-2V8z" />
      <path d="M12 9l1 2 2 .3-1.5 1.4.4 2.1L12 13.8l-1.9 1 .4-2.1L9 11.3l2-.3 1-2z" />
    </Icon>
  ),
  profil: (
    <Icon>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0116 0" />
    </Icon>
  ),
  coin: (
    <Icon>
      <circle cx="12" cy="12" r="8" />
      <path d="M9.5 9.5h4a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3h4M12 7.5v1.5M12 15v1.5" />
    </Icon>
  ),
  members: (
    <Icon>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 7M18 14a6.5 6.5 0 013.5 6" />
    </Icon>
  ),
  menu: (
    <Icon>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icon>
  ),
  arrow: (
    <Icon size={26}>
      <path d="M7 17L17 7M9 7h8v8" />
    </Icon>
  ),
  chevron: (
    <Icon size={18}>
      <path d="M9 6l6 6-6 6" />
    </Icon>
  ),
  live: (
    <Icon size={16}>
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M6.3 6.3a8 8 0 000 11.4M17.7 6.3a8 8 0 010 11.4" />
    </Icon>
  ),
  check: (
    <Icon size={16}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Icon>
  ),
  ball: (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5l3.5 2.5-1.3 4h-4.4l-1.3-4z" />
    </Icon>
  ),
  bell: (
    <Icon>
      <path d="M6 16V11a6 6 0 0112 0v5l2 2H4l2-2zM10 20a2 2 0 004 0" />
    </Icon>
  ),
  lock: (
    <Icon size={16}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3" />
    </Icon>
  ),
  plus: (
    <Icon size={18}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  ),
  clock: (
    <Icon size={16}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icon>
  ),
  gavel: (
    <Icon size={18}>
      <path d="M14 4l6 6M11 7l6 6M12.5 5.5l-5 5 4 4 5-5M9.5 12.5L3 19l2 2 6.5-6.5M13 21h8" />
    </Icon>
  ),
  up: (
    <Icon size={14}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </Icon>
  ),
  down: (
    <Icon size={14}>
      <path d="M12 5v14M6 13l6 6 6-6" />
    </Icon>
  ),
  pause: (
    <Icon size={18}>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </Icon>
  ),
  star: (
    <Icon size={16}>
      <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </Icon>
  ),
};

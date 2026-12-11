/** Small hand-drawn SVG illustrations used across the screens. All original artwork. */

import type { HairStyle } from "@/ui/mock/club";

export function Crest({ short, primary, secondary, size = 56 }: { short: string; primary: string; secondary: string; size?: number }) {
  const id = `cg-${short}-${primary.slice(1)}`;
  return (
    <svg width={size} height={size * 1.12} viewBox="0 0 100 112" aria-hidden className="crest-svg">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={primary} />
          <stop offset="1" stopColor={primary} stopOpacity="0.75" />
        </linearGradient>
      </defs>
      <path d="M50 4 L92 16 V52 C92 80 72 98 50 108 C28 98 8 80 8 52 V16 Z" fill="#0b1230" />
      <path d="M50 11 L85 21 V52 C85 76 68 91 50 100 C32 91 15 76 15 52 V21 Z" fill={`url(#${id})`} stroke={secondary} strokeWidth="4" />
      <path d="M15 58 L85 40 V50 L15 68 Z" fill={secondary} opacity="0.9" />
      <text x="50" y="62" textAnchor="middle" fontFamily="var(--font-display), sans-serif" fontStyle="italic" fontWeight="900" fontSize="30" fill="#fff" stroke="#0b1230" strokeWidth="1.2" paintOrder="stroke">
        {short}
      </text>
      <path d="M38 22 l4 -6 l4 6 l4 -6 l4 6 l4 -6 l4 6" fill="none" stroke={secondary} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

export function Trophy({ size = 120, color = "#ffd54a" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 100 115" aria-hidden>
      <defs>
        <linearGradient id="tg" x1="0" x2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.45" stopColor={color} />
          <stop offset="1" stopColor="#b7791f" />
        </linearGradient>
      </defs>
      <path d="M22 16 C4 16 6 46 28 48" fill="none" stroke="url(#tg)" strokeWidth="7" />
      <path d="M78 16 C96 16 94 46 72 48" fill="none" stroke="url(#tg)" strokeWidth="7" />
      <path d="M20 8 H80 V30 C80 54 64 66 50 66 C36 66 20 54 20 30 Z" fill="url(#tg)" stroke="#7c4a0b" strokeWidth="2.5" />
      <path d="M32 14 V30 C32 44 40 54 48 57" fill="none" stroke="#fffbe0" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
      <rect x="44" y="66" width="12" height="16" fill="url(#tg)" stroke="#7c4a0b" strokeWidth="2" />
      <path d="M30 82 H70 L74 98 H26 Z" fill="url(#tg)" stroke="#7c4a0b" strokeWidth="2.5" />
      <rect x="22" y="98" width="56" height="12" rx="2" fill="#3b2a6b" stroke="#1e1442" strokeWidth="2.5" />
      <path d="M50 22 l3.5 7 7.7 1.1 -5.6 5.4 1.3 7.7 -6.9 -3.6 -6.9 3.6 1.3 -7.7 -5.6 -5.4 7.7 -1.1 z" fill="#fff8d6" opacity="0.9" />
    </svg>
  );
}

export function Jersey({ shirt, trim, size = 90, number }: { shirt: string; trim: string; size?: number; number?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <path d="M32 10 L18 16 L4 34 L18 44 L24 38 V92 H76 V38 L82 44 L96 34 L82 16 L68 10 C64 18 56 22 50 22 C44 22 36 18 32 10 Z" fill={shirt} stroke="#0b1230" strokeWidth="3" strokeLinejoin="round" />
      <path d="M32 10 C36 18 44 22 50 22 C56 22 64 18 68 10" fill="none" stroke={trim} strokeWidth="5" />
      <path d="M24 60 L76 40 V50 L24 70 Z" fill={trim} />
      <path d="M4 34 L18 44 M96 34 L82 44" stroke={trim} strokeWidth="4" />
      {number !== undefined && (
        <text x="50" y="58" textAnchor="middle" fontFamily="var(--font-display), sans-serif" fontStyle="italic" fontWeight="900" fontSize="26" fill="#fff" stroke="#0b1230" strokeWidth="1.5" paintOrder="stroke">
          {number}
        </text>
      )}
    </svg>
  );
}

export function Ball({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="18" fill="#f8fafc" stroke="#0b1230" strokeWidth="2.5" />
      <path d="M20 11 l7 5 -2.7 8.2 h-8.6 L13 16 z" fill="#0b1230" />
      <path d="M20 11 V3 M27 16 l7 -3 M24.3 24.2 l5 6 M15.7 24.2 l-5 6 M13 16 l-7 -3" stroke="#0b1230" strokeWidth="2" />
    </svg>
  );
}

export function Medal({ size = 48, color = "#c6f432" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path d="M14 2 L22 20 H26 L34 2 Z" fill="#1f6feb" stroke="#0b1230" strokeWidth="2" />
      <circle cx="24" cy="31" r="14" fill={color} stroke="#0b1230" strokeWidth="2.5" />
      <path d="M24 23 l2.6 5.3 5.8.8 -4.2 4.1 1 5.8 -5.2 -2.7 -5.2 2.7 1 -5.8 -4.2 -4.1 5.8 -.8 z" fill="#0b1230" />
    </svg>
  );
}

const HAIR_PATH: Record<HairStyle, string> = {
  short: "M16 30 C16 12 52 6 56 26 C50 20 40 22 30 20 C24 22 20 26 16 30 Z",
  buzz: "M17 28 C18 14 50 10 55 26 C46 20 28 18 17 28 Z",
  curly: "M12 30 C6 14 22 4 36 8 C48 2 64 14 58 30 C54 22 46 18 36 20 C26 18 18 22 12 30 Z",
  long: "M14 46 C8 14 52 2 58 30 V48 C54 40 54 30 50 24 C40 20 26 22 20 30 C18 36 18 42 14 46 Z",
  bald: "",
  mohawk: "M32 2 L40 2 L41 22 L31 22 Z",
};

/** Simple head-and-shoulders portrait drawn from the same colours as the 3D player. */
export function Portrait({ skin, hair, hairStyle, shirt, trim, size = 56 }: { skin: string; hair: string; hairStyle: HairStyle; shirt: string; trim: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 72 72" aria-hidden className="portrait">
      <path d="M6 72 C8 56 20 50 36 50 C52 50 64 56 66 72 Z" fill={shirt} />
      <path d="M28 51 C30 56 42 56 44 51" fill="none" stroke={trim} strokeWidth="3.5" />
      <rect x="31" y="40" width="10" height="12" rx="4" fill={skin} />
      <ellipse cx="36" cy="30" rx="17" ry="19" fill={skin} />
      <ellipse cx="19" cy="31" rx="3" ry="4.5" fill={skin} />
      <ellipse cx="53" cy="31" rx="3" ry="4.5" fill={skin} />
      {HAIR_PATH[hairStyle] && <path d={HAIR_PATH[hairStyle]} fill={hair} transform={hairStyle === "mohawk" ? "" : "translate(0 0)"} />}
      <ellipse cx="29.5" cy="31" rx="2.2" ry="2.6" fill="#1b1410" />
      <ellipse cx="42.5" cy="31" rx="2.2" ry="2.6" fill="#1b1410" />
      <path d="M26 25.5 h7 M39 25.5 h7" stroke={hair === "#121212" ? "#121212" : hair} strokeWidth="2" strokeLinecap="round" />
      <path d="M31 40 C34 42.5 38 42.5 41 40" fill="none" stroke="#6b2a24" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Sparkles() {
  return (
    <svg className="sparkles" viewBox="0 0 100 100" aria-hidden>
      {[
        [12, 20, 3],
        [80, 14, 4],
        [88, 70, 2.5],
        [20, 80, 2],
        [60, 40, 1.8],
      ].map(([x, y, r], i) => (
        <path key={i} d={`M${x} ${y! - r! * 2} L${x! + r! * 0.5} ${y! - r! * 0.5} L${x! + r! * 2} ${y} L${x! + r! * 0.5} ${y! + r! * 0.5} L${x} ${y! + r! * 2} L${x! - r! * 0.5} ${y! + r! * 0.5} L${x! - r! * 2} ${y} L${x! - r! * 0.5} ${y! - r! * 0.5} Z`} fill="#fff" opacity="0.85" />
      ))}
    </svg>
  );
}

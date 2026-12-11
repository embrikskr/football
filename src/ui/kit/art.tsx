/** Small hand-drawn SVG illustrations used across the screens. All original artwork. */

import type { HairStyle } from "@/ui/mock/club";

/** Club mark: a quiet round badge with the short name and a thin ring in the club colour. */
export function Crest({ short, primary, size = 56 }: { short: string; primary: string; secondary?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="crest-svg">
      <circle cx="50" cy="50" r="46" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
      <circle cx="50" cy="50" r="38" fill="none" stroke={primary} strokeWidth="2.5" opacity="0.7" />
      <text x="50" y="58" textAnchor="middle" fontFamily="var(--font-display), sans-serif" fontWeight="600" fontSize="24" fill="#f2f3f5">
        {short}
      </text>
    </svg>
  );
}

/** Line-drawn cup. */
export function Trophy({ size = 120 }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 8h18v9a9 9 0 01-18 0V8z" />
      <path d="M15 11H9a5 5 0 005 7M33 11h6a5 5 0 01-5 7M24 26v7M17 40h14M19 40l1-7h8l1 7" />
    </svg>
  );
}

/** Flat shirt silhouette in the kit colours. */
export function Jersey({ shirt, trim, size = 90, number }: { shirt: string; trim: string; size?: number; number?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <path d="M32 10 L18 16 L4 34 L18 44 L24 38 V92 H76 V38 L82 44 L96 34 L82 16 L68 10 C64 18 56 22 50 22 C44 22 36 18 32 10 Z" fill={shirt} />
      <path d="M32 10 C36 18 44 22 50 22 C56 22 64 18 68 10" fill="none" stroke={trim} strokeWidth="4" />
      {number !== undefined && (
        <text x="50" y="62" textAnchor="middle" fontFamily="var(--font-display), sans-serif" fontWeight="600" fontSize="24" fill={trim}>
          {number}
        </text>
      )}
    </svg>
  );
}

export function Ball({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <circle cx="20" cy="20" r="16" />
      <path d="M20 13l6 4.4-2.3 7h-7.4L14 17.4z" />
      <path d="M20 13V4.5M26 17.4l8-2.6M23.7 24.4l4.8 6.6M16.3 24.4l-4.8 6.6M14 17.4l-8-2.6" />
    </svg>
  );
}

export function Medal({ size = 48 }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
      <path d="M16 4l6 14M32 4l-6 14" />
      <circle cx="24" cy="30" r="11" />
      <circle cx="24" cy="30" r="6" />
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
  return null;
}

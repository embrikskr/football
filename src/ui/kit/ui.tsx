"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Small quiet label. `tilt` is accepted for older call sites and ignored. */
export function Sticker({ children, tone = "white", className = "" }: { children: ReactNode; tone?: "white" | "lime" | "ink" | "coral" | "gold"; tilt?: number; className?: string }) {
  return (
    <span className={`sticker sticker--${tone} ${className}`}>
      {children}
    </span>
  );
}

export function Panel({ eyebrow, title, action, children, className = "" }: { eyebrow?: string; title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(eyebrow || title || action) && (
        <header className="panel__head">
          <div>
            {eyebrow && <span className="eyebrow">{eyebrow}</span>}
            {title && <h2 className="panel__title">{title}</h2>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function tierOf(skill: number): "bronse" | "solv" | "gull" | "elite" {
  if (skill >= 90) return "elite";
  if (skill >= 75) return "gull";
  if (skill >= 60) return "solv";
  return "bronse";
}

export function SkillBadge({ value, size = "m" }: { value: number; size?: "s" | "m" | "l" }) {
  return (
    <span className={`skill skill--${tierOf(value)} skill--${size}`} title={`Ferdighet ${value}`}>
      {value}
    </span>
  );
}

export function FormBar({ value }: { value: number }) {
  return (
    <span className="formbar" title={`Form ${value} %`}>
      <span style={{ width: `${value}%` }} className={value < 60 ? "is-low" : value < 80 ? "is-mid" : ""} />
    </span>
  );
}

export function AttrBar({ label, value, hl = false }: { label: string; value: number; hl?: boolean }) {
  return (
    <div className={`attr${hl ? " attr--hl" : ""}`}>
      <span className="attr__label">{label}</span>
      <span className="attr__track">
        <span className={`attr__fill attr__fill--${tierOf(value)}`} style={{ width: `${((value - 0) / 99) * 100}%` }} />
      </span>
      <span className="attr__value">{value}</span>
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, labels }: { options: readonly T[]; value: T; onChange: (v: T) => void; labels?: Record<T, string> }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button key={o} role="radio" aria-checked={value === o} className={value === o ? "is-on" : ""} onClick={() => onChange(o)}>
          {labels?.[o] ?? o}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button className={`toggle${on ? " is-on" : ""}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

export function Slider({ value, onChange, min = 0, max = 100, left, right }: { value: number; onChange: (v: number) => void; min?: number; max?: number; left: string; right: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="slider">
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ ["--pct" as string]: `${pct}%` }} />
      <div className="slider__labels">
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </div>
  );
}

/** Ticks once a second after mount. Null on the server so markup matches. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export const nf = new Intl.NumberFormat("nb-NO");

export function Coins({ value }: { value: number }) {
  return (
    <span className="coins">
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="10" fill="#ffd54a" stroke="#0b1230" strokeWidth="2" />
        <path d="M9 9.5h4.5a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3H15M12 7.5v1.5M12 15v1.5" stroke="#0b1230" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
      {nf.format(value)}
    </span>
  );
}

export function AiBadge() {
  return (
    <span className="ai-badge" title="KI-klubb. Kan ikke vinne pengepremier.">
      KI
    </span>
  );
}

"use client";

import { useMemo, useState } from "react";
import { icons } from "@/ui/hub/icons";
import { auctions as initial, club, POS_LABEL, valueFor, wageFor, type Auction, type Pos } from "@/ui/mock/club";
import { Portrait } from "@/ui/kit/art";
import { AiBadge, Coins, nf, Panel, SkillBadge, Sticker, tierOf, useNow } from "@/ui/kit/ui";
import "./marked.css";

const FILTERS: (Pos | "alle")[] = ["alle", "K", "FO", "MB", "SP"];
const SHIRTS: Record<string, string> = { "Fritt marked": "#64748b", "Granheim FK": "#2f9e44", "Havbris SK": "#16a3a3", "Tindvik IL": "#ec4899", "Lysøy BK": "#f5b81c" };

function left(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}t ${String(m).padStart(2, "0")}m` : `${m}m ${String(sec).padStart(2, "0")}s`;
}

function AuctionCard({ a, endsAt, now, onBid }: { a: Auction; endsAt: number; now: number; onBid: (amount: number) => void }) {
  const [open, setOpen] = useState(false);
  const step = a.bid < 20_000 ? 1_000 : 2_500;
  const [amount, setAmount] = useState(a.bid + step);
  const remaining = endsAt - now;
  const urgent = remaining < 60 * 60 * 1000;
  const tier = tierOf(a.skill);
  return (
    <article className={`auc auc--${tier}${a.myBid ? " is-mine" : ""} rise`}>
      <div className="auc__top">
        <div className="tex-halftone" />
        <Portrait skin={a.skin} hair={a.hair} hairStyle={a.hairStyle} shirt={SHIRTS[a.seller] ?? "#475569"} trim="#ffffff" size={96} />
        <SkillBadge value={a.skill} size="m" />
        {a.myBid && (
          <Sticker tone="lime" tilt={4} className="auc__lead">
            Du leder
          </Sticker>
        )}
      </div>
      <div className="auc__body">
        <h3 className="display display--m">{a.name}</h3>
        <span className="auc__meta">
          {POS_LABEL[a.pos]} · {a.age} år
        </span>
        <span className="auc__seller">
          {a.free ? "Fritt marked" : a.seller} {a.sellerAi && <AiBadge />}
        </span>
        <div className="auc__bid">
          <div>
            <small>Høyeste bud · {a.bids}</small>
            <Coins value={a.bid} />
          </div>
          <div className={`auc__time${urgent ? " is-urgent" : ""}`}>
            {icons.clock}
            <span suppressHydrationWarning>{now ? left(remaining) : "–"}</span>
          </div>
        </div>
        <div className="auc__facts">
          <span>
            Verdi <Coins value={valueFor(a.skill, a.age)} />
          </span>
          <span>
            Lønn <Coins value={wageFor(a.skill)} />
          </span>
        </div>
        {open ? (
          <div className="bidbox">
            <button className="btn btn--ghost btn--s" onClick={() => setAmount(Math.max(a.bid + step, amount - step))}>
              −
            </button>
            <span className="bidbox__amt">
              <Coins value={amount} />
            </span>
            <button className="btn btn--ghost btn--s" onClick={() => setAmount(amount + step)}>
              +
            </button>
            <button
              className="btn btn--lime btn--s"
              disabled={amount > club.cash}
              onClick={() => {
                onBid(amount);
                setOpen(false);
              }}
            >
              By
            </button>
          </div>
        ) : (
          <button className="btn btn--white btn--block" onClick={() => setOpen(true)}>
            {icons.gavel} Legg inn bud
          </button>
        )}
      </div>
    </article>
  );
}

export function MarkedScreen() {
  const nowDate = useNow();
  const [mountedAt] = useState(() => Date.now());
  const [filter, setFilter] = useState<Pos | "alle">("alle");
  const [sort, setSort] = useState<"tid" | "ferdighet" | "pris">("tid");
  const [list, setList] = useState(initial);
  const [toast, setToast] = useState<string | null>(null);
  const now = nowDate?.getTime() ?? 0;

  const shown = useMemo(() => {
    const l = list.filter((a) => filter === "alle" || a.pos === filter);
    return [...l].sort((a, b) => (sort === "tid" ? a.minutesLeft - b.minutesLeft : sort === "ferdighet" ? b.skill - a.skill : a.bid - b.bid));
  }, [list, filter, sort]);
  const myBids = list.filter((a) => a.myBid);
  const committed = myBids.reduce((s, a) => s + a.bid, 0);

  return (
    <main className="page marked">
      <div className="page__head">
        <div>
          <span className="eyebrow">Auksjon i 24 timer · Kun spillpenger</span>
          <h1 className="display">Overgangsmarked</h1>
        </div>
        <div className="stat-row marked__money">
          <div className="stat">
            <b>
              <Coins value={club.cash} />
            </b>
            <small>I kassa</small>
          </div>
          <div className="stat">
            <b>
              <Coins value={committed} />
            </b>
            <small>Bundet i bud</small>
          </div>
          <div className="stat">
            <b>
              <Coins value={club.income - 128_500} />
            </b>
            <small>Lønnsrom</small>
          </div>
        </div>
      </div>

      <div className="marked__bar">
        <div className="filters">
          {FILTERS.map((f) => (
            <button key={f} className={`fchip${filter === f ? " is-on" : ""}`} onClick={() => setFilter(f)}>
              {f === "alle" ? "Alle" : POS_LABEL[f]}
              <i>{f === "alle" ? list.length : list.filter((a) => a.pos === f).length}</i>
            </button>
          ))}
        </div>
        <label className="sortby">
          <span className="muted small">Sorter</span>
          <select className="select" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="tid">Slutter først</option>
            <option value="ferdighet">Høyest ferdighet</option>
            <option value="pris">Lavest bud</option>
          </select>
        </label>
      </div>

      <div className="marked__layout">
        <div className="auc-grid">
          {shown.map((a) => (
            <AuctionCard
              key={a.id}
              a={a}
              now={now}
              endsAt={mountedAt + a.minutesLeft * 60_000}
              onBid={(amount) => {
                setList(list.map((x) => (x.id === a.id ? { ...x, bid: amount, bids: x.bids + 1, myBid: true } : x)));
                setToast(`Bud på ${nf.format(amount)} sendt for ${a.name}. Serveren bekrefter budet.`);
                setTimeout(() => setToast(null), 3000);
              }}
            />
          ))}
        </div>
        <div className="marked__side">
          <Panel eyebrow="Aktive" title="Dine bud">
            {myBids.length === 0 ? (
              <p className="muted">Ingen bud ennå.</p>
            ) : (
              myBids.map((a) => (
                <div key={a.id} className="mybid">
                  <SkillBadge value={a.skill} size="s" />
                  <span>
                    <b>{a.name}</b>
                    <small>{POS_LABEL[a.pos]}</small>
                  </span>
                  <Coins value={a.bid} />
                </div>
              ))
            )}
          </Panel>
          <Panel eyebrow="Regler" title="Slik virker markedet">
            <ul className="rules-list">
              <li>Høyeste bud når auksjonen stenger vinner spilleren.</li>
              <li>Minstepris er rundt halvparten av beregnet verdi.</li>
              <li>10 % gebyr ved salg og 5 % signeringsbonus ved kjøp.</li>
              <li>En kjøpt spiller kan ikke selges igjen før etter 7 dager.</li>
              <li>KI-klubber byr og selger til fornuftige priser.</li>
            </ul>
          </Panel>
          <button className="btn btn--ghost btn--block">{icons.gavel} Selg en spiller</button>
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { icons } from "@/ui/hub/icons";
import { Portrait } from "@/ui/kit/art";
import { AiBadge, Coins, nf, Panel, SkillBadge, Sticker, tierOf } from "@/ui/kit/ui";
import { incomeFor, valueFor, wageBill, wageFor } from "@/game/economy";
import { club as clubOf, myClub } from "@/game/league";
import { checkBid, committed as committedOf, minRaise, placeBid } from "@/game/market";
import { POS_LABEL } from "@/game/players";
import type { Auction, Pos, World } from "@/game/types";
import { useWorld } from "@/ui/state/world";
import "./marked.css";

const FILTERS: (Pos | "alle")[] = ["alle", "K", "FO", "MB", "SP"];

function ends(w: World, a: Auction): string {
  const n = a.endsAfterRound - w.round;
  if (n <= 0) return "Etter neste kampdag";
  return `Om ${n + 1} kampdager`;
}

function AuctionCard({ a, world, onBid }: { a: Auction; world: World; onBid: (amount: number) => void }) {
  const [open, setOpen] = useState(false);
  const min = a.bids === 0 ? a.minPrice : a.bid + minRaise(a.bid);
  const step = minRaise(Math.max(a.bid, min));
  const [amount, setAmount] = useState(min);
  const p = a.player;
  const tier = tierOf(p.skill);
  const mine = a.leader === world.myId;
  const selling = a.sellerId === world.myId;
  const outbid = !mine && a.leader && a.leader !== world.myId && a.bids > 1;
  const leaderName = a.leader && a.leader !== world.myId ? world.clubs.find((c) => c.id === a.leader)?.name : null;
  const check = checkBid(world, a.id, Math.max(amount, min));
  return (
    <article className={`auc auc--${tier}${mine ? " is-mine" : ""} rise`}>
      <div className="auc__top">
        <div className="tex-halftone" />
        <Portrait skin={p.skin} hair={p.hair} hairStyle={p.hairStyle} shirt={selling ? "#5b7bb3" : "#475569"} trim="#ffffff" size={96} />
        <SkillBadge value={p.skill} size="m" />
        {mine && (
          <Sticker tone="lime" tilt={4} className="auc__lead">
            Du leder
          </Sticker>
        )}
        {selling && (
          <Sticker tone="white" tilt={4} className="auc__lead">
            Ditt salg
          </Sticker>
        )}
      </div>
      <div className="auc__body">
        <h3 className="display display--m">{p.name}</h3>
        <span className="auc__meta">
          {POS_LABEL[p.pos]} · {p.age} år
        </span>
        <span className="auc__seller">{a.seller}</span>
        <div className="auc__bid">
          <div>
            <small>
              {a.bids === 0 ? "Minstepris" : `Høyeste bud · ${a.bids}`}
              {leaderName ? ` · ${leaderName}` : ""}
            </small>
            <Coins value={a.bid} />
          </div>
          <div className="auc__time">
            {icons.clock}
            <span>{ends(world, a)}</span>
          </div>
        </div>
        <div className="auc__facts">
          <span>
            Verdi <Coins value={valueFor(p.skill, p.age)} />
          </span>
          <span>
            Lønn <Coins value={wageFor(p.skill)} />
          </span>
        </div>
        {outbid && leaderName && <p className="auc__warn">{leaderName} (KI) leder. By igjen for å ta ledelsen.</p>}
        {selling ? (
          <p className="muted small">Selges til høyeste KI-bud over minsteprisen når auksjonen stenger.</p>
        ) : open ? (
          <>
            <div className="bidbox">
              <button className="btn btn--ghost btn--s" onClick={() => setAmount(Math.max(min, amount - step))}>
                −
              </button>
              <span className="bidbox__amt">
                <Coins value={Math.max(amount, min)} />
              </span>
              <button className="btn btn--ghost btn--s" onClick={() => setAmount(Math.max(amount, min) + step)}>
                +
              </button>
              <button
                className="btn btn--lime btn--s"
                disabled={!check.ok}
                onClick={() => {
                  onBid(Math.max(amount, min));
                  setOpen(false);
                }}
              >
                By
              </button>
            </div>
            {!check.ok && <p className="auc__warn">{check.reason}</p>}
          </>
        ) : (
          <button className="btn btn--white btn--block" disabled={mine} onClick={() => (setAmount(min), setOpen(true))}>
            {icons.gavel} {mine ? "Du leder" : "Legg inn bud"}
          </button>
        )}
      </div>
    </article>
  );
}

export function MarkedScreen() {
  const { world, setWorld } = useWorld();
  const [filter, setFilter] = useState<Pos | "alle">("alle");
  const [sort, setSort] = useState<"tid" | "ferdighet" | "pris">("tid");
  const [toast, setToast] = useState<string | null>(null);
  const list = world.auctions;
  const me = myClub(world);
  const say = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3200);
  };

  const shown = useMemo(() => {
    const l = list.filter((a) => filter === "alle" || a.player.pos === filter);
    return [...l].sort((a, b) => (sort === "tid" ? a.endsAfterRound - b.endsAfterRound : sort === "ferdighet" ? b.player.skill - a.player.skill : a.bid - b.bid));
  }, [list, filter, sort]);
  const myBids = list.filter((a) => a.leader === world.myId || a.sellerId === world.myId);
  const committed = committedOf(world);
  const room = incomeFor(world.division) - wageBill(me.players.map((p) => p.skill));

  return (
    <main className="page marked">
      <div className="page__head">
        <div>
          <span className="eyebrow">Auksjon i 24 timer · Kun spillpenger</span>
          <h1 className="display">Overgangsmarked</h1>
          <p>I testversjonen stenger en auksjon etter neste kampdag. KI-klubber svarer med en gang hvis de vil betale mer enn deg.</p>
        </div>
        <div className="stat-row marked__money">
          <div className="stat">
            <b>
              <Coins value={world.cash} />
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
              <Coins value={room} />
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
              <i>{f === "alle" ? list.length : list.filter((a) => a.player.pos === f).length}</i>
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
          {shown.length === 0 && <p className="muted">Ingen spillere på markedet akkurat nå. Nye frie spillere kommer etter hver kampdag.</p>}
          {shown.map((a) => (
            <AuctionCard
              key={a.id}
              a={a}
              world={world}
              onBid={(amount) => {
                const r = placeBid(world, a.id, amount);
                if (!r.check.ok) return say(r.check.reason ?? "Budet ble ikke godtatt.");
                setWorld(r.world);
                const lead = r.world.auctions.find((x) => x.id === a.id)!;
                if (r.outbid) say(`${clubOf(r.world, lead.leader!).name} (KI) svarte med ${nf.format(lead.bid)}.`);
                else say(`Du leder med ${nf.format(amount)} for ${a.player.name}.`);
              }}
            />
          ))}
        </div>
        <div className="marked__side">
          <Panel eyebrow="Aktive" title="Dine bud og salg">
            {myBids.length === 0 ? (
              <p className="muted">Ingen bud ennå.</p>
            ) : (
              myBids.map((a) => (
                <div key={a.id} className="mybid">
                  <SkillBadge value={a.player.skill} size="s" />
                  <span>
                    <b>{a.player.name}</b>
                    <small>{a.sellerId === world.myId ? "Til salgs" : "Du leder"}</small>
                  </span>
                  <Coins value={a.bid} />
                </div>
              ))
            )}
          </Panel>
          <Panel eyebrow="Regler" title="Slik virker markedet">
            <ul className="rules-list">
              <li>Høyeste bud når auksjonen stenger vinner spilleren.</li>
              <li>Minstepris er halvparten av beregnet verdi.</li>
              <li>10 % gebyr ved salg og 5 % signeringsbonus ved kjøp.</li>
              <li>Stallen har plass til 10. Selg før du kjøper når den er full.</li>
              <li>Lønna kan ikke passere inntekten.</li>
              <li>Kjøpt i de siste fire rundene: spiller først liga neste sesong.</li>
            </ul>
          </Panel>
          <Link href="/stall" className="btn btn--ghost btn--block">
            {icons.gavel} Selg en spiller
          </Link>
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}

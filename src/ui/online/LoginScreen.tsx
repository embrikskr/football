"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { myClub } from "@/game/league";
import { Crest } from "@/ui/kit/art";
import { Panel } from "@/ui/kit/ui";
import { useWorld } from "@/ui/state/world";
import { api, onlineAvailable, supabase, type PausedInfo } from "./api";
import { kickoffLabel } from "./time";
import "./online.css";

const COLORS = ["#2f5fd0", "#d6263a", "#2f9e44", "#f5b81c", "#16a3a3", "#8a4fff", "#e9ebee", "#1f2937"];

/** Sign in with an e-mail link, then found a club in an online league. */
export function LoginScreen() {
  const { world, online, account, reloadAccount } = useWorld();

  if (!onlineAvailable()) {
    return (
      <main className="page login">
        <Panel title="Online er ikke satt opp" className="login__card">
          <p className="muted">Denne versjonen mangler serveradressen. Du kan fortsatt spille treningsligaen.</p>
        </Panel>
      </main>
    );
  }
  if (online) return <Signed />;
  if (account?.paused) return <PausedClub info={account.paused} onDone={reloadAccount} />;
  if (account?.needsClub) return <NewClub onDone={reloadAccount} />;
  return <EmailStep hasLocal={world.round > 0} />;
}

function EmailStep({ hasLocal }: { hasLocal: boolean }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const send = async () => {
    const sb = supabase();
    if (!sb) return;
    setState("sending");
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/logg-inn` } });
    if (error) {
      setState("error");
      setMsg(error.message.includes("rate") ? "For mange forsøk. Vent litt og prøv igjen." : "Kunne ikke sende e-post. Sjekk adressen.");
    } else setState("sent");
  };
  return (
    <main className="page login">
      <Panel eyebrow="Online liga" title="Logg inn" className="login__card rise">
        {state === "sent" ? (
          <>
            <p>Vi har sendt en lenke til {email}. Åpne den i denne nettleseren, så er du inne.</p>
            <p className="muted small">Ingen e-post? Se i søppelpost, eller prøv igjen om et minutt.</p>
            <button className="btn btn--ghost btn--s" onClick={() => setState("idle")}>
              Bruk en annen adresse
            </button>
          </>
        ) : (
          <form
            className="login__form"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <p className="muted">I en online liga spiller du mot andre managere. Kampene starter på faste tider, og alle ser den samme kampen direkte.</p>
            <label className="field">
              <span>E-post</span>
              <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="deg@eksempel.no" />
            </label>
            {state === "error" && <p className="login__err">{msg}</p>}
            <button className="btn btn--lime" disabled={state === "sending"}>
              {state === "sending" ? "Sender …" : "Send innloggingslenke"}
            </button>
            <p className="muted small">Ingen passord. Du får en lenke på e-post hver gang du logger inn på en ny enhet.</p>
          </form>
        )}
      </Panel>
      {hasLocal && <p className="muted small login__foot">Treningsligaen din i denne nettleseren blir liggende. Du kan gå tilbake til den ved å logge ut.</p>}
    </main>
  );
}

function NewClub({ onDone }: { onDone: () => Promise<void> }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [short, setShort] = useState("");
  const [color, setColor] = useState(COLORS[0]!);
  const [mode, setMode] = useState<"test" | "normal">("test");
  const [manager, setManager] = useState("");
  const [how, setHow] = useState<"new" | "join">("new");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const auto = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();
  const create = async () => {
    setBusy(true);
    setErr("");
    try {
      if (how === "join") await api.join(code.trim(), manager.trim());
      else await api.create({ name: name.trim(), short: (short || auto).trim(), color, mode, managerName: manager.trim() });
      await onDone();
      router.push("/");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <main className="page login">
      <Panel eyebrow="Steg 2 av 2" title={how === "new" ? "Start klubben din" : "Bli med i en klubb"} className="login__card rise">
        <form
          className="login__form"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <div className="modes">
            <button type="button" className={`mode${how === "new" ? " is-on" : ""}`} onClick={() => setHow("new")}>
              <b>Ny klubb</b>
              <small>Du blir eier og kan invitere andre.</small>
            </button>
            <button type="button" className={`mode${how === "join" ? " is-on" : ""}`} onClick={() => setHow("join")}>
              <b>Har en kode</b>
              <small>Bli med i en venns klubb med invitasjonskoden.</small>
            </button>
          </div>
          <label className="field">
            <span>Ditt navn i klubben</span>
            <input className="input" maxLength={20} value={manager} onChange={(e) => setManager(e.target.value)} placeholder="Fornavn" />
          </label>
          {how === "join" ? (
            <>
              <label className="field">
                <span>Invitasjonskode</span>
                <input className="input input--code" required maxLength={9} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD2345" />
              </label>
              {err && <p className="login__err">{err}</p>}
              <button className="btn btn--lime" disabled={busy || code.trim().length < 8}>
                {busy ? "Blir med …" : "Bli med"}
              </button>
              <p className="muted small">Eieren lager koden under Profil. Koden kan brukes én gang og gir deg rollen eieren valgte.</p>
            </>
          ) : (
          <>
          <div className="login__crest">
            <Crest short={short || auto || "?"} primary={color} secondary="#ffffff" size={64} />
          </div>
          <label className="field">
            <span>Klubbnavn</span>
            <input className="input" required minLength={3} maxLength={28} value={name} onChange={(e) => setName(e.target.value)} placeholder="Fjordby IL" />
          </label>
          <label className="field">
            <span>Forkortelse</span>
            <input className="input input--short" maxLength={4} value={short} onChange={(e) => setShort(e.target.value.toUpperCase())} placeholder={auto || "FIL"} />
          </label>
          <div className="field">
            <span>Farge</span>
            <div className="swatches">
              {COLORS.map((c) => (
                <button type="button" key={c} className={`swatch${c === color ? " is-on" : ""}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
              ))}
            </div>
          </div>
          <div className="field">
            <span>Liga</span>
            <div className="modes">
              <button type="button" className={`mode${mode === "test" ? " is-on" : ""}`} onClick={() => setMode("test")}>
                <b>Testliga</b>
                <small>Ny runde hvert 10. minutt. Hele sesongen på tre timer.</small>
              </button>
              <button type="button" className={`mode${mode === "normal" ? " is-on" : ""}`} onClick={() => setMode("normal")}>
                <b>Vanlig liga</b>
                <small>Avspark kl. 19:00 mandag til fredag.</small>
              </button>
            </div>
          </div>
          {err && <p className="login__err">{err}</p>}
          <button className="btn btn--lime" disabled={busy || name.trim().length < 3}>
            {busy ? "Oppretter …" : "Opprett klubb"}
          </button>
          <p className="muted small">Du får en stall på ti spillere og 60 000 i kassa, i divisjon 5. Ledige plasser i ligaen fylles av KI-klubber.</p>
          </>
          )}
        </form>
      </Panel>
    </main>
  );
}

function PausedClub({ info, onDone }: { info: PausedInfo; onDone: () => Promise<void> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const back = async () => {
    setBusy(true);
    try {
      await api.resume();
      await onDone();
      router.push("/");
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <main className="page login">
      <Panel eyebrow={info.reason === "inactive" ? "Satt på pause etter 30 dager uten innlogging" : "Klubben står over en sesong"} title={info.name} className="login__card rise">
        <div className="login__crest">
          <Crest short={info.short} primary={info.color} secondary="#ffffff" size={64} />
        </div>
        <p>
          Klubben er fryst: ingen kamper, aldring, lønn eller marked. {info.division === info.wasDivision ? `Plassen i divisjon ${info.division} holdes.` : `Klubben starter i divisjon ${info.division} når den kommer tilbake (var i divisjon ${info.wasDivision}).`}
        </p>
        {info.owner ? (
          <>
            {err && <p className="login__err">{err}</p>}
            <button className="btn btn--lime" disabled={busy} onClick={() => void back()}>
              {busy ? "Henter klubben …" : "Kom tilbake nå"}
            </button>
            <p className="muted small">Klubben går inn i neste liga som ikke har startet, i stedet for en KI-klubb.</p>
          </>
        ) : (
          <p className="muted small">Eieren henter klubben tilbake.</p>
        )}
      </Panel>
    </main>
  );
}

function Signed() {
  const { world, online } = useWorld();
  const me = myClub(world);
  const next = online!.league.kickoffs[world.round];
  return (
    <main className="page login">
      <Panel eyebrow={online!.email} title={me.name} className="login__card rise">
        <div className="login__crest">
          <Crest short={me.short} primary={me.color} secondary="#ffffff" size={64} />
        </div>
        <p>
          Divisjon {world.division} · {online!.league.mode === "test" ? "testliga" : "vanlig liga"} · sesong {world.season}
        </p>
        {next && <p className="muted">Neste avspark: {kickoffLabel(next)}</p>}
        <div className="row">
          <Link href="/" className="btn btn--lime btn--s">
            Til klubben
          </Link>
          <button className="btn btn--ghost btn--s" onClick={() => void online!.signOut()}>
            Logg ut
          </button>
        </div>
      </Panel>
    </main>
  );
}

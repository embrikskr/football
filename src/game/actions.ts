/**
 * Everything a manager can change, as plain data. The same reducer runs in
 * the browser (local test game) and on the server (online league), so the
 * rules are checked in one place.
 */
import type { Tactics } from "@/engine/types";
import { canList, listPlayer, placeBid } from "./market";
import { cleanOrders } from "./orders";
import { rewardById } from "./pass";
import { setRole } from "./players";
import { FOCUS_LABEL, focusOptions, INTENSITIES, INTENSITY_LABEL } from "./training";
import { book, type Facility, type Focus, type Intensity, type SquadRole, type TacticRule, type World } from "./types";
import { BUILD_ROUNDS, canBuild, FACILITY_LABEL, facilitiesOf, nextLevel } from "./economy";

export type Action =
  | { type: "saveTactics"; tactics: Tactics; rules: TacticRule[]; captain: string }
  | { type: "setRole"; playerId: string; role: SquadRole }
  | { type: "listPlayer"; playerId: string }
  | { type: "bid"; auctionId: string; amount: number }
  | { type: "setTraining"; intensity: Intensity }
  | { type: "setFocus"; playerId: string; focus: Focus }
  | { type: "build"; kind: Facility }
  | { type: "equip"; slot: "kit" | "badge"; rewardId: string | null };

export interface ActionResult {
  world: World;
  ok: boolean;
  message?: string;
}

const RULE_LIMIT = 8;

export function applyAction(w: World, a: Action): ActionResult {
  const me = w.clubs.find((c) => c.id === w.myId);
  if (!me) return { world: w, ok: false, message: "Ukjent klubb." };
  switch (a.type) {
    case "saveTactics": {
      const shooter = a.tactics.shooter && me.players.some((p) => p.id === a.tactics.shooter && p.pos !== "K") ? a.tactics.shooter : undefined;
      const sub = Math.max(0, Math.min(80, Math.round(a.tactics.subAtEnergy)));
      const next = structuredClone(w);
      const c = next.clubs.find((x) => x.id === next.myId)!;
      c.tactics = {
        formation: a.tactics.formation,
        press: a.tactics.press,
        style: a.tactics.style,
        tempo: a.tactics.tempo,
        subAtEnergy: sub,
        ...(shooter ? { shooter } : {}),
      };
      const orders = cleanOrders(a.tactics.orders, me.players.filter((p) => p.pos !== "K").map((p) => p.id));
      if (Object.keys(orders).length > 0) c.tactics.orders = orders;
      c.rules = a.rules.slice(0, RULE_LIMIT).map((r) => ({ id: String(r.id).slice(0, 40), when: r.when, then: r.then, on: !!r.on }));
      c.players = c.players.map((p) => ({ ...p, captain: p.id === a.captain }));
      return { world: next, ok: true, message: "Taktikken er lagret." };
    }
    case "setRole": {
      const p = me.players.find((x) => x.id === a.playerId);
      if (!p) return { world: w, ok: false, message: "Ukjent spiller." };
      if (a.role === "start" && (p.eligibleFromRound ?? 0) > w.round) return { world: w, ok: false, message: "Spilleren kan ikke spille liga før neste sesong." };
      const next = structuredClone(w);
      const c = next.clubs.find((x) => x.id === next.myId)!;
      c.players = setRole(c.players, a.playerId, a.role);
      const msg = a.role === "start" ? `${p.name} starter neste kamp.` : a.role === "bench" ? `${p.name} er på benken.` : `${p.name} hviler som reserve.`;
      return { world: next, ok: true, message: msg };
    }
    case "listPlayer": {
      const ok = canList(w, a.playerId);
      if (!ok.ok) return { world: w, ok: false, message: ok.reason };
      const p = me.players.find((x) => x.id === a.playerId)!;
      return { world: listPlayer(w, a.playerId), ok: true, message: `${p.name} er lagt ut på auksjon. Den avsluttes etter neste kampdag.` };
    }
    case "setTraining": {
      if (!INTENSITIES.includes(a.intensity)) return { world: w, ok: false, message: "Ukjent treningsmengde." };
      const next = structuredClone(w);
      next.clubs.find((x) => x.id === next.myId)!.training = { intensity: a.intensity };
      return { world: next, ok: true, message: `Treningen er satt til ${INTENSITY_LABEL[a.intensity].toLowerCase()}.` };
    }
    case "setFocus": {
      const p = me.players.find((x) => x.id === a.playerId);
      if (!p) return { world: w, ok: false, message: "Ukjent spiller." };
      if (!focusOptions(p.pos).includes(a.focus)) return { world: w, ok: false, message: "Den treningen passer ikke for posisjonen." };
      const next = structuredClone(w);
      const c = next.clubs.find((x) => x.id === next.myId)!;
      c.players = c.players.map((x) => (x.id === a.playerId ? { ...x, focus: a.focus } : x));
      const first = p.name.split(" ")[0];
      return { world: next, ok: true, message: a.focus === "rest" ? `${first} hviler fra trening.` : `${first} trener ${FOCUS_LABEL[a.focus].toLowerCase()}.` };
    }
    case "build": {
      if (a.kind !== "stadium" && a.kind !== "training") return { world: w, ok: false, message: "Ukjent anlegg." };
      const ok = canBuild(w, w.myId, a.kind);
      if (!ok.ok) return { world: w, ok: false, message: ok.reason };
      const next = structuredClone(w);
      const c = next.clubs.find((x) => x.id === next.myId)!;
      const level = nextLevel(c, a.kind)!;
      book(next, c.id, "build", -level.cost, `${FACILITY_LABEL[a.kind]} nivå ${level.level}`);
      const readyAfterRound = Math.min(next.round + BUILD_ROUNDS - 1, 17);
      c.facilities = { ...facilitiesOf(c), project: { kind: a.kind, level: level.level, season: next.season, readyAfterRound } };
      return { world: next, ok: true, message: `${FACILITY_LABEL[a.kind]} nivå ${level.level} er påbegynt. Ferdig om ${BUILD_ROUNDS} kampdager.` };
    }
    case "equip": {
      if (a.slot !== "kit" && a.slot !== "badge") return { world: w, ok: false, message: "Ukjent plass." };
      const r = a.rewardId ? rewardById(a.rewardId) : null;
      if (a.rewardId && (!r || r.kind !== a.slot || !me.cosmetics?.owned?.includes(a.rewardId))) return { world: w, ok: false, message: "Klubben har ikke denne belønningen ennå." };
      const next = structuredClone(w);
      const c = next.clubs.find((x) => x.id === next.myId)!;
      const cos = { owned: c.cosmetics?.owned ?? [], ...(c.cosmetics?.kit ? { kit: c.cosmetics.kit } : {}), ...(c.cosmetics?.badge ? { badge: c.cosmetics.badge } : {}) };
      if (a.rewardId) cos[a.slot] = a.rewardId;
      else delete cos[a.slot];
      c.cosmetics = cos;
      return { world: next, ok: true, message: r ? `${r.name} er tatt i bruk.` : a.slot === "kit" ? "Tilbake til klubbens egen drakt." : "Merket er fjernet." };
    }
    case "bid": {
      const r = placeBid(w, a.auctionId, Math.round(a.amount));
      if (!r.check.ok) return { world: w, ok: false, message: r.check.reason };
      const lead = r.world.auctions.find((x) => x.id === a.auctionId)!;
      const name = r.world.clubs.find((c) => c.id === lead.leader)?.name;
      return {
        world: r.world,
        ok: true,
        message: r.outbid ? `${name} (KI) svarte med ${lead.bid.toLocaleString("nb-NO")}.` : `Du leder med ${a.amount.toLocaleString("nb-NO")} for ${lead.player.name}.`,
      };
    }
  }
}

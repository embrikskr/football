import { createRng } from "@/engine/rng";
import { AUCTION_FEE, clubWages, MIN_PRICE_SHARE, SIGNING_BONUS, valueFor, wageFor, wageLimit } from "./economy";
import { book, clubCash, ROUNDS, SQUAD_MAX, type Auction, type News, type SquadPlayer, type World } from "./types";

/** Smallest raise over the current bid. */
export const minRaise = (bid: number) => Math.max(500, Math.round((bid * 0.05) / 500) * 500);

/** The most a computer club will pay for this player. Hidden from the manager. Fair prices, some spread. */
export function aiLimit(w: World, a: Auction): number {
  const rng = createRng(`${w.seed}/${a.id}/ai`);
  return Math.round((valueFor(a.player.skill, a.player.age) * (0.6 + rng.next() * 0.6)) / 500) * 500;
}

function aiBidder(w: World, a: Auction): string {
  const ai = w.clubs.filter((c) => c.ai && c.id !== a.sellerId);
  const rng = createRng(`${w.seed}/${a.id}/who`);
  return ai[rng.int(0, ai.length - 1)]?.id ?? "ai";
}

/** Money already promised in auctions the manager is leading, with signing bonus. */
export function committed(w: World, except?: string): number {
  return w.auctions.filter((a) => a.leader === w.myId && a.id !== except).reduce((s, a) => s + Math.round(a.bid * (1 + SIGNING_BONUS)), 0);
}

export interface BidCheck {
  ok: boolean;
  reason?: string;
  min: number;
}

export function checkBid(w: World, auctionId: string, amount: number): BidCheck {
  const a = w.auctions.find((x) => x.id === auctionId);
  if (!a) return { ok: false, reason: "Auksjonen er avsluttet.", min: 0 };
  const min = a.bids === 0 ? a.minPrice : a.bid + minRaise(a.bid);
  const me = w.clubs.find((c) => c.id === w.myId)!;
  if (a.sellerId === w.myId) return { ok: false, reason: "Du kan ikke by på din egen spiller.", min };
  if (a.leader === w.myId) return { ok: false, reason: "Du leder allerede.", min };
  if (amount < min) return { ok: false, reason: `Budet må være minst ${min.toLocaleString("nb-NO")}.`, min };
  const leading = w.auctions.filter((x) => x.leader === w.myId).length;
  const leaving = w.auctions.filter((x) => x.sellerId === w.myId).length;
  if (me.players.length + leading - leaving >= SQUAD_MAX) return { ok: false, reason: "Stallen er full (10). Legg ut en spiller for salg først.", min };
  if (Math.round(amount * (1 + SIGNING_BONUS)) + committed(w, a.id) > clubCash(w, w.myId)) return { ok: false, reason: "Ikke nok penger. Husk 5 % signeringsbonus.", min };
  // A new player comes on the normal wage for his skill; wage demands stay with the old club.
  const wages = clubWages(me.players) + wageFor(a.player.skill);
  if (wages > wageLimit(me, w.division)) return { ok: false, reason: `Lønna til ${a.player.name} (${wageFor(a.player.skill).toLocaleString("nb-NO")}) gjør at lønn passerer inntekt.`, min };
  return { ok: true, min };
}

/**
 * Places a bid for the manager. If a computer club values the player higher,
 * it answers at once with the smallest raise, so the manager sees where the
 * price is heading.
 */
export function placeBid(w: World, auctionId: string, amount: number): { world: World; check: BidCheck; outbid: boolean } {
  const check = checkBid(w, auctionId, amount);
  if (!check.ok) return { world: w, check, outbid: false };
  const next: World = structuredClone(w);
  const a = next.auctions.find((x) => x.id === auctionId)!;
  a.bid = amount;
  a.bids++;
  a.leader = next.myId;
  let outbid = false;
  const raise = amount + minRaise(amount);
  if (aiLimit(next, a) >= raise) {
    a.bid = raise;
    a.bids++;
    a.leader = aiBidder(next, a);
    outbid = true;
  }
  return { world: next, check, outbid };
}

export function canList(w: World, playerId: string): { ok: boolean; reason?: string } {
  const me = w.clubs.find((c) => c.id === w.myId)!;
  const p = me.players.find((x) => x.id === playerId);
  if (!p) return { ok: false, reason: "Ukjent spiller." };
  if (w.auctions.some((a) => a.player.id === playerId)) return { ok: false, reason: "Spilleren er allerede lagt ut." };
  const leaving = w.auctions.filter((a) => a.sellerId === w.myId).length;
  if (me.players.length - leaving <= 8) return { ok: false, reason: "Du trenger minst 8 spillere: fem på banen og tre på benken." };
  if (p.pos === "K" && me.players.filter((x) => x.pos === "K").length <= 1) return { ok: false, reason: "Du kan ikke selge din eneste keeper." };
  const wait = resaleWait(w, p);
  if (wait > 0) return { ok: false, reason: `Kjøpt nylig. Kan selges om ${wait} ${wait === 1 ? "kampdag" : "kampdager"}.` };
  return { ok: true };
}

/** Match days a bought player must stay before he can be sold again (the design's "7 days"). */
export const RESALE_ROUNDS = 7;

/** Match days left before a bought player can be listed. Season breaks count as passed. */
export function resaleWait(w: Pick<World, "season" | "round">, p: Pick<SquadPlayer, "boughtAt">): number {
  if (!p.boughtAt || p.boughtAt.season !== w.season) return 0;
  return Math.max(0, p.boughtAt.round + RESALE_ROUNDS - w.round);
}

/** Puts one of the manager's players on a 24-hour auction (closes after the next match day). */
export function listPlayer(w: World, playerId: string): World {
  if (!canList(w, playerId).ok) return w;
  const next: World = structuredClone(w);
  const me = next.clubs.find((c) => c.id === next.myId)!;
  const p = me.players.find((x) => x.id === playerId)!;
  const minPrice = Math.round((valueFor(p.skill, p.age) * MIN_PRICE_SHARE) / 500) * 500;
  next.auctions.unshift({
    id: `a-${p.id}-s${next.season}-r${next.round}`,
    player: { ...p },
    seller: me.name,
    sellerId: me.id,
    minPrice,
    bid: minPrice,
    bids: 0,
    endsAfterRound: next.round,
  });
  return next;
}

/** Closes every auction whose time is up after `round` was played. Mutates `w`, returns news for the manager in `w.myId`. */
export function resolveAuctions(w: World, round: number): News[] {
  const news: News[] = [];
  const open: Auction[] = [];
  const human = (id?: string) => !!id && w.clubs.some((c) => c.id === id && !c.ai);
  for (const a of w.auctions) {
    if (a.endsAfterRound > round) {
      open.push(a);
      continue;
    }
    const seller = w.clubs.find((c) => c.id === a.sellerId);
    if (seller && !seller.ai) {
      // A human club sells: the best bid wins, a human bid first, otherwise the computer's limit.
      const limit = aiLimit(w, a);
      const buyerHuman = human(a.leader) && a.bids > 0 ? w.clubs.find((c) => c.id === a.leader) : undefined;
      const price = buyerHuman ? a.bid : limit >= a.minPrice ? Math.max(a.minPrice, Math.round((limit * 0.9) / 500) * 500) : 0;
      if (price > 0) {
        book(w, seller.id, "sale", Math.round(price * (1 - AUCTION_FEE)), a.player.name, round);
        seller.players = seller.players.filter((p) => p.id !== a.player.id);
        if (buyerHuman) joinClub(w, buyerHuman.id, a, round);
        const buyer = buyerHuman?.name ?? w.clubs.find((c) => c.id === aiBidder(w, a))?.name ?? "En KI-klubb";
        if (seller.id === w.myId) news.push({ id: `n-${a.id}`, kind: "marked", title: `${a.player.name} solgt for ${price.toLocaleString("nb-NO")}`, detail: `${buyer} kjøpte. 10 % auksjonsgebyr er trukket.` });
        if (buyerHuman?.id === w.myId) news.push(wonNews(a, round));
      } else if (seller.id === w.myId) {
        news.push({ id: `n-${a.id}`, kind: "marked", title: `Ingen bud på ${a.player.name}`, detail: "Spilleren blir i klubben." });
      }
      continue;
    }
    if (human(a.leader) && a.bids > 0) {
      joinClub(w, a.leader!, a, round);
      if (a.leader === w.myId) news.push(wonNews(a, round));
    } else if (a.bids > 0 && a.leader && w.auctions.length) {
      const winner = w.clubs.find((c) => c.id === a.leader)?.name ?? "En KI-klubb";
      news.push({ id: `n-${a.id}`, kind: "marked", title: `${a.player.name} gikk til ${winner}`, detail: `Vinnerbud ${a.bid.toLocaleString("nb-NO")}.` });
    }
  }
  w.auctions = open;
  return news.slice(0, 4);
}

function late(round: number) {
  return round >= ROUNDS - 4;
}

function wonNews(a: Auction, round: number): News {
  return { id: `n-${a.id}`, kind: "marked", title: `${a.player.name} er din!`, detail: `Kjøpt for ${a.bid.toLocaleString("nb-NO")} pluss 5 % signeringsbonus.${late(round) ? " Kjøpt sent, kan først spille liga neste sesong." : ""}` };
}

function joinClub(w: World, clubId: string, a: Auction, round: number) {
  const c = w.clubs.find((x) => x.id === clubId);
  if (!c) return;
  book(w, clubId, "purchase", -Math.round(a.bid * (1 + SIGNING_BONUS)), a.player.name, round);
  const shirt = Math.max(0, ...c.players.map((p) => p.shirt)) + 1;
  const { raise: _raise, ...player } = a.player;
  void _raise;
  // round + 1: the auction closes after `round` was played, so the next match day is the first one at the new club.
  c.players.push({ ...player, role: "reserve", shirt, form: 100, grades: [], goals: 0, assists: 0, games: 0, boughtAt: { season: w.season, round: round + 1 }, ...(late(round) ? { eligibleFromRound: ROUNDS } : {}) });
}

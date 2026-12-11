/**
 * Individual player instructions (Tactics.orders): labels for the interface and
 * the check used before an order is saved or sent to a live match. Pure data.
 */
import { LINES, SHOOT_HABITS, type Line, type PlayerOrder, type ShootHabit } from "@/engine/types";

export const LINE_LABEL: Record<Line, string> = { back: "Bli bak", normal: "Normal", forward: "Gå fram" };
export const SHOOT_LABEL: Record<ShootHabit, string> = { less: "Spill heller", normal: "Normal", more: "Skyt mer" };

export const LINE_NOTE: Record<Line, string> = {
  back: "Hjelper forsvaret og gir motstanderen færre kontringer, men gir mindre trykk framover.",
  normal: "Spiller rollen sin i formasjonen.",
  forward: "Mer trykk og flere skudd, men åpner rom bak og gir motstanderen kontringer. Sliter mer.",
};
export const SHOOT_NOTE: Record<ShootHabit, string> = {
  less: "Skyter bare fra gode sjanser. Lurt for spillere med lav avslutning.",
  normal: "Skyter når sjansen er der.",
  more: "Flere skudd, men dårligere sjanser. Lønner seg bare for de beste avslutterne.",
};
export const MARK_NOTE =
  "Følger én motspiller tett. Han får mindre ballen og spiller dårligere, men den som dekker er borte fra angrepet og sin egen sone. Gjelder bare når begge er på banen.";

/** Max players with orders. A team has four outfield players, plus some on the bench. */
const MAX_ORDERS = 10;

/**
 * Cleans orders from a client: only known keys and values, only our own
 * players, and a mark is a short id. Empty orders are dropped.
 */
export function cleanOrders(raw: unknown, ownIds: readonly string[]): Record<string, PlayerOrder> {
  const out: Record<string, PlayerOrder> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>).slice(0, 40)) {
    if (!ownIds.includes(id) || !v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const order: PlayerOrder = {};
    if (LINES.includes(o.line as Line) && o.line !== "normal") order.line = o.line as Line;
    if (SHOOT_HABITS.includes(o.shoot as ShootHabit) && o.shoot !== "normal") order.shoot = o.shoot as ShootHabit;
    if (typeof o.mark === "string" && o.mark.length > 0 && o.mark.length <= 60 && !ownIds.includes(o.mark)) order.mark = o.mark;
    if (Object.keys(order).length > 0) out[id] = order;
    if (Object.keys(out).length >= MAX_ORDERS) break;
  }
  return out;
}

/** Short summary for a player row, e.g. "Gå fram · dekker 9". */
export function orderSummary(o: PlayerOrder | undefined, markName?: (id: string) => string): string {
  if (!o) return "";
  const parts: string[] = [];
  if (o.line && o.line !== "normal") parts.push(LINE_LABEL[o.line]);
  if (o.shoot && o.shoot !== "normal") parts.push(SHOOT_LABEL[o.shoot]);
  if (o.mark) parts.push(`dekker ${markName ? markName(o.mark) : "motspiller"}`);
  return parts.join(" · ");
}

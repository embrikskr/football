import { describe, expect, it } from "vitest";
import { allTime } from "./career";
import { newWorld } from "./create";
import { ageClub, computeTable, finishRound, myClub, startNextSeason } from "./league";
import { playCupRound, cupDue } from "./cup";
import { ROUNDS, type World } from "./types";

function season(w: World): World {
  for (let g = 0; g < 40 && (w.round < ROUNDS || cupDue(w) >= 0); g++) w = cupDue(w) >= 0 ? playCupRound(w) : finishRound(w);
  return w;
}

describe("club history", () => {
  it("records each season and adds it to the all-time record", () => {
    let w = season(newWorld("career", "2026-12-07"));
    const row = computeTable(w).find((r) => r.me)!;
    const pos = computeTable(w).findIndex((r) => r.me) + 1;
    w = startNextSeason(w).world;
    const me = myClub(w);
    expect(me.career).toHaveLength(1);
    expect(me.career![0]).toMatchObject({ season: 1, division: 5, position: pos, w: row.w, d: row.d, l: row.l });
    expect(allTime(me).w).toBe(row.w);
    if (pos === 1) expect(me.honours?.some((h) => h.kind === "league")).toBe(true);
    // Division 5 to 4 is a promotion.
    if (pos <= 2) expect(me.honours?.some((h) => h.kind === "promotion")).toBe(true);
  });

  it("puts long-serving players in the hall of fame when they retire", () => {
    const me = myClub(newWorld("legend", "2026-12-07"));
    me.players[0] = { ...me.players[0]!, age: 34, career: { seasons: 4, games: 70, goals: 3 }, games: 18 };
    me.players[1] = { ...me.players[1]!, age: 34, career: { seasons: 0, games: 0, goals: 0 } };
    const { retired } = ageClub(me, "seed", 2, 5);
    expect(retired).toContain(me.legends![0]!.name);
    expect(me.legends).toHaveLength(1);
    expect(me.legends![0]).toMatchObject({ seasons: 5, games: 88 });
  });
});

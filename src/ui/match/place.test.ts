import { describe, expect, it } from "vitest";
import { ALL_PLACES, HOME_PLACE } from "@/content/places";
import { matchScene, placeOf, sceneFor, weatherFor } from "./place";

describe("places and weather", () => {
  it("every place is valid content: unique id, weather odds that add up to 1", () => {
    expect(new Set(ALL_PLACES.map((p) => p.id)).size).toBe(ALL_PLACES.length);
    for (const p of ALL_PLACES) {
      const sum = Object.values(p.weather).reduce((s, x) => s + x, 0);
      expect(sum).toBeCloseTo(1, 5);
      expect(p.fog.far).toBeGreaterThan(p.fog.near);
    }
  });

  it("is the same every time for the same match, and the manager plays at home in the own ground", () => {
    expect(matchScene("c3", "1/c3/c4")).toEqual(matchScene("c3", "1/c3/c4"));
    expect(placeOf("anything", true).id).toBe(HOME_PLACE);
    expect(sceneFor({ season: 2, myId: "me" }, "me", "c1").place.id).toBe(HOME_PLACE);
  });

  it("spreads clubs over the places and follows each place's weather odds", () => {
    const used = new Set(Array.from({ length: 60 }, (_, i) => placeOf(`club-${i}`).id));
    expect(used.size).toBe(ALL_PLACES.length);
    const coast = ALL_PLACES.find((p) => p.id === "kystbanen")!;
    const n = 4000;
    const rain = Array.from({ length: n }, (_, i) => weatherFor(coast, `m${i}`)).filter((w) => w === "rain").length / n;
    expect(rain).toBeGreaterThan(coast.weather.rain - 0.04);
    expect(rain).toBeLessThan(coast.weather.rain + 0.04);
  });
});

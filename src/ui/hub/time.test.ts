import { describe, expect, it } from "vitest";
import { countdown, dayLabel, nextKickoff } from "./time";

const WEEKDAYS = [1, 2, 3, 4, 5];

describe("nextKickoff", () => {
  it("picks today when kickoff is still ahead", () => {
    const now = new Date(2026, 11, 11, 15, 0); // Friday
    expect(nextKickoff(now, { hour: 19, minute: 0 }, WEEKDAYS)).toEqual(new Date(2026, 11, 11, 19, 0));
  });

  it("skips the weekend after Friday's kickoff", () => {
    const now = new Date(2026, 11, 11, 20, 0);
    expect(nextKickoff(now, { hour: 19, minute: 0 }, WEEKDAYS)).toEqual(new Date(2026, 11, 14, 19, 0));
  });
});

describe("labels", () => {
  it("names today, tomorrow and other days", () => {
    const now = new Date(2026, 11, 11, 15, 0);
    expect(dayLabel(now, new Date(2026, 11, 11, 19, 0))).toBe("I dag 19:00");
    expect(dayLabel(now, new Date(2026, 11, 12, 13, 0))).toBe("I morgen 13:00");
    expect(dayLabel(now, new Date(2026, 11, 14, 19, 0))).toBe("Mandag 19:00");
  });

  it("formats countdowns", () => {
    expect(countdown(((4 * 60 + 24) * 60 + 5) * 1000)).toBe("4t 24m 05s");
    expect(countdown(65_000)).toBe("1m 05s");
    expect(countdown(2 * 86_400_000 + 3_600_000)).toBe("2d 1t 0m");
  });
});

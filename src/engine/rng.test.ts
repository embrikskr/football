import { describe, expect, it } from "vitest";
import { createRng, hashSeed } from "./rng";

const sample = (seed: number | string, n = 1000) => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe("createRng", () => {
  it("gives the same sequence for the same seed", () => {
    expect(sample(42)).toEqual(sample(42));
    expect(sample("match-123")).toEqual(sample("match-123"));
  });

  it("gives different sequences for different seeds", () => {
    expect(sample(1)).not.toEqual(sample(2));
    expect(sample("match-1")).not.toEqual(sample("match-2"));
  });

  it("stays in [0, 1)", () => {
    for (const x of sample(7, 10_000)) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it("is roughly uniform", () => {
    const xs = sample(99, 20_000);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
  });

  it("is locked to known values so the algorithm never changes silently", () => {
    const rng = createRng(12345);
    const firstThree = [rng.next(), rng.next(), rng.next()];
    expect(firstThree).toMatchInlineSnapshot(`
      [
        0.9797282677609473,
        0.3067522644996643,
        0.484205421525985,
      ]
    `);
  });
});

describe("int", () => {
  it("covers the whole inclusive range and nothing else", () => {
    const rng = createRng("dice");
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const v = rng.int(1, 6);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("rejects bad ranges", () => {
    const rng = createRng(1);
    expect(() => rng.int(5, 1)).toThrow(RangeError);
    expect(() => rng.int(0.5, 2)).toThrow(RangeError);
  });
});

describe("weightedIndex", () => {
  it("never picks a zero weight", () => {
    const rng = createRng(3);
    for (let i = 0; i < 2000; i++) {
      expect(rng.weightedIndex([0, 1, 0, 2])).not.toBe(0);
    }
  });

  it("follows the weights approximately", () => {
    const rng = createRng(4);
    const counts = [0, 0];
    for (let i = 0; i < 20_000; i++) counts[rng.weightedIndex([1, 3])]!++;
    expect(counts[1]! / 20_000).toBeGreaterThan(0.72);
    expect(counts[1]! / 20_000).toBeLessThan(0.78);
  });

  it("rejects invalid weights", () => {
    const rng = createRng(5);
    expect(() => rng.weightedIndex([])).toThrow(RangeError);
    expect(() => rng.weightedIndex([0, 0])).toThrow(RangeError);
    expect(() => rng.weightedIndex([1, -1])).toThrow(RangeError);
    expect(() => rng.weightedIndex([1, NaN])).toThrow(RangeError);
  });
});

describe("hashSeed", () => {
  it("is stable and unsigned 32-bit", () => {
    expect(hashSeed("abc")).toBe(hashSeed("abc"));
    expect(hashSeed("abc")).not.toBe(hashSeed("abd"));
    expect(hashSeed("x")).toBeGreaterThanOrEqual(0);
    expect(hashSeed("x")).toBeLessThan(2 ** 32);
  });
});

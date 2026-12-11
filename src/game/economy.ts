/** Money rules. All numbers are starting values from the design doc and will be tuned. */

/** Income per season by division (5 is the entry division, 1 the top). */
export const INCOME: Record<number, number> = { 5: 170_000, 4: 280_000, 3: 450_000, 2: 680_000, 1: 1_000_000 };

export const AUCTION_FEE = 0.1;
export const SIGNING_BONUS = 0.05;
/** Lowest allowed start price, as a share of the computed value. */
export const MIN_PRICE_SHARE = 0.5;

/** Wage per season, interpolated from the design doc's table. */
export function wageFor(skill: number): number {
  const pts: [number, number][] = [
    [40, 2_000], [50, 5_000], [60, 10_000], [70, 25_000], [80, 60_000], [85, 95_000], [90, 150_000], [95, 240_000], [99, 330_000],
  ];
  if (skill <= 40) return 2_000;
  for (let i = 1; i < pts.length; i++) {
    const [s1, w1] = pts[i]!;
    const [s0, w0] = pts[i - 1]!;
    if (skill <= s1) return Math.round((w0 + ((skill - s0) / (s1 - s0)) * (w1 - w0)) / 500) * 500;
  }
  return 330_000;
}

/** Market value: a multiple of the wage, higher for young players. */
export function valueFor(skill: number, age: number): number {
  const ageFactor = age < 22 ? 1.35 : age < 26 ? 1.15 : age < 30 ? 1 : age < 32 ? 0.7 : 0.45;
  return Math.round((wageFor(skill) * 2.2 * ageFactor) / 1000) * 1000;
}

export function incomeFor(division: number): number {
  return INCOME[division] ?? INCOME[5]!;
}

export function wageBill(skills: number[]): number {
  return skills.reduce((s, x) => s + wageFor(x), 0);
}

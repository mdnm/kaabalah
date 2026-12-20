export const JAIMINI_COUNTING = ["forward", "odd-even"] as const;
export type JaiminiCounting = (typeof JAIMINI_COUNTING)[number];
export type JaiminiCountUse = "rasi" | "bhava" | "pada" | "dasha-years" | "anucharat";

/** Zero-based signs. Direction applies to the origin, never the destination. */
export function getJaiminiDirection(from: number, counting: JaiminiCounting, use: JaiminiCountUse = "rasi"): 1 | -1 {
  if (!Number.isInteger(from) || from < 0 || from > 11) throw new RangeError("Invalid origin sign");
  if (!JAIMINI_COUNTING.includes(counting)) throw new RangeError("Unknown Jaimini counting option");
  if (!["rasi", "bhava", "pada", "dasha-years", "anucharat"].includes(use)) throw new RangeError("Unknown counting use");
  return use === "rasi" && counting === "odd-even" && from % 2 === 1 ? -1 : 1;
}

/** Inclusive place 1..12. Argala has a separate Ketu rule. */
export function getJaiminiSign(from: number, place: number, counting: JaiminiCounting = "forward", use: JaiminiCountUse = "rasi"): number {
  if (!Number.isInteger(place) || place < 1 || place > 12) throw new RangeError("Invalid place");
  return (from + getJaiminiDirection(from, counting, use) * (place - 1) + 12) % 12;
}

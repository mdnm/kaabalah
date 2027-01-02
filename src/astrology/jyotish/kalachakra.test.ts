import { describe, expect, it } from "vitest";
import { KALACHAKRA_SEQUENCES, classifyKalachakraSteps, findActiveKalachakraDasha, getKalachakraDasha, getKalachakraPada, type KalachakraDashaInput } from "./kalachakra";

const YEAR = 365.2422;
const all = Array.from({ length: 108 }, (_, i) => getKalachakraPada(Math.floor(i / 4), (i % 4) + 1));
const dasha = (nakshatraIndex: number, pada: number, elapsedFraction: number, options: KalachakraDashaInput["options"] = {}) =>
  getKalachakraDasha({ nakshatraIndex, pada, elapsedFraction, birthJd: 2451545, options });

describe("Kalachakra tables", () => {
  it("add up to the total of their amsa in all 108 padas", () => {
    const totals = [100, 85, 83, 86];
    for (const p of all) expect(p.totalYears).toBe(totals[p.amsaSignIndex % 4]);
    // In the reverse wheel the amsa is not the Moon's navamsa.
    expect(all.filter((p) => p.chakra === "savya").every((p) => p.amsaSignIndex === p.navamsaSignIndex)).toBe(true);
    expect(all.filter((p) => p.chakra === "apasavya").some((p) => p.amsaSignIndex === p.navamsaSignIndex)).toBe(false);
  });
  it("read the direct rows backward in the reverse wheel", () => {
    const reversed = (row: readonly number[]) => [...row].reverse();
    for (let p = 0; p < 4; p++) {
      expect(KALACHAKRA_SEQUENCES.rohini[p]).toEqual(reversed(KALACHAKRA_SEQUENCES.bharani[3 - p]));
      expect(KALACHAKRA_SEQUENCES.mrigashira[p]).toEqual(reversed(KALACHAKRA_SEQUENCES.ashwini[3 - p]));
    }
  });
  it("place Ardra with Mrigashira, and swap deha and jiva in the reverse wheel", () => {
    expect(getKalachakraPada(5, 1).type).toBe("mrigashira");
    expect(getKalachakraPada(4, 4)).toMatchObject({ amsaSignIndex: 0, navamsaSignIndex: 7, dehaSignIndex: 0, jivaSignIndex: 8, totalYears: 100 });
    expect(getKalachakraPada(0, 1)).toMatchObject({ dehaSignIndex: 0, jivaSignIndex: 8 });
    for (const [n, p] of [[27, 1], [0, 5], [0, 0]]) expect(() => getKalachakraPada(n, p)).toThrow();
  });
});

describe("Kalachakra balance and periods", () => {
  it("leaves 3.65 years of Capricorn after 90 of 200 minutes of Krittika's third pada", () => {
    const r = dasha(2, 3, 90 / 200);
    expect(r.balance).toMatchObject({ sign: "Capricorn" });
    expect(r.balance.elapsedYears).toBeCloseTo(37.35, 9);
    expect(r.balance.remainingYears).toBeCloseTo(3.65, 9);
    expect(r.periods.slice(0, 5).map((p) => p.signIndex)).toEqual([9, 8, 0, 1, 2]);
    expect(r.periods[0].startsBeforeBirth).toBe(true);
  });
  it("leaves 2.25 years of Taurus after 90.75 of the 100 years of Mrigashira's fourth pada", () => {
    expect(dasha(4, 4, 0.9075).balance).toMatchObject({ sign: "Taurus", remainingYears: expect.closeTo(2.25, 9) });
  });
  it("leaves 4.25 years of Gemini after 14.25 of 15 parts of Purva Bhadrapada's second pada", () => {
    expect(dasha(24, 2, 14.25 / 15).balance).toMatchObject({ sign: "Gemini", remainingYears: expect.closeTo(4.25, 9) });
  });
  it("divides a maha by the sign years over the pada's total, from its own place in the sequence", () => {
    const [aries] = dasha(0, 1, 0).periods;
    expect(aries.subPeriods!.map((a) => a.signIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect([0, 1, 8].map((i) => aries.subPeriods![i].years)).toEqual([0.49, 1.12, 0.7].map((y) => expect.closeTo(y, 9)));
    // A repeated sign goes on from its own place: Libra first and Libra eighth in Pushya's third pada.
    const libra = dasha(7, 3, 0).periods.slice(0, 9).filter((p) => p.signIndex === 6);
    expect(libra.map((p) => p.subPeriods!.map((a) => a.signIndex + 1))).toEqual([[7, 8, 9, 10, 11, 12, 8, 7, 6], [7, 6, 7, 8, 9, 10, 11, 12, 8]]);
  });
  it("goes on with the next pada, the same one, or stops", () => {
    // Bharani's fourth pada (86 years) ends in Sagittarius; Krittika's first (100 years) opens with Aries.
    const next = dasha(1, 4, 0);
    expect(next.periods[8].subPeriods![8]).toMatchObject({ sign: "Capricorn" });
    expect((next.periods[8].subPeriods![8].endJd - next.periods[8].subPeriods![8].startJd)).toBeCloseTo((40 / 86) * YEAR, 6);
    expect(next.periods[9]).toMatchObject({ sign: "Aries", pada: { nakshatraIndex: 2, pada: 1, totalYears: 100 } });
    expect(next.periods[9].subPeriods![0].endJd - next.periods[9].startJd).toBeCloseTo(0.49 * YEAR, 6);
    expect(next.periods[9].transition).toEqual({ startJd: expect.closeTo(next.periods[8].subPeriods![8].startJd, 6), endJd: expect.closeTo(next.periods[9].subPeriods![0].endJd, 6) });
    expect(dasha(1, 4, 0, { continuation: "same-pada" }).periods[9].signIndex).toBe(3);
    expect(dasha(1, 4, 0, { continuation: "none" }).periods).toHaveLength(9);
    expect(dasha(26, 4, 0).periods[9].pada).toMatchObject({ nakshatraIndex: 0, pada: 1 });
  });
  it("covers every instant once at each level", () => {
    const r = dasha(7, 3, 0.3);
    for (const day of [0, 1000, 20000, 43000]) {
      const chain = findActiveKalachakraDasha(r.periods, 2451545 + day);
      expect(chain.map((p) => p.level)).toEqual(["maha", "antar"]);
    }
    r.periods.slice(1).forEach((p, i) => expect(p.startJd).toBeCloseTo(r.periods[i].endJd, 6));
  });
  it("refuses bad input", () => {
    expect(() => dasha(0, 1, 1)).toThrow();
    for (const options of [{ continuation: "x" }, { gatis: "x" }, { depth: 3 }, { yearDays: 0 }]) expect(() => dasha(0, 1, 0, options as never)).toThrow();
  });
});

describe("Kalachakra movements", () => {
  it("finds only the named steps, written forward in the direct wheel and reversed in the other", () => {
    for (const p of all) for (const s of classifyKalachakraSteps(p.sequence)) {
      const ordinary = [1, 11].includes((s.to - s.from + 12) % 12);
      if (s.gati === "regular") expect(ordinary).toBe(true);
      else expect(s.named).toBe(p.chakra === "savya" ? "as-written" : "reversed");
    }
  });
  it("calls Cancer to Leo the monkey only inside the zigzag", () => {
    const gatis = (signs: number[], rule?: "named-as-written" | "geometric") => classifyKalachakraSteps(signs, rule).map((s) => s.gati);
    expect(gatis([5, 3, 4, 2])).toEqual(["manduki", "markati", "manduki"]);
    expect(gatis([2, 3, 4, 5])).toEqual(["regular", "regular", "regular"]);
    expect(gatis([2, 4, 3, 5], "named-as-written")).toEqual(["regular", "regular", "regular"]);
    expect(gatis([5, 4, 6, 10], "geometric")).toEqual(["markati", "manduki", "simhavalokana"]);
  });
});

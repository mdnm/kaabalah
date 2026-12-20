import { describe, expect, it } from "vitest";
import {
  findActiveRasiDasha,
  getCharaDasha,
  getDrigDasha,
  getDrigOrder,
  getRasiDashaYears,
  type NineLongitudes,
  type RasiDashaPeriod,
} from "./jaimini-dasha";
import { getRasiDrishti } from "./jaimini";

const at = (sign: number, degree = 10) => sign * 30 + degree;
// Synthetic chart: Sun Aries, Moon Taurus, Mars Leo, Mercury Pisces, Jupiter Scorpio, Venus Aquarius,
// Saturn Gemini, Rahu Aquarius, Ketu Leo.
const CHART: NineLongitudes = {
  sun: at(0),
  moon: at(1),
  mars: at(4),
  mercury: at(11),
  jupiter: at(7),
  venus: at(10),
  saturn: at(2),
  rahu: at(10),
  ketu: at(4),
};
const signs = (periods: readonly RasiDashaPeriod[] | undefined) => (periods ?? []).map((p) => p.signIndex);

describe("rasi dasha years", () => {
  it("keeps the last representable part of Aries before the Taurus boundary", () => {
    expect(getRasiDashaYears(0, { ...CHART, mars: 29.999999999999996 }).years).toBe(12);
    expect(getRasiDashaYears(0, { ...CHART, mars: 30 }).years).toBe(1);
  });

  it("counts forward to the lord, 12 for the lord in its own sign", () => {
    expect(Array.from({ length: 12 }, (_, s) => getRasiDashaYears(s, CHART).years)).toEqual([4, 9, 9, 10, 8, 6, 4, 9, 11, 5, 4, 8]);
    const own = getRasiDashaYears(4, { ...CHART, sun: at(4) });
    expect(own).toMatchObject({ years: 12, count: 12, lord: "sun", direction: 1, adjustment: 0 });
  });

  it("BPHS years: quarter direction, co-lords and one year for exaltation or debilitation", () => {
    const y = (s: number, chart: NineLongitudes = CHART) => getRasiDashaYears(s, chart, "bphs");
    expect(y(0)).toMatchObject({ years: 4, direction: 1 });
    expect(y(3)).toMatchObject({ years: 3, count: 2, direction: -1, adjustment: 1 }); // Moon exalted
    expect(y(4)).toMatchObject({ years: 5, count: 4, adjustment: 1 }); // Sun exalted
    expect(y(2)).toMatchObject({ years: 8, count: 9, adjustment: -1 }); // Mercury debilitated
    expect(y(7)).toMatchObject({ lord: "mars", years: 9, coLord: { reason: "same-sign" } });
    expect(y(10)).toMatchObject({ lord: "saturn", years: 8, direction: -1, coLord: { reason: "other-than-own" } });
    expect(y(10, { ...CHART, saturn: at(6), rahu: at(1) }).coLord).toMatchObject({ chosen: "saturn", reason: "exalted" });
    expect(y(10, { ...CHART, rahu: at(1) }).coLord).toMatchObject({ chosen: "rahu", reason: "more-bodies" });
    expect(y(10, { ...CHART, saturn: at(10), rahu: at(10, 20) })).toMatchObject({ years: 12, coLord: { reason: "both-in-sign" } });
  });

  it("rejects incomplete longitudes and unknown rules", () => {
    const { ketu: _k, ...eight } = CHART;
    expect(() => getRasiDashaYears(0, eight as unknown as NineLongitudes)).toThrow(RangeError);
    expect(() => getRasiDashaYears(0, CHART, "x" as "bphs")).toThrow(RangeError);
    expect(() => getRasiDashaYears(12, CHART)).toThrow(RangeError);
  });
});

describe("Chara dasha", () => {
  it("runs from the lagna, forward from odd and backward from even signs", () => {
    expect(getCharaDasha({ lagnaSign: 0, longitudes: CHART }).order).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const even = getCharaDasha({ lagnaSign: "Virgo", longitudes: CHART });
    expect(even.direction).toBe(-1);
    expect(even.order).toEqual([5, 4, 3, 2, 1, 0, 11, 10, 9, 8, 7, 6]);
    expect(even.roundYears).toBe(87);
  });

  it("ninth-pada direction follows the quarter of the 9th sign", () => {
    const r = getCharaDasha({ lagnaSign: 10, longitudes: CHART, options: { direction: "ninth-pada" } });
    expect(r.directionSignIndex).toBe(6);
    expect(r.order.slice(0, 3)).toEqual([10, 11, 0]);
    expect(getCharaDasha({ lagnaSign: 1, longitudes: CHART, options: { direction: "ninth-pada" } }).direction).toBe(-1);
  });

  it("builds mahas only unless sub-periods are asked for", () => {
    const r = getCharaDasha({ lagnaSign: 0, longitudes: CHART });
    expect(r.options.depth).toBe(1);
    expect(r.periods.every((p) => p.subPeriods === undefined && p.subOrder === undefined)).toBe(true);
    expect(getDrigDasha({ longitudes: CHART }).periods[0].subPeriods).toBeUndefined();
  });

  it("keeps a BPHS 0-year dasha as a zero-length, never-active period", () => {
    const chart = { ...CHART, jupiter: at(9) }; // Sagittarius: lord one sign ahead and debilitated
    expect(getRasiDashaYears(8, chart, "bphs")).toMatchObject({ count: 1, adjustment: -1, years: 0, zeroYears: true });
    const r = getCharaDasha({ lagnaSign: 0, longitudes: chart, options: { years: "bphs", depth: 2 } });
    const sag = r.periods[8];
    expect(sag).toMatchObject({ signIndex: 8, years: 0, zeroYears: true });
    expect(sag.startYears).toBe(sag.endYears);
    expect(sag.subPeriods).toBeUndefined();
    expect(findActiveRasiDasha(r.periods, sag.startYears)[0].signIndex).toBe(9);
  });

  it("splits every level into twelve equal parts and repeats the round", () => {
    const r = getCharaDasha({ lagnaSign: 0, longitudes: CHART, options: { depth: 3, untilYears: 100 } });
    const first = r.periods[0];
    expect(first).toMatchObject({ signIndex: 0, years: 4, startYears: 0, endYears: 4, cycle: 1 });
    expect(first.subPeriods).toHaveLength(12);
    for (const antar of first.subPeriods!) {
      expect(antar.years).toBeCloseTo(4 / 12, 12);
      expect(antar.subPeriods!.reduce((sum, b) => sum + b.years, 0)).toBeCloseTo(antar.years, 12);
    }
    expect(first.subPeriods![11].endYears).toBe(4);
    for (let i = 1; i < r.periods.length; i++) expect(r.periods[i].startYears).toBe(r.periods[i - 1].endYears);
    expect(r.periods[12]).toMatchObject({ signIndex: 0, years: 4, startYears: r.roundYears, cycle: 2 });
    expect(r.periods[r.periods.length - 1].endYears).toBeGreaterThanOrEqual(100);
  });

  it("same-rule sub-periods restart the dasha rule at the parent sign", () => {
    const r = getCharaDasha({ lagnaSign: 0, longitudes: CHART, options: { depth: 3 } });
    const taurus = r.periods[1];
    expect(signs(taurus.subPeriods)).toEqual([1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
    expect(taurus.subOrder).toMatchObject({ rule: "same-rule", start: 1, direction: -1 });
    expect(signs(taurus.subPeriods![2].subPeriods)).toEqual([11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it("BPHS sub-periods use the stronger of the sign and its 7th, then the modality pattern", () => {
    const first = (a: number) => a;
    const r = getCharaDasha({ lagnaSign: 10, longitudes: CHART, options: { depth: 2, antarOrder: "bphs", strongerOfTwo: first } });
    expect(signs(r.periods[0].subPeriods)).toEqual([10, 3, 8, 1, 6, 11, 4, 9, 2, 7, 0, 5]); // fixed, odd
    expect(signs(r.periods[1].subPeriods)).toEqual([11, 8, 5, 2, 7, 4, 1, 10, 3, 0, 9, 6]); // dual, even
    expect(signs(r.periods[2].subPeriods)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); // movable, odd
    const seventh = getCharaDasha({ lagnaSign: 0, longitudes: CHART, options: { depth: 2, antarOrder: "bphs", strongerOfTwo: (_a, b) => b } });
    expect(seventh.periods[0].subOrder).toMatchObject({ start: 6, strongerOfTwo: { a: 0, b: 6, winner: 6 } });
  });

  it("BPHS sub-periods stay unresolved without a decisive comparator", () => {
    const none = getCharaDasha({ lagnaSign: 0, longitudes: CHART, options: { depth: 2, antarOrder: "bphs" } });
    expect(none.periods[0].subPeriods).toBeUndefined();
    expect(none.periods[0].subOrder).toMatchObject({ unresolved: "stronger-of-two", order: [] });
    const tie = getCharaDasha({ lagnaSign: 0, longitudes: CHART, options: { depth: 2, antarOrder: "bphs", strongerOfTwo: () => null } });
    expect(tie.periods[0].subOrder).toMatchObject({ unresolved: "stronger-of-two", strongerOfTwo: { winner: null } });
    expect(() => getCharaDasha({ lagnaSign: 0, longitudes: CHART, options: { depth: 2, antarOrder: "bphs", strongerOfTwo: () => 3 } })).toThrow(
      RangeError
    );
  });

  it("dates follow birthJd and yearDays, and the active chain is found", () => {
    const r = getCharaDasha({ lagnaSign: 0, longitudes: CHART, birthJd: 2450000, options: { depth: 2, yearDays: 360 } });
    expect(r.periods[1]).toMatchObject({ startJd: 2450000 + 4 * 360, endJd: 2450000 + 13 * 360 });
    const chain = findActiveRasiDasha(r.periods, 4.5);
    expect(chain.map((p) => [p.level, p.signIndex])).toEqual([
      ["maha", 1],
      ["antar", 1],
    ]);
  });
});

describe("Drig dasha", () => {
  // Sign indexes: Aries 0 ... Pisces 11.
  const withMars = (sign: number, extra: Partial<NineLongitudes> = {}): NineLongitudes => ({ ...CHART, mars: at(sign), ...extra });
  const expectedDirection = (s: number) => (s % 3 === 0 ? 1 : s % 3 === 1 ? -1 : s % 2 === 0 ? 1 : -1);

  describe("first-peak rule (default)", () => {
    it("movable first peak: Cancer runs forward, peaks Cancer, Leo, Virgo, every peak listed forward", () => {
      const r = getDrigOrder(3);
      expect(r.firstPeakDirection).toBe(1);
      expect(r.peaks.map((p) => p.signIndex)).toEqual([3, 4, 5]);
      expect(r.order).toEqual([3, 7, 10, 1, 4, 6, 9, 0, 5, 8, 11, 2]);
    });

    it("fixed first peak: Leo runs backward, peaks Leo, Cancer, Gemini, every peak listed backward", () => {
      const r = getDrigOrder(4);
      expect(r.firstPeakDirection).toBe(-1);
      expect(r.peaks.map((p) => p.signIndex)).toEqual([4, 3, 2]);
      expect(r.order.slice(0, 8)).toEqual([4, 0, 9, 6, 3, 1, 10, 7]);
      expect(r.order).toEqual([4, 0, 9, 6, 3, 1, 10, 7, 2, 11, 8, 5]);
    });

    it("even dual first peak: Virgo runs backward; odd dual first peak: Gemini runs forward", () => {
      expect(getDrigOrder(5).order).toEqual([5, 2, 11, 8, 4, 0, 9, 6, 3, 1, 10, 7]);
      expect(getDrigOrder(2).order).toEqual([2, 5, 8, 11, 3, 7, 10, 1, 4, 6, 9, 0]);
    });

    it("lists the remaining worked starts (Aries, Taurus, Libra, Sagittarius, Capricorn)", () => {
      expect(getDrigOrder(0).order).toEqual([0, 4, 7, 10, 1, 3, 6, 9, 2, 5, 8, 11]);
      expect(getDrigOrder(1).order).toEqual([1, 9, 6, 3, 0, 10, 7, 4, 11, 8, 5, 2]);
      expect(getDrigOrder(6).order).toEqual([6, 10, 1, 4, 7, 9, 0, 3, 8, 11, 2, 5]);
      expect(getDrigOrder(8).order).toEqual([8, 11, 2, 5, 9, 1, 4, 7, 10, 0, 3, 6]);
      expect(getDrigOrder(9).order).toEqual([9, 1, 4, 7, 10, 0, 3, 6, 11, 2, 5, 8]);
    });

    it("a fixed start never repeats a sign (forward Taurus would give Cancer twice)", () => {
      expect(getDrigOrder(1, "consecutive", "bphs").repeated).toContain(3);
      expect(getDrigOrder(1)).toMatchObject({ complete: true, repeated: [], missing: [] });
    });

    it("years count forward to the lord in every case", () => {
      // Mars in Cancer; Moon 4th from Cancer, Sun 2nd from Leo, Mercury 2nd from Virgo, Venus 2nd from Libra,
      // Jupiter 9th from Sagittarius.
      const chart = withMars(3, { moon: at(6), sun: at(5), mercury: at(6), venus: at(7), jupiter: at(4) });
      const r = getDrigDasha({ longitudes: chart });
      const years = new Map(r.years.map((y) => [y.signIndex, y]));
      expect([3, 4, 5, 6, 8].map((s) => years.get(s)!.years)).toEqual([3, 1, 1, 1, 8]);
      expect(r.years.every((y) => y.direction === 1)).toBe(true);
      // Virgo is even and still counts forward: Mercury in Libra gives 1, not 11.
      expect(getDrigDasha({ longitudes: { ...chart, mars: at(5) } }).years[0]).toMatchObject({ signIndex: 5, years: 1 });
    });

    it("every antar treats its maha as a new first peak: a Leo maha runs backward from Leo", () => {
      const r = getDrigDasha({ longitudes: withMars(5), options: { depth: 2 } });
      const leo = r.periods.find((p) => p.signIndex === 4)!;
      expect(signs(leo.subPeriods)).toEqual([4, 0, 9, 6, 3, 1, 10, 7, 2, 11, 8, 5]);
      expect(leo.subOrder).toMatchObject({ rule: "same-rule", start: 4, direction: -1 });
    });

    it("a Virgo start reaches Sagittarius fourth and Leo fifth; the Sagittarius antars run Capricorn, Leo, Scorpio, Aries, Cancer, Libra", () => {
      const r = getDrigDasha({ longitudes: withMars(5), options: { depth: 2 } });
      expect(signs(r.periods).slice(3, 5)).toEqual([8, 4]);
      expect(signs(r.periods).slice(4, 7)).toEqual([4, 0, 9]); // Leo, Aries, Capricorn
      const sag = signs(r.periods[3].subPeriods);
      const named = [9, 4, 7, 0, 3, 6];
      expect(sag.filter((s) => named.includes(s))).toEqual(named);
      expect(sag.indexOf(9)).toBeLessThan(sag.indexOf(4));
    });

    it("an Aries maha has the Cancer, Libra, Capricorn and Gemini antars sixth to ninth", () => {
      const r = getDrigDasha({ longitudes: withMars(0), options: { depth: 2 } });
      expect(signs(r.periods[0].subPeriods).slice(5, 9)).toEqual([3, 6, 9, 2]);
    });

    it("antars of a Gemini start: Taurus ends with Virgo, Gemini; Leo has Scorpio eighth; Libra has Taurus, Leo, Scorpio, Capricorn third to sixth and Sagittarius ninth; Capricorn has Aries sixth", () => {
      const r = getDrigDasha({ longitudes: withMars(2), options: { depth: 2 } });
      const antars = (sign: number) => signs(r.periods.find((p) => p.signIndex === sign)!.subPeriods);
      expect(signs(r.periods).slice(0, 12)).toEqual([2, 5, 8, 11, 3, 7, 10, 1, 4, 6, 9, 0]);
      expect(antars(1).slice(10)).toEqual([5, 2]);
      expect(antars(4)[7]).toBe(7);
      expect(antars(6).slice(2, 6)).toEqual([1, 4, 7, 9]);
      expect(antars(6)[8]).toBe(8);
      expect(antars(9)[5]).toBe(0);
    });
  });

  describe("properties of the first-peak rule for every Mars sign", () => {
    for (let s = 0; s < 12; s++) {
      it(`Mars in sign ${s}`, () => {
        const d = expectedDirection(s);
        const r = getDrigDasha({ longitudes: withMars(s), options: { depth: 3 } });
        expect(r).toMatchObject({ start: s, firstPeakDirection: d, complete: true, repeated: [], missing: [] });
        expect([...r.order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
        expect(r.peaks.map((p) => p.signIndex)).toEqual([s, (s + d + 12) % 12, (s + 2 * d + 12) % 12]);
        expect(new Set(r.peaks.map((p) => p.signIndex % 3)).size).toBe(3);
        for (const [i, peak] of r.peaks.entries()) {
          expect(peak.direction).toBe(d);
          expect(r.order.slice(4 * i, 4 * i + 4)).toEqual([peak.signIndex, ...peak.aspected]);
          expect([...peak.aspected].sort((a, b) => a - b)).toEqual(getRasiDrishti(peak.signIndex).map((t) => t.signIndex).sort((a, b) => a - b));
          const steps = peak.aspected.map((x) => (((x - peak.signIndex) * d) % 12 + 12) % 12);
          expect([...steps].sort((a, b) => a - b)).toEqual(steps);
        }
        for (const maha of r.periods.slice(0, 12)) {
          expect(signs(maha.subPeriods)).toEqual(getDrigOrder(maha.signIndex).order);
          expect(maha.subOrder!.direction).toBe(expectedDirection(maha.signIndex));
          const antar = maha.subPeriods![4];
          expect(signs(antar.subPeriods)).toEqual(getDrigOrder(antar.signIndex).order);
        }
        expect(r.years.every((y) => y.direction === 1 && y.rule === "jaimini")).toBe(true);
      });
    }
  });

  describe("earlier reconstructions kept as options", () => {
    it("starts at Mars's sign and lists each peak with the signs it aspects", () => {
      const aries = getDrigOrder(0, "quarter", "own-peak");
      expect(aries.order).toEqual([0, 4, 7, 10, 1, 9, 6, 3, 2, 5, 8, 11]);
      expect(aries.peaks.map((p) => p.direction)).toEqual([1, -1, 1]);
      const r = getDrigDasha({ longitudes: CHART, options: { peaks: "quarter", listing: "own-peak" } });
      expect(r.start).toBe(4);
      expect(r.order).toEqual([4, 0, 9, 6, 5, 2, 11, 8, 3, 1, 10, 7]);
      expect(r.years.map((y) => y.years)).toEqual([8, 4, 5, 4, 6, 9, 8, 11, 10, 9, 4, 9]);
    });

    it("reverses the peak walk for fixed starts in the direction reconstruction", () => {
      for (let s = 0; s < 12; s++) expect(getDrigOrder(s, "direction", "own-peak").complete).toBe(true);
      expect(getDrigOrder(1, "direction", "own-peak").order).toEqual([1, 9, 6, 3, 0, 4, 7, 10, 11, 8, 5, 2]);
      expect(getDrigOrder(2, "direction").peaks.map(p => p.signIndex)).toEqual([2, 3, 4]);
      // Direction differs from first-peak only for Virgo and Pisces.
      const diff = Array.from({ length: 12 }, (_, s) => s).filter((s) =>
        getDrigOrder(s, "direction").order.join() !== getDrigOrder(s).order.join());
      expect(diff).toEqual([5, 11]);
    });

    it("keeps peak coverage separate from aspect listing and reverses even dual signs", () => {
      for (let s = 0; s < 12; s++) {
        for (const peaks of ["quarter", "direction", "consecutive"] as const) {
          const order = getDrigOrder(s, peaks, "bphs");
          expect(order.missing).toEqual(getDrigOrder(s, peaks, "own-peak").missing);
          expect(order.missing).toEqual(getDrigOrder(s, peaks, "first-peak").missing);
          expect(order.complete).toBe(peaks !== "consecutive" || s % 3 !== 1);
        }
      }
      expect(getDrigOrder(5, "consecutive", "bphs").order).toEqual([5, 2, 11, 8, 6, 4, 1, 10, 7, 9, 0, 3]);
    });

    it("defaults every option and rejects unknown values", () => {
      expect(getDrigDasha({ longitudes: CHART }).options).toMatchObject({ start: "mars", peaks: "first-peak", listing: "first-peak", years: "variable" });
      expect(() => getDrigOrder(0, "x" as never)).toThrow(RangeError);
      expect(() => getDrigOrder(0, "first-peak", "jaimini" as never)).toThrow(RangeError);
      expect(() => getDrigDasha({ longitudes: CHART, options: { peaks: "x" as never } })).toThrow(RangeError);
    });

    it("quarter peaks cover all twelve signs from any start; consecutive peaks do not", () => {
      for (let s = 0; s < 12; s++) expect(getDrigOrder(s, "quarter").complete).toBe(true);
      const taurus = getDrigOrder(1, "consecutive", "own-peak");
      expect(taurus).toMatchObject({ complete: false, repeated: [1, 3], missing: [0, 4] });
      expect(getDrigOrder(1, "quarter").peaks.map((p) => p.signIndex)).toEqual([1, 2, 0]);
    });

    it("BPHS reading: 9th from the lagna, consecutive peaks, its listing and Sthira years", () => {
      const r = getDrigDasha({
        lagnaSign: 10,
        longitudes: CHART,
        options: { start: "ninth", peaks: "consecutive", listing: "bphs", years: "sthira" },
      });
      expect(r.order).toEqual([6, 4, 1, 10, 7, 9, 0, 3, 8, 11, 2, 5]);
      expect(r.years.map((y) => y.years)).toEqual([7, 8, 8, 8, 8, 7, 7, 7, 9, 9, 9, 9]);
      expect(() => getDrigDasha({ longitudes: CHART, options: { start: "ninth", peaks: "quarter" } })).toThrow(RangeError);
    });

    it("same-rule sub-periods rerun the selected Drig order from the parent sign", () => {
      const r = getDrigDasha({ longitudes: CHART, options: { peaks: "quarter", listing: "own-peak", depth: 2 } });
      expect(signs(r.periods[0].subPeriods)).toEqual(getDrigOrder(4, "quarter", "own-peak").order);
      expect(signs(r.periods[1].subPeriods)).toEqual(getDrigOrder(0, "quarter", "own-peak").order);
    });
  });
});

import { describe, expect, it } from "vitest";
import {
  CARANAVAMSA_MIRRORS,
  findActiveRasiDasha,
  getCaranavamsaDasha,
  getCaranavamsaStart,
  getCharaDasha,
  getRasiDashaYears,
  type NineLongitudes,
  type RasiDashaPeriod,
} from "./jaimini-dasha";
import { getRasiDrishti } from "./jaimini";
import { SIGN_LORDS } from "./relationships";

const at = (sign: number, degree = 15) => sign * 30 + degree;
// Synthetic placements: Sun and Mercury in Virgo; Moon, Mars and Jupiter in Cancer; Venus and Saturn in Leo.
// The nodes do not enter the 1.1.28 count.
const CHART: NineLongitudes = {
  sun: at(5), moon: at(3), mars: at(3), mercury: at(5), jupiter: at(3), venus: at(4), saturn: at(4), rahu: at(0), ketu: at(6),
};
const signs = (periods: readonly RasiDashaPeriod[] | undefined) => (periods ?? []).map((p) => p.signIndex);
const forwardFrom = (s: number) => Array.from({ length: 12 }, (_, i) => (s + i) % 12);

describe("Caranavamsa years (1.1.28 on the rasi placements)", () => {
  it("gives 3, 3, 3, 12, 1, 12, 10, 8, 7, 7, 6, 4 from Aries to Pisces", () => {
    const r = getCaranavamsaDasha({ navamsaLagnaSign: "Aries", longitudes: CHART });
    expect(r.order).toEqual(forwardFrom(0));
    expect(r.years.map((y) => y.years)).toEqual([3, 3, 3, 12, 1, 12, 10, 8, 7, 7, 6, 4]);
    expect(r.years.every((y) => y.rule === "jaimini" && y.direction === 1)).toBe(true);
    expect(r.roundYears).toBe(76);
  });

  it("runs from birth without a balance: Virgo from 22 to 34", () => {
    const mahas = getCaranavamsaDasha({ navamsaLagnaSign: 0, longitudes: CHART }).periods;
    expect(mahas[0]).toMatchObject({ signIndex: 0, startYears: 0, endYears: 3 });
    expect(mahas[5]).toMatchObject({ signIndex: 5, startYears: 22, endYears: 34 });
    expect(mahas[11]).toMatchObject({ signIndex: 11, startYears: 72, endYears: 76, cycle: 1 });
  });

  it("gives 10 for Gemini, 7 for Virgo and 11 for Sagittarius with Mercury in Aries and Jupiter in Scorpio", () => {
    const lon = { ...CHART, mercury: at(0), jupiter: at(7) };
    expect([2, 5, 8].map((s) => getRasiDashaYears(s, lon).years)).toEqual([10, 7, 11]);
  });

  it("splits each maha into twelfths: three-month antars in a three-year maha, one-month antars in a one-year maha", () => {
    const mahas = getCaranavamsaDasha({ navamsaLagnaSign: 0, longitudes: CHART, options: { depth: 3 } }).periods;
    expect(mahas[0].subPeriods!.every((a) => a.years === 0.25)).toBe(true);
    expect(mahas[4].subPeriods!.every((a) => Math.abs(a.years - 1 / 12) < 1e-12)).toBe(true);
    expect(mahas[0].subPeriods![0].subPeriods!).toHaveLength(12);
  });
});

describe("Caranavamsa start", () => {
  it("maps each even sign to its mirror: Taurus Libra, Cancer Aquarius, Virgo Gemini, Scorpio Aries, Capricorn Leo, Pisces Sagittarius", () => {
    expect(Object.fromEntries(Object.entries(CARANAVAMSA_MIRRORS).map(([k, v]) => [k, v.signIndex]))).toEqual({
      1: 6, 3: 10, 5: 2, 7: 0, 9: 4, 11: 8,
    });
  });

  it("the mirror is the odd sign the even sign aspects by sign, of the same lord when two qualify", () => {
    for (const [even, { signIndex, basis }] of Object.entries(CARANAVAMSA_MIRRORS)) {
      const odd = getRasiDrishti(Number(even)).map((t) => t.signIndex).filter((s) => s % 2 === 0);
      expect(odd).toContain(signIndex);
      const sameLord = odd.filter((s) => SIGN_LORDS[s] === SIGN_LORDS[Number(even)]);
      if (basis === "same-lord") expect(sameLord).toEqual([signIndex]);
      else expect({ sameLord, odd }).toEqual({ sameLord: [], odd: [signIndex] });
    }
    expect(CARANAVAMSA_MIRRORS[3].basis).toBe("aspected-odd-sign");
    expect(CARANAVAMSA_MIRRORS[9].basis).toBe("aspected-odd-sign");
  });

  it("starts an odd navamsa lagna at itself and an even one at its mirror, always forward", () => {
    for (let nl = 0; nl < 12; nl++) {
      const r = getCaranavamsaDasha({ navamsaLagnaSign: nl, longitudes: CHART });
      const start = nl % 2 === 0 ? nl : CARANAVAMSA_MIRRORS[nl].signIndex;
      expect(r.start).toMatchObject({ signIndex: start, fromSignIndex: nl, mirror: nl % 2 === 0 ? null : CARANAVAMSA_MIRRORS[nl].basis });
      expect(r.order).toEqual(forwardFrom(start));
      expect(r.direction).toBe(1);
    }
    expect(getCaranavamsaStart("Cancer").sign).toBe("Aquarius");
  });

  it("differs from the lagna-started Chara, which follows the lagna's parity", () => {
    const chara = getCharaDasha({ lagnaSign: "Taurus", longitudes: CHART });
    const cara = getCaranavamsaDasha({ navamsaLagnaSign: "Taurus", longitudes: CHART });
    expect(chara.order.slice(0, 3)).toEqual([1, 0, 11]);
    expect(cara.order.slice(0, 3)).toEqual([6, 7, 8]);
  });
});

describe("Caranavamsa sub-periods", () => {
  const r = getCaranavamsaDasha({ navamsaLagnaSign: 0, longitudes: CHART, options: { depth: 3 } });

  it("an odd maha starts its antars at itself", () => {
    expect(signs(r.periods[0].subPeriods)).toEqual(forwardFrom(0));
    expect(r.periods[0].subOrder).toMatchObject({ rule: "same-rule", start: 0, direction: 1 });
  });

  it("an even maha starts its antars at its mirror and runs forward: Taurus from Libra to Virgo", () => {
    const taurus = r.periods[1];
    expect(signs(taurus.subPeriods)).toEqual(forwardFrom(6));
    expect(taurus.subOrder).toMatchObject({ rule: "same-rule", start: 6, direction: 1 });
    expect(signs(r.periods[11].subPeriods)[0]).toBe(8); // Pisces maha: Sagittarius first
    expect(signs(r.periods[3].subPeriods)[0]).toBe(10); // Cancer maha: Aquarius first
  });

  it("bhuktis follow the same rule from the antar sign", () => {
    const taurusLibra = r.periods[1].subPeriods![0];
    expect(signs(taurusLibra.subPeriods)).toEqual(forwardFrom(6));
    const taurusScorpio = r.periods[1].subPeriods![1];
    expect(signs(taurusScorpio.subPeriods)).toEqual(forwardFrom(0));
  });

  it("finds the active chain", () => {
    const chain = findActiveRasiDasha(r.periods, 3.3);
    expect(chain.map((p) => p.signIndex)).toEqual([1, 7, 2]); // Taurus, Scorpio (antars from Libra), Gemini (bhuktis from Aries)
  });
});

describe("Caranavamsa options", () => {
  it("echoes the defaults and the method, and rejects a missing longitude", () => {
    const r = getCaranavamsaDasha({ navamsaLagnaSign: 0, longitudes: CHART });
    expect(r.options).toMatchObject({ antarOrder: "same-rule", depth: 1, strongerOfTwo: false });
    expect(r.options.untilYears).toBeUndefined();
    expect(r.method.subPeriods.sameRule).toContain("2.4.34");
    expect(() => getCaranavamsaDasha({ navamsaLagnaSign: 0, longitudes: { ...CHART, sun: Number.NaN } })).toThrow(RangeError);
    expect(() => getCaranavamsaDasha({ navamsaLagnaSign: 12, longitudes: CHART })).toThrow(RangeError);
  });

  it("adds Julian days from the birth instant", () => {
    const r = getCaranavamsaDasha({ navamsaLagnaSign: 0, longitudes: CHART, birthJd: 2443400, options: { yearDays: 365.25 } });
    expect(r.periods[1].startJd).toBeCloseTo(2443400 + 3 * 365.25, 9);
  });
});

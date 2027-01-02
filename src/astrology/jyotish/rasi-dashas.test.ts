import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getCaranavamsaDasha, type NineLongitudes, type RasiDashaPeriod } from "./jaimini-dasha";
import {
  getAyaDasha, getChatushtayaDasha, getMandukaDasha, getNiryanaDasha, getSvaDasha, getSvakendraDasha, getTaraArkamsaDasha, getTrikonaDasha, getYogardhaDasha,
} from "./rasi-dashas";
import { getRasiDashaChart } from "./rasi-dasha-chart";
import { RASI_DASHA_IDS } from "./rasi-dasha-subjects";

const NAMES = ["Ar", "Ta", "Ge", "Cn", "Le", "Vi", "Li", "Sc", "Sg", "Cp", "Aq", "Pi"];
const names = (order: readonly number[]) => order.map((s) => NAMES[s]).join(" ");
const antars = (p: RasiDashaPeriod) => names(p.subPeriods!.map((a) => a.signIndex));
const at = (sign: number, degree = 15) => sign * 30 + degree;
// Synthetic: Sun and Mercury in Virgo; Moon, Mars and Jupiter in Cancer; Venus and Saturn in Leo.
const CHART: NineLongitudes = { sun: at(5), moon: at(3), mars: at(3), mercury: at(5), jupiter: at(3), venus: at(4), saturn: at(4), rahu: at(0), ketu: at(6) };
const prefer = (winner: number) => (a: number, b: number) => (a === winner || b === winner ? winner : null);

describe("Aya", () => {
  const order = (lagnaSign: number, winner: number) => names(getAyaDasha({ lagnaSign, longitudes: CHART, options: { strongerOfTwo: prefer(winner) } }).order);
  it("follows a movable winner's parity, steps back from a fixed one and groups a dual one by angles", () => {
    expect(order(3, 3)).toBe("Cn Ge Ta Ar Pi Aq Cp Sg Sc Li Vi Le");
    expect(order(6, 0)).toBe("Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi");
    expect(order(7, 1)).toBe("Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi");
    expect(order(4, 4)).toBe("Cn Ge Ta Ar Pi Aq Cp Sg Sc Li Vi Le");
    expect(order(4, 10)).toBe("Cp Sg Sc Li Vi Le Cn Ge Ta Ar Pi Aq");
    expect(order(5, 5)).toBe("Vi Ge Pi Sg Li Cn Ar Cp Sc Le Ta Aq");
    expect(order(2, 2)).toBe("Ge Vi Sg Pi Cn Li Cp Ar Le Sc Aq Ta");
  });
  it("compares by First Strength by default", () => {
    // Three planets in Cancer against none in Capricorn.
    expect(getAyaDasha({ lagnaSign: 9, longitudes: CHART }).start).toMatchObject({ signIndex: 3, fromSignIndex: 9, compared: { signs: [9, 3], winner: 3 } });
  });
  it("starts the antars at the stronger of the parent and its 7th: Aries for Libra, Cancer for Cancer", () => {
    const { periods } = getAyaDasha({ lagnaSign: "Virgo", longitudes: CHART, options: { depth: 2 } });
    const libra = periods.find((p) => p.signIndex === 6)!;
    expect([libra.startYears, libra.endYears]).toEqual([26, 36]);
    expect(antars(libra)).toBe("Ar Ta Ge Cn Le Vi Li Sc Sg Cp Aq Pi");
    const cancer = periods.find((p) => p.signIndex === 3)!;
    expect([cancer.startYears, cancer.endYears]).toEqual([36, 48]);
    expect(antars(cancer)).toBe("Cn Ge Ta Ar Pi Aq Cp Sg Sc Li Vi Le");
  });
  it("has no periods when the two signs tie", () => {
    expect(getAyaDasha({ lagnaSign: 0, longitudes: CHART, options: { strongerOfTwo: () => null } })).toMatchObject({ start: null, periods: [], unresolved: "stronger-of-two" });
  });
});

describe("Svakendra", () => {
  const r = getSvakendraDasha({ atmakarakaNavamsaSign: "Pisces", longitudes: CHART, options: { depth: 2 } });
  it("runs by angles, always forward, with the variable years", () => {
    expect(names(r.order)).toBe("Pi Ge Vi Sg Ar Cn Li Cp Ta Le Sc Aq");
    expect(r.years.map((y) => y.years)).toEqual([4, 3, 12, 7, 3, 12, 10, 7, 3, 1, 8, 6]);
  });
  it("puts Aquarius seventh in the Cancer maha that runs from 29 to 41", () => {
    const cancer = r.periods.find((p) => p.signIndex === 3)!;
    expect([cancer.startYears, cancer.endYears]).toEqual([29, 41]);
    expect(cancer.subPeriods![6]).toMatchObject({ signIndex: 10, startYears: 35, endYears: 36 });
    expect(cancer.subPeriods![7]).toMatchObject({ signIndex: 1, startYears: 36, endYears: 37 });
  });
});

describe("Chatushtaya", () => {
  it("takes the stronger odd angle: Gemini for Virgo when Mercury sits with others and Jupiter alone", () => {
    const longitudes = { ...CHART, sun: at(0), venus: at(0), mercury: at(0), jupiter: at(7), moon: at(3), mars: at(4), saturn: at(4) };
    const r = getChatushtayaDasha({ lagnaSign: "Virgo", longitudes });
    expect(r.start!.compared!.signs.sort((a, b) => a - b)).toEqual([2, 8]);
    expect(names(r.order)).toBe("Ge Vi Sg Pi Cn Li Cp Ar Le Sc Aq Ta");
    expect(r.years.slice(0, 3).map((y) => y.years)).toEqual([10, 7, 11]);
  });
  it("starts the antars at the stronger odd angle of the parent", () => {
    const { periods } = getChatushtayaDasha({ lagnaSign: "Virgo", longitudes: CHART, options: { depth: 2 } });
    const cancer = periods.find((p) => p.signIndex === 3)!;
    expect([cancer.startYears, cancer.endYears]).toEqual([36, 48]);
    expect(cancer.subOrder!.start).toBe(0);
    expect(antars(cancer)).toBe("Ar Cn Li Cp Ta Le Sc Aq Ge Vi Sg Pi");
  });
});

describe("Manduka", () => {
  it("runs the odd signs, then the even ones, from the lagna or its mirror", () => {
    for (const lagnaSign of ["Sagittarius", "Pisces"] as const) expect(names(getMandukaDasha({ lagnaSign, longitudes: CHART }).order)).toBe("Sg Aq Ar Ge Le Li Cp Pi Ta Cn Vi Sc");
    const cancer = getMandukaDasha({ lagnaSign: 8, longitudes: CHART, options: { depth: 2 } }).periods.find((p) => p.signIndex === 3)!;
    expect(antars(cancer)).toBe("Aq Ar Ge Le Li Sg Pi Ta Cn Vi Sc Cp");
  });
  it("starts an even parent's antars at its mirror", () => {
    const virgo = getMandukaDasha({ lagnaSign: 8, longitudes: CHART, options: { depth: 2 } }).periods.find((p) => p.signIndex === 5)!;
    expect(antars(virgo)).toBe("Ge Le Li Sg Aq Ar Cn Vi Sc Cp Pi Ta");
  });
  it("gives the BPHS dasha by angles or by trines", () => {
    const bphs = (lagnaSign: number, step?: "kendra" | "trikona") => getMandukaDasha({ lagnaSign, longitudes: CHART, rule: "bphs", step, options: { strongerOfTwo: prefer(lagnaSign) } });
    const aquarius = bphs(10);
    expect(names(aquarius.order)).toBe("Aq Ta Le Sc Pi Ge Vi Sg Ar Cn Li Cp");
    expect(aquarius.years.map((y) => y.years)).toEqual([8, 8, 8, 8, 9, 9, 9, 9, 7, 7, 7, 7]);
    expect(bphs(0, "trikona").years.map((y) => y.years)).toEqual([7, 8, 9, 8, 9, 7, 9, 7, 8, 7, 8, 9]);
    expect(aquarius.options.antarOrder).toBe("bphs");
    expect(() => getMandukaDasha({ lagnaSign: 10, longitudes: CHART, rule: "bphs", options: { antarOrder: "same-rule" } })).toThrow(RangeError);
  });
  it("leaves the BPHS dasha from an even sign unresolved, for no source gives its order", () => {
    for (const step of ["kendra", "trikona"] as const) {
      const r = getMandukaDasha({ lagnaSign: 1, longitudes: CHART, rule: "bphs", step, options: { depth: 2, strongerOfTwo: prefer(1) } });
      expect(r).toMatchObject({ unresolved: "even-start", order: [], periods: [], start: { signIndex: 1, compared: { winner: 1 } } });
    }
  });
});

describe("Niryana", () => {
  it("starts at the 7th, nine years each, by its parity", () => {
    const r = getNiryanaDasha({ lagnaSign: "Virgo", longitudes: CHART, options: { depth: 2 } });
    expect(names(r.order)).toBe("Pi Aq Cp Sg Sc Li Vi Le Cn Ge Ta Ar");
    expect(r.periods[3]).toMatchObject({ signIndex: 8, startYears: 27, endYears: 36 });
    expect(r.periods[3].subPeriods![0]).toMatchObject({ signIndex: 2, startYears: 27, endYears: 27.75 });
    expect(r.roundYears).toBe(108);
  });
  it("starts the antars at the 7th from the parent, by its parity", () => {
    const { periods } = getNiryanaDasha({ lagnaSign: 0, longitudes: CHART, options: { depth: 2 } });
    const of = (sign: number) => antars(periods.find((p) => p.signIndex === sign)!);
    expect(of(3)).toBe("Cp Sg Sc Li Vi Le Cn Ge Ta Ar Pi Aq");
    expect(of(2)).toBe("Sg Cp Aq Pi Ar Ta Ge Cn Le Vi Li Sc");
  });
  it("counts the turning point, the 8th sign, forward from odd and even signs alike", () => {
    const { eighths } = getNiryanaDasha({ lagnaSign: 0, longitudes: CHART });
    expect([eighths![3], eighths![1], eighths![4]]).toEqual([10, 8, 11]); // Cancer: Aquarius; Taurus: Sagittarius; Leo: Pisces
  });
  it("gives the BPHS Shoola from the stronger of the 2nd and 8th", () => {
    const shoola = (lagnaSign: number, winner: number, eighthCounting?: "odd-even") => getNiryanaDasha({ lagnaSign, longitudes: CHART, rule: "bphs", eighthCounting, options: { strongerOfTwo: prefer(winner) } });
    expect(names(shoola(10, 11).order.slice(0, 3))).toBe("Pi Aq Cp");
    expect(names(shoola(9, 4).order.slice(0, 3))).toBe("Le Vi Li");
    expect(shoola(9, 4).roundYears).toBe(96);
    expect(shoola(9, 2, "odd-even").start!.compared!.signs).toEqual([8, 2]);
  });
});

it("Yogardha halves the sum of the variable and fixed years and shares Caranavamsa's order", () => {
  const longitudes = { ...CHART, moon: at(11), venus: at(0), mars: at(7) };
  const r = getYogardhaDasha({ lagnaSign: "Cancer", longitudes, options: { depth: 2 } });
  const same = getCaranavamsaDasha({ navamsaLagnaSign: "Cancer", longitudes, options: { depth: 2 } });
  expect(r.order).toEqual(same.order);
  expect(r.periods.map(antars)).toEqual(same.periods.map(antars));
  const years = Object.fromEntries(r.years.map((y) => [NAMES[y.signIndex], y.years]));
  expect(years).toMatchObject({ Ar: 7, Ta: 9.5, Cn: 7.5 });
  expect(r.periods[11].endYears).toBeCloseTo(r.roundYears, 9);
  // Even parents begin at their mirrors: Leo for Capricorn, Aquarius for Cancer, Aries for Scorpio.
  for (const [parent, start] of [[9, 4], [3, 10], [7, 0]]) expect(r.periods.find((p) => p.signIndex === parent)!.subPeriods![0].signIndex).toBe(start);
});

it("Trikona runs the strongest trine first, then the next sign's", () => {
  const r = getTrikonaDasha({ lagnaSign: "Leo", longitudes: CHART, options: { strongerOfTwo: prefer(4), depth: 2 } });
  expect(names(r.order)).toBe("Le Sg Ar Vi Cp Ta Li Aq Ge Sc Pi Cn");
  expect(antars(r.periods[6])).toBe("Li Aq Ge Sc Pi Cn Sg Ar Le Cp Ta Vi");
  expect(r.periods.find((p) => p.signIndex === 11)!.subOrder!.order.map((x) => NAMES[x]).join(" ")).toBe("Pi Sc Cn Aq Li Ge Cp Vi Ta Sg Le Ar");
  // An even start goes backward throughout.
  const even = getTrikonaDasha({ lagnaSign: "Virgo", longitudes: CHART, options: { strongerOfTwo: prefer(1) } });
  expect(names(even.order)).toBe("Ta Cp Vi Ar Sg Le Pi Sc Cn Aq Li Ge");
});

it("Tara Arkamsa counts the Sun's twelfth from Saturn", () => {
  const tara = (saturn: number, sunNakshatraFraction: number) => getTaraArkamsaDasha({ longitudes: { ...CHART, saturn: at(saturn) }, sunNakshatraFraction });
  expect(tara(7, 0.598)).toMatchObject({ twelfth: 8, start: { signIndex: 2 }, direction: 1 });
  expect(tara(3, 0.756)).toMatchObject({ twelfth: 10, start: { signIndex: 0 } });
  expect(names(tara(3, 0).order.slice(0, 4))).toBe("Cn Ge Ta Ar");
  expect(() => tara(1, 1)).toThrow();
});

it("Sva runs from the Atmakaraka's sign, and each maha from its own", () => {
  const r = getSvaDasha({ atmakarakaSign: "Leo", longitudes: CHART, options: { depth: 2 } });
  expect(names(r.order)).toBe("Le Vi Li Sc Sg Cp Aq Pi Ar Ta Ge Cn");
  expect(antars(r.periods[5])).toBe("Cp Sg Sc Li Vi Le Cn Ge Ta Ar Pi Aq");
});

describe("getRasiDashaChart", () => {
  beforeAll(async () => { await getSwissEph({ ephePath: process.env.EPHE_PATH, wasmPath: process.env.WASM_PATH }); });
  afterAll(() => closeSwissEph());
  const birth = { date: new Date("2000-01-01T12:00:00Z"), latitude: 40, longitude: 10 };

  it("builds all twelve, each covering every sign once from birth", () => {
    const { dashas } = getRasiDashaChart(birth);
    expect(Object.keys(dashas)).toEqual([...RASI_DASHA_IDS]);
    for (const id of RASI_DASHA_IDS) {
      if (id === "kalachakra") continue;
      const d = dashas[id]!;
      expect(new Set(d.order).size).toBe(12);
      expect(d.periods[0].startJd).toBeCloseTo(2451545, 6);
    }
  });

  it("gives the periods running on a date, nested", () => {
    const on = new Date("2026-03-01T00:00:00Z");
    const { active } = getRasiDashaChart({ ...birth, on: [on] });
    for (const [id, chain] of Object.entries(active![0].dashas)) {
      expect(chain).toHaveLength(id === "kalachakra" ? 2 : 3);
      expect(chain!.every((p) => p.startJd <= 2461100.5 && 2461100.5 < p.endJd)).toBe(true);
    }
  });

  it("dates the transition of the running maha and antar, in each varga from its own lagna", () => {
    const on = new Date("2026-03-01T00:00:00Z");
    const { active, vargas } = getRasiDashaChart({ ...birth, on: [on], divisions: [1, 9] });
    expect(vargas.map((v) => [v.division, v.secondStrength.length])).toEqual([[1, 12], [9, 12]]);
    const { transitions, dashas } = active![0];
    // The Moon to Saturn carry their combustion in every varga, the Sun and the nodes none.
    const seen = Object.values(transitions).flatMap((r) => r!.flatMap((v) => v.periods.flatMap((t) => t.dvara.influences)));
    for (const i of seen) expect(i.combust !== undefined).toBe(!["sun", "rahu", "ketu"].includes(i.body));
    expect(Object.keys(transitions).sort()).toEqual(["aya", "caranavamsa", "chatushtaya", "drig", "manduka", "sva", "svakendra", "trikona", "yogardha"]);
    for (const [id, read] of Object.entries(transitions)) {
      const chain = dashas[id as "aya"]!;
      read!.forEach(({ periods }, v) => periods.forEach((t, i) => {
        expect(t.dvara.signIndex).toBe(chain[i].signIndex);
        const from = i === 0 ? vargas[v].lagnaSignIndex : chain[0].signIndex;
        expect((from + 2 * (t.count - 1)) % 12).toBe(t.bahya.signIndex);
        expect(t.bahya.startJd).toBeGreaterThanOrEqual(chain[i].startJd - 1e-6);
        expect(t.bahya.endJd).toBeLessThanOrEqual(chain[i].endJd + 1e-6);
        expect(t.bahya.endJd - t.bahya.startJd).toBeCloseTo((chain[i].endJd - chain[i].startJd) / 12, 6);
      }));
    }
  });

  it("agrees between the arc and the time of the pada to within the Moon's change of speed, and with a small time shift", () => {
    const k = (input = {}) => getRasiDashaChart({ ...birth, dashas: ["kalachakra"], ...input }).dashas.kalachakra!;
    const [arc, time] = [k(), k({ kalachakra: { balance: "time" } })];
    expect(time.birthPada).toEqual(arc.birthPada);
    expect(Math.abs(time.balance.elapsedYears - arc.balance.elapsedYears)).toBeLessThan(0.3);
    expect(time.balance.elapsedYears).not.toBe(arc.balance.elapsedYears);
    const later = k({ date: new Date(birth.date.getTime() + 60_000) });
    expect((later.balance.elapsedYears - arc.balance.elapsedYears) * 365.2422).toBeCloseTo(arc.daysPerBirthMinute, 0);
  });

  it("refuses unknown dashas and options", () => {
    expect(() => getRasiDashaChart({ ...birth, dashas: ["narayana" as never] })).toThrow();
    expect(() => getRasiDashaChart({ ...birth, kalachakra: { balance: "moon" as never } })).toThrow();
    expect(() => getMandukaDasha({ lagnaSign: 0, longitudes: CHART, rule: "other" as never })).toThrow();
  });
});

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { GRAHAS, type Graha } from "./relationships";
import {
  HADDA_TABLE,
  PANCHAVARGIYA_POINTS,
  TAJIKA_ASPECT_POINTS,
  TRIRASI_LORDS,
  getHaddaLord,
  getHarshaBala,
  getMuntha,
  getPanchavargiyaBala,
  getTajikaAspect,
  getTajikaDrekkanaLord,
  getTajikaFriendship,
  getTajikaYearLord,
  isTajikaDay,
} from "./tajika";
import { SAHAM_DEFINITIONS, SAHAM_IDS, calculateSahams, sahamArithmetic } from "./tajika-sahams";
import { normalizeDegrees } from "./frames";
import { getVarga } from "./vargas";
import { getVarshaphala } from "./varshaphala";

const lon = (sign: number, degree: number) => sign * 30 + degree;

describe("Tajika aspects", () => {
  it("hits the tabulated values every 30 degrees and interpolates between them", () => {
    for (let k = 0; k <= 12; k++) expect(getTajikaAspect(0, k * 30)).toBeCloseTo(TAJIKA_ASPECT_POINTS[k], 12);
    expect(getTajikaAspect(10, 85)).toBeCloseTo(40 - (25 * 15) / 30, 12);
    expect(getTajikaAspect(350, 20)).toBeCloseTo(0, 12); // 30 degrees ahead across Aries
  });

  it("is not symmetric: the 3rd is worth more than the 11th", () => {
    expect(getTajikaAspect(0, 60)).toBe(40);
    expect(getTajikaAspect(60, 0)).toBe(10);
  });
});

describe("Tajika friendship", () => {
  it("is positional", () => {
    const rel = (h: number) => getTajikaFriendship(0, h - 1);
    expect([5, 9].map((h) => rel(h))).toEqual([5, 9].map((house) => ({ relation: "friend", kind: "open", house })));
    expect([3, 11].map((h) => rel(h).kind)).toEqual(["secret", "secret"]);
    expect([1, 7].map((h) => rel(h))).toEqual([1, 7].map((house) => ({ relation: "enemy", kind: "open", house })));
    expect([4, 10].map((h) => rel(h).kind)).toEqual(["secret", "secret"]);
    expect([2, 6, 8, 12].map((h) => rel(h).relation)).toEqual(["neutral", "neutral", "neutral", "neutral"]);
  });
});

describe("Hadda and drekkana", () => {
  it("covers each sign with five terms that end at 30", () => {
    for (const row of HADDA_TABLE) {
      expect(row).toHaveLength(5);
      expect(row.at(-1)![0]).toBe(30);
      expect(new Set(row.map((r) => r[1])).size).toBe(5);
    }
    expect(getHaddaLord(lon(0, 5.99))).toBe(HADDA_TABLE[0][0][1]);
    expect(getHaddaLord(lon(0, 6))).toBe(HADDA_TABLE[0][1][1]);
    expect(getHaddaLord(lon(11, 29.999))).toBe(HADDA_TABLE[11][4][1]);
  });

  it("runs the drekkana lords in Chaldean order from Mars", () => {
    const order = ["mars", "sun", "venus", "mercury", "moon", "saturn", "jupiter"];
    for (let k = 0; k < 36; k++) expect(getTajikaDrekkanaLord(k * 10 + 5)).toBe(order[k % 7]);
  });
});

describe("Panchavargiya Bala", () => {
  const chart: Record<Graha, number> = {
    sun: lon(4, 15), moon: lon(1, 3), mars: lon(9, 20), mercury: lon(5, 2), jupiter: lon(8, 10), venus: lon(11, 25), saturn: lon(6, 1),
  };
  const pvb = getPanchavargiyaBala(chart);

  it("adds the four lords' points and the Uccha Bala, divided by four", () => {
    for (const g of GRAHAS) {
      const b = pvb[g];
      for (const [component, part] of [["rasi", b.rasi], ["hadda", b.hadda], ["drekkana", b.drekkana], ["navamsa", b.navamsa]] as const) {
        expect(part.points).toBe(PANCHAVARGIYA_POINTS[component][part.relation]);
        if (part.lord !== g) {
          const house = (((Math.floor(chart[part.lord] / 30) - Math.floor(chart[g] / 30)) % 12) + 12) % 12 + 1;
          expect(part.relation).toBe(getTajikaFriendship(0, house - 1).relation);
        }
      }
      expect(b.total).toBeCloseTo((b.rasi.points + b.hadda.points + b.drekkana.points + b.navamsa.points + b.uccha) / 4, 12);
      expect(b.total).toBeLessThanOrEqual(20);
    }
    expect(pvb.sun.rasi.relation).toBe("own");
  });

  it("gives Uccha Bala 20 at deep exaltation and 0 at deep debilitation", () => {
    expect(getPanchavargiyaBala({ ...chart, moon: lon(1, 3) }).moon.uccha).toBeCloseTo(20, 12);
    expect(getPanchavargiyaBala({ ...chart, moon: lon(7, 3) }).moon.uccha).toBeCloseTo(0, 12);
    expect(getPanchavargiyaBala({ ...chart, saturn: lon(0, 20) }).saturn.uccha).toBeCloseTo(0, 12);
  });

  it("grades the total", () => {
    for (const g of GRAHAS) {
      const t = pvb[g].total;
      expect(pvb[g].grade).toBe(t <= 5 ? "weak" : t <= 10 ? "average" : "strong");
    }
  });
});

describe("Harsha Bala", () => {
  it("scores five points per Harsha place", () => {
    // Leo lagna, day: Jupiter in Gemini (11th, male by day, 4th quadrant).
    const chart: Record<Graha, number> = {
      sun: lon(3, 13), moon: lon(5, 5), mars: lon(3, 12), mercury: lon(3, 15), jupiter: lon(2, 1), venus: lon(3, 20), saturn: lon(1, 27),
    };
    const h = getHarshaBala(chart, lon(4, 19), true);
    expect(h.jupiter).toMatchObject({ specialHouse: true, dayNight: true, quadrant: true, ownOrExalted: false, total: 15 });
    expect(h.moon).toMatchObject({ dayNight: false, quadrant: true, total: 5 });
    expect(getHarshaBala(chart, lon(4, 19), false).moon.dayNight).toBe(true);
  });
});

describe("Muntha, day and year lord", () => {
  it("moves the Muntha one sign a year at the natal lagna degree", () => {
    expect(getMuntha(lon(4, 7.1), 54)).toMatchObject({ signIndex: 10, lord: "saturn" });
    expect(getMuntha(lon(4, 7.1), 54).longitude).toBeCloseTo(lon(10, 7.1), 9);
    expect(getMuntha(lon(4, 7.1), 12).signIndex).toBe(4);
  });

  it("calls the year day when the Sun is above the horizon", () => {
    expect(isTajikaDay(lon(3, 13), lon(4, 19))).toBe(true); // Sun in the 12th
    expect(isTajikaDay(lon(5, 1), lon(4, 19))).toBe(false); // Sun in the 2nd
  });

  it("picks the strongest office-bearer, or the Muntha lord on a weak winner", () => {
    const chart: Record<Graha, number> = {
      sun: lon(3, 13), moon: lon(5, 5), mars: lon(3, 12), mercury: lon(3, 15), jupiter: lon(2, 1), venus: lon(3, 20), saturn: lon(1, 27),
    };
    const y = getTajikaYearLord({ longitudes: chart, lagna: lon(4, 19.4), natalLagna: lon(4, 7.1), completedYears: 54 });
    expect(y.officeBearers.map((o) => o.role)).toEqual(["muntha-lord", "natal-lagna-lord", "annual-lagna-lord", "trirasi-lord", "dina-ratri-lord"]);
    expect(y.officeBearers.map((o) => o.planet)).toEqual(["saturn", "sun", "sun", TRIRASI_LORDS.day[4], "moon"]);
    for (const o of y.officeBearers) expect(o.score).toBeCloseTo((o.panchavargiya * o.aspectToLagna) / 60, 12);
    const best = y.officeBearers.reduce((a, b) => (b.score > a.score ? b : a));
    expect(y.strongest).toBe(best.planet);
    expect(y.yearLord).toBe(best.panchavargiya <= 5 ? y.muntha.lord : best.planet);
    // A weak winner hands the year to the Muntha lord.
    const weak = getTajikaYearLord({ longitudes: chart, lagna: lon(4, 19.4), natalLagna: lon(4, 7.1), completedYears: 54, panchavargiya: Object.fromEntries(GRAHAS.map((g) => [g, { total: g === "moon" ? 4 : 1 }])) as never });
    expect(weak).toMatchObject({ strongest: "moon", yearLord: "saturn", reason: "weak-winner", munthaFallback: "winner" });
    // The looser reading keeps a weak winner unless all five are weak.
    const pvbOf = (totals: Partial<Record<Graha, number>>) => Object.fromEntries(GRAHAS.map((g) => [g, { total: totals[g] ?? 1 }])) as never;
    const base = { longitudes: chart, lagna: lon(4, 19.4), natalLagna: lon(4, 7.1), completedYears: 54, munthaFallback: "all" as const };
    expect(getTajikaYearLord({ ...base, panchavargiya: pvbOf({ moon: 4.9, sun: 12 }) })).toMatchObject({ strongest: "moon", yearLord: "moon", reason: "highest-score" });
    expect(getTajikaYearLord({ ...base, panchavargiya: pvbOf(Object.fromEntries(GRAHAS.map((g) => [g, 3]))) })).toMatchObject({ yearLord: "saturn", reason: "all-weak" });
  });
});

describe("Sahams", () => {
  it("adds 30 when the added point is not on the way", () => {
    expect(sahamArithmetic(150, 100, 120)).toBeCloseTo(170, 12);
    expect(sahamArithmetic(150, 100, 200)).toBeCloseTo(280, 12);
    expect(sahamArithmetic(150, 100, 150)).toBeCloseTo(200, 12); // the end itself counts as on the way
    expect(sahamArithmetic(150, 100, 100)).toBeCloseTo(150, 12);
  });

  const longitudes: Record<Graha, number> = {
    sun: lon(3, 13.8), moon: lon(5, 5.5), mars: lon(3, 12.7), mercury: lon(3, 15.3), jupiter: lon(2, 1.1), venus: lon(3, 20.4), saturn: lon(1, 27.1),
  };
  const cusps = Array.from({ length: 12 }, (_, k) => lon(4, 19.4) + k * 28);
  const day = calculateSahams({ longitudes, lagna: lon(4, 19.4), cusps, day: true });
  const night = calculateSahams({ longitudes, lagna: lon(4, 19.4), cusps, day: false });

  it("computes the fifty and the later additions", () => {
    expect(Object.keys(day).sort()).toEqual([...SAHAM_IDS].sort());
    expect(SAHAM_DEFINITIONS).toHaveLength(SAHAM_IDS.length);
    expect(day.punya.longitude).toBeCloseTo(sahamArithmetic(longitudes.moon, longitudes.sun, lon(4, 19.4)), 12);
    expect(night.punya.longitude).toBeCloseTo(sahamArithmetic(longitudes.sun, longitudes.moon, lon(4, 19.4)), 12);
    expect(day.ambu.longitude).toBe(day.matri.longitude);
    expect(day.tanu.longitude).toBe(day.yasha.longitude);
    expect(day.shaurya.longitude).toBe(day.mahatmya.longitude);
  });

  it("keeps the same-day-night Sahams and reverses the others at night", () => {
    for (const d of SAHAM_DEFINITIONS) {
      if (d.sameAs || d.whenLagnaLord?.graha === "sun") continue;
      const usesSaham = [d.point, d.minus, d.plus].some((t) => "saham" in t);
      if (d.sameDayNight && !usesSaham) expect(night[d.id].longitude).toBeCloseTo(day[d.id].longitude, 9);
      expect(night[d.id].formula).toBe(d.sameDayNight ? "same-day-night" : d.night ? "night" : "night-reversed");
    }
    expect(day.manmatha.formula).toBe("day");
  });

  it("uses the lagna-lord exceptions and the cusp lords", () => {
    const marsLagna = calculateSahams({ longitudes, lagna: lon(0, 5), cusps, day: true });
    expect(marsLagna.samarthya.formula).toBe("lagna-lord");
    expect(marsLagna.samarthya.longitude).toBeCloseTo(sahamArithmetic(longitudes.jupiter, longitudes.mars, lon(0, 5)), 12);
    expect(day.artha.longitude).toBeCloseTo(sahamArithmetic(cusps[1], longitudes.mercury, lon(4, 19.4)), 12); // 2nd cusp in Virgo
    expect(day.mrityu.longitude).toBeCloseTo(sahamArithmetic(cusps[7], longitudes.moon, longitudes.saturn), 12);
  });

  it("names the Mudda activators in the D60, D45 and D40", () => {
    for (const id of SAHAM_IDS) {
      const sa = day[id];
      expect(sa.activators.maha.signIndex).toBe(getVarga(sa.longitude, 60).signIndex);
      expect(sa.activators.antar.map((a) => a.division)).toEqual([45, 40]);
      if (sa.bhava === null) expect(sa.activators.maha.bhavaLord).toBeNull();
    }
  });
});

describe("getVarshaphala", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const input = { birth: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352, completedYears: 36 };

  it("reads the annual chart at the solar return", () => {
    const v = getVarshaphala(input);
    expect(v.returnUtc.getUTCFullYear()).toBe(2026);
    expect(v.chart.cusps).toHaveLength(12);
    expect(v.chart.cusps[0]).toBeCloseTo(v.chart.lagna, 6);
    expect(v.muntha.signIndex).toBe((Math.floor(v.natalLagna / 30) + 36) % 12);
    expect(v.yearLord.officeBearers).toHaveLength(5);
    expect(Object.keys(v.sahams).sort()).toEqual([...SAHAM_IDS].sort());
    expect(v.day).toBe(isTajikaDay(v.chart.longitudes.sun, v.chart.lagna));
    expect(v.sensitivity).toBeUndefined();
  });

  it("reports how the D60 signs move with the birth time", () => {
    const v = getVarshaphala({ ...input, sensitivityMinutes: 1 });
    expect(v.sensitivity!.map((r) => r.offsetMinutes)).toEqual([-1, 0, 1]);
    expect(v.sensitivity![1].lagna).toBe(v.chart.lagna);
    expect(v.sensitivity![2].returnUtc.getTime()).toBeGreaterThan(v.sensitivity![0].returnUtc.getTime());
  });

  it("can read sidereal signs", () => {
    const tropical = getVarshaphala(input);
    const lahiri = getVarshaphala({ ...input, signFrame: "lahiri" });
    expect(lahiri.returnUtc).toEqual(tropical.returnUtc);
    expect(lahiri.chart.lagna).toBeLessThan(tropical.chart.lagna);
    expect(lahiri.chart.cusps[0]).toBeCloseTo(lahiri.chart.lagna, 6);
  });

  it("can put the cusp Sahams on equal houses from the ascendant degree", () => {
    for (const signFrame of ["tropical", "lahiri"] as const) {
      const equal = getVarshaphala({ ...input, signFrame, sahamCusps: "equal" });
      expect(equal.sahamCusps).toBe("equal");
      equal.chart.cusps.forEach((c, i) => expect(normalizeDegrees(c - equal.chart.lagna - 30 * i + 180) - 180).toBeCloseTo(0, 6));
    }
    const campanus = getVarshaphala(input);
    const equal = getVarshaphala({ ...input, sahamCusps: "equal" });
    expect(equal.sahams.punya.longitude).toBeCloseTo(campanus.sahams.punya.longitude, 9);
    expect(() => getVarshaphala({ ...input, sahamCusps: "placidus" as "equal" })).toThrow();
  });
});

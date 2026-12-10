import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getMuddaDasha } from "./mudda-chart";
import { SIGN_LORDS } from "./relationships";
import { rectifyBySahams } from "./tajika-rectification";
import { getVarshaphala } from "./varshaphala";

const input = { birth: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352 };

describe("Varshaphala yogas and Saham effectiveness", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("reads the yogas from the annual chart's positions and speeds", () => {
    const v = getVarshaphala({ ...input, completedYears: 36 });
    expect(Object.keys(v.chart.speeds)).toHaveLength(7);
    expect(v.chart.speeds.moon).toBeGreaterThan(10);
    expect(Array.isArray(v.yogas.yogas)).toBe(true);
    for (const y of v.yogas.yogas.filter((y) => y.id === "itthasala")) expect(y.planets).toHaveLength(2);
  });

  it("gives every Saham its effectiveness from the chart", () => {
    const v = getVarshaphala({ ...input, completedYears: 36 });
    const lagnaSign = Math.floor(v.chart.lagna / 30);
    for (const s of Object.values(v.sahams)) {
      const e = s.effectiveness;
      expect(e.lordPanchavargiya).toBe(v.panchavargiya[s.lord].total);
      expect(e.canProduce).toBe(e.lordPanchavargiya > 5);
      expect(e.reasons.includes("in-lagna-sign")).toBe(s.signIndex === lagnaSign);
      expect(e.reasons.includes("in-muntha-sign")).toBe(s.signIndex === v.muntha.signIndex);
      expect(e.reasons.includes("joined-year-lord")).toBe(Math.floor(v.chart.longitudes[v.yearLord.yearLord] / 30) === s.signIndex);
      expect(e.inFocus).toBe(v.focusHouses.some((f) => f.house === s.house));
      if (s.bhava !== null) {
        const houseLord = SIGN_LORDS[(lagnaSign + s.bhava - 1) % 12];
        expect(e.reasons.includes("lord-is-house-lord")).toBe(s.lord === houseLord);
      }
    }
    // The Muntha's house, the Sun's house and the Punya Saham's house are always in focus.
    const houses = v.focusHouses.map((f) => f.house);
    expect(houses).toContain(v.muntha.house);
    expect(houses).toContain(v.sahams.punya.house);
    expect(houses).toEqual([...houses].sort((a, b) => a - b));
  });
});

describe("rectifyBySahams", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("scores each offset by the Mudda periods running at the events", () => {
    const events = [
      { date: new Date("2026-09-01T12:00:00Z"), saham: "vivaha" as const },
      { date: new Date("2027-03-01T12:00:00Z"), saham: "karma" as const },
    ];
    const r = rectifyBySahams({ ...input, events, offsetMinutes: 1 });
    expect(r.rows.map((row) => row.offsetMinutes)).toEqual([-1, 0, 1]);
    const zero = r.rows[1];
    for (const [i, check] of zero.events.entries()) {
      // The year that contains the event, and the periods running then.
      expect(check.completedYears).toBe(36);
      const mudda = getMuddaDasha({ ...input, completedYears: check.completedYears });
      const jd = events[i].date.getTime() / 86400000 + 2440587.5;
      const maha = mudda.periods.find((p) => jd >= p.startJd && jd < p.endJd)!;
      expect(check.maha).toBe(maha.lord);
      expect(check.antar).toBe(maha.periods!.find((p) => jd >= p.startJd && jd < p.endJd)!.lord);
    }
    for (const row of r.rows) expect(row.score).toBe(row.events.reduce((s, c) => s + Number(c.mahaActivates) + Number(c.antarActivates), 0));
    const top = Math.max(...r.rows.map((row) => row.score));
    expect(r.best).toEqual(r.rows.filter((row) => row.score === top).map((row) => row.offsetMinutes));
  });

  it("reads an event before the birthday in the previous year", () => {
    const r = rectifyBySahams({ ...input, events: [{ date: new Date("2026-06-01T00:00:00Z"), saham: "punya" }], offsetMinutes: 1 });
    expect(r.rows[1].events[0].completedYears).toBe(35);
    expect(() => rectifyBySahams({ ...input, events: [], offsetMinutes: 1 })).toThrow();
    expect(() => rectifyBySahams({ ...input, events: [{ date: new Date(), saham: "punya" }], offsetMinutes: 0 })).toThrow();
  });
});

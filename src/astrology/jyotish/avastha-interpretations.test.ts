import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getAvasthas } from "./avastha-chart";
import {
  DEEPTADI_FLAGS,
  getAvasthaReadings,
  getBaladiReading,
  getChandraAshtamaReading,
  getChandraAvasthaReading,
  getDeeptadiFlagReading,
  getDeeptadiReading,
  getJagradadiReading,
  getLajjitadiReading,
  getMoonConditionReadings,
  getShayanadiReading,
  getShayanadiSubStateReading,
  getTaraReading,
  getTaraSpecialReading,
  type StateReading,
} from "./avastha-interpretations";
import { BALADI_STATES, DEEPTADI_STATES, SHAYANADI_STATES } from "./avasthas";
import { CHANDRA_AVASTHA_NAMES, getPersonalMoonCondition, TARA_NAMES } from "./tara";

const complete = (r: StateReading | undefined, where: string) => {
  expect(r, where).toBeDefined();
  for (const f of ["title", "summary", "text"] as const) {
    expect(r![f].en, `${where}.${f}.en`).toBeTruthy();
    expect(r![f].pt, `${where}.${f}.pt`).toBeTruthy();
  }
};

describe("avastha and Tara readings", () => {
  it("have English and Portuguese for every state", () => {
    for (const s of ["lajjita", "garvita", "kshudhita", "trishita", "mudita", "kshobhita", "svastha"] as const) complete(getLajjitadiReading(s), s);
    for (const s of DEEPTADI_STATES) complete(getDeeptadiReading(s), s);
    for (const f of DEEPTADI_FLAGS) complete(getDeeptadiFlagReading(f), f);
    for (const s of BALADI_STATES) complete(getBaladiReading(s), s);
    for (const s of ["jagrat", "svapna", "sushupti"] as const) complete(getJagradadiReading(s), s);
    for (const s of SHAYANADI_STATES) complete(getShayanadiReading(s), s);
    for (const s of ["drishti", "cheshta", "vicheshta"] as const) complete(getShayanadiSubStateReading(s), s);
    for (const t of TARA_NAMES) complete(getTaraReading(t), t);
    for (const t of ["anujanma", "trijanma", "twentySeventh", "vainasika", "pada88"] as const) complete(getTaraSpecialReading(t), t);
    for (const c of CHANDRA_AVASTHA_NAMES) complete(getChandraAvasthaReading(c), c);
    complete(getChandraAshtamaReading(null), "chandraAshtama");
  });

  it("adds the body's own Shayanadi line when there is one, and a Chandra Ashtama type line", () => {
    const withPlanet = getShayanadiReading("shayana", "sun");
    if (withPlanet?.planet) {
      expect(withPlanet.planet.en).toBeTruthy();
      expect(withPlanet.planet.pt).toBeTruthy();
    }
    expect(getShayanadiReading("shayana")!.planet).toBeUndefined();
    expect(getChandraAshtamaReading("Suddha").type?.en).toBeTruthy();
    expect(getChandraAshtamaReading("unknown").type).toBeUndefined();
  });
});

describe("readings from the ephemeris", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("gives each body its readings, the nodes Shayanadi only", () => {
    const chart = getAvasthas({ date: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352, nameValue: 3 });
    const readings = getAvasthaReadings(chart);
    expect(Object.keys(readings)).toHaveLength(9);
    expect(readings.sun.deeptadi?.state).toBe(chart.other.sun.deeptadi.state);
    expect(readings.sun.baladi?.state).toBe(chart.other.sun.baladi.state);
    expect(readings.sun.shayanadi?.state).toBe(chart.shayanadi.planets.sun.state);
    expect(readings.sun.shayanadi?.subState?.state).toBe(chart.shayanadi.planets.sun.subState);
    for (const [g, o] of Object.entries(chart.other) as [keyof typeof chart.other, (typeof chart.other)["sun"]][]) {
      expect(readings[g].deeptadiFlags.map((r) => r.flag)).toEqual(DEEPTADI_FLAGS.filter((f) => o.deeptadi[f] === true));
    }
    expect(readings.rahu.deeptadi).toBeUndefined();
    expect(readings.rahu.shayanadi).toBeDefined();
    const lj = new Set(chart.lajjitadi.planets.mars.avasthas.map((a) => a.avastha));
    expect(readings.mars.lajjitadi.map((r) => r.state).sort()).toEqual([...lj].sort());
  });

  it("reads Tara, its special counts, Chandra Ashtama and Chandra Avastha", () => {
    const c = getPersonalMoonCondition({ natalDate: new Date("1990-05-17T17:30:00Z"), date: new Date("1990-05-17T17:30:00Z") });
    const r = getMoonConditionReadings(c);
    // The same moment as birth: Janma Tara, no Chandra Ashtama.
    expect(c.tara.tara.name).toBe("Janma");
    expect(r.tara?.title.en).toBeTruthy();
    expect(r.chandraAshtama).toBeNull();
    expect(r.chandraAvastha?.text.pt).toBeTruthy();
  });
});

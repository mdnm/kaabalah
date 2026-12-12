/**
 * Two invented moments (not anyone's birth) whose expectations were worked out by hand from the
 * rules: sputa drishti by the BPHS curves (special aspects included), Lajjitaadi by the weighted rules (1975-09-30 has a waning Moon).
 * Rome (41.9 N, 12.5 E). Fixture B's Moon is in Libra tropically but Virgo in Lahiri.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getAvasthas } from "./avastha-chart";
import type { LajjitadiAvastha, PlanetLajjitadi } from "./avasthas";
import { getJyotishChart } from "./index";

const ROME = { latitude: 41.9, longitude: 12.5 };
const FIXTURE_A = { date: new Date("1975-09-30T00:00:00Z"), ...ROME };
const FIXTURE_B = { date: new Date("1975-10-05T03:00:00Z"), ...ROME };

const names = (p: PlanetLajjitadi) => p.avasthas.map((a) => a.avastha).sort();
const sources = (p: PlanetLajjitadi, avastha: LajjitadiAvastha) =>
  (p.avasthas.find((a) => a.avastha === avastha)?.contributions.map((c) => `${c.planet}:${c.source}`) ?? []).sort();

describe("hand-checked fixtures", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("fixture A: sputa drishti on Mercury (Libra 23.89), Mars and Saturn on their special curves", () => {
    const r = getAvasthas(FIXTURE_A);
    const on = (from: string) => r.drishti.find((d) => d.from === from && d.to === "mercury")!.value;
    expect(on("moon")).toBeCloseTo(43.74, 1); // 88.74 deg: d - 45
    expect(on("mars")).toBeCloseTo(30.37, 1); // 119.63 deg, Mars curve: 60 - (d - 90)
    expect(on("jupiter")).toBeCloseTo(58.78, 1); // 182.44 deg: (300 - d)/2
    expect(on("venus")).toBeCloseTo(12.94, 1); // 55.88 deg: (d - 30)/2
    expect(on("saturn")).toBeCloseTo(48.6, 1); // 82.79 deg, Saturn curve: 60 - (d - 60)/2
    expect(on("sun")).toBe(0); // same sign, 17.7 deg ahead
  });

  it("fixture A, Mercury: Kshudhita and Kshobhita from the waning Moon, Mudita from Venus's sign and aspect and from the Sun, Kshobhita from the Sun", () => {
    const mercury = getAvasthas(FIXTURE_A).lajjitadi.planets.mercury;
    expect(names(mercury)).toEqual(["kshobhita", "kshudhita", "mudita"]);
    expect(sources(mercury, "kshudhita")).toEqual(["moon:aspect"]);
    expect(sources(mercury, "mudita")).toEqual(["sun:conjunction", "venus:aspect", "venus:sign"]);
    expect(sources(mercury, "kshobhita")).toEqual(["moon:aspect", "sun:conjunction"]);
  });

  it("fixture A in compound mode: the Moon (10th) turns neutral, Mars (9th) and Jupiter (7th) enemies, Saturn (10th) a friend", () => {
    const mercury = getAvasthas({ ...FIXTURE_A, relationships: "compound" }).lajjitadi.planets.mercury;
    expect(sources(mercury, "kshudhita")).toEqual(["jupiter:aspect", "mars:aspect"]);
    expect(sources(mercury, "mudita")).toEqual(["saturn:aspect", "venus:aspect", "venus:sign"]);
  });

  it("fixture B, debilitated Sun: Kshudhita from Venus's sign and the aspects of Venus and Saturn, Kshobhita from Saturn's aspect; Mudita from the Moon, Mars and Jupiter", () => {
    const r = getAvasthas(FIXTURE_B);
    expect(r.lajjitadi.planets.sun.avasthas.flatMap((a) => a.contributions).find((c) => c.source === "sign")?.sacrificial).toBe(true);
    const on = (from: string) => r.drishti.find((d) => d.from === from && d.to === "sun")!.value;
    expect(on("saturn")).toBeCloseTo(55.11, 1); // 69.78 deg: 60 - (d - 60)/2
    expect(on("mars")).toBeCloseTo(44.97, 1); // 105.03 deg: 60 - (d - 90)
    expect(on("jupiter")).toBeCloseTo(40.93, 1);
    expect(on("venus")).toBeCloseTo(5.39, 1);
    const sun = r.lajjitadi.planets.sun;
    expect(names(sun)).toEqual(["kshobhita", "kshudhita", "mudita"]);
    expect(sources(sun, "kshudhita")).toEqual(["saturn:aspect", "venus:aspect", "venus:sign"]);
    expect(sources(sun, "kshobhita")).toEqual(["saturn:aspect"]);
    expect(sources(sun, "mudita")).toEqual(["jupiter:aspect", "mars:aspect", "moon:conjunction"]);
    expect(r.other.sun.jagradadi).toBe("sushupti");
  });

  it("fixture B in compound mode: Venus (12th) becomes neutral and only Mercury's conjunction starves the Sun", () => {
    const sun = getAvasthas({ ...FIXTURE_B, relationships: "compound" }).lajjitadi.planets.sun;
    expect(names(sun)).toEqual(["kshudhita"]);
    expect(sources(sun, "kshudhita")).toEqual(["mercury:conjunction"]);
  });

  it("fixture A: the Yamakoti vara (Tuesday) replaces the local one (Monday) in the weighting Shad Bala", () => {
    const local = getAvasthas({ ...FIXTURE_A, varaBasis: "local" });
    const global = getAvasthas(FIXTURE_A);
    expect(local.shadBala.lords.weekday).toBe("moon");
    expect(global.shadBala.lords.weekday).toBe("mars");
    expect(global.shadBala.planets.mars.total - local.shadBala.planets.mars.total).toBeCloseTo(
      45 + global.shadBala.planets.mars.kala.hora - local.shadBala.planets.mars.kala.hora + global.shadBala.planets.mars.kala.abda - local.shadBala.planets.mars.kala.abda + global.shadBala.planets.mars.kala.masa - local.shadBala.planets.mars.kala.masa,
      6
    );
  });

  it("fixture A: the Lajjitaadi read in the D9 use sign aspects and report the varga", () => {
    const r = getAvasthas({ ...FIXTURE_A, varga: 9 });
    expect(r.lajjitadi.varga).toBe(9);
    expect(r.lajjitadi.aspects).toBe("sign");
    expect(r.lajjitadi.planets.mercury.avasthas.every((a) => a.contributions.every((c) => c.aspect === undefined || c.aspect === 60))).toBe(true);
  });

  it("ranks a different Atmakaraka per frame, and B's Moon changes sign between tropical and Lahiri", () => {
    expect(getJyotishChart(FIXTURE_A).atmakarakaByFrame).toMatchObject({ tropical: "venus", lahiri: "jupiter" });
    const b = getJyotishChart(FIXTURE_B);
    expect(b.dhruva.points.moon!.tropical.sign).toBe("Libra");
    expect(b.lahiri.points.moon!.sidereal.sign).toBe("Virgo");
  });
});

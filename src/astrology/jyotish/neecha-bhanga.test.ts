import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getJyotishChart } from "./index";
import { NEECHA_BHANGA_METHOD, evaluateNeechaBhanga, getNeechaBhanga } from "./neecha-bhanga";

// Sign indices: Aries 0 ... Pisces 11. Invented placements.
const holding = (r: ReturnType<typeof evaluateNeechaBhanga>, planet: string) =>
  r.entries.find((e) => e.planet === planet)!.rules.filter((x) => x.holds).map((x) => x.id);

describe("evaluateNeechaBhanga", () => {
  it("lists only debilitated planets", () => {
    const r = evaluateNeechaBhanga({ sun: 0, moon: 1, mars: 9, mercury: 5, jupiter: 3, venus: 11, saturn: 6, lagna: 0 });
    expect(r.entries).toEqual([]);
    expect(r.references).toEqual(["lagna", "moon"]);
    expect(r.method.source).toBe("Phaladeepika 7.26-30");
  });

  it("finds the debilitation lord in a kendra from the lagna (7.26 and 7.29)", () => {
    // Sun in Libra, Venus (lord of Libra) in Capricorn, lagna Aries: Venus in the 10th.
    const r = evaluateNeechaBhanga({ sun: 6, moon: 2, mars: 1, mercury: 5, jupiter: 8, venus: 9, saturn: 10, lagna: 0 });
    const sun = r.entries[0];
    expect(sun).toMatchObject({ planet: "sun", debilitationLord: "venus", exaltationLord: "mars", exaltedInSign: "saturn", houseFromLagna: 7, cancelled: true });
    expect(holding(r, "sun")).toEqual(["debilitation-lord-or-exalted-planet-in-kendra", "debilitation-or-exaltation-lord-in-kendra", "debilitated-planet-in-kendra"]);
    expect(sun.rules[0].by).toEqual([{ planet: "venus", from: "lagna" }]);
  });

  it("counts the planet exalted in the debilitation sign only for 7.26, and the exaltation lord only for 7.29", () => {
    // Sun in Libra; Saturn (exalted in Libra) in Cancer, a kendra from the Moon in Aries; Venus and Mars out of kendras.
    const r = evaluateNeechaBhanga({ sun: 6, moon: 0, mars: 1, mercury: 5, jupiter: 7, venus: 2, saturn: 3 });
    expect(r.references).toEqual(["moon"]);
    const sun = r.entries[0];
    expect(sun.houseFromLagna).toBeNull();
    expect(holding(r, "sun")).toEqual(["debilitation-lord-or-exalted-planet-in-kendra", "debilitated-planet-in-kendra"]);
    expect(sun.rules[0].by).toEqual([{ planet: "saturn", from: "moon" }]);
  });

  it("finds the two lords in kendras from each other (7.27) and the aspect of the sign lord (7.28)", () => {
    // Jupiter in Capricorn: Saturn rules it, the Moon rules Cancer (Jupiter's exaltation).
    // Saturn in Aries and the Moon in Libra are 7th from each other; Saturn's 10th from Aries falls on Capricorn.
    const r = evaluateNeechaBhanga({ sun: 1, moon: 6, mars: 2, mercury: 2, jupiter: 9, venus: 3, saturn: 0, lagna: 4 });
    const jupiter = r.entries.find((e) => e.planet === "jupiter")!;
    expect(jupiter.rules.find((x) => x.id === "lords-mutually-in-kendra")).toMatchObject({ holds: true, by: [{ planet: "saturn", from: "moon" }] });
    expect(jupiter.rules.find((x) => x.id === "aspected-by-sign-lord")).toMatchObject({ holds: true, by: [{ planet: "saturn" }] });
    // Capricorn is the 6th from a Leo lagna: the aspect rule holds, but not in a good house.
    expect(jupiter.houseFromLagna).toBe(6);
    expect(jupiter.aspectInGoodHouse).toBe(false);
    // Saturn in Aries is itself debilitated here.
    expect(r.entries.map((e) => e.planet)).toEqual(["jupiter", "saturn"]);
  });

  it("reports no cancellation when no rule holds, and does not count the Moon from itself", () => {
    // Moon in Scorpio; Mars (its lord) in Gemini, Venus (lord of Taurus) in Libra; no lagna.
    const r = evaluateNeechaBhanga({ sun: 1, moon: 7, mars: 2, mercury: 1, jupiter: 1, venus: 6, saturn: 1 });
    const moon = r.entries[0];
    expect(moon.exaltedInSign).toBeNull();
    expect(moon.rules.find((x) => x.id === "debilitated-planet-in-kendra")).toMatchObject({ holds: false, evaluated: false });
    expect(moon.cancelled).toBe(false);
  });

  it("evaluates only the reference-free rules without the Moon and lagna", () => {
    const r = evaluateNeechaBhanga({ sun: 6, mars: 1, mercury: 5, jupiter: 8, venus: 0, saturn: 11 });
    expect(r.references).toEqual([]);
    const sun = r.entries[0];
    expect(sun.rules.filter((x) => x.evaluated).map((x) => x.id)).toEqual(["lords-mutually-in-kendra", "aspected-by-sign-lord"]);
    // Venus in Aries aspects Libra by its 7th.
    expect(sun.rules.find((x) => x.id === "aspected-by-sign-lord")!.holds).toBe(true);
  });

  it("keeps the verse of every rule in the method", () => {
    expect(Object.values(NEECHA_BHANGA_METHOD.rules).every((t) => /^7\.(26|27|28|29|30)/.test(t))).toBe(true);
  });
});

describe("getNeechaBhanga", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("reads the frame's signs of a computed chart, and only the reference-free rules when untimed", () => {
    const moment = { date: new Date("1990-10-20T12:00:00Z"), latitude: 41.9, longitude: 12.5 };
    const timed = getNeechaBhanga(getJyotishChart(moment));
    expect(timed.frame).toBe("tropical");
    expect(timed.references).toEqual(["lagna", "moon"]);
    // The Sun is tropically in Libra on 20 October.
    expect(timed.entries.find((e) => e.planet === "sun")?.signIndex).toBe(6);
    const sidereal = getNeechaBhanga(getJyotishChart(moment), { frame: "lahiri" });
    expect(sidereal.entries.find((e) => e.planet === "sun")).toBeDefined();
    const untimed = getNeechaBhanga(getJyotishChart({ ...moment, timed: false }));
    expect(untimed.references).toEqual([]);
    for (const e of untimed.entries) expect(e.rules.filter((r) => r.evaluated).length).toBe(2);
  });
});

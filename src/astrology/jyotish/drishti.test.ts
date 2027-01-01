import { describe, expect, it } from "vitest";
import { getBaseSputaDrishti, getSputaDrishti, getSputaDrishtiMatrix, getSpecialDrishtiAddition, hasGrahaDrishti } from "./drishti";

describe("sputa drishti base curve", () => {
  it("follows the BPHS breakpoints and is continuous", () => {
    const points: Array<[number, number]> = [
      [0, 0], [29.99, 0], [30, 0], [60, 15], [90, 45], [120, 30], [150, 0], [180, 60], [240, 30], [300, 0], [330, 0],
    ];
    for (const [d, v] of points) expect(getBaseSputaDrishti(d)).toBeCloseTo(v, 6);
    for (let d = 30.5; d < 300; d += 0.5) {
      expect(Math.abs(getBaseSputaDrishti(d) - getBaseSputaDrishti(d - 0.001))).toBeLessThan(0.01);
    }
    expect(getBaseSputaDrishti(540)).toBe(getBaseSputaDrishti(180));
    expect(getBaseSputaDrishti(-180)).toBe(60);
  });

  it("reproduces the verses' worked examples (general curve and the curve model of the special aspects)", () => {
    const at = (planet: Parameters<typeof getSputaDrishti>[2], d: number) => getSputaDrishti(0, d, planet).value;
    // Sun, Moon, Mercury, Venus.
    expect(at("sun", 255)).toBeCloseTo(22.5, 9);
    expect(at("sun", 175)).toBeCloseTo(50, 9);
    expect(at("sun", 138)).toBeCloseTo(12, 9);
    expect(at("sun", 113)).toBeCloseTo(33.5, 9);
    expect(at("sun", 65)).toBeCloseTo(20, 9);
    expect(at("sun", 36)).toBeCloseTo(3, 9);
    // Saturn.
    expect(at("saturn", 36)).toBeCloseTo(12, 9);
    expect(at("saturn", 281)).toBeCloseTo(38, 9);
    expect(at("saturn", 86)).toBeCloseTo(47, 9);
    expect(at("saturn", 262)).toBeCloseTo(52, 9);
    // Mars.
    expect(at("mars", 95)).toBeCloseTo(55, 9);
    expect(at("mars", 215)).toBeCloseTo(55, 9);
    expect(at("mars", 72)).toBeCloseTo(33, 9);
    expect(at("mars", 192)).toBeCloseTo(60, 9);
    // Jupiter, with the 8th-sign reading that ends the aspect at 300.
    expect(at("jupiter", 95)).toBeCloseTo(47.5, 9);
    expect(at("jupiter", 215)).toBeCloseTo(47.5, 9);
    expect(at("jupiter", 125)).toBeCloseTo(50, 9);
    expect(at("jupiter", 245)).toBeCloseTo(52.5, 9);
  });

  it("keeps the curve model continuous and within 0-60, with full aspects at the special signs", () => {
    for (const planet of ["mars", "jupiter", "saturn"] as const) {
      for (let d = 0.25; d < 360; d += 0.25) {
        const v = getSputaDrishti(0, d, planet).value;
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(60);
        expect(Math.abs(v - getSputaDrishti(0, d - 0.001, planet).value), `${planet} ${d}`).toBeLessThan(0.01);
      }
    }
    expect(getSputaDrishti(0, 60, "saturn").value).toBe(60);
    expect(getSputaDrishti(0, 270, "saturn").value).toBe(60);
    expect(getSputaDrishti(0, 90, "mars").value).toBe(60);
    expect(getSputaDrishti(0, 210, "mars").value).toBe(60);
    expect(getSputaDrishti(0, 120, "jupiter").value).toBe(60);
    expect(getSputaDrishti(0, 240, "jupiter").value).toBe(60);
    expect(getSputaDrishti(0, 299.9, "jupiter").value).toBeCloseTo(0.05, 9);
  });

  it("adds the special aspects as constants in the additive model", () => {
    expect(getSpecialDrishtiAddition("mars", 90)).toBe(15);
    expect(getSpecialDrishtiAddition("mars", 210)).toBe(15);
    expect(getSpecialDrishtiAddition("mars", 120)).toBe(0);
    expect(getSpecialDrishtiAddition("jupiter", 120)).toBe(30);
    expect(getSpecialDrishtiAddition("jupiter", 269.9)).toBe(30);
    expect(getSpecialDrishtiAddition("saturn", 60)).toBe(45);
    expect(getSpecialDrishtiAddition("saturn", 299)).toBe(45);
    expect(getSpecialDrishtiAddition("sun", 90)).toBe(0);
    // Full value at the exact special houses; the additive Saturn passes 60.
    const additive = { special: "additive" } as const;
    expect(getSputaDrishti(0, 90, "mars", additive).value).toBe(60);
    expect(getSputaDrishti(0, 120, "jupiter", additive).value).toBe(60);
    expect(getSputaDrishti(0, 60, "saturn", additive).value).toBe(60);
    expect(getSputaDrishti(0, 86, "saturn", additive).value).toBe(86);
    expect(getSputaDrishti(0, 60, "saturn", { special: false }).value).toBe(15);
  });

  it("gives the nodes no aspect unless asked, and then only the base curve", () => {
    expect(getSputaDrishti(0, 180, "rahu").value).toBe(0);
    expect(getSputaDrishti(0, 180, "ketu", { nodes: true }).value).toBe(60);
  });
});

describe("sputa drishti between points", () => {
  it("measures from the aspecting planet to the aspected point", () => {
    // 195.65 degrees ahead: (300 - 195.65) / 2.
    expect(getSputaDrishti(14, 209.65, "moon").value).toBeCloseTo(52.175, 9);
    // The reverse direction is a different angle (164.35): (164.35 - 150) x 2.
    expect(getSputaDrishti(209.65, 14, "mercury").value).toBeCloseTo(28.7, 9);
    // Same sign, a few degrees apart: no aspect.
    expect(getSputaDrishti(190, 209, "sun").value).toBe(0);
  });

  it("builds a matrix keyed by aspecting body", () => {
    const points = { sun: 190, moon: 14, mercury: 209.65, venus: 164.5, mars: 283.8, jupiter: 104.2, saturn: 74.9, lagna: 32.6 };
    const { matrix, entries } = getSputaDrishtiMatrix(points);
    expect(matrix.moon.mercury).toBeCloseTo(52.175, 9);
    expect(matrix.mercury.moon).toBe(getSputaDrishti(points.mercury, points.moon, "mercury").value);
    expect(Object.keys(matrix)).not.toContain("lagna");
    expect(entries).toHaveLength(7 * 7);
    expect(getSputaDrishtiMatrix({ ...points, rahu: 100 }, { nodes: true }).matrix.rahu).toBeDefined();
  });
});

describe("whole-sign graha drishti", () => {
  it("gives every planet the 7th and the special houses to Mars, Jupiter and Saturn", () => {
    expect(hasGrahaDrishti("sun", 0, 6)).toBe(true);
    expect(hasGrahaDrishti("sun", 0, 3)).toBe(false);
    expect(hasGrahaDrishti("mars", 0, 3)).toBe(true);
    expect(hasGrahaDrishti("mars", 0, 7)).toBe(true);
    expect(hasGrahaDrishti("jupiter", 10, 2)).toBe(true);
    expect(hasGrahaDrishti("saturn", 11, 1)).toBe(true);
    expect(hasGrahaDrishti("saturn", 11, 8)).toBe(true);
    for (const node of ["rahu", "ketu"] as const) expect(Array.from({ length: 12 }, (_, s) => hasGrahaDrishti(node, 0, s)).some(Boolean)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { getArgalaFromLongitudes, type ArgalaLongitudeResult } from "./argala";
import type { NineLongitudes } from "./jaimini-strength";

function fromChart(overrides: Partial<NineLongitudes> = {}): NineLongitudes {
  return { sun: 125, moon: 127, mars: 99, mercury: 135, jupiter: 95, venus: 134, saturn: 100, rahu: 183, ketu: 3, ...overrides };
}

function forming(result: ArgalaLongitudeResult, house: number) {
  return result.channels.find((channel) => channel.house === house && channel.kind === "argala");
}

describe("getArgalaFromLongitudes", () => {
  it("uses whole-sign pairs and substitutes only the trine under the BPHS option", () => {
    const chart = fromChart({ jupiter: 245, mars: 123, ketu: 65, rahu: 245 });
    const ninth = getArgalaFromLongitudes("Aries", chart);
    expect(forming(ninth, 9)).toMatchObject({
      sign: "Sagittarius", bodies: ["jupiter", "rahu"], pairedHouse: 5, grade: "medium",
    });
    const fifth = getArgalaFromLongitudes(0, chart, { trine: "bphs" });
    expect(forming(fifth, 5)).toMatchObject({ sign: "Leo", pairedHouse: 9, grade: "major" });
    expect(forming(fifth, 9)).toBeUndefined();
  });

  it("normalizes longitude degrees and reverses only from Ketu's sign", () => {
    const chart = fromChart({ jupiter: -2, mercury: 30, rahu: 183, ketu: 360 });
    const reverse = getArgalaFromLongitudes(0, chart);
    expect(reverse.countingDirection).toBe("reverse");
    expect(forming(reverse, 2)).toMatchObject({ sign: "Pisces", bodies: ["jupiter"], outcome: "blocked-by-count" });
    const fromRahu = getArgalaFromLongitudes(6, chart);
    expect(fromRahu.countingDirection).toBe("forward");
    expect(fromRahu.channels).toContainEqual(expect.objectContaining({ house: 11, kind: "argala", sign: "Leo" }));
  });

  it("settles equal headcounts before First Strength, even against a lone node", () => {
    const chart = fromChart({ jupiter: 32, rahu: 339, ketu: 159 });
    const result = getArgalaFromLongitudes(0, chart);
    const argala = forming(result, 2);
    expect(argala).toMatchObject({ outcome: "blocked-by-count", unobstructed: false });
    expect(argala).not.toHaveProperty("firstStrength");
    expect(result.channels).toContainEqual(expect.objectContaining({
      kind: "virodha", house: 12, pairedHouse: 2, totalCount: 1, embodiedCount: 0,
    }));
  });

  it("keeps a forming body with a node when the sole opposing node has zero embodied bodies", () => {
    const chart = fromChart({ venus: 41, rahu: 44, ketu: 224 });
    expect(forming(getArgalaFromLongitudes(10, chart), 4)).toMatchObject({
      totalCount: 2, embodiedCount: 1, outcome: "survives-opposition", unobstructed: true,
      firstStrength: { signA: 1, signB: 7, relation: "stronger", decidedBy: "karaka-presence" },
    });
  });

  it("uses real dignity when the node changes headcount but embodied counts tie", () => {
    const chart = fromChart({ sun: 10, jupiter: 262, rahu: 263, ketu: 83 });
    expect(forming(getArgalaFromLongitudes(10, chart), 11)).toMatchObject({
      bodies: ["jupiter", "rahu"], totalCount: 2, embodiedCount: 1,
      outcome: "blocked-by-strength", unobstructed: false,
      firstStrength: { signA: 8, signB: 0, relation: "weaker", decidedBy: "dignity" },
    });
    const reversedDignities = fromChart({ saturn: 10, jupiter: 262, rahu: 263, ketu: 83 });
    expect(forming(getArgalaFromLongitudes(10, reversedDignities), 11)).toMatchObject({
      outcome: "survives-opposition", firstStrength: { relation: "stronger", decidedBy: "dignity" },
    });
  });

  it("keeps argala under fewer equally strong obstructors by default and supports a strict tie", () => {
    // Mapped placements with two equal-strength movable signs and unequal total body counts.
    const chart = fromChart({ sun: 10, saturn: 200, mars: 220, venus: 40, moon: 244, mercury: 245, jupiter: 250, rahu: 5, ketu: 65 });
    const strict = getArgalaFromLongitudes("Capricorn", chart, { strengthTie: "obstruct" });
    expect(strict.strengthTie).toBe("obstruct");
    expect(forming(strict, 4)).toMatchObject({
      outcome: "blocked-by-strength", unobstructed: false,
      firstStrength: { relation: "equal", winner: null, decidedBy: null },
    });
    const alternate = getArgalaFromLongitudes("Capricorn", chart);
    expect(alternate.strengthTie).toBe("survive");
    expect(forming(alternate, 4)).toMatchObject({ outcome: "survives-opposition", unobstructed: true });
  });

  it("passes First Strength options to the comparator and returns its evidence", () => {
    const chart = fromChart({ sun: 10, saturn: 200, mars: 220, venus: 41, moon: 244, mercury: 245, jupiter: 250, rahu: 5, ketu: 65 });
    // Aries (Sun exalted) vs Libra (Saturn exalted); Mars own in Scorpio at 10°, Venus own in Taurus at 11°.
    // The default has no degrees tier: the lords' signs tie and the counts tie (7 and 7), so the argala survives.
    expect(forming(getArgalaFromLongitudes(9, chart), 4)).toMatchObject({
      outcome: "survives-opposition",
      firstStrength: { relation: "equal", decidedBy: null, options: { lordReading: "sign", lordDegrees: false } },
    });
    // The older lordDegrees tier lets Venus's later degree decide for Libra.
    const result = getArgalaFromLongitudes(9, chart, { firstStrength: { lordDegrees: true } });
    expect(forming(result, 4)).toMatchObject({
      outcome: "blocked-by-strength", firstStrength: { relation: "weaker", decidedBy: "lord-degrees", options: { lordDegrees: true } },
    });
  });

  it("keeps the third's obstruction and independent intervention, with separate body lists", () => {
    const chart = fromChart({ sun: 200, moon: 64, mercury: 66, mars: 68, jupiter: 70, saturn: 310, rahu: 34, ketu: 214 });
    const result = getArgalaFromLongitudes(0, chart);
    expect(result.thirdPlace).toEqual({ malefics: ["moon", "mars", "mercury"], benefics: ["jupiter"], nature: "natural", vipareeta: true });
    expect(forming(result, 11)).toMatchObject({ outcome: "blocked-by-count", unobstructed: false });
    expect(result.channels).toContainEqual(expect.objectContaining({
      house: 3, kind: "virodha", pairedHouse: 11, bodies: ["moon", "mars", "mercury", "jupiter"],
    }));
    expect(forming(result, 3)).toMatchObject({
      house: 3, outcome: "vipareeta", vipareeta: true, grade: "major", pairedHouse: null,
      unobstructed: true, bodies: ["moon", "mars", "mercury"],
    });
  });

  it("distinguishes no opposition from a failed opposition, and a third-place tie from a majority", () => {
    const chart = fromChart({ sun: 300, moon: 64, mars: 65, jupiter: 95, rahu: 211, ketu: 31 });
    const result = getArgalaFromLongitudes(0, chart);
    expect(forming(result, 2)).toMatchObject({ outcome: "unopposed", unobstructed: true, grade: "minor" });
    expect(forming(result, 2)).not.toHaveProperty("firstStrength");
    expect(result.thirdPlace).toEqual({ malefics: ["mars"], benefics: ["moon"], nature: "natural", vipareeta: false });
    expect(forming(result, 3)).toBeUndefined();
  });

  it("rejects incomplete or non-finite longitudes even in charts that need no comparison", () => {
    expect(() => getArgalaFromLongitudes(0, fromChart({ ketu: undefined }))).toThrow(/ketu/);
    expect(() => getArgalaFromLongitudes(0, fromChart({ sun: NaN }))).toThrow(/sun/);
  });
});

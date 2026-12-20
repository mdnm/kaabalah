import { describe, expect, it } from "vitest";
import { calculateYogada, type YogadaInput } from "./yogada";

const inputs: YogadaInput = {
  ascendant: 128.5,
  timeLagnas: { bhava: 331, hora: 241, ghatika: 250 },
  longitudes: {
    sun: 100, moon: 185, mars: 158.5, mercury: 129, jupiter: 275, venus: 141.5, saturn: 115,
    rahu: 79, ketu: 259,
  },
};

describe("calculateYogada", () => {
  it("returns all eighteen rows in worksheet order and all nine graha columns", () => {
    const result = calculateYogada(inputs);
    expect(result.dignity.map(d => d.division)).toEqual([1, 9, 3]);
    expect(result.dignity[0].rows.find(r => r.body === "jupiter")?.dignity).toBe("debilitated");
    expect(result.bodies).toEqual(["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"]);
    expect(result.rows.map((row) => row.kind === "time-lagna"
      ? [row.division, row.lagna]
      : [row.axisDivision, row.division])).toEqual([
      [1, "bhava"], [1, "hora"], [1, "ghatika"],
      [9, "bhava"], [9, "hora"], [9, "ghatika"],
      [3, "bhava"], [3, "hora"], [3, "ghatika"],
      [1, 1], [1, 9], [1, 3], [9, 9], [9, 1], [9, 3], [3, 3], [3, 1], [3, 9],
    ]);
    for (const { cells } of result.rows) expect(Object.keys(cells)).toEqual(result.bodies);
  });

  it("marks occupation and rasi drishti, including nodes and coincident time lagnas", () => {
    const { rows, tallies } = calculateYogada(inputs);
    expect(rows[0].cells).toMatchObject({ mars: "rasi-drishti", rahu: "rasi-drishti", sun: null });
    expect(rows[1].cells).toMatchObject({ ketu: "occupation", sun: null });
    expect(rows[2].cells).toMatchObject({ ketu: "occupation" });
    expect(tallies.mars.time[0]).toEqual({ division: 1, hits: 3, yogaHits: 3 });
    expect(tallies.ketu.time[0]).toEqual({ division: 1, hits: 3, yogaHits: 3 });
  });

  it("uses the same axis signs across divisions and counts a double-sided yoga once", () => {
    const { rows, tallies } = calculateYogada(inputs);
    expect(rows.slice(12, 15)).toMatchObject([
      { division: 9, firstSignIndex: 2, seventhSignIndex: 8, cells: { mars: { first: "rasi-drishti", seventh: "rasi-drishti" } } },
      { division: 1, firstSignIndex: 2, seventhSignIndex: 8, cells: { mars: { first: "rasi-drishti", seventh: "rasi-drishti" } } },
      { division: 3, firstSignIndex: 2, seventhSignIndex: 8, cells: { mars: { first: "rasi-drishti", seventh: "rasi-drishti" } } },
    ]);
    expect(tallies.mars.horizon[1]).toEqual({ axisDivision: 9, firstHits: 3, seventhHits: 3, yogaHits: 3 });
    expect(tallies.mars.threeHitYogas).toBe(2);
    expect(tallies.mars.twoHitEquivalents).toBe(tallies.mars.twoHitYogas + 4);
  });

  it("keeps a seventh-side hit from turning two first-side hits into a three-hit yoga", () => {
    const { rows, tallies } = calculateYogada({ ...inputs, ascendant: 135.2 });
    expect(rows.slice(12, 15).map((row) => row.cells.jupiter)).toEqual([
      { first: null, seventh: "occupation" },
      { first: "rasi-drishti", seventh: null },
      { first: "rasi-drishti", seventh: null },
    ]);
    expect(tallies.jupiter.horizon[1]).toEqual({ axisDivision: 9, firstHits: 2, seventhHits: 1, yogaHits: 2 });
  });
});

import { describe, expect, it } from "vitest";
import { getFocalBhavas, getJaiminiKemadruma } from "./jaimini-yogas";

const longitudes = {
  sun: 128,
  moon: 94,
  mars: 45,
  mercury: 135,
  jupiter: 246,
  venus: 294,
  saturn: 221,
  rahu: 70,
  ketu: 250,
} as const;

describe("Jaimini Kemadruma", () => {
  const options = { lagnaSignIndex: 0, atmakaraka: "saturn" } as const;

  it("distinguishes conditional Mercury from the fixed malefic list", () => {
    const chart = { ...longitudes, sun: 215, moon: 300, mercury: 222, jupiter: 100, venus: 160, saturn: 40 };
    const result = getJaiminiKemadruma(chart, options);
    expect(result.mercuryNature?.kruraShare).toBe(1);
    expect(result.natal[0].present).toBe(true);
    expect(getJaiminiKemadruma(chart, { ...options, mercury: "fixed-list" }).natal[0].present).toBe(false);
  });

  it("finds equal positive occupancy and reports the Moon's aspect to each place", () => {
    const { natal: [lagna] } = getJaiminiKemadruma(longitudes, options);
    expect(lagna).toMatchObject({
      present: true,
      second: { signIndex: 1, occupants: ["mars"], moonAspects: true },
      eighth: { signIndex: 7, occupants: ["saturn"], moonAspects: true },
      moonAspect: "both-sides",
    });
    const oneSide = getJaiminiKemadruma({ ...longitudes, moon: 8 }, options).natal[0];
    expect(oneSide.moonAspect).toBe("one-side");
  });

  it("rejects empty pairs, unequal pairs and pairs containing a benefic", () => {
    const empty = { ...longitudes, mars: 65, saturn: 195 };
    expect(getJaiminiKemadruma(empty, options).natal[0].present).toBe(false);
    const unequal = { ...longitudes, sun: 39 };
    expect(getJaiminiKemadruma(unequal, options).natal[0].present).toBe(false);
    const mixed = { ...longitudes, jupiter: 40 };
    expect(getJaiminiKemadruma(mixed, options).natal[0]).toMatchObject({
      present: false,
      second: { malefics: ["mars"], otherOccupants: ["jupiter"] },
    });
  });

  it("counts both nodes and uses the D1 Moon phase for malefic occupancy", () => {
    const nodes = { ...longitudes, mars: 70, saturn: 250, rahu: 35, ketu: 215 };
    expect(getJaiminiKemadruma(nodes, options).natal[0]).toMatchObject({
      present: true,
      second: { malefics: ["rahu"] },
      eighth: { malefics: ["ketu"] },
    });
    const moon = { ...longitudes, saturn: 250, moon: 215 };
    expect(getJaiminiKemadruma(moon, options).natal[0].present).toBe(false);
    const waning = { ...moon, sun: 230, saturn: 280 };
    expect(getJaiminiKemadruma(waning, options).natal[0]).toMatchObject({
      present: false,
      eighth: { malefics: ["sun", "moon"] },
    });
  });

  it("reverses an even sign, supports forward counting and echoes the dasha and D9 geometry", () => {
    const input = { ...options, lagnaSignIndex: 1, padaSignIndex: 0, dashaSignIndex: 0 };
    const result = getJaiminiKemadruma(longitudes, input);
    expect(result.method.counting).toBe("odd-even");
    expect(result.natal.map(({ reference, division, signIndex, second, eighth }) =>
      [reference, division, signIndex, second.signIndex, eighth.signIndex],
    )).toEqual([
      ["lagna", 1, 1, 0, 6],
      ["pada", 1, 0, 1, 7],
      ["atmakaraka", 1, 7, 6, 0],
      ["svamsa", 9, 6, 7, 1],
    ]);
    expect(result.dasha).toMatchObject({ reference: "dasha", present: true, natalPresent: true });
    expect(getJaiminiKemadruma(longitudes, { ...input, counting: "forward" }).natal[0]).toMatchObject({
      second: { signIndex: 2 },
      eighth: { signIndex: 8 },
    });
  });
});

describe("focal bhavas", () => {
  it("tracks outgoing aspects and incoming lordship separately, counting houses forward", () => {
    const result = getFocalBhavas(longitudes, {
      atmakaraka: "saturn",
      geometry: { kind: "whole-sign", lagnaSignIndex: 1 },
    });
    expect(result.lagnaLord).toBe("venus");
    expect(result.bhavas[0]).toMatchObject({
      house: 1, signIndex: 1, count: 2,
      contacts: [
        { planet: "venus", role: "lagna-lord-to-bhava", kind: "rasi-aspect" },
        { planet: "venus", role: "bhava-lord-to-atmakaraka", kind: "rasi-aspect" },
      ],
    });
    expect(result.bhavas[2]).toMatchObject({
      house: 3, signIndex: 3, lord: "moon", count: 3,
      contacts: [
        { planet: "saturn", role: "atmakaraka-to-bhava", kind: "rasi-aspect" },
        { planet: "moon", role: "bhava-lord-to-lagna", kind: "rasi-aspect" },
        { planet: "moon", role: "bhava-lord-to-atmakaraka", kind: "rasi-aspect" },
      ],
    });
    expect(result.bhavas[6].contacts).toContainEqual({
      planet: "saturn", role: "atmakaraka-to-bhava", kind: "conjunction",
      planetSignIndex: 7, targetSignIndex: 7,
    });
  });

  it("keeps both readings when the lagna lord is also the Atmakaraka", () => {
    const geometry = { kind: "whole-sign", lagnaSignIndex: 0 } as const;
    const shared = getFocalBhavas(longitudes, { atmakaraka: "mars", geometry });
    expect(shared.bhavas[1].mergedRoleCount).toBe(shared.bhavas[1].count - 1);
    expect(shared.bhavas.every(b => b.lagnaLordContact === null)).toBe(true);
    const separate = getFocalBhavas({ ...longitudes, venus: 42 }, { atmakaraka: "saturn", geometry });
    expect(separate.bhavas[1].lagnaLordContact).toMatchObject({ planet: "venus", kind: "conjunction" });
    expect(separate.bhavas[1].count).toBe(separate.bhavas[1].mergedRoleCount);
  });

  it("keeps occupation separate from conjunction and honors supplied houses", () => {
    const geometry = {
      kind: "cusps", cuspSignIndices: [0,1,2,3,4,5,6,7,8,9,10,11],
      cuspConjunctions: { sun: [], moon: [], mars: [], mercury: [], jupiter: [], venus: [], saturn: [] },
    } as const;
    const occupancy = { sun: 5, moon: 4, mars: 1, mercury: 5, jupiter: 9, venus: 10, saturn: 8 };
    const contact = expect.objectContaining({ planet: "mars", kind: "occupation" });
    expect(getFocalBhavas(longitudes, { atmakaraka: "venus", geometry }).bhavas[1].contacts).toContainEqual(contact);
    const supplied = getFocalBhavas(longitudes, { atmakaraka: "venus", geometry: { ...geometry, occupancy } });
    expect(supplied.bhavas[0].contacts).toContainEqual(contact);
    expect(supplied.bhavas[1].contacts).not.toContainEqual(contact);
  });

  it("takes a planet in the sign of a cusp as with that cusp when no conjunctions are given", () => {
    // Mars (Taurus) with cusps 1 and 2, no cusp in Gemini or Sagittarius.
    const cuspSignIndices = [1, 1, 3, 4, 5, 6, 7, 7, 9, 10, 11, 0] as const;
    const { method, bhavas } = getFocalBhavas(longitudes, { atmakaraka: "mars", geometry: { kind: "cusps", cuspSignIndices } });
    expect(method).toMatchObject({ geometry: "cusps", cuspConjunctions: "sign" });
    const joined = bhavas.filter((b) => b.contacts.some((c) => c.role === "atmakaraka-to-bhava" && c.kind === "conjunction"));
    expect(joined.map((b) => b.house)).toEqual([1, 2]);
    // Jupiter stands in Sagittarius, which holds no cusp, and rules only the 11th here.
    expect(bhavas.filter((b) => b.lord === "jupiter").map((b) => b.house)).toEqual([11]);
  });

  it("preserves repeated cusp signs and explicit conjunctions without inferring an orb", () => {
    const result = getFocalBhavas(longitudes, {
      atmakaraka: "venus",
      geometry: {
        kind: "cusps",
        cuspSignIndices: [1, 1, 3, 4, 5, 6, 7, 7, 9, 10, 11, 0],
        cuspConjunctions: { sun: [], moon: [], mars: [], mercury: [], jupiter: [], venus: [9, 10], saturn: [] },
      },
    });
    const roles = [
      { planet: "venus", role: "lagna-lord-to-bhava", kind: "conjunction" },
      { planet: "venus", role: "atmakaraka-to-bhava", kind: "conjunction" },
    ];
    expect(result.bhavas[8].contacts.filter(({ kind }) => kind === "conjunction")).toMatchObject(roles);
    expect(result.bhavas[9].contacts.filter(({ kind }) => kind === "conjunction")).toMatchObject(roles);
    expect(result.bhavas.slice(0, 2).map(({ lord }) => lord)).toEqual(["venus", "venus"]);
    expect(result.bhavas[7].contacts).toContainEqual({
      planet: "venus", role: "lagna-lord-to-bhava", kind: "rasi-aspect",
      planetSignIndex: 9, targetSignIndex: 7,
    });
  });
});

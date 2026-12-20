import { describe, expect, it } from "vitest";
import { getArudhaPada, getArudhaPadas, getRasiPadas, getUpapada, getUpapadaSunCondition } from "./padas";
import { GRAHAS } from "./relationships";

const placements = (overrides: Partial<Record<(typeof GRAHAS)[number], number>> = {}) =>
  Object.fromEntries(GRAHAS.map((graha) => [graha, overrides[graha] ?? 0])) as Record<(typeof GRAHAS)[number], number>;

describe("Jaimini padas", () => {
  it("selects the second for odd and twelfth for even lagnas before projecting forward", () => {
    const signs = placements({ jupiter: 3 });
    const base = "odd-second-even-twelfth";
    expect(getUpapada(signs, { base, lagnaSignIndex: 0 }).baseSignIndex).toBe(1);
    expect(getUpapada(signs, { base, lagnaSignIndex: 7 }).baseSignIndex).toBe(6);
    expect(getUpapada(signs, { base: "second", lagnaSignIndex: 7 })).toMatchObject({
      baseSignIndex: 8, signLord: "jupiter", distance: 8, signIndex: 10,
    });
  });

  it("counts forward for padas regardless of source sign parity", () => {
    expect(getArudhaPada(0, 3)).toMatchObject({ distance: 4, countDirection: "forward", projectedSignIndex: 6, exception: "seventh-to-fourth", signIndex: 3 });
    expect(getArudhaPada(1, 4)).toMatchObject({ distance: 4, countDirection: "forward", projectedSignIndex: 7, exception: "seventh-to-fourth", signIndex: 4 });
    expect(getArudhaPada(1, 5)).toMatchObject({ distance: 5, projectedSignIndex: 9, exception: null, signIndex: 9 });
  });

  it("applies the 1st/7th projection exceptions", () => {
    expect(getArudhaPada(0, 0)).toMatchObject({ projectedSignIndex: 0, signIndex: 9, exception: "source-to-tenth" });
    expect(getArudhaPada(0, 6)).toMatchObject({ projectedSignIndex: 0, signIndex: 9, exception: "source-to-tenth" });
    expect(getArudhaPada(0, 9)).toMatchObject({ projectedSignIndex: 6, signIndex: 3, exception: "seventh-to-fourth" });
  });

  it("reproduces the full projection table for every source sign", () => {
    const expectedHouses = [10, 3, 5, 4, 9, 11, 10, 3, 5, 4, 9, 11];
    for (let source = 0; source < 12; source++) {
      expectedHouses.forEach((house, offset) => {
        expect(getArudhaPada(source, (source + offset) % 12)).toMatchObject({
          distance: offset + 1,
          signIndex: (source + house - 1) % 12,
        });
      });
    }
  });

  it("calculates every rasi pada with classical rulers for Scorpio and Aquarius", () => {
    const rows = getRasiPadas(placements({ mars: 0, saturn: 4 }));
    expect(rows.map(({ sourceSignIndex }) => sourceSignIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(rows[7]).toMatchObject({ signLord: "mars", distance: 6, signIndex: 5 });
    expect(rows[10]).toMatchObject({ signLord: "saturn", distance: 7, projectedSignIndex: 10, signIndex: 7 });
  });

  it("calculates all twelve padas from the supplied cusp signs", () => {
    const result = getArudhaPadas([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], placements());
    expect(result).toHaveLength(12);
    expect(result.map(({ house }) => house)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(result[0]).toMatchObject({ sourceSignIndex: 0, lordSignIndex: 0, signIndex: 9, exception: "source-to-tenth" });
    expect(result[1]).toMatchObject({ sourceSignIndex: 1, lordSignIndex: 0, countDirection: "forward" });
  });

  it("requires the actual 10th-cusp sign for default Upapada and supports explicit 12th/2nd bases", () => {
    const signs = placements({ saturn: 3, venus: 6, jupiter: 9 });
    expect(getUpapada(signs, { tenthCuspSignIndex: 4 })).toMatchObject({ base: "tenth", baseSignIndex: 4, signLord: "sun" });
    expect(getUpapada(signs, { base: "twelfth", lagnaSignIndex: 0 })).toMatchObject({ base: "twelfth", baseSignIndex: 11, signLord: "jupiter" });
    expect(getUpapada(signs, { base: "second", lagnaSignIndex: 0 })).toMatchObject({ base: "second", baseSignIndex: 1, signLord: "venus" });
    expect(() => getUpapada(signs, { tenthCuspSignIndex: undefined } as never)).toThrow("tenthCuspSignIndex");
  });

  it("rejects invalid sign indices and incomplete cusp arrays", () => {
    expect(() => getArudhaPada(12, 0)).toThrow("sourceSignIndex");
    expect(() => getArudhaPadas([0, 1] as never, placements())).toThrow("exactly 12");
    expect(() => getUpapada(placements(), { tenthCuspSignIndex: 12 })).toThrow("tenthCuspSignIndex");
    expect(() => getArudhaPadas(Array<number>(12), placements())).toThrow("cuspSignIndices[0]");
  });

  it("classifies the Sun by sign for BPHS 30.6", () => {
    expect(getUpapadaSunCondition(6)).toEqual({
      signIndex: 6, dispositor: "venus", naturalRelationship: "enemy", debilitated: true, malefic: true,
    });
    expect(getUpapadaSunCondition(9)).toMatchObject({
      dispositor: "saturn", naturalRelationship: "enemy", debilitated: false, malefic: true,
    });
    expect(getUpapadaSunCondition(2)).toMatchObject({
      dispositor: "mercury", naturalRelationship: "neutral", debilitated: false, malefic: false,
    });
    const maleficSigns = Array.from({ length: 12 }, (_, sign) => getUpapadaSunCondition(sign))
      .filter(({ malefic }) => malefic)
      .map(({ signIndex }) => signIndex);
    expect(maleficSigns).toEqual([1, 6, 9, 10]);
    expect(() => getUpapadaSunCondition(-1)).toThrow("sunSignIndex");
  });
});

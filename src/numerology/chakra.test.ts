import { describe, expect, it } from "vitest";
import { CHAKRAS, getChakraProfile, SUBTLE_BODIES } from "../core";
import { getStrongestChakra, NumerologyScheduleError } from "./index";

describe("getStrongestChakra", () => {
  it("sums the four blocks and reduces the total to one digit", () => {
    expect(getStrongestChakra("1919-09-23")).toEqual({
      blocks: [5, 9, 10, 10],
      halves: [14, 20],
      reductionSteps: [34, 7],
      reducedValue: 7,
      chakra: 7,
      chakraId: "crown",
      subtleBodyId: "atmic",
      personalNote: "SI",
      viaSphere: null,
      halvedChakra: null,
    });
    expect(getStrongestChakra({ year: 1919, month: 9, day: 23 })).toEqual(getStrongestChakra("1919-09-23"));
  });

  it("reads 8 and 9 through the sphere of their number and its colour", () => {
    expect(getStrongestChakra("2000-01-05")).toMatchObject({ reducedValue: 8, viaSphere: "Hod", chakra: 2, halvedChakra: 4 });
    expect(getStrongestChakra("2000-01-06")).toMatchObject({ reducedValue: 9, viaSphere: "Yesod", chakra: 6, halvedChakra: null });
    for (const date of ["2000-01-05", "2000-01-06"]) {
      const { chakraId, viaSphere } = getStrongestChakra(date);
      expect(getChakraProfile(chakraId)!.sphere).toBe(viaSphere);
    }
  });

  it("always gives a chakra with its own body", () => {
    for (let day = 1; day <= 28; day++) {
      const { chakra, chakraId, subtleBodyId, personalNote } = getStrongestChakra({ year: 33, month: 12, day });
      expect(chakraId).toBe(CHAKRAS[chakra - 1]);
      expect(subtleBodyId).toBe(SUBTLE_BODIES[chakra - 1]);
      expect(getChakraProfile(chakra)!.subtleBody.id).toBe(subtleBodyId);
      expect(getChakraProfile(chakra)!.mantraNote).toBe(personalNote);
    }
  });

  it("covers the whole civil range and rejects an impossible date", () => {
    expect(getStrongestChakra("0001-01-01").reducedValue).toBe(3);
    expect(getStrongestChakra("9999-12-31").blocks).toEqual([4, 3, 18, 18]);
    for (const date of ["2001-02-30", "", { year: 2001, month: 2, day: 30 }]) {
      expect(() => getStrongestChakra(date)).toThrow(NumerologyScheduleError);
    }
  });
});

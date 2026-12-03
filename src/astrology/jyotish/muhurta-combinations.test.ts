import { describe, expect, it } from "vitest";
import { describeDinaYoga } from "./muhurta-factors";
import { evaluateMuhurtaCombinations } from "./muhurta-combinations";

describe("Classical Muhurta combination rules", () => {
  const matchIds = (...args: Parameters<typeof evaluateMuhurtaCombinations>) =>
    evaluateMuhurtaCombinations(...args).map(({ id }) => id);

  it("uses the number within either paksha and keeps the selected Vara explicit", () => {
    for (const tithiNumber of [1, 16]) {
      expect(matchIds({ varaRuler: "Mercury", tithiNumber, moonNakshatra: "Revati" }))
        .toEqual(["samvartaka", "utpata", "nasa"]);
      expect(matchIds({ varaRuler: "Mars", tithiNumber, moonNakshatra: "Revati" }))
        .toEqual(["amrita-vara-tithi", "siddha-vara-nakshatra-first"]);
    }
  });

  it("retains two distinct Siddha rules and the conditional mitigating rule", () => {
    const moonNakshatra = "Uttara_Bhadrapada";
    expect(matchIds({ varaRuler: "Mars", tithiNumber: 26, moonNakshatra })).toEqual([
      "amrita-vara-tithi", "sarvartha-siddhi", "siddha-vara-nakshatra-first",
      "siddha-vara-nakshatra-second", "dispels-difficulties",
    ]);
    expect(matchIds({ varaRuler: "Mercury", tithiNumber: 26, moonNakshatra })).toEqual(["subha"]);
    expect(matchIds({ varaRuler: "Mars", tithiNumber: 29, moonNakshatra })).not.toContain("dispels-difficulties");
    expect(matchIds({ varaRuler: "Mars", tithiNumber: 30, moonNakshatra })).toContain("dispels-difficulties");
  });

  it("applies full-moon-only, repetition and activity-specific conditions separately", () => {
    expect(matchIds({ varaRuler: "Mars", tithiNumber: 15, moonNakshatra: "Rohini" })).toContain("visha-triple");
    expect(matchIds({ varaRuler: "Mars", tithiNumber: 30, moonNakshatra: "Rohini" })).not.toContain("visha-triple");
    expect(matchIds({ varaRuler: "Saturn", tithiNumber: 17, moonNakshatra: "Chitra" })).toContain("dvipushkara");
    expect(matchIds({ varaRuler: "Sun", tithiNumber: 2, moonNakshatra: "Krittika" })).toContain("tripushkara");
    const sarvartha = evaluateMuhurtaCombinations({ varaRuler: "Mars", tithiNumber: 7, moonNakshatra: "Ashwini" })
      .find(({ id }) => id === "sarvartha-siddhi")!;
    expect(sarvartha.activityExclusions).toEqual(["marriage", "travel", "entering-new-home"]);
  });

  it("keeps the severity threshold for Vyaghata independent of its general classification", () => {
    const yoga = { index: 12, number: 13, name: "Vyaghata", nakshatraId: "Purva_Ashadha", lord: "venus" } as const;
    expect(describeDinaYoga({ ...yoga, elapsedFraction: 0.1499 }).particularlyUnfavorableNow).toBe(true);
    expect(describeDinaYoga({ ...yoga, elapsedFraction: 0.15 })).toMatchObject({
      unfavorableForBeneficialActivities: true, particularlyUnfavorableNadis: 9, particularlyUnfavorableNow: false,
    });
  });
});

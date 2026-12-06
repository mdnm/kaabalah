import { describe, expect, it } from "vitest";
import { describeDinaYoga, evaluatePlanetNakshatraRules } from "./muhurta-factors";
import { NAKSHATRA_IDS } from "./nakshatra";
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

describe("Classical Muhurta nakshatras counted from other planets", () => {
  const at = (id: (typeof NAKSHATRA_IDS)[number]) => ({ nakshatraIndex: NAKSHATRA_IDS.indexOf(id), nakshatraId: id });
  const base = {
    sun: at("Ashwini"), moon: at("Ashwini"), mars: at("Ashwini"), mercury: at("Ashwini"), jupiter: at("Ashwini"),
    venus: at("Ashwini"), saturn: at("Ashwini"), rahu: at("Ashwini"), conjunction: null,
  };
  const ids = (r: ReturnType<typeof evaluatePlanetNakshatraRules>) => r.planetNakshatraRules.map((m) => `${m.id}:${m.from}:${m.count}`);

  it("marks the Moon's count from Mars, Mercury, Jupiter, Venus, Saturn and Rahu", () => {
    // Mrigashira is the 5th from Ashwini: Jvalita and Parigha from Mars, and the 5th from Rahu.
    const r = evaluatePlanetNakshatraRules({ ...base, moon: at("Mrigashira"), mercury: at("Revati"), jupiter: at("Revati"), saturn: at("Bharani"), venus: at("Revati") });
    expect(ids(r)).toEqual(["jvalita:mars:5", "parigha:mars:5", "from-rahu:rahu:5"]);
    // Ardra is the 6th from Ashwini: Samahata from Saturn only.
    expect(ids(evaluatePlanetNakshatraRules({ ...base, moon: at("Ardra") }))).toEqual(["samahata:saturn:6"]);
    // Ashlesha is the 9th: Dhvajadanda and Samahata from Jupiter.
    expect(ids(evaluatePlanetNakshatraRules({ ...base, moon: at("Ashlesha") }))).toEqual(["dhvajadanda:jupiter:9", "samahata:jupiter:9"]);
    expect(ids(evaluatePlanetNakshatraRules({ ...base, moon: at("Krittika") }))).toEqual([]);
  });

  it("counts Sthula, Kantaka and Kantaka Sthula to and from Mula", () => {
    // Mars in Mula: count 1, so Kantaka is Mula itself. Sun in Jyeshtha: count 2, Sthula is Purva Ashadha; the sum 3 is Uttara Ashadha.
    const r = evaluatePlanetNakshatraRules({ ...base, mars: at("Mula"), sun: at("Jyeshtha"), moon: at("Uttara_Ashadha") });
    expect(r.kantaka).toEqual({ nakshatra: "Mula", present: false });
    expect(r.sthula).toEqual({ nakshatra: "Purva_Ashadha", present: false });
    expect(r.kantakaSthula).toEqual({ nakshatra: "Uttara_Ashadha", present: true });
  });

  it("counts Asiivisha from the last conjunction and honours the exempt nakshatras", () => {
    const conjunction = { ...at("Ashwini"), instant: new Date(0) };
    expect(evaluatePlanetNakshatraRules({ ...base, conjunction, moon: at("Bharani") }).asiivisha).toMatchObject({ count: 2, present: true, exempt: false });
    expect(evaluatePlanetNakshatraRules({ ...base, conjunction, moon: at("Krittika") }).asiivisha).toMatchObject({ count: 3, present: false });
    expect(evaluatePlanetNakshatraRules({ ...base, conjunction: { ...at("Krittika"), instant: new Date(0) }, moon: at("Rohini") }).asiivisha)
      .toMatchObject({ count: 2, present: true, exempt: true });
    expect(evaluatePlanetNakshatraRules(base).asiivisha).toBeNull();
  });
});

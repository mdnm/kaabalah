import { describe, expect, it } from "vitest";
import { approximateNameSoundGroup, evaluateKutas, evaluateNameVarna, getCompatibilityMeasurements, NAME_SOUND_GROUPS } from "./compatibility";
import { getCapacityReadings } from "./compatibility-interpretations";
import { getSputaDrishti } from "./drishti";
import { evaluateRelationshipCapacity, type CapacityLongitudes } from "./relationship-capacity";

/** Longitudes from sign and degree; defaults put every body somewhere harmless. */
const at = (signIndex: number, degree = 15) => signIndex * 30 + degree;
const base = (over: Partial<Record<keyof CapacityLongitudes, number>> = {}): CapacityLongitudes => ({
  lagna: at(0, 10),
  sun: at(4),
  moon: at(8),
  mars: at(2),
  mercury: at(4, 25),
  jupiter: at(8, 5),
  venus: at(5),
  saturn: at(10),
  rahu: at(11),
  ketu: at(5, 20),
  ...over,
});

describe("relationship capacity", () => {
  it("reads parity for each half", () => {
    // Lagna Taurus, Moon Cancer: even signs, feminine aligned, masculine (with an odd Sun) mixed.
    const c = evaluateRelationshipCapacity(base({ lagna: at(1, 10), moon: at(3) }), "feminine");
    expect(c.half).toBe(c.feminine);
    expect(c.feminine.parity).toBe("aligned");
    expect(c.masculine.parity).toBe("mixed");
  });

  it("finds Rahu or Saturn in the 4th as painful and grades the worst cruel planet", () => {
    // Lagna Aries: 4th is Cancer. Saturn there.
    const c = evaluateRelationshipCapacity(base({ saturn: at(3, 2), mars: at(3, 20) }), "feminine");
    const fromLagna = c.feminine.keyHouses.find((k) => k.from === "lagna")!;
    expect(fromLagna).toMatchObject({ house: 4, painful: true, worst: "saturn" });
    expect(fromLagna.cruel).toEqual(expect.arrayContaining(["saturn", "mars"]));
    expect(getCapacityReadings(c).map((r) => r.id)).toContain("capacity.keyHouse.painful");
  });

  it("does not count a dignified Sun in the 10th against a man", () => {
    // Lagna Aries: 10th is Capricorn. Sun there (not debilitated).
    const c = evaluateRelationshipCapacity(base({ sun: at(9) }), "masculine");
    expect(c.masculine.keyHouses.find((k) => k.from === "lagna")!.cruel).not.toContain("sun");
    // Debilitated in Libra (10th from a Capricorn lagna), it counts.
    const d = evaluateRelationshipCapacity(base({ lagna: at(9, 10), sun: at(6) }), "masculine");
    expect(d.masculine.keyHouses.find((k) => k.from === "lagna")!.cruel).toContain("sun");
  });

  it("finds Mahabhagya and its reverse from day or night and odd or even signs", () => {
    // Day: Sun 180+ degrees ahead of the lagna. Lagna Aries, Sun Libra... Libra is odd; Moon Gemini odd.
    const dayOdd = base({ lagna: at(0, 10), sun: at(6, 20), moon: at(2) });
    expect(evaluateRelationshipCapacity(dayOdd, "masculine").mahabhagya).toEqual({ day: true, pattern: "day-odd", status: "present" });
    expect(evaluateRelationshipCapacity(dayOdd, "feminine").mahabhagya.status).toBe("reverse");
    // Night: Sun below the horizon (Taurus with an Aries lagna), all even.
    const nightEven = base({ lagna: at(1, 10), sun: at(3), moon: at(5) });
    expect(evaluateRelationshipCapacity(nightEven, "feminine").mahabhagya).toEqual({ day: false, pattern: "night-even", status: "present" });
    expect(evaluateRelationshipCapacity(nightEven, null).mahabhagya.status).toBeNull();
  });

  it("counts a waning Moon's aspect as cruel at full value", () => {
    // Moon 210 degrees ahead of the Sun (waning), aspecting the lagna from the 7th sign.
    const l = base({ lagna: at(0, 10), sun: at(11, 10), moon: at(6, 10), jupiter: at(1), venus: at(2, 5), mercury: at(3), mars: at(1, 20), saturn: at(1, 25) });
    const c = evaluateRelationshipCapacity(l, "masculine");
    const moonOnLagna = getSputaDrishti(l.moon, l.lagna, "moon").value;
    const others = (["sun", "mars", "saturn"] as const).reduce((sum, b) => sum + getSputaDrishti(l[b], l.lagna, b).value, 0);
    expect(c.masculine.influence.lagna.cruel).toBeCloseTo(others + moonOnLagna, 6);
  });

  it("takes day or night from the caller when given (the sect rule), else from the ecliptic", () => {
    const l = base({ lagna: at(0, 10), sun: at(6, 20), moon: at(2) });
    expect(evaluateRelationshipCapacity(l, "masculine").mahabhagya.day).toBe(true);
    expect(evaluateRelationshipCapacity(l, "masculine", false).mahabhagya).toMatchObject({ day: false, pattern: null });
  });

  it("grades passion from Venus and Mars in the rasi and navamsa", () => {
    // Exchange: Venus in Aries, Mars in Libra (also 7th from each other).
    const strong = evaluateRelationshipCapacity(base({ venus: at(0, 20), mars: at(6, 20) }));
    expect(strong.passion.D1).toMatchObject({ exchange: true, conjunctOrAngular: true });
    expect(strong.passion.level).toBe("strong");
    expect(evaluateRelationshipCapacity(base()).passion.D1.exchange).toBe(false);
  });

  it("flags the relationship yogas", () => {
    // Three cruel planets in angles from an Aries lagna.
    const ids = (l: CapacityLongitudes) => evaluateRelationshipCapacity(l, "masculine").yogas.map((y) => y.id);
    expect(ids(base({ sun: at(0, 20), mars: at(3), saturn: at(6) }))).toContain("littleMaritalHappiness");
    expect(ids(base({ jupiter: at(11, 20) }))).toContain("wrongPartners");
    expect(ids(base({ mars: at(5, 5) }))).toContain("marsVenusConjunction");
    expect(ids(base({ sun: at(0, 20) }))).toContain("sunIn1st");
    const oral = (l: CapacityLongitudes) => evaluateRelationshipCapacity(l).sexualNature.oral;
    // Gemini lagna: the 7th lord Jupiter in Taurus, a sign of Venus.
    expect(oral(base({ lagna: at(2, 10), jupiter: at(1) }))).toContain("seventhLordWithVenus");
    // An Aries lagna, whose 7th and 2nd lord is Venus herself, does not fire it by itself.
    expect(oral(base())).not.toContain("seventhLordWithVenus");
    // Gemini lagna: the 10th lord Jupiter with Venus in Aries, aspected by Saturn from Libra: all three.
    const all3 = base({ lagna: at(2, 10), jupiter: at(0, 5), venus: at(0, 15), saturn: at(6) });
    expect(oral(all3)).toContain("tenthLordWithVenusInMarsSignAspectedBySaturn");
    expect(oral({ ...all3, saturn: at(4) })).not.toContain("tenthLordWithVenusInMarsSignAspectedBySaturn");
    // Gulika rules: Gulika and Saturn together in the 7th (Libra).
    const g = evaluateRelationshipCapacity(base({ saturn: at(6, 5) }), null, undefined, at(6, 20)).sexualNature.urge;
    expect(g).toEqual(expect.arrayContaining(["saturnAndGulikaIn7th", "gulikaWithMaleficIn7th", "saturnWithMalefic"]));
    // Gulika in Taurus (Venus's sign) with Venus in the 10th (Capricorn).
    expect(evaluateRelationshipCapacity(base({ venus: at(9) }), null, undefined, at(1)).sexualNature.urge).toContain("venusLordsGulikaIn4thOr10th");
    expect(evaluateRelationshipCapacity(base({ saturn: at(6, 5) })).sexualNature.urge).not.toContain("saturnAndGulikaIn7th");
    // Venus or Rahu in the 7th (Libra from an Aries lagna); Saturn there does not count.
    expect(evaluateRelationshipCapacity(base({ venus: at(6) })).sexualNature.duringPregnancy).toBe(true);
    expect(evaluateRelationshipCapacity(base({ saturn: at(6) })).sexualNature.duringPregnancy).toBe(false);
    expect(evaluateRelationshipCapacity(base()).sexualNature.duringPregnancy).toBe(false);
  });
});

describe("Jataka Tattva relationship rules", () => {
  const ev = (over: Partial<Record<keyof CapacityLongitudes, number>>, role: "masculine" | "feminine" | null = null) =>
    evaluateRelationshipCapacity(base(over), role);
  const ids = <T extends { id: string }>(xs: T[]) => xs.map((x) => x.id);

  it("finds fidelity yogas by house, lord, conjunction and the Karakamsha", () => {
    expect(ids(ev({}).fidelity)).not.toContain("seventhLordIn1stOr7th");
    // Aries lagna: the 7th lord Venus in the 1st.
    expect(ids(ev({ venus: at(0, 20) }).fidelity)).toEqual(expect.arrayContaining(["seventhLordIn1stOr7th", "venusTouchedByMarsSaturnOrIn7th"]));
    // Moon, Mars and Saturn together (in Leo, not the 7th): both partners.
    const together = ev({ moon: at(4, 5), mars: at(4, 10), saturn: at(4, 20) }).fidelity;
    expect(together.find((f) => f.id === "moonMarsSaturnTogether")).toEqual({ id: "moonMarsSaturnTogether", verses: ["K 49"], bothPartners: true });
    expect(ids(together)).not.toContain("moonMarsSaturnIn7th");
    // Venus (7th lord) with Rahu in Pisces, aspected by Saturn from Virgo; without that aspect, no yoga.
    expect(ids(ev({ venus: at(11, 10), rahu: at(11, 15), ketu: at(5, 15), saturn: at(5, 10) }).fidelity)).toContain("seventhLordWithNodeAspectedByMalefic");
    expect(ids(ev({ venus: at(11, 10), rahu: at(11, 15), ketu: at(5, 15) }).fidelity)).not.toContain("seventhLordWithNodeAspectedByMalefic");
    // Atmakaraka Mercury (Leo 25, navamsa Scorpio): Ketu in a Cancer navamsa is 9th from it.
    expect(ids(ev({ ketu: at(3, 1), rahu: at(9, 1) }).fidelity)).toContain("ketu9thFromKarakamsha");
    expect(ids(ev({ ketu: at(3, 10), rahu: at(9, 10) }).fidelity)).not.toContain("ketu9thFromKarakamsha");
  });

  it("reads the partner's nature with the verses behind it", () => {
    const partner = (over: Partial<Record<keyof CapacityLongitudes, number>>) => ev(over).partner;
    expect(partner({ venus: at(3, 10) }).find((p) => p.id === "devoted")?.verses).toContain("K 94");
    expect(ids(partner({ venus: at(7, 10) }))).toContain("sicklyAngry");
    const moonSaturn7 = partner({ moon: at(6, 5), saturn: at(6, 20) });
    expect(moonSaturn7.find((p) => p.id === "previouslyMarried")?.verses).toEqual(["K 97"]);
    expect(ids(moonSaturn7)).toEqual(expect.arrayContaining(["modestStanding", "difficultNature"]));
    // Saturn in a Taurus navamsa: 7th from the Karakamsha (Scorpio).
    expect(ids(partner({ saturn: at(9, 15) }))).toContain("older");
    expect(ids(partner({}))).not.toContain("older");
  });

  it("counts marriages and their timing", () => {
    // The 7th lord Venus in the 5th navamsa of Virgo, then the 1st.
    expect(ev({}).marriages.partnersByNavamsa).toBe(5);
    expect(ev({ venus: at(5, 1) }).marriages.partnersByNavamsa).toBe(1);
    // The 7th and 11th lords (Venus, Saturn) together.
    expect(ev({ saturn: at(5, 5) }).marriages.indicators.find((m) => m.id === "severalMarriages")?.verses).toContain("K 85");
    // The lagna lord Mars debilitated in a Cancer navamsa (the weak 7th lord Venus, now aspected by Mars, adds K 121).
    expect(ev({}).marriages.indicators.map((m) => m.id)).not.toContain("secondMarriage");
    expect(ev({ mars: at(3, 1) }).marriages.indicators.find((m) => m.id === "secondMarriage")?.verses).toEqual(["K 51", "K 124", "K 121"]);
    // Lagna lord within the orb of the 7th lord.
    expect(ids(ev({ mars: at(5, 10) }).marriages.indicators)).toContain("earlyMarriage");
    expect(ids(ev({}).marriages.indicators)).not.toContain("earlyMarriage");
  });

  it("applies the women's chapter only to a feminine chart", () => {
    expect(ev({}, "masculine").striJataka).toBeNull();
    expect(ev({}).striJataka).toBeNull();
    // Moon in Sagittarius with Jupiter is stronger than the Aries lagna; Sagittarius 15 is a Jupiter trimsamsa.
    const w = ev({}, "feminine").striJataka!;
    expect(w.stronger).toBe("moon");
    expect(w.strength.moon).toBeGreaterThan(w.strength.lagna);
    expect(w.trimsamsa).toEqual({ signLord: "jupiter", lord: "jupiter", quality: "virtuous" });
    expect(ev({ moon: at(8, 22) }, "feminine").striJataka!.trimsamsa).toMatchObject({ lord: "mercury", quality: "worldlyWise" });
    // 7th sign Libra (Venus); lagna navamsa Cancer, so the 7th navamsa is Capricorn (Saturn).
    expect(w.husbandNature).toEqual({ bySign: "venus", byNavamsa: "saturn" });
    expect(ids(w.husband)).toContain("movableLagna");
    expect(ids(ev({ sun: at(6, 15) }, "feminine").striJataka!.husband)).toEqual(expect.arrayContaining(["sunIn7th", "renunciation"]));
    expect(ids(ev({ jupiter: at(6, 5), venus: at(6, 20) }, "feminine").striJataka!.husband)).toContain("beneficsIn7thTwo");
    expect(ids(ev({ venus: at(0, 5), moon: at(0, 20) }, "feminine").striJataka!.traits)).toContain("venusMoonInLagna");
  });

  it("has a reading for every rule that fires", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 360;
    for (let i = 0; i < 400; i++) {
      const rahu = rnd();
      const l = base({ lagna: rnd(), sun: rnd(), moon: rnd(), mars: rnd(), mercury: rnd(), jupiter: rnd(), venus: rnd(), saturn: rnd(), rahu, ketu: (rahu + 180) % 360 });
      const c = evaluateRelationshipCapacity(l, i % 2 ? "feminine" : "masculine");
      const got = new Set(getCapacityReadings(c).map((r) => r.id));
      for (const f of c.fidelity) expect(got).toContain(`capacity.fidelity.${f.id}`);
      for (const p of c.partner) expect(got).toContain(`capacity.partner.${p.id}`);
      for (const m of c.marriages.indicators) expect(got).toContain(`capacity.marriages.${m.id}`);
      const w = c.striJataka;
      if (!w) continue;
      if (w.trimsamsa.quality) expect(got).toContain(`capacity.trimsamsa.${w.trimsamsa.quality}`);
      expect(got).toContain(`capacity.husband.${w.husbandNature.bySign}`);
      expect(got).toContain(`capacity.husband.${w.husbandNature.byNavamsa}`);
      for (const h of w.husband) expect(got).toContain(`capacity.husband.${h.id}`);
      for (const t of w.traits) expect(got).toContain(`capacity.trait.${t.id}`);
    }
  });
});

describe("name Varna dosha", () => {
  it("obstructs groups five apart, both ways", () => {
    for (const [a, b] of [["eagle", "snake"], ["tomcat", "mouse"], ["lion", "deer"], ["dog", "ram"]] as const) {
      expect(evaluateNameVarna(a, b).dosha).toBe(true);
      expect(evaluateNameVarna(b, a).dosha).toBe(true);
    }
    let count = 0;
    for (const a of NAME_SOUND_GROUPS) for (const b of NAME_SOUND_GROUPS) if (evaluateNameVarna(a, b).dosha) count++;
    expect(count).toBe(8);
  });

  it("guesses a sound group by sound and flags the ambiguous letters", () => {
    expect(approximateNameSoundGroup("Ana").group).toBe("eagle");
    expect(approximateNameSoundGroup("Charles").group).toBe("lion");
    expect(approximateNameSoundGroup("Chris").group).toBe("tomcat");
    expect(approximateNameSoundGroup("Cecilia").group).toBe("ram");
    expect(approximateNameSoundGroup("William").group).toBe("deer");
    expect(approximateNameSoundGroup("Felipe").group).toBe("mouse");
    expect(approximateNameSoundGroup("Diego")).toEqual({ group: "snake", ambiguous: true });
    expect(approximateNameSoundGroup("Tomás")).toEqual({ group: "dog", ambiguous: true });
    expect(() => approximateNameSoundGroup("123")).toThrow();
  });
});

describe("the five measurements", () => {
  it("grades respect by Stri Dirgha and the points, and the foundation by the worst of the five", () => {
    // Woman Ashwini, man Hasta: Stri Dirgha 13 (reduced).
    const m = evaluateKutas({ signIndex: 5, degreeInSign: 15, nakshatraIndex: 12, pada: 2 }, { signIndex: 0, degreeInSign: 5, nakshatraIndex: 0, pada: 2 }, { roles: { man: "A", woman: "B" } });
    const r = getCompatibilityMeasurements(m, { kuja: { balance: "one-apart" } });
    expect(r.respect).toBe(m.totalOf36 > 15 ? "acceptable" : "troublesome");
    expect(r.assertivePressure).toBe("acceptable");
    expect(r.foundation).toBe(![r.respect, r.affinity, r.obstacles, r.misfortune, r.assertivePressure].includes("troublesome"));
    expect(getCompatibilityMeasurements(m).assertivePressure).toBeNull();
  });
});

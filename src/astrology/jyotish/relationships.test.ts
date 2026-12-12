import { describe, expect, it } from "vitest";
import {
  GRAHAS,
  combineRelationships,
  getCompoundRelationship,
  getDegreeDignity,
  getNaturalRelationship,
  getRelationshipTable,
  getSignDignity,
  getTemporalRelationship,
  getMercuryNature,
  isNaturalBenefic,
} from "./relationships";

describe("planetary relationships", () => {
  it("reads the natural table from the asking planet's row", () => {
    // The Moon is Venus's enemy, while Venus is neutral in the Moon's row.
    expect(getNaturalRelationship("venus", "moon")).toBe("enemy");
    expect(getNaturalRelationship("moon", "venus")).toBe("neutral");
    for (const g of GRAHAS) expect(getNaturalRelationship("moon", g)).not.toBe("enemy");
  });

  it("makes the 2nd, 3rd, 4th, 10th, 11th and 12th signs temporary friends", () => {
    const friends = Array.from({ length: 12 }, (_, i) => getTemporalRelationship(4, (4 + i) % 12) === "friend");
    expect(friends).toEqual([false, true, true, true, false, false, false, false, false, true, true, true]);
  });

  it("combines natural and temporal relationships five ways", () => {
    expect(combineRelationships("friend", "friend")).toBe("great-friend");
    expect(combineRelationships("friend", "enemy")).toBe("neutral");
    expect(combineRelationships("neutral", "friend")).toBe("friend");
    expect(combineRelationships("neutral", "enemy")).toBe("enemy");
    expect(combineRelationships("enemy", "friend")).toBe("neutral");
    expect(combineRelationships("enemy", "enemy")).toBe("great-enemy");
  });

  it("turns a natural enemy 12th from the planet into a neutral", () => {
    expect(getCompoundRelationship("sun", "venus", { sun: 7, venus: 6 })).toBe("neutral");
    const table = getRelationshipTable({ sun: 215, moon: 100, mars: 330, mercury: 222, jupiter: 40, venus: 190, saturn: 280 });
    expect(table.sun.venus).toEqual({ natural: "enemy", temporal: "friend", compound: "neutral" });
    // Same sign is a temporary enemy: Mercury (natural neutral) becomes an enemy of the Sun.
    expect(table.sun.mercury.compound).toBe("enemy");
  });
});

describe("getDegreeDignity", () => {
  it("limits the Moon's and Mercury's exaltation and debilitation to their degree ranges", () => {
    expect(getDegreeDignity("moon", 31)).toBe("exalted");
    expect(getDegreeDignity("moon", 40)).toBe("mulatrikona");
    expect(getDegreeDignity("moon", 211)).toBe("debilitated");
    expect(getDegreeDignity("moon", 225)).toBeNull();
    expect(getDegreeDignity("mercury", 160)).toBe("exalted");
    expect(getDegreeDignity("mercury", 167)).toBe("mulatrikona");
    expect(getDegreeDignity("mercury", 175)).toBe("own");
    expect(getDegreeDignity("mercury", 340)).toBe("debilitated");
    expect(getDegreeDignity("mercury", 350)).toBeNull();
    // Other planets keep the whole sign.
    expect(getDegreeDignity("sun", 205)).toBe("debilitated");
    expect(getDegreeDignity("saturn", 205)).toBe("exalted");
  });
});

describe("dignity and natural benefics", () => {
  it("separates exaltation, mulatrikona, own sign and debilitation", () => {
    expect(getSignDignity("sun", 10)).toBe("exalted");
    expect(getSignDignity("sun", 125)).toBe("mulatrikona");
    expect(getSignDignity("sun", 145)).toBe("own");
    expect(getSignDignity("sun", 190)).toBe("debilitated");
    expect(getSignDignity("moon", 31)).toBe("exalted");
    expect(getSignDignity("moon", 40)).toBe("mulatrikona");
    expect(getSignDignity("mercury", 167)).toBe("mulatrikona");
    expect(getSignDignity("mercury", 175)).toBe("exalted");
    expect(getSignDignity("jupiter", 200)).toBeNull();
  });

  it("classifies the Moon by phase and Mercury by its sign mates", () => {
    expect(isNaturalBenefic("moon", { longitudes: { sun: 0, moon: 90 } })).toBe(true);
    expect(isNaturalBenefic("moon", { longitudes: { sun: 0, moon: 270 } })).toBe(false);
    expect(isNaturalBenefic("mercury", { longitudes: { mercury: 10, sun: 50 } })).toBe(true);
    expect(isNaturalBenefic("mercury", { longitudes: { mercury: 10, mars: 20 } })).toBe(false);
    expect(isNaturalBenefic("mercury", { longitudes: { mercury: 10, rahu: 20 } })).toBe(true);
    expect(isNaturalBenefic("mercury", { longitudes: { mercury: 10, rahu: 20 }, mercury: "bphs" })).toBe(false);
    expect(isNaturalBenefic("mercury", { longitudes: { mercury: 10, sun: 100, moon: 20 } })).toBe(false);
    expect(isNaturalBenefic("saturn", { longitudes: {} })).toBe(false);
    expect(isNaturalBenefic("jupiter", { longitudes: {} })).toBe(true);
  });

  it("reads Mercury by the majority of its company, the nearest companion deciding a tie", () => {
    // Venus and Jupiter against the Sun: gentle by two to one.
    const majority = getMercuryNature({ mercury: 10, venus: 12, jupiter: 15, sun: 20 });
    expect(majority).toMatchObject({ benefic: true, rule: "majority" });
    expect(majority.kruraShare).toBeCloseTo(1 / 3, 9);
    // Saturn and Mars against Venus: cruel; the waning Moon counts as cruel, the waxing one as gentle.
    expect(getMercuryNature({ mercury: 10, saturn: 11, mars: 12, venus: 13 }).benefic).toBe(false);
    expect(getMercuryNature({ mercury: 10, moon: 12, sun: 100 }).cruel).toEqual(["moon"]);
    expect(getMercuryNature({ mercury: 10, moon: 12, sun: 300 }).gentle).toEqual(["moon"]);
    // A tie: Venus 1 degree away beats Saturn 10 degrees away, and the reverse.
    expect(getMercuryNature({ mercury: 10, venus: 11, saturn: 20 })).toMatchObject({ benefic: true, rule: "nearest", kruraShare: 0.5 });
    expect(getMercuryNature({ mercury: 10, venus: 20, saturn: 11 }).benefic).toBe(false);
    expect(getMercuryNature({ mercury: 10 })).toMatchObject({ benefic: true, kruraShare: null, rule: "alone" });
    // The BPHS option: any one cruel planet, the waning Moon or a node.
    expect(getMercuryNature({ mercury: 10, venus: 12, jupiter: 15, sun: 20 }, "bphs").benefic).toBe(false);
    expect(getMercuryNature({ mercury: 10, moon: 12, sun: 100 }, "bphs").benefic).toBe(false);
    expect(getMercuryNature({ mercury: 10, ketu: 12 }, "bphs").benefic).toBe(false);
    expect(() => getMercuryNature({ mercury: 10 }, "x" as never)).toThrow();
    // Sun as a non-voter: its longitude still decides the Moon's phase, and it does not count as company.
    const sunSpared = getMercuryNature({ mercury: 10, sun: 5, moon: 12, venus: 14 }, "majority", { sunVotes: false });
    expect(sunSpared.cruel).toEqual([]);
    expect(sunSpared.gentle).toEqual(["venus", "moon"]);
    expect(getMercuryNature({ mercury: 10, sun: 100, moon: 12 }, "majority", { sunVotes: false }).cruel).toEqual(["moon"]);
    expect(isNaturalBenefic("mercury", { longitudes: { mercury: 10, moon: 12, sun: 100 }, sunVotes: false })).toBe(false);
    // A caller's own phase overrides the longitudes.
    expect(getMercuryNature({ mercury: 10, moon: 12 }, "majority", { moonWaxing: false }).cruel).toEqual(["moon"]);
  });
});

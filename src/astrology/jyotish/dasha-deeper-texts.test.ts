import { describe, expect, it } from "vitest";
import { DEEPER_DASHA_LEVELS, getDeeperDashaMitigation, getDeeperDashaVargas, getDeeperDashaText, listDeeperDashaTexts, readDeeperDashaTexts } from "./dasha-deeper-texts";
import { listAntardashaTexts } from "./dasha-texts";
import type { DashaLordFacts, ReadoutBody } from "./dasha-lord";

function facts(signs: Record<ReadoutBody | "lagna", number>): DashaLordFacts {
  const bodies = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const;
  return {
    signs,
    degrees: Object.fromEntries(bodies.map((b) => [b, 10])) as DashaLordFacts["degrees"],
    moonWaxing: true,
    retrograde: { sun: false, moon: false, mars: false, mercury: false, jupiter: false, venus: false, saturn: false },
  };
}
// Lagna Aries: Sun Aries, Moon and Jupiter Cancer, Mars Capricorn, Mercury Pisces, Venus Libra, Saturn Aries, Rahu Taurus, Ketu Scorpio.
const CHART = facts({ lagna: 0, sun: 0, moon: 3, mars: 9, mercury: 11, jupiter: 3, venus: 6, saturn: 0, rahu: 1, ketu: 7 });

describe("deeper dasha texts", () => {
  it("covers the same 81 pairs at every level, numbered 2 to 82 in chapter order", () => {
    const pairs = listAntardashaTexts().map((t) => `${t.maha}/${t.antar}`).sort();
    for (const level of DEEPER_DASHA_LEVELS) {
      const texts = listDeeperDashaTexts(level);
      expect(texts).toHaveLength(81);
      expect(texts.map((t) => `${t.upper}/${t.lower}`).sort()).toEqual(pairs);
      expect(texts.map((t) => Number(t.verse))).toEqual(Array.from({ length: 81 }, (_, i) => i + 2));
      for (const t of texts) {
        expect(t.effects.length).toBeGreaterThan(0);
        for (const e of t.effects) {
          expect(["favorable", "unfavorable", "mixed"]).toContain(e.tone);
          expect(e.text.en.length).toBeGreaterThan(0);
          expect(e.text.pt.length).toBeGreaterThan(0);
        }
      }
    }
    expect(getDeeperDashaText("sookshma", "saturn", "venus").chapter).toBe(62);
    expect(() => getDeeperDashaText("antar" as never, "sun", "sun")).toThrow();
    expect(() => getDeeperDashaText("prana", "sun", "pluto" as never)).toThrow();
  });

  it("holds back an adverse text when the lord is in or rules an angle or trine", () => {
    // Venus rules the 2nd and 7th and stands in the 7th; Mercury rules the 3rd and 6th and stands in the 12th.
    expect(getDeeperDashaMitigation(CHART, "venus")).toMatchObject({ kendraTrikona: true, rulesKendraTrikona: true, mitigated: true });
    expect(getDeeperDashaMitigation(CHART, "mercury")).toMatchObject({ kendraTrikona: false, rulesKendraTrikona: false, dignified: false, mitigated: false });
    // Rahu in Taurus (the 2nd) is read through Venus, which rules the 7th.
    expect(getDeeperDashaMitigation(CHART, "rahu").rulesKendraTrikona).toBe(true);
  });

  it("reads each level below the antar of a chain, with conditions, mitigation and ch. 48", () => {
    const r = readDeeperDashaTexts(CHART, ["saturn", "moon", "rahu", "venus", "sun"]);
    expect(r.map((x) => [x.level, x.upper, x.lower])).toEqual([
      ["pratyantar", "moon", "rahu"],
      ["sookshma", "rahu", "venus"],
      ["prana", "venus", "sun"],
    ]);
    // The conditional part of moon/rahu: Rahu in Taurus is joined by no malefic.
    const conditional = r[0].effects.find((e) => e.when.length > 0);
    expect(conditional?.holds).toBe(false);
    expect(r[2].distinctive.lord).toBe("sun");
    // Each level in its own vargas: none for the pratyantar, D16/D20/D24 for the sookshma, D1-D12 for the prana.
    expect(r[0].vargas).toEqual([]);
    expect(r[1].vargas.map((v) => v.division)).toEqual([16, 20, 24]);
    expect(r[2].vargas.map((v) => v.division)).toEqual([1, 2, 3, 4, 7, 9, 10, 12]);
    // The Sun at 10 Aries is exalted in the D1; Rahu reads through the lord of its varga sign.
    expect(r[2].vargas[0]).toMatchObject({ signIndex: 0, dignity: "exalted", good: true, poor: false });
    for (const v of getDeeperDashaVargas(CHART, "rahu", [9])) expect(v.via).toBeDefined();
    expect(readDeeperDashaTexts(CHART, ["saturn", "moon"])).toEqual([]);
  });
});

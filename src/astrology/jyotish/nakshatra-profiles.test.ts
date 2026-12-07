import { describe, expect, it } from "vitest";
import { NAKSHATRA_IDS, VIMSHOTTARI_LORDS } from "./nakshatra";
import {
  NAKSHATRA_KINGDOMS,
  NAKSHATRA_KINGDOM_TEXT,
  TAITTIRIYA_NAKSHATRA_ORDER,
  getNakshatraKingdom,
  getNakshatraProfile,
  listNakshatraProfiles,
} from "./nakshatra-profiles";

describe("nakshatra kingdoms", () => {
  it("cycles Dhatu, Mula, Jeeva from Ashwini", () => {
    NAKSHATRA_IDS.forEach((id, i) => {
      expect(getNakshatraKingdom(i)).toBe(NAKSHATRA_KINGDOMS[i % 3]);
      expect(getNakshatraKingdom(id)).toBe(getNakshatraKingdom(i));
    });
    expect(NAKSHATRA_IDS.filter((_, i) => getNakshatraKingdom(i) === "dhatu")).toHaveLength(9);
  });

  it("rejects unknown nakshatras", () => {
    expect(() => getNakshatraKingdom(27)).toThrow();
    expect(() => getNakshatraKingdom(-1)).toThrow();
    expect(() => getNakshatraKingdom(1.5)).toThrow();
    expect(() => getNakshatraProfile("Abhijit" as never)).toThrow();
  });
});

describe("nakshatra profiles", () => {
  it("has a complete bilingual record for every nakshatra", () => {
    for (const p of listNakshatraProfiles()) {
      const t = p.taittiriya;
      expect(t, p.id).toBeDefined();
      for (const term of [t.name, t.above, t.below]) {
        expect(term.iast.length).toBeGreaterThan(0);
        expect(term.meaning.en.length).toBeGreaterThan(0);
        expect(term.meaning.pt.length).toBeGreaterThan(0);
      }
      expect(t.deity.name.length).toBeGreaterThan(0);
      expect(t.deity.meaning.pt.length).toBeGreaterThan(0);
      expect(["of", "for"]).toContain(t.dedication);
      expect(p.kingdomText).toBe(NAKSHATRA_KINGDOM_TEXT[p.kingdom]);
      expect(p.lord).toBe(VIMSHOTTARI_LORDS[p.index % 9]);
    }
  });

  it("numbers and lists the sutras from Krittika", () => {
    expect(TAITTIRIYA_NAKSHATRA_ORDER).toHaveLength(27);
    expect(new Set(TAITTIRIYA_NAKSHATRA_ORDER).size).toBe(27);
    const list = listNakshatraProfiles({ order: "taittiriya" });
    expect(list.map((p) => p.taittiriyaNumber)).toEqual(Array.from({ length: 27 }, (_, i) => i + 1));
    expect(getNakshatraProfile("Krittika").taittiriyaNumber).toBe(1);
    expect(getNakshatraProfile(0)).toEqual(getNakshatraProfile("Ashwini"));
    expect(listNakshatraProfiles().map((p) => p.id)).toEqual([...NAKSHATRA_IDS]);
  });
});

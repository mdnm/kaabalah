import { describe, expect, it } from "vitest";
import { getBhavaLordText, listBhavaLordRules, readBhavaLordDasha } from "./dasha-bhava-lords";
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
const ids = (lord: ReadoutBody, f = CHART, options = {}) => readBhavaLordDasha(f, lord, options).rules.map((r) => r.id);

describe("bhava-lord texts", () => {
  it("has a text for every bhava lord and every rule, in en and pt", () => {
    for (let h = 1; h <= 12; h++) {
      const t = getBhavaLordText(h);
      expect(t.text.en.length).toBeGreaterThan(0);
      expect(t.text.pt.length).toBeGreaterThan(0);
      expect(["favorable", "unfavorable", "mixed"]).toContain(t.tone);
    }
    expect(() => getBhavaLordText(13)).toThrow();
    const rules = listBhavaLordRules();
    expect(rules.length).toBe(31);
    expect(rules.filter((r) => r.recension === "khemaraj")).toHaveLength(15);
    for (const r of rules) expect(r.text.en && r.text.pt).toBeTruthy();
  });
});

describe("readBhavaLordDasha", () => {
  it("gives a lord its lordships, its grade and the ch. 48 relations that hold", () => {
    // Jupiter rules the 9th and 12th, stands exalted in the 4th with the Moon (4th lord).
    const j = readBhavaLordDasha(CHART, "jupiter");
    expect(j.lordships.map((l) => l.house)).toEqual([9, 12]);
    expect(j.grade).toBe("best");
    expect(j.rules.map((r) => r.id)).toEqual(expect.arrayContaining(["strong-lord", "ninth-with-fourth-lord", "trine-lord-in-angle"]));
    expect(j.rules.find((r) => r.id === "ninth-with-fourth-lord")!.with).toEqual(["moon"]);
    // Saturn rules the 10th and 11th, debilitated in the 1st with the Sun (5th lord).
    const s = readBhavaLordDasha(CHART, "saturn");
    expect(s.grade).toBe("good-house-poor-dignity");
    expect(s.rules.map((r) => r.id)).toEqual(expect.arrayContaining(["weak-lord", "angle-lord-in-trine", "tenth-with-fifth-lord"]));
    expect(s.rules.map((r) => r.id)).not.toContain("with-fifth-lord");
    // Venus in the 7th: a maraka house.
    expect(ids("venus")).toContain("in-or-with-maraka-or-8");
    // Mercury rules the 3rd and 6th and stands debilitated in the 12th.
    expect(readBhavaLordDasha(CHART, "mercury").grade).toBe("worst");
  });

  it("reads Rahu and Ketu through their sign lord, or with the BPHS co-lordship", () => {
    const r = readBhavaLordDasha(CHART, "rahu");
    expect(r.via).toBe("venus");
    expect(r.lordships.map((l) => l.house)).toEqual([2, 7]);
    expect(r.rules.map((x) => x.id)).toContain("in-or-with-maraka-or-8");
    expect(readBhavaLordDasha(CHART, "rahu", { nodeDignity: "bphs" }).lordships.map((l) => l.house)).toEqual([11]);
  });

  it("finds the exchanges of the lagna lord with the 9th and 10th lords", () => {
    // Mars (1st lord) in Sagittarius and Jupiter (9th lord) in Aries.
    const f = facts({ lagna: 0, sun: 4, moon: 3, mars: 8, mercury: 5, jupiter: 0, venus: 6, saturn: 2, rahu: 1, ketu: 7 });
    expect(ids("mars", f)).toContain("exchange-first-ninth");
    expect(ids("jupiter", f)).toContain("exchange-first-ninth");
    expect(ids("venus", f)).not.toContain("exchange-first-ninth");
  });

  it("lists the Khemaraj rules unless asked not to", () => {
    // Aries lagna: Moon (4th lord) in Capricorn and Saturn (10th lord) in Cancer exchange; Saturn is the 10th lord in the 4th.
    const x = facts({ lagna: 0, sun: 1, moon: 9, mars: 2, mercury: 5, jupiter: 6, venus: 7, saturn: 3, rahu: 1, ketu: 7 });
    expect(ids("moon", x)).toContain("exchange-fourth-tenth");
    expect(ids("saturn", x)).toEqual(expect.arrayContaining(["exchange-fourth-tenth", "tenth-in-fourth"]));
    expect(ids("saturn", x, { khemaraj: false })).not.toContain("tenth-in-fourth");
    // Lords of the 4th, 5th, 9th and 10th (Moon, Sun, Jupiter, Saturn) together in Leo, with Venus.
    const y = facts({ lagna: 0, sun: 4, moon: 4, mars: 2, mercury: 5, jupiter: 4, venus: 4, saturn: 4, rahu: 1, ketu: 7 });
    expect(ids("moon", y)).toContain("fourth-fifth-ninth-tenth-together");
    expect(ids("venus", y)).toContain("with-fourth-fifth-ninth-tenth");
    expect(ids("jupiter", y)).toContain("ninth-with-fifth-lord");
    expect(ids("sun", y)).toContain("fifth-with-tenth-lord");
    // Leo lagna: Saturn rules the 6th and 7th and stands in Taurus, the 10th, with Venus.
    const z = facts({ lagna: 4, sun: 0, moon: 3, mars: 2, mercury: 5, jupiter: 6, venus: 1, saturn: 1, rahu: 8, ketu: 2 });
    expect(ids("saturn", z)).toContain("sixth-seventh-lord-in-tenth");
    expect(ids("venus", z)).toContain("with-sixth-seventh-lord-in-tenth");
    // Both readings stand: Venus is also joined with a 7th lord, so the 2nd/7th rule holds too, linked as a counter.
    const venus = readBhavaLordDasha(z, "venus").rules;
    expect(venus.map((r) => r.id)).toContain("in-or-with-maraka-or-8");
    expect(venus.find((r) => r.id === "with-sixth-seventh-lord-in-tenth")!.counter).toContain("in-or-with-maraka-or-8");
    // The 4th and 10th lords joined, from either lord, and the 5th lord in the 1st.
    expect(ids("moon", y)).toContain("fourth-with-tenth-lord");
    expect(ids("saturn", y)).toContain("tenth-with-fourth-lord");
    const w = facts({ lagna: 0, sun: 0, moon: 3, mars: 9, mercury: 11, jupiter: 3, venus: 6, saturn: 2, rahu: 1, ketu: 7 });
    expect(ids("sun", w)).toContain("fifth-in-lagna");
  });
});

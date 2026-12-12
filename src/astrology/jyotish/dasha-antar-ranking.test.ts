import { describe, expect, it } from "vitest";
import { rankAntardashas } from "./dasha-antar-ranking";
import { readDashaTexts } from "./dasha-texts";
import type { DashaLordFacts, DashaStartReadout, ReadoutBody } from "./dasha-lord";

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

describe("rankAntardashas", () => {
  it("groups by order without moving any period boundaries", () => {
    const current = rankAntardashas(CHART, "sun").antars;
    const legacy = rankAntardashas(CHART, "sun", { thirds: "midpoint" }).antars;
    expect(current.map(a => a.third)).toEqual([1,1,1,2,2,2,3,3,3]);
    expect(legacy[3].third).toBe(1);
    expect(current.map(a => [a.from, a.to])).toEqual(legacy.map(a => [a.from, a.to]));
  });

  it("lists the nine antars in order, cut in thirds, with factors, verdicts and a full ranking", () => {
    const r = rankAntardashas(CHART, "saturn");
    expect(r.antars.map((a) => a.antar)).toEqual(["saturn", "mercury", "ketu", "venus", "sun", "moon", "mars", "rahu", "jupiter"]);
    expect(r.antars[0].from).toBe(0);
    expect(r.antars[8].to).toBe(1);
    for (let i = 1; i < 9; i++) expect(r.antars[i].from).toBeCloseTo(r.antars[i - 1].to, 12);
    expect(r.antars.map((a) => a.rank).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const a of r.antars) {
      expect(a.score).toBe(a.good.length - a.bad.length);
      expect([1, 2, 3]).toContain(a.third);
      if (a.third === 3) expect(a.important).toContain("last-third");
    }
    // Mercury: debilitated in the 12th from the lagna; Saturn's natal sign lord is Mars.
    const mercury = r.antars.find((a) => a.antar === "mercury")!;
    expect(mercury.bad).toEqual(expect.arrayContaining(["dusthana-from-lagna", "debilitated"]));
    expect(mercury.verdict === "difficult" || mercury.verdict === "mixed").toBe(true);
    expect(r.antars.find((a) => a.antar === "mars")!.important).toContain("natal-sign-lord");
    // The maha lord's own sub-period is not counted from itself.
    expect(r.antars[0].good).not.toContain("kendra-trikona-from-maha");
    expect(r.generalEffectsThird).toBeGreaterThanOrEqual(1);
  });

  it("marks the key sub-lord from the maha's start and carries each antar's opening transit", () => {
    const start = { keySubLord: "venus", favourable: [], unfavourable: ["dusthana"] } as unknown as DashaStartReadout;
    const r = rankAntardashas(CHART, "saturn", { mahaStart: start, antarStarts: { venus: start } });
    const venus = r.antars.find((a) => a.antar === "venus")!;
    expect(venus.important).toContain("key-sub-lord");
    expect(venus.start).toEqual({ favourable: 0, unfavourable: 1 });
  });

  it("marks the 9th lord's sub-period in the 5th lord's period", () => {
    // Aries lagna: the Sun rules the 5th, Jupiter the 9th.
    const r = rankAntardashas(CHART, "sun");
    expect(r.antars.find((a) => a.antar === "jupiter")!.good).toContain("ninth-antar-in-fifth-maha");
    expect(rankAntardashas(CHART, "jupiter").antars.find((a) => a.antar === "sun")!.good).not.toContain("ninth-antar-in-fifth-maha");
  });

  it("places the maha text's timed effects in their third", () => {
    const r = rankAntardashas(CHART, "mars");
    for (const p of r.phases) expect([1, 2, 3]).toContain(p.third);
    expect(r.phases.map((p) => p.third)).toEqual([1, 3]);
  });
});

describe("remedy fallback", () => {
  it("gives the general remedy where a pair text has none", () => {
    const r = readDashaTexts(CHART, "venus", "moon").antar!;
    expect(r.remedies).toHaveLength(1);
    expect(r.remedies[0]).toMatchObject({ fallback: true, kind: "worship", items: ["moon-propitiation"] });
    const withOwn = readDashaTexts(CHART, "saturn", "mars").antar!;
    expect(withOwn.remedies.every((x) => !x.fallback)).toBe(true);
  });
});

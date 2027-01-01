import { describe, expect, it } from "vitest";
import {
  ANTARDASHA_CHAPTERS,
  DASHA_REMEDY_KINDS,
  DASHA_TEXT_CONDITION_IDS,
  checkDashaCondition,
  getAntardashaText,
  getMahadashaText,
  getYoginiProfile,
  listAntardashaTexts,
  listYoginiProfiles,
  readDashaTexts,
  getDashaPairRelationship,
  getDashaPairChartRelationship,
  type DashaText,
  type DashaTextExtras,
  type DashaTextLord,
} from "./dasha-texts";
import { YOGINI_LORDS } from "./dasha";
import { YOGINI_PLANETS, type DashaLordFacts, type ReadoutBody } from "./dasha-lord";
import pairNotes from "./dasha-pair-notes.json";
import { getLunarNodeTreeNote } from "../../semantic/kaabalistic";

const LORDS: DashaTextLord[] = ["sun", "moon", "mars", "rahu", "jupiter", "saturn", "mercury", "ketu", "venus"];

/** Signs by index (0 Aries); degrees 10 unless given. */
function facts(signs: Record<ReadoutBody | "lagna", number>, overrides: Partial<DashaLordFacts> = {}): DashaLordFacts {
  const bodies = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const;
  return {
    signs,
    degrees: Object.fromEntries(bodies.map((b) => [b, 10])) as DashaLordFacts["degrees"],
    moonWaxing: true,
    retrograde: { sun: false, moon: false, mars: false, mercury: false, jupiter: false, venus: false, saturn: false },
    ...overrides,
  };
}

// Lagna Aries. Sun Aries (1st, exalted), Moon Cancer (4th, own), Mars Capricorn (10th, exalted),
// Mercury Pisces (12th, debilitated), Jupiter Cancer (4th, exalted, with the Moon), Venus Libra (7th, own),
// Saturn Aries (1st, debilitated, with the Sun), Rahu Taurus (2nd), Ketu Scorpio (8th).
const CHART = facts({ lagna: 0, sun: 0, moon: 3, mars: 9, mercury: 11, jupiter: 3, venus: 6, saturn: 0, rahu: 1, ketu: 7 });

function allStrings(text: DashaText): { en: string; pt: string }[] {
  return [text.summary, ...text.effects.map((e) => e.text), ...text.remedies.map((r) => r.text)];
}

describe("dasha text data", () => {
  it("has every maha, every maha/antar pair in Vimshottari order, and every yogini", () => {
    for (const lord of LORDS) expect(getMahadashaText(lord).lord).toBe(lord);
    const pairs = listAntardashaTexts();
    expect(pairs).toHaveLength(81);
    for (const maha of LORDS) {
      const antars = pairs.filter((p) => p.maha === maha).map((p) => p.antar);
      const start = LORDS.indexOf(maha);
      expect(antars).toEqual(LORDS.map((_, i) => LORDS[(start + i) % 9]));
      for (const p of pairs.filter((x) => x.maha === maha)) expect(p.chapter).toBe(ANTARDASHA_CHAPTERS[maha]);
    }
    expect(listYoginiProfiles().map((y) => y.yogini)).toEqual([...YOGINI_LORDS]);
  });

  it("gives both languages and uses only known condition ids, remedy kinds and remedy targets", () => {
    const texts: DashaText[] = [...LORDS.map(getMahadashaText), ...listAntardashaTexts()];
    for (const text of texts) {
      for (const s of allStrings(text)) {
        expect(s.en.trim().length).toBeGreaterThan(0);
        expect(s.pt.trim().length).toBeGreaterThan(0);
      }
      for (const effect of text.effects) {
        for (const group of effect.when) {
          expect(group.length).toBeGreaterThan(0);
          for (const c of group) expect(DASHA_TEXT_CONDITION_IDS).toContain(c.id);
        }
      }
      for (const remedy of text.remedies) {
        expect(DASHA_REMEDY_KINDS).toContain(remedy.kind);
        expect(remedy.items.length).toBeGreaterThan(0);
        if (remedy.translationNote) {
          expect(remedy.translationNote.en.trim().length).toBeGreaterThan(0);
          expect(remedy.translationNote.pt.trim().length).toBeGreaterThan(0);
        }
        for (const i of remedy.for ?? []) {
          expect(text.effects[i]).toBeDefined();
          expect(text.effects[i].tone).not.toBe("favorable");
        }
      }
    }
    for (const y of listYoginiProfiles()) {
      expect(y.meaning.en && y.meaning.pt).toBeTruthy();
      expect(y.dasha.lord).toBe(YOGINI_PLANETS[y.yogini]);
    }
  });

  it("attaches the fixed pair notes and rejects unknown lords", () => {
    const notes = pairNotes as Record<string, unknown>;
    for (const p of listAntardashaTexts()) {
      expect(p.note).toEqual(notes[`${p.maha}/${p.antar}`]);
    }
    expect(() => getMahadashaText("pluto" as DashaTextLord)).toThrow(RangeError);
    expect(() => getAntardashaText("sun", "pluto" as DashaTextLord)).toThrow(RangeError);
    expect(() => getYoginiProfile("kali" as never)).toThrow(RangeError);
    expect(getYoginiProfile("sankata").years).toBe(8);
  });
});

describe("checkDashaCondition", () => {
  const check = (id: string, lord: ReadoutBody, extra: Record<string, unknown> = {}, maha?: ReadoutBody, f = CHART, extras?: DashaTextExtras) =>
    checkDashaCondition({ id, ...extra } as never, { facts: f, lord, maha, extras });
  const BPHS: DashaTextExtras = { nodeDignity: "bphs" };

  it("counts houses from the lagna and from the maha lord", () => {
    expect(check("kendra-trikona", "venus")).toBe(true);
    expect(check("dusthana", "mercury")).toBe(true);
    expect(check("in-house", "rahu", { houses: [2] })).toBe(true);
    expect(check("upachaya", "mars")).toBe(true);
    // Mercury (Pisces) from Jupiter (Cancer) is the 9th.
    expect(check("from-maha", "mercury", { houses: [9] }, "jupiter")).toBe(true);
    expect(check("from-maha", "mercury", { houses: [6, 8, 12] }, "jupiter")).toBe(false);
    expect(check("from-maha", "mercury", { houses: [9] })).toBeNull();
  });

  it("reads dignity for grahas, the nodes through their sign lord (or the BPHS node signs), and no friends for the nodes", () => {
    expect(check("exalted", "sun")).toBe(true);
    expect(check("own-sign", "moon")).toBe(true);
    expect(check("debilitated", "saturn")).toBe(true);
    // Sign lord (default): Rahu in Taurus takes Venus in its mulatrikona (10 Libra); Ketu in Scorpio takes Mars exalted in Capricorn.
    expect(check("mulatrikona", "rahu")).toBe(true);
    expect(check("exalted", "rahu")).toBe(false);
    expect(check("exalted", "ketu")).toBe(true);
    expect(check("dignified", "rahu")).toBe(true);
    // BPHS 47.35-36 signs.
    expect(check("exalted", "rahu", {}, undefined, CHART, BPHS)).toBe(true); // Taurus
    expect(check("exalted", "ketu", {}, undefined, CHART, BPHS)).toBe(true); // Scorpio
    expect(check("own-sign", "ketu", {}, undefined, CHART, BPHS)).toBe(true); // Scorpio
    expect(check("own-sign", "rahu", {}, undefined, facts({ ...CHART.signs, rahu: 10 }), BPHS)).toBe(true); // Aquarius
    expect(check("mulatrikona", "ketu", {}, undefined, facts({ ...CHART.signs, ketu: 8 }), BPHS)).toBe(true); // Sagittarius
    expect(check("mulatrikona", "rahu", {}, undefined, facts({ ...CHART.signs, rahu: 2 }), BPHS)).toBe(true); // Gemini
    expect(check("debilitated", "rahu", {}, undefined, CHART, BPHS)).toBe(false);
    expect(check("friend-sign", "rahu", {}, undefined, CHART, BPHS)).toBe(false);
    expect(check("with-friend", "ketu")).toBe(false);
    // Natural relationship by default: Jupiter in Cancer is exalted; the Sun in Aries exalted; Mars in a
    // natural friend's sign would be a friend whatever the temporary relation.
    expect(check("friend-sign", "jupiter", {}, undefined, facts({ ...CHART.signs, jupiter: 4 }))).toBe(true); // Leo, the Sun a natural friend
    expect(check("friend-sign", "jupiter", {}, undefined, facts({ ...CHART.signs, jupiter: 4 }), { relationships: "compound" })).toBe(false); // Sun in Aries is the 9th from Leo: temporary enemy
    expect(check("dignified", "venus")).toBe(true);
    expect(check("dignified", "mercury")).toBe(false);
    expect(check("exalted", "saturn", { not: true })).toBe(true);
    expect(check("debilitated", "saturn", { not: true })).toBe(false);
  });

  it("does not count the Sun as a malefic for Mercury unless asked", () => {
    // Mercury and Venus with the Sun in Leo, nothing else there.
    const leo = facts({ ...CHART.signs, sun: 4, mercury: 4, venus: 4, saturn: 9 });
    expect(check("with-malefics", "mercury", {}, undefined, leo)).toBe(false);
    expect(check("with-malefics", "mercury", {}, undefined, leo, { sunAfflictsMercury: true })).toBe(true);
    // Venus's companion Mercury stays benefic beside the Sun.
    expect(check("with-benefics", "venus", {}, undefined, leo)).toBe(true);
    expect(check("with-benefics", "venus", {}, undefined, leo, { sunAfflictsMercury: true })).toBe(false);
    // For any other lord the Sun is still a malefic.
    expect(check("with-malefics", "venus", {}, undefined, leo)).toBe(true);
  });

  it("keeps the Moon's phase for Mercury when the Sun is spared, and does not throw", () => {
    // Venus, Mercury and the Moon in Leo, the Sun elsewhere: Mercury follows the Moon's phase (facts.moonWaxing).
    const company = { ...CHART.signs, sun: 8, moon: 4, mercury: 4, venus: 4 };
    expect(check("with-benefics", "venus", {}, undefined, facts(company, { moonWaxing: true }))).toBe(true);
    // Waning: the Moon is cruel, Mercury sides with it, so no benefic stays with Venus.
    expect(check("with-benefics", "venus", {}, undefined, facts(company, { moonWaxing: false }))).toBe(false);
  });

  it("reads company, aspects, lordship and yogakarakas", () => {
    expect(check("with-malefics", "sun")).toBe(true); // Saturn
    expect(check("with-benefics", "moon")).toBe(true); // Jupiter
    expect(check("with-bodies", "moon", { bodies: ["jupiter"] })).toBe(true);
    expect(check("with-bodies", "moon", { bodies: ["moon"] })).toBe(false);
    // Saturn in Aries aspects Gemini (3rd), Libra (7th) and Capricorn (10th).
    expect(check("aspected-by-bodies", "mars", { bodies: ["saturn"] })).toBe(true);
    expect(check("aspected-by-malefics", "venus")).toBe(true);
    // The nodes cast no aspect: Rahu in Taurus would otherwise reach Scorpio.
    expect(check("aspected-by-bodies", "ketu", { bodies: ["rahu"] })).toBe(false);
    expect(check("lord-of", "venus", { houses: [2, 7] })).toBe(true);
    // Sign lord (default): Rahu in Taurus rules what Venus rules (2nd, 7th); Ketu in Scorpio what Mars rules (1st, 8th).
    expect(check("lord-of", "rahu", { houses: [2, 7] })).toBe(true);
    expect(check("lord-of", "rahu", { houses: [11] })).toBe(false);
    expect(check("lord-of", "ketu", { houses: [8] })).toBe(true);
    // BPHS: from an Aries lagna, Rahu rules the 11th (Aquarius) and Ketu the 8th (Scorpio).
    expect(check("lord-of", "rahu", { houses: [2, 7] }, undefined, CHART, BPHS)).toBe(false);
    expect(check("lord-of", "rahu", { houses: [11] }, undefined, CHART, BPHS)).toBe(true);
    expect(check("lord-of", "ketu", { houses: [8] }, undefined, CHART, BPHS)).toBe(true);
    expect(check("with-lord-of", "jupiter", { houses: [4] })).toBe(true); // the Moon rules Cancer
    // Aquarius lagna: Venus rules the 4th and 9th.
    const aquarius = facts({ ...CHART.signs, lagna: 10 });
    expect(check("is-yogakaraka", "venus", {}, undefined, aquarius)).toBe(true);
    expect(check("is-yogakaraka", "venus")).toBe(false);
    // Libra lagna: Saturn alone, and the Moon by the pair its verses name.
    const libra = facts({ ...CHART.signs, lagna: 6 });
    expect(check("is-yogakaraka", "saturn", {}, undefined, libra)).toBe(true);
    expect(check("is-yogakaraka", "moon", {}, undefined, libra)).toBe(true);
    expect(check("is-yogakaraka", "moon")).toBe(false);
    expect(check("in-sign", "mars", { signs: ["capricorn"] })).toBe(true);
    // Related: Mars (lagna lord, Capricorn) aspects Jupiter in Cancer; Venus in Libra is neither joined, aspected nor exchanged with Mars.
    expect(check("related-to-lord-of", "jupiter", { houses: [1] })).toBe(true);
    expect(check("related-to-lord-of", "venus", { houses: [1] })).toBe(false);
  });

  it("follows the Moon's phase, navamsas, combustion, strength and transits", () => {
    expect(check("moon-waxing", "moon")).toBe(true);
    expect(check("moon-waning", "moon", {}, undefined, facts(CHART.signs, { moonWaxing: false }))).toBe(true);
    // Mars at 10 Capricorn falls in the Aries navamsa; the Sun at 10 Aries in Cancer.
    expect(check("own-navamsa", "mars")).toBe(true);
    expect(check("own-navamsa", "sun")).toBe(false);
    expect(check("benefic-navamsa", "sun")).toBe(true);
    expect(check("malefic-navamsa", "mars")).toBe(true);
    // Without prime-vertical facts combustion falls back to the ecliptic orbs: Saturn sits on the Sun.
    expect(check("combust", "saturn")).toBe(true);
    expect(check("combust", "mercury")).toBe(false);
    expect(check("combust", "sun")).toBe(false);
    expect(check("combust", "rahu")).toBe(false);
    expect(check("with-combust", "sun")).toBe(true);
    // Strength by dignity (default): the exalted Sun is strong, debilitated Saturn weak, Mercury in Pisces (past 15 degrees: a natural neutral's sign) neither.
    expect(check("strong", "sun")).toBe(true);
    expect(check("weak", "saturn")).toBe(true);
    expect(check("strong", "mercury", {}, undefined, facts(CHART.signs, { degrees: { ...CHART.degrees, mercury: 20 } }))).toBe(false);
    expect(check("weak", "mercury", {}, undefined, facts(CHART.signs, { degrees: { ...CHART.degrees, mercury: 20 } }))).toBe(false);
    // Shad Bala strength and transits need their facts.
    expect(check("strong", "sun", {}, undefined, CHART, { strength: "shadbala" })).toBeNull();
    const ctx = (lord: ReadoutBody, maha?: ReadoutBody) => ({ facts: CHART, lord, maha, extras: { strength: "shadbala" as const, shadBalaRatio: { sun: 1.2, venus: 0.8 }, transitFavorable: { jupiter: true, saturn: false } } });
    expect(checkDashaCondition({ id: "strong" }, ctx("sun"))).toBe(true);
    expect(checkDashaCondition({ id: "weak" }, ctx("venus"))).toBe(true);
    // Rahu in Taurus takes Venus's strength.
    expect(checkDashaCondition({ id: "weak" }, ctx("rahu"))).toBe(true);
    expect(checkDashaCondition({ id: "maha-strong" }, ctx("venus", "sun"))).toBe(true);
    expect(checkDashaCondition({ id: "transit-favorable", bodies: ["jupiter"] }, ctx("venus"))).toBe(true);
    expect(checkDashaCondition({ id: "transit-favorable", bodies: ["saturn"] }, ctx("venus"))).toBe(false);
    expect(checkDashaCondition({ id: "transit-favorable", bodies: ["mars"] }, ctx("venus"))).toBeNull();
  });
});

describe("readDashaTexts", () => {
  it("marks an effect as holding when one group holds, failing when every group fails, open otherwise", () => {
    const reading = readDashaTexts(CHART, "saturn", "mars");
    for (const level of [reading.maha, reading.antar!]) {
      for (const effect of level.effects) {
        const groups = effect.checks.map((g) => (g.some((c) => c.holds === false) ? false : g.some((c) => c.holds === null) ? null : true));
        if (effect.when.length === 0) expect(effect.holds).toBe(true);
        else if (groups.includes(true)) expect(effect.holds).toBe(true);
        else if (groups.includes(null)) expect(effect.holds).toBeNull();
        else expect(effect.holds).toBe(false);
      }
    }
    expect(reading.antar?.maha).toBe("saturn");
    expect(readDashaTexts(CHART, "saturn").antar).toBeUndefined();
  });

  it("indicates a remedy only through the effects it answers", () => {
    // Venus's maha remedy answers its 2nd/7th-lord effect: Venus rules the 2nd and 7th from an Aries lagna.
    const aries = readDashaTexts(CHART, "venus").maha;
    expect(aries.remedies.every((r) => r.indicated === true)).toBe(true);
    // From a Gemini lagna Venus rules the 5th and 12th: the remedy is not indicated, whatever else holds.
    const gemini = readDashaTexts(facts({ ...CHART.signs, lagna: 2 }), "venus").maha;
    expect(gemini.remedies.every((r) => r.indicated === false)).toBe(true);
    expect(gemini.remediesIndicated).toBe(false);
  });
});

describe("dasha pair relationship", () => {
  it("classifies the natural relationship both ways", () => {
    expect(getDashaPairRelationship("sun", "moon").kind).toBe("friends");
    expect(getDashaPairRelationship("sun", "saturn").kind).toBe("enemies");
    // Mercury is the Sun's friend; the Sun is neutral toward Mercury.
    expect(getDashaPairRelationship("sun", "mercury")).toMatchObject({ kind: "friends", antarTowardMaha: "friend", mahaTowardAntar: "neutral" });
    // The Moon befriends Mercury; Mercury counts the Moon an enemy.
    expect(getDashaPairRelationship("moon", "mercury").kind).toBe("mixed");
    expect(getDashaPairRelationship("rahu", "jupiter").kind).toBeNull();
    expect(getDashaPairRelationship("venus", "venus").kind).toBeNull();
    expect(getAntardashaText("sun", "saturn").relationship.kind).toBe("enemies");
  });

  it("reads the compound relationship, the house from the maha and what that place brings", () => {
    // Venus in Libra is the 7th from Saturn in Aries; Mercury in Pisces the 12th from the Sun in Aries.
    expect(getDashaPairChartRelationship(CHART, "saturn", "venus")).toMatchObject({ antarFromMaha: 7, position: null });
    const r = getDashaPairChartRelationship(CHART, "sun", "mercury");
    expect(r).toMatchObject({ antarFromMaha: 12, position: "12th", positionEffect: "loss" });
    expect(r.compound).not.toBeNull();
    // Mercury in Pisces is the 6th from Venus in Libra.
    expect(getDashaPairChartRelationship(CHART, "venus", "mercury")).toMatchObject({ antarFromMaha: 6, position: "6/8", positionEffect: "obstruction" });
    expect(readDashaTexts(CHART, "sun", "mercury").antar?.relationship?.position).toBe("12th");
    expect(getDashaPairChartRelationship(CHART, "rahu", "ketu")).toMatchObject({ compound: null, antarFromMaha: 7 });
  });
});

describe("getLunarNodeTreeNote", () => {
  it("answers for the nodes' names in English and Portuguese and for nothing else", () => {
    expect(getLunarNodeTreeNote("Rahu")).toMatchObject({ body: "rahu", onTree: false, secondary: "saturn" });
    expect(getLunarNodeTreeNote("  south   node ")).toMatchObject({ body: "ketu", secondary: "mars" });
    expect(getLunarNodeTreeNote("cabeça do dragão")?.body).toBe("rahu");
    expect(getLunarNodeTreeNote("saturn")).toBeUndefined();
    const note = getLunarNodeTreeNote("ketu")!;
    expect(note.text.en.length && note.text.pt.length).toBeTruthy();
  });
});

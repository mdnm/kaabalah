import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import {
  getBaladiAvastha,
  getDeeptadiAvastha,
  getJagradadiAvastha,
  getLajjitadiAvasthas,
  approximateNameSyllableValue,
  getShayanadiAvastha,
  getShayanadiSubState,
  type AvasthaChartInput,
  type LajjitadiAvastha,
  type PlanetLajjitadi,
} from "./avasthas";
import { getAvasthas } from "./avastha-chart";
import type { Graha } from "./relationships";

const FLAT_SB: Record<Graha, number> = { sun: 400, moon: 400, mars: 400, mercury: 400, jupiter: 400, venus: 400, saturn: 400 };

const names = (p: PlanetLajjitadi) => p.avasthas.map((a) => a.avastha);
const sources = (p: PlanetLajjitadi, avastha: LajjitadiAvastha) =>
  p.avasthas.find((a) => a.avastha === avastha)?.contributions.map((c) => `${c.planet}:${c.source}`) ?? [];

/** A chart with every body parked far apart, then moved where a test needs it. */
function chart(overrides: Partial<AvasthaChartInput["longitudes"]>, ascendant = 0): AvasthaChartInput {
  const base = { sun: 100, moon: 200, mars: 250, mercury: 101, jupiter: 160, venus: 70, saturn: 300, rahu: 340, ketu: 160 };
  return { longitudes: { ...base, ...overrides }, ascendant };
}

describe("Lajjitaadi, weighted rules, one planet seen from all routes", () => {
  // Mercury in Libra (Venus's sign) joined by the Sun, opposed by the Moon, aspected by Venus from Virgo.
  const input = chart({ mercury: 200, sun: 195, moon: 20, venus: 150, mars: 260, jupiter: 110, saturn: 75, rahu: 95, ketu: 275 }, 35);

  it("gives Mudita from the friend's sign, aspect and the Sun joining, Kshudhita and Kshobhita from the waning Moon's aspect, Kshobhita from the Sun", () => {
    const mercury = getLajjitadiAvasthas(input, { mode: "weighted", shadBala: FLAT_SB }).planets.mercury;
    expect(names(mercury).sort()).toEqual(["kshobhita", "kshudhita", "mudita"]);
    expect(sources(mercury, "mudita")).toEqual(["venus:sign", "sun:conjunction", "venus:aspect"]);
    expect(sources(mercury, "kshudhita")).toEqual(["moon:aspect"]);
    // The Moon (185 degrees past the Sun) is waning, so a malefic, and Mercury's enemy.
    expect(sources(mercury, "kshobhita")).toEqual(["sun:conjunction", "moon:aspect"]);
    const moon = mercury.avasthas.find((a) => a.avastha === "kshudhita")!.contributions[0];
    expect(moon.aspect).toBe(60);
    expect(moon.shadBalaDelta).toBe(-400);
    const venusAspect = mercury.avasthas.find((a) => a.avastha === "mudita")!.contributions.find((c) => c.source === "aspect")!;
    expect(venusAspect).toMatchObject({ aspect: 10, shadBalaDelta: (400 * 10) / 60 });
    // Each planet counts once per side: Venus gives one measure (its sign, 400, not sign + aspect); the Moon's
    // aspect takes once though it makes Kshudhita and Kshobhita; the Sun's gain and loss cancel.
    // (Before the once-per-planet rule Venus gave 400 + 66.7 and the net was 466.7.)
    expect(mercury.net!.value).toBeCloseTo(400 + 400 + 400 - 400 - 400, 9);
  });

  it("drops the sign-based Kshudhita when the compound relationship turns the sign lord neutral", () => {
    // Sun in Taurus, Venus (its natural enemy) in Aries, the 12th from it: a temporary friend.
    const sunInTaurus = chart({ sun: 50, venus: 20, mercury: 55, moon: 240, mars: 230, jupiter: 300, saturn: 170, rahu: 310, ketu: 130 });
    const natural = getLajjitadiAvasthas(sunInTaurus, { mode: "weighted", shadBala: FLAT_SB }).planets.sun;
    expect(sources(natural, "kshudhita")).toContain("venus:sign");
    const compound = getLajjitadiAvasthas(sunInTaurus, { mode: "weighted", relationships: "compound", shadBala: FLAT_SB }).planets.sun;
    expect(sources(compound, "kshudhita")).not.toContain("venus:sign");
    // Mercury in the same sign is a temporary enemy, so in compound mode it starves the Sun.
    expect(sources(compound, "kshudhita")).toContain("mercury:conjunction");
  });

  it("reads the BPHS rules as present or absent, with sign aspects by default", () => {
    const bphs = getLajjitadiAvasthas(input);
    expect(bphs.aspects).toBe("sign");
    const mercury = bphs.planets.mercury;
    expect(mercury.net).toBeUndefined();
    expect(mercury.avasthas.every((a) => a.contributions.every((c) => c.shadBalaDelta === undefined))).toBe(true);
    // In BPHS mode the Sun, a natural friend, joins and delights.
    expect(sources(mercury, "mudita")).toContain("sun:conjunction");
  });
});

describe("Lajjitaadi, weighted rules", () => {
  const weighted = (input: AvasthaChartInput, sb = FLAT_SB) => getLajjitadiAvasthas(input, { mode: "weighted", shadBala: sb });

  it("lets the Sun joining a friend delight and agitate, never lets Saturn joining delight, and Saturn joining always starves", () => {
    // Mercury (friends Sun and Venus) joined by the Sun and by Saturn (neutral) in Aries.
    const p = weighted(chart({ mercury: 5, sun: 10, saturn: 20 })).planets.mercury;
    expect(sources(p, "mudita")).toContain("sun:conjunction");
    expect(sources(p, "mudita")).not.toContain("saturn:conjunction");
    expect(sources(p, "kshudhita")).toContain("saturn:conjunction");
    expect(sources(p, "kshobhita")).toContain("sun:conjunction");
    // Venus regards Saturn as a friend, yet Saturn joining still starves and never delights.
    const venus = weighted(chart({ venus: 280, saturn: 285 })).planets.venus;
    expect(sources(venus, "kshudhita")).toContain("saturn:conjunction");
    expect(sources(venus, "mudita")).not.toContain("saturn:conjunction");
  });

  it("counts the Sun's starvation by an enemy's sign and marks it sacrificial, not a pathology", () => {
    // Sun in Capricorn, Aquarius (Saturn's signs) and Libra (Venus's): each an enemy of the Sun.
    for (const lon of [280, 310, 190]) {
      const input = chart({ sun: lon, mercury: lon + 40, saturn: 200 });
      const bySign = (q: PlanetLajjitadi) => q.avasthas.flatMap((a) => a.contributions.filter((c) => c.source === "sign" && (a.avastha === "kshudhita" || a.avastha === "trishita")));
      const sign = bySign(weighted(input).planets.sun);
      expect(sign).toHaveLength(1);
      expect(sign[0].sacrificial).toBe(true);
      expect(sign[0].shadBalaDelta).toBeLessThan(0);
    }
    // Another planet starved by sign carries no such mark (Mars in Gemini regards Mercury as an enemy).
    const mars = weighted(chart({ mars: 65 })).planets.mars.avasthas.flatMap((a) => a.contributions).find((c) => c.source === "sign" && c.planet === "mercury");
    expect(mars?.sacrificial).toBeUndefined();
  });

  it("gives Jupiter joining Mudita whatever the relationship", () => {
    // Jupiter is neutral to Mercury.
    const p = weighted(chart({ mercury: 160, jupiter: 165 })).planets.mercury;
    expect(sources(p, "mudita")).toContain("jupiter:conjunction");
  });

  it("needs a Sun, Saturn or Mars conjunction plus the 5th rasi or a node for Lajjita", () => {
    // Moon with Mars in the 5th from an Aries lagna (Leo).
    const fifth = weighted(chart({ moon: 125, mars: 128 }, 5)).planets.moon;
    expect(sources(fifth, "lajjita")).toEqual(["mars:conjunction", "moon:fifth-house"]);
    // Moon with Mars and Ketu outside the 5th.
    const node = weighted(chart({ moon: 162, mars: 165, ketu: 170, jupiter: 10 }, 5)).planets.moon;
    expect(sources(node, "lajjita")).toEqual(["mars:conjunction", "ketu:node-conjunction"]);
    // A node alone does not shame.
    const alone = weighted(chart({ moon: 162, ketu: 170, jupiter: 10 }, 5)).planets.moon;
    expect(names(alone)).not.toContain("lajjita");
    // BPHS: in the 5th with a node alone is enough.
    const bphs = getLajjitadiAvasthas(chart({ moon: 125, rahu: 128, ketu: 308 }, 5)).planets.moon;
    expect(sources(bphs, "lajjita")).toEqual(["rahu:node-conjunction"]);
  });

  it("forms Kshobhita from the aspect of one malefic that is an enemy, the Sun included", () => {
    // Venus (enemies Sun, Moon) at 0, the Sun opposite: a malefic enemy aspecting is enough.
    const input = chart({ venus: 0, sun: 180, mars: 30, saturn: 340, moon: 300, mercury: 200, jupiter: 150, rahu: 50, ketu: 230 });
    expect(sources(weighted(input).planets.venus, "kshobhita")).toEqual(["sun:aspect"]);
    // The Moon 120 degrees past the Sun is waxing, a benefic: its enemy aspect starves Venus but does not agitate it.
    const waxing = weighted(chart({ venus: 0, sun: 340, moon: 100, mars: 30, saturn: 340, mercury: 330, jupiter: 150, rahu: 50, ketu: 230 })).planets.venus;
    expect(sources(waxing, "kshudhita")).toContain("moon:aspect");
    expect(names(waxing)).not.toContain("kshobhita");
    // Waning (Moon 240 past the Sun) it is a malefic and agitates.
    const waning = weighted(chart({ venus: 0, sun: 340, moon: 220, mars: 30, saturn: 300, mercury: 330, jupiter: 150, rahu: 50, ketu: 230 })).planets.venus;
    expect(sources(waning, "kshobhita")).toContain("moon:aspect");
    // Saturn aspecting the Sun (its enemy) agitates the Sun.
    const sun = weighted(chart({ sun: 100, saturn: 280, mercury: 105, venus: 60 })).planets.sun;
    expect(sources(sun, "kshobhita")).toEqual(["saturn:aspect"]);
    // Mars aspecting Mercury agitates nothing: Mercury regards Mars as neutral.
    const mercury = weighted(chart({ mercury: 10, mars: 190, sun: 20, moon: 150 })).planets.mercury;
    expect(sources(mercury, "kshobhita")).toEqual(["sun:conjunction"]);
  });

  it("switches to the older Kshobhita and Sun-conjunction rules with rules: heart", () => {
    const heart = (input: AvasthaChartInput) => getLajjitadiAvasthas(input, { mode: "weighted", shadBala: FLAT_SB, rules: "heart" });
    expect(weighted(chart({})).rules).toBe("masters");
    expect(heart(chart({})).rules).toBe("heart");
    expect(getLajjitadiAvasthas(chart({})).rules).toBeUndefined();
    expect(() => getLajjitadiAvasthas(chart({}), { mode: "weighted", shadBala: FLAT_SB, rules: "other" as never })).toThrow();
    // The Sun joining a friend: only Kshobhita.
    const mercury = heart(chart({ mercury: 5, sun: 10, saturn: 20 })).planets.mercury;
    expect(sources(mercury, "mudita")).not.toContain("sun:conjunction");
    expect(sources(mercury, "kshobhita")).toContain("sun:conjunction");
    // Venus aspected by the Sun (enemy), Mars (8th) and Saturn (10th): all three cruel planets and an enemy.
    const all = chart({ venus: 0, sun: 180, mars: 150, saturn: 90, moon: 20, mercury: 200, jupiter: 40, rahu: 50, ketu: 230 });
    expect(sources(weighted(all).planets.venus, "kshobhita")).toEqual(["sun:aspect"]);
    expect(sources(heart(all).planets.venus, "kshobhita")).toEqual(["sun:aspect", "mars:aspect", "saturn:aspect"]);
    // Without Saturn's aspect the enemy Sun alone is not enough.
    const two = chart({ venus: 0, sun: 180, mars: 150, saturn: 330, moon: 20, mercury: 200, jupiter: 40, rahu: 50, ketu: 230 });
    expect(sources(weighted(two).planets.venus, "kshobhita")).toEqual(["sun:aspect"]);
    expect(names(heart(two).planets.venus)).not.toContain("kshobhita");
    // The Sun is never Kshobhita by aspect.
    expect(names(heart(chart({ sun: 100, saturn: 280, mercury: 105, venus: 60 })).planets.sun)).not.toContain("kshobhita");
  });

  it("reports Svastha in its own sign outside the Garvita degrees, in every mode", () => {
    // Sun in Leo 25: own sign past the mulatrikona. Sun in Leo 10: mulatrikona, Garvita only.
    const own = getLajjitadiAvasthas(chart({ sun: 145, mercury: 150 })).planets.sun;
    expect(sources(own, "svastha")).toEqual(["sun:own-sign"]);
    expect(names(own)).not.toContain("garvita");
    expect(names(getLajjitadiAvasthas(chart({ sun: 130, mercury: 150 })).planets.sun)).not.toContain("svastha");
    // Mercury in Virgo 25: weighted rules make it own sign (Svastha), BPHS rules keep the exaltation sign (Garvita).
    const virgo = chart({ mercury: 175, sun: 160 });
    const w = weighted(virgo).planets.mercury;
    expect(names(w)).toContain("svastha");
    expect(names(w)).not.toContain("garvita");
    expect(w.avasthas.find((a) => a.avastha === "svastha")!.shadBalaDelta).toBeUndefined();
    const b = getLajjitadiAvasthas(virgo).planets.mercury;
    expect(sources(b, "garvita")).toEqual(["mercury:exaltation"]);
    expect(names(b)).not.toContain("svastha");
    // Mercury in Virgo 10 stays Garvita in the weighted rules.
    expect(sources(weighted(chart({ mercury: 160, sun: 100 })).planets.mercury, "garvita")).toEqual(["mercury:exaltation"]);
  });

  it("weighs by virupas without Shad Bala: 60 for a sign or conjunction, the aspect's value", () => {
    const input = chart({ mercury: 200, sun: 195, moon: 20, venus: 150, mars: 260, jupiter: 110, saturn: 75, rahu: 95, ketu: 275 }, 35);
    const r = getLajjitadiAvasthas(input, { mode: "weighted", weights: "virupa" });
    expect(r.weights).toBe("virupa");
    const mercury = r.planets.mercury;
    expect(mercury.net).toBeUndefined();
    expect(mercury.shadBala).toBeUndefined();
    const mudita = mercury.avasthas.find((a) => a.avastha === "mudita")!;
    expect(mudita.contributions.map((c) => c.weight)).toEqual([60, 60, 10]);
    // Venus delights by sign (60) and aspect (10) but gives one measure: 60 + 60 (Sun), not 130.
    expect(mudita.weight).toBe(120);
    expect(mudita.contributions.every((c) => c.shadBalaDelta === undefined)).toBe(true);
    // Losses: the Moon's aspect (60, once though Kshudhita and Kshobhita) and the Sun's conjunction (60); the first of equals is the worst.
    // Gains: Venus 60 (once), the Sun 60; was 130 with Venus at 70 before the once-per-planet rule.
    expect(mercury.balance).toEqual({
      favourable: 120,
      unfavourable: 120,
      net: 0,
      best: { planet: "venus", value: 60 },
      worst: { planet: "moon", value: 60 },
      bestOutweighsWorst: true,
    });
    // Shad Bala weights give the same balance shape.
    const sb = getLajjitadiAvasthas(input, { mode: "weighted", shadBala: FLAT_SB }).planets.mercury.balance!;
    expect(sb.unfavourable).toBe(800);
    expect(() => getLajjitadiAvasthas(input, { mode: "weighted", weights: "bad" as never })).toThrow(/weights/);
  });

  it("joins planets in the same rasi only, unless sameLord counts different rasis of one lord", () => {
    // Saturn in Capricorn, Mercury in Aquarius: Saturn's two signs. Mercury regards Saturn as neutral, Saturn joining starves.
    const input = chart({ mercury: 310, saturn: 280, venus: 200, sun: 100 });
    const plain = getLajjitadiAvasthas(input, { mode: "weighted", shadBala: FLAT_SB });
    expect(plain.sameLord).toBe(false);
    expect(sources(plain.planets.mercury, "kshudhita")).not.toContain("saturn:same-lord");
    const sameLord = getLajjitadiAvasthas(input, { mode: "weighted", shadBala: FLAT_SB, sameLord: true });
    expect(sameLord.sameLord).toBe(true);
    expect(sources(sameLord.planets.mercury, "kshudhita")).toContain("saturn:same-lord");
    // Independent of the rule set.
    const heart = getLajjitadiAvasthas(input, { mode: "weighted", shadBala: FLAT_SB, rules: "heart", sameLord: true });
    expect(sources(heart.planets.mercury, "kshudhita")).toContain("saturn:same-lord");
    const bphs = getLajjitadiAvasthas(input, { sameLord: true });
    expect(bphs.sameLord).toBeUndefined();
    expect(sources(bphs.planets.mercury, "kshudhita")).not.toContain("saturn:same-lord");
    expect(() => getLajjitadiAvasthas(input, { mode: "weighted", shadBala: FLAT_SB, sameLord: "yes" as never })).toThrow(/sameLord/);
  });

  it("gives no delight or starvation across two signs of one lord by default", () => {
    // Libra rising; the Sun and an exalted Venus in Pisces; a waning Moon in Libra; Mars early in Aries with
    // Jupiter and Rahu; Mercury alone in Aquarius; Saturn in Scorpio, Mars's other sign.
    const input = chart({ sun: 345, moon: 200, mars: 2, mercury: 320, jupiter: 15, venus: 350, saturn: 225, rahu: 20, ketu: 200 }, 195);
    const virupa = (sameLord?: boolean) => getLajjitadiAvasthas(input, { mode: "weighted", weights: "virupa", sameLord }).planets;
    const from = (p: PlanetLajjitadi, by: Graha) =>
      p.avasthas.flatMap((a) => a.contributions.filter((c) => c.planet === by).map((c) => `${a.avastha}:${c.source}`));
    const plain = virupa();
    expect(from(plain.mars, "saturn").filter((x) => !x.endsWith(":aspect"))).toEqual([]);
    expect(from(plain.jupiter, "saturn").filter((x) => !x.endsWith(":aspect"))).toEqual([]);
    expect(from(plain.saturn, "jupiter").filter((x) => !x.endsWith(":aspect"))).toEqual([]);
    expect(plain.saturn.balance!.best?.planet).not.toBe("jupiter");
    expect(plain.mars.balance!.worst?.planet).not.toBe("saturn");
    // With sameLord the pairs across Aries and Scorpio count as joined.
    const old = virupa(true);
    expect(from(old.mars, "saturn")).toContain("kshudhita:same-lord");
    expect(from(old.jupiter, "saturn")).toContain("kshudhita:same-lord");
    expect(from(old.saturn, "jupiter")).toContain("mudita:same-lord");
  });

  it("weighs Garvita, grades each loss and nets each loss once", () => {
    // Jupiter exalted in Cancer, joined by Mercury (an enemy).
    const sb = { ...FLAT_SB, jupiter: 300, mercury: 500 };
    const p = weighted(chart({ jupiter: 95, mercury: 100, sun: 200 }), sb).planets.jupiter;
    expect(p.avasthas.find((a) => a.avastha === "garvita")!.shadBalaDelta).toBe(300);
    const loss = p.avasthas.find((a) => a.avastha === "kshudhita")!.contributions.find((c) => c.planet === "mercury")!;
    expect(loss.shadBalaDelta).toBe(-500);
    // 300 + 300 (Garvita) - 500 = 100: below the 390 required, not devastating.
    expect(loss.severity).toBe("below-required");
    // Without Garvita the same loss would be devastating.
    const plain = weighted(chart({ jupiter: 200, mercury: 205, sun: 10 }), sb).planets.jupiter;
    expect(plain.avasthas.find((a) => a.avastha === "kshudhita")!.contributions.find((c) => c.planet === "mercury")!.severity).toBe("devastating");
  });

  it("counts a Sun that is an enemy once in the net, though it makes Kshudhita and Kshobhita", () => {
    // Saturn (enemy Sun) joined by the Sun in Pisces; Saturn's sign lord Jupiter is neutral. Mars in
    // Sagittarius (Jupiter's other sign) joins Saturn by the same lord and aspects it (square, 60).
    const input = chart({ saturn: 340, sun: 345, mercury: 320, rahu: 100, ketu: 280 });
    const p = getLajjitadiAvasthas(input, { mode: "weighted", shadBala: FLAT_SB, sameLord: true }).planets.saturn;
    expect(sources(p, "kshudhita")).toEqual(["sun:conjunction", "mars:same-lord"]);
    expect(sources(p, "kshobhita")).toEqual(["sun:conjunction", "moon:aspect", "mars:aspect"]);
    expect(sources(p, "trishita")).toContain("mars:aspect");
    // 400 + Venus's aspect (100) - the Sun 400 - Mars 400 (same-lord and aspect, once) - the Moon's aspect (66.7).
    // Before the once-per-planet rule Mars's same-lord and aspect counted apart: -766.7.
    expect(p.net!.value).toBeCloseTo(400 + 100 - 400 - 400 - (400 * 10) / 60, 9);
    expect(p.balance!.worst).toEqual({ planet: "sun", value: 400 });
    // Without sameLord Mars only aspects (thirst and agitation), and the net is the same.
    const plain = weighted(input).planets.saturn;
    expect(sources(plain, "kshudhita")).toEqual(["sun:conjunction"]);
    expect(plain.net!.value).toBeCloseTo(p.net!.value, 9);
  });

  it("counts each causing planet once per side, at its largest influence", () => {
    const virupa = (input: AvasthaChartInput, rules: "masters" | "heart" = "masters") =>
      getLajjitadiAvasthas(input, { mode: "weighted", weights: "virupa", rules });
    // Jupiter in Aries joined by Mars (a friend): Mars's sign and conjunction give one measure of delight (no other friend aspects it).
    const jupiter = virupa(chart({ jupiter: 10, mars: 2, sun: 350, moon: 355, mercury: 105, venus: 160, saturn: 300, rahu: 250, ketu: 70 })).planets.jupiter;
    expect(sources(jupiter, "mudita")).toEqual(expect.arrayContaining(["mars:sign", "mars:conjunction"]));
    expect(jupiter.avasthas.find((a) => a.avastha === "mudita")!.weight).toBe(60);
    expect(jupiter.balance!.best).toEqual({ planet: "mars", value: 60 });
    // Saturn in Scorpio (Mars's water sign) with Mars opposite: the sign (starvation) and the aspect (thirst and agitation) take one measure.
    const saturn = virupa(chart({ saturn: 220, mars: 40, sun: 100, moon: 130, mercury: 105, venus: 160, jupiter: 300, rahu: 250, ketu: 70 })).planets.saturn;
    const marsLosses = saturn.avasthas.flatMap((a) => a.contributions.filter((c) => c.planet === "mars").map((c) => `${a.avastha}:${c.source}:${c.weight}`));
    expect(marsLosses).toEqual(["kshudhita:sign:-60", "trishita:aspect:-60", "kshobhita:aspect:-60"]);
    const trishita = saturn.avasthas.find((a) => a.avastha === "trishita")!;
    const others = trishita.contributions.filter((c) => c.planet !== "mars").reduce((a, c) => a + c.weight!, 0);
    expect(trishita.weight).toBeCloseTo(others - 60, 9);
    expect(saturn.balance!.worst).toEqual({ planet: "mars", value: 60 });
    // The two sides stay apart: the Sun joining Mercury (a friend) delights and agitates, 60 each.
    const mercury = virupa(chart({ mercury: 5, sun: 10, saturn: 300, moon: 350, mars: 250, jupiter: 160, venus: 340, rahu: 100, ketu: 280 })).planets.mercury;
    expect(mercury.balance).toMatchObject({ favourable: 60, unfavourable: 60, net: 0 });
    // The heart rules keep the older sums.
    const heart = virupa(chart({ jupiter: 10, mars: 2, sun: 350, moon: 355, mercury: 105, venus: 160, saturn: 300, rahu: 250, ketu: 70 }), "heart").planets.jupiter;
    expect(heart.avasthas.find((a) => a.avastha === "mudita")!.weight).toBe(120);
    expect(heart.balance!.best).toEqual({ planet: "mars", value: 120 });
  });

  it("reproduces the worked totals of a Drishti-Yuti table (virupa weights)", () => {
    // Synthetic chart with the configuration of a worked table: Cancer rising; the Sun, Mercury, Venus and
    // Saturn joined in Scorpio, the 5th; Mars in Libra (no aspect on Scorpio); Jupiter in late Gemini; the Moon
    // in Capricorn. Placed so that the Moon aspects Venus 10, Saturn 9.5 and the Sun 1.2, Jupiter the Sun 11.4.
    const input = chart({ sun: 228.6, mercury: 215, venus: 211, saturn: 212, mars: 200, jupiter: 84.3, moon: 291, rahu: 160, ketu: 340 }, 100);
    const r = getLajjitadiAvasthas(input, { mode: "weighted", weights: "virupa" });
    // Sun: Mars's sign +60, Jupiter +11.4, the Moon +1.2; Venus -60; Saturn -60 once (starves and shames).
    expect(sources(r.planets.sun, "kshudhita")).toEqual(["venus:conjunction", "saturn:conjunction"]);
    expect(sources(r.planets.sun, "lajjita")).toEqual(["saturn:conjunction", "sun:fifth-house"]);
    expect(r.planets.sun.balance!.net).toBeCloseTo(-47.4, 9);
    // Venus: the Sun -60 once (starves, shames, agitates), Saturn -60 once (starves, shames), the Moon -10, Mercury +60.
    expect(r.planets.venus.balance!.net).toBeCloseTo(-70, 9);
    expect(r.planets.venus.balance!.worst).toEqual({ planet: "sun", value: 60 });
    // Saturn: the Sun -60 once, Mars's sign -60, the Moon -9.5, Mercury and Venus +60 each.
    expect(r.planets.saturn.balance!.net).toBeCloseTo(-9.5, 9);
    // Mercury: the Sun shames, agitates and delights (60 on each side); Venus delights; Saturn starves and shames.
    expect(sources(r.planets.mercury, "mudita")).toEqual(["sun:conjunction", "venus:conjunction"]);
    expect(r.planets.mercury.balance).toMatchObject({ favourable: 120, unfavourable: 128 });
  });

  it("computes the thirst of a water-sign planet from enemy and benefic aspects", () => {
    // Mars (enemy Mercury) in Cancer, aspected by Mercury from Capricorn (180) and by Jupiter from Scorpio.
    const input = chart({ mars: 100, mercury: 280, jupiter: 220, moon: 10, sun: 0, venus: 40, saturn: 130, rahu: 60, ketu: 240 });
    const p = weighted(input).planets.mars;
    const trishita = p.avasthas.find((a) => a.avastha === "trishita")!;
    expect(trishita.contributions.map((c) => c.planet)).toContain("mercury");
    const expected = 400 + trishita.contributions.reduce((a, c) => a + c.shadBalaDelta!, 0);
    expect(trishita.thirst).toBeCloseTo(expected, 9);
  });

  it("rejects weighted mode without Shad Bala", () => {
    expect(() => getLajjitadiAvasthas(chart({}), { mode: "weighted" })).toThrow(/Shad Bala/);
  });
});

describe("Lajjitaadi in a varga", () => {
  // Invented chart. D1: Sun 1 Leo, Jupiter 1 Aries, lagna 28 Aries. D9: Sun and Jupiter both in Aries,
  // lagna in Sagittarius (so Aries is the 5th), Moon Taurus, Mars Cancer, Mercury and Saturn Libra,
  // Venus Capricorn, Rahu Leo, Ketu Aquarius.
  const input = chart({ sun: 121, jupiter: 1, moon: 205, rahu: 335, ketu: 155 }, 28);

  it("reads conjunctions, the 5th from the lagna and exaltation in the navamsa", () => {
    const d9 = getLajjitadiAvasthas(input, { varga: 9 });
    expect(d9.varga).toBe(9);
    expect(d9.aspects).toBe("sign");
    expect(sources(d9.planets.sun, "garvita")).toEqual(["sun:exaltation"]);
    expect(sources(d9.planets.sun, "mudita")).toContain("jupiter:conjunction");
    expect(sources(d9.planets.jupiter, "lajjita")).toEqual(["sun:conjunction"]);
    // Saturn exalted in the D9 (Libra).
    expect(sources(d9.planets.saturn, "garvita")).toEqual(["saturn:exaltation"]);
  });

  it("keeps the rasi by default", () => {
    const d1 = getLajjitadiAvasthas(input);
    expect(d1.varga).toBe(1);
    expect(sources(d1.planets.sun, "garvita")).toEqual(["sun:mulatrikona"]);
    expect(sources(d1.planets.sun, "mudita")).not.toContain("jupiter:conjunction");
    expect(names(d1.planets.jupiter)).not.toContain("lajjita");
    // Saturn at 0 Aquarius: mulatrikona in the D1.
    expect(sources(d1.planets.saturn, "garvita")).toEqual(["saturn:mulatrikona"]);
  });

  it("weights the varga rules with the D1 Shad Bala and refuses sputa aspects there", () => {
    const d9 = getLajjitadiAvasthas(input, { varga: 9, mode: "weighted", shadBala: FLAT_SB });
    expect(d9.aspects).toBe("sign");
    expect(d9.planets.jupiter.avasthas.find((a) => a.avastha === "lajjita")?.shadBalaDelta).toBe(-400);
    expect(() => getLajjitadiAvasthas(input, { varga: 9, aspects: "sputa" })).toThrow(/sign/);
    expect(() => getLajjitadiAvasthas(input, { varga: 5 as never })).toThrow(/D5/);
  });
});

describe("other avastha sets", () => {
  it("Shayanadi reproduces the BPHS worked example and wraps a zero remainder to Nidra", () => {
    // Sun in Krittika, 3rd navamsa of Taurus, birth star Krittika, born in the 31st ghati, Scorpio rising: 51 mod 12 = 3.
    expect(getShayanadiAvastha({ nakshatraNumber: 3, planetNumber: 1, amsa: 3, janmaNakshatra: 3, ghati: 31, ascendantSign: 8 }))
      .toEqual({ state: "netrapani", number: 3, value: 51 });
    expect(getShayanadiAvastha({ nakshatraNumber: 3, planetNumber: 1, amsa: 3, janmaNakshatra: 3, ghati: 28, ascendantSign: 8 }).state).toBe("nidra");
    expect(() => getShayanadiAvastha({ nakshatraNumber: 0, planetNumber: 1, amsa: 1, janmaNakshatra: 1, ghati: 1, ascendantSign: 1 })).toThrow();
  });

  it("Baladi matches three states shown by reference software (sign and degree only)", () => {
    // Mars 18°51' Gemini: Vriddha; Sun 12°36' Leo: Yuva; Venus 26°31' Virgo: Bala.
    expect(getBaladiAvastha(60 + 18 + 51 / 60).state).toBe("vriddha");
    expect(getBaladiAvastha(120 + 12 + 36 / 60).state).toBe("yuva");
    expect(getBaladiAvastha(150 + 26 + 31 / 60).state).toBe("bala");
  });

  it("Baladi runs Bala to Mrita in odd signs and reverses in even signs", () => {
    expect(getBaladiAvastha(3).state).toBe("bala");
    expect(getBaladiAvastha(15).state).toBe("yuva");
    expect(getBaladiAvastha(29.9).state).toBe("mrita");
    expect(getBaladiAvastha(33).state).toBe("mrita");
    expect(getBaladiAvastha(59.9).state).toBe("bala");
    expect(getBaladiAvastha(15).results).toBe("full");
  });

  it("Jagradadi: own or exalted awake, enemy or debilitated asleep", () => {
    expect(getJagradadiAvastha("sun", 10)).toBe("jagrat");
    expect(getJagradadiAvastha("sun", 130)).toBe("jagrat");
    expect(getJagradadiAvastha("sun", 190)).toBe("sushupti");
    expect(getJagradadiAvastha("sun", 290)).toBe("sushupti");
    expect(getJagradadiAvastha("sun", 70)).toBe("svapna");
    expect(getJagradadiAvastha("sun", 250)).toBe("svapna");
  });

  it("Jagradadi and Deeptadi read the Moon's and Mercury's exaltation and debilitation by degree", () => {
    // The Moon is debilitated only in 0-3 Scorpio; later in Scorpio it sits in Mars' sign, a natural friend.
    expect(getJagradadiAvastha("moon", 211)).toBe("sushupti");
    expect(getJagradadiAvastha("moon", 225)).toBe("svapna");
    // Mercury is debilitated only in 0-15 Pisces; later it sits in Jupiter's sign, a natural neutral.
    expect(getJagradadiAvastha("mercury", 340)).toBe("sushupti");
    expect(getJagradadiAvastha("mercury", 350)).toBe("svapna");
    expect(getDeeptadiAvastha("moon", chart({ moon: 211 })).state).toBe("khala");
    expect(getDeeptadiAvastha("moon", chart({ moon: 225 })).state).not.toBe("khala");
    // The Moon's mulatrikona part of Taurus stays Deepta; Mercury after 15 Virgo is own sign (Svastha).
    expect(getDeeptadiAvastha("moon", chart({ moon: 50 })).state).toBe("deepta");
    expect(getDeeptadiAvastha("mercury", chart({ mercury: 160 })).state).toBe("deepta");
    expect(getDeeptadiAvastha("mercury", chart({ mercury: 175 })).state).toBe("svastha");
  });

  it("Deeptadi grades the sign lord compound-wise and adds Kopa for the Sun's company", () => {
    // Mercury in Libra with Venus (a friend) in Virgo, the 12th: great friend; the Sun in Libra too, 15 degrees away.
    const libra = chart({ mercury: 200, venus: 160, sun: 185, mars: 290, moon: 40 });
    expect(getDeeptadiAvastha("mercury", libra)).toEqual({
      state: "mudita", states: ["mudita", "kopa"], vikala: false, kopa: true, combust: false, nipeedita: null, retrograde: false,
    });
    expect(getDeeptadiAvastha("sun", libra)).toMatchObject({ state: "khala", kopa: false, combust: false });
    expect(getDeeptadiAvastha("mars", libra).state).toBe("deepta");
    expect(getDeeptadiAvastha("moon", libra).state).toBe("deepta");
  });

  it("Deeptadi: an enemy's and a great enemy's sign are both Dukhita", () => {
    // Saturn in Leo: the Sun is a natural enemy, a great enemy when joined and a neutral from the 2nd.
    expect(getDeeptadiAvastha("saturn", chart({ saturn: 130, sun: 131 })).state).toBe("dukhita");
    expect(getDeeptadiAvastha("saturn", chart({ saturn: 130, sun: 155 })).state).toBe("dina");
    // Moon in Aquarius: Saturn is a natural neutral, a temporary enemy when joined.
    expect(getDeeptadiAvastha("moon", chart({ moon: 305, saturn: 310 })).state).toBe("dukhita");
  });

  it("Deeptadi: Vikala comes from Mars, Saturn, the nodes and the waning Moon, and holds together with Kopa", () => {
    const at = (o: Partial<AvasthaChartInput["longitudes"]>) => getDeeptadiAvastha("venus", chart({ venus: 70, ...o }));
    expect(at({}).states).toHaveLength(1);
    for (const body of ["mars", "saturn", "rahu", "ketu"] as const) expect(at({ [body]: 85 }), body).toMatchObject({ vikala: true, kopa: false });
    expect(at({ jupiter: 85 }).vikala).toBe(false);
    // The same Moon, waning and then waxing.
    expect(at({ moon: 85, sun: 100 }).vikala).toBe(true);
    expect(at({ moon: 85, sun: 10 }).vikala).toBe(false);
    expect(at({ sun: 85 })).toMatchObject({ vikala: false, kopa: true });
    expect(at({ sun: 85, mars: 62 }).states.slice(1)).toEqual(["vikala", "kopa"]);
    // A malefic does not impair itself.
    expect(getDeeptadiAvastha("mars", chart({})).vikala).toBe(false);
    expect(getDeeptadiAvastha("moon", chart({ moon: 85, sun: 100 })).vikala).toBe(false);
  });

  it("Deeptadi: combustion is a fact apart from Kopa", () => {
    // Combust across a sign boundary, and joined with the Sun without being combust.
    expect(getDeeptadiAvastha("venus", chart({ venus: 89, sun: 92 }))).toMatchObject({ kopa: false, combust: true });
    expect(getDeeptadiAvastha("venus", chart({ venus: 119, sun: 92 }))).toMatchObject({ kopa: true, combust: false });
    // Retrograde Mercury and Venus are not combust; the others are.
    const near = chart({ venus: 105, mars: 105 });
    expect(getDeeptadiAvastha("venus", near).combust).toBe(true);
    expect(getDeeptadiAvastha("venus", { ...near, speeds: { venus: -0.5 } })).toMatchObject({ kopa: true, combust: false });
    expect(getDeeptadiAvastha("mars", { ...near, speeds: { mars: -0.5 } }).combust).toBe(true);
    // Combustion judged from the place of birth replaces the longitude orbs.
    expect(getDeeptadiAvastha("venus", { ...near, combust: { venus: false } })).toMatchObject({ kopa: true, combust: false });
    expect(getDeeptadiAvastha("venus", { ...chart({ venus: 160 }), combust: { venus: true } })).toMatchObject({ kopa: false, combust: true });
  });

  it("Deeptadi: retrogradation and war stand beside the states", () => {
    const war = { ...chart({ mars: 200, saturn: 200.6 }), speeds: { mars: -0.1 }, declinations: { mars: -9, saturn: -8 } };
    expect(getDeeptadiAvastha("mars", war)).toMatchObject({ retrograde: true, nipeedita: true });
    expect(getDeeptadiAvastha("saturn", war)).toMatchObject({ retrograde: false, nipeedita: false });
    expect(getDeeptadiAvastha("sun", war).nipeedita).toBe(false);
  });

  it("Deeptadi: Venus wins every planetary war whatever the declinations, and needs none to be judged", () => {
    const venusSouth = { ...chart({ venus: 200, mars: 200.5 }), declinations: { venus: -20, mars: 10 } };
    expect(getDeeptadiAvastha("venus", venusSouth).nipeedita).toBe(false);
    expect(getDeeptadiAvastha("mars", venusSouth).nipeedita).toBe(true);
    const noDeclinations = chart({ venus: 200, mars: 200.5 });
    expect(getDeeptadiAvastha("mars", noDeclinations).nipeedita).toBe(true);
    expect(getDeeptadiAvastha("venus", noDeclinations).nipeedita).toBe(false);
    // A war between two others still needs declinations, and the more southern loses.
    expect(getDeeptadiAvastha("jupiter", chart({ jupiter: 200, mars: 200.5 })).nipeedita).toBeNull();
    const north = { ...chart({ jupiter: 200, mars: 200.5 }), declinations: { jupiter: -3, mars: 5 } };
    expect(getDeeptadiAvastha("jupiter", north).nipeedita).toBe(true);
    expect(getDeeptadiAvastha("mars", north).nipeedita).toBe(false);
  });

  it("weighted Lajjitaadi: in a water sign the enemy's sign starves and only an enemy's aspect thirsts; enemyWaterSign 'trishita' keeps the older reading", () => {
    // Mercury in Cancer (the Moon's sign; the Moon is its enemy), no enemy joining it.
    const input = chart({ mercury: 100, sun: 10, moon: 200, mars: 20, jupiter: 330, venus: 40, saturn: 250, rahu: 60, ketu: 240 });
    const weighted = (i: AvasthaChartInput, options: Parameters<typeof getLajjitadiAvasthas>[1] = {}) =>
      getLajjitadiAvasthas(i, { mode: "weighted", shadBala: FLAT_SB, ...options });
    const result = weighted(input);
    expect(result.enemyWaterSign).toBe("kshudhita");
    const mercury = result.planets.mercury;
    expect(sources(mercury, "kshudhita")).toContain("moon:sign");
    expect(sources(mercury, "trishita")).not.toContain("moon:sign");
    expect(mercury.balance!.unfavourable).toBeGreaterThanOrEqual(400);
    // The heart rules read it the same way.
    expect(sources(weighted(input, { rules: "heart" }).planets.mercury, "kshudhita")).toContain("moon:sign");
    // An enemy's aspect on a water sign is Trishita, not Kshudhita: Mercury in Cancer opposed by the Moon in Capricorn.
    const aspected = weighted(chart({ ...input.longitudes, moon: 280 })).planets.mercury;
    expect(sources(aspected, "trishita")).toContain("moon:aspect");
    expect(sources(aspected, "kshudhita")).toEqual(["moon:sign"]);
    const thirst = aspected.avasthas.find((a) => a.avastha === "trishita")!;
    expect(thirst.thirst).toBeCloseTo(400 + thirst.contributions.reduce((a, c) => a + c.shadBalaDelta!, 0), 9);
    // The older reading: the enemy's water sign gives Trishita instead, and still counts in the net.
    const older = weighted(input, { enemyWaterSign: "trishita" });
    expect(older.enemyWaterSign).toBe("trishita");
    expect(sources(older.planets.mercury, "kshudhita")).not.toContain("moon:sign");
    expect(sources(older.planets.mercury, "trishita")).toContain("moon:sign");
    expect(older.planets.mercury.balance!.unfavourable).toBeGreaterThanOrEqual(400);
    expect(() => weighted(input, { enemyWaterSign: "thirst" as never })).toThrow(/enemyWaterSign/);
    // The presence-only BPHS rules keep the verse: an enemy's sign is Kshudhita.
    const bphs = getLajjitadiAvasthas(input, { mode: "bphs" }).planets.mercury;
    expect(sources(bphs, "kshudhita")).toContain("moon:sign");
    // The same enemy joining there is Kshudhita.
    const joined = weighted(chart({ ...input.longitudes, moon: 105 })).planets.mercury;
    expect(sources(joined, "kshudhita")).toContain("moon:conjunction");
  });
});

describe("Shayanadi sub-states", () => {
  it("reads the name value by sound for the table's example names", () => {
    const values = Object.fromEntries(
      ["Ana", "Kate", "Gary", "Charles", "Jack", "Tom", "Doug", "Tiffany", "Denise", "Perry", "Felicia", "Bob", "Sherrie", "Sam"].map((n) => [n, approximateNameSyllableValue(n).value])
    );
    expect(values).toEqual({ Ana: 1, Kate: 1, Gary: 3, Charles: 5, Jack: 2, Tom: 4, Doug: 1, Tiffany: 3, Denise: 5, Perry: 3, Felicia: 4, Bob: 5, Sherrie: 2, Sam: 4 });
    expect(approximateNameSyllableValue("Tom").ambiguous).toBe(true);
  });

  it("squares the avastha, adds the name value, takes it mod 12, adds the kshepaka and takes it mod 3", () => {
    // Netrapani (3), Sun (kshepaka 5), name value 1: (9 + 1) mod 12 = 10, + 5 = 15, mod 3 = 0.
    expect(getShayanadiSubState(3, "sun", 1)).toBe("vicheshta");
    // Nidra (12), Moon (2), name value 5: (144 + 5) mod 12 = 5, + 2 = 7, mod 3 = 1.
    expect(getShayanadiSubState(12, "moon", 5)).toBe("drishti");
    // Shayana (1), Mars (2), name value 2: 3 + 2 = 5, mod 3 = 2.
    expect(getShayanadiSubState(1, "mars", 2)).toBe("cheshta");
    expect(() => getShayanadiSubState(1, "sun", 6)).toThrow();
  });
});

describe("avasthas from the ephemeris", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("weights the weighted rules with the chart's own Shad Bala", () => {
    const r = getAvasthas({ date: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352 });
    expect(r.frame).toBe("tropical");
    expect(r.lajjitadi.mode).toBe("weighted");
    for (const p of Object.values(r.lajjitadi.planets)) {
      expect(p.shadBala).toBe(r.shadBala.planets[p.planet].total);
      for (const a of p.avasthas) {
        for (const c of a.contributions) {
          if (c.source === "sign" || c.source === "conjunction") {
            const sign = a.avastha === "mudita" ? 1 : -1;
            expect(c.shadBalaDelta).toBeCloseTo(sign * r.shadBala.planets[c.planet as Graha].total, 9);
          }
          if (c.source === "aspect" && a.avastha !== "trishita") {
            const drishti = r.drishti.find((d) => d.from === c.planet && d.to === p.planet)!;
            expect(c.aspect).toBe(drishti.value);
          }
        }
      }
    }
    const lahiri = getAvasthas({ date: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352, frame: "lahiri", mode: "bphs" });
    expect(lahiri.frame).toBe("lahiri");
    expect(lahiri.lajjitadi.planets.sun.net).toBeUndefined();
    expect(lahiri.shayanadi.nakshatraFrame).toBe("lahiri");
    expect(r.shayanadi.amsa).toBe("pada");
    const byNavamsa = getAvasthas({ date: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352, shayanadiAmsa: "navamsa" });
    expect(byNavamsa.shayanadi.amsa).toBe("navamsa");
    const named = getAvasthas({ date: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352, nameValue: 4 });
    expect(named.shayanadi.nameValue).toBe(4);
    expect(named.shayanadi.planets.sun.subState).toBe(getShayanadiSubState(named.shayanadi.planets.sun.number, "sun", 4));
    expect(r.shayanadi.planets.sun.subState).toBeUndefined();
    expect(Object.keys(r.shayanadi.planets)).toHaveLength(9);
    // 14:30 in Paris is well past sunrise: more than 20 ghatis.
    expect(r.shayanadi.ghati).toBeGreaterThan(20);
  });
});

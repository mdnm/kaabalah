import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { evaluateKuja, evaluateKutas, sexualLinks, type KutaPlacement } from "./compatibility";
import { getCompatibility, getCompatibilitySummary } from "./compatibility-chart";
import { YONI_BY_NAKSHATRA, nadiOf, rajjuOf, vashyaGroup, yoniPoints } from "./compatibility-tables";
import { NAKSHATRA_IDS } from "./nakshatra";
import { getJyotishChart } from "./index";
import { getPanchanga } from "./panchanga";
import { getGulikaLongitude } from "./relationship-capacity";

const nak = (id: (typeof NAKSHATRA_IDS)[number]) => NAKSHATRA_IDS.indexOf(id);
/** A placement: sign index, nakshatra id, degree in sign (default 10), pada 1. */
const at = (signIndex: number, id: (typeof NAKSHATRA_IDS)[number], degreeInSign = 10): KutaPlacement => ({
  signIndex, degreeInSign, nakshatraIndex: nak(id), pada: 1,
});
const kuta = (m: ReturnType<typeof evaluateKutas>, id: string) => m.kutas.find((k) => k.id === id)!;
const dosha = (m: ReturnType<typeof evaluateKutas>, id: string) => m.doshas.find((d) => d.id === id)!;
const MAN_A = { man: "A", woman: "B" } as const;

describe("kuta tables", () => {
  it("keep the yoni matrix symmetric with the seven sworn enemies at 0", () => {
    const animals = [...new Set(YONI_BY_NAKSHATRA.map((y) => y.animal))];
    expect(animals).toHaveLength(14);
    for (const a of animals) for (const b of animals) expect(yoniPoints(a, b)).toBe(yoniPoints(b, a));
    for (const [a, b] of [["horse", "buffalo"], ["elephant", "lion"], ["sheep", "monkey"], ["serpent", "mongoose"], ["dog", "deer"], ["cat", "rat"], ["cow", "tiger"]] as const) {
      expect(yoniPoints(a, b)).toBe(0);
    }
    for (const a of animals) expect(yoniPoints(a, a)).toBe(4);
  });

  it("split Sagittarius and Capricorn vashya at 15 degrees, and group the nadis and rajjus as published", () => {
    expect(vashyaGroup(8, 14.9)).toBe("manava");
    expect(vashyaGroup(8, 15)).toBe("chatushpada");
    expect(vashyaGroup(9, 14.9)).toBe("chatushpada");
    expect(vashyaGroup(9, 15)).toBe("jalachara");
    expect(["Ashwini", "Ardra", "Punarvasu", "Uttara_Phalguni", "Hasta", "Jyeshtha", "Mula", "Shatabhisha", "Purva_Bhadrapada"].map((n) => nadiOf(nak(n as never)))).toEqual(Array(9).fill("adi"));
    expect(["Mrigashira", "Chitra", "Dhanishtha"].map((n) => rajjuOf(nak(n as never)))).toEqual(["shira", "shira", "shira"]);
    expect(["Rohini", "Ardra", "Hasta", "Swati", "Shravana", "Shatabhisha"].map((n) => rajjuOf(nak(n as never)))).toEqual(Array(6).fill("kantha"));
  });
});

describe("kutas, modern tables", () => {
  it("counts Tara one way, from the woman's nakshatra to the man's, with Janma good", () => {
    // Same nakshatra: count 1, Janma, good in the modern tables.
    expect(kuta(evaluateKutas(at(0, "Ashwini"), at(0, "Ashwini"), { roles: MAN_A }), "tara").points).toBe(3);
    // Man in Krittika, woman in Ashwini: count 3, Vipat.
    expect(kuta(evaluateKutas(at(0, "Krittika", 28), at(0, "Ashwini"), { roles: MAN_A }), "tara").points).toBe(0);
    // Reverse roles: Ashwini counted from Krittika is 26 (remainder 8), good.
    expect(kuta(evaluateKutas(at(0, "Krittika", 28), at(0, "Ashwini"), { roles: { man: "B", woman: "A" } }), "tara").points).toBe(3);
    // Without roles the two orders disagree, so Tara is not scored.
    const none = evaluateKutas(at(0, "Krittika", 28), at(0, "Ashwini"));
    expect(kuta(none, "tara").points).toBeNull();
    expect(none.skipped.some((s) => s.startsWith("tara"))).toBe(true);
    expect(none.max).toBe(36 - 3 - (kuta(none, "varna").points === null ? 1 : 0) - (kuta(none, "gana").points === null ? 6 : 0));
  });

  it("scores Vashya by group: same 2, vashya 1, vashya but food 1/2, otherwise 0", () => {
    // Taurus (quadruped) is vashya to Libra (human).
    const taurusLibra = kuta(evaluateKutas(at(1, "Rohini"), at(6, "Swati")), "vashya");
    expect(taurusLibra.points).toBe(1);
    expect(taurusLibra.inputs.relation).toEqual({ AtoB: "vashya", BtoA: null });
    // Taurus is vashya to Leo but also its food.
    expect(kuta(evaluateKutas(at(1, "Rohini"), at(4, "Magha")), "vashya").points).toBe(0.5);
    // Same group: Gemini and Libra are both human.
    expect(kuta(evaluateKutas(at(2, "Ardra"), at(6, "Swati")), "vashya").points).toBe(2);
    // Pisces (water) is vashya to Virgo (human) and its food.
    expect(kuta(evaluateKutas(at(5, "Hasta"), at(11, "Revati")), "vashya").points).toBe(0.5);
    // Scorpio (insect) and Leo, Aries (quadruped) and Cancer (water): no relation.
    expect(kuta(evaluateKutas(at(7, "Anuradha", 5), at(4, "Magha")), "vashya").points).toBe(0);
    expect(kuta(evaluateKutas(at(0, "Ashwini"), at(3, "Pushya")), "vashya").points).toBe(0);
  });

  it("reads the yoni matrix of the chosen tables", () => {
    for (const tables of ["modern", "classical"] as const) {
      const animals = [...new Set(YONI_BY_NAKSHATRA.map((y) => y.animal))];
      for (const a of animals) for (const b of animals) expect(yoniPoints(a, b, tables)).toBe(yoniPoints(b, a, tables));
    }
    // Ashwini (horse) and Jyeshtha (deer): the tables disagree.
    const pair = [at(0, "Ashwini"), at(7, "Jyeshtha", 20)] as const;
    expect(kuta(evaluateKutas(...pair), "yoni").points).toBe(yoniPoints("horse", "deer", "modern"));
    expect(kuta(evaluateKutas(...pair, { tables: "classical" }), "yoni").points).toBe(yoniPoints("horse", "deer", "classical"));
    expect(yoniPoints("horse", "deer", "modern")).not.toBe(yoniPoints("horse", "deer", "classical"));
  });

  it("reads the sex of both nakshatras, the magnetic Vashya by direction and Dearness", () => {
    // Man Ashwini (male nakshatra, Aries), woman Magha (female, Leo).
    const m = evaluateKutas(at(0, "Ashwini"), at(4, "Magha", 5), { roles: MAN_A });
    expect(m.nakshatraSex).toMatchObject({ man: "male", woman: "female", effect: "enhances" });
    // Leo is among the signs drawn to Aries: the woman's Leo is drawn to the man's Aries.
    expect(m.upaskaras.magneticVashya).toMatchObject({ AtoB: false, BtoA: true, manToWoman: false, womanToMan: true });
    // Ashwini (first part) and Magha (middle part): no Dearness.
    expect(m.upaskaras.dearness).toBeNull();
    expect(evaluateKutas(at(0, "Ashwini"), at(1, "Rohini")).upaskaras.dearness).toEqual({ part: "first" });
    // Reversed sexes worsen.
    expect(evaluateKutas(at(0, "Ashwini"), at(4, "Magha", 5), { roles: { man: "B", woman: "A" } }).nakshatraSex!.effect).toBe("worsens");
    expect(evaluateKutas(at(0, "Ashwini"), at(4, "Magha", 5)).nakshatraSex).toBeNull();
  });

  it("names the main issue, weighs partial Rajju in quarters and lets Mahendra make up for low points", () => {
    // Woman Ashwini, man Ashlesha: both Pada rajju, only Tara met.
    const r = evaluateKutas(at(3, "Ashlesha", 20), at(0, "Ashwini"), { roles: MAN_A });
    expect(dosha(r, "rajju").cancelledFraction).toBe(0.25);
    const zeros = r.kutas.filter((k) => k.points === 0);
    if (zeros.length) expect(r.mainIssue).toBe(zeros.reduce((x, y) => (y.max > x.max ? y : x)).id);
    // Scan pairs: an intact flow with Mahendra is good whatever the points.
    for (let w = 0; w < 27; w++) for (let m = 0; m < 27; m++) {
      const lon = (i: number) => (i + 0.5) * (40 / 3);
      const p = (i: number): KutaPlacement => ({ signIndex: Math.floor(lon(i) / 30), degreeInSign: lon(i) % 30, nakshatraIndex: i, pada: 2 });
      const match = evaluateKutas(p(m), p(w), { roles: MAN_A });
      if (match.flow.intact && match.mahendra!.present) expect(match.assessment).toBe("good");
      if (match.totalOf36 <= 15 && !match.mahendra!.present && match.sameNakshatra?.group !== "good") expect(match.assessment).toBe("poor");
    }
  });

  it("weighs a shared nakshatra by its group", () => {
    // Rohini (good group): the shared Nadi and Rajju are carried.
    const good = evaluateKutas(at(1, "Rohini", 12), at(1, "Rohini", 15), { roles: MAN_A });
    expect(good.sameNakshatra).toEqual({ group: "good", samePada: true });
    expect(dosha(good, "nadi")).toMatchObject({ present: true, cancelled: true });
    expect(dosha(good, "rajju").cancelled).toBe(true);
    // Bharani (not recommended): the Nadi stays.
    const bad = evaluateKutas(at(0, "Bharani", 15), at(0, "Bharani", 20), { roles: MAN_A });
    expect(bad.sameNakshatra!.group).toBe("notRecommended");
    expect(dosha(bad, "nadi").cancelled).toBe(false);
    expect(bad.flow.intact).toBe(false);
    // Its Rajju stays whatever the cancellers say, so the run is poor.
    expect(dosha(bad, "rajju").cancelled).toBe(false);
    expect(bad.assessment).toBe("poor");
    expect(good.assessment).toBe("good");
  });

  it("scores Gana from the woman's row", () => {
    // Woman Deva (Ashwini) and man Manushya (Bharani): 3; reversed: 5.
    expect(kuta(evaluateKutas(at(0, "Bharani", 20), at(0, "Ashwini"), { roles: MAN_A }), "gana").points).toBe(3);
    expect(kuta(evaluateKutas(at(0, "Bharani", 20), at(0, "Ashwini"), { roles: { man: "B", woman: "A" } }), "gana").points).toBe(5);
    // Woman Rakshasa (Krittika) with a Deva man: 0.
    expect(kuta(evaluateKutas(at(0, "Ashwini"), at(0, "Krittika", 28), { roles: MAN_A }), "gana").points).toBe(0);
    expect(kuta(evaluateKutas(at(0, "Ashwini"), at(4, "Mula", 5)), "gana").points).toBeNull();
  });

  it("gives full Graha Maitri to Moons 7th from each other in the modern tables but not the classical ones", () => {
    // Leo (Sun) and Aquarius (Saturn): mutual enemies.
    const leo = at(4, "Magha", 5);
    const aquarius = at(10, "Shatabhisha", 10);
    expect(kuta(evaluateKutas(leo, aquarius), "grahaMaitri").points).toBe(5);
    expect(kuta(evaluateKutas(leo, aquarius, { tables: "classical" }), "grahaMaitri").points).toBe(0);
    // Cancer (Moon) and Virgo (Mercury): friend and enemy, 1.
    expect(kuta(evaluateKutas(at(3, "Pushya"), at(5, "Hasta")), "grahaMaitri").points).toBe(1);
  });

  it("names the rule behind the Graha Maitri points", () => {
    expect(kuta(evaluateKutas(at(0, "Ashwini"), at(0, "Bharani", 20)), "grahaMaitri").inputs.reason).toBe("same-lord");
    expect(kuta(evaluateKutas(at(4, "Magha", 5), at(10, "Shatabhisha")), "grahaMaitri").inputs.reason).toBe("seventh");
    expect(kuta(evaluateKutas(at(4, "Magha", 5), at(10, "Shatabhisha"), { tables: "classical" }), "grahaMaitri").inputs.reason).toBe("natural-views");
    expect(kuta(evaluateKutas(at(3, "Pushya"), at(5, "Hasta")), "grahaMaitri").inputs.reason).toBe("natural-views");
  });

  it("reports the separation and sign relation of the two placements", () => {
    // Virgo 14.5 and Aries 14.8: about 150 degrees apart, the 6/8 relation (not 7/7).
    const g = evaluateKutas(at(5, "Hasta", 14.5), at(0, "Bharani", 14.8)).geometry;
    expect(g.separation).toBeCloseTo(149.7, 6);
    expect(g.signDistance).toEqual({ AtoB: 8, BtoA: 6 });
    expect(g.relation).toBe("6/8");
    expect(evaluateKutas(at(0, "Ashwini", 2), at(0, "Bharani", 20)).geometry).toMatchObject({ separation: 18, relation: "same" });
    // Across 0 Aries the shorter arc is taken.
    expect(evaluateKutas(at(11, "Revati", 28), at(0, "Ashwini", 3)).geometry).toMatchObject({ separation: 5, relation: "2/12" });
    expect(evaluateKutas(at(4, "Magha", 5), at(10, "Shatabhisha", 5)).geometry).toMatchObject({ separation: 180, relation: "7/7" });
  });

  it("finds Bhakoot by sign distance and cancels it only in the classical tables", () => {
    // Aries and Scorpio are 6/8 with the same lord (Mars).
    const aries = at(0, "Ashwini");
    const scorpio = at(7, "Anuradha", 5);
    const w = evaluateKutas(aries, scorpio);
    expect(kuta(w, "bhakoot").points).toBe(0);
    expect(dosha(w, "bhakoot")).toMatchObject({ present: true, cancelled: false });
    expect(dosha(evaluateKutas(aries, scorpio, { tables: "classical" }), "bhakoot")).toMatchObject({ present: true, cancelled: true });
    expect(kuta(evaluateKutas(aries, at(6, "Swati")), "bhakoot").points).toBe(7);
  });

  it("cancels a classical Gana dosha by friendly lords or a shared sign (Muhurta Chintamani 6.33, 6.36)", () => {
    // Krittika (Rakshasa) and Bharani (Manushya), both in Aries: same sign, different nakshatras.
    const sameSign = evaluateKutas(at(0, "Krittika", 28), at(0, "Bharani"), { tables: "classical" });
    expect(dosha(sameSign, "gana")).toMatchObject({ present: true, cancelled: true });
    expect(dosha(sameSign, "gana").reasons).toContain("same sign, different nakshatras");
    // The modern tables keep it.
    expect(dosha(evaluateKutas(at(0, "Krittika", 28), at(0, "Bharani")), "gana").cancelled).toBe(false);
    // Same nakshatra, different padas, same sign: no Nadi dosha in the classical tables.
    const pada = evaluateKutas({ ...at(0, "Ashwini"), pada: 1 }, { ...at(0, "Ashwini", 12), pada: 4 }, { tables: "classical" });
    expect(dosha(pada, "nadi").reasons).toContain("same nakshatra, different padas");
  });

  it("treats Mrigashira, Chitra and Dhanishta as mutual vedha in the modern tables only", () => {
    const mrigashira = at(1, "Mrigashira", 25);
    const chitra = at(6, "Chitra", 2);
    expect(dosha(evaluateKutas(mrigashira, chitra), "vedha").present).toBe(true);
    expect(dosha(evaluateKutas(mrigashira, chitra, { tables: "classical" }), "vedha").present).toBe(false);
    expect(dosha(evaluateKutas(at(8, "Mula"), at(3, "Ashlesha")), "vedha").present).toBe(true);
  });

  it("cancels Rajju fully, partly or not at all from Stri Dirgha, Graha Maitri, Tara and Mahendra", () => {
    // Both in Pada rajju: woman Ashwini (Aries), man Ashlesha (Cancer). Count 9: Tara good, no Mahendra, Stri Dirgha reduced.
    const r = evaluateKutas(at(3, "Ashlesha", 20), at(0, "Ashwini"), { roles: MAN_A });
    expect(dosha(r, "rajju")).toMatchObject({ present: true, cancelled: "partial" });
    expect(dosha(r, "rajju").reasons).toEqual(["Tara"]);
    expect(r.striDirgha).toMatchObject({ count: 9, status: "reduced" });
    expect(r.mahendra).toEqual({ present: false, count: 9 });
    // Without roles the role-based conditions are unknown, so nothing is cancelled by them.
    expect(dosha(evaluateKutas(at(3, "Ashlesha", 20), at(0, "Ashwini")), "rajju").cancelled).not.toBe(true);
  });

  it("grades Stri Dirgha at 14 and 9 (modern tables) and beyond the 9th (classical)", () => {
    const woman = at(0, "Ashwini");
    expect(evaluateKutas(at(5, "Hasta"), woman, { roles: MAN_A }).striDirgha).toMatchObject({ count: 13, status: "reduced" });
    expect(evaluateKutas(at(6, "Chitra", 20), woman, { roles: MAN_A }).striDirgha).toMatchObject({ count: 14, status: "good" });
    expect(evaluateKutas(at(3, "Pushya"), woman, { roles: MAN_A }).striDirgha).toMatchObject({ count: 8, status: "poor" });
    expect(evaluateKutas(at(4, "Magha"), woman, { roles: MAN_A, tables: "classical" }).striDirgha).toMatchObject({ count: 10, status: "good" });
    // Same nakshatra: good when the man's placement is behind the woman's, poor when ahead.
    expect(evaluateKutas(at(0, "Ashwini", 5), woman, { roles: MAN_A }).striDirgha!.status).toBe("good");
    const ahead = evaluateKutas(at(0, "Ashwini", 12), woman, { roles: MAN_A });
    expect(ahead.striDirgha!.status).toBe("poor");
    // Ashwini is in the "okay" group, which softens it to reduced in the flow.
    expect(ahead.flow.striDirgha).toBe("reduced");
    expect(evaluateKutas(at(0, "Ashwini", 5), woman, { roles: MAN_A, tables: "classical" }).striDirgha!.status).toBe("same-nakshatra");
  });

  it("puts Vedha, Rajju and Stri Dirgha ahead of the points", () => {
    // Woman Ashwini (Aries), man Hasta (Virgo): count 13, Stri Dirgha reduced. No Vedha, different rajjus.
    const reduced = evaluateKutas(at(5, "Hasta"), at(0, "Ashwini"), { roles: MAN_A });
    expect(reduced.flow).toMatchObject({ vedha: false, rajju: "none", striDirgha: "reduced", intact: false });
    expect(reduced.assessment).not.toBe("good");
    // Vedha (Mula and Ashlesha) makes it poor whatever the points.
    const vedha = evaluateKutas(at(8, "Mula"), at(3, "Ashlesha"), { roles: MAN_A });
    expect(vedha.flow.vedha).toBe(true);
    expect(vedha.assessment).toBe("poor");
    // Without roles Stri Dirgha is not judged and does not break the flow.
    expect(evaluateKutas(at(5, "Hasta"), at(0, "Ashwini")).flow.striDirgha).toBeNull();
  });

  it("bands the points at 20 and above 15 of 36", () => {
    const band = (totalOf36: number) => (totalOf36 >= 20 ? "ideal" : totalOf36 > 15 ? "average" : "poor");
    for (const [a, b] of [[at(3, "Pushya"), at(5, "Hasta")], [at(0, "Ashwini"), at(6, "Swati")], [at(8, "Mula"), at(3, "Ashlesha")]] as const) {
      const m = evaluateKutas(a, b, { roles: MAN_A });
      expect(m.pointsBand).toBe(band(m.totalOf36));
    }
  });

  it("notes a reversed yoni (male yoni woman, female yoni man) without changing points", () => {
    // Man Krittika (sheep F), woman Pushya (sheep M).
    const r = evaluateKutas(at(1, "Krittika", 5), at(3, "Pushya"), { roles: MAN_A });
    expect(kuta(r, "yoni").points).toBe(4);
    expect(kuta(r, "yoni").note).toContain("she takes the initiative");
  });
});

describe("worked nakshatra pairs (modern tables)", () => {
  /** A placement at a fraction of its nakshatra. */
  const p = (id: (typeof NAKSHATRA_IDS)[number], offset = 0.5): KutaPlacement => {
    const lon = (nak(id) + offset) * (40 / 3);
    return { signIndex: Math.floor(lon / 30), degreeInSign: lon % 30, nakshatraIndex: nak(id), pada: 2 };
  };
  const run = (woman: KutaPlacement, man: KutaPlacement) => evaluateKutas(man, woman, { roles: MAN_A });

  it("reproduces the totals and flow factors of hand-worked pairs (woman / man)", () => {
    const lagna = run(p("Shatabhisha"), p("Hasta"));
    expect(lagna).toMatchObject({ total: 10, flow: { vedha: true }, striDirgha: { count: 17, status: "good" }, mahendra: { present: false } });
    expect(dosha(lagna, "rajju").present).toBe(true);
    expect(run(p("Magha"), p("Chitra"))).toMatchObject({ total: 24, striDirgha: { status: "poor" } });
    // Punarvasu in its Cancer part.
    expect(run(p("Punarvasu", 0.9), p("Magha"))).toMatchObject({ total: 18, striDirgha: { count: 4 }, mahendra: { present: true } });
    const mars = run(p("Magha"), p("Mula"));
    expect(mars).toMatchObject({ total: 25, striDirgha: { count: 10 }, mahendra: { present: true } });
    expect(dosha(mars, "rajju")).toMatchObject({ present: true, group: "pada", cancelledFraction: 0.75 });
    expect(run(p("Revati"), p("Ashwini"))).toMatchObject({ total: 24, striDirgha: { status: "poor" } });
    // Dhanishta (Aquarius part) and Purva Bhadrapada (Pisces part): Vashya 1/2, total 16.5.
    const pair = run(p("Dhanishtha", 0.9), p("Purva_Bhadrapada", 0.9));
    expect(pair.total).toBe(16.5);
    expect(kuta(pair, "vashya").points).toBe(0.5);
    expect(pair.upaskaras.magneticVashya).toMatchObject({ AtoB: false, BtoA: false });
  });
});

describe("Kuja dosha and navamsa links", () => {
  const vargas = (mars: number, lagna = 0, moon = 0, venus = 0) => ({ lagna, moon, venus, mars });

  it("counts Mars in the 2nd, 4th, 7th, 8th or 12th from the lagna, Moon and Venus in three vargas (modern tables)", () => {
    // Mars in the 7th from everything in the D1 only.
    const a = { vargas: { D1: vargas(6), D9: vargas(0), D30: vargas(0) } };
    const b = { vargas: { D1: vargas(0), D9: vargas(0), D30: vargas(0) } };
    const k = evaluateKuja(a, b);
    expect(k.A.count).toBe(3);
    expect(k.B.count).toBe(0); // the 1st house is not counted
    expect(k).toMatchObject({ difference: 3, good: false });
    expect(evaluateKuja(a, { vargas: { D1: vargas(6, 0, 0, 3), D9: vargas(0), D30: vargas(0) } }).good).toBe(true);
    // Classical: the 1st counts, the D1 only, and two doshas cancel each other.
    const c = evaluateKuja(a, b, "classical");
    expect(c.B.count).toBe(3);
    expect(c.good).toBe(true);
  });

  it("links one person's Mars or Venus to the other's 7th house or 7th lord by sign, across rasi and navamsa", () => {
    const from = { D1: { lagna: 0, mars: 1, venus: 5 }, D9: { lagna: 0, mars: 9, venus: 2 }, seventhLordSign: { D1: 0, D9: 0 } };
    // The other's D9 7th is Taurus (D9 lagna Scorpio); its D1 7th lord sits in Virgo.
    const to = { D1: { lagna: 4, mars: 0, venus: 0 }, D9: { lagna: 7, mars: 0, venus: 0 }, seventhLordSign: { D1: 5, D9: 11 } };
    expect(sexualLinks(from, to)).toEqual([
      { planet: "mars", planetChart: "D1", target: "7th-house", targetChart: "D9", signIndex: 1, kind: "across" },
      { planet: "venus", planetChart: "D1", target: "7th-lord", targetChart: "D1", signIndex: 5, kind: "same-chart" },
    ]);
  });
});

describe("compatibility from the ephemeris", () => {
  // Two invented moments in Rome; B's Moon is Libra tropically but Virgo in Lahiri.
  const A = { date: new Date("1975-09-30T00:00:00Z"), latitude: 41.9, longitude: 12.5 };
  const B = { date: new Date("1975-10-05T03:00:00Z"), latitude: 41.9, longitude: 12.5 };
  const points = (m: { kutas: { id: string; points: number | null }[] }) => Object.fromEntries(m.kutas.map((k) => [k.id, k.points]));

  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("scores the Moons in the Lahiri frame as worked by hand (Cancer Punarvasu man, Virgo Hasta woman)", () => {
    const c = getCompatibility({ A, B, frame: "lahiri", roles: { man: "A", woman: "B" } });
    expect(c.moon!.placements.A).toMatchObject({ sign: "Cancer", nakshatraId: "Punarvasu" });
    expect(c.moon!.placements.B).toMatchObject({ sign: "Virgo", nakshatraId: "Hasta" });
    expect(points(c.moon!)).toEqual({ varna: 1, vashya: 0.5, tara: 3, yoni: 2, grahaMaitri: 1, gana: 6, bhakoot: 7, nadi: 0 });
    expect(c.moon!.total).toBe(20.5);
    expect(c.moon!.mahendra).toEqual({ present: true, count: 22 });
    expect(c.moon!.doshas.filter((d) => d.present).map((d) => d.id)).toEqual(["nadi"]);
    expect(c.frameMethod.signs).toBe("lahiri");
    expect(c.sources.length).toBeGreaterThan(0);
  });

  it("reads tropical signs and Dhruva nakshatras in the tropical-dhruva frame, so the sign kutas change", () => {
    const c = getCompatibility({ A, B, frame: "tropical-dhruva", roles: { man: "A", woman: "B" } });
    // It is the default with the modern tables; the classical tables default to Lahiri.
    expect(getCompatibility({ A, B, planet: "moon" }).frame).toBe("tropical-dhruva");
    expect(getCompatibility({ A, B, planet: "moon", tables: "classical" }).frame).toBe("lahiri");
    expect(c.moon!.placements.B).toMatchObject({ sign: "Libra", nakshatraId: "Hasta" });
    expect(c.moon!.placements.A.nakshatraId).toBe("Pushya");
    expect(points(c.moon!)).toEqual({ varna: 1, vashya: 0.5, tara: 0, yoni: 3, grahaMaitri: 0.5, gana: 6, bhakoot: 7, nadi: 8 });
    expect(c.moon!.total).toBe(26);
  });

  it("checks Kuja dosha by count and decides the verdict by policy", () => {
    const strict = getCompatibility({ A, B, frame: "lahiri", roles: { man: "A", woman: "B" } });
    // D30 by the equal 30-fold division: A's Mars 7th from the lagna (one hit), B's 4th from the Moon (one hit).
    expect(strict.mars).toMatchObject({ A: { count: 4 }, B: { count: 1 }, good: false, balance: "imbalanced", heavierRole: "man" });
    expect(strict.mars.A.placements.filter((p) => p.varga === "D30").map((p) => p.house)).toEqual([7, 6, 9]);
    expect(strict.verdict.compatible).toBe(false);
    expect(strict.verdict.blemishes).toContain("mars: Kuja counts 4 and 1");
    expect(strict.measurements).toMatchObject({ affinity: "favourable", assertivePressure: "troublesome", foundation: false });
    // The classical tables keep the Parasari trimsamsa.
    expect(getCompatibility({ A, B, tables: "classical" }).mars.d30).toContain("Parasari");
    const lenient = getCompatibility({ A, B, frame: "lahiri", roles: { man: "A", woman: "B" }, policy: "lenient" });
    expect(lenient.verdict.compatible).toBe(true);
    // Same scores either way: the policy only changes the verdict.
    expect(lenient.moon!.total).toBe(strict.moon!.total);
    const moonOnly = getCompatibility({ A, B, frame: "lahiri", planet: "moon" });
    expect(moonOnly.venus).toBeNull();
    expect(moonOnly.rolesNote).toContain("No roles");
  });

  it("lowers the assessment one step for a name Varna dosha only when the Moons have a defect", () => {
    // The Moons here have no defect (flow intact, 20.5 points): the dosha is reported but changes nothing.
    const clash = getCompatibility({ A, B, frame: "lahiri", roles: { man: "A", woman: "B" }, nameGroups: { A: "eagle", B: "snake" } });
    expect(clash.nameVarna).toEqual({ A: "eagle", B: "snake", dosha: true });
    expect(clash.verdict.assessment).toBe(clash.moon!.assessment);
    expect(clash.measurements.obstacles).toBe("acceptable");
    expect(getCompatibility({ A, B, frame: "lahiri", roles: { man: "A", woman: "B" } }).nameVarna).toBeNull();
  });

  it("places Gulika at the ascendant rising at the start of Saturn's part of the day or night", () => {
    // A: 1975-09-30 00:00 UTC in Rome is a night birth; the vara is Monday (sunrise 29 Sep), whose
    // night parts start from Friday's lord, so Saturn's is the 2nd eighth of the night.
    const p = getPanchanga({ date: A.date, latitude: A.latitude, longitude: A.longitude });
    if (!p.available) throw new Error("panchanga unavailable");
    expect(p.vara.weekday).toBe(1);
    const sunset = p.sunset.getTime();
    const start = sunset + (p.vara.nextSunrise.getTime() - sunset) / 8;
    const expected = getJyotishChart({ date: new Date(start), latitude: A.latitude, longitude: A.longitude }).lahiri.ascendant!.longitude;
    expect(getGulikaLongitude(A)).toBeCloseTo(expected, 9);
  });

  it("echoes the frame and body on every run, and summarizes the result from it", () => {
    const c = getCompatibility({ A, B, planet: "all", roles: { man: "A", woman: "B" } });
    expect([c.moon!.frame, c.moon!.body, c.venus!.body, c.others!.sun!.body]).toEqual(["tropical-dhruva", "moon", "venus", "sun"]);
    const s = getCompatibilitySummary(c);
    expect(s.moon).toMatchObject({ frame: c.frame, body: "moon", total: c.moon!.total, assessment: c.moon!.assessment, geometry: c.moon!.geometry });
    expect(s.moon!.striDirgha?.count).toBe(c.moon!.striDirgha!.count);
    expect(s.moon!.grahaMaitriReason).toBe(c.moon!.kutas.find((k) => k.id === "grahaMaitri")!.inputs.reason);
    expect(s.moon!.doshas.map((d) => d.id)).toEqual(c.moon!.doshas.filter((d) => d.present).map((d) => d.id));
    expect(Object.keys(s.others!)).toEqual(Object.keys(c.others!));
    expect(s.kuja).toMatchObject({ A: c.mars.A.count, B: c.mars.B.count, balance: c.mars.balance });
    expect(s.verdict).toEqual(c.verdict);
    expect(s.readings.map((r) => r.id)).toEqual(c.readings.map((r) => r.id));
    expect(s.capacity.A!.readings.map((r) => r.id)).toEqual(c.capacity.A!.readings.map((r) => r.id));
    expect(JSON.stringify(s).length).toBeLessThan(JSON.stringify(c).length / 3);
  });

  it("reads each person's capacity and compares their passion", () => {
    const c = getCompatibility({ A, B, frame: "lahiri", roles: { man: "A", woman: "B" } });
    expect(c.capacity.A!.role).toBe("masculine");
    expect(c.capacity.B!.half!.luminary).toBe("moon");
    expect(c.capacity.A!.readings.length).toBeGreaterThan(0);
    expect(c.capacity.sexualMatch).not.toBeNull();
  });
});

/**
 * Readings of a compatibility result: which interpretation applies to each factor, with `{ en, pt }`
 * text. The selection is computed from a `KutaMatch` (and optionally the Kuja comparison); the texts
 * live in `compatibility-interpretations.json`. Most readings depend on the man/woman roles and on
 * the point band (15 or less, 16 to 19, 20 or more), so give roles for a full reading.
 */

import data from "./compatibility-interpretations.json";
import type { CompatibilityMeasurements, KutaMatch, NameVarnaResult, evaluateKuja } from "./compatibility";
import type { RelationshipCapacity } from "./relationship-capacity";
import type { NavamsaDeityCompatibility } from "./navamsa-deities";
import type { DearnessPart, Gana, NadiName, NakshatraSexResult, RajjuGroup, YoniAnimal } from "./compatibility-tables";

export interface CompatibilityText {
  en: string;
  pt: string;
}

export interface CompatibilityReading {
  /** Key in `compatibility-interpretations.json`, e.g. `"nadi.kapha.mid"`. */
  id: string;
  factor:
    | "striDirgha" | "sameNakshatra" | "points" | "nadi" | "bhakoot" | "gana" | "grahaMaitri" | "yoni" | "tara"
    | "vashya" | "varna" | "mahendra" | "vedha" | "rajju" | "magneticVashya" | "nakshatraSex" | "dearness" | "kuja"
    | "nameVarna" | "conclusion" | "capacity" | "navamsaDeity";
  title: CompatibilityText;
  summary: CompatibilityText;
  text: CompatibilityText;
}

interface ConditionEntry {
  title: CompatibilityText;
  summary: CompatibilityText;
  text: CompatibilityText;
}

const CONDITIONS = data.conditions as Record<string, ConditionEntry>;

/** The point band the readings use: "low" 15 or less, "mid" above 15 and below 20, "high" 20 or more (of 36). */
export function compatibilityReadingBand(totalOf36: number): "low" | "mid" | "high" {
  return totalOf36 >= 20 ? "high" : totalOf36 > 15 ? "mid" : "low";
}

const NADI_DOSHA: Readonly<Record<NadiName, "vata" | "pitta" | "kapha">> = { adi: "vata", madhya: "pitta", antya: "kapha" };
const RAJJU_PART: Readonly<Record<RajjuGroup, "feet" | "hip" | "navel" | "neck" | "head">> = {
  pada: "feet", kati: "hip", nabhi: "navel", kantha: "neck", shira: "head",
};

type KujaResult = ReturnType<typeof evaluateKuja>;

/**
 * The readings that apply to a Moon comparison (the method reads the Moons; other bodies can be passed
 * but the texts speak of the flow between the two selves). `kuja` adds the Mars reading; `roles` must
 * have been given to `evaluateKutas` for the readings that depend on who is the man and who the woman.
 */
export function getCompatibilityReadings(
  match: KutaMatch,
  {
    kuja,
    roles,
    nameVarna,
    measurements,
  }: {
    kuja?: KujaResult;
    roles?: { man: "A" | "B"; woman: "A" | "B" } | null;
    nameVarna?: NameVarnaResult | null;
    /** When given, the conclusion follows it: good when none of the five measurements is troublesome. */
    measurements?: CompatibilityMeasurements;
  } = {}
): CompatibilityReading[] {
  const out: CompatibilityReading[] = [];
  const band = compatibilityReadingBand(match.totalOf36);
  const add = (factor: CompatibilityReading["factor"], id: string) => {
    const entry = CONDITIONS[id];
    if (entry) out.push({ id, factor, title: entry.title, summary: entry.summary, text: entry.text });
  };
  const kuta = (id: string) => match.kutas.find((k) => k.id === id)!;
  const man = roles ? roles.man : null;
  const woman = roles ? roles.woman : null;

  // Vedha and Rajju first: they decide whether the relationship flows at all.
  add("vedha", match.flow.vedha ? "vedha.present" : "vedha.absent");
  const rajju = match.doshas.find((d) => d.id === "rajju")!;
  if (!rajju.present) add("rajju", "rajju.absent");
  else {
    if (rajju.group) add("rajju", `rajju.${RAJJU_PART[rajju.group]}`);
    if (match.striDirgha) add("rajju", match.flow.striDirgha === "good" ? "rajju.striDirgha.ok" : "rajju.striDirgha.notOk");
    if (match.mahendra) add("rajju", match.mahendra.present ? "rajju.mahendra.present" : "rajju.mahendra.absent");
    add("rajju", kuta("grahaMaitri").points === 5 ? "rajju.grahaMaitri.full" : "rajju.grahaMaitri.notFull");
    const tara = kuta("tara");
    if (tara.points !== null) add("rajju", tara.points === tara.max ? "rajju.tara.present" : "rajju.tara.absent");
  }

  // Stri Dirgha and a shared nakshatra.
  if (match.striDirgha && match.striDirgha.status !== "same-nakshatra") {
    add("striDirgha", match.striDirgha.status === "good" ? "striDirgha.good" : `striDirgha.poor.${band}`);
  }
  if (match.sameNakshatra) add("sameNakshatra", `sameNakshatra.${match.sameNakshatra.group}`);

  add("points", `points.${band}`);

  // The eight kutas, heaviest first.
  const nadi = kuta("nadi");
  if (nadi.points === nadi.max) add("nadi", "nadi.different");
  else add("nadi", `nadi.${NADI_DOSHA[nadi.inputs.A as NadiName]}.${band}`);

  const bhakoot = kuta("bhakoot");
  if (bhakoot.points === bhakoot.max) add("bhakoot", "bhakoot.good");
  else {
    const d = [bhakoot.inputs.AtoB as number, bhakoot.inputs.BtoA as number].sort((x, y) => x - y);
    add("bhakoot", `bhakoot.${d[0]}-${d[1]}.${band}`);
  }

  const gana = kuta("gana");
  const ganaOf = (p: "A" | "B") => gana.inputs[p] as Gana;
  if (ganaOf("A") === ganaOf("B")) add("gana", `gana.${ganaOf("A")}-${ganaOf("A")}`);
  else if (man && woman) {
    const w = ganaOf(woman);
    const m = ganaOf(man);
    const id = `gana.woman${cap(w)}-man${cap(m)}`;
    add("gana", w === "rakshasa" ? `${id}.${band}` : id);
  }

  const maitri = kuta("grahaMaitri");
  if (match.tables === "modern" && bhakoot.inputs.AtoB === 7) add("grahaMaitri", "grahaMaitri.seventh");
  else {
    const views = [maitri.inputs.AtoB, maitri.inputs.BtoA].sort().join("+");
    const id =
      maitri.inputs.A === maitri.inputs.B || views === "friend+friend" ? "friends"
      : views === "friend+neutral" ? "friendNeutral"
      : views === "neutral+neutral" ? "neutral"
      : views === "enemy+friend" ? "friendEnemy"
      : views === "enemy+neutral" ? "enemyNeutral"
      : `enemies.${band}`;
    add("grahaMaitri", `grahaMaitri.${id}`);
  }

  const yoni = kuta("yoni");
  const relation = yoni.inputs.relation as string;
  add("yoni", relation === "inimical" ? `yoni.inimical.${band}` : `yoni.${relation}`);

  const tara = kuta("tara");
  if (tara.points === tara.max) add("tara", "tara.good");
  else if (tara.points === 0) add("tara", `tara.bad.${band}`);

  const vashya = kuta("vashya");
  if (vashya.points === 2) add("vashya", "vashya.same");
  else if (vashya.points === 0) add("vashya", `vashya.none.${band}`);
  else if (man && woman && vashya.inputs.relation) {
    const rel = vashya.inputs.relation as { AtoB: string | null; BtoA: string | null };
    const womanToMan = woman === "A" ? rel.AtoB : rel.BtoA;
    const manToWoman = man === "A" ? rel.AtoB : rel.BtoA;
    if (womanToMan === "food") add("vashya", "vashya.womanFoodOfMan");
    else if (womanToMan === "vashya") add("vashya", "vashya.womanToMan");
    else if (manToWoman === "vashya") add("vashya", "vashya.manToWoman");
  }

  const varna = kuta("varna");
  if (varna.points === 1) add("varna", "varna.good");
  else if (varna.points === 0) add("varna", `varna.bad.${band}`);

  // Supplements and modifiers.
  if (match.mahendra) add("mahendra", `mahendra.${match.mahendra.present ? "present" : "absent"}.${band}`);
  const othersOkay = match.flow.intact && match.totalOf36 >= 17;
  const mv = match.upaskaras.magneticVashya;
  if (mv.womanToMan) add("magneticVashya", `magneticVashya.womanToMan.${othersOkay ? "good" : "poor"}`);
  if (mv.manToWoman) add("magneticVashya", `magneticVashya.manToWoman.${othersOkay ? "good" : "poor"}`);
  if (match.nakshatraSex) addExtra(out, "nakshatraSex", match.nakshatraSex.result);
  if (match.upaskaras.dearness) addExtra(out, "dearness", match.upaskaras.dearness.part);

  // Mars.
  let kujaOkay = true;
  if (kuja && kuja.tables === "modern") {
    if (kuja.balance !== "imbalanced") add("kuja", "kuja.balanced");
    else {
      kujaOkay = false;
      const sd = match.striDirgha?.status;
      // With Stri Dirgha 9 to 13, a man with more Kuja restores some of the masculine push.
      if (kuja.heavierRole === "man") add("kuja", sd === "reduced" ? "kuja.manMore.striDirghaReduced" : "kuja.manMore");
      else if (kuja.heavierRole === "woman") add("kuja", sd === "poor" ? "kuja.womanMore.striDirghaPoor" : "kuja.womanMore");
    }
  }

  if (nameVarna?.dosha) add("nameVarna", "nameVarna.present");

  const good = measurements ? measurements.foundation : match.flow.intact && kujaOkay && match.totalOf36 >= 20;
  add("conclusion", good ? "conclusion.good" : "conclusion.mixed");
  return out;
}

/**
 * Readings of one person's capacity for relationship (the half for their role, Mahabhagya, passion, yogas,
 * sexual nature) and of the Jataka Tattva rules: fidelity, partner, marriages and, for a feminine chart,
 * the trimsamsa character, the husband's nature by the 7th sign and navamsa lords, the husband indicators and traits.
 */
export function getCapacityReadings(capacity: RelationshipCapacity): CompatibilityReading[] {
  const out: CompatibilityReading[] = [];
  const add = (id: string) => {
    const entry = CONDITIONS[id];
    if (entry) out.push({ id, factor: "capacity", title: entry.title, summary: entry.summary, text: entry.text });
  };
  const half = capacity.half;
  if (half) {
    add(`capacity.${half.role}.parity.${half.parity}`);
    const cruel = half.keyHouses.flatMap((k) => k.cruel);
    const gentle = half.keyHouses.flatMap((k) => k.gentle);
    if (half.keyHouses.some((k) => k.painful)) add("capacity.keyHouse.painful");
    else if (cruel.length) add("capacity.keyHouse.cruel");
    else if (gentle.length) add("capacity.keyHouse.gentle");
  }
  if (capacity.mahabhagya.status) add(`capacity.mahabhagya.${capacity.mahabhagya.status}`);
  add(`capacity.passion.${capacity.passion.level}`);
  const masculineOnly = new Set(["sunIn1st", "sunIn8th"]);
  for (const y of capacity.yogas) {
    if (masculineOnly.has(y.id) && capacity.role !== "masculine") continue;
    add(`capacity.yoga.${y.id}`);
  }
  if (capacity.sexualNature.oral.length && !capacity.sexualNature.oralNullified) add("capacity.sexualNature.oral");
  if (capacity.sexualNature.urge.length) add("capacity.sexualNature.urge");
  if (capacity.sexualNature.duringPregnancy) add("capacity.sexualNature.duringPregnancy");
  // Jataka Tattva rules (they may be absent on results built before they were added).
  for (const f of capacity.fidelity ?? []) add(`capacity.fidelity.${f.id}`);
  for (const p of capacity.partner ?? []) add(`capacity.partner.${p.id}`);
  for (const m of capacity.marriages?.indicators ?? []) add(`capacity.marriages.${m.id}`);
  const w = capacity.striJataka;
  if (w) {
    if (w.trimsamsa.quality) add(`capacity.trimsamsa.${w.trimsamsa.quality}`);
    add(`capacity.husband.${w.husbandNature.bySign}`);
    if (w.husbandNature.byNavamsa !== w.husbandNature.bySign) add(`capacity.husband.${w.husbandNature.byNavamsa}`);
    for (const h of w.husband) add(`capacity.husband.${h.id}`);
    for (const t of w.traits) add(`capacity.trait.${t.id}`);
  }
  return out;
}

/**
 * Readings of a navamsa deity comparison: the Moons' path, each other body on a conflicting path
 * (most important first), opposed dominant paths, and each person's steadiness (`A` and `B`).
 */
export function getNavamsaDeityReadings(result: NavamsaDeityCompatibility): {
  couple: CompatibilityReading[];
  A: CompatibilityReading[];
  B: CompatibilityReading[];
} {
  const read = (id: string): CompatibilityReading[] => {
    const entry = CONDITIONS[id];
    return entry ? [{ id, factor: "navamsaDeity", title: entry.title, summary: entry.summary, text: entry.text }] : [];
  };
  const couple: CompatibilityReading[] = [];
  if (result.moon) couple.push(...read(`navamsaDeity.moon.${result.moon}`));
  for (const body of result.conflicts) if (body !== "moon") couple.push(...read(`navamsaDeity.conflict.${body}`));
  if (result.dominantRelation === "conflicting") couple.push(...read("navamsaDeity.dominant.conflicting"));
  const steadiness = (side: "A" | "B") => {
    const s = result.balance[side].steadiness;
    return s === "medium" ? [] : read(`navamsaDeity.steadiness.${s}`);
  };
  return { couple, A: steadiness("A"), B: steadiness("B") };
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function addExtra(out: CompatibilityReading[], factor: "nakshatraSex" | "dearness", key: NakshatraSexResult | DearnessPart) {
  const section = factor === "nakshatraSex" ? (data.nakshatraSex as Record<string, { title: CompatibilityText; text: CompatibilityText }>) : null;
  if (section) {
    const e = section[key];
    if (e) out.push({ id: `${factor}.${key}`, factor, title: { en: `Nakshatra sex: ${e.title.en}`, pt: `Sexo dos nakshatras: ${e.title.pt}` }, summary: e.text, text: e.text });
    return;
  }
  const d = (data.dearness as Record<string, { text: CompatibilityText }>)[key];
  if (d) out.push({ id: `dearness.${key}`, factor, title: DEARNESS_TITLE, summary: firstSentence(d.text), text: d.text });
}

const DEARNESS_TITLE: CompatibilityText = { en: "Dearness", pt: "Afeição" };

function firstSentence(t: CompatibilityText): CompatibilityText {
  const cut = (s: string) => s.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s;
  return { en: cut(t.en), pt: cut(t.pt) };
}

/** Keywords and reading of a yoni animal. */
export function getYoniAnimalReading(animal: YoniAnimal): { keywords: { en: string[]; pt: string[] }; text: CompatibilityText } | undefined {
  return (data.yoniAnimals as Record<string, { keywords: { en: string[]; pt: string[] }; text: CompatibilityText }>)[animal];
}

/** Nature of a gana in relationships. */
export function getGanaReading(gana: Gana): CompatibilityText | undefined {
  return (data.ganas as Record<string, { text: CompatibilityText }>)[gana]?.text;
}

/** Temperament of a nadi (vata, pitta, kapha). */
export function getNadiReading(nadi: NadiName): CompatibilityText | undefined {
  return (data.nadis as Record<string, { text: CompatibilityText }>)[NADI_DOSHA[nadi]]?.text;
}

/** What the comparison of a body shows the couple sharing (Moon, Sun, Mars, Mercury, Jupiter, Venus, Saturn, lagna). */
export function getCompatibilityBodyTheme(body: "moon" | "sun" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" | "lagna"): CompatibilityText | undefined {
  return (data.grahaThemes as Record<string, { text: CompatibilityText }>)[body]?.text;
}

/** Every condition id with a text, for listing and coverage checks. */
export const COMPATIBILITY_READING_IDS: readonly string[] = Object.freeze(Object.keys(CONDITIONS));

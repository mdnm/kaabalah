/**
 * The antar dashas of a maha, sorted the way a maha is read: the maha text's phases and the
 * drekkana place its general effects in a third of the period; each antar is weighed by its lord's
 * house from the lagna and from the maha lord, company, dignity and its own pair text; the
 * sub-periods of the transit-sign lord at the maha's start and of the maha lord's natal sign lord
 * are marked important, and so are the last ones. Pure: reads the rasi facts of a chart.
 */

import { VIMSHOTTARI_LORDS, VIMSHOTTARI_YEARS } from "./nakshatra";
import { readDashaLord, type DashaLordFacts, type DashaStartReadout, type ReadoutBody } from "./dasha-lord";
import { readBhavaLordDasha } from "./dasha-bhava-lords";
import { getMahadashaText, readDashaTexts, type DashaTextExtras, type DashaTextLord } from "./dasha-texts";
import { SIGN_LORDS } from "./relationships";

export const ANTAR_RANKING_METHOD = Object.freeze({
  factors:
    "Each antar lord is weighed on the rasi: difficult in the 6th, 8th or 12th from the lagna or from the maha lord, joined with a malefic (the Sun, Mars, Saturn, Rahu, Ketu, the waning Moon; the Sun not for Mercury unless `sunAfflictsMercury`), or debilitated; good in an angle or trine from the lagna or from the maha lord, exalted, or in its mulatrikona, own or a natural friend's sign (Rahu and Ketu take their sign lord's dignity); the 9th lord's sub-period in the 5th lord's period is good too (one recension's maha chapter, K 94). The maha lord's own sub-period is not counted from itself. `verdict` is good (good factors only), difficult (bad only), mixed (both) or medium (neither); `score` is good minus bad.",
  texts:
    "Each antar's pair text (BPHS chs. 52-60) is checked too and can override the general factors: `text` counts the favourable and unfavourable effects that hold.",
  important:
    "Important sub-periods: the lord of the sign the maha lord transits as the maha opens (`key-sub-lord`, needs the maha's start readout), the lord of the maha lord's natal sign (`natal-sign-lord`), and the antars of the last third (`last-third`), which carry the maha's ending.",
  phases:
    "Each third contains three consecutive antars by default. The midpoint option groups antars by elapsed time at their midpoints. The maha text's effects tied to the start, middle or end, and the drekkana timing of the general effects (BPHS 47.3-4), are placed in their third.",
  rank: "`rank` sorts by score, then by the pair text's favourable minus unfavourable effects, then later antars first.",
});

export type AntarFactor =
  | "dusthana-from-lagna" | "dusthana-from-maha" | "with-malefic" | "debilitated"
  | "kendra-trikona-from-lagna" | "kendra-trikona-from-maha" | "exalted" | "dignified" | "ninth-antar-in-fifth-maha";

export interface RankedAntar {
  antar: DashaTextLord;
  /** 1-based order inside the maha. */
  order: number;
  /** Start and end as fractions of the maha. */
  from: number;
  to: number;
  third: 1 | 2 | 3;
  good: AntarFactor[];
  bad: AntarFactor[];
  score: number;
  verdict: "good" | "difficult" | "mixed" | "medium";
  /** Effects of the pair text that hold. */
  text: { favorable: number; unfavorable: number; mixed: number; open: number };
  important: ("key-sub-lord" | "natal-sign-lord" | "last-third")[];
  /** The antar lord's opening transit, when given. */
  start?: { favourable: number; unfavourable: number };
  rank: number;
}

export interface AntarRanking {
  thirds: "sequence" | "midpoint";
  maha: DashaTextLord;
  /** Third of the maha holding its general effects (BPHS 47.3-4 drekkana timing). */
  generalEffectsThird: 1 | 2 | 3;
  /** Maha text effects tied to a part of the period, with whether they hold. */
  phases: { third: 1 | 2 | 3; effect: number; tone: string; holds: boolean | null }[];
  antars: RankedAntar[];
  method: typeof ANTAR_RANKING_METHOD;
}

export interface AntarRankingOptions {
  thirds?: AntarRanking["thirds"];
  extras?: DashaTextExtras;
  /** The maha lord's readout as the maha opened (gives the key sub-lord). */
  mahaStart?: DashaStartReadout;
  /** Each antar lord's readout as its antar opened. */
  antarStarts?: Partial<Record<DashaTextLord, DashaStartReadout>>;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const houseFrom = (from: number, sign: number) => mod12(sign - from) + 1;
const GOOD_HOUSES = [1, 4, 5, 7, 9, 10];
const DUSTHANAS = [6, 8, 12];
const thirdOf = (x: number): 1 | 2 | 3 => (x < 1 / 3 ? 1 : x < 2 / 3 ? 2 : 3);

function isMalefic(body: ReadoutBody, facts: DashaLordFacts, toward: ReadoutBody, extras?: DashaTextExtras): boolean {
  if (body === "sun" && toward === "mercury" && !extras?.sunAfflictsMercury) return false;
  return ["sun", "mars", "saturn", "rahu", "ketu"].includes(body) || (body === "moon" && !facts.moonWaxing);
}

/** Rank the nine antars of `maha` in a chart. */
export function rankAntardashas(facts: DashaLordFacts, maha: DashaTextLord, options: AntarRankingOptions = {}): AntarRanking {
  const lords = VIMSHOTTARI_LORDS as readonly string[];
  const start = lords.indexOf(maha);
  if (start < 0) throw new RangeError(`Unknown dasha lord: ${maha}`);
  const lagna = facts.signs.lagna;
  const mahaSign = facts.signs[maha];
  const natalSignLord = SIGN_LORDS[mahaSign];
  const thirds = options.thirds ?? "sequence";
  if (thirds !== "sequence" && thirds !== "midpoint") throw new RangeError("Invalid antar thirds");
  let cursor = 0;
  const antars: Omit<RankedAntar, "rank">[] = [];
  for (let q = 0; q < 9; q++) {
    const i = (start + q) % 9;
    const antar = lords[i] as DashaTextLord;
    const share = VIMSHOTTARI_YEARS[i] / 120;
    const from = cursor;
    const to = q === 8 ? 1 : cursor + share;
    cursor = to;
    const sign = facts.signs[antar];
    const fromLagna = houseFrom(lagna, sign);
    const fromMaha = houseFrom(mahaSign, sign);
    const good: AntarFactor[] = [];
    const bad: AntarFactor[] = [];
    if (DUSTHANAS.includes(fromLagna)) bad.push("dusthana-from-lagna");
    if (antar !== maha && DUSTHANAS.includes(fromMaha)) bad.push("dusthana-from-maha");
    const joined = (["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const).filter((b) => b !== antar && facts.signs[b] === sign);
    if (joined.some((b) => isMalefic(b, facts, antar, options.extras))) bad.push("with-malefic");
    const dignity = readBhavaLordDasha(facts, antar, options.extras).dignity;
    if (dignity === "debilitated") bad.push("debilitated");
    if (GOOD_HOUSES.includes(fromLagna)) good.push("kendra-trikona-from-lagna");
    if (antar !== maha && GOOD_HOUSES.includes(fromMaha)) good.push("kendra-trikona-from-maha");
    if (dignity === "exalted") good.push("exalted");
    if (["mulatrikona", "own", "friend", "great-friend"].includes(dignity)) good.push("dignified");
    // The 9th lord's sub-period in the 5th lord's period (one recension's maha chapter, K 94): very good.
    const rules = (g: string, h: number) => SIGN_LORDS[(lagna + h - 1) % 12] === g;
    if (antar !== maha && rules(maha, 5) && rules(antar, 9)) good.push("ninth-antar-in-fifth-maha");
    const pair = readDashaTexts(facts, maha, antar, options.extras).antar!;
    const text = { favorable: 0, unfavorable: 0, mixed: 0, open: 0 };
    for (const e of pair.effects) {
      if (e.holds === null) text.open++;
      else if (e.holds) text[e.tone]++;
    }
    const third = thirdOf(thirds === "sequence" ? q / 9 : (from + to) / 2);
    const important: RankedAntar["important"] = [];
    if (options.mahaStart && options.mahaStart.keySubLord === antar) important.push("key-sub-lord");
    if (natalSignLord === antar) important.push("natal-sign-lord");
    if (third === 3) important.push("last-third");
    const s = options.antarStarts?.[antar];
    antars.push({
      antar,
      order: q + 1,
      from,
      to,
      third,
      good,
      bad,
      score: good.length - bad.length,
      verdict: good.length && bad.length ? "mixed" : good.length ? "good" : bad.length ? "difficult" : "medium",
      text,
      important,
      ...(s ? { start: { favourable: s.favourable.length, unfavourable: s.unfavourable.length } } : {}),
    });
  }
  const sorted = [...antars].sort(
    (a, b) => b.score - a.score || b.text.favorable - b.text.unfavorable - (a.text.favorable - a.text.unfavorable) || b.order - a.order
  );
  const ranked = antars.map((a) => ({ ...a, rank: sorted.indexOf(a) + 1 }));

  const mahaReading = readDashaTexts(facts, maha, undefined, options.extras).maha;
  const PART: Record<string, 1 | 2 | 3> = { start: 1, middle: 2, end: 3 };
  const phases = getMahadashaText(maha)
    .effects.map((e, effect) => ({ e, effect }))
    .filter(({ e }) => e.timing !== undefined && PART[e.timing] !== undefined)
    .map(({ e, effect }) => ({ third: PART[e.timing!], effect, tone: e.tone, holds: mahaReading.effects[effect].holds }));
  const timing = readDashaLord(facts, maha).effectsTiming;
  return {
    maha,
    thirds,
    generalEffectsThird: timing === "beginning" ? 1 : timing === "middle" ? 2 : 3,
    phases,
    antars: ranked,
    method: ANTAR_RANKING_METHOD,
  };
}

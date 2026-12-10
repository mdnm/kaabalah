import { cliText, currentCliLanguage } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { isJsonMode } from "../runtime/args";
import { enumValue, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import {
  DASHA_TEXT_METHOD,
  getAntardashaText,
  getMahadashaText,
  getYoginiProfile,
  type DashaText,
} from "../../astrology/jyotish/dasha-texts";
import { BHAVA_LORD_DASHA_METHOD, getBhavaLordText, listBhavaLordRules } from "../../astrology/jyotish/dasha-bhava-lords";
import { DEEPER_DASHA_TEXT_METHOD, getDeeperDashaText } from "../../astrology/jyotish/dasha-deeper-texts";
import { numberOption } from "../runtime/options";

const LORDS = ["sun", "moon", "mars", "rahu", "jupiter", "saturn", "mercury", "ketu", "venus"] as const;
const YOGINIS = ["mangala", "pingala", "dhanya", "bhramari", "bhadrika", "ulka", "siddha", "sankata"] as const;

/** Chart-free lookup of the maha, maha/antar and yogini texts. */
export function cmdAstrologyDashaTexts(flags: Flags, payload: InputPayload): void {
  const maha = enumValue(stringOption(flags, payload, "maha", "maha")?.toLowerCase(), LORDS, "maha", flags);
  const antar = enumValue(stringOption(flags, payload, "antar", "antar")?.toLowerCase(), LORDS, "antar", flags);
  const yogini = enumValue(stringOption(flags, payload, "yogini", "yogini")?.toLowerCase(), YOGINIS, "yogini", flags);
  const level = enumValue(stringOption(flags, payload, "level", "level")?.toLowerCase(), ["pratyantar", "sookshma", "prana"] as const, "level", flags);
  const upper = enumValue(stringOption(flags, payload, "upper", "upper")?.toLowerCase(), LORDS, "upper", flags);
  const lower = enumValue(stringOption(flags, payload, "lower", "lower")?.toLowerCase(), LORDS, "lower", flags);
  const bhavaRaw = numberOption(flags, payload, "bhava", "bhava");
  const bhava = enumValue(bhavaRaw === undefined ? undefined : String(bhavaRaw), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const, "bhava", flags);

  if (!maha && !yogini && !level && !bhava) {
    exitWithError("MISSING_ARGUMENT", cliText("Give --maha (with or without --antar), --yogini, --level with --upper and --lower, or --bhava."), flags);
  }
  if (level && (!upper || !lower)) {
    exitWithError("MISSING_ARGUMENT", cliText("--level needs --upper and --lower."), flags);
  }
  if (antar && !maha) {
    exitWithError("MISSING_ARGUMENT", cliText("--antar needs --maha."), flags);
  }

  const result = {
    ...(maha ? { maha: getMahadashaText(maha) } : {}),
    ...(maha && antar ? { antar: getAntardashaText(maha, antar) } : {}),
    ...(yogini ? { yogini: getYoginiProfile(yogini) } : {}),
    ...(level && upper && lower ? { deeper: getDeeperDashaText(level, upper, lower), deeperMethod: DEEPER_DASHA_TEXT_METHOD } : {}),
    ...(bhava ? { bhavaLord: { house: Number(bhava), ...getBhavaLordText(Number(bhava)) }, bhavaLordRules: listBhavaLordRules(), bhavaLordMethod: BHAVA_LORD_DASHA_METHOD } : {}),
    method: DASHA_TEXT_METHOD,
  };

  if (isJsonMode(flags)) {
    outputJson(result, flags);
    return;
  }

  const pt = currentCliLanguage()?.startsWith("pt");
  const say = (t: { en: string; pt: string }) => (pt ? t.pt : t.en);
  const printText = (title: string, text: DashaText) => {
    console.log(`\n${title} (BPHS ${text.chapter}.${text.verses})\n`);
    console.log(`  ${say(text.summary)}\n`);
    for (const e of text.effects) {
      console.log(cliText("  [{0}, v. {1}] {2}", [cliValue(e.tone), e.verses, say(e.text)]));
    }
    for (const r of text.remedies) {
      console.log(cliText("  remedy (v. {0}): {1}", [r.verses, say(r.text)]));
      if (r.translationNote) console.log(cliText("    translation: {0}", [say(r.translationNote)]));
    }
  };
  if (result.maha) printText(cliText("{0} maha dasha", [cliValue(result.maha.lord)]), result.maha);
  if (result.antar) {
    printText(cliText("{0} sub-period of the {1} period", [cliValue(result.antar.antar), cliValue(result.antar.maha)]), result.antar);
    if (result.antar.note) console.log(cliText("\n  Note: {0}", [say(result.antar.note.text)]));
  }
  if (result.yogini) {
    const y = result.yogini;
    console.log(cliText("\n{0} ({1}): {2}; planet {3}, {4} years", [y.iast, cliValue(y.yogini), say(y.meaning), cliValue(y.planet), y.years]));
    printText(cliText("{0} maha dasha", [cliValue(y.planet)]), y.dasha);
  }
  if (result.deeper) {
    const d = result.deeper;
    console.log(cliText("\n{0} {1} inside {2} (BPHS {3}.{4})\n", [cliValue(d.level), cliValue(d.lower), cliValue(d.upper), d.chapter, d.verse]));
    for (const e of d.effects) {
      const when = e.when.map((g) => g.map((c) => cliValue(c.id)).join(" + ")).join(" / ");
      console.log(cliText("  [{0}] {1}", [cliValue(e.tone), say(e.text)]) + (when ? ` (${when})` : ""));
    }
  }
  if (result.bhavaLord) {
    const b = result.bhavaLord;
    console.log(cliText("\nDasha of the lord of the {0} (BPHS 48.{1})\n", [b.house, b.verses]));
    console.log(cliText("  [{0}] {1}", [cliValue(b.tone), say(b.text)]));
    if (b.variant) console.log(`  ${say(b.variant)}`);
    if (b.note) console.log(`  ${say(b.note)}`);
  }
  console.log();
}

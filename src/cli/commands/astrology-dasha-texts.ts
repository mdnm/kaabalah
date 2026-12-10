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

const LORDS = ["sun", "moon", "mars", "rahu", "jupiter", "saturn", "mercury", "ketu", "venus"] as const;
const YOGINIS = ["mangala", "pingala", "dhanya", "bhramari", "bhadrika", "ulka", "siddha", "sankata"] as const;

/** Chart-free lookup of the maha, maha/antar and yogini texts. */
export function cmdAstrologyDashaTexts(flags: Flags, payload: InputPayload): void {
  const maha = enumValue(stringOption(flags, payload, "maha", "maha")?.toLowerCase(), LORDS, "maha", flags);
  const antar = enumValue(stringOption(flags, payload, "antar", "antar")?.toLowerCase(), LORDS, "antar", flags);
  const yogini = enumValue(stringOption(flags, payload, "yogini", "yogini")?.toLowerCase(), YOGINIS, "yogini", flags);

  if (!maha && !yogini) {
    exitWithError("MISSING_ARGUMENT", cliText("Give --maha (with or without --antar) or --yogini."), flags);
  }
  if (antar && !maha) {
    exitWithError("MISSING_ARGUMENT", cliText("--antar needs --maha."), flags);
  }

  const result = {
    ...(maha ? { maha: getMahadashaText(maha) } : {}),
    ...(maha && antar ? { antar: getAntardashaText(maha, antar) } : {}),
    ...(yogini ? { yogini: getYoginiProfile(yogini) } : {}),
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
  console.log();
}

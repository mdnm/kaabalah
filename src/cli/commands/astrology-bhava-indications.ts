import { cliText, currentCliLanguage } from "../runtime/language";
import { isJsonMode } from "../runtime/args";
import { enumValue, numberOption, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { BHAVA_INDICATIONS_METHOD, BHAVA_MATTERS, getBhavaIndications, getBhavaPsychology, getBhavasForMatter, listBhavaIndications } from "../../astrology/jyotish/bhava-indications";

const BHAVAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;

/** Chart-free lookup of what the bhavas stand for. */
export function cmdAstrologyBhavaIndications(flags: Flags, payload: InputPayload): void {
  const bhavaRaw = numberOption(flags, payload, "bhava", "bhava");
  const bhava = enumValue(bhavaRaw === undefined ? undefined : String(bhavaRaw), BHAVAS, "bhava", flags);
  const matter = enumValue(stringOption(flags, payload, "matter", "matter"), BHAVA_MATTERS, "matter", flags);
  const language = currentCliLanguage();
  const roles = matter ? getBhavasForMatter(matter, language) : undefined;
  const bhavas = bhava
    ? [getBhavaIndications(Number(bhava), language)]
    : roles
      ? roles.map((r) => getBhavaIndications(r.bhava, language))
      : listBhavaIndications(language);

  if (isJsonMode(flags)) {
    outputJson({ ...(matter ? { matter, roles } : {}), bhavas: bhavas.map((b) => ({ ...b, psychology: getBhavaPsychology(b.bhava, language) })), method: BHAVA_INDICATIONS_METHOD }, flags);
    return;
  }
  for (const r of roles ?? []) console.log(`  ${r.bhava}: ${r.role}`);
  for (const b of bhavas) {
    console.log(`\n${b.bhava}. ${b.title} (${b.verse})\n`);
    console.log(`  ${getBhavaPsychology(b.bhava, language).text}\n`);
    for (const i of b.indications) {
      const counted = i.derivation ? cliText(" [{0} from {1}]", [i.derivation.count, i.derivation.from]) : "";
      console.log(`  ${i.text}${counted}${i.source === "added" ? cliText(" (added)") : ""}`);
    }
  }
  console.log();
}

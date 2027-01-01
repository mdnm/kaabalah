import { cliText, currentCliLanguage } from "../runtime/language";
import { isJsonMode } from "../runtime/args";
import { enumValue, numberOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { VARGA_DIVISIONS } from "../runtime/astro-names";
import { RASI_DASHA_SUBJECTS_METHOD, getRasiDashaSubject, getRasiDashasForVarga, listRasiDashaSubjects } from "../../astrology/jyotish/rasi-dasha-subjects";

/** Chart-free lookup of the rasi dasha to read for an area of life. */
export function cmdAstrologyRasiDashaSubjects(flags: Flags, payload: InputPayload): void {
  const text = (name: string) => { const n = numberOption(flags, payload, name, name); return n === undefined ? undefined : String(n); };
  const bhava = enumValue(text("bhava"), ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const, "bhava", flags);
  const division = enumValue(text("division"), VARGA_DIVISIONS.map(String), "division", flags);
  const language = currentCliLanguage();
  const dashas = (bhava ? [getRasiDashaSubject(Number(bhava), language)] : listRasiDashaSubjects(language)).filter(
    (d) => !division || getRasiDashasForVarga(Number(division)).some((x) => x.id === d.id)
  );
  if (isJsonMode(flags)) {
    outputJson({ dashas, method: RASI_DASHA_SUBJECTS_METHOD }, flags);
    return;
  }
  for (const d of dashas) {
    const vargas = [...d.vargas, ...d.secondaryVargas].map((v) => `D${v}`).join(", ") || cliText("all alike");
    console.log(cliText("\n{0}. {1}: {2}", [d.bhava, d.name, d.subject]));
    console.log(cliText("   vargas: {0}; karakas: {1}", [vargas, d.karakas.join(", ")]));
  }
  console.log();
}

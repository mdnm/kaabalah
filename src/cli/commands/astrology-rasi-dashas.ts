import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { exitWithError } from "../runtime/errors";
import { civilToUtcDate, enumList, enumValue, listOption, numberOption, payloadValue, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import { parseCivilDateInput } from "../runtime/validation";
import type { Flags, InputPayload } from "../runtime/types";
import { RASI_DASHA_IDS, getRasiDashaSubject, type RasiDashaId } from "../../astrology/jyotish/rasi-dasha-subjects";
import { parseSingleChartRequest, withSwissEph } from "./astrology";
import { parseDivisions } from "./astrology-extra";

/** The twelve rasi dashas of a birth chart, and the periods running on given dates. */
export async function cmdAstrologyRasiDashas(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  if (!(payload?.time ?? args[1])) exitWithError("MISSING_ARGUMENT", cliText("Jaimini calculations require an explicit birth time."), flags);
  const option = <T extends string>(name: string, values: readonly T[], key = name) => enumValue(stringOption(flags, payload, name, key), values, name, flags);
  const requested = listOption(flags, payload, "dasha", "dasha");
  const dashas = requested === undefined || requested.includes("all") ? [...RASI_DASHA_IDS] : (enumList(requested, RASI_DASHA_IDS, "dasha", flags) as RasiDashaId[]);
  const depthRaw = numberOption(flags, payload, "depth", "depth");
  const depth = Number(enumValue(depthRaw === undefined ? undefined : String(depthRaw), ["1", "2", "3"] as const, "depth", flags) ?? "1") as 1 | 2 | 3;
  const yearDays = numberOption(flags, payload, "year-length-days", "yearLengthDays");
  if (yearDays !== undefined && yearDays <= 0) exitWithError("INVALID_ARGUMENT", cliText("--year-length-days must be a positive number, got \"{0}\".", [yearDays]), flags);
  const frame = option("sign-frame", ["tropical", "lahiri"] as const, "signFrame") ?? "tropical";
  const nakshatraFrame = option("nakshatra-frame", ["dhruva", "lahiri"] as const, "nakshatraFrame") ?? "dhruva";
  const node = option("node", NODE_CONVENTION_NAMES) ?? "true";
  const rule = option("rule", ["jaimini", "bphs"] as const) ?? "jaimini";
  const balance = option("balance", ["longitude", "time"] as const) ?? "longitude";
  const continuation = option("continuation", ["next-pada", "same-pada", "none"] as const) ?? "next-pada";
  const division = payloadValue(payload, "division");
  const divisions = parseDivisions(typeof division === "number" ? String(division) : stringOption(flags, payload, "division", "division") ?? "1", flags);
  const on = (listOption(flags, payload, "on", "on") ?? []).map((d) => civilToUtcDate(parseCivilDateInput(d, flags), 12));
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);

  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { getRasiDashaChart } = await import("../../astrology/jyotish");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const r = getRasiDashaChart({
      date: birth, latitude: natal.latitude, longitude: natal.longitude, dashas, frame, nakshatraFrame, node, depth, yearDays, rule,
      kalachakra: { balance, continuation }, divisions, on, strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...r,
          input: {
            natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude },
            birthUtc: birth.toISOString(), timeNotice: natal.timeNotice, dashas, depth, signFrame: frame, nakshatraFrame, node, rule, balance, continuation, divisions,
          },
        },
        flags
      );
      return;
    }
    const day = (jd: number) => new Date((jd - 2440587.5) * 86_400_000).toISOString().slice(0, 10);
    for (const id of dashas) {
      const dasha = r.dashas[id]!;
      const { periods } = dasha;
      const reason = "unresolved" in dasha && dasha.unresolved === "even-start" ? cliText("unresolved: no source gives the order from an even sign") : cliText("unresolved: the signs compared tie");
      const text = periods.map((p) => `${cliValue(p.sign)} ${day(p.startJd!)}`).join(", ");
      console.log(`\n${getRasiDashaSubject(id).name}: ${text || reason}`);
    }
    const outside = (read?: { periods: { bahya: { sign: string; startJd: number } }[] }[]) => {
      const bahya = read?.[0].periods[0]?.bahya;
      return bahya ? cliText(" (outside {0}, from {1})", [cliValue(bahya.sign), day(bahya.startJd)]) : "";
    };
    for (const a of r.active ?? []) {
      console.log(cliText("\nRunning on {0}\n", [a.date.toISOString().slice(0, 10)]));
      for (const id of dashas) console.log(`  ${getRasiDashaSubject(id).name}: ${a.dashas[id]!.map((p) => cliValue(p.sign)).join(" / ") || "-"}${outside(a.transitions[id])}`);
    }
    console.log();
  });
}

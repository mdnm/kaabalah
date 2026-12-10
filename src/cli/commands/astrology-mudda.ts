import { cliText, currentCliLanguage } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { enumValue, numberOption, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

const FIRST_PERIODS = ["balance", "full"] as const;
const NAKSHATRA_FRAMES = ["dhruva", "lahiri"] as const;
const SIGN_FRAMES = ["tropical", "lahiri"] as const;
const DEPTHS = ["1", "2", "3"] as const;

export async function cmdAstrologyMudda(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const firstPeriod = enumValue(stringOption(flags, payload, "first-period", "firstPeriod"), FIRST_PERIODS, "first-period", flags) ?? "balance";
  const nakshatraFrame = enumValue(stringOption(flags, payload, "frame", "frame"), NAKSHATRA_FRAMES, "frame", flags) ?? "dhruva";
  const signFrame = enumValue(stringOption(flags, payload, "sign-frame", "signFrame"), SIGN_FRAMES, "sign-frame", flags) ?? "tropical";
  const returnTarget = enumValue(stringOption(flags, payload, "return-target", "returnTarget"), ["exact", "arcsecond"] as const, "return-target", flags) ?? "exact";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "mean";
  const depthRaw = numberOption(flags, payload, "depth", "depth");
  const depth = Number(enumValue(depthRaw === undefined ? undefined : String(depthRaw), DEPTHS, "depth", flags) ?? "2") as 1 | 2 | 3;
  const srLat = numberOption(flags, payload, "sr-lat", "srLat");
  const srLon = numberOption(flags, payload, "sr-lon", "srLon");
  if ((srLat === undefined) !== (srLon === undefined)) {
    exitWithError("MISSING_ARGUMENT", cliText("Provide both --sr-lat and --sr-lon."), flags);
  }
  if ((srLat !== undefined && Math.abs(srLat) > 90) || (srLon !== undefined && Math.abs(srLon) > 180)) {
    exitWithError("INVALID_ARGUMENT", cliText("Latitude must be within ±90 and longitude within ±180."), flags);
  }
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);
  const birthYear = Number(natal.dateStr.slice(0, 4));
  const year = numberOption(flags, payload, "year", "year") ?? new Date().getFullYear();
  if (!Number.isInteger(year) || year < birthYear || year > 9998) {
    exitWithError("INVALID_DATE", cliText("--year must be an integer from the birth year to 9998, got \"{0}\".", [year]), flags);
  }
  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { getMuddaDasha } = await import("../../astrology/jyotish/mudda-chart");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const result = getMuddaDasha({
      birth,
      latitude: natal.latitude,
      longitude: natal.longitude,
      completedYears: year - birthYear,
      returnLatitude: srLat,
      returnLongitude: srLon,
      nakshatraFrame,
      signFrame,
      returnTarget,
      firstPeriod,
      depth,
      node,
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...result,
          input: {
            natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude },
            birthUtc: birth.toISOString(),
            timeNotice: natal.timeNotice,
            year,
            srLat: srLat ?? natal.latitude,
            srLon: srLon ?? natal.longitude,
            firstPeriod,
            frame: nakshatraFrame,
            signFrame,
            returnTarget,
            depth,
            node,
          },
        },
        flags
      );
      return;
    }
    const iso = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ");
    console.log(cliText("\nMudda dasa {0} ({1} completed years, {2} first period)\n", [year, result.completedYears, firstPeriod]));
    console.log(cliText("  Solar return {0} UTC -> {1} UTC ({2} days)", [iso(result.returnUtc), iso(result.nextReturnUtc), result.yearLengthDays.toFixed(3)]));
    console.log(
      cliText("  Birth nakshatra {0} ({1}), {2} remaining; first lord {3}\n", [
        result.birthNakshatra.id.replace(/_/g, " "),
        nakshatraFrame,
        result.birthNakshatra.remainingFraction.toFixed(3),
        cliValue(result.firstLord),
      ])
    );
    const cell = (lord: keyof typeof result.lords, division: 1 | 60 | 45 | 40) => {
      const v = result.lords[lord].vargas[division];
      const dignity = v.dignity ?? (v.actsFor ?? []).map((a) => `${cliValue(a.planet)} ${cliValue(a.dignity)}`).join(", ");
      return `${cliValue(v.sign)} ${dignity}${v.dead ? cliText(" (dead)") : ""}`;
    };
    for (const maha of result.periods) {
      const d1 = result.lords[maha.lord].vargas[1];
      const fragment = maha.fragment ? ` [${cliValue(maha.fragment)}]` : "";
      console.log(
        cliText("  {0} {1} -> {2}{3}  D1 {4} house {5} | D60 {6}", [
          String(cliValue(maha.lord)).padEnd(8),
          iso(maha.start),
          iso(maha.end),
          fragment,
          cell(maha.lord, 1),
          d1.house,
          cell(maha.lord, 60),
        ])
      );
      for (const antar of maha.periods ?? []) {
        const rel = antar.fromMaha!;
        console.log(
          cliText("      {0} {1}  {2} from {3} in D60 ({4}){5} | D45 {6} | D40 {7}", [
            String(cliValue(antar.lord)).padEnd(8),
            iso(antar.start),
            rel.d60HouseFromMaha,
            cliValue(maha.lord),
            cliValue(rel.comfort),
            rel.disposesMaha ? cliText(", disposits it") : "",
            cell(antar.lord, 45),
            cell(antar.lord, 40),
          ])
        );
        if (antar.note) console.log(`        ${currentCliLanguage()?.startsWith("pt") ? antar.note.text.pt : antar.note.text.en}`);
      }
    }
    console.log();
  });
}

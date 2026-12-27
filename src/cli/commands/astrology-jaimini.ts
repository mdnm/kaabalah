import { getFlagBool, isJsonMode } from "../runtime/args";
import { NODE_CONVENTION_NAMES, ZODIAC_SIGN_NAMES } from "../runtime/astro-names";
import { exitWithError } from "../runtime/errors";
import type { ExecutionContext } from "../runtime/execution";
import { cliText } from "../runtime/language";
import { enumValue, numberOption, payloadValue, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { parseSingleChartRequest, withSwissEph } from "./astrology";
import { parseDivisions } from "./astrology-extra";
import type { HouseSystem } from "../../astrology/swisseph";

export async function cmdAstrologyJaimini(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext) {
  if (!(payload?.time ?? args[1])) exitWithError("MISSING_ARGUMENT", cliText("Jaimini calculations require an explicit birth time."), flags);
  const option = <T extends string>(name: string, values: readonly T[], key = name) =>
    enumValue(stringOption(flags, payload, name, key), values, name, flags);
  const sunOrigin = option("sun-origin", ["birth", "sunrise"] as const, "sunOrigin");
  if (!sunOrigin) exitWithError("MISSING_ARGUMENT", cliText("Choose --sun-origin=birth or --sun-origin=sunrise."), flags);
  const division = payloadValue(payload, "division");
  const divisions = parseDivisions(typeof division === "number" ? String(division) : stringOption(flags, payload, "division", "division") ?? "1", flags);
  const signNames = ZODIAC_SIGN_NAMES.map(s => s.toLowerCase());
  const sign = (raw: string, name: string) => signNames.indexOf(enumValue(raw.trim().toLowerCase(), signNames, name, flags)!);
  const pair = stringOption(flags, payload, "compare", "compare")?.split(",");
  if (pair && pair.length !== 2) exitWithError("INVALID_ARGUMENT", cliText("--compare needs two sign names."), flags);
  const dasha = stringOption(flags, payload, "dasha-sign", "dashaSign");
  const depth = numberOption(flags, payload, "depth", "depth") ?? 1;
  if (depth !== 1 && depth !== 2 && depth !== 3) exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [depth, "depth", "1, 2, 3"]), flags);
  const yearDays = numberOption(flags, payload, "year-length-days", "yearLengthDays");
  if (yearDays !== undefined && yearDays <= 0) exitWithError("INVALID_ARGUMENT", cliText("--year-length-days must be a positive number, got \"{0}\".", [yearDays]), flags);
  const natal = await parseSingleChartRequest(args, flags, payload, ctx, "campanus");
  await withSwissEph(flags, ctx, async (astro) => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const date = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const peaks = option("drig-peaks", astro.DRIG_PEAKS, "drigPeaks");
    const start = option("drig-start", astro.DRIG_STARTS, "drigStart");
    const listing = option("drig-listing", astro.DRIG_LISTINGS, "drigListing");
    const years = option("drig-years", astro.DRIG_YEAR_RULES, "drigYears");
    const lordDegrees = option("lord-degrees", ["on", "off"] as const, "lordDegrees");
    const result = astro.getJaiminiChart({
      date, latitude: natal.latitude, longitude: natal.longitude, houseSystem: natal.houseSystemCode as HouseSystem,
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
      timeBasis: option("time-basis", astro.TIME_LAGNA_BASES, "timeBasis"),
      sunOrigin, sunrise: option("sunrise", ["center-refracted", "hindu", "apparent"] as const),
      mercury: option("mercury", ["majority", "bphs"] as const),
      frame: option("frame", ["tropical", "lahiri"] as const),
      node: option("node", NODE_CONVENTION_NAMES),
      counting: option("counting", astro.JAIMINI_COUNTING),
      trine: option("trine", ["ninth", "bphs"] as const),
      tenthSource: option("tenth-source", ["cusp", "mc"] as const, "tenthSource"),
      upapadaBase: option("upapada-base", astro.UPAPADA_BASES, "upapadaBase"),
      divisions, d2: option("d2", astro.D2_VARIANTS), d10: option("d10", astro.D10_VARIANTS),
      d24: option("d24", astro.D24_VARIANTS), d30: option("d30", astro.D30_VARIANTS),
      depth, yearDays,
      strengthTie: option("strength-tie", ["obstruct", "survive"] as const, "strengthTie"),
      strength: {
        dignityCompare: option("dignity-compare", ["sorted", "highest"] as const, "dignityCompare"),
        lordReading: option("lord-reading", ["lord", "sign"] as const, "lordReading"),
        lordDegrees: lordDegrees === undefined ? undefined : lordDegrees === "on",
      },
      antarOrder: option("antar-order", astro.RASI_ANTAR_ORDERS, "antarOrder"),
      chara: {
        direction: option("chara-direction", astro.CHARA_DIRECTIONS, "charaDirection"),
        years: option("chara-years", astro.CHARA_YEAR_RULES, "charaYears"),
      },
      drig: { peaks, start, listing, years },
      compare: pair ? [sign(pair[0], "compare"), sign(pair[1], "compare")] : undefined,
      dashaSignIndex: dasha === undefined ? undefined : sign(dasha, "dasha-sign"),
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: { birthUtc: date.toISOString(), houseSystem: natal.houseSystem, timeNotice: natal.timeNotice } }, flags);
      return;
    }
    for (const { division, padas } of result.vargas) {
      console.log(cliText("D{0} Upapada {1}", [division, ZODIAC_SIGN_NAMES[padas.upapada.signIndex]]));
    }
    console.log(cliText("First Strength winner {0}", [ZODIAC_SIGN_NAMES[result.firstStrength.winner ?? -1] ?? "-"]));
    const caranavamsa = result.caranavamsa;
    console.log(cliText("Caranavamsa from {0} (navamsa lagna {1}): {2}", [
      ZODIAC_SIGN_NAMES[caranavamsa.start.signIndex],
      ZODIAC_SIGN_NAMES[caranavamsa.navamsaLagnaSignIndex],
      caranavamsa.years.map(y => `${ZODIAC_SIGN_NAMES[y.signIndex]} ${y.years}`).join(", "),
    ]));
  });
}

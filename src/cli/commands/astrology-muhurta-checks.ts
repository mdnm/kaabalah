import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES, PANCHANGA_FRAME_NAMES, DEFAULT_PANCHANGA_FRAME } from "../runtime/astro-names";
import { enumValue, numberOption, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import { exitWithError } from "../runtime/errors";
import type { Flags, InputPayload } from "../runtime/types";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

const CHECK_FRAMES = ["tropical", "lahiri"] as const;
const VARA_BASES = ["local", "yamakoti"] as const;
const MOON_TABLES = ["phaladeepika-13.10", "phaladeepika-13.11"] as const;
const MRITYU_REFERENCES = ["point", "ordinal"] as const;
const BANDHANA_BODIES = ["nine", "seven"] as const;
const BANDHANA_PAIRS = ["jataka-tattva", "with-6-8"] as const;

/**
 * `kaabalah astrology:muhurta-checks <YYYY-MM-DD> [HH:MM] --lat=<N> --lon=<N>`: fatal degrees,
 * bandhana yoga, blemish removers and the panchanga lords' dignity at a moment.
 */
export async function cmdAstrologyMuhurtaChecks(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  if (args[0] === undefined && payload?.date === undefined) {
    exitWithError("MISSING_ARGUMENT", cliText("Usage: kaabalah astrology:muhurta-checks <YYYY-MM-DD> [HH:MM] --lat=<N> --lon=<N>"), flags);
  }
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), CHECK_FRAMES, "frame", flags) ?? "tropical";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags);
  const varaBasis = enumValue(stringOption(flags, payload, "vara-basis", "varaBasis"), VARA_BASES, "vara-basis", flags) ?? "local";
  const yogaFrame = enumValue(stringOption(flags, payload, "yoga-frame", "yogaFrame"), PANCHANGA_FRAME_NAMES, "yoga-frame", flags) ?? DEFAULT_PANCHANGA_FRAME;
  const moonTable = enumValue(stringOption(flags, payload, "moon-table", "moonTable"), MOON_TABLES, "moon-table", flags) ?? "phaladeepika-13.10";
  const reference = enumValue(stringOption(flags, payload, "mrityu-reference", "mrityuReference"), MRITYU_REFERENCES, "mrityu-reference", flags) ?? "point";
  const bodies = enumValue(stringOption(flags, payload, "bandhana-bodies", "bandhanaBodies"), BANDHANA_BODIES, "bandhana-bodies", flags) ?? "nine";
  const pairs = enumValue(stringOption(flags, payload, "bandhana-pairs", "bandhanaPairs"), BANDHANA_PAIRS, "bandhana-pairs", flags) ?? "jataka-tattva";
  const orb = numberOption(flags, payload, "orb", "orb") ?? 1;
  if (!Number.isFinite(orb) || orb < 0 || orb > 15) {
    exitWithError("INVALID_ARGUMENT", cliText("--orb must be a number from 0 to 15."), flags);
  }
  const place = await parseSingleChartRequest(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { getMuhurtaChecks } = await import("../../astrology/jyotish/muhurta-checks");
    let timeZone = (place.timeZoneSettings as { timeZone?: string }).timeZone;
    if (!timeZone) {
      const mod = await import("tz-lookup");
      const lookup = (mod.default ?? mod) as (lat: number, lon: number) => string;
      timeZone = lookup(place.latitude, place.longitude);
    }
    const date = await toUtcDate(place.birthDate, place.latitude, place.longitude, { timeZone });
    const result = getMuhurtaChecks({
      date,
      latitude: place.latitude,
      longitude: place.longitude,
      timeZoneSettings: { timeZone },
      frame,
      node,
      varaBasis,
      yogaFrame,
      mrityuBhaga: { orb, moonTable, reference },
      bandhana: { bodies, pairs },
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    ctx.throwIfInterrupted();
    const input = {
      date: place.dateStr,
      time: place.timeStr,
      lat: place.latitude,
      lon: place.longitude,
      timeZone,
      instantUtc: date.toISOString(),
      frame,
      varaBasis,
      yogaFrame,
      orb,
      moonTable,
      mrityuReference: reference,
      bandhanaBodies: bodies,
      bandhanaPairs: pairs,
      ...(place.resolvedLocation ? { resolvedLocation: place.resolvedLocation } : {}),
    };
    if (isJsonMode(flags)) {
      outputJson({ ...result, input }, flags);
      return;
    }
    console.log(cliText("\nMuhurta checks {0} {1} ({2} signs)\n", [place.dateStr, place.timeStr, frame]));
    const fatal = result.mrityuBhaga.points.filter((p) => p.within);
    console.log(
      cliText("  Fatal degrees: {0}", [
        fatal.length === 0
          ? cliText("none")
          : fatal.map((p) => `${cliValue(p.point)} ${p.degree.toFixed(2)} ${cliValue(p.sign)} (${p.fatalDegree})`).join(", "),
      ])
    );
    const bandhana = result.bandhana.pairs.filter((p) => p.present).map((p) => `${p.houses[0]}/${p.houses[1]}`);
    console.log(cliText("  Bandhana yoga: {0}", [bandhana.length === 0 ? cliText("none") : bandhana.join(", ")]));
    console.log(cliText("  Blemish removers: {0}", [result.blemishRemovers.present.length === 0 ? cliText("none") : result.blemishRemovers.present.join(", ")]));
    if (result.panchangaLords) {
      console.log(cliText("\n  Panchanga lords ({0} vara)", [varaBasis]));
      for (const l of result.panchangaLords.lords) {
        if (!l.lord || !l.rasi || !l.navamsa) {
          console.log(cliText("    {0} no planetary lord", [l.limb.padEnd(10)]));
          continue;
        }
        console.log(
          cliText("    {0} {1} rasi {2} {3}, navamsa {4} {5}", [
            l.limb.padEnd(10),
            cliValue(l.lord.padEnd(8)),
            cliValue(l.rasi.sign),
            l.rasi.dignity ?? "-",
            cliValue(l.navamsa.sign),
            l.navamsa.dignity ?? "-",
          ])
        );
      }
    } else {
      console.log(cliText("\n  No panchanga lords: the Sun does not rise or set here on this date."));
    }
    console.log();
  });
}

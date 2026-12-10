import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { booleanOption, civilOption, civilToUtcDate, enumValue, numberOption, payloadValue, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import { parseCivilDateInput } from "../runtime/validation";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

const MAX_DATES = 200;
const DEPTHS = ["1", "2", "3", "4", "5"] as const;
const LIFE_YEARS = 120;

/** "YYYY-MM-DD[THH:MM],..." (UTC; a bare date is 12:00 UTC) or an array of such strings in --input-json. */
export function parseDates(raw: unknown, name: string, flags: Flags): Date[] | undefined {
  if (raw === undefined) return undefined;
  const items = Array.isArray(raw) ? raw.map((v) => String(v)) : String(raw).split(",");
  const parts = items.map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) exitWithError("MISSING_ARGUMENT", cliText("--{0} needs at least one date (YYYY-MM-DD).", [name]), flags);
  if (parts.length > MAX_DATES) exitWithError("INVALID_ARGUMENT", cliText("--{0} takes at most {1} dates, got {2}.", [name, MAX_DATES, parts.length]), flags);
  return parts.map((part) => {
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(part);
    if (!m) exitWithError("INVALID_DATE", cliText("Dates must be YYYY-MM-DD or YYYY-MM-DDTHH:MM (UTC), got \"{0}\".", [part]), flags);
    const hour = m![2] === undefined ? 12 : Number(m![2]);
    const minute = m![3] === undefined ? 0 : Number(m![3]);
    if (hour > 23 || minute > 59) exitWithError("INVALID_DATE", cliText("Dates must be YYYY-MM-DD or YYYY-MM-DDTHH:MM (UTC), got \"{0}\".", [part]), flags);
    return civilToUtcDate(parseCivilDateInput(m![1], flags), hour, minute);
  });
}

const DASHA_FROM_NAMES = ["moon", "lagna", "sun"] as const;
const DASHA_YEAR_NAMES = ["saura", "sidereal", "savana", "nakshatra", "lunar", "julian"] as const;

/** `--dasha-from`, `--dasha-year` and `--year-length-days`, shared by the commands that build dashas. */
export function parseDashaClockOptions(flags: Flags, payload: InputPayload) {
  const yearLengthDays = numberOption(flags, payload, "year-length-days", "yearLengthDays");
  if (yearLengthDays !== undefined && !(yearLengthDays > 0)) {
    exitWithError("INVALID_ARGUMENT", cliText("--year-length-days must be a positive number, got \"{0}\".", [yearLengthDays]), flags);
  }
  return {
    yearLengthDays,
    dashaYear: enumValue(stringOption(flags, payload, "dasha-year", "dashaYear"), DASHA_YEAR_NAMES, "dasha-year", flags),
    dashaFrom: enumValue(stringOption(flags, payload, "dasha-from", "dashaFrom"), DASHA_FROM_NAMES, "dasha-from", flags) ?? "moon",
  };
}

export async function cmdAstrologyDashas(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), ["dhruva", "lahiri"] as const, "frame", flags) ?? "dhruva";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "mean";
  const { yearLengthDays, dashaYear, dashaFrom } = parseDashaClockOptions(flags, payload);
  const depthRaw = numberOption(flags, payload, "depth", "depth");
  const depth = Number(enumValue(depthRaw === undefined ? undefined : String(depthRaw), DEPTHS, "depth", flags) ?? "3") as 1 | 2 | 3 | 4 | 5;
  const ageDepthRaw = numberOption(flags, payload, "age-depth", "ageDepth");
  const ageDepth = Number(enumValue(ageDepthRaw === undefined ? undefined : String(ageDepthRaw), ["1", "2"] as const, "age-depth", flags) ?? "1") as 1 | 2;
  const firstPeriod = enumValue(stringOption(flags, payload, "first-period", "firstPeriod"), ["balance", "full"] as const, "first-period", flags) ?? "balance";
  const returnTarget = enumValue(stringOption(flags, payload, "return-target", "returnTarget"), ["exact", "arcsecond"] as const, "return-target", flags) ?? "exact";
  const withMudda = !booleanOption(flags, payload, "no-mudda", "noMudda");
  const withEclipses = booleanOption(flags, payload, "eclipses", "eclipses");
  const resolutionDays = numberOption(flags, payload, "resolution-days", "resolutionDays") ?? 0.5;
  if (!(resolutionDays >= 0) || resolutionDays > 366) {
    exitWithError("INVALID_ARGUMENT", cliText("--resolution-days must be a number from 0 to 366, got \"{0}\".", [resolutionDays]), flags);
  }
  const on = parseDates(payloadValue(payload, "on") ?? stringOption(flags, payload, "on", "on"), "on", flags);
  const events = parseDates(payloadValue(payload, "events") ?? stringOption(flags, payload, "events", "events"), "events", flags);
  const rangeStartCivil = civilOption(stringOption(flags, payload, "range-start", "rangeStart"), flags);
  const rangeEndCivil = civilOption(stringOption(flags, payload, "range-end", "rangeEnd"), flags);
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);

  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const jyotish = await import("../../astrology/jyotish");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const rangeEnd = rangeEndCivil ? civilToUtcDate(rangeEndCivil, 12) : undefined;
    const rangeStart = rangeStartCivil ? civilToUtcDate(rangeStartCivil, 12) : undefined;
    if (rangeStart && (rangeStart < birth || (events && events.some((e) => e < rangeStart)) || (rangeEnd && rangeEnd <= rangeStart))) {
      exitWithError("INVALID_DATE", cliText("--range-start must fall after the birth, before every --events date and before --range-end."), flags);
    }
    if (events && events.some((e) => e < birth)) {
      exitWithError("INVALID_DATE", cliText("Every --events date must fall after the birth."), flags);
    }
    if (rangeEnd && (rangeEnd <= birth || (events && events.some((e) => e > rangeEnd)))) {
      exitWithError("INVALID_DATE", cliText("--range-end must fall after the birth and after every --events date."), flags);
    }
    const yearMs = 365.2425 * 86400000;
    const latest = Math.max(birth.getTime() + LIFE_YEARS * yearMs, rangeEnd?.getTime() ?? 0, ...(events ?? []).map((e) => e.getTime() + 2 * yearMs));
    const chart = jyotish.getJyotishChart({
      date: birth,
      latitude: natal.latitude,
      longitude: natal.longitude,
      nakshatraFrame: frame,
      node,
      yearLengthDays,
      dashaYear,
      dashaFrom,
      dashaDepth: ageDepth,
      through: new Date(latest),
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    if (!chart.vimshottari || !chart.yogini) exitWithError("MISSING_ARGUMENT", cliText("Dashas need a timed chart."), flags);
    const schedules = { vimshottari: chart.vimshottari!, yogini: chart.yogini! };
    const ages = {
      vimshottari: jyotish.getDashaAgeTable(schedules.vimshottari, { depth: ageDepth }).filter((r) => r.ageYears < LIFE_YEARS),
      yogini: jyotish.getDashaAgeTable(schedules.yogini, { depth: ageDepth }).filter((r) => r.ageYears < LIFE_YEARS),
    };
    const lookup = on
      ? jyotish.getDashasOnDates({
          birth,
          latitude: natal.latitude,
          longitude: natal.longitude,
          dates: on,
          nakshatraFrame: frame,
          node,
          yearLengthDays,
          dashaYear,
          dashaFrom,
          depth,
          mudda: withMudda,
          eclipses: withEclipses,
          muddaFirstPeriod: firstPeriod,
          returnTarget,
          strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
        })
      : undefined;
    const range = events
      ? { from: rangeStart ?? birth, to: rangeEnd ?? new Date(Math.max(...events.map((e) => e.getTime())) + yearMs) }
      : undefined;
    const matches = events
      ? {
          vimshottari: jyotish.matchDashaEvents({ schedule: schedules.vimshottari, events, depth, range, resolutionDays }),
          yogini: jyotish.matchDashaEvents({ schedule: schedules.yogini, events, depth, range, resolutionDays }),
          ...(withMudda
            ? {
                mudda: jyotish.matchMuddaEvents({
                  birth,
                  latitude: natal.latitude,
                  longitude: natal.longitude,
                  events,
                  range,
                  resolutionDays,
                  depth: Math.min(depth, 3) as 1 | 2 | 3,
                  nakshatraFrame: frame,
                  firstPeriod,
                  returnTarget,
                  node,
                  strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
                }),
              }
            : {}),
        }
      : undefined;
    const summary = matches ? jyotish.summarizeEventMatches(Object.values(matches)) : undefined;
    ctx.throwIfInterrupted();

    if (isJsonMode(flags)) {
      outputJson(
        {
          nakshatraFrame: chart.nakshatraFrame,
          yearLengthDays: chart.yearLengthDays,
          dashaYear: chart.dashaYear,
          dashaFrom: chart.dashaFrom,
          moonNakshatra: schedules.vimshottari.moonNakshatra,
          ages,
          ...(lookup ? { on: lookup.entries, birthTime: lookup.birthTime } : {}),
          ...(matches ? { events: { ...matches, summary } } : {}),
          method: { timing: jyotish.DASHA_TIMING_METHOD, dashas: jyotish.JYOTISH_METHODS.dashas, lookup: jyotish.DASHA_LOOKUP_METHOD },
          input: {
            natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude },
            birthUtc: birth.toISOString(),
            timeNotice: natal.timeNotice,
            frame,
            node,
            depth,
            ageDepth,
            mudda: withMudda,
            firstPeriod,
            returnTarget,
            resolutionDays,
            ...(range ? { rangeStart: range.from.toISOString(), rangeEnd: range.to.toISOString() } : {}),
            dates: "UTC; a bare date is 12:00 UTC",
          },
        },
        flags
      );
      return;
    }

    const day = (d: Date) => d.toISOString().slice(0, 10);
    const lords = (periods: readonly { lord: string }[]) => periods.map((p) => cliValue(p.lord)).join("/");
    console.log(cliText("\nDashas ({0} frame, year {1} days)\n", [frame, chart.yearLengthDays]));
    for (const system of ["vimshottari", "yogini"] as const) {
      console.log(cliText("  {0} maha starts by age:", [cliValue(system)]));
      for (const row of ages[system]) {
        if (row.level !== "maha" && ageDepth === 1) continue;
        const indent = row.level === "maha" ? "    " : "      ";
        console.log(`${indent}${String(cliValue(row.lord)).padEnd(10)} ${day(row.start)}  ${row.ageYears.toFixed(2).padStart(7)}`);
      }
    }
    if (lookup) {
      console.log(cliText("\n  Running periods:"));
      for (const entry of lookup.entries) {
        const mudda = entry.mudda ? `  ${cliValue("mudda")} ${lords(entry.mudda.periods)}` : "";
        console.log(`    ${day(entry.date)}  ${cliValue("vimshottari")} ${lords(entry.vimshottari)}  ${cliValue("yogini")} ${lords(entry.yogini)}${mudda}`);
      }
    }
    if (matches) {
      for (const system of ["vimshottari", "yogini", "mudda"] as const) {
        const match = matches[system];
        if (!match) continue;
        console.log(cliText("\n  {0} boundaries near the events:", [cliValue(system)]));
        for (const level of match.levels) {
          const cells = level.events.map((e) => `${e.distanceDays >= 0 ? "+" : ""}${e.distanceDays.toFixed(1)}d (${e.chance.toFixed(3)})`).join("  ");
          console.log(cliText("    {0} {1}  combined chance {2}", [String(cliValue(level.level)).padEnd(10), cells, level.combinedChance.toPrecision(3)]));
        }
      }
      if (summary) {
        console.log(
          cliText("\n  Smallest combined chance {0} ({1} {2}); adjusted for the {3} read: {4}", [
            summary.best.combinedChance.toPrecision(3),
            cliValue(summary.best.system),
            cliValue(summary.best.level),
            summary.tests,
            summary.adjustedChance.toPrecision(3),
          ])
        );
      }
    }
    console.log();
  });
}

import { readFileSync, statSync } from "node:fs";

import { cliText, currentCliLanguage } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { isJsonMode } from "../runtime/args";
import { exitWithError } from "../runtime/errors";
import type { ExecutionContext } from "../runtime/execution";
import {
  ANGLE_CONVENTION_NAMES,
  DEFAULT_HOUSE_SYSTEM_NAME,
  DEFAULT_PANCHANGA_FRAME,
  MIDPOINT_CONVENTION_NAMES,
  NAKSHATRA_FRAME_NAMES,
  NODE_CONVENTION_NAMES,
  PAIR_MODE_NAMES,
  PANCHANGA_FRAME_NAMES,
  RETURN_PASS_KIND_NAMES,
  RULERSHIP_NAMES,
  VARGA_DIVISIONS,
  ZODIAC_SIGN_NAMES,
} from "../runtime/astro-names";
import {
  booleanOption,
  civilOption,
  civilToUtcDate,
  enumList,
  enumValue,
  listOption,
  numberOption,
  parseClock,
  payloadValue,
  stringOption,
} from "../runtime/options";
import { outputJson } from "../runtime/output";
import { MAX_MANIFEST_BYTES, readStdin } from "../runtime/stdin";
import { COMMANDS, GLOBAL_FLAGS, VERSION } from "../contract";
import { parseCivilDateInput, parseHouseSystem, parseTimeValue } from "../runtime/validation";
import { parseCivilDate, type CivilDate } from "../../civil-date";
import { parseDashaClockOptions } from "./astrology-dashas";
import type { Flags, InputPayload } from "../runtime/types";
import {
  buildBirthChartOptions,
  parseSingleChartRequest,
  parseTwoChartCommand,
  withSwissEph,
  type AstrologyModule,
} from "./astrology";

type NatalInput = Awaited<ReturnType<typeof parseSingleChartRequest>>;

/** Natal chart from positionals, flags or a nested `natal` object (same convention as the other timeline commands). */
async function readNatal(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<NatalInput> {
  const nested = payload?.natal as Record<string, unknown> | undefined;
  return parseSingleChartRequest(nested ? [] : args, flags, nested ? { ...nested } : payload, ctx);
}

function natalEcho(natal: import("../runtime/validation").ParsedChartInput) {
  return { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude, houseSystem: natal.houseSystem };
}

/** Target instant: `--target-date` at 12:00 UTC (or `--target-time` UTC); default today (UTC calendar day). */
function readTarget(flags: Flags, payload: InputPayload): { target: Date; source: string } {
  const dateText = stringOption(flags, payload, "target-date", "targetDate");
  const timeText = stringOption(flags, payload, "target-time", "targetTime");
  const clock = timeText ? parseClock(timeText, "target-time", flags) : { hour: 12, minute: 0 };
  if (dateText) {
    return { target: civilToUtcDate(parseCivilDateInput(dateText, flags), clock.hour, clock.minute), source: "--target-date (UTC)" };
  }
  const now = new Date();
  const today = { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
  return { target: civilToUtcDate(today, clock.hour, clock.minute), source: "today UTC (pass --target-date for reproducible output)" };
}

function readYearLength(flags: Flags, payload: InputPayload): number | "julian" | "tropical" | "solar-return" | undefined {
  const raw = payloadValue(payload, "yearLength");
  const text = typeof raw === "number" ? String(raw) : stringOption(flags, payload, "year-length", "yearLength");
  if (text === undefined) return undefined;
  if (text === "julian" || text === "tropical" || text === "solar-return") return text;
  const n = Number(text);
  if (!Number.isFinite(n) || n <= 0) {
    exitWithError("INVALID_ARGUMENT", cliText("--year-length must be julian, tropical, solar-return or a positive number of days, got \"{0}\".", [text]), flags);
  }
  return n;
}

function requireDates(flags: Flags, payload: InputPayload, usage: string): { from: CivilDate; to: CivilDate } {
  const fromText = stringOption(flags, payload, "from", "from");
  const toText = stringOption(flags, payload, "to", "to");
  if (!fromText || !toText) exitWithError("MISSING_ARGUMENT", usage, flags);
  return { from: parseCivilDateInput(fromText, flags), to: parseCivilDateInput(toText, flags) };
}

// ---------------------------------------------------------------------------
// Two-chart commands
// ---------------------------------------------------------------------------

export async function cmdAstrologyDavison(flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const convention = enumValue(stringOption(flags, payload, "midpoint-convention", "midpointConvention"), MIDPOINT_CONVENTION_NAMES, "midpoint-convention", flags);
  const { chartAInput, chartBInput, astroModule, releaseSwissEphCleanup } = await parseTwoChartCommand(flags, payload, "astrology:davison", ctx);
  try {
    const { HouseSystem } = astroModule;
    const result = await astroModule.getDavisonChartFromOptions(
      buildBirthChartOptions(chartAInput, HouseSystem),
      buildBirthChartOptions(chartBInput, HouseSystem),
      { geographicMidpoint: convention }
    );
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: { chartA: natalEcho(chartAInput), chartB: natalEcho(chartBInput) } }, flags);
      return;
    }
    console.log(cliText("\nDavison Chart\n"));
    console.log(cliText("  Midpoint (UTC): {0}", [result.midpointDateUtc.toISOString()]));
    console.log(cliText("  Midpoint place: {0}, {1}", [result.location.latitude.toFixed(4), result.location.longitude.toFixed(4)]));
    console.log(cliText("  Ascendant: {0} {1}", [result.chart.houses.ascendant.sign, result.chart.houses.ascendant.traditionalFormat]));
    console.log();
  } catch (err) {
    ctx.throwIfInterrupted();
    throw err;
  } finally {
    releaseSwissEphCleanup();
    astroModule.closeSwissEph();
  }
}

export async function cmdAstrologyOverlays(flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const points = listOption(flags, payload, "points", "points");
  const includeAngles = !booleanOption(flags, payload, "no-angles", "noAngles");
  const { chartAInput, chartBInput, astroModule, releaseSwissEphCleanup } = await parseTwoChartCommand(flags, payload, "astrology:overlays", ctx);
  try {
    const { HouseSystem } = astroModule;
    const chartA = await astroModule.getBirthChart(buildBirthChartOptions(chartAInput, HouseSystem));
    const chartB = await astroModule.getBirthChart(buildBirthChartOptions(chartBInput, HouseSystem));
    ctx.throwIfInterrupted();
    if (points) {
      const known = new Set([...Object.keys(chartA.planets), "ascendant", "mc", "descendant", "ic"]);
      for (const name of points) {
        if (!known.has(name)) {
          exitWithError("INVALID_ARGUMENT", cliText("Unknown overlay point \"{0}\". Valid: {1}.", [name, [...known].join(", ")]), flags);
        }
      }
    }
    const overlays = astroModule.getHouseOverlays(chartA, chartB, { points, includeAngles });
    if (isJsonMode(flags)) {
      outputJson({ ...overlays, input: { chartA: natalEcho(chartAInput), chartB: natalEcho(chartBInput) } }, flags);
      return;
    }
    console.log(cliText("\nHouse Overlays\n"));
    for (const direction of [overlays.aInB, overlays.bInA]) {
      console.log(cliText("  {0} in {1}:", [direction.from, direction.into]));
      if (!direction.available) console.log(cliText("    unavailable: {0}", [direction.reason ?? ""]));
      for (const p of direction.placements) console.log(cliText("    {0} House {1}", [p.point.padEnd(14), p.house]));
    }
    console.log();
  } catch (err) {
    ctx.throwIfInterrupted();
    throw err;
  } finally {
    releaseSwissEphCleanup();
    astroModule.closeSwissEph();
  }
}

// ---------------------------------------------------------------------------
// Progressions, solar arc, returns, timelines
// ---------------------------------------------------------------------------

export async function cmdAstrologyProgressions(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const natal = await readNatal(args, flags, payload, ctx);
  const { target, source } = readTarget(flags, payload);
  const yearLength = readYearLength(flags, payload);
  const conventions = enumList(listOption(flags, payload, "angle-conventions", "angleConventions"), ANGLE_CONVENTION_NAMES, "angle-conventions", flags);
  await withSwissEph(flags, ctx, async (astro) => {
    const natalChart = await astro.getBirthChart(buildBirthChartOptions(natal, astro.HouseSystem));
    const result = astro.getSecondaryProgressions({
      natalChart,
      natalLatitude: natal.latitude,
      natalLongitude: natal.longitude,
      target,
      yearLength,
      angleConventions: conventions,
    });
    const echo = { natal: natalEcho(natal), target: target.toISOString(), targetSource: source };
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: echo }, flags);
      return;
    }
    console.log(cliText("\nSecondary Progressions at {0}\n", [target.toISOString()]));
    console.log(cliText("  Age: {0} years; progressed JD {1}", [result.ageYears.toFixed(3), result.progressedJd.toFixed(5)]));
    console.log(cliText("  Solar arc: {0} degrees", [result.solarArcDegrees.toFixed(4)]));
    console.log();
  });
}

export async function cmdAstrologySolarArc(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const natal = await readNatal(args, flags, payload, ctx);
  const { target, source } = readTarget(flags, payload);
  const yearLength = readYearLength(flags, payload);
  const arcKind = enumValue(stringOption(flags, payload, "arc-kind", "arcKind"), ["true", "naibod"] as const, "arc-kind", flags);
  const targets = listOption(flags, payload, "targets", "targets");
  await withSwissEph(flags, ctx, async (astro) => {
    const natalChart = await astro.getBirthChart(buildBirthChartOptions(natal, astro.HouseSystem));
    if (targets) {
      const known = new Set([...Object.keys(natalChart.planets), "ascendant", "mc", "descendant", "ic"]);
      for (const name of targets) {
        if (!known.has(name)) {
          exitWithError("INVALID_ARGUMENT", cliText("Unknown solar-arc target \"{0}\". Valid: {1}.", [name, [...known].join(", ")]), flags);
        }
      }
    }
    const result = astro.getSolarArcDirections({
      natalChart,
      natalLatitude: natal.latitude,
      natalLongitude: natal.longitude,
      target,
      yearLength,
      arcKind,
      targets,
    });
    const echo = { natal: natalEcho(natal), target: target.toISOString(), targetSource: source };
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: echo }, flags);
      return;
    }
    console.log(cliText("\nSolar Arc Directions at {0} (arc {1} degrees)\n", [target.toISOString(), result.arcDegrees.toFixed(4)]));
    for (const [name, point] of Object.entries(result.directed)) {
      console.log(cliText("    {0} {1} {2}", [name.padEnd(14), point.zodiacPosition.sign.padEnd(12), point.zodiacPosition.traditionalFormat]));
    }
    console.log();
  });
}

export async function cmdAstrologyReturns(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const natal = await readNatal(args, flags, payload, ctx);
  const { from, to } = requireDates(flags, payload, cliText("Usage: kaabalah astrology:returns <date> [time] --lat=<N> --lon=<N> --from=<YYYY-MM-DD> --to=<YYYY-MM-DD>"));
  const kinds = enumList(listOption(flags, payload, "kinds", "kinds"), RETURN_PASS_KIND_NAMES, "kinds", flags);
  const stepDays = numberOption(flags, payload, "step-days", "stepDays");
  await withSwissEph(flags, ctx, async (astro) => {
    const natalChart = await astro.getBirthChart(buildBirthChartOptions(natal, astro.HouseSystem));
    const result = astro.getReturnPassTimeline({
      natalChart,
      from: civilToUtcDate(from),
      to: civilToUtcDate(to),
      kinds: kinds as never,
      stepDays,
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: { natal: natalEcho(natal), from: parseIso(from), toExclusive: parseIso(to), window: "UTC midnight to UTC midnight (end exclusive)" } }, flags);
      return;
    }
    console.log(cliText("\nReturn passes {0} to {1} (UTC, end exclusive)\n", [parseIso(from), parseIso(to)]));
    for (const e of result.entries) {
      console.log(cliText("    {0}  {1} {2} pass {3}/{4}", [e.instant.toISOString(), e.kind.padEnd(18), e.direction, e.passIndex, e.passCount]));
    }
    console.log();
  });
}

function parseIso(date: CivilDate): string {
  return `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

export async function cmdAstrologyProfectionsTimeline(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const natal = await readNatal(args, flags, payload, ctx);
  const fromAge = numberOption(flags, payload, "from-age", "fromAge");
  const toAge = numberOption(flags, payload, "to-age", "toAge");
  const hasAges = fromAge !== undefined || toAge !== undefined;
  const hasDates = stringOption(flags, payload, "from", "from") !== undefined || stringOption(flags, payload, "to", "to") !== undefined;
  if (hasAges === hasDates) {
    exitWithError("MISSING_ARGUMENT", cliText("Provide either --from-age and --to-age, or --from and --to dates."), flags);
  }
  if (hasAges && (fromAge === undefined || toAge === undefined)) {
    exitWithError("MISSING_ARGUMENT", cliText("Both --from-age and --to-age are required."), flags);
  }
  const range = hasAges
    ? { fromAge: fromAge as number, toAge: toAge as number }
    : requireDates(flags, payload, cliText("Both --from and --to are required."));
  const birth = parseCivilDate(natal.dateStr) as CivilDate;
  await withSwissEph(flags, ctx, async (astro) => {
    const natalChart = await astro.getBirthChart(buildBirthChartOptions(natal, astro.HouseSystem));
    const result = astro.getAnnualProfectionTimeline(natalChart, birth, range);
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: { natal: natalEcho(natal) } }, flags);
      return;
    }
    console.log(cliText("\nAnnual profections\n"));
    for (const e of result.entries) {
      console.log(cliText("    age {0}  house {1}  {2}  ruler {3}  {4} to {5}", [String(e.age).padStart(3), String(e.house).padStart(2), e.sign.padEnd(12), e.ruler.padEnd(8), parseIso(e.start), parseIso(e.endExclusive)]));
    }
    console.log();
  });
}

export async function cmdAstrologyFirdariaTimeline(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const natal = await readNatal(args, flags, payload, ctx);
  const toText = stringOption(flags, payload, "to", "to");
  if (!toText) exitWithError("MISSING_ARGUMENT", cliText("Usage: kaabalah astrology:firdaria:timeline <date> [time] --lat=<N> --lon=<N> --to=<YYYY-MM-DD> [--from=<YYYY-MM-DD>]"), flags);
  const to = civilToUtcDate(parseCivilDateInput(toText, flags));
  const fromCivil = civilOption(stringOption(flags, payload, "from", "from"), flags);
  const sect = enumValue(stringOption(flags, payload, "sect", "sect"), ["diurnal", "nocturnal"] as const, "sect", flags);
  const nodeStart = enumValue(stringOption(flags, payload, "node-sub-period-start", "nodeSubPeriodStart"), ["jupiter-saturn", "sun-mars"] as const, "node-sub-period-start", flags);
  const includeSubPeriods = !booleanOption(flags, payload, "no-sub-periods", "noSubPeriods");
  await withSwissEph(flags, ctx, async (astro) => {
    const chart = await astro.getBirthChart(buildBirthChartOptions(natal, astro.HouseSystem));
    const isDiurnal = sect ? sect === "diurnal" : chart.sect === "diurnal";
    const result = astro.getFirdariaTimeline(chart.dateUtc, isDiurnal, {
      from: fromCivil ? civilToUtcDate(fromCivil) : undefined,
      to,
      includeSubPeriods,
      nodeSubPeriodStart: nodeStart,
    });
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: { natal: natalEcho(natal), sect: result.sect, window: "UTC midnight, end exclusive" } }, flags);
      return;
    }
    console.log(cliText("\nFirdaria timeline ({0})\n", [result.sect]));
    for (const e of result.entries) {
      console.log(cliText("    {0} {1} to {2}", [e.planet.padEnd(10), e.start.toISOString().slice(0, 10), e.endExclusive.toISOString().slice(0, 10)]));
    }
    console.log();
  });
}

// ---------------------------------------------------------------------------
// Jyotish
// ---------------------------------------------------------------------------

export async function cmdAstrologyJyotish(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const natal = await readNatal(args, flags, payload, ctx);
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), NAKSHATRA_FRAME_NAMES, "frame", flags);
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags);
  const { yearLengthDays, dashaYear, dashaFrom } = parseDashaClockOptions(flags, payload);
  const schemeRaw = stringOption(flags, payload, "karaka-scheme", "karakaScheme") ?? (typeof payloadValue(payload, "karakaScheme") === "number" ? String(payloadValue(payload, "karakaScheme")) : undefined);
  const scheme = enumValue(schemeRaw, ["7", "8"] as const, "karaka-scheme", flags);
  const untimed = booleanOption(flags, payload, "untimed", "untimed");
  const asOfCivil = civilOption(stringOption(flags, payload, "as-of", "asOf"), flags);
  const ayanamsa = enumValue(stringOption(flags, payload, "ayanamsa", "ayanamsa"), ["lahiri", "galactic-plane"] as const, "ayanamsa", flags) ?? "lahiri";
  const throughCivil = civilOption(stringOption(flags, payload, "through", "through"), flags);
  const dashaDepthRaw = numberOption(flags, payload, "depth", "depth");
  const dashaDepth = Number(enumValue(dashaDepthRaw === undefined ? undefined : String(dashaDepthRaw), ["1", "2", "3", "4"] as const, "depth", flags) ?? "2") as 1 | 2 | 3 | 4;
  const robustnessWanted = booleanOption(flags, payload, "robustness", "robustness");
  const rangeRaw = stringOption(flags, payload, "time-range", "timeRange");
  let range: { start: { hour: number; minute: number }; end: { hour: number; minute: number } } | undefined;
  if (rangeRaw !== undefined) {
    const m = /^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/.exec(rangeRaw.trim());
    if (!m) exitWithError("INVALID_ARGUMENT", cliText("--time-range must be HH:MM-HH:MM, got \"{0}\".", [rangeRaw]), flags);
    const start = parseClock(m[1], "time-range", flags);
    const end = m[2] === "24:00" ? { hour: 24, minute: 0 } : parseClock(m[2], "time-range", flags);
    if (end.hour * 60 + end.minute < start.hour * 60 + start.minute) {
      exitWithError("INVALID_ARGUMENT", cliText("--time-range must end after it starts, got \"{0}\".", [rangeRaw]), flags);
    }
    range = { start, end };
  }
  await withSwissEph(flags, ctx, async (astro) => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const date = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    let robustness: ReturnType<typeof astro.getUntimedRobustness> | undefined;
    if (robustnessWanted) {
      const [year, month, day] = natal.dateStr.split("-").map(Number);
      const at = async (clock: { hour: number; minute: number }) => {
        // 24:00 is the next civil day's midnight.
        const next = clock.hour === 24 ? new Date(Date.UTC(year, month - 1, day + 1)) : null;
        const parts = next
          ? { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(), hour: 0, minute: 0 }
          : { year, month, day, hour: clock.hour, minute: clock.minute };
        return toUtcDate(parts, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
      };
      const window = range ?? { start: { hour: 0, minute: 0 }, end: { hour: 24, minute: 0 } };
      robustness = astro.getUntimedRobustness({
        from: await at(window.start),
        to: await at(window.end),
        latitude: natal.latitude,
        longitude: natal.longitude,
        nakshatraFrame: frame,
        node,
        karakaScheme: scheme ? (Number(scheme) as 7 | 8) : undefined,
      });
    }
    const chart = astro.getJyotishChart({
      date,
      latitude: natal.latitude,
      longitude: natal.longitude,
      nakshatraFrame: frame,
      ayanamsa,
      node,
      yearLengthDays,
      dashaYear,
      dashaFrom,
      karakaScheme: scheme ? (Number(scheme) as 7 | 8) : undefined,
      timed: !untimed,
      through: throughCivil ? civilToUtcDate(throughCivil) : undefined,
      dashaDepth,
    });
    ctx.throwIfInterrupted();
    let activeDasha: Record<string, unknown> | undefined;
    if (asOfCivil) {
      const asOf = civilToUtcDate(asOfCivil, 12);
      activeDasha = {
        asOf: parseIso(asOfCivil),
        instant: "12:00 UTC of the as-of day",
        vimshottari: chart.vimshottari ? (astro.findActiveDasha(chart.vimshottari, asOf, 5) ?? null) : null,
        yogini: chart.yogini ? (astro.findActiveDasha(chart.yogini, asOf, 5) ?? null) : null,
      };
    }
    if (isJsonMode(flags)) {
      // Debilitation cancellation on the signs of the chart's convention: tropical rasis with Dhruva, sidereal with Lahiri.
      const neechaBhanga = astro.getNeechaBhanga(chart, { frame: chart.nakshatraFrame === "lahiri" ? "lahiri" : "tropical" });
      outputJson({ ...chart, neechaBhanga, ...(activeDasha ? { activeDasha } : {}), ...(robustness ? { robustness } : {}), input: { natal: natalEcho(natal), birthUtc: date.toISOString(), timeNotice: natal.timeNotice, untimed, ...(robustness ? { timeRange: rangeRaw ?? "00:00-24:00" } : {}) } }, flags);
      return;
    }
    console.log(cliText("\nJyotish chart (frame {0}, node {1})\n", [chart.nakshatraFrame, chart.node]));
    const moon = chart.nakshatraFrame === "dhruva" ? chart.dhruva.points.moon : chart.lahiri.points.moon;
    if (moon) console.log(cliText("  Moon nakshatra index: {0}", [moon.nakshatraIndex]));
    if (chart.vimshottari) console.log(cliText("  Vimshottari periods: {0}", [chart.vimshottari.mahas.length]));
    console.log();
  });
}

// ---------------------------------------------------------------------------
// Planetary condition, rulers, vargas and yogakarakas
// ---------------------------------------------------------------------------

export async function cmdAstrologyCondition(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const rulers = enumValue(stringOption(flags, payload, "rulers", "rulers"), RULERSHIP_NAMES, "rulers", flags) ?? "traditional";
  const receptions = enumValue(stringOption(flags, payload, "receptions", "receptions"), ["mutual", "all"] as const, "receptions", flags) ?? "mutual";
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async (astro) => {
    const chart = await astro.getBirthChart(buildBirthChartOptions(natal, astro.HouseSystem));
    ctx.throwIfInterrupted();
    const condition = astro.getPlanetaryCondition(chart, { rulers, receptions });
    if (isJsonMode(flags)) {
      outputJson({ ...condition, input: { natal: natalEcho(natal), rulers, receptions } }, flags);
      return;
    }
    console.log(cliText("\nPlanetary condition (rulers {0}, {1} chart)\n", [condition.rulers, condition.sect]));
    for (const body of Object.values(condition.bodies)) {
      const dignity = body.dignities
        ? body.dignities.positiveDignities.join("+") || (body.dignities.detriment ? "detriment" : body.dignities.fall ? "fall" : "peregrine")
        : "-";
      console.log(cliText("  {0} {1} House {2} -> {3} ({4})", [body.body.padEnd(14), cliValue(body.sign.padEnd(12)), body.house, body.dispositor, dignity]));
    }
    console.log(cliText("\n  Final dispositors: {0}", [condition.finalDispositors.join(", ") || "-"]));
    console.log(cliText("  Mutual receptions: {0}", [condition.mutualReceptions.length]));
    for (const r of condition.receptionsByAspect ?? []) {
      console.log(cliText("  {0} received by {1} ({2}){3}", [r.received, r.host, r.by, r.aspect ? ` - ${r.aspect.name}, orb ${r.aspect.orb.toFixed(2)}, ${r.aspect.motion ?? "-"}` : ""]));
    }
    console.log();
  });
}

export function cmdAstrologyRulers(flags: Flags, payload: InputPayload): void {
  const scheme = enumValue(stringOption(flags, payload, "rulers", "rulers"), RULERSHIP_NAMES, "rulers", flags) ?? "traditional";
  // Lazy require keeps the pure table lookup free of the Swiss Ephemeris module graph.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getRulerTable } = require("../../astrology/reception") as typeof import("../../astrology/reception");
  const table = getRulerTable(scheme);
  if (isJsonMode(flags)) {
    outputJson({ rulers: scheme, table }, flags);
    return;
  }
  console.log(cliText("\nSign rulers ({0})\n", [scheme]));
  for (const [sign, ruler] of Object.entries(table)) {
    console.log(`  ${cliValue(sign.padEnd(12))} ${ruler}`);
  }
  console.log();
}

const VARGA_BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "rahu", "ketu", "lagna"] as const;

export function parseDivisions(raw: string | undefined, flags: Flags): (typeof VARGA_DIVISIONS)[number][] {
  if (raw === undefined) return [9];
  if (raw === "all") return [...VARGA_DIVISIONS];
  const divisions = raw.split(",").map((item) => item.trim());
  for (const item of divisions) {
    if (item === "" || !(VARGA_DIVISIONS as readonly number[]).includes(Number(item))) {
      exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [raw, "division", `${VARGA_DIVISIONS.join(", ")}, all`]), flags);
    }
  }
  return [...new Set(divisions.map(item => Number(item) as (typeof VARGA_DIVISIONS)[number]))];
}

export async function cmdAstrologyVarga(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const counting = enumValue(stringOption(flags, payload, "counting", "counting"), ["forward", "odd-even"] as const, "counting", flags) ?? "forward";
  const includeDeities = booleanOption(flags, payload, "deities", "deities");
  const includeProfiles = booleanOption(flags, payload, "profiles", "profiles");
  const divisions = parseDivisions(stringOption(flags, payload, "division", "division") ?? (typeof payloadValue(payload, "division") === "number" ? String(payloadValue(payload, "division")) : undefined), flags);
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags);
  const cusps = enumValue(stringOption(flags, payload, "cusps", "cusps"), ["campanus", "sripati", "none"] as const, "cusps", flags) ?? "none";
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), PANCHANGA_FRAME_NAMES, "frame", flags) ?? "tropical";
  const variants = {
    d2: enumValue(stringOption(flags, payload, "d2", "d2"), ["opposite", "parasari"] as const, "d2", flags) ?? "opposite",
    d10: enumValue(stringOption(flags, payload, "d10", "d10"), ["standard", "reverse-even", "parivritti"] as const, "d10", flags),
    d24: enumValue(stringOption(flags, payload, "d24", "d24"), ["standard", "reverse-even"] as const, "d24", flags),
    d30: enumValue(stringOption(flags, payload, "d30", "d30"), ["parasari", "equal"] as const, "d30", flags),
  };
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async (astro) => {
    const { HouseSystem, calculateHousesAtJulianDay, getJulianDay, toUtcDate } = await import("../../astrology/swisseph");
    const date = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    // Same path as astrology:jyotish (dhruva frame, tropical karaka degrees), so the Atmakaraka matches that command.
    const chart = astro.getJyotishChart({
      date,
      latitude: natal.latitude,
      longitude: natal.longitude,
      node,
    });
    ctx.throwIfInterrupted();
    const all = astro.getFrameLongitudes(chart, frame);
    const longitudes = Object.fromEntries(VARGA_BODIES.filter((body) => all[body] !== undefined).map((body) => [body, all[body]]));
    // Bhava cusps (cusp 1 is the lagna), taken into the frame of the bodies the way the lagna is.
    const cuspLongitudes = cusps === "none" ? undefined
      : calculateHousesAtJulianDay(getJulianDay(date), natal.latitude, natal.longitude, cusps === "campanus" ? HouseSystem.CAMPANUS : HouseSystem.PORPHYRIUS)
        .houses.slice(1, 13).map((cusp) => {
          if (frame === "tropical") return cusp;
          if (frame === "lahiri") return astro.normalizeDegrees(cusp - (chart.dhruva.points.lagna!.longitude - chart.lahiri.ascendant!.longitude));
          const point = astro.dhruvaLagnaFromAscendant(cusp, chart.dhruva.trueObliquity!, chart.dhruva.origin);
          return (point.nakshatraIndex + point.elapsedFraction) * (40 / 3);
        });
    const rule = enumValue(stringOption(flags, payload, "deity-rule", "deityRule"), astro.VARGA_DEITY_RULES, "deity-rule", flags);
    const angularity = astro.getVargaAngularity(longitudes as Parameters<typeof astro.getVargaAngularity>[0], divisions, variants);
    const vargas = divisions.map((division, i) => {
      const varga = astro.getVargaChart(longitudes, division, variants);
      let needsVerification = false;
      const placements = Object.fromEntries(Object.entries(varga.placements).map(([body, placement]) => {
        if (!includeDeities) return [body, placement];
        const deity = astro.getVargaDeity(longitudes[body], division, { ...variants, rule });
        needsVerification ||= deity.confidence === "verify";
        return [body, { ...placement, deity: deity.deity, deityLord: deity.lord, deitySource: deity.source,
          deityConfidence: deity.confidence, ...(deity.nature ? { deityNature: deity.nature } : {}) }];
      }));
      if (needsVerification && !flags.quiet && !flags.silent) console.warn(cliText("⚠️ verify: D{0} deity data.", [division]));
      const cuspPlacements = cuspLongitudes?.map((longitude, i) => {
        const { cusp, lagna } = astro.getVargaChart({ cusp: longitude, lagna: longitudes.lagna }, division, variants).placements;
        return { cusp: i + 1, ...(i === 0 ? lagna : cusp) };
      });
      return { division: varga.division, name: astro.VARGA_NAMES[varga.division], lagnaKey: varga.lagnaKey, placements,
        angular: { count: angularity[i].count, grahas: angularity[i].grahas },
        ...(cuspPlacements ? { cusps: cuspPlacements } : {}),
        ...(includeProfiles ? { profile: astro.getVargaProfile(division, currentCliLanguage()) } : {}) };
    });
    let karakamsha: Record<string, unknown> | undefined;
    if (divisions.includes(9) && chart.karakas) {
      // The Atmakaraka, always one of the seven grahas, is ranked on the same frame as the vargas.
      const found = astro.getKarakamsha(astro.getKarakasInFrame(chart, frame), longitudes);
      karakamsha = { ...found, counting, houses: astro.housesFromKarakamsha(found, longitudes, counting) };
    }
    if (isJsonMode(flags)) {
      outputJson(
        {
          frame,
          node: chart.node,
          karakaScheme: chart.karakas?.scheme,
          vargas,
          ...(karakamsha ? { karakamsha } : {}),
          input: { natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude }, birthUtc: date.toISOString(), divisions, cusps, d2: variants.d2, d10: variants.d10 ?? astro.DEFAULT_VARGA_VARIANTS.d10, d24: variants.d24 ?? astro.DEFAULT_VARGA_VARIANTS.d24, d30: variants.d30 ?? astro.DEFAULT_VARGA_VARIANTS.d30 },
        },
        flags
      );
      return;
    }
    for (const varga of vargas) {
      console.log(cliText("\nD{0} {1} ({2} longitudes)\n", [varga.division, varga.name, frame]));
      if (varga.profile) console.log(cliText("  {0}: {1}\n", [varga.profile.title, varga.profile.description]));
      for (const [body, placement] of Object.entries(varga.placements)) {
        console.log(cliText("  {0} {1} {2}° House {3}", [body.padEnd(10), cliValue(placement.sign.padEnd(12)), placement.degree.toFixed(2).padStart(5), placement.house ?? "-"]));
        if ("deity" in placement && "deityLord" in placement) console.log(cliText("    Deity {0}, lord {1}", [placement.deity ?? "-", cliValue(placement.deityLord)]));
      }
      console.log(cliText("  Grahas in angles: {0} ({1})", [varga.angular.count, varga.angular.grahas.map((g) => cliValue(g)).join(", ") || "-"]));
      for (const cusp of varga.cusps ?? []) {
        console.log(cliText("  Cusp {0} {1} {2}° House {3}", [String(cusp.cusp).padEnd(5), cliValue(cusp.sign.padEnd(12)), cusp.degree.toFixed(2).padStart(5), cusp.house ?? "-"]));
      }
    }
    if (karakamsha) console.log(cliText("\n  Karakamsha: {0} (Atmakaraka {1})", [karakamsha.sign, karakamsha.atmakaraka]));
    console.log();
  });
}

export async function cmdAstrologyYogakarakas(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const ascendantRaw = stringOption(flags, payload, "ascendant", "ascendant");
  const ascendantFlag = ascendantRaw === undefined ? undefined : ZODIAC_SIGN_NAMES.find((sign) => sign.toLowerCase() === ascendantRaw.trim().toLowerCase());
  if (ascendantRaw !== undefined && !ascendantFlag) {
    exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [ascendantRaw, "ascendant", ZODIAC_SIGN_NAMES.join(", ")]), flags);
  }
  if (!ascendantFlag && args[0] === undefined && payload?.date === undefined && payload?.natal === undefined) {
    exitWithError("MISSING_ARGUMENT", cliText("Usage: kaabalah astrology:yogakarakas --ascendant=<sign> or <YYYY-MM-DD> [HH:MM] --lat=<N> --lon=<N>"), flags);
  }
  const run = (ascendant: (typeof ZODIAC_SIGN_NAMES)[number], source: string, natal?: NatalInput) => {
    // Pure arithmetic: the table does not need the ephemeris.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getYogakarakas } = require("../../astrology/jyotish/jaimini") as typeof import("../../astrology/jyotish/jaimini");
    const yogakarakas = getYogakarakas(ascendant);
    if (isJsonMode(flags)) {
      outputJson({ ascendant, source, yogakarakas, ...(natal ? { input: { natal: natalEcho(natal) } } : {}) }, flags);
      return;
    }
    console.log(cliText("\nYogakarakas for {0} rising\n", [cliValue(ascendant)]));
    if (yogakarakas.length === 0) console.log(cliText("  None"));
    for (const entry of yogakarakas) console.log(cliText("  {0} rules houses {1}", [entry.planet, entry.houses.join(", ")]));
    console.log();
  };
  if (ascendantFlag) {
    run(ascendantFlag, "--ascendant");
    return;
  }
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async (astro) => {
    const chart = await astro.getBirthChart(buildBirthChartOptions(natal, astro.HouseSystem));
    ctx.throwIfInterrupted();
    run(chart.houses.ascendant.sign as (typeof ZODIAC_SIGN_NAMES)[number], "birth chart (tropical ascendant, whole-sign houses)", natal);
  });
}

// ---------------------------------------------------------------------------
// Panchanga
// ---------------------------------------------------------------------------

const SUNRISE_NAMES = ["hindu", "almanac"] as const;
const VARA_NAMES = ["both", "local", "yamakoti"] as const;

function printCurrentElectionalTiming(result: ReturnType<AstrologyModule["getCurrentElectionalTiming"]>, timeZone: string) {
  const language = currentCliLanguage()?.startsWith("pt") ? "pt" : "en";
  const format = (date: Date) => date.toLocaleString("sv-SE", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const period = (label: string, value: string, end: Date | null) => {
    console.log(`  ${label}  ${end ? cliText("{0} until {1}", [value, format(end)]) : value}`);
  };
  const describe = (description: { en: string; pt: string } | null) => {
    if (description) console.log(`    ${description[language]}`);
  };
  console.log(cliText("Active periods at {0} ({1})", [format(result.date), timeZone]));
  const { planetaryHour, panchanga, hora, nadika, tithyamsa, muhurtaYogas } = result;
  if (planetaryHour.available) {
    period(cliText("Local planetary hour"), String(cliValue(planetaryHour.ruler)), planetaryHour.end);
    describe(planetaryHour.description);
  } else console.log(`  ${cliText("Local planetary hour")}  ${cliValue(planetaryHour.message)}`);
  period(cliText("Hora at Yamakoti"), `#${hora.number} ${cliValue(hora.ruler)}`, hora.end);
  describe(hora.description);
  period(cliText("Nadika at Yamakoti"), `#${nadika.number} ${nadika.name} (${cliValue(nadika.ruler)})`, nadika.end);
  if (nadika.varaEffect || nadika.description) describe(nadika.varaEffect ?? nadika.description);
  else if (nadika.nakshatraDescription) {
    console.log(`    ${cliText("Associated nakshatra {0}", [nadika.name])}`);
    describe(nadika.nakshatraDescription);
  }
  period("Tithyamsa", `#${tithyamsa.number} ${tithyamsa.name} · ${tithyamsa.theme[language]}`, tithyamsa.end);
  describe(tithyamsa.description);
  if (panchanga.available) {
    period("Vara", panchanga.vara.name, panchanga.vara.nextSunrise);
    period("Tithi", panchanga.tithi.value.name, panchanga.tithi.end);
    period("Nakshatra", panchanga.nakshatra.value.name, panchanga.nakshatra.end);
    period(`Yoga (${panchanga.yoga.frame})`, panchanga.yoga.value.name, panchanga.yoga.end);
    period("Karana", panchanga.karana.value.name, panchanga.karana.end);
    if (panchanga.muhurta) period("Muhurta", panchanga.muhurta.vedicName, panchanga.muhurta.end);
    if (panchanga.choghadiya) period("Choghadiya", panchanga.choghadiya.name, panchanga.choghadiya.end);
  } else console.log(cliText("No panchanga: {0}", [panchanga.message]));
  console.log(cliText("Electional yoga matches · {0} Moon · {1} pada {2}", [
    muhurtaYogas.nakshatraFrame, muhurtaYogas.moonNakshatra.replace(/_/g, " "), muhurtaYogas.moonPada,
  ]));
  for (const [label, vara] of [
    [cliText("Local Vara"), muhurtaYogas.local],
    [cliText("Yamakoti Vara"), muhurtaYogas.yamakoti],
  ] as const) {
    if (vara === undefined) continue;
    if (vara === null) {
      period(label, cliText("Unavailable"), null);
      continue;
    }
    period(label, String(cliValue(vara.ruler)), vara.nextSunrise);
    if (!vara.matches.length) console.log(`    ${cliText("No chapter 9 matches")}`);
    for (const match of vara.matches) console.log(`    ${match.name} · ${match.description[language]}`);
  }
}

export async function cmdAstrologyPanchanga(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  if (args[0] === undefined && payload?.date === undefined) {
    exitWithError("MISSING_ARGUMENT", cliText("Usage: kaabalah astrology:panchanga <YYYY-MM-DD> [HH:MM] --lat=<N> --lon=<N>"), flags);
  }
  const place = await parseSingleChartRequest(args, flags, payload, ctx);
  const vara = enumValue(stringOption(flags, payload, "vara", "vara"), VARA_NAMES, "vara", flags);
  const nakshatraFrame = enumValue(stringOption(flags, payload, "nakshatra-frame", "nakshatraFrame"), NAKSHATRA_FRAME_NAMES, "nakshatra-frame", flags);
  const current = booleanOption(flags, payload, "current", "current") || vara !== undefined || nakshatraFrame !== undefined;
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), PANCHANGA_FRAME_NAMES, "frame", flags) ?? DEFAULT_PANCHANGA_FRAME;
  const sunrise = enumValue(stringOption(flags, payload, "sunrise", "sunrise"), SUNRISE_NAMES, "sunrise", flags) ?? "hindu";
  await withSwissEph(flags, ctx, async (astro) => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    let timeZone = (place.timeZoneSettings as { timeZone?: string }).timeZone;
    if (!timeZone) {
      const mod = await import("tz-lookup");
      const lookup = (mod.default ?? mod) as (lat: number, lon: number) => string;
      timeZone = lookup(place.latitude, place.longitude);
    }
    const date = await toUtcDate(place.birthDate, place.latitude, place.longitude, { timeZone });
    const options = {
      date,
      latitude: place.latitude,
      longitude: place.longitude,
      timeZoneSettings: { timeZone },
      frame,
      sunriseDefinition: sunrise === "hindu" ? "disc-centre-without-refraction" : "upper-limb-with-refraction",
    } satisfies Parameters<typeof astro.getPanchanga>[0];
    const input = {
      date: place.dateStr,
      time: place.timeStr,
      lat: place.latitude,
      lon: place.longitude,
      timeZone,
      sunrise,
      frame,
      instantUtc: date.toISOString(),
      ...(place.resolvedLocation ? { resolvedLocation: place.resolvedLocation } : {}),
    };
    if (current) {
      const active = astro.getCurrentElectionalTiming({ ...options, vara, nakshatraFrame });
      ctx.throwIfInterrupted();
      if (isJsonMode(flags)) outputJson({ ...active, input }, flags);
      else printCurrentElectionalTiming(active, timeZone);
      return;
    }
    const result = astro.getPanchanga(options);
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson({ ...result, input }, flags);
      return;
    }
    if (!result.available) {
      console.log(cliText("\nNo panchanga: {0}\n", [result.message]));
      return;
    }
    const time = (d: Date) =>
      d.toLocaleString("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    const spans = (list: Array<{ value: { name: string }; end: Date }>) =>
      list.map((s) => cliText("{0} until {1}", [s.value.name, time(s.end)])).join(", ");
    console.log(cliText("\nPanchanga {0} ({1})\n", [place.dateStr, timeZone]));
    console.log(cliText("  Vara: {0} ({1}), sunrise {2}", [result.vara.name, result.vara.lord, time(result.vara.sunrise)]));
    console.log(cliText("  Tithi: {0}", [spans(result.tithi.spans.map((s) => ({ ...s, value: { name: `${s.value.paksha === "shukla" ? "Shukla" : "Krishna"} ${s.value.name}` } })))]));
    console.log(cliText("  Nakshatra: {0}", [spans(result.nakshatra.spans)]));
    console.log(cliText("  Yoga ({0}): {1}", [result.method.yogaFrame, spans(result.yoga.spans)]));
    console.log(cliText("  Karana: {0}", [spans(result.karana.spans)]));
    const windows = result.specialYogas.sarvarthaSiddhi.windows;
    console.log(
      windows.length === 0
        ? cliText("  Sarvartha Siddhi: none")
        : cliText("  Sarvartha Siddhi: {0}", [windows.map((w) => `${time(w.start)} - ${time(w.end)} (${w.nakshatra.name})`).join(", ")])
    );
    const { masa, year, dayPeriods, muhurtas } = result;
    const adhika = (flag: boolean) => (flag ? "Adhika " : "");
    const kshaya = masa.amanta.kshaya ? ` (Kshaya, absorbs ${masa.amanta.absorbs})` : "";
    console.log(cliText("  Masa: {0} (amanta), {1} (purnimanta), ritu {2}", [
      `${adhika(masa.amanta.adhika)}${masa.amanta.name}${kshaya}`,
      `${adhika(masa.purnimanta.adhika)}${masa.purnimanta.name}`,
      masa.ritu.name,
    ]));
    console.log(cliText("  Year: Shaka {0} ({1}), Vikram {2} ({3})", [year.shaka, year.samvatsara.name, year.vikram, year.jovianSamvatsara.name]));
    const period = (p: { start: Date; end: Date }) => `${time(p.start)} - ${time(p.end)}`;
    console.log(cliText("  Rahu Kala {0}, Yamaganda {1}, Gulika {2}", [period(dayPeriods.rahuKala), period(dayPeriods.yamaganda), period(dayPeriods.gulika)]));
    console.log(cliText("  Abhijit {0}, Brahma muhurta {1}", [period(muhurtas.abhijit), muhurtas.brahma ? period(muhurtas.brahma) : "-"]));
    console.log(cliText("  Dur Muhurta: {0}", [muhurtas.durMuhurtas.map(period).join(", ")]));
    const ghati = (list: Array<{ start: Date; end: Date; nakshatra: { name: string } }>) =>
      list.length === 0 ? "-" : list.map((w) => `${period(w)} (${w.nakshatra.name})`).join(", ");
    console.log(cliText("  Varjyam: {0}", [ghati(result.varjyam)]));
    console.log(cliText("  Amrit Kaal: {0}", [ghati(result.amritKaal)]));
    const slots = (list: Array<{ name: string; start: Date }>) => list.map((s) => `${s.name} ${time(s.start).slice(11)}`).join(", ");
    console.log(cliText("  Choghadiya (day): {0}", [slots(result.choghadiya.day)]));
    console.log(cliText("  Choghadiya (night): {0}", [slots(result.choghadiya.night)]));
    console.log();
  });
}

// ---------------------------------------------------------------------------
// Bulk collections
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;

function parseWallClock(item: Json, label: string, flags: Flags, requireTime: boolean) {
  const dateText = item.date;
  if (typeof dateText !== "string") exitWithError("MISSING_ARGUMENT", cliText("{0}: \"date\" is required (YYYY-MM-DD).", [label]), flags);
  const civil = parseCivilDateInput(dateText, flags);
  if (requireTime && item.time == null) {
    exitWithError("MISSING_ARGUMENT", cliText("{0}: \"time\" is required for a recorded or rectified birth time (use quality \"untimed\" otherwise).", [label]), flags);
  }
  const { hour, minute, second } = parseTimeValue(typeof item.time === "string" ? item.time : "12:00", flags, {
    invalidFormat: (value) => cliText("{0}: Invalid time format \"{1}\". Use HH:MM or HH:MM:SS.", [label, value]),
    invalidValue: (value) => cliText("{0}: Invalid time \"{1}\". Hours 0-23, minutes and seconds 0-59.", [label, value]),
  });
  return { year: civil.year, month: civil.month, day: civil.day, hour, minute, second };
}

function coordinate(value: unknown, label: string, min: number, max: number, flags: Flags): number {
  const n = Number(value);
  if (value == null || !Number.isFinite(n) || n < min || n > max) {
    exitWithError("INVALID_ARGUMENT", cliText("{0} must be a number between {1} and {2}.", [label, min, max]), flags);
  }
  return n;
}

function buildManifest(raw: Json, flags: Flags, astro: AstrologyModule, pairModeFlag: string | undefined) {
  if (!Array.isArray(raw.people)) {
    exitWithError("INVALID_ARGUMENT", cliText("The manifest must be an object with a \"people\" array."), flags);
  }
  const defaultHouse = typeof raw.houseSystem === "string" ? raw.houseSystem : DEFAULT_HOUSE_SYSTEM_NAME;
  const people = (raw.people as unknown[]).map((entry, index) => {
    const item = (entry ?? {}) as Json;
    const label = `people[${index}]`;
    if (typeof item.id !== "string" || item.id.length === 0) {
      exitWithError("INVALID_ARGUMENT", cliText("{0}: \"id\" must be a non-empty string.", [label]), flags);
    }
    const quality = enumValue(typeof item.quality === "string" ? item.quality : undefined, ["recorded", "rectified", "untimed", "partial"] as const, `${label}.quality`, flags);
    const timed = quality === undefined || quality === "recorded" || quality === "rectified";
    const date = parseWallClock(item, label, flags, timed);
    const houseSystem = parseHouseSystem(typeof item.houseSystem === "string" ? item.houseSystem : defaultHouse, flags, (value, valid) =>
      cliText("{0}: Unknown house system \"{1}\". Valid: {2}", [label, value, valid.join(", ")])
    ).houseSystemCode;
    return {
      id: item.id,
      quality,
      chart: {
        date,
        latitude: coordinate(item.lat, `${label}.lat`, -90, 90, flags),
        longitude: coordinate(item.lon, `${label}.lon`, -180, 180, flags),
        houseSystem: houseSystem as never,
        timeZoneSettings: typeof item.timezone === "string" ? { timeZone: item.timezone } : { autoTimeZone: true as const },
      },
    };
  });
  const events = Array.isArray(raw.events)
    ? (raw.events as unknown[]).map((entry, index) => {
        const item = (entry ?? {}) as Json;
        const label = `events[${index}]`;
        if (typeof item.id !== "string" || item.id.length === 0) {
          exitWithError("INVALID_ARGUMENT", cliText("{0}: \"id\" must be a non-empty string.", [label]), flags);
        }
        return {
          id: item.id,
          date: parseWallClock(item, label, flags, false),
          latitude: item.lat == null ? undefined : coordinate(item.lat, `${label}.lat`, -90, 90, flags),
          longitude: item.lon == null ? undefined : coordinate(item.lon, `${label}.lon`, -180, 180, flags),
          timeZoneSettings: typeof item.timezone === "string" ? { timeZone: item.timezone } : undefined,
        };
      })
    : undefined;

  let pairs: { mode: "all" } | { mode: "timed-only" } | { mode: "pairs"; pairs: [string, string][] } | undefined;
  const pairsRaw = raw.pairs as Json | undefined;
  const mode = enumValue(pairModeFlag ?? (typeof pairsRaw?.mode === "string" ? pairsRaw.mode : undefined), PAIR_MODE_NAMES, "pair-mode", flags);
  if (mode === "pairs") {
    if (!Array.isArray(pairsRaw?.pairs)) {
      exitWithError("INVALID_ARGUMENT", cliText("pair mode \"pairs\" needs \"pairs\": [[idA, idB], ...] in the manifest."), flags);
    }
    pairs = { mode: "pairs", pairs: pairsRaw!.pairs as [string, string][] };
  } else if (mode) {
    pairs = { mode };
  }
  void astro;
  return { people, events, pairs };
}

function readManifestFile(path: string, flags: Flags): string {
  try {
    if (statSync(path).size > MAX_MANIFEST_BYTES) {
      exitWithError("INVALID_ARGUMENT", cliText("Manifest file exceeds maximum size of {0} bytes.", [MAX_MANIFEST_BYTES]), flags);
    }
    return readFileSync(path, "utf8");
  } catch (err) {
    if ((err as { code?: string }).code === "ENOENT") {
      exitWithError("INVALID_ARGUMENT", cliText("Manifest file not found: {0}", [path]), flags);
    }
    throw err;
  }
}

async function loadManifest(flags: Flags, payload: InputPayload): Promise<Json> {
  const manifestFlag = stringOption(flags, null, "manifest", "manifest");
  if (manifestFlag === undefined) {
    if (payload) return payload;
    return exitWithError("MISSING_ARGUMENT", cliText("Usage: kaabalah astrology:collection --manifest=<file|-> (or --input-json with the manifest object)"), flags);
  }
  if (payload) {
    exitWithError("INVALID_ARGUMENT", cliText("Use either --manifest or --input-json, not both."), flags);
  }
  const text =
    manifestFlag === "-"
      ? await readStdin(flags, { emptyCode: "INVALID_JSON", emptyMessage: cliText("--manifest=- requires a JSON object on stdin."), maxBytes: MAX_MANIFEST_BYTES })
      : readManifestFile(manifestFlag, flags);
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("not an object");
    return parsed as Json;
  } catch {
    return exitWithError("INVALID_JSON", cliText("The manifest is not a valid JSON object."), flags);
  }
}

export async function cmdAstrologyCollection(flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const ndjson = booleanOption(flags, null, "ndjson", "ndjson");
  if (ndjson && typeof flags.fields === "string") {
    exitWithError("INVALID_ARGUMENT", cliText("--fields cannot be combined with --ndjson (records are streamed unmodified)."), flags);
  }
  const concurrency = numberOption(flags, null, "concurrency", "concurrency");
  const pairMode = stringOption(flags, null, "pair-mode", "pairMode");
  const includeCharts = booleanOption(flags, null, "include-charts", "includeCharts");
  const raw = await loadManifest(flags, payload);

  await withSwissEph(flags, ctx, async (astro) => {
    const manifest = buildManifest(raw, flags, astro, pairMode);
    let lastReported = -1;
    const options = {
      concurrency,
      includeCharts,
      signal: ctx.signal,
      aspectSpecs: raw.aspectSpecs as never,
      onProgress: (p: { phase: string; completed: number; total: number }) => {
        const step = Math.max(1, Math.ceil(p.total / 20));
        const key = p.phase === "pairs" ? p.completed : -p.completed;
        if (p.completed === p.total || p.completed % step === 0) {
          if (key !== lastReported) {
            lastReported = key;
            process.stderr.write(`collection ${p.phase}: ${p.completed}/${p.total}\n`);
          }
        }
      },
    };
    if (ndjson) {
      for await (const record of astro.iterateCollection(manifest as never, options)) {
        const ok = process.stdout.write(`${JSON.stringify(record)}\n`);
        if (!ok) await new Promise<void>((resolve) => process.stdout.once("drain", () => resolve()));
      }
      return;
    }
    const result = await astro.computeCollection(manifest as never, options);
    outputJson(result, flags);
  });
}

// ---------------------------------------------------------------------------
// Capabilities
// ---------------------------------------------------------------------------

export async function cmdCapabilities(flags: Flags, ctx: ExecutionContext): Promise<void> {
  const build = async (astro: AstrologyModule) => ({
    ...astro.getCapabilities(),
    cli: {
      version: VERSION,
      commands: COMMANDS.map((command) => command.name),
      globalFlags: GLOBAL_FLAGS.map((flag) => flag.name),
      errorCodes: [
        "INVALID_DATE",
        "INVALID_ARGUMENT",
        "MISSING_ARGUMENT",
        "UNKNOWN_COMMAND",
        "CARD_NOT_FOUND",
        "INDEX_OUT_OF_POOL",
        "INTERNAL_ERROR",
        "GEOCODE_ERROR",
        "WASM_INIT_ERROR",
        "INVALID_JSON",
      ],
      ndjson: "astrology:collection --ndjson streams one JSON record per line; every other command prints one JSON document",
    },
  });
  const result = flags.probe === true ? await withSwissEph(flags, ctx, build) : await build(await import("../../astrology"));
  if (isJsonMode(flags)) {
    outputJson(result, flags);
    return;
  }
  console.log(cliText("\nkaabalah v{0} capabilities (schema {1})\n", [VERSION, result.schemaVersion]));
  console.log(cliText("  Modules: {0}", [result.modules.join(", ")]));
  console.log(cliText("  Commands: {0}", [result.cli.commands.length]));
  console.log(cliText("  Ephemeris initialized: {0} (coverage {1})", [result.astrology.ephemeris.initialized, result.astrology.ephemeris.coverageSource]));
  console.log(cliText("  Use --json for the full machine-readable description."));
  console.log();
}

import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { booleanOption, civilToUtcDate, enumValue, numberOption, parseClock, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import { parseCivilDateInput } from "../runtime/validation";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

type NatalInput = Awaited<ReturnType<typeof parseSingleChartRequest>>;

const RASI_FRAMES = ["tropical", "lahiri"] as const;
const ASHTAKAVARGA_VARIANT_NAMES = ["bphs", "brihat-jataka", "phaladeepika"] as const;
const SIGN_ABBREVIATIONS = ["Ari", "Tau", "Gem", "Can", "Leo", "Vir", "Lib", "Sco", "Sag", "Cap", "Aqu", "Pis"];

async function readNatal(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<NatalInput> {
  const nested = payload?.natal as Record<string, unknown> | undefined;
  return parseSingleChartRequest(nested ? [] : args, flags, nested ? { ...nested } : payload, ctx);
}

function natalEcho(natal: NatalInput) {
  return { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude };
}

async function birthUtc(natal: NatalInput): Promise<Date> {
  const { toUtcDate } = await import("../../astrology/swisseph");
  return toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
}

function readCommon(flags: Flags, payload: InputPayload) {
  const rasiFrame = enumValue(stringOption(flags, payload, "rasi-frame", "rasiFrame"), RASI_FRAMES, "rasi-frame", flags) ?? "tropical";
  const variant = enumValue(stringOption(flags, payload, "variant", "variant"), ASHTAKAVARGA_VARIANT_NAMES, "variant", flags) ?? "bphs";
  return { rasiFrame, variant };
}

const row = (label: string, values: readonly (number | string)[]) => `  ${String(cliValue(label)).padEnd(9)}${values.map((v) => String(v).padStart(5)).join("")}`;

export async function cmdAstrologyAshtakavarga(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const { rasiFrame, variant } = readCommon(flags, payload);
  const showSodhana = booleanOption(flags, payload, "sodhana", "sodhana") === true;
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async () => {
    const { getAshtakavarga } = await import("../../astrology/jyotish/ashtakavarga");
    const date = await birthUtc(natal);
    const result = getAshtakavarga({ date, latitude: natal.latitude, longitude: natal.longitude, rasiFrame, variant, strictEphemeris: getFlagBool(flags, "strict-ephemeris") });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: { natal: natalEcho(natal), birthUtc: date.toISOString(), rasiFrame, variant } }, flags);
      return;
    }
    console.log(cliText("\nAshtakavarga ({0} rasis, {1} tables), bindus by sign\n", [rasiFrame, variant]));
    console.log(row("", SIGN_ABBREVIATIONS));
    for (const [planet, bav] of Object.entries(result.planets)) {
      const natalSign = result.positions[planet as keyof typeof result.positions];
      console.log(`${row(planet, bav.bindus.map((b, i) => (i === natalSign ? `*${b}` : b)))}  = ${bav.total}`);
    }
    console.log(`${row("sarva", result.sarva)}  = ${result.sarvaTotal}`);
    if (showSodhana) {
      console.log(cliText("\nAfter trikona and ekadhipatya sodhana\n"));
      for (const [planet, s] of Object.entries(result.sodhana)) console.log(row(planet, s.ekadhipatya));
    }
    console.log(cliText("\n  * natal sign of the planet. Lagna in {0}.", [cliValue(result.signs.lagna!.sign)]));
    console.log();
  });
}

export async function cmdAstrologyGochara(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const { rasiFrame, variant } = readCommon(flags, payload);
  const minPlanets = numberOption(flags, payload, "min-planets", "minPlanets");
  if (minPlanets !== undefined && (!Number.isInteger(minPlanets) || minPlanets < 2 || minPlanets > 6)) {
    exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [minPlanets, "min-planets", "2, 3, 4, 5, 6"]), flags);
  }
  const dateText = stringOption(flags, payload, "target-date", "targetDate");
  const timeText = stringOption(flags, payload, "target-time", "targetTime");
  const clock = timeText ? parseClock(timeText, "target-time", flags) : { hour: 12, minute: 0 };
  const now = new Date();
  const civil = dateText ? parseCivilDateInput(dateText, flags) : { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
  const target = civilToUtcDate(civil, clock.hour, clock.minute);
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async () => {
    const { getGochara } = await import("../../astrology/jyotish/gochara");
    const natalDate = await birthUtc(natal);
    const result = getGochara({
      natal: { date: natalDate, latitude: natal.latitude, longitude: natal.longitude },
      date: target,
      rasiFrame,
      variant,
      minPlanets,
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...result,
          input: {
            natal: natalEcho(natal),
            birthUtc: natalDate.toISOString(),
            target: target.toISOString(),
            targetSource: dateText ? "--target-date (UTC)" : "today UTC (pass --target-date for reproducible output)",
          },
        },
        flags
      );
      return;
    }
    console.log(cliText("\nGochara for {0} UTC from the natal Moon in {1} ({2} rasis)\n", [target.toISOString().slice(0, 16), cliValue(result.natalMoon.sign), rasiFrame]));
    for (const [planet, p] of Object.entries(result.planets)) {
      const detail = [
        p.obstructedBy.length ? cliText("obstructed by {0} in the {1}", [p.obstructedBy.map((b) => cliValue(b)).join(", "), p.vedhaHouse]) : "",
        p.result === "relieved" && p.reverseVedha ? cliText("relieved by {0} in the {1}", [p.reverseVedha.by.map((b) => cliValue(b)).join(", "), p.reverseVedha.house]) : "",
        p.bindus !== undefined ? cliText("{0} bindus ({1})", [p.bindus, cliText(p.grade!)]) : "",
        p.kaksha ? cliText("kaksha of {0}{1}", [cliValue(p.kaksha.lord), p.kaksha.contributed ? cliText(", with its bindu") : ""]) : "",
      ].filter(Boolean);
      console.log(
        cliText("  {0} {1} house {2}: {3}{4}", [
          cliValue(planet.padEnd(8)),
          String(cliValue(p.sign)).padEnd(11),
          String(p.house).padStart(2),
          cliText(p.result),
          detail.length ? ` (${detail.join("; ")})` : "",
        ])
      );
    }
    const c = result.counts;
    console.log(cliText("\n  Favourable {0}, obstructed {1}, relieved {2}, unfavourable {3}", [c.favorable, c.obstructed, c.relieved, c.unfavorable]));
    const lineups = result.fromThemselves.lineups;
    console.log(cliText("\nTransits from their own natal places (lineups of {0}+ with Mars, Jupiter or Saturn trigger)\n", [result.fromThemselves.minPlanets]));
    if (!lineups.length) console.log(cliText("  No two planets share a house from themselves."));
    for (const l of lineups) {
      const bindus = l.meanBindus !== undefined ? cliText(", mean {0} bindus", [l.meanBindus.toFixed(1)]) : "";
      console.log(cliText("  House {0}: {1}{2}{3}", [l.house, l.planets.map((p) => cliValue(p)).join(", "), bindus, l.triggered ? cliText(" (triggered)") : ""]));
    }
    console.log();
  });
}

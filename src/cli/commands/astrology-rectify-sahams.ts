import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { enumValue, numberOption, payloadValue, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import { parseCivilDateInput } from "../runtime/validation";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

/** "YYYY-MM-DD[THH:MM]:saham,..." or an array of { date, saham } in --input-json. */
function parseEvents(raw: unknown, flags: Flags, sahamIds: readonly string[]): { date: Date; saham: string }[] {
  const items: { date: string; saham: string }[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) items.push({ date: String((item as Record<string, unknown>)?.date ?? ""), saham: String((item as Record<string, unknown>)?.saham ?? "") });
  } else if (typeof raw === "string") {
    for (const part of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
      const i = part.lastIndexOf(":");
      items.push({ date: i > 0 ? part.slice(0, i) : part, saham: i > 0 ? part.slice(i + 1) : "" });
    }
  }
  if (items.length === 0) exitWithError("MISSING_ARGUMENT", cliText("Give at least one event with --events=YYYY-MM-DD:saham."), flags);
  return items.map(({ date, saham }) => {
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(date);
    if (!m) exitWithError("INVALID_DATE", cliText("Event date must be YYYY-MM-DD or YYYY-MM-DDTHH:MM (UTC), got \"{0}\".", [date]), flags);
    const civil = parseCivilDateInput(m![1], flags);
    const id = enumValue(saham.toLowerCase(), sahamIds, "events", flags)!;
    return { date: new Date(Date.UTC(civil.year, civil.month - 1, civil.day, m![2] ? Number(m![2]) : 12, m![3] ? Number(m![3]) : 0)), saham: id };
  });
}

export async function cmdAstrologyRectifySahams(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const offset = numberOption(flags, payload, "offset", "offset") ?? 5;
  if (!Number.isInteger(offset) || offset < 1 || offset > 30) {
    exitWithError("INVALID_ARGUMENT", cliText("--offset must be an integer number of minutes from 1 to 30, got \"{0}\".", [offset]), flags);
  }
  const firstPeriod = enumValue(stringOption(flags, payload, "first-period", "firstPeriod"), ["balance", "full"] as const, "first-period", flags) ?? "balance";
  const sahamCusps = enumValue(stringOption(flags, payload, "saham-cusps", "sahamCusps"), ["campanus", "sripati", "equal"] as const, "saham-cusps", flags) ?? "campanus";
  const returnTarget = enumValue(stringOption(flags, payload, "return-target", "returnTarget"), ["exact", "arcsecond"] as const, "return-target", flags) ?? "exact";
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { rectifyBySahams } = await import("../../astrology/jyotish/tajika-rectification");
    const { SAHAM_IDS } = await import("../../astrology/jyotish/tajika-sahams");
    const events = parseEvents(payloadValue(payload, "events") ?? stringOption(flags, payload, "events", "events"), flags, SAHAM_IDS);
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const result = rectifyBySahams({
      birth, latitude: natal.latitude, longitude: natal.longitude, events: events as never, offsetMinutes: offset,
      firstPeriod, sahamCusps, returnTarget, strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson({ ...result, input: { natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude }, birthUtc: birth.toISOString(), timeNotice: natal.timeNotice, offset, firstPeriod, sahamCusps, returnTarget } }, flags);
      return;
    }
    console.log(cliText("\nSaham rectification ({0} events, offsets -{1}..+{1} minutes)\n", [events.length, offset]));
    for (const row of result.rows) {
      const marks = row.events.map((e) => `${cliValue(e.maha)}/${cliValue(e.antar)}${e.mahaActivates ? "*" : ""}${e.antarActivates ? "+" : ""}`).join("  ");
      console.log(`  ${String(row.offsetMinutes > 0 ? `+${row.offsetMinutes}` : row.offsetMinutes).padStart(3)}  ${String(row.score).padStart(2)}  ${marks}`);
    }
    console.log(cliText("\n  * maha led by a D60 activator, + antar by a D45/D40 activator. Best offsets: {0}\n", [result.best.join(", ")]));
  });
}

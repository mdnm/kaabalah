import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import { exitWithError } from "../runtime/errors";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { booleanOption, enumValue, numberOption, payloadValue, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { parseSingleChartRequest, withSwissEph } from "./astrology";
import { parseDivisions } from "./astrology-extra";

export async function cmdAstrologyBhavas(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const signFrame = enumValue(stringOption(flags, payload, "sign-frame", "signFrame"), ["tropical", "lahiri"] as const, "sign-frame", flags) ?? "tropical";
  const nakshatraFrame = enumValue(stringOption(flags, payload, "nakshatra-frame", "nakshatraFrame"), ["dhruva", "lahiri"] as const, "nakshatra-frame", flags) ?? "dhruva";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "true";
  const cusps = enumValue(stringOption(flags, payload, "cusps", "cusps"), ["campanus", "sripati"] as const, "cusps", flags) ?? "campanus";
  const mercury = enumValue(stringOption(flags, payload, "mercury", "mercury"), ["majority", "bphs"] as const, "mercury", flags) ?? "majority";
  const d2 = enumValue(stringOption(flags, payload, "d2", "d2"), ["opposite", "parasari"] as const, "d2", flags) ?? "opposite";
  const d10 = enumValue(stringOption(flags, payload, "d10", "d10"), ["standard", "reverse-even", "parivritti"] as const, "d10", flags) ?? "reverse-even";
  const d24 = enumValue(stringOption(flags, payload, "d24", "d24"), ["standard", "reverse-even"] as const, "d24", flags) ?? "reverse-even";
  const d30 = enumValue(stringOption(flags, payload, "d30", "d30"), ["parasari", "equal"] as const, "d30", flags) ?? "equal";
  const from = numberOption(flags, payload, "from", "from") ?? 1;
  if (!Number.isInteger(from) || from < 1 || from > 12) {
    exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [from, "from", "1-12"]), flags);
  }
  const withMargins = booleanOption(flags, payload, "margins", "margins");
  const division = payloadValue(payload, "division");
  const divisions = parseDivisions(typeof division === "number" ? String(division) : stringOption(flags, payload, "division", "division") ?? "1", flags);
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);

  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const jyotish = await import("../../astrology/jyotish");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const r = jyotish.getBhavaReadoutChart({
      date: birth,
      latitude: natal.latitude,
      longitude: natal.longitude,
      frame: signFrame,
      nakshatraFrame,
      node,
      cusps,
      mercury,
      divisions,
      from,
      d2,
      d10,
      d24,
      d30,
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    const margins = withMargins
      ? jyotish.getVargaTimeMargins({ date: birth, latitude: natal.latitude, longitude: natal.longitude, divisions, frame: signFrame, cusps, d2, d10, d24, d30 })
      : undefined;
    ctx.throwIfInterrupted();

    if (isJsonMode(flags)) {
      outputJson(
        {
          ...r,
          ...(margins ? { margins } : {}),
          input: {
            natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude },
            birthUtc: birth.toISOString(),
            timeNotice: natal.timeNotice,
            signFrame, nakshatraFrame, node, cusps, mercury, divisions, from, d2, d10, d24, d30,
          },
        },
        flags
      );
      return;
    }

    console.log(cliText("\nBhava cusps: what reaches them (rasi, {0} signs, {1} cusps)\n", [signFrame, cusps]));
    for (const c of r.connections) {
      const joined = c.joined.map((j) => `${cliValue(j.body)} ${j.separation.toFixed(1)}°`).join(", ") || "-";
      const aspects = c.aspects.map((a) => `${cliValue(a.body)} ${a.virupas.toFixed(0)}`).join(", ") || "-";
      console.log(cliText("  {0} {1} {2} ({5} {6})  joined: {3}  aspects: {4}", [String(c.bhava).padStart(2), cliValue(c.sign), (c.longitude % 30).toFixed(2), joined, aspects, c.nakshatra!.name, c.nakshatra!.pada]));
    }
    for (const [i, v] of r.vargas.entries()) {
      console.log(cliText("\nD{0}, houses from bhava {1}; key bhava {2}\n", [v.division, r.from, v.keyBhavas.primary]));
      for (const [body, b] of Object.entries(v.bodies)) {
        const dignity = b.dignityVia ? `${cliValue(b.dignity)} (${cliValue(b.dignityVia)})` : cliValue(b.dignity);
        console.log(cliText("  {0} {1}, house {2}, {3}: {4} {5}", [cliValue(body), cliValue(b.sign), b.house, dignity, cliValue(b.effect), b.value]));
      }
      const margin = margins?.vargas[i];
      if (margin) {
        const seconds = (s: number | null) => (s === null ? `>${margins!.windowMinutes * 60}` : s.toFixed(0));
        console.log(cliText("  cusps hold for a birth {0} s earlier or {1} s later", [seconds(margin.secondsBefore), seconds(margin.secondsAfter)]));
      }
      console.log(cliText("  cusp lords: {0}", [v.bhavas.map((c) => `${c.bhava} ${cliValue(c.lord)}`).join(", ")]));
    }
    console.log();
  });
}

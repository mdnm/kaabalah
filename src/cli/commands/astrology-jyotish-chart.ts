import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { cliText } from "../runtime/language";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { enumValue, payloadValue, stringOption } from "../runtime/options";
import { exitWithError } from "../runtime/errors";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { parseSingleChartRequest, withSwissEph } from "./astrology";
import { parseDivisions } from "./astrology-extra";

/** One varga as a South or North Indian chart SVG. */
export async function cmdAstrologyJyotishChart(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const style = enumValue(stringOption(flags, payload, "style", "style"), ["south", "north"] as const, "style", flags) ?? "south";
  const theme = enumValue(stringOption(flags, payload, "theme", "theme"), ["light", "dark", "auto"] as const, "theme", flags) ?? "light";
  const signFrame = enumValue(stringOption(flags, payload, "sign-frame", "signFrame"), ["tropical", "lahiri"] as const, "sign-frame", flags) ?? "tropical";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "true";
  const cusps = enumValue(stringOption(flags, payload, "cusps", "cusps"), ["campanus", "sripati", "none"] as const, "cusps", flags) ?? "none";
  const background = stringOption(flags, payload, "background", "background") ?? "transparent";
  const output = stringOption(flags, payload, "output", "output");
  const raw = payloadValue(payload, "division");
  const divisions = parseDivisions(typeof raw === "number" ? String(raw) : stringOption(flags, payload, "division", "division") ?? "1", flags);
  if (divisions.length !== 1) exitWithError("INVALID_ARGUMENT", cliText("--division takes one division here."), flags);
  const [division] = divisions;
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);

  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const jyotish = await import("../../astrology/jyotish");
    const { generateJyotishChartSvg } = await import("../../visual");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const [varga] = jyotish.getBhavaReadoutChart({
      date: birth, latitude: natal.latitude, longitude: natal.longitude, frame: signFrame, node,
      cusps: cusps === "none" ? "campanus" : cusps, divisions: [division], strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    }).vargas;
    const title = stringOption(flags, payload, "title", "title") ?? `D${division} ${jyotish.VARGA_NAMES[division]}`;
    const svg = generateJyotishChartSvg(
      { division, placements: { ...varga.bodies, lagna: varga.bhavas[0] }, ...(cusps === "none" ? {} : { cusps: varga.bhavas }) },
      { style, theme, background, title }
    );
    ctx.throwIfInterrupted();
    const bytes = Buffer.byteLength(svg, "utf8");
    const echo = {
      bytes,
      input: {
        natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude },
        birthUtc: birth.toISOString(), timeNotice: natal.timeNotice, division, style, theme, signFrame, node, cusps, background, title,
      },
    };
    if (output) {
      const path = resolve(output);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, svg, "utf8");
      if (isJsonMode(flags)) outputJson({ outputPath: path, ...echo }, flags);
      else console.log(cliText("Wrote {0} ({1} bytes)", [path, bytes]));
      return;
    }
    if (isJsonMode(flags)) outputJson({ svg, ...echo }, flags);
    else process.stdout.write(`${svg}\n`);
  });
}

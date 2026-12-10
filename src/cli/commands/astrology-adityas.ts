import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES, PANCHANGA_FRAME_NAMES } from "../runtime/astro-names";
import { booleanOption, enumValue, numberOption, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

const LAJJITADI_RULE_NAMES = ["masters", "heart"] as const;

export async function cmdAstrologyAdityas(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), PANCHANGA_FRAME_NAMES, "frame", flags) ?? "tropical";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "mean";
  const schemeRaw = stringOption(flags, payload, "karaka-scheme", "karakaScheme");
  const karakaScheme = Number(enumValue(schemeRaw, ["7", "8"] as const, "karaka-scheme", flags) ?? "7") as 7 | 8;
  const withStructure = booleanOption(flags, payload, "structure", "structure") === true;
  const withForces = booleanOption(flags, payload, "forces", "forces") === true;
  const lajjitadiRules = enumValue(stringOption(flags, payload, "lajjitadi-rules", "lajjitadiRules"), LAJJITADI_RULE_NAMES, "lajjitadi-rules", flags) ?? "masters";
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { getAdityaChart, getAdityaForces, getAdityaLajjitadi, getAdityaRasiStructure, getLagnaAditya } = await import("../../astrology/jyotish/adityas");
    const date = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const strictEphemeris = getFlagBool(flags, "strict-ephemeris");
    const chart = getAdityaChart({ date, latitude: natal.latitude, longitude: natal.longitude, frame, node, karakaScheme, strictEphemeris });
    const lagnaAditya = getLagnaAditya(chart);
    // The forces carry each planet's weighted Lajjitaadi states (Shad Bala); none for Dhruva.
    const weighted = withForces ? getAdityaLajjitadi(chart, lajjitadiRules) : undefined;
    const weightedLajjitadi = weighted && !weighted.fallback ? weighted.lajjitadi : undefined;
    const structures = withStructure ? chart.bySign.map((g) => getAdityaRasiStructure(g.number)) : undefined;
    const forces = withForces ? getAdityaForces(chart.longitudes, { lajjitadi: weightedLajjitadi }) : undefined;
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...chart,
          lagnaAditya,
          ...(structures ? { structures } : {}),
          ...(forces ? { forces } : {}),
          input: { natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude }, birthUtc: date.toISOString(), frame, node, karakaScheme, ...(weightedLajjitadi ? { lajjitadiRules } : {}) },
        },
        flags
      );
      return;
    }
    console.log(cliText("\nAditya circle ({0} signs, {1} node)\n", [frame, node]));
    for (const [body, p] of Object.entries(chart.bodies)) {
      const deg = Math.floor(p.degreeInSign);
      const min = Math.floor((p.degreeInSign - deg) * 60);
      console.log(
        cliText("  {0} {1} {2}  {3}, Rishi {4}", [
          String(cliValue(body)).padEnd(9),
          String(cliValue(p.sign)).padEnd(12),
          `${String(deg).padStart(2)}°${String(min).padStart(2, "0")}'`,
          p.aditya.name,
          p.rishi.name,
        ])
      );
    }
    const lagnaBodies = lagnaAditya.bodies.length ? lagnaAditya.bodies.map((b) => cliValue(b)).join(", ") : "-";
    console.log(cliText("\n  Lagna Aditya: {0}, Rishi {1} ({2}); bodies there: {3}", [lagnaAditya.aditya.name, lagnaAditya.rishi.name, cliValue(lagnaAditya.sign), lagnaBodies]));
    console.log(cliText("  Lagna lord {0} in {1}: {2}, Rishi {3}", [cliValue(lagnaAditya.lagnaLord.planet), cliValue(lagnaAditya.lagnaLord.sign), lagnaAditya.lagnaLord.aditya.name, lagnaAditya.lagnaLord.rishi.name]));
    console.log(cliText("\n  Sharing an Aditya:"));
    for (const g of chart.bySign.filter((x) => x.bodies.length > 1)) {
      console.log(`  ${g.aditya.name.padEnd(12)} ${g.bodies.map((b) => cliValue(b)).join(", ")}`);
    }
    if (structures) {
      console.log(cliText("\nRasi structure of the occupied Adityas (the n-th Aditya reads the n-th rasi from Aries)\n"));
      const sign = (s: { sign: string; house: number } | null) => (s ? `${cliValue(s.sign)} (${s.house})` : "-");
      const dignity = (g: NonNullable<(typeof structures)[number]["exalted"]>) =>
        cliText("{0}, {1} from its mulatrikona, own {2}", [cliValue(g.planet), g.mulatrikona.housesToRasi, g.own.map((o) => o.house).join(", ")]);
      for (const st of structures) {
        console.log(cliText("  {0} reads {1}: lord {2}, other rasi {3}, exalted in {4}, debilitated in {5}", [st.aditya.name, cliValue(st.rasi.sign), cliValue(st.lord), sign(st.lordOtherSign), sign(st.lordExaltation), sign(st.lordDebilitation)]));
        if (st.exalted) console.log(cliText("    exalted here: {0}", [dignity(st.exalted)]));
        if (st.debilitated) console.log(cliText("    debilitated here: {0}", [dignity(st.debilitated)]));
      }
    }
    if (forces) {
      console.log(cliText("\nForces of the beings (hora: Aditya or Naga; trimsamsa: Gandharva, Rakshasa, Rishi, Yaksha, Apsara)\n"));
      for (const [body, f] of Object.entries(forces.bodies)) {
        if (!f) continue;
        const states = f.lajjitadi ? `  [${f.lajjitadi.states.join(", ") || "-"}]` : "";
        console.log(cliText("  {0} {1} / {2} ({3}-{4}){5}", [String(cliValue(body)).padEnd(9), f.hora.being.padEnd(7), f.trimsamsa.being.padEnd(9), f.trimsamsa.from, f.trimsamsa.to, states]));
      }
      const list = (layer: Record<string, string[]>) =>
        Object.entries(layer).map(([being, planets]) => `${being} ${planets.length ? planets.map((p) => cliValue(p)).join(", ") : "-"}`).join("; ");
      console.log(cliText("\n  Hora: {0}", [list(forces.hora)]));
      console.log(cliText("  Trimsamsa: {0}", [list(forces.trimsamsa)]));
      console.log(cliText("  Strongest: {0} (hora), {1} (trimsamsa)", [forces.strongest.hora.join(", ") || "-", forces.strongest.trimsamsa.join(", ") || "-"]));
    }
    console.log();
  });
}

export async function cmdAstrologyLunarNewYear(flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const year = numberOption(flags, payload, "year", "year") ?? new Date().getUTCFullYear();
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    exitWithError("INVALID_DATE", cliText("Lunar new year must be an integer year from 1 to 9999."), flags);
  }
  const latitude = numberOption(flags, payload, "lat", "lat");
  const longitude = numberOption(flags, payload, "lon", "lon");
  if ((latitude === undefined) !== (longitude === undefined)) {
    exitWithError("MISSING_ARGUMENT", cliText("Provide both --lat and --lon."), flags);
  }
  if ((latitude !== undefined && Math.abs(latitude) > 90) || (longitude !== undefined && Math.abs(longitude) > 180)) {
    exitWithError("INVALID_ARGUMENT", cliText("Latitude must be within ±90 and longitude within ±180."), flags);
  }
  await withSwissEph(flags, ctx, async (astro) => {
    const basis = enumValue(stringOption(flags, payload, "basis", "basis"), astro.LUNAR_NEW_YEAR_BASES, "basis", flags);
    const strictEphemeris = getFlagBool(flags, "strict-ephemeris");
    const result = astro.getAdityaLunarNewYear(year, { basis, strictEphemeris });
    const chart = latitude === undefined || longitude === undefined ? undefined : await astro.getBirthChart({
      date: result.conjunctionUtc,
      latitude,
      longitude,
      timeZoneSettings: { treatAsUTC: true },
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson({ ...result, ...(chart ? { chart } : {}) }, flags);
      return;
    }
    console.log(cliText("New moon {0}. Solar ingress {1}.", [result.conjunctionUtc.toISOString(), result.solarIngressUtc.toISOString()]));
    if (chart) console.log(JSON.stringify(chart, null, 2));
  });
}

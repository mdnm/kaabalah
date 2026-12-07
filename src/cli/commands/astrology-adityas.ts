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

const HEALTH_NAMES = ["states", "net", "none"] as const;

export async function cmdAstrologyAdityas(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), PANCHANGA_FRAME_NAMES, "frame", flags) ?? "tropical";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "mean";
  const schemeRaw = stringOption(flags, payload, "karaka-scheme", "karakaScheme");
  const karakaScheme = Number(enumValue(schemeRaw, ["7", "8"] as const, "karaka-scheme", flags) ?? "7") as 7 | 8;
  const main = booleanOption(flags, payload, "main-aditya", "mainAditya") === true;
  const withStructure = booleanOption(flags, payload, "structure", "structure") === true;
  const withForces = booleanOption(flags, payload, "forces", "forces") === true;
  const health = enumValue(stringOption(flags, payload, "health", "health"), HEALTH_NAMES, "health", flags) ?? "states";
  const special = numberOption(flags, payload, "special-weight", "specialWeight");
  if (special !== undefined && !(Number.isFinite(special) && special >= 0)) {
    exitWithError("INVALID_ARGUMENT", cliText("--special-weight must be a non-negative number."), flags);
  }
  if (health === "net" && frame === "dhruva") {
    exitWithError("INVALID_ARGUMENT", cliText("--health=net needs --frame=tropical or --frame=lahiri (Shad Bala has no Dhruva frame)."), flags);
  }
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { getAdityaChart, getAdityaForces, getAdityaRasiStructure, getMainAditya } = await import("../../astrology/jyotish/adityas");
    const date = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const strictEphemeris = getFlagBool(flags, "strict-ephemeris");
    const chart = getAdityaChart({ date, latitude: natal.latitude, longitude: natal.longitude, frame, node, karakaScheme, strictEphemeris });
    let mainAditya: ReturnType<typeof getMainAditya> | undefined;
    if (main) {
      let lajjitadi;
      if (health === "net") {
        const { getAvasthas } = await import("../../astrology/jyotish/avastha-chart");
        lajjitadi = getAvasthas({ date, latitude: natal.latitude, longitude: natal.longitude, frame: frame as "tropical" | "lahiri", node, mode: "weighted", strictEphemeris }).lajjitadi;
      }
      mainAditya = getMainAditya(chart, { health, lajjitadi, weights: special !== undefined ? { special } : undefined });
    }
    const structures = withStructure ? chart.bySign.map((g) => getAdityaRasiStructure(g.number)) : undefined;
    let forces: ReturnType<typeof getAdityaForces> | undefined;
    if (withForces) {
      let lajjitadi;
      if (frame !== "dhruva") {
        const { getAvasthas } = await import("../../astrology/jyotish/avastha-chart");
        lajjitadi = getAvasthas({ date, latitude: natal.latitude, longitude: natal.longitude, frame, node, mode: "weighted", strictEphemeris }).lajjitadi;
      }
      forces = getAdityaForces(chart.longitudes, { lajjitadi });
    }
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...chart,
          ...(mainAditya ? { mainAditya } : {}),
          ...(structures ? { structures } : {}),
          ...(forces ? { forces } : {}),
          input: { natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude }, birthUtc: date.toISOString(), frame, node, karakaScheme },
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
    if (mainAditya) {
      console.log(cliText("\nMain Aditya (heuristic; Atmakaraka {0}): {1}{2}\n", [cliValue(chart.atmakaraka), mainAditya.main.aditya.name, mainAditya.tied ? cliText(" (tied)") : ""]));
      for (const e of mainAditya.ranking) {
        const healthText = e.health !== undefined ? cliText(", health {0}", [Number.isInteger(e.health) ? e.health : e.health.toFixed(1)]) : "";
        console.log(cliText("  {0} {1} planets {2}, score {3}{4}: {5}", [e.aditya.name.padEnd(12), String(cliValue(e.sign)).padEnd(12), e.count, e.weightedScore, healthText, e.planets.map((p) => cliValue(p)).join(", ")]));
      }
      if (mainAditya.nodesCounted.length) {
        console.log(cliText("\n  Nodes counted: {0}", [mainAditya.nodesCounted.map((n) => `${cliValue(n.node)} (${n.shames.map((p) => cliValue(p)).join(", ")})`).join("; ")]));
      }
    }
    console.log();
  });
}

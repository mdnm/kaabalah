import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES, PANCHANGA_FRAME_NAMES } from "../runtime/astro-names";
import { booleanOption, enumValue, numberOption, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import { parseSingleChartRequest, parseTwoChartCommand, withSwissEph } from "./astrology";
import { chartPairPayload } from "./astrology-strength";

const LAJJITADI_RULE_NAMES = ["masters", "heart"] as const;
const ENEMY_WATER_SIGN_NAMES = ["kshudhita", "trishita"] as const;

type ElementsResult = import("../../astrology/jyotish/adityas").AdityaElements;

/** "fire jupiter+; earth moon+; ..." for the human-readable output. */
function elementLine(elements: ElementsResult, mark: (works: boolean | null) => string): string {
  return (["fire", "earth", "air", "water"] as const)
    .map((e) => `${cliValue(e)} ${elements.elements[e].planets.map((p) => `${cliValue(p.planet)}${mark(p.works)}`).join(", ") || "-"}`)
    .join("; ");
}

/** Element compatibility of two Aditya charts (circle frame by default), with each chart's elements and planet groups. */
export async function cmdAstrologyAdityasCompatibility(flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), ["aditya", "tropical", "lahiri"] as const, "frame", flags) ?? "aditya";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "mean";
  const lajjitadiRules = enumValue(stringOption(flags, payload, "lajjitadi-rules", "lajjitadiRules"), LAJJITADI_RULE_NAMES, "lajjitadi-rules", flags) ?? "masters";
  const enemyWaterSign = enumValue(stringOption(flags, payload, "enemy-water-sign", "enemyWaterSign"), ENEMY_WATER_SIGN_NAMES, "enemy-water-sign", flags) ?? "kshudhita";
  const { chartAInput, chartBInput, astroModule, releaseSwissEphCleanup } = await parseTwoChartCommand(flags, chartPairPayload(flags, payload), "astrology:adityas-compatibility", ctx);
  try {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { getAdityaChart, getAdityaElementCompatibility, getAdityaElements, getAdityaLajjitadi, getAdityaPlanetGroups } = await import("../../astrology/jyotish/adityas");
    const strictEphemeris = getFlagBool(flags, "strict-ephemeris");
    const side = async (c: typeof chartAInput) => {
      const date = await toUtcDate(c.birthDate, c.latitude, c.longitude, c.timeZoneSettings as never);
      const chart = getAdityaChart({ date, latitude: c.latitude, longitude: c.longitude, frame, node, strictEphemeris });
      const { lajjitadi } = getAdityaLajjitadi(chart, lajjitadiRules, { enemyWaterSign });
      return {
        date,
        elements: getAdityaElements(chart.longitudes, { lajjitadi }),
        groups: getAdityaPlanetGroups(lajjitadi, { longitudes: chart.longitudes }),
        bySign: chart.bySign,
        ephemerisUsage: chart.ephemerisUsage,
      };
    };
    const A = await side(chartAInput);
    const B = await side(chartBInput);
    const compatibility = getAdityaElementCompatibility(A.elements, B.elements);
    ctx.throwIfInterrupted();
    const input = {
      A: { date: chartAInput.dateStr, time: chartAInput.timeStr, lat: chartAInput.latitude, lon: chartAInput.longitude, birthUtc: A.date.toISOString() },
      B: { date: chartBInput.dateStr, time: chartBInput.timeStr, lat: chartBInput.latitude, lon: chartBInput.longitude, birthUtc: B.date.toISOString() },
      frame,
      node,
      lajjitadiRules,
      enemyWaterSign,
    };
    if (isJsonMode(flags)) {
      const { date: _a, ...a } = A;
      const { date: _b, ...b } = B;
      outputJson({ compatibility, A: a, B: b, input }, flags);
      return;
    }
    const mark = (works: boolean | null) => (works === true ? "+" : works === false ? "-" : "?");
    const list = (els: readonly string[]) => (els.length ? els.map((e) => cliValue(e)).join(", ") : "-");
    console.log(cliText("\nAditya element compatibility ({0} signs)\n", [frame]));
    console.log(cliText("  A: {0}", [elementLine(A.elements, mark)]));
    console.log(cliText("  B: {0}", [elementLine(B.elements, mark)]));
    console.log(cliText("\n  A supplies to B: {0} (unreliable: {1})", [list(compatibility.supplies.aToB), list(compatibility.unreliableSupply.aToB)]));
    console.log(cliText("  B supplies to A: {0} (unreliable: {1})", [list(compatibility.supplies.bToA), list(compatibility.unreliableSupply.bToA)]));
    const j = compatibility.jupiter;
    console.log(cliText("  Jupiters: A {0}, B {1}; same rasi {2}, same element {3}", [j.a ? `${cliValue(j.a.rasi.sign)}${mark(j.a.works)}` : "-", j.b ? `${cliValue(j.b.rasi.sign)}${mark(j.b.works)}` : "-", String(j.sameRasi), String(j.sameElement)]));
    console.log();
  } catch (err) {
    ctx.throwIfInterrupted();
    throw err;
  } finally {
    releaseSwissEphCleanup();
    astroModule.closeSwissEph();
  }
}

export async function cmdAstrologyAdityas(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), [...PANCHANGA_FRAME_NAMES, "aditya"] as const, "frame", flags) ?? "aditya";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "mean";
  const schemeRaw = stringOption(flags, payload, "karaka-scheme", "karakaScheme");
  const karakaScheme = Number(enumValue(schemeRaw, ["7", "8"] as const, "karaka-scheme", flags) ?? "7") as 7 | 8;
  const withStructure = booleanOption(flags, payload, "structure", "structure") === true;
  const withForces = booleanOption(flags, payload, "forces", "forces") === true;
  const lajjitadiRules = enumValue(stringOption(flags, payload, "lajjitadi-rules", "lajjitadiRules"), LAJJITADI_RULE_NAMES, "lajjitadi-rules", flags) ?? "masters";
  const enemyWaterSign = enumValue(stringOption(flags, payload, "enemy-water-sign", "enemyWaterSign"), ENEMY_WATER_SIGN_NAMES, "enemy-water-sign", flags) ?? "kshudhita";
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { getAdityaChart, getAdityaElements, getAdityaForces, getAdityaLajjitadi, getAdityaPlanetGroups, getAdityaRasiStructure, getLagnaAditya } = await import("../../astrology/jyotish/adityas");
    const date = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const strictEphemeris = getFlagBool(flags, "strict-ephemeris");
    const chart = getAdityaChart({ date, latitude: natal.latitude, longitude: natal.longitude, frame, node, karakaScheme, strictEphemeris });
    // The forces carry each planet's weighted Lajjitaadi states (Shad Bala); none for Dhruva.
    const weighted = withForces ? getAdityaLajjitadi(chart, lajjitadiRules, { enemyWaterSign }) : undefined;
    const weightedLajjitadi = weighted && !weighted.fallback ? weighted.lajjitadi : undefined;
    const lagnaAditya = getLagnaAditya(chart, weightedLajjitadi);
    const structures = withStructure ? chart.bySign.map((g) => getAdityaRasiStructure(g.number)) : undefined;
    const forces = withForces ? getAdityaForces(chart.longitudes, { frame, lajjitadi: weightedLajjitadi }) : undefined;
    const groups = weightedLajjitadi ? getAdityaPlanetGroups(weightedLajjitadi, { longitudes: chart.longitudes }) : undefined;
    const elements = withForces ? getAdityaElements(chart.longitudes, { lajjitadi: weightedLajjitadi }) : undefined;
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...chart,
          lagnaAditya,
          ...(structures ? { structures } : {}),
          ...(forces ? { forces } : {}),
          ...(groups ? { groups } : {}),
          ...(elements ? { elements } : {}),
          input: { natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude }, birthUtc: date.toISOString(), frame, node, karakaScheme, ...(weightedLajjitadi ? { lajjitadiRules, enemyWaterSign } : {}) },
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
    const strongestNames = chart.strongest.strongest.map((e) => `${e.aditya.name} (${e.grahas.map((g) => cliValue(g)).join(", ")})`).join("; ") || "-";
    console.log(cliText("  Strongest Aditya: {0}; decided by {1}", [strongestNames, chart.strongest.decidedBy ?? "-"]));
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
      const mark = (works: boolean | null) => (works === true ? "+" : works === false ? "-" : "?");
      console.log(cliText("\n  Lagna judges: {0} ({1} of 3 work)", [lagnaAditya.judges.map((j) => `${j.role} ${cliValue(j.planet)} ${mark(j.works)}`).join(", "), lagnaAditya.working]));
      console.log(cliText("\n  Houses lit (counted from each portion's own rasi; + works, - does not, ? no verdict):"));
      for (const h of forces.houses) {
        console.log(`  ${String(h.house).padStart(2)}: ${h.lights.map((l) => `${cliValue(l.body)}${mark(l.works)}`).join(", ") || "-"}`);
      }
      if (elements) {
        console.log(cliText("\n  Elements: {0}", [elementLine(elements, mark)]));
      }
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

import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { booleanOption, enumValue, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

export async function cmdAstrologyPlanetSummary(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const signFrame = enumValue(stringOption(flags, payload, "sign-frame", "signFrame"), ["tropical", "lahiri"] as const, "sign-frame", flags) ?? "tropical";
  const nakshatraFrame = enumValue(stringOption(flags, payload, "nakshatra-frame", "nakshatraFrame"), ["dhruva", "lahiri"] as const, "nakshatra-frame", flags) ?? "dhruva";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "true";
  const cusps = enumValue(stringOption(flags, payload, "cusps", "cusps"), ["campanus", "sripati", "none"] as const, "cusps", flags) ?? "campanus";
  const mercury = enumValue(stringOption(flags, payload, "mercury", "mercury"), ["majority", "bphs"] as const, "mercury", flags) ?? "majority";
  const untimed = booleanOption(flags, payload, "untimed", "untimed");
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);

  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const jyotish = await import("../../astrology/jyotish");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const r = jyotish.getPlanetSummaryChart({
      date: birth,
      latitude: natal.latitude,
      longitude: natal.longitude,
      frame: signFrame,
      nakshatraFrame,
      node,
      cusps,
      mercury,
      timed: !untimed,
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    ctx.throwIfInterrupted();

    if (isJsonMode(flags)) {
      outputJson(
        {
          ...r,
          input: {
            natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude },
            birthUtc: birth.toISOString(),
            timeNotice: natal.timeNotice,
            signFrame,
            nakshatraFrame,
            node,
            cusps,
            mercury,
            untimed,
          },
        },
        flags
      );
      return;
    }

    const list = (xs: readonly (string | number)[]) => (xs.length ? xs.map((x) => cliValue(String(x))).join(", ") : "-");
    console.log(cliText("\nPlanets ({0} signs, {1} nakshatras)\n", [signFrame, nakshatraFrame]));
    if (r.lagna) console.log(cliText("  lagna {0} {1}", [cliValue(r.lagna.sign), (r.lagna.longitude % 30).toFixed(2)]));
    for (const p of r.planets) {
      const house = p.house === null ? "-" : `${p.house} (${cliValue(p.houseGroup!)})`;
      const phase = p.moonPhase ? `, ${cliValue(p.moonPhase.quarter)}` : "";
      const dignity = p.dignity === null ? "-" : p.dignityVia ? `${cliValue(p.dignity)} (${cliValue(p.dignityVia)})` : cliValue(p.dignity);
      console.log(
        cliText("  {0} {1} {2}, house {3}, {4}{5}, {6}", [cliValue(p.body), cliValue(p.sign), p.degree.toFixed(2), house, cliValue(p.nature), phase, dignity])
      );
      if (p.combustion?.nashta) console.log(cliText("      combust: {0} degrees from the Sun (orb {1})", [p.combustion.separation.toFixed(1), p.combustion.orb]));
      console.log(
        cliText("      joined: {0}  aspected by: {1}  friends: {2}  enemies: {3}  cusps: {4}", [
          list(p.joined.map((c) => c.body)),
          list(p.aspectedBy.map((c) => c.body)),
          list(p.friends),
          list(p.enemies),
          list(p.cusps),
        ])
      );
      if (p.nakshatra) console.log(cliText("      nakshatra: {0} pada {1}, lord {2}", [p.nakshatra.name, p.nakshatra.pada, cliValue(p.nakshatra.lord)]));
    }
    if (r.sharedNakshatraLords.length) {
      console.log(cliText("\n  shared nakshatra lords: {0}", [r.sharedNakshatraLords.map((g) => `${cliValue(g.lord)} (${list(g.bodies)})`).join("; ")]));
    }
    console.log();
  });
}

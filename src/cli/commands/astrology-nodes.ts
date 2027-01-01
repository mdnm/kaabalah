import { cliText } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { booleanOption, enumValue, numberOption, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

const VARGAS = ["1", "2", "3", "4", "7", "9", "10", "12", "16", "20", "24", "27", "30", "40", "45", "60"] as const;

export async function cmdAstrologyNodes(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const signFrame = enumValue(stringOption(flags, payload, "sign-frame", "signFrame"), ["tropical", "lahiri"] as const, "sign-frame", flags) ?? "tropical";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "true";
  const cusps = enumValue(stringOption(flags, payload, "cusps", "cusps"), ["campanus", "sripati", "none"] as const, "cusps", flags) ?? "campanus";
  const aspects = enumValue(stringOption(flags, payload, "aspects", "aspects"), ["rasi", "graha"] as const, "aspects", flags) ?? "rasi";
  const vargaRaw = numberOption(flags, payload, "varga", "varga");
  const varga = Number(enumValue(vargaRaw === undefined ? undefined : String(vargaRaw), VARGAS, "varga", flags) ?? "1");
  const karakaSchemeRaw = numberOption(flags, payload, "karaka-scheme", "karakaScheme");
  const karakaScheme = Number(enumValue(karakaSchemeRaw === undefined ? undefined : String(karakaSchemeRaw), ["7", "8"] as const, "karaka-scheme", flags) ?? "7") as 7 | 8;
  const lajjitadi = !booleanOption(flags, payload, "no-lajjitadi", "noLajjitadi");
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);

  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const jyotish = await import("../../astrology/jyotish");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const r = jyotish.getNodeReadout({
      date: birth,
      latitude: natal.latitude,
      longitude: natal.longitude,
      frame: signFrame,
      node,
      varga: varga as never,
      cusps,
      aspects,
      karakaScheme,
      lajjitadi,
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
            node,
            varga,
            cusps,
            aspects,
            karakaScheme,
            lajjitadi,
          },
        },
        flags
      );
      return;
    }

    const list = (xs: readonly (string | number)[]) => (xs.length ? xs.map((x) => cliValue(String(x))).join(", ") : "-");
    console.log(cliText("\nRahu and Ketu (D{0}, {1} signs)\n", [varga, signFrame]));
    for (const n of [r.rahu, r.ketu]) {
      console.log(
        cliText("  {0} ({1}) house {2}, cusps {3}; lord {4} in house {5}, {6} from the node ({7})", [
          cliValue(n.node),
          cliValue(n.role),
          n.placement.house,
          list(n.cusps),
          cliValue(n.lord.body),
          n.lordFromLagna.house,
          n.lordFromNode.house,
          cliValue(n.lordFromNode.meaning),
        ])
      );
      console.log(cliText("      joined: {0}  4th/10th: {1}", [list(n.joined.map((j) => j.body)), list(n.balancing.flatMap((b) => b.bodies))]));
      console.log(cliText("      key sub-periods: {0}", [n.importantSubPeriods.map((s) => `${cliValue(s.lord)} (${list(s.reasons)})`).join("; ")]));
      console.log(cliText("      vargas: {0}", [list(n.vargas.filter((v) => v.primary).map((v) => `D${v.varga}`))]));
    }
    console.log(cliText("\n  emphasis: {0} ({1}); harmony: {2}", [cliValue(r.emphasis), list(r.emphasisReasons), list(r.harmony)]));
    const { halves, approach } = r;
    console.log(
      cliText("  within 90 degrees of Rahu: {0}; of Ketu: {1}; leaning {2}; 60 to 120 degrees from both: {3}", [
        list(halves.rahu),
        list(halves.ketu),
        cliValue(halves.leaning),
        list(halves.between),
      ])
    );
    console.log(cliText("  Rahu moves towards: {0}; Ketu moves towards: {1}; leaning {2}", [list(approach.rahu), list(approach.ketu), cliValue(approach.leaning)]));
    if (r.lajjitadiNotice) console.log(cliText("  Lajjitaadi not computed: {0}", [r.lajjitadiNotice]));
    console.log();
  });
}

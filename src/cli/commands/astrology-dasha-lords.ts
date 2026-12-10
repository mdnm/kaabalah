import { cliText, currentCliLanguage } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { booleanOption, enumValue, numberOption, payloadValue, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import { parseSingleChartRequest, withSwissEph } from "./astrology";
import { parseDashaClockOptions, parseDates } from "./astrology-dashas";

const LORDS = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const;
const DEPTHS = ["1", "2", "3", "4", "5"] as const;
const VARGAS = ["1", "2", "3", "4", "7", "9", "10", "12", "16", "20", "24", "27", "30", "40", "45", "60"] as const;

function parseLords(raw: unknown, flags: Flags): (typeof LORDS)[number][] | undefined {
  if (raw === undefined) return undefined;
  const items = (Array.isArray(raw) ? raw.map(String) : String(raw).split(",")).map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (items.length === 0 || items.length > 5) {
    exitWithError("INVALID_ARGUMENT", cliText("--lords takes 1 to 5 dasha lords (maha first), got {0}.", [items.length]), flags);
  }
  for (const item of items) {
    if (!(LORDS as readonly string[]).includes(item)) {
      exitWithError("INVALID_ARGUMENT", cliText("Unknown dasha lord \"{0}\". Use one of: {1}.", [item, LORDS.join(", ")]), flags);
    }
  }
  return items as (typeof LORDS)[number][];
}

export async function cmdAstrologyDashaLords(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const signFrame = enumValue(stringOption(flags, payload, "sign-frame", "signFrame"), ["tropical", "lahiri"] as const, "sign-frame", flags) ?? "tropical";
  const nakshatraFrame = enumValue(stringOption(flags, payload, "frame", "frame"), ["dhruva", "lahiri"] as const, "frame", flags) ?? "dhruva";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "mean";
  const cusps = enumValue(stringOption(flags, payload, "cusps", "cusps"), ["campanus", "sripati", "none"] as const, "cusps", flags) ?? "campanus";
  const aspects = enumValue(stringOption(flags, payload, "aspects", "aspects"), ["rasi", "graha"] as const, "aspects", flags) ?? "rasi";
  const vargaRaw = numberOption(flags, payload, "varga", "varga");
  const varga = Number(enumValue(vargaRaw === undefined ? undefined : String(vargaRaw), VARGAS, "varga", flags) ?? "1");
  const depthRaw = numberOption(flags, payload, "depth", "depth");
  const depth = Number(enumValue(depthRaw === undefined ? undefined : String(depthRaw), DEPTHS, "depth", flags) ?? "3") as 1 | 2 | 3 | 4 | 5;
  const withMudda = !booleanOption(flags, payload, "no-mudda", "noMudda");
  const firstPeriod = enumValue(stringOption(flags, payload, "first-period", "firstPeriod"), ["balance", "full"] as const, "first-period", flags) ?? "balance";
  const withYogini = !booleanOption(flags, payload, "no-yogini", "noYogini");
  const withTexts = booleanOption(flags, payload, "texts", "texts");
  const clock = parseDashaClockOptions(flags, payload);
  const rankAntars = booleanOption(flags, payload, "rank-antars", "rankAntars");
  const sunAfflictsMercury = booleanOption(flags, payload, "sun-afflicts-mercury", "sunAfflictsMercury");
  const textsVargaRaw = numberOption(flags, payload, "texts-varga", "textsVarga");
  const textsVarga = Number(enumValue(textsVargaRaw === undefined ? undefined : String(textsVargaRaw), VARGAS, "texts-varga", flags) ?? "1");
  const relationships = enumValue(stringOption(flags, payload, "friendship", "friendship"), ["natural", "compound"] as const, "friendship", flags) ?? "natural";
  const nodeDignity = enumValue(stringOption(flags, payload, "node-dignity", "nodeDignity"), ["sign-lord", "bphs"] as const, "node-dignity", flags) ?? "sign-lord";
  const strength = enumValue(stringOption(flags, payload, "strength", "strength"), ["dignity", "shadbala"] as const, "strength", flags) ?? "dignity";
  const karakaSchemeRaw = numberOption(flags, payload, "karaka-scheme", "karakaScheme");
  const karakaScheme = Number(enumValue(karakaSchemeRaw === undefined ? undefined : String(karakaSchemeRaw), ["7", "8"] as const, "karaka-scheme", flags) ?? "7") as 7 | 8;
  const chain = parseLords(payloadValue(payload, "lords") ?? stringOption(flags, payload, "lords", "lords"), flags);
  const on = parseDates(payloadValue(payload, "on") ?? stringOption(flags, payload, "on", "on"), "on", flags);
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);

  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const jyotish = await import("../../astrology/jyotish");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    if (on && on.some((d) => d < birth)) exitWithError("INVALID_DATE", cliText("Every --on date must fall after the birth."), flags);
    const r = jyotish.getDashaLordReadouts({
      date: birth,
      latitude: natal.latitude,
      longitude: natal.longitude,
      frame: signFrame,
      node,
      varga: varga as never,
      cusps,
      aspects,
      chain,
      on,
      depth,
      mudda: withMudda,
      muddaFirstPeriod: firstPeriod,
      yogini: withYogini,
      karakaScheme,
      nakshatraFrame,
      ...clock,
      relationships,
      nodeDignity,
      strength,
      rankAntars,
      sunAfflictsMercury,
      textsVarga: textsVarga as never,
      texts: withTexts,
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
            dashaFrom: clock.dashaFrom,
            ...(clock.dashaYear ? { dashaYear: clock.dashaYear } : {}),
            ...(clock.yearLengthDays ? { yearLengthDays: clock.yearLengthDays } : {}),
            node,
            varga,
            cusps,
            aspects,
            depth,
            mudda: withMudda,
            ...(withMudda ? { firstPeriod } : {}),
            yogini: withYogini,
            karakaScheme,
            texts: withTexts,
            friendship: relationships,
            rankAntars,
            textsVarga,
            sunAfflictsMercury,
            nodeDignity,
            strength,
            ...(chain ? { lords: chain } : {}),
            dates: "UTC; a bare date is 12:00 UTC",
          },
        },
        flags
      );
      return;
    }

    const list = (xs: readonly (string | number)[]) => (xs.length ? xs.map((x) => cliValue(String(x))).join(", ") : "-");
    console.log(cliText("\nDasha lords (D{0}, {1} signs, {2} aspects)\n", [varga, signFrame, aspects]));
    for (const lord of LORDS) {
      const x = r.lords[lord];
      console.log(
        cliText("  {0} house {1} [{2}]  rules {3}  agenda {4}", [
          String(cliValue(lord)).padEnd(8),
          x.placement.house,
          list(x.placement.qualities),
          list(x.rules),
          list(x.coreHouses),
        ])
      );
      if (x.condition) {
        console.log(cliText("      welfaring: {0}  lost: {1}", [list(x.welfaring), list(x.lost)]));
      }
    }
    const printChain = (title: string, c: (typeof r)["chain"]) => {
      if (!c) return;
      console.log(`\n  ${title}`);
      for (const rel of c.relations) {
        console.log(
          cliText("    {0} from {1}: house {2}, rules {3} from it", [
            cliValue(rel.lower),
            cliValue(rel.upper),
            rel.lowerFromUpper.house,
            list(rel.lowerRulesFromUpper),
          ])
        );
      }
      console.log(cliText("    shared agenda: {0} (core {1})", [list(c.sharedHouses), list(c.sharedCoreHouses)]));
    };
    const pt = currentCliLanguage()?.startsWith("pt");
    const printTexts = (t: (typeof r)["chainTexts"]) => {
      if (!t) return;
      for (const level of [t.maha, t.antar]) {
        if (!level) continue;
        console.log(`    ${pt ? level.summary.pt : level.summary.en}`);
        if (level.relationship) {
          const rel = level.relationship;
          console.log(cliText("      relationship: {0} (compound {1}); antar {2} from the maha{3}", [cliValue(rel.kind ?? "-"), cliValue(rel.compoundKind ?? "-"), rel.antarFromMaha, rel.position ? ` (${rel.position}, ${cliValue(rel.positionEffect ?? "-")})` : ""]));
        }
        for (const e of level.effects.filter((x) => x.holds === true)) {
          console.log(cliText("      holds ({0}, v. {1}): {2}", [cliValue(e.tone), e.verses, pt ? e.text.pt : e.text.en]));
        }
        for (const rem of level.remedies.filter((x) => x.indicated !== false)) {
          console.log(cliText("      remedy (v. {0}): {1}", [rem.verses, pt ? rem.text.pt : rem.text.en]));
        }
      }
    };
    if (r.chain) printChain(r.chain.lords.map((l) => cliValue(l.lord)).join("/"), r.chain);
    printTexts(r.chainTexts);
    for (const c of r.chainsOn ?? []) {
      printChain(`${c.date.toISOString().slice(0, 10)} ${cliValue(c.system)} ${c.periods.map((p) => cliValue(p.lord)).join("/")}`, c.readout);
      c.starts.forEach((s, i) => {
        console.log(
          cliText("    {0} opened {1}: transit house {2}, focus {3}, key sub-period {4}; favourable {5}; unfavourable {6}", [
            cliValue(s.lord),
            c.periods[i].start.toISOString().slice(0, 10),
            s.placement.house,
            list(s.focusHouses),
            cliValue(s.keySubLord),
            list(s.favourable),
            list(s.unfavourable),
          ])
        );
      });
      printTexts(c.texts);
    }
    console.log();
  });
}

import { cliText, currentCliLanguage } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NAKSHATRA_FRAME_NAMES, NODE_CONVENTION_NAMES, VARGA_DIVISIONS } from "../runtime/astro-names";
import { booleanOption, civilToUtcDate, enumValue, numberOption, parseClock, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import { parseCivilDateInput } from "../runtime/validation";
import type { Flags, InputPayload } from "../runtime/types";
import { parseSingleChartRequest, parseTwoChartCommand, withSwissEph } from "./astrology";
import { exitWithError } from "../runtime/errors";

type NatalInput = Awaited<ReturnType<typeof parseSingleChartRequest>>;

const STRENGTH_FRAMES = ["tropical", "lahiri"] as const;
const FRIENDSHIP_NAMES = ["natural", "compound"] as const;
const LAJJITADI_MODES = ["weighted", "bphs"] as const;
const LAJJITADI_WEIGHTS = ["shad-bala", "virupa"] as const;
const ASPECT_MODELS = ["sputa", "sign"] as const;
const CHANDRA_AVASTHA_RULES = ["text", "example"] as const;
const SHAYANADI_AMSAS = ["pada", "navamsa"] as const;

const SPECIAL_ASPECT_MODELS = ["curve", "additive", "none"] as const;
const VARA_BASES = ["local", "yamakoti"] as const;
const ISHTA_KASHTA_FORMULAS = ["average", "geometric"] as const;

/** `--vara-basis=local|yamakoti` (default yamakoti). */
/** `--yuddha=ecliptic|prime-vertical` for the planetary war in Shad Bala. */
function readYuddha(flags: Flags, payload: InputPayload): "ecliptic" | "prime-vertical" {
  return enumValue(stringOption(flags, payload, "yuddha", "yuddha"), ["ecliptic", "prime-vertical"] as const, "yuddha", flags) ?? "prime-vertical";
}

/** `--yuddha-winner=dimmer|brighter|north`: who wins a planetary war without Venus. */
function readYuddhaWinner(flags: Flags, payload: InputPayload): "dimmer" | "brighter" | "north" {
  return enumValue(stringOption(flags, payload, "yuddha-winner", "yuddhaWinner"), ["dimmer", "brighter", "north"] as const, "yuddha-winner", flags) ?? "dimmer";
}

/** `--houses`, `--drekkana` and `--exceptions` of the Shad Bala. */
function readShadBalaRules(flags: Flags, payload: InputPayload) {
  return {
    houses: enumValue(stringOption(flags, payload, "houses", "houses"), ["prime-vertical", "ecliptic"] as const, "houses", flags) ?? "prime-vertical",
    drekkana: enumValue(stringOption(flags, payload, "drekkana", "drekkana"), ["male-neuter-female", "male-female-neuter"] as const, "drekkana", flags) ?? "male-neuter-female",
    exceptions: (enumValue(stringOption(flags, payload, "exceptions", "exceptions"), ["on", "off"] as const, "exceptions", flags) ?? "on") === "on",
  };
}

function readVaraBasis(flags: Flags, payload: InputPayload): "local" | "yamakoti" {
  return enumValue(stringOption(flags, payload, "vara-basis", "varaBasis"), VARA_BASES, "vara-basis", flags) ?? "yamakoti";
}

/** `--varga=N` for the Lajjitaadi (default 1, the rasi). */
function readLajjitadiVarga(flags: Flags, payload: InputPayload): (typeof VARGA_DIVISIONS)[number] {
  const value = numberOption(flags, payload, "varga", "varga");
  if (value === undefined) return 1;
  if (!(VARGA_DIVISIONS as readonly number[]).includes(value)) {
    exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [String(value), "varga", VARGA_DIVISIONS.join(", ")]), flags);
  }
  return value as (typeof VARGA_DIVISIONS)[number];
}

/** `--special-aspects=curve|additive|none` (`--base-only` is the same as none). */
function readSpecialAspects(flags: Flags, payload: InputPayload): "curve" | "additive" | "none" {
  const model = enumValue(stringOption(flags, payload, "special-aspects", "specialAspects"), SPECIAL_ASPECT_MODELS, "special-aspects", flags);
  if (booleanOption(flags, payload, "base-only", "baseOnly")) return "none";
  return model ?? "curve";
}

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

const round = (value: number) => Math.round(value * 10) / 10;

export async function cmdAstrologyShadBala(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), STRENGTH_FRAMES, "frame", flags) ?? "tropical";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags);
  const mercury = enumValue(stringOption(flags, payload, "mercury", "mercury"), ["benefic", "majority", "bphs"] as const, "mercury", flags) ?? "benefic";
  const rules = readShadBalaRules(flags, payload);
  const yuddhaWinner = readYuddhaWinner(flags, payload);
  const varaBasis = readVaraBasis(flags, payload);
  const d2 = enumValue(stringOption(flags, payload, "d2", "d2"), ["opposite", "parasari"] as const, "d2", flags) ?? "opposite";
  const yuddha = readYuddha(flags, payload);
  const ishtaKashta = enumValue(stringOption(flags, payload, "ishta-kashta", "ishtaKashta"), ISHTA_KASHTA_FORMULAS, "ishta-kashta", flags) ?? "average";
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async (astro) => {
    const date = await birthUtc(natal);
    const result = astro.getShadBala({
      date, latitude: natal.latitude, longitude: natal.longitude, frame, node, varaBasis, d2, mercury, ...rules, ishtaKashta, yuddha, yuddhaWinner, strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      const { facts: _facts, ...rest } = result;
      outputJson({ ...rest, input: { natal: natalEcho(natal), birthUtc: date.toISOString(), frame, varaBasis, d2, mercury, ...rules, ishtaKashta, yuddha, yuddhaWinner } }, flags);
      return;
    }
    console.log(cliText("\nShad Bala ({0} frame), virupas\n", [frame]));
    for (const p of Object.values(result.planets)) {
      console.log(
        cliText("  {0} {1} ({2} rupas), required {3}{4}", [
          cliValue(p.planet.padEnd(8)),
          round(p.total).toFixed(1).padStart(6),
          (p.total / 60).toFixed(2),
          p.required,
          p.meetsRequired ? "" : cliText(" (below the minimum)"),
        ])
      );
    }
    console.log(cliText("\nIshta / Kashta ({0}), virupas\n", [ishtaKashta]));
    for (const p of Object.values(result.planets)) {
      console.log(`  ${cliValue(p.planet.padEnd(8))} ${round(p.ishta).toFixed(1).padStart(5)} / ${round(p.kashta).toFixed(1).padStart(5)}`);
    }
    console.log(cliText("\nVara basis: {0} (vara lord {1}, hora lord {2})", [varaBasis, cliValue(result.lords.weekday), cliValue(result.lords.hora)]));
    console.log();
  });
}

export async function cmdAstrologyDrishti(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), STRENGTH_FRAMES, "frame", flags) ?? "tropical";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags);
  const special = readSpecialAspects(flags, payload);
  const nodeAspects = booleanOption(flags, payload, "node-aspects", "nodeAspects");
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async (astro) => {
    const date = await birthUtc(natal);
    const { facts } = astro.getShadBalaFacts({ date, latitude: natal.latitude, longitude: natal.longitude, frame, node });
    const longitudes = { ...facts.longitudes, rahu: facts.nodes!.rahu, ketu: facts.nodes!.ketu, lagna: facts.ascendant };
    const { entries, matrix } = astro.getSputaDrishtiMatrix(longitudes, { special: special === "none" ? false : special, nodes: nodeAspects });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        { frame, specialAspects: special, nodeAspects, matrix, entries, method: astro.SPUTA_DRISHTI_METHOD, input: { natal: natalEcho(natal), birthUtc: date.toISOString() } },
        flags
      );
      return;
    }
    console.log(cliText("\nSputa drishti ({0} frame), virupas; rows aspect columns\n", [frame]));
    const targets = Object.keys(longitudes);
    console.log(`  ${"".padEnd(9)}${targets.map((t) => String(cliValue(t.slice(0, 6))).padStart(7)).join("")}`);
    for (const [from, row] of Object.entries(matrix)) {
      console.log(`  ${cliValue(from.padEnd(9))}${targets.map((t) => (t === from ? "-" : round(row[t] ?? 0).toFixed(1)).padStart(7)).join("")}`);
    }
    console.log();
  });
}

export async function cmdAstrologyAvasthas(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frame = enumValue(stringOption(flags, payload, "frame", "frame"), STRENGTH_FRAMES, "frame", flags) ?? "tropical";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags);
  const mode = enumValue(stringOption(flags, payload, "mode", "mode"), LAJJITADI_MODES, "mode", flags) ?? "weighted";
  const weights = enumValue(stringOption(flags, payload, "weights", "weights"), LAJJITADI_WEIGHTS, "weights", flags) ?? "shad-bala";
  const lajjitadiRules = enumValue(stringOption(flags, payload, "lajjitadi-rules", "lajjitadiRules"), ["masters", "heart"] as const, "lajjitadi-rules", flags) ?? "masters";
  const enemyWaterSign = enumValue(stringOption(flags, payload, "enemy-water-sign", "enemyWaterSign"), ["kshudhita", "trishita"] as const, "enemy-water-sign", flags) ?? "kshudhita";
  const sameLord = booleanOption(flags, payload, "same-lord", "sameLord") === true;
  const friendships = enumValue(stringOption(flags, payload, "friendships", "friendships"), FRIENDSHIP_NAMES, "friendships", flags);
  const aspects = enumValue(stringOption(flags, payload, "aspects", "aspects"), ASPECT_MODELS, "aspects", flags);
  const special = readSpecialAspects(flags, payload);
  const nodeAspects = booleanOption(flags, payload, "node-aspects", "nodeAspects");
  const shayanadiAmsa = enumValue(stringOption(flags, payload, "shayanadi-amsa", "shayanadiAmsa"), SHAYANADI_AMSAS, "shayanadi-amsa", flags);
  const withAvasthaReadings = booleanOption(flags, payload, "readings", "readings") === true;
  const varaBasis = readVaraBasis(flags, payload);
  const d2 = enumValue(stringOption(flags, payload, "d2", "d2"), ["opposite", "parasari"] as const, "d2", flags) ?? "opposite";
  const yuddha = readYuddha(flags, payload);
  const yuddhaWinner = readYuddhaWinner(flags, payload);
  // Left out, the Lajjitaadi read Mercury by the majority of its company and its paksha bala as a benefic's.
  const mercury = enumValue(stringOption(flags, payload, "mercury", "mercury"), ["majority", "bphs"] as const, "mercury", flags);
  const varga = readLajjitadiVarga(flags, payload);
  if (varga !== 1 && aspects === "sputa") {
    exitWithError("INVALID_ARGUMENT", cliText("--aspects=sputa needs the rasi; aspects in a varga are by sign (drop --aspects or use --varga=1)."), flags);
  }
  const nameValueRaw = stringOption(flags, payload, "name-value", "nameValue");
  const nameRaw = stringOption(flags, payload, "name", "name");
  let nameValue: number | undefined;
  if (nameValueRaw !== undefined) {
    nameValue = Number(nameValueRaw);
    if (!Number.isInteger(nameValue) || nameValue < 1 || nameValue > 5) {
      exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [nameValueRaw, "name-value", "1, 2, 3, 4, 5"]), flags);
    }
  }
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async (astro) => {
    const date = await birthUtc(natal);
    let nameGuess: { value: number; sound: string; ambiguous: boolean } | undefined;
    if (nameValue === undefined && nameRaw !== undefined) {
      try {
        nameGuess = astro.approximateNameSyllableValue(nameRaw);
      } catch {
        exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [nameRaw, "name", "a first name"]), flags);
      }
      nameValue = nameGuess.value;
    }
    const avasthas = astro.getAvasthas({
      date,
      latitude: natal.latitude,
      longitude: natal.longitude,
      frame,
      node,
      mode,
      weights,
      lajjitadiRules,
      enemyWaterSign,
      sameLord,
      relationships: friendships,
      aspects,
      specialAspects: special === "none" ? false : special,
      shayanadiAmsa,
      nameValue,
      nodeAspects,
      jagradadiRelationships: friendships,
      deeptadiRelationships: friendships,
      varaBasis,
      d2,
      mercury,
      yuddha,
      yuddhaWinner,
      varga,
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    const result = avasthas;
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          frame,
          lajjitadi: result.lajjitadi,
          other: result.other,
          shayanadi: result.shayanadi,
          ...(nameGuess ? { nameGuess } : {}),
          ...(withAvasthaReadings ? { readings: astro.getAvasthaReadings(result) } : {}),
          shadBala: Object.fromEntries(Object.entries(result.shadBala.planets).map(([g, p]) => [g, { total: p.total, required: p.required }])),
          shadBalaLords: { ...result.shadBala.lords, varaBasis: result.shadBala.vara.basis, varaSunrise: result.shadBala.vara.sunrise },
          relationships: result.relationships,
          ephemerisUsage: result.ephemerisUsage,
          input: {
            natal: natalEcho(natal), birthUtc: date.toISOString(), frame, mode, weights: mode === "weighted" ? weights : null, lajjitadiRules: mode === "weighted" ? lajjitadiRules : null, enemyWaterSign: mode === "weighted" ? enemyWaterSign : null, sameLord: mode === "weighted" ? sameLord : null, friendships: friendships ?? null, aspects: result.lajjitadi.aspects, varaBasis, d2, mercury: mercury ?? "majority", varga,
          },
        },
        flags
      );
      return;
    }
    console.log(cliText("\nLajjitaadi avasthas ({0} rules, {1} relationships, {2} aspects)\n", [mode, result.lajjitadi.relationships, result.lajjitadi.aspects]));
    if (varga !== 1) console.log(cliText("  Read in the D{0}\n", [varga]));
    for (const p of Object.values(result.lajjitadi.planets)) {
      const names = p.avasthas.map((a) => `${a.avastha} [${a.contributions.map((c) => `${c.planet} ${c.source}${c.aspect !== undefined ? ` ${round(c.aspect)}` : ""}`).join(", ")}]`);
      console.log(cliText("  {0} {1}", [cliValue(p.planet.padEnd(8)), names.join("; ") || "-"]));
      if (p.net) console.log(cliText("           net {0} of {1} required ({2})", [round(p.net.value).toFixed(1), p.required, p.net.severity]));
      else if (p.balance) {
        console.log(cliText("           favourable {0}, unfavourable {1}, net {2}", [round(p.balance.favourable).toFixed(1), round(p.balance.unfavourable).toFixed(1), round(p.balance.net).toFixed(1)]));
      }
    }
    console.log(cliText("\nBaladi / Jagradadi / Deeptadi\n"));
    for (const [g, o] of Object.entries(result.other)) {
      const flagsText = [o.deeptadi.vikala ? "vikala" : "", o.deeptadi.kopa ? "kopa" : ""].filter(Boolean).join(", ");
      console.log(cliText("  {0} {1} / {2} / {3}{4}", [cliValue(g.padEnd(8)), o.baladi.state, o.jagradadi, o.deeptadi.state, flagsText ? ` (${flagsText})` : ""]));
    }
    console.log(cliText("\nShayanadi ({0} amsa, ghati {1})\n", [result.shayanadi.amsa, result.shayanadi.ghati]));
    for (const [b, p] of Object.entries(result.shayanadi.planets)) {
      console.log(`  ${cliValue(b.padEnd(8))} ${p.state}${p.subState ? ` (${p.subState})` : ""}`);
    }
    if (withAvasthaReadings) {
      const lang = currentCliLanguage()?.startsWith("pt") ? "pt" : "en";
      for (const [b, r] of Object.entries(astro.getAvasthaReadings(result))) {
        console.log(`\n  ${cliValue(b)}`);
        const items = [...r.lajjitadi, r.deeptadi, ...r.deeptadiFlags, r.baladi, r.jagradadi, r.shayanadi].filter((x): x is NonNullable<typeof x> => Boolean(x));
        for (const x of items) console.log(`    ${x.title[lang]}: ${x.summary[lang]}`);
        if (r.shayanadi?.planet) console.log(`      ${r.shayanadi.planet[lang]}`);
      }
    }
    console.log();
  });
}

export async function cmdAstrologyTara(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const nakshatraFrame = enumValue(stringOption(flags, payload, "nakshatra-frame", "nakshatraFrame"), NAKSHATRA_FRAME_NAMES, "nakshatra-frame", flags);
  const rasiFrame = enumValue(stringOption(flags, payload, "rasi-frame", "rasiFrame"), STRENGTH_FRAMES, "rasi-frame", flags);
  const rule = enumValue(stringOption(flags, payload, "chandra-avastha-rule", "chandraAvasthaRule"), CHANDRA_AVASTHA_RULES, "chandra-avastha-rule", flags);
  const dateText = stringOption(flags, payload, "target-date", "targetDate");
  const timeText = stringOption(flags, payload, "target-time", "targetTime");
  const clock = timeText ? parseClock(timeText, "target-time", flags) : { hour: 12, minute: 0 };
  const now = new Date();
  const civil = dateText ? parseCivilDateInput(dateText, flags) : { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
  const target = civilToUtcDate(civil, clock.hour, clock.minute);
  const withReadings = booleanOption(flags, payload, "readings", "readings") === true;
  const natal = await readNatal(args, flags, payload, ctx);
  await withSwissEph(flags, ctx, async (astro) => {
    const natalDate = await birthUtc(natal);
    const result = astro.getPersonalMoonCondition({ natalDate, date: target, nakshatraFrame, rasiFrame, chandraAvasthaRule: rule, strictEphemeris: getFlagBool(flags, "strict-ephemeris") });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...result,
          ...(withReadings ? { readings: astro.getMoonConditionReadings(result) } : {}),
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
    const { tara, chandraAshtama, chandraAvastha } = result;
    console.log(cliText("\nTara for {0} UTC ({1} nakshatras, {2} rasis)\n", [target.toISOString().slice(0, 16), result.nakshatraFrame, result.rasiFrame]));
    console.log(cliText("  Tara: {0} {1} (count {2}, paryaya {3}), {4}", [tara.tara.number, tara.tara.name, tara.count, tara.paryaya, tara.tara.favorable ? cliText("favorable") : cliText("unfavorable")]));
    if (chandraAshtama.present) console.log(cliText("  Chandra Ashtama: {0}", [chandraAshtama.type ?? "-"]));
    console.log(cliText("  Chandra Avastha: {0} ({1})", [chandraAvastha.name, chandraAvastha.number]));
    if (withReadings) {
      const lang = currentCliLanguage()?.startsWith("pt") ? "pt" : "en";
      const r = astro.getMoonConditionReadings(result);
      const lines = [r.tara, ...r.special, r.chandraAshtama, r.chandraAvastha].filter((x): x is NonNullable<typeof x> => Boolean(x));
      console.log();
      for (const x of lines) console.log(`  ${x.title[lang]}: ${x.summary[lang]}`);
    }
    console.log();
  });
}

const COMPATIBILITY_FRAME_NAMES = ["lahiri", "tropical-dhruva", "dhruva-sidereal"] as const;
const COMPATIBILITY_TABLE_NAMES = ["modern", "classical"] as const;
const COMPATIBILITY_PLANETS = ["both", "moon", "venus", "all"] as const;
const COMPATIBILITY_POLICIES = ["strict", "lenient"] as const;
const NAVAMSA_DEITY_RULE_NAMES = ["navamsa-sign", "santhanam"] as const;

/** `--roles A=male,B=female`, `A=female,B=male` or `none`. */
function parseRoles(raw: string | undefined, flags: Flags): { man: "A" | "B"; woman: "A" | "B" } | null {
  if (raw === undefined || raw.trim().toLowerCase() === "none") return null;
  const parts = Object.fromEntries(
    raw.split(",").map((part) => part.split("=").map((s) => s.trim())).map(([k, v]) => [k?.toUpperCase(), v?.toLowerCase()])
  );
  const a = parts.A;
  const b = parts.B;
  const valid = (a === "male" && b === "female") || (a === "female" && b === "male");
  if (!valid || Object.keys(parts).length !== 2) {
    exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [raw, "roles", "A=male,B=female, A=female,B=male, none"]), flags);
  }
  return a === "male" ? { man: "A", woman: "B" } : { man: "B", woman: "A" };
}

const NAME_GROUPS = ["eagle", "tomcat", "lion", "dog", "snake", "mouse", "deer", "ram"] as const;
type NameGroup = (typeof NAME_GROUPS)[number];

/** `--name-groups A=eagle,B=snake` (exact) or `--names A=Ana,B=Charles` (approximate, from spelling). */
function parsePair(raw: string | undefined, flag: string, flags: Flags): { A: string; B: string } | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const parts = Object.fromEntries(raw.split(",").map((part) => part.split("=").map((x) => x.trim())).map(([k, v]) => [k?.toUpperCase(), v]));
  if (!parts.A || !parts.B || Object.keys(parts).length !== 2) {
    exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [raw, flag, "A=...,B=..."]), flags);
  }
  return { A: parts.A, B: parts.B };
}

/**
 * The two charts from `chartA`/`chartB` in --input-json, or from flags: --a-date, --a-time, --a-lat,
 * --a-lon, --a-timezone and the same with --b-.
 */
export function chartPairPayload(flags: Flags, payload: InputPayload): InputPayload {
  const p = (payload ?? {}) as Record<string, unknown>;
  if (p.chartA && p.chartB) return payload;
  const chart = (who: "a" | "b") => {
    const value = (k: string) => {
      const v = flags[`${who}-${k}`];
      return (typeof v === "string" && v !== "") || typeof v === "number" ? String(v) : undefined;
    };
    const c: Record<string, unknown> = { date: value("date"), time: value("time"), lat: value("lat"), lon: value("lon"), timezone: value("timezone") };
    return Object.values(c).some((v) => v !== undefined) ? c : undefined;
  };
  const chartA = (p.chartA as Record<string, unknown> | undefined) ?? chart("a");
  const chartB = (p.chartB as Record<string, unknown> | undefined) ?? chart("b");
  if (!chartA || !chartB) {
    exitWithError(
      "MISSING_ARGUMENT",
      cliText("Give both charts: --a-date, --a-time, --a-lat, --a-lon and --b-date, --b-time, --b-lat, --b-lon (or chartA and chartB in --input-json)."),
      flags
    );
  }
  return { ...p, chartA, chartB } as InputPayload;
}

export async function cmdAstrologyCompatibility(flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const frameFlag = enumValue(stringOption(flags, payload, "frame", "frame"), COMPATIBILITY_FRAME_NAMES, "frame", flags);
  const tables = enumValue(stringOption(flags, payload, "tables", "tables"), COMPATIBILITY_TABLE_NAMES, "tables", flags) ?? "modern";
  const frame = frameFlag ?? (tables === "classical" ? "lahiri" : "tropical-dhruva");
  const planet = enumValue(stringOption(flags, payload, "planet", "planet"), COMPATIBILITY_PLANETS, "planet", flags) ?? "both";
  const policy = enumValue(stringOption(flags, payload, "policy", "policy"), COMPATIBILITY_POLICIES, "policy", flags) ?? "strict";
  const navamsaDeityRule = enumValue(stringOption(flags, payload, "navamsa-deity-rule", "navamsaDeityRule"), NAVAMSA_DEITY_RULE_NAMES, "navamsa-deity-rule", flags) ?? "navamsa-sign";
  const roles = parseRoles(stringOption(flags, payload, "roles", "roles"), flags);
  const groupsRaw = parsePair(stringOption(flags, payload, "name-groups", "nameGroups"), "name-groups", flags);
  const namesRaw = parsePair(stringOption(flags, payload, "names", "names"), "names", flags);
  let nameGroups: { A: NameGroup; B: NameGroup } | undefined;
  let nameGuess: { A: { group: NameGroup; ambiguous: boolean }; B: { group: NameGroup; ambiguous: boolean } } | undefined;
  if (groupsRaw) {
    const a = groupsRaw.A.toLowerCase() as NameGroup;
    const b = groupsRaw.B.toLowerCase() as NameGroup;
    if (!NAME_GROUPS.includes(a) || !NAME_GROUPS.includes(b)) {
      exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [`${groupsRaw.A},${groupsRaw.B}`, "name-groups", NAME_GROUPS.join(", ")]), flags);
    }
    nameGroups = { A: a, B: b };
  }
  const { chartAInput, chartBInput, astroModule, releaseSwissEphCleanup } = await parseTwoChartCommand(flags, chartPairPayload(flags, payload), "astrology:compatibility", ctx);
  try {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const moment = async (c: typeof chartAInput) => ({
      date: await toUtcDate(c.birthDate, c.latitude, c.longitude, c.timeZoneSettings as never),
      latitude: c.latitude,
      longitude: c.longitude,
    });
    const A = await moment(chartAInput);
    const B = await moment(chartBInput);
    if (!nameGroups && namesRaw) {
      try {
        nameGuess = { A: astroModule.approximateNameSoundGroup(namesRaw.A), B: astroModule.approximateNameSoundGroup(namesRaw.B) };
      } catch {
        exitWithError("INVALID_ARGUMENT", cliText("Unknown value \"{0}\" for --{1}. Valid: {2}.", [`${namesRaw.A},${namesRaw.B}`, "names", "A=Name,B=Name"]), flags);
      }
      nameGroups = { A: nameGuess.A.group, B: nameGuess.B.group };
    }
    const result = { ...astroModule.getCompatibility({ A, B, frame, tables, roles, planet, policy, nameGroups, navamsaDeityRule }), ...(nameGuess ? { nameGuess } : {}) };
    ctx.throwIfInterrupted();
    const input = {
      A: { date: chartAInput.dateStr, time: chartAInput.timeStr, lat: chartAInput.latitude, lon: chartAInput.longitude, birthUtc: A.date.toISOString() },
      B: { date: chartBInput.dateStr, time: chartBInput.timeStr, lat: chartBInput.latitude, lon: chartBInput.longitude, birthUtc: B.date.toISOString() },
    };
    if (booleanOption(flags, payload, "summary", "summary") && isJsonMode(flags)) {
      // The compact view: every value is copied from the full result by the library.
      outputJson({ ...astroModule.getCompatibilitySummary(result), ...(nameGuess ? { nameGuess } : {}), input }, flags);
      return;
    }
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...result,
          input,
        },
        flags
      );
      return;
    }
    console.log(cliText("\nCompatibility ({0} frame, {1} tables, roles {2})\n", [frame, tables, roles ? `${roles.man}=male, ${roles.woman}=female` : "none"]));
    for (const [name, match] of [["Moon", result.moon], ["Venus", result.venus]] as const) {
      if (!match) continue;
      console.log(cliText("  {0}: {1} of {2} ({3})", [name, match.total, match.max, match.assessment]));
      console.log(cliText("    Flow: vedha {0}, rajju {1}, stri dirgha {2}", [match.flow.vedha ? "yes" : "no", match.flow.rajju, match.flow.striDirgha ?? "-"]));
      console.log(`    ${match.kutas.map((k) => `${k.id} ${k.points ?? "-"}/${k.max}`).join(", ")}`);
      const doshas = match.doshas.filter((d) => d.present).map((d) => `${d.id}${d.cancelled === true ? " (cancelled)" : d.cancelled === "partial" ? " (partly cancelled)" : ""}`);
      if (doshas.length) console.log(cliText("    Doshas: {0}", [doshas.join(", ")]));
    }
    console.log(cliText("  Mars: Kuja dosha counts A {0}, B {1}", [result.mars.A.count, result.mars.B.count]));
    const nd = result.navamsaDeities;
    if (nd.path) console.log(cliText("  Navamsa deities: Moon path {0}; conflicting {1}", [cliText(nd.path), nd.conflicts.length ? nd.conflicts.join(", ") : "-"]));
    console.log(cliText("  Verdict ({0}): {1}", [policy, result.verdict.compatible ? cliText("compatible") : cliText("not compatible")]));
    for (const b of result.verdict.blemishes) console.log(`    - ${b}`);
    const m = result.measurements;
    console.log(cliText("\n  Measurements: respect {0}, affinity {1}, obstacles {2}, misfortune {3}, assertive pressure {4}", [m.respect, m.affinity, m.obstacles, m.misfortune, m.assertivePressure ?? "-"].map((v) => (v === "-" ? v : cliText(v)))));
    if (result.nameVarna) console.log(cliText("  Names: {0} and {1}{2}", [result.nameVarna.A, result.nameVarna.B, result.nameVarna.dosha ? " (varna dosha)" : ""]));
    if (result.readings.length) {
      const lang = currentCliLanguage()?.startsWith("pt") ? "pt" : "en";
      console.log(cliText("\n  Readings (Moon)"));
      for (const r of result.readings) console.log(`    ${r.title[lang]}: ${r.summary[lang]}`);
    }
    for (const who of ["A", "B"] as const) {
      const cap = result.capacity[who];
      if (!cap || !cap.readings.length) continue;
      const lang = currentCliLanguage()?.startsWith("pt") ? "pt" : "en";
      console.log(cliText("\n  Capacity ({0})", [who]));
      for (const r of cap.readings) console.log(`    ${r.title[lang]}: ${r.summary[lang]}`);
    }
    console.log();
  } finally {
    releaseSwissEphCleanup();
    astroModule.closeSwissEph();
  }
}

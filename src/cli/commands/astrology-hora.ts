import { toMarkdownTable } from "../../tabulate";
import { isJsonMode } from "../runtime/args";
import { cliValue } from "../runtime/content";
import { exitWithError } from "../runtime/errors";
import type { ExecutionContext } from "../runtime/execution";
import { cliText, currentCliLanguage } from "../runtime/language";
import { booleanOption, civilToUtcDate, enumValue, parseClock, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { parseCivilDateInput } from "../runtime/validation";
import { withSwissEph } from "./astrology";

const FORMATS = ["json", "markdown"] as const;
const HORA_NUMBER_COLUMN = { key: "number", header: "Hora", type: "integer" } as const;

function readOptions(flags: Flags, payload: InputPayload) {
  const format = enumValue(stringOption(flags, payload, "format", "format"), FORMATS, "format", flags);
  const markdown = format === "markdown" || (format === undefined && !isJsonMode(flags));
  const language = currentCliLanguage()?.startsWith("pt") ? "pt" : "en";
  return { markdown, language, reference: booleanOption(flags, payload, "reference", "reference") } as const;
}

function readInstant(args: string[], flags: Flags, payload: InputPayload, command: string): Date {
  const dateText = stringOption(flags, payload, "date", "date") ?? args[0];
  if (!dateText) {
    exitWithError("MISSING_ARGUMENT", cliText("Usage: kaabalah {0} <YYYY-MM-DD> [HH:MM] or --reference.", [command]), flags);
  }
  const time = stringOption(flags, payload, "time", "time") ?? args[1] ?? "12:00";
  const { hour, minute } = parseClock(time, "time", flags);
  return civilToUtcDate(parseCivilDateInput(dateText, flags), hour, minute);
}

export async function cmdAstrologyHora(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const { markdown, language, reference } = readOptions(flags, payload);
  if (reference) {
    const astro = await import("../../astrology");
    const table = astro.getHoraRulerTable();
    const { HORA_LORD_DESCRIPTIONS: descriptions, HORA_INTERPRETATION: interpretation } = astro;
    if (markdown) {
      console.log(toMarkdownTable(table, [
        HORA_NUMBER_COLUMN,
        ...astro.WEEKDAY_RULERS.map((ruler) => ({
          key: ruler,
          header: String(cliValue(ruler)),
          get: (row: (typeof table)[number]) => cliValue(row.rulers[ruler]),
        })),
      ]));
      const rows = astro.WEEKDAY_RULERS.map((ruler) => ({ ruler: cliValue(ruler), meaning: descriptions[ruler][language] }));
      console.log("\n" + toMarkdownTable(rows, [
        { key: "ruler", header: cliText("Hora ruler") },
        { key: "meaning", header: cliText("Hora meaning") },
      ]));
      console.log("\n" + interpretation[language]);
    } else {
      outputJson({ table, descriptions, interpretation, method: astro.HORA_METHOD }, flags);
    }
    return;
  }

  const date = readInstant(args, flags, payload, "astrology:hora");
  await withSwissEph(flags, ctx, (astro) => {
    const hora = astro.getHora({ date });
    ctx.throwIfInterrupted();
    if (markdown) {
      console.log(toMarkdownTable(hora.horas, [
        HORA_NUMBER_COLUMN,
        { key: "ruler", header: cliText("Hora ruler"), get: (row) => cliValue(row.ruler) },
        { key: "start", header: cliText("Start (UTC)"), get: (row) => row.start.toISOString() },
        { key: "end", header: cliText("End (UTC)"), get: (row) => row.end.toISOString() },
      ]));
      console.log("\n" + cliText("Current Hora {0} ({1})", [hora.current.number, cliValue(hora.current.ruler)]));
      console.log(hora.description[language]);
    } else {
      const planetaryHourDescription = astro.getPlanetaryHourRulerDescriptionEntry(hora.current.ruler);
      outputJson({ ...hora, planetaryHourDescription }, flags);
    }
  });
}

const utcColumns = [
  { key: "start", header: "Start (UTC)" },
  { key: "end", header: "End (UTC)" },
] as const;

function timeColumns() {
  return utcColumns.map(({ key, header }) => ({ key, header: cliText(header), get: (row: { start: Date; end: Date }) => row[key].toISOString() }));
}

export async function cmdAstrologyNadika(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext) {
  const { markdown, language, reference } = readOptions(flags, payload);
  if (reference) {
    const astro = await import("../../astrology");
    const table = astro.getNadikaReferenceTable();
    const { NADIKA_METHOD: method, NADIKA_INTERPRETATION: interpretation } = astro;
    if (!markdown) {
      outputJson({ table, interpretation, method }, flags);
      return;
    }
    console.log(toMarkdownTable(table, [
      { key: "number", header: "Nadika", type: "integer" },
      { key: "name", header: cliText("Name") },
      ...astro.WEEKDAY_RULERS.map((ruler) => ({
        key: ruler, header: String(cliValue(ruler)),
        get: (row: (typeof table)[number]) => cliValue(row.rulers[ruler]),
      })),
      { key: "effect", header: cliText("Saturn Vara effect"), get: (row) => row.saturnVaraEffect[language] },
    ]));
    console.log("\n" + interpretation[language]);
    return;
  }
  const date = readInstant(args, flags, payload, "astrology:nadika");
  await withSwissEph(flags, ctx, (astro) => {
    const result = astro.getNadika({ date });
    ctx.throwIfInterrupted();
    if (!markdown) {
      outputJson(result, flags);
      return;
    }
    console.log(toMarkdownTable(result.nadikas, [
      { key: "number", header: "Nadika", type: "integer" },
      { key: "name", header: cliText("Name") },
      { key: "ruler", header: cliText("Ruler"), get: (row) => cliValue(row.ruler) },
      ...timeColumns(),
      { key: "meaning", header: cliText("Meaning"), get: (row) => row.varaEffect?.[language] ?? row.description?.[language] },
    ]));
  });
}

export async function cmdAstrologyTithyamsa(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext) {
  const { markdown, language, reference } = readOptions(flags, payload);
  const columns = [
    { key: "number", header: "Tithyamsa", type: "integer" as const },
    { key: "name", header: cliText("Name") },
    { key: "nakshatraId", header: "Nakshatra" },
    { key: "lord", header: cliText("Ruler") },
    { key: "theme", header: cliText("Meaning"), get: (row: { theme: Record<"en" | "pt", string> }) => row.theme[language] },
    { key: "unfavorableForBeneficialActivities", header: cliText("Unfavorable for beneficial activities"), type: "boolean" as const },
    { key: "description", header: cliText("Special guidance"), get: (row: { description: Record<"en" | "pt", string> | null }) => row.description?.[language] },
  ];
  if (reference) {
    const astro = await import("../../astrology");
    const table = astro.getTithyamsaReferenceTable();
    const { TITHYAMSA_METHOD: method, TITHYAMSA_INTERPRETATION: interpretation } = astro;
    if (!markdown) {
      outputJson({ table, interpretation, method }, flags);
      return;
    }
    console.log(toMarkdownTable(table, columns));
    console.log("\n" + interpretation[language]);
    return;
  }
  const date = readInstant(args, flags, payload, "astrology:tithyamsa");
  await withSwissEph(flags, ctx, (astro) => {
    const result = astro.getTithyamsa({ date, strictEphemeris: booleanOption(flags, payload, "strict-ephemeris", "strictEphemeris") });
    ctx.throwIfInterrupted();
    if (markdown) console.log(toMarkdownTable(result.tithyamsas, [...columns, ...timeColumns()]));
    else outputJson(result, flags);
  });
}

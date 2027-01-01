import { cliText, currentCliLanguage } from "../runtime/language";
import { cliValue } from "../runtime/content";
import { getFlagBool, isJsonMode } from "../runtime/args";
import type { ExecutionContext } from "../runtime/execution";
import { NODE_CONVENTION_NAMES } from "../runtime/astro-names";
import { enumValue, numberOption, stringOption } from "../runtime/options";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";
import { exitWithError } from "../runtime/errors";
import { parseSingleChartRequest, withSwissEph } from "./astrology";

const SIGN_FRAMES = ["tropical", "lahiri"] as const;
const FALLBACKS = ["winner", "all"] as const;
const CUSP_SYSTEMS = ["campanus", "sripati", "equal"] as const;
const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];

export async function cmdAstrologyVarshaphala(args: string[], flags: Flags, payload: InputPayload, ctx: ExecutionContext): Promise<void> {
  const signFrame = enumValue(stringOption(flags, payload, "sign-frame", "signFrame"), SIGN_FRAMES, "sign-frame", flags) ?? "tropical";
  const returnTarget = enumValue(stringOption(flags, payload, "return-target", "returnTarget"), ["exact", "arcsecond"] as const, "return-target", flags) ?? "exact";
  const node = enumValue(stringOption(flags, payload, "node", "node"), NODE_CONVENTION_NAMES, "node", flags) ?? "true";
  const sahamCusps = enumValue(stringOption(flags, payload, "saham-cusps", "sahamCusps"), CUSP_SYSTEMS, "saham-cusps", flags) ?? "campanus";
  const munthaFallback = enumValue(stringOption(flags, payload, "muntha-fallback", "munthaFallback"), FALLBACKS, "muntha-fallback", flags) ?? "winner";
  const TIMINGS = ["days", "sun"] as const;
  const patyayiniTiming = enumValue(stringOption(flags, payload, "patyayini-timing", "patyayiniTiming"), TIMINGS, "patyayini-timing", flags) ?? "days";
  const haddaTiming = enumValue(stringOption(flags, payload, "hadda-timing", "haddaTiming"), TIMINGS, "hadda-timing", flags) ?? "sun";
  const yearLengthDays = numberOption(flags, payload, "year-length", "yearLength") ?? 365.2422;
  if (!(yearLengthDays > 300 && yearLengthDays < 400)) {
    exitWithError("INVALID_ARGUMENT", cliText("--year-length must be a number of days between 300 and 400, got \"{0}\".", [yearLengthDays]), flags);
  }
  const navamsaEnemy = Number(enumValue(stringOption(flags, payload, "navamsa-enemy", "navamsaEnemy") ?? (typeof payload?.navamsaEnemy === "number" ? String(payload.navamsaEnemy) : undefined), ["1.5", "1.25"] as const, "navamsa-enemy", flags) ?? "1.25") as 1.5 | 1.25;
  const sensitivity = numberOption(flags, payload, "sensitivity", "sensitivity") ?? 0;
  if (!Number.isInteger(sensitivity) || sensitivity < 0 || sensitivity > 30) {
    exitWithError("INVALID_ARGUMENT", cliText("--sensitivity must be an integer number of minutes from 0 to 30, got \"{0}\".", [sensitivity]), flags);
  }
  const srLat = numberOption(flags, payload, "sr-lat", "srLat");
  const srLon = numberOption(flags, payload, "sr-lon", "srLon");
  if ((srLat === undefined) !== (srLon === undefined)) {
    exitWithError("MISSING_ARGUMENT", cliText("Provide both --sr-lat and --sr-lon."), flags);
  }
  if ((srLat !== undefined && Math.abs(srLat) > 90) || (srLon !== undefined && Math.abs(srLon) > 180)) {
    exitWithError("INVALID_ARGUMENT", cliText("Latitude must be within ±90 and longitude within ±180."), flags);
  }
  const natal = await parseSingleChartRequest(args, flags, payload, ctx);
  const birthYear = Number(natal.dateStr.slice(0, 4));
  const year = numberOption(flags, payload, "year", "year") ?? new Date().getFullYear();
  if (!Number.isInteger(year) || year < birthYear || year > 9998) {
    exitWithError("INVALID_DATE", cliText("--year must be an integer from the birth year to 9998, got \"{0}\".", [year]), flags);
  }
  await withSwissEph(flags, ctx, async () => {
    const { toUtcDate } = await import("../../astrology/swisseph");
    const { getVarshaphala } = await import("../../astrology/jyotish/varshaphala");
    const birth = await toUtcDate(natal.birthDate, natal.latitude, natal.longitude, natal.timeZoneSettings as never);
    const result = getVarshaphala({
      birth,
      latitude: natal.latitude,
      longitude: natal.longitude,
      completedYears: year - birthYear,
      returnLatitude: srLat,
      returnLongitude: srLon,
      signFrame,
      returnTarget,
      node,
      sensitivityMinutes: sensitivity,
      munthaFallback,
      navamsaEnemy,
      sahamCusps,
      dasaTiming: { patyayini: patyayiniTiming, hadda: haddaTiming, yearLengthDays },
      strictEphemeris: getFlagBool(flags, "strict-ephemeris"),
    });
    ctx.throwIfInterrupted();
    if (isJsonMode(flags)) {
      outputJson(
        {
          ...result,
          input: {
            natal: { date: natal.dateStr, time: natal.timeStr, lat: natal.latitude, lon: natal.longitude },
            birthUtc: birth.toISOString(),
            timeNotice: natal.timeNotice,
            year,
            srLat: srLat ?? natal.latitude,
            srLon: srLon ?? natal.longitude,
            signFrame,
            returnTarget,
            node,
            sensitivity,
            munthaFallback,
            navamsaEnemy,
            sahamCusps,
            patyayiniTiming,
            haddaTiming,
            yearLength: yearLengthDays,
          },
        },
        flags
      );
      return;
    }
    const pt = currentCliLanguage()?.startsWith("pt");
    const place = (lon: number) => {
      const s = Math.floor(lon / 30);
      const d = lon - s * 30;
      return `${String(cliValue(SIGNS[s])).padEnd(11)} ${String(Math.floor(d)).padStart(2)}°${String(Math.floor((d % 1) * 60)).padStart(2, "0")}'`;
    };
    const y = result.yearLord;
    console.log(cliText("\nVarshaphala {0} ({1} completed years, {2} chart)\n", [year, result.completedYears, result.day ? cliText("day") : cliText("night")]));
    console.log(cliText("  Solar return {0} UTC; lagna {1}", [result.returnUtc.toISOString().slice(0, 19).replace("T", " "), place(result.chart.lagna)]));
    console.log(cliText("  Muntha {0} (house {1}, natal house {2}, {3} year), lord {4}", [place(result.muntha.longitude), result.muntha.house, result.muntha.natalHouse, cliText(result.muntha.rahu), cliValue(result.muntha.lord)]));
    console.log(cliText("  Year lord {0} ({1})\n", [cliValue(y.yearLord), cliText(y.reason)]));
    for (const o of y.officeBearers) {
      console.log(cliText("  {0} {1} PVB {2}, aspect on lagna {3}, score {4}", [cliText(o.role).padEnd(18), String(cliValue(o.planet)).padEnd(8), o.panchavargiya.toFixed(2), o.aspectToLagna.toFixed(1), o.score.toFixed(2)]));
    }
    console.log(cliText("\n  Panchavargiya, Harsha and Dvadashavargi Bala:"));
    for (const [planet, b] of Object.entries(result.panchavargiya)) {
      const d = result.dvadashavargi[planet as "sun"];
      console.log(cliText("    {0} {1} PVB {2} ({3}), Harsha {4}, Dvadashavargi +{5} -{6}", [String(cliValue(planet)).padEnd(8), place(result.chart.longitudes[planet as "sun"]), b.total.toFixed(2), cliText(b.grade), result.harsha[planet as "sun"].total, d.auspicious, d.inauspicious]));
    }
    console.log(cliText("\n  Sahams (D60 lord is the Mudda maha activator):"));
    for (const s of Object.values(result.sahams)) {
      if (s.sameAs) continue;
      const label = `${s.name} (${pt ? s.english.pt : s.english.en})`;
      console.log(cliText("    {0} {1} house {2}, lord {3}; D60 {4} lord {5}", [label.padEnd(36), place(s.longitude), String(s.house).padStart(2), cliValue(s.lord), cliValue(s.activators.maha.sign), cliValue(s.activators.maha.lord)]));
    }
    const when = (d: Date) => d.toISOString().slice(0, 16).replace("T", " ");
    console.log(cliText("\n  Houses in focus: {0}", [result.focusHouses.map((f) => f.house).join(", ")]));
    const working = Object.values(result.sahams).filter((s) => !s.sameAs && s.effectiveness.reasons.length > 0 && s.effectiveness.canProduce && s.effectiveness.inFocus);
    console.log(cliText("  Sahams working this year (lord strong, house in focus): {0}", [working.map((s) => s.name).join(", ") || "-"]));
    console.log(cliText("\n  Tajika yogas:"));
    for (const y of result.yogas.yogas.filter((y) => y.id !== "durupha")) {
      console.log(`    ${y.id} (${y.kind}): ${y.planets.map((p) => cliValue(p)).join(", ")}${y.houses ? ` [${y.houses.join(", ")}]` : ""}`);
    }
    console.log(cliText("\n  Patyayini dasa ({0}):", [result.dasas.patyayini.timing]));
    for (const p of result.dasas.patyayini.periods) console.log(`    ${String(cliValue(p.lord)).padEnd(8)} ${when(p.start)} -> ${when(p.end)}`);
    console.log(cliText("\n  Hadda dasa ({0}):", [result.dasas.hadda.timing]));
    for (const p of result.dasas.hadda.periods) console.log(`    ${String(cliValue(p.lord)).padEnd(8)} ${when(p.start)} -> ${when(p.end)}${p.fragment ? ` (${cliText(p.fragment)})` : ""}`);
    if (result.sensitivity) {
      console.log(cliText("\n  Birth-time sensitivity (D60 sign of the lagna by minute offset):"));
      console.log(`    ${result.sensitivity.map((r) => `${r.offsetMinutes > 0 ? "+" : ""}${r.offsetMinutes}: ${cliValue(SIGNS[r.d60.lagna])}`).join("  ")}`);
    }
    console.log();
  });
}

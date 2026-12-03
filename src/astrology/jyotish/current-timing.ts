import { getPlanetaryHours } from "../planetary-hours";
import {
  getDayRulerDescriptionEntry,
  getNakshatraDescriptionEntry,
  getPlanetaryHourRulerDescriptionEntry,
} from "../timing-descriptions";
import { getHora } from "./hora";
import { getNadika } from "./nadika";
import { assertMuhurtaOptions, buildMuhurtaFactors, describeDinaYoga, type CurrentElectionalOptions } from "./muhurta-factors";
import { BRAHMA_NIGHT_MUHURTA, getPanchanga, type LimbDay, type PanchangaOptions } from "./panchanga";
import { getTithyamsa } from "./tithyamsa";

function activePanchanga(options: PanchangaOptions) {
  const result = getPanchanga(options);
  if (!result.available) return result;

  const date = options.date;
  const contains = ({ start, end }: { start: Date; end: Date }) => start <= date && date < end;
  const brahma = result.muhurtas.night[BRAHMA_NIGHT_MUHURTA - 1];
  const limb = <T>(day: LimbDay<T>) => {
    const span = day.spans.find(contains);
    return { value: day.atDate, start: span?.start ?? null, end: span?.end ?? null };
  };

  return {
    available: true as const,
    sunriseDefinition: result.method.sunriseDefinition,
    vara: { ...result.vara, description: getDayRulerDescriptionEntry(result.vara.lord) ?? null },
    tithi: limb(result.tithi),
    nakshatra: {
      ...limb(result.nakshatra),
      description: getNakshatraDescriptionEntry(result.nakshatra.atDate.id) ?? null,
    },
    yoga: { ...limb(result.yoga), frame: result.method.yogaFrame },
    karana: limb(result.karana),
    muhurta: [...result.muhurtas.day, ...result.muhurtas.night].find(contains) ?? null,
    choghadiya: [...result.choghadiya.day, ...result.choghadiya.night].find(contains) ?? null,
    activeWindows: {
      rahuKala: contains(result.dayPeriods.rahuKala) ? result.dayPeriods.rahuKala : null,
      yamaganda: contains(result.dayPeriods.yamaganda) ? result.dayPeriods.yamaganda : null,
      gulika: contains(result.dayPeriods.gulika) ? result.dayPeriods.gulika : null,
      abhijit: contains(result.muhurtas.abhijit) ? result.muhurtas.abhijit : null,
      brahma: contains(brahma) ? brahma : null,
      durMuhurtas: result.muhurtas.durMuhurtas.filter(contains),
      varjyam: result.varjyam.filter(contains),
      amritKaal: result.amritKaal.filter(contains),
      sarvarthaSiddhi: result.specialYogas.sarvarthaSiddhi.windows.filter(contains),
    },
  };
}

/** Active local and global electional periods for one instant and place. Requires Swiss Ephemeris. */
export function getCurrentElectionalTiming(options: CurrentElectionalOptions) {
  assertMuhurtaOptions(options);
  const { date, latitude, longitude, timeZoneSettings, ephemeris, strictEphemeris } = options;
  // Planetary hours keep their own sunrise convention independently of the Panchanga.
  const planetaryHours = getPlanetaryHours({ date, latitude, longitude, timeZoneSettings });
  const panchanga = activePanchanga(options);
  const hora = getHora({ date });
  const nadika = getNadika({ date });
  const tithyamsa = getTithyamsa({ date, ephemeris, strictEphemeris });
  const { start: _tithiStart, end: _tithiEnd, ...tithi } = tithyamsa.tithi;
  const localVara = panchanga.available ? {
    ruler: panchanga.vara.lord, sunrise: panchanga.vara.sunrise, nextSunrise: panchanga.vara.nextSunrise,
  } : null;
  const yamakotiVara = { ruler: hora.varaRuler, sunrise: hora.sunrise, nextSunrise: hora.nextSunrise };
  const daylight = panchanga.available ? (panchanga.muhurta?.isDay ?? null) : null;
  return {
    date,
    latitude,
    longitude,
    planetaryHour: planetaryHours.available ? {
      available: true as const,
      ...planetaryHours.current,
      sunriseDefinition: planetaryHours.method.sunriseDefinition,
      description: getPlanetaryHourRulerDescriptionEntry(planetaryHours.current.ruler) ?? null,
    } : planetaryHours,
    panchanga,
    muhurtaYogas: {
      ...buildMuhurtaFactors(options, tithi, localVara, yamakotiVara, daylight),
      dinaYoga: panchanga.available ? { ...describeDinaYoga(panchanga.yoga.value), frame: panchanga.yoga.frame } : null,
    },
    hora: { ...hora.current, varaRuler: hora.varaRuler, place: hora.method.place, description: hora.description },
    nadika: {
      ...nadika.current,
      varaRuler: nadika.varaRuler,
      place: nadika.method.place,
      nakshatraDescription: nadika.current.nakshatraId ? getNakshatraDescriptionEntry(nadika.current.nakshatraId) ?? null : null,
    },
    tithyamsa: {
      ...tithyamsa.current,
      tithiNumber: tithyamsa.tithi.number,
      nakshatraDescription: tithyamsa.current.nakshatraId === "Abhijit"
        ? null
        : getNakshatraDescriptionEntry(tithyamsa.current.nakshatraId) ?? null,
    },
  };
}

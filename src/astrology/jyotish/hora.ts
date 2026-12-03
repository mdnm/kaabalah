import { CHALDEAN_ORDER, WEEKDAY_RULERS, type PlanetaryHourRuler } from "../planetary-hours";
import { getYamakotiVara, varaBoundary, YAMAKOTI } from "./yamakoti";

/** Global Hora convention described in Classical Muhurta, chapters 6 and 11. */
export const HORA_METHOD = Object.freeze({
  ...YAMAKOTI,
  division: "24 equal parts from sunrise to next sunrise",
  rulerOrder: "chaldean",
  source: "Ernst Wilhelm, Classical Muhurta (2003), Vara pp. 43–47 and Hora pp. 97–100",
} as const);

/** Electional meanings paraphrased from the Hora chapter, pp. 99–100. */
export const HORA_LORD_DESCRIPTIONS = {
  Sun: {
    en: "An afflicted Sun can endanger the event’s continuity or well-being.",
    pt: "Se o Sol estiver aflito, a continuidade ou o bem-estar do evento podem ficar ameaçados.",
  },
  Moon: {
    en: "A well-placed Moon supports the event’s well-being.",
    pt: "Uma Lua bem-disposta favorece o bem-estar do evento.",
  },
  Mars: {
    en: "Afflicted Mars can bring disputes or clashes connected with the event.",
    pt: "Se Marte estiver aflito, podem surgir disputas ou confrontos ligados ao evento.",
  },
  Mercury: {
    en: "Well-placed Mercury helps the undertaking come to fruition.",
    pt: "Mercúrio bem-disposto ajuda a levar a iniciativa à realização.",
  },
  Jupiter: {
    en: "Well-placed Jupiter favors gains from the undertaking.",
    pt: "Júpiter bem-disposto favorece ganhos decorrentes da iniciativa.",
  },
  Venus: {
    en: "Well-placed Venus favors enjoyment of what the undertaking yields.",
    pt: "Vênus bem-disposta favorece o prazer de aproveitar os resultados da iniciativa.",
  },
  Saturn: {
    en: "Afflicted Saturn can bring setbacks or delay success.",
    pt: "Se Saturno estiver aflito, podem ocorrer contratempos ou atrasos até o sucesso.",
  },
} as const satisfies Record<PlanetaryHourRuler, { readonly en: string; readonly pt: string }>;

export const HORA_INTERPRETATION = Object.freeze({
  en: "Hora modifies how much an undertaking can accomplish. A favorable Hora can partly offset an unfavorable Vara. A difficult Hora can reduce the vitality and longevity supported by a favorable Vara. Activity guidance for each Vara also applies to the Hora of its ruler. Judge that ruler’s strength and afflictions in the electional chart.",
  pt: "A Hora modula quanto uma iniciativa pode realizar. Uma Hora favorável pode compensar em parte um Vara desfavorável. Uma Hora difícil pode reduzir a vitalidade e a longevidade que um Vara favorável sustenta. As indicações de atividades de cada Vara também se aplicam à Hora de seu regente. Avalie a força e as aflições desse regente no mapa eletivo.",
});

export interface HoraSlot {
  /** 1–24 within the Yamakoti Vara. */
  number: number;
  ruler: PlanetaryHourRuler;
  /** Inclusive UTC instant. */
  start: Date;
  /** Exclusive UTC instant. */
  end: Date;
}

export interface HoraRulerRow {
  number: number;
  /** Column keys are the Vara's ruling planets, ordered from Sunday through Saturday. */
  rulers: Record<PlanetaryHourRuler, PlanetaryHourRuler>;
}

const HORA_COUNT = 24;

function rulerOfHora(varaRuler: PlanetaryHourRuler, index: number): PlanetaryHourRuler {
  return CHALDEAN_ORDER[(CHALDEAN_ORDER.indexOf(varaRuler) + index) % CHALDEAN_ORDER.length];
}

/** The seven Vara columns of the Hora chapter's ruler table. No ephemeris required. */
export function getHoraRulerTable(): HoraRulerRow[] {
  return Array.from({ length: HORA_COUNT }, (_, index) => ({
    number: index + 1,
    rulers: Object.fromEntries(WEEKDAY_RULERS.map((ruler) => [ruler, rulerOfHora(ruler, index)])) as HoraRulerRow["rulers"],
  }));
}

export interface Hora {
  date: Date;
  /** 0 = Sunday in Yamakoti local mean time at the opening sunrise. */
  weekday: number;
  varaRuler: PlanetaryHourRuler;
  sunrise: Date;
  nextSunrise: Date;
  horaMinutes: number;
  horas: HoraSlot[];
  current: HoraSlot;
  description: (typeof HORA_LORD_DESCRIPTIONS)[PlanetaryHourRuler];
  method: typeof HORA_METHOD;
}

/** The Yamakoti Vara and Hora containing an absolute instant. Requires Swiss Ephemeris. */
export function getHora({ date }: { date: Date }): Hora {
  const vara = getYamakotiVara(date);
  const { sunrise, nextSunrise, varaRuler } = vara;
  const instant = date.getTime();
  const duration = nextSunrise.getTime() - sunrise.getTime();
  const horas = Array.from({ length: HORA_COUNT }, (_, index): HoraSlot => ({
    number: index + 1,
    ruler: rulerOfHora(varaRuler, index),
    start: varaBoundary(vara, index, HORA_COUNT),
    end: varaBoundary(vara, index + 1, HORA_COUNT),
  }));
  const current = horas.find(({ start, end }) => start.getTime() <= instant && instant < end.getTime())!;
  return {
    ...vara, horaMinutes: duration / HORA_COUNT / 60_000,
    horas, current, description: HORA_LORD_DESCRIPTIONS[current.ruler], method: HORA_METHOD,
  };
}

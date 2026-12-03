import { CHALDEAN_ORDER, WEEKDAY_RULERS, type PlanetaryHourRuler } from "../planetary-hours";
import { NAKSHATRA_IDS } from "./nakshatra";
import { getYamakotiVara, varaBoundary, YAMAKOTI } from "./yamakoti";

export const NADIKA_METHOD = Object.freeze({
  ...YAMAKOTI,
  division: "60 equal parts from sunrise to next sunrise",
  rulerOrder: "reverse-chaldean",
  varaEffectCoverage: ["Saturn"],
  source: "Ernst Wilhelm, Classical Muhurta (2003), Nadika pp. 101–110",
} as const);

export const NADIKA_INTERPRETATION = {
  en: "Read the Nadika for the outcome of an undertaking. Consider its namesake nakshatra and the effect assigned to that slot in the active Vara. The ruler’s condition matters: a weak lord can blunt an otherwise favorable indication. Its house and house rulerships help show where the indicated result may appear.",
  pt: "Leia a Nadika para avaliar o desfecho de uma iniciativa. Considere o nakshatra que lhe dá nome e o efeito atribuído à faixa no Vara vigente. A condição do regente importa: um regente fraco pode reduzir uma indicação favorável. A casa em que ele está e as casas que rege ajudam a indicar onde o resultado pode aparecer.",
} as const;

const SPECIAL_NADIKAS = [
  { id: "Jyotsna", description: { en: "Light. Favors beneficial activities.", pt: "Luz. Favorece atividades benéficas." } },
  { id: "Sandhya", description: { en: "Junction. Generally suits meditation and bringing things to a close. A specific Vara effect can favor another activity.", pt: "Junção. Em geral favorece meditação e encerramentos. O efeito específico do Vara pode favorecer outra atividade." } },
  { id: "Maitri", description: { en: "Friendship. Favors beneficial activities.", pt: "Amizade. Favorece atividades benéficas." } },
] as const;

// The Saturn table preserves the distinctions in the supplied page, completed from chapter 12.
const SATURN_EFFECTS = [
  ["Favors legal matters.", "Favorece assuntos jurídicos."],
  ["Substantial gains through people in senior positions.", "Ganhos expressivos por meio de pessoas em posições elevadas."],
  ["More adversaries.", "Aumento do número de adversários."],
  ["Favors spending time with friends.", "Favorece o convívio com amigos."],
  ["Favors prevailing in a dispute.", "Favorece sair vitorioso em disputas."],
  ["Favors acquiring horses and similar animals.", "Favorece a aquisição de cavalos e animais semelhantes."],
  ["Dissatisfaction while traveling.", "Insatisfação em viagens."],
  ["Success in the undertaking.", "Sucesso na iniciativa."],
  ["Relief from dissatisfaction.", "Alívio da insatisfação."],
  ["Favors addressing hardship and adversity.", "Favorece enfrentar dificuldades e adversidades."],
  ["Favors sexual union.", "Favorece a união sexual."],
  ["The undertaking is traditionally associated with danger to one’s own child.", "A tradição associa a iniciativa a perigo para o próprio filho."],
  ["Unfavorable outcome in disputes with relatives.", "Desfecho desfavorável em disputas com parentes."],
  ["Favors attempts to bewilder others.", "Favorece tentativas de atordoar outras pessoas."],
  ["Favors efforts to advance.", "Favorece esforços de ascensão."],
  ["Acquiring wealth.", "Aquisição de riqueza."],
  ["Favors journeys.", "Favorece viagens."],
  ["Loss of the undertaking.", "Perda da iniciativa."],
  ["The undertaking calls for more effort.", "A iniciativa exige mais esforço."],
  ["Favors obtaining various grains.", "Favorece a obtenção de vários tipos de grãos."],
  ["Growth in wealth.", "Aumento da riqueza."],
  ["Favors sexual union.", "Favorece a união sexual."],
  ["Poverty or want.", "Pobreza ou privação."],
  ["Favors acts of courage.", "Favorece atos de coragem."],
  ["Physical comfort.", "Conforto físico."],
  ["Worry and preoccupation.", "Preocupação e inquietação."],
  ["Favors overcoming adversaries.", "Favorece superar adversários."],
  ["Traditionally associated with a fatal outcome.", "Tradicionalmente associada a um desfecho fatal."],
  ["Favors easing anger.", "Favorece acalmar a ira."],
  ["Favors excavating wells and water storage.", "Favorece a escavação de poços e reservatórios."],
] as const;

const NADIKA_COUNT = 60;
const CYCLE_LENGTH = 30;
const VISHAKHA = NAKSHATRA_IDS.indexOf("Vishakha");

function nadikaReference(index: number) {
  const phase = index % CYCLE_LENGTH;
  const nakshatraId = phase < NAKSHATRA_IDS.length
    ? NAKSHATRA_IDS[(VISHAKHA + phase) % NAKSHATRA_IDS.length]
    : null;
  const special = SPECIAL_NADIKAS[phase - NAKSHATRA_IDS.length];
  const [en, pt] = SATURN_EFFECTS[phase];
  return {
    number: index + 1,
    name: nakshatraId?.replace(/_/g, " ") ?? special.id,
    nakshatraId,
    description: special?.description ?? null,
    saturnVaraEffect: { en, pt },
  };
}

function nadikaRuler(varaRuler: PlanetaryHourRuler, index: number): PlanetaryHourRuler {
  const count = CHALDEAN_ORDER.length;
  return CHALDEAN_ORDER[(CHALDEAN_ORDER.indexOf(varaRuler) - index % count + count) % count];
}

/** Names and lords for all sixty slots and seven Varas, plus available Vara readings. */
export function getNadikaReferenceTable() {
  return Array.from({ length: NADIKA_COUNT }, (_, index) => ({
    ...nadikaReference(index),
    rulers: Object.fromEntries(WEEKDAY_RULERS.map((ruler) => [ruler, nadikaRuler(ruler, index)])) as Record<PlanetaryHourRuler, PlanetaryHourRuler>,
  }));
}

/** The Nadika schedule for the global Vara containing an absolute instant. */
export function getNadika({ date }: { date: Date }) {
  const vara = getYamakotiVara(date);
  const instant = date.getTime();
  const nadikas = Array.from({ length: NADIKA_COUNT }, (_, index) => {
    const { saturnVaraEffect, ...reference } = nadikaReference(index);
    return {
      ...reference,
      ruler: nadikaRuler(vara.varaRuler, index),
      varaEffect: vara.varaRuler === "Saturn" ? saturnVaraEffect : null,
      start: varaBoundary(vara, index, NADIKA_COUNT),
      end: varaBoundary(vara, index + 1, NADIKA_COUNT),
    };
  });
  const current = nadikas.find(({ start, end }) => start.getTime() <= instant && instant < end.getTime())!;
  return {
    ...vara,
    nadikaMinutes: (vara.nextSunrise.getTime() - vara.sunrise.getTime()) / NADIKA_COUNT / 60_000,
    nadikas,
    current,
    interpretation: NADIKA_INTERPRETATION,
    method: NADIKA_METHOD,
  };
}

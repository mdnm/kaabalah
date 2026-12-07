/**
 * What each nakshatra is, beyond its arc: its kingdom (mineral, plant or animal) and its sutra in
 * Taittiriya Brahmana 1.5 (name, deity, and the pair "from above" / "from below"). Pure lookups.
 */

import { TimelineError } from "../firdaria";
import { NAKSHATRA_IDS, VIMSHOTTARI_LORDS, type NakshatraId, type VimshottariLord } from "./nakshatra";
import taittiriya from "./nakshatra-taittiriya.json";

export interface NakshatraText {
  en: string;
  pt: string;
}

/** Dhatu (mineral), Mula (plant, literally root) and Jeeva (animal, a living being). */
export const NAKSHATRA_KINGDOMS = ["dhatu", "mula", "jeeva"] as const;
export type NakshatraKingdom = (typeof NAKSHATRA_KINGDOMS)[number];

export const NAKSHATRA_KINGDOM_TEXT: Readonly<Record<NakshatraKingdom, { name: NakshatraText; text: NakshatraText }>> = Object.freeze({
  dhatu: {
    name: { en: "mineral", pt: "mineral" },
    text: {
      en: "The mineral kingdom: planets here survive the way stone does, by enduring, holding their form and outlasting what comes against them.",
      pt: "O reino mineral: os planetas aqui sobrevivem como a pedra, resistindo, mantendo a forma e durando mais do que aquilo que os enfrenta.",
    },
  },
  mula: {
    name: { en: "plant", pt: "vegetal" },
    text: {
      en: "The plant kingdom: planets here survive the way plants do, by rooting where they are, growing toward what feeds them and spreading.",
      pt: "O reino vegetal: os planetas aqui sobrevivem como as plantas, enraizando-se onde estão, crescendo em direção ao que os nutre e se espalhando.",
    },
  },
  jeeva: {
    name: { en: "animal", pt: "animal" },
    text: {
      en: "The animal kingdom: planets here survive the way animals do, by moving, seeking, hunting and fleeing, and by reacting to what is around them.",
      pt: "O reino animal: os planetas aqui sobrevivem como os animais, movendo-se, buscando, caçando e fugindo, e reagindo ao que está à sua volta.",
    },
  },
});

export const NAKSHATRA_KINGDOM_METHOD =
  "Dhatu, Mula, Jeeva in turn from Ashwini: nakshatra index (0 = Ashwini) mod 3 gives 0 Dhatu, 1 Mula, 2 Jeeva. A planet in a nakshatra takes on the survival strategy of its kingdom.";

/** Kingdom of a nakshatra, by its 0-based index (0 = Ashwini) or id. */
export function getNakshatraKingdom(nakshatra: number | NakshatraId): NakshatraKingdom {
  return NAKSHATRA_KINGDOMS[nakshatraIndexOf(nakshatra) % 3];
}

export interface TaittiriyaTerm {
  /** Sanskrit, IAST. */
  iast: string;
  meaning: NakshatraText;
}

export interface TaittiriyaNakshatra {
  /** The nakshatra's name in the sutra, which differs from the common one for several (Invaka, Tishya, Nishtya ...). */
  name: TaittiriyaTerm;
  deity: { iast: string; name: string; meaning: NakshatraText };
  /** "of" the deity for 25 nakshatras; "for" Aditi (Punarvasu) and Nirriti (Mula). */
  dedication: "of" | "for";
  /** parastāt, "from above". */
  above: TaittiriyaTerm;
  /** avastāt, "from below". */
  below: TaittiriyaTerm;
}

const TAITTIRIYA = taittiriya as Record<NakshatraId, TaittiriyaNakshatra>;

/** The sutra list starts at Krittika and ends at Bharani. */
export const TAITTIRIYA_NAKSHATRA_ORDER: readonly NakshatraId[] = Object.freeze([...NAKSHATRA_IDS.slice(2), ...NAKSHATRA_IDS.slice(0, 2)]);

export const TAITTIRIYA_NAKSHATRA_METHOD = Object.freeze({
  source:
    "Taittiriya Brahmana 1.5: each sutra names the deity, what of (or for) the deity the nakshatra is, and a pair: something from above (parastāt) and something from below (avastāt).",
  notes: [
    "Names follow the sutras, not the later lists: Mrigashira is Invaka, Pushya Tishya, Swati Nishtya, Jyeshtha the Rohini of Indra, Mula the uprooting ones, Shravana Shrona, Dhanishtha Shravishtha, Bharani Apabharani.",
    "Chitra, Jyeshtha and Shatabhisha are all of Indra: the sutras give Chitra no Tvashtri and Shatabhisha no Varuna. Vishakha is of Indra and Agni together.",
    "Punarvasu and Mula are 'for' their deities (Aditi, Nirriti); the other 25 are 'of' theirs.",
    "The meanings are short glosses of the Sanskrit words, not a translation of the sutras.",
  ],
});

export interface NakshatraProfile {
  id: NakshatraId;
  /** 0-based index from Ashwini. */
  index: number;
  /** 1-based place in the sutra list, which starts at Krittika. */
  taittiriyaNumber: number;
  lord: VimshottariLord;
  kingdom: NakshatraKingdom;
  kingdomText: (typeof NAKSHATRA_KINGDOM_TEXT)[NakshatraKingdom];
  taittiriya: TaittiriyaNakshatra;
}

function nakshatraIndexOf(nakshatra: number | NakshatraId): number {
  const index = typeof nakshatra === "number" ? nakshatra : NAKSHATRA_IDS.indexOf(nakshatra);
  if (!Number.isInteger(index) || index < 0 || index > 26) {
    throw new TimelineError("INVALID_INPUT", `nakshatra must be an index 0-26 or one of ${NAKSHATRA_IDS.join(", ")}.`);
  }
  return index;
}

/** Kingdom and Taittiriya sutra of a nakshatra, by 0-based index (0 = Ashwini) or id. */
export function getNakshatraProfile(nakshatra: number | NakshatraId): NakshatraProfile {
  const index = nakshatraIndexOf(nakshatra);
  const id = NAKSHATRA_IDS[index];
  const kingdom = getNakshatraKingdom(index);
  return {
    id,
    index,
    taittiriyaNumber: TAITTIRIYA_NAKSHATRA_ORDER.indexOf(id) + 1,
    lord: VIMSHOTTARI_LORDS[index % 9],
    kingdom,
    kingdomText: NAKSHATRA_KINGDOM_TEXT[kingdom],
    taittiriya: TAITTIRIYA[id],
  };
}

/** All 27 profiles, from Ashwini or (`order: "taittiriya"`) from Krittika as the sutras list them. */
export function listNakshatraProfiles({ order = "ashwini" }: { order?: "ashwini" | "taittiriya" } = {}): NakshatraProfile[] {
  const ids = order === "taittiriya" ? TAITTIRIYA_NAKSHATRA_ORDER : NAKSHATRA_IDS;
  return ids.map((id) => getNakshatraProfile(id));
}

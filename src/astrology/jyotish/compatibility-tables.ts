/**
 * Ashtakuta tables as data. Indices: signs 0 = Aries ... 11 = Pisces; nakshatras 0 = Ashwini ... 26 = Revati.
 *
 * Two schools:
 *  - "modern": the rules of a published Vedic compatibility method (see COMPATIBILITY_SOURCES):
 *    group Vashya, its own yoni matrix, one-way Tara, a woman-row Gana table, no Bhakoot or Nadi
 *    cancellation, Kuja dosha by count.
 *  - "classical": the most widely shared classical tables (Muhurta Chintamani and the modern
 *    renderings of it), where several independent sources agree.
 */

import type { Graha } from "./relationships";

export type Varna = "brahmin" | "kshatriya" | "vaishya" | "shudra";
/** By sign: water Brahmin, fire Kshatriya, earth Vaishya, air Shudra. Rank: higher number is higher varna. */
export const VARNA_BY_SIGN: readonly Varna[] = [
  "kshatriya", "vaishya", "shudra", "brahmin", "kshatriya", "vaishya", "shudra", "brahmin", "kshatriya", "vaishya", "shudra", "brahmin",
];
export const VARNA_RANK: Readonly<Record<Varna, number>> = { brahmin: 4, kshatriya: 3, vaishya: 2, shudra: 1 };

export type VashyaGroup = "chatushpada" | "manava" | "jalachara" | "vanachara" | "keeta";
/** Vashya group of a sign; Sagittarius and Capricorn split at 15 degrees. */
export function vashyaGroup(signIndex: number, degreeInSign: number): VashyaGroup {
  switch (signIndex) {
    case 0: case 1: return "chatushpada";
    case 2: case 5: case 6: case 10: return "manava";
    case 3: case 11: return "jalachara";
    case 4: return "vanachara";
    case 7: return "keeta";
    case 8: return degreeInSign < 15 ? "manava" : "chatushpada";
    case 9: return degreeInSign < 15 ? "chatushpada" : "jalachara";
    default: throw new Error(`Invalid sign ${signIndex}`);
  }
}
const VASHYA_ORDER: readonly VashyaGroup[] = ["chatushpada", "manava", "jalachara", "vanachara", "keeta"];
/** Classical group matrix [bride][groom] (a common rendering of Muhurta Chintamani). */
const VASHYA_CLASSICAL: readonly (readonly number[])[] = [
  [2, 1, 1, 0, 1],
  [1, 2, 0.5, 0, 1],
  [1, 0.5, 2, 1, 1],
  [0, 0, 1, 2, 0],
  [1, 0, 1, 0, 2],
];
export function vashyaClassical(bride: VashyaGroup, groom: VashyaGroup): number {
  return VASHYA_CLASSICAL[VASHYA_ORDER.indexOf(bride)][VASHYA_ORDER.indexOf(groom)];
}
/**
 * Modern Vashya kuta by group. The quadruped, human and water groups are vashya to the wild sign
 * (Leo); the quadruped, water and insect groups are vashya to the human signs. The water signs are
 * the food of the human signs and the quadruped signs the food of Leo: a vashya group that is also
 * the other's food scores 1/2 instead of 1.
 */
const VASHYA_TO: Readonly<Record<VashyaGroup, readonly VashyaGroup[]>> = {
  chatushpada: ["vanachara", "manava"],
  manava: ["vanachara"],
  jalachara: ["vanachara", "manava"],
  vanachara: [],
  keeta: ["manava"],
};
const FOOD_OF: Readonly<Record<VashyaGroup, readonly VashyaGroup[]>> = {
  chatushpada: ["vanachara"],
  manava: [],
  jalachara: ["manava"],
  vanachara: [],
  keeta: [],
};
/** How group `x` stands to group `y`: "vashya" (x serves y gladly), "food" (x is vashya to y and also its food), or null. */
export function vashyaRelation(x: VashyaGroup, y: VashyaGroup): "vashya" | "food" | null {
  if (!VASHYA_TO[x].includes(y)) return null;
  return FOOD_OF[x].includes(y) ? "food" : "vashya";
}

/**
 * Signs magnetically drawn to each sign (the Vashya upaskara, a separate factor from the Vashya
 * kuta). `MAGNETIC_VASHYA_SIGNS[s]` lists the signs drawn to sign `s`.
 *  - "modern": Aries Leo, Scorpio; Taurus Cancer, Libra; Gemini Virgo; Cancer Scorpio, Sagittarius;
 *    Leo Libra; Virgo Pisces, Gemini; Libra Capricorn, Virgo; Scorpio Cancer; Sagittarius Pisces;
 *    Capricorn Aries, Aquarius; Aquarius Aries; Pisces Capricorn.
 *  - "classical" (Kalaprakasika, Vasyam): the same except Taurus Cancer, Leo; Libra Capricorn;
 *    Scorpio Virgo, Cancer.
 */
export const MAGNETIC_VASHYA_SIGNS: Readonly<Record<"modern" | "classical", readonly (readonly number[])[]>> = {
  modern: [[4, 7], [3, 6], [5], [7, 8], [6], [11, 2], [9, 5], [3], [11], [0, 10], [0], [9]],
  classical: [[4, 7], [3, 4], [5], [7, 8], [6], [2, 11], [9], [5, 3], [11], [10, 0], [0], [9]],
};
export type Gana = "deva" | "manushya" | "rakshasa";
const D = "deva", M = "manushya", R = "rakshasa";
export const GANA_BY_NAKSHATRA: readonly Gana[] = [
  D, M, R, M, D, M, D, D, R, R, M, M, D, R, D, R, D, R, R, M, M, D, R, R, M, M, D,
];
/** Gana points [woman][man]. */
export const GANA_POINTS: Readonly<Record<"modern" | "classical", Readonly<Record<Gana, Readonly<Record<Gana, number>>>>>> = {
  // The compatibility report's table.
  modern: {
    deva: { deva: 6, manushya: 3, rakshasa: 1 },
    manushya: { deva: 5, manushya: 6, rakshasa: 3 },
    rakshasa: { deva: 0, manushya: 0, rakshasa: 6 },
  },
  // The common classical table: groom Deva + bride Manushya 5, groom Manushya + bride Deva 6, groom Deva + bride Rakshasa 1.
  classical: {
    deva: { deva: 6, manushya: 6, rakshasa: 0 },
    manushya: { deva: 5, manushya: 6, rakshasa: 0 },
    rakshasa: { deva: 1, manushya: 0, rakshasa: 6 },
  },
};

export type NadiName = "adi" | "madhya" | "antya";
const NADI_CYCLE: readonly NadiName[] = ["adi", "madhya", "antya", "antya", "madhya", "adi"];
export const nadiOf = (nakshatraIndex: number): NadiName => NADI_CYCLE[nakshatraIndex % 6];

export type YoniAnimal =
  | "horse" | "elephant" | "sheep" | "serpent" | "dog" | "cat" | "rat" | "cow" | "buffalo" | "tiger" | "deer" | "monkey" | "mongoose" | "lion";
const YONI_ORDER: readonly YoniAnimal[] = [
  "horse", "elephant", "sheep", "serpent", "dog", "cat", "rat", "cow", "buffalo", "tiger", "deer", "monkey", "mongoose", "lion",
];
/** Nakshatra yoni: animal and sex. */
export const YONI_BY_NAKSHATRA: readonly { animal: YoniAnimal; sex: "male" | "female" }[] = (
  [
    ["horse", "m"], ["elephant", "m"], ["sheep", "f"], ["serpent", "m"], ["serpent", "f"], ["dog", "f"], ["cat", "f"],
    ["sheep", "m"], ["cat", "m"], ["rat", "m"], ["rat", "f"], ["cow", "m"], ["buffalo", "f"], ["tiger", "f"], ["buffalo", "m"],
    ["tiger", "m"], ["deer", "f"], ["deer", "m"], ["dog", "m"], ["monkey", "m"], ["mongoose", "m"], ["monkey", "f"],
    ["lion", "f"], ["horse", "f"], ["lion", "m"], ["cow", "f"], ["elephant", "f"],
  ] as const
).map(([animal, s]) => ({ animal, sex: s === "m" ? ("male" as const) : ("female" as const) }));
/**
 * Yoni matrices, same 4, friendly 3, neutral 2, unfriendly 1, inimical 0.
 * "modern" differs from "classical" in four pairs: buffalo-tiger 2, cat-mongoose 3, deer-horse 1,
 * lion-rat 1. Its printed table gives monkey-tiger as unfriendly one way and inimical the other;
 * the matrix keeps it symmetric at 1.
 */
const YONI_MATRIX_MODERN: readonly (readonly number[])[] = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 1, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 3, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 1],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 2, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 2, 4, 1, 1, 2, 1],
  [1, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 3, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 1, 1, 1, 1, 1, 2, 2, 4],
];
/** Classical symmetric yoni matrix (independent published renderings agree cell for cell). */
const YONI_MATRIX_CLASSICAL: readonly (readonly number[])[] = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
];
export const yoniPoints = (a: YoniAnimal, b: YoniAnimal, tables: "modern" | "classical" = "modern") =>
  (tables === "modern" ? YONI_MATRIX_MODERN : YONI_MATRIX_CLASSICAL)[YONI_ORDER.indexOf(a)][YONI_ORDER.indexOf(b)];
/** Relation named by yoni points. */
export const YONI_RELATION: readonly ("inimical" | "unfriendly" | "neutral" | "friendly" | "same")[] = [
  "inimical", "unfriendly", "neutral", "friendly", "same",
];

/** Graha Maitri points from each lord's natural view of the other. */
export function grahaMaitriPoints(viewA: "friend" | "neutral" | "enemy", viewB: "friend" | "neutral" | "enemy"): number {
  const key = [viewA, viewB].sort().join("+");
  const table: Record<string, number> = {
    "friend+friend": 5, "friend+neutral": 4, "neutral+neutral": 3, "enemy+friend": 1, "enemy+neutral": 0.5, "enemy+enemy": 0,
  };
  return table[key];
}

export type RajjuGroup = "pada" | "kati" | "nabhi" | "kantha" | "shira";
const RAJJU_CYCLE: readonly RajjuGroup[] = ["pada", "kati", "nabhi", "kantha", "shira", "kantha", "nabhi", "kati", "pada"];
export const rajjuOf = (nakshatraIndex: number): RajjuGroup => RAJJU_CYCLE[nakshatraIndex % 9];
/** Classical reading of a shared rajju. */
export const RAJJU_EFFECT: Readonly<Record<RajjuGroup, string>> = {
  shira: "head: danger to the husband",
  kantha: "neck: danger to the wife",
  nabhi: "navel: danger to children",
  kati: "waist: poverty",
  pada: "feet: constant wandering",
};

/** Vedha pairs (0-based). Modern: twelve pairs plus Mrigashira, Chitra and Dhanishta all with each other. */
export const VEDHA_PAIRS: Readonly<Record<"modern" | "classical", readonly (readonly [number, number])[]>> = {
  modern: [
    [0, 17], [1, 16], [2, 15], [3, 14], [5, 21], [6, 20], [7, 19], [8, 18], [9, 26], [10, 25], [11, 24], [12, 23],
    [4, 13], [4, 22], [13, 22],
  ],
  // Classical: Mrigashira with Dhanishta only; Chitra has no partner.
  classical: [
    [0, 17], [1, 16], [2, 15], [3, 14], [5, 21], [6, 20], [7, 19], [8, 18], [9, 26], [10, 25], [11, 24], [12, 23], [4, 22],
  ],
};

export const MAHENDRA_COUNTS = [4, 7, 10, 13, 16, 19, 22, 25];

export type NakshatraSex = "male" | "female" | "neuter";
const Ml = "male", Fe = "female", Nu = "neuter";
/**
 * Sex of the nakshatra as a whole (not of its yoni). Male: Ashwini, Rohini, Punarvasu, Pushya,
 * Hasta, Anuradha, Shravana, Purva and Uttara Bhadrapada; neuter: Mrigashira, Mula, Shatabhisha;
 * the other fifteen female. A variant reading makes Krittika and Revati male and Shravana female.
 */
export const NAKSHATRA_SEX: readonly NakshatraSex[] = [
  Ml, Fe, Fe, Ml, Nu, Fe, Ml, Ml, Fe, Fe, Fe, Fe, Ml, Fe, Fe, Fe, Ml, Fe, Nu, Fe, Fe, Ml, Fe, Nu, Ml, Ml, Fe,
];
export type NakshatraSexResult =
  | "excellent" | "good" | "okay" | "mediocre" | "notFavored" | "rejected" | "reprehensible" | "inauspicious";
/** Result by the man's and the woman's nakshatra sex: `NAKSHATRA_SEX_RESULT[man][woman]`. */
export const NAKSHATRA_SEX_RESULT: Readonly<Record<NakshatraSex, Readonly<Record<NakshatraSex, NakshatraSexResult>>>> = {
  male: { female: "excellent", neuter: "good", male: "inauspicious" },
  neuter: { female: "okay", neuter: "notFavored", male: "rejected" },
  female: { female: "mediocre", neuter: "notFavored", male: "reprehensible" },
};
/**
 * The first three results strengthen the factors that rest on the male-female flow (Stri Dirgha,
 * Tara, Varna), the middle three leave them as they are, the last three amplify their problems.
 */
export const NAKSHATRA_SEX_EFFECT: Readonly<Record<NakshatraSexResult, "enhances" | "neutral" | "worsens">> = {
  excellent: "enhances", good: "enhances", okay: "enhances",
  mediocre: "neutral", notFavored: "neutral",
  rejected: "worsens", reprehensible: "worsens", inauspicious: "worsens",
};

/**
 * Dearness: the 27 nakshatras in three parts, first Revati to Mrigashira (6), middle Ardra to
 * Anuradha (12), last Jyeshtha to Uttara Bhadrapada (9). Both Moons in the first part: the wife holds
 * the husband dear; in the middle part: both love each other deeply; in the last part: the husband
 * holds the wife dear.
 */
export type DearnessPart = "first" | "middle" | "last";
export function dearnessPart(nakshatraIndex: number): DearnessPart {
  if (nakshatraIndex === 26 || nakshatraIndex <= 4) return "first";
  return nakshatraIndex <= 16 ? "middle" : "last";
}

/**
 * Both Moons in the same nakshatra: "good" (Rohini, Ardra, Magha, Hasta, Vishakha, Shravana,
 * Uttara Bhadrapada, Revati): the blemishes the shared nakshatra brings (same Nadi, Rajju, Stri
 * Dirgha, Tara) do not weigh; "okay": they weigh at a level a mature couple handles; "notRecommended"
 * (Bharani, Ashlesha, Swati, Jyeshtha, Mula, Dhanishta, Shatabhisha, Purva Bhadrapada): they weigh
 * heavily. Different padas soften it.
 */
export type SameNakshatraGroup = "good" | "okay" | "notRecommended";
const SG = "good", SO = "okay", SN = "notRecommended";
export const SAME_NAKSHATRA_GROUP: readonly SameNakshatraGroup[] = [
  SO, SN, SO, SG, SO, SG, SO, SO, SN, SG, SO, SO, SG, SO, SN, SG, SO, SN, SN, SO, SO, SG, SN, SN, SN, SG, SG,
];

/** Kuja dosha houses. Modern (and the common southern list): 2, 4, 7, 8, 12. The northern list adds the 1st. */
export const KUJA_HOUSES: Readonly<Record<"modern" | "classical", readonly number[]>> = {
  modern: [2, 4, 7, 8, 12],
  classical: [1, 2, 4, 7, 8, 12],
};

export const COMPATIBILITY_SOURCES = Object.freeze({
  modern: [
    "A published Vedic relationship compatibility method (group Vashya, yoni matrix, one-way Tara, woman-row Gana, Kuja by count, the equal 30-fold D30)",
    "Muhurta Chintamani, vivaha prakarana 6.23 (water signs are the human signs' food)",
  ],
  classical: [
    "Muhurta Chintamani, vivaha prakarana (6.21-6.36)",
    "Kalaprakasika, Vasyam and Sthree-Dheergham",
    "Classical muhurta tables as commonly rendered (yoni matrix, Vashya group matrix, Gana table)",
  ],
});

export const SIGN_LORD_INDEX: readonly Graha[] = [
  "mars", "venus", "mercury", "moon", "sun", "mercury", "venus", "mars", "jupiter", "saturn", "saturn", "jupiter",
];

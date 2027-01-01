/** The avataras of Vishnu that proceed from the nine grahas (BPHS ch. 2, 5-7). */

import { freezeTextData } from "../../localization";
import type { Graha } from "./relationships";

export interface GrahaAvatara {
  id: string;
  name: string;
  iast: string;
  form: { en: string; pt: string };
}

export const GRAHA_AVATARAS: Readonly<Record<Graha | "rahu" | "ketu", Readonly<GrahaAvatara>>> = freezeTextData({
  sun: { id: "rama", name: "Rama", iast: "Rāma", form: { en: "the prince of Ayodhya", pt: "o príncipe de Ayodhya" } },
  moon: { id: "krishna", name: "Krishna", iast: "Kṛṣṇa", form: { en: "the lord of the Yadus", pt: "o senhor dos Yadus" } },
  mars: { id: "narasimha", name: "Narasimha", iast: "Narasiṃha", form: { en: "the man-lion", pt: "o homem-leão" } },
  mercury: { id: "buddha", name: "Buddha", iast: "Buddha", form: { en: "the awakened one", pt: "o desperto" } },
  jupiter: { id: "vamana", name: "Vamana", iast: "Vāmana", form: { en: "the dwarf", pt: "o anão" } },
  venus: { id: "parashurama", name: "Parashurama", iast: "Paraśurāma", form: { en: "Rama with the axe", pt: "Rama com o machado" } },
  saturn: { id: "kurma", name: "Kurma", iast: "Kūrma", form: { en: "the tortoise", pt: "a tartaruga" } },
  rahu: { id: "varaha", name: "Varaha", iast: "Varāha", form: { en: "the boar", pt: "o javali" } },
  ketu: { id: "matsya", name: "Matsya", iast: "Matsya", form: { en: "the fish", pt: "o peixe" } },
});

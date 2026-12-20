import raw from "./body-correspondences.json";
import { freezeTextData } from "../localization";
import { BodyTypes, id, WesternAstrologyTypes, type NodeId } from "./types";

/** `{ en, pt }` text. */
export interface BodyText {
  en: string;
  pt: string;
}

/** Data of a body, dosha, taste or grain node: its Sanskrit word (plain ASCII) and its name. */
export interface BodyNodeData {
  sanskrit: string;
  name: BodyText;
}

export type BodyNodeType = (typeof BodyTypes)[keyof typeof BodyTypes];

/**
 * Node types a body row can point at: the body nodes, and the tree's element nodes for a
 * graha's tattva (the element nodes come from the `westernAstrology` part).
 */
export type BodyTargetType = BodyNodeType | WesternAstrologyTypes.WESTERN_ELEMENT;

/** The seven grahas plus the lunar nodes, by the names the tree uses for planets. */
export type BodyPlanet = keyof typeof raw.planets;
export type BodySign = keyof typeof raw.signs;
/** A tattva by the name of the tree's element node ("Fire", "Water", "Earth", "Ether", "Air"). */
export type BodyTattva = keyof typeof raw.tattvas;

/** Which correspondence a planet or sign row holds; each one is a node type. */
export type BodyPlanetRelation = "dhatu" | "dosha" | "taste" | "grain" | "tattva";
export type BodySignRelation = "bodyPart" | "dosha";

type BodyRows<R extends string> = Readonly<Partial<Record<R, readonly string[]>>>;

interface BodyCorrespondenceData {
  nodes: Readonly<Record<BodyNodeType, Readonly<Record<string, BodyNodeData>>>>;
  /** Sanskrit word and name of each tattva; the nodes themselves are the tree's elements. */
  tattvas: Readonly<Record<BodyTattva, BodyNodeData>>;
  planets: Readonly<Record<BodyPlanet, BodyRows<BodyPlanetRelation>>>;
  signs: Readonly<Record<BodySign, BodyRows<BodySignRelation>>>;
}

/** The body tables: nodes by type, and the rows that link planets and signs to them. */
export const BODY_CORRESPONDENCES = freezeTextData(raw) as unknown as BodyCorrespondenceData;

/**
 * Where each table comes from and how the texts were read. These are symbolic correspondences,
 * not medical information.
 */
export const BODY_CORRESPONDENCES_METHOD = Object.freeze({
  description: {
    en: "Symbolic correspondences of the grahas and the signs with the parts of the body, the seven tissues (dhatus), the three humours (doshas), the tastes, the grains and the five elements (tattvas), as the classical texts list them. They are traditional associations for study and reading, not medical information: they diagnose nothing and give no advice on health or food.",
    pt: "Correspondências simbólicas dos grahas e dos signos com as partes do corpo, os sete tecidos (dhatus), os três humores (doshas), os sabores, os grãos e os cinco elementos (tattvas), como os textos clássicos as listam. São associações tradicionais para estudo e leitura, não informação médica: não diagnosticam nada e não dão conselhos de saúde ou de alimentação.",
  },
  references: {
    planet: {
      dhatu: "BPHS 3.31",
      dosha: "BPHS 3.23-30",
      taste: "BPHS 3.34",
      grain: "Phaladeepika 2.28",
      tattva: "BPHS 3.20; Phaladeepika 2.27",
    },
    /** Rows whose source differs from their table's: BPHS 3.20 names no tattva for the luminaries. */
    planetOverrides: {
      tattva: {
        Sun: "Phaladeepika 2.27",
        Moon: "Phaladeepika 2.27",
      },
    } as Readonly<Partial<Record<BodyPlanetRelation, Readonly<Partial<Record<BodyPlanet, string>>>>>>,
    sign: {
      bodyPart: "BPHS 4.4-4.5",
      dosha: "BPHS 4.5",
    },
  },
  notes: [
    {
      id: "sign-dosha-order",
      en: "BPHS 4.5 gives the signs' doshas in the order pitta, vata, all three, kapha from Aries, so the earth signs are vata and the air signs hold all three. The description of Gemini (4.9) calls it windy, and some later tables swap the earth and air signs for that reason. The data follows 4.5.",
      pt: "BPHS 4.5 dá os doshas dos signos na ordem pitta, vata, os três, kapha a partir de Áries, então os signos de terra são vata e os de ar têm os três. A descrição de Gêmeos (4.9) o chama de ventoso, e algumas tabelas posteriores trocam os signos de terra e de ar por isso. Os dados seguem 4.5.",
    },
    {
      id: "kalapurusha-limbs",
      en: "The limbs follow BPHS 4.4: from Sagittarius on, thighs, knees, shanks and feet. Some later tables move them (buttocks for Sagittarius) or give the neck to a sign; the verse names no neck.",
      pt: "Os membros seguem BPHS 4.4: de Sagitário em diante, coxas, joelhos, canelas e pés. Algumas tabelas posteriores os deslocam (nádegas para Sagitário) ou dão o pescoço a um signo; o verso não cita o pescoço.",
    },
    {
      id: "mars-majja",
      en: "Mars's dhatu, majja, is read as marrow. Some read it as nerve tissue.",
      pt: "O dhatu de Marte, majja, é lido como medula. Há quem o leia como tecido nervoso.",
    },
    {
      id: "multiple-doshas",
      en: "The Moon is vata and kapha (3.24), Venus kapha with vata (3.28) and Mercury all three (3.26). Ketu is vata because 3.30 says Ketu is like Rahu.",
      pt: "A Lua é vata e kapha (3.24), Vênus kapha com vata (3.28) e Mercúrio os três (3.26). Ketu é vata porque 3.30 diz que Ketu é como Rahu.",
    },
    {
      id: "lunar-nodes-off-graph",
      en: "Rahu and Ketu are not planet nodes of the tree, so their dosha and grain are in the tables and lookups but not in the graph.",
      pt: "Rahu e Ketu não são nós de planeta da árvore, então seu dosha e seu grão estão nas tabelas e nas consultas, mas não no grafo.",
    },
    {
      id: "graha-tattva",
      en: "A graha's tattva links it to the tree's element node. BPHS 3.20 gives the five elements of Mars to Saturn (Mars fire, Mercury earth, Jupiter ether, Venus water, Saturn air); Phaladeepika 2.27 gives the same five and adds the Sun (fire) and the Moon (water). Rahu and Ketu have none.",
      pt: "O tattva de um graha o liga ao nó de elemento da árvore. BPHS 3.20 dá os cinco elementos de Marte a Saturno (Marte fogo, Mercúrio terra, Júpiter éter, Vênus água, Saturno ar); Phaladeepika 2.27 dá os mesmos cinco e acrescenta o Sol (fogo) e a Lua (água). Rahu e Ketu não têm nenhum.",
    },
    {
      id: "tattva-ether",
      en: "Jupiter's tattva is akasha, ether. The tree has an Ether element node of its own, so the edge goes there; ether is never folded into fire, water, earth or air.",
      pt: "O tattva de Júpiter é akasha, o éter. A árvore tem um nó de elemento Éter próprio, então a ligação vai para ele; o éter nunca é incorporado ao fogo, à água, à terra ou ao ar.",
    },
  ],
});

const PLANET_RELATIONS: Readonly<Record<BodyPlanetRelation, BodyTargetType>> = {
  dhatu: BodyTypes.DHATU,
  dosha: BodyTypes.DOSHA,
  taste: BodyTypes.TASTE,
  grain: BodyTypes.GRAIN,
  tattva: WesternAstrologyTypes.WESTERN_ELEMENT,
};

function planetReference(relation: BodyPlanetRelation, planet: BodyPlanet): string {
  const refs = BODY_CORRESPONDENCES_METHOD.references;
  return refs.planetOverrides[relation]?.[planet] ?? refs.planet[relation];
}

const SIGN_RELATIONS: Readonly<Record<BodySignRelation, BodyNodeType>> = {
  bodyPart: BodyTypes.BODY_PART,
  dosha: BodyTypes.DOSHA,
};

/** One body node as a lookup returns it. `label` is `name` in the requested language. */
export interface BodyCorrespondenceItem<T extends BodyTargetType = BodyTargetType> {
  id: NodeId<T>;
  type: T;
  key: string;
  sanskrit: string;
  name: BodyText;
  label: string;
  /** Classical verse the row comes from. */
  reference: string;
}

export interface PlanetBodyCorrespondences {
  planet: BodyPlanet;
  dhatus: BodyCorrespondenceItem<BodyTypes.DHATU>[];
  doshas: BodyCorrespondenceItem<BodyTypes.DOSHA>[];
  tastes: BodyCorrespondenceItem<BodyTypes.TASTE>[];
  grains: BodyCorrespondenceItem<BodyTypes.GRAIN>[];
  /** The graha's element; `id` is the tree's element node (`westernElement:Fire`). */
  tattvas: BodyCorrespondenceItem<WesternAstrologyTypes.WESTERN_ELEMENT>[];
}

export interface SignBodyCorrespondences {
  sign: BodySign;
  bodyParts: BodyCorrespondenceItem<BodyTypes.BODY_PART>[];
  doshas: BodyCorrespondenceItem<BodyTypes.DOSHA>[];
}

function pickLabel(name: BodyText, language?: string) {
  return language?.startsWith("pt") ? name.pt : name.en;
}

function lookupName<K extends string>(table: Readonly<Record<K, unknown>>, value: string): K | undefined {
  const plain = value.includes(":") ? value.slice(value.indexOf(":") + 1) : value;
  const wanted = plain.trim().toLowerCase();
  return (Object.keys(table) as K[]).find((key) => key.toLowerCase() === wanted);
}

/** The node id of a body table entry, e.g. `bodyNodeId(BodyTypes.DHATU, "bone")` is `dhatu:bone`. */
export function bodyNodeId<T extends BodyNodeType>(type: T, key: string): NodeId<T> {
  return id(type, key);
}

/**
 * A body node's data, or undefined when the key is not in the table. For the element type it
 * returns the tattva's Sanskrit word and name (key "Fire", "Ether", ...).
 */
export function getBodyNodeData(type: BodyTargetType, key: string): BodyNodeData | undefined {
  if (type === WesternAstrologyTypes.WESTERN_ELEMENT) {
    return (BODY_CORRESPONDENCES.tattvas as Readonly<Record<string, BodyNodeData>>)[key];
  }
  return BODY_CORRESPONDENCES.nodes[type][key];
}

/** Every node of one body type, in table order. */
export function listBodyCorrespondenceNodes<T extends BodyNodeType>(type: T, language?: string) {
  return Object.entries(BODY_CORRESPONDENCES.nodes[type]).map(([key, data]) => ({
    id: bodyNodeId(type, key),
    type,
    key,
    sanskrit: data.sanskrit,
    name: { ...data.name },
    label: pickLabel(data.name, language),
  }));
}

function toItems<T extends BodyTargetType>(
  type: T,
  keys: readonly string[] | undefined,
  reference: string,
  language?: string
): BodyCorrespondenceItem<T>[] {
  return (keys ?? []).map((key) => {
    const data = getBodyNodeData(type, key);
    if (!data) throw new Error(`Unknown ${type} "${key}" in the body tables`);
    return {
      id: id(type, key),
      type,
      key,
      sanskrit: data.sanskrit,
      name: { ...data.name },
      label: pickLabel(data.name, language),
      reference,
    };
  });
}

/**
 * The dhatu, doshas, taste, grain and tattva of a graha. Accepts a planet name ("Sun",
 * case-insensitive) or its tree id (`planet:Sun`); Rahu and Ketu have a dosha and a grain only.
 * Unknown planets (the outer planets, Earth) return undefined.
 */
export function getPlanetBodyCorrespondences(
  planet: string,
  language?: string
): PlanetBodyCorrespondences | undefined {
  const key = lookupName(BODY_CORRESPONDENCES.planets, planet);
  if (!key) return undefined;
  const row = BODY_CORRESPONDENCES.planets[key];
  const ref = (relation: BodyPlanetRelation) => planetReference(relation, key);
  return {
    planet: key,
    dhatus: toItems(BodyTypes.DHATU, row.dhatu, ref("dhatu"), language),
    doshas: toItems(BodyTypes.DOSHA, row.dosha, ref("dosha"), language),
    tastes: toItems(BodyTypes.TASTE, row.taste, ref("taste"), language),
    grains: toItems(BodyTypes.GRAIN, row.grain, ref("grain"), language),
    tattvas: toItems(WesternAstrologyTypes.WESTERN_ELEMENT, row.tattva, ref("tattva"), language),
  };
}

/**
 * The limb of the Kalapurusha and the doshas of a sign. Accepts a sign name ("Aries",
 * case-insensitive) or its tree id (`westernZodiacSign:Aries`).
 */
export function getSignBodyCorrespondences(
  sign: string,
  language?: string
): SignBodyCorrespondences | undefined {
  const key = lookupName(BODY_CORRESPONDENCES.signs, sign);
  if (!key) return undefined;
  const row = BODY_CORRESPONDENCES.signs[key];
  const refs = BODY_CORRESPONDENCES_METHOD.references.sign;
  return {
    sign: key,
    bodyParts: toItems(BodyTypes.BODY_PART, row.bodyPart, refs.bodyPart, language),
    doshas: toItems(BodyTypes.DOSHA, row.dosha, refs.dosha, language),
  };
}

/** One planet or sign row as graph edges: the relation, the target node and its reference. */
export interface BodyCorrespondenceRow {
  from: { kind: "planet"; name: BodyPlanet } | { kind: "sign"; name: BodySign };
  relation: BodyPlanetRelation | BodySignRelation;
  target: NodeId<BodyTargetType>;
  reference: string;
}

/** Every planet and sign row flattened, as the tree's body bridge links them. */
export function listBodyCorrespondenceRows(): BodyCorrespondenceRow[] {
  const rows: BodyCorrespondenceRow[] = [];
  const refs = BODY_CORRESPONDENCES_METHOD.references;
  for (const [name, row] of Object.entries(BODY_CORRESPONDENCES.planets) as [BodyPlanet, BodyRows<BodyPlanetRelation>][]) {
    for (const relation of Object.keys(PLANET_RELATIONS) as BodyPlanetRelation[]) {
      for (const key of row[relation] ?? []) {
        rows.push({
          from: { kind: "planet", name },
          relation,
          target: id(PLANET_RELATIONS[relation], key),
          reference: planetReference(relation, name),
        });
      }
    }
  }
  for (const [name, row] of Object.entries(BODY_CORRESPONDENCES.signs) as [BodySign, BodyRows<BodySignRelation>][]) {
    for (const relation of Object.keys(SIGN_RELATIONS) as BodySignRelation[]) {
      for (const key of row[relation] ?? []) {
        rows.push({
          from: { kind: "sign", name },
          relation,
          target: bodyNodeId(SIGN_RELATIONS[relation], key),
          reference: refs.sign[relation],
        });
      }
    }
  }
  return rows;
}

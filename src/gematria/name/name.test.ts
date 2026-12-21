import { describe, expect, it } from "vitest";
import {
  calculateGematria,
  getNameDualMatters,
  getNameMissingLetters,
  getNameMissingNumbers,
  getNameNearestMasterNumber,
  getNameOppositions,
  getNamePaths,
  getNameReading,
  getNameReadingTexts,
  getNameRegents,
  getNameSoulLevel,
  getNameStrength,
  getNameTheme,
  getNameThemes,
  getOppositeArkAnnu,
  NAME_READING_TEXT_DATA,
  NAME_THEMES,
  NameReadingError,
  parseName,
  SOUL_BODIES,
  BRAIN_STATES,
} from "../index";

const letters = (ids: readonly { latinLetterId: string }[]) => ids.map(row => row.latinLetterId.split(":")[1]);

describe("getNameReading", () => {
  it("counts each Ark Annu as a share of the letters", () => {
    const { paths, regents, letterCount } = getNameReading("Maria");
    expect(letterCount).toBe(5);
    expect(paths.map(path => path.arkAnnu)).toEqual(Array.from({ length: 22 }, (_, index) => index + 1));
    expect(paths[0]).toMatchObject({ count: 2, percentage: 40 });
    expect(paths.reduce((sum, path) => sum + path.count, 0)).toBe(5);
    expect(paths.reduce((sum, path) => sum + path.percentage, 0)).toBeCloseTo(100);
    expect(regents).toEqual([1]);
  });

  it("returns every regent that ties", () => {
    expect(getNameReading("ABBA").regents).toEqual([1, 2]);
  });

  it("measures each theme by how much the name carries of its Ark Annu", () => {
    expect(getNameTheme("GEGA", "adaptive-capacity")).toEqual({ id: "adaptive-capacity", arkAnnu: 3, count: 2, percentage: 50 });
    expect(getNameTheme("GEGA", "magnetism")).toEqual({ id: "magnetism", arkAnnu: 5, count: 1, percentage: 25 });
    expect(() => getNameTheme("GEGA", "unknown" as never)).toThrow(RangeError);

    const themes = getNameThemes("GEGA"), paths = getNamePaths("GEGA");
    expect(themes.map(theme => theme.arkAnnu)).toEqual([3, ...Array.from({ length: 18 }, (_, index) => index + 5)]);
    for (const { arkAnnu, percentage } of themes) expect(percentage).toBe(paths[arkAnnu - 1].percentage);
  });

  it("gathers what each function returns alone, from text or a parsed name", () => {
    const name = "JOÃO DA SILVA";
    const reading = getNameReading(name);
    for (const input of [name, parseName(name)]) {
      expect(reading.paths).toEqual(getNamePaths(input));
      expect(reading.regents).toEqual(getNameRegents(input));
      expect(reading.themes).toEqual(getNameThemes(input));
      expect(reading.oppositions).toEqual(getNameOppositions(input));
      expect(reading.dualMatters).toEqual(getNameDualMatters(input));
      expect(reading.missingNumbers).toEqual(getNameMissingNumbers(input));
      expect(reading.missingLetters).toEqual(getNameMissingLetters(input));
      expect(reading.strength).toEqual(getNameStrength(input));
      expect(reading.nearestMasterNumber).toEqual(getNameNearestMasterNumber(input));
    }
    expect(reading.soulLevel).toEqual(getNameSoulLevel("JOÃO"));
  });

  it("pairs each Ark Annu of the name with its opposite", () => {
    const { oppositions } = getNameReading("CLARA");
    expect(oppositions.map(row => [row.arkAnnu, row.oppositeArkAnnu, row.oppositeCount])).toEqual([
      [1, 22, 0], [11, 12, 1], [12, 11, 1], [20, 3, 0],
    ]);
    for (let arkAnnu = 1; arkAnnu <= 22; arkAnnu++) {
      expect(getOppositeArkAnnu(getOppositeArkAnnu(arkAnnu))).toBe(arkAnnu);
    }
    for (const invalid of [0, 23, 1.5, NaN]) expect(() => getOppositeArkAnnu(invalid)).toThrow(RangeError);
  });

  it("gives the neighbours of each dual letter without crossing words", () => {
    const [first, last, ...rest] = getNameReading("OTTO").dualMatters;
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ position: 0, before: null, after: { latinLetterId: "latinLetter:T" } });
    expect(last).toMatchObject({ position: 3, before: { latinLetterId: "latinLetter:T" }, after: null });
    // O opens the word on another path than it closes it.
    expect(first.arkAnnu).not.toBe(last.arkAnnu);

    const words = getNameReading("LEO SA").dualMatters;
    expect(words.map(row => [row.word, row.position, row.before?.latinLetterId, row.after?.latinLetterId])).toEqual([
      [0, 2, "latinLetter:E", undefined],
      [1, 0, undefined, "latinLetter:A"],
    ]);
    // The S of a digraph is not a letter of its own.
    expect(getNameReading("SHANE").dualMatters).toEqual([]);
  });

  it("lists absent numbers by letter value and absent letters by spelling", () => {
    const { missingNumbers, missingLetters } = getNameReading("MAGNUMAGUIAR");
    expect(missingNumbers.map(row => row.number)).toEqual([2, 4, 5, 7, 8, 9]);
    expect(missingNumbers.find(row => row.number === 4)!.reducedFrom).toEqual(["hebrewLetter:Mem"]);
    expect(missingNumbers.find(row => row.number === 7)!.reducedFrom).toEqual([]);
    expect(letters(missingLetters).join("")).toBe("BCDEFHJKLOPQSTVWXYZ");
    expect(missingLetters.find(row => letters([row])[0] === "J")!.arkAnnuPresent).toBe(true);
    expect(missingLetters.find(row => letters([row])[0] === "B")!.arkAnnuPresent).toBe(false);

    // Digraphs and special letters count as the letters written.
    const written = letters(getNameReading("THAÇÃ").missingLetters);
    for (const letter of ["T", "H", "A", "C"]) expect(written).not.toContain(letter);
  });

  it("reads the soul level from the first name and keeps its master number", () => {
    const full = getNameReading("DAVID COSTA").soulLevel;
    expect(full).toEqual(getNameReading("DAVID").soulLevel);
    expect(full.number).toBe(calculateGematria("DAVID").synthesis.finalValue);

    const compound = getNameReading("ANA MARIA COSTA", { firstName: "Ana Maria" }).soulLevel;
    expect(compound.name).toBe("ANA MARIA");
    expect(compound.reductionSteps).toEqual(calculateGematria("ANA MARIA").synthesis.reductionSteps);

    // Vowels and consonants of 11 each: 22, which reduces to 4.
    const master = getNameReading("DZAI").soulLevel;
    expect(master).toMatchObject({ number: 4, masterNumber: 22, bodyId: SOUL_BODIES[3], brainStateId: BRAIN_STATES[3] });
    expect(getNameReading("DA").soulLevel.masterNumber).toBeNull();
  });

  it("finds the number shared by vowels and consonants", () => {
    expect(getNameReading("DZAI").strength).toEqual({ present: true, numbers: [11, 2], sameSum: true });
    // 1 and 10 meet only after the reduction.
    expect(getNameReading("JA").strength).toEqual({ present: true, numbers: [1], sameSum: false });
    expect(getNameReading("DA").strength).toEqual({ present: false, numbers: [], sameSum: false });
  });

  it("finds the next master number from the synthesis", () => {
    expect(getNameReading("DA").nearestMasterNumber).toEqual({ from: 5, reached: null, next: 11, distance: 6 });
    expect(getNameReading("DZAI").nearestMasterNumber).toEqual({ from: 22, reached: 22, next: 33, distance: 11 });
  });

  it("reads accents, spacing and case like calculateGematria", () => {
    const reading = getNameReading("JOÃO DA SILVA");
    expect(reading.gematria).toEqual(calculateGematria("JOÃO DA SILVA"));
    expect(calculateGematria("JOÃO".normalize("NFD"))).toEqual(calculateGematria("JOÃO"));
    expect(getNameReading("JOÃO").gematria.synthesis.originalSum).toBe(27);
    expect(getNameReading("  joão   da\tsilva ")).toEqual(reading);
    expect(getNameReading("JOÃO DA SILVA".normalize("NFD"))).toEqual(reading);
    // A digraph is one letter, and a final Mem stays on its path.
    expect(getNameReading("THEO").letterCount).toBe(3);
    expect(getNameReading("MIRIAM").paths[12].count).toBe(2);
  });

  it("rejects a name without letters", () => {
    for (const name of ["", "   ", "123", "--"]) expect(() => getNameReading(name)).toThrow(NameReadingError);
    expect(() => getNameReading("MARIA", { firstName: " " })).toThrow(NameReadingError);
  });
});

describe("getNameReadingTexts", () => {
  it("has every text in both languages for every id a reading can return", () => {
    const en = getNameReadingTexts(), pt = getNameReadingTexts("pt-BR");
    for (const texts of [en, pt]) {
      expect(Object.keys(texts.themes)).toEqual(Object.keys(NAME_THEMES));
      expect(Object.keys(texts.missingNumbers)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
      expect(Object.keys(texts.soulBodies)).toEqual([...SOUL_BODIES]);
      expect(Object.keys(texts.brainStates)).toEqual([...BRAIN_STATES]);
      const strings: string[] = [];
      JSON.stringify(texts, (_key, value) => (typeof value === "string" ? strings.push(value) : value));
      expect(strings).toHaveLength(19 * 2 + 9 * 3 + 9 * 2 + 9);
      for (const text of strings) expect(text.trim()).toBeTruthy();
    }
    expect(pt).not.toEqual(en);
    expect(getNameReadingTexts("es")).toEqual(en);
    expect(Object.isFrozen(NAME_READING_TEXT_DATA.missingNumbers["1"].advice)).toBe(true);
  });
});

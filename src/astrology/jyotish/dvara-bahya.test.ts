import { describe, expect, it } from "vitest";
import { getDvaraBahya, readDvaraSign } from "./dvara-bahya";
import type { NineLongitudes } from "./jaimini-strength";

const SIGNS = ["Ar", "Ta", "Ge", "Cn", "Le", "Vi", "Li", "Sc", "Sg", "Cp", "Aq", "Pi"];
const s = (name: string) => SIGNS.indexOf(name);
const outside = (door: string, from: string) => { const r = getDvaraBahya(s(door), s(from)); return [SIGNS[r.bahya], SIGNS[r.bahyaByZodiac]]; };

describe("Dvara and bahya", () => {
  it("gives both outsides of every maha of a Taurus lagna, always forward", () => {
    const table: [string, string, string][] = [
      ["Ta", "Ta", "Ge"], ["Ge", "Cn", "Le"], ["Cn", "Vi", "Li"], ["Le", "Sc", "Sg"], ["Vi", "Cp", "Aq"], ["Li", "Pi", "Ar"],
      ["Sc", "Ta", "Ge"], ["Sg", "Cn", "Le"], ["Cp", "Vi", "Li"], ["Aq", "Sc", "Sg"], ["Pi", "Cp", "Aq"], ["Ar", "Pi", "Ar"],
    ];
    for (const [door, first, second] of table) expect([door, ...outside(door, "Ta")]).toEqual([door, first, second]);
  });
  it("counts an antar from the sign of its maha", () => {
    expect(outside("Li", "Le")[0]).toBe("Sg");
    expect(outside("Li", "Cn")[0]).toBe("Cp");
  });
  it("counts from the lagna of the varga read: one Cancer maha, four outsides", () => {
    expect(["Ta", "Ar", "Cp", "Vi"].map((lagna) => outside("Cn", lagna)[0])).toEqual(["Vi", "Li", "Cp", "Ta"]);
  });
});

describe("readDvaraSign", () => {
  const at = (sign: string, degree = 15) => s(sign) * 30 + degree;
  const CHART: NineLongitudes = { sun: at("Ge"), moon: at("Cp"), mars: at("Cp"), mercury: at("Ar"), jupiter: at("Ta"), venus: at("Ar"), saturn: at("Aq"), rahu: at("Pi"), ketu: at("Vi") };
  const read = (sign: string, placed: Partial<NineLongitudes> = {}) => readDvaraSign(s(sign), { ...CHART, ...placed });

  it("reads the grahas in the sign, and leaves out a malefic in its own sign or better", () => {
    expect(read("Ge")).toMatchObject({ basis: "join", harmful: ["sun"], protected: false });
    expect(read("Aq")).toMatchObject({ basis: "join", harmful: [] });
    expect(read("Pi").harmful).toEqual(["rahu"]);
  });
  it("reads the aspects where the sign is empty", () => {
    // Sagittarius is empty: the Sun in Gemini and the nodes aspect it.
    expect(read("Sg")).toMatchObject({ basis: "aspect", harmful: ["sun", "rahu", "ketu"] });
  });
  it("is protected by Jupiter joining or aspecting, but not by a debilitated Jupiter", () => {
    expect(read("Ta").protected).toBe(true);
    expect(read("Li").protected).toBe(true);
    expect(read("Ta", { jupiter: at("Cp") }).protected).toBe(false);
  });
});

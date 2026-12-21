import { describe, expect, it } from "vitest";
import { CHAKRA_PROFILES, CHAKRAS, getChakraProfile, listChakraProfiles, MUSICAL_NOTES, SPHERES } from "./index";

/** A value with every string replaced, so the two languages can be compared by structure. */
function shape(value: unknown): unknown {
  if (typeof value === "string") return value.trim() ? "text" : "empty";
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]));
  }
  return value;
}

describe("getChakraProfile", () => {
  it("resolves an id and a number, and rejects anything else", () => {
    expect(getChakraProfile("heart")).toEqual(getChakraProfile(4));
    for (const unknown of [0, 8, 1.5, NaN, "unknown" as never]) expect(getChakraProfile(unknown)).toBeUndefined();
  });

  it("lists the seven in order, whole in both languages", () => {
    const en = listChakraProfiles(), pt = listChakraProfiles("pt-BR");
    expect(en.map(profile => profile.id)).toEqual([...CHAKRAS]);
    expect(en.map(profile => profile.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(shape(en)).toEqual(shape(pt));
    expect(JSON.stringify(shape(en))).not.toContain("empty");
    expect(pt[0].name).not.toBe(en[0].name);
    expect(Object.isFrozen(CHAKRA_PROFILES.root.name)).toBe(true);
  });

  it("points to known spheres and notes, with octaves that double", () => {
    for (const { sphere, mantraNote, frequencyNote, frequencies } of listChakraProfiles()) {
      expect(Object.values(SPHERES)).toContain(sphere);
      expect(MUSICAL_NOTES).toHaveProperty(mantraNote);
      expect(MUSICAL_NOTES).toHaveProperty(frequencyNote);
      expect(frequencies.map(hz => hz / frequencies[0])).toEqual([1, 2, 4]);
    }
  });
});

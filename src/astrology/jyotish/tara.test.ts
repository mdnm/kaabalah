import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { NAKSHATRA_IDS } from "./nakshatra";
import { getChandraAshtama, getChandraAvastha, getPersonalMoonCondition, getTara } from "./tara";

const nak = (id: (typeof NAKSHATRA_IDS)[number], pada = 1, elapsedFraction = 0) => ({
  nakshatraIndex: NAKSHATRA_IDS.indexOf(id),
  pada,
  elapsedFraction,
});

describe("Tara", () => {
  it("reproduces the book's example: Mula to Shatabhisha is the 6th, Sadhaka, favorable", () => {
    const t = getTara(nak("Mula"), nak("Shatabhisha"));
    expect(t.count).toBe(6);
    expect(t.tara).toEqual({ number: 6, name: "Sadhaka", favorable: true });
    expect(t.paryaya).toBe(1);
  });

  it("wraps to Parama Maitra at the ninth and marks the special counts", () => {
    expect(getTara(nak("Ashwini"), nak("Ashlesha")).tara).toEqual({ number: 9, name: "Parama Maitra", favorable: true });
    expect(getTara(nak("Ashwini"), nak("Ashwini")).janma).toBe("janma");
    expect(getTara(nak("Ashwini"), nak("Magha")).janma).toBe("anujanma");
    expect(getTara(nak("Ashwini"), nak("Mula")).janma).toBe("trijanma");
    expect(getTara(nak("Ashwini"), nak("Revati")).twentySeventh).toBe(true);
    expect(getTara(nak("Ashwini"), nak("Revati")).paryaya).toBe(3);
    expect(getTara(nak("Ashwini"), nak("Shravana")).vainasika).toEqual({ present: true, exempt: false });
    expect(getTara(nak("Rohini"), nak("Purva_Bhadrapada")).vainasika).toEqual({ present: true, exempt: true });
  });

  it("counts the 88th pada from the natal Moon's pada", () => {
    // 87 padas after Ashwini 1 is the 88th: nakshatra 21 (Shravana), pada 4.
    expect(getTara(nak("Ashwini", 1), nak("Shravana", 4)).eightyEighthPada).toBe(true);
    expect(getTara(nak("Ashwini", 1), nak("Shravana", 3)).eightyEighthPada).toBe(false);
  });
});

describe("Chandra Ashtama and Chandra Avastha", () => {
  it("types Chandra Ashtama by the Tara count", () => {
    expect(getChandraAshtama(0, 7, 14)).toEqual({ present: true, type: "Suddha" });
    expect(getChandraAshtama(0, 7, 18)).toEqual({ present: true, type: "Siddha" });
    expect(getChandraAshtama(0, 7, 20)).toEqual({ present: true, type: "Kshaya" });
    expect(getChandraAshtama(0, 6, 14)).toEqual({ present: false, type: null });
  });

  it("reproduces the book's worked example with the example rule (Moon at 3 Sagittarius in Mula)", () => {
    const moon = nak("Mula", 1, 3 / (40 / 3));
    const aries = getChandraAvastha(0, moon, "example");
    expect(aries.nadi).toBe(14);
    expect(aries.units).toBeCloseTo(97.244, 3);
    expect(aries).toMatchObject({ number: 9, name: "Bhukta" });
    expect(getChandraAvastha(1, moon, "example").name).toBe("Jvara");
  });

  it("reads the remainder by default, cycling every 2.5 degrees", () => {
    const moon = nak("Mula", 1, 3 / (40 / 3));
    expect(getChandraAvastha(0, moon).number).toBe(2);
    expect(getChandraAvastha(0, moon).name).toBe("Nasa");
    // The first 2.5 degrees of Ashwini are the first avastha; the next are the second.
    expect(getChandraAvastha(3, nak("Ashwini", 1, 0)).name).toBe("Jaya");
    expect(getChandraAvastha(3, nak("Ashwini", 1, 3 / (40 / 3))).name).toBe("Hasya");
  });
});

describe("Tara from the ephemeris", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("counts the Moon of a moment from the natal Moon in the chosen frames", () => {
    const natalDate = new Date("1990-06-15T12:30:00Z");
    const r = getPersonalMoonCondition({ natalDate, date: natalDate });
    expect(r.tara.count).toBe(1);
    expect(r.tara.janma).toBe("janma");
    expect(r.moon).toEqual(r.natalMoon);
    const later = getPersonalMoonCondition({ natalDate, date: new Date("2026-12-06T12:00:00Z"), nakshatraFrame: "lahiri", rasiFrame: "lahiri" });
    expect(later.nakshatraFrame).toBe("lahiri");
    expect(later.tara.count).toBe(((later.moon.nakshatraIndex - later.natalMoon.nakshatraIndex + 27) % 27) + 1);
  });
});

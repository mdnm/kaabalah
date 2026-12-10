import { describe, expect, it } from "vitest";
import {
  DVADASHAVARGI_DIVISIONS,
  getDvadashavargiBala,
  getDvadashavargiPlacement,
  type DvadashavargiDivision,
} from "./tajika-dvadasha";

const chart = { sun: 15, moon: 32, mars: 277, mercury: 61, jupiter: 250, venus: 181, saturn: 312 } as const;

describe("Dvadashavargi placements", () => {
  it("maps all twelve divisions for a longitude outside Aries", () => {
    const placements = DVADASHAVARGI_DIVISIONS.map(d => getDvadashavargiPlacement(38, d));
    expect(placements.map(p => [p.signIndex, p.lord])).toEqual([
      [1, "venus"], [null, "moon"], [1, "venus"], [4, "sun"], [null, "mercury"],
      [7, "mars"], [8, "jupiter"], [10, "saturn"], [11, "jupiter"], [0, "mars"],
      [1, "venus"], [4, "sun"],
    ]);
  });

  it("reverses Hora and Panchamsa by parity and changes rulership exactly at a boundary", () => {
    expect(getDvadashavargiPlacement(0, 2).lord).toBe("sun");
    expect(getDvadashavargiPlacement(15, 2).lord).toBe("moon");
    expect(getDvadashavargiPlacement(30, 2).lord).toBe("moon");
    expect(getDvadashavargiPlacement(45, 2).lord).toBe("sun");
    expect([0, 6, 12, 18, 24].map(lon => getDvadashavargiPlacement(lon, 5).lord))
      .toEqual(["mars", "saturn", "jupiter", "mercury", "venus"]);
    expect([30, 36, 42, 48, 54].map(lon => getDvadashavargiPlacement(lon, 5).lord))
      .toEqual(["venus", "mercury", "jupiter", "saturn", "mars"]);
  });

  it("starts D6–D11 continuously across Taurus and includes a fractional boundary in the new part", () => {
    expect(([6, 7, 8, 9, 10, 11] as const).map(d => getDvadashavargiPlacement(30, d).signIndex))
      .toEqual([6, 7, 8, 9, 10, 11]);
    const edge = (17 * 30) / 7;
    expect(getDvadashavargiPlacement(edge - 1e-10, 7).signIndex).toBe(4);
    expect(getDvadashavargiPlacement(edge, 7).signIndex).toBe(5);
    expect(getDvadashavargiPlacement(edge + 1e-10, 7).signIndex).toBe(5);
  });

  it("normalizes the zodiac wrap and computes D3 from trines", () => {
    expect(getDvadashavargiPlacement(360, 12)).toEqual({ division: 12, signIndex: 0, lord: "mars" });
    expect(getDvadashavargiPlacement(-0.2, 12).signIndex).toBe(10);
    expect([30, 40, 50].map(lon => getDvadashavargiPlacement(lon, 3).signIndex)).toEqual([1, 5, 9]);
    expect(() => getDvadashavargiPlacement(0, 13 as DvadashavargiDivision)).toThrow(RangeError);
  });
});

describe("Dvadashavargi Bala", () => {
  it("reads friendship from the annual chart and preserves contrary nature evidence", () => {
    const withFriend = getDvadashavargiBala({ ...chart, mars: 65 }).sun;
    expect(withFriend.divisions[0]).toMatchObject({
      relationship: "friend", lord: "mars", signIndex: 0, lordNature: "cruel",
      dignityVerdict: "auspicious", verdict: "mixed",
      auspiciousReasons: ["friendly", "exaltation"], inauspiciousReasons: ["cruel-lord"],
    });
    const withEnemy = getDvadashavargiBala({ ...chart, mars: 95 }).sun;
    expect(withEnemy.divisions[0]).toMatchObject({
      relationship: "enemy", dignityVerdict: "mixed", verdict: "mixed",
      auspiciousReasons: ["exaltation"], inauspiciousReasons: ["inimical", "cruel-lord"],
    });
  });

  it("checks fall in the divisional sign and leaves Hora without sign dignity", () => {
    const sun = getDvadashavargiBala({ ...chart, sun: 17 }).sun;
    expect(sun.divisions[3]).toMatchObject({ division: 4, signIndex: 6, lord: "venus" });
    expect(sun.divisions[3].inauspiciousReasons).toContain("fall");
    expect(sun.divisions[1]).toMatchObject({ division: 2, signIndex: null, lord: "moon" });
    expect(sun.divisions[1].auspiciousReasons).not.toContain("exaltation");
    expect(sun.divisions[1].inauspiciousReasons).not.toContain("fall");
  });

  it("changes Moon and Mercury nature only when the corresponding condition holds", () => {
    const waxing = getDvadashavargiBala({ ...chart, moon: 32, mercury: 61 });
    const waning = getDvadashavargiBala({ ...chart, moon: 250, mercury: 15 });
    expect(waxing.sun.divisions[1].lordNature).toBe("benefic");
    expect(waning.sun.divisions[1].lordNature).toBe("cruel");
    expect(waxing.mercury.divisions[0]).toMatchObject({ lord: "mercury", lordNature: "benefic" });
    expect(waning.sun.divisions[9]).toMatchObject({ lord: "mercury", lordNature: "cruel" });
  });

  it("counts each division once and guards against nonfinite input", () => {
    const result = getDvadashavargiBala(chart);
    expect(result.sun).toMatchObject({
      auspicious: 6, inauspicious: 0, mixed: 6, neutral: 0, net: 6,
      dignityOnly: { auspicious: 6, inauspicious: 2, mixed: 1, neutral: 3, net: 4 },
    });
    for (const { auspicious, inauspicious, mixed, neutral, net, dignityOnly } of Object.values(result)) {
      expect(auspicious + inauspicious + mixed + neutral).toBe(12);
      expect(net).toBe(auspicious - inauspicious);
      expect(dignityOnly.auspicious + dignityOnly.inauspicious + dignityOnly.mixed + dignityOnly.neutral).toBe(12);
    }
    expect(() => getDvadashavargiBala({ ...chart, venus: Infinity })).toThrow(/venus/);
  });
});

import { describe, expect, it } from "vitest";
import { calculateTimeLagnas } from "./time-lagnas";

describe("calculateTimeLagnas", () => {
  it("reproduces the BPHS worked arithmetic at 12 ghatis and 30 vighatis", () => {
    const result = calculateTimeLagnas({ sunOrigin: "sunrise", elapsedMinutes: 300, sunriseSunLongitude: 132 });
    expect(result.elapsedGhatis).toBe(12.5);
    expect(result.advanceDegrees).toEqual({ bhava: 75, hora: 150, ghatika: 375 });
    expect(result.longitudes).toEqual({ bhava: 207, hora: 282, ghatika: 147 });
  });

  it("uses the observed sunrise interval only for the sunrise-day basis", () => {
    const input = { sunOrigin: "birth", birthSunLongitude: 10, elapsedMinutes: 710 } as const;
    const scaled = calculateTimeLagnas({ ...input, timeBasis: "sunrise-day", sunriseDayMinutes: 1420 });
    expect(scaled).toMatchObject({
      elapsedMinutes: 710, rateMinutes: 720, elapsedGhatis: 30,
      longitudes: { bhava: 190, hora: 10, ghatika: 190 },
    });
    expect(scaled.method.ghatiMinutes).toBe(1420 / 60);
    expect(calculateTimeLagnas(input).rateMinutes).toBe(710);
    for (const sunriseDayMinutes of [0, -1, NaN, 710, Infinity]) {
      expect(() => calculateTimeLagnas({ ...input, timeBasis: "sunrise-day", sunriseDayMinutes })).toThrow();
    }
    expect(() => calculateTimeLagnas({ ...input, timeBasis: "other" } as never)).toThrow();
  });

  it("starts at the same solar longitude and advances by fractional signs", () => {
    expect(calculateTimeLagnas({ sunOrigin: "sunrise", elapsedMinutes: 0, sunriseSunLongitude: -1 }).longitudes)
      .toEqual({ bhava: 359, hora: 359, ghatika: 359 });
    expect(calculateTimeLagnas({ sunOrigin: "sunrise", elapsedMinutes: 2, sunriseSunLongitude: 359 }).longitudes)
      .toEqual({ bhava: 359.5, hora: 0, ghatika: 1.5 });
  });

  it("starts from the birth Sun by default and never takes a sunrise Sun for it", () => {
    const input = { birthSunLongitude: 10, elapsedMinutes: 300 };
    expect(calculateTimeLagnas(input)).toEqual(calculateTimeLagnas({ ...input, sunOrigin: "birth" }));
    expect(() => calculateTimeLagnas({ elapsedMinutes: 0, sunriseSunLongitude: 1 } as never)).toThrow(/solar longitude/);
    expect(() => calculateTimeLagnas({ ...input, sunOrigin: "noon" } as never)).toThrow(/sunOrigin/);
  });

  it("requires a finite sunrise Sun and finite non-negative elapsed minutes", () => {
    expect(() => calculateTimeLagnas({ sunOrigin: "sunrise", elapsedMinutes: -1, sunriseSunLongitude: 0 })).toThrow();
    expect(() => calculateTimeLagnas({ sunOrigin: "sunrise", elapsedMinutes: Infinity, sunriseSunLongitude: 0 })).toThrow();
    expect(() => calculateTimeLagnas({ sunOrigin: "sunrise", elapsedMinutes: 10, sunriseSunLongitude: NaN })).toThrow();
  });
});

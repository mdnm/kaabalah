import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getTimeLagnas, getYogadaChart } from "./time-lagnas-chart";
import { getYamakotiVara } from "./yamakoti";

const date = new Date("2024-03-20T12:00:00Z");

describe("Yamakoti time lagnas", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("defaults to the birth Sun, Hindu sunrise and the sunrise day", () => {
    const chart = getTimeLagnas({ date });
    expect(chart).toEqual(getTimeLagnas({ date, sunOrigin: "birth", sunrise: "hindu", timeBasis: "sunrise-day" }));
    expect(chart.sunriseMethod).toMatchObject({ sunOrigin: "birth", sunrise: "hindu", timeBasis: "sunrise-day" });
    expect(chart.longitudes).not.toEqual(getTimeLagnas({ date, sunOrigin: "sunrise" }).longitudes);
    expect(() => getTimeLagnas({ date, sunOrigin: "noon" } as never)).toThrow(/sunOrigin/);
  });

  it("uses the preceding Yamakoti sunrise and retains fractional clock minutes", () => {
    const chart = getTimeLagnas({ date, sunrise: "hindu", timeBasis: "clock", sunOrigin: "sunrise", strictEphemeris: true });
    expect(chart.sunrise.toISOString()).toBe("2024-03-19T19:04:27.092Z");
    expect(chart.nextSunrise.toISOString()).toBe("2024-03-20T19:04:09.281Z");
    expect(chart.originSunLongitude).toBeCloseTo(359.667455, 5);
    expect(chart.elapsedMinutes).toBeCloseTo(1015.548467, 5);
    expect(chart.longitudes.ghatika).toBeCloseTo(189.103038, 5);
  });

  it("starts a new interval at sunrise, resetting all three lagnas to the sunrise Sun", () => {
    const { nextSunrise } = getTimeLagnas({ sunOrigin: "sunrise", date });
    const before = getTimeLagnas({ sunOrigin: "sunrise", date: new Date(nextSunrise.getTime() - 1) });
    const at = getTimeLagnas({ sunOrigin: "sunrise", date: nextSunrise });
    expect(before.nextSunrise).toEqual(nextSunrise);
    expect(at.sunrise).toEqual(nextSunrise);
    expect(at.elapsedMinutes).toBe(0);
    expect(at.longitudes).toEqual({
      bhava: at.originSunLongitude,
      hora: at.originSunLongitude,
      ghatika: at.originSunLongitude,
    });
  });

  it("scales to sixty ghatis between actual sunrise boundaries", () => {
    const input = { date, sunOrigin: "birth", timeBasis: "sunrise-day" } as const;
    const { sunrise, nextSunrise, elapsedMinutes, sunriseDayMinutes, elapsedGhatis } = getTimeLagnas(input);
    expect(sunriseDayMinutes).toBe((+nextSunrise - +sunrise) / 60000);
    expect(elapsedGhatis).toBeCloseTo(60 * elapsedMinutes / sunriseDayMinutes, 12);
    const before = getTimeLagnas({ ...input, date: new Date(+nextSunrise - 1) });
    expect(before.elapsedGhatis).toBeLessThan(60);
    expect(before.elapsedGhatis).toBeCloseTo(60, 5);
    expect(getTimeLagnas({ ...input, date: nextSunrise }).elapsedGhatis).toBe(0);
  });

  it("uses each sunrise convention without changing the existing Yamakoti vara default", () => {
    const apparent = getTimeLagnas({ sunOrigin: "sunrise", date, sunrise: "apparent" });
    const refractedCenter = getTimeLagnas({ sunOrigin: "sunrise", date, sunrise: "center-refracted" });
    const hindu = getTimeLagnas({ sunOrigin: "sunrise", date, sunrise: "hindu" });
    expect(apparent.sunrise.getTime()).toBeLessThan(refractedCenter.sunrise.getTime());
    expect(refractedCenter.sunrise.getTime()).toBeLessThan(hindu.sunrise.getTime());
    expect(hindu.sunrise).toEqual(getYamakotiVara(date).sunrise);
    expect(refractedCenter.sunriseMethod.sunriseDefinition).toBe("disc-centre-with-standard-refraction");
  });

  it("can advance from the birth Sun on the same elapsed clock", () => {
    const options = { date, latitude: 0, longitude: 0, sunrise: "center-refracted" } as const;
    const chart = getYogadaChart({ ...options, sunOrigin: "birth" });
    const sunriseOrigin = getTimeLagnas({ ...options, sunOrigin: "sunrise" });
    expect(chart.timeLagnas.sunrise).toEqual(sunriseOrigin.sunrise);
    expect(chart.timeLagnas.advanceDegrees).toEqual(sunriseOrigin.advanceDegrees);
    expect(chart.timeLagnas.originJulianDayUt).toBe(chart.natal.julianDayUt);
    expect(chart.timeLagnas.originSunLongitude).toBeCloseTo(chart.natal.longitudes.sun, 10);
    expect(chart.timeLagnas.method.sunOrigin).toBe("birth");
  });

  it("changes the natal horizon by place while the Yamakoti lagnas stay fixed", () => {
    const first = getYogadaChart({ sunOrigin: "sunrise", date, latitude: 0, longitude: 0 });
    const second = getYogadaChart({ sunOrigin: "sunrise", date, latitude: 0, longitude: 90 });
    expect(first.timeLagnas).toEqual(second.timeLagnas);
    expect(first.natal.longitudes).toEqual(second.natal.longitudes);
    expect(first.natal.ascendant).not.toBe(second.natal.ascendant);
    expect(first.rows.slice(0, 9)).toEqual(second.rows.slice(0, 9));
  });

  it("uses Lahiri consistently and keeps the selected nodes opposite in D1", () => {
    const chart = getYogadaChart({ sunOrigin: "sunrise", date, latitude: 0, longitude: 0, frame: "lahiri", node: "true" });
    const tropical = getTimeLagnas({ sunOrigin: "sunrise", date });
    expect(chart.timeLagnas.sunrise).toEqual(tropical.sunrise);
    expect(chart.timeLagnas.originSunLongitude).toBeLessThan(tropical.originSunLongitude);
    expect(chart.timeLagnas.originSunLongitude).toBeGreaterThan(tropical.originSunLongitude - 25);
    expect(chart.natal.frame).toBe("lahiri");
    expect(chart.natal.node).toBe("true");
    expect(Math.abs(chart.natal.longitudes.rahu - chart.natal.longitudes.ketu)).toBeCloseTo(180, 10);
    const mean = getYogadaChart({ sunOrigin: "sunrise", date, latitude: 0, longitude: 0, frame: "lahiri", node: "mean" });
    expect(mean.natal.node).toBe("mean");
    expect(mean.natal.longitudes.rahu).not.toBeCloseTo(chart.natal.longitudes.rahu, 3);
  });
});

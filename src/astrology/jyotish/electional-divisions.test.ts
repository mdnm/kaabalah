import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findLunations } from "../lunations";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getHora } from "./hora";
import { getNadika, getNadikaReferenceTable } from "./nadika";
import { getPanchanga } from "./panchanga";
import { getTithyamsa, getTithyamsaReferenceTable, tithyamsaFromElongation } from "./tithyamsa";

it("repeats Nadika names and Saturn meanings after thirty while continuing the ruler cycle", () => {
  const rows = getNadikaReferenceTable();
  expect(rows).toHaveLength(60);
  expect(rows[0]).toMatchObject({ number: 1, nakshatraId: "Vishakha", rulers: { Saturn: "Saturn" } });
  expect(rows[1].rulers.Saturn).toBe("Moon");
  expect(rows[26].nakshatraId).toBe("Swati");
  expect(rows.slice(27, 30).map((row) => row.name)).toEqual(["Jyotsna", "Sandhya", "Maitri"]);
  expect(rows[30]).toMatchObject({ number: 31, nakshatraId: "Vishakha", rulers: { Saturn: "Mercury" } });
  expect(rows[30].saturnVaraEffect).toEqual(rows[0].saturnVaraEffect);
});

it("classifies fixed angular sectors and retains the two Abhijit conventions", () => {
  expect(tithyamsaFromElongation(0)).toMatchObject({ number: 1, tithi: { number: 1 } });
  expect(tithyamsaFromElongation(0.399999).number).toBe(1);
  expect(tithyamsaFromElongation(0.4).number).toBe(2);
  expect(tithyamsaFromElongation(359.999)).toMatchObject({ number: 30, tithi: { number: 30 } });
  expect(tithyamsaFromElongation(180)).toMatchObject({ number: 1, tithi: { number: 16 } });
  expect(tithyamsaFromElongation(-0.2).elapsedFraction).toBeCloseTo(0.5);
  const rows = getTithyamsaReferenceTable();
  expect(rows[7]).toMatchObject({ name: "Abhijit / Vidhi", nakshatraId: "Abhijit", lord: "moon" });
  expect(rows[7].description?.en).toContain("Mercury");
  expect(rows[22]).toMatchObject({ name: "Vidhatri", nakshatraId: "Rohini", lord: "moon" });
  expect(rows[22].description?.en).toContain("Some astrologers");
  expect(rows.filter((row) => row.unfavorableForBeneficialActivities).map(({ number }) => number))
    .toEqual([1, 2, 4, 10, 11, 12, 15, 16, 17, 21, 22]);
});

describe("electional schedules", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("uses the Hora Vara boundaries for all sixty Nadikas", () => {
    const date = new Date("2026-11-28T06:30:00Z");
    const result = getNadika({ date });
    const hora = getHora({ date });
    expect(result.varaRuler).toBe("Saturn");
    expect(result.current.varaEffect?.en).toBeTruthy();
    expect(result.nadikas[0].start).toEqual(hora.sunrise);
    expect(result.nadikas[59].end).toEqual(hora.nextSunrise);
    expect(getNadika({ date: result.nadikas[30].start }).current.number).toBe(31);
    expect(getNadika({ date: hora.nextSunrise }).current.number).toBe(1);
    expect(getNadika({ date: hora.nextSunrise }).current.varaEffect).toBeNull();
  });

  it("solves all Tithyamsa boundaries in angle, including the wrap at a new moon", () => {
    const date = new Date("2026-11-25T06:30:00Z");
    const result = getTithyamsa({ date });
    const panchanga = getPanchanga({ date, latitude: 23.1765, longitude: 75.7885 });
    if (!panchanga.available) throw new Error("Missing Panchanga");
    expect(result.tithi.number).toBe(panchanga.tithi.atDate.number);
    expect(result.current.number).toBe(tithyamsaFromElongation(panchanga.elongation.atDate).number);
    expect(result.tithyamsas).toHaveLength(30);
    expect(result.tithyamsas[0].start).toEqual(result.tithi.start);
    expect(result.tithyamsas[29].end).toEqual(result.tithi.end);
    result.tithyamsas.slice(1).forEach(({ start }, index) => {
      expect(start).toEqual(result.tithyamsas[index].end);
    });
    const edge = result.tithyamsas[7].start.getTime();
    expect(getTithyamsa({ date: new Date(edge - 1000) }).current.number).toBe(7);
    expect(getTithyamsa({ date: new Date(edge + 1000) }).current.number).toBe(8);

    const [lunation] = findLunations({
      start: new Date("2026-11-01T00:00:00Z"),
      end: new Date("2026-11-15T00:00:00Z"),
      phases: ["new"],
    }).lunations;
    const newMoon = lunation.instant.getTime();
    const before = getTithyamsa({ date: new Date(newMoon - 1000) });
    const after = getTithyamsa({ date: new Date(newMoon + 1000) });
    expect(before).toMatchObject({ tithi: { number: 30 }, current: { number: 30 } });
    expect(after).toMatchObject({ tithi: { number: 1 }, current: { number: 1 } });
    expect(Math.abs(after.tithi.start.getTime() - newMoon)).toBeLessThan(3);
  });
});

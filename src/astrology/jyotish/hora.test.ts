import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getHora, getHoraRulerTable } from "./hora";

it("reconstructs the published seven Vara columns and their Hora cycle", () => {
  const rows = getHoraRulerTable();
  expect(rows).toHaveLength(24);
  expect(rows[0].rulers).toEqual({ Sun: "Sun", Moon: "Moon", Mars: "Mars", Mercury: "Mercury", Jupiter: "Jupiter", Venus: "Venus", Saturn: "Saturn" });
  expect(Object.values(rows[12].rulers)).toEqual(["Jupiter", "Venus", "Saturn", "Sun", "Moon", "Mars", "Mercury"]);
  expect(Object.values(rows[23].rulers)).toEqual(["Mercury", "Jupiter", "Venus", "Saturn", "Sun", "Moon", "Mars"]);
  for (const [index, row] of rows.entries()) {
    expect(row.number).toBe(index + 1);
    expect(row.rulers).toEqual(rows[index % 7].rulers);
  }
});

describe("Yamakoti Hora", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("agrees with the Vara change in the book's Los Angeles example to within a minute", () => {
    const sunday = getHora({ date: new Date("2000-03-19T10:00:00-08:00") });
    const monday = getHora({ date: new Date("2000-03-19T11:06:00-08:00") });
    const bookBoundary = Date.parse("2000-03-19T11:04:31-08:00");
    expect(sunday.varaRuler).toBe("Sun");
    expect(monday.varaRuler).toBe("Moon");
    expect(sunday.nextSunrise).toEqual(monday.sunrise);
    expect(Math.abs(monday.sunrise.getTime() - bookBoundary)).toBeLessThan(60_000);
    expect(getHora({ date: monday.sunrise }).current).toEqual(monday.horas[0]);
    expect(getHora({ date: new Date(monday.sunrise.getTime() - 1) }).current.number).toBe(24);
  });

  it("partitions the entire day into 24 equal half-open intervals", () => {
    const result = getHora({ date: new Date("2026-11-25T06:30:00Z") });
    expect(result.horas).toHaveLength(24);
    expect(result.horas[0].start).toEqual(result.sunrise);
    expect(result.horas[23].end).toEqual(result.nextSunrise);
    result.horas.forEach((hora, index) => {
      expect(Math.abs(hora.end.getTime() - hora.start.getTime() - result.horaMinutes * 60_000)).toBeLessThan(1);
      expect(hora.ruler).toBe(getHoraRulerTable()[index].rulers[result.varaRuler]);
      expect(getHora({ date: hora.start }).current).toEqual(hora);
      if (index > 0) expect(hora.start).toEqual(result.horas[index - 1].end);
    });
    expect(() => getHora({ date: new Date(NaN) })).toThrow(/valid Date/);
  });
});

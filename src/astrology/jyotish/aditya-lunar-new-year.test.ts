import { afterAll, beforeAll, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getAdityaLunarNewYear } from "./aditya-lunar-new-year";

beforeAll(async () => {
  await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
});
afterAll(() => closeSwissEph());

it.each([
  [2026, "2026-02-17T12:01:09Z"],
  [2027, "2027-02-06T15:56:08Z"],
] as const)("resolves the conjunction before Pisces in %i", (year, expected) => {
  const result = getAdityaLunarNewYear(year, { strictEphemeris: true });
  expect(Math.abs(+result.conjunctionUtc - Date.parse(expected))).toBeLessThan(2000);
  expect(result.conjunctionUtc < result.solarIngressUtc).toBe(true);
  expect(result.solarIngressUtc.getUTCFullYear()).toBe(year);
  expect(result.sunLongitude).toBeCloseTo(result.moonLongitude, 6);
});

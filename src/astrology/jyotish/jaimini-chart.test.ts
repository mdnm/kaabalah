import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { calculateHousesAtJulianDay, closeSwissEph, getSwissEph, HouseSystem } from "../swisseph";
import { getJaiminiChart } from "./jaimini-chart";

const instant = {
  sunOrigin: "sunrise" as const,
  date: new Date("2024-03-20T12:00:00Z"),
  latitude: 51.5,
  longitude: 0,
  strictEphemeris: true,
};
const june = { ...instant, date: new Date("2024-06-20T14:00:00Z") };

describe("getJaiminiChart", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("uses the actual tenth cusp for Upapada and preserves repeated cusp signs", () => {
    const chart = getJaiminiChart(instant);
    const { natal, vargas } = chart;
    const swiss = calculateHousesAtJulianDay(2460390, instant.latitude, instant.longitude, HouseSystem.CAMPANUS);
    expect(natal).toMatchObject({ julianDayUt: 2460390, houseSystem: HouseSystem.CAMPANUS, lagnaSignIndex: 3 });
    expect(natal.cusps).toEqual(swiss.houses.slice(1, 13));
    expect(natal.cusps[9]).toBeCloseTo(358.376573, 5);
    expect(vargas.map(({ division }) => division)).toEqual([1]);
    expect(vargas[0]!.padas.cuspSignIndices).toEqual([3, 4, 5, 5, 6, 8, 9, 10, 11, 11, 0, 2]);
    // Pisces to Jupiter in Taurus is third. The third from Taurus is Cancer.
    const { upapada, cuspPadas, rasiPadas } = vargas[0]!.padas;
    expect(upapada).toMatchObject({
      base: "tenth", baseSignIndex: 11, signLord: "jupiter", lordSignIndex: 1,
      distance: 3, countDirection: "forward", projectedSignIndex: 3, signIndex: 3, exception: null,
    });
    expect(rasiPadas[11]).toMatchObject({ sourceSignIndex: 11, signIndex: 3 });
    expect(cuspPadas[8]).toMatchObject({ house: 9, sourceSignIndex: 11, signIndex: 3 });
    expect(cuspPadas[9]).toMatchObject({ house: 10, sourceSignIndex: 11, signIndex: 3 });

    const wholeSign = getJaiminiChart({ ...instant, houseSystem: HouseSystem.WHOLE_SIGN });
    expect(wholeSign.natal.cusps[9]).toBe(0);
    const mc = getJaiminiChart({ ...instant, houseSystem: HouseSystem.WHOLE_SIGN, tenthSource: "mc" });
    expect(mc.vargas[0]!.padas.upapada.baseSignIndex).toBe(11);
    expect(mc.vargas[0]!.padas.cuspPadas[9]!.sourceSignIndex).toBe(0);
    expect(wholeSign.vargas[0]!.padas.upapada).toMatchObject({
      base: "tenth", baseSignIndex: 0, signLord: "mars", lordSignIndex: 10, distance: 11, signIndex: 8,
    });
  });

  it("anchors Lahiri whole-sign cusps to the Lahiri lagna and shifts quadrant cusps in the same frame", () => {
    const tropical = getJaiminiChart(june);
    const lahiri = getJaiminiChart({ ...june, frame: "lahiri", node: "true" });
    const shift = tropical.natal.ascendant - lahiri.natal.ascendant;
    expect(shift).toBeCloseTo(24.197898, 5);
    expect(lahiri.natal).toMatchObject({ frame: "lahiri", node: "true", lagnaSignIndex: 5 });
    for (const [i, cusp] of tropical.natal.cusps.entries()) {
      expect(lahiri.natal.cusps[i]).toBeCloseTo((cusp - shift + 360) % 360, 8);
    }
    expect(lahiri.vargas[0]!.padas.upapada).toMatchObject({ baseSignIndex: 3, lordSignIndex: 7, signIndex: 11 });

    const wholeSign = getJaiminiChart({ ...june, frame: "lahiri", node: "true", houseSystem: HouseSystem.WHOLE_SIGN });
    expect(wholeSign.natal.cusps).toEqual([150, 180, 210, 240, 270, 300, 330, 0, 30, 60, 90, 120]);
    expect(wholeSign.vargas[0]!.padas.upapada).toMatchObject({
      baseSignIndex: 2, signLord: "mercury", distance: 1, projectedSignIndex: 2,
      signIndex: 11, exception: "source-to-tenth",
    });
  });

  it("changes relative sign positions from even origins while keeping forward constructions intact", () => {
    const input = { ...june, frame: "lahiri", divisions: [1, 9], dashaSignIndex: 5 } as const;
    const parity = getJaiminiChart(input);
    const forward = getJaiminiChart({ ...input, counting: "forward" });
    expect(parity.method.counting).toBe("odd-even");
    expect(forward.method.counting).toBe("forward");
    expect(parity.karakamsha).toMatchObject({ atmakaraka: "saturn", signIndex: 1 });
    expect(parity.vargas[1]!.padas.bodySignIndices).toMatchObject({ jupiter: 0, ketu: 2, saturn: 1 });
    expect(parity.vargas[1].focalBhavas.atmakaraka).toBe("saturn");
    expect(parity.vargas[1].focalBhavas.bhavas[0].signIndex).toBe(parity.vargas[1].padas.lagnaSignIndex);
    expect(parity.vargas[0].focalBhavas).toEqual(parity.focalBhavas);
    expect(parity.karakamsha.houses).toMatchObject({ jupiter: 2, ketu: 12, saturn: 1 });
    expect(forward.karakamsha.houses).toMatchObject({ jupiter: 12, ketu: 2, saturn: 1 });
    expect(parity.kemadruma.dasha).toMatchObject({ signIndex: 5, second: { signIndex: 4 }, eighth: { signIndex: 10 } });
    expect(forward.kemadruma.dasha).toMatchObject({ signIndex: 5, second: { signIndex: 6 }, eighth: { signIndex: 0 } });
    expect(parity.vargas).toEqual(forward.vargas);
    expect(parity.focalBhavas).toEqual(forward.focalBhavas);
    expect(parity.argala).toEqual(forward.argala);
    expect(parity.chara.years).toEqual(forward.chara.years);
    expect(parity.chara.years.find(({ signIndex }) => signIndex === 3)).toMatchObject({
      lord: "moon", lordSignIndex: 7, direction: 1, count: 4, years: 4,
    });

    const oddOrigin = { ...instant, frame: "tropical" } as const;
    const odd = getJaiminiChart(oddOrigin);
    expect(odd.karakamsha.signIndex).toBe(2);
    expect(odd.karakamsha.houses).toEqual(getJaiminiChart({ ...oddOrigin, counting: "forward" }).karakamsha.houses);
  });

  it("reads focal bhavas on the cusps, projected into each division", () => {
    const { focalBhavas, vargas } = getJaiminiChart({ ...instant, divisions: [1, 9] });
    expect(focalBhavas.method.geometry).toBe("cusps");
    // Two cusps in Virgo and two in Pisces; none in Scorpio or Taurus.
    expect(focalBhavas.bhavas.map((b) => b.signIndex)).toEqual([3, 4, 5, 5, 6, 8, 9, 10, 11, 11, 0, 2]);
    for (const { focalBhavas: focal, padas } of vargas) {
      expect(focal.bhavas.map((b) => b.signIndex)).toEqual(padas.cuspSignIndices);
    }
    const whole = getJaiminiChart({ ...instant, houseSystem: HouseSystem.WHOLE_SIGN, divisions: [9] });
    expect(whole.focalBhavas.bhavas.map((b) => b.signIndex)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 2]);
    // The first bhava is the projected ascendant, not the projected start of its sign.
    expect(whole.vargas[0].focalBhavas.bhavas[0].signIndex).toBe(whole.vargas[0].padas.lagnaSignIndex);
  });

  it.each([
    ["twelfth", 2, "mercury", 10],
    ["second", 4, "sun", 8],
  ] as const)("uses the %s sign from the lagna when that Upapada base is selected", (base, baseSignIndex, signLord, signIndex) => {
    const chart = getJaiminiChart({ ...instant, upapadaBase: base });
    expect(chart.method.upapadaBase).toBe(base);
    expect(chart.vargas[0]!.padas.upapada).toMatchObject({ base, baseSignIndex, signLord, signIndex });
  });

  it("projects cusps and rulers into each requested varga using the selected D2 variant", () => {
    const divisions = [2, 9, 2] as const;
    const opposite = getJaiminiChart({ ...instant, divisions });
    const parasari = getJaiminiChart({ ...instant, divisions, d2: "parasari" });
    expect(opposite.vargas.map(({ division }) => division)).toEqual([2, 9]);
    expect(opposite.method.d2).toBe("opposite");
    expect(parasari.method.d2).toBe("parasari");
    expect(opposite.vargas[0]!.padas).toMatchObject({
      vargaOptions: { d2: "opposite" }, lagnaSignIndex: 9, tenthCuspSignIndex: 5,
      bodySignIndices: { mercury: 6, sun: 0 },
      upapada: { baseSignIndex: 5, lordSignIndex: 6, signIndex: 7 },
    });
    expect(parasari.vargas[0]!.padas).toMatchObject({
      vargaOptions: { d2: "parasari" }, lagnaSignIndex: 4, tenthCuspSignIndex: 4,
      bodySignIndices: { sun: 4 },
      upapada: { baseSignIndex: 4, lordSignIndex: 4, signIndex: 1, exception: "source-to-tenth" },
    });
    expect(parasari.vargas[1]!.padas.cuspSignIndices).toEqual(opposite.vargas[1]!.padas.cuspSignIndices);
    expect(opposite.vargas[0]!.shares.rows.find(({ body }) => body === "sun")?.placement.signIndex).toBe(0);
    expect(parasari.vargas[0]!.shares.rows.find(({ body }) => body === "sun")?.placement.signIndex).toBe(4);
  });

  it("uses the D10, D24, and D30 variants for both cusp projection and body placements", () => {
    const divisions = [10, 24, 30] as const;
    const standard = getJaiminiChart({ ...instant, divisions, d10: "standard", d24: "standard", d30: "parasari" });
    const variants = { d10: "reverse-even", d24: "reverse-even", d30: "equal" } as const;
    const alternate = getJaiminiChart({ ...instant, divisions });
    expect(alternate.method).toMatchObject(variants);
    expect(standard.vargas.map(({ padas }) => padas.tenthCuspSignIndex)).toEqual([4, 1, 7]);
    expect(alternate.vargas.map(({ padas }) => padas.tenthCuspSignIndex)).toEqual([10, 5, 10]);
    expect(standard.vargas.map(({ padas }) => padas.bodySignIndices.saturn)).toEqual([11, 0, 11]);
    expect(alternate.vargas.map(({ padas }) => padas.bodySignIndices.saturn)).toEqual([3, 6, 6]);
    for (const { padas, shares } of alternate.vargas) {
      expect(padas.upapada.baseSignIndex).toBe(padas.tenthCuspSignIndex);
      expect(shares.method).toMatchObject(variants);
      expect(shares.rows.find(({ body }) => body === "saturn")?.placement.signIndex).toBe(padas.bodySignIndices.saturn);
    }
  });

  it("switches the forming and obstructing trines without changing Ketu's reversal", () => {
    const ninth = getJaiminiChart(instant);
    const bphs = getJaiminiChart({ ...instant, trine: "bphs" });
    expect(ninth.method.trine).toBe("ninth");
    expect(bphs.method.trine).toBe("bphs");
    // In reverse from Libra, Aquarius is ninth and Gemini is fifth.
    expect(ninth.argala[6]).toMatchObject({ countingDirection: "reverse", trine: "ninth" });
    expect(ninth.argala[6]!.channels).toContainEqual(expect.objectContaining({
      kind: "argala", house: 9, pairedHouse: 5, signIndex: 10, bodies: ["mars"],
    }));
    expect(bphs.argala[6]).toMatchObject({ countingDirection: "reverse", trine: "bphs" });
    expect(bphs.argala[6]!.channels).toContainEqual(expect.objectContaining({
      kind: "virodha", house: 9, pairedHouse: 5, signIndex: 10, bodies: ["mars"],
    }));
    expect(bphs.argala[0]).toMatchObject({ countingDirection: "forward" });
  });

  it("uses the natal Julian day for dasha intervals and applies the Drig timing options", () => {
    const defaults = getJaiminiChart(instant);
    const chart = getJaiminiChart({
      ...instant, depth: 2, yearDays: 360, antarOrder: "same-rule",
      chara: { direction: "ninth-pada" },
      drig: { start: "ninth", peaks: "consecutive", listing: "bphs", years: "sthira" },
    });
    // Without Drig options the first-peak rule runs from Mars (Aquarius, fixed: backward).
    expect(defaults.drig).toMatchObject({
      startBasis: { rule: "mars", marsSignIndex: 10 }, firstPeakDirection: -1, complete: true,
      options: { peaks: "first-peak", listing: "first-peak", years: "variable" },
    });
    expect(defaults.drig.order.slice(0, 4)).toEqual([10, 6, 3, 0]);
    expect(getJaiminiChart({ ...instant, drig: { peaks: "direction" } }).drig)
      .toMatchObject({ startBasis: { rule: "mars", marsSignIndex: 10 }, options: { peaks: "direction", listing: "first-peak" } });
    expect(chart.drig.startBasis).toEqual({ rule: "ninth", marsSignIndex: 10, lagnaSignIndex: 3 });
    expect(chart.drig.options).toMatchObject({
      depth: 2, yearDays: 360, antarOrder: "same-rule", listing: "bphs", peaks: "consecutive", years: "sthira",
    });
    expect(chart.chara.directionSignIndex).toBe(11);
    const first = chart.drig.periods[0]!;
    expect(first).toMatchObject({ signIndex: 11, years: 9, startJd: 2460390, endJd: 2463630 });
    expect(first.subPeriods).toHaveLength(12);
    expect(first.subPeriods![0]).toMatchObject({ years: 0.75, startJd: 2460390, endJd: 2460660 });
    expect(first.subPeriods![11]!.endJd).toBe(first.endJd);
  });
});

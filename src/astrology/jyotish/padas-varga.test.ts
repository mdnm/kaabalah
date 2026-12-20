import { describe, expect, it } from "vitest";
import { getVargaPadas } from "./padas-varga";
import type { Graha } from "./relationships";
import { SUPPORTED_VARGAS } from "./vargas";

const longitudes: Readonly<Record<Graha | "rahu" | "ketu", number>> = {
  sun: 50.25, moon: 141, mars: 4.25, mercury: 66.25, jupiter: 100, venus: 157,
  saturn: 220, rahu: 83, ketu: 263,
};
const cusps = [281, 312, 342, 38.5, 56, 78, 101, 132, 162, 218.5, 236, 258] as const;

describe("varga padas", () => {
  it("uses the supplied tenth cusp in D1 and counts alternate bases from the lagna", () => {
    const result = getVargaPadas(longitudes, cusps);
    expect(result).toMatchObject({ division: 1, lagnaSignIndex: 9, tenthCuspSignIndex: 7 });
    expect(result.upapada).toMatchObject({
      base: "tenth", baseSignIndex: 7, signLord: "mars", lordSignIndex: 0, distance: 6,
      projectedSignIndex: 5, signIndex: 5, sunCondition: { signIndex: 1, malefic: true },
    });
    expect(result.cuspPadas[9]).toMatchObject(result.rasiPadas[7]);
    expect(getVargaPadas(longitudes, cusps, 1, { upapadaBase: "twelfth" }).upapada).toMatchObject({
      base: "twelfth", baseSignIndex: 8, signLord: "jupiter", signIndex: 10,
    });
    expect(getVargaPadas(longitudes, cusps, 1, { upapadaBase: "second" }).upapada).toMatchObject({
      base: "second", baseSignIndex: 10, signLord: "saturn", signIndex: 1,
    });
  });

  it("projects the cusps, rulers, nodes and solar condition independently in D9", () => {
    const result = getVargaPadas(longitudes, cusps, 9);
    expect(result).toMatchObject({
      lagnaSignIndex: 0,
      tenthCuspSignIndex: 5,
      bodySignIndices: { mercury: 7, mars: 1, rahu: 0, ketu: 6 },
      upapada: {
        baseSignIndex: 5, signLord: "mercury", lordSignIndex: 7, distance: 3,
        projectedSignIndex: 9, signIndex: 9, sunCondition: { signIndex: 3, malefic: false },
      },
    });
    expect(getVargaPadas(longitudes, cusps, 9, { upapadaBase: "twelfth" }).upapada.baseSignIndex).toBe(11);
  });

  it("uses the independently projected ascendant for alternate Upapada bases", () => {
    const lagnaLongitude = 300.5; // Aquarius in D1, Libra in D9.
    const fallback = getVargaPadas(longitudes, cusps, 9);
    const explicit = getVargaPadas(longitudes, cusps, 9, { lagnaLongitude });
    expect(fallback.lagnaSource).toBe("first-cusp");
    expect(explicit).toMatchObject({
      lagnaSource: "ascendant-longitude",
      lagnaSignIndex: 6,
      tenthCuspSignIndex: 5,
    });
    expect(explicit.upapada).toEqual(fallback.upapada);
    expect(explicit.cuspPadas).toEqual(fallback.cuspPadas);
    expect(getVargaPadas(longitudes, cusps, 9, { lagnaLongitude, upapadaBase: "twelfth" }).upapada)
      .toMatchObject({ baseSignIndex: 5, signIndex: 9 });
    expect(getVargaPadas(longitudes, cusps, 9, { lagnaLongitude, upapadaBase: "second" }).upapada)
      .toMatchObject({ baseSignIndex: 7, projectedSignIndex: 7, signIndex: 4, exception: "source-to-tenth" });
  });

  it("accepts zero degrees as a supplied ascendant", () => {
    expect(getVargaPadas(longitudes, cusps, 1, { lagnaLongitude: 0, upapadaBase: "twelfth" }))
      .toMatchObject({ lagnaSignIndex: 0, upapada: { baseSignIndex: 11 } });
  });

  it.each(SUPPORTED_VARGAS)("returns all twelve sign and cusp padas in D%i", (division) => {
    const result = getVargaPadas(longitudes, cusps, division);
    expect(result.division).toBe(division);
    expect(result.rasiPadas).toHaveLength(12);
    expect(result.cuspPadas).toHaveLength(12);
    for (const [index, row] of result.cuspPadas.entries()) {
      const { house, ...pada } = row;
      expect(house).toBe(index + 1);
      expect(pada).toEqual(result.rasiPadas[result.cuspSignIndices[index]]);
    }
    expect(result.upapada.signIndex).toBe(result.cuspPadas[9]?.signIndex);
  });

  it("keeps duplicate cusp signs and echoes the selected varga variant", () => {
    const opposite = getVargaPadas(longitudes, cusps, 2);
    const parasari = getVargaPadas(longitudes, cusps, 2, { d2: "parasari" });
    expect(opposite.upapada.baseSignIndex).toBe(7);
    expect(parasari).toMatchObject({
      tenthCuspSignIndex: 3,
      vargaOptions: { d2: "parasari" },
      upapada: { baseSignIndex: 3, signLord: "moon", lordSignIndex: 3, signIndex: 0 },
    });
    expect(new Set(parasari.cuspSignIndices)).toEqual(new Set([3, 4]));
    expect(parasari.rasiPadas).toHaveLength(12);
    expect(parasari.cuspPadas).toHaveLength(12);
  });

  it("rejects absent or nonfinite inputs and unsupported divisions", () => {
    expect(() => getVargaPadas(longitudes, cusps.slice(0, 11))).toThrow("exactly 12");
    expect(() => getVargaPadas(longitudes, Array<number>(12))).toThrow("cuspLongitudes[0]");
    expect(() => getVargaPadas({ ...longitudes, ketu: NaN }, cusps)).toThrow("longitudes.ketu");
    expect(() => getVargaPadas(longitudes, cusps, 1, { lagnaLongitude: Infinity })).toThrow("lagnaLongitude");
    expect(() => getVargaPadas(longitudes, cusps, 5 as never)).toThrow("Unsupported varga D5");
    expect(() => getVargaPadas(longitudes, cusps, 1, { upapadaBase: "unknown" as never })).toThrow("base must be");
  });
});

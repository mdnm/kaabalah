import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import type { DashaLordFacts, ReadoutBody } from "./dasha-lord";
import { getVargaBhavas, getVargasForBhava, readNodes } from "./node-readout";
import { getNodeReadout } from "./node-readout-chart";
import type { Graha } from "./relationships";

// Sign indices: Aries 0 ... Pisces 11. Invented placements, not anyone's chart.
type Signs = Record<ReadoutBody | "lagna", number>;
const baseSigns: Signs = { sun: 0, moon: 3, mars: 9, mercury: 11, jupiter: 3, venus: 1, saturn: 10, rahu: 4, ketu: 10, lagna: 0 };
const facts = (signs: Partial<Signs> = {}, degrees: Partial<Record<ReadoutBody, number>> = {}, cuspSigns?: number[]): DashaLordFacts => ({
  signs: { ...baseSigns, ...signs },
  degrees: { sun: 15, moon: 15, mars: 15, mercury: 15, jupiter: 15, venus: 15, saturn: 15, rahu: 15, ketu: 15, ...degrees },
  cuspSigns,
  moonWaxing: true,
  retrograde: { sun: false, moon: false, mars: false, mercury: false, jupiter: false, venus: false, saturn: false },
});

describe("getVargaBhavas", () => {
  it("derives the primary and secondary bhavas from the varga number", () => {
    expect(getVargaBhavas(1)).toEqual({ division: 1, primary: 1, reduction: null, addition: 1, squareRoot: 1, square: 1 });
    expect(getVargaBhavas(4)).toEqual({ division: 4, primary: 4, reduction: null, addition: 1, squareRoot: 2, square: 7 });
    expect(getVargaBhavas(12)).toEqual({ division: 12, primary: 12, reduction: 3, addition: 6, squareRoot: null, square: 9 });
    expect(getVargaBhavas(16)).toEqual({ division: 16, primary: 4, reduction: 7, addition: 1, squareRoot: 4, square: 4 });
    expect(getVargaBhavas(40)).toEqual({ division: 40, primary: 4, reduction: 4, addition: 1, squareRoot: null, square: 7 });
    expect(getVargaBhavas(60)).toEqual({ division: 60, primary: 12, reduction: 6, addition: 3, squareRoot: null, square: 9 });
  });

  it("rejects a bad division", () => {
    expect(() => getVargaBhavas(0)).toThrow();
    expect(() => getVargaBhavas(2.5)).toThrow();
  });
});

describe("getVargasForBhava", () => {
  it("lists the vargas relating to a bhava, primary first", () => {
    const third = getVargasForBhava(3);
    expect(third.filter((v) => v.relations.includes("primary")).map((v) => v.varga)).toEqual([3, 27]);
    expect(third.map((v) => v.varga)).toEqual(expect.arrayContaining([2, 9, 12]));
    expect(third.find((v) => v.varga === 9)!.relations).toEqual(["square-root"]);
    expect(third.findIndex((v) => v.varga === 27)).toBeLessThan(third.findIndex((v) => v.varga === 2));
  });

  it("finds no varga for a bhava no number reaches", () => {
    expect(getVargasForBhava(11)).toEqual([]);
    expect(() => getVargasForBhava(13)).toThrow();
  });
});

describe("readNodes", () => {
  it("reads each node's lord from the lagna and from the node", () => {
    const r = readNodes(facts());
    expect(r.rahu.role).toBe("develops");
    expect(r.ketu.role).toBe("completes");
    expect(r.rahu.lord.body).toBe("sun");
    expect(r.rahu.lordFromLagna.house).toBe(1);
    expect(r.rahu.lordFromNode).toEqual({ house: 9, meaning: "effortless" });
    expect(r.ketu.lord.body).toBe("saturn");
    expect(r.ketu.lordFromNode).toEqual({ house: 1, meaning: "exclusive-focus" });
    expect(r.ketu.lordWithNode).toBe(true);
  });

  it("weighs completion or development by where the lords stand", () => {
    expect(readNodes(facts())).toMatchObject({ emphasis: "completion", emphasisReasons: ["ketu-lord-with-ketu"] });
    // Saturn (Ketu's lord) with Rahu in Leo, the Sun (Rahu's lord) with Rahu too.
    const dev = readNodes(facts({ saturn: 4, sun: 4 }));
    expect(dev.emphasis).toBe("development");
    expect(dev.emphasisReasons).toEqual(["rahu-lord-with-rahu", "ketu-lord-with-rahu"]);
    expect(dev.harmony).toEqual(expect.arrayContaining(["lord-with-other-node", "lords-together"]));
    expect(readNodes(facts({ saturn: 4, sun: 10 })).emphasis).toBe("both");
    expect(readNodes(facts({ saturn: 2, sun: 2 })).emphasis).toBe("even");
  });

  it("flags the important sub-periods", () => {
    const r = readNodes(facts());
    expect(r.rahu.importantSubPeriods).toEqual([
      { lord: "sun", reasons: ["node-lord"] },
      { lord: "saturn", reasons: ["rahu-gives-saturn"] },
      { lord: "venus", reasons: ["life-changing"] },
      { lord: "ketu", reasons: ["other-node"] },
    ]);
    expect(r.ketu.importantSubPeriods).toEqual([
      { lord: "saturn", reasons: ["node-lord", "joined"] },
      { lord: "mars", reasons: ["ketu-gives-mars"] },
      { lord: "jupiter", reasons: ["enlightening"] },
      { lord: "rahu", reasons: ["other-node"] },
    ]);
  });

  it("lists the joined grahas by distance and the grahas 4th and 10th from a node", () => {
    const r = readNodes(facts({ moon: 4, mercury: 4 }, { moon: 20, mercury: 13 }));
    expect(r.rahu.joined.map((j) => [j.body, j.distance])).toEqual([["mercury", 2], ["moon", 5]]);
    expect(r.rahu.balancing).toEqual([{ house: 4, bodies: [] }, { house: 10, bodies: ["venus"] }]);
  });

  it("collects the vargas from the bhavas the node stands for", () => {
    const r = readNodes(facts({}, {}, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]));
    expect(r.ketu.cusps).toEqual([11]);
    const d4 = r.ketu.vargas.find((v) => v.varga === 4)!;
    expect(d4.always).toBe(true);
    // Saturn with Ketu rules the 10th and the 11th: the D10 relates primarily to the 10th.
    const d10 = r.ketu.vargas.find((v) => v.varga === 10)!;
    expect(d10.primary).toBe(true);
    expect(d10.bhavas.find((b) => b.house === 10)).toMatchObject({ relations: ["primary"], via: ["saturn"] });
    expect(r.rahu.vargas.filter((v) => v.always).map((v) => v.varga)).toEqual([7, 9]);
    // Saturn is a karaka of the D10, D30 and D60.
    expect(r.ketu.vargas.filter((v) => v.karakas.length > 0).map((v) => v.varga)).toEqual([10, 30, 60]);
    expect(d10.karakas).toEqual([{ body: "saturn", as: "saturn" }]);
  });

  it("splits the grahas by where they stand and by the node that approaches, independently", () => {
    // Rahu 15 Leo (135), Ketu 15 Aquarius (315).
    const r = readNodes(facts());
    expect(r.halves).toMatchObject({ rahu: ["moon", "jupiter"], ketu: ["sun", "mars", "mercury", "saturn"], dividing: ["venus"], between: ["sun", "venus"], leaning: "ketu" });
    expect(r.approach).toEqual({ rahu: ["sun", "moon", "mercury", "jupiter", "venus"], ketu: ["mars"], conjunct: ["saturn"], leaning: "rahu" });
    expect(r).not.toHaveProperty("sides");
  });

  // Rahu at `rahu`, the Sun `offset` degrees after it, the other grahas on Ketu.
  const sunAt = (rahu: number, offset: number) => {
    const longitudes = Object.fromEntries(["moon", "mars", "mercury", "jupiter", "venus", "saturn"].map((g) => [g, (rahu + 180) % 360])) as Record<Graha, number>;
    const { halves, approach } = readNodes(facts(), { longitudes: { ...longitudes, sun: (((rahu + offset) % 360) + 360) % 360, rahu } });
    return {
      half: (["rahu", "ketu", "dividing"] as const).filter((k) => halves[k].includes("sun")),
      between: halves.between.includes("sun"),
      approach: (["rahu", "ketu", "conjunct"] as const).filter((k) => approach[k].includes("sun")),
      distance: halves.distances.sun,
    };
  };

  // 0 and 359.9 put the arcs across 0 Aries; 135.7 gives longitudes that are not exact in binary.
  it.each([0, 359.9, 45, 135.7, 270])("covers the four quadrants with Rahu at %d", (rahu) => {
    expect(sunAt(rahu, -45)).toMatchObject({ half: ["rahu"], between: false, approach: ["rahu"] });
    expect(sunAt(rahu, 45)).toMatchObject({ half: ["rahu"], between: false, approach: ["ketu"] });
    expect(sunAt(rahu, 135)).toMatchObject({ half: ["ketu"], between: false, approach: ["ketu"] });
    expect(sunAt(rahu, -135)).toMatchObject({ half: ["ketu"], between: false, approach: ["rahu"] });
  });

  it.each([0, 359.9, 135.7])("puts every limit in one place with Rahu at %d", (rahu) => {
    for (const side of [1, -1]) {
      const approach = [side === 1 ? "ketu" : "rahu"];
      expect(sunAt(rahu, side * 59.99)).toMatchObject({ half: ["rahu"], between: false, approach });
      expect(sunAt(rahu, side * 60)).toMatchObject({ half: ["rahu"], between: true, approach });
      expect(sunAt(rahu, side * 89.99)).toMatchObject({ half: ["rahu"], between: true, approach });
      expect(sunAt(rahu, side * 90)).toMatchObject({ half: ["dividing"], between: true, approach });
      expect(sunAt(rahu, side * 90.01)).toMatchObject({ half: ["ketu"], between: true, approach });
      expect(sunAt(rahu, side * 120)).toMatchObject({ half: ["ketu"], between: true, approach });
      expect(sunAt(rahu, side * 120.01)).toMatchObject({ half: ["ketu"], between: false, approach });
      expect(sunAt(rahu, side * 0.001)).toMatchObject({ half: ["rahu"], approach });
      expect(sunAt(rahu, side * 179.999)).toMatchObject({ half: ["ketu"], approach });
    }
    expect(sunAt(rahu, 0)).toMatchObject({ half: ["rahu"], approach: ["conjunct"] });
    expect(sunAt(rahu, 180)).toMatchObject({ half: ["ketu"], approach: ["conjunct"] });
    const { distance } = sunAt(rahu, 45);
    expect(distance.rahu).toBeCloseTo(45, 9);
    expect(distance.ketu).toBeCloseTo(135, 9);
  });

  it("does not change with the grahas' retrogression", () => {
    const direct = facts();
    const retro = readNodes({ ...direct, retrograde: { ...direct.retrograde, mars: true, mercury: true } });
    expect(retro.approach).toEqual(readNodes(direct).approach);
    expect(retro.halves).toEqual(readNodes(direct).halves);
  });

  it("passes the Lajjitaadi states through when given", () => {
    const states = { saturn: { planet: "saturn" as Graha, avasthas: [] } };
    expect(readNodes(facts(), { lajjitadi: states }).ketu.lord.lajjitadi).toEqual(states.saturn);
    expect(readNodes(facts()).ketu.lord.lajjitadi).toBeNull();
  });
});

describe("getNodeReadout", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("reads both nodes from the ephemeris with the Lajjitaadi states", () => {
    const r = getNodeReadout({ date: new Date(Date.UTC(1990, 5, 15, 12, 30)), latitude: 48.856, longitude: 2.352 });
    expect(r.rahu.signIndex).toBe((r.ketu.signIndex + 6) % 12);
    expect(r.rahu.lord.lajjitadi).not.toBeNull();
    expect(r.lajjitadiNotice).toBeUndefined();
    expect(r.ketu.vargas.some((v) => v.varga === 4 && v.always)).toBe(true);
    const d9 = getNodeReadout({ date: new Date(Date.UTC(1990, 5, 15, 12, 30)), latitude: 48.856, longitude: 2.352, varga: 9 });
    expect(d9.varga).toBe(9);
    expect(d9.rahu.lord.lajjitadi).not.toBeNull();
  });

  it("reads the halves and the approach on the rasi in every varga", () => {
    const input = { date: new Date(Date.UTC(1990, 5, 15, 12, 30)), latitude: 48.856, longitude: 2.352, lajjitadi: false };
    const d1 = getNodeReadout(input);
    const { halves, approach } = d1;
    expect(halves.rahu.length + halves.ketu.length + halves.dividing.length).toBe(7);
    expect(approach.rahu.length + approach.ketu.length + approach.conjunct.length).toBe(7);
    // In an even varga both nodes can fall in one sign, so the varga itself has no such halves.
    for (const varga of [9, 10] as const) {
      const v = getNodeReadout({ ...input, varga });
      expect(v.halves).toEqual(halves);
      expect(v.approach).toEqual(approach);
    }
    const lahiri = getNodeReadout({ ...input, frame: "lahiri" });
    expect(lahiri.approach).toEqual(approach);
    expect(lahiri.halves.rahu).toEqual(halves.rahu);
  });

  it("agrees with the node's real motion: the approaching node reaches the graha's degree first", () => {
    const start = Date.UTC(1990, 5, 15, 12, 30);
    const at = (days: number) => getNodeReadout({ date: new Date(start + days * 86_400_000), latitude: 48.856, longitude: 2.352, lajjitadi: false, node: "mean" });
    const lon = (r: ReturnType<typeof at>, b: Graha | "rahu") => r.facts.facts.signs[b] * 30 + r.facts.facts.degrees[b];
    const r0 = at(0);
    const rahu0 = lon(r0, "rahu");
    const apart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
    const MEAN_NODE_DEGREES_PER_DAY = 360 / 6798.38;
    for (const node of ["rahu", "ketu"] as const) {
      const offset = node === "rahu" ? 0 : 180;
      for (const g of r0.approach[node]) {
        const arc = r0.halves.distances[g][node];
        // In less than half a revolution, so before the other node could get there.
        const later = lon(at(arc / MEAN_NODE_DEGREES_PER_DAY), "rahu") + offset;
        expect(arc).toBeLessThan(180);
        expect(apart(rahu0 + offset, lon(r0, g))).toBeCloseTo(arc, 6);
        expect(apart(later, lon(r0, g))).toBeLessThan(0.5);
      }
    }
  });
});

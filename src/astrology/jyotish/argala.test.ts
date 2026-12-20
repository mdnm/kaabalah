import { describe, expect, it } from "vitest";
import { getArgala } from "./argala";

const channel = (r: ReturnType<typeof getArgala>, house: number) => r.channels.find((c) => c.house === house)!;

describe("getArgala", () => {
  it("uses the ninth-house trine by default and exposes BPHS 31.6", () => {
    const placements = { jupiter: 8, mars: 4 };
    expect(channel(getArgala(0, placements), 9)).toMatchObject({ kind: "argala", signIndex: 8, bodies: ["jupiter"] });
    expect(channel(getArgala(0, placements), 5)).toMatchObject({ kind: "virodha", signIndex: 4, bodies: ["mars"] });
    expect(channel(getArgala(0, placements, { trine: "bphs" }), 5)).toMatchObject({ kind: "argala", signIndex: 4 });
    expect(channel(getArgala(0, placements, { trine: "bphs" }), 9)).toMatchObject({ kind: "virodha", signIndex: 8 });
  });

  it("uses First Strength only after the obstruction is fewer, and requires both conditions", () => {
    const placements = { sun: 1, moon: 1, mars: 11 } as const;
    const strongerVirodha = getArgala(0, placements, { compareFirstStrength: () => "weaker" });
    expect(channel(strongerVirodha, 12).unobstructed).toBe(false);
    const weakerVirodha = getArgala(0, placements, { compareFirstStrength: (a, v) => a === 1 && v === 11 ? "stronger" : "weaker" });
    expect(channel(weakerVirodha, 12).unobstructed).toBe(true);
    const tiedCounts = getArgala(0, { sun: 1, moon: 1, mars: 11, mercury: 11 }, { compareFirstStrength: () => "stronger" });
    expect(channel(tiedCounts, 12).unobstructed).toBe(false);
    expect(channel(getArgala(0, placements), 12).unobstructed).toBeUndefined();
  });

  it("counts nodes for headcount but excludes them from embodied strength count", () => {
    const r = getArgala(0, { jupiter: 1, rahu: 1, moon: 11, saturn: 11 }, { compareFirstStrength: () => "stronger" });
    expect(channel(r, 2)).toMatchObject({ totalCount: 2, embodiedCount: 1 });
    expect(channel(r, 12)).toMatchObject({ totalCount: 2, embodiedCount: 2, unobstructed: false });
    const oneMoreNodeInArgala = getArgala(0, { jupiter: 1, rahu: 1, ketu: 1, moon: 11, saturn: 11 }, { compareFirstStrength: () => "stronger" });
    expect(channel(oneMoreNodeInArgala, 12).unobstructed).toBe(true);
  });

  it("reverses house counting when Ketu occupies the target sign, not for Rahu", () => {
    expect(getArgala("Aries", { ketu: "Aries", jupiter: "Pisces" }).countingDirection).toBe("reverse");
    expect(channel(getArgala("Aries", { ketu: "Aries", jupiter: "Pisces" }), 2).bodies).toEqual(["jupiter"]);
    expect(getArgala("Aries", { rahu: "Aries", jupiter: "Pisces" }).countingDirection).toBe("forward");
  });

  it("marks a malefic-majority 3rd as vipareeta argala", () => {
    expect(channel(getArgala(0, { saturn: 2, mars: 2, moon: 2 }), 3)).toMatchObject({ kind: "argala", vipareeta: true });
    expect(channel(getArgala(0, { moon: 2, mercury: 2 }), 3)).toMatchObject({ kind: "virodha" });
    expect(channel(getArgala(0, { moon: 2, mercury: 2 }), 3)).not.toHaveProperty("vipareeta");
  });
});

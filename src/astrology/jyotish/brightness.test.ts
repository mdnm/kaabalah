import { describe, expect, it } from "vitest";
import { apparentMagnitude, decidePlanetaryWar, phaseAngle, saturnRingTilt } from "./brightness";

describe("apparentMagnitude", () => {
  it("matches published magnitudes at oppositions and elongations", () => {
    // Mars, 2003-08-28 opposition: r 1.381, delta 0.373, Sun-Earth 1.010 (published -2.88).
    expect(apparentMagnitude("mars", { r: 1.381, delta: 0.373, sunDistance: 1.0103 })).toBeCloseTo(-2.88, 1);
    // Jupiter at opposition with r 4.95, delta 3.96 (about -2.9).
    expect(apparentMagnitude("jupiter", { r: 4.95, delta: 3.96, sunDistance: 0.99 })).toBeCloseTo(-2.9, 1);
    // Venus near greatest brilliancy is brighter than -4.5.
    expect(apparentMagnitude("venus", { r: 0.72, delta: 0.43, sunDistance: 1.0 })).toBeLessThan(-4.5);
    // Saturn with open rings is brighter than with the rings edge-on.
    const base = { r: 9.5, delta: 8.5, sunDistance: 1.0 };
    expect(apparentMagnitude("saturn", { ...base, ringTilt: 26 })).toBeLessThan(apparentMagnitude("saturn", { ...base, ringTilt: 0 }));
    expect(() => apparentMagnitude("mars", { r: 0, delta: 1, sunDistance: 1 })).toThrow();
  });

  it("computes the phase angle and the ring tilt in range", () => {
    expect(phaseAngle(2, 1, 1)).toBeCloseTo(0, 9);
    expect(phaseAngle(1, 1, Math.SQRT2)).toBeCloseTo(90, 9);
    const tilt = saturnRingTilt(100, 0.5, 2451545);
    expect(Math.abs(tilt)).toBeLessThanOrEqual(28.1);
  });
});

describe("decidePlanetaryWar", () => {
  it("lets Venus win, then reads the usually dimmer planet by the rule, then the northern declination", () => {
    expect(decidePlanetaryWar("mars", "venus", { mars: 20, venus: -20 })).toEqual({ winner: "venus", loser: "mars", rule: "venus" });
    const south = { mars: -10, mercury: 10 };
    const usual = { mars: 1.5, mercury: -0.5 };
    const reversed = { mars: -2.5, mercury: 0.5 };
    // Default: Mars (usually dimmer than Mercury) wins from the south while it is the fainter one.
    expect(decidePlanetaryWar("mars", "mercury", south, usual)).toEqual({ winner: "mars", loser: "mercury", rule: "dimmer" });
    expect(decidePlanetaryWar("mars", "mercury", south, reversed)).toEqual({ winner: "mercury", loser: "mars", rule: "north" });
    // "brighter": it wins when it is the brighter one.
    expect(decidePlanetaryWar("mars", "mercury", south, reversed, "brighter")).toEqual({ winner: "mars", loser: "mercury", rule: "brightness" });
    expect(decidePlanetaryWar("mars", "mercury", south, usual, "brighter")).toEqual({ winner: "mercury", loser: "mars", rule: "north" });
    // "north", or no magnitudes: the declination alone.
    expect(decidePlanetaryWar("mars", "mercury", south, usual, "north").winner).toBe("mercury");
    expect(() => decidePlanetaryWar("mars", "mercury", south, usual, "bad" as never)).toThrow(/winner rule/);
    expect(decidePlanetaryWar("jupiter", "saturn", { jupiter: -9, saturn: -10 }).winner).toBe("jupiter");
    expect(() => decidePlanetaryWar("jupiter", "saturn", {})).toThrow(/declinations/);
  });
});

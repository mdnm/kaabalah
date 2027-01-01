import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getJyotishChart } from "./index";
import { getUntimedRobustness, type Segment } from "./untimed-robustness";

// An invented civil day in Sao Paulo (UTC-3): 1990-05-17 00:00 to 24:00 local.
const place = { latitude: -23.55, longitude: -46.63 };
const from = new Date("1990-05-17T03:00:00Z");
const to = new Date("1990-05-18T03:00:00Z");

const contiguous = <T>(segments: Segment<T>[]) => {
  expect(segments[0].from.getTime()).toBe(from.getTime());
  expect(segments[segments.length - 1].to.getTime()).toBe(to.getTime());
  for (let i = 1; i < segments.length; i++) expect(segments[i].from.getTime()).toBe(segments[i - 1].to.getTime());
};
const mid = (s: Segment<unknown>) => new Date((s.from.getTime() + s.to.getTime()) / 2);

describe("getUntimedRobustness", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("splits the day into contiguous segments that agree with the chart at each segment's middle", () => {
    const r = getUntimedRobustness({ from, to, ...place });
    expect(r.window.hours).toBe(24);
    for (const segs of [r.moon.signs, r.moon.nakshatras, r.moon.padas, r.lagna.signs, r.lagna.siderealSigns]) contiguous(segs as Segment<unknown>[]);
    // The Moon moves 11 to 16 degrees a day; the lagna passes through every sign.
    expect(r.moon.longitude.arc).toBeGreaterThan(11);
    expect(r.moon.longitude.arc).toBeLessThan(16);
    expect(new Set(r.lagna.signs.map((s) => s.value)).size).toBe(12);
    expect(r.moon.nakshatraFixed).toBe(r.moon.nakshatras.length === 1);
    expect(r.moon.padas.length).toBeGreaterThanOrEqual(r.moon.nakshatras.length);
    for (const s of r.moon.nakshatras) {
      expect(getJyotishChart({ date: mid(s), ...place }).dhruva.points.moon!.nakshatraId).toBe(s.value);
    }
    for (const s of r.lagna.signs) {
      expect(getJyotishChart({ date: mid(s), ...place }).dhruva.points.lagna!.tropical.sign).toBe(s.value);
    }
  });

  it("locates each change to the requested precision", () => {
    const r = getUntimedRobustness({ from, to, ...place, precisionSeconds: 10 });
    const change = r.lagna.signs[1].from.getTime();
    const before = getJyotishChart({ date: new Date(change - 10_000), ...place }).dhruva.points.lagna!.tropical.sign;
    const after = getJyotishChart({ date: new Date(change), ...place }).dhruva.points.lagna!.tropical.sign;
    expect(before).toBe(r.lagna.signs[0].value);
    expect(after).toBe(r.lagna.signs[1].value);
  });

  it("says per karaka whether it holds for the whole window, with the body at each end", () => {
    const r = getUntimedRobustness({ from, to, ...place });
    expect(r.karakas.roles.map((k) => k.abbreviation)).toEqual(["AK", "AmK", "BK", "MK", "PiK", "GK", "DK"]);
    const start = getJyotishChart({ date: from, ...place }).karakas!.entries;
    const end = getJyotishChart({ date: to, ...place }).karakas!.entries;
    for (const [i, role] of r.karakas.roles.entries()) {
      contiguous(role.bodies);
      expect(role.holds).toBe(role.bodies.length === 1);
      expect(role.bodies[0].value).toBe(start.find((e) => e.rank === i + 1)!.body);
      expect(role.bodies[role.bodies.length - 1].value).toBe(end.find((e) => e.rank === i + 1)!.body);
    }
  });

  it("takes a narrower window and the Lahiri nakshatras, and rejects a reversed or overlong one", () => {
    const narrow = getUntimedRobustness({ from: new Date("1990-05-17T12:00:00Z"), to: new Date("1990-05-17T13:00:00Z"), ...place, nakshatraFrame: "lahiri" });
    expect(narrow.nakshatraFrame).toBe("lahiri");
    expect(narrow.moon.longitude.arc).toBeLessThan(1);
    expect(() => getUntimedRobustness({ from: to, to: from, ...place })).toThrow();
    expect(() => getUntimedRobustness({ from, to: new Date(from.getTime() + 4 * 86_400_000), ...place })).toThrow();
  });
});

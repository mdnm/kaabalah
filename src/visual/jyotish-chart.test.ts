import { describe, expect, it } from "vitest";
import { getVargaChart } from "../astrology/jyotish/vargas";
import { generateJyotishChartSvg, type JyotishChartSource } from "./jyotish-chart";

const longitudes = { sun: 15, moon: 100, mars: 200, mercury: 20, jupiter: 280, venus: 40, saturn: 190, rahu: 130, ketu: 310, lagna: 70 };
const chart = getVargaChart(longitudes, 1);
const BODIES = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"];

/** Everything crowded into one sign, the lagna `house` houses before it. */
const crowded = (house: number): JyotishChartSource => ({
  placements: { ...Object.fromEntries(BODIES.map((b, i) => [b, { signIndex: 4, degree: i * 3 }])), lagna: { signIndex: (4 - house + 13) % 12, degree: 1 } },
  cusps: [{ bhava: 11, signIndex: 4 }, { bhava: 12, signIndex: 4 }],
});
/** Boxes of the drawn bodies (glyph plus degrees). */
const boxes = (svg: string) =>
  [...svg.matchAll(/<svg class="jc-ink" x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)"/g)].map(([, x, y, w]) => ({ x: +x, y: +y, w: +w * 2.1, h: +w * 1.15 }));

describe("generateJyotishChartSvg", () => {
  it("draws each point once, in its own sign, in both styles", () => {
    for (const style of ["south", "north"] as const) {
      const svg = generateJyotishChartSvg(chart, { style });
      expect(svg.match(/data-point="/g)).toHaveLength(10);
      for (const [body, sign] of [["sun", "Aries"], ["mars", "Libra"], ["ketu", "Aquarius"], ["lagna", "Gemini"]]) {
        const cell = svg.slice(svg.indexOf(`data-sign="${sign}"`));
        expect(cell.slice(0, cell.indexOf("data-sign=", 12))).toContain(`data-point="${body}"`);
      }
    }
  });

  it("fixes the signs in the south and the houses in the north", () => {
    const north = [...generateJyotishChartSvg(chart, { style: "north" }).matchAll(/data-house="(\d+)" data-sign="(\w+)"/g)].map((m) => m[2]);
    expect(north[0]).toBe("Gemini");
    expect(north[10]).toBe("Aries");
    const cellOf = (lagna: number) => generateJyotishChartSvg(getVargaChart({ ...longitudes, lagna }, 1)).match(/data-sign="Cancer">\n(?:<rect class="jc-tint"[^>]*>\n)?<rect class="jc-line" x="(\d+)" y="(\d+)"/)!.slice(1);
    expect(cellOf(70)).toEqual(["300", "100"]);
    expect(cellOf(95)).toEqual(["300", "100"]);
  });

  it("keeps nine bodies in one sign apart and inside the chart, in every house", () => {
    for (const style of ["south", "north"] as const) for (let house = 1; house <= 12; house++) {
      const list = boxes(generateJyotishChartSvg(crowded(house), { style }));
      expect(list).toHaveLength(9);
      for (const a of list) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(400);
        expect(a.y).toBeGreaterThanOrEqual(0);
        expect(a.y + a.h).toBeLessThanOrEqual(400);
        for (const b of list) if (a !== b) expect(a.x + a.w <= b.x + 0.05 || b.x + b.w <= a.x + 0.05 || a.y + a.h <= b.y + 0.05 || b.y + b.h <= a.y + 0.05).toBe(true);
      }
    }
  });

  it("escapes the title, switches themes and refuses bad options", () => {
    expect(generateJyotishChartSvg(chart, { title: "<A & B>" })).toContain("&lt;A &amp; B&gt;");
    expect(generateJyotishChartSvg(chart, { theme: "auto" })).toContain("prefers-color-scheme: dark");
    expect(generateJyotishChartSvg(chart, { theme: "dark" })).not.toBe(generateJyotishChartSvg(chart));
    expect(generateJyotishChartSvg(chart, { degrees: false })).not.toContain("text-anchor=\"start\"");
    const { lagna: _lagna, ...untimed } = chart.placements;
    expect(generateJyotishChartSvg({ placements: untimed })).toContain("data-chart-style=\"south\"");
    expect(() => generateJyotishChartSvg({ placements: untimed }, { style: "north" })).toThrow();
    expect(() => generateJyotishChartSvg(chart, { style: "east" as never })).toThrow();
    expect(() => generateJyotishChartSvg(chart, { theme: "blue" as never })).toThrow();
  });
});

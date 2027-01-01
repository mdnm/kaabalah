/**
 * Square jyotish charts as SVG: the South Indian layout (signs fixed, clockwise, Aries to Pisces
 * around the square) and the North Indian one (houses fixed, counterclockwise from the top diamond).
 * Takes the output of `getVargaChart`; draws no calculation of its own.
 */

import { generateGlyphSvg } from "./astro-wheel";
import { getAstroGlyph } from "./astro-glyph-registry";

export const JYOTISH_CHART_STYLES = ["south", "north"] as const;
export type JyotishChartStyle = (typeof JYOTISH_CHART_STYLES)[number];
export const JYOTISH_CHART_THEMES = ["light", "dark", "auto"] as const;
export type JyotishChartTheme = (typeof JYOTISH_CHART_THEMES)[number];

/** A varga chart (`getVargaChart` gives this shape). */
export interface JyotishChartSource {
  division?: number;
  /** Key of the lagna in `placements`. Default "lagna". */
  lagnaKey?: string;
  /** Keys: sun to saturn, rahu, ketu and the lagna. `signIndex` 0 is Aries. */
  placements: Readonly<Record<string, { signIndex: number; degree: number }>>;
  /** Bhava cusps in this varga, written as Roman numerals in their signs. */
  cusps?: readonly { bhava: number; signIndex: number }[];
}

export interface JyotishChartSvgOptions {
  /** Default "south". */
  style?: JyotishChartStyle;
  /** "light" (default), "dark", or "auto" (follows prefers-color-scheme, and a `dark` class on a parent). */
  theme?: JyotishChartTheme;
  /** Background fill. Default "transparent". */
  background?: string;
  /** Width and height attributes. Default 400. */
  size?: number | string;
  /** Title: read by screen readers, and written in the centre of the South Indian chart. */
  title?: string;
  /** Write each body's whole degrees. Default true. */
  degrees?: boolean;
}

type Point = readonly [number, number];
interface Item { text?: string; glyph?: string; degree?: number; label: string; accent?: boolean; muted?: boolean }

const SIZE = 400;
const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const BODIES = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"] as const;
const GLYPH_KEYS: Readonly<Record<string, string>> = { rahu: "north node", ketu: "south node" };

/** Column and row of each sign in the South Indian square, Aries first. */
const SOUTH_CELLS: readonly Point[] = [[1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0]];
/** Each house of the North Indian chart, the 1st first: its corners, the innermost one first. */
const NORTH_HOUSES: readonly (readonly Point[])[] = [
  [[200, 200], [100, 100], [200, 0], [300, 100]],
  [[100, 100], [0, 0], [200, 0]],
  [[100, 100], [0, 200], [0, 0]],
  [[200, 200], [100, 300], [0, 200], [100, 100]],
  [[100, 300], [0, 400], [0, 200]],
  [[100, 300], [200, 400], [0, 400]],
  [[200, 200], [300, 300], [200, 400], [100, 300]],
  [[300, 300], [400, 400], [200, 400]],
  [[300, 300], [400, 200], [400, 400]],
  [[200, 200], [300, 100], [400, 200], [300, 300]],
  [[300, 100], [400, 0], [400, 200]],
  [[300, 100], [200, 0], [400, 0]],
];

const LIGHT = { line: "#9ca3af", ink: "#1f2937", muted: "#4b5563", accent: "#b45309", tint: "#fef3c7" };
const DARK = { line: "#6b7280", ink: "#f3f4f6", muted: "#b6bdc8", accent: "#fbbf24", tint: "#3b2f14" };
type Palette = typeof LIGHT;
type Tone = "ink" | "muted" | "accent";

const fmt = (n: number) => String(Math.round(n * 100) / 100);
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const darkRules = (scope: string) =>
  [
    `${scope}.jc-line{stroke:${DARK.line}}`,
    `${scope}.jc-tint{fill:${DARK.tint}}`,
    ...(["ink", "muted", "accent"] as const).flatMap((t) => [
      `${scope}text.jc-${t}{fill:${DARK[t]}}`,
      `${scope}line.jc-${t}{stroke:${DARK[t]}}`,
      `${scope}svg.jc-${t} g{color:${DARK[t]};stroke:${DARK[t]}}`,
    ]),
  ].join("");

/** Horizontal extent of a convex polygon at height `y`. */
function extentAt(polygon: readonly Point[], y: number): [number, number] | null {
  const xs: number[] = [];
  polygon.forEach(([x1, y1], i) => {
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    if (y1 === y2) { if (y === y1) xs.push(x1, x2); return; }
    if (y >= Math.min(y1, y2) && y <= Math.max(y1, y2)) xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
  });
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
}

interface Box { x0: number; y0: number; x1: number; y1: number }
interface Slot { x: number; y: number; size: number }

/** Places `count` equal items in rows inside a convex polygon, off `taken`, as large as they fit and near `centreY`. */
function layout(polygon: readonly Point[], taken: Box, count: number, centreY: number, degrees: boolean): Slot[] {
  if (count === 0) return [];
  const top = Math.min(...polygon.map((p) => p[1])) + 3;
  const bottom = Math.max(...polygon.map((p) => p[1])) - 3;
  for (let size = 21; size >= 5; size -= 0.5) {
    const width = size * (degrees ? 2.1 : 1.2);
    const height = size * 1.15;
    const row = (y: number): [number, number] | null => {
      const a = extentAt(polygon, y);
      const b = extentAt(polygon, y + height);
      if (!a || !b) return null;
      const from = Math.max(a[0], b[0]) + 4;
      const to = Math.min(a[1], b[1]) - 4;
      if (y + height <= taken.y0 || y >= taken.y1 || to <= taken.x0 || from >= taken.x1) return [from, to];
      return taken.x0 - from >= to - taken.x1 ? [from, taken.x0] : [taken.x1, to];
    };
    for (let rows = 1; rows <= count; rows++) {
      let best: { distance: number; spans: [number, number][]; y: number; capacity: number[] } | null = null;
      for (let y = top; y + rows * height <= bottom; y += 2) {
        const spans: [number, number][] = [];
        for (let r = 0; r < rows; r++) { const span = row(y + r * height); if (span) spans.push(span); }
        if (spans.length < rows) continue;
        const capacity = spans.map(([a, b]) => Math.max(0, Math.floor((b - a) / width)));
        if (capacity.some((c) => c === 0) || capacity.reduce((a, b) => a + b, 0) < count) continue;
        const distance = Math.abs(y + (rows * height) / 2 - centreY);
        if (!best || distance < best.distance) best = { distance, spans, y, capacity };
      }
      if (!best) continue;
      const slots: Slot[] = [];
      let left = count;
      best.capacity.forEach((capacity, r) => {
        const later = best!.capacity.slice(r + 1).reduce((a, b) => a + b, 0);
        const here = Math.min(capacity, left, Math.max(left - later, Math.ceil(left / (rows - r))));
        const [a, b] = best!.spans[r];
        for (let i = 0; i < here; i++) slots.push({ x: (a + b) / 2 + (i - here / 2) * width, y: best!.y + r * height, size });
        left -= here;
      });
      return slots;
    }
  }
  throw new Error("Too many points in one sign to draw");
}

/** A square jyotish chart. The North Indian style needs the lagna. */
export function generateJyotishChartSvg(chart: JyotishChartSource, options: JyotishChartSvgOptions = {}): string {
  const { style = "south", theme = "light", background = "transparent", size = SIZE, degrees = true } = options;
  if (!JYOTISH_CHART_STYLES.includes(style)) throw new Error(`style must be one of ${JYOTISH_CHART_STYLES.join(", ")}`);
  if (!JYOTISH_CHART_THEMES.includes(theme)) throw new Error(`theme must be one of ${JYOTISH_CHART_THEMES.join(", ")}`);
  const lagna = chart.placements[chart.lagnaKey ?? "lagna"];
  if (style === "north" && !lagna) throw new Error("The North Indian chart needs the lagna");
  const colors: Palette = theme === "dark" ? DARK : LIGHT;
  const title = options.title ?? (chart.division ? `D${chart.division}` : "Jyotish chart");
  const out: string[] = [];

  const text = (x: number, y: number, fontSize: number, content: string, tone: Tone, anchor = "middle", weight = 500) =>
    out.push(`<text class="jc-${tone}" x="${fmt(x)}" y="${fmt(y)}" font-family="system-ui, sans-serif" font-size="${fmt(fontSize)}" font-weight="${weight}" text-anchor="${anchor}" fill="${colors[tone]}">${escape(content)}</text>`);
  const glyph = (key: string, x: number, y: number, s: number, tone: Tone) =>
    out.push(
      generateGlyphSvg(getAstroGlyph(key)!.primitives, { size: s, color: colors[tone] })
        .replace(/\n/g, "")
        .replace('<svg xmlns="http://www.w3.org/2000/svg"', `<svg class="jc-${tone}" x="${fmt(x)}" y="${fmt(y)}"`)
        .split('fill="#fff"').join('fill="none"')
    );

  const itemsIn = (signIndex: number): Item[] => {
    const items: Item[] = [];
    if (lagna?.signIndex === signIndex) items.push({ text: "As", degree: lagna.degree, label: "lagna", accent: true });
    for (const body of BODIES) {
      const p = chart.placements[body];
      if (p?.signIndex === signIndex) items.push({ glyph: GLYPH_KEYS[body] ?? body, degree: p.degree, label: body });
    }
    return items;
  };
  const drawItems = (polygon: readonly Point[], taken: Box, centreY: number, signIndex: number) => {
    const items = itemsIn(signIndex);
    const slots = layout(polygon, taken, items.length, centreY, degrees);
    items.forEach((item, i) => {
      const { x, y, size: s } = slots[i];
      const tone: Tone = item.accent ? "accent" : "ink";
      const where = `${item.label} ${SIGNS[signIndex]}${item.degree === undefined ? "" : ` ${item.degree.toFixed(2)}°`}`;
      out.push(`<g data-point="${item.label}"><title>${escape(where)}</title>`);
      if (item.glyph) glyph(item.glyph, x, y, s, tone);
      else text(x + s * 0.44, y + s * 0.78, s * 0.7, item.text!, tone, "middle", 600);
      if (degrees && item.degree !== undefined) text(x + s * 1.06, y + s * 0.74, s * 0.58, `${Math.floor(item.degree + 1e-9)}°`, item.accent ? "accent" : "muted", "start");
      out.push("</g>");
    });
  };
  const cuspsIn = (signIndex: number) => (chart.cusps ?? []).filter((c) => c.signIndex === signIndex).map((c) => ROMAN[c.bhava - 1]).join(" ");

  if (style === "south") {
    SOUTH_CELLS.forEach(([column, rowIndex], signIndex) => {
      const x = column * 100;
      const y = rowIndex * 100;
      const isLagna = lagna?.signIndex === signIndex;
      out.push(`<g data-sign="${SIGNS[signIndex]}">`);
      if (isLagna) out.push(`<rect class="jc-tint" x="${x}" y="${y}" width="100" height="100" fill="${colors.tint}"/>`);
      out.push(`<rect class="jc-line" x="${x}" y="${y}" width="100" height="100" fill="none" stroke="${colors.line}"/>`);
      if (isLagna) out.push(`<line class="jc-accent" x1="${x}" y1="${y + 20}" x2="${x + 20}" y2="${y}" stroke="${colors.accent}" stroke-width="1.5"/>`);
      glyph(SIGNS[signIndex], x + 78, y + 4, 18, "muted");
      const cusps = cuspsIn(signIndex);
      if (cusps) text(x + 5, y + 94, 10.5, cusps, "muted", "start");
      const inner: Point[] = [[x, y + 20], [x + 100, y + 20], [x + 100, y + (cusps ? 84 : 98)], [x, y + (cusps ? 84 : 98)]];
      drawItems(inner, { x0: 0, y0: -1, x1: 0, y1: -1 }, y + 54, signIndex);
      out.push("</g>");
    });
    text(200, 205, 16, title, "ink", "middle", 600);
  } else {
    NORTH_HOUSES.forEach((polygon, i) => {
      const signIndex = (lagna!.signIndex + i) % 12;
      const cx = polygon.reduce((a, p) => a + p[0], 0) / polygon.length;
      const cy = polygon.reduce((a, p) => a + p[1], 0) / polygon.length;
      const [ix, iy] = polygon[0];
      const reach = Math.hypot(cx - ix, cy - iy);
      const lx = ix + ((cx - ix) / reach) * 17;
      const ly = iy + ((cy - iy) / reach) * 17;
      out.push(`<g data-house="${i + 1}" data-sign="${SIGNS[signIndex]}">`);
      out.push(`<polygon class="jc-line${i === 0 ? " jc-tint" : ""}" points="${polygon.map((p) => p.join(",")).join(" ")}" fill="${i === 0 ? colors.tint : "none"}" stroke="${colors.line}"/>`);
      text(lx, ly + 4, 11, String(signIndex + 1), "muted", "middle", 600);
      const cusps = cuspsIn(signIndex);
      const taken = { x0: lx - 9, y0: ly - 8, x1: lx + 9, y1: ly + 7 };
      if (cusps) {
        // Next to the sign number on the side away from the corner, where the house is wider.
        const half = Math.max(5, cusps.length * 2.9);
        if (Math.abs(cy - iy) <= 1) {
          const x = lx + Math.sign(cx - ix) * (11 + half);
          text(x, ly + 3.5, 9.5, cusps, "muted");
          taken.x0 = Math.min(taken.x0, x - half); taken.x1 = Math.max(taken.x1, x + half);
        } else {
          const below = cy > iy;
          const y = below ? ly + 15 : ly - 8;
          text(lx, y, 9.5, cusps, "muted");
          taken.x0 = Math.min(taken.x0, lx - half); taken.x1 = Math.max(taken.x1, lx + half);
          if (below) taken.y1 = y + 2; else taken.y0 = y - 9;
        }
      }
      drawItems(polygon, taken, cy, signIndex);
      out.push("</g>");
    });
  }

  const styleBlock = theme === "auto" ? `<style>@media (prefers-color-scheme: dark){${darkRules(".jc-auto ")}}${darkRules(".dark .jc-auto ")}</style>` : "";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" class="jc${theme === "auto" ? " jc-auto" : ""}" viewBox="-2 -2 404 404" width="${escape(String(size))}" height="${escape(String(size))}" role="img" aria-label="${escape(title)}" data-chart-style="${style}">`,
    `<title>${escape(title)}</title>`,
    styleBlock,
    background === "transparent" ? "" : `<rect x="-2" y="-2" width="404" height="404" fill="${escape(background)}"/>`,
    ...out,
    "</svg>",
  ].filter(Boolean).join("\n");
}

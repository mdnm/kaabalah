import type {
  AspectEdge,
  AspectName,
  AspectSpec,
  BirthChart,
  HydratedNode,
  HydratedPlanet,
  ZodiacPosition,
} from "../astrology";
// Pure aspect arithmetic, imported from its own module so the visual bundle does not load
// the ephemeris runtime that `../astrology` re-exports.
import { computeAspects, computeSynastryAspects, computeTransitAspects, withChartAngles } from "../astrology/aspects";
import { GLYPH_FILL } from "./astro-glyph-assets";
import {
  ANGLE_GLYPHS,
  PLANET_GLYPHS,
  ZODIAC_GLYPHS,
  getAstroGlyph,
} from "./astro-glyph-registry";
import type {
  AstroGlyphDefinition,
  AstroGlyphPrimitive,
  AstroWheelPlanetGlyphKey,
  AstroWheelZodiacSign,
} from "./astro-glyph-types";

export type { AspectSpec };

export interface AstroWheelViewBox {
  minX?: number;
  minY?: number;
  width: number;
  height: number;
}

export type AstroWheelElement = "fire" | "earth" | "air" | "water";

export interface AstroWheelPaletteOverrides {
  ringStroke?: string;
  label?: string;
  subtle?: string;
  zodiacStroke?: string;
  zodiacGlyph?: string;
  houseLine?: string;
  houseLabel?: string;
  angleLine?: string;
  angleLabel?: string;
  planetGlyph?: string;
  planetTick?: string;
  glyphHalo?: string;
  aspectGuide?: string;
  signColors?: Partial<Record<AstroWheelZodiacSign, string>>;
  elementColors?: Partial<Record<AstroWheelElement, string>>;
  /** Element colours for glyphs (sign glyphs on the neutral band, the sign row of planet columns). */
  elementGlyphColors?: Partial<Record<AstroWheelElement, string>>;
  aspects?: Partial<Record<AspectName | (string & {}), string>>;
  /** Fill of the zodiac band when `zodiacBand` is `"neutral"`. */
  bandFill?: string;
  /** Planet, tick and axis colour of the inner chart (A) in multi-chart wheels. */
  chartA?: string;
  /** Planet, tick and axis colour of the outer chart (B, or the transits) in multi-chart wheels. */
  chartB?: string;
  /** Fill of the chart rings in multi-chart wheels. */
  ringFill?: string;
  /** Background rectangle colour; used for the dark theme, where `options.background` gives the light one. */
  background?: string;
}

/**
 * `"filled"` paints each sign in its element colour. `"neutral"` keeps the band plain,
 * colours the sign glyphs by element, draws grey 1° ticks with sign boundaries across the
 * whole band. Both bands hang ticks from the outer edge, put the angle degrees just outside
 * the band and break the house cusps across it.
 */
export type AstroWheelZodiacBand = "filled" | "neutral";

export interface AstroWheelPaletteOptions extends AstroWheelPaletteOverrides {
  /** Built-in palette the overrides start from. Default `"default"`. */
  base?: "default" | "monochrome";
  zodiacBand?: AstroWheelZodiacBand;
  /** Overrides for the dark theme, applied over the base palette's dark colours. */
  dark?: AstroWheelPaletteOverrides;
}

export type AstroWheelPalette = "default" | "monochrome" | AstroWheelPaletteOptions;

/**
 * Starting theme of the SVG. Colours are written as attributes (for renderers without
 * CSS) and as classes driven by CSS variables. A `dark` class on the SVG or any ancestor
 * switches a `"light"` or `"auto"` wheel to dark; `"auto"` also follows
 * `prefers-color-scheme`.
 */
export type AstroWheelTheme = "light" | "dark" | "auto";

/** How aspect lines show tightness: thick within `tightOrb`, dotted past `wideFraction` of the orb limit. */
export interface AstroWheelAspectTightness {
  /** Orbs at or under this many degrees draw thick. Default 1. */
  tightOrb?: number;
  /** Orbs over this fraction of the aspect's orb limit draw dotted. Default 0.75. */
  wideFraction?: number;
}

export interface AstroWheelAspectOptions {
  enabled?: boolean;
  /**
   * Explicit aspect edges to render. When omitted, the renderer uses
   * `chart.aspects`; if `aspectSpecs` is supplied it recomputes planet aspects.
   */
  edges?: readonly AspectEdge[];
  /** Recompute aspects from chart planets with caller-controlled orbs. */
  aspectSpecs?: readonly AspectSpec[];
  tightness?: AstroWheelAspectTightness;
  /** Multi-chart wheels: include aspects to each chart's ascendant and MC. Default true. */
  angles?: boolean;
}

export interface AstroWheelZodiacOptions {
  segments?: boolean;
  glyphs?: boolean;
  ticks?: boolean;
}

export interface AstroWheelHouseOptions {
  labels?: boolean;
  cuspLines?: boolean;
  angles?: boolean;
}

export type AstroWheelPointConnectorMode = "auto" | "always" | "never";

export interface AstroWheelLayoutOptions {
  rings?: Partial<Record<AstroWheelRing["id"], number>>;
  pointConnectors?: AstroWheelPointConnectorMode;
  maxPointDisplacementDegrees?: number;
  rails?: AstroWheelRailVisibilityPreset | AstroWheelRailVisibility;
  /**
   * `"column"` (default) draws each planet as a column read toward the centre: glyph, degree,
   * element-coloured sign, minutes. Crowded columns move sideways as a whole, without
   * leaders; true positions show as ticks on the zodiac's inner edge and the aspect circle.
   * `"glyph"` draws planet glyphs alone, with optional compact rails and leaders.
   */
  planetStyle?: AstroWheelPlanetStyle;
}

export type AstroWheelPlanetStyle = "glyph" | "column";

export interface AstroWheelPointOptions {
  enabled?: boolean;
  nodes?: boolean;
  vertex?: boolean;
  collisionThresholdDegrees?: number;
  /**
   * Which lunar node and Black Moon Lilith to draw when the chart carries both the mean and
   * the true one. Default `"mean"`, as the semantic Tree overlays use.
   */
  nodeAndLilith?: AstroWheelNodeAndLilith;
}

export type AstroWheelNodeAndLilith = "mean" | "true" | "both";

export interface AstroWheelPointSource {
  key?: string;
  name: string;
  longitude: number;
  kind?: AstroWheelPointKind;
  glyph?: string;
  retrograde?: boolean;
  zodiacPosition?: ZodiacPosition;
}

interface AstroWheelPointGroupInput {
  id: string;
  label?: string;
  chart?: BirthChart;
  points?: readonly AstroWheelPointSource[];
  color?: string;
  tickColor?: string;
  colorToken?: PaintToken;
  tickToken?: PaintToken;
  radius?: number | "inner" | "base" | "outer" | "external";
  radiusOffset?: number;
  glyphScale?: number;
  rails?: AstroWheelRailVisibilityPreset | AstroWheelRailVisibility;
  collisionThresholdDegrees?: number;
  nodes?: boolean;
  vertex?: boolean;
}

interface AstroWheelAspectGroupInput {
  id: string;
  label?: string;
  chart?: BirthChart;
  edges?: readonly AspectEdge[];
  aspectSpecs?: readonly AspectSpec[];
  tightness?: AstroWheelAspectTightness;
  color?: string;
  colors?: Partial<Record<AspectName | (string & {}), string>>;
  radius?: number;
  radiusScale?: number;
  strokeWidth?: number;
  opacityScale?: number;
}

export interface AstroWheelSvgOptions {
  width?: number | string;
  height?: number | string;
  viewBox?: AstroWheelViewBox;
  background?: string | "transparent";
  palette?: AstroWheelPalette;
  theme?: AstroWheelTheme;
  zodiac?: boolean | AstroWheelZodiacOptions;
  aspects?: boolean | AstroWheelAspectOptions;
  houses?: boolean | AstroWheelHouseOptions;
  points?: boolean | AstroWheelPointOptions;
  excludeBodies?: readonly string[];
  padding?: number;
  title?: string;
  layout?: AstroWheelLayoutOptions;
}

export interface AstroWheelCoordinate {
  x: number;
  y: number;
}

export interface AstroWheelLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface AstroWheelCircleHitTarget {
  kind: "circle";
  cx: number;
  cy: number;
  r: number;
}

export interface AstroWheelArcConnector {
  startAngle: number;
  endAngle: number;
  radius: number;
  path: string;
}

export interface AstroWheelRing {
  id: "aspects" | "planets" | "zodiac" | "houses";
  r1: number;
  r2: number;
}

export interface AstroWheelZodiacSegment {
  sign: AstroWheelZodiacSign;
  glyph: string;
  element: AstroWheelElement;
  longitudeStart: number;
  longitudeEnd: number;
  angleStart: number;
  angleEnd: number;
  path: string;
  fill: string;
  labelPosition: AstroWheelCoordinate;
  labelFontSize: number;
}

export interface AstroWheelHouseCusp {
  house: number;
  longitude: number;
  sign: string;
  line: AstroWheelLine;
  labelPosition: AstroWheelCoordinate;
  labelFontSize: number;
}

export type AstroWheelPositionRailId = "degree" | "sign" | "minutes" | "retrograde";
export type AstroWheelRailVisibilityPreset = "full" | "compact" | "glyph-only";
export type AstroWheelRailVisibility = Partial<Record<AstroWheelPositionRailId, boolean>>;

interface AstroWheelPositionRail {
  id: AstroWheelPositionRailId;
  label: string;
  radius: number;
  visible: boolean;
  /** Text size (or sign-glyph size) for this rail; defaults to a quarter of the glyph size. */
  fontSize?: number;
  /** Sideways offset from the column, in px along the tangent. */
  tangentOffset?: number;
}

export interface AstroWheelPointRailLabel {
  railId: AstroWheelPositionRailId;
  text: string;
  sign?: AstroWheelZodiacSign;
  position: AstroWheelCoordinate;
  angle: number;
  fontSize: number;
  glyphScale?: number;
  visible: boolean;
}

export interface AstroWheelAngleMarker {
  key: "ASC" | "MC" | "DSC" | "IC";
  longitude: number;
  zodiacPosition: ZodiacPosition;
  line: AstroWheelLine;
  labelPosition: AstroWheelCoordinate;
  labelFontSize: number;
  labelRotation: number;
}

export type AstroWheelPointKind = "planet" | "node" | "vertex";

export interface AstroWheelPoint {
  groupId: string;
  key: string;
  name: string;
  kind: AstroWheelPointKind;
  glyph: string;
  glyphKey?: string;
  longitude: number;
  displayLongitude: number;
  trueAnchor: AstroWheelCoordinate;
  trueAngle: number;
  displayAngle: number;
  house?: number;
  nearestCuspHouse?: number;
  nearestCuspDistanceDegrees?: number;
  zodiacPosition?: ZodiacPosition;
  tickLine: AstroWheelLine;
  /** Second true-position tick on the aspect circle (column style). */
  innerTickLine?: AstroWheelLine;
  /** True-position tick on the side of a chart ring that faces the other chart (multi-chart wheels). */
  boundaryTickLine?: AstroWheelLine;
  leaderArc?: AstroWheelArcConnector;
  leaderLine?: AstroWheelLine;
  glyphPosition: AstroWheelCoordinate;
  labelAngle: number;
  glyphFontSize: number;
  glyphScale: number;
  railLabels: readonly AstroWheelPointRailLabel[];
  hitTarget: AstroWheelCircleHitTarget;
  connector?: AstroWheelLine;
  retrograde?: boolean;
  color: string;
  tickColor: string;
}

export interface AstroWheelAspectLine {
  groupId: string;
  planetA: string;
  planetB: string;
  planetAKey: string;
  planetBKey: string;
  aspect: AspectName | (string & {});
  aspectAngle: number;
  delta: number;
  orb: number;
  color: string;
  opacity: number;
  line: AstroWheelLine;
  strokeWidth: number;
  nature: AstroWheelAspectNature;
  tightness: "tight" | "normal" | "wide";
  dashArray?: string;
}

export type AstroWheelAspectNature = "hard" | "soft" | "minor";

/** Aspect families used for the default colours: red for hard, blue for soft. */
export const ASTRO_WHEEL_ASPECT_NATURE: Record<AspectName, AstroWheelAspectNature> = {
  conjunction: "hard",
  octile: "hard",
  square: "hard",
  trioctile: "hard",
  opposition: "hard",
  sextile: "soft",
  trine: "soft",
  duodecile: "minor",
  quincunx: "minor",
};

const DEFAULT_ASPECT_TIGHTNESS: Required<AstroWheelAspectTightness> = {
  tightOrb: 1,
  wideFraction: 0.75,
};

interface AstroWheelPointGroup {
  id: string;
  label?: string;
  style: AstroWheelPlanetStyle;
  color: string;
  tickColor: string;
  colorToken: PaintToken;
  tickToken: PaintToken;
  radius: number;
  rails: readonly AstroWheelPositionRail[];
  points: readonly AstroWheelPoint[];
}

interface AstroWheelAspectGroup {
  id: string;
  label?: string;
  aspectLines: readonly RenderedAspectLine[];
}

interface RenderedAspectLine extends AstroWheelAspectLine {
  colorToken?: PaintToken;
  /** Tooltip text; defaults to `aspectTitle`. */
  title?: string;
}

interface AstroWheelSvgModel {
  viewBox: Required<AstroWheelViewBox>;
  center: AstroWheelCoordinate;
  outerRadius: number;
  scale: number;
  ascendantLongitude: number;
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  zodiacSegments: readonly AstroWheelZodiacSegment[];
  houseCusps: readonly AstroWheelHouseCusp[];
  angleMarkers: readonly AstroWheelAngleMarker[];
  points: readonly AstroWheelPoint[];
  pointByKey: Record<string, AstroWheelPoint>;
  aspectLines: readonly AstroWheelAspectLine[];
  pointGroups: readonly AstroWheelPointGroup[];
  aspectGroups: readonly AstroWheelAspectGroup[];
  positionRails: readonly AstroWheelPositionRail[];
  palette: ResolvedAstroWheelPalette;
  theme: ResolvedAstroWheelTheme;
}

interface ResolvedZodiacOptions {
  segments: boolean;
  glyphs: boolean;
  ticks: boolean;
}

interface ResolvedHouseOptions {
  labels: boolean;
  cuspLines: boolean;
  angles: boolean;
}

interface ResolvedAspectOptions {
  enabled: boolean;
  edges?: readonly AspectEdge[];
  aspectSpecs?: readonly AspectSpec[];
  tightness?: AstroWheelAspectTightness;
  angles?: boolean;
}

export interface ResolvedAstroWheelPalette {
  ringStroke: string;
  label: string;
  subtle: string;
  zodiacStroke: string;
  zodiacGlyph: string;
  houseLine: string;
  houseLabel: string;
  angleLine: string;
  angleLabel: string;
  planetGlyph: string;
  planetTick: string;
  glyphHalo: string;
  aspectGuide: string;
  signColors: Partial<Record<AstroWheelZodiacSign, string>>;
  elementColors: Record<AstroWheelElement, string>;
  elementGlyphColors: Record<AstroWheelElement, string>;
  aspects: Record<string, string>;
  bandFill: string;
  chartA: string;
  chartB: string;
  ringFill: string;
  background: string;
}

interface ResolvedAstroWheelTheme {
  theme: AstroWheelTheme;
  zodiacBand: AstroWheelZodiacBand;
  light: ResolvedAstroWheelPalette;
  dark: ResolvedAstroWheelPalette;
  /** The palette written into attributes: the dark one for `theme: "dark"`, else the light one. */
  active: ResolvedAstroWheelPalette;
}

interface ResolvedPointOptions {
  enabled: boolean;
  nodes: boolean;
  vertex: boolean;
  collisionThresholdDegrees?: number;
  nodeAndLilith: AstroWheelNodeAndLilith;
}

const TAU = Math.PI * 2;
const GLYPH_OUTLINE_FILTER_ID = "astro-wheel-glyph-outline";
const DEFAULT_ASTRO_WHEEL_RING_FRACTIONS: Record<AstroWheelRing["id"], number> = {
  houses: 7,
  zodiac: 13,
  planets: 27,
  aspects: 53,
};
/** Column style needs a deeper planet ring: four stacked rows instead of one glyph. */
const COLUMN_ASTRO_WHEEL_RING_FRACTIONS: Record<AstroWheelRing["id"], number> = {
  houses: 7,
  zodiac: 13,
  planets: 36,
  aspects: 44,
};
const DEFAULT_POINT_DISPLACEMENT_DEGREES = 20;

export const ASTRO_WHEEL_DEFAULT_VIEWBOX: Required<AstroWheelViewBox> = {
  minX: 0,
  minY: 0,
  width: 600,
  height: 600,
};

export const ASTRO_WHEEL_DEFAULT_ASPECT_SPECS = [
  { name: "conjunction", angle: 0, orb: 8 },
  { name: "duodecile", angle: 30, orb: 2 },
  { name: "octile", angle: 45, orb: 3 },
  { name: "sextile", angle: 60, orb: 5 },
  { name: "square", angle: 90, orb: 6 },
  { name: "trine", angle: 120, orb: 7 },
  { name: "trioctile", angle: 135, orb: 3 },
  { name: "quincunx", angle: 150, orb: 3 },
  { name: "opposition", angle: 180, orb: 8 },
] as const satisfies readonly AspectSpec[];

export const ASTRO_WHEEL_ZODIAC_SIGNS = [
  { sign: "Aries", glyph: "♈", element: "fire" },
  { sign: "Taurus", glyph: "♉", element: "earth" },
  { sign: "Gemini", glyph: "♊", element: "air" },
  { sign: "Cancer", glyph: "♋", element: "water" },
  { sign: "Leo", glyph: "♌", element: "fire" },
  { sign: "Virgo", glyph: "♍", element: "earth" },
  { sign: "Libra", glyph: "♎", element: "air" },
  { sign: "Scorpio", glyph: "♏", element: "water" },
  { sign: "Sagittarius", glyph: "♐", element: "fire" },
  { sign: "Capricorn", glyph: "♑", element: "earth" },
  { sign: "Aquarius", glyph: "♒", element: "air" },
  { sign: "Pisces", glyph: "♓", element: "water" },
] as const satisfies readonly {
  sign: AstroWheelZodiacSign;
  glyph: string;
  element: AstroWheelElement;
}[];

export const ASTRO_WHEEL_POINT_GLYPHS: Record<string, string> = {
  sun: "☉",
  moon: "☽",
  mercury: "☿",
  venus: "♀",
  mars: "♂",
  jupiter: "♃",
  saturn: "♄",
  uranus: "♅",
  neptune: "♆",
  pluto: "♇",
  earth: "⊕",
  chiron: "⚷",
  "mean node": "☊",
  "true node": "☊",
  "north node": "☊",
  "south node": "☋",
  lilith: "⚸",
  "lilith mean": "⚸",
  "lilith true": "⚸",
  "black moon lilith": "⚸",
  "wheel of fortune": "⊗",
  "part of fortune": "⊗",
  "pars fortunae": "⊗",
  "lot of fortune": "⊗",
  ascendant: "AC",
  midheaven: "MC",
  descendant: "DC",
  nadir: "IC",
  vertex: "Vx",
  retrograde: "Rx",
};

const DEFAULT_PALETTE: ResolvedAstroWheelPalette = {
  ringStroke: "#1f2933",
  label: "#111827",
  subtle: "#9a9189",
  zodiacStroke: "#1f2933",
  zodiacGlyph: "#111827",
  houseLine: "#8f877f",
  houseLabel: "#111827",
  angleLine: "#0f172a",
  angleLabel: "#0f172a",
  planetGlyph: "#111827",
  planetTick: "#111827",
  glyphHalo: "#0a1628",
  aspectGuide: "#d7d0c6",
  elementColors: {
    fire: "#e27657",
    earth: "#c9bd72",
    air: "#78b985",
    water: "#6594d0",
  },
  signColors: {},
  elementGlyphColors: { fire: "#e0301e", earth: "#4a8d00", air: "#d97706", water: "#1d4ed8" },
  aspects: {
    conjunction: "#dc2626",
    duodecile: "#0f9488",
    octile: "#dc2626",
    sextile: "#2563eb",
    square: "#dc2626",
    trine: "#2563eb",
    trioctile: "#dc2626",
    quincunx: "#0f9488",
    opposition: "#dc2626",
  },
  bandFill: "#ffffff",
  chartA: "#1e40af",
  chartB: "#ea580c",
  ringFill: "#f1f5f9",
  background: "#ffffff",
};

const DEFAULT_DARK_PALETTE: ResolvedAstroWheelPalette = {
  ringStroke: "#cbd5e1",
  label: "#e5e7eb",
  subtle: "#64748b",
  zodiacStroke: "#cbd5e1",
  zodiacGlyph: "#f1f5f9",
  houseLine: "#64748b",
  houseLabel: "#cbd5e1",
  angleLine: "#f1f5f9",
  angleLabel: "#f1f5f9",
  planetGlyph: "#f8fafc",
  planetTick: "#e2e8f0",
  glyphHalo: "#0b1220",
  aspectGuide: "#334155",
  elementColors: {
    fire: "#9b4a36",
    earth: "#7d7440",
    air: "#3f7a4c",
    water: "#3b5f8f",
  },
  signColors: {},
  elementGlyphColors: { fire: "#f87171", earth: "#84cc16", air: "#fbbf24", water: "#60a5fa" },
  aspects: {
    conjunction: "#f87171",
    duodecile: "#2dd4bf",
    octile: "#f87171",
    sextile: "#60a5fa",
    square: "#f87171",
    trine: "#60a5fa",
    trioctile: "#f87171",
    quincunx: "#2dd4bf",
    opposition: "#f87171",
  },
  bandFill: "#0b1220",
  chartA: "#93c5fd",
  chartB: "#fdba74",
  ringFill: "#111a2e",
  background: "#0b1220",
};

const MONOCHROME_PALETTE: ResolvedAstroWheelPalette = {
  ringStroke: "#222222",
  label: "#222222",
  subtle: "#9a9a9a",
  zodiacStroke: "#222222",
  zodiacGlyph: "#222222",
  houseLine: "#777777",
  houseLabel: "#222222",
  angleLine: "#111111",
  angleLabel: "#111111",
  planetGlyph: "#111111",
  planetTick: "#111111",
  glyphHalo: "#0a1628",
  aspectGuide: "#c9c9c9",
  elementColors: {
    fire: "#ececec",
    earth: "#d8d8d8",
    air: "#f5f5f5",
    water: "#e3e3e3",
  },
  signColors: {},
  elementGlyphColors: { fire: "#222222", earth: "#222222", air: "#222222", water: "#222222" },
  aspects: {
    conjunction: "#666666",
    duodecile: "#999999",
    octile: "#777777",
    sextile: "#777777",
    square: "#555555",
    trine: "#777777",
    trioctile: "#777777",
    quincunx: "#888888",
    opposition: "#555555",
  },
  bandFill: "#ffffff",
  chartA: "#111111",
  chartB: "#666666",
  ringFill: "#f4f4f4",
  background: "#ffffff",
};

const MONOCHROME_DARK_PALETTE: ResolvedAstroWheelPalette = {
  ringStroke: "#d4d4d4",
  label: "#e5e5e5",
  subtle: "#737373",
  zodiacStroke: "#d4d4d4",
  zodiacGlyph: "#f5f5f5",
  houseLine: "#737373",
  houseLabel: "#d4d4d4",
  angleLine: "#f5f5f5",
  angleLabel: "#f5f5f5",
  planetGlyph: "#fafafa",
  planetTick: "#e5e5e5",
  glyphHalo: "#111111",
  aspectGuide: "#404040",
  elementColors: {
    fire: "#2a2a2a",
    earth: "#333333",
    air: "#262626",
    water: "#2e2e2e",
  },
  signColors: {},
  elementGlyphColors: { fire: "#f5f5f5", earth: "#f5f5f5", air: "#f5f5f5", water: "#f5f5f5" },
  aspects: {
    conjunction: "#a3a3a3",
    duodecile: "#737373",
    octile: "#8a8a8a",
    sextile: "#8a8a8a",
    square: "#b5b5b5",
    trine: "#8a8a8a",
    trioctile: "#8a8a8a",
    quincunx: "#7a7a7a",
    opposition: "#b5b5b5",
  },
  bandFill: "#111111",
  chartA: "#e5e5e5",
  chartB: "#a3a3a3",
  ringFill: "#1a1a1a",
  background: "#111111",
};

export interface GlyphSvgOptions {
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: "none" | string;
  background?: string | "transparent";
}

export function generateGlyphSvg(
  primitives: readonly AstroGlyphPrimitive[],
  options: GlyphSvgOptions = {}
): string {
  const size = options.size ?? 48;
  const color = options.color ?? "#111827";
  const sw = options.strokeWidth ?? 0.14;
  const fillVal = options.fill ?? "none";
  const bg = options.background ?? "transparent";
  const scale = size / 2;
  const cx = size / 2;
  const cy = size / 2;
  const lines: string[] = [];
  const push = (s: string) => lines.push(s);

  push(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`);
  if (bg !== "transparent") {
    push(`<rect width="${size}" height="${size}" fill="${escapeAttr(bg)}"/>`);
  }
  const glyphFill = bg === "transparent" ? "#fff" : bg;
  push(`<g transform="translate(${cx} ${cy}) scale(${fmt(scale)})" color="${escapeAttr(color)}" fill="${escapeAttr(fillVal)}" stroke="${escapeAttr(color)}" stroke-width="${fmt(sw)}" stroke-linecap="round" stroke-linejoin="round">`);
  renderGlyphPrimitives(push, primitives, { color, fill: fillVal, glyphFill });
  push(`</g>`);
  push(`</svg>`);
  return lines.join("\n");
}

export function generateAstroGlyphSvg(
  keyOrGlyph: string | AstroGlyphDefinition,
  options: GlyphSvgOptions = {}
): string {
  const glyph = typeof keyOrGlyph === "string" ? getAstroGlyph(keyOrGlyph) : keyOrGlyph;
  if (!glyph) {
    throw new Error(`Unknown astrology glyph: ${String(keyOrGlyph)}`);
  }
  const svg = generateGlyphSvg(glyph.primitives, options);
  return svg.replace("<svg ", `<svg data-astro-glyph="${escapeAttr(glyph.key)}" data-astro-glyph-category="${glyph.category}" `);
}

function buildAstroWheelSvgModel(
  chart: BirthChart,
  options: AstroWheelSvgOptions = {}
): AstroWheelSvgModel {
  const viewBox = normalizeViewBox(options.viewBox);
  const theme = resolveTheme(options.palette, options.background ?? "transparent", options.theme);
  const palette = theme.active;
  const excludedBodies = resolveExcludedBodies(options.excludeBodies, resolvePointOptions(options.points).nodeAndLilith);
  const scale = Math.min(
    viewBox.width / ASTRO_WHEEL_DEFAULT_VIEWBOX.width,
    viewBox.height / ASTRO_WHEEL_DEFAULT_VIEWBOX.height
  );
  const padding = options.padding ?? round(18 * scale + getExternalPointPadding(options, scale));
  const center = {
    x: round(viewBox.minX + viewBox.width / 2),
    y: round(viewBox.minY + viewBox.height / 2),
  };
  const outerRadius = round(Math.max(0, Math.min(viewBox.width, viewBox.height) / 2 - padding));
  const angleOf = (longitude: number) =>
    deg2rad(clamp360(180 + chart.houses.ascendant.longitude - longitude));
  const planetStyle = options.layout?.planetStyle ?? "column";
  const rings = buildRings(outerRadius, {
    ...(planetStyle === "column" ? COLUMN_ASTRO_WHEEL_RING_FRACTIONS : {}),
    ...options.layout?.rings,
  });
  const pointConnectorMode = options.layout?.pointConnectors ?? "auto";
  const maxPointDisplacementDegrees = options.layout?.maxPointDisplacementDegrees
    ?? DEFAULT_POINT_DISPLACEMENT_DEGREES;
  // A column shows degree, sign and minutes unless the caller narrows the rails.
  const railVisibility = resolveRailVisibility(
    options.layout?.rails ?? (planetStyle === "column" ? "full" : undefined)
  );
  const resolvedPoints = resolvePointOptions(options.points);
  const resolvedHouses = resolveHouseOptions(options.houses);
  const resolvedAspects = resolveAspectOptions(options.aspects);
  const zodiacSegments = buildZodiacSegments({ center, angleOf, rings, scale, palette });
  const houseCusps = resolvedHouses.cuspLines || resolvedHouses.labels
    ? buildHouseCusps({
        houses: chart.houses.houses,
        center,
        angleOf,
        rings,
        scale,
      })
    : [];
  const angleMarkers = resolvedHouses.angles
    ? buildAngleMarkers({
        chart,
        center,
        angleOf,
        rings,
        scale,
      })
    : [];
  const basePointGroup = buildPointGroup({
    layer: {
      id: "birth",
      label: "Birth",
      chart,
      color: palette.planetGlyph,
      tickColor: palette.planetTick,
      radius: "base",
      nodes: resolvedPoints.nodes,
      vertex: resolvedPoints.vertex,
      collisionThresholdDegrees: resolvedPoints.collisionThresholdDegrees,
    },
    center,
    angleOf,
    rings,
    scale,
    palette,
    excludedBodies,
    pointConnectorMode,
    maxDisplacementDegrees: maxPointDisplacementDegrees,
    railVisibility,
    planetStyle,
  });
  const pointGroups = [
    ...(resolvedPoints.enabled ? [basePointGroup] : []),
  ];
  const points = pointGroups.flatMap((layer) => [...layer.points]);
  const pointByKey = Object.fromEntries(points.map((point) => [point.key, point]));
  const baseAspectGroup = resolvedAspects.enabled
    ? buildAspectGroup({
        layer: {
          id: "birth",
          label: "Birth aspects",
          chart,
          edges: resolvedAspects.edges,
          aspectSpecs: resolvedAspects.aspectSpecs,
          tightness: resolvedAspects.tightness,
        },
        chart,
        pointByKey,
        center,
        angleOf,
        rings,
        palette,
        excludedBodies,
      })
    : null;
  const aspectGroups = [
    ...(baseAspectGroup ? [baseAspectGroup] : []),
  ];
  const aspectLines = aspectGroups.flatMap((layer) => [...layer.aspectLines]);
  const positionRails = basePointGroup.rails;

  return {
    viewBox,
    center,
    outerRadius,
    scale,
    ascendantLongitude: normalizeAngle(chart.houses.ascendant.longitude),
    rings,
    zodiacSegments,
    houseCusps,
    angleMarkers,
    points,
    pointByKey,
    aspectLines,
    pointGroups,
    aspectGroups,
    positionRails,
    palette,
    theme,
  };
}

export function generateAstroWheelSvg(
  chart: BirthChart,
  options: AstroWheelSvgOptions = {}
): string {
  const model = buildAstroWheelSvgModel(chart, options);
  const paint = new WheelPaint(model.theme);
  const viewBox = model.viewBox;
  const zodiacOptions = resolveZodiacOptions(options.zodiac);
  const houseOptions = resolveHouseOptions(options.houses);
  const background = options.background ?? "transparent";
  const body: string[] = [];
  const push = (line: string) => body.push(line);

  renderSvgDefs(push, model, paint);

  if (background !== "transparent") {
    push(
      `<rect x="${fmt(viewBox.minX)}" y="${fmt(viewBox.minY)}" width="${fmt(viewBox.width)}" height="${fmt(viewBox.height)}" ${paint.attrs({ className: "astro-wheel-background", fill: "background" })}/>`
    );
  }

  renderAspectBoundary(push, model, paint);
  renderAspects(push, model, paint);
  renderZodiac(push, model, zodiacOptions, paint);
  renderHouses(push, model, houseOptions, paint);
  renderAngleGlyphs(push, model, paint);
  renderPoints(push, model, paint);

  return wrapWheelSvg({
    body,
    title: options.title ?? "Astrological birth chart wheel",
    options,
    model,
    paint,
    layout: "natal",
  });
}

/** The root `<svg>` with its title and theme style sheet, around an already rendered body. */
function wrapWheelSvg(params: {
  body: readonly string[];
  title: string;
  options: Pick<AstroWheelSvgOptions, "width" | "height">;
  model: AstroWheelSvgModel;
  paint: WheelPaint;
  layout: "natal" | "synastry" | "transit";
}): string {
  const { body, title, options, model, paint } = params;
  const viewBox = model.viewBox;
  const svgAttributes = [
    `xmlns="http://www.w3.org/2000/svg"`,
    options.width !== undefined ? `width="${escapeAttr(String(options.width))}"` : "",
    options.height !== undefined ? `height="${escapeAttr(String(options.height))}"` : "",
    `viewBox="${fmt(viewBox.minX)} ${fmt(viewBox.minY)} ${fmt(viewBox.width)} ${fmt(viewBox.height)}"`,
    `preserveAspectRatio="xMidYMid meet"`,
    `role="img"`,
    `aria-label="${escapeAttr(title)}"`,
    `class="${paint.rootClass()}"`,
    `data-wheel-layout="${params.layout}"`,
    `data-zodiac-band="${model.theme.zodiacBand}"`,
    `style="${escapeAttr(paint.rootStyle())}"`,
  ].filter(Boolean);

  return [
    `<svg ${svgAttributes.join(" ")}>`,
    `<title>${escapeText(title)}</title>`,
    `<style>\n${paint.styleSheet()}\n</style>`,
    ...body,
    `</svg>`,
  ].join("\n");
}

// ── Synastry wheel ─────────────────────────────────────────────────────────

export interface AstroSynastryWheelLayoutOptions {
  /** Ring proportions, outside in. Defaults: zodiac 15, chartB 21, chartA 21, aspects 43. */
  rings?: Partial<Record<"zodiac" | "chartB" | "chartA" | "aspects", number>>;
  maxPointDisplacementDegrees?: number;
}

export interface AstroSynastryWheelOptions
  extends Omit<AstroWheelSvgOptions, "layout" | "aspects"> {
  /**
   * Aspects between the two charts. By default they are computed like
   * `getSynastryFromCharts` (planets, ascendant and MC of A against those of B); pass
   * `edges` (for example `getSynastryFromCharts(a, b).aspects`) or `aspectSpecs` to change them.
   */
  aspects?: boolean | AstroWheelAspectOptions;
  layout?: AstroSynastryWheelLayoutOptions;
  /** Names used in titles and aria labels. Defaults: "Chart A", "Chart B". */
  labels?: { a?: string; b?: string };
}

const SYNASTRY_RING_FRACTIONS = { zodiac: 15, chartB: 21, chartA: 21, aspects: 43 };

/** Major aspects with the library's default orbs: the default set for multi-chart wheels. */
export const ASTRO_WHEEL_MAJOR_ASPECT_SPECS: readonly AspectSpec[] = ASTRO_WHEEL_DEFAULT_ASPECT_SPECS.filter((spec) =>
  ["conjunction", "sextile", "square", "trine", "opposition"].includes(spec.name)
);

interface ChartRing {
  chartId: "a" | "b" | "natal" | "transit";
  chart: BirthChart;
  label: string;
  r1: number;
  r2: number;
  colorToken: PaintToken;
  /** Side of the ring that faces the other chart (synastry) or the zodiac (transit), where the boundary tick goes. */
  boundary: "outer" | "inner";
  /**
   * `"glyph"`: glyphs only, ticked on the zodiac's inner edge, the boundary and the aspect
   * circle (synastry). `"compact"`: glyph, degree and minutes read away from the boundary,
   * ticked on the boundary and the aspect circle, with house numbers and axis labels on the
   * far edge (transit).
   */
  style: "glyph" | "compact";
}

interface SynastryWheelModel extends AstroWheelSvgModel {
  chartRings: readonly ChartRing[];
}

/**
 * Two charts in one wheel, oriented by chart A's ascendant: A's ring inside B's ring, each
 * with its own house cusps, axes and colour, and only the aspects between the two charts
 * in the centre.
 */
export function generateSynastryWheelSvg(
  chartA: BirthChart,
  chartB: BirthChart,
  options: AstroSynastryWheelOptions = {}
): string {
  const model = buildSynastryWheelModel(chartA, chartB, options);
  const paint = new WheelPaint(model.theme);
  const viewBox = model.viewBox;
  const zodiacOptions = resolveZodiacOptions(options.zodiac);
  const houseOptions = resolveHouseOptions(options.houses);
  const background = options.background ?? "transparent";
  const body: string[] = [];
  const push = (line: string) => body.push(line);

  renderSvgDefs(push, model, paint);
  if (background !== "transparent") {
    push(
      `<rect x="${fmt(viewBox.minX)}" y="${fmt(viewBox.minY)}" width="${fmt(viewBox.width)}" height="${fmt(viewBox.height)}" ${paint.attrs({ className: "astro-wheel-background", fill: "background" })}/>`
    );
  }
  renderChartRingFills(push, model, paint);
  renderAspectBoundary(push, model, paint);
  renderAspects(push, model, paint);
  renderZodiac(push, model, zodiacOptions, paint);
  for (const ring of model.chartRings) {
    renderChartRingHouses(push, model, ring, houseOptions, paint);
  }
  renderPoints(push, model, paint);

  const labelA = options.labels?.a ?? "Chart A";
  const labelB = options.labels?.b ?? "Chart B";
  const title = options.title ?? `Synastry wheel: ${labelA} and ${labelB}`;
  return wrapWheelSvg({ body, title, options, model, paint, layout: "synastry" });
}

function buildSynastryWheelModel(
  chartA: BirthChart,
  chartB: BirthChart,
  options: AstroSynastryWheelOptions
): SynastryWheelModel {
  const viewBox = normalizeViewBox(options.viewBox);
  const theme = resolveTheme(options.palette, options.background ?? "transparent", options.theme);
  const palette = theme.active;
  const excludedBodies = resolveExcludedBodies(options.excludeBodies, resolvePointOptions(options.points).nodeAndLilith);
  const scale = Math.min(
    viewBox.width / ASTRO_WHEEL_DEFAULT_VIEWBOX.width,
    viewBox.height / ASTRO_WHEEL_DEFAULT_VIEWBOX.height
  );
  const padding = options.padding ?? round(18 * scale);
  const center = {
    x: round(viewBox.minX + viewBox.width / 2),
    y: round(viewBox.minY + viewBox.height / 2),
  };
  const outerRadius = round(Math.max(0, Math.min(viewBox.width, viewBox.height) / 2 - padding));
  const ascendant = chartA.houses.ascendant.longitude;
  const angleOf = (longitude: number) => deg2rad(clamp360(180 + ascendant - longitude));

  const fractions = { ...SYNASTRY_RING_FRACTIONS, ...options.layout?.rings };
  const bands = stackRings(outerRadius, [
    ["zodiac", fractions.zodiac],
    ["chartB", fractions.chartB],
    ["chartA", fractions.chartA],
    ["aspects", fractions.aspects],
  ]);
  const rings: Record<AstroWheelRing["id"], AstroWheelRing> = {
    // No house-number ring outside the zodiac: each chart numbers its houses in its own ring.
    houses: { id: "houses", r1: bands.zodiac.r2, r2: bands.zodiac.r2 },
    zodiac: { id: "zodiac", ...bands.zodiac },
    planets: { id: "planets", r1: bands.chartA.r1, r2: bands.chartB.r2 },
    aspects: { id: "aspects", ...bands.aspects },
  };
  const labels = { a: options.labels?.a ?? "Chart A", b: options.labels?.b ?? "Chart B" };
  const chartRings: ChartRing[] = [
    { chartId: "b", chart: chartB, label: labels.b, ...bands.chartB, colorToken: "chartB", boundary: "inner", style: "glyph" },
    { chartId: "a", chart: chartA, label: labels.a, ...bands.chartA, colorToken: "chartA", boundary: "outer", style: "glyph" },
  ];

  const resolvedPoints = resolvePointOptions(options.points);
  const maxDisplacementDegrees = options.layout?.maxPointDisplacementDegrees ?? DEFAULT_POINT_DISPLACEMENT_DEGREES;
  const pointGroups = resolvedPoints.enabled
    ? chartRings.map((ring) =>
        buildChartRingPointGroup({
          ring,
          rings,
          center,
          angleOf,
          scale,
          palette,
          excludedBodies,
          nodes: resolvedPoints.nodes,
          vertex: resolvedPoints.vertex,
          maxDisplacementDegrees,
        })
      )
    : [];
  const points = pointGroups.flatMap((group) => [...group.points]);
  const pointByKey = Object.fromEntries(points.map((point) => [point.key, point]));

  const resolvedAspects = resolveAspectOptions(options.aspects);
  const aspectGroups = resolvedAspects.enabled
    ? [buildCrossAspectGroup({
        id: "synastry",
        label: `Aspects between ${labels.a} and ${labels.b}`,
        sides: [
          { prefix: "a", chart: chartA },
          { prefix: "b", chart: chartB },
        ],
        edges: resolvedAspects.edges,
        aspectSpecs: resolvedAspects.aspectSpecs,
        angles: resolvedAspects.angles,
        tightness: resolvedAspects.tightness,
        pointByKey,
        center,
        angleOf,
        rings,
        palette,
        excludedBodies,
      })]
    : [];

  return {
    viewBox,
    center,
    outerRadius,
    scale,
    ascendantLongitude: normalizeAngle(ascendant),
    rings,
    zodiacSegments: buildZodiacSegments({ center, angleOf, rings, scale, palette }),
    houseCusps: [],
    angleMarkers: [],
    points,
    pointByKey,
    aspectLines: aspectGroups.flatMap((group) => [...group.aspectLines]),
    pointGroups,
    aspectGroups,
    positionRails: [],
    palette,
    theme,
    chartRings,
  };
}

// ── Transit wheel ──────────────────────────────────────────────────────────

export interface AstroTransitWheelLayoutOptions {
  /** Ring proportions, outside in. Defaults: transit 22, zodiac 13, natal 25, aspects 40. */
  rings?: Partial<Record<"transit" | "zodiac" | "natal" | "aspects", number>>;
  maxPointDisplacementDegrees?: number;
}

export interface AstroTransitWheelOptions
  extends Omit<AstroWheelSvgOptions, "layout" | "aspects"> {
  /**
   * Aspects from the transit planets to the natal chart. By default they are computed like
   * `getTransitChartFromChart` (transit planets against natal planets, ascendant and MC)
   * with the major aspects; pass `edges` (for example `getTransitChartFromChart(...).aspects`,
   * transit point in `planetA`) or `aspectSpecs` to change them, `angles: false` to drop
   * the natal ascendant and MC.
   */
  aspects?: boolean | AstroWheelAspectOptions;
  layout?: AstroTransitWheelLayoutOptions;
  /** Names used in titles and aria labels. Defaults: "Natal", "Transit". */
  labels?: { natal?: string; transit?: string };
}

const TRANSIT_RING_FRACTIONS = { transit: 22, zodiac: 13, natal: 25, aspects: 40 };

/**
 * A transit chart around a natal chart, oriented by the natal ascendant: the natal chart
 * inside the zodiac and the transit planets and house cusps in a ring outside it, each
 * planet with its degree and minutes, and the transit-to-natal aspects in the centre.
 * `transit` is the sky at the transit moment, as `getBirthChart` gives it for that date
 * and place (its houses are the transit houses).
 */
export function generateTransitWheelSvg(
  natal: BirthChart,
  transit: BirthChart,
  options: AstroTransitWheelOptions = {}
): string {
  const model = buildTransitWheelModel(natal, transit, options);
  const paint = new WheelPaint(model.theme);
  const viewBox = model.viewBox;
  const zodiacOptions = resolveZodiacOptions(options.zodiac);
  const houseOptions = resolveHouseOptions(options.houses);
  const background = options.background ?? "transparent";
  const body: string[] = [];
  const push = (line: string) => body.push(line);

  renderSvgDefs(push, model, paint);
  if (background !== "transparent") {
    push(
      `<rect x="${fmt(viewBox.minX)}" y="${fmt(viewBox.minY)}" width="${fmt(viewBox.width)}" height="${fmt(viewBox.height)}" ${paint.attrs({ className: "astro-wheel-background", fill: "background" })}/>`
    );
  }
  renderChartRingFills(push, model, paint);
  renderAspectBoundary(push, model, paint);
  renderAspects(push, model, paint);
  renderZodiac(push, model, zodiacOptions, paint);
  for (const ring of model.chartRings) {
    renderChartRingHouses(push, model, ring, houseOptions, paint);
  }
  renderPoints(push, model, paint);

  const labelNatal = options.labels?.natal ?? "Natal";
  const labelTransit = options.labels?.transit ?? "Transit";
  const title = options.title ?? `Transit wheel: ${labelTransit} over ${labelNatal}`;
  return wrapWheelSvg({ body, title, options, model, paint, layout: "transit" });
}

function buildTransitWheelModel(
  natal: BirthChart,
  transit: BirthChart,
  options: AstroTransitWheelOptions
): SynastryWheelModel {
  const viewBox = normalizeViewBox(options.viewBox);
  const theme = resolveTheme(options.palette, options.background ?? "transparent", options.theme);
  const palette = theme.active;
  const resolvedPoints = resolvePointOptions(options.points);
  const excludedBodies = resolveExcludedBodies(options.excludeBodies, resolvedPoints.nodeAndLilith);
  const scale = Math.min(
    viewBox.width / ASTRO_WHEEL_DEFAULT_VIEWBOX.width,
    viewBox.height / ASTRO_WHEEL_DEFAULT_VIEWBOX.height
  );
  const padding = options.padding ?? round(12 * scale);
  const center = {
    x: round(viewBox.minX + viewBox.width / 2),
    y: round(viewBox.minY + viewBox.height / 2),
  };
  const outerRadius = round(Math.max(0, Math.min(viewBox.width, viewBox.height) / 2 - padding));
  const ascendant = natal.houses.ascendant.longitude;
  const angleOf = (longitude: number) => deg2rad(clamp360(180 + ascendant - longitude));

  const fractions = { ...TRANSIT_RING_FRACTIONS, ...options.layout?.rings };
  const bands = stackRings(outerRadius, [
    ["transit", fractions.transit],
    ["zodiac", fractions.zodiac],
    ["natal", fractions.natal],
    ["aspects", fractions.aspects],
  ]);
  const rings: Record<AstroWheelRing["id"], AstroWheelRing> = {
    // The house ring is the wheel's outer edge: every chart numbers its houses in its own ring.
    houses: { id: "houses", r1: bands.transit.r2, r2: bands.transit.r2 },
    zodiac: { id: "zodiac", ...bands.zodiac },
    planets: { id: "planets", r1: bands.natal.r1, r2: bands.transit.r2 },
    aspects: { id: "aspects", ...bands.aspects },
  };
  const labels = { natal: options.labels?.natal ?? "Natal", transit: options.labels?.transit ?? "Transit" };
  const chartRings: ChartRing[] = [
    { chartId: "transit", chart: transit, label: labels.transit, ...bands.transit, colorToken: "chartB", boundary: "inner", style: "compact" },
    { chartId: "natal", chart: natal, label: labels.natal, ...bands.natal, colorToken: "chartA", boundary: "outer", style: "compact" },
  ];

  const maxDisplacementDegrees = options.layout?.maxPointDisplacementDegrees ?? DEFAULT_POINT_DISPLACEMENT_DEGREES;
  const pointGroups = resolvedPoints.enabled
    ? chartRings.map((ring) =>
        buildChartRingPointGroup({
          ring,
          rings,
          center,
          angleOf,
          scale,
          palette,
          excludedBodies,
          nodes: resolvedPoints.nodes,
          vertex: resolvedPoints.vertex,
          maxDisplacementDegrees,
        })
      )
    : [];
  const points = pointGroups.flatMap((group) => [...group.points]);
  const pointByKey = Object.fromEntries(points.map((point) => [point.key, point]));

  const resolvedAspects = resolveAspectOptions(options.aspects);
  const aspectGroups = resolvedAspects.enabled
    ? [buildCrossAspectGroup({
        id: "transit",
        label: `Aspects from ${labels.transit} to ${labels.natal}`,
        mode: "transit",
        titleWords: [labels.transit, labels.natal],
        sides: [
          { prefix: "transit", chart: transit },
          { prefix: "natal", chart: natal },
        ],
        edges: resolvedAspects.edges,
        aspectSpecs: resolvedAspects.aspectSpecs,
        angles: resolvedAspects.angles,
        tightness: resolvedAspects.tightness,
        pointByKey,
        center,
        angleOf,
        rings,
        palette,
        excludedBodies,
      })]
    : [];

  return {
    viewBox,
    center,
    outerRadius,
    scale,
    ascendantLongitude: normalizeAngle(ascendant),
    rings,
    zodiacSegments: buildZodiacSegments({ center, angleOf, rings, scale, palette }),
    houseCusps: [],
    angleMarkers: [],
    points,
    pointByKey,
    aspectLines: aspectGroups.flatMap((group) => [...group.aspectLines]),
    pointGroups,
    aspectGroups,
    positionRails: [],
    palette,
    theme,
    chartRings,
  };
}

/** Splits `radius` into named rings, outside in, in proportion to their fractions. */
function stackRings<K extends string>(
  radius: number,
  defs: readonly (readonly [K, number])[]
): Record<K, { r1: number; r2: number }> {
  const valid = defs.map(([id, fr]) => [id, Number.isFinite(fr) && fr > 0 ? fr : 1] as const);
  const total = valid.reduce((sum, [, fr]) => sum + fr, 0);
  let cursor = radius;
  const result = {} as Record<K, { r1: number; r2: number }>;
  for (const [id, fr] of valid) {
    const r2 = cursor;
    cursor -= (radius * fr) / total;
    result[id] = { r1: round(cursor), r2: round(r2) };
  }
  return result;
}

/**
 * One chart's planets in its own ring: glyphs spread in zodiac order within the
 * displacement cap, no leaders, and three true-position ticks (zodiac's inner edge, the
 * side of the ring that faces the other chart, the aspect circle).
 */
function buildChartRingPointGroup(params: {
  ring: ChartRing;
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  center: AstroWheelCoordinate;
  angleOf: (longitude: number) => number;
  scale: number;
  palette: ResolvedAstroWheelPalette;
  excludedBodies: ReadonlySet<string>;
  nodes: boolean;
  vertex: boolean;
  maxDisplacementDegrees: number;
}): AstroWheelPointGroup {
  const { ring, rings, center, angleOf, scale, palette, excludedBodies } = params;
  const compact = ring.style === "compact";
  const tickLength = 7 * scale;
  const { glyphFontSize, glyphRadius, rails, railsAt } = compact
    ? compactRingLayout(ring, scale, tickLength)
    : glyphRingLayout(ring, scale);
  const layer: AstroWheelPointGroupInput = {
    id: ring.chartId,
    label: ring.label,
    chart: ring.chart,
    nodes: params.nodes,
    vertex: params.vertex,
  };
  const color = paintValue(palette, ring.colorToken);
  const boundaryTick: [number, number] = ring.boundary === "outer"
    ? [ring.r2, ring.r2 - tickLength]
    : [ring.r1, ring.r1 + tickLength];

  const intents = getPointSeeds(layer, excludedBodies).map((seed) => {
    const tickAngle = angleOf(seed.longitude);
    const pointGlyphFontSize = seed.kind === "vertex" ? glyphFontSize * 0.82 : glyphFontSize;
    const boundaryTickLine = lineFromPolar(center, boundaryTick[0], boundaryTick[1], tickAngle);
    return {
      seed,
      tickAngle,
      pointGlyphFontSize,
      // A compact ring touches the zodiac, so its boundary tick is the zodiac-edge tick.
      tickLine: compact
        ? boundaryTickLine
        : lineFromPolar(center, rings.zodiac.r1, rings.zodiac.r1 + tickLength, tickAngle),
      boundaryTickLine: compact ? undefined : boundaryTickLine,
      innerTickLine: lineFromPolar(center, rings.aspects.r2, rings.aspects.r2 + tickLength, tickAngle),
      trueAnchor: polarToXY(center.x, center.y, rings.aspects.r2, tickAngle),
    };
  });
  const solved = solveCircularLabelAngles(
    intents.map((intent) => ({
      item: intent,
      idealAngle: intent.tickAngle,
      radius: glyphRadius,
      tangentDemandPx: intent.pointGlyphFontSize * 0.74,
    })),
    {
      paddingPx: Math.max(2 * scale, 1.5),
      maxDisplacementRad: deg2rad(clamp(params.maxDisplacementDegrees, 0, 180)),
    }
  );
  const visualAngleByKey = Object.fromEntries(solved.map(({ item, visualAngle }) => [item.seed.key, visualAngle]));

  const points = intents.map((intent) => {
    const displayAngle = visualAngleByKey[intent.seed.key] ?? intent.tickAngle;
    const point = makeAstroWheelPoint({
      layer,
      seed: intent.seed,
      tickLine: intent.tickLine,
      trueAngle: intent.tickAngle,
      displayAngle,
      trueAnchor: intent.trueAnchor,
      labelAngle: displayAngle,
      glyphPosition: polarToXY(center.x, center.y, glyphRadius, displayAngle),
      glyphFontSize: intent.pointGlyphFontSize,
      rails: railsAt ? railsAt(displayAngle, intent.seed.zodiacPosition) : rails,
      houses: ring.chart.houses.houses,
      center,
      color,
      tickColor: color,
    });
    return { ...point, innerTickLine: intent.innerTickLine, boundaryTickLine: intent.boundaryTickLine };
  });

  return {
    id: ring.chartId,
    label: ring.label,
    style: "glyph",
    color,
    tickColor: color,
    colorToken: ring.colorToken,
    tickToken: ring.colorToken,
    radius: glyphRadius,
    rails,
    points,
  };
}

interface ChartRingLayout {
  glyphFontSize: number;
  glyphRadius: number;
  rails: AstroWheelPositionRail[];
  /** Rails for one point at its display angle, when their radii depend on it. */
  railsAt?: (angle: number, position: ZodiacPosition | undefined) => AstroWheelPositionRail[];
}

/** Synastry rings: the glyph a little outside the ring's middle, house numbers on the inner side. */
function glyphRingLayout(ring: ChartRing, scale: number): ChartRingLayout {
  const thickness = ring.r2 - ring.r1;
  const glyphFontSize = clamp(thickness * 0.5, 12 * scale, 26 * scale);
  const glyphRadius = ring.r1 + thickness * 0.58;
  return {
    glyphFontSize,
    glyphRadius,
    rails: [{
      id: "retrograde",
      label: "Retrograde",
      radius: round(glyphRadius - glyphFontSize * 0.3),
      visible: true,
      fontSize: round(glyphFontSize * 0.5),
      tangentOffset: round(glyphFontSize * 0.5),
    }],
  };
}

/**
 * Compact rings, read away from the boundary: tick, glyph, degree, minutes, then room for
 * the house numbers on the far edge. Sizes are glyph-size units, shrunk together when the
 * ring is thin.
 *
 * Text rows are horizontal, so the room a row takes along the column depends on the angle:
 * its height where the column is vertical (near the MC and IC), its width where the column
 * runs sideways (near the ascendant and descendant). The ring is sized for the widest rows
 * ("29°", "59'") lying sideways, and each point spaces its own rows for its angle and text.
 */
function compactRingLayout(ring: ChartRing, scale: number, tickLength: number): ChartRingLayout {
  const thickness = ring.r2 - ring.r1;
  const fonts = { degree: 0.44, minutes: 0.38 };
  const room = { topGap: 0.14, glyph: 0.66, gap: 0.1 };
  const units = room.topGap + room.glyph
    + room.gap + estimateTextWidth("29°", fonts.degree)
    + room.gap + estimateTextWidth("59'", fonts.minutes);
  const available = thickness - tickLength - compactRingNumberRoom(ring, scale);
  const size = clamp(available / units, 8 * scale, 24 * scale);
  // Distance from the boundary, into the ring.
  const step = ring.boundary === "outer" ? -1 : 1;
  const edge = ring.boundary === "outer" ? ring.r2 : ring.r1;
  const at = (distance: number) => round(edge + step * distance);
  const glyphDistance = tickLength + size * (room.topGap + room.glyph / 2);
  const retrograde: AstroWheelPositionRail = {
    id: "retrograde",
    label: "Retrograde",
    radius: at(glyphDistance + size * 0.26),
    visible: true,
    fontSize: round(size * 0.6),
    tangentOffset: round(size * 0.55),
  };

  const railsAt = (angle: number, position: ZodiacPosition | undefined): AstroWheelPositionRail[] => {
    const text = position ? formatInlinePosition(position) : { degreesText: "29°", minutesText: "59'" };
    // 1 where the column runs sideways, 0 where it is vertical.
    const sideways = Math.abs(Math.cos(angle));
    const extent = (value: string, font: number) =>
      // A row's height includes some leading, so stacked rows do not touch.
      size * (sideways * estimateTextWidth(value, font) + (1 - sideways) * font * 1.25);
    const degreeExtent = extent(text.degreesText, fonts.degree);
    const minutesExtent = extent(text.minutesText, fonts.minutes);
    let cursor = glyphDistance + size * (room.glyph / 2 + room.gap);
    const degreeDistance = cursor + degreeExtent / 2;
    cursor += degreeExtent + size * room.gap;
    const minutesDistance = cursor + minutesExtent / 2;
    return [
      { id: "degree", label: "Degree", radius: at(degreeDistance), visible: true, fontSize: round(size * fonts.degree) },
      { id: "minutes", label: "Minutes", radius: at(minutesDistance), visible: true, fontSize: round(size * fonts.minutes) },
      retrograde,
    ];
  };

  return {
    glyphFontSize: size,
    glyphRadius: at(glyphDistance),
    rails: railsAt(Math.PI, undefined),
    railsAt,
  };
}

function chartRingNumberFontSize(ring: ChartRing, scale: number) {
  return clamp((ring.r2 - ring.r1) * 0.2, 7 * scale, 10 * scale);
}

/** Room a compact ring keeps on its far edge for house numbers and axis labels. */
function compactRingNumberRoom(ring: ChartRing, scale: number) {
  return chartRingNumberFontSize(ring, scale) * 1.6;
}

/** The colour a paint token has in one palette. */
function paintValue(palette: ResolvedAstroWheelPalette, token: PaintToken): string {
  if (token.startsWith("sign:")) {
    const sign = token.slice(5) as AstroWheelZodiacSign;
    return palette.signColors[sign] ?? palette.elementColors[elementOf(sign)];
  }
  if (token.startsWith("element:")) {
    return palette.elementColors[token.slice(8) as AstroWheelElement];
  }
  if (token.startsWith("glyph:")) {
    return palette.elementGlyphColors[token.slice(6) as AstroWheelElement];
  }
  if (token.startsWith("aspect:")) {
    return palette.aspects[token.slice(7)] ?? palette.label;
  }
  return palette[token as PaletteColorKey];
}

/**
 * Aspects between two charts. Edges name chart A's point in `planetA` and chart B's in
 * `planetB`. When none are given they come from the library's `computeSynastryAspects`
 * over the drawn planets (one node and one Lilith unless asked otherwise) plus the
 * ascendant and MC (`angles`), with the major aspects unless `aspectSpecs` says otherwise.
 * Ascendant and MC endpoints sit at the angle on the aspect circle.
 */
function buildCrossAspectGroup(params: {
  id: string;
  label: string;
  /** `"transit"`: side 0 is the transit chart, side 1 the natal chart. */
  mode?: "synastry" | "transit";
  /** Words put before each side's point name in the line titles, such as "transit" and "natal". */
  titleWords?: readonly [string, string];
  sides: readonly [{ prefix: string; chart: BirthChart }, { prefix: string; chart: BirthChart }];
  edges?: readonly AspectEdge[];
  aspectSpecs?: readonly AspectSpec[];
  angles?: boolean;
  tightness?: AstroWheelAspectTightness;
  pointByKey: Record<string, AstroWheelPoint>;
  center: AstroWheelCoordinate;
  angleOf: (longitude: number) => number;
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  palette: ResolvedAstroWheelPalette;
  excludedBodies: ReadonlySet<string>;
}): AstroWheelAspectGroup {
  const { sides, pointByKey, center, angleOf, rings, palette, excludedBodies } = params;
  const specs = params.aspectSpecs ?? ASTRO_WHEEL_MAJOR_ASPECT_SPECS;
  // Transit wheels aspect transit planets to natal planets and angles, as transit charts
  // do, so only the natal side gains the ascendant and MC.
  const pointsOf = (chart: BirthChart) => {
    const planets = Object.fromEntries(
      Object.entries(chart.planets).filter(([key, planet]) =>
        !isExcludedBody(key, excludedBodies) && !isExcludedBody(planet.name, excludedBodies)
      )
    );
    return params.angles === false
      ? planets
      : withChartAngles(planets, chart.houses.ascendant.longitude, chart.houses.mc.longitude);
  };
  const edges = params.edges ?? (params.mode === "transit"
    ? transitEdges(sides[0].chart, pointsOf(sides[1].chart), specs, excludedBodies)
    : computeSynastryAspects(pointsOf(sides[0].chart), pointsOf(sides[1].chart), [...specs]));

  const endpoint = (side: { prefix: string; chart: BirthChart }, key: string) => {
    const normalized = normalizePointKey(key);
    const point = pointByKey[layerPointKey(side.prefix, normalized)];
    if (point) {
      return { name: point.name, anchor: point.trueAnchor };
    }
    const angle = angleEndpoint(side.chart, normalized);
    return angle
      ? { name: angle.name, anchor: polarToXY(center.x, center.y, rings.aspects.r2, angleOf(angle.longitude)) }
      : null;
  };

  const aspectLines = edges.flatMap((edge): RenderedAspectLine[] => {
    if (isExcludedBody(edge.planetA, excludedBodies) || isExcludedBody(edge.planetB, excludedBodies)) {
      return [];
    }
    const a = endpoint(sides[0], edge.planetA);
    const b = endpoint(sides[1], edge.planetB);
    if (!a || !b) {
      return [];
    }
    const maxOrb = findAspectSpec(edge.aspect, specs)?.orb ?? 8;
    const tightness = aspectTightness(edge.orb, maxOrb, params.tightness);
    return [{
      groupId: params.id,
      planetA: a.name,
      planetB: b.name,
      planetAKey: layerPointKey(sides[0].prefix, normalizePointKey(edge.planetA)),
      planetBKey: layerPointKey(sides[1].prefix, normalizePointKey(edge.planetB)),
      aspect: edge.aspect,
      aspectAngle: edge.aspectAngle,
      delta: edge.delta,
      orb: edge.orb,
      color: palette.aspects[edge.aspect] ?? palette.label,
      colorToken: `aspect:${edge.aspect}` as PaintToken,
      opacity: 0.92,
      line: { x1: a.anchor.x, y1: a.anchor.y, x2: b.anchor.x, y2: b.anchor.y },
      strokeWidth: tightness === "tight" ? 1.1 * 2.4 : 1.1,
      nature: ASTRO_WHEEL_ASPECT_NATURE[edge.aspect as AspectName] ?? "minor",
      tightness,
      dashArray: tightness === "wide" ? "1 4" : undefined,
      title: params.titleWords
        ? `${params.titleWords[0]} ${a.name} ${edge.aspect} ${params.titleWords[1]} ${b.name} (orb ${formatDegreesMinutes(edge.orb)})`
        : undefined,
    }];
  });

  return { id: params.id, label: params.label, aspectLines };
}

/**
 * Transit-to-natal edges as `getTransitChartFromChart` computes them: transit planets with
 * their speeds against natal points held still (so applying and separating follow the
 * transit planet alone).
 */
function transitEdges(
  transit: BirthChart,
  natalPoints: Record<string, { longitude: number }>,
  specs: readonly AspectSpec[],
  excludedBodies: ReadonlySet<string>
): AspectEdge[] {
  const transitPoints = Object.fromEntries(
    Object.entries(transit.planets)
      .filter(([key, planet]) => !isExcludedBody(key, excludedBodies) && !isExcludedBody(planet.name, excludedBodies))
      .map(([key, planet]) => [key, { longitude: planet.longitude, longitudeSpeed: planet.longitudeSpeed }])
  );
  const still = Object.fromEntries(
    Object.entries(natalPoints).map(([key, point]) => [key, { longitude: point.longitude, longitudeSpeed: 0 }])
  );
  return computeTransitAspects(transitPoints, still, [...specs]);
}

function angleEndpoint(chart: BirthChart, key: string): { name: string; longitude: number } | null {
  if (key === "ascendant" || key === "asc" || key === "ac") {
    return { name: "Ascendant", longitude: chart.houses.ascendant.longitude };
  }
  if (key === "mc" || key === "midheaven") {
    return { name: "MC", longitude: chart.houses.mc.longitude };
  }
  return null;
}

function renderChartRingFills(
  push: (line: string) => void,
  model: SynastryWheelModel,
  paint: WheelPaint
) {
  const outer = Math.max(...model.chartRings.map((ring) => ring.r2));
  const inner = Math.min(...model.chartRings.map((ring) => ring.r1));
  const { x, y } = model.center;
  push(
    `<path d="M ${fmt(x - outer)},${fmt(y)} a ${fmt(outer)},${fmt(outer)} 0 1 0 ${fmt(outer * 2)},0 a ${fmt(outer)},${fmt(outer)} 0 1 0 ${fmt(-outer * 2)},0 Z M ${fmt(x - inner)},${fmt(y)} a ${fmt(inner)},${fmt(inner)} 0 1 0 ${fmt(inner * 2)},0 a ${fmt(inner)},${fmt(inner)} 0 1 0 ${fmt(-inner * 2)},0 Z" fill-rule="evenodd" ${paint.attrs({ className: "astro-wheel-chart-ring-fill", fill: "ringFill" })} stroke="none"/>`
  );
  for (const ring of model.chartRings) {
    if (ring.r2 >= outer) continue;
    push(
      `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(ring.r2)}" fill="none" ${paint.attrs({ className: "astro-wheel-chart-ring-boundary", stroke: "houseLine" })} stroke-opacity="0.7" stroke-width="${fmt(model.scale)}"/>`
    );
  }
}

/**
 * One chart's houses inside its own ring: thin cusps, thicker axes in the chart's colour
 * with their AC/DC/MC/IC label, and house numbers near the ring's inner edge.
 */
function renderChartRingHouses(
  push: (line: string) => void,
  model: SynastryWheelModel,
  ring: ChartRing,
  options: ResolvedHouseOptions,
  paint: WheelPaint
) {
  if (!options.cuspLines && !options.labels && !options.angles) {
    return;
  }
  const { center, scale } = model;
  const angleOf = (longitude: number) => deg2rad(clamp360(180 + model.ascendantLongitude - longitude));
  const houses = ring.chart.houses.houses;
  const numberFontSize = chartRingNumberFontSize(ring, scale);
  const axisFontSize = numberFontSize;
  const axes: Record<number, string> = { 1: "AC", 4: "IC", 7: "DC", 10: "MC" };
  // Glyph rings number houses on the inner side and label axes on the outer side; compact
  // rings put both on the edge away from the zodiac, leaving the near side to the planets.
  const farEdgeInner = ring.style === "compact" ? ring.boundary === "outer" : true;
  const numberRadius = farEdgeInner ? ring.r1 + numberFontSize * 0.9 : ring.r2 - numberFontSize * 0.9;
  const axisRadius = ring.style === "compact"
    ? (farEdgeInner ? ring.r1 + axisFontSize * 1.1 : ring.r2 - axisFontSize * 1.1)
    : ring.r2 - axisFontSize * 1.1;

  push(`<g class="astro-wheel-chart-houses" data-chart="${ring.chartId}" aria-label="${escapeAttr(`${ring.label} houses`)}">`);
  houses.forEach((cusp, index) => {
    const house = index + 1;
    const angle = angleOf(cusp.longitude);
    const isAxis = house in axes;
    if (options.cuspLines || (isAxis && options.angles)) {
      const line = lineFromPolar(center, ring.r1, ring.r2, angle);
      const style = isAxis && options.angles
        ? `${paint.attrs({ stroke: ring.colorToken })} stroke-opacity="0.9" stroke-width="${fmt(2.2 * scale)}"`
        : `${paint.attrs({ stroke: "houseLine" })} stroke-opacity="0.55" stroke-width="${fmt(0.9 * scale)}"`;
      push(
        `<line data-chart="${ring.chartId}" data-house-cusp="${house}" x1="${fmt(line.x1)}" y1="${fmt(line.y1)}" x2="${fmt(line.x2)}" y2="${fmt(line.y2)}" ${style}/>`
      );
    }
    if (options.labels) {
      const next = houses[(index + 1) % houses.length];
      const middle = clamp360(cusp.longitude + clamp360(next.longitude - cusp.longitude) / 2);
      const position = polarToXY(center.x, center.y, numberRadius, angleOf(middle));
      push(
        `<text data-chart="${ring.chartId}" data-house-label="${house}" x="${fmt(position.x)}" y="${fmt(position.y)}" font-family="${textFontFamily()}" font-size="${fmt(numberFontSize)}" text-anchor="middle" dominant-baseline="middle" ${paint.attrs({ fill: "houseLabel" })} fill-opacity="0.75">${house}</text>`
      );
    }
    if (isAxis && options.angles) {
      const position = ring.style === "compact"
        ? compactAxisLabelPosition(model, ring, axisRadius, angle, axisFontSize)
        : polarToXY(center.x, center.y, axisRadius, angle);
      push(
        `<text data-chart="${ring.chartId}" data-angle-marker="${axes[house]}" x="${fmt(position.x)}" y="${fmt(position.y)}" font-family="${textFontFamily()}" font-size="${fmt(axisFontSize)}" font-weight="700" text-anchor="middle" dominant-baseline="middle" filter="url(#${GLYPH_OUTLINE_FILTER_ID})" ${paint.attrs({ fill: ring.colorToken })}><title>${escapeText(`${ring.label} ${axes[house]}`)}</title>${axes[house]}</text>`
      );
    }
  });
  push(`</g>`);
}

/**
 * Compact rings set an axis label beside its axis rather than on it, so a planet on the axis
 * keeps its column clear: on the first side (near, then a step farther) that keeps clear of
 * the ring's glyphs and position labels, else wherever the nearest of them is farthest.
 */
function compactAxisLabelPosition(
  model: SynastryWheelModel,
  ring: ChartRing,
  radius: number,
  angle: number,
  fontSize: number
): AstroWheelCoordinate {
  const { center } = model;
  const obstacles = model.points
    .filter((point) => point.groupId === ring.chartId)
    .flatMap((point) => [point.glyphPosition, ...point.railLabels.filter((label) => label.visible).map((label) => label.position)]);
  const clearance = (position: AstroWheelCoordinate) =>
    obstacles.reduce((nearest, other) => Math.min(nearest, Math.hypot(other.x - position.x, other.y - position.y)), Infinity);
  const candidates = [1.3, -1.3, 2.4, -2.4].map((offset) => polarWithNudge(center.x, center.y, radius, angle, 0, fontSize * offset));
  return candidates.find((position) => clearance(position) >= fontSize * 1.6)
    ?? candidates.reduce((best, position) => (clearance(position) > clearance(best) ? position : best));
}

function renderSvgDefs(
  push: (line: string) => void,
  model: AstroWheelSvgModel,
  paint: WheelPaint
) {
  push(`<defs>`);
  push(
    `<filter id="${GLYPH_OUTLINE_FILTER_ID}" x="-45%" y="-45%" width="190%" height="190%">`
  );
  push(
    `<feMorphology in="SourceAlpha" operator="dilate" radius="${fmt(1.75 * model.scale)}" result="dilated"/>`
  );
  push(
    `<feFlood class="${paint.floodClass("glyphHalo")}" flood-color="${escapeAttr(paint.value("glyphHalo"))}" result="haloColor"/>`
  );
  push(
    `<feComposite in="haloColor" in2="dilated" operator="in" result="outline"/>`
  );
  push(`<feMerge>`);
  push(`<feMergeNode in="outline"/>`);
  push(`<feMergeNode in="SourceGraphic"/>`);
  push(`</feMerge>`);
  push(`</filter>`);
  push(`</defs>`);
}

function renderAspects(
  push: (line: string) => void,
  model: AstroWheelSvgModel,
  paint: WheelPaint
) {
  if (model.aspectGroups.length === 0) {
    return;
  }

  push(`<g id="astro-wheel-aspects" aria-label="aspects">`);

  for (const layer of model.aspectGroups) {
    push(`<g class="astro-wheel-aspect-group" data-aspect-group="${escapeAttr(layer.id)}"${layer.label ? ` aria-label="${escapeAttr(layer.label)}"` : ""}>`);

    for (const aspect of layer.aspectLines) {
      const stroke = aspect.colorToken
        ? paint.attrs({ className: "astro-wheel-aspect", stroke: aspect.colorToken })
        : `class="astro-wheel-aspect" stroke="${escapeAttr(aspect.color)}"`;
      const dash = aspect.dashArray
        ? ` stroke-dasharray="${aspect.dashArray.split(/\s+/).map((part) => fmt(Number(part) * model.scale)).join(" ")}"`
        : "";
      push(
        `<line data-aspect-group="${escapeAttr(aspect.groupId)}" data-aspect="${escapeAttr(aspect.aspect)}" data-planet-a="${escapeAttr(aspect.planetA)}" data-planet-b="${escapeAttr(aspect.planetB)}" data-aspect-nature="${aspect.nature}" data-aspect-tightness="${aspect.tightness}" data-orb="${fmt(aspect.orb)}" x1="${fmt(aspect.line.x1)}" y1="${fmt(aspect.line.y1)}" x2="${fmt(aspect.line.x2)}" y2="${fmt(aspect.line.y2)}" ${stroke} stroke-opacity="${fmt(aspect.opacity)}" stroke-width="${fmt(aspect.strokeWidth * model.scale)}"${dash} stroke-linecap="round"><title>${escapeText(aspect.title ?? aspectTitle(aspect))}</title></line>`
      );
    }

    push(`</g>`);
  }

  push(
    `<circle cx="${fmt(model.center.x)}" cy="${fmt(model.center.y)}" r="${fmt(4 * model.scale)}" ${paint.attrs({ fill: "aspectGuide" })} fill-opacity="0.75" stroke="none"/>`
  );

  push(`</g>`);
}

function aspectTitle(aspect: AstroWheelAspectLine) {
  return `${aspect.planetA} ${aspect.aspect} ${aspect.planetB} (orb ${formatDegreesMinutes(aspect.orb)})`;
}

function formatDegreesMinutes(value: number) {
  let degrees = Math.floor(Math.abs(value));
  let minutes = Math.round((Math.abs(value) - degrees) * 60);
  if (minutes === 60) {
    degrees += 1;
    minutes = 0;
  }
  return `${degrees}°${String(minutes).padStart(2, "0")}'`;
}

function renderAspectBoundary(
  push: (line: string) => void,
  model: AstroWheelSvgModel,
  paint: WheelPaint
) {
  push(
    `<circle id="astro-wheel-aspect-boundary" cx="${fmt(model.center.x)}" cy="${fmt(model.center.y)}" r="${fmt(model.rings.aspects.r2)}" fill="none" ${paint.attrs({ stroke: "aspectGuide" })} stroke-opacity="0.9" stroke-width="${fmt(1.25 * model.scale)}"/>`
  );
}

function renderZodiac(
  push: (line: string) => void,
  model: AstroWheelSvgModel,
  options: ResolvedZodiacOptions,
  paint: WheelPaint
) {
  if (!options.segments && !options.glyphs && !options.ticks) {
    return;
  }

  const neutral = model.theme.zodiacBand === "neutral";
  const { center, rings, scale } = model;
  const thickness = rings.zodiac.r2 - rings.zodiac.r1;
  const angleOf = (longitude: number) =>
    deg2rad(clamp360(180 + model.ascendantLongitude - longitude));

  push(`<g id="astro-wheel-zodiac" aria-label="zodiac">`);
  if (options.segments) {
    for (const segment of model.zodiacSegments) {
      const fill = paint.attrs({
        className: "astro-wheel-zodiac-segment",
        fill: neutral ? "bandFill" : (`sign:${segment.sign}` as PaintToken),
        stroke: "zodiacStroke",
      });
      push(
        `<path data-zodiac-sign="${escapeAttr(segment.sign)}" data-zodiac-element="${escapeAttr(segment.element)}" d="${segment.path}" ${fill}${neutral ? "" : ` fill-opacity="0.82"`} stroke-width="${fmt(model.scale)}"/>`
      );
    }
  }

  if (options.glyphs) {
    for (const segment of model.zodiacSegments) {
      renderZodiacGlyph(push, segment, paint, neutral ? (`glyph:${segment.element}` as PaintToken) : "zodiacGlyph");
    }
  }

  if (options.ticks) {
    for (let longitude = 0; longitude < 360; longitude++) {
      const tick = zodiacTick(longitude % 30, thickness, scale, neutral);
      const angle = angleOf(longitude);
      const [from, to] = [rings.zodiac.r2 - tick.length, rings.zodiac.r2];
      const inner = polarToXY(center.x, center.y, from, angle);
      const outer = polarToXY(center.x, center.y, to, angle);

      push(
        `<line data-zodiac-tick="${longitude}" x1="${fmt(inner.x)}" y1="${fmt(inner.y)}" x2="${fmt(outer.x)}" y2="${fmt(outer.y)}" ${paint.attrs({ stroke: tick.subtle ? "subtle" : "zodiacStroke" })} stroke-opacity="${fmt(tick.opacity)}" stroke-width="${fmt(tick.strokeWidth)}"/>`
      );
    }
  }

  push(`</g>`);
}

/**
 * Zodiac tick sizes. Both bands hang ticks from the outer edge. The neutral band draws sign
 * boundaries across the whole band, 10° and 5° ticks in the ring colour and 1° ticks in
 * the subtle colour.
 */
function zodiacTick(signDegree: number, thickness: number, scale: number, neutral: boolean) {
  const isSignBoundary = signDegree === 0;
  const isTen = signDegree % 10 === 0;
  const isFive = signDegree % 5 === 0;

  if (neutral) {
    return {
      length: isSignBoundary ? thickness : isTen ? thickness * 0.45 : thickness * 0.3,
      strokeWidth: (isSignBoundary ? 1.8 : isTen ? 1.4 : isFive ? 1.05 : 0.7) * scale,
      opacity: isFive ? 0.95 : 0.8,
      subtle: !isFive,
    };
  }

  return {
    length: isSignBoundary
      ? thickness * 0.58
      : isTen
        ? thickness * 0.42
        : isFive
          ? thickness * 0.29
          : thickness * 0.18,
    strokeWidth: (isSignBoundary ? 2.2 : isTen ? 1.55 : isFive ? 1.1 : 0.75) * scale,
    opacity: isSignBoundary ? 0.95 : isFive ? 0.82 : 0.62,
    subtle: false,
  };
}

function renderZodiacGlyph(
  push: (line: string) => void,
  segment: AstroWheelZodiacSegment,
  paint: WheelPaint,
  colorToken: PaintToken
) {
  const glyph = ZODIAC_GLYPHS[segment.sign];
  const glyphScale = segment.labelFontSize * 0.72;
  const strokeWidth = clamp(0.11 / Math.max(glyphScale / 10, 0.6), 0.08, 0.16);
  const color = paint.value(colorToken);

  push(
    `<g data-astro-glyph="${escapeAttr(glyph.key)}" data-astro-glyph-category="${glyph.category}" data-zodiac-glyph="${escapeAttr(segment.sign)}" data-zodiac-symbol="${escapeAttr(segment.glyph)}" transform="translate(${fmt(segment.labelPosition.x)} ${fmt(segment.labelPosition.y)}) scale(${fmt(glyphScale)})" ${paint.attrs({ className: "astro-wheel-glyph", color: colorToken })} fill="none" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round">`
  );
  push(`<title>${escapeText(`${segment.sign} ${segment.glyph}`)}</title>`);
  renderGlyphPrimitives(push, glyph.primitives, { color, glyphFill: paint.inlineVar("glyphHalo") });
  push(`</g>`);
}

function renderHouses(
  push: (line: string) => void,
  model: AstroWheelSvgModel,
  options: ResolvedHouseOptions,
  paint: WheelPaint
) {
  if (!options.cuspLines && !options.labels && !options.angles) {
    return;
  }

  push(`<g id="astro-wheel-houses" aria-label="houses">`);
  if (options.cuspLines) {
    // Cusps stop at the zodiac band, so they never run over its ticks or glyphs, and resume
    // as a stub in the house-number ring.
    for (const cusp of model.houseCusps) {
      const isAngleHouse = cusp.house === 1 || cusp.house === 4 || cusp.house === 7 || cusp.house === 10;
      const style = `${paint.attrs({ stroke: "houseLine" })} stroke-opacity="${fmt(isAngleHouse ? 0.72 : 0.42)}" stroke-width="${fmt(isAngleHouse ? 1.8 * model.scale : 0.95 * model.scale)}"`;
      const angle = deg2rad(clamp360(180 + model.ascendantLongitude - cusp.longitude));
      const inner = lineFromPolar(model.center, model.rings.aspects.r2, model.rings.zodiac.r1, angle);
      const outer = lineFromPolar(model.center, model.rings.zodiac.r2, model.rings.houses.r2 + 4 * model.scale, angle);

      push(
        `<line data-house-cusp="${cusp.house}" x1="${fmt(inner.x1)}" y1="${fmt(inner.y1)}" x2="${fmt(inner.x2)}" y2="${fmt(inner.y2)}" ${style}/>`
      );
      push(
        `<line data-house-cusp-outer="${cusp.house}" x1="${fmt(outer.x1)}" y1="${fmt(outer.y1)}" x2="${fmt(outer.x2)}" y2="${fmt(outer.y2)}" ${style}/>`
      );
    }
  }

  if (options.labels) {
    for (const cusp of model.houseCusps) {
      push(
        `<text data-house-label="${cusp.house}" x="${fmt(cusp.labelPosition.x)}" y="${fmt(cusp.labelPosition.y)}" font-family="${textFontFamily()}" font-size="${fmt(cusp.labelFontSize)}" text-anchor="middle" dominant-baseline="middle" ${paint.attrs({ fill: "houseLabel" })}>${cusp.house}</text>`
      );
    }
  }

  // Angle axes are drawn by the thicker house-cusp spokes (houses 1/4/7/10); the angle
  // markers only contribute their degree/minutes label, with no extra outer-rim tick.
  push(`</g>`);
}

function renderPoints(
  push: (line: string) => void,
  model: AstroWheelSvgModel,
  paint: WheelPaint
) {
  if (model.pointGroups.length === 0) {
    return;
  }

  push(`<g id="astro-wheel-planets" aria-label="planets">`);

  for (const layer of model.pointGroups) {
    renderPointGroupGuide(push, layer, model, paint);
  }

  for (const layer of model.pointGroups) {
    push(`<g class="astro-wheel-point-group" data-point-group="${escapeAttr(layer.id)}"${layer.label ? ` aria-label="${escapeAttr(layer.label)}"` : ""}>`);

    for (const point of layer.points) {
      renderPoint(push, point, layer, model, paint);
    }

    push(`</g>`);
  }

  push(`</g>`);
}

/**
 * One planet: a group carrying `data-point`/`data-chart` and a readable `<title>`, holding
 * its true-position tick, its leader (when the glyph is displaced), the glyph and any rails.
 */
function renderPoint(
  push: (line: string) => void,
  point: AstroWheelPoint,
  layer: AstroWheelPointGroup,
  model: AstroWheelSvgModel,
  paint: WheelPaint
) {
  const pointId = point.key.startsWith(`${point.groupId}:`)
    ? point.key.slice(point.groupId.length + 1)
    : point.key;

  push(
    `<g class="astro-wheel-point" data-point="${escapeAttr(pointId)}" data-chart="${escapeAttr(point.groupId)}" data-point-group="${escapeAttr(point.groupId)}" data-point-key="${escapeAttr(point.key)}" data-point-name="${escapeAttr(point.name)}" data-point-kind="${point.kind}" data-longitude="${fmt(point.longitude)}">`
  );
  push(`<title>${escapeText(pointLabelTitle(point))}</title>`);

  push(
    `<line x1="${fmt(point.tickLine.x1)}" y1="${fmt(point.tickLine.y1)}" x2="${fmt(point.tickLine.x2)}" y2="${fmt(point.tickLine.y2)}" ${paint.attrs({ className: "astro-wheel-point-tick", stroke: layer.tickToken })} stroke-opacity="0.82" stroke-width="${fmt((layer.style === "column" ? 1.6 : 1) * model.scale)}" stroke-linecap="round"/>`
  );
  if (point.innerTickLine) {
    push(
      `<line x1="${fmt(point.innerTickLine.x1)}" y1="${fmt(point.innerTickLine.y1)}" x2="${fmt(point.innerTickLine.x2)}" y2="${fmt(point.innerTickLine.y2)}" ${paint.attrs({ className: "astro-wheel-point-tick astro-wheel-point-tick-inner", stroke: layer.tickToken })} stroke-opacity="0.82" stroke-width="${fmt(1.2 * model.scale)}" stroke-linecap="round"/>`
    );
  }
  if (point.boundaryTickLine) {
    push(
      `<line x1="${fmt(point.boundaryTickLine.x1)}" y1="${fmt(point.boundaryTickLine.y1)}" x2="${fmt(point.boundaryTickLine.x2)}" y2="${fmt(point.boundaryTickLine.y2)}" ${paint.attrs({ className: "astro-wheel-point-tick astro-wheel-point-tick-boundary", stroke: layer.tickToken })} stroke-opacity="0.82" stroke-width="${fmt(1.2 * model.scale)}" stroke-linecap="round"/>`
    );
  }

  if (point.leaderArc) {
    push(
      `<path d="${escapeAttr(point.leaderArc.path)}" fill="none" ${paint.attrs({ className: "astro-wheel-point-leader", stroke: layer.tickToken })} stroke-opacity="0.52" stroke-width="${fmt(0.9 * model.scale)}" stroke-linecap="round" stroke-linejoin="round"/>`
    );
  } else if (point.leaderLine) {
    push(
      `<line x1="${fmt(point.leaderLine.x1)}" y1="${fmt(point.leaderLine.y1)}" x2="${fmt(point.leaderLine.x2)}" y2="${fmt(point.leaderLine.y2)}" ${paint.attrs({ className: "astro-wheel-point-leader", stroke: layer.tickToken })} stroke-opacity="0.52" stroke-width="${fmt(0.9 * model.scale)}" stroke-linecap="round"/>`
    );
  }

  push(
    `<g class="astro-wheel-point-label" data-point-group="${escapeAttr(point.groupId)}" data-point-key="${escapeAttr(point.key)}" data-point-name="${escapeAttr(point.name)}" data-point-kind="${point.kind}" data-longitude="${fmt(point.longitude)}" data-display-longitude="${fmt(point.displayLongitude)}" data-house="${point.house ?? ""}" transform="translate(${fmt(point.glyphPosition.x)} ${fmt(point.glyphPosition.y)})" filter="url(#${GLYPH_OUTLINE_FILTER_ID})">`
  );
  renderPointGlyph(push, point, 0, 0, point.glyphScale, layer.colorToken, paint);
  push(`</g>`);

  for (const label of point.railLabels) {
    if (!label.visible) continue;
    push(
      `<g class="astro-wheel-position-rail-label" data-point-group="${escapeAttr(point.groupId)}" data-point-key="${escapeAttr(point.key)}" data-point-name="${escapeAttr(point.name)}" data-position-rail="${label.railId}" transform="translate(${fmt(label.position.x)} ${fmt(label.position.y)})" filter="url(#${GLYPH_OUTLINE_FILTER_ID})">`
    );
    if (label.railId === "sign" && label.sign) {
      // Columns colour the sign by element, as the neutral band does.
      const signToken: PaintToken = layer.style === "column"
        ? `glyph:${elementOf(label.sign)}`
        : layer.colorToken;
      renderInlineSignGlyph(push, label.sign, 0, 0, label.glyphScale ?? label.fontSize, signToken, paint);
    } else if (label.railId === "retrograde") {
      renderRetrogradeMarker(push, 0, 0, label.fontSize, layer.colorToken, paint);
    } else {
      push(
        `<text x="0" y="0" font-family="${textFontFamily()}" font-size="${fmt(label.fontSize)}" text-anchor="middle" dominant-baseline="middle" ${paint.attrs({ className: `astro-wheel-point-${label.railId}`, fill: layer.colorToken })} fill-opacity="${layer.style === "column" ? 1 : 0.9}">${escapeText(label.text)}</text>`
      );
    }
    push(`</g>`);
  }

  push(`</g>`);
}

function renderPointGroupGuide(
  push: (line: string) => void,
  layer: AstroWheelPointGroup,
  model: AstroWheelSvgModel,
  paint: WheelPaint
) {
  const isExternal = layer.radius > model.rings.houses.r2 + model.scale;
  if (!isExternal) {
    return;
  }

  push(
    `<circle data-point-group="${escapeAttr(layer.id)}" cx="${fmt(model.center.x)}" cy="${fmt(model.center.y)}" r="${fmt(layer.radius)}" fill="none" ${paint.attrs({ className: "astro-wheel-external-point-ring", stroke: layer.tickToken })} stroke-opacity="0.32" stroke-width="${fmt(1.15 * model.scale)}"/>`
  );
}

function renderAngleGlyphs(
  push: (line: string) => void,
  model: AstroWheelSvgModel,
  paint: WheelPaint
) {
  if (model.angleMarkers.length === 0) {
    return;
  }

  push(`<g id="astro-wheel-glyph-layer" aria-label="chart glyphs">`);
  push(`<g id="astro-wheel-angle-glyphs" aria-label="angle glyphs">`);
  for (const marker of model.angleMarkers) {
    renderAngleGlyph(push, marker, model, paint);
  }
  push(`</g>`);
  push(`</g>`);
}

function renderAngleGlyph(
  push: (line: string) => void,
  marker: AstroWheelAngleMarker,
  model: AstroWheelSvgModel,
  paint: WheelPaint
) {
  const label = angleDisplayLabel(marker.key);
  const position = formatInlinePosition(marker.zodiacPosition);

  // Angle axes (AC/DC/MC/IC) are already identified by their thicker house-cusp spokes, so
  // the marker only needs its degree and minutes — no key text, no sign glyph.
  // The label sits in the house-number ring and may use most of its width.
  const positionFontSize = clamp((model.rings.houses.r2 - model.rings.houses.r1) * 0.5, 7 * model.scale, 12 * model.scale);
  const gap = clamp(3 * model.scale, 2, 5);

  const degreeWidth = estimateTextWidth(position.degreesText, positionFontSize);
  const minutesWidth = estimateTextWidth(position.minutesText, positionFontSize);
  const totalWidth = degreeWidth + gap + minutesWidth;
  // Start just past the axis line so the line does not split the label.
  const degreeX = gap * 1.5;
  const minutesX = degreeX + degreeWidth + gap;

  push(
    `<g class="astro-wheel-angle-glyph-label" data-angle-marker="${marker.key}" data-longitude="${fmt(marker.longitude)}" transform="translate(${fmt(marker.labelPosition.x)} ${fmt(marker.labelPosition.y)}) rotate(${fmt(marker.labelRotation)})" filter="url(#${GLYPH_OUTLINE_FILTER_ID})">`
  );

  push(`<title>${escapeText(`${label} ${position.degreesText} ${position.sign} ${position.minutesText}`)}</title>`);

  push(
    `<text x="${fmt(degreeX)}" y="0" font-family="${textFontFamily()}" font-size="${fmt(positionFontSize)}" text-anchor="start" dominant-baseline="middle" ${paint.attrs({ className: "astro-wheel-angle-degree", fill: "angleLabel" })}>${escapeText(position.degreesText)}</text>`
  );

  push(
    `<text x="${fmt(minutesX)}" y="0" font-family="${textFontFamily()}" font-size="${fmt(positionFontSize)}" text-anchor="start" dominant-baseline="middle" ${paint.attrs({ className: "astro-wheel-angle-minutes", fill: "angleLabel" })}>${escapeText(position.minutesText)}</text>`
  );

  push(`</g>`);
}

function angleDisplayLabel(key: AstroWheelAngleMarker["key"]) {
  if (key === "ASC") return "AC";
  if (key === "DSC") return "DC";
  return key;
}

function renderPointGlyph(
  push: (line: string) => void,
  point: AstroWheelPoint,
  x: number,
  y: number,
  glyphScale: number,
  colorToken: PaintToken,
  paint: WheelPaint
) {
  const glyph = point.glyphKey ? getAstroGlyph(point.glyphKey) : resolvePointGlyph(point.name);

  if (glyph) {
    const strokeWidth = clamp(0.12 / Math.max(glyphScale / 10, 0.6), 0.1, 0.18);
    push(
      `<g data-astro-glyph="${escapeAttr(glyph.key)}" data-astro-glyph-category="${glyph.category}" data-point-glyph="${escapeAttr(point.name)}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(glyphScale)})" ${paint.attrs({ className: "astro-wheel-glyph", color: colorToken })} fill="none" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    renderGlyphPrimitives(push, glyph.primitives, { color: paint.value(colorToken), glyphFill: paint.inlineVar("glyphHalo") });
    push(`</g>`);
  } else {
    push(
      `<text data-point-glyph="${escapeAttr(point.name)}" x="${fmt(x)}" y="${fmt(y)}" font-family="${symbolFontFamily()}" font-size="${fmt(point.glyphFontSize)}" text-anchor="middle" dominant-baseline="middle" ${paint.attrs({ className: "astro-wheel-glyph", fill: colorToken })}>${escapeText(point.glyph)}</text>`
    );
  }
}

function renderRetrogradeMarker(
  push: (line: string) => void,
  x: number,
  y: number,
  fontSize: number,
  colorToken: PaintToken,
  paint: WheelPaint
) {
  const glyph = resolvePointGlyph("retrograde");

  if (glyph) {
    const glyphScale = fontSize * 0.62;
    const strokeWidth = clamp(0.12 / Math.max(glyphScale / 10, 0.6), 0.1, 0.18);

    push(
      `<g data-astro-glyph="${escapeAttr(glyph.key)}" data-astro-glyph-category="${glyph.category}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(glyphScale)})" ${paint.attrs({ className: "astro-wheel-point-retrograde", color: colorToken })} fill="none" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    renderGlyphPrimitives(push, glyph.primitives, { color: paint.value(colorToken) });
    push(`</g>`);
    return;
  }

  push(
    `<text x="${fmt(x)}" y="${fmt(y)}" font-family="${textFontFamily()}" font-size="${fmt(fontSize)}" text-anchor="middle" dominant-baseline="middle" ${paint.attrs({ className: "astro-wheel-point-retrograde", fill: colorToken })} font-weight="700">R</text>`
  );
}

function renderInlineSignGlyph(
  push: (line: string) => void,
  sign: string,
  x: number,
  y: number,
  glyphScale: number,
  colorToken: PaintToken,
  paint: WheelPaint
) {
  const glyph = ZODIAC_GLYPHS[sign as AstroWheelZodiacSign];

  if (glyph) {
    const strokeWidth = clamp(0.11 / Math.max(glyphScale / 10, 0.6), 0.08, 0.16);
    push(
      `<g data-astro-glyph="${escapeAttr(glyph.key)}" data-astro-glyph-category="${glyph.category}" data-zodiac-glyph="${escapeAttr(sign)}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${fmt(glyphScale)})" ${paint.attrs({ className: "astro-wheel-point-sign-glyph", color: colorToken })} fill="none" stroke-width="${fmt(strokeWidth)}" stroke-linecap="round" stroke-linejoin="round">`
    );
    renderGlyphPrimitives(push, glyph.primitives, { color: paint.value(colorToken) });
    push(`</g>`);
    return;
  }

  push(
    `<text x="${fmt(x)}" y="${fmt(y)}" font-family="${symbolFontFamily()}" font-size="${fmt(glyphScale)}" text-anchor="middle" dominant-baseline="middle" ${paint.attrs({ className: "astro-wheel-point-sign-glyph", fill: colorToken })}>${escapeText(sign.charAt(0).toUpperCase())}</text>`
  );
}

interface PointInlinePosition {
  sign: string;
  degreesText: string;
  minutesText: string;
}

function formatInlinePosition(position: ZodiacPosition): PointInlinePosition {
  let degrees = Math.floor(position.decimalDegrees);
  let minutes = Math.round((position.decimalDegrees - degrees) * 60);

  if (minutes === 60) {
    degrees += 1;
    minutes = 0;
  }

  return {
    sign: position.sign,
    degreesText: `${degrees}°`,
    minutesText: `${String(minutes).padStart(2, "0")}'`,
  };
}

function pointLabelTitle(point: AstroWheelPoint) {
  const position = point.zodiacPosition ? formatInlinePosition(point.zodiacPosition) : null;
  if (!position) {
    return `${point.name} ${fmt(point.longitude)}°`;
  }

  const retrograde = point.retrograde ? " R" : "";
  return `${point.name} in ${position.sign} ${position.degreesText}${position.minutesText}${retrograde}`;
}

function estimateTextWidth(value: string, fontSize: number) {
  return value.length * fontSize * 0.56;
}

const POINT_GLYPH_ALIASES: Record<string, AstroWheelPlanetGlyphKey> = {
  "mean node": "north node",
  "true node": "north node",
  "ascending node": "north node",
  "north lunar node": "north node",
  "descending node": "south node",
  "south lunar node": "south node",
  "wheel of fortune": "pars fortunae",
  "part of fortune": "pars fortunae",
  "lot of fortune": "pars fortunae",
  "fortune": "pars fortunae",
  "black moon lilith": "lilith",
  "mean lilith": "lilith",
  "true lilith": "lilith",
  "lilith mean": "lilith",
  "lilith true": "lilith",
  "asc": "ascendant",
  "ac": "ascendant",
  "mc": "midheaven",
  "medium coeli": "midheaven",
  "dsc": "descendant",
  "dc": "descendant",
  "ic": "nadir",
  "imum coeli": "nadir",
  "vx": "vertex",
  "vtx": "vertex",
  "rx": "retrograde",
};

function resolvePointGlyph(name: string): AstroGlyphDefinition | null {
  const key = name.trim().toLocaleLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  const resolved = POINT_GLYPH_ALIASES[key] ?? key;
  return PLANET_GLYPHS[resolved as AstroWheelPlanetGlyphKey] ?? ANGLE_GLYPHS[resolved as keyof typeof ANGLE_GLYPHS] ?? null;
}

function getExternalPointPadding(options: AstroWheelSvgOptions, scale: number) {
  void options;
  void scale;
  return 0;
}

function buildZodiacSegments(params: {
  center: AstroWheelCoordinate;
  angleOf: (longitude: number) => number;
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  scale: number;
  palette: ResolvedAstroWheelPalette;
}): AstroWheelZodiacSegment[] {
  const { center, angleOf, rings, scale, palette } = params;
  const boundaries = unwrapAngles(
    Array.from({ length: ASTRO_WHEEL_ZODIAC_SIGNS.length + 1 }, (_, index) =>
      angleOf(index * 30)
    ),
    "dec"
  );
  const thickness = rings.zodiac.r2 - rings.zodiac.r1;
  const labelFontSize = clamp(thickness * 0.58, 12 * scale, 28 * scale);

  return ASTRO_WHEEL_ZODIAC_SIGNS.map((entry, index) => {
    const angleStart = boundaries[index];
    const angleEnd = boundaries[index + 1];
    const labelPosition = polarToXY(
      center.x,
      center.y,
      (rings.zodiac.r1 + rings.zodiac.r2) / 2,
      angleOf(index * 30 + 15)
    );
    return {
      sign: entry.sign,
      glyph: entry.glyph,
      element: entry.element,
      longitudeStart: index * 30,
      longitudeEnd: index === 11 ? 360 : (index + 1) * 30,
      angleStart,
      angleEnd,
      path: arcPath(center.x, center.y, rings.zodiac.r1, rings.zodiac.r2, angleStart, angleEnd),
      fill: palette.signColors[entry.sign] ?? palette.elementColors[entry.element],
      labelPosition,
      labelFontSize,
    };
  });
}

function buildHouseCusps(params: {
  houses: readonly ZodiacPosition[];
  center: AstroWheelCoordinate;
  angleOf: (longitude: number) => number;
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  scale: number;
}): AstroWheelHouseCusp[] {
  const { houses, center, angleOf, rings, scale } = params;
  const ring = rings.houses;
  const spokeInnerRadius = rings.aspects.r2;
  const spokeOuterRadius = ring.r2 + 4 * scale;
  // Keep house numbers on the wheel's outer band (just outside the zodiac colours) rather
  // than floating in the margin, where external transit/synastry rings and their labels
  // collide with them.
  const labelRadius = (ring.r1 + ring.r2) / 2;
  const labelFontSize = clamp((ring.r2 - ring.r1) * 0.48, 10 * scale, 19 * scale);

  return houses.map((house, index) => {
    const angle = angleOf(house.longitude);
    const next = houses[(index + 1) % houses.length];
    const span = clamp360(next.longitude - house.longitude);
    const labelLongitude = clamp360(house.longitude + span / 2);

    return {
      house: index + 1,
      longitude: normalizeAngle(house.longitude),
      sign: house.sign,
      line: lineFromPolar(center, spokeInnerRadius, spokeOuterRadius, angle),
      labelPosition: polarToXY(center.x, center.y, labelRadius, angleOf(labelLongitude)),
      labelFontSize,
    };
  });
}

function buildAngleMarkers(params: {
  chart: BirthChart;
  center: AstroWheelCoordinate;
  angleOf: (longitude: number) => number;
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  scale: number;
}): AstroWheelAngleMarker[] {
  const { chart, center, angleOf, rings, scale } = params;
  const ring = rings.houses;
  const labelFontSize = clamp((ring.r2 - ring.r1) * 0.32, 8 * scale, 18 * scale);
  // The degree/minutes sit just outside the zodiac band, in the house-number ring, at the
  // angle itself (house numbers sit mid-house, so they rarely meet).
  const labelRadius = (ring.r1 + ring.r2) / 2;

  const markers = [
    { key: "ASC" as const, position: chart.houses.ascendant },
    { key: "MC" as const, position: chart.houses.mc },
    { key: "DSC" as const, position: chart.houses.dc },
    { key: "IC" as const, position: chart.houses.ic },
  ];

  return markers.map((marker) => {
    const angle = angleOf(marker.position.longitude);
    const angleDeg = clamp360(angle * (180 / Math.PI));
    // Run the label along the ring (tangent to it) so it fits the ring's thickness at every
    // angle, turned so it never reads upside down.
    let labelRotation = clamp360(angleDeg + 90);
    if (labelRotation > 90 && labelRotation <= 270) {
      labelRotation -= 180;
    }

    return {
      key: marker.key,
      longitude: normalizeAngle(marker.position.longitude),
      zodiacPosition: marker.position,
      line: lineFromPolar(center, ring.r1 + 4 * scale, ring.r2 - 4 * scale, angle),
      labelPosition: polarWithNudge(
        center.x,
        center.y,
        labelRadius,
        angle,
        0,
        0
      ),
      labelFontSize,
      labelRotation,
    };
  });
}

function buildPointGroup(params: {
  layer: AstroWheelPointGroupInput;
  center: AstroWheelCoordinate;
  angleOf: (longitude: number) => number;
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  scale: number;
  palette: ResolvedAstroWheelPalette;
  excludedBodies: ReadonlySet<string>;
  pointConnectorMode: AstroWheelPointConnectorMode;
  maxDisplacementDegrees: number;
  railVisibility: Required<AstroWheelRailVisibility>;
  planetStyle?: AstroWheelPlanetStyle;
}): AstroWheelPointGroup {
  const {
    layer,
    center,
    angleOf,
    rings,
    scale,
    palette,
    excludedBodies,
    pointConnectorMode,
    maxDisplacementDegrees,
    railVisibility,
    planetStyle = "glyph",
  } = params;
  const ring = rings.planets;
  const requestedRadius = resolvePointGroupRadius(layer, rings);
  const requestedExternalLayer = requestedRadius > rings.houses.r2 + scale;

  const thickness = ring.r2 - ring.r1;
  const baseGlyphFontSize = clamp(thickness * 0.68, 14 * scale, 30 * scale) * (layer.glyphScale ?? 1);

  const autoPlanetRail = layer.radius === undefined || layer.radius === "base";
  const column = planetStyle === "column" && !requestedExternalLayer && autoPlanetRail
    ? buildPlanetColumnLayout({
        rings,
        scale,
        glyphFontSize: baseGlyphFontSize,
        visibility: layer.rails ? resolveRailVisibility(layer.rails) : railVisibility,
      })
    : null;
  const glyphFontSize = column?.glyphFontSize ?? baseGlyphFontSize;
  const radius = column
    ? column.glyphRadius
    : !requestedExternalLayer && autoPlanetRail
      ? clamp(
          ring.r2 - glyphFontSize * 0.58 - Math.max(3 * scale, 2),
          ring.r1 + glyphFontSize * 0.65,
          ring.r2 - glyphFontSize * 0.48
        )
      : requestedRadius;

  const isExternalLayer = radius > rings.houses.r2 + scale;
  const tickLength = Math.min(14 * scale, thickness * 0.34);
  const layerRailVisibility = resolveLayerRailVisibility({
    layer,
    fallback: railVisibility,
    external: isExternalLayer,
  });
  const rails = column?.rails ?? buildPositionRails({
    ring,
    scale,
    visibility: layerRailVisibility,
    layerRadius: radius,
    external: isExternalLayer,
    glyphFontSize,
  });
  // Columns show displacement by their two true ticks, never by leaders.
  const connectorMode: AstroWheelPointConnectorMode = column ? "never" : pointConnectorMode;

  const collisionPadding = Math.max(2 * scale, 1.5);
  const zodiacKeepOutGap = Math.max(5 * scale, 4);
  const labelMaxRadius = isExternalLayer
    ? Number.POSITIVE_INFINITY
    : rings.zodiac.r1 - zodiacKeepOutGap;
  const seeds = getPointSeeds(layer, excludedBodies);
  const color = layer.color ?? palette.planetGlyph;
  const tickColor = layer.tickColor ?? color;
  const pointIntents = seeds.map((seed) => {
    const tickAngle = angleOf(seed.longitude);
    const trueAnchor = polarToXY(center.x, center.y, rings.aspects.r2, tickAngle);
    const pointGlyphFontSize = seed.kind === "vertex"
      ? glyphFontSize * 0.82
      : glyphFontSize;

    const rawGlyphRadius = radius;
    const glyphRadius = isExternalLayer || column
      ? rawGlyphRadius
      : clamp(
          rawGlyphRadius,
          rings.aspects.r2 + pointGlyphFontSize * 0.65,
          labelMaxRadius - pointGlyphFontSize * 0.5
        );

    const connectorRadius = glyphRadius;
    const glyphClearance = pointGlyphFontSize * 0.34;
    const tickLine = column
      ? lineFromPolar(center, column.outerTick[0], column.outerTick[1], tickAngle)
      : isExternalLayer
      ? lineFromPolar(
          center,
          Math.max(rings.aspects.r1, rings.aspects.r2 - tickLength * 0.5),
          rings.aspects.r2 + tickLength * 0.5,
          tickAngle
        )
      : lineFromPolar(
          center,
          Math.min(ring.r2, connectorRadius + tickLength),
          Math.min(ring.r2, connectorRadius + glyphClearance),
          tickAngle
        );

    const idealPosition = polarToXY(center.x, center.y, glyphRadius, tickAngle);
    const point = makeAstroWheelPoint({
      layer,
      seed,
      tickLine,
      trueAngle: tickAngle,
      displayAngle: tickAngle,
      trueAnchor,
      labelAngle: tickAngle,
      glyphPosition: idealPosition,
      glyphFontSize: pointGlyphFontSize,
      rails,
      houses: layer.chart?.houses.houses,
      center,
      color,
      tickColor,
    });
    // Minimum tangential gap between adjacent glyph centres. A glyph is only ~0.45×fontSize
    // wide, so this keeps clusters tight while still preventing glyphs from overlapping.
    // A column is as wide as its widest row; text rows sit nearer the centre, where the same
    // width costs more angle, so scale them to the glyph's radius.
    const columnTextDemandPx = column
      ? estimateTextWidth("29'", column.rails.find((rail) => rail.id === "degree")?.fontSize ?? 0)
        * (glyphRadius / Math.max(column.innerRadius, 1))
      : 0;
    const labelTangentDemandPx = Math.max(pointGlyphFontSize * 0.72, columnTextDemandPx);
    const configuredTangentDemandPx = layer.collisionThresholdDegrees
      ? deg2rad(clamp(layer.collisionThresholdDegrees, 0, 30)) * glyphRadius
      : 0;
    const tangentDemandPx = Math.max(labelTangentDemandPx, configuredTangentDemandPx);

    return {
      seed,
      tickAngle,
      innerTickLine: column
        ? lineFromPolar(center, column.innerTick[0], column.innerTick[1], tickAngle)
        : undefined,
      tickLine,
      trueAnchor,
      connectorRadius,
      glyphRadius,
      pointGlyphFontSize,
      tangentDemandPx,
    };
  });

  const solvedLabels = solveCircularLabelAngles(
    pointIntents.map((intent) => ({
      item: intent,
      idealAngle: intent.tickAngle,
      radius: intent.glyphRadius,
      tangentDemandPx: intent.tangentDemandPx,
    })),
    {
      paddingPx: collisionPadding,
      maxDisplacementRad: deg2rad(clamp(maxDisplacementDegrees, 0, 180)),
    }
  );
  const visualAngleByKey = Object.fromEntries(
    solvedLabels.map(({ item, visualAngle }) => [item.seed.key, visualAngle])
  );

  const points = pointIntents.map((intent) => {
    const visualAngle = visualAngleByKey[intent.seed.key] ?? intent.tickAngle;
    let glyphPosition = polarToXY(center.x, center.y, intent.glyphRadius, visualAngle);
    let point = makeAstroWheelPoint({
      layer,
      seed: intent.seed,
      tickLine: intent.tickLine,
      trueAngle: intent.tickAngle,
      displayAngle: visualAngle,
      trueAnchor: intent.trueAnchor,
      labelAngle: visualAngle,
      glyphPosition,
      glyphFontSize: intent.pointGlyphFontSize,
      rails,
      houses: layer.chart?.houses.houses,
      center,
      color,
      tickColor,
    });

    const leaderArc = buildPointConnector({
      center,
      tickAngle: intent.tickAngle,
      labelAngle: visualAngle,
      connectorRadius: intent.connectorRadius,
      glyphPosition,
      mode: connectorMode,
    });
    const connector = buildPointLineConnector({
      trueAnchor: point.trueAnchor,
      glyphPosition,
      mode: connectorMode,
      tickAngle: intent.tickAngle,
      displayAngle: visualAngle,
    });

    return {
      ...point,
      innerTickLine: intent.innerTickLine,
      leaderArc,
      connector,
    };
  });
  return {
    id: layer.id,
    label: layer.label,
    style: column ? "column" : "glyph",
    color,
    tickColor,
    colorToken: layer.colorToken ?? "planetGlyph",
    tickToken: layer.tickToken ?? layer.colorToken ?? "planetTick",
    radius,
    rails,
    points,
  };
}

function makeAstroWheelPoint(params: {
  layer: AstroWheelPointGroupInput;
  seed: PointSeed;
  tickLine: AstroWheelLine;
  trueAngle: number;
  displayAngle: number;
  trueAnchor: AstroWheelCoordinate;
  labelAngle: number;
  glyphPosition: AstroWheelCoordinate;
  glyphFontSize: number;
  rails: readonly AstroWheelPositionRail[];
  houses?: readonly ZodiacPosition[];
  center: AstroWheelCoordinate;
  color: string;
  tickColor: string;
}): AstroWheelPoint {
  const {
    layer,
    seed,
    tickLine,
    trueAngle,
    displayAngle,
    trueAnchor,
    labelAngle,
    glyphPosition,
    glyphFontSize,
    rails,
    houses,
    center,
    color,
    tickColor,
  } = params;
  const houseContext = houses ? getHouseContext(seed.longitude, houses) : {};
  const railLabels = buildPointRailLabels({
    seed,
    rails,
    center,
    displayAngle,
    color,
    glyphFontSize,
  });
  const glyphScale = glyphFontSize * 0.66;
  return {
    groupId: layer.id,
    key: seed.key,
    name: seed.name,
    kind: seed.kind,
    glyph: seed.glyph,
    glyphKey: seed.glyphKey,
    longitude: normalizeAngle(seed.longitude),
    displayLongitude: normalizeAngle(seed.longitude + rad2deg(signedAngleDelta(displayAngle, trueAngle))),
    trueAnchor,
    trueAngle,
    displayAngle,
    house: houseContext.house,
    nearestCuspHouse: houseContext.nearestCuspHouse,
    nearestCuspDistanceDegrees: houseContext.nearestCuspDistanceDegrees,
    zodiacPosition: seed.zodiacPosition,
    tickLine,
    labelAngle,
    leaderArc: undefined,
    leaderLine: undefined,
    glyphPosition,
    glyphFontSize,
    glyphScale,
    railLabels,
    hitTarget: {
      kind: "circle",
      cx: glyphPosition.x,
      cy: glyphPosition.y,
      r: round(glyphScale * 0.72),
    },
    retrograde: seed.retrograde,
    color,
    tickColor,
  };
}

function resolveRailVisibility(
  input: AstroWheelRailVisibilityPreset | AstroWheelRailVisibility | undefined
): Required<AstroWheelRailVisibility> {
  if (!input || input === "glyph-only") {
    return { degree: false, sign: false, minutes: false, retrograde: false };
  }
  if (input === "compact") {
    return { degree: true, sign: true, minutes: false, retrograde: true };
  }
  if (input === "full") {
    return { degree: true, sign: true, minutes: true, retrograde: true };
  }
  return {
    degree: input.degree ?? true,
    sign: input.sign ?? true,
    minutes: input.minutes ?? true,
    retrograde: input.retrograde ?? true,
  };
}

function resolveLayerRailVisibility(params: {
  layer: AstroWheelPointGroupInput;
  fallback: Required<AstroWheelRailVisibility>;
  external: boolean;
}): Required<AstroWheelRailVisibility> {
  if (params.layer.rails) {
    return resolveRailVisibility(params.layer.rails);
  }
  if (params.external) {
    // External rings (transits/synastry) are already dense. Keep only the degree rail by
    // default — sign and minutes crowd neighbouring points. Callers can opt back in via
    // the per-layer `rails` option.
    return {
      degree: params.fallback.degree,
      sign: false,
      minutes: false,
      retrograde: false,
    };
  }
  return params.fallback;
}

function buildPositionRails(params: {
  ring: AstroWheelRing;
  scale: number;
  visibility: Required<AstroWheelRailVisibility>;
  layerRadius: number;
  external: boolean;
  glyphFontSize: number;
}): AstroWheelPositionRail[] {
  const { ring, scale, visibility, layerRadius, external, glyphFontSize } = params;

  // Rails read outward/inward from the glyph in the conventional position order:
  // degree (nearest the glyph) → sign → minutes → retrograde.
  if (external) {
    const gap = Math.max(2.4 * scale, 2);
    const step = Math.max(glyphFontSize * 0.22, 4.2 * scale);
    const firstRailRadius = layerRadius + glyphFontSize * 0.42 + gap;
    return [
      { id: "degree", label: "Degree", radius: round(firstRailRadius), visible: visibility.degree },
      { id: "minutes", label: "Minutes", radius: round(firstRailRadius + step * 2), visible: visibility.minutes },
      { id: "sign", label: "Sign", radius: round(firstRailRadius + step), visible: visibility.sign },
      { id: "retrograde", label: "Retrograde", radius: round(firstRailRadius + step * 3), visible: visibility.retrograde },
    ];
  }

  const thickness = ring.r2 - ring.r1;
  const inset = Math.max(2 * scale, 1.5);
  return [
    { id: "degree", label: "Degree", radius: round(ring.r1 + thickness * 0.52 + inset), visible: visibility.degree },
    { id: "minutes", label: "Minutes", radius: round(ring.r1 + thickness * 0.24 + inset), visible: visibility.minutes },
    { id: "sign", label: "Sign", radius: round(ring.r1 + thickness * 0.38 + inset), visible: visibility.sign },
    { id: "retrograde", label: "Retrograde", radius: round(ring.r1 + thickness * 0.10 + inset), visible: visibility.retrograde },
  ];
}

interface PlanetColumnLayout {
  glyphFontSize: number;
  glyphRadius: number;
  /** Radius of the column's innermost edge, where tangential room is tightest. */
  innerRadius: number;
  rails: AstroWheelPositionRail[];
  outerTick: [number, number];
  innerTick: [number, number];
}

/**
 * Stacks a planet column between the zodiac's inner edge and the aspect circle: glyph,
 * degree, sign, minutes, toward the centre, with the retrograde mark beside the glyph.
 * Sizes are proportions of the glyph size, shrunk together when the ring is too thin.
 */
function buildPlanetColumnLayout(params: {
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  scale: number;
  glyphFontSize: number;
  visibility: Required<AstroWheelRailVisibility>;
}): PlanetColumnLayout {
  const { rings, scale, visibility } = params;
  const tickLength = 8 * scale;
  const top = rings.zodiac.r1;
  const bottom = rings.aspects.r2 + tickLength + 3 * scale;
  // Sizes in glyph-size units. Text rows are horizontal, so where a column runs sideways
  // (near the ascendant and descendant) a row takes its width along the column: each row
  // gets room for its width ("29°" is about three characters).
  const fonts = { degree: 0.42, sign: 0.46, minutes: 0.38 };
  const room = {
    topGap: 0.16,
    glyph: 0.66,
    degree: estimateTextWidth("29°", fonts.degree),
    sign: fonts.sign,
    minutes: estimateTextWidth("59'", fonts.minutes),
    gap: 0.1,
  };
  const units = room.topGap + room.glyph
    + (visibility.degree ? room.gap + room.degree : 0)
    + (visibility.sign ? room.gap + room.sign : 0)
    + (visibility.minutes ? room.gap + room.minutes : 0);
  const size = Math.min(params.glyphFontSize, (top - bottom) / units);

  let cursor = top - size * room.topGap;
  const glyphRadius = cursor - (size * room.glyph) / 2;
  cursor -= size * room.glyph;
  const rails: AstroWheelPositionRail[] = [];
  const stack = (id: AstroWheelPositionRailId, label: string, rowRoom: number, fontSize: number, visible: boolean) => {
    if (!visible) {
      rails.push({ id, label, radius: round(cursor), visible: false });
      return;
    }
    cursor -= size * room.gap;
    rails.push({ id, label, radius: round(cursor - (size * rowRoom) / 2), visible: true, fontSize: round(size * fontSize) });
    cursor -= size * rowRoom;
  };
  stack("degree", "Degree", room.degree, fonts.degree, visibility.degree);
  // Rail labels draw sign glyphs at 0.78 of the rail size, so size the rail to get the
  // intended glyph height.
  stack("sign", "Sign", room.sign, fonts.sign / 0.78, visibility.sign);
  stack("minutes", "Minutes", room.minutes, fonts.minutes, visibility.minutes);
  rails.push({
    id: "retrograde",
    label: "Retrograde",
    radius: round(glyphRadius - size * 0.26),
    visible: visibility.retrograde,
    fontSize: round(size * 0.65),
    tangentOffset: round(size * 0.55),
  });

  return {
    glyphFontSize: size,
    glyphRadius,
    innerRadius: cursor,
    rails,
    outerTick: [rings.zodiac.r1, rings.zodiac.r1 + tickLength],
    innerTick: [rings.aspects.r2, rings.aspects.r2 + tickLength],
  };
}

function buildPointRailLabels(params: {
  seed: PointSeed;
  rails: readonly AstroWheelPositionRail[];
  center: AstroWheelCoordinate;
  displayAngle: number;
  color: string;
  glyphFontSize: number;
}): AstroWheelPointRailLabel[] {
  const position = params.seed.zodiacPosition ? formatInlinePosition(params.seed.zodiacPosition) : null;
  const defaultFontSize = clamp(params.glyphFontSize * 0.25, 5, 8);
  return params.rails.flatMap((rail) => {
    const fontSize = rail.fontSize ?? defaultFontSize;
    let text = "";
    let sign: AstroWheelZodiacSign | undefined;
    let glyphScale: number | undefined;
    if (rail.id === "degree") text = position?.degreesText ?? "";
    if (rail.id === "sign") {
      sign = position?.sign as AstroWheelZodiacSign | undefined;
      text = sign ? ASTRO_WHEEL_ZODIAC_SIGNS.find((entry) => entry.sign === sign)?.glyph ?? sign : "";
      glyphScale = fontSize * 0.78;
    }
    if (rail.id === "minutes") text = position?.minutesText ?? "";
    if (rail.id === "retrograde") text = params.seed.retrograde ? "R" : "";
    if (!text) return [];
    return [{
      railId: rail.id,
      text,
      sign,
      position: polarWithNudge(params.center.x, params.center.y, rail.radius, params.displayAngle, 0, rail.tangentOffset ?? 0),
      angle: params.displayAngle,
      fontSize,
      glyphScale,
      visible: rail.visible,
    }];
  });
}

function getHouseContext(longitude: number, houses: readonly ZodiacPosition[]) {
  if (houses.length === 0) {
    return {};
  }
  const lon = normalizeAngle(longitude);
  let house = houses.length;
  let nearestCuspHouse = 1;
  let nearestCuspDistanceDegrees = Number.POSITIVE_INFINITY;

  for (let index = 0; index < houses.length; index++) {
    const cusp = normalizeAngle(houses[index].longitude);
    const next = normalizeAngle(houses[(index + 1) % houses.length].longitude);
    const span = clamp360(next - cusp);
    const offset = clamp360(lon - cusp);
    const distance = Math.abs(shortestLongitudeDistance(lon, cusp));
    if (offset < span || Math.abs(offset - span) < 0.0001) {
      house = index + 1;
    }
    if (distance < nearestCuspDistanceDegrees) {
      nearestCuspDistanceDegrees = distance;
      nearestCuspHouse = index + 1;
    }
  }

  return {
    house,
    nearestCuspHouse,
    nearestCuspDistanceDegrees: round(nearestCuspDistanceDegrees),
  };
}

function buildPointLineConnector(params: {
  trueAnchor: AstroWheelCoordinate;
  glyphPosition: AstroWheelCoordinate;
  mode: AstroWheelPointConnectorMode;
  tickAngle: number;
  displayAngle: number;
}): AstroWheelLine | undefined {
  if (params.mode === "never") return undefined;
  if (params.mode === "auto" && circularAngleDistance(params.tickAngle, params.displayAngle) < deg2rad(0.35)) {
    return undefined;
  }
  return {
    x1: params.trueAnchor.x,
    y1: params.trueAnchor.y,
    x2: params.glyphPosition.x,
    y2: params.glyphPosition.y,
  };
}

function buildAspectGroup(params: {
  layer: AstroWheelAspectGroupInput;
  chart: BirthChart;
  pointByKey: Record<string, AstroWheelPoint>;
  center: AstroWheelCoordinate;
  angleOf: (longitude: number) => number;
  rings: Record<AstroWheelRing["id"], AstroWheelRing>;
  palette: ResolvedAstroWheelPalette;
  excludedBodies: ReadonlySet<string>;
}): AstroWheelAspectGroup {
  const { layer, chart, pointByKey, center, angleOf, rings, palette, excludedBodies } = params;
  const sourceEdges = layer.edges
    ? layer.edges
    : getSourceAspectEdges(chart, {
        enabled: true,
        edges: layer.edges,
        aspectSpecs: layer.aspectSpecs,
      });
  const aspectRadius = layer.radius ?? rings.aspects.r2 * (layer.radiusScale ?? 0.96);

  const aspectLines = sourceEdges.flatMap((edge) => {
    if (isExcludedBody(edge.planetA, excludedBodies) || isExcludedBody(edge.planetB, excludedBodies)) {
      return [];
    }

    const planetAKey = normalizePointKey(edge.planetA);
    const planetBKey = normalizePointKey(edge.planetB);
    const planetA = pointByKey[planetAKey];
    const planetB = pointByKey[planetBKey];

    if (!planetA || !planetB) {
      return [];
    }

    const spec = findAspectSpec(edge.aspect, layer.aspectSpecs);
    const maxOrb = spec?.orb ?? 8;
    const tightness = aspectTightness(edge.orb, maxOrb, layer.tightness);
    const nature = ASTRO_WHEEL_ASPECT_NATURE[edge.aspect as AspectName] ?? "minor";
    const baseWidth = layer.strokeWidth ?? 1.1;
    const strokeWidth = tightness === "tight" ? baseWidth * 2.4 : baseWidth;
    const opacity = clamp(0.92 * (layer.opacityScale ?? 1), 0.1, 1);
    const explicitColor = layer.color ?? layer.colors?.[edge.aspect];
    const a = layer.radius || layer.radiusScale
      ? polarToXY(center.x, center.y, aspectRadius, angleOf(planetA.longitude))
      : planetA.trueAnchor;
    const b = layer.radius || layer.radiusScale
      ? polarToXY(center.x, center.y, aspectRadius, angleOf(planetB.longitude))
      : planetB.trueAnchor;

    return [{
      groupId: layer.id,
      planetA: planetA.name,
      planetB: planetB.name,
      planetAKey,
      planetBKey,
      aspect: edge.aspect,
      aspectAngle: edge.aspectAngle,
      delta: edge.delta,
      orb: edge.orb,
      color: explicitColor ?? palette.aspects[edge.aspect] ?? palette.label,
      colorToken: explicitColor ? undefined : (`aspect:${edge.aspect}` as PaintToken),
      opacity,
      line: {
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
      },
      strokeWidth,
      nature,
      tightness,
      dashArray: tightness === "wide" ? "1 4" : undefined,
    }];
  });

  return {
    id: layer.id,
    label: layer.label,
    aspectLines,
  };
}

function aspectTightness(
  orb: number,
  maxOrb: number,
  options: AstroWheelAspectTightness | undefined
): AstroWheelAspectLine["tightness"] {
  const tightOrb = options?.tightOrb ?? DEFAULT_ASPECT_TIGHTNESS.tightOrb;
  const wideFraction = options?.wideFraction ?? DEFAULT_ASPECT_TIGHTNESS.wideFraction;
  if (orb <= tightOrb) return "tight";
  if (orb > wideFraction * maxOrb) return "wide";
  return "normal";
}

function getPointSeeds(
  layer: AstroWheelPointGroupInput,
  excludedBodies: ReadonlySet<string>
): PointSeed[] {
  const seeds: PointSeed[] = [];
  const chart = layer.chart;

  if (chart) {
    seeds.push(
      ...Object.entries(chart.planets).map(([key, planet]) =>
        planetSeed(key, planet, layer.id)
      )
    );
  }

  if (layer.points) {
    seeds.push(
      ...layer.points.map((point) => pointSeed(point, layer.id))
    );
  }

  if (chart && layer.nodes !== false) {
    for (const [key, node] of Object.entries(chart.nodes)) {
      seeds.push(nodeSeed(key, node, layer.id));
    }
  }

  if (chart && layer.vertex !== false && chart.houses.ascmc?.vertex) {
    seeds.push({
      key: layerPointKey(layer.id, "vertex"),
      name: "Vertex",
      kind: "vertex",
      glyph: ASTRO_WHEEL_POINT_GLYPHS.vertex,
      glyphKey: "vertex",
      longitude: chart.houses.ascmc.vertex.longitude,
      zodiacPosition: chart.houses.ascmc.vertex,
    });
  }

  return seeds
    .filter((seed) => !isExcludedBody(seed.name, excludedBodies))
    .sort((a, b) => normalizeAngle(a.longitude) - normalizeAngle(b.longitude));
}

interface PointSeed {
  key: string;
  name: string;
  kind: AstroWheelPointKind;
  glyph: string;
  glyphKey?: string;
  longitude: number;
  retrograde?: boolean;
  zodiacPosition?: ZodiacPosition;
}

interface CircularLabelItem<T> {
  item: T;
  idealAngle: number;
  radius: number;
  tangentDemandPx: number;
}

interface SolvedCircularLabelItem<T> extends CircularLabelItem<T> {
  visualAngle: number;
}

function planetSeed(key: string, planet: HydratedPlanet, groupId: string): PointSeed {
  return {
    key: layerPointKey(groupId, key || planet.name),
    name: planet.name,
    kind: "planet",
    glyph: pointGlyph(planet.name),
    glyphKey: pointGlyphKey(planet.name),
    longitude: planet.longitude,
    retrograde: (planet.longitudeSpeed ?? 0) < 0,
    zodiacPosition: planet.zodiacPosition,
  };
}

function nodeSeed(key: string, node: HydratedNode, groupId: string): PointSeed {
  return {
    key: layerPointKey(groupId, node.name || key),
    name: node.name,
    kind: "node",
    glyph: pointGlyph(node.name),
    glyphKey: pointGlyphKey(node.name),
    longitude: node.longitude,
    zodiacPosition: node,
  };
}

function pointSeed(point: AstroWheelPointSource, groupId: string): PointSeed {
  return {
    key: layerPointKey(groupId, point.key ?? point.name),
    name: point.name,
    kind: point.kind ?? "planet",
    glyph: point.glyph ?? pointGlyph(point.name),
    glyphKey: point.glyph ? undefined : pointGlyphKey(point.name),
    longitude: point.longitude,
    retrograde: point.retrograde,
    zodiacPosition: point.zodiacPosition,
  };
}

function solveCircularLabelAngles<T>(
  items: readonly CircularLabelItem<T>[],
  options: { paddingPx: number; maxDisplacementRad: number }
): SolvedCircularLabelItem<T>[] {
  const { paddingPx, maxDisplacementRad } = options;
  if (items.length === 0) {
    return [];
  }

  const normalized = seedExactAngleClusters(items, { paddingPx, maxDisplacementRad })
    .map((item) => ({
      ...item,
      idealAngle: clampRad(item.idealAngle),
    }))
    .sort((a, b) => a.idealAngle - b.idealAngle);

  if (normalized.length === 1) {
    return [{ ...normalized[0], visualAngle: normalized[0].idealAngle }];
  }

  let largestGap = -Infinity;
  let seamIndex = 0;

  for (let i = 0; i < normalized.length; i++) {
    const current = normalized[i];
    const next = normalized[(i + 1) % normalized.length];
    const nextAngle = i === normalized.length - 1 ? next.idealAngle + TAU : next.idealAngle;
    const gap = nextAngle - current.idealAngle;

    if (gap > largestGap) {
      largestGap = gap;
      seamIndex = (i + 1) % normalized.length;
    }
  }

  const linear = [
    ...normalized.slice(seamIndex),
    ...normalized.slice(0, seamIndex),
  ].map((item, index) => {
    const wrapped = seamIndex > 0 && index >= normalized.length - seamIndex;
    return {
      ...item,
      idealAngle: item.idealAngle + (wrapped ? TAU : 0),
    };
  });

  for (let i = 1; i < linear.length; i++) {
    while (linear[i].idealAngle <= linear[i - 1].idealAngle) {
      linear[i] = {
        ...linear[i],
        idealAngle: linear[i].idealAngle + TAU,
      };
    }
  }

  const solved = linear.map((item) => ({
    ...item,
    visualAngle: item.visualAngleSeed ?? item.idealAngle,
  })).sort((a, b) => a.visualAngle - b.visualAngle);

  for (let iteration = 0; iteration < 50; iteration++) {
    const forces = new Array(solved.length).fill(0) as number[];
    let maxForce = 0;

    for (let i = 0; i < solved.length; i++) {
      const j = (i + 1) % solved.length;
      const current = solved[i];
      const next = solved[j];
      const nextAngle = j === 0 ? next.visualAngle + TAU : next.visualAngle;
      const gap = nextAngle - current.visualAngle;
      const minGap =
        labelAngularHalfDemand(current, paddingPx) +
        labelAngularHalfDemand(next, paddingPx);

      if (gap >= minGap) {
        continue;
      }

      const push = (minGap - gap) / 2;
      forces[i] -= push;
      forces[j] += push;
      maxForce = Math.max(maxForce, push);
    }

    if (maxForce < 0.0001) {
      break;
    }

    for (let i = 0; i < solved.length; i++) {
      const movement = clamp(forces[i], -deg2rad(2), deg2rad(2));
      const moved = solved[i].visualAngle + movement;
      solved[i].visualAngle = clampAngleAroundIdeal(
        moved,
        solved[i].idealAngle,
        maxDisplacementRad
      );
    }

    solved.sort((a, b) => a.visualAngle - b.visualAngle);
    for (let i = 1; i < solved.length; i++) {
      while (solved[i].visualAngle <= solved[i - 1].visualAngle) {
        solved[i].visualAngle += TAU;
      }
    }
  }

  return solved.map((item) => ({
    ...item,
    visualAngle: clampRad(item.visualAngle),
  }));
}

function seedExactAngleClusters<T>(
  items: readonly CircularLabelItem<T>[],
  options: { paddingPx: number; maxDisplacementRad: number }
): Array<CircularLabelItem<T> & { visualAngleSeed?: number }> {
  const seeded = items.map((item) => ({
    ...item,
    idealAngle: clampRad(item.idealAngle),
  }));
  const groups = new Map<string, Array<CircularLabelItem<T> & { visualAngleSeed?: number }>>();

  for (const item of seeded) {
    const key = item.idealAngle.toFixed(6);
    const group = groups.get(key);
    if (group) {
      group.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }

    const center = group[0].idealAngle;
    const largestDemand = Math.max(
      ...group.map((item) => labelAngularHalfDemand(item, options.paddingPx) * 2)
    );
    const maxStep = group.length > 1
      ? (options.maxDisplacementRad * 2) / (group.length - 1)
      : largestDemand;
    const step = Math.min(largestDemand, maxStep);
    const midpoint = (group.length - 1) / 2;

    group.forEach((item, index) => {
      item.visualAngleSeed = center + (index - midpoint) * step;
    });
  }

  return seeded;
}

function clampAngleAroundIdeal(value: number, ideal: number, maxDistance: number) {
  if (!Number.isFinite(maxDistance) || maxDistance >= Math.PI) {
    return value;
  }

  const delta = signedAngleDelta(ideal, value);
  return ideal + clamp(delta, -maxDistance, maxDistance);
}

function signedAngleDelta(from: number, to: number) {
  let delta = clampRad(to) - clampRad(from);
  if (delta > Math.PI) {
    delta -= TAU;
  } else if (delta < -Math.PI) {
    delta += TAU;
  }
  return delta;
}

function labelAngularHalfDemand<T>(
  item: Pick<CircularLabelItem<T>, "radius" | "tangentDemandPx">,
  paddingPx: number
) {
  return (item.tangentDemandPx / 2 + paddingPx) / Math.max(item.radius, 1);
}

function clampRad(value: number) {
  return ((value % TAU) + TAU) % TAU;
}

function circularAngleDistance(a: number, b: number) {
  const delta = Math.abs(clampRad(a) - clampRad(b));
  return Math.min(delta, TAU - delta);
}

function rad2deg(radians: number) {
  return radians * (360 / TAU);
}

function buildPointConnector(params: {
  center: AstroWheelCoordinate;
  tickAngle: number;
  labelAngle: number;
  connectorRadius: number;
  glyphPosition: AstroWheelCoordinate;
  mode: AstroWheelPointConnectorMode;
}): AstroWheelArcConnector | undefined {
  const { center, tickAngle, labelAngle, connectorRadius, glyphPosition, mode } = params;
  const displacement = circularAngleDistance(tickAngle, labelAngle);

  if (mode === "never" || (mode === "auto" && displacement < deg2rad(0.35))) {
    return undefined;
  }

  const path = arcConnectorPath({
    center,
    startAngle: tickAngle,
    endAngle: labelAngle,
    radius: connectorRadius,
    end: glyphPosition,
  });

  return {
    startAngle: tickAngle,
    endAngle: labelAngle,
    radius: connectorRadius,
    path,
  };
}

function getSourceAspectEdges(
  chart: BirthChart,
  options: ResolvedAspectOptions
): readonly AspectEdge[] {
  if (options.edges) {
    return options.edges;
  }

  if (options.aspectSpecs) {
    return computeAspects(chart.planets, [...options.aspectSpecs]);
  }

  return chart.aspects?.length
    ? chart.aspects
    : computeAspects(chart.planets, [...ASTRO_WHEEL_DEFAULT_ASPECT_SPECS]);
}

function shortestLongitudeDistance(a: number, b: number) {
  return ((normalizeAngle(a) - normalizeAngle(b) + 540) % 360) - 180;
}

function findAspectSpec(
  aspect: string,
  specs: readonly AspectSpec[] = ASTRO_WHEEL_DEFAULT_ASPECT_SPECS
) {
  return specs.find((spec) => spec.name === aspect);
}

function buildRings(
  outerRadius: number,
  ringFractions: AstroWheelLayoutOptions["rings"] = {}
): Record<AstroWheelRing["id"], AstroWheelRing> {
  const fractions = {
    ...DEFAULT_ASTRO_WHEEL_RING_FRACTIONS,
    ...ringFractions,
  };
  const ringMap = buildRingMap(outerRadius, [
    { id: "houses", fr: fractions.houses },
    { id: "zodiac", fr: fractions.zodiac },
    { id: "planets", fr: fractions.planets },
    { id: "aspects", fr: fractions.aspects },
  ]);

  return {
    aspects: ringMap.aspects,
    planets: ringMap.planets,
    zodiac: ringMap.zodiac,
    houses: ringMap.houses,
  };
}

function buildRingMap(
  radius: number,
  defs: readonly { id: AstroWheelRing["id"]; fr: number }[]
): Record<AstroWheelRing["id"], AstroWheelRing> {
  const normalizedDefs = defs.map((def) => ({
    ...def,
    fr: Number.isFinite(def.fr) && def.fr > 0 ? def.fr : DEFAULT_ASTRO_WHEEL_RING_FRACTIONS[def.id],
  }));
  const frTotal = normalizedDefs.reduce((sum, def) => sum + def.fr, 0);
  let cursor = radius;
  const result = {} as Record<AstroWheelRing["id"], AstroWheelRing>;

  for (const def of normalizedDefs) {
    const thickness = (radius * def.fr) / frTotal;
    const r2 = cursor;
    const r1 = cursor - thickness;
    result[def.id] = {
      id: def.id,
      r1: round(r1),
      r2: round(r2),
    };
    cursor = r1;
  }

  return result;
}

function resolveTheme(
  palette: AstroWheelPalette = "default",
  background: string | "transparent" = "transparent",
  theme: AstroWheelTheme = "light"
): ResolvedAstroWheelTheme {
  const options: AstroWheelPaletteOptions = typeof palette === "string" ? { base: palette } : palette;
  const baseName = options.base ?? "default";
  const zodiacBand = options.zodiacBand ?? "filled";
  const { dark: darkOverrides, base: _base, zodiacBand: _band, ...lightOverrides } = options;
  void _base;
  void _band;

  const lightBase = clonePalette(baseName === "monochrome" ? MONOCHROME_PALETTE : DEFAULT_PALETTE);
  const darkBase = clonePalette(baseName === "monochrome" ? MONOCHROME_DARK_PALETTE : DEFAULT_DARK_PALETTE);
  if (background !== "transparent") {
    lightBase.background = background;
  }
  lightBase.glyphHalo = background === "transparent" ? "#fff" : background;

  const light = applyPaletteOverrides(lightBase, lightOverrides);
  // The dark theme inherits the caller's sign/element/aspect choices unless it overrides them.
  const dark = applyPaletteOverrides(
    {
      ...darkBase,
      signColors: { ...darkBase.signColors, ...(lightOverrides.signColors ?? {}) },
      elementColors: { ...darkBase.elementColors, ...(lightOverrides.elementColors ?? {}) },
      elementGlyphColors: { ...darkBase.elementGlyphColors, ...(lightOverrides.elementGlyphColors ?? {}) },
      aspects: { ...darkBase.aspects, ...(lightOverrides.aspects ?? {}) },
    },
    { glyphHalo: darkOverrides?.background, ...darkOverrides }
  );

  return {
    theme,
    zodiacBand,
    light,
    dark,
    active: theme === "dark" ? dark : light,
  };
}

type PaletteColorKey = Exclude<keyof ResolvedAstroWheelPalette, "signColors" | "elementColors" | "elementGlyphColors" | "aspects">;

/**
 * A colour slot of the wheel: a palette key, `sign:<Sign>`, `element:<element>` or
 * `aspect:<name>`. Each slot becomes one CSS variable.
 */
type PaintToken =
  | PaletteColorKey
  | `sign:${AstroWheelZodiacSign}`
  | `element:${AstroWheelElement}`
  | `glyph:${AstroWheelElement}`
  | `aspect:${string}`;

interface PaintSpec {
  className?: string;
  fill?: PaintToken;
  stroke?: PaintToken;
  /** Sets `color` and `stroke`, for glyph groups whose primitives use `currentColor`. */
  color?: PaintToken;
}

/**
 * Writes colours twice: as presentation attributes holding the active theme's colour
 * (read by renderers without CSS variables, such as librsvg) and as classes whose rules
 * read CSS variables, so browsers can switch the theme with a `dark` class.
 */
class WheelPaint {
  private readonly used = new Set<string>();

  constructor(readonly theme: ResolvedAstroWheelTheme) {}

  value(token: PaintToken, palette: ResolvedAstroWheelPalette = this.theme.active): string {
    return paintValue(palette, token);
  }

  attrs(spec: PaintSpec): string {
    const classes = spec.className ? [spec.className] : [];
    const attributes: string[] = [];
    if (spec.fill) {
      classes.push(this.className("f", spec.fill));
      attributes.push(`fill="${escapeAttr(this.value(spec.fill))}"`);
    }
    if (spec.stroke) {
      classes.push(this.className("s", spec.stroke));
      attributes.push(`stroke="${escapeAttr(this.value(spec.stroke))}"`);
    }
    if (spec.color) {
      classes.push(this.className("c", spec.color));
      const color = escapeAttr(this.value(spec.color));
      attributes.push(`color="${color}"`, `stroke="${color}"`);
    }
    return [`class="${classes.join(" ")}"`, ...attributes].join(" ");
  }

  /** A `var()` with the active colour as fallback, for colours inside raw glyph markup. */
  inlineVar(token: PaintToken): string {
    this.used.add(`v:${token}`);
    return `var(${this.variable(token)}, ${this.value(token)})`;
  }

  floodClass(token: PaintToken): string {
    return this.className("flood", token);
  }

  rootClass(): string {
    return ["astro-wheel", this.theme.theme === "dark" ? "dark" : "", this.theme.theme === "auto" ? "aw-auto" : ""]
      .filter(Boolean)
      .join(" ");
  }

  rootStyle(): string {
    return this.tokens()
      .map((token) => `${this.variable(token, "l")}:${this.value(token, this.theme.light)};${this.variable(token, "d")}:${this.value(token, this.theme.dark)}`)
      .join(";");
  }

  styleSheet(): string {
    const tokens = this.tokens();
    const assign = (scheme: "l" | "d") =>
      tokens.map((token) => `${this.variable(token)}:var(${this.variable(token, scheme)})`).join(";");
    const rules = [
      `.astro-wheel{${assign("l")}}`,
      `.dark .astro-wheel,.astro-wheel.dark{${assign("d")}}`,
      `@media (prefers-color-scheme:dark){.astro-wheel.aw-auto{${assign("d")}}}`,
    ];
    const properties = { f: "fill", s: "stroke", flood: "flood-color" } as const;
    for (const entry of [...this.used].sort()) {
      const [usage, ...rest] = entry.split(":");
      const token = rest.join(":") as PaintToken;
      if (usage === "v") continue;
      const variable = `var(${this.variable(token)})`;
      const declarations = usage === "c"
        ? `color:${variable};stroke:${variable}`
        : `${properties[usage as keyof typeof properties]}:${variable}`;
      rules.push(`.${this.classFor(usage, token)}{${declarations}}`);
    }
    return rules.join("\n");
  }

  private tokens(): PaintToken[] {
    const tokens = new Set<PaintToken>();
    for (const entry of this.used) {
      tokens.add(entry.slice(entry.indexOf(":") + 1) as PaintToken);
    }
    return [...tokens].sort();
  }

  private className(usage: string, token: PaintToken): string {
    this.used.add(`${usage}:${token}`);
    return this.classFor(usage, token);
  }

  private classFor(usage: string, token: PaintToken): string {
    return `aw-${usage}-${tokenSlug(token)}`;
  }

  private variable(token: PaintToken, scheme?: "l" | "d"): string {
    return `--aw-${scheme ? `${scheme}-` : ""}${tokenSlug(token)}`;
  }
}

function elementOf(sign: AstroWheelZodiacSign): AstroWheelElement {
  return ASTRO_WHEEL_ZODIAC_SIGNS.find((entry) => entry.sign === sign)?.element ?? "fire";
}

function tokenSlug(token: string): string {
  return token
    .replace(/:/g, "-")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function applyPaletteOverrides(
  base: ResolvedAstroWheelPalette,
  overrides: AstroWheelPaletteOverrides
): ResolvedAstroWheelPalette {
  const defined = Object.fromEntries(
    Object.entries(overrides).filter(([, value]) => value !== undefined)
  ) as AstroWheelPaletteOverrides;
  return {
    ...base,
    ...defined,
    signColors: { ...base.signColors, ...(defined.signColors ?? {}) },
    elementColors: { ...base.elementColors, ...(defined.elementColors ?? {}) },
    elementGlyphColors: { ...base.elementGlyphColors, ...(defined.elementGlyphColors ?? {}) },
    aspects: { ...base.aspects, ...(defined.aspects ?? {}) },
  } as ResolvedAstroWheelPalette;
}

function clonePalette(palette: ResolvedAstroWheelPalette): ResolvedAstroWheelPalette {
  return {
    ...palette,
    signColors: { ...palette.signColors },
    elementColors: { ...palette.elementColors },
    elementGlyphColors: { ...palette.elementGlyphColors },
    aspects: { ...palette.aspects },
  };
}

function resolveZodiacOptions(options: boolean | AstroWheelZodiacOptions | undefined): ResolvedZodiacOptions {
  if (options === false) {
    return { segments: false, glyphs: false, ticks: false };
  }

  if (options === true || options === undefined) {
    return { segments: true, glyphs: true, ticks: true };
  }

  return {
    segments: options.segments ?? true,
    glyphs: options.glyphs ?? true,
    ticks: options.ticks ?? true,
  };
}

function resolveHouseOptions(options: boolean | AstroWheelHouseOptions | undefined): ResolvedHouseOptions {
  if (options === false) {
    return { labels: false, cuspLines: false, angles: false };
  }

  if (options === true || options === undefined) {
    return { labels: true, cuspLines: true, angles: true };
  }

  return {
    labels: options.labels ?? true,
    cuspLines: options.cuspLines ?? true,
    angles: options.angles ?? true,
  };
}

function resolvePointOptions(options: boolean | AstroWheelPointOptions | undefined): ResolvedPointOptions {
  if (options === false) {
    return { enabled: false, nodes: false, vertex: false, nodeAndLilith: "mean" };
  }

  if (options === true || options === undefined) {
    return { enabled: true, nodes: true, vertex: true, nodeAndLilith: "mean" };
  }

  return {
    enabled: options.enabled ?? true,
    nodes: options.nodes ?? true,
    vertex: options.vertex ?? true,
    collisionThresholdDegrees: options.collisionThresholdDegrees,
    nodeAndLilith: options.nodeAndLilith ?? "mean",
  };
}

function resolveAspectOptions(options: boolean | AstroWheelAspectOptions | undefined): ResolvedAspectOptions {
  if (options === false) {
    return { enabled: false };
  }

  if (options === true || options === undefined) {
    return { enabled: true };
  }

  return {
    enabled: options.enabled ?? true,
    edges: options.edges,
    aspectSpecs: options.aspectSpecs,
    tightness: options.tightness,
    angles: options.angles,
  };
}

function resolvePointGroupRadius(
  layer: AstroWheelPointGroupInput,
  rings: Record<AstroWheelRing["id"], AstroWheelRing>
) {
  const ring = rings.planets;

  if (layer.radius === "external") {
    return rings.houses.r2 + (layer.radiusOffset ?? 18);
  }

  const base = (ring.r1 + ring.r2) / 2;
  const radius = layer.radius === "inner"
    ? ring.r1
    : layer.radius === "outer"
      ? ring.r2
      : typeof layer.radius === "number"
        ? layer.radius
        : base;

  return radius + (layer.radiusOffset ?? 0);
}

function normalizeViewBox(viewBox: AstroWheelViewBox | undefined): Required<AstroWheelViewBox> {
  return {
    minX: viewBox?.minX ?? ASTRO_WHEEL_DEFAULT_VIEWBOX.minX,
    minY: viewBox?.minY ?? ASTRO_WHEEL_DEFAULT_VIEWBOX.minY,
    width: viewBox?.width ?? ASTRO_WHEEL_DEFAULT_VIEWBOX.width,
    height: viewBox?.height ?? ASTRO_WHEEL_DEFAULT_VIEWBOX.height,
  };
}

function pointGlyph(name: string) {
  return ASTRO_WHEEL_POINT_GLYPHS[normalizePointKey(name)] ?? name.charAt(0).toUpperCase();
}

function pointGlyphKey(name: string) {
  const key = normalizePointKey(name);
  return POINT_GLYPH_ALIASES[key] ?? key;
}

function resolveExcludedBodies(
  excludeBodies: readonly string[] | undefined,
  nodeAndLilith: AstroWheelNodeAndLilith = "mean"
) {
  const hidden = nodeAndLilith === "mean"
    ? ["true node", "lilith true", "true lilith"]
    : nodeAndLilith === "true"
      ? ["mean node", "lilith mean", "mean lilith"]
      : [];
  return new Set([...(excludeBodies ?? []), ...hidden].map((body) => normalizePointKey(body)));
}

function isExcludedBody(name: string, excludedBodies: ReadonlySet<string>) {
  return excludedBodies.has(normalizePointKey(name));
}

function normalizePointKey(value: string) {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function layerPointKey(groupId: string, value: string) {
  const key = normalizePointKey(value);
  return groupId === "birth" ? key : `${groupId}:${key}`;
}

function renderGlyphPrimitives(
  push: (line: string) => void,
  primitives: readonly AstroGlyphPrimitive[],
  options: { color: string; fill?: string; glyphFill?: string }
) {
  for (const p of primitives) {
    if (p.kind === "path") {
      push(`<path d="${escapeAttr(p.d)}"/>`);
    } else if (p.kind === "circle") {
      push(`<circle cx="${fmt(p.cx)}" cy="${fmt(p.cy)}" r="${fmt(p.r)}"/>`);
    } else if (p.kind === "line") {
      push(`<line x1="${fmt(p.x1)}" y1="${fmt(p.y1)}" x2="${fmt(p.x2)}" y2="${fmt(p.y2)}"/>`);
    } else if (p.kind === "polyline") {
      push(`<polyline points="${escapeAttr(p.points)}"/>`);
    } else if (p.kind === "text") {
      push(
        `<text x="${fmt(p.x ?? 0)}" y="${fmt(p.y ?? 0)}" font-family="${textFontFamily()}" font-size="${fmt(p.fontSize ?? 0.72)}" font-weight="${escapeAttr(String(p.fontWeight ?? 500))}" text-anchor="middle" dominant-baseline="middle" fill="${escapeAttr(options.color)}" stroke="none">${escapeText(p.text)}</text>`
      );
    } else {
      let markup = p.markup;
      if (options.glyphFill) {
        markup = markup.split(GLYPH_FILL).join(options.glyphFill);
      }
      push(markup);
    }
  }
}

function normalizeAngle(value: number) {
  return clamp360(value);
}

function clamp360(value: number) {
  return ((value % 360) + 360) % 360;
}

function deg2rad(degrees: number) {
  return (degrees * Math.PI) / 180;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function polarToXY(cx: number, cy: number, radius: number, angleRad: number): AstroWheelCoordinate {
  return {
    x: round(cx + radius * Math.cos(angleRad)),
    y: round(cy + radius * Math.sin(angleRad)),
  };
}

function polarWithNudge(
  cx: number,
  cy: number,
  radius: number,
  angleRad: number,
  radialOffset = 0,
  tangentOffset = 0
): AstroWheelCoordinate {
  const x = cx + (radius + radialOffset) * Math.cos(angleRad);
  const y = cy + (radius + radialOffset) * Math.sin(angleRad);
  const tangentX = -Math.sin(angleRad);
  const tangentY = Math.cos(angleRad);

  return {
    x: round(x + tangentX * tangentOffset),
    y: round(y + tangentY * tangentOffset),
  };
}

function lineFromPolar(
  center: AstroWheelCoordinate,
  r1: number,
  r2: number,
  angleRad: number
): AstroWheelLine {
  const p1 = polarToXY(center.x, center.y, r1, angleRad);
  const p2 = polarToXY(center.x, center.y, r2, angleRad);
  return {
    x1: p1.x,
    y1: p1.y,
    x2: p2.x,
    y2: p2.y,
  };
}

function arcPath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  angleStart: number,
  angleEnd: number
) {
  const p0 = polarToXY(cx, cy, outerRadius, angleStart);
  const p1 = polarToXY(cx, cy, outerRadius, angleEnd);
  const p2 = polarToXY(cx, cy, innerRadius, angleEnd);
  const p3 = polarToXY(cx, cy, innerRadius, angleStart);
  const large = Math.abs(angleEnd - angleStart) % TAU > Math.PI ? 1 : 0;
  const sweep = angleEnd > angleStart ? 1 : 0;

  return [
    `M ${fmt(p0.x)},${fmt(p0.y)}`,
    `A ${fmt(outerRadius)},${fmt(outerRadius)} 0 ${large} ${sweep} ${fmt(p1.x)},${fmt(p1.y)}`,
    `L ${fmt(p2.x)},${fmt(p2.y)}`,
    `A ${fmt(innerRadius)},${fmt(innerRadius)} 0 ${large} ${sweep ? 0 : 1} ${fmt(p3.x)},${fmt(p3.y)}`,
    "Z",
  ].join(" ");
}

function arcConnectorPath(params: {
  center: AstroWheelCoordinate;
  startAngle: number;
  endAngle: number;
  radius: number;
  end: AstroWheelCoordinate;
}) {
  const { center, startAngle, endAngle, radius, end } = params;
  const start = polarToXY(center.x, center.y, radius, startAngle);
  const arcEnd = polarToXY(center.x, center.y, radius, endAngle);
  const delta = signedAngleDelta(startAngle, endAngle);
  const large = Math.abs(delta) > Math.PI ? 1 : 0;
  const sweep = delta >= 0 ? 1 : 0;
  const commands = [
    `M ${fmt(start.x)},${fmt(start.y)}`,
    `A ${fmt(radius)},${fmt(radius)} 0 ${large} ${sweep} ${fmt(arcEnd.x)},${fmt(arcEnd.y)}`,
  ];

  if (Math.hypot(arcEnd.x - end.x, arcEnd.y - end.y) > 0.5) {
    commands.push(`L ${fmt(end.x)},${fmt(end.y)}`);
  }

  return commands.join(" ");
}

function unwrapAngles(angles: readonly number[], direction: "inc" | "dec" = "inc") {
  const unwrapped: number[] = [];
  if (angles.length === 0) {
    return unwrapped;
  }

  unwrapped[0] = angles[0];
  for (let index = 1; index < angles.length; index++) {
    let angle = angles[index];
    if (direction === "inc") {
      while (angle <= unwrapped[index - 1]) {
        angle += TAU;
      }
    } else {
      while (angle >= unwrapped[index - 1]) {
        angle -= TAU;
      }
    }
    unwrapped.push(angle);
  }

  return unwrapped;
}

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function fmt(value: number) {
  const rounded = round(value);
  if (Object.is(rounded, -0)) {
    return "0";
  }
  return String(rounded);
}

function escapeAttr(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeText(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function symbolFontFamily() {
  return escapeAttr("'Apple Symbols', 'Arial Unicode MS', 'Noto Sans Symbols 2', 'Noto Sans Symbols', 'Segoe UI Symbol', serif, sans-serif");
}

function textFontFamily() {
  return escapeAttr("Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif");
}

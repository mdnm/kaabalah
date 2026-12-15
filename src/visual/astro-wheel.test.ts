import { describe, expect, it } from "vitest";

import {
  Planet,
  VirtualNodes,
  getSynastryFromCharts,
  type BirthChart,
  type HydratedNode,
  type HydratedPlanet,
  type ZodiacPosition,
} from "../astrology";
import { computeTransitAspects, type AspectSpec } from "../astrology/aspects";
import {
  ASPECT_GLYPH_PRIMITIVES,
  ASPECT_GLYPHS,
  ANGLE_GLYPHS,
  ASTRO_WHEEL_DEFAULT_VIEWBOX,
  PLANET_GLYPHS,
  PLANET_GLYPH_PRIMITIVES,
  ZODIAC_GLYPHS,
  generateAstroGlyphSvg,
  ASTRO_WHEEL_MAJOR_ASPECT_SPECS,
  generateAstroWheelSvg,
  generateGlyphSvg,
  generateSynastryWheelSvg,
  generateTransitWheelSvg,
  getAstroGlyph,
  listAstroGlyphs,
  type AstroWheelZodiacSign,
} from "./index";

describe("astro wheel visual module", () => {
  it("renders a standalone SVG radial astrology wheel", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart);

    expect(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg"`)).toBe(true);
    expect(svg).toContain(
      `viewBox="${ASTRO_WHEEL_DEFAULT_VIEWBOX.minX} ${ASTRO_WHEEL_DEFAULT_VIEWBOX.minY} ${ASTRO_WHEEL_DEFAULT_VIEWBOX.width} ${ASTRO_WHEEL_DEFAULT_VIEWBOX.height}"`
    );
    expect(svg).toContain(`<g id="astro-wheel-zodiac" aria-label="zodiac">`);
    expect(svg).toContain(`<g id="astro-wheel-planets" aria-label="planets">`);
    expect(svg).toContain(`<g id="astro-wheel-houses" aria-label="houses">`);
    expect(svg).toContain(`<g id="astro-wheel-aspects" aria-label="aspects">`);
    expect(svg).toContain(`♈`);
    expect(svg).toContain(`♓`);
    expect(svg.match(/data-zodiac-sign="/g)).toHaveLength(12);
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("undefined");
    expect(svg.endsWith(`</svg>`)).toBe(true);
  });

  it("places every chart planet in the output", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart);

    for (const planet of Object.values(chart.planets)) {
      expect(svg).toContain(`data-point-name="${planet.name}"`);
    }

    expect(svg).toContain(`data-point-name="Pars Fortunae"`);
    expect(svg).toContain(`data-point-name="Vertex"`);
    expect(svg).toContain(`data-point-glyph="Sun"`);
    expect(svg).toContain(`data-point-glyph="Moon"`);
    expect(svg).toContain(`data-point-glyph="Mercury"`);
  });

  it("draws all house cusp lines and allows hiding house labels", () => {
    const chart = sampleBirthChart();
    const defaultSvg = generateAstroWheelSvg(chart);
    const labelsHiddenSvg = generateAstroWheelSvg(chart, {
      houses: { labels: false },
    });

    expect(defaultSvg.match(/data-house-cusp="/g)).toHaveLength(12);
    expect(defaultSvg.match(/data-house-label="/g)).toHaveLength(12);
    expect(defaultSvg).toContain(`data-angle-marker="ASC"`);
    expect(defaultSvg).toContain(`data-angle-marker="MC"`);

    expect(labelsHiddenSvg.match(/data-house-cusp="/g)).toHaveLength(12);
    expect(labelsHiddenSvg).not.toContain(`data-house-label="`);
  });

  it("supports transparent backgrounds, explicit dimensions, hidden aspects, and custom palette colors", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart, {
      width: 300,
      height: 300,
      background: "transparent",
      aspects: false,
      palette: {
        signColors: {
          Aries: "#123456",
        },
      },
    });

    expect(svg).toContain(`width="300"`);
    expect(svg).toContain(`height="300"`);
    expect(svg).not.toContain(`<rect`);
    expect(svg).not.toContain(`id="astro-wheel-aspects"`);
    expect(svg).toContain(`data-zodiac-sign="Aries"`);
    expect(svg).toContain(`fill="#123456"`);
    expect(svg).toContain(`flood-color="#fff"`);
  });

  it("filters excluded bodies from points and aspect lines without mutating chart data", () => {
    const chart = sampleBirthChart();
    chart.planets["true node"] = planet(Planet.TRUE_NODE, "True Node", 12, 1);
    chart.aspects = [
      ...chart.aspects,
      {
        planetA: "sun",
        planetB: "true node",
        longitudeA: chart.planets.sun.longitude,
        longitudeB: chart.planets["true node"].longitude,
        aspect: "conjunction",
        aspectAngle: 0,
        delta: 2,
        orb: 2,
      },
    ];

    const svg = generateAstroWheelSvg(chart, {
      excludeBodies: ["True Node"],
    });

    expect(svg).not.toContain(`data-point-name="True Node"`);
    expect(svg).not.toContain(`data-point-glyph="True Node"`);
    expect(svg).not.toContain(`data-planet-b="True Node"`);
    expect(chart.planets["true node"].name).toBe("True Node");
  });

  it("draws angle labels and then planets after the aspects, ticks and house lines", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart);

    const aspectIndex = svg.indexOf(`id="astro-wheel-aspects"`);
    const zodiacIndex = svg.indexOf(`id="astro-wheel-zodiac"`);
    const houseIndex = svg.indexOf(`id="astro-wheel-houses"`);
    const glyphLayerIndex = svg.indexOf(`id="astro-wheel-glyph-layer"`);
    const planetIndex = svg.indexOf(`id="astro-wheel-planets"`);

    expect(glyphLayerIndex).toBeGreaterThan(aspectIndex);
    expect(glyphLayerIndex).toBeGreaterThan(zodiacIndex);
    expect(glyphLayerIndex).toBeGreaterThan(houseIndex);
    expect(planetIndex).toBeGreaterThan(glyphLayerIndex);
    expect(svg.indexOf(`data-zodiac-tick="`)).toBeLessThan(glyphLayerIndex);
    expect(svg.indexOf(`data-house-cusp="`)).toBeLessThan(glyphLayerIndex);
    expect(svg).toContain(`id="astro-wheel-angle-glyphs"`);
  });

  it("groups each planet with its tick, glyph and a readable title", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart);
    const mercury = svg.slice(
      svg.indexOf(`<g class="astro-wheel-point" data-point="mercury"`),
      svg.indexOf(`<g class="astro-wheel-point" data-point="venus"`)
    );

    expect(mercury).toContain(`data-chart="birth"`);
    expect(mercury).toContain(`<title>Mercury in Taurus 12°00'</title>`);
    expect(mercury).toContain(`class="astro-wheel-point-tick`);
    expect(mercury).toContain(`class="astro-wheel-point-label"`);
  });

  it("writes theme colours as attributes and as classes driven by CSS variables", () => {
    const chart = sampleBirthChart();
    const light = generateAstroWheelSvg(chart, { background: "#fff" });
    const dark = generateAstroWheelSvg(chart, { background: "#fff", theme: "dark" });
    const auto = generateAstroWheelSvg(chart, { theme: "auto" });

    expect(light).toMatch(/<svg [^>]*class="astro-wheel"/);
    expect(light).toContain(`<style>`);
    expect(light).toContain(`.dark .astro-wheel,.astro-wheel.dark{`);
    expect(light).toMatch(/style="[^"]*--aw-l-planet-glyph:#111827;--aw-d-planet-glyph:#f8fafc/);
    expect(light).toMatch(/class="aw-s-house-line" stroke="#8f877f"/);
    expect(light).toContain(`.aw-s-house-line{stroke:var(--aw-house-line)}`);

    // A dark wheel writes the dark colours into the attributes too, for renderers without CSS.
    expect(dark).toMatch(/<svg [^>]*class="astro-wheel dark"/);
    expect(dark).toMatch(/class="aw-s-house-line" stroke="#64748b"/);
    expect(dark).toMatch(/class="astro-wheel-background aw-f-background" fill="#0b1220"/);
    expect(auto).toMatch(/<svg [^>]*class="astro-wheel aw-auto"/);
    expect(auto).toContain(`@media (prefers-color-scheme:dark)`);
    for (const svg of [light, dark, auto]) {
      expect(svg).not.toMatch(/<[^>]*\sclass="[^"]*"[^>]*\sclass="/);
    }
  });

  it("applies dark palette overrides and keeps caller aspect colours in both themes", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart, {
      palette: { aspects: { opposition: "#123456" }, dark: { houseLine: "#abcdef" } },
    });

    expect(svg).toContain(`--aw-d-house-line:#abcdef`);
    expect(svg).toContain(`--aw-l-aspect-opposition:#123456;--aw-d-aspect-opposition:#123456`);
  });

  it("draws a neutral zodiac band with element-coloured glyphs and outer-edge ticks", () => {
    const chart = sampleBirthChart();
    const filled = generateAstroWheelSvg(chart);
    const neutral = generateAstroWheelSvg(chart, { palette: { zodiacBand: "neutral" } });
    const center = 300;
    const tickRadii = (svg: string, longitude: number) => {
      const line = svg.match(new RegExp(`<line data-zodiac-tick="${longitude}" x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)"`));
      if (!line) throw new Error(`tick ${longitude} missing`);
      const [x1, y1, x2, y2] = line.slice(1).map(Number);
      return [Math.hypot(x1 - center, y1 - center), Math.hypot(x2 - center, y2 - center)];
    };

    expect(neutral).toContain(`data-zodiac-band="neutral"`);
    expect(neutral).toMatch(/data-zodiac-sign="Aries"[^>]*class="astro-wheel-zodiac-segment aw-f-band-fill aw-s-zodiac-stroke" fill="#ffffff"/);
    expect(neutral).toMatch(/data-zodiac-glyph="Aries"[^>]*class="astro-wheel-glyph aw-c-glyph-fire" color="#e0301e"/);
    expect(filled).toMatch(/data-zodiac-glyph="Aries"[^>]*class="astro-wheel-glyph aw-c-zodiac-glyph"/);

    // A sign boundary spans the whole neutral band; minor ticks hang from the outer edge on
    // both bands.
    const [boundaryInner, boundaryOuter] = tickRadii(neutral, 30);
    const [, neutralTo] = tickRadii(neutral, 13);
    const [, filledTo] = tickRadii(filled, 13);
    expect(boundaryOuter - boundaryInner).toBeGreaterThan(30);
    expect(neutralTo).toBeCloseTo(boundaryOuter, 0);
    expect(filledTo).toBeCloseTo(boundaryOuter, 0);
  });

  it("shows aspect tightness by width and dash, with hard aspects red and soft aspects blue", () => {
    const chart = sampleBirthChart();
    const edge = (planetA: string, planetB: string, aspect: "square" | "trine" | "opposition", orb: number) => ({
      planetA,
      planetB,
      longitudeA: 0,
      longitudeB: 0,
      aspect,
      aspectAngle: aspect === "square" ? 90 : aspect === "trine" ? 120 : 180,
      delta: 0,
      orb,
    });
    chart.aspects = [
      edge("sun", "mars", "square", 0.5),
      edge("sun", "jupiter", "trine", 3),
      edge("moon", "saturn", "opposition", 7.5),
    ];
    const svg = generateAstroWheelSvg(chart);
    const line = (aspect: string) => svg.match(new RegExp(`<line data-aspect-group="birth" data-aspect="${aspect}"[^>]+>`))?.[0] ?? "";
    const width = (markup: string) => Number(markup.match(/stroke-width="([\d.]+)"/)?.[1]);

    expect(line("square")).toContain(`data-aspect-tightness="tight"`);
    expect(line("square")).toContain(`data-aspect-nature="hard"`);
    expect(line("square")).toContain(`stroke="#dc2626"`);
    expect(line("trine")).toContain(`data-aspect-tightness="normal"`);
    expect(line("trine")).toContain(`stroke="#2563eb"`);
    expect(line("opposition")).toContain(`data-aspect-tightness="wide"`);
    expect(line("opposition")).toContain(`stroke-dasharray=`);
    expect(width(line("square"))).toBeGreaterThan(width(line("trine")));
    expect(svg).toContain(`<title>Sun square Mars (orb 0°30')</title>`);
  });

  it("renders glyphs with a final SVG outline filter instead of circular halos", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart, { background: "#fff" });

    expect(svg).toContain(`id="astro-wheel-glyph-outline"`);
    expect(svg).toContain(`filter="url(#astro-wheel-glyph-outline)"`);
    expect(svg).toContain(`flood-color="#fff"`);
    expect(svg).not.toContain(`class="astro-wheel-glyph-halo"`);
  });

  it("keeps house cusps at exact longitudes and breaks them across the zodiac band", () => {
    const chart = sampleBirthChart();
    const ascendant = chart.houses.ascendant.longitude;
    for (const zodiacBand of ["filled", "neutral"] as const) {
      const svg = generateAstroWheelSvg(chart, { palette: { zodiacBand } });
      const segments = (attribute: string) =>
        [...svg.matchAll(new RegExp(`<line ${attribute}="(\\d+)" x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)"`, "g"))]
          .map(([, house, x1, y1, x2, y2]) => ({
            house: Number(house),
            r1: Math.hypot(Number(x1) - 300, Number(y1) - 300),
            r2: Math.hypot(Number(x2) - 300, Number(y2) - 300),
            angle: (Math.atan2(Number(y2) - Number(y1), Number(x2) - Number(x1)) * 180) / Math.PI,
          }));
      const inner = segments("data-house-cusp");
      const outer = segments("data-house-cusp-outer");
      // Default rings on a 600 viewBox: outer 282; houses take 7 and zodiac 13 parts of 100.
      const zodiacInner = 282 - (282 * 20) / 100;
      const zodiacOuter = 282 - (282 * 7) / 100;

      expect(inner).toHaveLength(12);
      expect(outer).toHaveLength(12);
      for (const [index, segment] of inner.entries()) {
        const expected = 180 + ascendant - chart.houses.houses[index].longitude;
        const delta = ((((segment.angle - expected) % 360) + 540) % 360) - 180;
        expect(Math.abs(delta)).toBeLessThan(0.2);
        expect(segment.r2).toBeLessThanOrEqual(zodiacInner + 0.5);
        expect(outer[index].r1).toBeGreaterThanOrEqual(zodiacOuter - 0.5);
      }
    }
  });

  it("keeps angle labels along the house-number ring, inside the outer circle", () => {
    const chart = sampleBirthChart();
    const outerRadius = 282; // 600 viewBox, 18 padding
    for (const zodiacBand of ["filled", "neutral"] as const) {
      const svg = generateAstroWheelSvg(chart, { background: "#fff", palette: { zodiacBand } });
      const labels = [...svg.matchAll(/class="astro-wheel-angle-glyph-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)"/g)];
      const fontSize = Number(svg.match(/class="astro-wheel-angle-degree[^"]*"[^>]*/)?.[0].match(/font-size="([\d.]+)"/)?.[1]
        ?? svg.match(/font-size="([\d.]+)"[^>]*class="astro-wheel-angle-degree/)?.[1]);

      expect(svg).toContain(`flood-color="#fff"`);
      expect(labels).toHaveLength(4);
      for (const [, x, y, rotation] of labels) {
        const dx = Number(x) - 300;
        const dy = Number(y) - 300;
        // Tangent to the ring: the text baseline is perpendicular to the radius.
        const radial = (Math.atan2(dy, dx) * 180) / Math.PI;
        const offset = Math.abs((((Number(rotation) - radial) % 180) + 180) % 180 - 90);
        expect(offset).toBeLessThan(0.5);
        expect(Math.hypot(dx, dy) + fontSize / 2).toBeLessThanOrEqual(outerRadius);
      }
    }
  });

  it("spreads clustered planet glyphs in the planet band while keeping true anchors", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart, { layout: { planetStyle: "glyph" } });
    const mercuryLabel = pointLabel(svg, "mercury");
    const venusLabel = pointLabel(svg, "venus");

    expect(svg).toMatch(/class="astro-wheel-point-leader[ "]/);
    expect(svg).not.toContain(`class="astro-wheel-point-connector"`);
    expect(mercuryLabel).toContain(`data-longitude="42"`);
    expect(mercuryLabel).toContain(`data-house="2"`);
    expect(mercuryLabel).not.toContain(`data-display-longitude="42"`);
    expect(venusLabel).toContain(`data-longitude="45"`);
    expect(venusLabel).toContain(`data-house="2"`);
    expect(venusLabel).not.toContain(`data-display-longitude="45"`);
  });

  it("renders angle markers with only degree and minutes (no key text or sign glyph)", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart);

    const angleLabelStart = svg.indexOf(`class="astro-wheel-angle-glyph-label"`);
    const angleLabel = svg.slice(angleLabelStart, svg.indexOf("</g>", angleLabelStart));

    expect(angleLabel).toMatch(/class="astro-wheel-angle-degree[ "]/);
    expect(angleLabel).toMatch(/class="astro-wheel-angle-minutes[ "]/);
    // No AC/DC/MC/IC key text and no sign glyph on the angle marker.
    expect(angleLabel).not.toContain(`class="astro-wheel-angle-label"`);
    expect(angleLabel).not.toContain(`astro-wheel-point-sign-glyph`);
    // The outer-rim angle tick line is gone; axes are shown by the house-cusp spokes.
    expect(svg).not.toContain(`stroke="${"#0f172a"}" stroke-width="2"`);
  });

  it("keeps compact position details opt-in in the glyph style", () => {
    const chart = sampleBirthChart();
    chart.planets.mercury = {
      ...chart.planets.mercury,
      longitudeSpeed: -0.12,
    };

    const svg = generateAstroWheelSvg(chart, { layout: { planetStyle: "glyph" } });
    const compactSvg = generateAstroWheelSvg(chart, {
      layout: { planetStyle: "glyph", rails: "compact" },
    });

    expect(svg).not.toContain(`class="astro-wheel-position-rail-label"`);
    expect(compactSvg).toContain(`class="astro-wheel-position-rail-label"`);
    expect(compactSvg).toContain(`data-position-rail="degree"`);
    expect(compactSvg).toContain(`data-position-rail="sign"`);
    expect(compactSvg).toContain(`data-position-rail="retrograde"`);
    expect(compactSvg).not.toContain(`data-position-rail="minutes"`);
  });

  it("can hide position rails without changing true point geometry", () => {
    const chart = sampleBirthChart();
    const compactSvg = generateAstroWheelSvg(chart, {
      layout: { rails: "compact" },
    });
    const glyphOnlySvg = generateAstroWheelSvg(chart, {
      layout: { rails: "glyph-only" },
    });

    expect(compactSvg).toContain(`data-position-rail="degree"`);
    expect(compactSvg).toContain(`data-position-rail="sign"`);
    expect(compactSvg).not.toContain(`data-position-rail="minutes"`);
    expect(glyphOnlySvg).not.toContain(`class="astro-wheel-position-rail-label"`);
  });

  it("keeps aspect endpoints tied to true anchors when glyphs are displaced", () => {
    const chart = sampleBirthChart();
    chart.aspects = [
      {
        planetA: "mercury",
        planetB: "venus",
        longitudeA: chart.planets.mercury.longitude,
        longitudeB: chart.planets.venus.longitude,
        aspect: "conjunction",
        aspectAngle: 0,
        delta: 3,
        orb: 3,
      },
    ];
    const svg = generateAstroWheelSvg(chart);
    const aspectLine = svg.match(/<line data-aspect-group="birth" data-aspect="conjunction"[^>]+>/)?.[0] ?? "";
    const mercuryLabel = pointLabel(svg, "mercury");

    expect(aspectLine).toContain(`data-planet-a="Mercury"`);
    expect(aspectLine).toContain(`data-planet-b="Venus"`);
    expect(mercuryLabel).not.toContain(`data-display-longitude="42"`);
    expect(svg.indexOf(aspectLine)).toBeLessThan(svg.indexOf(`id="astro-wheel-planets"`));
  });

  it("keeps house cusps fixed and does not render boundary notches for cusp-adjacent conflicts", () => {
    const chart = sampleBirthChart();
    chart.planets.mercury = planet(Planet.MERCURY, "Mercury", 39.5, 1);
    chart.planets.venus = planet(Planet.VENUS, "Venus", 40.5, 2);

    const svg = generateAstroWheelSvg(chart);

    expect(pointLabel(svg, "mercury")).toContain(`data-house="1"`);
    expect(pointLabel(svg, "venus")).toContain(`data-house="2"`);
    expect(svg).not.toContain(`class="astro-wheel-boundary-notch"`);
    expect(svg.match(/data-house-cusp="/g)).toHaveLength(12);
  });

  it("does not notch (or cross) an undisplaced planet that merely sits on a cusp", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart);
    const sunLabel = pointLabel(svg, "sun");

    expect(sunLabel).toContain(`data-longitude="10"`);
    expect(sunLabel).toContain(`data-display-longitude="10"`);
    expect(svg).not.toContain(`class="astro-wheel-boundary-notch"`);
  });

  it("can hide zodiac, houses, planets, and aspects independently", () => {
    const chart = sampleBirthChart();

    const noZodiac = generateAstroWheelSvg(chart, { zodiac: false });
    const noHouses = generateAstroWheelSvg(chart, { houses: false });
    const noPlanets = generateAstroWheelSvg(chart, { points: false });
    const noAspects = generateAstroWheelSvg(chart, { aspects: false });

    expect(noZodiac).not.toContain(`id="astro-wheel-zodiac"`);
    expect(noZodiac).toContain(`id="astro-wheel-houses"`);
    expect(noZodiac).toContain(`id="astro-wheel-planets"`);
    expect(noZodiac).toContain(`id="astro-wheel-aspects"`);

    expect(noHouses).not.toContain(`id="astro-wheel-houses"`);
    expect(noHouses).toContain(`id="astro-wheel-zodiac"`);
    expect(noHouses).toContain(`id="astro-wheel-planets"`);

    expect(noPlanets).not.toContain(`id="astro-wheel-planets"`);
    expect(noPlanets).toContain(`id="astro-wheel-zodiac"`);
    expect(noPlanets).toContain(`id="astro-wheel-houses"`);

    expect(noAspects).not.toContain(`id="astro-wheel-aspects"`);
    expect(noAspects).toContain(`id="astro-wheel-aspect-boundary"`);
    expect(noAspects).toContain(`id="astro-wheel-zodiac"`);
    expect(noAspects).toContain(`id="astro-wheel-planets"`);
  });

  it("supports configurable aspect orbs and colors", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart, {
      palette: {
        aspects: {
          opposition: "#654321",
        },
      },
      aspects: {
        aspectSpecs: [
          { name: "conjunction", angle: 0, orb: 5 },
          { name: "opposition", angle: 180, orb: 8 },
        ],
      },
    });
    const conjunction = svg.match(/<line data-aspect-group="birth" data-aspect="conjunction"[^>]+data-planet-a="Mercury" data-planet-b="Venus"[^>]+>/)?.[0] ?? "";

    expect(svg).toContain(`data-aspect="opposition"`);
    expect(svg).toContain(`stroke="#654321"`);
    expect(conjunction).toContain(`data-aspect="conjunction"`);
    expect(conjunction).toContain(`x1="`);
    expect(conjunction).toContain(`y1="`);
  });

  it("allows callers to tune wheel ring proportions and point connector policy", () => {
    const chart = sampleBirthChart();
    const tunedSvg = generateAstroWheelSvg(chart, {
      layout: {
        rings: {
          planets: 32,
          aspects: 48,
        },
        pointConnectors: "never",
        maxPointDisplacementDegrees: 12,
      },
    });

    expect(tunedSvg).not.toContain(`class="astro-wheel-point-leader"`);
    expect(tunedSvg).toContain(`id="astro-wheel-aspect-boundary"`);
  });

  it("keeps identical-longitude stelliums ordered, bounded, and finite", () => {
    const chart = sampleBirthChart();
    for (const key of ["moon", "mercury", "venus", "mars", "jupiter"] as const) {
      chart.planets[key] = planet(chart.planets[key].id, chart.planets[key].name, 42, 2);
    }

    const svg = generateAstroWheelSvg(chart, { layout: { planetStyle: "glyph" } });
    const labels = ["moon", "mercury", "venus", "mars", "jupiter"].map((key) => pointLabel(svg, key));
    const positions = labels.map((label) => pointLabelPosition(label));

    expect(svg).toMatch(/class="astro-wheel-point-leader[ "]/);
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("undefined");
    expect(labels.every((label) => label.includes(`data-house="2"`))).toBe(true);
    expect(new Set(positions.map((position) => `${position.x},${position.y}`)).size).toBe(positions.length);
    for (const position of positions) {
      expect(Math.hypot(position.x - 300, position.y - 300)).toBeLessThanOrEqual(282);
    }
  });

  describe("column planet style", () => {
    // Column rings on a 600 viewBox: outer 282; houses 7, zodiac 13, planets 36, aspects 44.
    const zodiacInner = 282 * 0.8;
    const aspectRadius = 282 * 0.44;
    const polar = (x: string | number, y: string | number) => {
      const dx = Number(x) - 300;
      const dy = Number(y) - 300;
      return { r: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI };
    };
    const angleDelta = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
    const pointBlocks = (svg: string) =>
      svg.split(`<g class="astro-wheel-point" `).slice(1).map((block) => block.slice(0, block.indexOf(`<g class="astro-wheel-point" `) >= 0 ? block.indexOf(`<g class="astro-wheel-point" `) : undefined));
    const lineOf = (block: string, className: string) => {
      const match = block.match(new RegExp(`<line x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)" class="${className} `));
      if (!match) throw new Error(`${className} missing`);
      return { from: polar(match[1], match[2]), to: polar(match[3], match[4]) };
    };
    const trueAngle = (longitude: number, ascendant: number) => 180 + ascendant - longitude;

    it("is the default; the glyph style has no inner ticks and no rows", () => {
      const byDefault = generateAstroWheelSvg(sampleBirthChart());
      const glyph = generateAstroWheelSvg(sampleBirthChart(), { layout: { planetStyle: "glyph" } });
      expect(byDefault).toContain(`astro-wheel-point-tick-inner`);
      expect(byDefault).toContain(`data-position-rail="degree"`);
      expect(glyph).not.toContain(`astro-wheel-point-tick-inner`);
      expect(glyph).not.toContain(`data-position-rail="degree"`);
    });

    it("stacks glyph, degree, sign and minutes on one radius, inside the planet ring, without leaders", () => {
      const chart = sampleBirthChart();
      const svg = generateAstroWheelSvg(chart, { layout: { planetStyle: "column" } });
      const blocks = pointBlocks(svg);

      expect(svg).not.toContain("NaN");
      expect(svg).not.toContain(`astro-wheel-point-leader`);
      expect(blocks.length).toBeGreaterThan(8);
      for (const block of blocks) {
        const glyph = block.match(/class="astro-wheel-point-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        const glyphPolar = polar(glyph![1], glyph![2]);
        const rows = ["degree", "sign", "minutes"].map((rail) => {
          const match = block.match(new RegExp(`data-position-rail="${rail}" transform="translate\\(([-\\d.]+) ([-\\d.]+)\\)`));
          if (!match) throw new Error(`${rail} row missing`);
          return polar(match[1], match[2]);
        });

        // Every row on the glyph's radius line, reading inward in order.
        for (const row of rows) {
          expect(angleDelta(row.angle, glyphPolar.angle)).toBeLessThan(0.05);
        }
        expect(glyphPolar.r).toBeGreaterThan(rows[0].r);
        expect(rows[0].r).toBeGreaterThan(rows[1].r);
        expect(rows[1].r).toBeGreaterThan(rows[2].r);
        expect(glyphPolar.r).toBeLessThan(zodiacInner);
        expect(rows[2].r).toBeGreaterThan(aspectRadius);
      }
    });

    it("draws true-position ticks on the zodiac's inner edge and on the aspect circle", () => {
      const chart = sampleBirthChart();
      const ascendant = chart.houses.ascendant.longitude;
      const svg = generateAstroWheelSvg(chart, { layout: { planetStyle: "column" } });

      for (const block of pointBlocks(svg)) {
        const longitude = Number(block.match(/data-longitude="([-\d.]+)"/)![1]);
        const outer = lineOf(block, "astro-wheel-point-tick");
        const inner = lineOf(block, "astro-wheel-point-tick astro-wheel-point-tick-inner");

        expect(angleDelta(outer.from.angle, trueAngle(longitude, ascendant))).toBeLessThan(0.1);
        expect(angleDelta(inner.from.angle, trueAngle(longitude, ascendant))).toBeLessThan(0.1);
        expect(outer.from.r).toBeCloseTo(zodiacInner, 0);
        expect(outer.to.r).toBeGreaterThan(outer.from.r);
        expect(inner.from.r).toBeCloseTo(aspectRadius, 0);
        expect(inner.to.r).toBeGreaterThan(inner.from.r);
      }
    });

    it("moves crowded columns sideways in zodiac order, within the displacement cap", () => {
      const chart = sampleBirthChart();
      const keys = ["moon", "mercury", "venus", "mars", "jupiter"] as const;
      keys.forEach((key, index) => {
        chart.planets[key] = planet(chart.planets[key].id, chart.planets[key].name, 40 + index, 2);
      });
      const ascendant = chart.houses.ascendant.longitude;
      const svg = generateAstroWheelSvg(chart, { layout: { planetStyle: "column", maxPointDisplacementDegrees: 12 } });
      const blocks = pointBlocks(svg).filter((block) => keys.some((key) => block.startsWith(`data-point="${key}"`)));
      const display = blocks.map((block) => {
        const longitude = Number(block.match(/data-longitude="([-\d.]+)"/)![1]);
        const glyph = block.match(/class="astro-wheel-point-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\)/)!;
        return { longitude, angle: polar(glyph[1], glyph[2]).angle };
      }).sort((a, b) => a.longitude - b.longitude);

      expect(display).toHaveLength(5);
      for (const point of display) {
        expect(angleDelta(point.angle, trueAngle(point.longitude, ascendant))).toBeLessThanOrEqual(12.01);
      }
      // Later longitudes sit at smaller screen angles (the zodiac runs counter-clockwise).
      for (let index = 1; index < display.length; index++) {
        const step = ((((display[index].angle - display[index - 1].angle) % 360) + 540) % 360) - 180;
        expect(step).toBeLessThan(0);
      }
    });

    it("colours the sign row by element and respects narrowed rails", () => {
      const chart = sampleBirthChart();
      const svg = generateAstroWheelSvg(chart, { layout: { planetStyle: "column" } });
      const narrowed = generateAstroWheelSvg(chart, { layout: { planetStyle: "column", rails: "compact" } });
      const sun = pointBlocks(svg).find((block) => block.startsWith(`data-point="sun"`))!;

      // Sun at 10° Aries: a fire sign.
      expect(sun).toMatch(/data-zodiac-glyph="Aries"[^>]*class="astro-wheel-point-sign-glyph aw-c-glyph-fire"/);
      expect(narrowed).toContain(`data-position-rail="degree"`);
      expect(narrowed).not.toContain(`data-position-rail="minutes"`);
    });
  });

  it("draws one node and one Lilith by default on the natal wheel", () => {
    const chart = sampleBirthChart();
    chart.planets["true node"] = planet(Planet.TRUE_NODE, "True Node", 341, 12);
    chart.planets["lilith mean"] = planet(Planet.LILITH_MEAN, "Lilith Mean", 200, 7);
    chart.planets["lilith true"] = planet(Planet.LILITH_TRUE, "Lilith True", 203, 7);
    const svg = generateAstroWheelSvg(chart);
    const both = generateAstroWheelSvg(chart, { points: { nodeAndLilith: "both" } });

    expect(svg).toContain(`data-point-name="Mean Node"`);
    expect(svg).toContain(`data-point-name="Lilith Mean"`);
    expect(svg).not.toContain(`data-point-name="True Node"`);
    expect(svg).not.toContain(`data-point-name="Lilith True"`);
    expect(both).toContain(`data-point-name="True Node"`);
    expect(both).toContain(`data-point-name="Lilith True"`);
  });

  describe("synastry wheel", () => {
    // Synastry rings on a 600 viewBox: outer 282; zodiac 15, chart B 21, chart A 21, aspects 43.
    const radius = (parts: number) => 282 - (282 * parts) / 100;
    const zodiacInner = radius(15);
    const boundary = radius(36);
    const aspectRadius = radius(57);
    const polar = (x: string | number, y: string | number) => {
      const dx = Number(x) - 300;
      const dy = Number(y) - 300;
      return { r: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI };
    };
    const angleDelta = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
    const charts = () => {
      const a = sampleBirthChart();
      const b = shiftedChart(sampleBirthChart(), 55);
      return { a, b };
    };

    it("draws both charts' points, tagged by chart, oriented by chart A's ascendant", () => {
      const { a, b } = charts();
      const svg = generateSynastryWheelSvg(a, b, { background: "#fff" });
      const pointsA = [...svg.matchAll(/<g class="astro-wheel-point" data-point="([^"]+)" data-chart="a"/g)];
      const pointsB = [...svg.matchAll(/<g class="astro-wheel-point" data-point="([^"]+)" data-chart="b"/g)];

      expect(svg).toContain(`data-wheel-layout="synastry"`);
      expect(svg).not.toContain("NaN");
      expect(svg).not.toContain("undefined");
      expect(svg).not.toMatch(/<[^>]*\sclass="[^"]*"[^>]*\sclass="/);
      // Planets, Pars Fortunae and the vertex of each chart.
      expect(pointsA).toHaveLength(Object.keys(a.planets).length + 2);
      expect(pointsB).toHaveLength(Object.keys(b.planets).length + 2);
      expect(svg).toContain(`<title>Mars in Cancer 10°00'</title>`);
      expect(svg).toContain(`<title>Mars in Virgo 5°00'</title>`);
    });

    it("keeps each chart's house cusps exact and inside its own ring", () => {
      const { a, b } = charts();
      const svg = generateSynastryWheelSvg(a, b);
      const ascendant = a.houses.ascendant.longitude;
      for (const [chartId, chart, r1, r2] of [["a", a, aspectRadius, boundary], ["b", b, boundary, zodiacInner]] as const) {
        const cusps = [...svg.matchAll(new RegExp(`<line data-chart="${chartId}" data-house-cusp="(\\d+)" x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)"`, "g"))];
        expect(cusps).toHaveLength(12);
        for (const [, house, x1, y1, x2, y2] of cusps) {
          const from = polar(x1, y1);
          const to = polar(x2, y2);
          const expected = 180 + ascendant - chart.houses.houses[Number(house) - 1].longitude;
          expect(angleDelta(from.angle, expected)).toBeLessThan(0.2);
          expect(from.r).toBeCloseTo(r1, 0);
          expect(to.r).toBeCloseTo(r2, 0);
        }
      }
    });

    it("ticks each point at its true longitude on the zodiac edge, the ring boundary and the aspect circle", () => {
      const { a, b } = charts();
      const svg = generateSynastryWheelSvg(a, b);
      const ascendant = a.houses.ascendant.longitude;
      const points = svg.split(`<g class="astro-wheel-point" `).slice(1);

      expect(points.length).toBeGreaterThan(20);
      for (const block of points) {
        const longitude = Number(block.match(/data-longitude="([-\d.]+)"/)![1]);
        const chartId = block.match(/data-chart="([ab])"/)![1];
        const tick = (className: string) => {
          const match = block.match(new RegExp(`<line x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)" class="${className} `));
          if (!match) throw new Error(`${className} missing`);
          return { from: polar(match[1], match[2]), to: polar(match[3], match[4]) };
        };
        const outer = tick("astro-wheel-point-tick");
        const edge = tick("astro-wheel-point-tick astro-wheel-point-tick-boundary");
        const inner = tick("astro-wheel-point-tick astro-wheel-point-tick-inner");
        for (const line of [outer, edge, inner]) {
          expect(angleDelta(line.from.angle, 180 + ascendant - longitude)).toBeLessThan(0.1);
        }
        expect(outer.from.r).toBeCloseTo(zodiacInner, 0);
        expect(edge.from.r).toBeCloseTo(boundary, 0);
        // Chart A's boundary tick points into A's ring, chart B's into B's.
        expect(chartId === "a" ? edge.to.r < edge.from.r : edge.to.r > edge.from.r).toBe(true);
        expect(inner.from.r).toBeCloseTo(aspectRadius, 0);
      }
    });

    it("keeps displaced glyphs in their own ring and within the displacement cap", () => {
      const { a, b } = charts();
      for (const key of ["moon", "mercury", "venus", "mars", "jupiter"] as const) {
        b.planets[key] = planet(b.planets[key].id, b.planets[key].name, 100, 4);
      }
      const ascendant = a.houses.ascendant.longitude;
      const svg = generateSynastryWheelSvg(a, b, { layout: { maxPointDisplacementDegrees: 15 } });

      for (const block of svg.split(`<g class="astro-wheel-point" `).slice(1)) {
        const longitude = Number(block.match(/data-longitude="([-\d.]+)"/)![1]);
        const chartId = block.match(/data-chart="([ab])"/)![1];
        const glyph = block.match(/class="astro-wheel-point-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\)/)!;
        const position = polar(glyph[1], glyph[2]);
        expect(angleDelta(position.angle, 180 + ascendant - longitude)).toBeLessThanOrEqual(15.01);
        if (chartId === "a") {
          expect(position.r).toBeGreaterThan(aspectRadius);
          expect(position.r).toBeLessThan(boundary);
        } else {
          expect(position.r).toBeGreaterThan(boundary);
          expect(position.r).toBeLessThan(zodiacInner);
        }
      }
    });

    const drawnAspects = (svg: string) =>
      [...svg.matchAll(/<line data-aspect-group="synastry" data-aspect="([a-z]+)" data-planet-a="([^"]+)" data-planet-b="([^"]+)"/g)]
        .map(([, aspect, planetA, planetB]) => `${planetA}|${aspect}|${planetB}`)
        .sort();
    const namesOf = (chart: BirthChart): Record<string, string> => ({
      ...Object.fromEntries(Object.entries(chart.planets).map(([key, value]) => [key, value.name])),
      ascendant: "Ascendant",
      mc: "MC",
    });

    it("draws only aspects between the two charts: by default the library's majors, angles included", () => {
      const { a, b } = charts();
      const svg = generateSynastryWheelSvg(a, b);
      const namesA = namesOf(a);
      const namesB = namesOf(b);
      const expected = getSynastryFromCharts(a, b, { aspectSpecs: [...ASTRO_WHEEL_MAJOR_ASPECT_SPECS] }).aspects
        .map((edge) => `${namesA[edge.planetA]}|${edge.aspect}|${namesB[edge.planetB]}`)
        .sort();

      expect(expected.some((edge) => edge.includes("Ascendant") || edge.includes("|MC"))).toBe(true);
      expect(drawnAspects(svg)).toEqual(expected);
      expect(svg).not.toContain(`data-aspect-group="birth"`);
    });

    it("drops the ascendant and MC aspects with angles: false", () => {
      const { a, b } = charts();
      const svg = generateSynastryWheelSvg(a, b, { aspects: { angles: false } });
      const drawn = drawnAspects(svg);

      expect(drawn.length).toBeGreaterThan(0);
      expect(drawn.some((edge) => edge.includes("Ascendant") || edge.includes("MC"))).toBe(false);
    });

    it("keeps one node and one Lilith by default, in points and aspects alike", () => {
      const { a, b } = charts();
      for (const chart of [a, b]) {
        const meanNode = chart.planets["mean node"];
        chart.planets["true node"] = planet(meanNode.id, "True Node", meanNode.longitude + 1, 12);
      }
      const svg = generateSynastryWheelSvg(a, b, { aspects: { aspectSpecs: [...ASTRO_WHEEL_MAJOR_ASPECT_SPECS] } });
      const both = generateSynastryWheelSvg(a, b, { points: { nodeAndLilith: "both" } });
      const trueOnly = generateSynastryWheelSvg(a, b, { points: { nodeAndLilith: "true" } });

      expect(svg).toContain(`data-point-name="Mean Node"`);
      expect(svg).not.toContain(`data-point-name="True Node"`);
      expect(svg).not.toContain(`="True Node"`);
      expect(both).toContain(`data-point-name="True Node"`);
      expect(both).toContain(`data-point-name="Mean Node"`);
      expect(trueOnly).toContain(`data-point-name="True Node"`);
      expect(trueOnly).not.toContain(`data-point-name="Mean Node"`);
    });

    it("matches getSynastryFromCharts when given its specs, angles included", () => {
      const { a, b } = charts();
      const specs = [{ name: "conjunction", angle: 0, orb: 8 }, { name: "square", angle: 90, orb: 6 }] as const;
      const svg = generateSynastryWheelSvg(a, b, { aspects: { aspectSpecs: specs } });
      const expected = getSynastryFromCharts(a, b, { aspectSpecs: [...specs] }).aspects;
      const fromEdges = generateSynastryWheelSvg(a, b, { aspects: { edges: expected } });

      expect(svg.match(/data-aspect-group="synastry" data-aspect=/g)?.length).toBe(expected.length);
      expect(fromEdges.match(/data-aspect-group="synastry" data-aspect=/g)?.length).toBe(expected.length);
      if (expected.some((edge) => edge.planetA === "ascendant" || edge.planetB === "ascendant")) {
        expect(svg).toContain(`="Ascendant"`);
      }
    });
  });

  describe("transit wheel", () => {
    // Transit rings on a 600 viewBox: outer 288; transit 22, zodiac 13, natal 25, aspects 40.
    const radius = (parts: number) => 288 - (288 * parts) / 100;
    const outer = radius(0);
    const zodiacOuter = radius(22);
    const zodiacInner = radius(35);
    const aspectRadius = radius(60);
    const polar = (x: string | number, y: string | number) => {
      const dx = Number(x) - 300;
      const dy = Number(y) - 300;
      return { r: Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI };
    };
    const angleDelta = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
    const charts = () => {
      const natal = sampleBirthChart();
      const transit = shiftedChart(sampleBirthChart(), 25);
      transit.planets.saturn = { ...transit.planets.saturn, longitudeSpeed: -0.03 };
      return { natal, transit };
    };
    const blocks = (svg: string) => svg.split(`<g class="astro-wheel-point" `).slice(1);

    it("draws natal points inside the zodiac and transit points outside it, with compact positions", () => {
      const { natal, transit } = charts();
      const svg = generateTransitWheelSvg(natal, transit, { background: "#fff" });
      const natalPoints = [...svg.matchAll(/<g class="astro-wheel-point" data-point="[^"]+" data-chart="natal"/g)];
      const transitPoints = [...svg.matchAll(/<g class="astro-wheel-point" data-point="[^"]+" data-chart="transit"/g)];

      expect(svg).toContain(`data-wheel-layout="transit"`);
      expect(svg).not.toContain("NaN");
      expect(svg).not.toContain("undefined");
      expect(svg).not.toMatch(/<[^>]*\sclass="[^"]*"[^>]*\sclass="/);
      // Planets, Pars Fortunae and the vertex of each chart.
      expect(natalPoints).toHaveLength(Object.keys(natal.planets).length + 2);
      expect(transitPoints).toHaveLength(Object.keys(transit.planets).length + 2);
      expect(svg).toContain(`<title>Saturn in Capricorn 10°00'</title>`);
      expect(svg).toContain(`<title>Saturn in Aquarius 5°00' R</title>`);
      // Every point carries its degree and minutes; no sign row (the zodiac beside it shows the sign).
      for (const block of blocks(svg)) {
        expect(block).toContain(`data-position-rail="degree"`);
        expect(block).toContain(`data-position-rail="minutes"`);
        expect(block).not.toContain(`data-position-rail="sign"`);
      }
    });

    it("keeps both charts' house cusps exact and inside their own rings", () => {
      const { natal, transit } = charts();
      const svg = generateTransitWheelSvg(natal, transit);
      const ascendant = natal.houses.ascendant.longitude;
      for (const [chartId, chart, r1, r2] of [["natal", natal, aspectRadius, zodiacInner], ["transit", transit, zodiacOuter, outer]] as const) {
        const cusps = [...svg.matchAll(new RegExp(`<line data-chart="${chartId}" data-house-cusp="(\\d+)" x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)"`, "g"))];
        expect(cusps).toHaveLength(12);
        for (const [, house, x1, y1, x2, y2] of cusps) {
          const from = polar(x1, y1);
          const to = polar(x2, y2);
          const expected = 180 + ascendant - chart.houses.houses[Number(house) - 1].longitude;
          expect(angleDelta(from.angle, expected)).toBeLessThan(0.2);
          expect(from.r).toBeCloseTo(r1, 0);
          expect(to.r).toBeCloseTo(r2, 0);
        }
      }
    });

    it("ticks each point at its true longitude on the zodiac edge facing it and on the aspect circle", () => {
      const { natal, transit } = charts();
      const svg = generateTransitWheelSvg(natal, transit);
      const ascendant = natal.houses.ascendant.longitude;

      expect(blocks(svg).length).toBeGreaterThan(20);
      for (const block of blocks(svg)) {
        const longitude = Number(block.match(/data-longitude="([-\d.]+)"/)![1]);
        const chartId = block.match(/data-chart="(natal|transit)"/)![1];
        const tick = (className: string) => {
          const match = block.match(new RegExp(`<line x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)" class="${className} `));
          if (!match) throw new Error(`${className} missing`);
          return { from: polar(match[1], match[2]), to: polar(match[3], match[4]) };
        };
        const edge = tick("astro-wheel-point-tick");
        const inner = tick("astro-wheel-point-tick astro-wheel-point-tick-inner");
        for (const line of [edge, inner]) {
          expect(angleDelta(line.from.angle, 180 + ascendant - longitude)).toBeLessThan(0.1);
        }
        expect(block).not.toContain("astro-wheel-point-tick-boundary");
        // Natal ticks hang inward from the zodiac's inner edge, transit ticks outward from its outer edge.
        if (chartId === "natal") {
          expect(edge.from.r).toBeCloseTo(zodiacInner, 0);
          expect(edge.to.r).toBeLessThan(edge.from.r);
        } else {
          expect(edge.from.r).toBeCloseTo(zodiacOuter, 0);
          expect(edge.to.r).toBeGreaterThan(edge.from.r);
        }
        expect(inner.from.r).toBeCloseTo(aspectRadius, 0);
      }
    });

    it("keeps displaced glyphs and their positions in their own ring and within the displacement cap", () => {
      const { natal, transit } = charts();
      for (const key of ["moon", "mercury", "venus", "mars", "jupiter"] as const) {
        transit.planets[key] = planet(transit.planets[key].id, transit.planets[key].name, 100, 4);
      }
      const ascendant = natal.houses.ascendant.longitude;
      const svg = generateTransitWheelSvg(natal, transit, { layout: { maxPointDisplacementDegrees: 15 } });

      for (const block of blocks(svg)) {
        const longitude = Number(block.match(/data-longitude="([-\d.]+)"/)![1]);
        const chartId = block.match(/data-chart="(natal|transit)"/)![1];
        const [r1, r2] = chartId === "natal" ? [aspectRadius, zodiacInner] : [zodiacOuter, outer];
        const glyph = block.match(/class="astro-wheel-point-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\)/)!;
        const position = polar(glyph[1], glyph[2]);
        expect(angleDelta(position.angle, 180 + ascendant - longitude)).toBeLessThanOrEqual(15.01);
        for (const [, x, y] of block.matchAll(/class="astro-wheel-position-rail-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\)/g)) {
          const label = polar(x, y);
          expect(label.r).toBeGreaterThan(r1);
          expect(label.r).toBeLessThan(r2);
        }
        expect(position.r).toBeGreaterThan(r1);
        expect(position.r).toBeLessThan(r2);
      }
    });

    it("spaces degree and minutes for their angle, so sideways rows near the horizon do not touch", () => {
      const { natal, transit } = charts();
      const svg = generateTransitWheelSvg(natal, transit);
      const label = (block: string, rail: string) => {
        const match = block.match(new RegExp(`data-position-rail="${rail}" transform="translate\\(([-\\d.]+) ([-\\d.]+)\\)"[^>]*>\\s*<text[^>]+font-size="([\\d.]+)"[^>]*>([^<]+)<`))!;
        return { ...polar(match[1], match[2]), fontSize: Number(match[3]), text: match[4] };
      };
      let sideways = 0;
      for (const block of blocks(svg)) {
        const degree = label(block, "degree");
        const minutes = label(block, "minutes");
        const cos = Math.abs(Math.cos((degree.angle * Math.PI) / 180));
        // Half of each row's extent along the column, with the renderer's text width estimate.
        const halfExtents = [degree, minutes].reduce(
          (sum, row) => sum + (cos * row.text.length * row.fontSize * 0.56 + (1 - cos) * row.fontSize) / 2,
          0
        );
        expect(Math.abs(degree.r - minutes.r)).toBeGreaterThan(halfExtents);
        if (cos > 0.9) sideways++;
      }
      expect(sideways).toBeGreaterThan(2);
    });

    const drawnAspects = (svg: string) =>
      [...svg.matchAll(/<line data-aspect-group="transit" data-aspect="([a-z]+)" data-planet-a="([^"]+)" data-planet-b="([^"]+)"/g)]
        .map(([, aspect, planetA, planetB]) => `${planetA}|${aspect}|${planetB}`)
        .sort();
    const namesOf = (chart: BirthChart): Record<string, string> => ({
      ...Object.fromEntries(Object.entries(chart.planets).map(([key, value]) => [key, value.name])),
      ascendant: "Ascendant",
      mc: "MC",
    });
    // What getTransitChartFromChart computes: transit planets against natal planets and angles held still.
    const libraryEdges = (natal: BirthChart, transit: BirthChart, specs: readonly AspectSpec[]) =>
      computeTransitAspects(
        transit.planets,
        Object.fromEntries(Object.entries({
          ...natal.planets,
          ascendant: natal.houses.ascendant,
          mc: natal.houses.mc,
        }).map(([key, value]) => [key, { longitude: value.longitude, longitudeSpeed: 0 }])),
        [...specs]
      );

    it("draws only transit-to-natal aspects: by default the library's majors, natal angles included", () => {
      const { natal, transit } = charts();
      const svg = generateTransitWheelSvg(natal, transit);
      const namesT = namesOf(transit);
      const namesN = namesOf(natal);
      const expected = libraryEdges(natal, transit, ASTRO_WHEEL_MAJOR_ASPECT_SPECS)
        .map((edge) => `${namesT[edge.planetA]}|${edge.aspect}|${namesN[edge.planetB]}`)
        .sort();

      expect(expected.some((edge) => edge.endsWith("|Ascendant") || edge.endsWith("|MC"))).toBe(true);
      expect(drawnAspects(svg)).toEqual(expected);
      expect(svg).toMatch(/<title>Transit [A-Za-z ]+ [a-z]+ Natal [A-Za-z ]+ \(orb \d+°\d\d'\)<\/title>/);
      expect(svg).not.toContain(`data-aspect-group="birth"`);
      expect(svg).not.toContain(`data-aspect-group="synastry"`);
    });

    it("takes edges as given and drops the natal angles with angles: false", () => {
      const { natal, transit } = charts();
      const specs = [{ name: "conjunction", angle: 0, orb: 8 }, { name: "square", angle: 90, orb: 6 }] as const;
      const edges = libraryEdges(natal, transit, specs);
      const fromEdges = generateTransitWheelSvg(natal, transit, { aspects: { edges } });
      const noAngles = drawnAspects(generateTransitWheelSvg(natal, transit, { aspects: { angles: false } }));

      expect(fromEdges.match(/data-aspect-group="transit" data-aspect=/g)?.length).toBe(edges.length);
      expect(noAngles.length).toBeGreaterThan(0);
      expect(noAngles.some((edge) => edge.endsWith("|Ascendant") || edge.endsWith("|MC"))).toBe(false);
    });

    it("keeps coordinates finite and inside a small viewBox", () => {
      const { natal, transit } = charts();
      const svg = generateTransitWheelSvg(natal, transit, { viewBox: { minX: 0, minY: 0, width: 240, height: 240 } });
      const positions = [...svg.matchAll(/class="astro-wheel-point-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\)/g)];

      expect(svg).not.toContain("NaN");
      expect(positions.length).toBeGreaterThan(20);
      for (const [, x, y] of positions) {
        for (const value of [Number(x), Number(y)]) {
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(240);
        }
      }
    });
  });

  it("keeps small viewBox SVG coordinates finite and within the viewBox", () => {
    const chart = sampleBirthChart();
    const svg = generateAstroWheelSvg(chart, {
      viewBox: { minX: 0, minY: 0, width: 220, height: 220 },
      width: 220,
      height: 220,
    });
    const pointPositions = [...svg.matchAll(/class="astro-wheel-point-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\)/g)]
      .map((match) => ({ x: Number(match[1]), y: Number(match[2]) }));
    const anglePositions = [...svg.matchAll(/class="astro-wheel-angle-glyph-label"[^>]+transform="translate\(([-\d.]+) ([-\d.]+)\)/g)]
      .map((match) => ({ x: Number(match[1]), y: Number(match[2]) }));

    expect(svg).toContain(`viewBox="0 0 220 220"`);
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("undefined");
    expect(pointPositions.length).toBeGreaterThan(8);
    expect(anglePositions).toHaveLength(4);
    for (const position of [...pointPositions, ...anglePositions]) {
      expect(position.x).toBeGreaterThanOrEqual(0);
      expect(position.x).toBeLessThanOrEqual(220);
      expect(position.y).toBeGreaterThanOrEqual(0);
      expect(position.y).toBeLessThanOrEqual(220);
    }
  });

  it("renders aspect-heavy charts from true positions without leaking old layout layers", () => {
    const chart = sampleBirthChart();
    chart.aspects = Object.entries(chart.planets).flatMap(([planetA, a], index, entries) =>
      entries.slice(index + 1).map(([planetB, b]) => ({
        planetA,
        planetB,
        longitudeA: a.longitude,
        longitudeB: b.longitude,
        aspect: "conjunction" as const,
        aspectAngle: 0,
        delta: 0,
        orb: 1,
      }))
    );

    const svg = generateAstroWheelSvg(chart, {
      aspects: {
        edges: chart.aspects,
      },
    });

    expect(svg.match(/data-aspect-group="birth"/g)?.length).toBe(chart.aspects.length + 1);
    expect(svg).not.toContain(`data-aspect-group="transit"`);
    expect(svg).not.toContain(`data-point-group="transit"`);
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("undefined");
  });

  it("exports planet glyph primitives for all standard planets and points", () => {
    const expected: (keyof typeof PLANET_GLYPH_PRIMITIVES)[] = [
      "sun", "moon", "mercury", "venus", "mars",
      "jupiter", "saturn", "uranus", "neptune", "pluto",
      "chiron", "south node",
    ];

    for (const key of expected) {
      const primitives = PLANET_GLYPH_PRIMITIVES[key];
      expect(primitives.length).toBeGreaterThan(0);
      for (const p of primitives) {
        expect(["path", "circle", "line", "polyline", "text", "raw"]).toContain(p.kind);
      }
    }
  });

  it("exports aspect glyph primitives for all standard aspects", () => {
    const expected: (keyof typeof ASPECT_GLYPH_PRIMITIVES)[] = [
      "conjunction", "opposition", "square", "trine", "sextile",
      "semisquare", "sesquisquare", "inconjunct", "semisextile",
      "quintile", "biquintile", "parallel", "contraparallel",
    ];

    for (const key of expected) {
      const primitives = ASPECT_GLYPH_PRIMITIVES[key];
      expect(primitives.length).toBeGreaterThan(0);
    }
  });

  it("generates a standalone glyph SVG from any primitive set", () => {
    const svg = generateGlyphSvg(PLANET_GLYPH_PRIMITIVES.sun, {
      size: 64,
      color: "#333",
    });

    expect(svg).toContain(`<svg xmlns="http://www.w3.org/2000/svg"`);
    expect(svg).toContain(`width="64"`);
    expect(svg).toContain(`height="64"`);
    expect(svg).toContain(`stroke="#333"`);
    expect(svg).toContain(`currentColor`);
    expect(svg).not.toContain("NaN");
    expect(svg).not.toContain("undefined");
    expect(svg.endsWith("</svg>")).toBe(true);
  });

  it("exports reusable astrology glyph definitions and aliases", () => {
    expect(ZODIAC_GLYPHS.Aries.primitives.length).toBeGreaterThan(0);
    expect(PLANET_GLYPHS.sun.primitives).toBe(PLANET_GLYPH_PRIMITIVES.sun);
    expect(ASPECT_GLYPHS.semisextile.primitives.length).toBeGreaterThan(0);
    expect(ANGLE_GLYPHS.asc.primitives.length).toBeGreaterThan(0);
    expect(generateAstroGlyphSvg("asc")).toContain("AC");
    expect(getAstroGlyph("wheel-of-fortune")).toBe(PLANET_GLYPHS["pars fortunae"]);
    expect(getAstroGlyph("quincunx")).toBe(ASPECT_GLYPHS.inconjunct);
    expect(listAstroGlyphs("aspect").some((glyph) => glyph.key === "inconjunct")).toBe(true);
  });

  it("generates standalone SVGs from exported glyph definitions", () => {
    const svg = generateAstroGlyphSvg("asc", { size: 40, color: "#b1468d" });

    expect(svg).toContain(`data-astro-glyph="asc"`);
    expect(svg).toContain(`data-astro-glyph-category="angle"`);
    expect(svg).toContain(`AC`);
    expect(svg).toContain(`#b1468d`);
    expect(svg).not.toContain("undefined");
  });

  it("renders every planet and aspect glyph to valid SVG without NaN or undefined", () => {
    for (const [key, prims] of Object.entries(PLANET_GLYPH_PRIMITIVES)) {
      const svg = generateGlyphSvg(prims);
      expect(svg, `planet glyph "${key}"`).not.toContain("NaN");
      expect(svg, `planet glyph "${key}"`).not.toContain("undefined");
      expect(svg, `planet glyph "${key}"`).toContain("<svg");
    }

    for (const [key, prims] of Object.entries(ASPECT_GLYPH_PRIMITIVES)) {
      const svg = generateGlyphSvg(prims);
      expect(svg, `aspect glyph "${key}"`).not.toContain("NaN");
      expect(svg, `aspect glyph "${key}"`).not.toContain("undefined");
      expect(svg, `aspect glyph "${key}"`).toContain("<svg");
    }
  });
});

function pointLabel(svg: string, pointKey: string): string {
  return svg.match(new RegExp(`<g class="astro-wheel-point-label"[^>]+data-point-key="${pointKey}"[^>]+>`))?.[0] ?? "";
}

function pointLabelPosition(label: string): { x: number; y: number } {
  const match = label.match(/transform="translate\(([-\d.]+) ([-\d.]+)\)/);
  return {
    x: Number(match?.[1]),
    y: Number(match?.[2]),
  };
}

/** A second synthetic chart: every planet, node, angle and cusp moved by `offset` degrees. */
function shiftedChart(chart: BirthChart, offset: number): BirthChart {
  const move = (position: ZodiacPosition, house: number) =>
    zodiacPosition(signAt(position.longitude + offset), position.longitude + offset, house);
  const houses = chart.houses.houses.map((cusp, index) => move(cusp, index + 1));
  return {
    ...chart,
    planets: Object.fromEntries(
      Object.entries(chart.planets).map(([key, value]) => [key, planet(value.id, value.name, value.longitude + offset, 1)])
    ) as BirthChart["planets"],
    nodes: Object.fromEntries(
      Object.entries(chart.nodes).map(([key, value]) => [key, node(value.id, value.name, value.longitude + offset, 1)])
    ) as BirthChart["nodes"],
    houses: {
      ...chart.houses,
      ascendant: houses[0],
      mc: houses[9],
      dc: houses[6],
      ic: houses[3],
      houses,
      ascmc: chart.houses.ascmc?.vertex ? { vertex: move(chart.houses.ascmc.vertex, 3) } : chart.houses.ascmc,
    },
    aspects: [],
  };
}

function sampleBirthChart(): BirthChart {
  const houseLongitudes = [10, 40, 70, 100, 130, 160, 190, 220, 250, 280, 310, 340];
  const houses = houseLongitudes.map((longitude, index) =>
    zodiacPosition(signAt(longitude), longitude, index + 1)
  );

  return {
    dateUtc: new Date("2024-03-25T16:00:00.000Z"),
    planets: {
      sun: planet(Planet.SUN, "Sun", 10, 1),
      moon: planet(Planet.MOON, "Moon", 190, 7),
      mercury: planet(Planet.MERCURY, "Mercury", 42, 2),
      venus: planet(Planet.VENUS, "Venus", 45, 2),
      mars: planet(Planet.MARS, "Mars", 100, 4),
      jupiter: planet(Planet.JUPITER, "Jupiter", 250, 9),
      saturn: planet(Planet.SATURN, "Saturn", 280, 10),
      chiron: planet(Planet.CHIRON, "Chiron", 315, 11),
      "mean node": planet(Planet.MEAN_NODE, "Mean Node", 340, 12),
    },
    nodes: {
      [VirtualNodes.PARS_FORTUNAE]: node(VirtualNodes.PARS_FORTUNAE, "Pars Fortunae", 155, 5),
    },
    houses: {
      ascendant: houses[0],
      mc: houses[9],
      dc: houses[6],
      ic: houses[3],
      houses,
      ascmc: {
        vertex: zodiacPosition("Gemini", 75, 3),
      },
    },
    aspects: [
      {
        planetA: "sun",
        planetB: "moon",
        longitudeA: 10,
        longitudeB: 190,
        aspect: "opposition",
        aspectAngle: 180,
        delta: 180,
        orb: 0,
      },
    ],
    sect: "diurnal",
  };
}

function planet(
  id: Planet,
  name: string,
  longitude: number,
  house: number
): HydratedPlanet {
  return {
    id,
    name,
    longitude,
    latitude: 0,
    distance: 1,
    zodiacPosition: zodiacPosition(signAt(longitude), longitude, house),
  };
}

function node(
  id: VirtualNodes,
  name: string,
  longitude: number,
  house: number
): HydratedNode {
  return {
    id,
    name,
    ...zodiacPosition(signAt(longitude), longitude, house),
  };
}

function zodiacPosition(
  sign: AstroWheelZodiacSign,
  longitude: number,
  house: number
): ZodiacPosition {
  const decimalDegrees = longitude % 30;
  return {
    sign,
    decimalDegrees,
    traditionalFormat: `${Math.floor(decimalDegrees)}°00'`,
    decimal: `${decimalDegrees.toFixed(2)}°`,
    longitude,
    house,
  };
}

function signAt(longitude: number): AstroWheelZodiacSign {
  const signs: AstroWheelZodiacSign[] = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces",
  ];
  return signs[Math.floor((((longitude % 360) + 360) % 360) / 30)];
}

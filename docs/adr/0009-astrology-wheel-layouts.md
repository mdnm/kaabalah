---
status: accepted
supersedes:
  - multi-chart scope of ADR-0004
---

# Astrology wheel layouts

ADR-0004 kept the built-in astrology wheel single-chart and sent transit and synastry wheels outside the library. That rule came from an attempt that looked bad: extra point rings were pushed outside the house ring with labels that collided. The idea itself was sound. The geometry was wrong. A reference biwheel (a public synastry chart SVG) shows a layout that reads well, and its geometry is what this ADR fixes.

The wheel stays a static SVG renderer. It still exposes no public layout model, and it is not a general multi-chart composer: it offers exactly three layouts.

## Decision

Three layouts, each with fixed geometry:

- **Natal** (`generateAstroWheelSvg`): zodiac band, planet band, aspects in the centre. Planets are drawn as a radial column read toward the centre by default, or glyph-first on request (glyph, degree, element-coloured sign, minutes). When columns crowd, the whole column moves sideways in zodiac order, within the existing displacement cap. True-position ticks sit on the zodiac's inner edge and on the aspect circle.
- **Synastry** (`generateSynastryWheelSvg(chartA, chartB)`): oriented by A's ascendant. A's ring sits inside B's ring, each with its own house cusps, ASC/MC axes and colour. Each planet is ticked at its true longitude on the zodiac edge, on the ring side facing the other chart and on the aspect circle, so glyphs need no leaders. The centre shows only aspects between the two charts, from the library's `computeSynastryAspects` (as `getSynastryFromCharts` computes them): by default the five majors between the drawn points and each chart's ascendant and MC (`aspects.angles: false` drops the angles); `aspectSpecs` or `edges` change the set. All wheels draw one lunar node and one Lilith by default, the mean ones, as the semantic Tree overlays do (`points.nodeAndLilith`). `src/astrology/aspects.ts` takes its angle helper from the WASM wrapper's pure source module, so `kaabalah/visual` can use it without loading the ephemeris runtime.
- **Transit** (`generateTransitWheelSvg(natal, transit)`, both `BirthChart`s, the transit one for the transit moment and place so its house cusps exist): the natal chart sits inside the zodiac and the transit planets, house cusps and axes in a ring outside it. Both rings read away from the zodiac: tick, glyph, degree, minutes (no sign row; the zodiac beside the tick shows it), with house numbers and axis labels on the far edge, each axis label beside its axis on the side clear of planets. The centre shows transit-to-natal aspects from the library's `computeTransitAspects`, as `getTransitChartFromChart` computes them: majors from the transit planets to the natal planets, ascendant and MC.

Shared by all three:

- **Theme**: colours are written twice. Presentation attributes carry the active theme's colour, so renderers without CSS variables (librsvg, editors) draw the wheel correctly. Classes driven by CSS variables let a browser switch to dark with a `dark` class on the SVG or any ancestor, or follow `prefers-color-scheme` with `theme: "auto"`. Each wheel's variables live in its root `style`, so two wheels with different palettes can share a page.
- **Zodiac band**: `palette.zodiacBand` is `"filled"` (sign segments in element colours) or `"neutral"` (plain band, element-coloured sign glyphs, grey 1° ticks, sign boundaries across the band). Both bands hang their ticks from the outer edge, put the angle degrees just outside the band and break the house cusps across it.
- **Aspect lines**: width shows tightness (thick within 1° by default, normal, dotted past 75% of the orb limit). Hard aspects are red, soft blue, minor teal; every colour stays overridable.
- **Tooltips**: each planet is one `<g data-point data-chart>` holding its tick, glyph and a `<title>` such as "Moon in Aries 13°58'". Aspect lines carry a `<title>` with the orb.

## Considered Options

- **Keep ADR-0004's single-chart rule** — callers would rebuild biwheels from scratch, repeating the layout mistakes the library has already paid for.
- **A general layer API (`pointGroups`, `aspectGroups`, arbitrary radii)** — the previous attempt. It made every caller a layout designer and produced the collisions that got it removed.
- **Three fixed layouts** — callers choose a layout, not a geometry; the library owns spacing and collision rules for each.

## Consequences

- `CONTEXT.md` and the visual docs say the wheel offers natal, synastry and transit layouts, not "render comparison layers outside".
- The internal point and aspect groups stay internal. The new layouts use them, but their shape is not public API.
- Tests keep checking SVG invariants for every layout: no `NaN`, exact house cusps, ticks and aspect endpoints at true longitudes, glyph displacement within its cap, and both charts' points present in the biwheels.
- Docs SVGs come from fixed generic dates, never from real people's charts.

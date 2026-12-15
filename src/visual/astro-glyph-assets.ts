import type {
  AstroGlyphPrimitive,
  AstroWheelAspectGlyphKey,
  AstroWheelPlanetGlyphKey,
  AstroWheelZodiacSign,
} from "./astro-glyph-types";

const rawGlyph = (markup: string): readonly AstroGlyphPrimitive[] => [
  { kind: "raw", markup },
];

export const GLYPH_FILL = "var(--astro-glyph-fill, #fff)";

/**
 * Every planet, sign and aspect glyph: stroked paths on a 100-unit grid centred on the
 * origin, all in one weight (`GLYPH_STROKE_WIDTH`) with round caps and joins, sized to fill
 * about the same box. Closed shapes fill with `GLYPH_FILL` so lines behind them do not show
 * through. The angle and retrograde marks stay text.
 */
export const GLYPH_STROKE_WIDTH = 11;

const strokedGlyph = (markup: string): readonly AstroGlyphPrimitive[] =>
  rawGlyph(
    `<g transform="scale(0.01)" fill="none" stroke="currentColor" stroke-width="${GLYPH_STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round">${markup}</g>`
  );

const SOURCE_POINT_TEXT_GLYPH = (text: string): readonly AstroGlyphPrimitive[] =>
  rawGlyph(
    `<g transform="scale(0.01)"><text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-family="Arial Narrow, Liberation Sans Narrow, Arial, Helvetica, sans-serif" font-size="90" font-weight="600" fill="currentColor" stroke="none">${text}</text></g>`
  );

export const SOURCE_ZODIAC_GLYPH_PRIMITIVES = {
  "Aries": strokedGlyph(`<path d="M0,44 C0,14 -2,-16 -11,-30 C-17,-39 -27,-43 -35,-38 C-43,-33 -42,-21 -34,-18 M0,44 C0,14 2,-16 11,-30 C17,-39 27,-43 35,-38 C43,-33 42,-21 34,-18"/>`),
  "Taurus": strokedGlyph(`<path d="M-40,-40 C-34,-18 -20,-10 0,-10 C20,-10 34,-18 40,-40"/><circle cx="0" cy="15" r="25" fill="${GLYPH_FILL}"/>`),
  "Gemini": strokedGlyph(`<path d="M-34,-40 C-12,-32 12,-32 34,-40 M-34,40 C-12,32 12,32 34,40 M-14,-34 L-14,34 M14,-34 L14,34"/>`),
  "Cancer": strokedGlyph(`<path d="M-22,-26 C-2,-40 30,-36 40,-18 M22,26 C2,40 -30,36 -40,18"/><circle cx="-22" cy="-14" r="12" fill="${GLYPH_FILL}"/><circle cx="22" cy="14" r="12" fill="${GLYPH_FILL}"/>`),
  "Leo": strokedGlyph(`<circle cx="-24" cy="16" r="13" fill="${GLYPH_FILL}"/><path d="M-14,7 C-22,-14 -14,-40 8,-40 C28,-40 36,-22 28,-6 C20,10 13,22 17,34 C21,44 33,44 39,36"/>`),
  "Virgo": strokedGlyph(`<path d="M-44,-30 C-38,-37 -32,-33 -32,-24 L-32,34 M-32,-18 C-32,-36 -12,-36 -12,-18 L-12,34 M-12,-18 C-12,-36 8,-36 8,-18 L8,14 C8,30 18,40 30,36 C40,32 40,16 30,12 C20,8 12,22 10,44"/>`),
  "Libra": strokedGlyph(`<path d="M-42,36 L42,36 M-42,16 L-16,16 C-26,4 -26,-14 -14,-26 C-6,-34 6,-34 14,-26 C26,-14 26,4 16,16 L42,16"/>`),
  "Scorpio": strokedGlyph(`<path d="M-44,-30 C-38,-37 -32,-33 -32,-24 L-32,30 M-32,-18 C-32,-36 -12,-36 -12,-18 L-12,30 M-12,-18 C-12,-36 8,-36 8,-18 L8,22 C8,30 14,34 22,34 L40,34 M32,26 L40,34 L32,42"/>`),
  "Sagittarius": strokedGlyph(`<path d="M-38,40 L36,-34 M8,-36 L38,-36 L38,-6 M-24,-2 L0,22"/>`),
  "Capricorn": strokedGlyph(`<path d="M-43,-31 C-37,-38 -30,-34 -27,-23 L-18,22 L-8,-22 C-5,-34 8,-35 10,-22 L10,18 C10,32 17,40 27,40 C36,40 42,33 42,25 C42,17 36,11 28,11 C20,11 14,17 12,25 C9,37 1,44 -11,44"/>`),
  "Aquarius": strokedGlyph(`<path d="M-40,-6 L-27,-20 L-13,-6 L0,-20 L13,-6 L27,-20 L40,-6 M-40,22 L-27,8 L-13,22 L0,8 L13,22 L27,8 L40,22"/>`),
  "Pisces": strokedGlyph(`<path d="M-34,-40 C-14,-22 -14,22 -34,40 M34,-40 C14,-22 14,22 34,40 M-26,0 L26,0"/>`),
} satisfies Record<AstroWheelZodiacSign, readonly AstroGlyphPrimitive[]>;

export const SOURCE_PLANET_GLYPH_PRIMITIVES = {
  "sun": strokedGlyph(
    `<circle cx="0" cy="0" r="37" fill="${GLYPH_FILL}"/><circle cx="0" cy="0" r="9" fill="currentColor" stroke="none"/>`
  ),

  "moon": strokedGlyph(
    `<path d="M-20,-42 C10,-38 27,-18 27,0 C27,18 10,38 -20,42 C-4,28 2,14 2,0 C2,-14 -4,-28 -20,-42 Z" fill="${GLYPH_FILL}"/>`
  ),

  "mercury": strokedGlyph(`<path d="M-20,-42 C-16,-29 16,-29 20,-42"/><circle cx="0" cy="-5" r="18" fill="${GLYPH_FILL}"/><path d="M0,13 L0,45 M-14,31 L14,31"/>`),

  "venus": strokedGlyph(`<circle cx="0" cy="-15" r="23" fill="${GLYPH_FILL}"/><path d="M0,8 L0,45 M-15,28 L15,28"/>`),

  "mars": strokedGlyph(`<circle cx="-10" cy="10" r="23" fill="${GLYPH_FILL}"/><path d="M7,-7 L36,-36 M16,-38 L38,-38 L38,-16"/>`),

  "jupiter": strokedGlyph(`<path d="M-32,-27 C-28,-42 -6,-45 -6,-28 C-6,-14 -20,0 -34,14 L34,14 M18,-44 L18,44"/>`),

  "saturn": strokedGlyph(`<path d="M-14,-44 L-14,24 M-30,-30 L2,-30 M-14,2 C-12,-14 26,-18 26,4 C26,18 10,24 10,36 C10,46 20,47 28,40"/>`),

  "uranus": strokedGlyph(`<path d="M-30,-42 L-30,6 M30,-42 L30,6 M-30,-18 L30,-18 M0,-42 L0,22"/><circle cx="0" cy="33" r="11" fill="${GLYPH_FILL}"/>`),

  "neptune": strokedGlyph(`<path d="M-32,-38 C-32,-6 -18,6 0,6 C18,6 32,-6 32,-38 M0,-44 L0,44 M-16,28 L16,28"/>`),

  "pluto": strokedGlyph(`<path d="M-32,-40 C-32,-4 32,-4 32,-40"/><circle cx="0" cy="-28" r="11" fill="${GLYPH_FILL}"/><path d="M0,-13 L0,44 M-16,27 L16,27"/>`),

  "earth": strokedGlyph(`<circle cx="0" cy="0" r="37" fill="${GLYPH_FILL}"/><path d="M-37,0 L37,0 M0,-37 L0,37"/>`),

  "chiron": strokedGlyph(
    `<circle cx="-6" cy="28" r="15" fill="${GLYPH_FILL}"/><path d="M-6,13 L-6,-45 M-6,-18 L22,-45 M-6,-18 L22,6"/>`
  ),

  "north node": strokedGlyph(`<path d="M-30,20 C-40,-12 -30,-40 0,-40 C30,-40 40,-12 30,20"/><circle cx="-30" cy="31" r="10" fill="${GLYPH_FILL}"/><circle cx="30" cy="31" r="10" fill="${GLYPH_FILL}"/>`),

  "south node": strokedGlyph(`<path d="M-30,-20 C-40,12 -30,40 0,40 C30,40 40,12 30,-20"/><circle cx="-30" cy="-31" r="10" fill="${GLYPH_FILL}"/><circle cx="30" cy="-31" r="10" fill="${GLYPH_FILL}"/>`),

  "lilith": strokedGlyph(`<path d="M14,-45 C-10,-42 -24,-28 -24,-13 C-24,2 -10,15 14,18 C0,8 -10,-2 -10,-13 C-10,-24 0,-36 14,-45 Z" fill="currentColor"/><path d="M-10,17 L-10,45 M-22,33 L2,33"/>`),

  "pars fortunae": strokedGlyph(`<circle cx="0" cy="0" r="37" fill="${GLYPH_FILL}"/><path d="M-26,-26 L26,26 M26,-26 L-26,26"/>`),

  "ascendant": SOURCE_POINT_TEXT_GLYPH("AC"),
  "midheaven": SOURCE_POINT_TEXT_GLYPH("MC"),
  "descendant": SOURCE_POINT_TEXT_GLYPH("DC"),
  "nadir": SOURCE_POINT_TEXT_GLYPH("IC"),
  "vertex": SOURCE_POINT_TEXT_GLYPH("Vx"),
  "retrograde": SOURCE_POINT_TEXT_GLYPH("Rx"),
} satisfies Record<AstroWheelPlanetGlyphKey, readonly AstroGlyphPrimitive[]>;

export const SOURCE_ASPECT_GLYPH_PRIMITIVES = {
  "conjunction": strokedGlyph(`<circle cx="-18" cy="22" r="14"/><path d="M-8,12 L30,-40"/>`),
  "opposition": strokedGlyph(`<circle cx="-26" cy="26" r="12"/><circle cx="26" cy="-26" r="12"/><path d="M-17,17 L17,-17"/>`),
  "square": strokedGlyph(`<rect x="-32" y="-32" width="64" height="64"/>`),
  "trine": strokedGlyph(`<path d="M0,-36 L36,32 L-36,32 Z"/>`),
  "sextile": strokedGlyph(`<path d="M0,-38 L0,38 M-33,-19 L33,19 M33,-19 L-33,19"/>`),
  "semisquare": strokedGlyph(`<path d="M-32,34 L8,34 L32,-34"/>`),
  "sesquisquare": strokedGlyph(`<path d="M-30,-34 L30,-34 L30,20 L-30,20 Z M0,20 L0,42 L30,42"/>`),
  "semisextile": strokedGlyph(`<path d="M-34,34 L34,34 M-24,-32 L0,28 L24,-32"/>`),
  "inconjunct": strokedGlyph(`<path d="M-34,-32 L34,-32 M-24,-26 L-8,36 M24,-26 L8,36"/>`),
  "quintile": strokedGlyph(`<circle cx="0" cy="-4" r="31"/><path d="M8,14 L32,40"/>`),
  "biquintile": strokedGlyph(`<path d="M-42,-38 L-42,22"/><circle cx="-30" cy="10" r="12"/><circle cx="16" cy="-4" r="24"/><path d="M22,12 L40,34"/>`),
  "parallel": strokedGlyph(`<path d="M-14,-40 L-14,40 M14,-40 L14,40"/>`),
  "contraparallel": strokedGlyph(`<path d="M-14,-40 L-14,40 M14,-40 L14,40 M-34,0 L34,0"/>`),
} satisfies Record<AstroWheelAspectGlyphKey, readonly AstroGlyphPrimitive[]>;
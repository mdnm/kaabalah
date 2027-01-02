# Changelog

## 8.17.0 - 2027-01-02

- `sunOrigin` is optional and defaults to `"birth"` in `calculateTimeLagnas`, `getTimeLagnas`, `getYogadaChart` and `getJaiminiChart`: the Bhava, Hora and Ghatika lagnas advance from the Sun at the birth moment. `astrology:jaimini` no longer requires `--sun-origin`. Use `sunOrigin: "sunrise"` (`--sun-origin=sunrise`) to start from the Sun at sunrise. Calls that already pass `sunOrigin` give the same results.
- **Changed results.** The Dhruva nakshatras are anchored on the Galactic Center as it stands in the sky. The earlier anchor was the 1958 origin of galactic coordinates, 43 arcseconds from Sgr A* in right ascension, and it left out the nutation and the annual aberration that the planets' positions include. `DHRUVA_CONSTANTS` has the measured position and proper motion of Sgr A*, and the anchor is now an apparent place of date like the bodies. Nakshatra positions move by up to 87 arcseconds. Between 1950 and 2050 the Moon changes nakshatra in about 1 chart in 1,000 and pada in 4 in 1,000, and Vimshottari dates move by a median of 4 days and at most about 13. Mudda dates and everything else read from Dhruva nakshatras move with them. `getDhruvaOrigin(jd, { constants, tracker })` takes an options object and needs Swiss Ephemeris; `gcRightAscensionOfDate` is the apparent right ascension.
- **Changed results.** Panchavargiya Bala gives a navamsa in an enemy's division 1.25 points by default, a quarter of 5 like its other parts and as Tajika Nilakanthi has it. `navamsaEnemy: 1.5` (`--navamsa-enemy=1.5`) keeps the earlier value.
- **Changed results.** `getJaiminiChart` and `astrology:jaimini` read focal bhavas on the house cusps, projected into each division, instead of whole signs.
- **Changed results.** In the dasha texts, the yogakaraka conditions also accept the planets BPHS 34.19-44 names for the lagna (such as the Moon for Libra).
- **Breaking, changed results.** The Deeptadi avasthas (`getDeeptadiAvastha`, `getAvasthas`, `astrology:avasthas`) are the nine states of BPHS 45.7-9. Debilitation is `khala` (`bhita` is removed) and a great enemy's sign is `dukhita`. `vikala` is the company of Mars, Saturn, Rahu, Ketu or the waning Moon, no longer the Sun. `kopa` is the company of the Sun in the same sign. `states` lists all that apply. Combustion is now `combust`, by the same rule as before, and `shakta` is now `retrograde`. Without a place of birth, retrograde Mercury and Venus are no longer combust.
- **Breaking, changed results.** Chara karakas: with seven, the 5th is the Pitrukaraka (`PiK`) and the Matrukaraka is also the Putrakaraka (`alsoKaraka`); it was labelled `PK`. With eight, the lagna is the eighth factor instead of Rahu and the child's karaka is `PuK`. `eighth: "rahu"` in `calculateCharaKarakas`, or the fourth argument of `getKarakasInFrame`, keeps Rahu (BPHS 32.1-2).
- **Breaking, changed results.** `getKarakamsha` always reads the highest of the seven planets. `astrology:varga` drops `--karaka-scheme`, and `--house-system`, which had no effect.
- `astrology:varga --cusps=campanus|sripati` adds the twelve bhava cusps projected into each varga.
- Added `getLagnaYogas` and `isYogakaraka`; `getYogakarakas` takes placements and reports `placed`. `cuspConjunctions` is optional in `getFocalBhavas`.
- **Breaking.** `readNodes`, `getNodeReadout` and `astrology:nodes` return `halves` and `approach` instead of `sides`. `halves` lists the grahas within 90 degrees of Rahu or of Ketu, those exactly between (`dividing`) and those 60 to 120 degrees from both, where the nodes have little influence (`between`). `approach` lists the grahas each backward-moving node reaches first (the earlier `sides`). Both are read on the rasi in every varga; `readNodes` takes `longitudes` for that.
- Added the bhava readout (`getBhavaReadoutChart`, pure `readBhavas`, `astrology:bhavas`): the bodies joined with each bhava cusp and their distance, the exact aspects on it in virupas, and for each varga the house, dignity and effect of every body and the lord of every cusp. Aspects and conjunctions are read once in the rasi and hold in every varga. `from` counts houses from any bhava cusp.
- Added varga profiles (`getVargaProfile`, `listVargaProfiles`, `getVargaGroup`, `getVargasForMatter`, `astrology:varga --profiles`): what each of the sixteen vargas is for, its element group and the bhavas and karakas to read first, in English and Portuguese.
- Added `getVargaAngularity` (`angular` in `astrology:varga`), the grahas in the angles of each varga, and `getCombinedVargaPortion`, the 150 portions the sixteen vargas cut a sign into.
- Added `getDignityValue`: whether a dignity supports, maintains or disrupts what the graha influences, with its value. The planet summary includes it as `dignityValue`.
- Added bhava indications (`getBhavaIndications`, `listBhavaIndications`, `getBhavasForMatter`, `getDerivedBhava`, `astrology:bhava-indications`): what each bhava stands for by BPHS 11.2-13, with additions marked, and the bhavas to read together for a matter, in English and Portuguese.
- Added `getVargaTimeMargins` (`astrology:bhavas --margins`): how many seconds the birth time can be off before the lagna or another cusp changes sign in each varga.
- The planet summary gives each graha's `combustion`. Combustion facts have a `phase`: `setting` or `rising`. Retrograde Mercury and Venus are always `setting`.
- Added South and North Indian square charts (`generateJyotishChartSvg` in `kaabalah/visual`, `astrology:jyotish-chart`).
- Added the ten remaining Jaimini rasi dashas: Aya, Svakendra, Chatushtaya, Manduka, Niryana, Kalachakra, Yogardha, Trikona, Tara Arkamsa and Sva (`getAyaDasha` and so on), and `getRasiDashaChart` and `astrology:rasi-dashas`, which compute all twelve and the periods running on given dates.
- Added the door and outside signs of the rasi dashas (`getDvaraBahya`, `readDvaraSign`), with the dates of each running period's transition (`transitions` in `getRasiDashaChart` and `astrology:rasi-dashas --on`), and the Second Source of Strength of a sign (`getSecondStrength`), in the rasi or any varga (`divisions`, `--division`). Combust planets are marked with their distance from the Sun.
- **Breaking.** Rasi dashas run one round of twelve signs: `untilYears` and the `cycle` field of a period are removed from `getCaranavamsaDasha`, `getCharaDasha` and `getDrigDasha`, because no source gives a second round.
- **Breaking.** `getDrigDasha`, `getDrigOrder` and `astrology:jaimini` no longer take `peaks: "direction"`, `peaks: "quarter"` or `listing: "own-peak"`, earlier reconstructions with no source. The default order and the BPHS options are unchanged.
- Added `getRasiDashaSubject`, `listRasiDashaSubjects` and `getRasiDashasForVarga` (`astrology:rasi-dasha-subjects`): which of the twelve rasi dashas to read for an area of life.
- Added `getBhavaPsychology`: the inner side of each bhava, from its goal and its kind of strength (`psychology` in `astrology:bhava-indications`).
- The bhava readout gives each cusp's `nakshatra`, pada and lord.
- Added `GRAHA_CLASS` and `GRAHA_QUALITIES` (heating, cooling, drying, moistening), and `winnerRatio` on planetary wars beside `loserRatio`.
- Added `ayanamsa: "galactic-plane"` to the sidereal chart (`getJyotishChart`, `calculateLahiriChart`, `astrology:jyotish --ayanamsa`), with `calculateAyanamsa`. Lahiri stays the default.
- Added `GRAHA_AVATARAS`, the avatara of each of the nine grahas (BPHS ch. 2).
- **Changed results.** Mudda dignities in the D60, D45 and D40 take the temporary friendship from the annual rasi, like the library's other varga dignities, instead of from the varga itself.
- Fixed: `GRAHA_DRISHTI_HOUSES` and `hasGrahaDrishti` gave Rahu and Ketu a 7th-sign aspect. They cast none. The readouts already left it out.
- Fixed: `JYOTISH_METHODS` described the unequal D30 as the default. The default is thirty equal parts.

## 8.16.0 - 2026-12-27

- Name reading: `getNameReading` (`gematria:name`) returns the gematria of a name and every reading of it, each also a function of its own: the share of the 22 Ark Annus (`getNamePaths`) and the regents that tie (`getNameRegents`), one theme for each Ark Annu, measured by how much of it the name carries, such as creative voice (1), adaptive capacity (3), authority (4) and magnetism (5) (`getNameThemes`, `getNameTheme`), the opposite of each Ark Annu (`getNameOppositions`, `getOppositeArkAnnu`), the neighbours of the letters O, U, V, W and S (`getNameDualMatters`), the absent numbers 1 to 9 and letters (`getNameMissingNumbers`, `getNameMissingLetters`), the soul level of the first name (`getNameSoulLevel`), the number shared by vowels and consonants (`getNameStrength`) and the next master number (`getNameNearestMasterNumber`). `parseName` reads the letters once for several calls. The results are numbers and ids; `getNameReadingTexts(language?)` (`--texts`) has the English and Portuguese texts.
- Strongest chakra: `getStrongestChakra(birth)` (`kaabalah/numerology`, `numerology:chakra`) reduces a birth date to one of the seven chakras with the subtle body and the personal note connected to it, and 8 and 9 read through Hod and Yesod. The `numerology` command includes it as `strongestChakra`.
- Chakra profiles: `getChakraProfile` and `listChakraProfiles` (`kaabalah/core`) hold the name, element, colours, location, functions, strong and weak signs, subtle body, sphere, mantra, notes and frequencies of each chakra, in English and Portuguese.
- Fixed: `calculateGematria` read an "Ã" typed as A plus a separate tilde as a plain A. It now gives the same result for both spellings.
- **Changed results.** Combustion (`nashta`) is now measured by the difference between the setting of the planet and of the Sun at the place of birth, in degrees of oblique descension, instead of on the prime vertical. The orbs and the exemption of retrograde Mercury and Venus are unchanged. `combustion: "prime-vertical"` keeps the earlier measure. Planetary war stays on the prime vertical. `COMBUSTION_METHOD` and `getSettingSeparation` state the rule; each `nashta` fact names its `method`.
- **Changed results.** `kopa` in `getAvasthas` and the combust planets of `getRelationshipCapacity` (with the birth moment) and `getCompatibility` follow the same rule, so retrograde Mercury and Venus are no longer combust there. The pure functions without a place of birth keep the orbs in longitude.
- **Changed results.** `getJaiminiChart` and `astrology:jaimini` use Campanus cusps by default, like the other jyotish readouts. This moves the 2nd, 3rd, 5th, 6th, 8th, 9th, 11th and 12th cusps and the padas read from them; the angles, and so the default Upapada from the tenth cusp, stay the same. Use `houseSystem: HouseSystem.PORPHYRIUS` (`--house-system=porphyrius`) for the earlier cusps.
- **Changed results.** Rahu and Ketu are the true node by default in every jyotish function and command (`DEFAULT_NODE_CONVENTION`), including the electional nakshatra counts. Use `node: "mean"` (`--node=mean`) for the earlier positions. The western charts, points and ingresses keep the mean node; `capabilities` reports both (`nodeConvention`, `jyotishNodeConvention`).
- **Changed results.** The D10 and the D24 count backwards in even signs and the D30 has 30 equal parts by default (`DEFAULT_VARGA_VARIANTS`). This reaches everything read from those charts: the varga charts, dasha readouts and texts, Jaimini padas and shares, and the D30 part of Shad Bala with what it weights (Lajjitaadi, Aditya verdicts). `d10: "standard"`, `d24: "standard"` and `d30: "parasari"` give the earlier vargas where the options exist. The trimsamsa deities, the trimsamsa lord of a woman's chart and the classical Kuja count keep the five unequal portions.
- **Changed results.** The Yamakoti time lagnas (`getTimeLagnas`, `getYogadaChart`, `getJaiminiChart`, `astrology:jaimini`) default to `sunrise: "hindu"` (disc centre, no refraction) and `timeBasis: "sunrise-day"` (60 ghatis from sunrise to sunrise). Use `sunrise: "center-refracted"` and `timeBasis: "clock"` for the earlier ones. `sunOrigin` is still required.
- **Changed results.** Shad Bala (`getShadBala`, `calculateShadBala`, `astrology:shadbala`) has new defaults, and every total moves. On 144 synthetic charts the median change is 4 to 30 virupas depending on the planet, 5% of the planets cross their required minimum, and the strongest planet is another one in a third of the charts.
  - Dig bala is the arc on the prime vertical, and kendradi bala reads the bhavas on the prime vertical with the cusp in the middle. `houses: "ecliptic"` (`--houses=ecliptic`) keeps the arc of longitude and the whole-sign houses.
  - Saptavargaja gives mulatrikona 45 in all seven vargas, by the degree inside the varga sign, instead of in the D1 only. The Moon in all of Taurus and Mercury in 0-20 Virgo count with it, exaltation included.
  - Drekkana bala goes to male planets in the first decanate, neuter in the second and female in the third. `drekkana: "male-female-neuter"` keeps the earlier order (BPHS 27.6).
  - Paksha bala no longer doubles the Moon's and always counts Mercury as a benefic. `mercury: "majority"` or `"bphs"` judges Mercury by its company.
  - Ayana bala follows the khandas 45, 33 and 12 of BPHS 27.15-17 instead of the sine of the declination, and the Sun's is not doubled. The doublings and the sine came from a translator's notes, not from the verses.
  - Nathonnatha bala is measured in proportion between true midnight and true noon.
  - Ishta and Kashta use the Sun's Shad Bala cheshta. `ishtaKashtaSunMoon: "kendra"` keeps BPHS 28.3.
  - `calculateShadBala` needs `facts.primeVertical` unless `houses` is `"ecliptic"`, and takes `facts.previousSunset` and `facts.nextSunset`.
- **Changed results.** Everything weighted by Shad Bala moves with it: the weighted Lajjitaadi (the net changes sign for about 2% of the planets), the Aditya verdicts (about 3%), and the strength a planetary war moves in the dasha-lord readout.
- **Changed results.** `getShadBala` and `getAvasthas` still took the mean node by default for Rahu and Ketu; they now take the true node like every other jyotish function.
- Fixed: with the Hindu sunrise (disc centre, no refraction), the next sunrise and sunset came out inexact when searched from just after the previous one: near a solstice by a second or two at 40 degrees of latitude, half a minute at 55 and more than 20 minutes at 64. This also corrects planetary hours, the panchanga and the ghati of the Shayanadi avasthas there.

## 8.15.0 - 2026-12-20

- Planet summary (`getPlanetSummaryChart`, pure `readPlanetSummaries`, `astrology:planet-summary`): for each graha and node its sign, whole-sign house and house group, the houses it rules, gentle or cruel (the Moon with its quarter, Mercury with the company that decides it), nine-step dignity (the nodes through their sign lord), the bodies joined with it and aspecting it with how it regards each, its friends and enemies among them, the bhava cusps in its sign and its nakshatra, pada and lord; plus the bodies sharing a nakshatra lord. `getDignity` gives the nine-step dignity on its own.
- **Changed results.** House qualities (`getHousePlacement`, the dasha-lord readout) come in three groups: the 2nd, 3rd and 11th are now one quality, `effort`, replacing `secondary-dusthana` (3rd and 11th) and `second` (2nd). Angles and trines stay the smooth houses and the 6th, 8th and 12th the `dusthana`s.
- `computeMoonPhase` (and `chart.moonPhase`) adds `quarter` and `quarterIndex`: the four quarters of the lunation as calendars count them, each starting at its principal phase and lasting 90 degrees (`new`, `first_quarter`, `full`, `last_quarter`). `getMoonQuarter(elongation)` gives the same from an elongation.
- Added `getJaiminiChart` and `astrology:jaimini` with sign and cusp padas in every supported division, four Upapada bases, the Sun exception, argala and virodha with seven-step First Strength, and selectable sign counting.
- Added Yamakoti time lagnas, D1/D9/D3 Yogada tables, Jaimini Kemadruma, focal bhavas and dignity shares. Choose `sunOrigin` explicitly in timed calculations. Set `timeBasis: "sunrise-day"` to divide the measured solar day into 60 ghatis, or keep the fixed 24-minute default.
- First Strength (`compareFirstStrength`, `rankSignsByFirstStrength`) compares presence and number of the seven planets, their dignities, modality, the signs the lords occupy (two lords in one sign tie) and finally the forward count to each lord. `lordReading: "lord"` (the lords themselves) and `lordDegrees: true` (the lords' degrees before the count) keep the older reading (`--lord-reading=lord --lord-degrees=on`).
- Added Jaimini sign periods. **Caranavamsa** (`getCaranavamsaDasha`, `getCaranavamsaStart`, `CARANAVAMSA_MIRRORS`) is the primary one, `caranavamsa` in `getJaiminiChart` and `astrology:jaimini`: it starts at the navamsa lagna, or at its mirror when that sign is even (Taurus to Libra, Virgo to Gemini, Scorpio to Aries, Pisces to Sagittarius; Cancer to Aquarius and Capricorn to Leo, labelled `aspected-odd-sign` as an interpretation), always runs forward with the 1.1.28 years on the rasi, and its antars and bhuktis restart the same rule at the parent sign. **Chara** (`getCharaDasha`) is the lagna-started Chara of the older reading (lagna parity, the same years); its `same-rule` sub-period order is an inference. **Drig** (`getDrigDasha`) starts at Mars's sign; the first peak sets one direction for the whole sequence (movable forward, fixed backward, dual by parity), the next two peaks follow in that direction, every peak lists the signs it aspects in that direction, and every antar and bhukti restarts the sequence at its parent sign. `firstPeakDirection` echoes it. The peak models `direction`, `quarter` and `consecutive` and the listings `own-peak` and `bphs` remain as options. Each schedule runs one round of twelve signs; `untilYears` repeats it with unchanged lengths (`cycle`), an extension no source gives. Sub-periods are opt-in (`depth`) and expose their ordering convention.
- The strongest Aditya (`getStrongestAditya`, `STRONGEST_ADITYA_METHOD`, `strongest` in `getAdityaChart` and `astrology:adityas`): the occupied Adityas ranked by how many of the seven grahas they hold (Rahu, Ketu, the outer planets and the lagna never count), ties settled by the First Source of Strength on the chart's frame, every tied Aditya returned when all tiers tie, with the deciding tier, its steps and flags for the Sun, Moon, Atmakaraka and lagna lord. It is a focus, not a verdict: whether the Aditya works still comes from its planets' Lajjitaadi.
- `kaabalah/core`: body correspondences as tree part `body` (`BodyTypes`): the twelve limbs of the Kalapurusha, the seven dhatus, the three doshas, the seven tastes and the nine grains. The `kaabalah-body-westernAstrology` bridge links planets and signs to them, and each graha to the tree's element node for its tattva (Sun fire, Moon water, Mars fire, Mercury earth, Jupiter ether on the `Ether` node, Venus water, Saturn air). Each edge cites BPHS 3.20, 3.23-31, 3.34, 4.4-4.5 or Phaladeepika 2.27-28. `getPlanetBodyCorrespondences` (now with `tattvas`) and `getSignBodyCorrespondences` read the same tables without a tree, Rahu and Ketu included. They are symbolic correspondences, not medical information.
- **Changed results.** Weighted Lajjitaadi (`rules: "masters"`, both weights) counts each causing planet once on each side, at its largest single influence: a sign lord that also joins or aspects gives one measure of delight, and a planet that starves by sign and thirsts or agitates by aspect, or shames, starves and agitates by joining, takes one measure. The Sun joining a friend still gives its Mudita and takes its Kshobhita. This changes each state's `weight`/`shadBalaDelta`, `thirst`, `balance`, the Shad Bala `net` and, through them, Aditya verdicts and portion nets; every contribution is still listed. `rules: "heart"` keeps the previous totals.
- **Changed results.** In weighted Lajjitaadi a planet in an enemy's water sign is Kshudhita by that sign, as in any other sign; only an enemy's aspect gives Trishita there, and the thirst no longer subtracts the sign lord. This is the default under both rule sets. The earlier reading is `enemyWaterSign: "trishita"` (`--enemy-water-sign=trishita` on `astrology:avasthas`, `astrology:adityas` and `astrology:adityas-compatibility`).
- **Changed results.** Weighted Lajjitaadi no longer treats two planets in different signs of the same lord as joined. The old reading is `sameLord: true` (`--same-lord` on `astrology:avasthas`), independent of `rules`; the Aditya Lajjitaadi never uses it. Both options are echoed in the result (`enemyWaterSign`, `sameLord`).

## 8.14.0 - 2026-12-15

- **Changed look.** The astrology wheel draws each planet as a column (glyph, degree, element-coloured sign, minutes) with true-position ticks on the zodiac's inner edge and the aspect circle; `layout.planetStyle: "glyph"` keeps the glyph-only style. Ticks hang from the zodiac band's outer edge, the angle degrees sit just outside the band, house cusps stop at the band, and aspect lines show tightness by width and dash (hard aspects red, soft blue). Wheels draw one lunar node and one Lilith, the mean ones (`points.nodeAndLilith`).
- Wheel themes: colours are written as attributes and as classes driven by CSS variables, so a `dark` class or `theme: "auto"` switches a wheel in the browser while PNG converters still draw it. Palettes take `base`, `zodiacBand: "neutral"` (plain band, element-coloured glyphs) and `dark` overrides. Planets carry `data-point`, `data-chart` and a readable title; aspect lines carry nature, tightness, orb and a title.
- `generateSynastryWheelSvg(chartA, chartB)`: chart A's ring inside chart B's, each with its own cusps, axes and colour, and only the aspects between the two charts (majors with each chart's ascendant and MC by default, from `computeSynastryAspects`).
- **Changed look.** All planet, sign and aspect glyphs are redrawn as stroked SVG paths in one weight, sized to fill the same box, so they read at wheel sizes (12-20 px) and the signs match the planets. Keys and primitive shapes are unchanged. New aspect glyphs: `quintile` (Q), `biquintile` (bQ), `parallel` and `contraparallel`. The AC/MC/DC/IC/Vx/Rx marks stay text, now at weight 600.
- `generateTransitWheelSvg(natal, transit)`: the natal chart inside the zodiac and the transit planets, house cusps and axes in a ring outside it, every planet with its degree and minutes; the centre shows the transit-to-natal aspects as `getTransitChartFromChart` computes them (majors to the natal planets, ascendant and MC by default).
- `astrology:wheel` takes `--theme`, `--zodiac-band`, `--planet-style`, `--node-lilith`, a second chart (`--b-date`, `--b-time`, `--b-lat`, `--b-lon`, `--b-timezone`, or `chartB` in `--input-json`) for a synastry wheel, and a transit moment (`--transit-date`, `--transit-time`, `--transit-lat`, `--transit-lon`, `--transit-timezone`, or `transitDate` and the like in `--input-json`) for a transit wheel. The transit date has no default.
- `withChartAngles` (a chart's planets plus ascendant and MC) is exported from `kaabalah/astrology`; `astrology/aspects` no longer loads the ephemeris runtime, so `kaabalah/visual` uses it directly.

## 8.13.1 - 2026-12-13

- Ships the Swiss Ephemeris files again (`ephe/seas_18.se1`, `semo_18.se1`, `sepl_18.se1`). The 8.13.0 tarball left them out, so every astrology call failed at initialisation with `WASM_INIT_ERROR`. Publishing now stops when the tarball would lack the ephemeris or the wasm runtime (`scripts/check-pack-contents.mjs`, run by `prepublishOnly`).

## 8.13.0 - 2026-12-12

- **Changed results.** D2 now uses the natal sign for the first half and the opposite sign for the second. Use `d2: "parasari"` for Leo/Cancer. This affects varga-dependent rules and Shad Bala. Hora deities still follow sign parity.
- Shad Bala now uses Yamakoti sunrise. Pure callers must supply `facts.yamakoti` or select `varaBasis: "local"`. Mercury follows the majority of companions, including the waning Moon on the cruel side. Choose `mercury: "bphs"` to include nodes and let any cruel companion decide.
- Lajjitaadi marks the Sun's starvation by an enemy's sign `sacrificial: true`. It still counts in the balance, but it is a sacrifice for something bigger, not a pathology by itself.
- Venus wins Deeptadi wars. Weighted Lajjitaadi assigns enemy sign and aspect losses in water signs to Trishita once. The Sun joining a friend still gives Mudita and Kshobhita under the default rules.
- Aditya charts default to tropical longitude plus 30 degrees. Use `frame: "tropical"` for unshifted signs and `countNodes: false` in forces for seven-planet counts. Added portion lords, houses, aliases and weighted verdicts.
- Aditya portion houses are counted from the portion's own rasi, not the lagna (`getAdityaHouseIndex({ frame })` takes no lagna), and `forces.houses` rolls them up per house. Lajjita decides against a planet whatever its net; Rahu and Ketu take their rasi lord's verdict; portions add `focus`, `shamed`, `favourable`/`unfavourable` and their lord's verdict; bodies add `signLord` and `dignityHeldBack`. The lagna gets `judges` (lord, hora lord, trimsamsa lord) and the reading marks the Rahu and Ketu Adityas. Added `getAdityaPlanetGroups` (relationship camps, adult mind, the Moon's effects and, with the longitudes, the Moon's lord), `getAdityaElements`, `getAdityaElementCompatibility` and `astrology:adityas-compatibility`.
- Rahu joins the separating influences in rasi welfare. Antar thirds now group three successive periods each. Set `thirds: "midpoint"` to group by elapsed time.

## 8.12.0 - 2026-12-10

- `astrology:dasha-lords --first-period=balance|full` and `getDashaLordReadouts({ muddaFirstPeriod })`
  cast the Mudda chain on `--on` dates (and its period starts) with either first-period rule, as
  `astrology:mudda` and `astrology:dashas` already could; the choice is echoed (`muddaFirstPeriod`,
  `input.firstPeriod`).
- Remedies carry `translationNote` where Santhanam's English names a different remedy from the
  Sanskrit the library follows: six Durga remedies (a Durga text read where the Sanskrit gives a
  Durga japa). Saturn/Venus's Durga japa now cites verses 35-36.
- `sahamCusps: "equal"` (`--saham-cusps=equal` on `astrology:varshaphala` and
  `astrology:rectify-sahams`): the cusp Sahams on equal houses every 30 degrees from the ascendant.
- `MUDDA_METHOD`, `DASHA_TIMING_METHOD`, `SAHAM_METHOD` and the `--first-period` / `--saham-cusps`
  help say which choice to check first when dates or Sahams differ from another calculation.

## 8.11.0 - 2026-12-10

- Add `rankAntardashas` (`ANTAR_RANKING_METHOD`): the antars of a maha weighed by house from the
  lagna and the maha lord, company, dignity and their pair text, with the important sub-periods,
  the maha's thirds and phases, and a ranking; `getDashaLordReadouts({ rankAntars })` and
  `astrology:dasha-lords --rank-antars` add it, with each antar lord's opening transit on dates.
  `textsVarga` / `--texts-varga` read the texts and the ranking on a varga.
- Add birth-time margins and eclipses to `getDashasOnDates`: `birthTime.daysPerMinute`, each
  period's `marginMinutes`, and with `eclipses: true` (`astrology:dashas --eclipses`; always on in
  the dasha-lord chains) the eclipses inside Rahu and Ketu periods (`DASHA_LOOKUP_METHOD`).
- A pair text without a remedy now carries the general remedy of propitiating the sub-period's
  lord (`fallback: true`).
- Add the distinctive dasha effects of BPHS ch. 48 (`dasha-bhava-lords.ts`, en and pt):
  `getBhavaLordText`, `listBhavaLordRules` and `readBhavaLordDasha` (the dasha of the lord of each
  bhava, the relations with the other bhava lords that turn it good or bad, and a dignity/house
  grade). `readDashaTexts` adds it to the maha and antar readings as `distinctive`.
- Add the pratyantar, sookshma and prana texts (BPHS chs. 61-63, 81 pairs each, checked against
  the Sanskrit): `getDeeperDashaText`, `listDeeperDashaTexts`, `readDeeperDashaTexts` and
  `getDeeperDashaMitigation`. Chains of three or more lords read with `texts` carry `deeper`;
  `astrology:dasha-texts` takes `--level`, `--upper`, `--lower` and `--bhava`.
- Change the dasha text checks' defaults (`DASHA_TEXT_DEFAULTS`): friend and enemy signs use the
  natural relationship, strong and weak are read from dignity, and Rahu and Ketu are read through
  the lord of their sign. The previous readings stay as options (`relationships: "compound"`,
  `strength: "shadbala"`, `nodeDignity: "bphs"`; CLI `--friendship`, `--strength`, `--node-dignity`
  on `astrology:dasha-lords`). The jupiter/moon effect of BPHS 56.61 now needs malefics in the
  6th, 8th or 12th together (as in the parallel 59.22), and an audit of every "or" in chs. 52-60
  against its parallels changed the conditions of 18 more effects the same way. The Sun no longer
  counts as a malefic for Mercury in the texts, the antar ranking and the period starts
  (`sunAfflictsMercury: true` / `--sun-afflicts-mercury` restores the BPHS ch. 3 reading).
- The antar lord's place from the maha lord no longer pairs the 2nd with the 12th:
  `relationship.position` is `6/8`, `12th` or `2nd/11th`, with `positionEffect` (obstruction, sudden
  change, loss, support).
- `readBhavaLordDasha` adds the fifteen ch. 48 rules only the Khemaraj recension has (`recension:
  "khemaraj"`, `khemaraj: false` to leave them out; `counter` links a rule to the other
  recension's rule it meets), and the antar ranking marks the 9th lord's sub-period in the 5th lord's
  period.
- Deeper readings carry `vargas`: the sookshma lord in the D16, D20 and D24 and the prana lord in
  the D1 to D12, with its dignity there (`getDeeperDashaVargas`, `DEEPER_DASHA_VARGAS`).
- Extend the dasa-start readout (`readDashaStart`, now citing BPHS 48.8): natural friendship by
  default, a `mixed` class for the 2nd, 3rd and 11th, `prominent` for an angle, the bodies
  `joined` with the lord (benefic or malefic) and `natalJoined`, `inNatalSign`, the key sub-lord's
  own position (`keySub`), `natalKeySubLord`, nodes through their sign lord (`dignityVia`) and
  Rahu's `upachaya`. `dignity` is no longer null for the nodes.
- Add the dasha starting point and named dasha years: `getJyotishChart({ dashaFrom, dashaYear })`
  casts the Vimshottari and Yogini dashas from the Moon (default), the lagna or the Sun
  (`DASHA_CAST_POINTS`), and `DASHA_YEAR_KINDS` names the year (saura 365.2422, the Dhruva
  default; sidereal; savana 360; nakshatra 359.017; lunar 354.367; julian 365.25, the Lahiri
  reference). The chart echoes `dashaFrom` and `dashaYear` ("custom" when `yearLengthDays` is
  given), schedules echo `from`; the Mudda dasa still counts from the birth Moon.
  `getDashasOnDates` and `getDashaLordReadouts` take them too, and `astrology:jyotish`,
  `astrology:dashas` and `astrology:dasha-lords` take `--dasha-from` and `--dasha-year`
  (`astrology:dasha-lords` also `--year-length-days`, which it ignored before).
- Add the dasha texts (`dasha-texts.ts`, en and pt; checked verse by verse against the Sanskrit of
  three editions, following the reading the evidence supports where they differ): `getMahadashaText` (BPHS ch. 47),
  `getAntardashaText` and `listAntardashaTexts` (all 81 maha/antar pairs, BPHS chs. 52-60, with
  the remedies given for each pair as typed items with their verses), `getYoginiProfile` and
  `listYoginiProfiles` (planet, years, name and its meaning), `getDashaPairRelationship` and
  `getDashaPairChartRelationship` (the lords' natural and compound relationship, the antar's house
  from the maha and the 2/12 or 6/8 position), and `readDashaTexts` / `checkDashaCondition`, which
  check each effect's conditions against the rasi with the natal Shad Bala and the gochara of the
  date (`holds` true, false, or null when a fact is missing) and mark each remedy `indicated` by
  the effects it answers (`for`).
  `getDashaLordReadouts({ texts: true })` and `astrology:dasha-lords --texts` add them to the
  chains read; the new CLI command `astrology:dasha-texts` (`--maha`, `--antar`, `--yogini`) looks
  them up without a chart.
- Add `getLunarNodeTreeNote` (`kaabalah/semantic`): Rahu and Ketu have no node on the tree, and
  `tree:find rahu` (or ketu, the north or south node, the dragon's head or tail) now returns a
  `note` saying how to read them instead.
- Add the dasha-lord readout: `readDashaLord`, `relateDashaLords`, `readDashaChain` and
  `readDashaStart` (pure), `getDashaLordReadouts`, `getDashaLordFacts` and `getDashaStartReadout`
  (ephemeris), with `DASHA_LORD_METHOD`, `DASHA_START_METHOD`, `NATURAL_KARAKAS`,
  `CHARA_KARAKA_BHAVAS` and `YOGINI_PLANETS` (BPHS 46.195-199), and the CLI command
  `astrology:dasha-lords` (`--lords`, `--on`, `--depth`, `--no-mudda`, `--no-yogini`, `--varga`,
  `--cusps`, `--aspects`, `--sign-frame`).
  - Agenda: houses ruled by sign and by cusp (Campanus by default) with their bhavat bhavam, the
    bhavas the lord produces as a natural karaka and as a chara karaka, the houses counted from
    those karakas, what the bodies it disposes stand for, and the rasis it joins or aspects
    (rasi drishti); Rahu and Ketu by cusp, rasi and the bodies joined.
  - Welfare of every rasi it rules (its own influence and the Subha ones by dignity, with the Sun,
    Saturn and the 12th lord from the rasi as separating) and of every bhava cusp it rules by exact
    graha drishti in virupas; the conditions that keep or lose them (Jagradadi, Baladi, Nashta,
    Piidita with the Shad Bala lost, joined trik lords, the 10th, neecha bhanga, parivartana,
    drekkana timing).
  - A lower lord is read from the lord above it; each period's lord is also read as it opened
    (BPHS 47.5-6: favourable and unfavourable placements, the bhava it focuses on and the key
    sub-period). `--on` reads the Vimshottari, Yogini (each yogini as its planet) and Mudda chains.
- Add the Rahu and Ketu readout: `readNodes` (pure), `getNodeReadout` (ephemeris, with the grahas'
  Lajjitaadi states), `NODE_READOUT_METHOD`, `VARGA_KARAKAS`, `getVargaBhavas` and `getVargasForBhava`, and the CLI
  command `astrology:nodes` (`--no-lajjitadi`, `--varga`, `--cusps`, `--aspects`, `--sign-frame`,
  `--karaka-scheme`). Each node's lord counted from the lagna and from the node, the grahas joined
  with it, Saturn for Rahu and Mars for Ketu, the grahas 4th and 10th from it, the important
  sub-periods of its dasha (the other node's included) and the vargas to examine (by the bhavas
  each varga relates to, primary and secondary, and by the varga karakas joined with the node); for the pair, whether completion or development weighs more, the harmony factors
  and the grahas on each side of the nodal axis (moving towards Rahu or towards Ketu).
- Combustion and planetary war measured on the prime vertical (the Campanus house position):
  `getPrimeVerticalConditions` and `getPrimeVerticalFacts` (Nashta within the classical orbs,
  retrograde Mercury and Venus exempt; war within 1 degree, Venus or the northern declination
  wins). `calculateHousePosition` wraps Swiss `swe_house_pos`, whose WASM binding passed the house
  system and the point with the wrong types.
- Add apparent planetary magnitudes (`apparentMagnitude`, `phaseAngle`, `saturnRingTilt`,
  `decidePlanetaryWar`, `BRIGHTNESS_METHOD`). The brightness exception of planetary war (a usually
  dimmer planet wins when it is the brighter) is an option (`brightness`, `warBrightness`,
  `yuddhaBrightness`), off by default.
- Shad Bala (breaking): planetary war is now found on the prime vertical by default
  (`yuddha: "prime-vertical"` in `getShadBala`, `getAvasthas` and the CLI `--yuddha` on
  `astrology:shadbala` and `astrology:avasthas`; `ecliptic` keeps the old detection), and Venus
  always wins (BPHS, Pravrajya yogas 9); before, the northern declination decided every war.
  Totals and the weighted Lajjitaadi move only for charts with a war. `calculateShadBala` takes
  `wars` decided elsewhere; without them it stays ecliptic (it has no place).
- Add `getDegreeDignity` and `PARTIAL_EXALTATION`: the Moon exalted only in 0-3 Taurus and
  debilitated only in 0-3 Scorpio, Mercury exalted only in 0-15 Virgo and debilitated only in
  0-15 Pisces. The dasha-lord readout, Jagradadi and Deeptadi use it (changes their output for the
  Moon in 3-30 Scorpio, no longer Sushupti/Bhita, and Mercury in 15-30 Pisces, and Mercury in
  20-30 Virgo, now Svastha instead of Deepta; the Moon's mulatrikona part of Taurus stays Deepta).
  `getSignDignity` and the modules that follow other texts keep whole-sign exaltation and
  debilitation.
- The dasha-lord readout takes `karakaScheme: 8` (CLI `--karaka-scheme=8`): eight chara karakas
  with the lagna as the eighth factor, a role it holds counted from the lagna.
- Vimshottari and Yogini dashas go down to the prana: `depth` (1-5) on `generateDashaSchedule`
  and `dashaDepth` on `getJyotishChart` store pratyantars, sookshmas and pranas in `subPeriods`;
  `findActiveDasha(schedule, asOf, depth)` reaches any level on demand, with
  `getDashaSubPeriods` and `activeDashaChain`. `astrology:jyotish --depth` (1-4), and
  `--as-of` now reports every level down to the prana.
- Add dasha timing tools: `getDashaAgeTable` (maha and antar starts as ages),
  `getDashasOnDates` (Vimshottari, Yogini and Mudda periods on given dates) and
  `matchDashaEvents` (each event's nearest boundary per level, the chance that a random date
  falls as close, and a combined chance per level), `matchMuddaEvents` (the same over the Mudda
  solar-return years laid end to end, with `getMuddaYears` and `getMuddaBoundaries`),
  `summarizeEventMatches` (the smallest combined chance, Bonferroni-adjusted), with
  `DASHA_TIMING_METHOD`, and the CLI
  command `astrology:dashas` (`--on`, `--events`, `--depth`, `--age-depth`, `--range-start`, `--range-end`).

- Warn about historical daylight saving and skipped/repeated local chart times; echo the resolved zone and offset in CLI JSON.

- Remove the main-Aditya heuristic (breaking): `getMainAditya`, `MAIN_ADITYA_METHOD` and its
  types, `astrology:adityas --main-aditya`, `--special-weight` and `--health`, and
  `prominence` in `getAdityaReading`. The rule has no source; the
  reading orders the Adityas from the lagna instead.
- `getAdityaReading` reads conditions from the weighted Lajjitaadi by default (`conditionMode:
  "bphs"` keeps presence only); each planet's condition gains `net`, `states` and
  `dominantInfluence`. Entries now list the lagna's Aditya first, then the Atmakaraka's, the
  Sun's and the Moon's, then the other occupied Adityas in circle order, each with `roles`;
  empty Adityas only with `includeEmpty` (breaking: the reading no longer lists all twelve by
  default).
- Add `getLagnaAditya` and `getAdityaLajjitadi`; `astrology:adityas` always returns
  `lagnaAditya` and prints it after the placements.
- Lajjitaadi `rules: "masters" | "heart"` (`getAvasthas` `lajjitadiRules`, CLI
  `--lajjitadi-rules` on `astrology:avasthas` and `astrology:adityas`), default `masters`.
  `heart`: the Sun joining gives only Kshobhita, and aspect Kshobhita needs all three cruel
  planets and an enemy. Weighted results echo `rules`.

- Add the Mudda dasa of a solar-return year: `getMuddaDasha`, `generateMuddaPeriods`,
  `getMuddaFirstLord`, `findActiveMudda`, `readMuddaLords`, `getMuddaAntarRelation`,
  `getDashaPairNote` and `MUDDA_METHOD`, with the CLI command `astrology:mudda`. The first
  period is the birth balance by default (`--first-period=full` for the whole period); each
  lord is read in the annual D1, D60, D45 and D40 (dignity, dead state, what the nodes act for),
  each antar by its house from the maha lord in the D60.
- Add the Tajika Varshaphala: `getVarshaphala` and the CLI command `astrology:varshaphala`
  (annual chart, Muntha, office-bearers and year lord, Panchavargiya and Harsha Bala, the fifty
  Sahams of Tajika Nilakanthi plus Roga and Labha from later tables, with their Mudda activators,
  Campanus or Sripati cusps, `--sensitivity` to birth time, `--return-target`), and
  the pure parts: `getTajikaAspect`, `getTajikaFriendship`, `getHaddaLord`,
  `getTajikaDrekkanaLord`, `getPanchavargiyaBala`, `getHarshaBala`, `getMuntha`,
  `isTajikaDay`, `getTajikaYearLord`, `calculateSahams`, `TAJIKA_METHOD` and `SAHAM_METHOD`.
- Add the sixteen Tajika yogas (`getTajikaYogas`, `getTajikaAspectRelation`), Dvadashavargi Bala
  (`getDvadashavargiBala`), the Patyayini and Hadda dasas (`getPatyayiniDasa`, `getHaddaDasa`),
  Saham effectiveness and the houses in focus, all in `getVarshaphala`; and birth-time
  rectification with the Sahams (`rectifyBySahams`, CLI `astrology:rectify-sahams`).
- CLI birth and transit times accept `HH:MM:SS` as well as `HH:MM`; the seconds reach the chart.
- `astrology:varga --division` accepts a comma-separated list (`--division=60,45,40`) and the
  text output prints each placement's degree inside the varga sign.

## 8.10.0 - 2026-12-07

- Add `getAdityaProfile` with English and Portuguese readings for all twelve Aditya–Rishi pairs.
- Add `getAdityaReading` with the full circle, chart placements, prominence and planetary Lajjitaadi evidence.

## 8.9.0 - 2026-12-07

- Add navamsa deities (BPHS 6.12): `getNavamsaDeity`, `compareNavamsaDeities`,
  `getNavamsaDeityBalance`, `getNavamsaDeityCompatibility` and `NAVAMSA_DEITY_METHOD`. Rules
  `navamsa-sign` (default, by the navamsa sign's modality) and `santhanam` (the translator's
  fixed and dual orders). Same deity is a shared path, Nri with either is shareable, Deva with
  Rakshasa conflicts; the Moons decide `path`, bodies ranked Moon, Venus, Jupiter, Mercury,
  Mars, Sun, Saturn, lagna.
- `getCompatibility` returns `navamsaDeities` (option `navamsaDeityRule`, CLI
  `astrology:compatibility --navamsa-deity-rule`) with `{ en, pt }` readings
  (`getNavamsaDeityReadings`); `getCompatibilitySummary` copies its rule, path, conflicts,
  dominant deities and reading ids.
- Add nakshatra profiles: `getNakshatraProfile`, `listNakshatraProfiles`, the Dhatu / Mula /
  Jeeva kingdoms (`getNakshatraKingdom`, `NAKSHATRA_KINGDOM_TEXT`) and each nakshatra's sutra
  in Taittiriya Brahmana 1.5 (name, deity, "of" or "for", the terms from above and from
  below, IAST with `{ en, pt }` glosses; `TAITTIRIYA_NAKSHATRA_ORDER`,
  `TAITTIRIYA_NAKSHATRA_METHOD`).

## 8.8.0 - 2026-12-07

- Aditya circle: the retinue is no longer provisional (`ADITYA_METHOD.provisional` is
  empty). The companions of Shuci, Pushya, Tapas and Tapasya now follow the
  source reading rather than the verses (`ADITYA_METHOD.companionReadings`); each name
  whose role differs keeps the verse's being as `bhagavatam`. Shuci's Apsara is
  Sahajanya and its Yaksha Rathacitra; Pushya's Gandharva is Urna and Yaksha Arishtanemi;
  Tapas's Gandharva is Suruci and Yaksha Sushena; Tapasya's Gandharva is Vishvavasu,
  Apsara Vishvaci and Yaksha Senajit.
- Add `getAdityaRasiStructure` and `ADITYA_RASI_STRUCTURE_METHOD` (the six-step rasi
  structure of an Aditya, read from the n-th rasi from Aries) and
  `astrology:adityas --structure`.
- Add the seven beings' planets and roles (`ADITYA_BEING_PLANET`, `ADITYA_BEINGS` with
  each being's place around the Sun's chariot and responsibility in `{ en, pt }`) and
  their forces below the rasi: `getHoraDeity`, `getTrimsamsaDeity`, `getAdityaForces`
  (Sun hora Aditya, Moon hora Naga; Mars, Saturn, Jupiter, Mercury and Venus trimsamsa
  portions Gandharva, Rakshasa, Rishi, Yaksha and Apsara; planets per being, the
  strongest, and each planet's Lajjitaadi states), `ADITYA_FORCES_METHOD` and
  `astrology:adityas --forces`.
- **Changed** the weighted Lajjitaadi rules (`getLajjitadiAvasthas({ mode: "weighted" })`,
  the `getAvasthas` default): Kshobhita by aspect now needs one malefic that is also an
  enemy (the Sun, Mars, Saturn or the waning Moon) instead of all three krura planets plus
  an enemy, and the Sun can be Kshobhita that way; the Sun joining a planet that regards
  it as a friend now gives Mudita as well as Kshobhita; Mercury in Virgo 20-30 is own sign,
  not Garvita. BPHS mode is unchanged apart from Svastha.
- Add the Svastha Lajjitaadi state (own sign outside the Garvita degrees, no weight) in
  every mode, with its `{ en, pt }` reading; source `own-sign`.
- Add `weights: "virupa"` for the weighted Lajjitaadi (60 per sign or conjunction, the
  aspect's virupas, no Shad Bala needed; contributions carry `weight`) and a per-planet
  `balance` (favourable and unfavourable totals, `best` and `worst` causing planet,
  `bestOutweighsWorst`) with either weights. CLI: `astrology:avasthas --weights`.

## 8.7.0 - 2026-12-07

- Add the Aditya circle (Srimad Bhagavatam 12.11.32-44): `ADITYA_TABLE` (the Aditya,
  Rishi and retinue of each sign, Dhata on Pisces, IAST names with the printed spellings
  and aliases), `ADITYA_METHOD`, `getAditya`, `getAdityaChart` and CLI
  `astrology:adityas`. Tropical signs by default, `lahiri` and `dhruva` as options;
  the retinue is marked provisional.
- Add `getMainAditya`, a heuristic ranking of the Adityas by the planets they hold
  (Atmakaraka, Sun and Moon weighted, nodes only when they shame a planet, Lajjitaadi
  health as a tie-break), and `astrology:adityas --main-aditya`.
- Compatibility: each run echoes `frame` and `body` and carries `geometry`
  (`separation` in degrees, `signDistance` both ways, sign `relation` such as `6/8`;
  `getKutaGeometry`); the Graha Maitri kuta adds `inputs.reason` (`same-lord`,
  `seventh`, `natural-views`) and its note no longer speaks of Moons on every body.
- Add `getCompatibilitySummary` and `astrology:compatibility --summary`, a compact view
  copied from the full result (about a sixth of its size).
- Add one-way reception by aspect (`getReceptions`, `RECEPTION_METHOD`):
  `getPlanetaryCondition(chart, { receptions: "all" })` and
  `astrology:condition --receptions=all` add `receptionsByAspect` and
  `bodies.*.receivedBy` with the aspect, its orb and whether it applies. The default
  (mutual receptions by sign) is unchanged.
- Add `getUntimedRobustness` and `astrology:jyotish --robustness [--time-range]`: over
  the civil day or a window, the Moon's range, nakshatras and padas, whether each chara
  karaka holds, and the lagna's signs, with the change times.
- Add neecha bhanga by Phaladeepika 7.26-30 (`evaluateNeechaBhanga`, `getNeechaBhanga`,
  `NEECHA_BHANGA_METHOD`); `astrology:jyotish` returns it as `neechaBhanga`.
- The natal `astrology` JSON names the house system in `houseSystemName`, and
  `capabilities` reports `astrology.defaults.houseSystemName` (Porphyry). No behaviour
  change.
- Docs: a "Recipes for agents" page, and a start-here list on the astrology page.

## 8.6.1 - 2026-12-06

- Compatibility: the default frame of the modern tables is now `tropical-dhruva` (sign
  kutas, Kuja and the navamsa links on tropical signs; nakshatra kutas on Dhruva
  nakshatras), which reproduces the published method's reports factor for factor, Kuja
  counts included. The classical tables keep `lahiri`. Pass `frame: "lahiri"`
  (`--frame=lahiri`) for the previous behaviour. The `experimental` field is removed.

## 8.6.0 - 2026-12-06

- Add sputa drishti (`getSputaDrishti`, `getSputaDrishtiMatrix`, CLI `astrology:drishti`)
  with the Mars, Jupiter and Saturn special aspects, and the natural, temporal and
  compound planetary relationships.
- Add Shad Bala (`getShadBala`, `calculateShadBala`, CLI `astrology:shadbala`) with
  every component in virupas and the required minimums.
- Add the Lajjitaadi avasthas in Shad Bala-weighted rules and the BPHS
  rules, plus Baladi, Jagradadi, Deeptadi and Shayanadi (`getAvasthas`, CLI `astrology:avasthas`
  with `--mode` and `--friendships`).
- Add Tara, Chandra Ashtama and Chandra Avastha from the natal Moon
  (`getPersonalMoonCondition`, CLI `astrology:tara`).
- Add the Classical Muhurta nakshatra rules counted from Mars, Mercury, Jupiter,
  Venus, Saturn and Rahu, Sthula, Kantaka and Asiivisha to `muhurtaYogas.nakshatraRules`.
- Add Vedic relationship compatibility (`getCompatibility`, `evaluateKutas`, CLI
  `astrology:compatibility`, alias `kuta`): the eight kutas on the Moon and Venus,
  Rajju, Vedha, Mahendra, Stri Dirgha, Kuja dosha by count, navamsa links and a
  strict or lenient verdict, with modern and classical tables and three frames.
  The modern tables score Vashya by group (vashya 1, vashya but food 1/2) and use
  their own yoni matrix. Each run also reports the sex of both nakshatras, the
  upaskaras (magnetic Vashya by direction, Dearness), the same-nakshatra group
  (which carries the shared Nadi and Rajju) and Stri Dirgha for the same nakshatra
  (good when the man's placement is behind the woman's); `evaluateKuja` reports
  the balance and who has more; `planet: "all"` compares the other grahas and the
  lagna. `readings` (`getCompatibilityReadings`) give `{ en, pt }` interpretations
  of every factor of the Moon comparison and of Kuja.
  The modern Kuja D30 is the equal 30-fold division. `measurements` gives the five
  measurements (respect, affinity, obstacles, misfortune, assertive pressure).
  An optional name Varna dosha takes `nameGroups` (CLI `--name-groups`, or
  `--names` with an approximate guess). A Rakshasa woman's Gana dosha is relieved
  when both lagnas are Rakshasa. `getRelationshipCapacity` reads each person's
  capacity (chastity and capability, Mahabhagya and its reverse, passion,
  relationship yogas, sexual nature) with readings. `astrology:compatibility`
  also takes the two charts as `--a-*` / `--b-*` flags.
- Add the Shayanadi sub-states (Drishti, Cheshta, Vicheshta) from the first sound
  of the name: `nameValue` on `getAvasthas`, CLI `--name-value` or `--name`.
- Add `{ en, pt }` readings of the avasthas (Lajjitaadi, Deeptadi and its flags, Baladi,
  Jagradadi, Shayanadi per state and body, its sub-states) and of Tara, Chandra Ashtama
  and Chandra Avastha: `getAvasthaReadings`, `getMoonConditionReadings`, CLI `--readings`.
- Shad Bala: `varaBasis: "yamakoti"` reads vara bala, hora bala and the abda/masa day
  from the Yamakoti day (default local); Ishta and Kashta phala per planet (BPHS 28:
  average by default, geometric optional; Sun and Moon cheshta from BPHS 28.3-4).
- Avasthas: Lajjitaadi can be read in any varga (`varga`, sign aspects, default rasi).
  CLI flags `--vara-basis`, `--ishta-kashta`, `--varga`.
- Add Ashtakavarga: the seven planets' tables with the lagna as contributor,
  sarvashtakavarga, kakshas and the trikona and ekadhipatya reductions, with three table
  variants (`bphs` default, `brihat-jataka`, `phaladeepika`), validated against the BPHS
  ch. 67 worked example.
- Add Gochara from the natal Moon with Vedha, the Sun-Saturn and Moon-Mercury exemptions
  and reverse Vedha; each transit graded by its own bindus; lineups of transits counted
  from the planets' own natal places. CLI `astrology:ashtakavarga`, `astrology:gochara`.
- Relationship capacity: Jataka Tattva fidelity, partner, marriage and women's-chapter
  rules (`fidelity`, `partner`, `marriages`, `striJataka`) with verse citations and
  `{ en, pt }` readings; `getCapacityLongitudes`, `TRIMSAMSA_QUALITIES`,
  `EARLY_MARRIAGE_ORB`.
- Varga variants: D10 reverse-for-even and parivritti, D24 reverse-for-even, D30 equal
  30-fold (`getVarga(lon, n, { d10, d24, d30 })`, CLI `astrology:varga --d10 --d24 --d30`);
  defaults unchanged.
- Panchanga: tithi lords (by tithi group), karana lords and nakshatra lords, with sources
  in `method.lords`.
- Add muhurta checks: fatal degrees (mrityu bhaga), Bandhana yoga (Jataka Tattva Q 35-42,
  Prasna Marga 106-114), blemish removers and
  the dignity of the panchanga lords (`getMuhurtaChecks`, CLI `astrology:muhurta-checks`).
- Add `getGulikaLongitude` (the ascendant at the start of Saturn's part of the day
  or night) and the Gulika sexual-nature rules in the relationship capacity.
- Add `astrology:varga --frame` (tropical, lahiri, dhruva), `getFrameLongitudes`,
  `getKarakasInFrame` and `atmakarakaByFrame` on timed Jyotish charts.

## 8.5.0 - 2026-12-03

- Compare the Muhurta combinations under local sunrise and Yamakoti in
  the Panchanga current view, with rule IDs, bilingual meanings and exceptions.
- Add an independent nakshatra frame for the combination rules, tithi classes
  and sets, Sun–Moon nakshatra and pada checks, and Dina Yoga severity.
- Export the pure `evaluateMuhurtaCombinations` lookup.

## 8.4.0 - 2026-12-03

- Default to Porphyry houses (`HouseSystem.PORPHYRIUS`, CLI `porphyrius`). Pass
  `HouseSystem.PLACIDUS` or `--house-system=placidus` to keep using Placidus.
- Default Panchanga nitya yoga to Dhruva equatorial positions. The library
  `frame` option and CLI `--frame` also accept `lahiri` and `tropical`.
  Yoga placements include the associated nakshatra and planetary lord.
- Add the Yamakoti Hora calculation from *Classical Muhurta*, with a CLI schedule,
  weekly ruler table, and bilingual electional descriptions.
- Add Nadika schedules for all seven Varas, bilingual Saturn Vara effects, and
  Tithyamsa schedules with solved boundaries and deity and ruler references.
- Add `astrology:panchanga --current` and `getCurrentElectionalTiming` to show
  active Panchanga periods, the local planetary hour, Hora, Nadika, and Tithyamsa
  at one instant with their available descriptions.

## 8.3.0 - 2026-11-26

- Add `kaabalah/maya` and CLI commands for the Calendar Board, Haab, day-sign references, natal
  chart, timing, and relationship composite presented by Kenneth Johnson in
  *Mayan Calendar Astrology: Mapping Your Inner Cosmos* (2011).
- Add Maya glyph references, bilingual readings, birth-time solar and lunar cycles, and local sunset welcome timing.
- Add `kaabalah/tattwa` and CLI commands for sunrise-based Tatwameter schedules and single or nested SVGs.

## 8.2.0 - 2026-11-26

Tree weights:

- Planetary condition combines Western essential dignities and sect with
  Jyotish dignities. The Jyotish score uses BPHS moolatrikona by default.
  Set `venusMoolatrikona` to `"saravali"` for the shorter Venus range.
- Add role bonuses for the chart ruler, final dispositors, the Atmakaraka,
  planets within five degrees of any of the four angles, and planets in
  same-degree clusters.
- Weighted numerology and gematria master numbers also give full weight to
  their single-digit reduction. The Straight Life Path still has zero weight.
- Raise the aspect weight cap per sphere from 5 to 8.

Map and chart data:

- `degreeClusters` reports groups of planets at nearby degrees in their signs,
  including T-squares, their empty arms, and grand crosses. `criticalDegrees`
  reports which planets and angles are at critical degrees.
- Markers include a `weightBreakdown` where condition or role bonuses apply,
  with `pointSources` explaining the condition score. `sphereLenses` combines
  share and condition to guide a reading of balance, excess, or lack.
- `ComputedKaabalisticMapData` guarantees the new map facts.
  `ComputedBirthChartWithLahiri` guarantees `lahiriAyanamsa`. Existing 8.1
  inputs still work with `KaabalisticMapData` and `ComputedBirthChart`.

## 8.1.0 - 2026-11-26

Sphere profiles:

- Every sphere now has `expression` (balance, excess, lack). Kether,
  Chokhmah, Daath and Malkuth had `null`; they are read through their planet
  in the Tree (Neptune, Uranus, Pluto, the Earth).
- Remove `heaven` and `elementalRelation`. The planet of a sphere comes from
  the Tree.

Path profiles:

- Remove `alchemicalNames` (and the `PathAlchemicalName` type), `dialogue`,
  `psychology` and `body`. `kaabalah tree:path` no longer prints the
  psychological level.
- Path 1 (the Magician) lists the four main instruments of the magician's
  table: sceptre, cup, shield or coin, sword. Path 10 (the Wheel) lists the
  coin or the wheel.

## 8.0.0 - 2026-11-25

Breaking: Kaabalah is now the only tree system.

- Remove the `hermetic-qabalah` and `lurianic-kabbalah` systems. `SystemKey`
  and `TarotTreeId` are `"kaabalah"` only. If you pass `system: "kaabalah"`,
  nothing changes for you.
- Remove `LURIANIC_PATHS`, `TREE_SVG_SUPPORTED_SYSTEM` and
  `getUnsupportedTreeSvgSystemMessage`, and the `divineName`, `archangelicName`,
  `angelicName`, `mundaneName` and `magicalImage` fields of `SphereData`. Use
  `getSphereProfile` for that data.
- In the CLI, `--system` accepts only `kaabalah`. Any other value exits
  `INVALID_ARGUMENT`; the `UNSUPPORTED_SYSTEM` error code no longer exists.
- `TREE_DESCRIPTIONS` loses the 35 entries only those two systems used.

Added:

- `getSphereProfile` and `listSphereProfiles` (`kaabalah/core`): what each of
  the eleven spheres means, in English or Portuguese. Plain words (essence,
  keywords, what is worked in the sphere, and how its theme shows in balance,
  in excess and in lack) and correspondences (titles, magical image,
  instrument, body, places, virtues, vices, animals, plants, stones, colours in
  the four worlds, incense, tarot cards). Use it to explain the spheres that
  weigh most in a `buildKaabalisticMapData` result.
- `getPathProfile`, `listPathProfiles` and `getSpherePathProfiles`: the 22
  paths, looked up by number, node ID, card name or Hebrew letter. Essence,
  keywords, the quality of the letter, key phrase, psychological level, misuse,
  dialogue, mantras, alchemical names, incense, candles, instruments and amino
  acid.
- `getTreeSection`, `listTreeSections` and `getSphereSections`: the four
  worlds, the three pillars and the three triads, and which of them a sphere
  belongs to.
- CLI commands `tree:sphere`, `tree:path` and `tree:section`.

## 7.3.0 - 2026-11-25

- Add `matchSolarReturnAphorisms` to `kaabalah/astrology`. It checks every
  solar return aphorism's conditions against a natal chart and its return chart
  and returns the IDs that apply, with the rulers it read. Until now callers had
  to evaluate the 141 conditional references themselves.
- The ruler of the year is the annual profection lord by default, after
  Junctinus as Volguine translates him. `{ yearRuler: 'return-ascendant' }` takes
  the return Ascendant's ruler instead. "The first-house ruler" is always the
  return Ascendant's ruler.
- The two eclipse rules read the year's eclipses from `findEclipses`, or from
  an `eclipses` option.

## 7.2.0 - 2026-11-25

- Add `findEclipses` to `kaabalah/astrology`. Search a date range for worldwide
  solar and lunar eclipses and get each event's type, time of maximum, and
  tropical longitude and sign for use in charts such as solar returns.
- Rebuild the Swiss Ephemeris runtimes for Node and browsers. If you serve your
  own WASM URL, deploy the binary that ships with this version alongside the
  updated JavaScript package.

## 7.1.0 - 2026-11-25

- Add `getPanchanga` (`kaabalah/astrology`) and the `astrology:panchanga`
  command: the Hindu almanac day (sunrise to sunrise) at a place, in the Lahiri
  frame. Tithi, nakshatra, nitya yoga and karana come at sunrise, at the given
  time, and as every span of the day with exact start and end.
- The panchanga also gives:
  - the lunar month (amanta and purnimanta, adhika and kshaya months) and ritu
  - Shaka and Vikram years with the South Indian and Jovian samvatsaras
  - Rahu Kala, Yamaganda and Gulika
  - the 30 muhurtas with their Vedic names and deities, Abhijit, Brahma
    muhurta and Dur Muhurta
  - Varjyam, Amrit Kaal and Choghadiya
  - the Sarvartha Siddhi windows
- Each table follows the oldest text found (Muhurta Chintamani, Narada Samhita,
  Taittiriya Brahmana, Siddhanta Shiromani, Brihat Samhita, Prashna Marga), and
  `method` states each convention. Choghadiya has no classical source and is
  marked as such. Times match Prokerala's panchang to the printed minute.
- `getPlanetaryHours` accepts `sunriseDefinition`: the default stays the
  almanac sunrise (upper limb with refraction), and
  `disc-centre-without-refraction` gives the Hindu rising, which the panchanga
  uses by default.
- Add 941 bilingual solar-return-to-natal contact descriptions and accept the
  ten planets, mean node, Chiron, Ascendant and Midheaven on either side of the
  directed lookup. Add conditional solar-return references for dignity reversals, adverse angles, Ibn Ezra’s annual-to-natal
  planet-position rules, annual rulers and overlays, and Morin’s reception conditions.
  Planetary conjunction sources include the 1559 Latin witness of Abū Maʿshar
  and Brian Clark’s class notes on outer planets contacting the natal Sun.
  Class-grounded syntheses fill the remaining major-aspect combinations
  within the calendar's geometric bounds.
- Expand the within-return aspect bank to 214 major-aspect descriptions
  and the directed same-sign bank to 100 solar-return descriptions.
- Add 340 bilingual ordinary transit descriptions, expanding the directed
  bank to 840 major-aspect combinations. The mean North Node and Chiron
  are available on both sides, and the natal Ascendant and Midheaven
  are available as targets.

## 7.0.0 - 2026-11-21

- Add 1,331 bilingual timing descriptions across 19 JSON banks, with immutable
  entry and text getters in `kaabalah/astrology` and `kaabalah/numerology`.
  Coverage includes 500 directed transit-aspect profiles, sky retrogrades by
  planet and sign, Moon phases and signs, lunations, sign ingresses, seasonal
  festivals, planetary rulers, profections, progressions, solar returns,
  Firdaria, nakshatras and their 108 padas, Vimshottari lords, personal months,
  pinnacles and the Fibonacci year. English is the default; `pt` locales select
  Portuguese. Unsupported combinations return `undefined` without fallback.
- Complete natal retrograde sign coverage for Uranus, Neptune and Pluto. All
  eight planets from Mercury through Pluto now have twelve natal sign and
  twelve natal house descriptions; lookups require finite negative longitude speed.
- **Breaking:** Firdaria node majors are undivided: `subPeriods` is empty and
  `currentSub` is `null` during North and South Node periods. Consumers must
  handle nullable `currentSub`. `nodeSubPeriodStart` is deprecated and ignored.
- Correct the solar-return captivity aphorism's annual-house condition to
  annual VII corresponding to natal VIII, retaining the annual Ascendant in
  natal II and the other conditions.

## 6.25.0 - 2026-11-20

- `kaabalah/astrology`: `findLunations` returns the exact instants of the new
  moon, first quarter, full moon and last quarter in a window, with the Sun's
  and the Moon's longitude and the Moon's sign at each. `phases` limits the
  search. Eclipses are not computed.
- `findProgressedPerfections` returns the real-life instants at which a
  secondary-progressed body (the Sun to Mars by default) is exactly in a major
  aspect to a natal point, in a window of real dates. It uses the time key and
  the `yearLength` option of `getSecondaryProgressions`, so a returned
  `exactDate` passed to it as `target` gives the body at the exact aspect.
  Progressed angles are not searched.

## 6.24.0 - 2026-11-20

Cycles: what is active for a person on a day, and what changes ahead. Nothing
that existed changes its results.

- `kaabalah/semantic`: `buildCycleMapData` and `getCycleTreeMarkers` put a
  day's cycles on the Tree as sphere and path shares, from plain data (transit
  aspects and placements, time lords, personal numbers). The rules are in
  `KAABALISTIC_CYCLE_WEIGHTS`: only the five major aspects within 1 degree
  count; each lights the sphere of its aspect type, the sphere of the natal
  planet it touches and that planet's path when it has one (the Sun to
  Saturn); an aspect involving a current time lord (firdaria major or
  sub, profection, maha or antar dasha) weighs double; the Moon is the only sky
  placement; shares are transits 60, time lords 20, numerology 20, renormalized
  over the systems present. `getAspectTightness` and `getAspectWeight` take an
  optional orb range.
- `kaabalah/astrology`: `getPlanetaryHours` gives sunrise, sunset, the day
  ruler and the 24 planetary hours at a place, with the hour containing the
  instant asked. Polar day and night return a typed unavailable result. Pass a
  time zone: without one the weekday comes from the longitude.
- `findStations` and `findRetrogradePeriods` return the stations in longitude
  of Mercury through Pluto, and the retrograde periods overlapping a window
  with their true opening and closing stations.
- `findDeclinationStations` and `findEquatorCrossings` return the turning
  points of a body's declination (with an out of bounds flag) and its
  crossings of the celestial equator, for the Sun through Pluto.
- `findSeasonalPoints` and `getSeasonalPosition` give the eight points of the
  year: the equinoxes, the solstices and the midpoints at 15 degrees of the
  fixed signs. A season name is given only when a hemisphere is passed.
- `findIngressWindows` returns each sign ingress with the moment its effect
  begins, using the lead times of the Muhurta Chintamani
  (`INGRESS_LEAD_TIMES`: Sun 5 days, Mercury and Venus 7, Mars 8, Moon 3
  ghatis, Jupiter 2 months, Rahu 3 months, Saturn 6 months). Tropical signs.
- Jyotish: `isVargottama`, and a `vargottama` flag on the D9 placements of
  `getVargaChart` (same sign in the D1 and the D9, in the frame of the
  longitude passed).

## 6.23.0 - 2026-11-19

- Add Portuguese (pt-BR) keywords for the 22 Ark Annus, item for item with the
  English ones. `TAROT_ARKANNUS_DATA.<CARD>.keywordsPt` sits next to `keywords`
  (the English list and the existing shape are unchanged), and
  `getTarotCardProfile(lookup, language)` now returns `keywords` in that
  language (English by default, Portuguese for `pt`/`pt-BR`). `TarotCardProfile`
  gains an optional `keywords` field, present for the major Ark Annus only.

## 6.22.1 - 2026-11-19

- **Changes results for some dates.** The personal month is now the month
  investigated plus the double-digit personal year (the value before the final
  reduction), then reduced. It used to add the single-digit year. Example:
  personal year 14/5 in June is 6 + 14 = 20, reduced to 2 (it was 6 + 5 = 11).
  A year with no two-digit step (a sum such as 2004 going straight to 6) adds
  its final value, and a master year (11, 22, 33, 44) is added as written; the
  sum is reduced with the same master policy as before (`masters: "preserve"`
  keeps 11/22/33/44, `"reduce"` does not). This applies to
  `calculatePersonalMonths`, `calculatePersonalCycles`, the `personal-month`
  layer, the snapshot, the calendar frame (`calendar-month`, and `calendar-day`
  through it), `numerology:cycles`, `numerology:snapshot` and
  `numerology:timeline`. The method ids become `birthday-personal-month/v2` and
  `calendar-personal-year-month-day/v2`. For a person born on 1990-05-17, 2 of
  the 12 personal months of the 2026 birthday year change; across birth dates
  roughly one personal month in ten differs.
- Keep `src` and `reviewNotes` as empty compatibility arrays on description
  entries. The bundled description data contains only text and keywords.

## 6.22.0 - 2026-11-19

- Add CLI commands for the 6.21.0 library functions: `astrology:condition`
  (`getPlanetaryCondition`, `--rulers=traditional|modern`), `astrology:rulers`,
  `astrology:varga` (`--division=<n>|all`, with the Karakamsha and houses from
  it for D9), `astrology:yogakarakas` (`--ascendant=<sign>` or birth data),
  `tree:map` (the weighted Tree of Life birth map, `--name` for gematria; no
  birth time means numerology and gematria only) and `tree:paths` (house
  quests, Lightning Path, Serpent Path and `HOUSE_SPHERES`).
- Description entry fields `src` and `reviewNotes` are empty compatibility
  arrays. `astrology:describe` returns description text and keywords.
- Document that `numerology:cycles` reports `currentPersonalMonth` and
  `currentPersonalPeriod` as zero-based indexes (the personal month value agrees
  with `numerology:snapshot`).

## 6.21.0 - 2026-11-19

- The Tree of Life birth map is weighted. Every marker from
  `buildKaabalisticMapData` carries a `weight` (table exported as
  `KAABALISTIC_MARKER_WEIGHTS`): Sun, Moon and Ascendant 5, Mercury, Venus and
  Mars 4, Jupiter, Saturn and MC 2, other points 1; Kaabalistic Life Path 5,
  day 4, month 3, year 2; gematria synthesis 4, individuality and personality
  3, letters 1 each and at most 3 per path. The map gains `rawWeightsById`,
  `weightsById` (percentage points, with astrology 50, numerology 30 and
  gematria 20 as system shares, rebalanced when a system is absent),
  `rankedSpheres` and `rankedPaths`. `countsById` is unchanged in meaning but
  now includes the two new layers below.
- Two new astrology layers on the map. `decan-sphere`: a body also lights the
  sphere of its decan (cardinal Chokhmah, Binah, Chesed; fixed Geburah,
  Tiphareth, Chesed; mutable Hod, Yesod, Malkuth) at half its placement
  weight. `aspect-sphere`: each aspect lights one sphere (conjunction Kether
  through opposition Malkuth, none for Tiphareth), weighted by how tight it is
  and by the two bodies involved, and capped at 5 per sphere.
- Add `kaabalah/semantic` chart readings in English and Portuguese:
  `buildHouseQuests` ("Persistent quest for identity", one per house from the
  sign on its cusp), `buildLightningPath` and `buildSerpentPath` (the eleven
  sphere carriers read by sign, Kether to Malkuth and back), with their tables
  and `HOUSE_SPHERES`.
- Add `kaabalah/astrology` planetary condition: `getDispositors` (chains,
  final dispositors and loops, with `TRADITIONAL_RULERS` or `MODERN_RULERS`),
  `getMutualReceptions` (domicile, exaltation and mixed),
  `getPlanetSectStatus`, `PLANETARY_JOYS` and `isInJoy`, `getStationStatus`
  (a speed-based approximation), and `getPlanetaryCondition(chart)`, which
  returns all of it per body.
- Add Jyotish divisional charts and Jaimini helpers: `getVarga` and
  `getVargaChart` for the sixteen Parashari vargas (D1 to D60), and
  `getKarakamsha` / `getSvamsa`, `housesFromKarakamsha`, `getRasiDrishti`,
  `getRasiDrishtiOnSign`, `getYogakarakas` and `getParivartana`. All are pure
  arithmetic on longitudes in the frame the caller chooses.

## 6.20.1 - 2026-11-19

- Tarot card images come from the CloudFront distribution
  (`https://d1u8antvu60ox0.cloudfront.net/tarot`) instead of the S3 bucket.
  Same paths, cached at the edge.
- Fix the English spelling of sextile in the 22 planet-pair aspect
  descriptions, which read "in sextil".

## 6.20.0 - 2026-11-17

- Add the `astrology:describe <kind> [keys...]` CLI command, a lookup for
  every bilingual astrology description. A combination with no available text
  returns `found: false` with exit code 0.
- Add 599 bilingual astrology descriptions: Descendant by sign, signs on house
  cusps, retrograde planets by sign and by house, Vertex and Antivertex, and
  planet-pair aspects. New getters: `getHouseCuspSignDescription`,
  `getRetrogradePlanetSignDescription`, `getRetrogradePlanetHouseDescription`,
  `getVertexContactDescription` and `getAspectPairDescription`, each with an
  `Entry` form. `getAngleSignDescription('dc', sign)` now returns text.
- Add 550 more bilingual astrology descriptions: Sun sign with Ascendant (144),
  the 360 symbolic degrees, four dignity statuses, the decan concept and 36
  decan profiles, and the five remaining house 6 cusp signs. New getters:
  `getSunAscendantDescription`, `getSymbolicDegreeDescription` with
  `getSymbolicDegreeNumber`, `getDignityStatusDescription` and
  `getDecanDescription`. `getPointSignDescription('vertex', sign)` reads the
  Vertex house account of the sign's natural house, and
  `getPointHouseDescription` for Lilith reads the sign account of the house's
  natural sign.

## 6.19.0 - 2026-11-17

- Retell the eleven-step `descent` as the core movement, in English and
  Portuguese: the idea becomes light, then sound, is expressed, planned with
  good feelings, weighed, harmonized, kept in silence, organized, checked for
  foundation and manifested. Add `DESCENT_MOVEMENT`, `getDescentMovement` and
  localized `movement` names: the right column expands, the left contracts
  and the middle balances. The Yesod gloss becomes "the foundations".

## 6.18.0 - 2026-11-16

- Name the Jyotish equatorial method Dhruva consistently in metadata and documentation.

- Add twelve bilingual directed lunar-node house-axis accounts with explicit shared role/house lookups.

- Add bilingual North/South Node sign profiles with separate astronomical roles and qualified learning themes.

- Add bilingual astronomical north/south lunar-node concepts through explicit role getters.

- Add bilingual diurnal/nocturnal sect concepts with physical-horizon definitions and luminary associations in profection contexts.

- Add eight bilingual natal retrograde planet profiles with typed lookups gated by available finite negative longitude speed.

- Add twelve bilingual Lilith-sign profiles shared by mean/true interpretation lookups, preserving each mode’s supplied sign and explicit house gaps.

- Add a bilingual Lilith concept shared by the verified mean/true chart-key lookups, with whole-chart and latent-intensity qualifications.

- Add twelve shared bilingual Chiron sign-or-house profiles with explicit typed lookup aliases and one shared entry per account.

- Add a bilingual Chiron concept through the typed additional-factor lookup, with mythic framing and interpretive qualifications.

- Set the four bilingual element temperament labels to sanguine for fire, choleric for earth, phlegmatic for air and melancholic for water.

- Add twelve bilingual Fortune-house profiles with typed point/house lookups and field-of-experience themes.

- Use Portuguese and English minor-aspect display names while retaining canonical API keys.

- Add twelve bilingual Fortune-sign descriptions with typed point/sign getters.

- Add a bilingual Part of Fortune concept with a typed chart-point lookup.

- Add nine bilingual aspect-type profiles using existing typed aspect keys,
  with interpretive qualifications.

- Add four bilingual angle concepts with typed chart-angle keys.

- Add two bilingual polarity profiles with typed getters and explicit classification gaps.

- Add three bilingual modality profiles with canonical typed keys
  and ordinary/esoteric interpretation distinctions.

- Add four bilingual classical element profiles with typed
  chart-classification keys and immutable entries.

- Add twelve bilingual basic sign profiles with typed lookups
  and qualified expressions independent of evolutionary-level assignment.

- Add ten bilingual basic planet profiles with typed getters,
  immutable metadata and separate planetary-symbolism context notes.

- Add twelve bilingual Imum Coeli-sign descriptions, with typed
  angle lookups, interpretive qualifications and immutable entries.

- Add twelve bilingual Midheaven-sign descriptions using actual
  chart-angle keys, with interpretive qualifications.

- Add twelve bilingual Ascendant-sign descriptions, typed chart-angle
  lookups and immutable entries, with unsupported angle combinations left explicit.

## 6.17.0 - 2026-11-16

- Revise the descent wording in the reading reference: new one-line `step`
  texts, the same wording on the matching `rung` ranks, Binah spoken
  preferably aloud, and Geburah weighing pros against cons (stumbles,
  discipline, cost) with the return to Kether when the cons prevail.

- Add twelve bilingual house-theme profiles with typed lookups,
  immutable entries and interpretive qualifications.

- Add twelve bilingual natal Pluto-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Neptune-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Uranus-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Saturn-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Jupiter-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Mars-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Venus-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Mercury-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Moon-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Sun-house descriptions,
  with typed one-based lookups and interpretive qualifications.

- Add twelve bilingual natal Pluto-sign descriptions,
  with typed lookup coverage, interpretive qualifications.

- Add twelve bilingual natal Neptune-sign descriptions,
  with typed lookup coverage, interpretive qualifications.

- Add twelve bilingual natal Uranus-sign descriptions,
  with typed lookup coverage, interpretive qualifications.

- Add twelve bilingual natal Saturn-sign descriptions,
  with typed lookup coverage, interpretive qualifications.

- Fix numerology cycles and Fibonacci to use the completed (birthday) age, give
  the repeating seven-year labels the real current block after age 49
  (`currentAgeBlockIndex`, `absoluteIndex`), make day ordinals DST-proof, anchor
  the personal-month phase of 29 February births on the nominal month, type
  `personalMonths` as exactly twelve entries, keep years 1-99 as written, make
  `calculateCycles` throw for an invalid `Date`, and report an unavailable soul number
  and third personal period (instead of `0`) for a blank name in
  `calculatePersonalCycles`. See the migration guide.

- Add the numerology schedule API on civil dates (`getNumerologySnapshot`,
  `generateNumerologyTimeline`, `getNumerologyMethodMetadata`): birthday-based
  personal years, twelve months and three periods, 52-day heptads (seventh to the
  next birthday), seven-year cycles, Fibonacci cycles, a distinct calendar frame
  with a personal day, pinnacles, challenges and life periods as named conventions,
  explicit short-month policies, nominal versus clipped intervals, optional
  death/horizon limits, and explicit unavailability for missing names.

- Add partial birth dates (`describePartialBirthDate`,
  `summarizeBirthDateCandidates`) that report invariants and possible sets without
  ever selecting a date, and civil-date and JSON/Markdown tabulation helpers
  exported from the package root.

- Fix sect to depend on the Sun's geometric altitude instead of its house, so it is
  identical in every house system (the Lot of Fortune follows), and add the sect-
  reversed Lot of Spirit, Moon phase with an approximate illumination label, and
  `getEssentialDignities` (Dorothean triplicity, Egyptian bounds, face lords,
  positive-dignity peregrine). `getSect(sunHouse)` is deprecated.

- Fix whole-sign composite houses to start at the composite ascendant sign, define
  the antipodal midpoint rule and composite angles, report conventions and notices,
  and add `getSynastryFromCharts` / `getCompositeFromCharts` / `getTransitChartFromChart`
  for already-computed charts.

- Fix exact transit events: `exactDate` is now a verified root and a true UTC
  instant, `exactOrb` is the angular residual, every aspect crossing is reported
  from signed-angle bracketing with station insertion and per-body scan steps, and
  near misses are separate optional closest approaches. Coverage is a finite-grid
  qualification, not a completeness proof.

- Add return finders (Saturn, Jupiter, nodal, lunar, Uranus opposition, any body),
  return-pass timelines, and solve the solar return to 0.001 s with residual and
  bracket metadata (`returnPrecisionSeconds`).

- Add typed point IDs, orb policies (including `PTOLEMAIC_PLUS_QUINCUNX`) resolved at
  aspect generation with motion, tight-contact sorting and axis-aware counts,
  input-quality charts (`getQualifiedChart`: recorded, rectified, untimed, partial)
  with time provenance, several house systems from one calculation, house overlays,
  Davison charts, secondary progressions and solar arcs with declared conventions,
  and bounded profection and firdaria timelines.

- Add Jyotish: the Dhruva equatorial nakshatra
  method ported to TypeScript, a Lahiri sidereal comparison, chara karakas, and
  Vimshottari and Yogini dashas with explicit year lengths. Validation is recorded
  in `JYOTISH_METHODS`; exact date parity with other software is not claimed and
  Yogini is not matched to another program's output.

- Add bulk collections (`computeCollection`, `iterateCollection`) with one chart per
  person, deterministic order, per-item errors, progress and cancellation, cache
  keys (`buildChartCacheKey`), `getCapabilities`, and ephemeris provenance
  (`getSwissEphInfo`, `calculatePlanetPositionDetailed`, `strictEphemeris`).

- Make Swiss Ephemeris initialisation throw a typed `SwissEphError` (and fail when
  the `.se1` files cannot be read instead of silently using Moshier), stop logging
  initialisation errors with `console.error`, make native ESM initialise, throw a typed
  `SWISSEPH_HOUSES_UNAVAILABLE` error for Placidus/Koch above the polar circle (opt-in
  `houseSystemFallback`), and report Jyotish ephemeris usage with `strictEphemeris`.

- Reject impossible calendar dates in the CLI (`2026-02-30` exits `INVALID_DATE`)
  and read years 0001-0099 as written.

- Add the guides "Dates, time and input quality", "Bulk and collection workflows"
  and "Migrating to the calculation-fix release", the Jyotish module page, and ADRs
  0005-0008.

## 6.16.0 - 2026-11-16

- Resolve the public Swiss Ephemeris runtime and WASM asset exports to the
  current Node and browser builds.

- Add twelve bilingual natal Jupiter-sign descriptions,
  with typed lookup coverage, interpretive qualifications.

- Add the eleven-step descent to the reading reference: `step` (one line) and
  `descent` (told in full) for every sphere, Daath as step 4, in English and
  Portuguese, with `DESCENT_ORDER`, `DESCENT_STEPS` and `getDescentStep`.
  `rung` keeps the ten pip ranks unchanged.

- Add twelve bilingual natal Mars-sign descriptions,
  with typed lookup coverage, interpretive qualifications.

- Add twelve bilingual natal Venus-sign descriptions, retaining
  interpretive qualifications without guaranteed relationship outcomes.

- Add twelve bilingual natal Mercury-sign descriptions with
  interpretive qualifications and no fallback for unsupported planet sets.

- Add twelve bilingual natal Moon-sign descriptions with
  aspect-condition qualifiers and paired keywords; retain unsupported sets as gaps.

- Add `--language pt-BR` to localize CLI help, display content, errors and
  I Ching records while preserving JSON keys and error codes.

- Add twelve bilingual natal Sun-sign descriptions, immutable
  entries and typed getters, preserving calculation behavior and English defaults.

- Use Portuguese wording for minor tarot meanings and Pajem in localized
  card names.

- Add typed Portuguese Ifa calculation labels through `getIfaText`;
  Odu calculations remain unchanged and no interpretation catalog is introduced.

- Add `getAstrologyLabel` for Portuguese decan, dignity, firdaria, profection
  and aspect display names without changing calculation identifiers.

- Add Portuguese semantic symbol, marker and map labels through optional language
  arguments, preserving glyphs, IDs, correspondence targets and counts.

- Add Portuguese tree descriptions through `getTreeDescription` and
  `getTreeNodeDescriptions`, covering all three systems and shared core metadata.

- Add Portuguese gematria individuality, personality and synthesis meanings through
  `getGematriaData`.

- Add Portuguese access to all eight numerology text tables through
  `getNumerologyData`.

- Add Portuguese translations for all 514 classical I Ching texts through
  `getHexagramText` and `getIChingReadingContent`, retaining Chinese and English.

- Add Portuguese spread and slot labels, descriptions and notes through
  `getTarotSpread(id, language)` and `listTarotSpreads(language)`.

- Add Brazilian Portuguese tarot names and deck meanings through language arguments
  on `getTarotCardProfile` and `getTarotRepresentation`.
  Centralize duplicated English tarot meanings while preserving existing exports.

- Tree SVG: highlights are proportional. An activation's explicit `strength` is drawn
  as given (the 0.56 floor now applies only when strength is derived from count and
  total), sphere halos and path glows share one scale, and a lit path keeps its
  sphere-to-sphere colours unless the activation carries its own colour.

## 6.15.0 - 2026-11-16

- Reading weights: Daath now lights through Scorpio, since Pluto rules Scorpio and
  Pluto is Daath's planet. A major or a court that carries Scorpio (Temperance, the
  Queen of Cups) is one hit on Daath, and a birth placement in Scorpio answering that
  card is another. A court's address at Daath still counts for nothing.
- Add bilingual plain-language hexagram descriptions to `kaabalah/iching`
  (`getHexagramDescription`). The classical text is unchanged.
- Document `kaabalah/iching` alongside the other modules.

## 6.14.0 - 2026-11-16

- Add structured reading rules to `kaabalah/semantic`: card resolution,
  chart projection, Tree weights and connections across birth, horary and day charts.
- Extend conscious element connections to horary and day charts;
  day charts never contribute a rising or houses.
- Include all matching chart-cusp houses and explicitly selected-house priority,
  plus sign ruler/card/placement context marked for human review. Contextual
  priority stays separate from Tree counts.
- Add approved bilingual Mythic Tarot figures, scenes and divinatory content, and
  Papus and Egyptian major scenes alongside existing deck descriptions, with
  Ark Annu and sphere terminology normalized as requested.
- Add bilingual reading reference tables and Portuguese hexagram names.

The real-panel fixture retains Hod 7, Yesod 3, Malkuth 2, path 20 three times
and path 21 twice. Rendering and app sentence templates remain consumer-owned.

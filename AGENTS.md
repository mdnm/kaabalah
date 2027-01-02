# AGENTS.md — Kaabalah Project Guide

## Build & Development Commands

```bash
npm run build          # Build with tsup (outputs CJS + ESM)
npm run dev            # Build in watch mode
npm run typecheck      # tsc --noEmit (must stay green)
npm run test           # Run all tests
npm run test:watch     # Run tests in watch mode
npm run test:coverage  # Generate coverage report
npm run test:ui        # Run tests with visual UI
```

To run a single test file:
```bash
npx vitest run src/path/to/file.test.ts
```

## Architecture Overview

TypeScript library for esoteric calculations. Exports **11 tree-shakable modules**: `kaabalah/core`, `kaabalah/numerology`, `kaabalah/astrology`, `kaabalah/gematria`, `kaabalah/tarot`, `kaabalah/iching`, `kaabalah/ifa`, `kaabalah/maya`, `kaabalah/tattwa`, `kaabalah/semantic`, `kaabalah/visual`. The package also exports the Swiss Ephemeris runtime assets as `kaabalah/swisseph-runtime` and `kaabalah/swisseph-wasm`.

Tests are colocated with source files (`*.test.ts`). Framework is Vitest with V8 coverage.

Full API documentation lives at [docs.kaabalah.com](https://docs.kaabalah.com/) (source in `docs/`).

## Non-Obvious Gotchas

### Astrology WASM Setup

The astrology module uses Swiss Ephemeris compiled to WebAssembly. Tests require environment variables:
- `WASM_PATH` — Path to swisseph.wasm (files in `wasm/build/`)
- `EPHE_PATH` — Path to ephemeris data (files in `ephe/`)

Both folders are committed: they are the runtime the package ships, and a clean checkout must build and publish without copying anything in. Keep `ephe/` a real folder (npm skips symlinks). Rebuild `wasm/build/` only with `wasm/scripts/compile.sh` and commit the result. `prepublishOnly` ends with `scripts/check-pack-contents.mjs`, which stops a publish whose tarball lacks them.

### Core: Branded NodeIds

`NodeId<T>` uses branded types. Use `id(type, value)` to create and `parseId(nodeId)` to extract values. Don't construct node ID strings manually.

### Core: Factory Pattern

`kaabalah` is the only tree system; the Hermetic and Lurianic systems were removed in 8.0.0, so do not add system branches. Never instantiate `TreeOfLife` directly. Use `createTree({ system, parts })` or `getCanonicalTree({ system, parts })` (cached; prefer it for read-only use).

### Core: sphere profiles, path profiles and tree sections

`src/core/sphere-profiles.json` (`getSphereProfile`), `src/core/path-profiles.json` (`getPathProfile`) and `src/core/tree-sections.json` (`getTreeSection`, `getSphereSections`) hold what the spheres, the 22 paths, and the worlds, pillars and triads mean, with `{ en, pt }` in every text field.

- A path's `from`, `to`, letter, card and correspondence are read from the graph, never stored.
- The content is authored by Mat. Do not fill a gap from other traditions: Daath has a short profile. `expression` (balance, excess, lack) exists for every sphere; for Kether, Chokhmah, Daath and Malkuth it is drafted from their planet (Neptune, Uranus, Pluto, Earth) and their own virtues, vices and attributes. There is no `heaven` or `elementalRelation` field: the planet comes from the graph.
- Nothing from the tree of death goes into the library: no shadow spheres, no tunnels, no names and no correspondences of them. The gestures of the ark annu stay out too.
- Comments and docs never mention where the content was taught (classes, lessons, handouts). The editorial sources are in the gitignored `provenance/` folder.

### Core: body correspondences

Part `body` (`src/core/body-correspondences.json`, `BodyTypes`) adds limbs, dhatus, doshas, tastes and grains; the `kaabalah-body-westernAstrology` bridge links planets and signs to them, every edge citing its verse (BPHS 3-4, Phaladeepika 2.28). It also links each of the seven grahas to the existing `westernElement` node of its tattva (BPHS 3.20; Phaladeepika 2.27 for the Sun and Moon), Jupiter's ether to `westernElement:Ether`; it adds no element nodes. It links no sphere or path. Each cell follows the verse cited, and other readings go in `BODY_CORRESPONDENCES_METHOD.notes`; the sign doshas stay BPHS 4.5. Rahu and Ketu are in the lookups (`getPlanetBodyCorrespondences`) but not in the graph. The texts say symbolic, not medical; keep it so.

### Gematria: name reading

`src/gematria/index.ts` only re-exports; the calculation is in `calculate.ts`, so `src/gematria/name/` can use it without an import cycle. There, each reading is its own function over `parseName` (text or parsed name), and `getNameReading` only gathers them with the gematria: add a new reading the same way. `kaabalah/numerology` imports gematria, so gematria never imports numerology (master numbers come from `EXTENDED_MASTER_NUMBERS`).

- The name functions take their letters from `calculateGematria` and its Ark Annu numbers from the graph; never add a letter table. A digraph is one letter in counts and shares, but two written letters for `missingLetters`.
- Absent numbers compare the letters' own values with 1 to 9: M (40) does not fill 4, it only shows in `reducedFrom`. Dual-letter neighbours never cross a word.
- `getNameSoulLevel` reads all it is given; `getNameReading` passes the first name only (`firstName` for compound names), always 1 to 9, with the master number kept beside it.
- `NAME_THEMES` ties one theme to each of the 22 Ark Annus; its share of the letters is the measure, so don't add bands. An opposition is the farthest letter (1 and 22, up to 11 and 12). Don't invent texts for a dual letter's neighbours. Comparing two spellings of a name is out of scope by decision.

### Chakras

`src/core/chakras.json` (`getChakraProfile`) holds the seven chakras; `getStrongestChakra` (`src/numerology/chakra.ts`) finds the one of a birth date.

- The four blocks (day, month, two halves of the year) are each summed once and not reduced again: 19 stays 10.
- 8 and 9 are read on the Tree by colour (Hod is the sacral, Yesod the third eye); `halvedChakra` keeps the other reading of 8 (half, the heart). 9 has no whole half.
- `sphere` matches the chakra by colour, not by its height on the Tree (the crown is Binah). Its planet comes from the graph, so don't store one.
- `mantraNote` (LAM on Do, rising to AUM on Si) and `frequencyNote` (the note of the hertz) are two different scales; keep both. The personal note is `mantraNote`. The texts are symbolic, not medical.

### Civil Dates (new numerology API)

`src/civil-date.ts` holds the timezone-free `CivilDate` helpers (`parseCivilDate`, `civilDayOrdinal`, `completedYears`, `anniversaryInYear`, ...). The numerology schedule facade (`src/numerology/schedule.ts`, `partial-date.ts`, `life-stages.ts`) takes `"YYYY-MM-DD"`/`CivilDate` only, with half-open intervals. Use these instead of `new Date(...)` arithmetic. They are exported from the package root, not from a module sub-path. `src/numerology/core.ts` holds the primitives shared with `index.ts` (keeps the facade free of import cycles).

### Astrology: sect, exact events, derived charts

- Sect comes from the Sun's geometric altitude (`src/astrology/sect.ts`), never from the Sun's house; `getSect(sunHouse)` is deprecated.
- Exact transit/return events use the shared signed-angle root solver (`root-solver.ts`, `returns.ts`, `transit-events.ts`): `exactDate` is a verified UTC root, `exactOrb` the residual; near misses are separate `closestApproaches`. The scan is finite-grid, not a completeness proof.
- Derived charts (composite, Davison, progressions, solar arcs, overlays) are separate methods with their conventions echoed in `method`/`notices`; do not conflate composite with Davison.
- Swiss sidereal mode and topocentric state are process-wide: change them only inside synchronous `withSwissEphState` / `withSiderealMode` scopes.
- Jyotish (`src/astrology/jyotish/`): Dhruva (equatorial, GC-anchored) is not Lahiri and not Swiss mode 36; its anchor is the apparent place of Sgr A* (proper motion, precession, nutation, aberration, the same corrections the bodies have), checked against ERFA, so never go back to a mean place or to the origin of galactic coordinates (266.405); keep tropical rasis/houses independent of the nakshatra frame; `JYOTISH_METHODS` is the validation statement (do not fit constants).
- Strength and avasthas (`jyotish/relationships.ts`, `drishti.ts`, `shadbala.ts`, `avasthas.ts`, `tara.ts`): relationships are read from the affected planet's row. Lajjitaadi use natural relationships and the D1 by default (`varga` reads another division with sign aspects); `mode: "weighted"` needs Shad Bala in virupas unless `weights: "virupa"`; its rules (Kshobhita by one malefic enemy aspect, the Sun joining a friend gives Mudita and Kshobhita, Svastha) follow the later reading and stay the default (`rules: "masters"`); the older all-three-krura reading exists only as the `rules: "heart"` option (`lajjitadiRules` in `getAvasthas`, `--lajjitadi-rules`), so don't make it the default. Weighted totals (`masters`) count each causing planet once per side, at its largest influence (sign plus joining or aspect is one measure); the two sides stay apart, and `heart` keeps the older sums. In an enemy's water sign the sign gives Kshudhita and only an enemy's aspect gives Trishita (`enemyWaterSign: "kshudhita"`, default under both rule sets; `"trishita"` is the older reading). Planets join only in the same rasi; two rasis of one lord join only with `sameLord: true` (the earlier reading, independent of `rules`). Keep both options off the default. `calculateShadBala` stays pure (no Swiss call); `getShadBala`/`getAvasthas` gather the facts, including Yamakoti facts in `facts.yamakoti` when `varaBasis: "yamakoti"`. Ishta/Kashta follow BPHS 28 (average) by default, with the Sun's Shad Bala cheshta (its ayana bala). Each `*_METHOD` constant lists the convention chosen where texts differ (special aspects additive and uncapped, Creation-count year/month lords checked against the BPHS 27.13 example, Chandra Avastha `text` vs `example`); don't change one without its source. `frames.signedAngleBetween(a, b)` is `a - b`.
- Shad Bala defaults (`shadbala.ts`): dig is the arc on the prime vertical and kendradi the Campanus bhava with the cusp in the middle (`houses: "ecliptic"` for longitude and whole signs); mulatrikona 45 counts in all seven vargas by the degree inside the varga sign, and the Moon in all of Taurus and Mercury in 0-20 Virgo count with it; drekkana is male, neuter, female; paksha counts Mercury as a benefic and the Moon is not doubled; ayana uses the 45/33/12 khandas and the Sun's is not doubled; nathonnatha runs between true midnight and true noon; cheshta uses modern mean longitudes for every planet and averages along the shorter arc. A private test pins every component and lists the reasoned differences from other calculations; keep a difference only with a reason. Don't bring back an almanac table for the sighrocca of Mercury: the printed one adds its correction (6.67) where the bija it comes from is subtracted. `mercury` in `getAvasthas` only takes `MercuryRule`; left out, the paksha bala counts Mercury as a benefic and the Lajjitaadi use the majority.
- Hindu rising (`solar-events.ts`): a Swiss search that starts minutes after a sunrise returns the next one inexactly (22 minutes at 64 degrees near a solstice); `nextSunEvent` searches again from near the result. Don't call `calculateRiseTransit` with `HINDU_RISING_FLAGS` directly.
- Compatibility and capacity (`jyotish/compatibility*.ts`, `relationship-capacity.ts`): the default frame is `tropical-dhruva` with the modern tables (checked against a full reference report, kept only in a gitignored `*.private.test.ts`) and `lahiri` with the classical ones; the "modern" tables are one published method (group Vashya, its yoni matrix, equal 30-fold D30 for Kuja, Jataka Tattva Bandhana pairs); "classical" keeps the common classical tables. Readings live in `compatibility-interpretations.json` and `avastha-tara-interpretations.json` as `{ en, pt }`; the selectors pick ids, so a new state needs a JSON entry. Jataka Tattva verse numbers are the printed numerals (checked against the scan); the restricted verses live only in the gitignored `research/` folder, never in the library.
- Gochara, Ashtakavarga and muhurta checks (`gochara.ts`, `ashtakavarga.ts`, `muhurta-checks.ts`): Ashtakavarga tables default to BPHS ch. 66 (variants differ in two cells; every table keeps its fixed total, SAV 337); Gochara counts from the natal Moon on tropical rasis by default and leaves Rahu/Ketu out. Varga variants default to `DEFAULT_VARGA_VARIANTS` (D10 and D24 reversed in even signs, equal D30), by decision; `standard` and `parasari` are the BPHS options. Whatever is defined by the five planetary trimsamsas (deities, Stri Jataka lord, classical Kuja) passes `d30: "parasari"` itself. Rahu and Ketu are the true node in every jyotish function (`DEFAULT_NODE_CONVENTION` in `frames.ts`); the western charts, points and ingresses keep the mean node.
- Compatibility runs echo `frame` and `body` and carry `geometry` (separation, sign counts, relation); Graha Maitri's `inputs.reason` names the rule. `getCompatibilitySummary` copies values from the full result and never computes new ones.
- Navamsa deities (`navamsa-deities.ts`): BPHS 6.12 gives no fixed or dual order, so the default `navamsa-sign` rule reads the navamsa sign's modality (always Deva, Nri, Rakshasa); `santhanam` keeps the translator's parenthetical orders. The Moon decides `path`; the body order (Moon, Venus, Jupiter, Mercury, Mars, Sun, Saturn, lagna) is the ranking taught with the technique, so don't move the Sun up. Nakshatra profiles (`nakshatra-profiles.ts`, `nakshatra-taittiriya.json`) gloss the Taittiriya Brahmana 1.5 words in our own words; never paste a published translation of the sutras.
- Dasha levels and timing (`dasha.ts`, `dasha-timing.ts` pure; `dasha-lookup.ts` ephemeris): every level below the maha divides its parent in proportion from the parent's lord, for Yogini as for Vimshottari; schedules store `depth` levels and `findActiveDasha(..., depth)` computes the rest on demand, so don't store pranas for a whole life. Mudda years for the matcher are chained (`getMuddaYears`: each year opens on the previous one's next return), and each return is a boundary at every level. The event matcher's `chance` is measured from birth over the range, with a half-day floor; it is a base rate, not a proof, and levels are not independent.
- Dasha-lord readout (`dasha-lord.ts` pure, `dasha-lord-chart.ts` ephemeris): it returns facts and rule ids, never prose. The natural karakas (`NATURAL_KARAKAS`) and the chara karaka bhavas (PiK 10, GK 8; seven karakas with the MK also the PuK and a PiK) follow the Jaimini Upadesa Sutras view, not BPHS 32.34; don't swap them. Concrete matters use rasi drishti, cusp welfare uses exact graha drishti from the rasi longitudes. Dignity's temporary relationships always come from the rasi, and its exaltation and debilitation are by degree for the Moon and Mercury (`getDegreeDignity`, also used by Jagradadi and Deeptadi); `getSignDignity` stays whole-sign for the modules that follow other texts (neecha bhanga, Shad Bala, compatibility). The eight-karaka scheme's eighth factor is the lagna, not Rahu.
- Dasha texts (`dasha-texts.ts`, `mahadasha-texts.json`, `antardasha-texts.json`, `yogini-names.json`): BPHS ch. 47 and chs. 52-60 in our own words, with chapter and verses; every effect keeps its conditions as alternative groups of ids from `DASHA_TEXT_CONDITION_IDS`, so a new condition needs an id and a case in `checkDashaCondition`; every condition is checked (null only when transits, the maha lord, or Shad Bala with `strength: "shadbala"`, are not given). Conditions are read on the rasi. The defaults (`DASHA_TEXT_DEFAULTS`) follow how the texts are read for dashas, so keep them: natural friendship (not compound), strength by dignity (not Shad Bala), the Sun no malefic to Mercury (`sunAfflictsMercury` false), and Rahu and Ketu read through their sign lord (dignity, lordships, vargas); BPHS 47.35-36's node signs (`NODE_SIGN_DIGNITY`) are only the `nodeDignity: "bphs"` option, and the nodes have no friends. Remedies are typed items; `for` lists effect indexes. The lords' friendship is data (`relationship`), never prose in the summaries. Where Santhanam's translation departs from the Sanskrit (checked against two other editions), the data follows the Sanskrit. Rahu and Ketu are not on the tree: `getLunarNodeTreeNote` points to their sign lord and Saturn/Mars, so don't add tree correspondences for them.
- Bhava-lord and deeper texts (`dasha-bhava-lords.ts` + `bhava-lord-dasha-texts.json`, BPHS ch. 48; `dasha-deeper-texts.ts` + `dasha-deeper-texts.json`, chs. 61-63, keyed "upper/lower"): checked against the Sanskrit of two recensions, which outranks the translation. The deeper texts' mitigation (in or ruling an angle or trine) is not a BPHS verse but the reading taught for these texts, applied at every level below the antar; keep it a separate fact, not folded into the tones. The dasa-start readout (`readDashaStart`) cites 48.8 and uses natural friendship; an angle is both favourable and `prominent`. `rankAntardashas` reports factors, text counts and important sub-periods and only sorts by them; it never turns them into prose. `marginMinutes` assumes every boundary shifts rigidly with the birth time (true for Vimshottari and Yogini, not for Mudda, which has none).
- Node readout (`node-readout.ts` pure, `node-readout-chart.ts` ephemeris): Rahu and Ketu get no dignity, friends or enemies, so don't add any; they act through their ordinary sign lord (Saturn for Aquarius, Mars for Scorpio) and the grahas joined with them, with Saturn and Mars as secondary. Varga-to-bhava links are computed from the varga number (`getVargaBhavas`), not kept in a table. `halves` (within 90 degrees of a node) and `approach` (which backward-moving node reaches the graha first) are independent: don't merge them. The 60-120 degree zone overlays the halves; it is not a third half. Both use rasi longitudes in every varga.
- Bhava readout and varga profiles (`bhava-readout.ts` pure, `bhava-readout-chart.ts` ephemeris; `varga-profiles.ts` + `.json`): aspects, conjunctions, the nature of the Moon and Mercury and temporary friendships are read once in the rasi and carried into every varga; only sign, house and dignity change, so don't recompute drishti from varga positions here (the Lajjitaadi `varga` option with sign aspects is a separate technique). It reports numbers, with no threshold and no product of virupas and dignity, since none is sourced. A friend's sign is worth 15 in `DIGNITY_VALUES` (the good values add up to 172), not 11. The profiles store texts only; group, bhavas and karakas are computed. Rahu and Ketu receive graha drishti but cast none.
- Rasi dashas (`rasi-dashas.ts`, `kalachakra.ts` pure; `rasi-dasha-chart.ts` ephemeris; `rasiDashaInternals` in `jaimini-dasha.ts` is shared with the first and not public API): sub-periods take each dasha's own rule with the parent sign as the lagna (2.4.34), so don't share one start: Aya the stronger of the parent and its 7th, Chatushtaya its stronger odd angle, Manduka and Yogardha the parent or its mirror, Niryana the 7th from the parent (its `eighths` count forward from every sign, even ones too); Svakendra, Tara and Sva the parent itself, and Trikona too (dated examples rule out its strongest trine). Aya's fixed start is the sign before, never the 6th, and then that sign's parity (1.1.25-26). Tara Arkamsa's nakshatra is Dhruva by default and its dated examples fail with Lahiri. Kalachakra follows the Sanskrit tables where a printed translation differs (Ardra goes with Mrigashira; the reverse wheel's amsa is not the navamsa); its `longitude` balance and `next-pada` continuation are the ones a dated example supports, and it has two levels only. No rule here is inferred, and none may be: a case without a class, a sutra or a dated example returns `unresolved` or is left out (the BPHS Mandooka from an even sign is `even-start`; the BPHS dashas take only BPHS 51 sub-periods). Rasi dashas run one round: don't bring back a second one.
- Door, outside and Second Strength (`dvara-bahya.ts`, `second-strength.ts` pure; dates in `getRasiDashaChart`): the count from the lagna is always forward, and in a varga it starts at the varga's own lagna; an antar counts from its maha. `bahyaByZodiac` is not from the sutras, so keep it a separate field. They apply only to `DVARA_BAHYA_DASHAS`. The Second Strength counts by role (Mercury over Gemini is two), and a debilitated lord, Jupiter or Mercury gives nothing, nor does a debilitated Jupiter protect. A combust one still counts and is only marked (`combust`, `sunSeparation`): it helps less the nearer the Sun, and no source sets a cutoff, so don't add one. An empty sign is read by what aspects it. Both report facts, no verdict.
- Square charts (`src/visual/jyotish-chart.ts`) only draw a `getVargaChart` result; their glyphs are the stroked SVG set. `ayanamsa: "galactic-plane"` reaches only `chart.lahiri` and what `getJyotishChart` reads from it; the other `lahiri` options stay Lahiri.
- Bhava indications (`bhava-indications.ts` + `.json`): `source` separates what BPHS 11.2-13 names from additions, so don't mark an addition `bphs`. The 10th is the father as an individual and the 9th the parents as a unit, by decision. Indications are topics, never a verdict. `getVargaTimeMargins` compares varga signs, not parts, since neighbouring parts can share a sign.
- Chara karakas (`karakas.ts`) hold the only role order: 7 = MK also PuK, 5th PiK; 8 = the lagna as the eighth, Rahu only with `eighth: "rahu"`. The Karakamsha is always one of the seven.
- Deeptadi (`avasthas.ts`): the nine states of BPHS 45.7-9, all that apply reported. Khala is debilitation, Dukhita covers both enemy grades, Vikala excludes the Sun and includes the waning Moon, Kopa is the Sun's sign at any distance. `combust`, `nipeedita` and `retrograde` are facts beside them, not states; don't add Bhita or Shakta back.
- Prime vertical (`prime-vertical.ts`, `brightness.ts`): combustion (Nashta) is the difference between the setting of the planet and of the Sun (oblique descension, `getSettingSeparation`), by decision; the prime vertical is only the `combustion: "prime-vertical"` option, so don't make it the default again. `getAvasthas` (`combust`) and `getRelationshipCapacity` with a birth moment use the same rule; pure calls without a place keep the ecliptic orbs. War (Piidita) is measured on the prime vertical (Campanus `swe_house_pos`) and can disagree with the ecliptic `nipeedita` beside the Deeptadi avasthas; keep both. Shad Bala's `getShadBala` defaults to `yuddha: "prime-vertical"`; the pure `calculateShadBala` stays ecliptic unless given `wars`. War winners (`decidePlanetaryWar`): Venus, then the northern declination, which the verse and the taught practice share. The brightness exception (a usually dimmer planet that is in fact the brighter one wins) stays opt-in: it is meant to be very rare, and plain magnitudes call it in about a third of the wars and overturn the only worked example available.
- Mudda dasa (`mudda.ts` pure, `mudda-chart.ts` ephemeris): `firstPeriod` defaults to `balance` (the rule of the birth dasa's balance: the first lord comes in two fragments); `full` is the other reading, kept as an option. The balance depends on the birth nakshatra frame (Dhruva default). Dignities are Parashara (sign dignity, else compound relation to the dispositor in the varga, its temporary part from the annual rasi), never Tajika. Pair notes live in `dasha-pair-notes.json`.
- Tajika (`tajika.ts`, `tajika-sahams.ts` pure; `varshaphala.ts` ephemeris): the sources are Tajika Nilakanthi (Hayanaratna for Labha); where a later table departs from the text, the text wins (`SAHAM_METHOD.divergences`). Comparisons with any software's printouts stay in gitignored private tests. Friendship is positional only, never the Parashari tables; Saham cusps default to Campanus (`sripati` bhava madhyas are an option); the Panchavargiya navamsa enemy is 1.25 (a quarter, Nilakanthi's table) by default (1.5, a later print, is an option); the return is solved for the exact natal Sun by default (`returnTarget`). Yogas (`tajika-yogas.ts`) list what needs heliacal data under `notEvaluated` instead of guessing; Hadda dasa has no sub-periods; `rectifyBySahams` scores minute offsets by Mudda periods at events.
- `getNeechaBhanga` follows Phaladeepika 7.26-30 only (`NEECHA_BHANGA_METHOD`); later rules (exchange, vargottama) are not in it. `getUntimedRobustness` samples charts and bisects the changes, so a change shorter than `stepMinutes` can be missed.
- Receptions: `getMutualReceptions` (by sign) stays the default of `getPlanetaryCondition`; one-way reception by aspect (`getReceptions`, `receptions: "all"`) follows `RECEPTION_METHOD` (domicile and exaltation, Ptolemaic aspects by sign).
- Adityas (`adityas.ts`): the default frame is the circle (`aditya`, tropical plus 30 degrees): each body keeps its tropical sign's Aditya, but every sign property (lord, parity, hora, trimsamsa, Lajjitaadi) is read on the shifted rasi. A portion's houses are counted from the portion's own rasi, never from the lagna; `forces.houses` is the per-house roll-up. Verdicts come from the weighted Lajjitaadi balance (`getAdityaPlanetVerdict`): Lajjita always fails, Rahu and Ketu take their rasi lord's verdict, and the lagna has no verdict of its own (its three `judges`). The Sun in an enemy's sign is starved but marked `sacrificial`, never removed. Results are facts and ids, not prose. The strongest Aditya (`getStrongestAditya`, `AdityaChart.strongest`) is a count, not a verdict: the rasi in the chart's frame holding the most of the seven grahas (Rahu, Ketu, the outer planets and the lagna never count), ties settled by the First Source of Strength with its default options, all tied Adityas returned when every tier ties. It marks where the energy is focused, not whether it works (that is the verdicts; the strongest Aditya can hold the worst planets). The Sun, Moon, Atmakaraka and lagna lord in it are flags, never weights, and no "best" Aditya is computed. The Aditya Lajjitaadi never uses `sameLord`.
- Jaimini (`jaimini-*.ts`, `padas*.ts`, `argala.ts`, `time-lagnas*.ts`, `yogada.ts`): time lagnas default to the birth Sun (`sunOrigin: "birth"`), the Hindu sunrise at Yamakoti and 60 ghatis from sunrise to sunrise; cusps default to Campanus, like every jyotish readout (the western charts stay Porphyry). Caranavamsa is the primary rasi dasha (navamsa lagna or its mirror for an even sign, always forward, sub-periods by the same rule); Cancer to Aquarius and Capricorn to Leo are a labelled interpretation of "mirror". `getCharaDasha` is the older lagna-started Chara (lagna parity), not Caranavamsa; its `same-rule` antars begin at the parent, like every rasi dasha by its own rule. Drig starts at Mars's sign and the first peak's modality (duals by parity) sets one direction for all three peaks and their listings, and each sub-period level restarts the whole sequence at its parent sign with that sign's direction; `consecutive` peaks and the `bphs` listing are the BPHS reading; the older `direction`, `quarter` and `own-peak` reconstructions had no source and were removed, so don't bring them back. First Strength defaults to `lordReading: "sign"`, `lordDegrees: false` (the latest teaching; it reproduces every worked answer) and has no odd/even tie-break; argala, dasha starts and the strongest Aditya all read these defaults. Rasi dashas build one round only. Focal bhavas use the sign of each cusp, projected into the varga; don't go back to whole signs. `getYogakarakas` (one planet, BPHS 34.13) and the pairs in `getLagnaYogas` (34.19-44) are separate facts; neither replaces the other. The dasha texts accept both by lordship.
- Tests on real people's charts go in `*.private.test.ts` (gitignored), never in committed tests or CLI examples.
- New library text (method strings, notes, docs) names no teacher or author and quotes no one: describe the rule itself. Sources and quotes go in the gitignored `provenance/` folder.
- Panchanga (`jyotish/panchanga.ts`): Nitya yoga defaults to Dhruva and supports tropical and Lahiri via `frame`. The other limbs and calendar use the Lahiri conventions documented in `method`. The vara runs sunrise to sunrise and defaults to Hindu rising (disc centre, no refraction). The Sarvartha Siddhi table follows Muhurta Chintamani 1.28-29 (oldest source; modern panchang sites disagree with each other), so don't "fix" it from a website.
- Tests that need the ephemeris use `await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH })`. To run a script outside Vitest use `npx vite-node` (the source imports `?url` assets that plain `tsx` cannot resolve).

### Dates: Local Noon Convention

The legacy numerology functions (`calculateCycles`, `calculatePersonalCycles`, life paths, ...) read `Date` arguments with **local** calendar getters. (The schedule API takes civil dates and has no such rule.) Construct date-only values at **local noon** — `new Date(y, m, d, 12)`, never `Date.UTC` or bare `"YYYY-MM-DD"` strings (those shift a calendar day at timezone extremes).

### Tarot Numbering

Tarot numbering is tree-scoped, not sequential. The canonical default tree is `kaabalah`. Court/minor suit blocks run `King → Queen → Knight → Page → Ten → ... → Ace`. Use `getTarotCardNumber()` / `getTarotCardByNumber()` rather than hardcoding numbers.

### Tarot Module Import Order

`src/tarot/` layers as `data → arkannus → {index, spreads}`. Never import from `./index` inside the other tarot files — it re-exports them (circular). Importing `arkannus`/`index` builds a canonical tree workspace as an import-time side effect (`ARKANNUS`).

### Semantic: Kaabalistic Overlay Module

`src/semantic/kaabalistic.ts` exports correspondences and marker functions for Tree of Life overlays:
- `getKaabalisticCorrespondenceTargets(lookup)` — returns sphere/path targets for signs, planets, angles, nodes, numbers, or Hebrew letters
- `getAstrologyTreeMarkers(chart)`, `getNumerologyTreeMarkers(date)`, `getGematriaTreeMarkers(text)` — render-ready marker descriptors
- `buildKaabalisticMapData(input)` — combines all markers for mixed map views
- Symbol metadata: `getPlanetSymbolMetadata()`, `getZodiacSignSymbolMetadata()`, `getAngleSymbolMetadata()`, `getNodeSymbolMetadata()` and their `list*` variants

- Weights: every marker has a raw `weight` from `KAABALISTIC_MARKER_WEIGHTS` (placements 5/4/2/1, final numerology and gematria values over reduction steps; the Straight life path weighs 0). `rawWeightsById` holds the capped sums (letters capped per path, aspects capped per sphere).
- Shares: `weightsById` is share-normalized per target type (spheres and paths separately) so astrology, numerology and gematria total 50/30/20 percentage points, renormalized over the systems present. `rankedSpheres` and `rankedPaths` rank by that total as `share`.
- Decan layer: each placement, node and angle also lights a sphere by modality and decan (`decan-sphere`, half the placement weight). Aspect layer: each aspect lights one sphere (`aspect-sphere`, tightness times the pair's placement weights over 10) and is not double counted in `countsById`.
- Cycle map (`src/semantic/cycles.ts`): `buildCycleMapData(input)` and `getCycleTreeMarkers(input)` turn a day's cycles into the same marker and share shapes, from computed data only (`TransitChart.aspects` and `.transitPlanets`, time lord names, `getNumerologySnapshot().calendar`). Buckets are `transits`/`timeLords`/`numerology` (60/20/20) instead of astrology/numerology/gematria.
- Cycle weights live in `KAABALISTIC_CYCLE_WEIGHTS` only: a transit aspect counts when its type is in `transit.aspects` (the five major ones) and its orb is `maxOrb` (1 degree) or less, with tightness rescaled over 0 to `maxOrb` and no per-sphere cap. It gives up to three markers of the same weight: `transit-aspect` on the aspect's sphere, `transit-natal-sphere` on the natal planet's sphere (Malkuth for the ASC, none for MC, nodes, Lilith, Chiron) and `transit-natal-path` on the natal planet's path (the seven classical planets only); all are doubled once when either body is a time lord (`timeLordFactor`), and `countsById` counts the aspect once, on the aspect's sphere. Only `skyBodies` (the Moon) give placement markers, at `skyFactor` of a natal placement. A node lord needs `timeLords.northNodeSign` to light anything. Placement weights, the tightness scale and `pairDivisor` stay in `KAABALISTIC_MARKER_WEIGHTS`.
- `kaabalisticInternals` is the helper bundle `cycles.ts` shares with `kaabalistic.ts`; it is exported for that file only and is not public API.

These are re-exported from `kaabalah/semantic`.

## CLI

The CLI exposes all library modules as commands. Calculations are deterministic. The exceptions are random draws (`tarot`, `tarot:spread --spread-id`, `iching:cast`), `--location` / `--sr-location` geocoding (network), and commands that default to the current date or year (`numerology`, `numerology:cycles`, `numerology:fibonacci` and the `numerology:snapshot|timeline|heptads|personal-cycles|life-stages|partial` family without `--as-of`; `astrology:transits` without `--transit-date`; `astrology:progressions` / `astrology:solar-arc` without `--target-date`; `astrology:solar-return` / `astrology:mudda` / `astrology:varshaphala` / `astrology:profections*` without `--year`; `astrology:firdaria` without `--target-date`; `astrology:tara` and `astrology:gochara` without `--target-date`). Pass those values explicitly for reproducible output. `--as-of` is a civil `YYYY-MM-DD` evaluation date that replaces the implicit clock only when given, and the evaluated day is echoed in the output.

The only command whose stdout is not one JSON document is `astrology:collection --ndjson` (one record per line, with a final `summary` record); `--format=markdown` on the tabular commands prints a Markdown table instead of JSON. Use `kaabalah capabilities --json` for limits, supported points/aspects/frames and the command list.

### Agent Consumption Patterns

1. **Always use `--json --compact`** for structured, minimal output
2. **Use `--fields`** to extract only what you need and reduce token usage
3. **Use `--input-json`** for complex parameters instead of shell escaping
4. **Use `kaabalah help --json`** to discover all commands and their schemas
5. **Use `kaabalah help <command> --json`** for per-command schema
6. **Prefer `--lat`/`--lon`** over `--location` to avoid network dependency
7. **Check error codes** via the `code` field in error JSON responses
8. **Use `--language pt-BR`** only for display text; JSON keys, IDs and error `code` values never change.
9. **Do not redirect stderr into stdout when parsing JSON**: runtime notices such as Swiss Ephemeris path setup go to stderr, while `--json` stdout is exactly one JSON document. Use `--quiet` or `--silent` to suppress stderr diagnostics entirely.
10. **Pass `--house-system` explicitly** when houses matter: the default is Porphyry (`porphyrius`) since 8.4.0, not Placidus. The natal JSON names it in `houseSystemName`; `kaabalah capabilities --json` reports `astrology.defaults.houseSystemName`.
11. **Relationship analysis**: follow the ordered recipe in `docs/src/content/docs/getting-started/agent-recipes.md` ([online](https://docs.kaabalah.com/getting-started/agent-recipes/)); use `astrology:compatibility --summary` and quote `geometry` and `inputs.reason` instead of working numbers out in prose.

### CLI Internals

- **WASM/ephe paths**: CLI resolves paths relative to `__dirname/../wasm/build/` and `__dirname/../ephe/`. These are passed explicitly to `getSwissEph({ wasmPath, ephePath })` because the default `?url` import resolution breaks in the bundled CJS output.
- **Overrides**: `--wasm-path` / `--ephe-path` (or `KAABALAH_WASM_PATH` / `KAABALAH_EPHE_PATH`) override the bundled assets. Config precedence is flags > environment > `./kaabalah.config.json` > user config (`$XDG_CONFIG_HOME/kaabalah/config.json` or `~/.config/kaabalah/config.json`); supported keys are `json`, `compact`, `houseSystem`, `timezone`, `wasmPath`, `ephePath`, `googleMapsApiKey` (`src/cli/runtime/config.ts`).
- **Localization**: `--language pt-BR` is applied through `cliText()` (`src/cli/texts.json`); every new user-facing CLI message needs an `en`/`pt` entry there.
- **Astrology lazy-loaded**: `import("./astrology")` is dynamic so WASM overhead only applies when the `astrology` command runs.
- **dotenv**: `.env` is loaded via `import "dotenv/config"` at the top of `src/cli.ts`. `GOOGLE_MAPS_API_KEY` is required for `--location` geocoding (uses Google Places API New text search endpoint).
- **Geocoding**: Uses `https://places.googleapis.com/v1/places:searchText` REST endpoint (not `@googlemaps/js-api-loader` which is browser-only).
- **TTY detection**: If `!process.stdout.isTTY`, JSON mode is auto-enabled. `--no-json` overrides this.

### Error Contract

All errors in `--json` mode return:

```json
{"error":true,"code":"ERROR_CODE","message":"Human-readable description"}
```

Exit code is always `1` on error.

Typed library errors reuse these codes (no extra code): invalid or out-of-range dates and strict-ephemeris mismatches are `INVALID_DATE`; unknown options/aspects/points/profiles, bad ranges, manifests and orb policies are `INVALID_ARGUMENT`; missing time, location or birth value is `MISSING_ARGUMENT`; missing Swiss Ephemeris assets are `WASM_INIT_ERROR`. `src/cli/runtime/errors.ts` (`classifyLibraryError`) holds the mapping and also applies to errors a command did not catch. Messages end with a separate hint sentence (`Run "kaabalah help <command>" ...`).

**Error codes:** `INVALID_DATE`, `INVALID_ARGUMENT`, `MISSING_ARGUMENT`, `UNKNOWN_COMMAND`, `CARD_NOT_FOUND`, `INDEX_OUT_OF_POOL` (`tarot:spread --method=conscious`), `INTERNAL_ERROR`, `GEOCODE_ERROR`, `WASM_INIT_ERROR`, `INVALID_JSON`

### Input Limits

- Text input: max 1000 characters
- `--max-results`: capped at 10000
- Date range: year 0001-9999, real Gregorian calendar days only. `src/cli/runtime/validation.ts` validates the day with `parseCivilDate` before any `Date` is built, so `2026-02-30` and `1900-02-29` exit `INVALID_DATE`; years 0001-0099 are built with `civilDateToLocalNoon` because numeric `Date` constructors remap them to 1900-1999
- Numerology schedules: birth years up to 9998; timelines at most about 100 years and 10000 intervals
- Bulk manifests (`astrology:collection`): up to 500 people, 1000 events, 125000 pairs, `--concurrency` 1-64, manifest up to 4 MiB (`--manifest` file or `-`; other `--input-json=-` payloads 64 KiB)
- Latitude: -90 to 90
- Longitude: -180 to 180

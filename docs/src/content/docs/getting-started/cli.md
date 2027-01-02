---
title: CLI Reference
description: Command-line interface for quick Kaabalah calculations
sidebar:
  order: 2
  label: CLI
---

Kaabalah includes a command-line interface for quick calculations without writing code. It exposes every library module as a command, with a stable JSON output and a machine-readable schema (`kaabalah help --json`).

## Installation

```bash
# Install globally
npm install -g kaabalah

# Or run directly with npx
npx kaabalah help
```

## Commands

| Command | Description |
|---------|-------------|
| `gematria <text>` | Calculate gematria for a word or phrase |
| `gematria:name <text>` | Read a name in full: gematria, Ark Annu shares and themes, oppositions, absent numbers and letters, soul level |
| `gematria:reverse <number>` | Find letter combinations matching a gematria value |
| `numerology <date>` | Full numerological profile for a birth date |
| `numerology:lifepath <date>` | Life path number (kaabalistic method) |
| `numerology:cycles <date> [firstName]` | Legacy personal cycles (output family depends on `firstName`); `--as-of` supported |
| `numerology:challenges <date>` | Challenges from birth date |
| `numerology:chakra <date>` | Strongest chakra of a birth date, with its subtle body |
| `numerology:fibonacci <date>` | Fibonacci cycle for the age at `--as-of` (default today) |
| `numerology:snapshot [birth] [firstName]` | Dated snapshot: personal year/month/period, heptad, age cycle, Fibonacci, calendar frame, life stages, method metadata |
| `numerology:timeline [birth] [firstName]` | Bounded intervals between `--from` and `--to` for chosen `--layers` |
| `numerology:heptads [birth]` | Fixed 52-day heptads and seven-year age cycles |
| `numerology:personal-cycles [birth] [firstName]` | Birthday-based personal year, twelve months, three four-month periods |
| `numerology:life-stages [birth]` | Pinnacles, challenges and life periods under a named convention |
| `numerology:partial [birth]` | What a partial birth date can compute; optional candidate summaries |
| `astrology <date> [time]` | Calculate birth chart using Swiss Ephemeris |
| `astrology:wheel <date> [time]` | Render a birth chart as an astrology wheel SVG |
| `astrology:synastry` | Cross-chart aspects between two birth charts |
| `astrology:composite` | Midpoint composite chart from two birth charts |
| `astrology:transits <date> [time]` | Transit aspects to a natal chart |
| `astrology:solar-return <date> [time]` | Solar Return chart for a given year |
| `astrology:profections <date> [time]` | Annual profection (Hellenistic time lord) |
| `astrology:profections:monthly <date> [time]` | Monthly profections for a given year |
| `astrology:firdaria <date> [time]` | Firdaria planetary periods |
| `astrology:davison` | Davison chart (UTC time and place midpoint of two births) |
| `astrology:overlays` | House overlays in both directions for two charts |
| `astrology:progressions <date> [time]` | Secondary progressions with a declared time key and angle conventions |
| `astrology:solar-arc <date> [time]` | Solar-arc directions for an explicit target set |
| `astrology:returns <date> [time]` | Saturn/Jupiter/nodal/Uranus-opposition (and solar) return passes in a UTC window |
| `astrology:profections:timeline <date> [time]` | Annual profection years for an age or date range |
| `astrology:firdaria:timeline <date> [time]` | Firdaria periods in a bounded window, nominal and clipped ends |
| `astrology:jyotish <date> [time]` | Dhruva and Lahiri nakshatras, karakas, Vimshottari and Yogini dashas |
| `astrology:condition <date> [time]` | Planetary condition per body: dispositor chain, dignities, sect, joy, station, receptions; final dispositors and loops |
| `astrology:rulers` | Sign to ruler table, traditional or modern (no birth data) |
| `astrology:jaimini <date> <time>` | Padas, strength, argala, time lagnas, Yogada and sign periods |
| `astrology:varga <date> [time]` | Divisional charts (D1 to D60) with the lagna, tropical by default (`--frame` lahiri or dhruva); Karakamsha for D9 |
| `astrology:yogakarakas [date] [time]` | Yogakaraka planets for an ascendant sign (`--ascendant`) or a birth chart |
| `astrology:shadbala <date> [time]` | Shad Bala of the seven planets in virupas and rupas, each component and the required minimum |
| `astrology:drishti <date> [time]` | Sputa drishti: degree-graded aspects (0-60 virupas) among the planets, nodes and lagna |
| `astrology:avasthas <date> [time]` | Lajjitaadi avasthas (weighted by Shad Bala or virupas, or BPHS), Baladi, Jagradadi and Deeptadi |
| `astrology:tara <date> [time]` | Tara, Chandra Ashtama and Chandra Avastha of a moment, counted from the natal Moon |
| `astrology:dashas <date> [time]` | Vimshottari and Yogini ages, the periods running on dates (`--on`) down to the prana with the Mudda year, and an event matcher (`--events`) |
| `astrology:dasha-lords <date> [time]` | Each dasha lord's agenda, house quality, rasi welfare and keep-or-lose conditions, and chains of lords read from the lord above (`--lords`, `--on`, `--texts`) |
| `astrology:dasha-texts` | Maha, maha/antar, pratyantar, sookshma, prana, bhava-lord and yogini texts with their conditions and remedies, without a chart (`--maha`, `--antar`, `--level`, `--upper`, `--lower`, `--bhava`, `--yogini`) |
| `astrology:nodes <date> [time]` | Rahu and Ketu through their lords: lord from the lagna and from the node, joined grahas, important sub-periods, vargas to examine, completion or development |
| `astrology:planet-summary <date> [time]` | One summary per graha and node: sign, whole-sign house and its group, gentle or cruel with the Moon's quarter, dignity, joined and aspecting bodies with friends and enemies, cusps in its sign, nakshatra and lord |
| `astrology:bhavas <date> [time]` | What reaches each bhava cusp (joined bodies, exact aspects) and, per varga, every body's dignity and effect and the cusp lords; houses from any bhava (`--from`) |
| `astrology:bhava-indications` | What each bhava stands for, without a chart (`--bhava`, `--matter`) |
| `astrology:jyotish-chart <date> [time]` | One varga as a South or North Indian square chart SVG (`--style`, `--division`) |
| `astrology:rasi-dashas <date> <time>` | The twelve Jaimini rasi dashas, and the periods running on dates (`--dasha`, `--on`, `--depth`) |
| `astrology:rasi-dasha-subjects` | Which rasi dasha to read for an area of life, without a chart (`--bhava`, `--division`) |
| `astrology:mudda <date> [time]` | Mudda dasa of a solar-return year (`--year`), each lord read in the annual D1, D60, D45 and D40 |
| `astrology:rectify-sahams <date> [time]` | Birth-time rectification: scores minute offsets by the Mudda periods at known events against the Sahams' activators |
| `astrology:varshaphala <date> [time]` | Tajika annual chart (`--year`): Muntha, office-bearers and year lord, Panchavargiya and Harsha Bala, the Sahams with their Mudda activators |
| `astrology:compatibility` (alias `kuta`) | Vedic relationship compatibility of two charts: the eight kutas on the Moon and Venus, Rajju, Vedha, Mahendra, Stri Dirgha, Kuja dosha, navamsa links and a verdict |
| `astrology:panchanga <date> [time]` | Panchanga of a day at a place: vara, tithi, nakshatra, yoga, karana, masa, samvatsara, Rahu Kala, muhurtas and Sarvartha Siddhi. `--current` shows only the periods active at that minute, with the local planetary hour, Hora, Nadika and Tithyamsa |
| `astrology:hora [date] [time]` | Yamakoti Hora schedule (UTC) and ruler descriptions. Use `--reference` for the weekly table. |
| `astrology:nadika [date] [time]` | Yamakoti Nadika schedule (UTC), 60 per Vara. Use `--reference` for the names, lords and Saturn Vara effects. |
| `astrology:tithyamsa [date] [time]` | The 30 Tithyamsas of the tithi containing a UTC instant. Use `--reference` for the table. |
| `tree:map <date> [time]` | Weighted Tree of Life birth map: ranked spheres and paths with markers |
| `tree:paths <date> [time]` | House quests, Lightning Path and Serpent Path of a natal chart |
| `astrology:collection` | Bulk people/events/pairs from a manifest (single JSON document, or `--ndjson` stream) |
| `capabilities` | Machine-readable capabilities, limits, error codes and the CLI command list |
| `astrology:astrocartography <date> [time]` | Full Astro*Carto*Graphy map |
| `astrology:astrocartography:query <date> [time]` | Query a location for nearby planetary lines |
| `astrology:decans <longitude>` | Decan (face) lookup for a zodiacal longitude |
| `astrology:dodecatemoria <longitude>` | Dodecatemoria (12th part) lookup |
| `astrology:describe <kind> [keys...]` | Bilingual description lookup (placements, aspects, degrees, decans) |
| `tarot [count]` | Draw tarot cards (default: 3) |
| `tarot:card <query>` | Look up a specific card by number or name |
| `tarot:spread [cards...]` | Look up multiple cards by name or number, list/describe spreads, or draw a named spread with `--spread-id` |
| `iching:reading` | Derive a reading from six lines, or from a hexagram and its moving lines |
| `iching:hexagram <n>` | Look up one hexagram with its Han, nuclear, Kaabalah, and sovereign layers |
| `iching:cast` | Cast three coins per line and derive the reading |
| `maya:day <date>` | Tzolk’in and Haab dates, trecena and Year Lord |
| `maya:sign [sign]` | Day-sign correspondences and PNG glyph references |
| `maya:board [date]` | Johnson’s Calendar Board, 20 day signs by 13 columns, optionally marking a date |
| `maya:natal <birth>` | Johnson’s natal chart: five-point cross, Tree of Life, Feathered Serpent, Year Lord |
| `maya:timing <birth> <from>` | Road of Life, personal lunar month, trecena and natal matches for consecutive dates |
| `maya:relationship <first> <second>` | Johnson’s relationship composite, affinities and shared signs with each natal cross |
| `ifa <date>` | Calculate Odu from a date |
| `tree` | Show Tree of Life structure with all nodes, data, and edges |
| `tree:node <id>` | Look up a node and all its correspondences |
| `tree:find [query]` | Find tree nodes by ID, name, or type |
| `tree:types` | List all node types and their counts |
| `tree:layout` | Return canonical Tree of Life layout coordinates |
| `tree:topology` | Return the structural topology, paths, and named routes (lightning, serpent) |
| `tree:sphere [sphere]` | Describe a sphere: meaning, balance, excess and lack, its work, correspondences |
| `tree:path [path]` | Describe a path: spheres, letter and card, meaning, misuse, mantras, correspondences |
| `tree:section [section]` | Describe a world, pillar or triad of the Tree |
| `tree:svg` | Generate a Tree of Life SVG |
| `tree:ascii` | Render a lightweight ASCII Tree of Life preview |
| `help [command]` | Show help, or the JSON schema with `--json` |

### Which commands are deterministic

Every command is a pure calculation except these:

- `tarot` (random draw), `tarot:spread --spread-id ...` (random draw or random shuffle for `--method=conscious`) and `iching:cast` (random coins).
- `astrology --location`, `--sr-location` (network geocoding).
- Commands that default to "today" when you omit a date or year: `numerology`, `numerology:cycles`, `numerology:fibonacci` and the `numerology:snapshot` family (`--as-of`), `astrology:transits` (`--transit-date`), `astrology:progressions` and `astrology:solar-arc` (`--target-date`, today in UTC), `astrology:solar-return`, `astrology:mudda`, `astrology:varshaphala`, `astrology:profections` and `astrology:profections:monthly` (`--year`), and `astrology:firdaria` (`--target-date`). Pass the value explicitly for reproducible output.

## Examples

```bash
kaabalah gematria "Hello World"
kaabalah numerology 1990-01-15
kaabalah numerology:cycles 1990-01-15 John
kaabalah tarot 5 --inverted
kaabalah tarot:card 7
kaabalah tarot:spread "Two of Cups" "The Chariot" 7
kaabalah iching:reading --lines 879777 --json --compact
kaabalah iching:reading --hexagram 30 --moving 2,4 --language pt-BR --json --compact
kaabalah iching:hexagram 25 --json --compact
kaabalah iching:cast --json --compact
kaabalah maya:natal 1961-08-18 --json --compact
kaabalah gematria:reverse 22
kaabalah ifa 1990-01-15
kaabalah astrology 1990-01-15 14:30 --lat=40.7128 --lon=-74.006
kaabalah astrology 1990-01-15 14:30 --location="New York, USA"
kaabalah astrology:wheel 1990-01-15 14:30 --lat=40.7128 --lon=-74.006 --output=chart.svg --json

# Hellenistic techniques
kaabalah astrology:profections 1990-06-15 14:30 --lat=48.856 --lon=2.352 --year=2026 --json --compact
kaabalah astrology:firdaria 1990-06-15 14:30 --lat=48.856 --lon=2.352 --json --compact
kaabalah astrology:solar-return 1990-06-15 14:30 --lat=48.856 --lon=2.352 --year=2025 --json --compact

# Transits
kaabalah astrology:transits 1990-06-15 14:30 --lat=48.856 --lon=2.352 --transit-date=2026-03-17 --json --compact

# Locational astrology
kaabalah astrology:astrocartography:query 1990-06-15 14:30 --lat=48.856 --lon=2.352 --query-lat=51.5 --query-lon=-0.12 --json

# Tree of Life correspondences
kaabalah tree:node path:1 --json
kaabalah tree:node "tarotArkAnnu:The Magician" --depth=2 --json
kaabalah tree:node sphere:Kether --type=tarotArkAnnu --json
kaabalah tree:topology --route=lightning --json --compact
kaabalah tree:svg --output=tree.svg --background=transparent --json

# Brazilian Portuguese display text (JSON keys and error codes stay in English)
kaabalah tarot:card "The Chariot" --language pt-BR --json --compact
```

## Global Flags

| Flag | Description |
|------|-------------|
| `--json` | JSON output (auto-enabled when stdout is not a TTY) |
| `--no-json` | Force human-readable output even when piped |
| `--compact` | Minified JSON (no indentation) |
| `--fields=a.b,c.d` | Filter JSON output to specified dot-paths |
| `--input-json='{"key":"val"}'` | Pass all parameters as a JSON object (use `-` to read from stdin) |
| `--language=pt-BR` | Localize display text: help, human output, error messages, tarot/I Ching/numerology content. `en` is the default. JSON keys, identifiers, and error codes are never translated |
| `--quiet` / `--silent` | Suppress stderr diagnostics and notices (for example Swiss Ephemeris path setup). `--silent` is an alias |
| `--version`, `-V` | Print version |
| `--help`, `-h` | Print help |
| `--debug` | Emit debug logs to stderr (same as `DEBUG=kaabalah:*`) |
| `--trace` | Print stack traces for unexpected fatal errors (human-readable mode) |

With `--json`, stdout is exactly one JSON document. Runtime notices go to stderr, so do not merge stderr into stdout when parsing; use `--quiet` to silence them.

## Language

`--language pt-BR` (any `pt*` value) switches CLI help, human-readable output, error messages, and library display content to Brazilian Portuguese: tarot card names, meanings and spread labels, Tree of Life descriptions, and the 514 classical I Ching texts (which gain a Portuguese `content` field next to `chinese` and `english`). Numerology and gematria commands return numbers only; their Portuguese text tables are available from the library (`getNumerologyData`, `getGematriaData`). Everything that is an identifier stays unchanged: JSON keys, node IDs, enum values, and `code` in error responses.

```bash
kaabalah iching:hexagram 25 --language pt-BR --json --compact --fields=hexagram.text.judgment
kaabalah tarot:card 9 --language pt-BR --json --compact
```

## Configuration

Defaults for a few global settings can be stored in config files or environment variables. Precedence, highest first: command-line flags, environment variables, `./kaabalah.config.json`, then the user config (`$XDG_CONFIG_HOME/kaabalah/config.json`, `%APPDATA%\kaabalah\config.json` on Windows, otherwise `~/.config/kaabalah/config.json`).

| Config key | Environment variable | Meaning |
|------------|----------------------|---------|
| `json` | `KAABALAH_JSON` | Force JSON output (`true`/`false`) |
| `compact` | `KAABALAH_COMPACT` | Minified JSON |
| `houseSystem` | `KAABALAH_HOUSE_SYSTEM` | Default house system |
| `timezone` | `KAABALAH_TIMEZONE` | Default IANA timezone |
| `wasmPath` | `KAABALAH_WASM_PATH` | Swiss Ephemeris WASM runtime path |
| `ephePath` | `KAABALAH_EPHE_PATH` | Ephemeris data directory |
| `googleMapsApiKey` | `KAABALAH_GOOGLE_MAPS_API_KEY` (or `GOOGLE_MAPS_API_KEY`) | Key for `--location` geocoding |

Unknown config keys exit with `INVALID_ARGUMENT`; a malformed file exits with `INVALID_JSON`. A `.env` file in the working directory is also loaded.

## Dates

Dates are `YYYY-MM-DD` real Gregorian calendar days with years `0001`-`9999`. The CLI validates the calendar day before doing anything else, so impossible dates are rejected rather than rolled over: `2026-02-30`, `2026-04-31`, and `1900-02-29` exit with `INVALID_DATE` ("the date does not exist in the calendar"), while `2000-02-29` and `2024-02-29` are accepted. Years `0001`-`0099` keep their full year. This applies to every date input: positional dates, `--transit-date`, `--from`, `--to`, `--target-date`, and `date` fields inside `--input-json`. Dates are read as a calendar day at local noon, so the result does not shift with the timezone of the machine.

Birth and transit times are `HH:MM` or `HH:MM:SS` (seconds matter for annual charts: the ascendant moves about a degree every four minutes, which moves the D60 lagna). Every chart echoes the resolved UTC instant (`dateUtc`; `birthUtc` on the Jyotish commands). For a local chart time during daylight saving time or a skipped/repeated clock hour, the CLI warns on stderr and echoes the resolved zone, offset and clock status in `input.timeNotice`. `--quiet` and `--silent` suppress the warning. Pass `--timezone=UTC` with a UTC time to avoid local clock rules.

## Detailed Command Reference

### gematria

Calculate Hebrew letter values for Latin text.

```bash
kaabalah gematria "Hello World"
kaabalah gematria "Hello World" --json --compact
kaabalah gematria "Hello World" --resolve-paths --json --compact
# Input-json alternative:
kaabalah gematria --input-json='{"text":"Hello World"}' --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--missing` | boolean | false | Show missing gematria values |
| `--percentages` | boolean | false | Show letter percentages |
| `--resolve-paths` | boolean | false | Include Tree of Life sphere/path correspondences for each Hebrew letter |

With `--resolve-paths`, each entry in `includedLetters` gains a `treeTargets` array of `{ targetId, targetType, targetName, mapping, distance }` objects — saving one `tree:node` round-trip per letter. Output grows several-fold; leave it off for compact pipelines.

### gematria:name

Read a name in full: its gematria, the share of each Ark Annu, the regents and the themes, oppositions, dual letters, absent numbers and letters, the soul level of the first name, strength and the next master number. See [Name reading](/modules/gematria/#name-reading) for each field.

```bash
kaabalah gematria:name "Maria" --no-json
kaabalah gematria:name "Ana Maria Costa" --first-name="Ana Maria" --texts --json --compact
# Input-json alternative:
kaabalah gematria:name --input-json='{"text":"Ana Maria Costa","firstName":"Ana Maria"}' --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--first-name` | string | first word | First name for the soul level, such as a compound one |
| `--texts` | boolean | false | Include the texts of the themes, absent numbers and soul level, in the `--language` chosen |

### gematria:reverse

Find letter combinations that match a target gematria value.

```bash
kaabalah gematria:reverse 22
kaabalah gematria:reverse 22 --max-results=50 --min-length=2 --max-length=4 --json
# Input-json alternative:
kaabalah gematria:reverse --input-json='{"targetSynthesis":22,"maxResults":10}' --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--max-results` | number | 20 | Maximum results to return (max 10000) |
| `--min-length` | number | 2 | Minimum letters per combination |
| `--max-length` | number | 6 | Maximum letters per combination |
| `--include-digraphs` | boolean | false | Include digraphs like PH, SH |

### numerology

Full numerological profile from a birth date.

```bash
kaabalah numerology 1990-01-15 --as-of=2026-03-01
kaabalah numerology 1990-01-15 --json --fields=kaabalistic.lifePath.reducedValue,challenges.mainChallenge
```

### numerology:lifepath

Life path number using the kaabalistic method.

```bash
kaabalah numerology:lifepath 1990-01-15 --json --compact
```

### numerology:cycles

Legacy personal cycles. The output family switches on whether `firstName` is present: without it you get the heptad/age-cycle family, with it the personal year, month and period family (with the soul number). The evaluation date is `--as-of` (default today) and is echoed as `asOf`. When the name has no vowels, `soulNumber` and `personalPeriods[2].value` are `{ "available": false, ... }` objects and the text output prints `unavailable`. For predictable output use `numerology:heptads` and `numerology:personal-cycles` below.

```bash
kaabalah numerology:cycles 1990-01-15 --as-of=2026-03-01
kaabalah numerology:cycles 1990-01-15 John --as-of=2026-03-01 --json --compact
```

With a name, `currentPersonalPeriod` and `currentPersonalMonth` are zero-based indexes into `personalPeriods` and `personalMonths` (the text output prints them one-based). The month value is `personalMonths[currentPersonalMonth].value.reducedValue`; it equals `personalMonth.value.value` of `numerology:snapshot` (whose `phase` is the one-based position).

### numerology:challenges

Calculate challenges from a birth date.

```bash
kaabalah numerology:challenges 1990-01-15 --json --compact
```

### numerology:chakra

The strongest chakra of a birth date, with the subtle body and the personal note connected to it, and the profile of the chakra in the `--language` chosen.

```bash
kaabalah numerology:chakra 1990-01-15 --no-json
kaabalah numerology:chakra 1990-01-15 --json --compact
```

### numerology:fibonacci

Fibonacci cycle based on the completed age at `--as-of` (default today).

```bash
kaabalah numerology:fibonacci 1990-01-15 --as-of=2026-03-01 --json --compact
```

### astrology

Calculate a birth chart using Swiss Ephemeris (WASM).

```bash
# With explicit coordinates (no API key needed)
kaabalah astrology 1990-01-15 14:30 --lat=40.7128 --lon=-74.006

# With geocoding (requires GOOGLE_MAPS_API_KEY env var)
kaabalah astrology 1990-01-15 14:30 --location="New York, USA"

# Custom house system and timezone
kaabalah astrology 1990-01-15 14:30 --lat=40.7128 --lon=-74.006 --house-system=koch --timezone=America/New_York

# Time defaults to 12:00 if omitted
kaabalah astrology 1990-01-15 --lat=40.7128 --lon=-74.006
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Latitude (-90 to 90) |
| `--lon` | number | - | Longitude (-180 to 180) |
| `--location` | string | - | Location for geocoding (requires `GOOGLE_MAPS_API_KEY` or `KAABALAH_GOOGLE_MAPS_API_KEY`) |
| `--house-system` | string | porphyrius | House system (see below) |
| `--timezone` | string | - | IANA timezone (e.g. `America/New_York`). Auto-resolved from coordinates if omitted |
| `--max-orb` | number | - | Maximum orb in degrees to include in the aspects array |
| `--aspect-types` | string | - | Comma-separated aspect names, or `major` |
| `--wasm-path` | string | - | Override the Swiss Ephemeris WASM runtime path |
| `--ephe-path` | string | - | Override the ephemeris data directory path |

All Swiss Ephemeris commands (everything under `astrology:` except `decans`, `dodecatemoria` and `describe`) accept `--wasm-path` and `--ephe-path`.

**House systems:** porphyrius (or porphyry), placidus, koch, regiomontanus, campanus, equal, whole-sign, meridian, morinus, krusinski, alcabitius

**The default is now Porphyry.** Earlier releases defaulted to Placidus, so the cusps (and the houses of planets near them) of any command run without `--house-system` can change. To keep Placidus, pass `--house-system=placidus`, set `"houseSystem": "placidus"` in `kaabalah.config.json`, or set `KAABALAH_HOUSE_SYSTEM=placidus`. Porphyry is defined beyond the polar circles, where an explicit `placidus` or `koch` still fails.

Birth charts include an `aspects` array (conjunction, duodecile, octile, sextile, square, trine, trioctile, quincunx, opposition) and a `sect` field (`"diurnal"` or `"nocturnal"`).

### astrology:wheel

Render a calculated birth chart with the canonical `kaabalah/visual` astrology wheel renderer.

```bash
# Return only the SVG string for agent consumers
kaabalah astrology:wheel 1990-01-15 14:30 --lat=40.7128 --lon=-74.006 --json --compact --fields=svg

# Write directly to a file
kaabalah astrology:wheel 1990-01-15 14:30 --lat=40.7128 --lon=-74.006 --background=transparent --output=chart.svg --json

# Input-json alternative, including visual options
kaabalah astrology:wheel --input-json='{"date":"1990-01-15","time":"14:30","lat":40.7128,"lon":-74.006,"wheelOptions":{"background":"transparent","aspects":false}}' --json --compact --fields=svg
```

The command uses the same chart calculation inputs as `astrology`, then renders the resulting `BirthChart`. In JSON mode, normal SVG output is `{ svg, bytes, input, options }`; with `--output`, the SVG is written to disk and JSON returns `{ outputPath, bytes, input, options }`.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Latitude (-90 to 90) |
| `--lon` | number | - | Longitude (-180 to 180) |
| `--location` | string | - | Location for geocoding (requires `GOOGLE_MAPS_API_KEY` or `KAABALAH_GOOGLE_MAPS_API_KEY`) |
| `--house-system` | string | porphyrius | House system |
| `--timezone` | string | - | IANA timezone; auto-resolved from coordinates if omitted |
| `--max-orb` | number | - | Maximum orb in degrees to include in rendered aspect lines |
| `--aspect-types` | string | - | Comma-separated aspect names, or `major` |
| `--width` | string | - | SVG width attribute |
| `--height` | string | - | SVG height attribute |
| `--background` | string | transparent | Background fill color, or `transparent` |
| `--palette` | string | default | `default` or `monochrome` |
| `--title` | string | - | Accessible SVG title and aria-label |
| `--padding` | number | - | Override wheel padding in viewBox units |
| `--exclude-bodies` | string | - | Comma-separated planet/point names to omit from points and aspect lines |
| `--no-zodiac` | boolean | false | Hide zodiac segments, glyphs, and ticks |
| `--no-houses` | boolean | false | Hide house cusps, labels, and angle markers |
| `--no-points` | boolean | false | Hide birth planets, nodes, and vertex |
| `--no-aspects` | boolean | false | Hide aspect lines |
| `--output` | string | - | Write SVG to a file instead of stdout |
| `--viewbox-width` | number | - | Override SVG viewBox width |
| `--viewbox-height` | number | - | Override SVG viewBox height |
| `--viewbox-min-x` | number | 0 | Override SVG viewBox min-x |
| `--viewbox-min-y` | number | 0 | Override SVG viewBox min-y |
| `--wasm-path` | string | - | Override the Swiss Ephemeris WASM runtime path |
| `--ephe-path` | string | - | Override the ephemeris data directory path |

For advanced static SVG options such as custom palettes, compact labels, ring proportions, or explicit `aspectSpecs`, pass a `wheelOptions` object through `--input-json`. CLI flags override matching top-level options.

### astrology:synastry

Calculate cross-chart aspects between two birth charts. Requires `--input-json` with `chartA` and `chartB` objects.

```bash
kaabalah astrology:synastry --input-json='{"chartA":{"date":"1990-01-15","time":"14:30","lat":40.71,"lon":-74},"chartB":{"date":"1992-06-20","time":"09:00","lat":51.5,"lon":-0.12}}' --json --compact
# Read from stdin:
kaabalah astrology:synastry --input-json=- --json --compact < synastry.json
```

Each chart object accepts: `date` (YYYY-MM-DD, required), `time` (HH:MM or HH:MM:SS, default `12:00`), `lat`/`lon` (required), `timezone` (IANA, optional), `houseSystem` (optional). An optional top-level `aspectSpecs` array can override default aspect orbs.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--house-system` | string | porphyrius | House system for both charts |
| `--timezone` | string | - | Default IANA timezone for both charts when omitted in `chartA`/`chartB` |
| `--max-orb` | number | - | Maximum orb in degrees |
| `--aspect-types` | string | - | Comma-separated aspect names, or `major` |

### astrology:composite

Calculate a midpoint composite chart from two birth charts. Same input format as `astrology:synastry`.

```bash
kaabalah astrology:composite --input-json='{"chartA":{"date":"1990-01-15","time":"14:30","lat":40.71,"lon":-74},"chartB":{"date":"1992-06-20","time":"09:00","lat":51.5,"lon":-0.12}}' --json --compact
# Read from stdin:
kaabalah astrology:composite --input-json=- --json --compact < composite.json
```

Returns `compositePlanets` (midpoint longitudes with zodiac positions), `compositeHouses` (midpoint house cusps), and `aspects` (aspects within the composite chart).

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--house-system` | string | porphyrius | House system for both charts |
| `--timezone` | string | - | Default IANA timezone for both charts when omitted in `chartA`/`chartB` |
| `--max-orb` | number | - | Maximum orb in degrees |
| `--aspect-types` | string | - | Comma-separated aspect names, or `major` |

### astrology:transits

Calculate transit aspects to a natal chart. Transit planets are placed in natal houses (not transit houses). Each aspect includes `applying`/`separating`, `retrograde`, and speed `category` (`"slow"`/`"fast"`).

```bash
# Single transit snapshot (transit date defaults to today if omitted)
kaabalah astrology:transits 1990-06-15 14:30 --lat=48.856 --lon=2.352 --transit-date=2026-03-17 --json --compact

# With filters: max orb, aspect types, planet filters
kaabalah astrology:transits 1990-06-15 14:30 --lat=48.856 --lon=2.352 --transit-date=2026-03-17 --max-orb=3 --aspects=major --transit-planets=saturn,pluto --json

# Date range mode — binary search finds exact aspect perfection dates
kaabalah astrology:transits 1990-06-15 14:30 --lat=48.856 --lon=2.352 --from=2026-03-01 --to=2026-04-01 --json --compact

# Custom transit location and timezone
kaabalah astrology:transits 1990-06-15 14:30 --lat=48.856 --lon=2.352 --transit-date=2026-03-17 --transit-lat=40.71 --transit-lon=-74 --transit-timezone=America/New_York --json

# Input-json alternative:
kaabalah astrology:transits --input-json='{"natal":{"date":"1990-06-15","time":"14:30","lat":48.856,"lon":2.352},"transitDate":"2026-03-17","maxOrb":3,"aspects":["conjunction","square"],"transitPlanets":["saturn","pluto"]}' --json --compact
```

Positional args are natal date/time. Transit date is specified via `--transit-date` (default: today) and `--transit-time` (default: 12:00). Transit location defaults to natal location.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Natal latitude |
| `--lon` | number | - | Natal longitude |
| `--location` | string | - | Natal location for geocoding |
| `--house-system` | string | porphyrius | House system |
| `--timezone` | string | - | Natal IANA timezone |
| `--transit-date` | string | today | Transit date (YYYY-MM-DD) |
| `--transit-time` | string | 12:00 | Transit time (HH:MM) |
| `--transit-lat` | number | natal lat | Transit location latitude |
| `--transit-lon` | number | natal lon | Transit location longitude |
| `--transit-timezone` | string | natal timezone | Transit IANA timezone |
| `--max-orb` | number | - | Maximum orb in degrees |
| `--aspects` | string | - | Comma-separated aspect names, or `major` |
| `--aspect-types` | string | - | Alias for `--aspects` |
| `--transit-planets` | string | - | Comma-separated transit planet names |
| `--natal-planets` | string | - | Comma-separated natal planet/point names |
| `--from` | string | - | Range start date — enables date range mode |
| `--to` | string | - | Range end date (requires `--from`) |
| `--step-days` | number | 1 | Step size in days for range scan |

**Range mode:** `--from`/`--to` returns exact aspect perfection dates found via binary search (minute precision).

### astrology:solar-return

Calculate a Solar Return chart — the exact moment the transiting Sun returns to its natal longitude in a given year. The SR chart is cast at that moment for the specified (or natal) location.

In JSON the return instant is `exactReturnDate` (with `exactReturnJd` and `residualDegrees`), and the full annual chart, planets and houses cast at the exact instant with no rounding to the minute, is `solarReturnChart` (its `dateUtc` equals `exactReturnDate`); the natal chart is `natalChart`.

```bash
# Basic solar return for year 2025
kaabalah astrology:solar-return 1990-06-15 14:30 --lat=48.856 --lon=2.352 --year=2025 --json --compact

# Relocated solar return
kaabalah astrology:solar-return 1990-01-15 14:30 --lat=40.71 --lon=-74 --year=2026 --sr-lat=34.05 --sr-lon=-118.24 --json

# Year defaults to current year; time defaults to 12:00
kaabalah astrology:solar-return 1990-01-15 --lat=40.71 --lon=-74 --json --compact

# Input-json alternative:
kaabalah astrology:solar-return --input-json='{"natal":{"date":"1990-06-15","time":"14:30","lat":48.856,"lon":2.352},"year":2025,"srLat":40.71,"srLon":-74}' --json --compact
```

Returns `{ natalChart, solarReturnChart, exactReturnDate, natalSunLongitude, year }`.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Natal latitude |
| `--lon` | number | - | Natal longitude |
| `--location` | string | - | Natal location for geocoding (requires `GOOGLE_MAPS_API_KEY` or `KAABALAH_GOOGLE_MAPS_API_KEY`) |
| `--house-system` | string | porphyrius | House system for natal chart |
| `--timezone` | string | - | Natal IANA timezone |
| `--year` | number | current year | Solar return year |
| `--sr-lat` | number | natal lat | Solar return location latitude |
| `--sr-lon` | number | natal lon | Solar return location longitude |
| `--sr-location` | string | - | Solar return location for geocoding |
| `--sr-house-system` | string | natal house system | House system for SR chart |
| `--max-orb` | number | - | Maximum orb in degrees for aspect arrays |
| `--aspect-types` | string | - | Comma-separated aspect names, or `major` |

### astrology:profections

Calculate the annual profection for a given year. Forces whole-sign houses internally. Returns `age`, `house` (1-12), `sign`, `ruler` (domicile ruler = time lord), `targetYear`.

```bash
kaabalah astrology:profections 1990-06-15 14:30 --lat=48.856 --lon=2.352 --year=2026 --json --compact

# Year defaults to current year; time defaults to 12:00
kaabalah astrology:profections 1990-06-15 --lat=48.856 --lon=2.352 --json --compact

# Input-json alternative:
kaabalah astrology:profections --input-json='{"natal":{"date":"1990-06-15","time":"14:30","lat":48.856,"lon":2.352},"year":2026}' --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Natal latitude |
| `--lon` | number | - | Natal longitude |
| `--location` | string | - | Natal location for geocoding (requires `GOOGLE_MAPS_API_KEY` or `KAABALAH_GOOGLE_MAPS_API_KEY`) |
| `--timezone` | string | - | IANA timezone |
| `--year` | number | current year | Target year |

### astrology:profections:monthly

Calculate monthly profections (12 months from birthday to birthday) for a given year.

```bash
kaabalah astrology:profections:monthly 1990-06-15 14:30 --lat=48.856 --lon=2.352 --year=2026 --json --compact
```

Returns `annualProfection` (same as `astrology:profections`) plus `months[]` — 12 entries with `month` (1-12), `startDate`, `sign`, `ruler`.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Natal latitude |
| `--lon` | number | - | Natal longitude |
| `--location` | string | - | Natal location for geocoding (requires `GOOGLE_MAPS_API_KEY` or `KAABALAH_GOOGLE_MAPS_API_KEY`) |
| `--timezone` | string | - | IANA timezone |
| `--year` | number | current year | Target year |

### astrology:firdaria

Calculate firdaria planetary periods. Sect is auto-detected from the chart.

```bash
kaabalah astrology:firdaria 1990-06-15 14:30 --lat=48.856 --lon=2.352 --json --compact

# With target date and sect override
kaabalah astrology:firdaria 1990-06-15 14:30 --lat=48.856 --lon=2.352 --target-date=2030-01-01 --sect=nocturnal --json

# Input-json alternative:
kaabalah astrology:firdaria --input-json='{"natal":{"date":"1990-06-15","time":"14:30","lat":48.856,"lon":2.352},"targetDate":"2030-01-01"}' --json --compact
```

Returns `sect`, `currentMajor` (planet, years, start/end, subPeriods[]), `currentSub` (planet, start/end; `null` during node majors), `allPeriods[]`.

Day sequence: Sun (10y), Venus (8y), Mercury (13y), Moon (9y), Saturn (11y), Jupiter (12y), Mars (7y), North Node (3y), South Node (2y) = 75 years total.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Natal latitude |
| `--lon` | number | - | Natal longitude |
| `--location` | string | - | Natal location for geocoding (requires `GOOGLE_MAPS_API_KEY` or `KAABALAH_GOOGLE_MAPS_API_KEY`) |
| `--timezone` | string | - | IANA timezone |
| `--sect` | string | auto | Override sect: `diurnal` or `nocturnal` |
| `--target-date` | string | today | Target date (YYYY-MM-DD) |

### astrology:decans

Look up the decan (face) for a zodiacal longitude. Pure math, no WASM needed.

```bash
kaabalah astrology:decans 15 --json --compact
kaabalah astrology:decans 270.5 --json
```

Returns `sign`, `decanNumber` (1-3), `ruler` (Chaldean), `tarotCard` (Golden Dawn), `startDegree`, `endDegree`, `degreeWithinSign`.

### astrology:dodecatemoria

Look up the dodecatemoria (12th part) for a zodiacal longitude. Pure math, no WASM needed.

```bash
kaabalah astrology:dodecatemoria 5 --json --compact
kaabalah astrology:dodecatemoria 227.5 --json
```

Returns `originalSign`, `originalDegree`, `dodecatemoriaSign`, `dodecatemoriaIndex` (0-11).

### astrology:describe

Look up one bilingual description by kind and keys. Pure lookup, no WASM needed.

```bash
kaabalah astrology:describe planet-sign mars Leo --json --compact --fields=text
kaabalah astrology:describe aspect-pair trine sun moon --language pt-BR --json
kaabalah astrology:describe sun-ascendant Taurus Aries --json --compact
kaabalah astrology:describe degree-at 18.5 --json --compact --fields=text
kaabalah astrology:describe decan --json --compact
```

| Kind | Keys |
| --- | --- |
| `planet`, `retrograde`, `vertex-contact` | planet |
| `sign` | sign |
| `house` | house number |
| `element`, `modality`, `polarity`, `sect`, `dignity` | the value (`fire`, `fixed`, `positive`, `diurnal`, `exaltation`) |
| `angle` | `ascendant`, `mc`, `dc`, `ic` |
| `aspect` | aspect name |
| `point` | `fortune`, `chiron`, `lilith`, `vertex`, `antivertex` |
| `node` | `north` or `south` |
| `planet-sign`, `retrograde-sign` | planet, sign |
| `planet-house`, `retrograde-house` | planet, house |
| `angle-sign` | angle, sign |
| `cusp-sign` | house, sign |
| `point-sign` / `point-house` | point, sign / point, house |
| `node-sign` / `node-house` | role, sign / role, house |
| `sun-ascendant` | Sun sign, Ascendant sign |
| `aspect-pair` | aspect, planet, planet (either order) |
| `decan` | sign, decan number 1-3; no keys for the method concept |
| `degree` | sign, ordinal degree 1-30 |
| `degree-at` | ecliptic longitude 0-360 |

Signs are case-insensitive English names. Returns `kind`, `keys`, `found`, `language`, `text`, `keywords`, `pt`, `en`, `src` and `reviewNotes`. `text` and `keywords` follow `--language`. A combination with no authored text is not an error: it returns `found: false` and `text: null` with exit code 0. The `retrograde*` kinds return the retrograde text without checking a chart. `--input-json` takes `{"kind": "...", "keys": [...]}`.

### astrology:condition

The planetary condition of a natal chart (`getPlanetaryCondition`): for each body its sign, house, dispositor and dispositor chain, degree- and sect-aware dignities, sect, joy, station and mutual receptions, plus `finalDispositors`, `loops` and `mutualReceptions`.

```bash
kaabalah astrology:condition 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --json --compact --fields=finalDispositors,mutualReceptions
kaabalah astrology:condition 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --rulers=modern --json --compact --fields=bodies.Sun
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--rulers` | string | traditional | `traditional` or `modern` (Pluto, Uranus and Neptune rule Scorpio, Aquarius and Pisces) |
| `--receptions` | string | mutual | `mutual` (mutual receptions by sign) or `all` (adds one-way receptions by aspect with orb and applying/separating: `receptionsByAspect`, `receptionMethod`, `bodies.*.receivedBy`; see [Receptions](/modules/astrology/#receptions)) |

The natal flags are the same as `astrology` (`--lat`, `--lon`, `--location`, `--house-system`, `--timezone`).

### astrology:rulers

The sign to ruler table. No birth data and no WASM needed.

```bash
kaabalah astrology:rulers --json --compact
kaabalah astrology:rulers --rulers=modern --json --compact --fields=table
```

### astrology:jaimini

Supply the birth time. The time lagnas start from the Sun at birth by default (`--sun-origin=birth`); `--sun-origin=sunrise` starts from the Sun at sunrise. Both measure elapsed minutes from Yamakoti sunrise. Use `--sunrise=hindu` (default), `center-refracted` or `apparent` to compare sunrise conventions. Select tropical or Lahiri signs with `--frame` and mean or true nodes with `--node`.

The default `--time-basis=sunrise-day` divides the measured sunrise interval into 60 equal ghatis. Choose `--time-basis=clock` for fixed 24-minute ghatis. Compare `timeLagnas.elapsedMinutes`, `rateMinutes` and `elapsedGhatis` before comparing Yogada rows.

```bash
kaabalah astrology:jaimini 2000-01-01 12:00 --lat=40 --lon=10 --timezone=UTC --house-system=porphyrius --sun-origin=sunrise --division=all --compare=aries,libra --fields=vargas,firstStrength --json --compact
kaabalah astrology:jaimini 2000-01-01 12:00 --lat=40 --lon=10 --timezone=UTC --house-system=porphyrius --sun-origin=birth --time-basis=sunrise-day --depth=2 --fields=timeLagnas,yogada,caranavamsa,chara,drig --json --compact
```

The division list applies to padas, shares and focal bhavas. Upapada uses the selected tenth cusp. `--tenth-source=mc` selects the midheaven. `--upapada-base` accepts `tenth`, `twelfth`, `second` and `odd-second-even-twelfth`. Use `--trine=bphs` to reverse only the ninth/fifth argala pair. `--counting=forward` changes the relative sign counts for Karakamsha and Kemadruma. `astrology:varga` keeps forward counting unless given `--counting=odd-even`.

Three sign periods are returned. `caranavamsa` is the primary one: it starts at the navamsa lagna, or at its mirror when that sign is even, and always runs forward; the text output prints it as "Caranavamsa from <sign> (navamsa lagna <sign>)" with each sign's years. `chara` is the lagna-started Chara of the older reading. Each schedule covers one round of twelve signs.

Drig follows the first-peak rule by default: it starts at Mars's sign, the first peak's nature sets one direction for the whole sequence, and each antar restarts the sequence from its parent sign. `--drig-peaks=consecutive` (which can repeat or omit signs) and `--drig-listing=bphs` give the BPHS order. `--depth=2` and `--depth=3` opt into equal twelfths with `--antar-order=same-rule` or `bphs`.

First Strength (`firstStrength`, argala and the `bphs` antar order) compares the signs the lords occupy and ends with the count to the lord. `--lord-reading=lord` compares the lords themselves and `--lord-degrees=on` adds the lords' degrees before the count (both off by default: `--lord-reading=sign`, `--lord-degrees=off`). For the complete list run `kaabalah help astrology:jaimini --json`.

### astrology:varga

Jyotish divisional charts (`getVargaChart`) on tropical longitudes by default, with the lagna and the whole-sign house of each point counted from the varga lagna. `--division` takes any supported division (1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60), a comma-separated list (`60,45,40`) or `all`. Each placement's `degree` is its position inside the varga sign, scaled to 0-30 (what the dead-degree and Baladi rules read in a varga). `--frame=lahiri` uses Lahiri sidereal longitudes and `--frame=dhruva` the position on the Dhruva nakshatra circle (`getFrameLongitudes`). When D9 is included the output also carries `karakamsha` (`getKarakamsha`, with the Atmakaraka ranked on the same frame; `astrology:jyotish` reports it for every frame in `atmakarakaByFrame`) and `karakamsha.houses`, the house of each point counted from the Karakamsha.

Each varga also has `angular`: how many of the seven grahas stand in its angles, and which. `--profiles` adds `profile`, what the varga is for (matters, element group, key bhavas and karakas), in the language of `--language`.

Add `--deities` to return each placement's `deity`, `deityLord`, `deitySource`, and `deityConfidence`. `--deity-rule=santhanam` selects the alternate D9 sequence. `--deity-rule=bphs` also selects the BPHS D30 deity names. The D30 deities belong to the five unequal portions, so `deity` and `deityLord` follow those while the placement follows `--d30` (equal by default); an explicit `--d30=equal` gives no deity.

```bash
kaabalah astrology:varga 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --division=9 --json --compact --fields=vargas,karakamsha
kaabalah astrology:varga 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --division=all --json --compact --fields=vargas
kaabalah astrology:varga 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --division=60,45,40 --json --compact --fields=vargas
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--division` | string | 9 | A supported division, or `all` |
| `--node` | string | true | Rahu/Ketu node convention: `mean` or `true` |
| `--cusps` | string | none | Add the twelve bhava cusps projected into each varga: `campanus`, `sripati` or `none` |
| `--frame` | string | tropical | Longitude frame for the vargas and the Atmakaraka: `tropical`, `lahiri` or `dhruva` |

### astrology:yogakarakas

Planets that rule both a kendra and a trikona from an ascendant (`getYogakarakas`). Pass `--ascendant=<sign>` (no birth data needed) or a birth date, time and place, in which case the tropical ascendant sign is used.

```bash
kaabalah astrology:yogakarakas --ascendant=Taurus --json --compact
kaabalah astrology:yogakarakas 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --json --compact --fields=ascendant,yogakarakas
```

### astrology:shadbala

Shad Bala and avasthas default to `--vara-basis=yamakoti --d2=opposite`. Alternatives are `--vara-basis=local` and `--d2=parasari`. `--mercury` says how Mercury is judged: `astrology:shadbala` counts it as a benefic in the paksha bala (`benefic`, default) or by its company (`majority`, `bphs`); `astrology:avasthas` takes `majority` (default) or `bphs`, and a value given there also reaches the paksha bala. The D2 flag also applies to `astrology:varga`.

Shad Bala (`getShadBala`), the six-fold strength of BPHS ch. 27, for the seven planets: sthana (uchcha, saptavargaja, ojayugma, kendradi, drekkana), dig, kala (nathonnatha, paksha, tribhaga, abda, masa, vara, hora, ayana, yuddha), cheshta, naisargika and drik bala, in virupas, with the total in rupas and the required minimum. `method` lists the convention chosen wherever texts and software differ.

```bash
kaabalah astrology:shadbala 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --json --compact --fields=planets.sun.total,planets.sun.required,planets.sun.meetsRequired
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--frame` | string | tropical | Frame for signs, vargas and houses: `tropical` or `lahiri` |
| `--node` | string | true | Rahu/Ketu node convention (used only with `--mercury=bphs`) |
| `--mercury` | string | benefic | Mercury in the paksha bala: `benefic`, or by its company, `majority` or `bphs` |
| `--houses` | string | prime-vertical | Dig and kendradi bala: `prime-vertical` (Campanus, the cusp in the middle of the bhava) or `ecliptic` (arc of longitude, whole-sign houses) |
| `--drekkana` | string | male-neuter-female | Decanates of the drekkana bala: `male-neuter-female` or `male-female-neuter` (BPHS 27.6) |
| `--yuddha` | string | prime-vertical | Planetary war: `prime-vertical` (within 1 degree of apparent longitude from the place) or `ecliptic` (within 1 degree of longitude); Venus always wins, otherwise the northern declination |

### astrology:drishti

Sputa drishti (`getSputaDrishtiMatrix`), BPHS ch. 26: the aspect each planet casts on every other planet, the nodes and the lagna, in virupas. `matrix.<from>.<to>` is the value; `entries` add the angle, the base value and what the special aspect changes. Mars, Jupiter and Saturn follow their special curves (`--special-aspects=curve`, default); `additive` adds 15, 30 and 45 over one sign each instead, and `none` (or `--base-only`) leaves them out. Rahu and Ketu cast no aspect unless `--node-aspects`.

```bash
kaabalah astrology:drishti 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --json --compact --fields=matrix.saturn
```

### astrology:avasthas

The planetary avasthas (`getAvasthas`), each set reported on its own:

- `lajjitadi`: Lajjita, Garvita, Kshudhita, Trishita, Mudita, Kshobhita and Svastha (own sign, no weight). `--mode=weighted` (default) weights each contribution by Shad Bala: every contribution names the planet, its source (`sign`, `conjunction`, `same-lord` (only with `--same-lord`), `aspect`, `fifth-house`, `node-conjunction`, `exaltation`, `mulatrikona`, `own-sign`), the aspect in virupas, the Shad Bala gained or lost and, for losses, the severity (`below-required` or `devastating`). Each planet also gets a `net` figure and a `balance` (favourable and unfavourable totals, the planet that gives most and the one that takes most). `--weights=virupa` weighs without Shad Bala: 60 for a sign or conjunction, the aspect's virupas (`weight` instead of `shadBalaDelta`, no `net`). `--mode=bphs` reports the classic rules as present or absent.
- `other`: Baladi (age), Jagradadi (alertness) and Deeptadi (`state` by dignity, `states` with `vikala` and `kopa`, and the facts `combust`, `nipeedita` and `retrograde`).
- `shayanadi`: the Shayanadi state of the nine bodies (BPHS 45.30-37).

Conjunctions, relationships and aspects are read in the D1 only. `--friendships` sets the relationship table for every set; without it Lajjitaadi and Jagradadi use natural relationships and Deeptadi compound ones.

```bash
kaabalah astrology:avasthas 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --json --compact --fields=lajjitadi.planets.sun
kaabalah astrology:avasthas 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --friendships=compound --no-json
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--frame` | string | tropical | Frame for signs and houses: `tropical` or `lahiri` |
| `--mode` | string | weighted | `weighted` (by Shad Bala) or `bphs` |
| `--weights` | string | shad-bala | Weighted mode: `shad-bala` or `virupa` (60 per sign or conjunction, the aspect's virupas) |
| `--lajjitadi-rules` | string | masters | Weighted mode: `masters` or `heart` (the Sun joining gives only Kshobhita; aspect Kshobhita needs all three cruel planets and an enemy; gains add up) |
| `--enemy-water-sign` | string | kshudhita | Weighted mode, a planet in an enemy's water sign: `kshudhita` (the sign starves; only an enemy's aspect gives Trishita) or `trishita` (the earlier reading: the sign gives Trishita) |
| `--same-lord` | boolean | false | Weighted mode: two planets in different signs of the same lord count as joined (Kshudhita, Mudita, Kshobhita; source `same-lord`), the earlier reading |
| `--friendships` | string | | `natural` or `compound` for every set |
| `--aspects` | string | sputa (weighted), sign (bphs) | Aspect model for Lajjitaadi |
| `--special-aspects` | string | curve | `curve`, `additive` or `none` |
| `--base-only` | boolean | false | Same as `--special-aspects=none` |
| `--shayanadi-amsa` | string | pada | Amsa in the Shayanadi formula: `pada` or `navamsa` |
| `--node-aspects` | boolean | false | Let Rahu and Ketu cast aspects (base curve only) |

### astrology:tara

Tara, Chandra Ashtama and Chandra Avastha (`getPersonalMoonCondition`, *Classical Muhurta* ch. 10) of the moment given by `--target-date` and `--target-time` (UTC; default today at 12:00 UTC), counted from the natal Moon. Nakshatras use Dhruva by default (`--nakshatra-frame=lahiri`) and rasis tropical (`--rasi-frame=lahiri`). The book's Chandra Avastha text and its worked example disagree; `--chandra-avastha-rule=text` (default) follows the text and `example` the example.

```bash
kaabalah astrology:tara 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --target-date=2026-12-06 --target-time=12:00 --json --compact --fields=tara,chandraAshtama,chandraAvastha
```

`astrology:muhurta-checks <YYYY-MM-DD> [HH:MM] --lat --lon` lists fatal degrees, Bandhana yoga, blemish removers and the panchanga lords' dignity for a moment (`--frame`, `--orb`, `--moon-table`, `--bandhana-bodies`, `--vara-basis`). `astrology:varga` takes `--d10` and `--d24` (`reverse-even` by default) and `--d30` (`equal` by default) for the variant divisions.

`astrology:ashtakavarga` prints the natal Ashtakavarga (`--variant`, `--rasi-frame`, `--sodhana`); `astrology:gochara` the transits from the natal Moon for `--target-date`/`--target-time` with Vedha, bindus and the lineups (`--min-planets`).

`astrology:adityas <YYYY-MM-DD> [HH:MM] --lat --lon` prints the Aditya and Rishi of the lagna, the planets, Rahu and Ketu (the full retinue is in the JSON), in the circle frame by default (`--frame=aditya|tropical|lahiri|dhruva`, `--node=mean|true`), and `lagnaAditya`: the lagna's Aditya and Rishi, the bodies in that sign and the lagna lord's Aditya. `--karaka-scheme=7|8` picks the Atmakaraka scheme. `strongest` (printed as "Strongest Aditya: <names> (grahas); decided by <tier>") ranks the occupied Adityas by how many of the seven grahas they hold, ties by the First Source of Strength, with flags for the Sun, Moon, Atmakaraka and lagna lord; it marks the focus, not whether it works. `--lajjitadi-rules=masters|heart` picks the weighted Lajjitaadi rule set of the forces and `--enemy-water-sign=kshudhita|trishita` its reading of an enemy's water sign (both also on `astrology:avasthas`); `--structure` adds the rasi structure of each occupied Aditya; `--forces` adds the beings each body carries in the hora and the trimsamsa, the planets and nodes per being and, in the circle, tropical or Lahiri frame, each planet's Lajjitaadi states. With `--forces` the JSON also has the verdict of every body and portion (nodes through the lord of their rasi, Lajjita deciding against), `forces.houses` (each house with the bodies whose portions light it, counted from each portion's own rasi), `lagnaAditya.judges` (the lagna lord, hora lord and trimsamsa lord with their verdicts), `groups` (relationship camps, adult mind, the Moon's effects) and `elements`.

In JSON, `month.name` is the solar month and `month.lunarApprox` is the approximate lunar label. Each placement gives its direction and nearest cardinal turning point where applicable. The direction summary counts the seven classical planets.

```bash
kaabalah astrology:adityas 1990-06-15 14:30 --lat=48.856 --lon=2.352 --forces --json --compact --fields=lagnaAditya,strongest,forces.strongest
kaabalah astrology:adityas 1990-06-15 14:30 --lat=48.856 --lon=2.352 --forces --json --compact --fields=lagnaAditya.judges,forces.houses
```

`astrology:adityas-compatibility` takes two charts (`--a-date`, `--a-time`, `--a-lat`, `--a-lon`, `--a-timezone` and the same with `--b-`, or `chartA`/`chartB` in `--input-json`) and gives the element compatibility of their Aditya charts: `compatibility.relations` (paired, same or contrary elements, with the working planets on each side), `supplies` and `unreliableSupply` (elements one chart lacks working planets in and the other holds with working, or only failing, planets) and `jupiter`, plus each chart's `elements` and `groups`. `--frame=aditya|tropical|lahiri`, `--node`, `--lajjitadi-rules` and `--enemy-water-sign` as above.

```bash
kaabalah astrology:adityas-compatibility --a-date=1990-05-17 --a-time=14:30 --a-lat=-23.55 --a-lon=-46.63 --b-date=1992-11-03 --b-time=06:15 --b-lat=-23.55 --b-lon=-46.63 --json --compact --fields=compatibility
```

`astrology:mudda <YYYY-MM-DD> [HH:MM] --lat --lon --year=YYYY` prints the Mudda dasa of the solar-return year that opens in `--year` (default: the current year): each period with its lord in the annual D1 and D60, and each antar's house from the maha lord in the D60 with its D45 and D40 dignity. `--first-period=balance|full` (default `balance`) chooses whether the first lord runs the birth balance and closes the year with the rest, or runs whole from the return; `--frame=dhruva|lahiri` picks the birth nakshatra's frame, which changes the balance; `--sign-frame=tropical|lahiri` the annual chart's signs; `--depth=1|2|3`; `--sr-lat`/`--sr-lon` move the annual chart. The JSON echoes `returnUtc`, `nextReturnUtc` and `yearLengthDays`.

```bash
kaabalah astrology:mudda 1990-06-15 14:30 --lat=48.856 --lon=2.352 --year=2026 --first-period=full --json --compact --fields=firstLord,periods
```

`astrology:varshaphala <YYYY-MM-DD> [HH:MM] --lat --lon --year=YYYY` prints the Tajika reading of the solar-return year that opens in `--year` (default: the current year): day or night, the Muntha (house, natal house, building or inward year), the five office-bearers with Panchavargiya Bala, aspect on the lagna and score, the year lord, the Panchavargiya and Harsha Bala of the seven grahas, and the Sahams (Tajika Nilakanthi's fifty plus Roga and Labha from later tables) with their lord and D60 activator. The JSON adds the house cusps, the aspects on the lagna and Muntha and every Saham's D45 and D40 activators. `--sensitivity=N` (0-30) recomputes the lagna and Sahams with the birth time moved by -N..N minutes and reports each D60 sign; `--saham-cusps=campanus|sripati|equal` picks the cusps of the cusp Sahams (Campanus by default, the Sripati bhava madhyas, or equal houses every 30 degrees from the ascendant degree); `--return-target=exact|arcsecond` solves the return for the natal Sun as computed (default) or floored to the arcsecond (also on `astrology:mudda`); `--muntha-fallback=winner|all` chooses when the Muntha lord takes the year (a weak or tied winner, the default, or only when all five are weak or tie); `--sign-frame=lahiri`, `--sr-lat`/`--sr-lon` and `--node` work as on `astrology:mudda`.

```bash
kaabalah astrology:varshaphala 1990-06-15 14:30 --lat=48.856 --lon=2.352 --year=2026 --sensitivity=2 --json --compact --fields=yearLord,muntha,sensitivity
```

`astrology:varshaphala` also prints the houses in focus, the Sahams working this year, the Tajika yogas, and the Patyayini and Hadda dasas; the JSON adds the Dvadashavargi Bala of each graha and each Saham's `effectiveness`. `--patyayini-timing=days|sun` and `--hadda-timing=sun|days` choose how the dasa shares become dates (civil days of `--year-length`, default 365.2422, or the Sun's motion from the return); `--navamsa-enemy=1.5|1.25` sets the Panchavargiya points of an enemy navamsa lord.

`astrology:rectify-sahams <YYYY-MM-DD> [HH:MM] --lat --lon --events=YYYY-MM-DD[THH:MM]:saham,... --offset=N` tries the birth time moved by -N..N minutes and scores each offset by how many events fall in a Mudda maha led by the Saham's D60 activators (`*`) and an antar led by its D45 or D40 activators (`+`); `best` lists the top offsets. Event dates are UTC.

```bash
kaabalah astrology:rectify-sahams 1990-06-15 14:30 --lat=48.856 --lon=2.352 --events=2015-06-20:vivaha,2019-03-01:karma --offset=3 --json --compact --fields=best,rows
```

`astrology:avasthas --readings` and `astrology:tara --readings` add `{ en, pt }` interpretations of each state under `readings` (off by default to keep the JSON small).

`astrology:avasthas` takes `--name-value=1..5` (the value of the first sound of the name) or `--name=Tom` (a guess from spelling, echoed in `nameGuess`) and then adds each body's Shayanadi sub-state (`drishti`, `cheshta`, `vicheshta`) to `shayanadi.planets`.

### astrology:lunar-new-year

Finds the last geocentric Sun–Moon conjunction strictly before the chosen solar ingress. The default `--basis=aditya` uses 0° tropical Pisces. `hindu-tropical` and `hindu-sidereal` use 0° Aries in the tropical and Lahiri frames, respectively. All instants are UTC. Supply both `--lat` and `--lon` to add a mundane chart.

```bash
kaabalah astrology:lunar-new-year --year=2026 --json --compact
```

### astrology:compatibility

Vedic relationship compatibility (`getCompatibility`) of two charts, given as `chartA` and `chartB` in `--input-json` (as for `astrology:synastry`) or as flags: `--a-date`, `--a-time`, `--a-lat`, `--a-lon`, `--a-timezone` and the same with `--b-`. `kuta` is an alias.

- `moon` and `venus` (`--planet`): `flow` (Vedha, Rajju and Stri Dirgha, which decide whether the relationship flows and weigh more than the points), `pointsBand` (ideal 20+, possible 17+, weak 15+, poor), the eight kutas (Varna 1, Vashya 2, Tara 3, Yoni 4, Graha Maitri 5, Gana 6, Bhakoot 7, Nadi 8) with points, inputs and notes, `total` of the scored `max`, `totalOf36`, the Nadi, Bhakoot, Gana, Rajju and Vedha doshas with their cancellations, Mahendra and Stri Dirgha.
- `mars`: Kuja dosha. With the `modern` tables Mars is counted in the 2nd, 4th, 7th, 8th or 12th from the lagna, Moon and Venus in the D1, D9 and D30, and the two counts should be within one. The `classical` tables count the 1st too, in the D1, and two doshas cancel each other.
- `navamsa`: links from each person's Mars and Venus to the other's 7th house and 7th lord, by sign, in the rasi and the navamsa and across them. No points.
- `verdict`: `--policy=strict` (arranged marriage: the Moon and Venus runs good, with the flow intact and 17+ points, and the Kuja counts within one) or `lenient` (a couple already together: the Moon at least acceptable, the rest listed as blemishes). The policy changes the verdict, never the scores.

`--tables=modern` (default) follows a published compatibility report; `classical` uses the widely shared classical tables. `--frame=tropical-dhruva` (the default with the modern tables) reads the signs tropically and the nakshatras on the Dhruva circle, as the published method's own reports do; `lahiri` (the default with the classical tables) reads signs and nakshatras sidereal; `dhruva-sidereal` both from the Dhruva circle. Varna, Tara (modern tables), Gana, classical Vashya, Mahendra and Stri Dirgha depend on who is the man and who the woman: pass `--roles=A=male,B=female` (or the reverse); without roles they are scored only where both orders agree and listed in `skipped`. (For a same-sex couple, give the masculine role as `male` and the feminine as `female`.)

The output also has `measurements` (five statuses), `readings`, `navamsaDeities` (each body's Deva, Nri or Rakshasa navamsa compared, with the Moons' `path` and the bodies on conflicting paths), and `capacity` (each person's own capacity for relationship, with readings). `--planet=all` adds the other grahas and the lagna. The name Varna dosha is optional: `--name-groups=A=eagle,B=snake` gives each first name's sound group (eagle, tomcat, lion, dog, snake, mouse, deer, ram); `--names=A=Ana,B=Charles` guesses the groups from spelling and echoes the guess in `nameGuess`, which you should check because the rule goes by sound.

Each run echoes its `frame` and `body` and carries `geometry` (`separation` in degrees, `signDistance` each way and the sign `relation`, such as `6/8`); the Graha Maitri kuta's `inputs.reason` says whether the points came from the same lord, the 7th-sign rule or the lords' natural relationships. Quote these instead of working the geometry out. The full JSON is large (about 70 KB); `--summary` prints the compact view of `getCompatibilitySummary` (about a sixth of the size): per run the frame, body, points, band, assessment, main issue, flow, doshas present, Stri Dirgha, Mahendra and geometry, then the Kuja counts, measurements, verdict, reading ids and summaries and the capacity reading titles.

```bash
kaabalah astrology:compatibility --input-json=- --roles=A=male,B=female --summary --json --compact < pair.json
kaabalah astrology:compatibility --input-json=- --roles=A=male,B=female --json --compact --fields=moon.kutas,moon.doshas,mars,verdict < pair.json
kaabalah kuta --input-json=- --roles=A=male,B=female --names=A=Ana,B=Charles --fields=measurements,nameGuess,nameVarna < pair.json
kaabalah kuta --a-date=1990-05-17 --a-time=14:30 --a-lat=-23.55 --a-lon=-46.63 --b-date=1992-11-03 --b-time=06:15 --b-lat=-23.55 --b-lon=-46.63 --roles=A=male,B=female --json --compact --fields=measurements,verdict
kaabalah kuta --input-json=- --planet=moon --policy=lenient --no-json < pair.json
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--frame` | string | tropical-dhruva (modern), lahiri (classical) | `tropical-dhruva`, `lahiri` or `dhruva-sidereal` |
| `--tables` | string | modern | `modern` or `classical` |
| `--roles` | string | none | `A=male,B=female`, `A=female,B=male` or `none` |
| `--planet` | string | both | `moon`, `venus` or `both` |
| `--policy` | string | strict | `strict` or `lenient` |
| `--navamsa-deity-rule` | string | navamsa-sign | `navamsa-sign` or `santhanam` (see [navamsa deities](/modules/jyotish/#navamsa-deities)) |

### astrology:panchanga

#### Active periods at one minute (`--current`)

`--current` answers "what is running right now" for one local date and minute at one place. It prints only the periods that contain that instant, each with the local time it ends:

```bash
kaabalah astrology:panchanga 2026-11-28 12:00 --lat=23.1765 --lon=75.7885 --timezone=Asia/Kolkata --current --no-json
```

```text
Active periods at 2026-11-28 12:00:00 (Asia/Kolkata)
  Local planetary hour  Mercury until 2026-11-28 12:14:37
    during this hour of mercury, you can organize an idea or clarify an exchange. ...
  Hora at Yamakoti  #12 Venus until 2026-11-28 12:14:47
    Well-placed Venus favors enjoyment of what the undertaking yields.
  Nadika at Yamakoti  #30 Maitri (Moon) until 2026-11-28 12:14:47
    Favors excavating wells and water storage.
  Tithyamsa  #8 Abhijit / Vidhi · Victory and creation until 2026-11-28 12:18:09
    The middle of the first karana is given special weight when choosing a time, ...
  Vara  Shanivara until 2026-11-29 06:53:42
  Tithi  Panchami until 2026-11-29 03:57:41
  Nakshatra  Punarvasu until 2026-11-28 12:50:29
  Yoga (dhruva)  Brahma until 2026-11-29 02:54:43
  Karana  Kaulava until 2026-11-28 17:15:21
  Muhurta  Samveshana until 2026-11-28 12:36:04
  Choghadiya  Udveg until 2026-11-28 12:14:37
Electional yoga matches · dhruva Moon · Pushya pada 2
  Local Vara  Saturn until 2026-11-29 06:53:42
    Amrita · Supports the longevity of an undertaking.
    Subha · Favorable for beginning beneficial activities.
  Yamakoti Vara  Saturn until 2026-11-29 00:14:57
    Amrita · Supports the longevity of an undertaking.
    Subha · Favorable for beginning beneficial activities.
```

The date and time are local to the place, as in the full Panchanga. Every period is computed for that one instant (`input.instantUtc` in JSON):

- **Local planetary hour**: from the observer's own sunrise, using the almanac sunrise (upper limb with refraction): 12 day hours and 12 night hours. It does not follow `--sunrise`, which only changes the Panchanga's vara.
- **Hora and Nadika**: at Yamakoti, so they are the same everywhere for the same instant. See [Hora, Nadika and Tithyamsa](/modules/jyotish/#electional-timing-at-one-moment).
- **Tithyamsa**: the thirtieth part of the running tithi (24 arcminutes of Moon–Sun elongation).
- **Panchanga**: the running vara, tithi, nakshatra, yoga (in `--frame`) and karana, the muhurta and Choghadiya, and in JSON the `activeWindows` (Rahu Kala, Yamaganda, Gulika, Abhijit, Brahma muhurta, Dur Muhurtas, Varjyam, Amrit Kaal, Sarvartha Siddhi). A window that is not running is `null` or an empty list.

The Nadika line shows the Saturn Vara effect when the Vara is Saturn's. Only Saturn's Vara has a slot-by-slot effect table. On other Varas the line shows the special Nadika guidance (Jyotsna, Sandhya, Maitri) or the description of the nakshatra the Nadika is named after.

Use JSON with `--fields` to keep only what you need. The JSON keys are `date`, `latitude`, `longitude`, `planetaryHour`, `panchanga`, `hora`, `nadika`, `tithyamsa` and `input`:

```bash
kaabalah astrology:panchanga 2026-11-28 12:00 --lat=23.1765 --lon=75.7885 --timezone=Asia/Kolkata --current \
  --json --compact --fields=hora,nadika.name,nadika.varaEffect,tithyamsa.name,panchanga.activeWindows
```

Descriptions in JSON always hold both languages (`{ en, pt }`). `--language pt-BR` translates the text view: labels, planet names and the selected description, for example `Hora em Yamakoti  #12 Vênus até 2026-11-28 12:14:47`.

**Polar day and night.** Where the Sun does not rise or set around the date, the local planetary hour and the Panchanga have no sunrise-to-sunrise day. In JSON both become `{ "available": false, "reason": "polar-night" }` (or `"polar-day"`) with a `message`; the text view prints the message instead. Hora, Nadika and Tithyamsa do not depend on the place and are still given. The command succeeds (exit code 0):

```bash
kaabalah astrology:panchanga 2026-12-15 12:00 --lat=78.2232 --lon=15.6267 --timezone=Arctic/Longyearbyen --current \
  --json --compact --fields=planetaryHour.reason,panchanga.reason,hora.number
# {"planetaryHour":{"reason":"polar-night"},"panchanga":{"reason":"polar-night"},"hora":{"number":17}}
```

#### Muhurta yoga matches

The current view compares Chapter 9 combinations under the local and Yamakoti Vara by default. Select one with `--vara=local` or `--vara=yamakoti`. Use `--nakshatra-frame=dhruva` or `--nakshatra-frame=lahiri` for the solar and lunar nakshatras evaluated by these rules. The `--frame` flag selects the Dina Yoga frame separately.

```bash
kaabalah astrology:panchanga 2026-11-28 12:00 --lat=23.1765 --lon=75.7885 --timezone=Asia/Kolkata \
  --vara=both --nakshatra-frame=dhruva --json --compact --fields=muhurtaYogas
```

In JSON, `muhurtaYogas.local.matches` and `muhurtaYogas.yamakoti.matches` contain the matched rules and bilingual descriptions. `muhurtaYogas.dinaYoga` gives the ordinary daily yoga and its electional classification. `muhurtaYogas.nakshatraRules` gives the solar nakshatra and pada checks. Both new flags select the current view.

#### Full Panchanga

Panchanga of the vara (sunrise to sunrise) containing a local date and time at a place (`getPanchanga`) includes vara, tithi, nakshatra, yoga and karana, each with the limb at sunrise, the limb at the given time, and every span in the day with exact start and end. Also gives the lunar month, Shaka and Vikram years with the samvatsara, Rahu Kala, Yamaganda, Gulika, the 30 muhurtas (Vedic names, deities, Abhijit, Brahma muhurta and Dur Muhurta), Varjyam, Amrit Kaal, Choghadiya and the Sarvartha Siddhi windows from the Muhurta Chintamani table. The time defaults to 12:00 local; a time before sunrise belongs to the previous vara.

```bash
kaabalah astrology:panchanga 2026-11-25 --lat=23.1765 --lon=75.7885 --json --compact --fields=vara,tithi.atSunrise,nakshatra.atSunrise,specialYogas
kaabalah astrology:panchanga 2026-11-25 18:00 --lat=28.6139 --lon=77.209 --timezone=Asia/Kolkata --frame=dhruva --json --compact --fields=yoga.atDate
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` / `--lon` | number | | Place (or `--location`) |
| `--timezone` | string | auto | IANA zone of the place; decides the weekday of the sunrise |
| `--frame` | string | dhruva | Nitya yoga positions: `dhruva` equatorial, `lahiri` sidereal, or `tropical` ecliptic |
| `--sunrise` | string | hindu | `hindu` (disc centre, no refraction, as Indian panchangs print it) or `almanac` (upper limb with refraction) |
| `--current` | boolean | false | Show only the periods active at the given minute, with the local planetary hour, Hora, Nadika and Tithyamsa (see above) |
| `--vara` | string | both in current view | `both`, `local` or `yamakoti` for combination yoga rules |
| `--nakshatra-frame` | string | dhruva in current view | `dhruva` or `lahiri` for the solar and lunar nakshatra rules |

**Nitya yoga now defaults to Dhruva.** Earlier releases summed Lahiri sidereal longitudes. Pass `--frame=lahiri` to keep the earlier yoga, or to compare with a Lahiri almanac. Yoga values include the corresponding `nakshatraId` and `lord`, and the frame used is echoed in `input.frame` and `method.yogaFrame`. The other limbs and the calendar use the library’s Lahiri conventions in every frame.

### astrology:hora, astrology:nadika, astrology:tithyamsa

Standalone schedules for one instant. Unlike `astrology:panchanga`, the date and time are **UTC** (the time defaults to 12:00 UTC) and no place is needed: Hora and Nadika are reckoned at Yamakoti and Tithyamsa from the Moon–Sun elongation, so the result is the same worldwide.

```bash
kaabalah astrology:hora 2026-11-25 06:30 --json --compact --fields=current,description
kaabalah astrology:hora 2026-11-25 06:30 --format=markdown
kaabalah astrology:nadika 2026-11-28 06:30 --json --compact --fields=varaRuler,current
kaabalah astrology:tithyamsa 2026-11-25 06:30 --json --compact --fields=tithi.number,tithi.name,current
```

| Command | Result |
|---|---|
| `astrology:hora` | The Yamakoti Vara (`sunrise`, `nextSunrise`, `weekday`, `varaRuler`), its 24 `horas`, `current`, the active lord's electional `description` and the generic planetary-hour reading of that lord in `planetaryHourDescription` |
| `astrology:nadika` | The same Vara cut into 60 `nadikas` (about 24 minutes each, `nadikaMinutes`), `current`, and `interpretation` |
| `astrology:tithyamsa` | The running `tithi` with its solved `start` and `end`, its 30 `tithyamsas` with solved UTC boundaries, `current`, `interpretation` and `ephemerisUsage` |

| Flag | Description |
|---|---|
| `--reference` | Print the reference table instead of a schedule. Needs no date and no ephemeris. |
| `--format` | `json` or `markdown`. Without it, the output is JSON in `--json` mode (and whenever stdout is not a terminal), otherwise Markdown. |
| `--language pt-BR` | Portuguese headers, planet names and descriptions in Markdown. JSON always carries both `en` and `pt`. |
| `--strict-ephemeris` | `astrology:tithyamsa` only: fail instead of accepting a silent Moshier substitution. |

**Reference tables (optional).** These are static tables from the book, for printing or for building your own UI:

```bash
kaabalah astrology:hora --reference --format=markdown --language=pt-BR   # Hora lords for the 7 Varas, 7 Hora meanings
kaabalah astrology:nadika --reference --format=markdown                  # 60 names, lords for the 7 Varas, Saturn Vara effects
kaabalah astrology:tithyamsa --reference --format=markdown               # 30 names, nakshatras, lords, themes, qualifications
```

In the Nadika table, only Saturn's Vara has a slot-by-slot effect, so its column is headed "Saturn Vara effect". The Tithyamsa table flags the parts that are unfavorable for beneficial activities and gives special guidance for Abhijit / Vidhi (8) and Vidhatri (23). See [Jyotish](/modules/jyotish/#electional-timing-at-one-moment) for the conventions.

### astrology:astrocartography

Generate the full Astro*Carto*Graphy map — MC/IC lines (constant longitudes) and AC/DC curves (latitude-swept points) for all planets.

```bash
kaabalah astrology:astrocartography 1990-06-15 14:30 --lat=48.856 --lon=2.352 --json --compact

# Custom resolution
kaabalah astrology:astrocartography 1990-01-15 14:30 --lat=40.71 --lon=-74 --latitude-step=5 --json
```

Returns `meridianLines[]` (planet, angle, longitude) and `horizonLines[]` (planet, angle, points[]).

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Natal latitude |
| `--lon` | number | - | Natal longitude |
| `--location` | string | - | Natal location for geocoding (requires `GOOGLE_MAPS_API_KEY` or `KAABALAH_GOOGLE_MAPS_API_KEY`) |
| `--timezone` | string | - | IANA timezone |
| `--latitude-step` | number | 1 | Degrees between latitude samples for AC/DC curves |
| `--latitude-range` | number | 66.5 | Maximum latitude to sweep |
| `--house-system` | string | porphyrius | House system |

### astrology:astrocartography:query

Query a specific location for nearby astrocartography planetary lines and paran crossings. This is the primary locational astrology command.

```bash
kaabalah astrology:astrocartography:query 1990-06-15 14:30 --lat=48.856 --lon=2.352 --query-lat=51.5 --query-lon=-0.12 --orb=3 --json --compact

# Input-json alternative:
kaabalah astrology:astrocartography:query --input-json='{"natal":{"date":"1990-06-15","time":"14:30","lat":48.856,"lon":2.352},"queryLat":51.5,"queryLon":-0.12,"orb":3}' --json --compact
```

Returns `lines[]` (all planet/angle lines sorted by distance from query location), `activeLines[]` (within orb), and `parans[]` (paran crossings at query latitude). Each line includes `planet`, `angle` (MC/IC/AC/DC), `distance` (degrees), `active` (boolean), `longitude` (geographic).

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lat` | number | - | Natal latitude |
| `--lon` | number | - | Natal longitude |
| `--location` | string | - | Natal location for geocoding (requires `GOOGLE_MAPS_API_KEY` or `KAABALAH_GOOGLE_MAPS_API_KEY`) |
| `--query-lat` | number | - | Query latitude (required) |
| `--query-lon` | number | - | Query longitude (required) |
| `--orb` | number | 2 | Maximum distance in degrees for active lines |
| `--paran-orb` | number | 1 | Paran crossing orb in degrees |
| `--house-system` | string | porphyrius | House system |

### tarot

Draw random tarot cards (non-deterministic).

```bash
kaabalah tarot 5 --inverted
kaabalah tarot --json
kaabalah tarot 3 --deck=rider-waite --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--inverted` | boolean | false | Include inverted cards |
| `--shuffle-count` | number | 7 | Number of times to shuffle the deck |
| `--deck` | string | - | Add `deckId`, `imageUrl` and description for a deck: `papus_pt`, `papus`, `mythic`, `egyptian`, `rider-waite` |
| `--include-fields` | string | - | With `--deck`, comma-separated legacy card fields to include (`papus`, `egyptian`) |

The count is 1-78 (default 3); anything else exits with `INVALID_ARGUMENT`. In `--json` mode the ritual shuffle delay is skipped, so the command returns immediately; human-facing output keeps the paced shuffle.

### tarot:card

Look up a specific card by number or name (deterministic).

```bash
kaabalah tarot:card 7
kaabalah tarot:card 22 --json
kaabalah tarot:card "The Chariot" --json
kaabalah tarot:card chariot --json
kaabalah tarot:card "The Chariot" --deck=rider-waite --json --compact
kaabalah tarot:card "The Chariot" --deck=papus --include-fields=papus --json --compact
kaabalah tarot:card --decks --json
```

Accepts a card number (1-78) or any part of a card name. Partial name matches return all matching cards. No match exits with `CARD_NOT_FOUND`.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--deck` | string | — | Enrich output with deck-specific `deckId`, `imageUrl`, and description. Valid: `papus_pt`, `papus`, `mythic`, `egyptian`, `rider-waite` |
| `--decks` | boolean | false | List available decks (no card query needed) |
| `--include-fields` | string | - | With `--deck`, comma-separated legacy card fields to include (`papus`, `egyptian`) |

Cards missing from the chosen deck return `"imageUrl": null` rather than an error. An unknown deck id exits 1 with `INVALID_ARGUMENT`.

### tarot:spread

Look up multiple tarot cards by name or number in a single call, or list, describe, and draw the built-in spread layouts.

```bash
kaabalah tarot:spread "Two of Cups" "The Chariot" 7
kaabalah tarot:spread --list
kaabalah tarot:spread --list --verbose --json --compact
kaabalah tarot:spread --describe --spread-id=celtic-cross --json --compact
kaabalah tarot:spread --spread-id=celtic-cross --json
kaabalah tarot:spread --spread-id=event-reading --inquirer-gender=woman --json
kaabalah tarot:spread --spread-id=conscious-reading --method=conscious --indices=1,2,3 --json --compact
kaabalah tarot:spread --input-json=- --json --compact < cards.json
```

Cards that are not found are returned inline as error objects (the command does not exit with code 1 for individual card misses). Useful for resolving a whole spread at once.

Use `--spread-id` to draw a structured spread with slot metadata and resolved cards. Supported IDs are the same `TarotSpreadId` values exposed by the TypeScript API: `quick-insight`, `conscious-reading`, `time-reading`, `dialectic-reading`, `tree-of-life-reading`, `celtic-cross`, and `event-reading`.

Run `kaabalah tarot:spread --list` to discover the supported spread IDs from the CLI, and `--describe --spread-id=<id>` to see one spread's slots and card rules without drawing.

`--method` chooses how the cards are drawn. `random` (default) draws each slot from its eligible pool. `conscious` shuffles the deck and lets you pick from the eligible pool of each slot with `--indices` (1-based, comma-separated, exactly one per slot). An index beyond the pool exits with `INDEX_OUT_OF_POOL`; a wrong number of indices exits with `INVALID_ARGUMENT`.

`event-reading` requires an inquirer gender because its center card is deterministic. Pass `--inquirer-gender=man` or `--inquirer-gender=woman`, or provide it in JSON as `{"spreadId":"event-reading","context":{"inquirerGender":"woman"}}`.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--spread-id` | string | - | Draw (or `--describe`) a built-in spread by ID |
| `--list` | boolean | false | List built-in spread IDs and requirements |
| `--verbose` | boolean | false | With `--list`, include the full slot definitions |
| `--describe` | boolean | false | Describe a spread schema without drawing cards |
| `--method` | string | random | `random` or `conscious` |
| `--indices` | string | - | Comma-separated 1-based pool indices for `--method=conscious` |
| `--shuffle-count` | number | 7 | Shuffles for conscious spreads |
| `--deck` | string | - | Add deck `imageUrl` and description to each card |
| `--include-fields` | string | - | With `--deck`, legacy card fields to include (`papus`, `egyptian`) |
| `--inverted` | boolean | false | Include inverted cards when drawing a named spread |
| `--inquirer-gender` | string | - | Required by `event-reading`; `man` or `woman` |

### I Ching commands

Three commands cover the `kaabalah/iching` module. None of them starts the ephemeris, and JSON stdout is always one document.

| Command | Deterministic | What it does |
|---------|---------------|--------------|
| `iching:reading` | yes | Derive a full reading from stored lines, or from a hexagram number and moving lines |
| `iching:hexagram <n>` | yes | Look up one King Wen hexagram and its fixed layers |
| `iching:cast` | no | Cast six lines with three fair coins each, then derive the same reading |

All three accept `--language pt-BR`. In JSON mode the classical text objects (`judgment`, `image`, each line) then carry a Portuguese `content` field next to `chinese` and `english`; in human mode the whole report is printed in Portuguese. Use `--no-json` for the human-readable report when piping; on a terminal it is the default.

### iching:reading

Derive a reading from six stored lines, bottom to top, or from a hexagram number and its moving lines.

```bash
kaabalah iching:reading --lines 879777 --json --compact
kaabalah iching:reading --hexagram 30 --moving 2,4 --json --compact
kaabalah iching:reading --input-json='{"hexagramNumber":25,"movingLines":[4]}' --json --compact
kaabalah iching:reading --input-json='{"lines":[8,7,9,7,7,7]}' --json --compact
kaabalah iching:reading --lines 767987 --json --compact --fields=lineCode,lineTransforms,oracle
kaabalah iching:reading --lines 879777 --language pt-BR --no-json
```

`lines` is a six-digit string or (through `--input-json`) a six-number array. Values are 6 (old yin), 7 (young yang), 8 (young yin), or 9 (old yang); 6 and 9 move. Line 1 is the bottom line. `--hexagram` takes the King Wen number and `--moving` the moving positions (1 bottom, 6 top, unique, comma-separated); `--moving` may be omitted for a reading with no moving lines. Do not pass `lines` together with `--hexagram` or `--moving`. Invalid input exits with `INVALID_ARGUMENT`; omitting both exits with `MISSING_ARGUMENT`.

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--lines` | string | - | Six line values, bottom to top, such as `879777` |
| `--hexagram` | number | - | King Wen number, used with `--moving`, instead of `--lines` |
| `--moving` | string | - | Moving line positions, such as `2,4` |

The JSON output is the library's `getIChingReading` result:

| Field | Meaning |
|-------|---------|
| `lines`, `lineCode`, `movingLines` | The six values, the same as a string, and the sorted moving positions |
| `cast` | The cast hexagram with its layers: `hexagram` (names, binary, classical text), `han` (納甲, 六親, 世/應), `nuclear`, `kaabalah` (gate, family spheres, ruling Ark Annu, pillars), `sovereign` |
| `transformed` | The same five layers for the transformed hexagram, or `null` when no line moves |
| `lineTransforms` | Before and after for each moving line, in the destination palace and the cast palace |
| `oracle` | The texts the Zhu Xi rule selects (judgment, line texts, or 用九 / 用六) |

### iching:hexagram

Look up one hexagram by King Wen number (1-64), including its Han layer, nuclear figure, Kaabalah layer, and sovereign month.

```bash
kaabalah iching:hexagram 25
kaabalah iching:hexagram 25 --json --compact --fields=hexagram.number,hexagram.hanzi
kaabalah iching:hexagram --input-json='{"hexagramNumber":25}' --json --compact --fields=hexagram.english
kaabalah iching:hexagram 25 --language pt-BR --json --compact --fields=hexagram.text.judgment
```

JSON output is `{ hexagram, han, nuclear, kaabalah, sovereign }`. A number outside 1-64 or a non-integer exits with `INVALID_ARGUMENT`; no number exits with `MISSING_ARGUMENT`.

### iching:cast

Cast three coins per line, six lines, and print the reading. This is the one I Ching command that is not deterministic. It takes no arguments or flags other than the global ones. The result has the same shape as `iching:reading`.

```bash
kaabalah iching:cast --json --compact
kaabalah iching:cast --json --compact --fields=lineCode,movingLines
kaabalah iching:cast --language pt-BR --no-json
```

Store the resulting `lines` (or `lineCode`) if you want to reproduce the reading later with `iching:reading`; nothing in the cast is seeded.

### Maya commands

The Maya commands follow Kenneth Johnson, *Mayan Calendar Astrology: Mapping Your Inner Cosmos* (2011). Dates are supplied explicitly as civil `YYYY-MM-DD` days, counted from midnight. Tzolk’in days use the GMT correlation 584283. JSON results carry a `method` block whose `source` cites Johnson. See the [Maya module](/modules/maya/) for the calendar and chart methods.

| Command | What it does |
|---------|--------------|
| `maya:day <date>` | Tzolk’in and Haab dates, trecena, Year Lord and the sign welcomed at sunset. Coordinates or `--location` add local sunset. `--haab-count classic-gmt` selects the Classic Haab anchor and `--glyphs` adds both glyph references |
| `maya:sign [sign]` | Symbolic correspondences and a PNG reference for one day sign or the full table |
| `maya:board [date]` | Johnson’s Calendar Board: 20 day-sign rows by 13 columns, starting at 8 Chuen. A date marks that day; without one, nothing is marked |
| `maya:natal <birth>` | Birth day, trecena, Year Lord, nine natal positions and eight Feathered Serpent links. `--instant` adds the lunar phase. `--lat` and `--lon` also add the solar quarter |
| `maya:timing <birth> <from>` | For each date from `from`, the Road of Life row, personal lunar month, trecena and natal matches. `--days` accepts 1–260 dates and defaults to 1 |
| `maya:relationship <first> <second>` | Five-point composite reading, both affinity indicators, and shared signs with each natal cross. Swapping the birth dates swaps the natal comparisons |

```bash
kaabalah maya:day 1961-08-18 --json --compact
kaabalah maya:day 2012-12-21 --haab-count classic-gmt --glyphs --json --compact
kaabalah maya:sign chuen --json --compact
kaabalah maya:board 1961-08-18 --json --compact
kaabalah maya:natal 1961-08-18 --json --compact
kaabalah maya:natal 2024-04-08 --instant 2024-04-08T13:17:00-05:00 --lat 32.78 --lon=-96.80 --json --compact
kaabalah maya:timing 1952-04-21 2010-08-21 --days 29 --json --compact
kaabalah maya:relationship 1926-06-01 1914-11-25 --json --compact
kaabalah maya:natal --input-json='{"birth":"1961-08-18"}' --json --compact
```

With `--input-json`, pass `date` (`maya:day`, `maya:board`), `sign` (`maya:sign`), `birth` (`maya:natal`), `birth`, `from` and `days` (`maya:timing`), or `first` and `second` (`maya:relationship`). The optional day fields are `haabCount` and `glyphs`. A missing required date exits with `MISSING_ARGUMENT`, an impossible one with `INVALID_DATE`, and `--days` outside 1–260 or a `from` before `birth` with `INVALID_ARGUMENT`. `--language pt-BR` translates the display text and descriptions. Keys and sign IDs stay the same.

The examples are Johnson’s: 1961-08-18 is 10 Manik, the person born 1952-04-21 (10 Imix) starts a personal lunar month on 2010-08-21 (9 Manik), and the composite of 1926-06-01 and 1914-11-25 is centred on 3 Ix.

The natal command includes the birth Year Lord profile in `descriptions.yearLord`, its number modifier in `descriptions.yearLordNumber`, and the nine positions and eight links in `descriptions.positions` and `descriptions.connections`. For the Sun and Moon reading, `--instant` accepts an ISO timestamp with `Z` or a UTC offset. Its local date must match `<birth>`. Supply both `--lat` and `--lon` to calculate the solar quarter. With `--input-json`, use `instant`, `latitude` and `longitude` alongside `birth`.

The timing command lists Road of Life text once per stage under `descriptions.stages` and observance guidance by civil date under `descriptions.observances`. Each observance records whether the text summarizes a published sign-and-tone example or general day-sign practice.

### Tattwa commands

| Command | What it does |
|---------|--------------|
| `tattwa:schedule <instant>` | Tatwameter periods for the solar day at a location. Supply an ISO timestamp with `Z` or an offset and `--lat`/`--lon` or `--location` |
| `tattwa:svg <tattwa>` | Standalone SVG. `--inner` adds a complementary tattwa and `--output` saves the SVG to a file |

See the [Tattwa module](/modules/tattwa/) for the sunrise convention and examples.

### ifa

Calculate Odu from a date. Returns `leftNumbers`, `rightNumbers` (the digit columns) and the `north`, `south`, `east`, `west` and `center` Odu numbers (1-16).

```bash
kaabalah ifa 1990-01-15
kaabalah ifa 1990-01-15 --json --compact
```

### tree

Show the full Tree of Life graph structure — all nodes with their data and edges.

```bash
kaabalah tree
kaabalah tree --json --compact
kaabalah tree --json --fields=nodes
```

In JSON mode, the output includes `nodes` (with data and related types) and `edges` (all connections between nodes).

### tree:node

Look up a specific node and all its correspondences. This is the key command for traversing the Tree of Life graph.

```bash
# Get a path and all its direct correspondences
kaabalah tree:node path:1 --json

# Get a tarot card's correspondences
kaabalah tree:node "tarotArkAnnu:The Magician" --json

# Walk 2 levels deep (tarot card -> path -> hebrew letter, spheres, element, zodiac)
kaabalah tree:node "tarotArkAnnu:The Magician" --depth=2 --json

# Filter by type — get only tarot cards related to a sphere
kaabalah tree:node sphere:Kether --type=tarotArkAnnu --json

# Get the hebrew letter for a path
kaabalah tree:node path:1 --type=hebrewLetter --json
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--type` | string | - | Filter related nodes by type (e.g. `hebrewLetter`, `planet`, `tarotArkAnnu`) |
| `--depth` | number | 1 | Traversal depth for walking the graph |

### tree:find

Find tree nodes by ID, name, or type. Useful for discovering valid node IDs.

Rahu and Ketu have no node on the tree: a search for either (or for the north or south node, the dragon's head or tail) returns no matches and a `note` saying to read them through the lord of their sign, the grahas joined with them, and Saturn (Rahu) or Mars (Ketu).

```bash
kaabalah tree:find magician --json
kaabalah tree:find --type=planet --json
kaabalah tree:find kether --type=sphere --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--type` | string | - | Filter matches by node type (e.g. `sphere`, `tarotArkAnnu`, `planet`) |
| `--limit` | number | 20 | Maximum matches to return |

### tree:types

List all node types available in the tree and their counts. Useful for discovering valid type names for `tree:node --type` filtering.

```bash
kaabalah tree:types
kaabalah tree:types --json
```

### tree:layout

Return the canonical Tree of Life layout coordinates. Useful for overlays and custom rendering.

```bash
kaabalah tree:layout --json --compact
kaabalah tree:layout --units=percentages --json
kaabalah tree:layout --render-model --activations=activations.json --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--system` | string | kaabalah | Tree system. `kaabalah` is the only one |
| `--units` | string | both | Coordinate space: `percentages`, `viewBoxUnits`, or `both` |
| `--render-model` | boolean | false | Return activation-aware render model geometry instead of the basic layout |
| `--activations` | string | - | Path to activation JSON array or object with an `activations` array |
| `--palette` | string | color | Render-model palette metadata: `color` or `monochrome` |
| `--daath-layer` | string | front | Render-model Daath layer: `front` or `back` |
| `--viewbox-width` | number | - | Override render-model viewBox width |
| `--viewbox-height` | number | - | Override render-model viewBox height |
| `--viewbox-min-x` | number | 0 | Override render-model viewBox min-x |
| `--viewbox-min-y` | number | 0 | Override render-model viewBox min-y |

### tree:topology

Return the structural Tree of Life topology: spheres, path endpoints, and named routes.

```bash
kaabalah tree:topology --json --compact
kaabalah tree:topology --route=lightning --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--system` | string | kaabalah | Tree system. `kaabalah` is the only one |
| `--route` | string | all | Route filter: `all`, `lightning`, or `serpent` |

Routes expose both the canonical sphere order and the path targets available in the selected system. The `lightning` route descends:

```text
Kether -> Chokhmah -> Binah -> Chesed -> Geburah -> Tiphareth -> Netzach -> Hod -> Yesod -> Malkuth
```

`serpent` is the reverse route. If a system does not have a direct structural path between two consecutive route spheres, that hop appears in `missingSegments` and `isFullyConnected` is `false`.

### tree:sphere

Describe a sphere: what it means in plain words, how its theme shows in balance, in excess and in lack, what is worked in it, and its correspondences. Without a sphere, list all eleven.

```bash
kaabalah tree:sphere Geburah --json --compact
kaabalah tree:sphere Geburah --language pt-BR --json --compact --fields=essence,keywords,work,expression
kaabalah tree:sphere --json --compact --fields=spheres
```

| Argument | Required | Description |
|----------|----------|-------------|
| `sphere` | No | Sphere name or node ID (`Geburah`, `sphere:Geburah`), in any case |

The JSON for one sphere is its profile plus `sections`, the IDs of its world, pillar and triad (`null` where it has none). `expression` is given for the seven spheres of the classical planets and is `null` for the others. An unknown sphere exits with `INVALID_ARGUMENT`.

### tree:path

Describe a path: its two spheres, letter and card, what it means in plain words, and what is taught about its ark annu (misuse, mantras, incense, candles, instruments, daily use). Without a path, list all 22.

```bash
kaabalah tree:path 13 --json --compact
kaabalah tree:path "The Hanged Man" --language pt-BR --json --compact --fields=essence,keywords,misuse
kaabalah tree:path --json --compact --fields=paths
```

| Argument | Required | Description |
|----------|----------|-------------|
| `path` | No | Path number (1-22), path ID (`path:13`), card name (`Death`, `A Morte`) or Hebrew letter (`Mem`), in any case |

An unknown path exits with `INVALID_ARGUMENT`.

### tree:section

Describe a section of the Tree: one of the four worlds, the three pillars or the three triads. Without a section, list them all.

```bash
kaabalah tree:section pillar:left --json --compact
kaabalah tree:section supernal --language pt-BR --json --compact
kaabalah tree:section --kind=world --json --compact
```

| Argument | Required | Description |
|----------|----------|-------------|
| `section` | No | Section ID (`world:Briah`, `pillar:left`, `triad:supernal`) or the part after the colon |

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--kind` | string | - | List only one kind: `world`, `pillar` or `triad` |

An unknown section or kind exits with `INVALID_ARGUMENT`.

### tree:svg

Generate a structural Tree of Life SVG from the canonical library renderer.

```bash
kaabalah tree:svg --json --compact --fields=svg
kaabalah tree:svg --background=transparent --palette=monochrome --output=tree.svg --json
kaabalah tree:svg --background=transparent --daath-layer=back --json --compact
kaabalah tree:svg --background=transparent --activations=activations.json --json --compact --fields=svg
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--system` | string | kaabalah | Tree system. `kaabalah` is the only one |
| `--width` | string | - | SVG width attribute (e.g. `1110mm`, `800`, `100%`) |
| `--height` | string | - | SVG height attribute |
| `--background` | string | white | Background fill color, or `transparent` |
| `--palette` | string | color | Palette: `color` or `monochrome` |
| `--daath-layer` | string | front | Render Daath in front of or behind the paths: `front` or `back` |
| `--activations` | string | - | Path to activation JSON array or object with an `activations` array |
| `--output` | string | - | Write SVG to a file instead of stdout |
| `--viewbox-width` | number | - | Override SVG viewBox width |
| `--viewbox-height` | number | - | Override SVG viewBox height |
| `--viewbox-min-x` | number | 0 | Override SVG viewBox min-x |
| `--viewbox-min-y` | number | 0 | Override SVG viewBox min-y |

`--activations` accepts either a JSON array or an object with an `activations` array:

```json
{
  "activations": [
    { "targetId": "sphere:Kether", "targetType": "sphere", "count": 3, "total": 12, "state": "selected" },
    { "targetId": "path:1", "targetType": "path", "count": 2, "total": 12, "strength": 0.6 }
  ]
}
```

### tree:ascii

Render a lightweight ASCII Tree of Life preview from the canonical layout.

```bash
kaabalah tree:ascii --no-json
kaabalah tree:ascii --columns=41 --rows=21 --json --compact
```

| Flag | Type | Default | Description |
|------|------|---------|-------------|
| `--system` | string | kaabalah | Tree system. `kaabalah` is the only one |
| `--columns` | number | 61 | ASCII canvas width in characters (minimum 21) |
| `--rows` | number | 31 | ASCII canvas height in lines (minimum 11) |

### tree:map

The weighted Tree of Life birth map from `buildKaabalisticMapData`. Numerology (from the birth date) always runs, gematria runs with `--name`, and astrology joins only when a birth time and place are given.

```bash
kaabalah tree:map 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --name="Maria Silva" --json --compact --fields=rankedSpheres
kaabalah tree:map 1990-05-17 --name="Maria Silva" --json --compact --fields=systems,note,unlitSpheres
```

Returns `systems` (which of astrology, numerology and gematria ran), `note` (set when astrology was left out because there is no birth time), `rankedSpheres` and `rankedPaths` (each row with `id`, `name`, `share`, `count` and its `markers`: `sourceName`, `mapping`, `weight`), `unlitSpheres` (spheres nothing lands on), `weightsById` and `rawWeightsById`. Flags: `--name`, `--lat`, `--lon`, `--location`, `--house-system`, `--timezone`.

### tree:paths

House quests, the Lightning Path (Kether to Malkuth), the Serpent Path (Malkuth to Kether) and `HOUSE_SPHERES` for a natal chart, in the language given by `--language`.

```bash
kaabalah tree:paths 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --json --compact --fields=lightningPath
kaabalah tree:paths 1990-05-17 14:30 --lat=-23.5505 --lon=-46.6333 --language pt-BR --json --compact --fields=houseQuests
```

Returns `houseQuests`, `lightningPath`, `serpentPath`, `houseSpheres` and `language`. Steps whose carrier is missing from the chart are omitted.

## Dated numerology

`--as-of YYYY-MM-DD` (or `"asOf"` in `--input-json`) sets the evaluation date of every time-sensitive numerology command. It replaces the implicit "now" only when given; without it the host-local calendar date is used and the output says so (`evaluation.source` / `asOf`). Dates are civil calendar days: no timezone is read and you never need the local-noon workaround.

```bash
kaabalah numerology:snapshot 1990-01-15 Ana --as-of=2026-03-01 --json --compact --fields=asOf,status,completedAge,birthdayYear.personalYear.value
# {"asOf":"2026-03-01","status":"ok","completedAge":36,"birthdayYear":{"personalYear":{"value":8}}}

# Partial birth dates are explicit; nothing is invented
kaabalah numerology:snapshot 01-15 --birth-kind=month-day --as-of=2026-03-01 --json --compact --fields=status
kaabalah numerology:partial 1990-01 --birth-kind=year-month --candidates --as-of=2026-03-01 --json --compact --fields=capability.kind,candidates.candidateCount
# {"capability":{"kind":"year-month"},"candidates":{"candidateCount":31}}

# Bounded intervals: --to is exclusive; intervals keep their real bounds
kaabalah numerology:timeline 1990-01-15 Ana --from=2026-01-01 --to=2027-01-01 --layers=personal-year,personal-month --json --compact
kaabalah numerology:timeline 1990-01-15 --from=2026-01-01 --to=2026-07-01 --layers=heptad --format=markdown
kaabalah numerology:heptads 1990-01-15 --as-of=2026-03-01 --json --compact --fields=current.heptad.phase
kaabalah numerology:personal-cycles 1990-01-15 Ana --as-of=2026-03-01 --json --compact
kaabalah numerology:life-stages 1990-01-15 --as-of=2026-03-01 --json --compact
```

| Flag | Applies to | Meaning |
|------|-----------|---------|
| `--as-of` | all of the above, plus `numerology`, `numerology:cycles`, `numerology:fibonacci` | Evaluation date |
| `--birth-kind` | snapshot family | `full` (default), `month-day` (`MM-DD`), `year-month` (`YYYY-MM`), `year` / `year-approx` (`YYYY`), `unknown`. With `--input-json` pass `"birth"` as a string or a `{ "kind": ... }` object |
| `--name-kind` | snapshot family | How `firstName` is read: `first-token`, `given-name`, `full-name` |
| `--life-path-method` | snapshot family, `life-stages` | `kaabalistic` or `straight-across` |
| `--masters` | snapshot family, `life-stages` | `preserve` (default) or `reduce` |
| `--short-month-policy` | snapshot family | `next-month-first`, `clamp`, `overflow` |
| `--death`, `--horizon` | snapshot family | Coverage limits; a missing death date is not evidence of survival |
| `--from`, `--to`, `--layers`, `--max-intervals` | `timeline` | Window (end exclusive) and layers (`personal-year`, `personal-month`, `personal-period`, `heptad`, `age-cycle`, `fibonacci`, `calendar-year`, `calendar-month`, `calendar-day`, `pinnacle`, `challenge`, `life-period`) |
| `--format` | `timeline`, `heptads`, `personal-cycles`, `astrology` | `json` (default), `table` (JSON rows) or `markdown` (a Markdown table on stdout, not JSON) |

Every result carries method metadata (`meta`): method version, life-path method, master policy, name rule, short-month policy and limits. Library errors map to the existing codes: malformed or impossible dates are `INVALID_DATE`; unknown options, inverted or oversized ranges and interval budgets are `INVALID_ARGUMENT`; a missing birth value is `MISSING_ARGUMENT`.

## Quality-aware charts and chart options

Existing keys of `kaabalah astrology` are unchanged. The chart already includes `sect`, `sectDetails`, `lots` and `moonPhase`, and `--fields` works on them. New options only add keys:

```bash
# Generation-time orb profile (adds policyAspects). Unlike --max-orb it can recover contacts the default orbs omit.
kaabalah astrology 1991-04-12 14:30 --lat=48.856 --lon=2.352 --orb-profile=ptolemaic-plus-quincunx --points=sun,moon,asc,mc --json --compact --fields=policyAspects.counts
# Several house systems from one ephemeris pass
kaabalah astrology 1991-04-12 14:30 --lat=48.856 --lon=2.352 --house-systems=placidus,whole-sign --json --compact --fields=houseSystems.systems.W.cusps
# Unknown birth time: noon positions are placeholders, Moon gets a sign range, no angles/houses/lots
kaabalah astrology 1991-04-12 --quality=untimed --lat=48.856 --lon=2.352 --json --compact --fields=status,moonDayRange.signs
# Date only partially known: no chart is invented
kaabalah astrology 1991-04 --quality=partial --json --compact --fields=status,unavailable
```

- `--max-orb` is a **post-filter** of the default aspects; `--orb-profile` (or an `"orbPolicy"` object in `--input-json`) is a **generation-time** policy: luminaries 8 degrees, planets 6, angles/nodes/points/lots 3, plus the quincunx. Unknown profile, aspect or point names exit `INVALID_ARGUMENT` instead of returning an empty list.
- `--points` takes typed IDs (`sun`, `moon`, `mean-node`, `true-node`, `asc`, `mc`, `vertex`, `lot-fortune`, ...). `--group-axes` adds axis-equivalence groups; raw and grouped counts are always reported.
- `astrology:transits --orb-profile=...` adds `policyAspects` with natal targets held fixed, so applying/separating motion is known even for natal angles. `--closest-approaches` (range mode only) adds stationary near-misses, never labelled exact.
- `--quality recorded|rectified` needs an explicit time; `--exclude-rectified-angles` drops angles from the analysis set; `--local-mean-time` and `--place-role` record the time provenance.
- `--strict-ephemeris` (all ephemeris commands) fails with `INVALID_DATE` instead of silently using Moshier outside the shipped Swiss files.
- `astrology:composite` prints `compositeAngles` (ASC, MC, DSC, IC).

## Derived charts, progressions and timelines

```bash
kaabalah astrology:davison --input-json=- --json --compact --fields=midpointDateUtc,location < pair.json
kaabalah astrology:overlays --input-json=- --points=sun,moon --json --compact --fields=aInB.placements < pair.json
kaabalah astrology:progressions 1991-04-12 14:30 --lat=48.856 --lon=2.352 --target-date=2026-03-01 --json --compact --fields=ageYears,solarArcDegrees
kaabalah astrology:solar-arc 1991-04-12 14:30 --lat=48.856 --lon=2.352 --target-date=2026-03-01 --targets=sun,ascendant --json --compact --fields=arcDegrees,method.targetSet
kaabalah astrology:returns 1960-06-15 14:30 --lat=48.856 --lon=2.352 --from=1988-01-01 --to=1992-01-01 --kinds=saturn-return --json --compact --fields=entries
kaabalah astrology:profections:timeline 1991-04-12 14:30 --lat=48.856 --lon=2.352 --from-age=30 --to-age=32 --json --compact --fields=entries
kaabalah astrology:firdaria:timeline 1991-04-12 14:30 --lat=48.856 --lon=2.352 --to=2005-01-01 --no-sub-periods --json --compact --fields=sect
```

`pair.json` is `{"chartA": {"date","time","lat","lon"}, "chartB": {...}}` as for `astrology:synastry`. Target and window dates for progressions, solar arc and returns are UTC (`--target-date` at 12:00 UTC unless `--target-time`; `--from`/`--to` at 00:00 UTC, end exclusive). Progressions declare their time key (`--year-length julian|tropical|solar-return|<days>`) and report quotidian, solar-arc and Naibod angle conventions separately. Davison and composite are different methods; both are available.

## Jyotish

```bash
kaabalah astrology:jyotish 1991-04-12 14:30 --lat=48.856 --lon=2.352 --frame=lahiri --node=true --karaka-scheme=8 --as-of=2026-03-01 --json --compact --fields=activeDasha.vimshottari.maha.lord,karakas.scheme
```

Both frames (`dhruva`, `lahiri`) are always computed; `--frame` selects the one used for karakas and dashas, so mixed-frame comparisons need one call. Options: `--node mean|true`, `--year-length-days`, `--dasha-year saura|sidereal|savana|nakshatra|lunar|julian` (named dasha year; `--year-length-days` overrides it), `--dasha-from moon|lagna|sun` (the point whose nakshatra starts the Vimshottari and Yogini dashas; default moon; the lagna needs a birth time accurate to the second), `--karaka-scheme 7|8`, `--untimed` (no Moon, lagna, karakas or dashas), `--through` (exclusive end of dasha generation), `--depth=1|2|3|4` (levels stored in the schedules: maha, antar, pratyantar, sookshma; default 2) and `--as-of` (adds `activeDasha` for Vimshottari and Yogini at 12:00 UTC of that day, maha down to prana).

`--robustness` adds `robustness` for an untimed or uncertain birth time: over the civil day of the birth date (or `--time-range=HH:MM-HH:MM`, local time) the Moon's longitude range, the signs, nakshatras and padas it crosses, whether each chara karaka holds for the whole window, and the lagna's signs, each with the instants where it changes. The output always includes `neechaBhanga`: for each debilitated planet, which of the cancellation rules of Phaladeepika 7.26-30 hold (signs tropical, or Lahiri with `--frame=lahiri`).

`astrology:dashas <YYYY-MM-DD> [HH:MM] --lat --lon` gives the age at every Vimshottari and Yogini maha start over 120 years (`--age-depth=2` adds the antars). With `--on`, `birthTime.daysPerMinute` is how far every boundary moves per minute of birth time, and each Vimshottari and Yogini period carries `marginMinutes`: how many minutes the birth time can be off before a boundary of that period reaches the date. `--eclipses` lists the eclipses inside each Rahu or Ketu period of three years or less, with the node the eclipsed body is nearer to (`sameNode` when it is the period's own); an eclipse makes a node period harder. `--dasha-from`, `--dasha-year` and `--year-length-days` work as on `astrology:jyotish` (Mudda always counts from the Moon); `astrology:dasha-lords` takes them for `--on`. `--on=DATE,...` adds the periods running on each date down to `--depth` (1-5, default 3) and the Mudda dasa of the solar-return year holding it (`--no-mudda` leaves it out; `--first-period` and `--return-target` as on `astrology:mudda`). `--events=DATE,...` matches known events against the boundaries of each level of Vimshottari, Yogini and the Mudda years laid end to end (Mudda down to the pratyantar; `--no-mudda` leaves it out): the nearest boundary, the distance in days, the chance that a random date falls as close, and `combinedChance` per level (Fisher's method). `events.summary` gives the smallest combined chance adjusted for the number read (Bonferroni). The chance is measured from `--range-start` (default birth; start it where the events could begin) to `--range-end` (default one year after the last event); `--resolution-days` (default 0.5) is the precision of the dates. Dates are `YYYY-MM-DD` (12:00 UTC) or `YYYY-MM-DDTHH:MM` (UTC), at most 200 per list; `--frame`, `--node` and `--year-length-days` work as on `astrology:jyotish`.

```bash
kaabalah astrology:dashas 1991-04-12 14:30 --lat=48.856 --lon=2.352 --on=2025-12-15,2026-02-26 --depth=5 --json --compact --fields=on
kaabalah astrology:dashas 1991-04-12 14:30 --lat=48.856 --lon=2.352 --events=2008-09-01,2014-03-10,2021-11-20 --json --compact --fields=events.yogini.levels
```

`astrology:dasha-lords <YYYY-MM-DD> [HH:MM] --lat --lon` reads the nine dasha lords: each lord's house from the lagna and its quality, its agenda (`agenda` items with their `source`, `agendaHouses`, `coreHouses`), its influence kind, the welfare of every rasi it rules, its `condition` (dignity, Jagradadi, Baladi, Nashta and Piidita on the prime vertical, joined trik lords, the 10th, neecha bhanga, parivartana) and the `welfaring` and `lost` factors. `--lords=saturn,mercury` reads a chain (maha first, up to 5), each lord from the one above it, with the agenda houses they share; `--on=DATE,...` reads the Vimshottari, Yogini (each yogini as its planet; `--no-yogini` leaves it out) and Mudda chains (`--no-mudda` leaves it out; `--first-period=balance|full` as on `astrology:mudda`, echoed in `input.firstPeriod`) running on each date down to `--depth` (1-5, default 3), and each period's lord as it opened (`starts`: favourable and unfavourable placements, the bhavas it focuses on, the key sub-period). Each graha's `bhavas` read the cusps it rules by exact aspect in virupas. `--karaka-scheme=8` ranks eight chara karakas with the lagna as the eighth. `--varga` reads a divisional chart, `--cusps campanus|sripati|none` sets the cusp agenda, `--aspects rasi|graha` the aspects, `--sign-frame tropical|lahiri` the signs, and `--frame` the nakshatra frame of the dashas.

```bash
kaabalah astrology:dasha-lords 1991-04-12 14:30 --lat=48.856 --lon=2.352 --json --compact --fields=lords.saturn
kaabalah astrology:dasha-lords 1991-04-12 14:30 --lat=48.856 --lon=2.352 --on=2026-12-09 --json --compact --fields=chainsOn
```

`--texts` adds the maha and antar texts (BPHS chs. 47, 52-60) of `--lords` (`chainTexts`) and of the Vimshottari and Mudda chains on `--on` (`texts`), each effect checked against the rasi (`holds`: true, false, or null when a fact is missing: strength without Shad Bala, transits for `--lords`, which has no date), each remedy marked `indicated`, and the antar's `relationship` to the maha (natural and compound, its house from the maha and what that place brings: the 6th obstruction, the 8th a sudden change, the 12th loss, the 2nd and 11th support). Each reading carries `distinctive` (BPHS ch. 48: the lord's lordships, its grade and the rules that hold), and a chain of three or more lords (`--lords` or `--on` with `--depth=3` or more) adds `deeper` with the pratyantar, sookshma and prana texts and each lord's `mitigation`. `--rank-antars` ranks the antars of the maha of `--lords` (`chainAntarRanking`) and of the Vimshottari maha running on each `--on` date (`antarRanking`, with each antar lord's opening transit); `--texts-varga=<n>` reads the texts and the ranking on a varga (e.g. 9 for marriage, 10 for work) instead of the rasi. `--friendship natural|compound` (default natural, also used for each period's start), `--node-dignity sign-lord|bphs` (default sign-lord: the nodes are read through the lord of their sign) and `--strength dignity|shadbala` (default dignity) set how the conditions are read; `--sun-afflicts-mercury` counts the Sun as a malefic for Mercury (by default it is not).

```bash
kaabalah astrology:dasha-lords 1991-04-12 14:30 --lat=48.856 --lon=2.352 --lords=saturn,mars --texts --json --compact --fields=chainTexts
```

`astrology:dasha-texts` needs no chart: `--maha=<lord>` gives what that maha dasha brings, `--antar=<lord>` (with `--maha`) what the pair brings with the conditions of each effect and the remedies, `--level=pratyantar|sookshma|prana` with `--upper=<lord>` and `--lower=<lord>` what a period brings inside the one directly above it (BPHS chs. 61-63), `--bhava=1..12` what the dasha of that bhava's lord brings (BPHS ch. 48) with the chapter's rules, and `--yogini=<name>` a yogini's planet, years, name and its planet's maha text.

```bash
kaabalah astrology:dasha-texts --maha=saturn --antar=mars --json --compact --fields=antar.summary,antar.remedies
kaabalah astrology:dasha-texts --yogini=ulka --json --compact
kaabalah astrology:dasha-texts --level=pratyantar --upper=moon --lower=rahu --json --compact --fields=deeper
kaabalah astrology:dasha-texts --bhava=10 --json --compact --fields=bhavaLord
```

`astrology:nodes <YYYY-MM-DD> [HH:MM] --lat --lon` reads Rahu and Ketu through their lords: for each node its `role` (`develops`, `completes`), house and the cusps in its sign, its `lord` (with its Lajjitaadi states) counted from the lagna (`lordFromLagna`) and from the node (`lordFromNode` with its meaning), the grahas `joined` with it by distance, `secondary` (Saturn for Rahu, Mars for Ketu), the grahas 4th and 10th from it (`balancing`), the `importantSubPeriods` of its dasha (the other node's included) and the `vargas` to examine with the bhavas and the varga karakas that bring each in. For the pair it gives `emphasis` (completion or development), `harmony` and `halves` (the grahas within 90 degrees of each node) and `approach` (the grahas each node moves towards), each with its `leaning`. `--no-lajjitadi` skips the Lajjitaadi states (they need Shad Bala); `--varga`, `--cusps`, `--aspects`, `--sign-frame`, `--karaka-scheme` and `--node` work as in `astrology:dasha-lords`.

```bash
kaabalah astrology:nodes 1991-04-12 14:30 --lat=48.856 --lon=2.352 --json --compact --fields=emphasis,rahu.lordFromNode,ketu.lordFromNode
kaabalah astrology:nodes 1991-04-12 14:30 --lat=48.856 --lon=2.352 --json --compact --fields=rahu.importantSubPeriods,rahu.vargas
```

`astrology:planet-summary <YYYY-MM-DD> [HH:MM] --lat --lon` gives one summary per graha and node (`planets`): `sign` and `degree`, `house` (whole sign) with `houseGroup` (`smooth`, `effort` or `challenging`) and the houses it `rules`, `nature` (`gentle` or `cruel`; the Moon with `moonPhase.quarter`, Mercury with the company that decides it), nine-step `dignity` (the nodes take their sign lord's, `dignityVia`), `combustion`, the bodies `joined` with it and `aspectedBy` it with how it regards each (`relation`), its `friends` and `enemies` among them, the bhava `cusps` in its sign and its `nakshatra` with pada and lord. `sharedNakshatraLords` lists the bodies whose nakshatras share a lord. `--sign-frame`, `--nakshatra-frame`, `--cusps`, `--mercury`, `--untimed` and `--node` set the conventions.

```bash
kaabalah astrology:planet-summary 1991-04-12 14:30 --lat=48.856 --lon=2.352 --json --compact --fields=planets
kaabalah astrology:planet-summary 1991-04-12 14:30 --lat=48.856 --lon=2.352 --json --compact --fields=sharedNakshatraLords
```

`astrology:bhavas <YYYY-MM-DD> [HH:MM] --lat --lon` gives the bhava readout (`getBhavaReadoutChart`). `connections` has each cusp's `joined` bodies (with `separation` in degrees) and `aspects` (in virupas), read in the rasi and valid in every varga. `vargas` has, for each `--division` (1 by default, a list, or `all`), the house, dignity, `effect` (`supports`, `maintains` or `disrupts`) and `value` of every body and the `lord` of every cusp. `--from=7` counts houses from the 7th cusp. `--margins` adds how many seconds earlier or later the birth can be before each cusp changes sign. `--cusps`, `--sign-frame`, `--mercury`, `--node`, `--d2`, `--d10`, `--d24` and `--d30` set the conventions.

```bash
kaabalah astrology:bhavas 1991-04-12 14:30 --lat=48.856 --lon=2.352 --json --compact --fields=connections
kaabalah astrology:bhavas 1991-04-12 14:30 --lat=48.856 --lon=2.352 --division=1,9 --from=7 --json --compact --fields=vargas
kaabalah astrology:bhavas 1991-04-12 14:30 --lat=48.856 --lon=2.352 --division=all --margins --json --compact --fields=margins
```

`astrology:bhava-indications` lists what the bhavas stand for, without a chart: all twelve, one (`--bhava=9`) or those of a matter (`--matter=conflict`). `psychology` is the inner side of each.

`astrology:jyotish-chart <YYYY-MM-DD> [HH:MM] --lat --lon` draws one varga (`--division`, 1 by default) as an SVG: `--style=south` (signs fixed) or `--style=north` (houses fixed). `--cusps=campanus` writes the bhava cusps in their signs. `--theme`, `--background`, `--title`, `--sign-frame`, `--node` and `--output` set the rest.

```bash
kaabalah astrology:jyotish-chart 1991-04-12 14:30 --lat=48.856 --lon=2.352 --style=north --division=9 --output=d9.svg --json
```

`astrology:rasi-dashas <YYYY-MM-DD> <HH:MM> --lat --lon` computes the twelve rasi dashas, or those in `--dasha=trikona,sva`. `--on` gives the periods running on dates, with the door, outside and transition dates of the maha and antar, and `--depth` lists sub-periods. `--division=1,9` chooses the vargas whose signs are read (the Second Source of Strength is in `vargas`). `--rule=bphs` takes Manduka and Niryana from BPHS; `--balance` and `--continuation` set the Kalachakra.

```bash
kaabalah astrology:rasi-dashas 1991-04-12 14:30 --lat=48.856 --lon=2.352 --on=2026-03-01 --json --compact --fields=active
```

`astrology:rasi-dasha-subjects` lists the twelve rasi dashas with the bhavas, vargas and karakas each is read for (`--bhava`, `--division`).

```bash
kaabalah astrology:jyotish 1991-04-12 12:00 --lat=48.856 --lon=2.352 --untimed --robustness --json --compact --fields=robustness.moon.nakshatras,robustness.karakas.roles
kaabalah astrology:jyotish 1991-04-12 14:30 --lat=48.856 --lon=2.352 --json --compact --fields=neechaBhanga.entries
```

## Bulk collections

```bash
kaabalah astrology:collection --manifest=people.json --json --compact --fields=summary
kaabalah astrology:collection --manifest=- --pair-mode=timed-only --quiet < people.json
kaabalah astrology:collection --manifest=people.json --ndjson --quiet > records.ndjson
```

Manifest (also accepted through `--input-json`; `--manifest` takes a file path or `-` for stdin, up to 4 MiB):

```json
{
  "people": [
    {"id": "p1", "date": "1991-04-12", "time": "14:30", "lat": 48.856, "lon": 2.352},
    {"id": "p3", "date": "1985-02-20", "quality": "untimed", "lat": 51.5, "lon": -0.12}
  ],
  "events": [{"id": "e1", "date": "2020-03-20", "time": "12:00"}],
  "pairs": {"mode": "all"}
}
```

- Each person's chart is computed once. User IDs are preserved; people and events keep manifest order; pairs are ordered by manifest index. Per-item failures become `{ "ok": false, "error": ... }` records. Pair selection: `all`, `timed-only` (people with a supplied time) or `pairs` with `"pairs": [["p1","p3"]]`; `--pair-mode` overrides the manifest. Event times are UTC unless the event has a `timezone`.
- `--concurrency` (1-64, default 4) bounds async tasks in flight; Swiss Ephemeris calls are synchronous WebAssembly, so it does not add CPU parallelism. Progress goes to stderr (`collection pairs: 6/6`) and `--quiet` suppresses it. SIGINT/SIGTERM abort the run (exit 130 / 143).
- **Default output is one JSON document** (`people`, `events`, `pairs`, `summary`). **`--ndjson` is a different contract**: one compact JSON record per line (`person`, `event`, `pair`, then a `summary` record), written with stdout backpressure. It cannot be combined with `--fields`. An error during the stream is a final `{"error":true,...}` line.

## Capabilities

```bash
kaabalah capabilities --json --compact --fields=schemaVersion,cli.version,limits.collection
kaabalah capabilities --probe --json --compact --fields=astrology.ephemeris   # initialises Swiss Ephemeris
```

Returns the library `getCapabilities()` description (modules, house systems, points, aspects, frames, defaults, limits, library error codes) plus `cli.commands`, `cli.globalFlags` and `cli.errorCodes`. Without `--probe` ephemeris coverage is the static shipped range; with it the runtime is initialised (`WASM_INIT_ERROR` if the assets are missing).

## Schema Introspection

The CLI exposes its full schema as JSON, useful for programmatic consumption.

```bash
# Full schema of all commands
kaabalah help --json

# Schema for a specific command
kaabalah help astrology --json
kaabalah help iching:reading --json
```

## Error Handling

All errors in `--json` mode return a structured response:

```json
{"error": true, "code": "ERROR_CODE", "message": "Human-readable description"}
```

Exit code is always `1` on error.

**Error codes:** `INVALID_DATE`, `INVALID_ARGUMENT`, `MISSING_ARGUMENT`, `UNKNOWN_COMMAND`, `CARD_NOT_FOUND`, `INDEX_OUT_OF_POOL`, `INTERNAL_ERROR`, `GEOCODE_ERROR`, `WASM_INIT_ERROR`, `INVALID_JSON`

Typed library errors are mapped onto these codes (no extra code exists): date problems, `SWISSEPH_DATE_OUT_OF_RANGE` and strict-ephemeris mismatches are `INVALID_DATE`; invalid options, ranges, manifests, orb policies and derived-chart limits are `INVALID_ARGUMENT`; missing time, location or birth value is `MISSING_ARGUMENT`; missing Swiss Ephemeris assets are `WASM_INIT_ERROR`. Messages end with a separate sentence pointing to `kaabalah help <command>`.

`INDEX_OUT_OF_POOL` is returned when a `tarot:spread --method=conscious` index exceeds the eligible pool. The JSON error also carries the CLI `version`. With `--language pt-BR` the `message` is translated and `code` is not.

## Tips for Programmatic Use

1. **Always use `--json --compact`** to get structured, minimal output.
2. **Use `--fields`** to extract only what you need and reduce token usage.
3. **Use `--input-json`** (or `--input-json=-` to read from stdin) for complex parameters instead of shell escaping.
4. **Use `kaabalah help --json`** to discover available commands and their schemas.
5. **Prefer `--lat`/`--lon`** over `--location` to avoid the Google Maps API network dependency.
6. **Check error codes** programmatically via the `code` field in error responses.
7. **Do not redirect stderr into stdout** when parsing JSON: runtime notices go to stderr. Use `--quiet` to suppress them.
8. **Pin dates and years** (`--as-of`, `--year`, `--transit-date`, `--target-date`) when you need reproducible output.
9. **`astrology:collection --ndjson`** is the only command whose stdout is not a single JSON document.
10. **Pass `--house-system` explicitly** when house positions matter: the default is Porphyry (`porphyrius`), not Placidus. The natal JSON names it in `houseSystemName`.
11. For a relationship analysis, see [Recipes for agents](/getting-started/agent-recipes/).

## Input Limits

- Text input: max 1000 characters
- `--max-results`: capped at 10000
- Date range: year 0001-9999, real calendar days only (`2026-02-30` is rejected); numerology schedules accept birth years up to 9998
- Bulk manifests: up to 500 people, 1000 events, 125000 pairs; manifest size 4 MiB (other `--input-json=-` payloads: 64 KiB)
- Numerology timelines: at most about 100 years and 10000 intervals per call
- Latitude: -90 to 90
- Longitude: -180 to 180

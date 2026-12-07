---
title: Recipes for agents
description: Short, ordered CLI recipes for agents, starting with a relationship analysis of two charts. Read this before the long module pages.
sidebar:
  order: 8
---

The module pages are long and agent readers often cut them off. This page lists the commands to run, in order, with the flags that matter. Every command takes `--json --compact` and `--fields`; use `kaabalah help <command> --json` for the full schema.

## Before anything

- **House system.** The default is **Porphyry** (`--house-system=porphyrius`) since 8.4.0, not Placidus. Pass `--house-system` explicitly whenever houses are compared with other software or other runs. The natal JSON names the system in `houseSystemName`; `kaabalah capabilities --json` reports `astrology.defaults.houseSystemName`.
- **Birth data.** Give `--lat`/`--lon` (no network) and, when the zone is not obvious, `--timezone`. Check `input.birthUtc` (or the chart's `dateUtc`) against the UTC instant you expect before reading anything else.
- **Untimed births.** Without a reliable time, use `--quality=untimed` on `astrology` and `--untimed --robustness` on `astrology:jyotish` to see what holds over the day (see below). Do not read houses, the lagna, karakas or dashas of an untimed chart.
- **Write numbers from the JSON.** Separation, sign distances, counts and points are all in the output. Do not compute them in prose, and label every quoted number with the run it came from (frame, body, tables, policy). Runs with different frames or bodies give different numbers for the same factor.

## Relationship analysis of two charts

Put both charts in a file, `pair.json`:

```json
{ "chartA": { "date": "1990-05-17", "time": "14:30", "lat": -23.55, "lon": -46.63 },
  "chartB": { "date": "1992-11-03", "time": "06:15", "lat": -23.55, "lon": -46.63 } }
```

1. **Synastry aspects** (Western, cross-chart): `kaabalah astrology:synastry --input-json=- --house-system=porphyrius --json --compact < pair.json`. House overlays both ways: `astrology:overlays`. Composite and Davison are different methods: `astrology:composite`, `astrology:davison`.
2. **Each person's condition and receptions**: `kaabalah astrology:condition <date> <time> --lat=.. --lon=.. --receptions=all --json --compact --fields=bodies,mutualReceptions,receptionsByAspect`. The default lists only mutual receptions by sign; `--receptions=all` adds one-way receptions by aspect with the orb and whether the aspect is applying ([definition](/modules/astrology/#receptions)).
3. **Vargas**: `kaabalah astrology:varga <date> <time> --lat=.. --lon=.. --division=9 --json --compact` (D9 adds the Karakamsha). Signs are tropical by default.
4. **Drishti and strength**: `astrology:drishti` (sputa drishti in virupas), `astrology:shadbala`, `astrology:avasthas`.
5. **Karakas, dashas and debilitation**: `kaabalah astrology:jyotish <date> <time> --lat=.. --lon=.. --as-of=YYYY-MM-DD --json --compact --fields=karakas,activeDasha,neechaBhanga`. `neechaBhanga` lists, for each debilitated planet, which cancellation rules hold. For an uncertain time add `--robustness` (and `--time-range=HH:MM-HH:MM`): it says whether the Moon's nakshatra and each karaka hold over the window.
6. **Kuta compatibility**: `kaabalah astrology:compatibility --input-json=- --roles=A=male,B=female --summary --json --compact < pair.json`. The summary carries, per run, `frame`, `body`, points, band, assessment, main issue, flow, doshas, Stri Dirgha, Mahendra and `geometry` (`separation`, `signDistance`, `relation`), plus Kuja, measurements, verdict and readings. Drop `--summary` (about 70 KB) only when you need the kuta inputs; the Graha Maitri kuta's `inputs.reason` says which rule gave its points. The default frame is `tropical-dhruva` with the modern tables; say which frame you used.
7. **Shared path (navamsa deities)**: in the same output, `navamsaDeities` compares each body's Deva, Nri or Rakshasa navamsa. Read it after the kutas: `path` (from the Moons) says whether the couple can use what the kutas show, and `conflicts` lists the bodies on conflicting paths, most important first. Quote the `rule` ([definition](/modules/jyotish/#navamsa-deities)).
8. **Capacity for relationship**: in the same compatibility output, `capacity.A` and `capacity.B` (with readings); `--summary` keeps their reading titles.

Karaka synastry (one person's Darakaraka meeting the other's Atmakaraka or Darakaraka) is not a command yet.

## Other recipes

- Timing for one day: `astrology:transits --transit-date=YYYY-MM-DD`, `astrology:tara --target-date=YYYY-MM-DD`, `astrology:gochara --target-date=YYYY-MM-DD`. Always pass the date: without it these commands use today.
- Many charts at once: `astrology:collection --manifest=file.json --ndjson` ([Bulk workflows](/guides/bulk-workflows/)).
- Dates, time and incomplete birth data: [Dates, time and input quality](/guides/dates-and-quality/).

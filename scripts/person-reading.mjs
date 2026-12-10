#!/usr/bin/env node
/**
 * person-reading.mjs — dump everything the kaabalah lib can say about a person
 * (and optionally a pair) into a folder.
 *
 *   node scripts/person-reading.mjs --out ~/readings/ana \
 *     --name "Ana Maria Silva" --date 1990-06-15 --time 14:30 --lat 48.856 --lon 2.352 \
 *     [--partner-name "João Souza" --partner-date 1991-03-02 --partner-time 08:10 --partner-lat ... --partner-lon ...]
 *
 * Run with --help for every option. Output:
 *   <out>/README.md                       index: what ran, what was skipped, what failed
 *   <out>/<person>/report.md              readable descriptions (numerology, gematria, astrology, jyotish, tree, maya, cycles)
 *   <out>/<person>/descriptions.json      the same descriptions, structured
 *   <out>/<person>/<module>/*.json        raw output of every CLI command
 *   <out>/<person>/astrology/wheel.svg    chart wheel
 *   <out>/relationship/...                pair commands, when a partner is given
 *   <out>/<person>/private/*.json         with --private: output of the local research runners (research/run-*.ts)
 *   <out>/<person>/private/report.md      with --private: the runners' own readable reports (each run with --markdown)
 *
 * Commands that need a birth time and place are skipped (and listed as skipped) when either is missing.
 */
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { homedir } from 'node:os';

const astro = await import('kaabalah/astrology');
const num = await import('kaabalah/numerology');
const gem = await import('kaabalah/gematria');
const core = await import('kaabalah/core');
const maya = await import('kaabalah/maya');

const CLI = join(dirname(fileURLToPath(import.meta.resolve('kaabalah'))), 'cli.js');

// ---------------------------------------------------------------- options
const HELP = `Usage: node scripts/person-reading.mjs --out <dir> --date YYYY-MM-DD [options]

Person:
  --name "Full Name"        full name (gematria, soul number, name-based readings)
  --date YYYY-MM-DD         birth date (required)
  --time HH:MM              local birth time (enables astrology, jyotish, tree paths…)
  --lat N --lon N           birthplace coordinates (negative values need =, e.g. --lat=-23.55)
  --location "City"         birthplace by geocoding (needs GOOGLE_MAPS_API_KEY) instead of lat/lon
  --timezone Area/City      IANA timezone (default: from coordinates)
  --gender male|female      used only by the Vedic compatibility (kuta) roles; see below

Partner (relationship readings, plus the partner's own full reading):
  --partner-name, --partner-date, --partner-time, --partner-lat, --partner-lon,
  --partner-location, --partner-timezone, --partner-gender

  Kuta roles: when one person is male and the other female, compatibility runs with
  --roles (man/woman), which scores every role-based factor and gives the full readings.
  Otherwise (gender missing, or both the same) it runs without roles: role-based factors
  are scored only where both orders agree.

General:
  --out <dir>               output folder (required; created if missing)
  --as-of YYYY-MM-DD        date the cycles are evaluated at (default: today)
  --from / --to YYYY-MM-DD  window for timelines (default: as-of → as-of + 1 year)
  --language en|pt-BR       language of descriptions and CLI text (default: en)
  --house-system NAME       house system (default: the lib's porphyrius)
  --concurrency N           commands run at once (default: 6)
  --private                 also run the local research runners (research/run-*.ts, gitignored and
                            absent from public checkouts) and save their output under <person>/private/
  --help`;

const { values: opt } = parseArgs({
  options: {
    out: { type: 'string' }, name: { type: 'string' }, date: { type: 'string' }, time: { type: 'string' },
    lat: { type: 'string' }, lon: { type: 'string' }, location: { type: 'string' }, timezone: { type: 'string' },
    'partner-name': { type: 'string' }, 'partner-date': { type: 'string' }, 'partner-time': { type: 'string' },
    'partner-lat': { type: 'string' }, 'partner-lon': { type: 'string' }, 'partner-location': { type: 'string' },
    'partner-timezone': { type: 'string' }, gender: { type: 'string' }, 'partner-gender': { type: 'string' },
    'as-of': { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
    language: { type: 'string', default: 'en' }, 'house-system': { type: 'string' },
    concurrency: { type: 'string', default: '6' }, help: { type: 'boolean' }, private: { type: 'boolean' },
  },
});
if (opt.help) { console.log(HELP); process.exit(0); }
for (const g of ['gender', 'partner-gender']) {
  if (opt[g] == null) continue;
  const v = opt[g].trim().toLowerCase();
  const norm = ['male', 'm', 'man', 'masculino', 'homem'].includes(v) ? 'male' : ['female', 'f', 'woman', 'feminino', 'mulher'].includes(v) ? 'female' : null;
  if (!norm) { console.error(`--${g} must be male or female (got "${opt[g]}")`); process.exit(1); }
  opt[g] = norm;
}
if (!opt.out || !opt.date) { console.error('Missing --out or --date.\n\n' + HELP); process.exit(1); }

const LANG = opt.language === 'pt' || opt.language === 'pt-BR' ? 'pt-BR' : 'en';
const L = LANG === 'pt-BR' ? 'pt' : 'en';
const OUT = resolve(opt.out.replace(/^~(?=$|\/)/, homedir()));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const AS_OF = opt['as-of'] ?? today();
const addYears = (iso, n) => `${String(Number(iso.slice(0, 4)) + n).padStart(4, '0')}${iso.slice(4)}`.replace(/-02-29$/, '-02-28');
const FROM = opt.from ?? AS_OF;
const TO = opt.to ?? addYears(AS_OF, 1);
const AS_OF_YEAR = Number(AS_OF.slice(0, 4));

const makePerson = (p) => {
  const date = opt[`${p}date`];
  if (!date) return null;
  const name = opt[`${p}name`]?.trim() || undefined;
  const lat = opt[`${p}lat`], lon = opt[`${p}lon`], location = opt[`${p}location`], timezone = opt[`${p}timezone`];
  const place = lat != null && lon != null ? ['--lat=' + lat, '--lon=' + lon] : location ? ['--location=' + location] : null;
  if (place && timezone) place.push('--timezone=' + timezone);
  const slug = (name ?? `person-${date}`).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return {
    name, firstName: name?.split(/\s+/)[0], gender: opt[`${p}gender`], date, time: opt[`${p}time`], place, lat, lon, timezone, slug,
    timed: Boolean(opt[`${p}time`] && place),
  };
};
const A = makePerson('');
const B = makePerson('partner-');
if (B && B.slug === A.slug) B.slug += '-partner';

// ---------------------------------------------------------------- CLI runner
const hs = opt['house-system'] ? ['--house-system=' + opt['house-system']] : [];
const results = []; // { group, file, args, status, error?, ms }

function runCli(args, input) {
  return new Promise((done) => {
    const t = Date.now();
    const child = spawn(process.execPath, [CLI, ...args, '--json', '--quiet', '--language=' + LANG]);
    let out = '', err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => {
      let json;
      try { json = JSON.parse(out); } catch { /* not json */ }
      const error = code !== 0 ? (json?.message ?? json?.code ?? (err || out).trim().slice(0, 500)) : undefined;
      done({ code, json, raw: out, error, ms: Date.now() - t });
    });
    if (input) child.stdin.end(input); else child.stdin.end();
  });
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const item = items[i++]; await fn(item); }
  }));
}

/** step: { file, args, input?, needs?: 'timed'|'name'|'partnerTimed', svg?: true } */
async function runSteps(group, baseDir, steps, ctx) {
  const data = {};
  await pool(steps, Number(opt.concurrency) || 6, async (s) => {
    const entry = { group, file: s.file, args: s.args };
    if (s.skip) { entry.status = 'skipped'; entry.error = s.skip; results.push(entry); return; }
    const path = join(baseDir, s.file);
    await mkdir(dirname(path), { recursive: true });
    const args = s.svg ? [...s.args, '--output=' + path] : s.args;
    const r = await runCli(args, s.input);
    entry.ms = r.ms;
    if (r.code === 0) {
      entry.status = 'ok';
      if (!s.svg) await writeFile(path, JSON.stringify(r.json ?? r.raw, null, 2));
      data[s.file] = r.json;
    } else {
      entry.status = 'failed';
      entry.error = r.error;
      await writeFile(path.replace(/\.(json|svg)$/, '.error.txt'), `kaabalah ${s.args.join(' ')}\n\n${r.raw}`);
    }
    results.push(entry);
    process.stderr.write(`  ${entry.status === 'ok' ? '✓' : '✗'} ${group}/${s.file}${entry.error ? ' — ' + entry.error : ''}\n`);
  });
  return data;
}

// ---------------------------------------------------------------- per-person steps
const TIMELINE_LAYERS = 'personal-year,personal-month,personal-period,heptad,age-cycle,fibonacci,calendar-year,calendar-month,pinnacle,challenge,life-period';
const SUPPORTED_VARGAS = astro.SUPPORTED_VARGAS ?? [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60];

function personSteps(p) {
  const nameArg = p.firstName ? [p.firstName] : [];
  const natal = p.timed ? [p.date, p.time, ...p.place, ...hs] : null;
  const noTime = !p.time ? 'no --time given' : !p.place ? 'no --lat/--lon or --location given' : null;
  const T = (file, args) => (natal ? { file, args: args() } : { file, args: [], skip: noTime });
  const N = (file, args) => (p.name ? { file, args: args() } : { file, args: [], skip: 'no --name given' });
  const birthYearEnd = addYears(p.date, 100);
  // The solar-return year holding --as-of (the return opens near the birthday).
  const returnYear = AS_OF.slice(5) >= p.date.slice(5) ? AS_OF_YEAR : AS_OF_YEAR - 1;
  const lordsOn = ['--on=' + AS_OF, '--texts', '--rank-antars'];

  return [
    // numerology
    { file: 'numerology/profile.json', args: ['numerology', p.date, '--as-of=' + AS_OF] },
    { file: 'numerology/lifepath.json', args: ['numerology:lifepath', p.date] },
    { file: 'numerology/challenges.json', args: ['numerology:challenges', p.date] },
    { file: 'numerology/fibonacci.json', args: ['numerology:fibonacci', p.date, '--as-of=' + AS_OF] },
    { file: 'numerology/cycles-heptads-legacy.json', args: ['numerology:cycles', p.date, '--as-of=' + AS_OF] },
    N('numerology/cycles-personal-legacy.json', () => ['numerology:cycles', p.date, p.firstName, '--as-of=' + AS_OF]),
    { file: 'numerology/snapshot.json', args: ['numerology:snapshot', p.date, ...nameArg, '--as-of=' + AS_OF] },
    { file: 'numerology/timeline.json', args: ['numerology:timeline', p.date, ...nameArg, '--as-of=' + AS_OF, '--from=' + FROM, '--to=' + TO, '--layers=' + TIMELINE_LAYERS, '--max-intervals=10000'] },
    { file: 'numerology/heptads.json', args: ['numerology:heptads', p.date, '--as-of=' + AS_OF] },
    { file: 'numerology/personal-cycles.json', args: ['numerology:personal-cycles', p.date, ...nameArg, '--as-of=' + AS_OF] },
    { file: 'numerology/life-stages.json', args: ['numerology:life-stages', p.date, '--as-of=' + AS_OF] },
    // gematria / ifa
    N('gematria/full-name.json', () => ['gematria', p.name, '--percentages', '--resolve-paths', '--missing']),
    N('gematria/first-name.json', () => ['gematria', p.firstName, '--percentages', '--resolve-paths']),
    { file: 'ifa/odu.json', args: ['ifa', p.date] },
    // maya
    { file: 'maya/natal.json', args: ['maya:natal', p.date] }, // replaced below with birth cycles when timed
    { file: 'maya/day.json', args: ['maya:day', p.date, '--glyphs'] },
    { file: 'maya/timing.json', args: ['maya:timing', p.date, AS_OF, '--days=1'] },
    { file: 'maya/board.json', args: ['maya:board', p.date] },
    // tree of life
    { file: 'tree/map.json', args: ['tree:map', p.date, ...(natal ? [p.time, ...p.place, ...hs] : []), ...(p.name ? ['--name=' + p.name] : [])] },
    T('tree/paths.json', () => ['tree:paths', ...natal]),
    // western natal
    T('astrology/chart.json', () => ['astrology', ...natal]),
    T('astrology/wheel.svg', () => ['astrology:wheel', ...natal, ...(p.name ? ['--title=' + p.name] : [])]),
    T('astrology/condition.json', () => ['astrology:condition', ...natal]),
    T('astrology/astrocartography.json', () => ['astrology:astrocartography', ...natal]),
    // vedic natal
    T('jyotish/jyotish-dhruva.json', () => ['astrology:jyotish', ...natal, '--as-of=' + AS_OF]),
    T('jyotish/jyotish-lahiri.json', () => ['astrology:jyotish', ...natal, '--frame=lahiri', '--as-of=' + AS_OF]),
    ...SUPPORTED_VARGAS.map((d) => T(`jyotish/varga/D${d}.json`, () => ['astrology:varga', ...natal, '--division=' + d, ...(d === 9 ? ['--deities'] : [])])),
    T('jyotish/yogakarakas.json', () => ['astrology:yogakarakas', ...natal]),
    T('jyotish/shadbala.json', () => ['astrology:shadbala', ...natal]),
    T('jyotish/drishti.json', () => ['astrology:drishti', ...natal]),
    T('jyotish/avasthas.json', () => ['astrology:avasthas', ...natal, '--readings', ...(p.firstName ? ['--name=' + p.firstName] : [])]),
    T('jyotish/ashtakavarga.json', () => ['astrology:ashtakavarga', ...natal]),
    T('jyotish/adityas.json', () => ['astrology:adityas', ...natal, '--forces', '--structure']),
    T('jyotish/birth-panchanga.json', () => ['astrology:panchanga', p.date, p.time, ...p.place]),
    T('jyotish/birth-muhurta-checks.json', () => ['astrology:muhurta-checks', p.date, p.time, ...p.place]),
    // dashas: running periods, birth-time margins, eclipses, lords, texts, antar ranking (at --as-of)
    T('jyotish/dashas.json', () => ['astrology:dashas', ...natal, '--on=' + AS_OF, '--depth=5', '--age-depth=2', '--eclipses']),
    T('jyotish/dasha-lords.json', () => ['astrology:dasha-lords', ...natal, ...lordsOn, '--depth=5']),
    T('jyotish/dasha-lords-d9.json', () => ['astrology:dasha-lords', ...natal, ...lordsOn, '--depth=3', '--texts-varga=9', '--no-mudda', '--no-yogini']),
    T('jyotish/dasha-lords-d10.json', () => ['astrology:dasha-lords', ...natal, ...lordsOn, '--depth=3', '--texts-varga=10', '--no-mudda', '--no-yogini']),
    T('jyotish/nodes.json', () => ['astrology:nodes', ...natal]),
    T(`jyotish/mudda-${returnYear}.json`, () => ['astrology:mudda', ...natal, '--year=' + returnYear, '--depth=3']),
    T(`jyotish/varshaphala-${returnYear}.json`, () => ['astrology:varshaphala', ...natal, '--year=' + returnYear]),
    // cycles & timing (evaluated at --as-of)
    T('cycles/transits-now.json', () => ['astrology:transits', ...natal, '--transit-date=' + AS_OF]),
    T('cycles/transits-window.json', () => ['astrology:transits', ...natal, '--from=' + FROM, '--to=' + TO, '--closest-approaches']),
    T(`cycles/solar-return-${AS_OF_YEAR}.json`, () => ['astrology:solar-return', ...natal, '--year=' + AS_OF_YEAR]),
    T(`cycles/solar-return-${AS_OF_YEAR + 1}.json`, () => ['astrology:solar-return', ...natal, '--year=' + (AS_OF_YEAR + 1)]),
    T('cycles/profection-year.json', () => ['astrology:profections', p.date, p.time, ...p.place, '--year=' + AS_OF_YEAR]),
    T('cycles/profection-months.json', () => ['astrology:profections:monthly', p.date, p.time, ...p.place, '--year=' + AS_OF_YEAR]),
    T('cycles/profection-timeline.json', () => ['astrology:profections:timeline', ...natal, '--from-age=0', '--to-age=100']),
    T('cycles/firdaria-now.json', () => ['astrology:firdaria', p.date, p.time, ...p.place, '--target-date=' + AS_OF]),
    T('cycles/firdaria-timeline.json', () => ['astrology:firdaria:timeline', ...natal, '--from=' + p.date, '--to=' + birthYearEnd]),
    T('cycles/progressions.json', () => ['astrology:progressions', ...natal, '--target-date=' + AS_OF]),
    T('cycles/solar-arc.json', () => ['astrology:solar-arc', ...natal, '--target-date=' + AS_OF]),
    T('cycles/returns-lifetime.json', () => ['astrology:returns', ...natal, '--from=' + p.date, '--to=' + birthYearEnd]),
    T('cycles/tara-now.json', () => ['astrology:tara', ...natal, '--target-date=' + AS_OF, '--readings']),
    T('cycles/gochara-now.json', () => ['astrology:gochara', ...natal, '--target-date=' + AS_OF]),
  ];
}

// ---------------------------------------------------------------- descriptions
const pick = (e) => (e == null ? undefined : typeof e === 'string' ? e : e[L] ?? e.text ?? e.en ?? e.description);
const kw = (e) => e?.keywords?.[L] ?? e?.keywords?.en ?? (Array.isArray(e?.keywords) ? e.keywords : undefined);
const safe = (fn) => { try { return fn(); } catch { return undefined; } };
const D_PLANETS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const oppSign = (s) => SIGNS[(SIGNS.indexOf(s) + 6) % 12];
const oppHouse = (h) => ((h + 5) % 12) + 1;
const val = (x) => (typeof x === 'number' ? x : x?.value != null ? val(x.value) : x?.reducedValue ?? x?.finalValue);
const item = (title, entry, extra = {}) => ({ title, text: pick(entry), keywords: kw(entry), ...extra });
/** Flatten a nested descriptions object (string leaves, or { en, pt } leaves) into titled items. */
const flat = (obj, prefix = '') => Object.entries(obj ?? {}).flatMap(([k, v]) =>
  typeof v === 'string' ? [{ title: `${prefix}${k}`, text: v }] :
    v && typeof v === 'object' && (v.en || v.pt) ? [{ title: `${prefix}${k}`, text: pick(v) }] :
      v && typeof v === 'object' ? flat(v, `${prefix}${k} › `) : []);

function describeNumerology(d) {
  const T = num.getNumerologyData(LANG);
  const out = [];
  const prof = d['numerology/profile.json'], snap = d['numerology/snapshot.json'], stages = d['numerology/life-stages.json'];
  const numKw = (n) => T.NUMEROLOGY_KEYWORDS?.[n];
  if (prof) {
    const lp = prof.kaabalistic?.lifePath?.reducedValue;
    out.push({ title: `Life path (kaabalistic) ${lp}`, text: T.LIFEPATH_MEANING?.[lp]?.description ?? pick(T.LIFEPATH_MEANING?.[lp]), keywords: numKw(lp), detail: T.LIFEPATH_MEANING?.[lp] });
    const lps = prof.straight?.lifePath?.reducedValue;
    if (lps !== lp) out.push({ title: `Life path (straight across) ${lps}`, text: T.LIFEPATH_MEANING?.[lps]?.description, keywords: numKw(lps) });
    const day = Number(prof.kaabalistic?.parts?.day);
    out.push({ title: `Day of birth ${day}`, text: T.DAY_OF_BIRTH_MEANING?.[day]?.description ?? pick(T.DAY_OF_BIRTH_MEANING?.[day]), detail: T.DAY_OF_BIRTH_MEANING?.[day] });
    for (const [k, label] of [['dayEnergy', 'Day energy'], ['monthEnergy', 'Month energy'], ['yearEnergy', 'Year energy']]) {
      const v = prof.energies?.[k]?.reducedValue; out.push({ title: `${label} ${v}`, keywords: numKw(v) });
    }
    const ch = prof.challenges ?? {};
    for (const [k, label] of [['mainChallenge', 'Main challenge'], ['subChallenge1', 'First sub-challenge'], ['subChallenge2', 'Second sub-challenge']]) {
      const v = ch[k]; out.push({ title: `${label} ${v}`, text: T.CHALLENGE_MEANING?.[v], health: T.CHALLENGE_HEALTH_MEANING?.[v] });
    }
  }
  if (snap) {
    const soul = snap.fixedNumbers?.firstNameSoulNumber;
    if (soul?.available) out.push({ title: `First-name soul number ${soul.value}`, keywords: numKw(soul.value) });
    const py = val(snap.birthdayYear?.personalYear);
    if (py != null) out.push({ title: `Personal year ${py} (${snap.birthdayYear.start} → ${snap.birthdayYear.endExclusive})`, text: T.PERSONAL_YEAR_DESCRIPTIONS?.[py], keywords: T.PERSONAL_CYCLE_KEYWORDS?.[py] });
    const pm = val(snap.personalMonth?.value);
    if (pm != null) out.push({ title: `Personal month ${pm} (${snap.personalMonth.start} → ${snap.personalMonth.endExclusive})`, text: num.getPersonalMonthDescription(pm, LANG), keywords: T.PERSONAL_CYCLE_KEYWORDS?.[pm] });
    const pp = val(snap.personalPeriod?.value);
    if (pp != null) out.push({ title: `Personal period ${pp} (${snap.personalPeriod.start} → ${snap.personalPeriod.endExclusive})`, keywords: T.PERSONAL_CYCLE_KEYWORDS?.[pp] });
    const cyc = (n) => T.CYCLE_MEANINGS?.[n];
    if (snap.ageCycle) out.push({ title: `Seven-year age cycle ${snap.ageCycle.label} (age ${snap.ageCycle.startAge}–${snap.ageCycle.endAgeExclusive}), year ${snap.ageCycle.yearPosition} of 7`, text: cyc(snap.ageCycle.label)?.personalDescription ?? cyc(snap.ageCycle.label)?.shortDescription, subtitle: cyc(snap.ageCycle.label)?.title });
    if (snap.ageCycle?.yearPosition) out.push({ title: `Yearly cycle ${snap.ageCycle.yearPosition} inside the age cycle`, text: cyc(snap.ageCycle.yearPosition)?.personalDescription, subtitle: cyc(snap.ageCycle.yearPosition)?.title });
    if (snap.heptad?.phase) out.push({ title: `52-day heptad ${snap.heptad.phase} (${snap.heptad.start} → ${snap.heptad.endExclusive})`, text: cyc(snap.heptad.phase)?.personalDescription, subtitle: cyc(snap.heptad.phase)?.title });
    const fib = val(snap.fibonacci?.value ?? snap.fibonacci?.current);
    out.push({ title: `Fibonacci year${fib != null ? ' ' + fib : ''}`, text: num.getFibonacciYearDescription(LANG), detail: snap.fibonacci });
  }
  if (stages) {
    for (const pn of stages.pinnacles ?? []) {
      const v = val(pn.value);
      out.push({ title: `Pinnacle ${pn.index}: ${v} (age ${pn.startAge}–${pn.endAgeExclusive ?? '…'})`, text: num.getPinnacleDescription(v, LANG), keywords: numKw(v) });
    }
    for (const c of stages.challenges ?? []) {
      const v = val(c.value);
      out.push({ title: `Life-stage challenge ${c.index}: ${v} (age ${c.startAge}–${c.endAgeExclusive ?? '…'})${c.isMain ? ' — main' : ''}`, text: T.CHALLENGE_MEANING?.[v] });
    }
    for (const lp of stages.lifePeriods ?? []) {
      const v = val(lp.value);
      out.push({ title: `Life period ${lp.index}: ${v} (age ${lp.startAge}–${lp.endAgeExclusive ?? '…'})`, keywords: numKw(v) });
    }
  }
  return out;
}

function describeGematria(d) {
  const T = gem.getGematriaData(LANG);
  const out = [];
  for (const [file, who] of [['gematria/full-name.json', 'full name'], ['gematria/first-name.json', 'first name']]) {
    const g = d[file]; if (!g) continue;
    // Convention: vowels = inner self (individuality), consonants = outer self (personality).
    const v = g.vowels?.finalValue, c = g.consonants?.finalValue, s = g.synthesis?.finalValue;
    out.push({ title: `Individuality (vowels of ${who}) ${v} — sum ${g.vowels?.originalSum}`, text: T.INDIVIDUALITY_NUMBER_MEANINGS?.[v] ?? T.INDIVIDUALITY_NUMBER_MEANINGS?.[g.vowels?.originalSum] });
    out.push({ title: `Personality (consonants of ${who}) ${c} — sum ${g.consonants?.originalSum}`, text: T.PERSONALITY_NUMBER_MEANINGS?.[c] ?? T.PERSONALITY_NUMBER_MEANINGS?.[g.consonants?.originalSum] });
    out.push({ title: `Synthesis (${who}) ${s} — sum ${g.synthesis?.originalSum}`, text: T.SYNTHESIS_NUMBER_MEANINGS?.[s] ?? T.SYNTHESIS_NUMBER_MEANINGS?.[g.synthesis?.originalSum] });
  }
  return out;
}

function describeAstrology(d) {
  const chart = d['astrology/chart.json'];
  if (!chart) return [];
  const cond = d['astrology/condition.json'];
  const out = [];
  const H = chart.houses ?? {};
  const sun = chart.planets?.sun?.zodiacPosition, asc = H.ascendant;
  if (sun && asc) out.push(item(`Sun in ${sun.sign} with ${asc.sign} rising`, astro.getSunAscendantDescriptionEntry(sun.sign, asc.sign)));
  out.push(item(`Sect: ${chart.sect}`, safe(() => astro.getSectDescriptionEntry(chart.sect))));
  if (chart.moonPhase?.phase) out.push(item(`Birth moon phase: ${chart.moonPhase.phase.replace(/_/g, ' ')}`, safe(() => astro.getMoonPhaseDescriptionEntry(chart.moonPhase.phase))));
  for (const a of ['ascendant', 'mc', 'dc', 'ic']) {
    const pos = H[a]; if (!pos) continue;
    out.push(item(`${a === 'mc' || a === 'ic' || a === 'dc' ? a.toUpperCase() : 'Ascendant'} in ${pos.sign} ${pos.traditionalFormat ?? ''}`, astro.getAngleSignDescriptionEntry(a, pos.sign)));
    const deg = safe(() => astro.getSymbolicDegreeNumber(pos.longitude));
    if (deg) out.push(item(`${a.toUpperCase()} symbolic degree: ${deg.degree}° ${deg.sign}`, astro.getSymbolicDegreeDescriptionEntry(deg.sign, deg.degree)));
  }
  for (const key of D_PLANETS) {
    const pl = chart.planets?.[key]; if (!pl) continue;
    const z = pl.zodiacPosition, retro = pl.longitudeSpeed < 0, P = cap(key);
    out.push(item(`${P} in ${z.sign} ${z.traditionalFormat}`, astro.getPlanetSignDescriptionEntry(key, z.sign)));
    if (z.house) out.push(item(`${P} in house ${z.house}`, astro.getPlanetHouseDescriptionEntry(key, z.house)));
    if (retro) {
      out.push(item(`${P} retrograde in ${z.sign}`, safe(() => astro.getRetrogradePlanetSignDescriptionEntry(key, z.sign, pl.longitudeSpeed))));
      if (z.house) out.push(item(`${P} retrograde in house ${z.house}`, safe(() => astro.getRetrogradePlanetHouseDescriptionEntry(key, z.house, pl.longitudeSpeed))));
    }
    const decan = Math.min(3, Math.floor(z.decimalDegrees / 10) + 1);
    out.push(item(`${P} in decan ${decan} of ${z.sign}`, safe(() => astro.getDecanDescriptionEntry(z.sign, decan))));
    const deg = safe(() => astro.getSymbolicDegreeNumber(pl.longitude));
    if (deg) out.push(item(`${P} symbolic degree: ${deg.degree}° ${deg.sign}`, astro.getSymbolicDegreeDescriptionEntry(deg.sign, deg.degree)));
    const dig = cond?.bodies?.[P]?.dignities;
    if (dig) for (const st of ['domicile', 'exaltation', 'detriment', 'fall', 'peregrine']) {
      if (dig[st]) out.push(item(`${P} in ${st}`, safe(() => astro.getDignityStatusDescriptionEntry(st))));
    }
  }
  const node = chart.planets?.['true node'] ?? chart.planets?.['mean node'];
  if (node) {
    const z = node.zodiacPosition;
    out.push(item(`North Node in ${z.sign}`, safe(() => astro.getLunarNodeSignDescriptionEntry('north', z.sign))));
    out.push(item(`South Node in ${oppSign(z.sign)}`, safe(() => astro.getLunarNodeSignDescriptionEntry('south', oppSign(z.sign)))));
    if (z.house) {
      out.push(item(`North Node in house ${z.house}`, safe(() => astro.getLunarNodeHouseDescriptionEntry('north', z.house))));
      out.push(item(`South Node in house ${oppHouse(z.house)}`, safe(() => astro.getLunarNodeHouseDescriptionEntry('south', oppHouse(z.house)))));
    }
  }
  const points = [['chiron', chart.planets?.chiron?.zodiacPosition], ['lilith mean', chart.planets?.['lilith mean']?.zodiacPosition], ['parsFortunae', chart.nodes?.parsFortunae]];
  for (const [pt, z] of points) {
    if (!z) continue;
    const label = pt === 'parsFortunae' ? 'Part of Fortune' : pt === 'lilith mean' ? 'Lilith' : 'Chiron';
    out.push(item(`${label} in ${z.sign}`, safe(() => astro.getPointSignDescriptionEntry(pt, z.sign))));
    if (z.house) out.push(item(`${label} in house ${z.house}`, safe(() => astro.getPointHouseDescriptionEntry(pt, z.house))));
  }
  for (const h of H.houses ?? []) {
    const n = h.house ?? h.number, sign = h.sign ?? h.zodiacPosition?.sign;
    if (n && sign) out.push(item(`House ${n} cusp in ${sign}`, safe(() => astro.getHouseCuspSignDescriptionEntry(n, sign))));
  }
  for (const a of chart.aspects ?? []) {
    if (!D_PLANETS.includes(a.planetA) || !D_PLANETS.includes(a.planetB)) continue;
    out.push(item(`${cap(a.planetA)} ${a.aspect} ${cap(a.planetB)} (orb ${a.orb.toFixed(2)}°)`, safe(() => astro.getAspectPairDescriptionEntry(a.aspect, a.planetA, a.planetB))));
  }
  return out.filter((x) => x.text);
}

function describeJyotish(d) {
  const j = d['jyotish/jyotish-dhruva.json'];
  if (!j) return [];
  const out = [];
  for (const body of ['moon', 'sun', 'lagna', 'ascendant']) {
    const pt = j.dhruva?.points?.[body]; if (!pt?.nakshatraId) continue;
    const id = pt.nakshatraId;
    out.push(item(`${cap(body)} in nakshatra ${pt.nakshatra ?? id} (Dhruva), pada ${pt.pada}`, safe(() => astro.getNakshatraDescriptionEntry(id))));
    out.push(item(`${cap(body)}: ${id} pada ${pt.pada}`, safe(() => astro.getNakshatraPadaDescriptionEntry(id, pt.pada))));
    const prof = safe(() => astro.getNakshatraProfile(id));
    if (prof) {
      const t = prof.taittiriya ?? {};
      const text = [
        t.name && `Name: ${t.name.iast}${t.name.meaning ? ` — ${pick(t.name.meaning)}` : ''}`,
        t.deity && `Deity: ${t.deity.name ?? t.deity.iast}${t.deity.meaning ? ` — ${pick(t.deity.meaning)}` : ''}`,
        ...Object.entries(t).filter(([k, v]) => !['name', 'deity'].includes(k) && typeof v === 'object').map(([k, v]) => {
          const s = typeof v === 'string' ? v : pick(v) ?? pick(v?.meaning) ?? (v?.iast && `${v.iast}${v.meaning ? ' — ' + pick(v.meaning) : ''}`);
          return s && typeof s === 'string' ? `${cap(k)}: ${s}` : null;
        }),
        prof.lord && `Lord: ${cap(prof.lord)}`,
        prof.kingdomText && `Kingdom (${pick(prof.kingdomText.name)}): ${pick(prof.kingdomText.text)}`,
      ].filter(Boolean).join('\n\n');
      out.push({ title: `${id} — nakshatra profile`, text, detail: prof });
    }
  }
  const v = j.activeDasha?.vimshottari;
  const atOf = (list) => list?.find((x) => x.start <= `${AS_OF}T12` && `${AS_OF}T12` < x.end);
  if (v?.maha) {
    out.push(item(`Vimshottari maha dasha: ${cap(v.maha.lord)} (${v.maha.start?.slice(0, 10)} → ${v.maha.end?.slice(0, 10)})`, safe(() => astro.getVimshottariDashaDescriptionEntry(v.maha.lord))));
    const antar = v.antar ?? atOf(v.maha.antars);
    if (antar) out.push(item(`Vimshottari antar dasha: ${cap(antar.lord)} (${antar.start?.slice(0, 10)} → ${antar.end?.slice(0, 10)})`, safe(() => astro.getVimshottariDashaDescriptionEntry(antar.lord))));
  }
  const adityas = d['jyotish/adityas.json'];
  const adityaText = (n) => {
    const p = safe(() => astro.getAdityaProfile(n));
    return p && [['Love', p.love], ['Law', p.law], ['Healthy', p.healthy], ['Afflicted', p.afflicted]]
      .filter(([, v]) => v).map(([k, v]) => `**${k}:** ${pick(v)}`).join('\n\n');
  };
  const la = adityas?.lagnaAditya;
  if (la) out.push({ title: `Lagna Aditya: ${la.aditya?.printed} (rishi ${la.rishi?.printed}), ${la.sign}`, text: adityaText(la.number), detail: la });
  return out.filter((x) => x.text || x.detail);
}

// ---------------------------------------------------------------- dashas
const day = (x) => String(x ?? '').slice(0, 10);
const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const tone = (e) => `${e.tone}${e.holds === null ? ', open' : ''}`;
/** Effects that hold or cannot be checked. */
const effectLines = (effects = []) => effects.filter((e) => e.holds !== false).map((e) => `- [${tone(e)}] ${pick(e.text)}`);
const marginNote = (m) => (m == null ? '' : m < 1 ? ` · holds only if the birth time is right within ${Math.max(1, Math.round(m * 60))} s` : m < 60 ? ` · birth-time margin ${m.toFixed(1)} min` : '');
function distinctiveLines(dist) {
  if (!dist) return [];
  return [
    `**Its houses (BPHS 48)** — grade ${dist.grade}, ${dist.dignity}${dist.via ? ` (through ${cap(dist.via)})` : ''}, house ${dist.placement?.house}:`,
    ...dist.lordships.map((l) => `- Lord of the ${ordinal(l.house)}: ${pick(l.text)}${l.note ? ' ' + pick(l.note) : ''}`),
    ...dist.rules.map((r) => `- ${pick(r.text)}${r.recension ? ' (one recension)' : ''}${r.counter ? ` — also holds: ${r.counter.join(', ')}` : ''}`),
  ];
}
function startLine(s, label) {
  if (!s) return null;
  const list = (xs) => (xs?.length ? xs.join(', ') : '-');
  return `- ${label} ${cap(s.lord)}: opened with ${cap(s.lord)} in ${SIGNS[s.signIndex]} ${s.degree.toFixed(1)}°, house ${s.placement.house}, ${s.dignity}${s.dignityVia ? ` (through ${cap(s.dignityVia)})` : ''}` +
    `; favourable ${list(s.favourable)}; unfavourable ${list(s.unfavourable)}${s.mixed?.length ? `; mixed ${list(s.mixed)}` : ''}${s.prominent ? '; prominent' : ''}` +
    `${s.joined?.length ? `; with ${s.joined.map((j) => `${j.body} (${j.nature})`).join(', ')}` : ''}${s.natalJoined?.length ? `; on natal ${s.natalJoined.join(', ')}` : ''}` +
    `; focus houses ${list(s.focusHouses)}; key sub-period ${cap(s.keySubLord)} (in ${SIGNS[s.keySub.signIndex]}, house ${s.keySub.placement.house}, ${s.keySub.dignity})${s.natalKeySubLord ? `; natal sign lord ${cap(s.natalKeySubLord)}` : ''}`;
}
function rankingLines(r) {
  if (!r) return [];
  return [
    `General effects of the maha fall in third ${r.generalEffectsThird}.${r.phases?.length ? ' Timed effects: ' + r.phases.map((p) => `third ${p.third} ${p.tone}${p.holds === false ? ' (does not hold)' : ''}`).join(', ') + '.' : ''}`,
    '',
    '| rank | antar | third | verdict | good | difficult | text + / - | opening + / - | important |',
    '|---|---|---|---|---|---|---|---|---|',
    ...r.antars.map((a) => `| ${a.rank} | ${cap(a.antar)} | ${a.third} | ${a.verdict} | ${a.good.join(', ') || '-'} | ${a.bad.join(', ') || '-'} | ${a.text.favorable} / ${a.text.unfavorable}${a.text.open ? ` (${a.text.open} open)` : ''} | ${a.start ? `${a.start.favourable} / ${a.start.unfavourable}` : '-'} | ${a.important.join(', ') || '-'} |`),
  ];
}

function describeDashas(d) {
  const out = [];
  const on = d['jyotish/dashas.json']?.on?.[0];
  if (on) {
    const chain = (periods = []) => periods.map((p) => `- ${p.level} ${cap(p.lord)}: ${day(p.start)} → ${day(p.end)}${marginNote(p.marginMinutes)}${p.eclipses?.length ? ` · eclipses: ${p.eclipses.map((e) => `${e.kind} ${e.type} ${day(e.instant)} near ${e.nearNode}${e.sameNode ? ' (its own node)' : ''}`).join('; ')}` : ''}`);
    out.push({
      title: `Periods running on ${AS_OF}`,
      text: [
        `Every boundary moves about ${d['jyotish/dashas.json'].birthTime?.daysPerMinute?.toFixed(1)} days per minute of birth time.`,
        '', '**Vimshottari**', ...chain(on.vimshottari), '', '**Yogini**', ...chain(on.yogini),
        ...(on.mudda ? ['', `**Mudda (year from ${day(on.mudda.returnUtc)})**`, ...chain(on.mudda.periods)] : []),
      ].join('\n'),
    });
  }
  const lords = d['jyotish/dasha-lords.json'];
  const v = lords?.chainsOn?.find((c) => c.system === 'vimshottari');
  if (v?.texts) {
    const t = v.texts;
    out.push({ title: `Maha dasha ${cap(t.maha.lord)}`, text: [pick(t.maha.summary), ...effectLines(t.maha.effects), '', ...distinctiveLines(t.maha.distinctive)].join('\n') });
    if (t.antar) {
      const rel = t.antar.relationship;
      out.push({
        title: `Antar dasha ${cap(t.antar.lord)} in ${cap(t.maha.lord)}`,
        text: [
          pick(t.antar.summary),
          rel && `Relationship: ${rel.kind ?? '-'}; ${cap(t.antar.lord)} is ${rel.antarFromMaha} from ${cap(t.maha.lord)}${rel.position ? ` (${rel.position}: ${rel.positionEffect})` : ''}.`,
          ...effectLines(t.antar.effects),
          ...t.antar.remedies.filter((r) => r.indicated !== false).map((r) => `- Remedy${r.fallback ? ' (general)' : ''}${r.indicated === null ? ' (open)' : ''}: ${pick(r.text)}`),
          '', ...distinctiveLines(t.antar.distinctive),
        ].filter((x) => x != null).join('\n'),
      });
    }
    for (const x of t.deeper ?? []) {
      const m = x.mitigation;
      out.push({
        title: `${cap(x.level)} ${cap(x.lower)} in ${cap(x.upper)}`,
        text: [
          ...effectLines(x.effects),
          `Held back if adverse: ${m.mitigated ? 'yes' : 'no'} (in an angle or trine: ${m.kendraTrikona}; rules one: ${m.rulesKendraTrikona}; dignified: ${m.dignified}).`,
          ...(x.vargas?.length ? [`Vargas: ${x.vargas.map((g) => `D${g.division} ${g.dignity}${g.poor ? ' (poor)' : ''}`).join(', ')}.`] : []),
          '', ...distinctiveLines(x.distinctive),
        ].join('\n'),
      });
    }
  }
  if (v?.starts) {
    const levels = ['Maha', 'Antar', 'Pratyantar', 'Sookshma', 'Prana'];
    out.push({ title: 'How each running period opened (transit at its start)', text: v.starts.map((s, i) => startLine(s, levels[i])).filter(Boolean).join('\n') });
  }
  if (v?.antarRanking) out.push({ title: `Antars of the ${cap(v.antarRanking.maha)} maha, ranked`, text: rankingLines(v.antarRanking).join('\n') });
  for (const [file, label] of [['jyotish/dasha-lords-d9.json', 'D9 (marriage, partners)'], ['jyotish/dasha-lords-d10.json', 'D10 (work, status)']]) {
    const c = d[file]?.chainsOn?.find((x) => x.system === 'vimshottari');
    if (!c) continue;
    out.push({
      title: `The running periods read on the ${label}`,
      text: [
        ...(c.texts?.antar ? [`**Antar ${cap(c.texts.antar.lord)}**`, ...effectLines(c.texts.antar.effects)] : []),
        ...(c.texts?.deeper ?? []).flatMap((x) => [`**${cap(x.level)} ${cap(x.lower)}**`, ...effectLines(x.effects)]),
        '', ...rankingLines(c.antarRanking),
      ].join('\n'),
    });
  }
  return out.filter((x) => x.text);
}

function describeCycles(d) {
  const out = [];
  const prof = d['cycles/profection-year.json'];
  if (prof) out.push(item(`Annual profection ${prof.targetYear}: house ${prof.house} (${prof.sign}), lord of the year ${prof.ruler}`, safe(() => astro.getProfectionHouseDescriptionEntry(prof.house))));
  const fird = d['cycles/firdaria-now.json'];
  const major = fird?.currentMajor;
  if (major) {
    out.push(item(`Firdaria major period: ${major.planet} (${major.startDate?.slice(0, 10)} → ${major.endDate?.slice(0, 10)})`, safe(() => astro.getFirdariaMajorPeriodDescriptionEntry(major.planet))));
    const sub = fird.currentSub ?? major.subPeriods?.find((s) => s.startDate <= `${AS_OF}T12` && `${AS_OF}T12` < s.endDate);
    if (sub) {
      out.push(item(`Firdaria sub-period: ${sub.planet} (${sub.startDate?.slice(0, 10)} → ${sub.endDate?.slice(0, 10)})`, safe(() => astro.getFirdariaSubPeriodDescriptionEntry(sub.planet))));
      out.push(item(`Firdaria ${major.planet} / ${sub.planet}`, safe(() => astro.getFirdariaPairDescriptionEntry(major.planet, sub.planet))));
    }
  }
  const tr = d['cycles/transits-now.json'];
  const trList = tr?.aspects ?? tr?.transitAspects ?? (Array.isArray(tr) ? tr : []);
  for (const a of trList) {
    const tb = String(a.transitPlanet ?? a.planetA ?? a.transitBody ?? '').toLowerCase();
    const np = String(a.natalPlanet ?? a.planetB ?? a.natalPoint ?? '').toLowerCase();
    const e = safe(() => astro.getTransitAspectDescriptionEntry(tb, a.aspect, np));
    if (e) out.push(item(`Transit ${cap(tb)} ${a.aspect} natal ${cap(np)} (orb ${Number(a.orb).toFixed(2)}°)`, e));
  }
  const tara = d['cycles/tara-now.json'];
  if (tara?.readings) out.push({ title: `Tara / Chandra on ${AS_OF}`, text: Object.values(tara.readings).map(pick).filter(Boolean).join('\n\n'), detail: tara.readings });
  return out.filter((x) => x.text);
}

function describeTree(d) {
  const map = d['tree/map.json'];
  if (!map) return [];
  const out = [];
  for (const s of map.rankedSpheres ?? []) {
    const p = safe(() => core.getSphereProfile(s.name, LANG));
    if (!p) continue;
    out.push({
      title: `${s.name} — ${s.share}% (${s.markers.map((m) => m.sourceName).join(', ')})`,
      text: [p.essence, p.work && `Work: ${p.work}`, p.expression?.balanced && `Balanced: ${p.expression.balanced}`,
        p.expression?.excess && `Excess: ${p.expression.excess}`, p.expression?.lack && `Lack: ${p.expression.lack}`].filter(Boolean).join('\n\n'),
      keywords: p.keywords, detail: p,
    });
  }
  for (const pa of map.rankedPaths ?? []) {
    const n = Number(String(pa.id).split(':')[1]);
    const p = safe(() => core.getPathProfile(n, LANG));
    if (!p) continue;
    out.push({
      title: `Path ${n} ${p.from}–${p.to} · ${p.hebrewLetter} · ${p.tarotCard} — ${pa.share}% (${pa.markers.map((m) => m.sourceName).join(', ')})`,
      text: [p.essence, p.affirmation && `Affirmation: ${p.affirmation}`, p.misuse?.length && `Misuse: ${p.misuse.join(', ')}`, p.dailyUse && `Daily use: ${p.dailyUse}`].filter(Boolean).join('\n\n'),
      keywords: p.keywords, detail: p,
    });
  }
  return out;
}

function describeMaya(d) {
  const out = [];
  const natal = d['maya/natal.json'];
  if (natal?.descriptions) out.push(...flat(natal.descriptions, 'Natal › '));
  else if (natal) { const r = safe(() => maya.getMayaNatalReading(natal)); if (r) out.push(...flat(r, 'Natal › ')); }
  const timing = d['maya/timing.json'];
  if (timing?.descriptions) out.push(...flat(timing.descriptions, `Timing (${AS_OF}) › `));
  return out.filter((x) => x.text);
}

// ---------------------------------------------------------------- markdown
const md = (sections) => sections.map(([h, items]) => !items?.length ? '' :
  `## ${h}\n\n` + items.map((x) => [
    `### ${x.title}`,
    x.subtitle && `*${x.subtitle}*`,
    x.keywords?.length && `**Keywords:** ${[].concat(x.keywords).join(', ')}`,
    x.text, x.health && `**Health:** ${x.health}`,
  ].filter(Boolean).join('\n\n')).join('\n\n') + '\n').filter(Boolean).join('\n');

async function readPerson(p, label) {
  const dir = join(OUT, p.slug);
  process.stderr.write(`\n${label}: ${p.name ?? p.date} → ${dir}\n`);
  const steps = personSteps(p);
  // Maya natal: add the birth-time cycles when the birth instant is known (needs UTC, so take it from the chart).
  let data = await runSteps(p.slug, dir, steps.filter((s) => s.file !== 'maya/natal.json'), p);
  const utc = data['astrology/chart.json']?.dateUtc;
  const mayaArgs = ['maya:natal', p.date, ...(utc && p.lat != null ? ['--instant=' + new Date(utc).toISOString(), '--lat=' + p.lat, '--lon=' + p.lon] : [])];
  data = { ...data, ...(await runSteps(p.slug, dir, [{ file: 'maya/natal.json', args: mayaArgs }], p)) };
  if (utc && p.lat != null) data = { ...data, ...(await runSteps(p.slug, dir, [{ file: 'tattwa/birth-moment.json', args: ['tattwa:schedule', new Date(utc).toISOString(), '--lat=' + p.lat, '--lon=' + p.lon] }], p)) };

  const sections = [
    ['Numerology', safe(() => describeNumerology(data))],
    ['Gematria (name)', safe(() => describeGematria(data))],
    ['Tree of Life map', safe(() => describeTree(data))],
    ['Natal astrology', safe(() => describeAstrology(data))],
    ['Jyotish (Vedic)', safe(() => describeJyotish(data))],
    [`Dashas (as of ${AS_OF})`, safe(() => describeDashas(data))],
    [`Current cycles (as of ${AS_OF})`, safe(() => describeCycles(data))],
    ['Maya (Kenneth Johnson)', safe(() => describeMaya(data))],
  ];
  const descriptions = Object.fromEntries(sections.map(([h, items]) => [h, items ?? []]));
  await writeFile(join(dir, 'descriptions.json'), JSON.stringify(descriptions, null, 2));
  const head = `# ${p.name ?? 'Reading'} — ${p.date}${p.time ? ' ' + p.time : ''}\n\n` +
    `- Place: ${p.lat != null ? `${p.lat}, ${p.lon}` : p.place ? opt.location : 'not given'}${p.timezone ? ` (${p.timezone})` : ''}\n` +
    `- Cycles evaluated as of **${AS_OF}**; timelines ${FROM} → ${TO}\n- Language: ${LANG} · kaabalah CLI: \`${CLI}\`\n` +
    (p.timed ? '' : `- ⚠️ No birth ${!p.time ? 'time' : 'place'}: astrology, jyotish and astrological cycles were skipped.\n`) +
    `\nRaw data for every section is in the sibling folders (numerology/, astrology/, jyotish/, cycles/, tree/, maya/, gematria/, ifa/). ` +
    `Gematria: vowels are read as individuality and consonants as personality.\n\n`;
  await writeFile(join(dir, 'report.md'), head + md(sections));
  if (opt.private && utc && p.lat != null) await runPrivate(p, dir, new Date(utc));
  return data;
}

/** Run every local research runner (research/run-*.ts, gitignored) for the person; output under <person>/private/. */
async function runPrivate(p, dir, utc) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const researchDir = join(root, 'research');
  let runners = [];
  try { runners = (await readdir(researchDir)).filter((n) => /^run-.*\.ts$/.test(n)); } catch { /* no research folder */ }
  if (!runners.length) { process.stderr.write('  (--private: no research runners found)\n'); return; }
  await mkdir(join(dir, 'private'), { recursive: true });
  const time = utc.toISOString().slice(11, 19);
  const args = ['--date', utc.toISOString().slice(0, 10), '--time', time, '--lat', String(p.lat), '--lon', String(p.lon),
    '--from', AS_OF, '--years', '5', '--houses', '1,2,3,4,5,6,7,8,9,10,11,12'];
  const run = (name, extra = []) => new Promise((done) => {
    const child = spawn('npx', ['vite-node', join(researchDir, name), '--', ...args, ...extra], { cwd: root });
    let out = '', err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    child.on('close', (code) => done({ code, out, err }));
  });
  const reports = {};
  await pool(runners, 2, async (name) => {
    const r = await run(name);
    // A runner that knows --markdown prints its own report; one that does not prints JSON, which is skipped.
    const m = r.code === 0 ? await run(name, ['--markdown']) : null;
    if (m?.code === 0 && m.out.trim() && !m.out.trimStart().startsWith('{')) reports[name] = m.out.trim();
    const file = join(dir, 'private', name.replace(/^run-/, '').replace(/\.ts$/, '.json'));
    const entry = { group: p.slug, file: 'private/' + name, args: [], status: r.code === 0 ? 'ok' : 'failed', ...(r.code === 0 ? {} : { error: r.err.trim().slice(0, 300) }) };
    if (r.code === 0) await writeFile(file, r.out); else await writeFile(file.replace(/\.json$/, '.error.txt'), r.err);
    results.push(entry);
    process.stderr.write(`  ${entry.status === 'ok' ? '✓' : '✗'} ${p.slug}/private/${name}${entry.error ? ' — ' + entry.error : ''}\n`);
  });
  const names = Object.keys(reports).sort();
  if (names.length) {
    await writeFile(join(dir, 'private', 'report.md'),
      `# Private — ${p.name ?? p.date}\n\nLocal research only: never share or publish. Generated ${new Date().toISOString()}.\n\n` + names.map((n) => reports[n]).join('\n\n') + '\n');
  }
}

// ---------------------------------------------------------------- relationship
async function readPair(a, b) {
  const dir = join(OUT, 'relationship');
  process.stderr.write(`\nRelationship → ${dir}\n`);
  const chart = (p) => ({ date: p.date, time: p.time, lat: Number(p.lat), lon: Number(p.lon), ...(p.timezone ? { timezone: p.timezone } : {}) });
  const both = a.timed && b.timed && a.lat != null && b.lat != null;
  const why = both ? null : 'both people need --time and --lat/--lon (relationship charts do not geocode)';
  const pair = both ? JSON.stringify({ chartA: chart(a), chartB: chart(b) }) : null;
  const J = (file, cmd, extra = []) => (both ? { file, args: [cmd, '--input-json=-', ...hs, ...extra], input: pair } : { file, args: [], skip: why });
  const roles = a.gender && b.gender && a.gender !== b.gender ? (a.gender === 'male' ? 'A=male,B=female' : 'A=female,B=male') : null;
  const rolesWhy = roles ? null : !a.gender || !b.gender ? 'gender not given for both people' : 'both people have the same gender';
  const names = [
    ...(a.firstName && b.firstName ? ['--names=A=' + a.firstName + ',B=' + b.firstName] : []),
    ...(roles ? ['--roles=' + roles] : []),
  ];
  const steps = [
    { file: 'maya-relationship.json', args: ['maya:relationship', a.date, b.date] },
    J('synastry.json', 'astrology:synastry'),
    J('composite.json', 'astrology:composite'),
    J('davison.json', 'astrology:davison'),
    J('overlays.json', 'astrology:overlays'),
    J('compatibility-kuta.json', 'astrology:compatibility', [...names, '--planet=all']),
    J('compatibility-kuta-summary.json', 'astrology:compatibility', [...names, '--summary']),
    J('compatibility-kuta-lenient.json', 'astrology:compatibility', [...names, '--planet=all', '--policy=lenient']),
  ];
  const data = await runSteps('relationship', dir, steps);

  const out = [];
  const mr = data['maya-relationship.json'];
  if (mr?.descriptions) out.push(['Maya relationship', flat(mr.descriptions).filter((x) => x.text)]);
  const syn = data['synastry.json'];
  if (syn?.aspects) out.push([`Synastry (${a.firstName ?? 'A'} → ${b.firstName ?? 'B'})`, syn.aspects
    .filter((x) => D_PLANETS.includes(x.planetA) && D_PLANETS.includes(x.planetB))
    .sort((x, y) => x.orb - y.orb)
    .map((x) => item(`${a.firstName ?? 'A'}'s ${cap(x.planetA)} ${x.aspect} ${b.firstName ?? 'B'}'s ${cap(x.planetB)} (orb ${x.orb.toFixed(2)}°)`, safe(() => astro.getAspectPairDescriptionEntry(x.aspect, x.planetA, x.planetB))))
    .filter((x) => x.text)]);
  const k = data['compatibility-kuta.json'];
  if (k) {
    out.push(['Vedic compatibility (kuta)', [
      ...(k.readings ?? []).map((r) => ({ title: pick(r.title) ?? r.id ?? 'Reading', text: pick(r.text ?? r.reading ?? r.summary ?? r) })),
      ...(k.verdict ? [{
        title: `Verdict (${k.verdict.policy} policy): ${k.verdict.assessment}${k.verdict.compatible ? ', compatible' : ', not compatible'}`,
        text: [k.verdict.blemishes?.length && `Blemishes: ${k.verdict.blemishes.join('; ')}`, k.verdict.rule && `Rule: ${k.verdict.rule}`,
          '(The strict policy is for arranged marriages; compatibility-kuta-lenient.json has the verdict for a couple already together.)'].filter(Boolean).join('\n\n'),
      }] : []),
    ].filter((x) => x.text)]);
    for (const [key, p] of [['A', a], ['B', b]]) {
      const cap = k.capacity?.[key];
      if (!cap?.readings?.length) continue;
      out.push([`Relationship capacity — ${p.name ?? p.date}${cap.role ? ` (${cap.role})` : ''}`,
        cap.readings.map((r) => ({ title: pick(r.title) ?? r.id, text: pick(r.text ?? r.summary) })).filter((x) => x.text)]);
    }
  }
  await writeFile(join(dir, 'descriptions.json'), JSON.stringify(Object.fromEntries(out), null, 2));
  await writeFile(join(dir, 'report.md'), `# ${a.name ?? a.date} & ${b.name ?? b.date}\n\n` +
    (why ? `- ⚠️ ${why}; only the Maya relationship ran.\n\n` : '') +
    (why ? '' : roles ? `- Kuta roles: ${roles} (A = ${a.name ?? a.date}, B = ${b.name ?? b.date}).\n\n`
      : `- Kuta ran without roles (${rolesWhy}): role-based factors are scored only where both orders agree, and the readings that depend on roles are missing.\n\n`) +
    md(out));
}

// ---------------------------------------------------------------- main
await mkdir(OUT, { recursive: true });
const t0 = Date.now();
await readPerson(A, 'Person');
if (B) { await readPerson(B, 'Partner'); await readPair(A, B); }

const by = (s) => results.filter((r) => r.status === s);
const index = `# kaabalah reading dump\n\nGenerated ${new Date().toISOString()} · as of ${AS_OF} · language ${LANG} · ${((Date.now() - t0) / 1000).toFixed(1)}s\n\n` +
  `- **${A.name ?? A.date}** → [${A.slug}/report.md](${A.slug}/report.md)\n` +
  (B ? `- **${B.name ?? B.date}** → [${B.slug}/report.md](${B.slug}/report.md)\n- **Relationship** → [relationship/report.md](relationship/report.md)\n` : '') +
  `\n${by('ok').length} commands ok · ${by('skipped').length} skipped · ${by('failed').length} failed\n\n` +
  `| status | file | command |\n|---|---|---|\n` +
  results.sort((x, y) => (x.group + x.file).localeCompare(y.group + y.file))
    .map((r) => `| ${r.status}${r.error ? ': ' + String(r.error).replace(/\|/g, '/').replace(/\n/g, ' ').slice(0, 160) : ''} | ${r.group}/${r.file} | ${r.args.length ? '`kaabalah ' + r.args.join(' ').replace(/\|/g, '/') + '`' : ''} |`).join('\n') + '\n';
await writeFile(join(OUT, 'README.md'), index);
process.stderr.write(`\nDone: ${by('ok').length} ok, ${by('skipped').length} skipped, ${by('failed').length} failed → ${OUT}\n`);
if (by('failed').length) process.exitCode = 2;

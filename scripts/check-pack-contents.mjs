#!/usr/bin/env node
/**
 * Pre-publish guard: fail when the tarball npm is about to publish lacks the
 * Swiss Ephemeris runtime or the three .se1 files.
 *
 * Runs from `prepublishOnly`. `./ephe` is gitignored, so a fresh clone or a worktree
 * has no ephemeris files, and npm silently skips a symlinked `./ephe`; either way the
 * package would install but every astrology call would fail at initialisation
 * (8.13.0 shipped like that). The full install test is `npm run test:package`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const REQUIRED_FILES = [
  "ephe/seas_18.se1",
  "ephe/semo_18.se1",
  "ephe/sepl_18.se1",
  "wasm/build/swisseph.node.js",
  "wasm/build/swisseph.node.wasm",
  "dist/swisseph.node.js",
  "dist/swisseph.node.wasm",
  "dist/cli.js",
];

function fail(message) {
  process.stderr.write(`check-pack-contents: ${message}\n`);
  process.exit(1);
}

const ephe = join(repoRoot, "ephe");
if (!existsSync(ephe)) {
  fail("./ephe is missing (it is gitignored). Copy seas_18.se1, semo_18.se1 and sepl_18.se1 into ./ephe before publishing.");
}
if (lstatSync(ephe).isSymbolicLink()) {
  fail("./ephe is a symlink, and npm does not follow symlinks: the tarball would ship without ephemeris files. Replace it with a real folder.");
}

const result = spawnSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
  cwd: repoRoot,
  encoding: "utf8",
});
if (result.status !== 0) {
  fail(`npm pack --dry-run failed:\n${result.stderr}`);
}

const [info] = JSON.parse(result.stdout);
const packed = new Map(info.files.map((file) => [file.path, file.size]));
const missing = REQUIRED_FILES.filter((file) => !packed.has(file));
const empty = REQUIRED_FILES.filter((file) => packed.get(file) === 0);

if (missing.length > 0) {
  fail(`the tarball would not contain: ${missing.join(", ")}`);
}
if (empty.length > 0) {
  fail(`these files would be empty in the tarball: ${empty.join(", ")}`);
}

process.stdout.write(`check-pack-contents: ${info.name}@${info.version} ships the ephemeris and wasm runtime (${info.entryCount} files).\n`);

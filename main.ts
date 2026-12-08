// main.ts — SUNDOWN SEVENS hand-in for best-soccer-game-20261207-1600.
//
// Publishes this entry: copies the game/ and screenshots/ folders that sit
// next to this file into the grader's output directory and writes the
// dossier.json the competition expects for what landed there.
//
// Run with Node 22+ (type stripping, no build step, no install, no network).
// The output directory comes from MAKEFUN_OUTPUT_DIR and falls back to
// /output. Paths are resolved from this file's own location, never from the
// process working directory, so the grader may invoke it from anywhere.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const SOURCE_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_ROOT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Dossier limits from competition.yaml / RULES.txt: text at most 163,840
// bytes, 3-4 screenshots at most 256 KiB each, game/ at most 993 entries
// and 48 MiB, every path at most 1,000 UTF-8 bytes, dossier at most
// 1,572,864 bytes (1.5 MiB).
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Replace one published folder with a fresh copy of the source folder.
// The output root itself is created when missing and is NEVER removed:
// deleting it would fail on a grader mount point (removing a tmpfs
// /output mount throws EBUSY) and abort the run with exit 1, the exact
// failure that killed the CLEAVE entry. Only the two folders inside it
// are ever replaced.
function syncFolder(name) {
  const from = join(SOURCE_ROOT, name);
  const to = join(OUTPUT_ROOT, name);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

mkdirSync(OUTPUT_ROOT, { recursive: true });
for (const name of ['game', 'screenshots']) syncFolder(name);

// Publish check: the game is useless if its own index.html points at a
// script that did not make it into the published folder, so the entry
// refuses to write a dossier for a broken publish. Every <script src>
// in the published index.html must resolve to a real file inside the
// published game/ directory — no missing files, no paths escaping the
// folder, no external URLs the grader cannot fetch. A failure throws
// here, before any dossier.json is written, with the bad references
// listed so the fix is obvious.
function publishedScriptRefs() {
  const html = readFileSync(join(OUTPUT_ROOT, 'game', 'index.html'), 'utf8');
  const refs = [];
  for (const m of html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)) refs.push(m[1]);
  return refs;
}

function checkPublishedScripts() {
  const gameDir = join(OUTPUT_ROOT, 'game');
  const problems = [];
  for (const ref of publishedScriptRefs()) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith('//')) {
      problems.push(`${ref}: external script reference, not published with the game`);
      continue;
    }
    const target = resolve(gameDir, ref);
    if (target !== gameDir && !target.startsWith(gameDir + sep)) {
      problems.push(`${ref}: escapes the published game directory`);
      continue;
    }
    if (!existsSync(target) || !statSync(target).isFile()) {
      problems.push(`${ref}: missing from the published game`);
    }
  }
  if (problems.length) {
    throw new Error(`refusing to write a dossier: the published game failed its script check:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
}

checkPublishedScripts();

const dossierPath = join(OUTPUT_ROOT, 'dossier.json');
writeFileSync(dossierPath, buildDossier(OUTPUT_ROOT, CAPS));
console.log(`dossier written to ${dossierPath}`);

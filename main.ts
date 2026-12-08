// BEND IT — entry program for the make.fun competition
// "best-soccer-game-20261207-1600" ("Make the best soccer game").
//
// What this program does:
//   1. Copies game/ and screenshots/ from beside this file into the output
//      directory (MAKEFUN_OUTPUT_DIR, or /output when unset).
//   2. Writes <output>/dossier.json with buildDossier from
//      ./vendor/makefun-game.ts, under the competition's caps.
//
// It runs under Node 22 with type stripping: standard library only, no build
// step, no install. Paths resolve from import.meta.url, never from the
// working directory, so the grader may run it from any cwd (including /).
// The output directory is created when missing and never deleted.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The competition's dossier caps (see the kit's RULES.txt).
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The repository root: the directory holding this file.
const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

// The output directory: the grader's /output, or MAKEFUN_OUTPUT_DIR outside it.
const OUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

function main(): void {
  // Create the output directory (and any parents) before writing anything.
  mkdirSync(OUT_DIR, { recursive: true });

  // Copy game/ and screenshots/ from beside this file into the output
  // directory, replacing any stale copy of either tree from an earlier run.
  // The output directory itself is never deleted.
  for (const tree of ['game', 'screenshots']) {
    const dest = join(OUT_DIR, tree);
    rmSync(dest, { recursive: true, force: true });
    cpSync(join(REPO_ROOT, tree), dest, { recursive: true });
  }

  // Build the dossier from the output directory and write it there.
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(OUT_DIR, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      // A dossier that cannot be written ends the run with one plain line:
      // the library's own message says what it refused.
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
  const dossierPath = join(OUT_DIR, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  console.log(`dossier.json written: ${dossier.length} bytes -> ${dossierPath}`);
}

try {
  main();
} catch (err) {
  console.error(`failed: ${(err as Error).message}`);
  process.exit(1);
}

// Monsoon Bridge — a bamboo bridge physics sandbox for the make.fun bounty
// "Make the best physics sandbox game" (best-physics-sandbox-game-20261129-0300).
//
// The game itself is the static site in game/ (plain HTML + ES modules, no
// libraries, no network): a verlet-engine bridge builder where a buffalo cart
// must cross a flooding monsoon river. Three crossings — empty cart, two sacks
// of rice, a storm with wind and a faster flood. Planks are bendable beams
// that snap at 8% strain (orange past 4%, red past 6.4%); every part costs
// budget (26 planks / 14 ropes on crossings 1–2, 24 / 12 on crossing 3), and
// scoring is +250 per crossing, +100 per sack delivered, plus a time bonus
// of up to +200 — a verified strong Warren truss wins crossing 1 in ~11 s
// for 407 points. The screenshots in
// screenshots/ are real renders of the game's own code (cover first by name).
//
// This program is the entry point the grader runs (Node 22, standard library
// only). It stages the game and its screenshots into the output directory and
// writes dossier.json — the summary the judge reads — with the vendored
// make.fun library. It takes no input and uses no network.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Stage the game and its screenshots, then let the vendored library build the
// dossier from what is actually on disk, so the summary can never drift from
// the files the judge sees.
mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The scorer's own caps (reference/gate.json): at most 4 screenshots of
// 256 KiB each, at most 993 files / 48 MiB under game/, no game path over
// 1000 bytes, dossier text at most 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  // A zero-byte dossier would sail through the write and fail the judge, so
  // confirm something was actually written before calling the run a success.
  if (statSync(join(outDir, 'dossier.json')).size === 0) {
    throw new Error('dossier.json came out empty');
  }
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at the first thing it refuses; say which rule it hit
  // and exit non-zero, so a local run shows the problem before submission.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

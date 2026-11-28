// Bloomvale's hand-in program (Node 22+, standard library only). The game itself is the plain
// static site in game/: index.html, its ES modules and the vendored three.js build, with no build
// step and no network request. This program copies game/ and screenshots/ next to itself into the
// output directory (the grader's /output, or $MAKEFUN_OUTPUT_DIR when run by hand) and writes
// dossier.json with make.fun's own buildDossier, so the dossier the gate rebuilds is byte for byte
// the one written here.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Play it locally with `node serve.ts` and open http://localhost:8080.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(here, 'game'), join(outputDir, 'game'), { recursive: true });

const screenshots = join(here, 'screenshots');
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(screenshots)) {
  cpSync(screenshots, join(outputDir, 'screenshots'), { recursive: true });
}

// The caps the bounty's scorer gives buildDossier: the dossier's text budget, the screenshot count
// and size, and the file and byte limits of game/. Passing the same numbers keeps the local run
// from writing a dossier the gate would refuse.
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

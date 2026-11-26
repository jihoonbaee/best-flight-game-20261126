// Arunika — Island Courier: the entrypoint for make.fun's best-flight-game bounty.
// Node 22, standard library only. It hands the game in: game/ is copied from
// beside this file into /output, the screenshots are rebuilt there from their
// base64 text, and /output/dossier.json is written with the kit's buildDossier,
// so the dossier always matches the files.
//
// The screenshots are the game's own renders, taken in a desktop browser; the
// first by name is the cover. In the repository they sit as one-line base64
// text (screenshots/*.jpg.b64) because the push channel only carries text, and
// this program turns each one back into its JPEG before the dossier is built.
//
// Run it outside the grader with MAKEFUN_OUTPUT_DIR standing in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readdirSync, readFileSync, cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The whole game goes in as-is: static files the browser loads offline.
mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });

// Rebuild the screenshots: each *.jpg.b64 in the repo decodes to the JPEG
// of the same name (minus .b64) under /output/screenshots/. The .b64 files
// themselves never go to /output — only the decoded JPEGs do, and only
// after this step does the dossier get built from them.
const shotDir = join(outDir, 'screenshots');
mkdirSync(shotDir, { recursive: true });
const encoded = readdirSync(join(repoRoot, 'screenshots'))
  .filter((name) => name.endsWith('.jpg.b64'))
  .sort();
if (encoded.length === 0) throw new Error('no screenshots/*.jpg.b64 found');
for (const name of encoded) {
  const text = readFileSync(join(repoRoot, 'screenshots', name), 'utf8').trim();
  const jpeg = Buffer.from(text, 'base64');
  writeFileSync(join(shotDir, name.slice(0, -'.b64'.length)), jpeg);
}

// The caps are the scorer's own: only text_max_bytes shapes the dossier's
// bytes; the rest refuse an entry the scorer would refuse (too many or too
// large screenshots, game/ past 993 entries or 48 MiB, a path past 1000 bytes).
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

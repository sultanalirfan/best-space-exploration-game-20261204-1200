// HELIOGRAPH — hand-in program (Node 22, standard library only).
//
// Copies game/ and screenshots/ from beside this file into /output (or
// $MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json
// with buildDossier from vendor/makefun-game.ts, the kit's library, copied
// unchanged. Run it twice: both runs must write the same bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit's reference/gate.json states them:
// dossier text 160 KiB; at most 4 screenshots of at most 256 KiB each;
// game/ at most 993 files+directories and 48 MiB, paths at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(listRefusals(out, caps).join('\n'));
    console.error(`main.ts: buildDossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

/** Every refusal buildDossier would make of the output dir, one line each. */
function listRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const shotDir = join(dir, 'screenshots');

  // game/: plain files and directories only, within the caps.
  let entries = 0;
  let bytes = 0;
  let hasIndex = false;
  const walk = (path: string, rel: string): void => {
    let items;
    try {
      items = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${rel || 'game/'} cannot be read`);
      return;
    }
    for (const item of items) {
      const childRel = rel ? `${rel}/${item.name}` : item.name;
      entries += 1;
      if (Buffer.byteLength(childRel) > (caps.game_path_max_bytes ?? 1000)) {
        found.push(`dossier cap: game/${childRel} path is over 1000 bytes`);
      }
      const child = join(path, item.name);
      const st = lstatSync(child);
      if (st.isDirectory()) walk(child, childRel);
      else if (st.isFile()) {
        bytes += st.size;
        if (childRel === 'index.html') {
          hasIndex = true;
          if (st.size > 1048576) found.push(`dossier cap: game/index.html is ${st.size} bytes (max 1048576)`);
        }
      } else {
        found.push(`dossier: game/${childRel} is not a plain file or directory`);
      }
    }
  };
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing');
  else walk(gameDir, '');
  if (entries > (caps.game_max_files ?? 993)) {
    found.push(`dossier cap: game/ has ${entries} files and directories (max ${caps.game_max_files})`);
  }
  if (bytes > (caps.game_max_bytes ?? 50331648)) {
    found.push(`dossier cap: game/ files total ${bytes} bytes (max ${caps.game_max_bytes})`);
  }
  if (existsSync(gameDir) && !hasIndex) found.push('dossier: game/index.html is missing');

  // screenshots/: 3-4 PNG or JPEG files, at most 256 KiB each.
  if (!existsSync(shotDir)) {
    found.push('dossier: screenshots/ is missing');
  } else {
    const shots = readdirSync(shotDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name} has an invalid name`);
      }
      const size = lstatSync(join(shotDir, name)).size;
      if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
      const head = readFileSync(join(shotDir, name)).subarray(0, 8);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) found.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  return found.length > 0 ? found : ['main.ts: no dossier.json written (no refusal found by the local check)'];
}

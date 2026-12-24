// Records what Ezeekiel says by himself (site/scripts/ezeekiel/lines.js) with his professional voice, so visitors hear
// his greeting and his tour without using up the voice's daily amount. Run it here, in ezeekiel/, after a change to
// those lines in content/portfolio.json:
//   npm run record
// and then build the site in the folder above: npm run build. Only new and changed lines are recorded, with the
// Cloudflare login of `npm run login`. Recordings of lines he no longer says are removed.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ownLines } from "../../site/scripts/ezeekiel/lines.js";
import { languageOf, linePieces, recordingOf } from "../../site/scripts/ezeekiel/voice.js";
import { readContent, readRecordings } from "../../tools/content.mjs";
import { sayAloud } from "../server/voice.js";

const FOLDER = new URL("../../site/assets/ezeekiel/voice/", import.meta.url);
const SERVER = fileURLToPath(new URL("../server/wrangler.toml", import.meta.url)); // for the voice, his AI binding

const pieces = ownLines(readContent().ezeekiel).flatMap(linePieces).filter((piece) => languageOf(piece, "en") === "en");
const wanted = new Map(pieces.map((piece) => [recordingOf(piece), piece]));
const have = new Set(readRecordings());
mkdirSync(FOLDER, { recursive: true });

for (const name of have) {
  if (wanted.has(name)) continue;
  rmSync(new URL(`${name}.mp3`, FOLDER));
  console.log(`Removed ${name}.mp3: he no longer says it.`);
}
const missing = [...wanted].filter(([name]) => !have.has(name));
if (!missing.length) {
  console.log(`All ${wanted.size} pieces of his lines are recorded.`);
} else {
  process.env.WRANGLER_LOG ??= "error"; // only what goes wrong
  const { getPlatformProxy } = await import("wrangler");
  const { env, dispose } = await getPlatformProxy({ configPath: SERVER, persist: false });
  try {
    for (const [index, [name, piece]] of missing.entries()) {
      const sound = await sayAloud(env.AI, piece);
      if (!sound.ok) throw new Error(`Cloudflare answered ${sound.status}: ${(await sound.text()).slice(0, 300)}`);
      writeFileSync(new URL(`${name}.mp3`, FOLDER), Buffer.from(await sound.arrayBuffer()));
      console.log(`${index + 1} of ${missing.length}: ${piece.length > 72 ? `${piece.slice(0, 72)}…` : piece}`);
    }
    console.log("\nDone. Now build the site, in the folder above: npm run build");
  } catch (error) {
    console.error(`\nThe recording stopped: ${error.message}\nWhat is recorded stays. Run it again later for the rest.`);
    process.exitCode = 1;
  } finally {
    await dispose();
  }
}

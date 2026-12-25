// Builds the site from its content. Run it after every change to content/portfolio.json:
//   node tools/build.mjs

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { findGaps, readContent, readRecordings } from "./content.mjs";
import { printCv } from "./cv.mjs";
import { LEGAL_PAGE } from "./frame.mjs";
import { renderLegalPage } from "./legal.mjs";
import { MISSING_PAGE, renderMissingPage } from "./missing.mjs";
import { cvFile, renderPage } from "./page.mjs";
import { PICTURE, notesIn, withoutNotes } from "./pictures.mjs";

const SITE = new URL("../site/", import.meta.url);

try {
  const content = readContent();
  const page = new URL("index.html", SITE);
  const cv = new URL(cvFile(content.person), SITE);

  // A picture added to the site keeps none of its hidden notes (tools/pictures.mjs).
  for (const file of readdirSync(SITE, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || !PICTURE.test(file.name)) continue;
    const path = `${file.parentPath}/${file.name}`;
    const bytes = readFileSync(path);
    const notes = notesIn(bytes);
    if (!notes.length) continue;
    writeFileSync(path, withoutNotes(bytes));
    console.log(`Took the hidden notes (${notes.join(", ")}) out of ${path.slice(path.indexOf("site")).replaceAll("\\", "/")}.`);
  }

  writeFileSync(page, renderPage(content, { recorded: readRecordings() }));
  console.log("Built site/index.html.");
  writeFileSync(new URL(LEGAL_PAGE, SITE), renderLegalPage(content));
  console.log(`Built site/${LEGAL_PAGE}.`);
  writeFileSync(new URL(MISSING_PAGE, SITE), renderMissingPage(content));
  console.log(`Built site/${MISSING_PAGE}.`);

  const problem = printCv(page, cv);
  console.log(problem ? `The CV was not updated: ${problem}` : `Built site/${cvFile(content.person)}.`);

  const gaps = findGaps(content);
  if (gaps.length) console.log(`\nWorth adding to content/portfolio.json:\n${gaps.map((gap) => `  - ${gap}`).join("\n")}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

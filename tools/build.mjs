// Builds the site from its content. Run it after every change to content/portfolio.json:
//   node tools/build.mjs

import { existsSync, writeFileSync } from "node:fs";
import { findGaps, readContent } from "./content.mjs";
import { printCv } from "./cv.mjs";
import { packPlugin } from "./figma.mjs";
import { cvFile, renderPage } from "./page.mjs";
import { headersFile } from "./security.mjs";

const SITE = new URL("../site/", import.meta.url);
const FIGMA = new URL("../figma/", import.meta.url);

try {
  const content = readContent();
  const page = new URL("index.html", SITE);
  const cv = new URL(cvFile(content.person), SITE);

  writeFileSync(page, renderPage(content));
  writeFileSync(new URL("_headers", SITE), headersFile(content));
  console.log("Built site/index.html and site/_headers.");

  const problem = printCv(page, cv);
  console.log(problem ? `The CV was not updated: ${problem}` : `Built site/${cvFile(content.person)}.`);

  if (existsSync(FIGMA)) { // the folder can be deleted once the design is in Figma
    writeFileSync(new URL("plugin.js", FIGMA), packPlugin(content));
    console.log("Built figma/plugin.js.");
  }

  const gaps = findGaps(content);
  if (gaps.length) console.log(`\nWorth adding to content/portfolio.json:\n${gaps.map((gap) => `  - ${gap}`).join("\n")}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

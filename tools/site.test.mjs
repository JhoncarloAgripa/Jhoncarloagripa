// Checks the finished page and the folder that gets published.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { readContent } from "./content.mjs";
import { cvFile, renderPage } from "./page.mjs";
import { headersFile, pagePolicy } from "./security.mjs";
import { html } from "./text.mjs";

const SITE = new URL("../site/", import.meta.url);
const content = readContent();
const page = renderPage(content);

const all = (pattern, text = page) => [...text.matchAll(pattern)].map((match) => match[1]);

test("the published page and headers match the content; if not, run node tools/build.mjs", () => {
  assert.equal(readFileSync(new URL("index.html", SITE), "utf8"), page);
  assert.equal(readFileSync(new URL("_headers", SITE), "utf8"), headersFile());
});

test("every fact in the content is on the page", () => {
  const shown = page.replaceAll("\u00a0", " ").replaceAll("<wbr>", "");
  const notShownAsWritten = new Set(["completed", "from", "to"]); // dates, which are written out in full
  const check = (value, key) => {
    if (typeof value === "object") for (const [name, item] of Object.entries(value)) check(item, name);
    else if (!notShownAsWritten.has(key)) assert.ok(shown.includes(`${html`${value}`}`), `missing: ${value}`);
  };
  check(content);
});

test("content can never add its own markup", () => {
  const hostile = structuredClone(content);
  hostile.person.name = `<script src="x"></script>`;
  hostile.skills.main.items = [`"><img onerror=alert(1)>`];
  const result = renderPage(hostile);
  assert.ok(!result.includes(`<script src="x">`) && !result.includes("<img onerror"));
});

test("every address on the page is unique, and every link inside it leads somewhere", () => {
  const ids = all(/\sid="([^"]+)"/g);
  assert.deepEqual(ids, [...new Set(ids)]);
  for (const target of all(/href="#([^"]+)"/g)) assert.ok(ids.includes(target), `#${target}`);
});

test("every file the page asks for is in the site folder", () => {
  const asked = [...all(/<(?:link|a)[^>]*\shref="(?!#|https:|mailto:)([^"]+)"/g), ...all(/\ssrc="([^"]+)"/g)];
  assert.ok(asked.length > 10);
  for (const file of asked) assert.ok(existsSync(new URL(file, SITE)), file);
});

test("nothing in the page breaks its own security policy", () => {
  assert.ok(page.includes(`${html`${pagePolicy}`}`));
  assert.deepEqual(all(/<script(?![^>]*\ssrc=)([^>]*)>/g), [], "a script written inside the page");
  assert.deepEqual(all(/(<style|\sstyle=|\son[a-z]+=)/g), [], "a style or handler written inside the page");
  for (const file of all(/\ssrc="([^"]+)"/g)) assert.ok(!/^(https?:|data:|\/\/)/.test(file), file);
});

test("only the files that belong to the site are in the folder that gets published", () => {
  const expected = [".nojekyll", "_headers", "assets", "index.html", cvFile(content.person), "scripts", "styles"];
  assert.deepEqual(readdirSync(SITE).sort(), expected.sort());
});

test("a site address adds the tags that shared links need", () => {
  const online = renderPage({ ...content, siteUrl: "https://example.com/" });
  const offline = renderPage({ ...content, siteUrl: undefined });
  assert.ok(online.includes(`<meta property="og:image" content="https://example.com/assets/share.jpg">`));
  assert.ok(online.includes(`<link rel="canonical" href="https://example.com/">`));
  assert.ok(!offline.includes("og:image") && !offline.includes("canonical"));
});

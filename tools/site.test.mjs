// Checks the finished page and the folder that gets published.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { readContent } from "./content.mjs";
import { cloudBox } from "../site/scripts/ezeekiel/spots.js";
import { cvFile, renderPage } from "./page.mjs";
import { pagePolicy } from "./security.mjs";
import { html, prose } from "./text.mjs";

const SITE = new URL("../site/", import.meta.url);
const content = readContent();
const page = renderPage(content);
const SERVER = content.ezeekiel.server ?? "https://ezeekiel.example.com/";
const pageWithEzeekiel = renderPage({ ...content, ezeekiel: { ...content.ezeekiel, server: SERVER } });

const all = (pattern, text = pageWithEzeekiel) => [...text.matchAll(pattern)].map((match) => match[1]);

test("the published page matches the content; if not, run node tools/build.mjs", () => {
  assert.equal(readFileSync(new URL("index.html", SITE), "utf8"), page);
});

test("every fact in the content is on the page", () => {
  const shown = pageWithEzeekiel.replaceAll("\u00a0", " ").replaceAll("<wbr>", "");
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
  assert.ok(page.includes(`${html`${pagePolicy(content)}`}`));
  assert.deepEqual(all(/<script(?![^>]*\ssrc=)([^>]*)>/g), [], "a script written inside the page");
  assert.deepEqual(all(/(<style|\sstyle=|\son[a-z]+=)/g), [], "a style or handler written inside the page");
  for (const file of all(/\ssrc="([^"]+)"/g)) assert.ok(!/^(https?:|data:|\/\/)/.test(file), file);
});

test("Ezeekiel is on the page only when his server has an address, and the page may talk to nothing else", () => {
  assert.ok(pageWithEzeekiel.includes(`connect-src &#39;self&#39; ${new URL(SERVER).origin} https://formsubmit.co;`));
  for (const part of [`id="ezeekiel"`, `href="#ezeekiel"`, "scripts/ezeekiel/main.js"]) assert.ok(pageWithEzeekiel.includes(part), part);

  for (const ezeekiel of [undefined, { ...content.ezeekiel, server: undefined }]) {
    const without = renderPage({ ...content, ezeekiel });
    assert.ok(!/ezeekiel|connect-src|worker-src/i.test(without));
  }
});

test("Ezeekiel gets everything he needs in one piece", () => {
  const [setup] = all(/ data-setup="([^"]+)"/g).map((text) => JSON.parse(text.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&")));
  const { server, privacy, ...lines } = { ...content.ezeekiel, server: SERVER };
  assert.deepEqual(setup, { server, contact: { email: content.contact.email, cv: cvFile(content.person) }, lines });
});

test("visitors can read what happens to their chats, wherever they can chat", () => {
  const line = `${html`${prose(content.ezeekiel.privacy)}`}`;
  assert.ok(pageWithEzeekiel.includes(line));
  assert.ok(!renderPage({ ...content, ezeekiel: undefined }).includes(line));
});

test("Ezeekiel knows a line for every link in the menu", () => {
  for (const section of all(/<a href="#([^"]+)"/g)) assert.ok(content.ezeekiel.tour[section], section);
});

test("his cloud always stays on the screen", () => {
  const cloud = { width: 340, height: 200 };
  for (const width of [360, 820, 1920]) {
    for (const x of [0, width / 2, width]) {
      const box = cloudBox({ x, y: 600 }, 112, cloud, { width });
      assert.ok(box.left >= 0 && box.right <= width && box.bottom < 600, `${x} of ${width}`);
    }
  }
});

test("no key is in any file that gets published", () => {
  for (const file of readdirSync(SITE, { recursive: true, withFileTypes: true })) {
    if (file.isFile()) assert.ok(!readFileSync(`${file.parentPath}/${file.name}`, "latin1").includes("sk-ant-"), file.name);
  }
});

test("only the files that belong to the site are in the folder that gets published", () => {
  const expected = [".nojekyll", "assets", "index.html", cvFile(content.person), "scripts", "styles"];
  assert.deepEqual(readdirSync(SITE).sort(), expected.sort());
});

test("a site address adds the tags that shared links need", () => {
  const online = renderPage({ ...content, siteUrl: "https://example.com/" });
  const offline = renderPage({ ...content, siteUrl: undefined });
  assert.ok(online.includes(`<meta property="og:image" content="https://example.com/assets/share.jpg">`));
  assert.ok(online.includes(`<link rel="canonical" href="https://example.com/">`));
  assert.ok(!offline.includes("og:image") && !offline.includes("canonical"));
});

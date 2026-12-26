// Checks the finished page and the folder that gets published.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { coursesByDay, readContent, readRecordings } from "./content.mjs";
import * as spots from "../site/scripts/ezeekiel/spots.js";
import { LEGAL_PAGE } from "./frame.mjs";
import { renderLegalPage } from "./legal.mjs";
import { MISSING_PAGE, renderMissingPage } from "./missing.mjs";
import { cvFile, renderPage } from "./page.mjs";
import { PICTURE, notesIn } from "./pictures.mjs";
import { pagePolicy } from "./security.mjs";
import { html, prose, slug } from "./text.mjs";

const SITE = new URL("../site/", import.meta.url);
const { cloudBox } = spots;
const content = readContent();
const recorded = readRecordings();
const page = renderPage(content, { recorded });
const SERVER = content.ezeekiel.server ?? "https://ezeekiel.example.com/";
const pageWithEzeekiel = renderPage({ ...content, ezeekiel: { ...content.ezeekiel, server: SERVER } }, { recorded });
const legalPage = renderLegalPage(content);
const missingPage = renderMissingPage(content);

const all = (pattern, text = pageWithEzeekiel) => [...text.matchAll(pattern)].map((match) => match[1]);
/** The courses as paper lists them: by provider, newest day first. */
const inPapersOrder = (courses) => coursesByDay(courses).flatMap(({ days }) => days.flatMap(({ taken }) => taken));

test("the published pages match the content; if not, run node tools/build.mjs", () => {
  assert.equal(readFileSync(new URL("index.html", SITE), "utf8"), page);
  assert.equal(readFileSync(new URL(LEGAL_PAGE, SITE), "utf8"), legalPage);
  assert.equal(readFileSync(new URL(MISSING_PAGE, SITE), "utf8"), missingPage);
});

test("every fact in the content is on a page", () => {
  const shown = (pageWithEzeekiel + legalPage).replaceAll("\u00a0", " ").replaceAll("<wbr>", "");
  const notShownAsWritten = new Set(["completed", "from", "to", "updated"]); // dates, which are written out in full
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

test("every address on a page is unique, and every link to a place on either page leads there", () => {
  const pages = { "./": pageWithEzeekiel, [LEGAL_PAGE]: legalPage };
  const ids = Object.fromEntries(Object.entries(pages).map(([file, text]) => [file, all(/\sid="([^"]+)"/g, text)]));
  for (const [file, text] of Object.entries(pages)) {
    assert.deepEqual(ids[file], [...new Set(ids[file])]);
    for (const link of all(/href="([^":]*#[^"]+)"/g, text)) {
      const [target, id] = link.split("#");
      assert.ok(ids[target || file]?.includes(id), `${link} on ${file}`);
    }
  }
});

test("every file the pages ask for is in the site folder", () => {
  const text = pageWithEzeekiel + legalPage;
  const asked = [...all(/<(?:link|a)[^>]*\shref="(?!#|https:|mailto:)([^"#]+)/g, text), ...all(/\ssrc="([^"]+)"/g, text)];
  assert.ok(asked.length > 10);
  for (const file of asked) assert.ok(existsSync(new URL(file, SITE)), file);
});

test("every certificate opens: where it can be verified, or else as a picture", () => {
  const pictures = renderPage({ ...content, courses: content.courses.map(({ verify, ...course }) => course) });
  // On paper (styles/print.css) the title is the link that verifies it, so it is in the link too.
  const opens = (shown, label, address, title, onPaper) =>
    assert.ok(shown.includes(`${html`href="${address}" aria-label="${label}: ${title}"><span>${label}</span>${onPaper && html`<span class="paper-only">${title}</span>`}</a>`}`), title);
  for (const { title, badge, verify } of content.courses) {
    if (verify) opens(page, "Verify badge", verify, title, true);
    opens(pictures, "View certificate", `assets/badges/${badge}`, title, false);
  }
});

test("the courses stand once in the ring for the screen, and in their groups for paper", () => {
  const ring = page.match(/<ul class="orbit-list">([\s\S]*?)\n\s*<\/ul>/)?.[1] ?? "";
  const ids = all(/<li id="([^"]+)"/g, ring);
  assert.deepEqual(ids, inPapersOrder(content.courses).map(({ title }) => slug(title)), "every course, in the order paper lists them");
  assert.deepEqual(all(/class="([^"]*)" data-tour="courses"/g, page), ["ledger orbit-ledger"], "Ezeekiel points at the ring");
  for (const { title, badge, verify } of content.courses) {
    const label = verify ? "Verify badge" : "View certificate";
    assert.ok(ring.includes(`${html`href="${verify ?? `assets/badges/${badge}`}" aria-label="${label}: ${title}">${label}</a>`}`), title);
  }
});

test("the ring keeps paper's order when the content lists a course out of its group", () => {
  const [first, ...rest] = content.courses;
  const listed = [...rest, first];
  assert.notDeepEqual(inPapersOrder(listed), listed, "this list is out of paper's order");
  const ring = renderPage({ ...content, courses: listed }, { recorded }).match(/<ul class="orbit-list">([\s\S]*?)\n\s*<\/ul>/)?.[1] ?? "";
  assert.deepEqual(all(/<li id="([^"]+)"/g, ring), inPapersOrder(listed).map(({ title }) => slug(title)));
});

test("a degree he is still studying for says when he expects to finish, on the screen and on paper", () => {
  const studying = { title: "Bachelor of Science", school: "A college", from: 2026, to: 2027, expected: true };
  const one = renderPage({ ...content, education: [studying] }, { recorded });
  assert.match(one, /<p class="when"><time datetime="2026">2026<\/time> to <time datetime="2027">2027<\/time> \(expected\)<\/p>/);
  const done = renderPage({ ...content, education: [{ ...studying, expected: undefined }] }, { recorded });
  assert.doesNotMatch(done, /\(expected\)/);
});

test("each project says what it is, what it was built with, and where its code is", () => {
  const section = /<section class="projects" id="projects"[\s\S]*?<\/section>/.exec(pageWithEzeekiel)?.[0] ?? "";
  for (const { name, year, about, madeWith, code } of content.projects) {
    const shown = [
      html`<h3>${name}</h3>`,
      html`<p class="when"><time datetime="${year}">${year}</time></p>`,
      html`<p class="highlight">${prose(about)}</p>`,
      html`<p class="detail">Built with ${madeWith}.</p>`,
      html`<a class="link" href="${code}" aria-label="See the code: ${name}">See the code</a>`,
    ];
    for (const words of shown) assert.ok(section.includes(`${words}`), `${name}: ${words}`);
  }
});

test("only Ezeekiel's own project opens his chat, and only while he is on the page", () => {
  const meet = (text) => all(/<li class="entry" data-tour="(\w+)">(?:(?!<\/li>)[\s\S])*?<a class="link ask" href="#ezeekiel">Meet him<\/a>/g, text);
  assert.deepEqual(meet(pageWithEzeekiel), ["assistant"]);
  assert.deepEqual(meet(renderPage({ ...content, ezeekiel: undefined })), []);
  assert.deepEqual(all(/<li class="entry" data-tour="(\w+)">/g), content.projects.map(({ assistant }) => (assistant ? "assistant" : "others")), "he points at himself, and at the rest");
});

test("Ezeekiel keeps a project's words in view while he talks about it", () => {
  const kept = all(/<li class="entry" data-tour="\w+">\s*<p class="when">[\s\S]*?<\/p>\s*<div class="what" (data-tour-keep)>/g);
  assert.equal(kept.length, content.projects.length);
});

test("the projects come after the skills they show, in the page and in the menu", () => {
  assert.deepEqual(all(/<section [^>]*id="([^"]+)"/g), ["top", "credentials", "skills", "projects", "about", "contact"]);
  assert.deepEqual(all(/<a href="#([^"]+)"/g), ["credentials", "skills", "projects", "about", "contact"]);
});

test("the name flies into the menu only where the menu has room for it", () => {
  const css = readFileSync(new URL("styles/page.css", SITE), "utf8");
  const hidden = /@media \(max-width: ([\d.]+)rem\) \{\s*\.site-header \.site-name \{ display: none; \}/.exec(css)?.[1];
  const flies = /min-width: ([\d.]+)rem\) and \(min-height/.exec(readFileSync(new URL("scripts/name.js", SITE), "utf8"))?.[1];
  assert.ok(hidden && flies, "both are found");
  assert.equal(Number(flies), Number(hidden) + 0.01);
});

test("every link in the menu has its own light on the water, also in the still picture", () => {
  const links = all(/<a href="#([^"]+)"/g).length;
  const water = readFileSync(new URL("scripts/water.js", SITE), "utf8");
  for (const name of ["LIGHT_AT_REST", "LIGHT_HEIGHT"]) assert.equal(water.match(new RegExp(`${name} = \\[([^\\]]*)\\]`))?.[1].split(",").length, links, name);
  const still = readFileSync(new URL("styles/page.css", SITE), "utf8");
  assert.equal(new Set(all(/var\(--light-(\d+)/g, still)).size, links, "lights in the still picture");
  assert.equal(new Set(all(/--light-(\d+):/g, still)).size, links, "and where they stand on a phone");
});

test("the light shines under the link of the section being read, also while the link before it is still marked", () => {
  const script = readFileSync(new URL("scripts/page.js", SITE), "utf8");
  const placeLight = /const placeLight = \(\) => \{([\s\S]*?)\n    \};/.exec(script)?.[1];
  assert.ok(placeLight, "placeLight is found");
  assert.match(placeLight, /root\.dataset\.reading/);
  assert.doesNotMatch(placeLight, /aria-current/, "two links can be marked for a moment, and the first is not always the one");
});

test("each of Ezeekiel's switches is called by the word on it", () => {
  const switches = [...pageWithEzeekiel.matchAll(/data-sense="\w+"[^>]*\saria-label="([^"]+)"[^>]*>[\s\S]*?<span aria-hidden="true">([^<]+)<\/span>/g)];
  assert.equal(switches.length, 2);
  for (const [, name, word] of switches) assert.ok(name.toLowerCase().startsWith(word.toLowerCase()), `"${name}" for "${word}"`);
});

test("Ezeekiel's voice and sound effects start off, until the visitor switches them on", () => {
  assert.deepEqual(all(/data-sense="(\w+)" aria-pressed="false"/g), ["voice", "sounds"]);
});

test("Ezeekiel keeps the ring's caption and arrows in view while he talks about the courses", () => {
  assert.equal(all(/<div class="orbit-(caption|controls)" data-tour-keep hidden>/g, page).join(), "caption,controls");
});

test("the tour stops the courses low enough for Ezeekiel's cloud above the ring, as far as the screen has room", () => {
  const css = readFileSync(new URL("styles/page.css", SITE), "utf8");
  // The media queries that give the courses their own scroll-margin-top, as [query, value].
  const rules = [...css.matchAll(/@media ([^{]+) \{\s*\.orbit-ledger \{ scroll-margin-top: ([^;]+); \}\s*\}/g)].map(([, query, value]) => [query, value]);
  const holds = (query, [width, height]) => query.split(",").some((either) => [...either.matchAll(/\((min|max)-(width|height): ([\d.]+)rem\)/g)]
    .every(([, end, side, value]) => { const size = side === "width" ? width : height; return end === "min" ? size >= value * 16 : size <= value * 16; }));
  // A value in pixels on a screen this high: rem, viewport heights and clamp().
  const px = (value, [, height]) => Function("clamp", `return ${value.replace(/([\d.]+)rem/g, "($1 * 16)").replace(/([\d.]+)s?vh/g, `($1 * ${height} / 100)`)}`)(
    (low, wanted, high) => Math.max(low, Math.min(wanted, high)));
  const lower = (screen) => rules.filter(([query]) => holds(query, screen)).reduce((most, [, value]) => Math.max(most, px(value, screen)), 0);
  // Measured in a browser: on these the cloud stands over the ring and lands on the badge in front unless it stops lower.
  for (const screen of [[375, 667], [390, 844], [412, 915], [800, 1000], [1024, 768], [1100, 800]])
    assert.ok(lower(screen) >= 160, `at ${screen.join("x")} the courses stop ${lower(screen)}px lower; the cloud needs about 10rem`);
  // At 1024x600 the cloud reaches 422px down. The badge begins 265px below the top of the courses, which stand 88px
  // below the top of the screen plus what they stop lower, and is 133px high: it must begin below the cloud and end on the screen.
  const short = lower([1024, 600]);
  assert.ok(88 + short + 265 >= 422, `at 1024x600 the badge begins at ${88 + short + 265}px, under the cloud that ends at 422px`);
  assert.ok(88 + short + 265 + 133 <= 600, `at 1024x600 the badge ends at ${88 + short + 398}px, past the bottom of the screen`);
  // At 320x568 the cloud reaches 396px down, and the badge (larger than half the ring there) begins 228px below the top
  // of the courses and is 105px high.
  const small = lower([320, 568]);
  assert.ok(88 + small + 228 >= 396, `at 320x568 the badge begins at ${88 + small + 228}px, under the cloud that ends at 396px`);
  assert.ok(88 + small + 228 + 105 <= 568, `at 320x568 the badge ends at ${88 + small + 333}px, past the bottom of the screen`);
  // Too short for the cloud above and the badge below it, or wide enough for the cloud to stand beside the ring.
  for (const screen of [[667, 375], [844, 390], [1200, 800], [1280, 900], [1920, 1080]])
    assert.equal(lower(screen), 0, `at ${screen.join("x")} the courses should stop where every other part does`);
});

test("the ring turns with a script of the site's own", () => {
  assert.ok(page.includes(`<script type="module" src="scripts/orbit.js"></script>`));
});

test("the projects are on the CV too, each in its line for paper", () => {
  const print = readFileSync(new URL("styles/print.css", SITE), "utf8");
  const hidden = [...print.matchAll(/([^{}]+)\{[^}]*display: none/g)].flatMap(([, selectors]) => selectors.split(",").map((selector) => selector.trim()));
  const whole = [".projects", ".project-ledger", ".project-ledger .entries", ".project-ledger .entry", ".project-ledger h3", ".project-ledger .paper-only"];
  assert.deepEqual(hidden.filter((selector) => whole.includes(selector)), []);
  for (const { paper } of content.projects) assert.ok(page.includes(`<p class="paper-only">${html`${prose(paper)}`}`), paper);
});

test("the CV fits on one sheet", () => {
  const pdf = readFileSync(new URL(cvFile(content.person), SITE), "latin1");
  assert.equal(all(/\/Type\s*(\/Page)\b/g, pdf).length, 1);
});

test("nothing in the page breaks its own security policy", () => {
  assert.ok(page.includes(`${html`${pagePolicy(content)}`}`));
  assert.deepEqual(all(/<script(?![^>]*\ssrc=)([^>]*)>/g), [], "a script written inside the page");
  assert.deepEqual(all(/(<style|\sstyle=|\son[a-z]+=)/g), [], "a style or handler written inside the page");
  for (const file of all(/\ssrc="([^"]+)"/g)) assert.ok(!/^(https?:|data:|\/\/)/.test(file), file);
});

test("privacy and terms can be read from the bottom of the page, and that page runs no scripts", () => {
  for (const link of [`href="${LEGAL_PAGE}"`, `href="${LEGAL_PAGE}#terms"`]) assert.ok(page.includes(link), link);
  assert.ok(!/<script|<style|\sstyle=|\son[a-z]+=|connect-src/.test(legalPage));
  assert.ok(legalPage.includes(`${html`${pagePolicy({})}`}`));
  assert.ok(legalPage.includes(`href="mailto:${content.contact.email}"`));
});

test("Ezeekiel is on the page only when his server has an address, and the page may talk to nothing else", () => {
  assert.ok(pageWithEzeekiel.includes(`connect-src &#39;self&#39; ${new URL(SERVER).origin};`));
  for (const part of [`id="ezeekiel"`, `href="#ezeekiel"`, "scripts/ezeekiel/main.js"]) assert.ok(pageWithEzeekiel.includes(part), part);

  for (const ezeekiel of [undefined, { ...content.ezeekiel, server: undefined }]) {
    const without = renderPage({ ...content, ezeekiel });
    assert.ok(!/ezeekiel|connect-src|worker-src/i.test(without));
  }
});

test("Ezeekiel gets everything he needs in one piece", () => {
  const [setup] = all(/ data-setup="([^"]+)"/g).map((text) => JSON.parse(text.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&")));
  const { server, turnstile, ...lines } = { ...content.ezeekiel, server: SERVER };
  assert.deepEqual(setup, { server, turnstile, contact: { email: content.contact.email, cv: cvFile(content.person), privacy: LEGAL_PAGE }, lines, recorded });
  assert.ok(recorded.length, "and the recordings of his voice");
});

test("visitors can read what happens to their chats, wherever they can chat", () => {
  const line = `${html`${prose(content.ezeekiel.privacy)}`}`;
  assert.ok(pageWithEzeekiel.includes(line));
  assert.ok(!renderPage({ ...content, ezeekiel: undefined }).includes(line));
});

test("the chat tells visitors that it is saved, before they ask anything", () => {
  const talk = readFileSync(new URL("scripts/ezeekiel/talk.js", SITE), "utf8");
  assert.match(/open\(opening[^]*?\n  \}/.exec(talk)?.[0] ?? "", /note: this\.#privacy\(\)/);
  assert.match(/#startMessage\(found[^]*?\n  \}/.exec(talk)?.[0] ?? "", /this\.#privacy\(\)/, "also when a visitor only leaves a message");
});

test("visitors learn their rights, where to complain, and how long Anthropic may keep a chat", () => {
  const words = content.legal.privacy.map(({ words }) => words).join(" ");
  for (const part of ["see, correct or delete", "object", "National Privacy Commission", "privacy.gov.ph", "up to 2 years"]) assert.ok(words.includes(part), part);
});

test("an address that leads nowhere shows the site's own page, which works from any depth and leads home", () => {
  const root = new URL(content.siteUrl).pathname;
  for (const link of all(/\s(?:href|src)="([^"]+)"/g, missingPage)) assert.ok(link.startsWith(root) || /^(https:|mailto:|#)/.test(link), link);
  assert.ok(missingPage.includes(`href="${root}"`), "a link home");
  assert.ok(missingPage.includes(`${html`${pagePolicy({})}`}`));
  assert.ok(!/<script|<style|\sstyle=|\son[a-z]+=/.test(missingPage));
});

test("Ezeekiel's tour has a stop for every link in the menu, and nothing else", () => {
  assert.deepEqual(Object.keys(content.ezeekiel.tour.stops).sort(), all(/<a href="#([^"]+)"/g).sort());
});

test("on his tour he only points at parts of the page that are there, in the section he is showing", () => {
  for (const [stop, { steps }] of Object.entries(content.ezeekiel.tour.stops)) {
    const section = new RegExp(`<section [^>]*id="${stop}"[\\s\\S]*?</section>`).exec(page)?.[0];
    assert.ok(section, stop);
    for (const { at } of steps) if (at) assert.ok(section.includes(`data-tour="${at}"`), `${stop}: ${at}`);
    assert.ok(steps[0].at, `${stop} begins somewhere`);
  }
});

test("whatever brings the visitor here, the tour shows every stop once", () => {
  const stops = Object.keys(content.ezeekiel.tour.stops).sort();
  for (const { label, order } of content.ezeekiel.tour.interests) assert.deepEqual([...order].sort(), stops, label);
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

test("his cloud is a square box, with one small point down to his head", () => {
  const cloud = /<div class="cloud">[\s\S]*?<div class="cloud-words"/.exec(page)?.[0] ?? "";
  assert.ok(cloud, "the cloud is on the page");
  assert.doesNotMatch(cloud, /<svg/, "no drawn outline");
  assert.doesNotMatch(readFileSync(new URL("scripts/ezeekiel/cloud.js", SITE), "utf8"), /function outline|setAttribute\("d"/, "nothing draws bumps");
  const css = readFileSync(new URL("styles/page.css", SITE), "utf8");
  const box = /\n\.cloud \{([^}]+)\}/.exec(css)?.[1] ?? "";
  assert.match(box, /background: var\(--cloud\);/);
  const corner = /border-radius: ([\d.]+)rem;/.exec(box);
  assert.ok(corner && +corner[1] <= 0.75, `square, with corners rounded no more than 0.75rem: ${corner?.[1]}`);
  assert.match(css, /\.cloud::before \{[^}]*rotate: 45deg;/, "the point");
  assert.doesNotMatch(css, /\.cloud::after/, "no second puff");
  const { TAIL } = spots;
  assert.ok(TAIL > 0 && TAIL < 26, `the point needs less room above his head than the puffs did: ${TAIL}px`);
  assert.match(css, new RegExp(`bottom: calc\\(var\\(--head, 3rem\\) \\+ ${TAIL}px\\);`), "the styles leave the same room as spots.js");
});

test("no key is in any file that gets published", () => {
  for (const file of readdirSync(SITE, { recursive: true, withFileTypes: true })) {
    if (file.isFile()) assert.ok(!readFileSync(`${file.parentPath}/${file.name}`, "latin1").includes("sk-ant-"), file.name);
  }
});

test("no picture on the site carries hidden notes: the build takes them out", () => {
  const pictures = readdirSync(SITE, { recursive: true, withFileTypes: true }).filter((file) => file.isFile() && PICTURE.test(file.name));
  assert.ok(pictures.length > 15);
  for (const file of pictures) assert.deepEqual(notesIn(readFileSync(`${file.parentPath}/${file.name}`)), [], file.name);
});

test("his LinkedIn stands beside his GitHub, on the page and on paper", () => {
  const linkedIn = content.contact.profiles.find(({ name }) => name === "LinkedIn");
  assert.match(linkedIn?.url ?? "", /^https:\/\/www\.linkedin\.com\/in\/[\w-]+$/);
  assert.equal(all(/<a[^>]* href="(https:\/\/www\.linkedin\.com\/[^"]+)"/g, page).length, 2, "the contact links and the CV's heading");
  assert.ok(page.includes(`>${linkedIn.url.replace("https://www.", "")}</a>`), "paper shows the short address");
});

test("only the files that belong to the site are in the folder that gets published", () => {
  const expected = [".nojekyll", "assets", "index.html", LEGAL_PAGE, MISSING_PAGE, cvFile(content.person), "scripts", "styles"];
  assert.deepEqual(readdirSync(SITE).sort(), expected.sort());
});

test("a site address adds the tags that shared links need", () => {
  const online = renderPage({ ...content, siteUrl: "https://example.com/" });
  const offline = renderPage({ ...content, siteUrl: undefined });
  assert.ok(online.includes(`<meta property="og:image" content="https://example.com/assets/share.jpg">`));
  assert.ok(online.includes(`<link rel="canonical" href="https://example.com/">`));
  assert.ok(!offline.includes("og:image") && !offline.includes("canonical"));
});

test("motion that starts by itself stops when the device asks for less motion, and the page needs no button for it", () => {
  assert.doesNotMatch(page, /class="motion"|Pause motion/, "no pause button");
  assert.match(page, /<script type="module" src="scripts\/motion\.js"><\/script>/);
  const read = (file) => readFileSync(new URL(`scripts/${file}`, SITE), "utf8");
  const motion = read("motion.js");
  assert.match(motion, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)/, "the device decides (tools/motion.test.mjs)");
  assert.doesNotMatch(motion, /sessionStorage|querySelector/, "nothing kept, nothing to click");
  for (const file of ["water.js", "air.js", "sea.js", "rise.js", "orbit.js", "ezeekiel/main.js"]) {
    assert.match(read(file), /\{ [^}]*\bcalm\b[^}]*\} (?:from|= await import\() ?"(?:\.|\.\.)\/motion\.js"/, `${file} asks motion.js`);
    assert.doesNotMatch(read(file), /matchMedia\("\(prefers-reduced-motion: reduce\)"\)|askedForLess/, `${file} asks motion.js, and only that`);
  }
  for (const file of ["water.js", "air.js", "sea.js", "rise.js"]) assert.match(page, new RegExp(`<script type="module" src="scripts/${file.replace(".", "\\.")}"></script>`), `${file} is a module`);
  assert.match(page, /<canvas class="sea" aria-hidden="true"><\/canvas>/);
  assert.match(readFileSync(new URL("styles/print.css", SITE), "utf8"), /\.sea\b[^}]*display: none/, "no water on paper");
  const css = readFileSync(new URL("styles/page.css", SITE), "utf8");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ transition: none !important; animation: none !important; \} \}/, "CSS motion stops too");
  assert.doesNotMatch(css, /\.still\b(?!-water)|\.motion\b/, "no styles left for the button");
  assert.doesNotMatch(readFileSync(new URL("styles/print.css", SITE), "utf8"), /\.motion\b/);
  assert.ok(!content.legal.privacy.some(({ words }) => /paused the motion/.test(words)), "the privacy page doesn't speak of a pause");
});

test("under water the menu's shade takes the water's colour, so it leaves no dark band", () => {
  const css = readFileSync(new URL("styles/page.css", SITE), "utf8");
  assert.match(css, /\.site-header::before \{[^}]*background: var\(--water-top, var\(--night\)\)/);
});

test("a block of text that waits to rise is hidden only by the script, never on paper, and never the courses ring", () => {
  const rise = readFileSync(new URL("scripts/rise.js", SITE), "utf8");
  assert.doesNotMatch(page, /data-rise/, "the built page hides nothing");
  assert.match(rise, /\.orbit/, "the ring and what holds it never rise");
  assert.match(readFileSync(new URL("styles/print.css", SITE), "utf8"), /\[data-rise\][^}]*opacity: 1 !important/);
});

test("Turnstile is let in from Cloudflare only where Ezeekiel uses it, and the privacy page says what it does", () => {
  const TURNSTILE = "https://challenges.cloudflare.com";
  assert.ok(content.ezeekiel.turnstile, "the site key is in the content");
  const policy = pagePolicy(content);
  assert.match(policy, new RegExp(`script-src 'self' ${TURNSTILE}(;|$)`));
  assert.match(policy, new RegExp(`frame-src ${TURNSTILE}(;|$)`));
  for (const without of [{}, { ezeekiel: { ...content.ezeekiel, turnstile: undefined } }]) assert.doesNotMatch(pagePolicy(without), /challenges/);
  // Turnstile loads its own script again when the copy a browser kept is out of date, by a plain address: only a policy
  // named "default" sees that, and main.js makes one that lets in nothing but Turnstile's script
  assert.match(policy, /trusted-types ezeekiel default(;|$)/);
  assert.match(pagePolicy({ ezeekiel: { ...content.ezeekiel, turnstile: undefined } }), /trusted-types ezeekiel(;|$)/);
  assert.match(pagePolicy({}), /trusted-types 'none'(;|$)/);
  const main = readFileSync(new URL("scripts/ezeekiel/main.js", SITE), "utf8");
  assert.match(main, /if \(turnstile\) letTurnstileReload\(globalThis\.trustedTypes\);/);
  const [setup] = all(/ data-setup="([^"]+)"/g).map((text) => JSON.parse(text.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&")));
  assert.equal(setup.turnstile, content.ezeekiel.turnstile);
  assert.ok(!("turnstile" in setup.lines), "it is not one of his lines");
  const human = readFileSync(new URL("scripts/ezeekiel/human.js", SITE), "utf8");
  assert.ok(human.includes(`"${TURNSTILE}/turnstile/v0/api.js?render=explicit"`), "loaded only when he first needs his server");
  assert.ok(content.legal.privacy.some(({ words }) => words.includes("Cloudflare Turnstile")));
  assert.ok(legalPage.includes("Cloudflare Turnstile"));
});

// Checks the finished page and the folder that gets published.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";
import { coursesByDay, readContent } from "./content.mjs";
import { LEGAL_PAGE } from "./frame.mjs";
import { renderLegalPage } from "./legal.mjs";
import { MISSING_PAGE, renderMissingPage } from "./missing.mjs";
import { cvFile, renderPage } from "./page.mjs";
import { PICTURE, notesIn } from "./pictures.mjs";
import { pagePolicy } from "./security.mjs";
import { html, prose, slug } from "./text.mjs";

const SITE = new URL("../site/", import.meta.url);
const content = readContent();
const page = renderPage(content);
const SERVER = content.ezeekiel.server ?? "https://ezeekiel.example.com/";
const pageWithEzeekiel = renderPage({ ...content, ezeekiel: { ...content.ezeekiel, server: SERVER } });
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
  for (const { title, badge, verify } of content.courses) {
    const label = verify ? "Verify badge" : "View certificate";
    assert.ok(ring.includes(`${html`href="${verify ?? `assets/badges/${badge}`}" aria-label="${label}: ${title}">${label}</a>`}`), title);
  }
});

test("the ring keeps paper's order when the content lists a course out of its group", () => {
  const [first, ...rest] = content.courses;
  const listed = [...rest, first];
  assert.notDeepEqual(inPapersOrder(listed), listed, "this list is out of paper's order");
  const ring = renderPage({ ...content, courses: listed }).match(/<ul class="orbit-list">([\s\S]*?)\n\s*<\/ul>/)?.[1] ?? "";
  assert.deepEqual(all(/<li id="([^"]+)"/g, ring), inPapersOrder(listed).map(({ title }) => slug(title)));
});

test("a degree he is still studying for says when he expects to finish, on the screen and on paper", () => {
  const studying = { title: "Bachelor of Science", school: "A college", from: 2026, to: 2027, expected: true };
  const one = renderPage({ ...content, education: [studying] });
  assert.match(one, /<p class="when"><time datetime="2026">2026<\/time> to <time datetime="2027">2027<\/time> \(expected\)<\/p>/);
  const done = renderPage({ ...content, education: [{ ...studying, expected: undefined }] });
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
  const meet = (text) => all(/<h3>([^<]+)<\/h3>(?:(?!<\/li>)[\s\S])*?<a class="link ask" href="#ezeekiel">Chat with him<\/a>/g, text);
  assert.deepEqual(meet(pageWithEzeekiel), content.projects.filter(({ assistant }) => assistant).map(({ name }) => name));
  assert.deepEqual(meet(renderPage({ ...content, ezeekiel: undefined })), []);
});

test("the projects come after the skills they show, in the page and in the menu", () => {
  assert.deepEqual(all(/<section [^>]*id="([^"]+)"/g), ["top", "credentials", "skills", "projects", "about", "contact"]);
  assert.deepEqual(all(/<a href="#([^"]+)"/g), ["credentials", "skills", "projects", "about", "contact"]);
});

test("the name stands still: in the opening, in the menu and in the water", () => {
  assert.ok(!existsSync(new URL("scripts/name.js", SITE)) && !page.includes("scripts/name.js"));
  const css = readFileSync(new URL("styles/page.css", SITE), "utf8");
  assert.doesNotMatch(css, /name-flight|name-lifted|data-name/);
  for (const [, rule] of css.matchAll(/\.site-name \{([^}]*)\}/g)) assert.doesNotMatch(rule, /transition|animation/);
  assert.doesNotMatch(readFileSync(new URL("scripts/water.js", SITE), "utf8"), /name-lift|"ripple"/);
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
  assert.ok(pageWithEzeekiel.includes(`connect-src ${new URL(SERVER).origin};`));
  assert.doesNotMatch(pageWithEzeekiel, /worker-src|connect-src[^;]*self/, "only his server is asked, and nothing runs beside the page");
  for (const part of [`id="ezeekiel"`, `href="#ezeekiel"`, "scripts/ezeekiel/main.js"]) assert.ok(pageWithEzeekiel.includes(part), part);

  for (const ezeekiel of [undefined, { ...content.ezeekiel, server: undefined }]) {
    const without = renderPage({ ...content, ezeekiel });
    assert.ok(!/ezeekiel|connect-src|worker-src/i.test(without));
  }
});

test("Ezeekiel gets everything he needs in one piece", () => {
  const [setup] = all(/ data-setup="([^"]+)"/g).map((text) => JSON.parse(text.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&")));
  const { server, turnstile, invitation, ...lines } = { ...content.ezeekiel, server: SERVER };
  assert.deepEqual(setup, { server, turnstile, contact: { email: content.contact.email, cv: cvFile(content.person), privacy: LEGAL_PAGE }, lines });
});

test("visitors can read what happens to their chats, wherever they can chat", () => {
  const line = `${html`${prose(content.ezeekiel.privacy)}`}`;
  assert.ok(pageWithEzeekiel.includes(line));
  assert.ok(!renderPage({ ...content, ezeekiel: undefined }).includes(line));
});

test("Ezeekiel greets the visitor, below a line in the heading that invites questions and feedback", () => {
  assert.equal(content.ezeekiel.opening, "Hello there! How may I help you?");
  assert.equal(content.ezeekiel.invitation, "Ask me anything, or give me your feedback.");
  const [head] = all(/(<header class="panel-head">[\s\S]*?<\/header>)/g);
  assert.ok(head.includes(`<p class="invitation">${content.ezeekiel.invitation}</p>`), "it stays in view while the messages scroll");
});

test("the chat says that it is saved before a visitor gives a name or address", () => {
  const talk = readFileSync(new URL("scripts/ezeekiel/talk.js", SITE), "utf8");
  const part = (pattern) => pattern.exec(talk)?.[0] ?? assert.fail(`${pattern}`);
  assert.doesNotMatch(part(/\n  open\(\)[^]*?\n  \}/), /note/);
  assert.match(part(/#startMessage\(found[^]*?\n  \}/), /this\.#privacy\(\)/);
});

test("Ezeekiel's picture stands in the window's heading, on his button, and beside everything he says", () => {
  assert.match(pageWithEzeekiel, /<header class="panel-head">\s*<img class="avatar" src="assets\/ezeekiel\.webp" width="192" height="192" alt="">/);
  assert.ok(statSync(new URL("assets/ezeekiel.webp", SITE)).size < 20_000, "small enough to come with every page");
  assert.match(readFileSync(new URL("scripts/ezeekiel/panel.js", SITE), "utf8"), /\.avatar"\)\.cloneNode\(true\)/);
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

test("Ezeekiel is a round button with his picture and a speech bubble that stands still, and opens the chat", () => {
  const [launcher] = all(/(<button class="launcher"[\s\S]*?<\/button>)/g);
  assert.match(launcher, /type="button" aria-label="Chat with Ezeekiel" aria-expanded="false" aria-controls="chat"/);
  assert.match(launcher, /<img src="assets\/ezeekiel\.webp" width="192" height="192" alt="">/);
  assert.equal(all(/(<path )/g, launcher).length, 1, "one bubble");
  assert.match(pageWithEzeekiel, /<div class="panel" id="chat" [^>]*hidden>/, "closed until somebody opens it");
  const css = readFileSync(new URL("styles/page.css", SITE), "utf8");
  const rules = [...css.matchAll(/([^{}]*\.launcher[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length);
  for (const [, selector, rule] of rules) assert.doesNotMatch(rule, /transition|animation|transform|translate|scale|rotate/, selector.trim());
});

test("of the robot only a still picture is left: no 3D body, voice, sounds, sparks or tour", () => {
  assert.deepEqual(readdirSync(new URL("scripts/ezeekiel/", SITE)).sort(), ["human.js", "main.js", "panel.js", "talk.js", "words.js"]);
  assert.ok(!existsSync(new URL("assets/ezeekiel", SITE)));
  assert.doesNotMatch(pageWithEzeekiel, /data-tour|data-sense|class="sparks/);
  for (const words of [JSON.stringify(content.legal), JSON.stringify(content.projects), JSON.stringify(content.ezeekiel)]) assert.doesNotMatch(words, /\btour\b|\bvoice\b|\bsounds\b|\bflew\b|\brobot\b/i);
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
  for (const file of ["water.js", "air.js", "sea.js", "rise.js", "orbit.js"]) {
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
  assert.match(pagePolicy({ ezeekiel: { ...content.ezeekiel, turnstile: undefined } }), /trusted-types 'none'(;|$)/);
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

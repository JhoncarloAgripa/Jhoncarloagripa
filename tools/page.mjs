// Turns the checked content into the finished page.

import { coursesByDay } from "./content.mjs";
import { pagePolicy } from "./security.mjs";
import { html, longDate, period, prose, slug } from "./text.mjs";

/** The file name visitors see when they download the CV. */
export const cvFile = ({ name }) => `${name.replace(/\s+/g, "-")}-CV.pdf`;

// Every section has one link in the menu, and every link has one light on the water (scripts/water.js).
const SECTIONS = ["Credentials", "Skills", "About", "Contact"];

const time = (value, words = longDate(value)) => html`<time datetime="${value}">${words}</time>`;

const dates = ({ from, to }) => {
  const [start, end] = period(from, to);
  return html`${time(from, start)} to ${time(to, end)}`;
};

const head = ({ person, siteUrl, ezeekiel }) => html`
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${pagePolicy({ ezeekiel })}">
  <meta name="referrer" content="no-referrer">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#020806">
  <title>${person.name} | Portfolio</title>
  <meta name="description" content="${person.summary}">
  <meta property="og:type" content="profile">
  <meta property="og:title" content="${person.name}">
  <meta property="og:description" content="${person.summary}">
  ${siteUrl && html`<link rel="canonical" href="${siteUrl}">
  <meta property="og:url" content="${siteUrl}">
  <meta property="og:image" content="${new URL("assets/share.jpg", siteUrl).href}">
  <meta name="twitter:card" content="summary_large_image">`}
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
  <link rel="preload" href="assets/fonts/commissioner.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="styles/base.css">
  <link rel="stylesheet" href="styles/page.css">
  <link rel="stylesheet" href="styles/print.css" media="print">
  <script src="scripts/page.js" defer></script>
  <script src="scripts/water.js" defer></script>
  ${ezeekiel && html`<script type="module" src="scripts/ezeekiel/main.js"></script>`}`;

const header = ({ person }) => html`
  <header class="site-header">
    <a class="site-name" href="#top">${person.name}</a>
    <nav aria-label="Main">
      ${SECTIONS.map((name) => html`<a href="#${slug(name)}">${name}</a>
      `)}
    </nav>
  </header>`;

const opening = ({ person, contact, ezeekiel }) => html`
    <section class="shore opening" id="top">
      <canvas class="water" aria-hidden="true"></canvas>
      <div class="standing">
        <h1 data-on-water>${person.name.split(" ").map((word) => html`<span>${word}</span> `)}</h1>
      </div>
      <div class="shallows">
        <p class="lead">${prose(person.lead)}</p>
        <div class="actions">
          <a class="link" href="#credentials">See my experience</a>
          <a class="link" href="${cvFile(person)}" download>Download CV</a>
          ${ezeekiel && html`<a class="link ask" href="#ezeekiel">Ask Ezeekiel</a>`}
          <a class="button" href="mailto:${contact.email}">Email me</a>
        </div>
      </div>
      <p class="paper-only">
        <a href="mailto:${contact.email}">${contact.email}</a>
        ${contact.profiles.map(({ url }) => html`<a href="${url}">${url.replace("https://", "")}</a>
        `)}
      </p>
    </section>`;

const experience = (jobs) => html`
      <div class="ledger">
        <h3>Experience</h3>
        <ul class="entries">
          ${jobs.map((job) => html`<li class="entry" id="${slug(job.title)}">
            <p class="when">${dates(job)}</p>
            <div class="what">
              <h4>${job.title}</h4>
              <p class="detail">${job.place}</p>
              <p class="highlight">${prose(job.highlight)}</p>
              <ul class="duties">
                ${job.duties.map((duty) => html`<li>${duty}</li>
                `)}
              </ul>
            </div>
          </li>`)}
        </ul>
      </div>`;

const course = ({ title, badge, verify }) => html`<li id="${slug(title)}">
                <img src="assets/badges/${badge}" width="720" height="491" alt="" loading="lazy" decoding="async">
                <h4>${title}</h4>
                <a class="link" href="${verify}" aria-label="Verify badge: ${title}">Verify badge</a>
              </li>
              `;

// One ledger for each provider, newest first, with courses finished on the same day under one date.
const courses = (list) =>
  coursesByDay(list).map(({ provider, days }) => html`
      <div class="ledger course-ledger">
        <h3>${provider} courses</h3>
        <ul class="entries">
          ${days.map(({ completed, taken }) => html`<li class="entry">
            <p class="when">${time(completed)}</p>
            <ul class="what courses">
              ${taken.map(course)}
            </ul>
          </li>
          `)}
        </ul>
      </div>`);

const education = (schools) => html`
      <div class="ledger">
        <h3>Education</h3>
        <ul class="entries">
          ${schools.map((entry) => html`<li class="entry" id="${slug(entry.title)}">
            <p class="when">${dates(entry)}</p>
            <div class="what">
              <h4>${entry.title}</h4>
              <p class="detail">${entry.school}${entry.detail && ` ${entry.detail}`}</p>
            </div>
          </li>
          `)}
        </ul>
      </div>`;

const credentials = (content) => html`
    <section class="credentials" id="credentials" aria-labelledby="credentials-title">
      <h2 id="credentials-title">Credentials</h2>
      ${experience(content.experience)}
      ${courses(content.courses)}
      ${education(content.education)}
    </section>`;

const skillGroup = (kind) => ({ name, items }) => html`<div class="ledger ${kind}">
        <h3>${name}</h3>
        <ul>
          ${items.map((item) => html`<li>${item}</li>
          `)}
        </ul>
      </div>
      `;

const skills = ({ skills: { main, others } }) => html`
    <section class="skills" id="skills" aria-labelledby="skills-title">
      <h2 id="skills-title">Skills</h2>
      ${skillGroup("main-skill")(main)}
      ${others.map(skillGroup("other-skill"))}
    </section>`;

const about = ({ person }) => html`
    <section class="about" id="about" aria-labelledby="about-title">
      <h2 class="visually-hidden" id="about-title">About</h2>
      <p class="statement">${prose(person.statement)}</p>
      <div class="portrait"><img src="assets/portrait.webp" width="800" height="943" alt="${person.portraitDescription}" loading="lazy" decoding="async"></div>
      <div class="background">
        <p>${prose(person.background)}</p>
        <dl class="facts">
          <dt>Based in</dt><dd>${person.basedIn}</dd>
          <dt>Open to</dt><dd>${person.openTo}</dd>
          <dt>Languages</dt><dd>${person.languages}</dd>
        </dl>
      </div>
    </section>`;

const contactSection = ({ person, contact, ezeekiel }) => {
  const [mailbox, host] = contact.email.split("@");
  return html`
    <section class="shore contact" id="contact" aria-labelledby="contact-title">
      <div class="standing">
        <h2 id="contact-title">${contact.invitation}</h2>
        <p>${contact.note}</p>
        <a class="email" id="email" href="mailto:${contact.email}" data-on-water>${mailbox}<wbr>@${host}</a>
      </div>
      <div class="shallows">
        <p class="copy-status" role="status"></p>
        <div class="actions">
          ${contact.profiles.map(({ name, url }) => html`<a class="link" href="${url}" rel="me">${name}</a>
          `)}
          <a class="link" href="${cvFile(person)}" download>Download CV</a>
          <button class="button" type="button" id="copy-email" hidden><span>Copy email</span><span aria-hidden="true">Email copied</span></button>
        </div>
        ${ezeekiel && html`<p class="privacy">${prose(ezeekiel.privacy)}</p>`}
      </div>
    </section>`;
};

// The assistant who flies over the page. He stays hidden until scripts/ezeekiel/main.js brings him to life.
const assistant = ({ person, contact, ezeekiel: { server, privacy, ...lines } }) => {
  const setup = { server, contact: { email: contact.email, cv: cvFile(person) }, lines };
  return html`
  <aside class="ezeekiel" id="ezeekiel" aria-label="Ezeekiel, virtual assistant" data-setup="${JSON.stringify(setup)}" hidden>
    <div class="cloud">
      <svg aria-hidden="true"><path /></svg>
      <button class="close" type="button" aria-label="Close"></button>
      <div class="cloud-words" role="group" aria-label="What Ezeekiel says" tabindex="0"></div>
      <div class="cloud-buttons"></div>
    </div>
    <div class="body">
      <img src="assets/ezeekiel/ezeekiel.webp" width="480" height="480" alt="" decoding="async">
      <canvas aria-hidden="true"></canvas>
      <button type="button" aria-label="Talk to Ezeekiel" aria-expanded="false"></button>
    </div>
    <form>
      <input type="text" enterkeyhint="send" spellcheck="true">
      <textarea rows="2" hidden></textarea>
      <button class="button" type="submit">Ask</button>
    </form>
    <p class="visually-hidden" role="status"></p>
  </aside>`;
};

const renderDocument = (content) =>
  `${html`<!DOCTYPE html>
<!-- Made by tools/build.mjs. To change the words, edit content/portfolio.json and build again. -->
<html lang="en">
<head>${head(content)}
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  ${header(content)}

  <main id="main" tabindex="-1">
    ${opening(content)}
    ${credentials(content)}
    ${skills(content)}
    ${about(content)}
    ${contactSection(content)}
  </main>
  ${content.ezeekiel && assistant(content)}
</body>
</html>
`}`.replace(/\n\s*\n/g, "\n");

/** Ezeekiel is on the page only when his server has an address, so visitors never meet a chat that can't answer. */
export const renderPage = ({ ezeekiel, ...content }) => renderDocument({ ...content, ezeekiel: ezeekiel?.server && ezeekiel });

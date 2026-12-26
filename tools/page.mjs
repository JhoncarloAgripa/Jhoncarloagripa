// Turns the checked content into the portfolio page.

import { coursesByDay } from "./content.mjs";
import { LEGAL_PAGE, renderDocument } from "./frame.mjs";
import { pagePolicy } from "./security.mjs";
import { html, longDate, period, prose, slug } from "./text.mjs";

/** The file name visitors see when they download the CV. */
export const cvFile = ({ name }) => `${name.replace(/\s+/g, "-")}-CV.pdf`;

const time = (value, words = longDate(value)) => html`<time datetime="${value}">${words}</time>`;

const dates = ({ from, to, expected }) => {
  const [start, end] = period(from, to);
  return html`${time(from, start)} to ${time(to, end)}${expected ? " (expected)" : ""}`;
};

// What only the portfolio has in its head: how it looks when somebody shares it, and its scripts.
const sharing = ({ person, siteUrl }) => html`
  <meta property="og:type" content="profile">
  <meta property="og:title" content="${person.name}">
  <meta property="og:description" content="${person.summary}">
  ${siteUrl && html`<link rel="canonical" href="${siteUrl}">
  <meta property="og:url" content="${siteUrl}">
  <meta property="og:image" content="${new URL("assets/share.jpg", siteUrl).href}">
  <meta name="twitter:card" content="summary_large_image">`}`;

const scripts = ({ ezeekiel }) => html`
  <script src="scripts/page.js" defer></script>
  <script type="module" src="scripts/motion.js"></script>
  <script type="module" src="scripts/water.js"></script>
  <script type="module" src="scripts/air.js"></script>
  <script type="module" src="scripts/sea.js"></script>
  <script type="module" src="scripts/rise.js"></script>
  <script type="module" src="scripts/orbit.js"></script>
  ${ezeekiel && html`<script type="module" src="scripts/ezeekiel/main.js"></script>`}`;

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
        ${contact.profiles.map(({ url }) => html`<a href="${url}">${url.replace(/^https:\/\/(?:www\.)?/, "")}</a>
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

// Without an address where it can be verified, a certificate opens its own picture.
const proof = ({ title, badge, verify }) => {
  const label = verify ? "Verify badge" : "View certificate";
  return { label, href: verify ?? `assets/badges/${badge}`, name: `${label}: ${title}` };
};

const badgePicture = (badge) => html`<img src="assets/badges/${badge}" width="720" height="491" alt="" loading="lazy" decoding="async">`;

// On the screen all the courses stand in one list, in the order paper lists them, which scripts/orbit.js turns into
// a ring. The empty caption and arrows below it are for that ring: they stay hidden without the script.
const orbit = (list) => html`
      <div class="ledger orbit-ledger">
        <h3>Courses</h3>
        <div class="orbit">
          <ul class="orbit-list">
            ${coursesByDay(list).flatMap(({ days }) => days.flatMap(({ taken }) => taken)).map((course) => {
              const { label, href, name } = proof(course);
              return html`<li id="${slug(course.title)}">
              ${badgePicture(course.badge)}
              <h4>${course.title}</h4>
              <p class="when">${course.provider}, ${time(course.completed)}</p>
              <a class="link" href="${href}" aria-label="${name}">${label}</a>
            </li>
            `;
            })}
          </ul>
        </div>
        <div class="orbit-caption" hidden><p class="when"></p><p class="orbit-title"></p><a class="link"></a></div>
        <div class="orbit-controls" hidden>
          <button class="orbit-prev" type="button" aria-label="Previous course"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
          <span class="orbit-count"></span>
          <span class="orbit-progress"><i></i></span>
          <button class="orbit-next" type="button" aria-label="Next course"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
        </div>
      </div>`;

// On paper the title is the link that verifies it (styles/print.css), so it is in the link too.
const course = (taken) => {
  const { label, href, name } = proof(taken);
  return html`<li>
                ${badgePicture(taken.badge)}
                <h4>${taken.title}</h4>
                <a class="link" href="${href}" aria-label="${name}"><span>${label}</span>${taken.verify && html`<span class="paper-only">${taken.title}</span>`}</a>
              </li>
              `;
};

// For paper: one ledger for each provider, newest first, with courses finished on the same day under one date.
const courses = (list) =>
  coursesByDay(list).map(({ provider, days }) => html`
      <div class="ledger course-ledger">
        <h3>${provider} ${days.flatMap(({ taken }) => taken).length > 1 ? "courses" : "course"}</h3>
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
              ${entry.diploma && html`<div class="diploma">
                <img src="assets/badges/${entry.diploma}" width="1400" height="1066" alt="" loading="lazy" decoding="async">
                <a class="link" href="assets/badges/${entry.diploma}">View diploma</a>
              </div>`}
            </div>
          </li>
          `)}
        </ul>
      </div>`;

const credentials = (content) => html`
    <section class="credentials" id="credentials" aria-labelledby="credentials-title">
      <h2 id="credentials-title">Credentials</h2>
      ${experience(content.experience)}
      ${orbit(content.courses)}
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

// Each project has the year on the left and what it is on the right, like Experience. The one that is Ezeekiel himself
// is shown only while he is on the page, and opens his chat (scripts/ezeekiel/main.js). Paper has its own shorter line,
// with what it was built with.
const projects = ({ projects: list, ezeekiel }) => html`
    <section class="projects" id="projects" aria-labelledby="projects-title">
      <h2 id="projects-title">Projects</h2>
      <div class="ledger project-ledger">
        <ul class="entries">
          ${list.filter(({ assistant }) => !assistant || ezeekiel).map(({ name, year, about, madeWith, paper, code, assistant }) => html`<li class="entry">
            <p class="when">${time(year, `${year}`)}</p>
            <div class="what">
              <h3>${name}</h3>
              <p class="highlight">${prose(about)}</p>
              <p class="paper-only">${prose(paper)} <span class="made-with">Built with ${madeWith}.</span></p>
              <p class="detail">Built with ${madeWith}.</p>
              <p class="project-links">
                ${assistant && html`<a class="link ask" href="#ezeekiel">Chat with him</a>`}
                <a class="link" href="${code}" aria-label="See the code: ${name}">See the code</a>
              </p>
            </div>
          </li>
          `)}
        </ul>
      </div>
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

const contactSection = ({ person, contact, legal, ezeekiel }) => {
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
        <footer class="small-print">
          ${ezeekiel && html`<p class="chats">${prose(ezeekiel.privacy)}</p>`}
          <p>© ${legal.updated.slice(0, 4)} ${person.name}</p>
          <nav aria-label="Privacy and terms">
            <a class="link" href="${LEGAL_PAGE}">Privacy</a>
            <a class="link" href="${LEGAL_PAGE}#terms">Terms</a>
          </nav>
        </footer>
      </div>
    </section>`;
};

// The assistant: a round button in the corner, and the chat window it opens. Both stay hidden until
// scripts/ezeekiel/main.js runs, as neither works without scripts.
const assistant = ({ person, contact, ezeekiel: { server, turnstile, ...lines } }) => {
  const setup = { server, turnstile, contact: { email: contact.email, cv: cvFile(person), privacy: LEGAL_PAGE }, lines };
  return html`
  <aside class="ezeekiel" id="ezeekiel" aria-label="Ezeekiel, AI assistant" data-setup="${JSON.stringify(setup)}" hidden>
    <div class="panel" id="chat" role="dialog" aria-label="Chat with Ezeekiel" tabindex="-1" hidden>
      <header class="panel-head">
        <span class="avatar" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M15.7 9a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 0 1 7.4 0ZM4.8 21c0-4.4 3.2-6.8 7.2-6.8s7.2 2.4 7.2 6.8Z" /></svg></span>
        <p><strong>Ezeekiel</strong> AI assistant</p>
        <button class="close" type="button" aria-label="Close the chat"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      </header>
      <div class="panel-words" role="group" aria-label="What Ezeekiel says" tabindex="0"></div>
      <div class="panel-buttons"></div>
      <div class="human"></div>
      <form>
        <input type="text" enterkeyhint="send" spellcheck="true">
        <textarea rows="2" hidden></textarea>
        <p class="count" aria-hidden="true" hidden></p>
        <button class="button" type="submit">Ask</button>
      </form>
    </div>
    <button class="launcher" type="button" aria-label="Chat with Ezeekiel" aria-expanded="false" aria-controls="chat">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 4h13A2.5 2.5 0 0 1 21 6.5v8a2.5 2.5 0 0 1-2.5 2.5H18v4l-4.5-4h-8A2.5 2.5 0 0 1 3 14.5v-8A2.5 2.5 0 0 1 5.5 4ZM14.1 8.3a2.1 2.1 0 1 0-4.2 0 2.1 2.1 0 0 0 4.2 0ZM7.9 14.6h8.2c0-2.3-1.8-3.5-4.1-3.5s-4.1 1.2-4.1 3.5Z" /></svg>
    </button>
    <p class="visually-hidden" role="status"></p>
  </aside>`;
};

const renderPortfolio = (content) =>
  renderDocument(
    content.person,
    {
      title: `${content.person.name} | Portfolio`,
      description: content.person.summary,
      policy: pagePolicy(content),
      more: [sharing(content), scripts(content)],
    },
    html`
  <canvas class="sea" aria-hidden="true"></canvas>
  <canvas class="air" aria-hidden="true"></canvas>
  <main id="main" tabindex="-1">
    ${opening(content)}
    ${credentials(content)}
    ${skills(content)}
    ${projects(content)}
    ${about(content)}
    ${contactSection(content)}
  </main>
  ${content.ezeekiel && assistant(content)}`,
  );

/** Ezeekiel is on the page only when his server has an address, so visitors never meet a chat that can't answer. */
export const renderPage = ({ ezeekiel, ...content }) =>
  renderPortfolio({ ...content, ezeekiel: ezeekiel?.server && ezeekiel });

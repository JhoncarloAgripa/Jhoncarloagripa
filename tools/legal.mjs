// Turns the checked content into the page with privacy and terms. It needs no scripts.

import { LEGAL_PAGE, renderDocument } from "./frame.mjs";
import { pagePolicy } from "./security.mjs";
import { html, longDate, prose } from "./text.mjs";

const entry = ({ about, words }) => html`<div class="ledger">
        <h3>${about}</h3>
        <p>${prose(words)}</p>
      </div>
      `;

const section = (id, name, entries) => html`
    <section id="${id}" aria-labelledby="${id}-title">
      <h2 id="${id}-title">${name}</h2>
      ${entries}
    </section>`;

export const renderLegalPage = ({ siteUrl, person, contact, legal }) =>
  renderDocument(
    person,
    {
      title: `Privacy and terms | ${person.name}`,
      description: `What happens to your details on the portfolio of ${person.name}, and what to know when you use it.`,
      policy: pagePolicy({}),
      home: "./",
      reading: "legal",
      more: siteUrl && html`<link rel="canonical" href="${new URL(LEGAL_PAGE, siteUrl).href}">`,
    },
    html`
  <main class="legal" id="main" tabindex="-1">
    <h1 class="visually-hidden">Privacy and terms</h1>
    ${section("privacy", "Privacy", legal.privacy.map(entry))}
    ${section("terms", "Terms", [
      ...legal.terms.map(entry),
      html`<div class="ledger">
        <h3>Write to me</h3>
        <p><a class="link" href="mailto:${contact.email}">${contact.email}</a></p>
      </div>`,
    ])}
    <p class="updated">Last changed <time datetime="${legal.updated}">${longDate(legal.updated)}</time></p>
  </main>`,
  );

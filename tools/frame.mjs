// What both pages share: the head, the menu and the way to skip it.

import { html, slug } from "./text.mjs";

/** The file with privacy and terms. The portfolio itself is index.html. */
export const LEGAL_PAGE = "privacy.html";

// Every section has one link in the menu, and every link has one light on the water (scripts/water.js).
const SECTIONS = ["Credentials", "Skills", "Projects", "About", "Contact"];

const header = (person, home) => html`
  <header class="site-header">
    <a class="site-name" href="${home}#top">${person.name}</a>
    <nav aria-label="Main">
      ${SECTIONS.map((name) => html`<a href="${home}#${slug(name)}">${name}</a>
      `)}
    </nav>
  </header>`;

/**
 * A whole page. "home" is the way back to the portfolio, and stays empty on the portfolio itself. "root" goes before the
 * site's own files, for a page that can be shown at any depth. "reading" gives a page without scripts the light that
 * shines down from the menu.
 */
export const renderDocument = (person, { title, description, policy, home = "", root = "", reading, more }, body) =>
  `${html`<!DOCTYPE html>
<!-- Made by tools/build.mjs. To change the words, edit content/portfolio.json and build again. -->
<html lang="en"${reading && html` data-reading="${reading}"`}>
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${policy}">
  <meta name="referrer" content="no-referrer">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#020806">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="icon" href="${root}assets/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="${root}assets/apple-touch-icon.png">
  <link rel="preload" href="${root}assets/fonts/commissioner.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${root}styles/base.css">
  <link rel="stylesheet" href="${root}styles/page.css">
  <link rel="stylesheet" href="${root}styles/print.css" media="print">
  ${more}
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  ${header(person, home)}
  ${body}
</body>
</html>
`}`.replace(/\n\s*\n/g, "\n");

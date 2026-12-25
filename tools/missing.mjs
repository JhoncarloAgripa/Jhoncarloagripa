// The page GitHub Pages shows for an address on the site that leads nowhere. It needs no scripts. It can be shown at
// any depth, like /Jhoncarloagripa/old/page, so its links start from the root of the site.

import { renderDocument } from "./frame.mjs";
import { pagePolicy } from "./security.mjs";
import { html } from "./text.mjs";

export const MISSING_PAGE = "404.html";

export const renderMissingPage = ({ siteUrl, person }) => {
  const root = siteUrl ? new URL(siteUrl).pathname : "/";
  return renderDocument(
    person,
    {
      title: `Page not found | ${person.name}`,
      description: `This address leads nowhere on the portfolio of ${person.name}.`,
      policy: pagePolicy({}),
      home: root,
      root,
      reading: "legal",
      more: html`<meta name="robots" content="noindex">`,
    },
    html`
  <main class="legal missing" id="main" tabindex="-1">
    <h1>Page not found</h1>
    <p>Nothing is at this address. It may have been typed wrong, or the page has moved.</p>
    <p><a class="link" href="${root}">Go to the portfolio</a></p>
  </main>`,
  );
};

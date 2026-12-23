// The site's security rules, kept in one place and used twice: inside the page, where they work on any host,
// and in the _headers file, which Netlify and Cloudflare Pages send with every file.

// Only the site's own files may load, and no script or style may be written inside the page itself.
// The page may talk to two addresses outside the site, once Ezeekiel is there: his server, and the service that emails
// messages (scripts/ezeekiel/talk.js).
export const pagePolicy = ({ ezeekiel }) =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    ...(ezeekiel?.server ? [`connect-src 'self' ${new URL(ezeekiel.server).origin} https://formsubmit.co`, "worker-src 'self'"] : []),
    "base-uri 'none'",
    "form-action 'none'",
    "require-trusted-types-for 'script'",
    `trusted-types ${ezeekiel?.server ? "ezeekiel" : "'none'"}`, // only main.js may name a script, and only its own
  ].join("; ");

const HEADERS = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

export const headersFile = (content) =>
  [
    "# Made by tools/build.mjs from tools/security.mjs. Netlify and Cloudflare Pages read this file.",
    "/*",
    // frame-ancestors stops other sites from showing this one inside their own page. Only a header can set it.
    `  Content-Security-Policy: ${pagePolicy(content)}; frame-ancestors 'none'`,
    ...Object.entries(HEADERS).map(([name, value]) => `  ${name}: ${value}`),
    "",
  ].join("\n");

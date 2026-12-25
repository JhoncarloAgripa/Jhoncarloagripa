// The page's security rules. They are written into the page itself, so they work on any host.

// Only the site's own files may load, and no script or style may be written inside the page itself.
// The page may talk to one address outside the site, once Ezeekiel is there: his server. And with Turnstile set up,
// Cloudflare's script and its box may load, the only things from elsewhere (scripts/ezeekiel/human.js).
const TURNSTILE = "https://challenges.cloudflare.com";

export const pagePolicy = ({ ezeekiel }) =>
  [
    "default-src 'none'",
    `script-src 'self'${ezeekiel?.server && ezeekiel.turnstile ? ` ${TURNSTILE}` : ""}`,
    ...(ezeekiel?.server && ezeekiel.turnstile ? [`frame-src ${TURNSTILE}`] : []),
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    ...(ezeekiel?.server ? [`connect-src 'self' ${new URL(ezeekiel.server).origin}`, "worker-src 'self'"] : []),
    "base-uri 'none'",
    "form-action 'none'",
    "require-trusted-types-for 'script'",
    // only main.js may name a script: its own, or Turnstile's; "default" lets Turnstile load its own script again
    `trusted-types ${ezeekiel?.server ? `ezeekiel${ezeekiel.turnstile ? " default" : ""}` : "'none'"}`,
  ].join("; ");

// The page's security rules. They are written into the page itself, so they work on any host.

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

// The page's security rules. They are written into the page itself, so they work on any host.

// Only the site's own files may load, and no script or style may be written inside the page itself.
// The page may talk to one address outside the site, once Ezeekiel is there: his server.
export const pagePolicy = ({ ezeekiel }) =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    ...(ezeekiel?.server ? [`connect-src 'self' ${new URL(ezeekiel.server).origin}`, "worker-src 'self'"] : []),
    "base-uri 'none'",
    "form-action 'none'",
    "require-trusted-types-for 'script'",
    `trusted-types ${ezeekiel?.server ? "ezeekiel" : "'none'"}`, // only main.js may name a script, and only its own
  ].join("; ");

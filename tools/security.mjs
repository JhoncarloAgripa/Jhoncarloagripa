// The site's security rules, kept in one place and used twice: inside the page, where they work on any host,
// and in the _headers file, which Netlify and Cloudflare Pages send with every file.

// Only the site's own files may load, and no script or style may be written inside the page itself.
const PAGE_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "require-trusted-types-for 'script'",
];

export const pagePolicy = PAGE_POLICY.join("; ");

const HEADERS = {
  // frame-ancestors stops other sites from showing this one inside their own page. Only a header can set it.
  "Content-Security-Policy": [...PAGE_POLICY, "frame-ancestors 'none'"].join("; "),
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

export const headersFile = () =>
  [
    "# Made by tools/build.mjs from tools/security.mjs. Netlify and Cloudflare Pages read this file.",
    "/*",
    ...Object.entries(HEADERS).map(([name, value]) => `  ${name}: ${value}`),
    "",
  ].join("\n");

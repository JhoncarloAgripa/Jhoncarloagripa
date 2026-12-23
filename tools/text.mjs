// Small helpers that turn content into safe HTML and readable dates.

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** HTML that is safe to place in the page as it is. Only the html tag below makes it. */
class SafeHtml {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}

const toHtml = (value) => {
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(toHtml).join("");
  if (value === undefined || value === null || value === false) return "";
  return String(value).replace(/[&<>"']/g, (character) => ESCAPES[character]);
};

/** Builds HTML. Anything inserted with ${} is escaped, so content can never add its own markup. */
export const html = (parts, ...values) =>
  new SafeHtml(parts.reduce((page, part, index) => page + toHtml(values[index - 1]) + part));

/** "Claude Code 101" becomes "claude-code-101", for addresses such as #claude-code-101. */
export const slug = (title) =>
  title
    .normalize("NFKD") // splits é into e and its accent
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const show = (value, options) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(value));

/** "2026-12-18" becomes "December 18, 2026", and "12-18" becomes "December 18". */
export const longDate = (value) => {
  const hasYear = /^\d{4}-/.test(value);
  return show(hasYear ? value : `2024-${value}`, { month: "long", day: "numeric", ...(hasYear && { year: "numeric" }) });
};

/** Both ends of a period in words. A year they share is said once: ["June 15", "August 15, 2026"]. */
export const period = (from, to) => {
  if (typeof from === "number") return [`${from}`, `${to}`];
  const sameYear = from.length > 5 && from.slice(0, 4) === to.slice(0, 4);
  return [longDate(sameYear ? from.slice(5) : from), longDate(to)];
};

/** Keeps a lone "I" or a number on the same line as the word after it. */
export const prose = (text) => text.replace(/\b(I|\d+) /g, "$1\u00a0");

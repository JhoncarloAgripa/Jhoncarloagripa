// Reads content/portfolio.json and checks it, so a typing mistake is explained
// in plain words here instead of showing up on the page.

import { existsSync, readdirSync, readFileSync } from "node:fs";

const CONTENT_FILE = new URL("../content/portfolio.json", import.meta.url);
const BADGES = new URL("../site/assets/badges/", import.meta.url);
const RECORDINGS = new URL("../site/assets/ezeekiel/voice/", import.meta.url);

// A rule gets a value and returns what is wrong with it, or "" when it is fine.
const text = (value) => (typeof value === "string" && value.trim() ? "" : "needs some text");
const year = (value) => (Number.isInteger(value) && value > 1900 && value < 2200 ? "" : "must be a year, such as 2026");
const yes = (value) => (value === true ? "" : "must be true, or left out");
const email = (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? "" : "must be an email address");
const day = (value) => (isRealDay(value) ? "" : 'must be a date written as "2026-12-31"');
const dayMaybeWithoutYear = (value) =>
  isRealDay(value) || isRealDay(`2024-${value}`) ? "" : 'must be a date written as "2026-12-31", or "12-31" if the year is not known';
const webAddress = (value) =>
  URL.canParse(value) && new URL(value).protocol === "https:" ? "" : "must be a web address that starts with https://";
const badgePicture = (value) =>
  /^[\w-]+\.webp$/.test(value) && existsSync(new URL(value, BADGES)) ? "" : "must be the name of a .webp picture in site/assets/badges";

const turnstileKey = (value) =>
  /^0x[\w-]{20,}$/.test(value) ? "" : "must be the site key of a Turnstile widget, which starts with 0x";

const optional = (rule) => ({ optional: rule });
const listOf = (item) => ({ listOf: item });

/** The stops of Ezeekiel's tour, and the parts of each that he can point at (data-tour in tools/page.mjs). */
export const TOUR = {
  credentials: ["experience", "duties", "courses", "education"],
  skills: ["main", "others"],
  projects: ["assistant", "others"], // Ezeekiel's own project, and the rest
  about: ["statement", "portrait", "background"],
  contact: ["email", "links"],
};
const stopName = (value) => (Object.hasOwn(TOUR, value) ? "" : `must be one of ${Object.keys(TOUR).join(", ")}`);
const partOf = (stop) => (value) => (TOUR[stop].includes(value) ? "" : `must be one of ${TOUR[stop].join(", ")}`);
// At every step he says something, and can point at a part; at the end of a stop he can ask the visitor something.
// `chat` is how he opens the chat when the visitor asks about the stop.
const tourStop = (stop) => ({ steps: listOf({ at: optional(partOf(stop)), say: text }), ask: optional(text), chat: text });

/** The shape of portfolio.json: every field the page knows about, and the rule it follows. */
const SHAPE = {
  siteUrl: optional(webAddress),
  person: {
    name: text,
    lead: text,
    summary: text,
    statement: text,
    background: text,
    basedIn: text,
    openTo: text,
    languages: text,
    portraitDescription: text,
  },
  contact: {
    invitation: text,
    note: text,
    email,
    profiles: listOf({ name: text, url: webAddress }),
  },
  experience: listOf({
    title: text,
    place: text,
    from: dayMaybeWithoutYear,
    to: dayMaybeWithoutYear,
    highlight: text,
    duties: listOf(text),
  }),
  courses: listOf({ title: text, provider: text, completed: day, badge: badgePicture, verify: optional(webAddress) }),
  // `expected`: he is still studying, and `to` is the year he expects to finish.
  education: listOf({ title: text, school: text, detail: optional(text), from: year, to: year, expected: optional(yes), diploma: optional(badgePicture) }),
  skills: {
    main: { name: text, items: listOf(text) },
    others: listOf({ name: text, items: listOf(text) }),
  },
  // `madeWith` reads after "Built with". `paper` is a shorter line for the CV, which has less room than the page and
  // where "this page" would mean nothing. `assistant`: the project is Ezeekiel himself, so the page links to him.
  projects: listOf({ name: text, year, about: text, madeWith: text, paper: text, code: webAddress, assistant: optional(yes) }),
  // The page with privacy and terms (tools/legal.mjs). "updated" is the day its words last changed.
  legal: {
    updated: day,
    privacy: listOf({ about: text, words: text }),
    terms: listOf({ about: text, words: text }),
  },
  ezeekiel: optional({
    server: optional(webAddress), // where ezeekiel/server is online; without it Ezeekiel is not on the page
    turnstile: optional(turnstileKey), // the site key of the Turnstile widget his server checks (ezeekiel/server/human.js)
    greeting: text,
    declined: text,
    opening: text,
    privacy: text, // at the bottom of the page
    questions: listOf(text),
    tour: {
      start: text, // asks what brings the visitor here
      interests: listOf({ label: text, reply: text, order: listOf(stopName) }), // each answer, and the order of the stops for it
      stops: Object.fromEntries(Object.keys(TOUR).map((stop) => [stop, tourStop(stop)])),
      end: text,
    },
  }),
};

function isRealDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value); // refuses February 30
}

/** Compares a value with its shape and returns every problem found, each with its place in the file. */
export function findProblems(value, shape = SHAPE, place = "") {
  const at = (key) => (place ? `${place}.${key}` : key);

  if (typeof shape === "function") {
    const problem = shape(value);
    return problem ? [`${place} ${problem}`] : [];
  }
  if (shape.optional) return value === undefined ? [] : findProblems(value, shape.optional, place);
  if (shape.listOf) {
    if (!Array.isArray(value) || value.length === 0) return [`${place} must be a list with at least one entry`];
    return value.flatMap((item, index) => findProblems(item, shape.listOf, `${place}[${index + 1}]`));
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return [`${place || "the file"} must be a group of fields`];

  const unknown = Object.keys(value).filter((key) => !Object.hasOwn(shape, key));
  return [
    ...unknown.map((key) => `${at(key)} is not a field the page knows; check the spelling`),
    ...Object.entries(shape).flatMap(([key, rule]) => {
      if (value[key] === undefined && !rule.optional) return [`${at(key)} is missing`];
      return findProblems(value[key], rule, at(key));
    }),
  ];
}

/** Facts that are allowed to be missing, but that a visitor would expect to see. */
export function findGaps(content) {
  return [
    ...content.experience
      .filter(({ from }) => !isRealDay(from))
      .map(({ title }) => `"${title}" has no year. Write its dates as "2026-06-15" to add one.`),
    ...(content.siteUrl ? [] : ["siteUrl is not set. Add the site's address once it is online, so shared links show a picture."]),
    ...(content.ezeekiel && !content.ezeekiel.server ? ["ezeekiel.server is not set. Add the address of Ezeekiel's server to put him on the page."] : []),
  ];
}

/** Courses by provider and by day, newest day first: [{ provider, days: [{ completed, taken }] }]. */
export const coursesByDay = (courses) =>
  [...Map.groupBy(courses, ({ provider }) => provider)].map(([provider, list]) => ({
    provider,
    days: [...Map.groupBy(list, ({ completed }) => completed)]
      .map(([completed, taken]) => ({ completed, taken }))
      .sort((a, b) => b.completed.localeCompare(a.completed)),
  }));

/** The names of the recordings of Ezeekiel's voice that the site has (made by ezeekiel/recordings). */
export const readRecordings = () =>
  existsSync(RECORDINGS) ? readdirSync(RECORDINGS).filter((name) => name.endsWith(".mp3")).map((name) => name.slice(0, -".mp3".length)).sort() : [];

export function readContent() {
  let content;
  try {
    content = JSON.parse(readFileSync(CONTENT_FILE, "utf8"));
  } catch (error) {
    throw new Error(`content/portfolio.json could not be read. Look for a missing comma or quote mark.\n  ${error.message}`);
  }
  const problems = findProblems(content);
  if (problems.length) throw new Error(`content/portfolio.json needs fixing:\n${problems.map((line) => `  - ${line}`).join("\n")}`);
  return content;
}

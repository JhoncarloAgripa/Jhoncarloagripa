import assert from "node:assert/strict";
import { test } from "node:test";
import { findGaps, findProblems, readContent } from "./content.mjs";

/** A fresh copy of the real content, so each test can break it safely. */
const broken = (change) => {
  const content = structuredClone(readContent());
  change(content);
  return findProblems(content);
};

test("the real content has no problems", () => {
  assert.deepEqual(findProblems(readContent()), []);
});

const mistakes = [
  ["a missing field", (c) => delete c.person.lead, "person.lead is missing"],
  ["a Turnstile key that isn't one", (c) => (c.ezeekiel.turnstile = "my secret"), "ezeekiel.turnstile must be the site key of a Turnstile widget, which starts with 0x"],
  ["an empty field", (c) => (c.person.name = "  "), "person.name needs some text"],
  ["a misspelled field", (c) => (c.person.nmae = "x"), "person.nmae is not a field the page knows; check the spelling"],
  ["a day that does not exist", (c) => (c.courses[0].completed = "2026-02-30"), 'courses[1].completed must be a date written as "2026-12-31"'],
  ["a year in words", (c) => (c.education[1].to = "2023"), "education[2].to must be a year, such as 2026"],
  ["a broken email address", (c) => (c.contact.email = "someone at home"), "contact.email must be an email address"],
  ["a badge that is not there", (c) => (c.courses[2].badge = "none.webp"), "courses[3].badge must be the name of a .webp picture in site/assets/badges"],
  ["a badge outside its folder", (c) => (c.courses[0].badge = "../portrait.webp"), "courses[1].badge must be the name of a .webp picture in site/assets/badges"],
  ["a diploma that is not there", (c) => (c.education[1].diploma = "none.webp"), "education[2].diploma must be the name of a .webp picture in site/assets/badges"],
  ["an empty list", (c) => (c.experience = []), "experience must be a list with at least one entry"],
  ["a degree marked expected in words", (c) => (c.education[0].expected = "yes"), "education[1].expected must be true, or left out"],
  ["a project whose code is not a web address", (c) => (c.projects[0].code = "github.com/someone"), "projects[1].code must be a web address that starts with https://"],
  ["a project marked as Ezeekiel in words", (c) => (c.projects[0].assistant = "yes"), "projects[1].assistant must be true, or left out"],
  ["a project without its year", (c) => delete c.projects[1].year, "projects[2].year is missing"],
  ["a tour step at a part the projects don't have", (c) => (c.ezeekiel.tour.stops.projects.steps[0].at = "duties"), "ezeekiel.tour.stops.projects.steps[1].at must be one of assistant, others"],
];
for (const [name, change, message] of mistakes) {
  test(`explains ${name}`, () => assert.deepEqual(broken(change), [message]));
}

test("refuses links that are not https", () => {
  for (const address of ["javascript:alert(1)", "http://example.com", "data:text/html,hi", "//example.com", ""]) {
    assert.equal(broken((c) => (c.contact.profiles[0].url = address)).length, 1, address);
  }
});

test("points out facts worth adding", () => {
  const content = readContent();
  content.experience[0].from = "06-15";
  delete content.siteUrl;
  delete content.ezeekiel.server;
  assert.equal(findGaps(content).length, 3);

  content.experience[0].from = "2026-06-15";
  content.siteUrl = "https://example.com/";
  content.ezeekiel.server = "https://ezeekiel.example.com/";
  assert.deepEqual(findGaps(content), []);
});

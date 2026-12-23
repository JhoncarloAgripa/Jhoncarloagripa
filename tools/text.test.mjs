import assert from "node:assert/strict";
import { test } from "node:test";
import { html, longDate, period, prose, slug } from "./text.mjs";

test("html escapes everything that is inserted", () => {
  const hostile = `<img src=x onerror="alert('hi')"> & more`;
  assert.equal(`${html`<p>${hostile}</p>`}`, "<p>&lt;img src=x onerror=&quot;alert(&#39;hi&#39;)&quot;&gt; &amp; more</p>");
});

test("html keeps its own markup, joins lists and leaves out empty values", () => {
  const items = ["one", "two"].map((item) => html`<li>${item}</li>`);
  assert.equal(`${html`<ul>${items}</ul>${undefined}${false}${null}`}`, "<ul><li>one</li><li>two</li></ul>");
});

test("slug makes a clean address", () => {
  assert.equal(slug("Building effective human-agent teams (beta)"), "building-effective-human-agent-teams-beta");
  assert.equal(slug("Résumé: part 2!"), "resume-part-2");
});

test("dates are written in full, with or without a year", () => {
  assert.equal(longDate("2026-12-18"), "December 18, 2026");
  assert.equal(longDate("06-15"), "June 15");
});

test("a period says the year once when both ends share it", () => {
  assert.deepEqual(period("06-15", "08-15"), ["June 15", "August 15"]);
  assert.deepEqual(period("2026-06-15", "2026-08-15"), ["June 15", "August 15, 2026"]);
  assert.deepEqual(period("2025-11-03", "2026-02-01"), ["November 3, 2025", "February 1, 2026"]);
  assert.deepEqual(period(2026, 2027), ["2026", "2027"]);
});

test("a lone I or a number stays with the next word, and other words are left alone", () => {
  assert.equal(prose("saved for 7 days, in AI4 style"), "saved for 7\u00a0days, in AI4 style");
  assert.equal(prose("I care, and I do AI well"), "I\u00a0care, and I\u00a0do AI well");
});

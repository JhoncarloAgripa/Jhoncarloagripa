// Checks the arithmetic of the dive (site/scripts/sea.js): how deep the visitor is, and the colour of the water there.

import assert from "node:assert/strict";
import { test } from "node:test";
import { RUSH_MOST, contrast, depthAt, lessToDraw, lineColour, rushFrom, waterColours } from "../site/scripts/sea.js";

const marks = { under: 500, deepest: 3000, up: 4000 };
const INK_SOFT = [0xa6, 0xca, 0xb8];

test("above the water and back at the surface the visitor is not under at all", () => {
  assert.deepEqual([depthAt(0, marks), depthAt(500, marks), depthAt(4000, marks), depthAt(9000, marks)], [0, 0, 0, 0]);
});

test("the dive is deepest at About, halfway down at halfway", () => {
  assert.equal(depthAt(3000, marks), 1);
  assert.equal(depthAt(1750, marks), 0.5);
});

test("going down only gets deeper, until the way back up", () => {
  for (let y = 500; y < 3000; y += 10) assert.ok(depthAt(y + 10, marks) >= depthAt(y, marks), y);
  for (let y = 3000; y < 4000; y += 10) assert.ok(depthAt(y + 10, marks) <= depthAt(y, marks), y);
});

test("a page not measured yet has no depth", () => {
  assert.equal(depthAt(100, { under: 0, deepest: 0, up: 0 }), 0);
  assert.equal(depthAt(100, { under: 600, deepest: 400, up: 900 }), 0);
});

test("at the surface the water is the night, so the shores look as before", () => {
  assert.deepEqual(waterColours(0), { top: [2, 8, 6], bottom: [2, 8, 6] });
});

test("the water is lightest just under the surface and nearly black at the deepest", () => {
  const light = (depth) => waterColours(depth).top[1];
  assert.ok(light(0.12) > light(0.5) && light(0.5) > light(1));
  assert.ok(light(1) <= 14);
});

test("the light comes from above", () => {
  for (let d = 0; d <= 1; d += 0.01) assert.ok(waterColours(d).bottom[1] <= waterColours(d).top[1], d);
});

test("the softest text stays readable at every depth", () => {
  for (let d = 0; d <= 1; d += 0.01) assert.ok(contrast(INK_SOFT, waterColours(d).top) >= 4.5, d);
});

test("bubbles rush up while the page goes down, and only as fast as one can follow", () => {
  assert.equal(rushFrom(0, 800), 0);
  assert.ok(rushFrom(800, 800) > 0 && rushFrom(-800, 800) < 0);
  assert.equal(rushFrom(1e6, 800), RUSH_MOST);
  assert.equal(rushFrom(-1e6, 800), -RUSH_MOST);
  assert.equal(rushFrom(800, 0), 0);
});

test("a device that falls behind draws half as many bubbles, twice, before it draws none", () => {
  assert.deepEqual([lessToDraw(1), lessToDraw(0.5), lessToDraw(0.25)], [0.5, 0.25, 0]);
});

test("the dividers stand out from the water as much as from the night, at every depth", () => {
  const LINE = [0x1c, 0x46, 0x36];
  assert.deepEqual(lineColour(0), LINE, "at the surface they are as before");
  const onNight = contrast(LINE, waterColours(0).top);
  for (let d = 0; d <= 1; d += 0.01) assert.ok(contrast(lineColour(d), waterColours(d).top) >= onNight - 0.05, d);
});

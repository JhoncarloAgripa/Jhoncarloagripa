// Checks the arithmetic of the ring the courses stand in (site/scripts/orbit.js).

import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeWidth, ringRadius, settle, wrap } from "../site/scripts/orbit.js";

test("a position on the ring is counted the short way round", () => {
  assert.deepEqual([wrap(15, 16), wrap(-9, 16), wrap(0.4, 16), wrap(8, 16)], [-1, 7, 0.4, -8]);
});

test("the ring is wide enough that neighbours never overlap", () => {
  const radius = ringRadius(200, 16);
  assert.ok(Math.abs(radius - 530.7) < 0.1, radius);
  assert.ok(2 * radius * Math.sin(Math.PI / 16) > 200);
});

test("the badge in front is never smaller than today's", () => {
  for (let width = 288; width <= 1800; width += 2) assert.ok(badgeWidth(width) >= 144, width);
  assert.deepEqual([badgeWidth(390), badgeWidth(1200), badgeWidth(2000)], [195, 228, 240]);
});

test("on the smallest phones the badge in front takes more than half the ring", () => {
  // A 320px phone leaves the ring 280px: half of it, 140px, is less than a badge in the list was.
  assert.equal(badgeWidth(280), 157.5);
  assert.equal(badgeWidth(320), 167.5); // a 360px phone
  for (let width = 350; width <= 1800; width += 2) assert.equal(badgeWidth(width), Math.min(width * 0.5, Math.max(width * 0.19, 200), 240), width); // from a 390px phone on, as before
});

test("the badge in front grows with the room it has, without a jump", () => {
  for (let width = 240; width <= 1800; width++) assert.ok(Math.abs(badgeWidth(width + 1) - badgeWidth(width)) <= 0.5, `${width} to ${width + 1}`);
});

test("a flick carries on, but at most three badges", () => {
  assert.deepEqual([settle(2.4, 0), settle(2.4, 0.01), settle(2.4, 1), settle(0.2, -0.004)], [2, 5, 5, -1]);
});

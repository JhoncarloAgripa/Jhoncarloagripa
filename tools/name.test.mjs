// Checks the way the name takes from the water into the menu (site/scripts/name.js).

import assert from "node:assert/strict";
import { test } from "node:test";
import { poseAt, turnOf } from "../site/scripts/name.js";

const LETTERS = 23;
const near = (value, goal, what) => assert.ok(Math.abs(value - goal) < 1e-9, `${what}: ${value}`);

test("a letter starts exactly on the water and ends exactly in the menu, upright and flat", () => {
  for (const [t, place] of [[0, 0], [1, 1]]) {
    const pose = poseAt(t);
    for (const way of ["along", "up", "size"]) near(pose[way], place, way);
    for (const angle of ["turn", "tilt", "lean"]) near(pose[angle], 0, angle);
    for (const depth of ["near", "solid"]) near(pose[depth], 0, depth);
  }
});

test("a letter never goes back on its way", () => {
  for (let t = 0.01; t <= 1; t += 0.01) {
    for (const way of ["along", "up", "size"]) assert.ok(poseAt(t)[way] > poseAt(t - 0.01)[way], `${way} at ${t}`);
  }
});

test("a letter swings both ways, but never so far that it can't be read", () => {
  const turns = Array.from({ length: 101 }, (_, i) => poseAt(i / 100).turn);
  assert.ok(Math.min(...turns) < -35 && Math.max(...turns) > 35);
  assert.ok(turns.every((turn) => Math.abs(turn) < 60));
});

test("the letters leave in order, all wait at the start, and all have arrived at the end", () => {
  const all = (way) => Array.from({ length: LETTERS }, (_, index) => turnOf(index, LETTERS, way));
  assert.ok(all(0).every((t) => t === 0));
  assert.ok(all(1).every((t) => t === 1));
  for (const way of [0.1, 0.3, 0.5, 0.7, 0.9]) assert.deepEqual(all(way), all(way).toSorted((a, b) => b - a));
  assert.equal(turnOf(0, 1, 1), 1); // a name of one letter
});

// Checks how Ezeekiel chooses the way he comes in.

import assert from "node:assert/strict";
import { test } from "node:test";
import { anyEntrance, ENTRANCES } from "../site/scripts/ezeekiel/entrances.js";

test("Ezeekiel never comes in the same way twice in a row, and uses all his ways", () => {
  const seen = new Set();
  let last = null;
  for (let i = 0; i < 500; i++) {
    const name = anyEntrance(last, true);
    assert.notEqual(name, last);
    seen.add(name);
    last = name;
  }
  assert.deepEqual([...seen].sort(), Object.keys(ENTRANCES).sort());
});

test("he comes out of the sea only where there is one", () => {
  for (const last of [null, ...Object.keys(ENTRANCES), "something old"]) {
    for (let i = 0; i < 100; i++) assert.ok(["popUp", "travel"].includes(anyEntrance(last, false)));
  }
});

// Checks that Ezeekiel can show everything he is asked to feel.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FACES } from "./face.js";
import { poseOf } from "./poses.js";

const page = (file) => readFileSync(new URL(`../../site/scripts/ezeekiel/${file}`, import.meta.url), "utf8");

test("every feeling the page asks for has a face", () => {
  const asked = ["main.js", "talk.js", "entrances.js"].flatMap((file) => [...page(file).matchAll(/\bfeel(?:\(|", )"([a-z]+)"/g)].map((match) => match[1]));
  assert.ok(new Set(asked).size > 8);
  for (const feeling of asked) assert.ok(Object.hasOwn(FACES, feeling), feeling);
});

test("every face has a pose, and all poses move the same parts by sensible amounts", () => {
  const parts = Object.keys(poseOf("idle", 0));
  for (const feeling of Object.keys(FACES)) {
    for (let time = 0; time < 12; time += 0.37) {
      const pose = poseOf(feeling, time);
      assert.deepEqual(Object.keys(pose), parts, feeling);
      for (const [part, turn] of Object.entries(pose)) assert.ok(Math.abs(turn) < 2.6, `${feeling}: ${part} ${turn}`);
    }
  }
});

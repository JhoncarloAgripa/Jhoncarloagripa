// Checks Ezeekiel's voice, with a stand-in for Cloudflare's.

import assert from "node:assert/strict";
import { test } from "node:test";
import { quietly, send } from "./server.test-help.mjs";

const voice = (run) => {
  const asked = [];
  return { asked, env: { AI: { run: async (...what) => (asked.push(what), run()) } } };
};

test("reads a sentence aloud", async () => {
  const { asked, env } = voice(() => new Response("sound", { headers: { "Content-Type": "audio/mpeg" } }));
  const { response } = await send({ path: "/voice", body: { words: " Hello there! " }, env });
  assert.deepEqual([response.status, response.headers.get("Content-Type"), await response.text()], [200, "audio/mpeg", "sound"]);
  const [[model, { text }, options]] = asked;
  assert.match(model, /^@cf\/deepgram\/aura-/);
  assert.deepEqual([text, options], ["Hello there!", { returnRawResponse: true }]);
});

test("says so when the voice is used up or away, so the page takes the browser's own", async () => {
  for (const run of [() => { throw new Error("4006: you have used up your daily free allocation"); }, () => new Response("busy", { status: 500 })]) {
    const { result, lines } = await quietly(() => send({ path: "/voice", body: { words: "Hello" }, env: voice(run).env }));
    assert.deepEqual([result.response.status, await result.response.json()], [503, { reason: "voice" }]);
    assert.match(lines, /voice/);
  }
});

test("reads only something short", async () => {
  const { asked, env } = voice(() => new Response("sound"));
  for (const words of ["", "  ", "x".repeat(401), 4, undefined]) assert.equal((await send({ path: "/voice", body: { words }, env })).response.status, 400);
  assert.equal(asked.length, 0);
});

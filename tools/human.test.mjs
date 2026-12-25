import assert from "node:assert/strict";
import { test } from "node:test";

// The page's side of Turnstile (site/scripts/ezeekiel/human.js), against a stand-in for Cloudflare's script. Each check
// of the stand-in ends as the next item of `outcomes`: "ok" gives a token, anything else is that error code.
const loads = []; // what happened to each try at loading the script: "load" or "error"
globalThis.matchMedia = () => ({ matches: false });
globalThis.document = {
  createElement: () => ({ remove() {} }),
  head: { append: (script) => queueMicrotask(() => ((loads.shift() ?? "load") === "load" ? script.onload() : script.onerror())) },
};
const { Door } = await import("../site/scripts/ezeekiel/human.js");

function setUp(outcomes, { retryAfter = 1 } = {}) {
  const seen = { render: 0, reset: 0, execute: 0, options: null, sent: [] };
  let made = 0;
  globalThis.turnstile = {
    render(place, options) { seen.render++; seen.options = options; return "w1"; },
    reset() { seen.reset++; },
    execute() {
      seen.execute++;
      const outcome = outcomes.shift() ?? "ok";
      setTimeout(() => (outcome === "ok" ? seen.options.callback(`token-${++made}`) : seen.options["error-callback"](outcome)), 1);
    },
  };
  globalThis.fetch = async (url, { headers }) => {
    seen.sent.push(Object.fromEntries(headers));
    return new Response("{}", { headers: { "X-Ezeekiel-Pass": "pass-1" } });
  };
  const place = { classList: { add() {}, remove() {} } };
  return { door: new Door({ sitekey: "0x4AAAAAAA-test-key-12345", place, retryAfter }), seen };
}

test("a check that fails for a moment is tried again, and the question goes on with its token", async () => {
  const { door, seen } = setUp(["300030", "600010", "ok"]);
  const response = await door.fetch("https://server.example/", { method: "POST" });
  assert.equal(response.status, 200);
  assert.deepEqual([seen.execute, seen.reset, seen.render], [3, 2, 1]);
  assert.equal(seen.sent.length, 1);
  assert.equal(seen.sent[0]["x-ezeekiel-human"], "token-1");
  assert.equal(seen.options.retry, "never", "the page does the retrying, so Turnstile doesn't retry on top of it");
});

test("after three failed tries it gives up, and nothing is sent", async () => {
  const { door, seen } = setUp(["300030", "300030", "600010", "ok"]);
  await assert.rejects(door.fetch("https://server.example/"), { reason: "human" });
  assert.equal(seen.execute, 3);
  assert.equal(seen.sent.length, 0);
});

test("a check Cloudflare says can never pass is not tried again", async () => {
  for (const code of ["110100", "110110", "110200", "200100", "400020", "400021", "400070"]) {
    const { door, seen } = setUp([code, "ok"]);
    await assert.rejects(door.fetch("https://server.example/"), { reason: "human" }, code);
    assert.equal(seen.execute, 1, code);
  }
});

test("a timed out check is tried again, like the other failures Cloudflare marks for retrying", async () => {
  const { door, seen } = setUp(["110600", "ok"]);
  await door.fetch("https://server.example/");
  assert.equal(seen.execute, 2);
});

test("Stop while it waits to try again ends it at once, without another try", async () => {
  const { door, seen } = setUp(["300030", "ok"], { retryAfter: 60_000 });
  const stop = new AbortController();
  const asked = door.fetch("https://server.example/", { signal: stop.signal });
  await new Promise((resolve) => setTimeout(resolve, 30));
  stop.abort(new DOMException("Stopped", "AbortError"));
  await assert.rejects(asked, { name: "AbortError" });
  assert.equal(seen.execute, 1);
});

test("Cloudflare's script that didn't load is loaded again before it gives up", async () => {
  loads.push("error", "load");
  const { door, seen } = setUp(["ok"]);
  await door.fetch("https://server.example/");
  assert.equal(loads.length, 0, "loaded twice");
  assert.equal(seen.sent[0]["x-ezeekiel-human"], "token-1");
});

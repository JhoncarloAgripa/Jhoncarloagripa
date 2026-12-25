// Checks that only people get answers: Cloudflare Turnstile shows once that a person is there, and then a pass the
// server signed does, for half an hour. Without the internet: a stand-in plays Turnstile.

import assert from "node:assert/strict";
import { test } from "node:test";
import { HUMAN, PASS, PASS_LASTS } from "./human.js";
import { MESSAGE, send, SITE } from "./server.test-help.mjs";

const SECRET = "turnstile-secret";
const env = { TURNSTILE_SECRET: SECRET };
/** Turnstile as Cloudflare answers: whether the token was good, and on which website it was made. */
const turnstile = (answer = { success: true, hostname: new URL(SITE).hostname, action: "ezeekiel" }) => ({ "challenges.cloudflare.com": () => Response.json(answer) });
const verifications = ({ asked }) => asked.filter(({ host }) => host === "challenges.cloudflare.com");

test("without a pass or a token nothing gets in, not even far enough to use up the day's questions", async () => {
  for (const path of ["/", "/address", "/code", "/message", "/voice"]) {
    const { response, asked, visitors } = await send({ path, env, body: path === "/voice" ? { words: "Hello" } : undefined });
    assert.equal(response.status, 403, path);
    assert.deepEqual(await response.json(), { reason: "human" });
    assert.deepEqual([asked.length, visitors.length], [0, 0], "neither Claude, nor the limits, nor anybody else was asked");
  }
});

test("a token Turnstile accepts for this website lets a visitor in, and brings a pass", async () => {
  const { response, asked } = await send({ env, outside: turnstile(), headers: { [HUMAN]: "token-1" } });
  assert.equal(response.status, 200);
  const [check] = verifications({ asked });
  assert.equal(check.url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
  assert.deepEqual(check.body, { secret: SECRET, response: "token-1", remoteip: "2001:db8:1:2:3:4:5:6" });
  assert.match(response.headers.get(PASS), /^\d+\.[\w-]+$/);
  assert.match(response.headers.get("Access-Control-Expose-Headers"), new RegExp(PASS, "i"), "the page can read it");
});

test("a token that Turnstile refuses, or that was made for another website or purpose, gets nothing", async () => {
  const hostname = new URL(SITE).hostname;
  for (const answer of [{ success: false, "error-codes": ["invalid-input-response"] }, { success: true, hostname: "evil.example", action: "ezeekiel" }, { success: true, hostname, action: "login" }]) {
    const { response, asked } = await send({ env, outside: turnstile(answer), headers: { [HUMAN]: "token-1" } });
    assert.equal(response.status, 403, JSON.stringify(answer));
    assert.equal(response.headers.get(PASS), null);
    assert.equal(asked.filter(({ host }) => host === "api.anthropic.com").length, 0);
  }
  const { response } = await send({ env, outside: { "challenges.cloudflare.com": () => { throw new Error("no connection"); } }, headers: { [HUMAN]: "token-1" } });
  assert.equal(response.status, 403, "when Turnstile can't be asked, nobody gets in");
});

test("the pass lets the same visitor in for half an hour without Turnstile, and nobody else", async () => {
  const start = Date.now();
  const first = await send({ env, outside: turnstile(), headers: { [HUMAN]: "token-1" }, now: () => start });
  const pass = first.response.headers.get(PASS);
  const later = await send({ env, headers: { [PASS]: pass }, now: () => start + PASS_LASTS - 1000 });
  assert.equal(later.response.status, 200);
  assert.equal(verifications(later).length, 0);
  const tooLate = await send({ env, headers: { [PASS]: pass }, now: () => start + PASS_LASTS + 1000 });
  assert.equal(tooLate.response.status, 403);
  const elsewhere = await send({ env, headers: { [PASS]: pass, "cf-connecting-ip": "198.51.100.7" }, now: () => start });
  assert.equal(elsewhere.response.status, 403, "a pass doesn't travel to other visitors");
  const [time, signature] = pass.split(".");
  for (const forged of [`${Number(time) + 3_600_000}.${signature}`, `${time}.${signature.slice(1)}x`, "", "1.2", `${time}`, `${time}.a`, `${time}.%%`, `${time}.${signature}.x`]) {
    assert.equal((await send({ env, headers: { [PASS]: forged }, now: () => start })).response.status, 403, forged);
  }
  const otherSecret = await send({ env: { TURNSTILE_SECRET: "another" }, headers: { [PASS]: pass }, now: () => start });
  assert.equal(otherSecret.response.status, 403, "a new secret ends every pass");
});

test("the page may send a token and a pass, and nothing else new", async () => {
  const { response } = await send({ method: "OPTIONS", env });
  assert.deepEqual(response.headers.get("Access-Control-Allow-Headers").split(", "), ["Content-Type", HUMAN, PASS]);
});

test("before Turnstile is set up, the server lets visitors in as before", async () => {
  const { response } = await send({ path: "/code", body: MESSAGE });
  assert.equal(response.status, 200);
});

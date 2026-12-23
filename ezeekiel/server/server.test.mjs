// Checks the server without the internet: a stand-in plays Claude, and nothing here costs money.

import assert from "node:assert/strict";
import { test } from "node:test";
import content from "../../content/portfolio.json" with { type: "json" };
import { database } from "../records/database.test-help.mjs";
import { KEPT_DAYS, Records } from "../records/records.js";
import { instructions } from "./instructions.js";
import { Counter, MOST } from "./limits.js";
import { serve } from "./server.js";
import { storage } from "./storage.test-help.mjs";
import { BUTTONS, TOOLS } from "./tools.js";

const SITE = "https://example.com";
const CHAT = "11111111-2222-4333-8444-555555555555";
const MESSAGE = { id: "99999999-2222-4333-8444-555555555555", chat: CHAT, name: "Maria Santos", email: "maria@example.org", words: "Hello!\nCan you help us?" };

/** A stream like Claude's: some thinking, the given words, the tools it uses, and the reason it stopped. */
const claudeSays = (words, { uses = [], ending = uses.length ? "tool_use" : "end_turn", breaks = false } = {}) => {
  const tools = uses.flatMap(([name, input], i) => [
    { type: "content_block_start", index: 2 + i, content_block: { type: "tool_use", id: `t${i}`, name, input: {} } },
    ...input.match(/.{1,9}/gs)?.map((partial_json) => ({ type: "content_block_delta", index: 2 + i, delta: { type: "input_json_delta", partial_json } })) ?? [],
    { type: "content_block_stop", index: 2 + i },
  ]);
  const events = [
    { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "private" } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
    ...words.map((text) => ({ type: "content_block_delta", index: 1, delta: { type: "text_delta", text } })),
    ...(breaks ? [{ type: "error", error: { type: "overloaded_error", message: "busy" } }] : [
      { type: "content_block_stop", index: 1 },
      ...tools,
      { type: "message_delta", delta: { stop_reason: ending, stop_sequence: null }, usage: { output_tokens: 9 } },
      { type: "message_stop" },
    ]),
  ];
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), { headers: { "Content-Type": "text/event-stream" } });
};
const claudeFails = (status, type) => Response.json({ type: "error", error: { type, message: "no" } }, { status, headers: { "x-should-retry": "false" } });

/** Sends one request through the server. Reports the answer, what Claude got, and the database. */
async function send({
  path = "/", turns = ["Hi"], body = JSON.stringify(path === "/" ? { chat: CHAT, turns } : MESSAGE), origin = SITE, method = "POST",
  outside = () => claudeSays(["Hello"]), allowed = "yes", records = new Records(database()), env = {},
} = {}) {
  const asked = [];
  const visitors = [];
  const work = [];
  const all = {
    SITE,
    ANTHROPIC_API_KEY: "claude-key",
    LIMITS: { idFromName: (name) => name, get: () => ({ allow: async (...who) => (visitors.push(who), allowed) }) },
    ...env,
  };
  const request = new Request(`https://ezeekiel.example.net${path}`, { method, ...(method === "POST" && { body }) });
  // Node leaves out some headers that a browser and Cloudflare always send.
  const headers = new Headers({ ...(origin && { origin }), "cf-connecting-ip": "2001:db8:1:2:3:4:5:6", ...(method === "POST" && { "content-length": String(new TextEncoder().encode(body).length) }) });
  const seen = new Proxy(request, { get: (target, key) => (key === "headers" ? headers : typeof target[key] === "function" ? target[key].bind(target) : target[key]) });
  const fetch = async (url, options) => (asked.push({ url: String(url), headers: new Headers(options.headers), body: JSON.parse(options.body) }), outside());
  const response = await serve(seen, all, { records, later: (promise) => work.push(promise), fetch });
  return { response, asked, visitors, records, saved: async () => (await Promise.all(work), records.read(CHAT)) };
}

/** The lines of an answer, put together: { say, offer, start }. */
const heard = async (response) => {
  const pieces = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
  return { ...Object.assign({}, ...pieces), say: pieces.map(({ say = "" }) => say).join("") };
};

const quietly = async (work) => {
  const { error } = console;
  const lines = [];
  console.error = (...words) => lines.push(words.join(" "));
  try { return { result: await work(), lines: lines.join("\n") }; } finally { console.error = error; }
};

test("passes a question on to Claude Haiku, sends back only the spoken words, and saves both", async () => {
  const { response, asked, saved } = await send({ turns: ["Hi", "Hello!", "What can Jhoncarlo do?"], outside: () => claudeSays(["AI and ", "admin work."]) });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), SITE);
  assert.deepEqual(await heard(response), { say: "AI and admin work." });
  assert.deepEqual((await saved()).said.map(({ who, words }) => [who, words]), [["visitor", "What can Jhoncarlo do?"], ["ezeekiel", "AI and admin work."]]);

  const [{ url, headers, body }] = asked;
  assert.equal(url, "https://api.anthropic.com/v1/messages");
  assert.equal(headers.get("authorization"), "Bearer claude-key");
  assert.equal(body.model, "claude-haiku-5-5");
  assert.deepEqual(body.messages.map(({ role }) => role), ["user", "assistant", "user"]);
  for (const refused of ["temperature", "top_p", "top_k", "fallbacks"]) assert.ok(!(refused in body), refused);
});

test("Claude can offer buttons the page knows, and can start a message", async () => {
  const offer = async (input, more) => (await heard((await send({ outside: () => claudeSays(["Sure."], { uses: [["offer_buttons", input]], ...more }) })).response)).offer;
  assert.deepEqual(await offer(`{"buttons": ["cv", "credentials", "summary"]}`), ["cv", "credentials", "summary"]);
  assert.deepEqual(await offer(`{"buttons": ["cv", "cv", "toString", "delete everything", 4]}`), ["cv"]);
  for (const broken of [`{"buttons": "cv"}`, `{"butt`, `null`, ``]) assert.equal(await offer(broken), undefined, broken);
  assert.equal(await offer(`{"buttons": ["cv"]}`, { ending: "max_tokens" }), undefined);

  const { response, saved } = await send({ outside: () => claudeSays([], { uses: [["take_message", ""]] }) });
  assert.deepEqual(await heard(response), { start: "message", say: "" });
  assert.equal((await saved()).said.length, 1);
});

test("the page knows every button Claude can offer", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../../site/scripts/ezeekiel/talk.js", import.meta.url), "utf8");
  for (const name of Object.keys(BUTTONS)) assert.match(page, new RegExp(`^ +${name}: `, "m"), name);
  assert.deepEqual(TOOLS[0].input_schema.properties.buttons.items.enum, Object.keys(BUTTONS));
});

test("answers only this website, at three addresses", async () => {
  for (const path of ["/", "/message", "/emailed"]) {
    for (const origin of ["https://evil.example", "null", ""]) {
      const { response, asked } = await send({ path, origin });
      assert.equal(response.status, 403, origin);
      assert.equal(asked.length, 0);
    }
    assert.equal((await send({ path, method: "OPTIONS" })).response.status, 204);
    assert.equal((await send({ path, method: "GET" })).response.status, 405);
  }
  for (const path of ["/chats", "/toString", "/message/", "/emailed/"]) assert.equal((await send({ path })).response.status, 404, path);
});

test("refuses anything that is not a short conversation, before it costs money", async () => {
  const wrong = [
    "", "[]", "{}", "null", "4",
    ...[[], "Hi", [1], ["  "], ["Hi", "Hello"], ["x".repeat(501)], ["Hi", "x".repeat(2001), "Hi"], Array(15).fill("Hi"), [{ role: "system", content: "Hi" }]].map((turns) => JSON.stringify({ chat: CHAT, turns })),
    ...["", "1", CHAT.toUpperCase() + "'", { a: 1 }, undefined].map((chat) => JSON.stringify({ chat, turns: ["Hi"] })),
  ];
  for (const body of wrong) {
    const { response, asked, visitors } = await send({ body });
    assert.equal(response.status, 400, body.slice(0, 60));
    assert.equal(asked.length + visitors.length, 0);
  }
  assert.equal((await send({ body: "x".repeat(64_001) })).response.status, 413);
  assert.equal((await send({ turns: ["é".repeat(500)] })).response.status, 200);
});

test("says why when somebody has asked too much, and then leaves Claude alone", async () => {
  for (const [path, kind] of [["/", "question"], ["/message", "message"], ["/emailed", "emailed"]]) {
    for (const allowed of ["minute", "day"]) {
      const { response, asked, visitors } = await send({ path, allowed });
      assert.equal(response.status, 429);
      assert.deepEqual(await response.json(), { reason: allowed });
      assert.equal(asked.length, 0);
      assert.deepEqual(visitors, [["2001:db8:1:2", kind]]);
    }
  }
});

test("hides what went wrong from visitors, tells the owner, and still saves the question", async () => {
  for (const [status, type, words] of [[401, "authentication_error", "API key"], [429, "rate_limit_error", "limit"], [402, "billing_error", "402"], [529, "overloaded_error", "529"]]) {
    const { result, lines } = await quietly(() => send({ outside: () => claudeFails(status, type) }));
    assert.equal(result.response.status, 503);
    assert.deepEqual(await result.response.json(), { reason: "claude" });
    assert.match(lines, new RegExp(words));
    assert.ok(!lines.includes("claude-key"));
    assert.equal((await result.saved()).said.length, 1);
  }
});

test("always says something, also when Claude declines or stays silent", async () => {
  assert.match((await heard((await send({ outside: () => claudeSays([], { ending: "refusal" }) })).response)).say, /can’t help/);
  assert.match((await heard((await send({ outside: () => claudeSays([], { ending: "max_tokens" }) })).response)).say, /ask that again/);
});

test("an answer that breaks off ends as an error, and what was said is saved", async () => {
  await quietly(async () => {
    const { response, saved } = await send({ outside: () => claudeSays(["Half an"], { breaks: true }) });
    await assert.rejects(response.text());
    assert.equal((await saved()).said[1].words, "Half an");
  });
});

test("a chat goes on when the database is away", async () => {
  const { result, lines } = await quietly(async () => {
    const { response, saved } = await send({ records: { exchange: async () => { throw new Error("away"); }, read: () => null } });
    const { say } = await heard(response);
    await saved();
    return say;
  });
  assert.equal(result, "Hello");
  assert.match(lines, /not saved: away/);
});

test("saves a message, sends it nowhere, and remembers when the page has emailed it", async () => {
  const records = new Records(database());
  const first = await send({ path: "/message", records });
  assert.deepEqual(await first.response.json(), { emailed: false });
  assert.equal(first.asked.length, 0);
  const [kept] = (await first.saved()).said;
  assert.deepEqual([kept.name, kept.email, kept.words, kept.emailed], [MESSAGE.name, MESSAGE.email, MESSAGE.words, 0]);

  const mark = (ids) => send({ path: "/emailed", records, body: JSON.stringify(ids) });
  await mark({ id: MESSAGE.id, chat: MESSAGE.id }); // somebody else's chat
  assert.deepEqual(await (await send({ path: "/message", records })).response.json(), { emailed: false });
  assert.equal((await mark({ id: MESSAGE.id, chat: CHAT })).response.status, 204);
  const again = await send({ path: "/message", records });
  assert.deepEqual(await again.response.json(), { emailed: true }, "so pressing Send twice sends one email");
  assert.equal((await again.saved()).said.length, 1);
  assert.equal((await mark({ id: "1", chat: CHAT })).response.status, 400);
});

test("says so when a message could not be saved, and keeps the visitor out of the log", async () => {
  const broken = { message: async () => { throw new Error("away"); }, emailed: async () => { throw new Error("away"); } };
  for (const path of ["/message", "/emailed"]) {
    const { result, lines } = await quietly(() => send({ path, records: broken }));
    assert.equal(result.response.status, 503);
    assert.ok(lines.includes("away") && ![MESSAGE.name, MESSAGE.email, MESSAGE.words].some((part) => lines.includes(part)));
  }
});

test("refuses a message that could not be answered, and keeps line breaks out of the name", async () => {
  const wrong = [{ name: "" }, { name: "x".repeat(101) }, { email: "maria" }, { email: "a@b.c, d@e.f" }, { email: "Maria <a@b.c>" }, { words: " \n " }, { words: "x".repeat(3001) }, { words: 4 }, { id: "1" }, { chat: undefined }];
  for (const change of wrong) {
    const { response, asked, visitors } = await send({ path: "/message", body: JSON.stringify({ ...MESSAGE, ...change }) });
    assert.equal(response.status, 400, JSON.stringify(change).slice(0, 50));
    assert.equal(asked.length + visitors.length, 0);
  }
  const { saved } = await send({ path: "/message", body: JSON.stringify({ ...MESSAGE, name: " Maria\r\nBcc: x@y.z\u2028 " }) });
  assert.equal((await saved()).said[0].name, "Maria Bcc: x@y.z");
});

test("counts per minute, per visitor and per day, for questions and messages apart", async () => {
  let now = Date.parse("2026-12-23T10:00:00Z");
  const store = storage();
  const counter = new Counter(store, () => now);
  const most = MOST.question;

  for (let i = 0; i < most.perMinute; i++) assert.equal(await counter.allow("a", "question"), "yes");
  assert.equal(await counter.allow("a", "question"), "minute");
  assert.equal(await counter.allow("a", "message"), "yes");
  assert.equal(await counter.allow("b", "question"), "yes");
  now += 60_001;
  for (let i = most.perMinute; i < most.perVisitor; i++) {
    assert.equal(await counter.allow("a", "question"), "yes");
    now += 10_000;
  }
  now += 60_001;
  assert.equal(await counter.allow("a", "question"), "day");

  for (let i = most.perVisitor + 1; i < most.perDay; i++) assert.equal(await counter.allow(`visitor ${i}`, "question"), "yes");
  assert.equal(await counter.allow("late", "question"), "day");
  assert.equal(await counter.allow("late", "message"), "yes");
  now += 86_400_000;
  assert.equal(await counter.allow("a", "question"), "yes");
});

test("a restart gives nobody new tries, and no address is ever stored", async () => {
  let now = Date.parse("2026-12-23T10:00:00Z");
  const store = storage();
  const address = "203.0.113.7";
  const ask = () => new Counter(store, () => now).allow(address, "message"); // Cloudflare restarts it after every pause
  for (let i = 0; i < MOST.message.perMinute; i++) assert.equal(await ask(), "yes");
  assert.equal(await ask(), "minute");
  for (let i = MOST.message.perMinute; i < MOST.message.perVisitor; i++) {
    now += 60_001;
    assert.equal(await ask(), "yes");
  }
  now += 60_001;
  assert.equal(await ask(), "day");
  assert.ok(!JSON.stringify([...store.kept]).includes(address));

  const yesterday = [...store.kept.keys()].filter((key) => key.startsWith("message "));
  now += 86_400_000;
  assert.equal(await ask(), "yes");
  assert.ok(yesterday.length === 1 && !store.kept.has(yesterday[0]), "yesterday's visitors are forgotten");
});

test("chats disappear after a week, with their messages, and both pages and Ezeekiel say so", async () => {
  let now = Date.parse("2026-01-01T00:00:00Z");
  const records = new Records(database(), () => now);
  await records.exchange(CHAT, "Hi", "Hello");
  await records.message(MESSAGE);
  now += KEPT_DAYS * 86_400_000 - 1;
  const young = "77777777-2222-4333-8444-555555555555";
  await records.exchange(young, "Hi", "");
  await records.clear();
  assert.ok(await records.read(CHAT));
  now += 2;
  await records.clear();
  assert.equal(await records.read(CHAT), null);
  assert.ok(await records.read(young));
  assert.equal(KEPT_DAYS, 7);
  const legal = content.legal.privacy.map(({ words }) => words).join(" ");
  for (const words of [content.ezeekiel.privacy, legal, instructions(content, "")]) assert.ok(words.includes(`saved for ${KEPT_DAYS} days`));
});

test("Ezeekiel knows the facts on the page, and nothing that is private", () => {
  const words = instructions(content, "2026-12-23");
  for (const fact of [content.contact.email, content.courses[0].title, content.experience[0].title, content.skills.main.items[0]]) assert.ok(words.includes(fact), fact);
  assert.ok(!words.includes("undefined"));
});

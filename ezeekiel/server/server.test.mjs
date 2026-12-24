// Checks the conversation, the limits and the front door, without the internet and at no cost.

import assert from "node:assert/strict";
import { test } from "node:test";
import content from "../../content/portfolio.json" with { type: "json" };
import { database } from "../records/database.test-help.mjs";
import { KEPT_DAYS, Records } from "../records/records.js";
import { FACES } from "../robot/face.js";
import { chat } from "./chat.js";
import { FEELINGS } from "./feelings.js";
import { instructions } from "./instructions.js";
import { Counter, MOST, visitorOf } from "./limits.js";
import { code } from "./message.js";
import { serve } from "./server.js";
import { CHAT, claudeFails, claudeSays, heard, MESSAGE, quietly, send, SITE } from "./server.test-help.mjs";
import { storage } from "./storage.test-help.mjs";
import { BUTTONS, TOOLS } from "./tools.js";

const PATHS = ["/", "/address", "/code", "/message", "/voice"];
const BODIES = { "/message": { ...MESSAGE, code: "123456" }, "/voice": { words: "Hello" } };

test("passes a question on to Claude Haiku, sends back only the spoken words, and saves both", async () => {
  const { response, asked, saved } = await send({ turns: ["Hi", "Hello!", "What can Jhoncarlo do?"], claude: () => claudeSays(["AI and ", "admin work."]) });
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
  const offer = async (input, more) => (await heard((await send({ claude: () => claudeSays(["Sure."], { uses: [["offer_buttons", input]], ...more }) })).response)).offer;
  assert.deepEqual(await offer(`{"buttons": ["cv", "credentials", "summary"]}`), ["cv", "credentials", "summary"]);
  assert.deepEqual(await offer(`{"buttons": ["cv", "cv", "toString", "delete everything", 4]}`), ["cv"]);
  for (const broken of [`{"buttons": "cv"}`, `{"butt`, `null`, ``]) assert.equal(await offer(broken), undefined, broken);
  assert.equal(await offer(`{"buttons": ["cv"]}`, { ending: "max_tokens" }), undefined);

  const { response, saved } = await send({ claude: () => claudeSays([], { uses: [["take_message", ""]] }) });
  assert.deepEqual(await heard(response), { start: "message", say: "" });
  assert.equal((await saved()).said.length, 1);
});

test("the feeling at the beginning of an answer goes to his face, and never into his words", async () => {
  const answered = async (words, more) => {
    const { response, saved } = await send({ claude: () => claudeSays(words, more) });
    return { ...(await heard(response)), kept: (await saved()).said[1]?.words };
  };
  for (const words of [["[happy] Hello!"], ["[", "hap", "py", "]", " ", "Hel", "lo!"], ["\n[Happy]\n\nHello!"], ["[happy]Hello!"]]) {
    assert.deepEqual(await answered(words), { feel: "happy", say: "Hello!", kept: "Hello!" }, words.join("|"));
  }
  // Anything else is not a feeling. Words in brackets that he can't feel are left out, and all other words are kept.
  assert.deepEqual(await answered(["[calm] Hello!"]), { say: "Hello!", kept: "Hello!" });
  assert.deepEqual(await answered(["[toString] Hello!"]), { say: "Hello!", kept: "Hello!" });
  for (const words of ["Hello [happy] you", "[1] is a number", "[a list of many things] is long", "[", "[happy"]) assert.deepEqual(await answered([words]), { say: words, kept: words });

  assert.deepEqual(await answered(["[happy]"], { uses: [["take_message", ""]] }), { start: "message", say: "", kept: undefined });
  const silent = await answered(["[happy]"]);
  assert.match(silent.say, /ask that again/);
  assert.equal(silent.feel, "embarrassed");
});

test("he can show every feeling that Claude can choose, and Claude knows them all", () => {
  const words = instructions(content, "");
  for (const feeling of Object.keys(FEELINGS)) {
    assert.ok(Object.hasOwn(FACES, feeling), feeling);
    assert.ok(words.includes(`[${feeling}] `), feeling);
  }
});

test("the page knows every button Claude can offer", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../../site/scripts/ezeekiel/talk.js", import.meta.url), "utf8");
  for (const name of Object.keys(BUTTONS)) assert.match(page, new RegExp(`^ +${name}: `, "m"), name);
  assert.deepEqual(TOOLS[0].input_schema.properties.buttons.items.enum, Object.keys(BUTTONS));
});

test("the page never sends more than the server accepts", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../../site/scripts/ezeekiel/talk.js", import.meta.url), "utf8");
  const limit = (pattern) => Number(pattern.exec(page)[1].replace("_", ""));
  const [turns, reply, question, name, words] = [/MOST_TURNS = (\d+)/, /MOST_REPLY = ([\d_]+)/, /question: .* most: (\d+)/, /name: .* most: (\d+)/, /words: .* most: (\d+)/].map(limit);

  const chatOf = (turns, reply, question) => JSON.stringify({ chat: CHAT, turns: Array.from({ length: turns }, (_, i) => "x".repeat(i % 2 ? reply : question)) });
  assert.ok(chat.read(chatOf(turns, reply, question)));
  for (const tooMuch of [[turns + 2, reply, question], [turns, reply + 1, question], [turns, reply, question + 1]]) assert.equal(chat.read(chatOf(...tooMuch)), null);

  const messageOf = (name, words) => JSON.stringify({ ...MESSAGE, name: "x".repeat(name), words: "x".repeat(words) });
  assert.ok(code.read(messageOf(name, words)));
  for (const tooMuch of [[name + 1, words], [name, words + 1]]) assert.equal(code.read(messageOf(...tooMuch)), null);
});

test("answers only this website, at five addresses", async () => {
  for (const path of PATHS) {
    for (const origin of ["https://evil.example", "null", ""]) {
      const { response, asked } = await send({ path, origin });
      assert.equal(response.status, 403, origin);
      assert.equal(asked.length, 0);
    }
    assert.equal((await send({ path, method: "OPTIONS" })).response.status, 204);
    assert.equal((await send({ path, method: "GET" })).response.status, 405);
  }
  for (const path of ["/chats", "/toString", "/message/", "/emailed", "/code/"]) assert.equal((await send({ path })).response.status, 404, path);
});

test("without a stand-in, the server uses the real internet", async () => {
  const { fetch } = globalThis;
  const asked = [];
  globalThis.fetch = async (url) => (asked.push(String(url)), Response.json({ Status: 3 }));
  try {
    const headers = { get: (name) => ({ Origin: SITE, "Content-Length": "30" })[name] ?? null };
    const request = { url: "https://ezeekiel.example.net/address", method: "POST", headers, text: async () => JSON.stringify({ email: "a@b.example" }) };
    const limits = { idFromName: (name) => name, get: () => ({ allow: async () => "yes" }) };
    assert.equal((await serve(request, { SITE, LIMITS: limits }, {})).status, 422);
    assert.equal(asked.length, 1);
  } finally {
    globalThis.fetch = fetch;
  }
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
  for (const [path, kind] of [["/", "question"], ["/address", "address"], ["/code", "code"], ["/message", "message"], ["/voice", "voice"]]) {
    for (const allowed of ["minute", "day"]) {
      const { response, asked, visitors } = await send({ path, allowed, ...(BODIES[path] && { body: BODIES[path] }) });
      assert.equal(response.status, 429);
      assert.deepEqual(await response.json(), { reason: allowed });
      assert.equal(asked.length, 0);
      assert.deepEqual(visitors, [["2001:db8:1:2", kind]]);
    }
  }
});

test("hides what went wrong from visitors, tells the owner, and still saves the question", async () => {
  for (const [status, type, words] of [[401, "authentication_error", "API key"], [429, "rate_limit_error", "limit"], [402, "billing_error", "402"], [529, "overloaded_error", "529"]]) {
    const { result, lines } = await quietly(() => send({ claude: () => claudeFails(status, type) }));
    assert.equal(result.response.status, 503);
    assert.deepEqual(await result.response.json(), { reason: "claude" });
    assert.match(lines, new RegExp(words));
    assert.ok(!lines.includes("claude-key"));
    assert.equal((await result.saved()).said.length, 1);
  }
});

test("always says something, also when Claude declines or stays silent", async () => {
  assert.match((await heard((await send({ claude: () => claudeSays([], { ending: "refusal" }) })).response)).say, /unable to help/);
  assert.match((await heard((await send({ claude: () => claudeSays([], { ending: "max_tokens" }) })).response)).say, /ask that again/);
});

test("an answer that breaks off ends as an error, and what was said is saved", async () => {
  await quietly(async () => {
    const { response, saved } = await send({ claude: () => claudeSays(["Half an"], { breaks: true }) });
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

test("one IPv6 block is one visitor, however its addresses are written", () => {
  const visitor = (address) => visitorOf(new Request("https://ezeekiel.example.net/", { headers: { "CF-Connecting-IP": address } }));
  for (const address of ["2001:db8:1:2:3:4:5:6", "2001:DB8:1:2::6", "2001:0db8:0001:0002:a:b:c:d", "2001:db8:1:2::"]) {
    assert.equal(visitor(address), "2001:db8:1:2", address);
  }
  for (const address of ["2001:db8::1:2:3:4", "2001:db8::5:6:7:8"]) assert.equal(visitor(address), "2001:db8:0:0", address);
  assert.equal(visitor("::1"), "0:0:0:0");
  assert.equal(visitor("::ffff:203.0.113.7"), "203.0.113.7");
  assert.equal(visitor("203.0.113.7"), "203.0.113.7");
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

test("Ezeekiel knows which certificates can be opened on the page", () => {
  const [first] = content.courses;
  const proof = (course) => instructions({ ...content, courses: [course], education: [] }, "").match(/"proof": "([^"]+)"/)?.[1];
  assert.equal(proof({ ...first, verify: "https://example.org/proof" }), "a link to the provider");
  assert.equal(proof({ ...first, verify: undefined }), "a picture");
});

test("Ezeekiel knows a degree that is still being studied for has not been finished", () => {
  const school = { title: "Bachelor of Science", school: "A college", from: 2026, to: 2027 };
  assert.ok(instructions({ ...content, education: [{ ...school, expected: true }] }, "").includes(`"to": "2027, expected: he is still studying"`));
  assert.ok(instructions({ ...content, education: [school] }, "").includes(`"to": 2027`));
});

test("Ezeekiel knows the projects Jhoncarlo built, where their code is, and that one of them is himself", () => {
  const project = { name: "A tool", year: 2026, about: "It helps.", madeWith: "Python", code: "https://example.org/code" };
  const words = (projects) => instructions({ ...content, projects }, "");
  assert.ok(words([project]).includes(`"code": "${project.code}"`) && !words([project]).includes("that is you"));
  assert.ok(words([{ ...project, assistant: true }]).includes(`"name": "A tool, and that is you"`));
  for (const { name } of content.projects) assert.ok(instructions(content, "").includes(`"name": "${name}`), name);
});

test("Ezeekiel knows that his voice and sound effects are off until the visitor switches them on", () => {
  const words = instructions(content, "");
  assert.ok(words.includes("two switches, Voice and Sound, both off at first") && words.includes("can switch each of them on"));
});

test("Ezeekiel gets every date the way people say it, because his voice reads it aloud", () => {
  const words = instructions({ ...content, courses: [{ ...content.courses[0], completed: "2026-12-04" }] }, "");
  assert.ok(words.includes(`"completed": "December 4, 2026"`));
  assert.doesNotMatch(words, /"\d{4}-\d{2}-\d{2}"/);
});

test("Ezeekiel knows the facts on the page, and nothing that is private", () => {
  const words = instructions(content, "2026-12-23");
  for (const fact of [content.contact.email, content.courses[0].title, content.experience[0].title, content.skills.main.items[0]]) assert.ok(words.includes(fact), fact);
  assert.ok(!words.includes("undefined") && !words.includes(".webp"));
});

// Checks how a message reaches Jhoncarlo: only from a real address, only with the code, and only in friendly words.

import assert from "node:assert/strict";
import { test } from "node:test";
import { database } from "../records/database.test-help.mjs";
import { Records } from "../records/records.js";
import { Code, CODE_LASTS, MOST_TRIES } from "./codes.js";
import { CHAT, claudeFails, codes, mailServers, MESSAGE, quietly, send, verdict } from "./server.test-help.mjs";
import { storage } from "./storage.test-help.mjs";

const friendly = () => verdict(true);
const askFor = (options) => send({ path: "/code", body: MESSAGE, claude: friendly, ...options });
const helperGot = ({ asked }) => asked.filter(({ host }) => host === "script.google.com").map(({ body }) => body);

/** One visitor's whole way: asks for a code, reads it in the email, and sends the message with it. */
async function visitor({ records = new Records(database()), now, ...options } = {}) {
  const env = { CODES: codes(now) };
  const first = await askFor({ env, records, ...options });
  const [{ code }] = helperGot(first);
  return { code, env, records, sendWith: (change = {}) => send({ path: "/message", env, records, ...options, body: { ...MESSAGE, code, ...change } }) };
}

test("an address that can't receive email is found out at once, and a slip of the finger is put right", async () => {
  const check = async (email, answer) => {
    const { response, asked } = await send({ path: "/address", body: { email }, outside: answer && { "cloudflare-dns.com": answer } });
    return { status: response.status, ...(await response.json()), asked };
  };
  const good = await check("maria@example.org");
  assert.deepEqual([good.status, good.reason], [200, undefined]);
  assert.equal(good.asked[0].url, "https://cloudflare-dns.com/dns-query?name=example.org&type=MX");
  assert.ok(!good.asked[0].url.includes("maria"), "only the part behind the @ is looked up");

  const slip = await check("maria@GMIAL.com");
  assert.deepEqual([slip.status, slip.reason, slip.instead, slip.asked.length], [422, "address", "gmail.com", 0]);
  assert.deepEqual([(await check("x@mailinator.com")).reason], ["address"]);
  for (const answer of [() => Response.json({ Status: 3 }), () => Response.json({ Status: 0 }), () => mailServers("0 .")]) assert.equal((await check("a@nowhere.example", answer)).reason, "address");
  // When the address book can't be asked, the code decides.
  const { result, lines } = await quietly(async () => {
    const answers = [() => Response.json({ Status: 2 }), () => new Response("busy", { status: 500 }), () => { throw new Error("away"); }];
    return Promise.all(answers.map(async (answer) => (await check("a@b.example", answer)).status));
  });
  assert.deepEqual(result, [200, 200, 200]);
  assert.ok(lines.includes("away") && !lines.includes("a@b.example"));
  for (const email of ["maria", "a@b.c, d@e.f", "Maria <a@b.c>", "", 4]) assert.equal((await check(email)).status, 400, email);
});

test("a place that names no mail server still receives email at its own address, as the rules of email say", async () => {
  const book = (records) => (url) => Response.json(records[new URL(url).searchParams.get("type")] ?? { Status: 0 });
  const check = async (records) => {
    const { response, asked } = await send({ path: "/address", body: { email: "maria@small.example" }, outside: { "cloudflare-dns.com": book(records) } });
    return { status: response.status, asked: asked.map(({ url }) => new URL(url).searchParams.get("type")) };
  };
  const ipv4 = { Status: 0, Answer: [{ type: 1, data: "192.0.2.10" }] };
  const ipv6 = { Status: 0, Answer: [{ type: 28, data: "2001:db8::10" }] };
  assert.deepEqual(await check({ A: ipv4 }), { status: 200, asked: ["MX", "A", "AAAA"] });
  assert.equal((await check({ AAAA: ipv6 })).status, 200);
  assert.equal((await check({})).status, 422, "no mail server and no address of its own");
  // "0 ." says that a place receives no email at all, whatever addresses it has.
  assert.equal((await check({ MX: { Status: 0, Answer: [{ type: 15, data: "0 ." }] }, A: ipv4 })).status, 422);
  assert.deepEqual(await check({ MX: { Status: 0, Answer: [{ type: 15, data: "10 mail.small.example." }] } }), { status: 200, asked: ["MX"] });
});

test("the code goes to the visitor's address, and nothing is saved or passed on yet", async () => {
  const { response, asked, saved } = await askFor();
  assert.deepEqual([response.status, await response.json()], [200, { sent: true }]);
  const [order, ...more] = helperGot({ asked });
  assert.deepEqual([order.kind, order.to, more], ["code", MESSAGE.email, []]);
  assert.match(order.code, /^\d{6}$/);
  assert.deepEqual(Object.keys(order).sort(), ["code", "key", "kind", "to"], "a stranger's email never carries what somebody typed");
  assert.equal(order.key, "helper-key", "the helper does nothing without its key");
  assert.equal(await saved(), null);
});

test("with the right code the message is saved and emailed to Jhoncarlo, once", async () => {
  const { sendWith } = await visitor();
  const first = await sendWith();
  assert.deepEqual(await first.response.json(), { saved: true, emailed: true });
  assert.deepEqual(helperGot(first), [{ kind: "message", name: MESSAGE.name, email: MESSAGE.email, words: MESSAGE.words, key: "helper-key" }]);
  const [kept] = (await first.saved()).said;
  assert.deepEqual([kept.name, kept.email, kept.words, kept.emailed], [MESSAGE.name, MESSAGE.email, MESSAGE.words, 1]);

  const again = await sendWith();
  assert.deepEqual(await again.response.json(), { saved: true, emailed: true });
  assert.equal(helperGot(again).length, 0, "pressing Send twice sends one email");
  assert.equal((await again.saved()).said.length, 1);
});

test("without the right code, or with anything changed after it, nothing is passed on", async () => {
  const { code, sendWith } = await visitor();
  const other = String((Number(code) + 1) % 1e6).padStart(6, "0");
  for (const change of [{ code: other }, { email: "somebody@else.example" }, { words: "Something else" }, { name: "Somebody else" }]) {
    const { response, saved, asked } = await sendWith(change);
    assert.deepEqual([response.status, await response.json()], [422, { reason: "code" }]);
    assert.deepEqual([await saved(), asked.length], [null, 0]);
  }
  assert.deepEqual(await (await send({ path: "/message", body: { ...MESSAGE, code } })).response.json(), { reason: "old" }, "a code for another message");
  for (const wrong of ["12345", "1234567", "abcdef", 123456, undefined]) assert.equal((await sendWith({ code: wrong })).response.status, 400, wrong);
});

test("a code can't be guessed: it takes a few tries, also at the same moment, and works for ten minutes", async () => {
  let now = Date.parse("2026-12-23T10:00:00Z");
  const store = storage();
  const code = new Code(store, () => now);
  const right = await code.make("this message");
  const wrong = right === "000000" ? "000001" : "000000";
  assert.match(right, /^\d{6}$/);
  assert.ok(!JSON.stringify([...store.kept]).includes(right), "the code itself is never stored");
  const answers = await Promise.all(Array.from({ length: 20 }, () => code.check("this message", wrong)));
  assert.equal(answers.filter((answer) => answer === "code").length, MOST_TRIES);
  assert.equal(await code.check("this message", right), "old", "after too many tries the right one is worth nothing either");

  const next = await code.make("this message");
  now += CODE_LASTS - 1;
  assert.equal(await code.check("this message", next), "yes");
  now += 2;
  assert.equal(await code.check("this message", next), "old");
  assert.equal(await new Code(storage()).check("this message", next), "old");
});

test("rude or sexual words are kindly refused, and Claude sees neither the name nor the address", async () => {
  const refused = await askFor({ claude: () => verdict(false) });
  assert.deepEqual([refused.response.status, await refused.response.json()], [422, { reason: "rude" }]);
  assert.equal(helperGot(refused).length, 0);
  assert.deepEqual(await (await askFor({ claude: () => verdict(false, "refusal") })).response.json(), { reason: "rude" });

  const { asked } = await askFor();
  const { body } = asked.find(({ host }) => host === "api.anthropic.com");
  assert.equal(body.model, "claude-haiku-5-5");
  assert.ok(body.messages[0].content.includes(MESSAGE.words));
  assert.ok(![MESSAGE.name, MESSAGE.email].some((part) => JSON.stringify(body).includes(part)));
});

test("a friendly message is never lost because the check is away", async () => {
  for (const claude of [() => claudeFails(529, "overloaded_error"), () => verdict(true, "max_tokens"), () => verdict(true, "schema_enforcement_failed")]) {
    const { result, lines } = await quietly(() => askFor({ claude }));
    assert.deepEqual(await result.response.json(), { sent: true });
    assert.match(lines, /not checked/);
    assert.ok(!lines.includes(MESSAGE.words));
  }
});

test("nobody's mailbox can be filled with codes", async () => {
  const { response, visitors, asked } = await askFor({ allowed: (who, kind) => (kind === "mailbox" ? "day" : "yes") });
  assert.deepEqual([response.status, await response.json()], [429, { reason: "day" }]);
  assert.deepEqual(visitors, [["2001:db8:1:2", "code"], [MESSAGE.email, "mailbox"]]);
  assert.equal(helperGot({ asked }).length, 0);
});

test("says so when an email can't go out, and keeps the visitor out of the log", async () => {
  const problems = [() => new Response("<html>Google has a problem</html>"), () => Response.json({ sent: false, reason: "quota" }), () => { throw new Error("away"); }];
  for (const helper of problems) {
    const { result, lines } = await quietly(() => askFor({ outside: { "script.google.com": helper } }));
    assert.deepEqual([result.response.status, await result.response.json()], [503, { reason: "email" }]);
    assert.ok(lines && ![MESSAGE.name, MESSAGE.email, MESSAGE.words, "secret"].some((part) => lines.includes(part)), lines);
  }
  const { result } = await quietly(() => askFor({ env: { HELPER_URL: undefined } }));
  assert.equal(result.response.status, 503);

  // The message itself is saved first, so it is safe when its email fails.
  let away = false;
  const { sendWith } = await visitor({ outside: { "script.google.com": () => (away ? problems[0]() : Response.json({ sent: true })) } });
  away = true;
  const { result: second } = await quietly(() => sendWith());
  assert.deepEqual(await second.response.json(), { saved: true, emailed: false });
  assert.equal((await second.saved()).said[0].emailed, 0);
});

test("says so when a message could not be saved", async () => {
  const { sendWith } = await visitor({ records: { message: async () => { throw new Error("away"); }, read: () => null } });
  const { result, lines } = await quietly(() => sendWith());
  assert.deepEqual([result.response.status, await result.response.json()], [503, { reason: "message" }]);
  assert.ok(lines.includes("away") && ![MESSAGE.name, MESSAGE.email, MESSAGE.words].some((part) => lines.includes(part)));
});

test("refuses a message that could not be answered, and keeps line breaks out of the name", async () => {
  const wrong = [{ name: "" }, { name: "x".repeat(101) }, { email: "maria" }, { email: "a@b.c, d@e.f" }, { email: "Maria <a@b.c>" }, { words: " \n " }, { words: "x".repeat(3001) }, { words: 4 }, { id: "1" }, { chat: undefined }];
  for (const path of ["/code", "/message"]) {
    for (const change of wrong) {
      const { response, asked, visitors } = await send({ path, body: { ...MESSAGE, code: "123456", ...change } });
      assert.equal(response.status, 400, JSON.stringify(change).slice(0, 50));
      assert.equal(asked.length + visitors.length, 0);
    }
  }
  const { sendWith } = await visitor({ body: { ...MESSAGE, name: " Maria\r\nBcc: x@y.z\u2028 " } });
  const { saved } = await sendWith({ name: " Maria\r\nBcc: x@y.z\u2028 " });
  assert.equal((await saved()).said[0].name, "Maria Bcc: x@y.z");
  assert.equal((await saved()).id, CHAT);
});

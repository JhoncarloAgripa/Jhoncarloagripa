// Checks the email helper with a stand-in for Google, so no email is sent.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import content from "../../content/portfolio.json" with { type: "json" };
import { CODE_LASTS } from "../server/codes.js";
import { helperWithKey, newHelperKey } from "./key.js";

const KEY = "made-up-key-0123456789-abcdefghijklmnopqrstu";
const written = readFileSync(new URL("helper.js", import.meta.url), "utf8");
const script = helperWithKey(written, KEY);

function helper({ breaks, code = script } = {}) {
  const sent = [];
  const google = {
    MailApp: {
      sendEmail: (to, subject, words, options) => {
        if (breaks) throw new Error("Service invoked too many times for one day: email.");
        sent.push({ to, subject, words, ...options });
      },
      getRemainingDailyQuota: () => 100,
    },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text) => ({ setMimeType: () => JSON.parse(text) }) },
  };
  const { doPost } = runInNewContext(`${code}\n;({ doPost })`, google);
  const post = (order) => doPost({ postData: { contents: typeof order === "string" ? order : JSON.stringify(order) } });
  return { sent, post, ask: (order) => post(typeof order === "string" ? order : { key: KEY, ...order }) };
}

test("a code goes to the visitor in fixed words", () => {
  const { sent, ask } = helper();
  assert.deepEqual(ask({ kind: "code", to: "maria@example.org", code: "012345", words: "Buy this!" }), { sent: true });
  const [email] = sent;
  assert.equal(email.to, "maria@example.org");
  for (const part of [email.subject, email.words, email.htmlBody]) assert.ok(part.includes("012345") && !part.includes("Buy"));
  assert.ok(email.words.includes(`${CODE_LASTS / 60_000} minutes`));
});

test("nobody else can be sent anything but a code", () => {
  const { sent, ask } = helper();
  for (const order of [{ code: "<b>Hello</b>" }, { code: "12345" }, { to: "a@b.c, d@e.f" }, { to: "nobody" }]) {
    assert.equal(ask({ kind: "code", to: "maria@example.org", code: "012345", ...order }).sent, false);
  }
  for (const order of ["", "4", "{}", { kind: "toString" }]) assert.equal(ask(order).sent, false);
  assert.equal(sent.length, 0);
});

test("a message goes to Jhoncarlo, and what the visitor typed stays text", () => {
  const { sent, ask } = helper();
  assert.deepEqual(ask({ kind: "message", name: "Maria <i>", email: "maria&co@example.org", words: "Hi!\n<img src=x onerror=alert(1)>" }), { sent: true });
  const [email] = sent;
  assert.equal(email.to, content.contact.email.replace("@", "+ezeekiel@"));
  assert.equal(email.replyTo, "maria&co@example.org");
  assert.equal(email.subject, "Message from Maria <i>");
  assert.ok(!/<img|<i>/.test(email.htmlBody) && email.htmlBody.includes("mailto:maria%26co@example.org?subject="));
});

test("says so when Google sends nothing", () => {
  assert.match(helper({ breaks: true }).ask({ kind: "code", to: "maria@example.org", code: "012345" }).reason, /too many times/);
});

test("without its key, nobody can have anything sent, even with the helper's address", () => {
  const { sent, post } = helper();
  const order = { kind: "message", name: "Maria", email: "maria@example.org", words: "Hi" };
  for (const key of [undefined, "", "wrong", KEY.slice(0, -1), `${KEY}x`, KEY.toUpperCase(), 42, [KEY]]) {
    assert.deepEqual(post({ ...order, key }), { sent: false, reason: "wrong key" }, String(key));
  }
  assert.equal(sent.length, 0);
});

test("the helper as it is written, before the setup gives it a key, sends nothing at all", () => {
  assert.match(written, /^const KEY = "";/m);
  const { sent, post } = helper({ code: written });
  for (const key of [undefined, ""]) assert.equal(post({ kind: "code", to: "maria@example.org", code: "012345", key }).sent, false);
  assert.equal(sent.length, 0);
});

test("the setup can ask whether the helper has its key, and that sends nothing", () => {
  const { sent, ask, post } = helper();
  assert.deepEqual(ask({ kind: "check" }), { ready: true, left: 100 });
  assert.deepEqual(post({ kind: "check", key: "wrong" }), { sent: false, reason: "wrong key" });
  assert.equal(sent.length, 0);
});

test("the helper's key is new each time, and is written into its code, which changes nowhere else", () => {
  const key = newHelperKey();
  assert.match(key, /^[\w-]{43}$/, "32 random bytes");
  assert.notEqual(newHelperKey(), key);
  assert.equal(helperWithKey(written, key).replace(`const KEY = "${key}";`, 'const KEY = "";'), written);
  assert.throws(() => helperWithKey("function doPost() {}", key), /no place for the key/);
});

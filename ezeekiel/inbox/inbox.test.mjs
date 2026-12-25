// Checks the inbox without the internet: who gets in, and what they see.

import assert from "node:assert/strict";
import { test } from "node:test";
import { database } from "../records/database.test-help.mjs";
import { PER_PAGE, Records } from "../records/records.js";
import { Counter, MOST } from "../server/limits.js";
import { storage } from "../server/storage.test-help.mjs";
import { inbox } from "./inbox.js";
import { isSignedIn, startSession } from "./session.js";

const HOME = "https://inbox.example.net";
const PASSWORD = "correct horse battery";
const NOW = Date.parse("2026-12-23T04:00:00Z"); // noon in the Philippines
const id = (n) => `${String(n).padStart(8, "0")}-2222-4333-8444-555555555555`;

async function open(path = "/", { cookie, method = "GET", form, origin = HOME, records = new Records(database()), password = PASSWORD, address = "203.0.113.7", tries = { allow: async () => "yes" }, now = NOW } = {}) {
  const request = new Request(`${HOME}${path}`, { method, ...(method === "POST" && { body: new URLSearchParams(form) }) });
  const headers = new Headers({ "CF-Connecting-IP": address, ...(cookie && { cookie }), ...(origin && { origin }), "content-type": "application/x-www-form-urlencoded" });
  const seen = new Proxy(request, { get: (target, key) => (key === "headers" ? headers : typeof target[key] === "function" ? target[key].bind(target) : target[key]) });
  const env = { INBOX_PASSWORD: password, TRIES: { idFromName: (name) => name, get: () => tries } };
  const response = await inbox(seen, env, { records, now: () => now, files: { "/styles/inbox.css": { type: "text/css", body: "p{}" } } });
  return { response, text: await response.text() };
}
const signedIn = async (now = NOW, password = PASSWORD) => `other=1; __Host-inbox=${(await startSession(password, now)).value}`;

async function filled() {
  let now = NOW - 3 * 86_400_000;
  const records = new Records(database(), () => now);
  await records.exchange(id(1), "Can he use Python?", "Yes, Python is one of his skills.");
  now = NOW - 60_000;
  await records.exchange(id(2), "<script>alert(1)</script>", "That is only text.");
  await records.message({ id: id(9), chat: id(2), name: `Eve "<b>"`, email: "eve@example.org", words: "Hello <img src=x>\nBye" });
  return records;
}

test("shows nothing to anybody who is not signed in", async () => {
  const records = await filled();
  const old = await signedIn(NOW - 31 * 86_400_000);
  const forged = (await signedIn()).replace(/.$/, (last) => (last === "0" ? "1" : "0"));
  const longer = (await signedIn()).replace(/=\d{13}/, `=${NOW + 9e11}`);
  for (const cookie of [undefined, "__Host-inbox=", "__Host-inbox=1", old, forged, longer, await signedIn(NOW, "another password")]) {
    for (const path of ["/", `/chat/${id(1)}`, "/?find=python", "/nothing"]) {
      const { text } = await open(path, { cookie, records });
      assert.ok(text.includes("Password") && !/Python|chat\//i.test(text), `${path} ${cookie}`);
    }
    await open(`/chat/${id(1)}/delete`, { cookie, records, method: "POST" });
  }
  assert.ok(await records.read(id(1)), "nor lets them delete anything");
});

test("the right password signs in for 30 days, and only from its own page", async () => {
  const { response } = await open("/sign-in", { method: "POST", form: { password: PASSWORD } });
  assert.equal(response.status, 303);
  const cookie = response.headers.get("Set-Cookie");
  assert.match(cookie, /^__Host-inbox=\d{13}\.[0-9a-f]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=2592000$/);
  assert.ok((await open("/", { cookie: cookie.split(";")[0] })).text.includes("No chats yet"));

  for (const password of ["", "wrong", `${PASSWORD} `, "x".repeat(501)]) {
    const wrong = await open("/sign-in", { method: "POST", form: { password } });
    assert.equal(wrong.response.status, 401, password);
    assert.equal(wrong.response.headers.get("Set-Cookie"), null);
  }
  for (const origin of ["https://evil.example", "null", ""]) {
    assert.equal((await open("/sign-in", { method: "POST", form: { password: PASSWORD }, origin })).response.status, 403);
  }
  const out = await open("/sign-out", { method: "POST", cookie: await signedIn() });
  assert.match(out.response.headers.get("Set-Cookie"), /^__Host-inbox=; .*Max-Age=0$/);
});

test("nobody can go on guessing the password", async () => {
  let now = NOW;
  const tries = new Counter(storage(), () => now);
  const signIn = async (password, address) => (await open("/sign-in", { method: "POST", form: { password }, address, tries, now })).response.status;

  for (let i = 0; i < MOST.signIn.perMinute; i++) assert.equal(await signIn("wrong"), 401);
  assert.equal(await signIn(PASSWORD), 429, "even the right password has to wait");
  assert.equal(await signIn(PASSWORD, "198.51.100.4"), 303, "somebody else does not");
  now += 61_000;
  assert.equal(await signIn(PASSWORD), 303);

  for (let i = MOST.signIn.perMinute + 1; i < MOST.signIn.perVisitor; i++) {
    now += 61_000;
    assert.equal(await signIn("wrong"), 401);
  }
  now += 61_000;
  assert.equal(await signIn(PASSWORD), 429, "enough for one day");

  const home = (end) => `2001:db8:1:2:${end}`; // one household has a whole block of addresses
  for (let i = 0; i < MOST.signIn.perMinute; i++) assert.equal(await signIn("wrong", home(`:${i + 1}`)), 401);
  assert.equal(await signIn("wrong", home("a:b:c:d")), 429);
});

test("stays closed without a password, or with a short one", async () => {
  const { error } = console;
  console.error = () => {};
  try {
    for (const password of [null, "", "short"]) {
      for (const [path, options] of [["/", {}], ["/sign-in", { method: "POST", form: { password: password ?? "null" } }]]) {
        const { response, text } = await open(path, { ...options, password });
        assert.equal(response.status, 503);
        assert.ok(text.includes("stays closed") && !response.headers.has("Set-Cookie"));
      }
    }
  } finally { console.error = error; }
});

test("lists chats by day, newest first, and shows what visitors wrote as text", async () => {
  const records = await filled();
  const cookie = await signedIn();
  const { response, text } = await open("/", { cookie, records });
  assert.ok(text.indexOf("Today") < text.indexOf("December 20, 2026"));
  assert.ok(text.includes("(2) Ezeekiel’s inbox") && text.includes("11:59 AM"));
  assert.ok(text.includes("&lt;script&gt;alert(1)") && !text.includes("<script") && !text.includes("<b>"));
  assert.match(text, /Message from Eve .*, Not emailed/);
  assert.match(response.headers.get("Content-Security-Policy"), /default-src 'none'/);
  assert.equal(response.headers.get("Cache-Control"), "no-store");

  const chat = await open(`/chat/${id(2)}`, { cookie, records });
  assert.ok(chat.text.includes("Hello &lt;img src=x&gt;") && chat.text.includes("may not have reached") && chat.text.includes(`mailto:eve@example.org`));
  assert.ok((await open("/", { cookie, records })).text.includes("(1) Ezeekiel’s inbox"), "opening a chat marks it as seen");
});

test("an odd email address can't add anything to the link for answering it", async () => {
  const records = new Records(database(), () => NOW);
  await records.message({ id: id(9), chat: id(2), name: "Eve", email: "eve?bcc=all%40x&body=hi@example.org", words: "Hello" });
  const { text } = await open(`/chat/${id(2)}`, { cookie: await signedIn(), records });
  assert.ok(text.includes('href="mailto:eve%3Fbcc=all%2540x%26body=hi@example.org"'), text.match(/href="mailto[^"]*"/)?.[0]);
});

test("finds words in chats and messages, and shows more pages", async () => {
  const records = await filled();
  const cookie = await signedIn();
  const list = async (path) => (await open(path, { cookie, records })).text;
  assert.ok((await list("/?find=PYTHON")).includes(id(1)));
  assert.ok(!(await list("/?find=PYTHON")).includes(id(2)));
  assert.ok((await list("/?find=eve%40example.org")).includes(id(2)));
  assert.ok(!(await list("/?show=messages")).includes(id(1)));
  assert.ok((await list("/?find=%25%3C%22")).includes("Nothing has “%&lt;&quot;” in it."));

  for (let n = 10; n < 10 + PER_PAGE; n++) await records.exchange(id(n), `Question ${n}`, "");
  const first = await list("/");
  assert.ok(first.includes("/?page=2") && !first.includes("Newer"));
  const second = await list("/?page=2");
  assert.ok(second.includes(id(1)) && second.includes(`href="/"`) && !second.includes("Older"));
  for (const page of ["-1", "x", "1e99", "0"]) assert.ok((await list(`/?page=${page}`)).includes("Ezeekiel’s inbox"), page);
});

test("deletes a chat with everything in it", async () => {
  const records = await filled();
  const cookie = await signedIn();
  assert.equal((await open(`/chat/${id(2)}/delete`, { cookie, records })).response.status, 404, "never by following a link");
  assert.equal((await open(`/chat/${id(2)}/delete`, { cookie, records, method: "POST", origin: "https://evil.example" })).response.status, 403);
  assert.ok(await records.read(id(2)));
  assert.equal((await open(`/chat/${id(2)}/delete`, { cookie, records, method: "POST" })).response.status, 303);
  assert.equal((await open(`/chat/${id(2)}`, { cookie, records })).response.status, 404);
  assert.ok(!(await open("/?show=messages", { cookie, records })).text.includes("Eve"));
});

test("signing in works on Node 22 and 24 too, which can't write bytes as hex themselves", async () => {
  const kept = [[Uint8Array.prototype, "toHex"], [Uint8Array, "fromHex"]].map(([owner, name]) => [owner, name, Object.getOwnPropertyDescriptor(owner, name)]);
  for (const [owner, name] of kept) delete owner[name];
  try {
    const { value } = await startSession(PASSWORD, NOW);
    assert.ok(await isSignedIn(value, PASSWORD, NOW));
    assert.ok(!(await isSignedIn(value, "another long password", NOW)));
  } finally {
    for (const [owner, name, descriptor] of kept) if (descriptor) Object.defineProperty(owner, name, descriptor);
  }
});

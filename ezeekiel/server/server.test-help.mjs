// Sends requests through the server for the tests, without the internet: stand-ins play Claude, the internet's address
// book, the email helper and Cloudflare. Nothing here costs money.

import { database } from "../records/database.test-help.mjs";
import { Records } from "../records/records.js";
import { Code } from "./codes.js";
import { serve } from "./server.js";
import { storage } from "./storage.test-help.mjs";

export const SITE = "https://example.com";
export const CHAT = "11111111-2222-4333-8444-555555555555";
export const MESSAGE = { id: "99999999-2222-4333-8444-555555555555", chat: CHAT, name: "Maria Santos", email: "maria@example.org", words: "Hello!\nCan you help us?" };

/** A stream like Claude's: some thinking, the given words, the tools it uses, and the reason it stopped. */
export const claudeSays = (words, { uses = [], ending = uses.length ? "tool_use" : "end_turn", breaks = false } = {}) => {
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
export const claudeFails = (status, type) => Response.json({ type: "error", error: { type, message: "no" } }, { status, headers: { "x-should-retry": "false" } });

/** What each address outside is asked, and what it answers when a test doesn't say. */
const OUTSIDE = {
  "api.anthropic.com": () => claudeSays(["Hello"]),
  "cloudflare-dns.com": () => mailServers("10 mail.example.org."),
  "script.google.com": () => Response.json({ sent: true }),
};
export const mailServers = (...names) => Response.json({ Status: 0, Answer: names.map((data) => ({ type: 15, data })) });
export const verdict = (fine, ending = "end_turn") => Response.json({
  id: "msg_1", type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: ending, usage: { input_tokens: 1, output_tokens: 1 },
  content: ending === "end_turn" ? [{ type: "text", text: JSON.stringify({ fine }) }] : [],
});

/** Plays the part of Cloudflare that keeps the codes: one small store for each message. */
export function codes(now = Date.now) {
  const kept = new Map();
  return {
    kept,
    idFromName: (name) => name,
    get(name) {
      if (!kept.has(name)) kept.set(name, new Code(storage(), now));
      return kept.get(name);
    },
  };
}

/** Sends one request through the server. Reports the answer, who was asked what, and the database. */
export async function send({
  path = "/", turns = ["Hi"], body = path === "/" ? { chat: CHAT, turns } : MESSAGE, origin = SITE, method = "POST",
  claude, outside = {}, allowed = "yes", records = new Records(database()), env = {}, headers: more = {}, now,
} = {}) {
  const asked = []; // of Claude, the address book and the email helper: { host, url, headers, body }
  const visitors = [];
  const work = [];
  const all = {
    SITE,
    ANTHROPIC_API_KEY: "claude-key",
    HELPER_URL: "https://script.google.com/macros/s/secret/exec",
    HELPER_KEY: "helper-key",
    LIMITS: { idFromName: (name) => name, get: () => ({ allow: async (...who) => (visitors.push(who), typeof allowed === "function" ? allowed(...who) : allowed) }) },
    CODES: codes(),
    ...env,
  };
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const request = new Request(`https://ezeekiel.example.net${path}`, { method, ...(method === "POST" && { body: text }) });
  // Node leaves out some headers that a browser and Cloudflare always send.
  const headers = new Headers({ ...(origin && { origin }), "cf-connecting-ip": "2001:db8:1:2:3:4:5:6", ...(method === "POST" && { "content-length": String(new TextEncoder().encode(text).length) }), ...more });
  const seen = new Proxy(request, { get: (target, key) => (key === "headers" ? headers : typeof target[key] === "function" ? target[key].bind(target) : target[key]) });
  const fetch = async (url, options = {}) => {
    const { host } = new URL(url);
    asked.push({ host, url: String(url), headers: new Headers(options.headers), body: options.body && JSON.parse(options.body) });
    return ((host === "api.anthropic.com" && claude) || outside[host] || OUTSIDE[host])(String(url));
  };
  const response = await serve(seen, all, { records, later: (promise) => work.push(promise), fetch, ...(now && { now }) });
  return { response, asked, visitors, records, saved: async () => (await Promise.all(work), records.read(CHAT)) };
}

/** The lines of an answer, put together: { say, offer, start }. */
export const heard = async (response) => {
  const pieces = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
  return { ...Object.assign({}, ...pieces), say: pieces.map(({ say = "" }) => say).join("") };
};

export const quietly = async (work) => {
  const { error } = console;
  const lines = [];
  console.error = (...words) => lines.push(words.join(" "));
  try { return { result: await work(), lines: lines.join("\n") }; } finally { console.error = error; }
};

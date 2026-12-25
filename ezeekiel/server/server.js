// The front door: it lets in what Ezeekiel needs on the portfolio, and nothing else.

import { chat } from "./chat.js";
import { admit, HUMAN, PASS } from "./human.js";
import { visitorOf } from "./limits.js";
import { address, code, message } from "./message.js";
import { voice } from "./voice.js";

const ROUTES = { "/": chat, "/address": address, "/code": code, "/message": message, "/voice": voice };
const MOST_BYTES = 64_000;

/** `later` keeps the server awake for work that goes on after the answer, such as saving the chat. */
export async function serve(request, env, { records, later, fetch = globalThis.fetch, now = Date.now }) {
  const headers = {
    "Access-Control-Allow-Origin": env.SITE,
    "Access-Control-Expose-Headers": PASS,
    "Vary": "Origin",
    "Cache-Control": "no-store, no-transform",
    "X-Content-Type-Options": "nosniff",
  };
  const refuse = (status, reason, more) => Response.json({ reason, ...more }, { status, headers });

  if (request.headers.get("Origin") !== env.SITE) return refuse(403, "origin");
  if (request.method === "OPTIONS") {
    const allowed = { "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": `Content-Type, ${HUMAN}, ${PASS}`, "Access-Control-Max-Age": "86400" };
    return new Response(null, { status: 204, headers: { ...headers, ...allowed } });
  }
  const { pathname } = new URL(request.url);
  if (!Object.hasOwn(ROUTES, pathname)) return refuse(404, "address");
  if (request.method !== "POST") return refuse(405, "method");
  if (!(Number(request.headers.get("Content-Length") ?? Infinity) <= MOST_BYTES)) return refuse(413, "size");

  // Before anything is counted, so that a program can't use up the day's questions for the people who come.
  const { admitted, pass } = await admit(request, { env, fetch, now });
  if (!admitted) return refuse(403, "human");
  if (pass) headers[PASS] = pass;

  const route = ROUTES[pathname];
  const order = route.read(await request.text());
  if (!order) return refuse(400, route.kind);

  const limits = env.LIMITS.get(env.LIMITS.idFromName("everyone"));
  const allow = (who, kind) => limits.allow(who, kind);
  const allowed = await allow(visitorOf(request), route.kind);
  if (allowed !== "yes") return refuse(429, allowed);
  return route.answer(order, { env, headers, refuse, allow, records, later, fetch });
}

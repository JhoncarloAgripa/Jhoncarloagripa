// The front door: it lets in short questions and messages from the portfolio, and nothing else.

import { chat } from "./chat.js";
import { visitorOf } from "./limits.js";
import { emailed, message } from "./message.js";

const ROUTES = { "/": chat, "/message": message, "/emailed": emailed };
const MOST_BYTES = 64_000;

/** `later` keeps the server awake for work that goes on after the answer, such as saving the chat. */
export async function serve(request, env, { records, later, fetch }) {
  const headers = {
    "Access-Control-Allow-Origin": env.SITE,
    "Vary": "Origin",
    "Cache-Control": "no-store, no-transform",
    "X-Content-Type-Options": "nosniff",
  };
  const refuse = (status, reason) => Response.json({ reason }, { status, headers });

  if (request.headers.get("Origin") !== env.SITE) return refuse(403, "origin");
  if (request.method === "OPTIONS") {
    const allowed = { "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" };
    return new Response(null, { status: 204, headers: { ...headers, ...allowed } });
  }
  const { pathname } = new URL(request.url);
  if (!Object.hasOwn(ROUTES, pathname)) return refuse(404, "address");
  if (request.method !== "POST") return refuse(405, "method");
  if (!(Number(request.headers.get("Content-Length") ?? Infinity) <= MOST_BYTES)) return refuse(413, "size");

  const route = ROUTES[pathname];
  const order = route.read(await request.text());
  if (!order) return refuse(400, route.kind);

  const limits = env.LIMITS.get(env.LIMITS.idFromName("everyone"));
  const allowed = await limits.allow(visitorOf(request), route.kind);
  if (allowed !== "yes") return refuse(429, allowed);
  return route.answer(order, { env, headers, refuse, records, later, fetch });
}

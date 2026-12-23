// Jhoncarlo's inbox: every chat with Ezeekiel, to read, search and delete. Nothing is shown before signing in.
// The pages are plain HTML without any script.

import { visitorOf } from "../server/limits.js";
import { chatPage, listPage, notFoundPage, signInPage } from "./pages.js";
import { isReady, isRight, isSignedIn, SHORTEST, startSession } from "./session.js";

const COOKIE = "__Host-inbox";
const HEADERS = {
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "same-origin",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};
const cookie = (value, seconds) => `${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${seconds}`;

/** `files` are the few things anybody may load: { "/inbox.css": { type, body } }. */
export async function inbox(request, env, { records, files = {}, now = Date.now }) {
  const { pathname, searchParams, origin } = new URL(request.url);
  const page = (body, status = 200) => new Response(`${body}`, { status, headers: HEADERS });
  const goTo = (path, headers = {}) => new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store", ...headers } });

  const isPost = request.method === "POST";
  if (!isPost && !["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
  if (isPost && request.headers.get("Origin") !== origin) return new Response(null, { status: 403 }); // a form on another site
  if (Object.hasOwn(files, pathname)) {
    const { type, body } = files[pathname];
    return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  }

  const password = env.INBOX_PASSWORD;
  if (!isReady(password)) {
    console.error(`The inbox stays closed until it has a password of at least ${SHORTEST} characters.`);
    return page(signInPage({ closed: true }), 503);
  }
  if (isPost && pathname === "/sign-in") {
    const allowed = await env.TRIES.get(env.TRIES.idFromName("everyone")).allow(visitorOf(request), "signIn");
    if (allowed !== "yes") return page(signInPage({ problem: `Too many tries. ${allowed === "day" ? "Come back tomorrow." : "Wait a minute, then try again."}` }), 429);
    const given = (await request.formData()).get("password");
    if (!(await isRight(given, password))) return page(signInPage({ problem: "That’s not the password. Try again." }), 401);
    const session = await startSession(password, now());
    return goTo("/", { "Set-Cookie": cookie(session.value, session.seconds) });
  }

  const [, value] = new RegExp(`(?:^|; )${COOKIE}=([^;]*)`).exec(request.headers.get("Cookie") ?? "") ?? [];
  if (!(await isSignedIn(value, password, now()))) return isPost ? goTo("/") : page(signInPage(), pathname === "/" ? 200 : 401);

  if (isPost && pathname === "/sign-out") return goTo("/", { "Set-Cookie": cookie("", 0) });
  if (!isPost && pathname === "/") {
    const wanted = {
      find: (searchParams.get("find") ?? "").trim().slice(0, 100),
      withMessage: searchParams.get("show") === "messages",
      page: Math.min(Math.max(Number.parseInt(searchParams.get("page"), 10) || 1, 1), 10_000),
    };
    const [{ chats, more }, unread] = await Promise.all([records.list(wanted), records.unread()]);
    return page(listPage({ ...wanted, chats, more, unread, now: now() }));
  }
  const [, id, deleting] = /^\/chat\/([0-9a-f-]{36})(\/delete)?$/.exec(pathname) ?? [];
  if (isPost && deleting) {
    await records.remove(id);
    return goTo("/");
  }
  const chat = !isPost && id && !deleting ? await records.read(id) : null;
  return chat ? page(chatPage(chat)) : page(notFoundPage(), 404);
}

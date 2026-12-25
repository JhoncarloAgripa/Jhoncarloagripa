// Only people get answers. The page shows once, with Cloudflare Turnstile, that a person is there; then it carries a pass
// that the server signed, for half an hour. The pass belongs to one visitor, so it is no use to a program elsewhere.
// Until TURNSTILE_SECRET is set at Cloudflare, everybody is let in as before.

import { visitorOf } from "./limits.js";

export const HUMAN = "X-Ezeekiel-Human"; // a token from Turnstile, which works once
export const PASS = "X-Ezeekiel-Pass"; // what the server gives back for it
export const PASS_LASTS = 30 * 60_000;
const ACTION = "ezeekiel"; // what the page told Turnstile the token is for (scripts/ezeekiel/human.js)
const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Answers whether the request may go on, and a new pass when it came with a token. */
export async function admit(request, { env, fetch, now }) {
  if (!env.TURNSTILE_SECRET) return { admitted: true };
  const visitor = visitorOf(request);
  const pass = request.headers.get(PASS);
  if (pass && (await isGood(pass, visitor, env, now))) return { admitted: true };
  const token = request.headers.get(HUMAN);
  if (!token || !(await turnstileSays(token, request, env, fetch))) return { admitted: false };
  return { admitted: true, pass: await passFor(visitor, env, now() + PASS_LASTS) };
}

async function turnstileSays(token, request, { TURNSTILE_SECRET, SITE }, fetch) {
  try {
    const remoteip = request.headers.get("CF-Connecting-IP") ?? undefined;
    const response = await fetch(VERIFY, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: TURNSTILE_SECRET, response: token.slice(0, 2048), remoteip }),
      signal: AbortSignal.timeout(10_000),
    });
    const { success, hostname, action } = await response.json();
    return success === true && hostname === new URL(SITE).hostname && action === ACTION;
  } catch (error) {
    console.error("Turnstile could not be asked:", error.name, error.message);
    return false;
  }
}

/** "until.signature": the time it lasts until, signed together with the visitor it belongs to. */
async function passFor(visitor, env, until) {
  return `${until}.${await sign(`${until} ${visitor}`, env)}`;
}

async function isGood(pass, visitor, env, now) {
  const [until, signature, ...rest] = pass.split(".");
  if (rest.length || !/^\d{1,15}$/.test(until) || !signature || Number(until) < now()) return false;
  let bytes;
  try {
    bytes = Uint8Array.from(atob(signature.replace(/-/g, "+").replace(/_/g, "/")), (sign) => sign.charCodeAt(0));
  } catch {
    return false; // not even written right
  }
  return crypto.subtle.verify("HMAC", await keyOf(env, "verify"), bytes, new TextEncoder().encode(`${until} ${visitor}`)); // as long either way
}

async function sign(text, env) {
  const signature = await crypto.subtle.sign("HMAC", await keyOf(env, "sign"), new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The passes are signed with a key made from the Turnstile secret, so a new secret ends every pass. */
const keyOf = ({ TURNSTILE_SECRET }, use) =>
  crypto.subtle.importKey("raw", new TextEncoder().encode(`ezeekiel pass ${TURNSTILE_SECRET}`), { name: "HMAC", hash: "SHA-256" }, false, [use]);

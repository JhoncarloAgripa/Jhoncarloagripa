// Signing in. There is one password, a secret of the server, and it is never sent back or written down.
// The cookie holds only the day it ends and a signature made with the password, so a new password ends every session.

import { fromHex, toHex } from "../server/hex.js";

const DAYS = 30;
export const SHORTEST = 12; // characters of the password; anything shorter keeps the inbox closed

const bytes = (text) => new TextEncoder().encode(text);
const keyOf = (password) => crypto.subtle.importKey("raw", bytes(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export const isReady = (password) => typeof password === "string" && password.length >= SHORTEST;

/** Compares two passwords in a way that takes equally long for every wrong one. */
export async function isRight(given, password) {
  if (typeof given !== "string" || !given || given.length > 500) return false;
  const proof = await crypto.subtle.sign("HMAC", await keyOf(password), bytes("password"));
  return crypto.subtle.verify("HMAC", await keyOf(given), proof, bytes("password"));
}

export async function startSession(password, now) {
  const until = now + DAYS * 86_400_000;
  const signature = await crypto.subtle.sign("HMAC", await keyOf(password), bytes(`session until ${until}`));
  return { value: `${until}.${toHex(signature)}`, seconds: DAYS * 86_400 };
}

export async function isSignedIn(value, password, now) {
  const [, until, signature] = /^(\d{13})\.([0-9a-f]{64})$/.exec(value ?? "") ?? [];
  if (!until || Number(until) < now) return false;
  return crypto.subtle.verify("HMAC", await keyOf(password), fromHex(signature), bytes(`session until ${until}`));
}

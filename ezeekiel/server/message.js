// Keeps a visitor's message for Jhoncarlo. The page emails it to him after that (site/scripts/ezeekiel/talk.js), because
// the email service refuses the addresses that Cloudflare's servers share, and then reports here that it did.

import { isId, parse } from "./request.js";

const MOST = { name: 100, email: 254, words: 3_000 };

const tidy = (value) => (typeof value === "string" ? value.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim() : ""); // one line
const filled = (value, most) => value.length > 0 && value.length <= most;

export function read(text) {
  const { id, chat, ...sent } = parse(text);
  const name = tidy(sent.name);
  const email = tidy(sent.email);
  const words = typeof sent.words === "string" ? sent.words.replace(/\r\n?/g, "\n").trim() : "";
  const fine = isId(id) && isId(chat) && filled(name, MOST.name) && filled(words, MOST.words)
    && filled(email, MOST.email) && /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email);
  return fine ? { id, chat, name, email, words } : null;
}

/** Answers whether this same message was emailed before, so that pressing "Send" twice sends one email. */
async function answer(message, { headers, refuse, records }) {
  try {
    return Response.json({ emailed: await records.message(message) }, { headers });
  } catch (error) {
    console.error("A message was not saved:", error.message);
    return refuse(503, "message");
  }
}

function readEmailed(text) {
  const { id, chat } = parse(text);
  return isId(id) && isId(chat) ? { id, chat } : null;
}

async function mark({ id, chat }, { headers, refuse, records }) {
  try {
    await records.emailed(id, chat);
    return new Response(null, { status: 204, headers });
  } catch (error) {
    console.error("A message was not marked as emailed:", error.message);
    return refuse(503, "emailed");
  }
}

export const message = { kind: "message", read, answer };
export const emailed = { kind: "emailed", read: readEmailed, answer: mark };

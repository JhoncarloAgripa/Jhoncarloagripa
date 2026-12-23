// Takes a visitor's message for Jhoncarlo, in three steps:
//   /address   can this address receive email?
//   /code      are the words fit to pass on? Then a 6-digit code goes to the visitor's address.
//   /message   with the right code the message is saved and emailed to Jhoncarlo.

import { isAddress, problemWith } from "./address.js";
import { sendEmail } from "./email.js";
import { isPolite } from "./manners.js";
import { isId, parse } from "./request.js";

const MOST = { name: 100, words: 3_000 };

const tidy = (value) => (typeof value === "string" ? value.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim() : ""); // one line
const filled = (value, most) => value.length > 0 && value.length <= most;

function readAddress(text) {
  const email = tidy(parse(text).email);
  return isAddress(email) ? { email } : null;
}

function readMessage(text) {
  const { id, chat, ...sent } = parse(text);
  const name = tidy(sent.name);
  const email = tidy(sent.email);
  const words = typeof sent.words === "string" ? sent.words.replace(/\r\n?/g, "\n").trim() : "";
  const fine = isId(id) && isId(chat) && filled(name, MOST.name) && filled(words, MOST.words) && isAddress(email);
  return fine ? { id, chat, name, email, words } : null;
}

function readWithCode(text) {
  const message = readMessage(text);
  const { code } = parse(text);
  return message && typeof code === "string" && /^\d{6}$/.test(code) ? { ...message, code } : null;
}

const codeFor = (env, id) => env.CODES.get(env.CODES.idFromName(id));
const inOnePiece = ({ chat, name, email, words }) => JSON.stringify([chat, name, email, words]);

async function checkAddress({ email }, { headers, refuse, fetch }) {
  const problem = await problemWith(email, fetch);
  return problem ? refuse(422, "address", problem) : Response.json({}, { headers });
}

async function sendCode(message, { env, headers, refuse, allow, fetch }) {
  const { id, email, words } = message;
  const [problem, polite] = await Promise.all([problemWith(email, fetch), isPolite(words, { env, fetch })]);
  if (problem) return refuse(422, "address", problem);
  if (!polite) return refuse(422, "rude");
  const allowed = await allow(email.toLowerCase(), "mailbox"); // so nobody can fill somebody else's mailbox
  if (allowed !== "yes") return refuse(429, allowed);

  const code = await codeFor(env, id).make(inOnePiece(message));
  return (await sendEmail({ kind: "code", to: email, code }, { env, fetch })) ? Response.json({ sent: true }, { headers }) : refuse(503, "email");
}

/** Saves first and emails second, so a failed email never loses a message. */
async function passOn({ code, ...message }, { env, headers, refuse, records, fetch }) {
  const answer = await codeFor(env, message.id).check(inOnePiece(message), code);
  if (answer !== "yes") return refuse(422, answer);
  try {
    let emailed = await records.message(message); // true when "Send" was pressed twice
    if (!emailed) {
      const { name, email, words } = message;
      emailed = await sendEmail({ kind: "message", name, email, words }, { env, fetch });
      if (emailed) await records.emailed(message.id);
    }
    return Response.json({ saved: true, emailed }, { headers });
  } catch (error) {
    console.error("A message was not saved:", error.message);
    return refuse(503, "message");
  }
}

export const address = { kind: "address", read: readAddress, answer: checkAddress };
export const code = { kind: "code", read: readMessage, answer: sendCode };
export const message = { kind: "message", read: readWithCode, answer: passOn };

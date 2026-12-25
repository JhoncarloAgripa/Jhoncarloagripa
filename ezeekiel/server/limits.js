// Every answer costs a little money and every message some of Jhoncarlo's time, so this decides who may still ask.
// The inbox uses it too, so that nobody can go on guessing the password.

import { toHex } from "./hex.js";

export const MOST = {
  question: {
    perMinute: 8, // from one visitor
    perVisitor: 60, // from one visitor in a day
    perDay: 300, // from everybody in a day
  },
  address: { perMinute: 8, perVisitor: 40, perDay: 400 }, // looking up whether it can receive email
  code: { perMinute: 3, perVisitor: 8, perDay: 45 }, // Google sends 100 emails a day: a code and a message for each
  mailbox: { perMinute: 2, perVisitor: 4, perDay: 45 }, // codes to one email address, whoever asks for them
  message: { perMinute: 6, perVisitor: 20, perDay: 200 }, // tries to send one, with a right or a wrong code
  voice: { perMinute: 20, perVisitor: 80, perDay: 400 }, // sentences; the free voice lasts for about 100 a day
  signIn: { perMinute: 5, perVisitor: 30, perDay: 10_000 }, // high, so that strangers can't easily lock Jhoncarlo out
};

/**
 * One visitor is one address. With IPv6 a household gets a whole block of them, so the block counts as one: the first
 * four groups. An address can leave out groups of zeros ("2001:db8::1:2:3:4"), so they are put back first, or the
 * same block would look like many.
 */
export const visitorOf = (request) => {
  const address = (request.headers.get("CF-Connecting-IP") ?? "unknown").toLowerCase();
  if (!address.includes(":")) return address;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address); // an IPv4 address in IPv6 dress
  if (mapped) return mapped[1];
  const groupsOf = (part) => (part ? part.split(":") : []);
  const [front, back = null] = address.split("::").map(groupsOf);
  const zeros = back ? Array(Math.max(0, 8 - front.length - back.length)).fill("0") : [];
  return [...front, ...zeros, ...(back ?? [])].slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":");
};

const MINUTE = 60_000;

/**
 * Counts what was asked today. Everything is stored, because Cloudflare stops the counter whenever nobody asks, and
 * a visitor must not get new tries by waiting for that. An address is stored only as a code that nobody can turn back
 * once the day is over: the salt it was made with is deleted with the rest.
 */
export class Counter {
  #storage;
  #now;

  constructor(storage, now = Date.now) {
    this.#storage = storage;
    this.#now = now;
  }

  /** Answers "yes" and counts it, or says what is in the way: "minute" or "day". */
  async allow(visitor, kind) {
    const most = MOST[kind];
    const now = this.#now();
    const who = `${kind} ${await codeOf(visitor, await this.#saltOfToday(now))}`;

    const total = (await this.#storage.get(kind)) ?? 0;
    const { today, recent } = (await this.#storage.get(who)) ?? { today: 0, recent: [] };
    const lastMinute = recent.filter((time) => time > now - MINUTE);
    if (lastMinute.length >= most.perMinute) return "minute";
    if (today >= most.perVisitor || total >= most.perDay) return "day";

    await this.#storage.put(kind, total + 1);
    await this.#storage.put(who, { today: today + 1, recent: [...lastMinute, now] });
    return "yes";
  }

  /** On a new day everything from the day before is forgotten. */
  async #saltOfToday(now) {
    const date = new Date(now).toISOString().slice(0, 10);
    const stored = await this.#storage.get("day");
    if (stored?.date === date) return stored.salt;
    const salt = crypto.randomUUID();
    await this.#storage.deleteAll();
    await this.#storage.put("day", { date, salt });
    return salt;
  }
}

async function codeOf(visitor, salt) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt} ${visitor}`));
  return toHex(bytes);
}

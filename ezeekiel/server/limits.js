// Every answer costs a little money and every message some of Jhoncarlo's time, so this decides who may still ask.
// The inbox uses it too, so that nobody can go on guessing the password.

export const MOST = {
  question: {
    perMinute: 8, // from one visitor
    perVisitor: 60, // from one visitor in a day
    perDay: 300, // from everybody in a day
  },
  message: { perMinute: 3, perVisitor: 6, perDay: 60 },
  emailed: { perMinute: 3, perVisitor: 6, perDay: 60 }, // the page's note that a message was emailed
  signIn: { perMinute: 5, perVisitor: 30, perDay: 10_000 }, // high, so that strangers can't easily lock Jhoncarlo out
};

/** One visitor is one address. With IPv6 a household gets a whole block of them, so the block counts as one. */
export const visitorOf = (request) => {
  const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
  return address.includes(":") ? address.split(":").slice(0, 4).join(":") : address;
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
  return new Uint8Array(bytes).toHex();
}

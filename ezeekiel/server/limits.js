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
  signIn: { perMinute: 5, perVisitor: 30, perDay: 1_000 },
};

/** One visitor is one address. With IPv6 a household gets a whole block of them, so the block counts as one. */
export const visitorOf = (request) => {
  const address = request.headers.get("CF-Connecting-IP") ?? "unknown";
  return address.includes(":") ? address.split(":").slice(0, 4).join(":") : address;
};

/**
 * Counts what was asked today. Visitors are remembered in memory only, so no address is ever stored;
 * the total for the day is stored, so it survives a restart.
 */
export class Counter {
  #storage;
  #now;
  #day = "";
  #visitors = new Map(); // "question 203.0.113.7" => { today, recent: [times in the last minute] }

  constructor(storage, now = Date.now) {
    this.#storage = storage;
    this.#now = now;
  }

  /** Answers "yes" and counts it, or says what is in the way: "minute" or "day". */
  async allow(visitor, kind) {
    const most = MOST[kind];
    const now = this.#now();
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.#day) {
      this.#day = day;
      this.#visitors.clear();
    }

    const who = `${kind} ${visitor}`;
    const seen = this.#visitors.get(who) ?? { today: 0, recent: [] };
    seen.recent = seen.recent.filter((time) => time > now - 60_000);
    if (seen.recent.length >= most.perMinute) return "minute";
    if (seen.today >= most.perVisitor) return "day";

    const stored = await this.#storage.get(kind);
    const total = stored?.day === day ? stored.count : 0;
    if (total >= most.perDay) return "day";

    seen.today += 1;
    seen.recent.push(now);
    this.#visitors.set(who, seen);
    await this.#storage.put(kind, { day, count: total + 1 });
    return "yes";
  }
}

// The 6-digit code that proves an email address belongs to the visitor. Each message has a code of its own, in a small
// store of its own at Cloudflare (Codes in worker.js), which is emptied when the code runs out.

import { toHex } from "./hex.js";

export const CODE_LASTS = 10 * 60_000; // the page Privacy and terms tells visitors this, and so does the email
export const MOST_TRIES = 5;

export class Code {
  #storage;
  #now;
  #last = Promise.resolve(); // the check before this one

  constructor(storage, now = Date.now) {
    this.#storage = storage;
    this.#now = now;
  }

  /** A new code for exactly this message. An earlier one is worth nothing from now on. */
  async make(message) {
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    const salt = crypto.randomUUID();
    await this.#storage.put("code", { salt, print: await printOf(salt, code, message), until: this.#now() + CODE_LASTS, tries: 0 });
    return code;
  }

  /** Answers "yes", "code" when it is a wrong one, or "old" when there is none to compare with any more. */
  check(message, code) {
    // One after the other, so many guesses at the same moment don't slip through together.
    const answer = this.#last.then(() => this.#compare(message, code));
    this.#last = answer.catch(() => {});
    return answer;
  }

  async #compare(message, code) {
    const kept = await this.#storage.get("code");
    if (!kept || this.#now() >= kept.until || kept.tries >= MOST_TRIES) return "old";
    await this.#storage.put("code", { ...kept, tries: kept.tries + 1 });
    return (await printOf(kept.salt, code, message)) === kept.print ? "yes" : "code";
  }
}

/** Only this print is stored. It fits the code and the message together, so neither can be changed afterwards. */
async function printOf(salt, code, message) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt} ${code} ${message}`));
  return toHex(bytes);
}

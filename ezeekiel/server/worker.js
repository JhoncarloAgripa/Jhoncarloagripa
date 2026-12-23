// Where Cloudflare starts. The work itself is in the files next to this one.

import { DurableObject } from "cloudflare:workers";
import { Records } from "../records/records.js";
import { Code, CODE_LASTS } from "./codes.js";
import { Counter } from "./limits.js";
import { serve } from "./server.js";

export default {
  fetch: (request, env, context) =>
    serve(request, env, { records: new Records(env.CHATS), later: (work) => context.waitUntil(work) }),

  /** Once a day: deletes the chats that are too old. */
  scheduled: (event, env) => new Records(env.CHATS).clear(),
};

/** The one counter that every request passes, wherever in the world it comes in. */
export class Limits extends DurableObject {
  #counter = new Counter(this.ctx.storage);

  allow(visitor, kind) {
    return this.#counter.allow(visitor, kind);
  }
}

/** The code for one message. Ten minutes later nothing of it is left. */
export class Codes extends DurableObject {
  #code = new Code(this.ctx.storage);

  async make(message) {
    await this.ctx.storage.setAlarm(Date.now() + CODE_LASTS);
    return this.#code.make(message);
  }

  check(message, code) {
    return this.#code.check(message, code);
  }

  alarm() {
    return this.ctx.storage.deleteAll();
  }
}

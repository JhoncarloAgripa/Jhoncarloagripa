// Where Cloudflare starts. The work itself is in the files next to this one.

import { DurableObject } from "cloudflare:workers";
import { Records } from "../records/records.js";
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

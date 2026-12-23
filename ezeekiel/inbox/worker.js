// Where Cloudflare starts for the inbox. It is an app of its own, apart from the server that visitors reach.

import { DurableObject } from "cloudflare:workers";
import font from "../../site/assets/fonts/commissioner.woff2";
import base from "../../site/styles/base.css";
import { Records } from "../records/records.js";
import { Counter } from "../server/limits.js";
import icon from "./icon.png";
import styles from "./inbox.css";
import { inbox } from "./inbox.js";

const files = {
  "/styles/base.css": { type: "text/css; charset=utf-8", body: base },
  "/styles/inbox.css": { type: "text/css; charset=utf-8", body: styles },
  "/assets/fonts/commissioner.woff2": { type: "font/woff2", body: font },
  "/icon.png": { type: "image/png", body: icon },
  // With this, a phone or computer can keep the inbox as an app with its own icon.
  "/inbox.webmanifest": {
    type: "application/manifest+json",
    body: JSON.stringify({
      name: "Ezeekiel’s inbox",
      short_name: "Ezeekiel",
      start_url: "/",
      display: "standalone",
      background_color: "#020806",
      theme_color: "#020806",
      icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }],
    }),
  },
};

export default { fetch: (request, env) => inbox(request, env, { records: new Records(env.CHATS), files }) };

/** The one counter that every try to sign in passes, wherever in the world it comes in. */
export class Tries extends DurableObject {
  #counter = new Counter(this.ctx.storage);

  allow(visitor, kind) {
    return this.#counter.allow(visitor, kind);
  }
}

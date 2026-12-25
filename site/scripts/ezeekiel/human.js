// Shows Ezeekiel's server that a person is asking (ezeekiel/server/human.js). The first time he needs his server,
// Cloudflare Turnstile checks the visitor in the background, and asks them to tick a box only when it can't tell. The
// server answers with a pass that the page then carries for half an hour. Turnstile's script loads only then, so a
// visitor who never asks him anything never loads it.

export const TURNSTILE_API = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const HUMAN = "X-Ezeekiel-Human"; // a token from Turnstile, which works once
const PASS = "X-Ezeekiel-Pass";
const ACTION = "ezeekiel"; // the server takes no token made for anything else

const notShown = () => Object.assign(new Error("Turnstile could not check the visitor"), { reason: "human" });

/** Says whether the server turned a request away because it couldn't tell that a person sent it. */
const refusedAsRobot = async (response) =>
  response.status === 403 && (await response.clone().json().catch(() => ({}))).reason === "human";

export class Door {
  #sitekey;
  #policy;
  #place;
  #pass = null;
  #opening = Promise.resolve(); // a request that is getting a pass; the others wait for it
  #loading = null;
  #widget = null;
  #waiting = null;

  /** `place` is where Turnstile's box shows, if it has to; `policy` lets its script in (Trusted Types). */
  constructor({ sitekey, policy, place }) {
    this.#sitekey = sitekey;
    this.#policy = policy;
    this.#place = place;
  }

  /** Like fetch, with the pass, or with a token from Turnstile to get one. A pass that ran out gets one more try. */
  async fetch(url, options = {}) {
    if (!this.#sitekey) return fetch(url, options); // Turnstile isn't set up: the server lets everybody in
    await this.#opening;
    const pass = this.#pass;
    if (pass) {
      const response = await this.#send(url, options, { [PASS]: pass });
      if (!(await refusedAsRobot(response))) return response;
      if (this.#pass === pass) this.#pass = null; // it ran out, or the visitor's internet address changed
    }
    const { promise: done, resolve } = Promise.withResolvers();
    const before = this.#opening;
    this.#opening = done;
    try {
      await before;
      if (this.#pass) return await this.#send(url, options, { [PASS]: this.#pass }); // got one meanwhile
      return await this.#send(url, options, { [HUMAN]: await this.#token(options.signal) });
    } finally {
      resolve();
    }
  }

  async #send(url, options, more) {
    const headers = new Headers(options.headers);
    for (const [name, value] of Object.entries(more)) headers.set(name, value);
    const response = await fetch(url, { ...options, headers });
    const pass = response.headers.get(PASS);
    if (pass) this.#pass = pass;
    return response;
  }

  async #token(signal) {
    const turnstile = await this.#load();
    signal?.throwIfAborted();
    const { promise, resolve, reject } = Promise.withResolvers();
    const stop = () => reject(signal.reason);
    signal?.addEventListener("abort", stop, { once: true });
    this.#waiting = { resolve, reject };
    try {
      if (this.#widget === null) {
        this.#widget = turnstile.render(this.#place, {
          sitekey: this.#sitekey,
          action: ACTION,
          execution: "execute",
          appearance: "interaction-only",
          theme: "light",
          size: matchMedia("(max-width: 24rem)").matches ? "compact" : "normal",
          "refresh-expired": "manual",
          callback: (token) => this.#waiting?.resolve(token),
          "error-callback": () => {
            this.#waiting?.reject(notShown());
            return true; // handled here
          },
          "timeout-callback": () => this.#waiting?.reject(notShown()), // the box was shown, and nobody ticked it
          "unsupported-callback": () => this.#waiting?.reject(notShown()),
          "before-interactive-callback": () => this.#place.classList.add("asking"),
          "after-interactive-callback": () => this.#place.classList.remove("asking"),
        });
      } else turnstile.reset(this.#widget);
      turnstile.execute(this.#widget);
      return await promise;
    } finally {
      signal?.removeEventListener("abort", stop);
      this.#waiting = null;
      this.#place.classList.remove("asking");
    }
  }

  #load() {
    this.#loading ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = this.#policy?.createScriptURL(TURNSTILE_API) ?? TURNSTILE_API;
      script.async = true;
      script.onload = () => (globalThis.turnstile ? resolve(globalThis.turnstile) : reject(notShown()));
      script.onerror = () => {
        this.#loading = null; // another try can load it once the visitor is online again
        script.remove();
        reject(notShown());
      };
      document.head.append(script);
    });
    return this.#loading;
  }
}

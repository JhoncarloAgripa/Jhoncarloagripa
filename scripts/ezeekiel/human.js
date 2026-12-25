// Shows Ezeekiel's server that a person is asking (ezeekiel/server/human.js). The first time he needs his server,
// Cloudflare Turnstile checks the visitor in the background, and asks them to tick a box only when it can't tell. The
// server answers with a pass that the page then carries for half an hour. Turnstile's script loads only then, so a
// visitor who never asks him anything never loads it.

export const TURNSTILE_API = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_SCRIPT = /^\/turnstile\/v0\/(g\/\w+\/)?api\.js$/; // its own script, on its own server, as it names it when it loads it again
const HUMAN = "X-Ezeekiel-Human"; // a token from Turnstile, which works once
const PASS = "X-Ezeekiel-Pass";
const ACTION = "ezeekiel"; // the server takes no token made for anything else

const TRIES = 3; // checks before it gives up; it waits RETRY_AFTER between the first and second, twice that next
const RETRY_AFTER = 2000;
// Errors that no new try can fix, from Cloudflare's list: a wrong or disabled site key, a domain the widget isn't for, or
// the visitor's clock. Everything else (a failed or timed out check, a frame that didn't load) is worth another try.
const FOR_GOOD = /^(1101\d\d|110200|200100|4000\d\d)$/;

/** `again` says whether another try could work. */
const notShown = (again = true, code = "") =>
  Object.assign(new Error(`Turnstile could not check the visitor${code ? ` (${code})` : ""}`), { reason: "human", again, code });
const pause = (time, signal) =>
  new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const done = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", done); resolve(); }, time);
    signal?.addEventListener("abort", done, { once: true });
  });

/**
 * When the copy of Turnstile's script that a browser kept is out of date, Turnstile loads it again from Cloudflare
 * by a plain address. The page lets in no script by a plain address (Trusted Types), so without this the check would
 * never start. Only the policy named "default" sees such an address; this one lets in Turnstile's script and nothing else.
 */
export function letTurnstileReload(trustedTypes) {
  const fromTurnstile = (url) => {
    try {
      const { origin, pathname } = new URL(url);
      return origin === new URL(TURNSTILE_API).origin && TURNSTILE_SCRIPT.test(pathname);
    } catch {
      return false; // not a whole address
    }
  };
  trustedTypes?.createPolicy("default", { createScriptURL: (url) => (fromTurnstile(url) ? url : null) });
}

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
  #retryAfter;

  /** `place` is where Turnstile's box shows, if it has to; `policy` lets its script in (Trusted Types). */
  constructor({ sitekey, policy, place, retryAfter = RETRY_AFTER }) {
    this.#sitekey = sitekey;
    this.#policy = policy;
    this.#place = place;
    this.#retryAfter = retryAfter;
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

  /** A token, after up to TRIES checks. Turnstile doesn't retry by itself, so a token never comes after the page gave up. */
  async #token(signal) {
    for (let tried = 1; ; tried++) {
      try {
        return await this.#check(signal);
      } catch (error) {
        if (signal?.aborted || error.reason !== "human" || !error.again || tried === TRIES) throw error;
        await pause(this.#retryAfter * tried, signal); // Stop ends the wait too
      }
    }
  }

  /** One check: loads Turnstile's script if it isn't there yet, and asks it for a token. */
  async #check(signal) {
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
          retry: "never", // #token tries again, with reset()
          "refresh-expired": "manual",
          callback: (token) => this.#waiting?.resolve(token),
          "error-callback": (code) => {
            this.#waiting?.reject(notShown(!FOR_GOOD.test(String(code)), String(code)));
            return true; // handled here
          },
          "timeout-callback": () => this.#waiting?.reject(notShown(false, "timeout")), // the box was shown, and nobody ticked it
          "unsupported-callback": () => this.#waiting?.reject(notShown(false, "unsupported")),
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
      // the next try loads it again: the connection may only have dropped for a moment, or something else answered
      const again = (code) => {
        this.#loading = null;
        script.remove();
        reject(notShown(true, code));
      };
      script.onload = () => (globalThis.turnstile ? resolve(globalThis.turnstile) : again("no turnstile"));
      script.onerror = () => again("not loaded");
      document.head.append(script);
    });
    return this.#loading;
  }
}

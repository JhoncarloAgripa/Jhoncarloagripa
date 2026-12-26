// Ezeekiel, Jhoncarlo's assistant, on the page: a button that stands still in the corner, and the chat window it opens.
// The conversation is in talk.js. Everything on the page works without him.

import { Door, TURNSTILE_API, letTurnstileReload } from "./human.js";
import { Panel } from "./panel.js";
import { Talk } from "./talk.js";

const layer = document.getElementById("ezeekiel");
const { server, turnstile, contact, lines } = JSON.parse(layer.dataset.setup); // written by tools/page.mjs
const launcher = layer.querySelector(".launcher");
const chat = layer.querySelector(".panel");
const SMALL = matchMedia("(max-width: 43rem), (max-height: 30rem)"); // where the window takes the screen, as in styles/page.css

// The page names only one script: Turnstile's, once he first needs his server (human.js), which may load its own script
// again when a browser kept an old copy.
const policy = turnstile && globalThis.trustedTypes?.createPolicy("ezeekiel", { createScriptURL: (url) => (url === TURNSTILE_API ? url : "") });
if (turnstile) letTurnstileReload(globalThis.trustedTypes);
const door = new Door({ sitekey: turnstile, policy, place: layer.querySelector(".human") });

const panel = new Panel(chat, {
  status: layer.querySelector("[role=status]"),
  email: contact.email,
  // The places the page links to: an address of one of them in his words becomes a link too.
  places: new Set([location.hostname, ...Array.from(document.querySelectorAll("a[href^='https://']"), ({ hostname }) => hostname.replace(/^www\./, ""))]),
});

const talk = new Talk({
  panel,
  form: layer.querySelector("form"),
  lines,
  contact,
  server,
  send: (url, options) => door.fetch(url, options),
  leaving: () => SMALL.matches && close(), // to a part of the page, which a small window would cover
});

function show(open) {
  chat.hidden = !open;
  layer.classList.toggle("open", open);
  launcher.setAttribute("aria-expanded", String(open));
}

function open() {
  if (!chat.hidden) return;
  show(true);
  talk.open();
  panel.follow();
  chat.focus({ preventScroll: true });
  // A phone would cover half the screen with its keyboard, so there the visitor opens the field.
  if (matchMedia("(pointer: fine)").matches) talk.focus();
}

function close() {
  if (chat.hidden) return;
  const hadFocus = chat.contains(document.activeElement);
  show(false);
  if (hadFocus) launcher.focus({ preventScroll: true });
}

launcher.addEventListener("click", () => (chat.hidden ? open() : close()));
layer.querySelector(".close").addEventListener("click", close);
addEventListener("keydown", ({ key }) => key === "Escape" && close());
for (const link of document.querySelectorAll('a[href="#ezeekiel"]')) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    open();
  });
}

/** Keeps the window above a phone's keyboard. While somebody zooms in, it stays as it is. */
function fit() {
  const { height, offsetTop, scale } = window.visualViewport ?? { height: innerHeight, offsetTop: 0, scale: 1 };
  if (scale > 1.01) return;
  layer.style.setProperty("--room", `${Math.round(height)}px`);
  layer.style.setProperty("--below", `${Math.max(0, Math.round(document.documentElement.clientHeight - height - offsetTop))}px`);
}
for (const target of [window, window.visualViewport]) target?.addEventListener("resize", fit);
window.visualViewport?.addEventListener("scroll", fit);
fit();

layer.hidden = false;

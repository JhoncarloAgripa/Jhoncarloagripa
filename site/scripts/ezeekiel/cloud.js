// The cloud above Ezeekiel's head. His words appear one after the other as he says them: when his voice speaks, at
// its pace (voice.js), and otherwise a little faster than anybody talks.

import { BODY, cloudBox } from "./spots.js";

const WORD_EVERY = 55; // milliseconds
const MOST_TURNS = 12; // earlier ones can be read again by scrolling up in the cloud
const BUMP = 58; // pixels between the bumps of the cloud, more or less
const EDGE = 13; // how far the bumps reach out

/** The outline of a cloud around a box: a row of bumps along every side, each a little different. */
function outline(width, height) {
  const corner = Math.min(30, (height - 2 * EDGE) / 2);
  const [left, top, right, bottom] = [EDGE, EDGE, width - EDGE, height - EDGE];
  const along = (from, to) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const shares = Array.from({ length: Math.max(1, Math.round(length / BUMP)) }, (_, i) => [1, 1.35, 0.85, 1.15][i % 4]);
    const whole = shares.reduce((sum, share) => sum + share);
    let done = 0;
    return shares.map((share) => {
      done += share / whole;
      return [from[0] + (to[0] - from[0]) * done, from[1] + (to[1] - from[1]) * done];
    });
  };
  const sides = [
    [[left + corner, top], [right - corner, top]],
    [[right, top + corner], [right, bottom - corner]],
    [[right - corner, bottom], [left + corner, bottom]],
    [[left, bottom - corner], [left, top + corner]],
  ];
  const points = sides.flatMap(([from, to]) => [from, ...(Math.hypot(to[0] - from[0], to[1] - from[1]) > 1 ? along(from, to) : [])]);
  let path = `M${points[0]}`;
  for (let i = 1; i <= points.length; i++) {
    const [a, b] = [points[i - 1], points[i % points.length]];
    const radius = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.6;
    path += `A${radius} ${radius} 0 0 1 ${b}`;
  }
  return `${path}Z`;
}

// A web address, with or without https://, that no word or email address goes on before; or an email address.
const ADDRESS = /[^\s<>"“”(),;:@]+@[^\s<>"“”(),;:@]+\.[a-z]{2,}|(?<![\w@./-])(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>"“”]*)?/gi;

/** Where an address in his words leads: his own email address, or a place the page itself links to. Others lead nowhere. */
function hrefOf(address, { email, places }) {
  if (address.includes("@")) return address.toLowerCase() === email.toLowerCase() ? `mailto:${email}` : null;
  try {
    const url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`);
    return places.has(url.hostname.replace(/^www\./, "")) ? url.href : null;
  } catch {
    return null;
  }
}

/** His words as pieces: words, and { text, href } for an address that may be a link. */
export function linksIn(text, known) {
  const pieces = [];
  let done = 0;
  for (const { 0: found, index } of text.matchAll(ADDRESS)) {
    const address = found.replace(/[.,;:!?)\]'’"”]+$/, ""); // the end of a sentence is not part of the address
    const href = hrefOf(address, known);
    if (!href) continue;
    pieces.push(text.slice(done, index), { text: address, href });
    done = index + address.length;
  }
  pieces.push(text.slice(done));
  return pieces.filter((piece) => piece !== "");
}

/** A link from linksIn, or from a note. Places outside the page open beside it, so the chat stays where it is. */
function linkFor({ text, href }) {
  const link = document.createElement("a");
  link.href = href;
  link.textContent = text;
  if (/^https?:/.test(href)) Object.assign(link, { target: "_blank", rel: "noopener noreferrer" });
  return link;
}

export class Cloud {
  #element;
  #words;
  #buttons;
  #status;
  #known; // his email address, and the places the page links to, which his words may link to too
  #calm;
  #voice;
  #spoke;
  #sizes = new ResizeObserver(() => requestAnimationFrame(() => this.#fit()));
  #turn = null;
  #shown = null; // the buttons in the cloud
  #timer = 0;

  /** `voice` reads his words aloud, `spoke` hears every word as it appears, and `places` are where the page links to. */
  constructor(element, { status, email, places, calm, voice, spoke }) {
    this.#element = element;
    this.#words = element.querySelector(".cloud-words");
    this.#buttons = element.querySelector(".cloud-buttons");
    this.#status = status;
    this.#known = { email, places };
    this.#calm = calm;
    this.#voice = voice;
    this.#spoke = spoke;
    new ResizeObserver(() => this.#draw()).observe(element);
  }

  #draw() {
    const { offsetWidth: width, offsetHeight: height } = this.#element;
    if (width > 2 * EDGE && height > 2 * EDGE) this.#element.querySelector("path").setAttribute("d", outline(width, height));
  }

  /** The cloud is as high as what he is saying now. What was said before waits above it. */
  #fit() {
    this.#words.style.height = `${this.#turn.element.offsetHeight}px`;
    this.#words.scrollTop = this.#turn.element.offsetTop;
  }

  get isOpen() {
    return this.#element.classList.contains("open");
  }

  get isInUse() {
    return this.#element.matches(":hover, :focus-within");
  }

  get size() {
    return { width: this.#element.offsetWidth, height: this.#element.offsetHeight };
  }

  /** Puts the cloud above him, for the place he is going to. */
  hangAbove(goal, size, view) {
    const box = cloudBox(goal, size, this.size, view);
    const middle = (box.left + box.right) / 2 - goal.x;
    this.#element.style.setProperty("--shift", `${middle.toFixed(1)}px`);
    this.#element.style.setProperty("--head", `${(size * BODY.above).toFixed(1)}px`);
  }

  open() {
    this.#element.classList.add("open");
  }

  close() {
    this.#element.classList.remove("open");
  }

  /**
   * Starts something new. `asked` is what the visitor said before it, `note` is small print (words, or a list of words
   * and { text, href }), `details` a list of names and values, and `buttons` appear when he has finished:
   * { label, act } or { label, href, download }.
   */
  say(words, { asked, note, details, buttons = [] } = {}) {
    this.#finish();
    this.#voice.stop();
    const element = document.createElement("div");
    element.className = "turn";
    const line = (className, text = "") => {
      const paragraph = document.createElement("p");
      paragraph.className = className;
      paragraph.textContent = text;
      element.append(paragraph);
      return paragraph;
    };
    if (asked) line("asked", asked);
    const said = line("said");
    const [spoken, unspoken] = [document.createTextNode(""), document.createElement("span")];
    unspoken.className = "unspoken"; // takes its place already, so the cloud doesn't jump with every word
    said.append(spoken, unspoken);
    if (details) element.append(this.#list(details));
    if (note) line("note").append(...[note].flat().map((piece) => (typeof piece === "string" ? piece : linkFor(piece))));

    this.#turn = { element, said, spoken, unspoken, waiting: [], shown: 0, whole: false, buttons };
    this.#turn.done = new Promise((resolve) => { this.#turn.resolve = resolve; });
    this.#sizes.disconnect();
    this.#words.append(element);
    this.#sizes.observe(element);
    while (this.#words.childElementCount > MOST_TURNS) this.#words.firstElementChild.remove();
    this.#show(buttons); // they keep their place, unseen, until he has finished
    this.#element.classList.add("speaking");
    this.#element.classList.toggle("waiting", !words);
    if (words) {
      this.add(words);
      this.finish();
    }
    this.#fit();
    return this.#turn.done;
  }

  /** More words for what he is saying now. His voice gets them at once, so it is ready when they are shown. */
  add(words) {
    this.#voice.add(words);
    // A piece can be only a space or the break between two paragraphs, and it keeps the words apart.
    this.#turn.waiting.push(...(words.match(/\s*\S+\s*|\s+/g) ?? []));
    if (this.#calm()) return this.#sayAll();
    this.#turn.unspoken.textContent = this.#turn.waiting.join("");
    this.#timer ||= setInterval(() => this.#sayNext(), WORD_EVERY);
  }

  /** His voice reads what he is saying now from the beginning, for somebody who could not hear it. */
  readAloud() {
    const turn = this.#turn;
    this.#voice.stop();
    if (!turn) return;
    this.#voice.add(turn.spoken.data + turn.waiting.join("")); // the words that have not shown yet wait for it
    if (turn.whole) this.#voice.finish();
    this.#voice.begin();
  }

  /** He stops talking at once: what he has said so far shows in full, and the rest without his voice. */
  hush() {
    this.#voice.stop();
    const turn = this.#turn;
    if (!turn || turn.finished) return;
    if (turn.whole) this.#finish();
    else this.#sayAll();
  }

  /** Nothing more is coming, except for these buttons. */
  finish(buttons = this.#turn.buttons) {
    this.#voice.finish();
    Object.assign(this.#turn, { whole: true, buttons });
    if (!this.#turn.waiting.length) this.#finish();
  }

  #sayNext() {
    const turn = this.#turn;
    const { waiting } = turn;
    if (!this.isOpen || !waiting.length) return; // he speaks once somebody can see it
    this.#voice.begin();
    // Up to where his voice is. Without one, more at a time when a lot is waiting, so nobody waits for a long answer.
    const reach = this.#voice.reach;
    let words = "";
    for (let most = Math.max(1, Math.ceil(waiting.length / 30)); most > 0 && waiting.length && turn.shown < reach; most--) {
      const piece = waiting.shift();
      words += piece;
      turn.shown += piece.length;
    }
    if (!words) return;
    if (turn.shown === words.length) this.#element.classList.remove("waiting"); // his first words
    turn.spoken.data += words;
    turn.unspoken.textContent = waiting.join("");
    this.#spoke(words);
    if (turn.whole && !waiting.length) this.#finish();
  }

  #sayAll() {
    const turn = this.#turn;
    const words = turn.waiting.splice(0).join("");
    this.#voice.begin();
    if (words) {
      this.#element.classList.remove("waiting");
      this.#spoke(words);
    }
    turn.shown += words.length;
    turn.spoken.data += words;
    turn.unspoken.textContent = "";
  }

  /** Says at once whatever is still waiting, links the addresses in it, and shows the buttons. */
  #finish() {
    clearInterval(this.#timer);
    this.#timer = 0;
    const turn = this.#turn;
    if (!turn || turn.finished) return;
    turn.finished = true;
    this.#sayAll();
    this.#link(turn.said);
    this.#element.classList.remove("speaking", "waiting");
    this.#status.textContent = Array.from(turn.element.children, ({ textContent }) => textContent).join(" ");
    if (turn.buttons !== this.#shown) this.#show(turn.buttons);
    if (document.activeElement === this.#words) this.#buttons.firstElementChild?.focus({ preventScroll: true });
    turn.resolve();
  }

  #link(paragraph) {
    const pieces = linksIn(paragraph.textContent, this.#known);
    if (pieces.some((piece) => typeof piece !== "string")) paragraph.replaceChildren(...pieces.map((piece) => (typeof piece === "string" ? piece : linkFor(piece))));
  }

  #list(details) {
    const list = document.createElement("dl");
    for (const [name, value] of details) {
      const [term, description] = [document.createElement("dt"), document.createElement("dd")];
      term.textContent = name;
      description.textContent = value;
      list.append(term, description);
    }
    return list;
  }

  #show(buttons) {
    this.#shown = buttons;
    if (this.#buttons.contains(document.activeElement)) this.#words.focus({ preventScroll: true });
    this.#buttons.replaceChildren(...buttons.map(({ label, act, href, download }) => {
      const button = document.createElement(href ? "a" : "button");
      if (href) Object.assign(button, { href, ...(download && { download }) });
      else button.type = "button";
      button.textContent = label;
      // The first press replaces the buttons, so a second one right after it does nothing.
      if (act) button.addEventListener("click", () => this.#shown === buttons && act());
      return button;
    }));
  }
}

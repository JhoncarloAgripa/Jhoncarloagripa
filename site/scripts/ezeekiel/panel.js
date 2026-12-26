// What stands in the chat window: Ezeekiel's words, what the visitor asked, and the buttons below them.

const MOST_TURNS = 30; // earlier ones can be read again by scrolling up

// A web address, with or without https://, that no word or email address goes on before; or an email address.
const ADDRESS = /[^\s<>"“”(),;:@]+@[^\s<>"“”(),;:@]+\.[a-z]{2,}|(?<![\w@./-])(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>"“”]*)?/gi;

/** Where an address in his words leads: Jhoncarlo's email address, or a place the page itself links to. Others lead nowhere. */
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

const asNodes = (pieces) => pieces.map((piece) => (typeof piece === "string" ? piece : linkFor(piece)));

export class Panel {
  #element;
  #words;
  #buttons;
  #status;
  #known; // the email address, and the places the page links to, which his words may link to too
  #turn = null;
  #shown = null; // the buttons below his words
  #following = true; // until the visitor scrolls up to read something again
  #at = 0; // where follow() last scrolled to

  constructor(element, { status, email, places }) {
    this.#element = element;
    this.#words = element.querySelector(".panel-words");
    this.#buttons = element.querySelector(".panel-buttons");
    this.#status = status;
    this.#known = { email, places };
    this.#words.addEventListener("scroll", () => {
      if (!this.#words.clientHeight) return; // a closed window has no height
      // Buttons or a larger field move the goal down before follow() hears of it: only a place above the last one is the visitor's.
      this.#following = this.#words.scrollTop >= Math.min(this.#goal, this.#at) - 4;
    }, { passive: true });
    new ResizeObserver(() => this.follow()).observe(this.#words); // the buttons, a larger field or a phone's keyboard
  }

  /** The newest words are in view, from their beginning when they are longer than the window. */
  get #goal() {
    const { scrollHeight, clientHeight } = this.#words;
    return Math.min(this.#turn?.element.offsetTop ?? 0, scrollHeight - clientHeight);
  }

  /** Brings the newest words into view: also called when the window opens, as they may have come while it was closed. */
  follow() {
    if (!this.#following || !this.#words.clientHeight) return;
    this.#words.scrollTop = this.#goal;
    this.#at = this.#words.scrollTop;
  }

  /**
   * Starts something new. `asked` is what the visitor said before it, `note` is small print (words, or a list of words
   * and { text, href }), `details` a list of names and values, and `buttons` appear when he has finished:
   * { label, act }, or { label, href, download, act }. Without words he is thinking.
   */
  say(words, { asked, note, details, buttons = [] } = {}) {
    if (this.#turn) this.finish([]);
    const element = document.createElement("div");
    element.className = "turn";
    const line = (place, className, text = "") => {
      const paragraph = document.createElement("p");
      paragraph.className = className;
      paragraph.textContent = text;
      place.append(paragraph);
      return paragraph;
    };
    if (asked) line(element, "asked", asked);
    const [answer, beside] = [document.createElement("div"), document.createElement("div")];
    answer.className = "answer";
    answer.append(this.#element.querySelector(".avatar").cloneNode(true), beside); // his picture, from the heading
    element.append(answer);
    const said = line(beside, "said");
    if (details) beside.append(this.#list(details));
    if (note) line(beside, "note").append(...asNodes([note].flat()));

    this.#turn = { element, answer, said, finished: false };
    this.#words.append(element);
    while (this.#words.childElementCount > MOST_TURNS) this.#words.firstElementChild.remove();
    this.#show([]);
    this.#element.classList.add("waiting");
    this.#following = true;
    if (words) {
      this.add(words);
      this.finish(buttons);
    }
    this.follow();
  }

  /** More words for what he is saying now. */
  add(words) {
    if (!words) return;
    this.#element.classList.remove("waiting");
    this.#turn.said.append(words);
    this.follow();
  }

  /** Nothing more is coming, except for these buttons. */
  finish(buttons = []) {
    const turn = this.#turn;
    if (turn.finished) return;
    turn.finished = true;
    this.#element.classList.remove("waiting");
    turn.said.replaceChildren(...asNodes(linksIn(turn.said.textContent, this.#known)));
    if (!turn.said.textContent) turn.answer.remove(); // he goes on with something else, so no picture stands beside nothing
    if (!turn.element.childElementCount) turn.element.remove();
    this.#status.textContent = Array.from(turn.element.querySelectorAll("p, dl"), ({ textContent }) => textContent).join(" ");
    this.#show(buttons);
    if (document.activeElement === this.#words) this.#buttons.firstElementChild?.focus({ preventScroll: true });
    this.follow();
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

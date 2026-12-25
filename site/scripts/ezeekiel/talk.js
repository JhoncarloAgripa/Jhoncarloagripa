// The conversation: questions go to Ezeekiel's own server (ezeekiel/server), which asks Claude and sends back his
// words as they come. A message for Jhoncarlo is put together here, step by step and with fixed words, so Claude never
// sees a visitor's name or email address. The server sends a code to that address, and passes the message on only when
// the visitor knows the code.

import { WORDS, languageOf } from "./words.js";

// What the server accepts (ezeekiel/server/chat.js): the new question and the six exchanges before it, and so many
// characters of an earlier answer.
const MOST_TURNS = 13;
const MOST_REPLY = 2_000;
const STEPS = ["name", "email", "words"]; // what a message needs, in the order he asks for it

// A visitor may write a whole message as a question: "I'm Ana, ana@example.com. Please tell him …". Then he asks only
// for what is missing. "My name is" names somebody for sure; "I'm" only together with an email address, as "I'm
// looking for …" is more common. A name is up to four words that begin with a capital.
const NAMING = /\b(?:my name is|my name['’]s|ako si|name\s*:)\s+/giu;
const NAMING_TOO = /\b(?:i am|i['’]m|this is)\s+/giu;
const NAME = /^\p{Lu}[\p{L}'’-]*(?: \p{Lu}[\p{L}'’-]*){0,3}/u;
const EMAIL = /[^\s<>"“”(),;:@]+@[^\s<>"“”(),;:@]+\.[a-z]{2,}/i;

/** The name, email address and message in a visitor's words, as far as they are there. */
export function detailsIn(text) {
  const found = {};
  const [email] = EMAIL.exec(text) ?? [];
  if (email && email.length <= 254) found.email = email;
  for (const naming of found.email ? [NAMING, NAMING_TOO] : [NAMING]) {
    for (const { 0: lead, index } of text.matchAll(naming)) {
      const [name] = NAME.exec(text.slice(index + lead.length)) ?? [];
      if (name && name.length <= 100) found.name ??= name;
    }
  }
  // Words written together with an address are the message, unless the address is nearly all there is.
  if (found.email && text.length - found.email.length >= 20 && text.length <= 3000) found.words = text;
  return found;
}

/** `move` is what the talk needs from the rest of the page: feel(mood), show(moment), guide(section) and changed(). */
export class Talk {
  #cloud;
  #form;
  #field; // the line for a question, a name or an address
  #area; // the larger field for a message
  #button;
  #lines;
  #contact;
  #server;
  #door;
  #move;
  #chat = crypto.randomUUID();
  #turns = []; // what was asked and answered, for Claude
  #answering = null; // stops the answer that is coming in, or that he is still saying
  #step = "question";
  #draft = { id: "", name: "", email: "", words: "" };
  #complete = false; // whether the visitor has seen the whole message, so only what is wrong is asked for again
  #given = new Set(); // the steps the visitor's own words have answered already (detailsIn)
  #written = false; // whether the visitor has given anything for the message, so Cancel asks before it is thrown away
  #resume = null; // shows the step of the message again, after "No, go back"
  #count; // how many characters are in the field, shown near the most it takes
  #started = false;
  #language = "en"; // of the visitor's last question, for the words around his answers (words.js)

  get #words() {
    return WORDS[this.#language];
  }

  constructor({ cloud, form, lines, contact, server, send = (url, options) => fetch(url, options), move }) {
    this.#cloud = cloud;
    this.#form = form;
    this.#field = form.querySelector("input");
    this.#area = form.querySelector("textarea");
    this.#button = form.querySelector("button");
    this.#lines = lines;
    this.#contact = contact;
    this.#server = server;
    this.#door = send; // fetch, through the door that shows the server a person is asking (human.js)
    this.#move = move;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!this.#answering) return this.#submit();
      this.#answering.abort(); // "Stop": also what he was saying
      this.#cloud.hush();
    });
    this.#count = form.querySelector(".count");
    this.#area.addEventListener("input", () => this.#grow());
    form.addEventListener("input", () => {
      this.#counted();
      if (!this.#answering) this.#move.show("typing");
    });
  }

  /** The buttons that Claude can offer (ezeekiel/server/tools.js), and what each one does. */
  #choices = {
    cv: () => ({ href: this.#contact.cv, download: this.#contact.cv, act: () => this.#cloud.say(this.#words.downloadStarted, { buttons: this.#offer("summary", "message") }) }),
    credentials: () => ({ act: () => this.#move.guide("credentials") }),
    skills: () => ({ act: () => this.#move.guide("skills") }),
    projects: () => ({ act: () => this.#move.guide("projects") }),
    about: () => ({ act: () => this.#move.guide("about") }),
    summary: () => ({ act: () => this.#ask(this.#words.summaryQuestion) }),
    message: () => ({ act: () => this.#startMessage() }),
  };

  #offer(...names) {
    return names.filter((name) => Object.hasOwn(this.#choices, name)).map((name) => ({ label: this.#words.buttons[name], ...this.#choices[name]() }));
  }

  /** Small print for the first thing he says: that the chat is saved, and where to read more. */
  #privacy() {
    return [`${this.#words.privacy} `, { text: this.#words.privacyLink, href: this.#contact.privacy }];
  }

  /** Opens the conversation, or goes on where it was. `opening` is what he says first, if not the usual welcome. */
  open(opening = this.#lines.opening) {
    if (this.#started) return;
    this.#started = true;
    this.#cloud.say(opening, {
      note: this.#privacy(),
      buttons: [...this.#lines.questions.map((question) => ({ label: question, act: () => this.#ask(question) })), ...this.#offer("message")],
    });
    this.#take("question");
  }

  /** Opens the conversation with a message for Jhoncarlo. */
  write() {
    this.#started = true;
    this.#startMessage();
  }

  /** The tour needs the cloud, so the conversation opens anew afterwards. */
  leave() {
    this.#answering?.abort();
    this.#answering = null;
    if (this.#step === "question") this.#started = false;
  }

  focus() {
    (this.#area.hidden ? this.#field : this.#area).focus({ preventScroll: true });
  }

  // ---------- The field ----------

  #FIELDS = { // and the words for each, in words.js
    question: { most: 500 },
    name: { most: 100, autocomplete: "name" },
    email: { most: 254, autocomplete: "email", inputMode: "email" },
    words: { most: 3000 },
    code: { most: 12, autocomplete: "one-time-code", inputMode: "numeric" },
  };

  /** Turns the field into the one for this step. While the message is being checked there is none. */
  #take(step) {
    this.#step = step;
    const settings = Object.hasOwn(this.#FIELDS, step) && { ...this.#FIELDS[step], ...this.#words.fields[step] };
    this.#form.hidden = !settings;
    if (!settings) return this.#move.changed();
    const field = step === "words" ? this.#area : this.#field;
    const other = step === "words" ? this.#field : this.#area;
    const hadFocus = this.#form.contains(document.activeElement);
    field.hidden = false;
    other.hidden = true;
    field.value = this.#draft[step] ?? "";
    field.placeholder = settings.hint;
    field.maxLength = settings.most;
    field.setAttribute("aria-label", settings.label);
    field.removeAttribute("aria-invalid");
    field.autocomplete = settings.autocomplete ?? "off";
    field.inputMode = settings.inputMode ?? "text";
    this.#button.textContent = settings.button;
    this.#grow();
    this.#counted();
    this.#move.changed();
    if (hadFocus) field.focus({ preventScroll: true });
  }

  /** Near the most a field takes, it shows how many characters are in it, so nothing is cut off without a word. */
  #counted() {
    const field = this.#area.hidden ? this.#field : this.#area;
    const { length } = field.value;
    const most = field.maxLength;
    const near = most >= 100 && length >= most * 0.8;
    if (near !== !this.#count.hidden) {
      this.#count.hidden = !near;
      this.#move.changed();
    }
    this.#count.textContent = `${length} / ${most}`;
    this.#count.classList.toggle("full", length >= most);
  }

  #grow() {
    this.#area.style.height = "auto";
    this.#area.style.height = `${this.#area.scrollHeight + 2}px`;
    this.#move.changed();
  }

  #submit() {
    const value = (this.#area.hidden ? this.#field : this.#area).value.trim();
    if (!value) return this.focus();
    if (this.#step === "question") return this.#ask(value);
    this.#nextStep(value);
  }

  // ---------- Questions ----------

  async #ask(question) {
    this.#language = languageOf(question) ?? this.#language;
    this.#take("question");
    if (matchMedia("(pointer: coarse)").matches) this.#field.blur(); // puts the keyboard away, so the answer has room
    const answer = new AbortController();
    this.#answering = answer;
    this.#button.textContent = this.#words.stop;
    this.#move.feel("thinking");
    const spoken = this.#cloud.say("", { asked: question });

    let said = "";
    let buttons = [];
    let message = false;
    let feeling = "idle"; // comes with the answer, and shows while he speaks
    try {
      const response = await this.#door(this.#server, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat: this.#chat, turns: [...this.#turns, question].slice(-MOST_TURNS) }),
        signal: answer.signal,
      });
      if (!response.ok) throw Object.assign(new Error("refused"), await response.json().catch(() => ({})));
      for await (const piece of piecesOf(response.body)) {
        if (piece.feel) feeling = piece.feel;
        if (piece.say) {
          if (!said) this.#move.feel(feeling);
          said += piece.say;
          this.#cloud.add(piece.say);
        }
        if (Array.isArray(piece.offer)) buttons = this.#offer(...piece.offer);
        if (piece.start === "message") message = true;
      }
    } catch (error) {
      if (answer.signal.aborted) {
        if (!said && this.#answering === answer) { // "Stop" before he had said anything
          this.#cloud.add(this.#words.stopped);
          this.#move.feel("idle");
        }
      } else {
        // The question waits in the field and behind "Try again", so nobody has to type it again.
        const again = { label: this.#words.buttons.again, act: () => this.#ask(question) };
        const { problems } = this.#words;
        if (this.#step === "question" && !this.#field.value) this.#field.value = question;
        if (said) {
          this.#cloud.add(problems.broken);
          buttons = [again];
        } else {
          const reason = navigator.onLine ? error.reason : "offline";
          this.#cloud.add(problems[Object.hasOwn(problems, reason) && reason !== "broken" ? reason : "other"]);
          buttons = reason === "day" ? this.#offer("cv", "message") : [again, ...(reason === "minute" ? [] : this.#offer(reason === "human" ? "cv" : "message"))]; // a message would need the server too
          this.#move.show({ minute: "unclear", day: "pity", offline: "pity" }[reason] ?? "sorry");
        }
        this.#counted();
      }
    }
    if (said || message) this.#turns.push(question, said.trim().slice(0, MOST_REPLY).toWellFormed() || this.#words.messageStart);
    if (this.#answering !== answer) return; // he has gone on to something else, which has the cloud now
    this.#cloud.finish(message ? [] : buttons);
    await spoken; // his voice can be some sentences behind, and "Stop" is there until he has finished
    if (this.#answering !== answer) return; // something else has begun meanwhile
    this.#answering = null;
    if (this.#step === "question") this.#button.textContent = this.#words.fields.question.button;
    if (message) return this.#startMessage(detailsIn(question));
    if (said) this.#move.feel(feeling, { lasts: 4 });
  }

  // ---------- A message for Jhoncarlo ----------

  /** `found` is what the visitor wrote already (detailsIn): it is not asked for again, but shown before it is sent. */
  async #startMessage(found = {}) {
    this.#answering?.abort();
    this.#answering = null;
    this.#draft.id ||= crypto.randomUUID();
    this.#given = new Set(STEPS.filter((step) => found[step]));
    for (const step of this.#given) this.#draft[step] = found[step];
    this.#written = this.#given.size > 0;
    this.#complete = false;
    if (this.#given.has("email")) { // an address that can't receive email is found out at once
      this.#take("checking");
      const { reason, instead } = await this.#tell("address", { email: found.email });
      if (this.#step !== "checking") return; // the visitor has changed their mind meanwhile
      if (reason === "address") return this.#refused(reason, instead);
    }
    this.#askNext(null, { note: this.#privacy() });
  }

  /** Asks for the next detail after `step` that the visitor hasn't given yet, or shows the whole message. */
  #askNext(step, { note } = {}) {
    const next = STEPS.slice(STEPS.indexOf(step) + 1).find((later) => !this.#given.has(later));
    if (!next) return this.#check({ note });
    const { name } = this.#draft;
    const words = {
      name: this.#words.messageStart,
      email: this.#words.askEmail(step === "name" || this.#given.has("name") ? name : ""),
      words: this.#words.askWords,
    }[next];
    this.#askFor(next, words, undefined, { note });
  }

  #askFor(step, words, buttons = [this.#cancel()], { wrong = false, note } = {}) {
    this.#resume = () => this.#askFor(step, words, buttons, { wrong, note });
    this.#move.feel("idle");
    this.#cloud.say(words, { buttons, note });
    this.#take(step);
    this.#invite();
    if (wrong) (this.#area.hidden ? this.#field : this.#area).setAttribute("aria-invalid", "true");
  }

  #cancel() {
    return { label: this.#words.buttons.cancel, act: () => this.#giveUp() };
  }

  /** The next word can be typed at once, unless the visitor has gone elsewhere or a keyboard would cover the screen. */
  #invite() {
    const here = document.activeElement;
    if (matchMedia("(pointer: fine)").matches && (here === document.body || here.closest(".ezeekiel"))) this.focus();
  }

  async #nextStep(value) {
    if (this.#step === "code") {
      const code = value.replace(/\D/g, "");
      return code.length === 6 ? this.#send(code) : this.#refused("code");
    }
    if (this.#step === "email" && !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(value)) {
      this.#askFor("email", this.#words.badEmail, undefined, { wrong: true });
      this.#move.show("unclear");
      this.#field.value = value;
      return;
    }
    const step = this.#step;
    if (step === "words") this.#language = languageOf(value) ?? this.#language; // the steps after it in the message's language
    this.#draft[step] = value;
    this.#written = true;
    this.#given.delete(step);
    if (step === "name") this.#complete = false; // from the beginning
    if (step === "email") { // an address that can't receive email is found out at once
      this.#take("checking");
      const { reason, instead } = await this.#tell("address", { email: value });
      if (this.#step !== "checking") return; // the visitor has changed their mind meanwhile
      if (reason === "address") return this.#refused(reason, instead);
      if (this.#complete) return this.#check();
    }
    this.#askNext(step);
  }

  /** Shows everything once more. Nothing is sent before the visitor presses "Send". */
  #check({ note } = {}) {
    const { name, email, words } = this.#draft;
    const said = this.#words;
    this.#resume = () => this.#check({ note });
    this.#complete = true;
    this.#take("check");
    this.#cloud.say(said.check, {
      note: [said.codeFirst, ...(note ? [" ", ...note] : [])],
      details: [[said.details.name, name], [said.details.email, email], [said.details.words, words]],
      buttons: [
        { label: said.buttons.send, act: () => this.#sendCode() },
        { label: said.buttons.change, act: () => {
          this.#given.clear(); // every step, with what was written in it
          this.#askFor("name", this.#words.startOver);
        } },
        this.#cancel(),
      ],
    });
  }

  /** Has a 6-digit code sent to the address, so nobody can write in somebody else's name. */
  async #sendCode() {
    this.#take("sending");
    this.#move.feel("thinking");
    this.#cloud.say("");
    const { email } = this.#draft;
    const { sent, reason, instead } = await this.#tell("code", { ...this.#draft, chat: this.#chat });
    if (sent) {
      this.#askFor("code", this.#words.codeSent(email), this.#codeButtons());
      return this.#move.show("code");
    }
    this.#refused(reason, instead);
  }

  #codeButtons() {
    const { buttons } = this.#words;
    return [
      { label: buttons.newCode, act: () => this.#sendCode() },
      { label: buttons.changeAddress, act: () => this.#askFor("email", this.#words.correctAddress) },
      this.#cancel(),
    ];
  }

  /** The message goes out together with the code. The server passes it on only when the code is right. */
  async #send(code) {
    this.#take("sending");
    this.#move.feel("thinking");
    this.#cloud.say("");
    const { name, email } = this.#draft;
    const { saved, emailed, reason } = await this.#tell("message", { ...this.#draft, code, chat: this.#chat });
    if (!saved) return this.#refused(reason, undefined, () => this.#send(code)); // the code still works, so no new one
    this.#draft = { id: "", name, email, words: "" };
    this.#written = false;
    this.#move.show("sent");
    this.#cloud.add(emailed ? this.#words.sent(email) : this.#words.savedOnly(this.#contact.email));
    this.#cloud.finish(this.#offer("cv", "skills"));
    this.#take("question");
    this.#invite();
  }

  /** Says why a message was not sent, and goes back to the step where it can be put right. `again` repeats the step that failed. */
  #refused(reason, instead, again = () => this.#sendCode()) {
    const moment = ["address", "code", "old"].includes(reason) ? "unclear" : ["day", "offline", "rude"].includes(reason) ? "pity" : "sorry";
    queueMicrotask(() => this.#move.show(moment)); // after the question that follows
    const said = this.#words;
    if (reason === "address") return this.#addressAgain(instead);
    if (reason === "rude") return this.#askFor("words", said.rude, undefined, { wrong: true });
    if (reason === "code") return this.#askFor("code", said.wrongCode, this.#codeButtons(), { wrong: true });
    if (reason === "old") return this.#askFor("code", said.oldCode, this.#codeButtons());
    const why = Object.hasOwn(said.notSent, reason) ? said.notSent[reason] : said.notSent.other;
    const words = `${why}${why.endsWith(":") ? ` ${this.#contact.email}` : ""}`;
    const buttons = [{ label: said.buttons.again, act: again }, this.#cancel()];
    this.#resume = () => this.#cloud.say(words, { buttons });
    this.#cloud.add(words);
    this.#cloud.finish(buttons);
  }

  #addressAgain(instead) {
    const { email } = this.#draft;
    const right = instead && `${email.split("@")[0]}@${instead}`;
    this.#askFor("email", this.#words.noMail(email.split("@")[1], right),
      [...(right ? [{ label: this.#words.buttons.yesAddress(right), act: () => this.#nextStep(right) }] : []), this.#cancel()], { wrong: true });
  }

  /** Sends something to Ezeekiel's server. Answers what it said, or the reason why nothing came back. */
  async #tell(path, what) {
    try {
      const response = await this.#door(new URL(path, this.#server), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(what),
        signal: AbortSignal.timeout(30_000),
        keepalive: true, // also when the visitor leaves right after sending
      });
      return response.status === 204 ? {} : await response.json();
    } catch (error) {
      return { reason: !navigator.onLine ? "offline" : error.reason === "human" ? "human" : "other" };
    }
  }

  /** Cancel. A message the visitor has begun is thrown away only when they say so; "No, go back" brings it back as it was. */
  #giveUp() {
    const field = this.#area.hidden ? this.#field : this.#area;
    const typed = this.#form.hidden ? "" : field.value;
    if (!this.#written && !typed.trim()) return this.#stopMessage(this.#words.cancelled);
    const resume = this.#resume;
    this.#take("discard"); // no field while he asks
    this.#move.feel("idle");
    this.#cloud.say(this.#words.discard, {
      buttons: [
        { label: this.#words.buttons.discard, act: () => {
          this.#draft = { id: "", name: "", email: "", words: "" };
          this.#given.clear();
          this.#complete = false;
          this.#stopMessage(this.#words.discarded);
        } },
        { label: this.#words.buttons.keep, act: () => {
          resume?.();
          const back = this.#area.hidden ? this.#field : this.#area;
          if (typed && !this.#form.hidden) {
            back.value = typed;
            this.#counted();
            this.#grow();
          }
        } },
      ],
    });
  }

  #stopMessage(words) {
    this.#written = false;
    this.#resume = null;
    this.#cloud.say(words, { buttons: this.#offer("cv", "skills", "message") });
    this.#take("question");
  }
}

/** Reads the server's answer: one piece of JSON on every line. */
async function* piecesOf(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + value).split("\n");
    rest = lines.pop();
    for (const line of lines) if (line) yield JSON.parse(line);
  }
}

// The conversation: questions go to Ezeekiel's own server (ezeekiel/server), which asks Claude and sends back his
// words as they come. A message for Jhoncarlo is put together here, step by step and with fixed words, so Claude never
// sees a visitor's name or email address. The server sends a code to that address, and passes the message on only when
// the visitor knows the code.

// What the server accepts (ezeekiel/server/chat.js): the new question and the six exchanges before it, and so many
// characters of an earlier answer.
const MOST_TURNS = 13;
const MOST_REPLY = 2_000;
const MESSAGE_START = "I’ll gladly pass a message on to Jhoncarlo. What’s your name?";

const PROBLEMS = {
  minute: "You’re quicker than I am! Give me a minute, then ask again.",
  day: "I’ve said all I can for today. You can still leave Jhoncarlo a message.",
  offline: "I can’t get online. Check your connection, then ask me again.",
  other: "I can’t think straight right now. Try again in a moment, or leave Jhoncarlo a message.",
  broken: " … Sorry, I lost my train of thought. Could you ask that again?",
};
const NOT_SENT = {
  minute: "That was a lot at once. Wait a minute, then press “Try again”.",
  day: "I can’t pass on any more messages today. Please write to him yourself:",
  offline: "I can’t get online, so your message is not sent yet. Check your connection, then try again.",
  other: "Something went wrong, and your message is not sent yet. Try again, or write to him yourself:",
};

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
  #move;
  #chat = crypto.randomUUID();
  #turns = []; // what was asked and answered, for Claude
  #answering = null; // stops the answer that is coming in
  #step = "question";
  #draft = { id: "", name: "", email: "", words: "" };
  #complete = false; // whether the visitor has seen the whole message, so only what is wrong is asked for again
  #started = false;

  constructor({ cloud, form, lines, contact, server, move }) {
    this.#cloud = cloud;
    this.#form = form;
    this.#field = form.querySelector("input");
    this.#area = form.querySelector("textarea");
    this.#button = form.querySelector("button");
    this.#lines = lines;
    this.#contact = contact;
    this.#server = server;
    this.#move = move;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (this.#answering) this.#answering.abort();
      else this.#submit();
    });
    this.#area.addEventListener("input", () => this.#grow());
    form.addEventListener("input", () => this.#answering || this.#move.show("typing"));
  }

  /** The buttons that Claude can offer (ezeekiel/server/tools.js), and what each one does. */
  #choices = {
    cv: () => ({ label: "Download CV", href: this.#contact.cv, download: this.#contact.cv, act: () => this.#cloud.say("Here it comes! You’ll find it in your downloads. Is there anything else you’d like to know?", { buttons: this.#offer("summary", "message") }) }),
    credentials: () => ({ label: "View qualifications", act: () => this.#move.guide("credentials") }),
    skills: () => ({ label: "See all skills", act: () => this.#move.guide("skills") }),
    about: () => ({ label: "Meet Jhoncarlo", act: () => this.#move.guide("about") }),
    summary: () => ({ label: "Quick summary", act: () => this.#ask("Give me a quick summary of his qualifications.") }),
    message: () => ({ label: "Leave a message", act: () => this.#startMessage() }),
  };

  #offer(...names) {
    return names.filter((name) => Object.hasOwn(this.#choices, name)).map((name) => this.#choices[name]());
  }

  /** Opens the conversation, or goes on where it was. */
  open() {
    if (this.#started) return;
    this.#started = true;
    this.#cloud.say(this.#lines.opening, {
      buttons: [...this.#lines.questions.map((question) => ({ label: question, act: () => this.#ask(question) })), ...this.#offer("message")],
    });
    this.#take("question");
  }

  /** The tour needs the cloud, so the conversation opens anew afterwards. */
  leave() {
    this.#answering?.abort();
    if (this.#step === "question") this.#started = false;
  }

  focus() {
    (this.#area.hidden ? this.#field : this.#area).focus({ preventScroll: true });
  }

  // ---------- The field ----------

  #FIELDS = {
    question: { label: "Your question for Ezeekiel", hint: "Ask me anything", button: "Ask", most: 500 },
    name: { label: "Your name", hint: "Your name", button: "Next", most: 100, autocomplete: "name" },
    email: { label: "Your email address", hint: "name@example.com", button: "Next", most: 254, autocomplete: "email", inputMode: "email" },
    words: { label: "Your message", hint: "Your message", button: "Next", most: 3000 },
    code: { label: "The 6-digit code from your email", hint: "6-digit code", button: "Send", most: 12, autocomplete: "one-time-code", inputMode: "numeric" },
  };

  /** Turns the field into the one for this step. While the message is being checked there is none. */
  #take(step) {
    this.#step = step;
    const settings = this.#FIELDS[step];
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
    this.#move.changed();
    if (hadFocus) field.focus({ preventScroll: true });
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
    this.#take("question");
    if (matchMedia("(pointer: coarse)").matches) this.#field.blur(); // puts the keyboard away, so the answer has room
    const answer = new AbortController();
    this.#answering = answer;
    this.#button.textContent = "Stop";
    this.#move.feel("thinking");
    this.#cloud.say("", { asked: question });

    let said = "";
    let buttons = [];
    let message = false;
    let feeling = "idle"; // comes with the answer, and shows while he speaks
    try {
      const response = await fetch(this.#server, {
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
        if (!said) {
          this.#cloud.add("All right, never mind that one.");
          this.#move.feel("idle");
        }
      } else if (said) {
        this.#cloud.add(PROBLEMS.broken);
      } else {
        const reason = navigator.onLine ? error.reason : "offline";
        this.#cloud.add(PROBLEMS[Object.hasOwn(PROBLEMS, reason) ? reason : "other"]);
        buttons = reason === "minute" ? [] : this.#offer("cv", "message");
        this.#move.show({ minute: "unclear", day: "pity", offline: "pity" }[reason] ?? "sorry");
      }
    }
    this.#answering = null;
    if (said || message) this.#turns.push(question, said.trim().slice(0, MOST_REPLY).toWellFormed() || MESSAGE_START);
    if (this.#step === "question") this.#button.textContent = this.#FIELDS.question.button;
    if (message) return this.#startMessage();
    this.#cloud.finish(buttons);
    if (said) this.#move.feel(feeling, { lasts: 7 });
  }

  // ---------- A message for Jhoncarlo ----------

  #startMessage() {
    this.#answering?.abort();
    this.#draft.id ||= crypto.randomUUID();
    this.#askFor("name", MESSAGE_START);
  }

  #askFor(step, words, buttons = [{ label: "Never mind", act: () => this.#giveUp() }], { wrong = false } = {}) {
    this.#move.feel("idle");
    this.#cloud.say(words, { buttons });
    this.#take(step);
    this.#invite();
    if (wrong) (this.#area.hidden ? this.#field : this.#area).setAttribute("aria-invalid", "true");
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
      this.#askFor("email", "Hmm, that doesn’t look like an email address. Could you check it?", undefined, { wrong: true });
      this.#move.show("unclear");
      this.#field.value = value;
      return;
    }
    const step = this.#step;
    this.#draft[step] = value;
    if (step === "name") this.#complete = false; // from the beginning
    if (step === "email") { // an address that can't receive email is found out at once
      this.#take("checking");
      const { reason, instead } = await this.#tell("address", { email: value });
      if (this.#step !== "checking") return; // the visitor has changed their mind meanwhile
      if (reason === "address") return this.#refused(reason, instead);
      if (this.#complete) return this.#check();
    }
    if (step === "name") this.#askFor("email", `Nice to meet you, ${value}. What’s your email address, so Jhoncarlo can reply?`);
    else if (step === "email") this.#askFor("words", "Thank you. And what would you like to tell him?");
    else this.#check();
  }

  /** Shows everything once more. Nothing is sent before the visitor presses "Send". */
  #check() {
    const { name, email, words } = this.#draft;
    this.#complete = true;
    this.#take("check");
    this.#cloud.say("This is what I’ll send to Jhoncarlo. Is it right?", {
      note: "I’ll email you a short code first, to make sure the address is yours.",
      details: [["Name", name], ["Email", email], ["Message", words]],
      buttons: [
        { label: "Send", act: () => this.#sendCode() },
        { label: "Change it", act: () => this.#askFor("name", "Of course. Let’s go through it again. Your name?") },
        { label: "Never mind", act: () => this.#giveUp() },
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
      this.#askFor("code", `One last step. I’ve emailed a 6-digit code to ${email}, so I know it’s really you. What does it say?`, this.#codeButtons());
      return this.#move.show("code");
    }
    this.#refused(reason, instead);
  }

  #codeButtons() {
    return [
      { label: "Send a new code", act: () => this.#sendCode() },
      { label: "Change my address", act: () => this.#askFor("email", "Of course. What’s the right email address?") },
      { label: "Never mind", act: () => this.#giveUp() },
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
    this.#move.show("sent");
    this.#cloud.add(emailed
      ? `Done! Your message is on its way to Jhoncarlo, and he’ll reply to ${email}. Is there anything else I can help with?`
      : `Your message is saved, so Jhoncarlo can read it. The email to him didn’t go out, though. If it’s urgent, please write to him as well: ${this.#contact.email}`);
    this.#cloud.finish(this.#offer("cv", "skills"));
    this.#take("question");
    this.#invite();
  }

  /** Says why a message was not sent, and goes back to the step where it can be put right. `again` repeats the step that failed. */
  #refused(reason, instead, again = () => this.#sendCode()) {
    const moment = ["address", "code", "old"].includes(reason) ? "unclear" : ["day", "offline", "rude"].includes(reason) ? "pity" : "sorry";
    queueMicrotask(() => this.#move.show(moment)); // after the question that follows
    if (reason === "address") return this.#addressAgain(instead);
    if (reason === "rude") return this.#askFor("words", "I can’t pass that on, because some of it is rude or not suitable for work. Could you say it in a friendlier way?", undefined, { wrong: true });
    if (reason === "code") return this.#askFor("code", "That’s not the code I sent. Could you look again?", this.#codeButtons(), { wrong: true });
    if (reason === "old") return this.#askFor("code", "That code doesn’t work any more. Shall I send you a new one?", this.#codeButtons());
    const why = Object.hasOwn(NOT_SENT, reason) ? NOT_SENT[reason] : NOT_SENT.other;
    this.#cloud.add(`${why}${why.endsWith(":") ? ` ${this.#contact.email}` : ""}`);
    this.#cloud.finish([{ label: "Try again", act: again }, { label: "Never mind", act: () => this.#giveUp() }]);
  }

  #addressAgain(instead) {
    const { email } = this.#draft;
    const right = instead && `${email.split("@")[0]}@${instead}`;
    this.#askFor("email", right ? `Hmm, “${email.split("@")[1]}” can’t receive email. Did you mean ${right}?` : `Hmm, “${email.split("@")[1]}” can’t receive email. Could you check the address?`,
      [...(right ? [{ label: `Yes, ${right}`, act: () => this.#nextStep(right) }] : []), { label: "Never mind", act: () => this.#giveUp() }], { wrong: true });
  }

  /** Sends something to Ezeekiel's server. Answers what it said, or the reason why nothing came back. */
  async #tell(path, what) {
    try {
      const response = await fetch(new URL(path, this.#server), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(what),
        signal: AbortSignal.timeout(30_000),
        keepalive: true, // also when the visitor leaves right after sending
      });
      return response.status === 204 ? {} : await response.json();
    } catch {
      return { reason: navigator.onLine ? "other" : "offline" };
    }
  }

  /** What was typed stays, in case the visitor changes their mind. */
  #giveUp() {
    this.#cloud.say("No problem, nothing was sent. What else can I do for you?", { buttons: this.#offer("cv", "skills", "message") });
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

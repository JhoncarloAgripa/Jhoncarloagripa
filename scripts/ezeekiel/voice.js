// Ezeekiel's voice. It is on until the visitor switches it off. His server reads English sentences aloud with a
// professional voice (ezeekiel/server/voice.js). For other languages, and when that voice is used up for the day, the
// visitor's own browser speaks.

const MOST = 380; // characters in one piece; the server takes a few more
const PATIENCE = 12_000; // milliseconds until a sentence has to be there
const MOUTH = 230; // milliseconds between two words, for his mouth

// The best voices that browsers bring along, best first. All of them sound like a calm, professional speaker.
const VOICES = [/(Andrew|Brian|Christopher|Guy|Eric|Ryan|Steffan).*Natural/, /Natural/, /Google UK English Male/, /Google US English/, /^Daniel/, /^Alex/, /^Samantha/, /Microsoft (Mark|David)/];

const count = (text, words) => text.match(words)?.length ?? 0;
const ENGLISH = /\b(the|and|you|is|are|to|of|his|he|can|with|for|what|I)\b/gi;
const FILIPINO = /\b(ang|ng|mga|sa|po|ay|siya|niya|ako|ikaw|hindi|para|kay|naman|kumusta|mo|ko|si)\b/gi;
const ELSEWHERE = /[^\u0000-\u024f\u2000-\u206f\u20a0-\u20cf]|[áéíóúñãõçäöüßàèêâîôû¿¡]|\b(que|los|las|una|und|der|das|les|est|pour|della)\b/giu;

/** The language of a sentence: "en", "fil", or that of the visitor's browser for any other. */
export function languageOf(text, browser = navigator.language) {
  const english = count(text, ENGLISH);
  if (count(text, FILIPINO) > english) return "fil";
  return count(text.replace(/r[ée]sum[ée]/gi, ""), ELSEWHERE) > english ? browser : "en";
}

/** Whole sentences together, in pieces that are short enough for the server. */
export const pieces = (text) => text.trim().match(new RegExp(`\\S[^]{0,${MOST - 1}}(?=\\s|$)`, "g")) ?? [];

export class Voice {
  #server;
  #speaks;
  #speaker;
  #silent = true; // for all of what he is saying now, so he never begins in the middle of it
  #waiting = ""; // the beginning of a sentence that is not complete yet
  #queue = Promise.resolve(); // what is being read, one piece after the other
  #stopped = new AbortController();
  #missing = ""; // how long the professional voice can't speak: "answer", "visit", or not at all
  on = true;

  /** `speaks` hears every word as it is spoken. */
  constructor(server, speaks, speaker) {
    this.#server = server;
    this.#speaks = speaks;
    this.#speaker = speaker;
  }

  /** Answers once he has read aloud everything he was given, or at once when he is not reading. */
  get done() {
    return this.#queue;
  }

  switch(on) {
    this.on = on;
    this.stop();
  }

  /** More words. A sentence is read as soon as it is whole, so he can begin before an answer is complete. */
  add(words) {
    if (this.#silent) return;
    this.#waiting += words;
    const end = this.#waiting.search(/[.!?…:][”"’)]?\s[^.!?…:]*$/);
    if (end < 0) return;
    this.#read(this.#waiting.slice(0, end + 2));
    this.#waiting = this.#waiting.slice(end + 2);
  }

  finish() {
    if (!this.#silent) this.#read(this.#waiting);
    this.#waiting = "";
  }

  /** Ends what he is saying. What he says next can be heard if the voice is on and the browser allows it by then. */
  stop() {
    this.#silent = !this.on || !this.#speaker.ready;
    this.#waiting = "";
    if (this.#missing === "answer") this.#missing = "";
    this.#stopped.abort();
    this.#stopped = new AbortController();
    this.#queue = Promise.resolve();
    globalThis.speechSynthesis?.cancel();
  }

  #read(text) {
    const { signal } = this.#stopped;
    for (const piece of pieces(text)) {
      const language = languageOf(piece);
      const sound = language === "en" ? this.#fetch(piece, signal) : Promise.resolve(null); // asked for now, so it is there in time
      this.#queue = this.#queue.then(async () => {
        const audio = await sound;
        if (signal.aborted) return;
        // Whoever has begun to speak in place of the other goes on, so the voices don't alternate.
        const professional = audio && !this.#missing;
        await (professional ? this.#play(audio, signal) : this.#speak(piece, language, signal));
      });
    }
  }

  /** The professional voice, or null when it can't speak now. */
  async #fetch(words, signal) {
    if (this.#missing) return null;
    try {
      const response = await fetch(new URL("voice", this.#server), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(PATIENCE)]),
      });
      if (response.ok) return await this.#speaker.context.decodeAudioData(await response.arrayBuffer());
      const { reason } = await response.json().catch(() => ({}));
      if (reason === "minute") this.#missing ||= "answer"; // too much at once: the next answer can have it again
      else this.#missing = "visit"; // used up for today
    } catch {
      if (!signal.aborted) this.#missing ||= "answer"; // too slow, or offline for a moment
    }
    return null;
  }

  #play(audio, signal) {
    return new Promise((resolve) => {
      const { context } = this.#speaker;
      const source = context.createBufferSource();
      source.buffer = audio;
      source.connect(context.destination);
      const mouth = setInterval(() => this.#speaks("word "), MOUTH);
      source.onended = () => {
        clearInterval(mouth);
        resolve();
      };
      signal.addEventListener("abort", () => source.stop(), { once: true });
      source.start();
    });
  }

  /** The browser's own voice. */
  #speak(words, language, signal) {
    if (!("speechSynthesis" in globalThis)) return undefined;
    return new Promise((resolve) => {
      const speech = new SpeechSynthesisUtterance(words);
      speech.voice = this.#best(language);
      speech.lang = speech.voice?.lang ?? language;
      speech.onboundary = () => this.#speaks("word ");
      speech.onend = speech.onerror = resolve;
      signal.addEventListener("abort", resolve, { once: true });
      speechSynthesis.speak(speech);
    });
  }

  #best(language) {
    const voices = speechSynthesis.getVoices().filter(({ lang }) => lang.toLowerCase().startsWith(language.slice(0, 3).replace("-", "").toLowerCase()));
    for (const wish of VOICES) {
      const voice = voices.find(({ name }) => wish.test(name));
      if (voice) return voice;
    }
    return voices[0] ?? null;
  }
}

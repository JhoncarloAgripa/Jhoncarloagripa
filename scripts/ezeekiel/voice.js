// Ezeekiel's voice. It is off until the visitor switches it on. His server reads English sentences aloud with a
// professional voice (ezeekiel/server/voice.js). What he says by himself, such as his greeting and the tour, was recorded
// with that voice and comes with the site (ezeekiel/recordings), so it never uses up the voice's daily amount. For
// other languages, and when the professional voice is late or used up, the visitor's own browser speaks.
//
// The voice leads and the cloud follows: the cloud gives it his words as soon as it has them, so the sound is fetched
// while he is still on his way, and shows each word when he says it (`reach`). Without a voice the cloud keeps its
// own pace.

const MOST = 380; // characters in one piece; the server takes a few more
const PATIENCE = 12_000; // milliseconds the server may take for a sentence
const LATE = 2_500; // milliseconds he waits for a sentence when it is its turn; then the browser says it
const MOUTH = 230; // milliseconds between two words, for his mouth
const PACE = 68; // milliseconds a character takes the browser's voice, more or less

// The best voices that browsers bring along, best first. All of them sound like a calm, professional speaker.
const VOICES = [/(Andrew|Brian|Christopher|Guy|Eric|Ryan|Steffan).*Natural/, /Natural/, /Google UK English Male/, /Google US English/, /^Daniel/, /^Alex/, /^Samantha/, /Microsoft (Mark|David)/];

const count = (text, words) => text.match(words)?.length ?? 0;
const ENGLISH = /\b(the|and|you|is|are|to|of|his|he|can|with|for|what|I)\b/gi;
const FILIPINO = /\b(ang|ng|mga|sa|po|ay|siya|niya|ako|ikaw|hindi|para|kay|naman|kumusta|mo|ko|si)\b/gi;
const ELSEWHERE = /[^\u0000-\u024f\u2000-\u206f\u20a0-\u20cf]|[áéíóúñãõçäöüßàèêâîôû¿¡]|\b(que|los|las|una|und|der|das|les|est|pour|della)\b/giu;
const SENTENCE_END = /[.!?…:][”"’)]?\s[^.!?…:]*$/; // the last end of a sentence that is followed by more

const wait = (time) => new Promise((resolve) => { setTimeout(resolve, time); });
const NEVER = new AbortController().signal; // for what is fetched ahead: it stays, whatever he says meanwhile

/** The language of a sentence: "en", "fil", or that of the visitor's browser for any other. */
export function languageOf(text, browser = navigator.language) {
  const english = count(text, ENGLISH);
  if (count(text, FILIPINO) > english) return "fil";
  return count(text.replace(/r[ée]sum[ée]/gi, ""), ELSEWHERE) > english ? browser : "en";
}

/** Whole sentences together, in pieces that are short enough for the server. */
export const pieces = (text) => text.trim().match(new RegExp(`\\S[^]{0,${MOST - 1}}(?=\\s|$)`, "g")) ?? [];

/** Where words that are still coming in may be cut: after the last sentence that more words follow, or 0. */
const cut = (text) => {
  const end = text.search(SENTENCE_END);
  return end < 0 ? 0 : end + 2;
};

/** The pieces he reads a whole line in, when it comes all at once: the pieces it is recorded in. */
export const linePieces = (text) => [...pieces(text.slice(0, cut(text))), ...pieces(text.slice(cut(text)))];

/** The name of the recording of a piece: a fingerprint of its words (cyrb53), so a changed line never gets an old one. */
export function recordingOf(piece) {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < piece.length; i++) {
    a = Math.imul(a ^ piece.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ piece.charCodeAt(i), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, "0");
}

export class Voice {
  #server;
  #send;
  #speaks;
  #speaker;
  #silent = true; // for all of what he is saying now, so he never begins in the middle of it
  #waiting = ""; // the beginning of a sentence that is not complete yet
  #given = 0; // how many characters of what he is saying now came before #waiting
  #whole = true; // nothing more is coming
  #lines = []; // the pieces he reads: where each is in his words, and how far he has said it
  #begin = () => {};
  #begun = Promise.resolve(); // he speaks once his words begin to show
  #queue = Promise.resolve(); // what is being read, one piece after the other
  #stopped = new AbortController();
  #missing = ""; // how long the professional voice can't speak: "answer", "visit", or not at all
  #mute = false; // the browser's own voice didn't make a sound, so it isn't waited for again
  #ready = new Map(); // sounds fetched before he needs them: what he will probably say next
  #folder; // where the recordings are
  #recorded; // their names
  #fromSite = new WeakSet(); // sounds that are recordings
  on = false;

  /** `speaks` hears every word as it is spoken. `recordings` are on the site: the folder, and the names in it. */
  constructor(server, speaks, speaker, recordings = { folder: "", names: [] }, send = (url, options) => fetch(url, options)) {
    this.#server = server;
    this.#send = send; // fetch, through the door that shows the server a person is asking (human.js)
    this.#speaks = speaks;
    this.#speaker = speaker;
    this.#folder = recordings.folder;
    this.#recorded = new Set(recordings.names);
  }

  /** Answers once he has read aloud everything he was given, or at once when he is not reading. */
  get done() {
    return this.#queue;
  }

  /** Whether he is saying something at this moment. */
  get speaking() {
    return this.#lines.some((line) => line.began !== undefined && !line.over);
  }

  /** How many characters of what he is saying now can be shown: what he has said so far, or all when he is silent. */
  get reach() {
    if (this.#silent) return Infinity;
    let reach = 0;
    for (const line of this.#lines) {
      if (line.over) {
        reach = line.to;
        continue;
      }
      if (line.began === undefined) return Math.max(reach, line.from);
      const share = line.lasts > 0 ? Math.min(1, (performance.now() - line.began) / line.lasts) : 0;
      return Math.max(reach, line.from + Math.max(line.heard, share * (line.to - line.from)));
    }
    return this.#whole ? Infinity : reach;
  }

  switch(on) {
    this.on = on;
    this.#mute = false;
    this.stop();
  }

  /** More words. A sentence is fetched as soon as it is whole, long before it is his turn to say it. */
  add(words) {
    if (this.#silent) return;
    this.#whole = false;
    this.#waiting += words;
    const at = cut(this.#waiting);
    if (!at) return;
    this.#read(this.#waiting.slice(0, at));
    this.#waiting = this.#waiting.slice(at);
  }

  /** Nothing more is coming. */
  finish() {
    if (!this.#silent) this.#read(this.#waiting);
    this.#waiting = "";
    this.#whole = true;
  }

  /**
   * Fetches the sound for what he will probably say next, so he can say it without waiting. A recording comes even
   * before the visitor's first click, so the click that allows sound can be answered at once; the server is asked
   * only once he can be heard, and while it can speak.
   */
  prepare(text) {
    if (!this.on || !this.#speaker.context) return;
    const heard = this.#speaker.ready;
    for (const piece of linePieces(text)) {
      const possible = this.#recorded.has(recordingOf(piece)) || (heard && !this.#missing);
      if (possible && languageOf(piece) === "en" && !this.#ready.has(piece)) this.#ready.set(piece, this.#sound(piece, NEVER, heard));
    }
    while (this.#ready.size > 4) this.#ready.delete(this.#ready.keys().next().value); // the oldest is not needed any more
  }

  /** His words begin to show: from now on he may speak. */
  begin() {
    this.#begin();
  }

  /**
   * Ends what he is saying, and so nothing holds his words back until he is given new ones. What he says next can be
   * heard if the voice is on and the browser allows it by then.
   */
  stop() {
    this.#silent = !this.on || !this.#speaker.ready;
    this.#waiting = "";
    this.#given = 0;
    this.#whole = true;
    this.#lines = [];
    if (this.#missing === "answer") this.#missing = "";
    this.#stopped.abort();
    this.#stopped = new AbortController();
    this.#begun = new Promise((resolve) => { this.#begin = resolve; });
    this.#queue = Promise.resolve();
    globalThis.speechSynthesis?.cancel();
  }

  #read(text) {
    const { signal } = this.#stopped;
    const begun = this.#begun;
    let at = 0;
    for (const piece of pieces(text)) {
      at = text.indexOf(piece, at);
      const line = { from: this.#given + at, to: this.#given + at + piece.length, heard: 0, began: undefined, lasts: 0, over: false };
      at += piece.length;
      this.#lines.push(line);
      const language = languageOf(piece);
      const ahead = this.#ready.get(piece)?.then((audio) => audio ?? this.#sound(piece, signal)); // once more if it didn't come
      const sound = language === "en" ? ahead ?? this.#sound(piece, signal) : Promise.resolve(null); // asked for now, so it is there in time
      this.#ready.delete(piece);
      this.#queue = this.#queue.then(async () => {
        await begun;
        if (signal.aborted) return;
        const audio = await Promise.race([sound, wait(LATE).then(() => undefined)]);
        if (signal.aborted) return;
        if (audio === undefined) this.#missing ||= "answer"; // too late: the browser goes on, so the voices don't alternate
        const professional = audio && (this.#fromSite.has(audio) || !this.#missing);
        await (professional ? this.#play(audio, line, signal) : this.#speak(piece, language, line, signal));
        line.over = true;
      });
    }
    this.#given += text.length;
  }

  /** A piece in the professional voice: its recording on the site, or else from the `server`. Null when there is none. */
  async #sound(piece, signal, server = true) {
    const name = recordingOf(piece);
    if (this.#recorded.has(name)) {
      try {
        const response = await fetch(new URL(`${name}.mp3`, this.#folder), { signal });
        if (response.ok) {
          const audio = await this.#speaker.context.decodeAudioData(await response.arrayBuffer());
          this.#fromSite.add(audio);
          return audio;
        }
      } catch {
        if (signal.aborted) return null;
      }
    }
    return server ? this.#fetch(piece, signal) : null;
  }

  /** The professional voice from the server, or null when it can't speak now. */
  async #fetch(words, signal) {
    if (this.#missing) return null;
    try {
      const response = await this.#send(new URL("voice", this.#server), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(PATIENCE)]),
      });
      if (response.ok) return await this.#speaker.context.decodeAudioData(await response.arrayBuffer());
      const { reason } = await response.json().catch(() => ({}));
      if (reason === "minute" || reason === "human") this.#missing ||= "answer"; // the next answer can have it again
      else this.#missing = "visit"; // used up for today
    } catch {
      if (!signal.aborted) this.#missing ||= "answer"; // too slow, or offline for a moment
    }
    return null;
  }

  #play(audio, line, signal) {
    return new Promise((resolve) => {
      const { context } = this.#speaker;
      const source = context.createBufferSource();
      source.buffer = audio;
      source.connect(context.destination);
      const lasts = (audio.duration || 0) * 1000;
      const mouth = setInterval(() => this.#speaks("word "), MOUTH);
      const end = () => {
        clearInterval(mouth);
        clearTimeout(stuck);
        resolve();
      };
      const stuck = setTimeout(end, lasts + LATE); // a phone that took the sound away for another app
      source.onended = end;
      signal.addEventListener("abort", () => source.stop(), { once: true });
      Object.assign(line, { began: performance.now(), lasts });
      source.start();
    });
  }

  /** The browser's own voice. If it doesn't begin or doesn't end, he goes on without it. */
  #speak(words, language, line, signal) {
    if (!("speechSynthesis" in globalThis) || this.#mute) return undefined;
    return new Promise((resolve) => {
      const speech = new SpeechSynthesisUtterance(words);
      speech.voice = this.#best(language);
      speech.lang = speech.voice?.lang ?? language;
      speech.onstart = () => Object.assign(line, { began: performance.now(), lasts: words.length * PACE });
      speech.onboundary = ({ charIndex, charLength }) => {
        line.heard = Math.max(line.heard, charIndex + (charLength || 1));
        this.#speaks("word ");
      };
      const timers = [];
      const end = () => {
        timers.forEach(clearTimeout);
        resolve();
      };
      const giveUp = () => {
        speechSynthesis.cancel();
        end();
      };
      speech.onend = speech.onerror = end;
      signal.addEventListener("abort", end, { once: true });
      const silent = () => {
        this.#mute = true;
        giveUp();
      };
      timers.push(setTimeout(() => line.began === undefined && silent(), LATE), setTimeout(giveUp, LATE + words.length * PACE * 3));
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

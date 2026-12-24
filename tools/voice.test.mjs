// Checks how Ezeekiel's voice cuts up what he reads, which language he takes it for, who speaks when the
// professional voice can't, and how far the cloud may show his words. Stand-ins play the server, the loudspeaker and
// the browser's own voice.

import assert from "node:assert/strict";
import { test } from "node:test";
import { ownLines } from "../site/scripts/ezeekiel/lines.js";
import { languageOf, linePieces, pieces, recordingOf, Voice } from "../site/scripts/ezeekiel/voice.js";
import { readContent, readRecordings } from "./content.mjs";

test("everything he says by himself is read as English", () => {
  for (const line of [...ownLines(readContent().ezeekiel), "Certainly. Would you like to download Jhoncarlo’s résumé?", "Hello!", "Sure."]) assert.equal(languageOf(line, "de-DE"), "en", line);
});

test("everything he says by himself is recorded, and nothing else", () => {
  const wanted = [...new Set(ownLines(readContent().ezeekiel).flatMap(linePieces).map(recordingOf))].sort();
  assert.deepEqual(readRecordings(), wanted, "His lines have changed: run `npm run record` in ezeekiel/, then `npm run build`.");
});

test("other languages are left to the visitor's browser", () => {
  assert.equal(languageOf("Kumusta! Ako si Ezeekiel, ang katulong ni Jhoncarlo.", "en-PH"), "fil");
  for (const line of ["¡Hola! ¿Qué te gustaría saber?", "Er baut Chatbots und automatisiert das Büro.", "彼はチャットボットを作ります。"]) assert.equal(languageOf(line, "xx"), "xx", line);
});

test("a long answer is read in pieces, and no word is lost or cut", () => {
  const text = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ");
  const parts = pieces(`  ${text} `);
  assert.ok(parts.length > 2 && parts.every((part) => part.length <= 400));
  assert.equal(parts.join(" "), text);
  assert.deepEqual([pieces(" "), pieces("Hi.")], [[], ["Hi."]]);
});

/** A browser for the voice. `server` answers each sentence and each recording; `heard` is who said what, in order. */
function browser(server, recordings, { on = true } = {}) {
  const heard = [];
  globalThis.fetch = async (url, { body } = {}) => server(body && JSON.parse(body).words, String(url));
  const speaker = {
    ready: true,
    context: {
      async decodeAudioData(data) { return Object.assign(new String(new TextDecoder().decode(data)), { duration: (speaker.lasts ?? 0) / 1000 }); },
      createBufferSource() {
        return { connect() {}, stop() {}, start() { heard.push(`voice: ${this.buffer}`); setTimeout(this.onended, speaker.lasts); } };
      },
    },
  };
  globalThis.SpeechSynthesisUtterance = class { constructor(words) { this.words = words; } };
  globalThis.speechSynthesis = { getVoices: () => [], cancel() {}, speak: (speech) => { heard.push(`browser: ${speech.words}`); speech.onstart?.(); setTimeout(speech.onend); } };
  const voice = new Voice("https://ezeekiel.example.net/", () => {}, speaker, recordings);
  if (on) voice.switch(true); // as for a visitor who switched his voice on
  return { heard, voice, speaker, say: async (...sentences) => {
    voice.stop(); // as the cloud does before he says something new
    const before = heard.length;
    for (const sentence of sentences) voice.add(`${sentence} `);
    voice.finish();
    voice.begin(); // as the cloud does when his words begin to show
    for (let i = 0; i < 100 && heard.length < before + sentences.length; i++) await new Promise((resolve) => { setTimeout(resolve, 2); });
    return heard.splice(before).map((line) => line.trim());
  } };
}
const spoken = (words) => new Response(words);

test("the professional voice reads one sentence after the other, also when a later one is ready first", async () => {
  const { say } = browser(async (words, url) => {
    assert.equal(url, "https://ezeekiel.example.net/voice");
    if (words.startsWith("One")) await new Promise((resolve) => { setTimeout(resolve, 20); });
    return spoken(words);
  });
  assert.deepEqual(await say("One is the first.", "Two is the second."), ["voice: One is the first.", "voice: Two is the second."]);
});

test("a slow sentence costs him the professional voice for this answer only", async () => {
  const { say } = browser(async (words) => {
    if (!words.startsWith("Slow")) return spoken(words);
    await new Promise((resolve) => { setTimeout(resolve, 20); }); // the sentence before it is being read by now
    throw new DOMException("too slow", "TimeoutError");
  });
  assert.deepEqual(await say("This is fine.", "Slow is the next.", "And this is the end."), ["voice: This is fine.", "browser: Slow is the next.", "browser: And this is the end."]);
  assert.deepEqual(await say("This is a new answer."), ["voice: This is a new answer."]);
});

test("once the professional voice is used up, the browser speaks for the rest of the visit", async () => {
  let asked = 0;
  const { say } = browser(() => (asked++, Response.json({ reason: "voice" }, { status: 503 })));
  assert.deepEqual(await say("This is the first."), ["browser: This is the first."]);
  assert.deepEqual(await say("This is the second."), ["browser: This is the second."]);
  assert.equal(asked, 1);
});

test("too many sentences in a minute cost him the professional voice for this answer only", async () => {
  let busy = true;
  const { say } = browser((words) => (busy ? Response.json({ reason: "minute" }, { status: 429 }) : spoken(words)));
  assert.deepEqual(await say("This is too much."), ["browser: This is too much."]);
  busy = false;
  assert.deepEqual(await say("A minute later."), ["voice: A minute later."]);
});

test("his voice is off until the visitor switches it on", async () => {
  let asked = 0;
  const { say, voice } = browser((words) => (asked++, spoken(words)), undefined, { on: false });
  assert.deepEqual([await say("Nobody hears this."), asked], [[], 0]);
  voice.switch(true);
  assert.deepEqual(await say("Now you can hear me."), ["voice: Now you can hear me."]);
});

test("he is silent before the first click and when switched off, and never begins in the middle", async () => {
  let asked = 0;
  const { say, voice, speaker, heard } = browser((words) => (asked++, spoken(words)));
  speaker.ready = false;
  voice.stop();
  voice.add("This is what he says ");
  speaker.ready = true; // the visitor clicks while he is talking
  voice.add("before anybody clicked. ");
  voice.finish();
  voice.switch(false);
  voice.add("This is not for you to hear. ");
  voice.finish();
  assert.deepEqual([asked, heard], [0, []]);

  voice.switch(true);
  assert.deepEqual(await say("Now you can hear me."), ["voice: Now you can hear me."]);
});

const until = async (check) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((resolve) => { setTimeout(resolve, 5); });
};

test("he speaks only once his words begin to show, and the words follow his voice", async () => {
  const { voice, speaker, heard } = browser(async (words) => spoken(words));
  speaker.lasts = 60; // milliseconds each sentence takes
  voice.stop();
  voice.add("One is the first. "); // as an answer comes in: one sentence, then the next
  voice.add("Two is the second. ");
  voice.finish();
  await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.deepEqual([heard, voice.reach], [[], 0]); // fetched by now, but the cloud has not opened
  voice.begin();
  await until(() => heard.length);
  const first = "One is the first.".length;
  assert.ok(voice.reach > 0 && voice.reach <= first, `reach ${voice.reach} while the first sentence is said`);
  await until(() => heard.length === 2);
  assert.ok(voice.reach >= first + 1 && voice.speaking, "the second sentence is said");
  await voice.done;
  assert.equal(voice.reach, Infinity);
});

test("a sentence that comes too late is said by the browser, so his words never stand still", async () => {
  const { voice, heard } = browser(async (words) => {
    await new Promise((resolve) => { setTimeout(resolve, 3_000); });
    return spoken(words);
  });
  voice.stop();
  voice.add("This is slow.");
  voice.finish();
  voice.begin();
  const started = Date.now();
  while (!heard.length && Date.now() - started < 3_500) await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.deepEqual(heard, ["browser: This is slow."]);
  assert.ok(Date.now() - started < 2_900, "the browser began before the server answered");
});

test("when he can't be heard, nothing holds his words back", () => {
  const { voice, speaker } = browser(async (words) => spoken(words));
  speaker.ready = false;
  voice.stop();
  voice.add("Nobody hears this. ");
  assert.equal(voice.reach, Infinity);
  speaker.ready = true;
  voice.switch(false);
  voice.add("Nor this. ");
  assert.equal(voice.reach, Infinity);
});

test("a browser voice that never begins is waited for once, not before every sentence", async () => {
  const { voice, heard } = browser(() => Response.json({ reason: "voice" }, { status: 503 })); // used up for today
  globalThis.speechSynthesis.speak = (speech) => heard.push(`browser: ${speech.words}`); // and no sound ever comes
  voice.stop();
  voice.add("One is the first. Two is the second. ");
  voice.add("Three is the third. ");
  voice.finish();
  voice.begin();
  const started = Date.now();
  await voice.done;
  const took = Date.now() - started;
  assert.ok(took < 3_500, `he waited ${took} ms`);
  assert.equal(voice.reach, Infinity);
  assert.deepEqual(heard, ["browser: One is the first. Two is the second."]);
});

test("a recorded line comes from the site, also once the professional voice is used up", async () => {
  const line = "Good day. This line is recorded.";
  const asked = [];
  const { say } = browser(async (words, url) => {
    asked.push(url);
    return url.endsWith(".mp3") ? spoken("the recording") : Response.json({ reason: "voice" }, { status: 503 });
  }, { folder: "https://site.example.net/voice/", names: [recordingOf(line)] });
  assert.deepEqual(await say("This is not recorded."), ["browser: This is not recorded."]);
  assert.deepEqual(await say(line), ["voice: the recording"]);
  assert.deepEqual(asked, ["https://ezeekiel.example.net/voice", `https://site.example.net/voice/${recordingOf(line)}.mp3`]);
});

/** A site with one recorded line, and the server; `asked` is what was fetched, in order. */
function recordedSite(line, answer = (url) => spoken(url.endsWith(".mp3") ? "the recording" : "the server")) {
  const asked = [];
  const site = browser(async (words, url) => (asked.push(url.endsWith(".mp3") ? "recording" : "server"), answer(url, asked)), { folder: "https://site.example.net/voice/", names: [recordingOf(line)] });
  return { ...site, asked };
}

test("before the first click a recorded line is fetched ahead, and the server is asked for nothing", async () => {
  const line = "Thank you. Before we begin, may I ask what brings you here?";
  const { voice, speaker, say, asked } = recordedSite(line);
  speaker.ready = false; // nobody has clicked yet
  voice.prepare(line);
  voice.prepare("This line is not recorded.");
  await until(() => asked.length);
  assert.deepEqual(asked, ["recording"]);
  speaker.ready = true; // the visitor's first click is the one that asks for the line
  assert.deepEqual(await say(line), ["voice: the recording"]);
  assert.deepEqual(asked, ["recording"], "the line was not fetched again");
});

test("a recording that didn't come before the click is fetched again when he says it, not asked of the server", async () => {
  const line = "Thank you. Before we begin, may I ask what brings you here?";
  const { voice, speaker, say, asked } = recordedSite(line, (url, asked) => {
    if (asked.length === 1) throw new TypeError("offline for a moment");
    return spoken("the recording");
  });
  speaker.ready = false;
  voice.prepare(line);
  await until(() => asked.length);
  await new Promise((resolve) => { setTimeout(resolve, 10); });
  assert.deepEqual(asked, ["recording"], "nobody could hear the server yet");
  speaker.ready = true;
  assert.deepEqual(await say(line), ["voice: the recording"]);
  assert.deepEqual(asked, ["recording", "recording"]);
});

test("a whole line is read in the same pieces as it was recorded in", () => {
  const asked = [];
  const { voice } = browser(async (words) => (asked.push(words), spoken(words)));
  const line = ownLines(readContent().ezeekiel).join(" "); // long enough for several pieces
  voice.stop();
  voice.add(line); // as the cloud gives him a line
  voice.finish();
  assert.ok(asked.length > 3);
  assert.deepEqual(asked, linePieces(line));
  voice.stop();
});

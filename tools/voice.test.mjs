// Checks how Ezeekiel's voice cuts up what he reads, which language he takes it for, and who speaks when the
// professional voice can't. Stand-ins play the server, the loudspeaker and the browser's own voice.

import assert from "node:assert/strict";
import { test } from "node:test";
import { languageOf, pieces, Voice } from "../site/scripts/ezeekiel/voice.js";
import { readContent } from "./content.mjs";

test("everything he says by himself is read as English", () => {
  const NOT_SAID = new Set(["at", "label", "order"]); // where he points, button labels and the order of the stops
  const lines = (value) => (typeof value === "string" ? [value] : Object.entries(value).flatMap(([key, item]) => (NOT_SAID.has(key) ? [] : lines(item))));
  const { greeting, declined, opening, tour } = readContent().ezeekiel;
  for (const line of lines([greeting, declined, opening, tour, "Certainly. Would you like to download Jhoncarlo’s résumé?", "Hello!", "Sure."])) assert.equal(languageOf(line, "de-DE"), "en", line);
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

/** A browser for the voice. `server` answers each sentence; `heard` is who said what, in order. */
function browser(server) {
  const heard = [];
  globalThis.fetch = async (url, { body }) => server(JSON.parse(body).words, String(url));
  const speaker = {
    ready: true,
    context: {
      async decodeAudioData(data) { return new TextDecoder().decode(data); },
      createBufferSource() {
        return { connect() {}, stop() {}, start() { heard.push(`voice: ${this.buffer}`); setTimeout(this.onended); } };
      },
    },
  };
  globalThis.SpeechSynthesisUtterance = class { constructor(words) { this.words = words; } };
  globalThis.speechSynthesis = { getVoices: () => [], cancel() {}, speak: (speech) => { heard.push(`browser: ${speech.words}`); setTimeout(speech.onend); } };
  const voice = new Voice("https://ezeekiel.example.net/", () => {}, speaker);
  return { heard, voice, speaker, say: async (...sentences) => {
    voice.stop(); // as the cloud does before he says something new
    const before = heard.length;
    for (const sentence of sentences) voice.add(`${sentence} `);
    voice.finish();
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

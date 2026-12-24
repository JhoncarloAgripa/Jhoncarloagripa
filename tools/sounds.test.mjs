// Checks when Ezeekiel can be heard: never before the visitor's first click, never late, and not once he is switched off.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Loudspeaker } from "../site/scripts/ezeekiel/loudspeaker.js";
import { Sounds } from "../site/scripts/ezeekiel/sounds.js";

/** A browser that lets a page be heard only after a click, like most of them, or at once with `trusts`. */
function browser({ trusts = false } = {}) {
  const played = [];
  const listeners = new Map();
  const part = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({ gain: part(), frequency: part(), Q: part(), connect: (next) => next, start() { played.push(this); }, stop() {} });
  globalThis.AudioContext = class {
    sampleRate = 100;
    currentTime = 0;
    state = "suspended";
    resume = async () => { if (trusts) this.become("running"); };
    become = (state) => { Object.assign(this, { state }).onstatechange(); };
    createBuffer = (sides, length) => ({ getChannelData: () => new Float32Array(length) });
  };
  for (const kind of ["Gain", "Convolver", "DynamicsCompressor", "Oscillator", "BufferSource", "BiquadFilter"]) AudioContext.prototype[`create${kind}`] = node;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { userActivation: { isActive: false } } });
  globalThis.addEventListener = (kind, listener) => listeners.set(kind, listener);
  return {
    played,
    sign(kind, counts = true) { // of the visitor; a finger that only scrolls doesn't count
      navigator.userActivation.isActive = counts;
      listeners.get(kind)?.();
    },
  };
}

test("nothing plays before the first click, and nothing plays late", () => {
  const { played, sign } = browser();
  let allowed = 0;
  const speaker = new Loudspeaker(() => allowed++);
  const sounds = new Sounds(speaker);
  sounds.switch(true); // as for a visitor who switched them on, before the first click
  sounds.travel();
  sign("pointerdown", false);
  assert.deepEqual([sounds.audible, played.length, allowed], [false, 0, 0]);

  sign("pointerup");
  assert.deepEqual([sounds.audible, played.length, allowed], [true, 0, 1]);
  sounds.travel();
  assert.ok(played.length > 5);
});

test("a browser that trusts the page lets him be heard at once", () => {
  browser({ trusts: true });
  const speaker = new Loudspeaker(() => {});
  assert.equal(speaker.ready, true);
});

test("after another app took over the sound, the next tap brings it back", () => {
  const { sign } = browser();
  const speaker = new Loudspeaker(() => {});
  sign("pointerup");
  speaker.context.become("interrupted");
  assert.equal(speaker.ready, false);
  sign("pointerup");
  assert.equal(speaker.ready, true);
});

test("without any way to make a sound he simply stays silent", () => {
  browser();
  delete globalThis.AudioContext;
  const sounds = new Sounds(new Loudspeaker(() => {}));
  sounds.switch(true); // as for a visitor who switched them on, before the first click
  sounds.travel();
  assert.equal(sounds.audible, false);
});

test("the sounds are off until somebody switches them on", () => {
  const { played, sign } = browser();
  const sounds = new Sounds(new Loudspeaker(() => {}));
  sign("click");
  sounds.breach();
  assert.deepEqual([sounds.audible, played.length], [false, 0]);
  sounds.switch(true);
  assert.ok(sounds.audible && played.length > 0);
  sounds.switch(false);
  const before = played.length;
  sounds.breach();
  assert.deepEqual([sounds.audible, played.length], [false, before]);
});

test("every way to come in has its sounds", () => {
  const { played, sign } = browser();
  const sounds = new Sounds(new Loudspeaker(() => {}));
  sounds.switch(true); // as for a visitor who switched them on, before the first click
  sign("keydown");
  for (const name of ["peek", "glance", "duck", "leap", "land", "bubbles", "breach", "shake", "travel", "trick", "here"]) {
    const before = played.length;
    sounds[name]();
    assert.ok(played.length > before, name);
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";

// The device's wish for less motion (site/scripts/motion.js), against a stand-in for Chromium's matchMedia: reading
// `matches` brings a list up to date without telling anyone, so a list that is read on every frame never reports the
// change that it has already seen.
let device = false;
const lists = [];
globalThis.matchMedia = (media) => {
  const list = new EventTarget();
  let seen = device;
  Object.defineProperties(list, {
    media: { value: media },
    matches: { get: () => (seen = device) },
  });
  list.report = () => {
    if (seen === device) return;
    seen = device;
    list.dispatchEvent(Object.assign(new Event("change"), { matches: device }));
  };
  lists.push(list);
  return list;
};
const setDevice = (less, { readFirst }) => {
  device = less;
  readFirst?.(); // a frame that runs before the browser reports the change
  for (const list of lists) list.report();
};
const { calm } = await import("../site/scripts/motion.js");

test("every moving part hears when the device asks for less motion, even though they read it on every frame", () => {
  const heard = [];
  calm.addEventListener("change", () => heard.push(calm.matches));
  assert.equal(calm.matches, false);
  setDevice(true, { readFirst: () => calm.matches });
  assert.deepEqual(heard, [true]);
  assert.equal(calm.matches, true);
  setDevice(false, { readFirst: () => calm.matches });
  assert.deepEqual(heard, [true, false]);
  assert.equal(calm.matches, false);
});

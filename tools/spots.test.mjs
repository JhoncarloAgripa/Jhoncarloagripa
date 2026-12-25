import assert from "node:assert/strict";
import { test } from "node:test";
import { BODY, inSight, Spots, WINGS } from "../site/scripts/ezeekiel/spots.js";

const SCREENS = [[320, 568, 112], [390, 760, 113], [768, 1024, 142], [820, 1180, 146], [1180, 820, 173], [1366, 768, 186], [1440, 900, 192]];

const box = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });
const bodyAt = ({ x, y }, size) => box(x - size * BODY.side, y - size * BODY.above, x + size * BODY.side, y + size * BODY.below);
const covers = (a, b) => Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);

let wordsChanged; // what the page calls when its words change, as a MutationObserver would

/** A page with nothing on it but these lines of text and links, as far as Spots can tell. */
function pageWith({ lines = [], links = [] }) {
  Object.assign(globalThis, {
    scrollY: 0,
    NodeFilter: { SHOW_TEXT: 4 },
    ResizeObserver: class { constructor(measure) { this.observe = measure; } },
    MutationObserver: class { constructor(changed) { wordsChanged = changed; } observe() {} },
    document: {
      fonts: { ready: Promise.resolve() },
      createRange: () => ({ selectNodeContents({ line }) { this.getClientRects = () => [line]; } }),
      createTreeWalker: () => ({ left: lines.map((line) => ({ data: "words", line })), nextNode() { return (this.currentNode = this.left.shift()); } }),
    },
  });
  const main = { querySelectorAll: (what) => (what === "img" ? [] : links.map((link) => ({ getBoundingClientRect: () => link }))) };
  return new Spots(main, { getBoundingClientRect: () => box(0, 0, 0, 80) });
}

/** Where he rests in 40 tries, as there is some luck in it. */
const restingPlaces = (spots, [width, height, size]) =>
  Array.from({ length: 40 }, () =>
    spots.find({ view: { width, height, top: 0 }, size, near: { x: width - size * 0.3, y: height - size * 0.42 } }));

test("Ezeekiel rests with both wings on the screen", () => {
  for (const screen of SCREENS) {
    const [width, , size] = screen;
    for (const { x } of restingPlaces(pageWith({}), screen)) {
      assert.ok(x - size * WINGS >= 8 && x + size * WINGS <= width - 8, `${width} wide: ${Math.round(width - x - size * WINGS)} pixels left`);
    }
  }
});

test("Ezeekiel keeps a little distance from a link", () => {
  for (const screen of SCREENS) {
    const [width, height, size] = screen;
    const link = box(width - 190, height - 200, width - 20, height - 144);
    for (const { x, y } of restingPlaces(pageWith({ links: [link] }), screen)) {
      const aside = Math.max(link.left - x, x - link.right) - size * BODY.side;
      const above = Math.max(link.top - y - size * BODY.below, y - size * BODY.above - link.bottom);
      assert.ok(Math.max(aside, above) >= 20, `${width} wide: ${Math.round(Math.max(aside, above))} pixels away`);
    }
  }
});

test("Ezeekiel would rather leave the screen a little than cover words", () => {
  const [width, height, size] = SCREENS[0];
  const lines = Array.from({ length: 25 }, (_, line) => box(20, line * 26, width - 20, line * 26 + 22));
  for (const { x } of restingPlaces(pageWith({ lines }), SCREENS[0])) {
    assert.ok(x < size * BODY.side || x > width - size * BODY.side, `he hovers over the words at ${Math.round(x)}`);
  }
});

test("Ezeekiel keeps off words that change where nothing changes size, like the title under the ring", async () => {
  const [width, height, size] = SCREENS[1];
  const lines = [];
  wordsChanged = undefined;
  const spots = pageWith({ lines });
  await new Promise((resolve) => setTimeout(resolve)); // the page has opened and been measured
  const near = { x: width / 2, y: height / 2 };
  const words = box(near.x - 100, near.y - 12, near.x + 100, near.y + 12);
  lines.push(words);
  wordsChanged?.();
  await new Promise((resolve) => setTimeout(resolve, 500));
  const { x, y } = spots.find({ view: { width, height, top: 0 }, size, near, edge: 0, luck: 0 });
  assert.ok(!covers(bodyAt({ x, y }, size), words), `he hovers over the new words at ${Math.round(x)}, ${Math.round(y)}`);
});

test("Ezeekiel keeps clear of everything he is told to keep in view, like the badge in front and its caption", () => {
  const [width, height, size] = SCREENS[5];
  const near = { x: width / 2, y: height / 2 };
  const kept = [box(near.x - 60, near.y - 40, near.x + 60, near.y + 40), box(near.x - 30, near.y + 60, near.x + 160, near.y + 90)];
  const at = pageWith({}).find({ view: { width, height, top: 0 }, size, near, edge: 0, luck: 0, keep: kept });
  for (const thing of kept) assert.ok(!covers(bodyAt(at, size), thing), `he hovers at ${Math.round(at.x)}, ${Math.round(at.y)}`);
  assert.ok(Math.hypot(at.x - near.x, at.y - near.y) < 200, `he goes further than he must, to ${Math.round(at.x)}, ${Math.round(at.y)}`);
});

test("What Ezeekiel must keep in view outweighs a pile of pictures, like the badges at the sides of the ring", () => {
  const [width, height, size] = SCREENS[5];
  const kept = box(width / 2 - 150, height / 2 - 110, width / 2 + 150, height / 2 + 110);
  // Twenty layers of pictures everywhere but there: above it, below it, and to either side of it.
  const around = [box(0, 0, width, kept.top), box(0, kept.bottom, width, height), box(0, kept.top, kept.left, kept.bottom), box(kept.right, kept.top, width, kept.bottom)];
  const lines = around.flatMap((part) => Array.from({ length: 20 }, () => part));
  const at = pageWith({ lines }).find({ view: { width, height, top: 0 }, size, near: { x: width / 2, y: height / 2 }, luck: 0, keep: [kept] });
  assert.ok(!covers(bodyAt(at, size), kept), `he hovers over what he must keep in view, at ${Math.round(at.x)}, ${Math.round(at.y)}`);
});

test("Without luck Ezeekiel stays where he is, until something is in his way", () => {
  for (const [width, height, size] of SCREENS) {
    const from = { view: { width, height, top: 0 }, size, luck: 0 };
    const place = pageWith({}).find({ ...from, near: { x: width - size * 0.3, y: height - size * 0.42 } });
    const { x, y } = pageWith({}).find({ ...from, near: place });
    assert.deepEqual([x, y], [place.x, place.y]);
    const link = box(x - 40, y - 20, x + 40, y + 20);
    const next = pageWith({ links: [link] }).find({ ...from, near: place });
    assert.ok(Math.abs(next.x - x) > 40 || Math.abs(next.y - y) > 20, `${width} wide: he stays on the link`);
  }
});

// On a screen 600 high, a part the tour would bring up to 192px below the top (the menu and its own margin).
const short = { top: 0, height: 600 };

test("the tour shows a part where it is when it begins in the upper half and what it keeps ends on the screen", () => {
  assert.equal(inSight({ top: 270, room: 192, end: 560 }, short), true);
  assert.equal(inSight({ top: 270, room: 192 }, short), true); // it keeps nothing in view: its beginning is enough
});

test("the tour brings a part up when what it keeps would end below the screen", () => {
  // Measured at 1024x600: the courses at 270px put the bottom of the badge in front at 668px.
  assert.equal(inSight({ top: 270, room: 192, end: 668 }, short), false);
});

test("the tour leaves a part where it is when it stands as high as it would bring it, though what it keeps runs past the screen", () => {
  // On a phone the arrows under the ring of courses end below the screen even when the courses are brought up.
  assert.equal(inSight({ top: 248, room: 248, end: 900 }, { top: 0, height: 844 }), true);
  assert.equal(inSight({ top: 249.5, room: 248, end: 900 }, { top: 0, height: 844 }), true); // within 2px is there
});

test("the tour brings a part up when it begins under the menu or in the lower half of the screen", () => {
  assert.equal(inSight({ top: 150, room: 192, end: 400 }, short), false);
  assert.equal(inSight({ top: 300, room: 192, end: 400 }, short), false);
});

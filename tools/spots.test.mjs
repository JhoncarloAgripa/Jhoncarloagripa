import assert from "node:assert/strict";
import { test } from "node:test";
import { BODY, cloudBox, Spots, WINGS } from "../site/scripts/ezeekiel/spots.js";

const SCREENS = [[320, 568, 112], [390, 760, 113], [768, 1024, 142], [820, 1180, 146], [1180, 820, 173], [1366, 768, 186], [1440, 900, 192]];

const box = (left, top, right, bottom) => ({ left, top, right, bottom, width: right - left, height: bottom - top });

/** A page with nothing on it but these lines of text and links, as far as Spots can tell. */
function pageWith({ lines = [], links = [] }) {
  const texts = lines.map((line) => ({ data: "words", line }));
  Object.assign(globalThis, {
    scrollY: 0,
    NodeFilter: { SHOW_TEXT: 4 },
    ResizeObserver: class { constructor(measure) { this.observe = measure; } },
    document: {
      fonts: { ready: Promise.resolve() },
      createRange: () => ({ selectNodeContents({ line }) { this.getClientRects = () => [line]; } }),
      createTreeWalker: () => ({ left: [...texts], nextNode() { return (this.currentNode = this.left.shift()); } }),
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

test("Ezeekiel keeps clear of a button that appears later, as the one for the sound does", () => {
  const [width, height, size] = SCREENS[6];
  const links = [];
  const spots = pageWith({ links });
  const speaking = { view: { width, height, top: 0 }, size, cloud: { width: 432, height: 248 }, edge: 0, luck: 0, near: { x: 90, y: 390 } };
  const covers = () => {
    const cloud = cloudBox(spots.find(speaking), size, speaking.cloud, speaking.view);
    return cloud.left < links[0].right && cloud.right > links[0].left && cloud.top < links[0].bottom && cloud.bottom > links[0].top;
  };
  links.push(box(66, 84, 239, 128));
  assert.ok(covers(), "without a new look he would speak on top of it");
  spots.measure();
  assert.ok(!covers(), "his cloud covers the button");
});

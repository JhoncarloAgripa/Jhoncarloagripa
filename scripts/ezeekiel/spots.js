// Knows where the words, pictures and links are, so Ezeekiel can find a place where he covers none of them.

/** How much room he takes up around his middle, as a share of the size of his picture. */
export const BODY = { side: 0.34, above: 0.27, below: 0.25 };
export const PUFFS = 26; // the room between his head and the cloud, where the little puffs are

const STEP = 44; // pixels between two places he considers
const WEIGHT = { words: 1, control: 3, shown: 12 }; // covering a link is worse than covering a word

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

const overlap = (a, b) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Where the cloud goes when he hovers at x and y: above his head, but always on the screen. */
export function cloudBox({ x, y }, size, cloud, view) {
  const nearest = cloud.width / 2 + (view.width < 700 ? 6 : 28);
  const middle = clamp(x, nearest, Math.max(nearest, view.width - nearest));
  const bottom = y - size * BODY.above - PUFFS;
  return { left: middle - cloud.width / 2, right: middle + cloud.width / 2, top: bottom - cloud.height, bottom };
}

export class Spots {
  #main;
  #header;
  #boxes = []; // everything on the page he should keep clear of, measured from the top of the page

  constructor(main, header) {
    this.#main = main;
    this.#header = header;
    new ResizeObserver(() => this.#measure()).observe(main);
    document.fonts.ready.then(() => this.#measure());
  }

  #measure() {
    const boxes = [];
    const add = (box, weight) => {
      if (box.width < 2 || box.height < 2) return;
      boxes.push({ left: box.left - 8, right: box.right + 8, top: box.top + scrollY - 4, bottom: box.bottom + scrollY + 4, weight });
    };
    // A paragraph can be wider than its words, so the lines of text themselves are measured.
    const range = document.createRange();
    const texts = document.createTreeWalker(this.#main, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      if (!texts.currentNode.data.trim()) continue;
      range.selectNodeContents(texts.currentNode);
      for (const line of range.getClientRects()) add(line, WEIGHT.words);
    }
    for (const picture of this.#main.querySelectorAll("img")) add(picture.getBoundingClientRect(), WEIGHT.words);
    for (const control of this.#main.querySelectorAll("a, button")) add(control.getBoundingClientRect(), WEIGHT.control);
    this.#boxes = boxes;
  }

  /**
   * The best place on the screen for him and, if he is about to speak, for his cloud. `near` pulls him that way,
   * `edge` (0 to 1) makes him prefer the sides, `within` limits how high and low he may go, and `clear` is a box on
   * the screen that must stay in view.
   */
  find({ view, size, near, cloud, edge = 0.4, within = {}, clear }) {
    const top = this.#header.getBoundingClientRect().bottom - 10; // the menu has a little room below its links
    const inView = this.#boxes
      .map(({ left, right, top, bottom, weight }) => ({ left, right, top: top - scrollY, bottom: bottom - scrollY, weight }))
      .filter((box) => box.bottom > view.top && box.top < view.top + view.height);
    if (clear) inView.push({ ...clear, weight: WEIGHT.shown });
    const covered = (area) => inView.reduce((sum, box) => sum + overlap(area, box) * box.weight, 0);

    const side = size * BODY.side;
    const room = cloud ? cloud.height + PUFFS : 0;
    const lowest = Math.min(view.top + view.height - size * BODY.below - 8, within.bottom ?? Infinity);
    const highest = Math.min(lowest, Math.max(view.top + Math.max(top, 0) + room + size * BODY.above + 4, within.top ?? 0));
    // Part of him may leave the screen at the sides, but not while he speaks, nor so much that he can't be tapped.
    const inset = cloud ? side : size * 0.12;
    const [first, last] = [inset, view.width - inset];

    let best = null;
    for (let y = highest; y <= lowest; y += STEP) {
      for (let x = first; ; x = Math.min(x + STEP, last)) {
        const body = { left: x - side, right: x + side, top: y - size * BODY.above, bottom: y + size * BODY.below };
        const hidden = Math.max(0, -body.left, body.right - view.width);
        let cost = covered(body) * 1.5 + hidden * 14 + Math.min(x, view.width - x) * edge + Math.hypot(x - near.x, y - near.y) * 0.35 + Math.random() * 60;
        if (cloud) cost += covered(cloudBox({ x, y }, size, cloud, view)) * 0.8;
        if (!best || cost < best.cost) best = { x, y, cost };
        if (x >= last) break;
      }
    }
    return best;
  }
}

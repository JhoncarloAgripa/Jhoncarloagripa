// Knows where the words, pictures and links are, so Ezeekiel can find a place where he covers none of them.

/** How much room he takes up around his middle, as a share of the size of his picture. */
export const BODY = { side: 0.34, above: 0.27, below: 0.25 };
/** How far his wing tips reach. That is further than his sides, because a wing tip over a word hides very little. */
export const WINGS = 0.39;
export const PUFFS = 26; // the room between his head and the cloud, where the little puffs are

const AIR = { edge: 12, link: 24 }; // pixels he likes to keep between himself and the edge of the screen, or a link
const STEP = 44; // pixels between two places he considers
const SETTLED = 450; // milliseconds after words change before they are measured: the ring of courses rests in 0.41 s
// Covering a link is worse than covering a word. What he must keep in view outweighs any pile of pictures, like the
// badges seen edge-on at the sides of the ring of courses, each of which counts.
const WEIGHT = { words: 1, control: 3, beside: 0.5, shown: 12, kept: 200 };

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/**
 * Whether the tour can show a part where it stands: it begins below the menu and its own margin (`room`, what the page
 * leaves above a part it scrolls to) in the upper half of the screen, and what it keeps in view ends on the screen
 * (`end`), unless the part stands as high as the page would bring it already, where scrolling would show no more.
 */
export function inSight({ top, room, end = top }, view) {
  if (top < room - 2 || top >= view.top + view.height * 0.5) return false;
  return end <= view.top + view.height || top <= room + 2;
}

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
    // Words can change where nothing changes size, like the title under the ring of courses as it turns.
    let soon = 0;
    new MutationObserver(() => {
      soon ||= setTimeout(() => {
        soon = 0;
        this.#measure();
      }, SETTLED);
    }).observe(main, { childList: true, characterData: true, subtree: true });
    document.fonts.ready.then(() => this.#measure());
  }

  #measure() {
    const boxes = [];
    const add = (box, weight, aside = 8, above = 4) => {
      if (box.width < 2 || box.height < 2) return;
      const [top, bottom] = [box.top + scrollY - above, box.bottom + scrollY + above];
      boxes.push({ left: box.left - aside, right: box.right + aside, top, bottom, weight });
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
    for (const control of this.#main.querySelectorAll("a, button")) {
      add(control.getBoundingClientRect(), WEIGHT.control);
      add(control.getBoundingClientRect(), WEIGHT.beside, AIR.link, AIR.link);
    }
    this.#boxes = boxes;
  }

  /**
   * The best place on the screen for him and, if he is about to speak, for his cloud. `near` pulls him that way,
   * `edge` (0 to 1) makes him prefer the sides, `within` limits how high and low he may go, `clear` is a box on
   * the screen he should leave in view, `keep` a list of boxes he must, and `luck` lets him choose another place
   * each time.
   */
  find({ view, size, near, cloud, edge = 0.4, within = {}, clear, keep = [], luck = 60 }) {
    const top = this.#header.getBoundingClientRect().bottom - 10; // the menu has a little room below its links
    const inView = this.#boxes
      .map(({ left, right, top, bottom, weight }) => ({ left, right, top: top - scrollY, bottom: bottom - scrollY, weight }))
      .filter((box) => box.bottom > view.top && box.top < view.top + view.height);
    if (clear) inView.push({ ...clear, weight: WEIGHT.shown });
    for (const { left, right, top, bottom } of keep) inView.push({ left, right, top, bottom, weight: WEIGHT.kept });
    const covered = (area) => inView.reduce((sum, box) => sum + overlap(area, box) * box.weight, 0);

    const side = size * BODY.side;
    const wings = size * WINGS + AIR.edge;
    const room = cloud ? cloud.height + PUFFS : 0;
    const lowest = Math.min(view.top + view.height - size * BODY.below - 8, within.bottom ?? Infinity);
    const highest = Math.min(lowest, Math.max(view.top + Math.max(top, 0) + room + size * BODY.above + 4, within.top ?? 0));
    // Where words leave him no room, part of him may leave the screen at the sides, but not while he speaks, nor so
    // much that he can't be tapped.
    const inset = cloud ? wings : size * 0.12;
    const columns = [wings, view.width - wings, view.width - inset];
    for (let x = inset; x < view.width - inset; x += STEP) columns.push(x);
    const rows = [lowest];
    for (let y = highest; y < lowest; y += STEP) rows.push(y);

    let best = null;
    for (const y of rows) {
      for (const x of columns) {
        const body = { left: x - side, right: x + side, top: y - size * BODY.above, bottom: y + size * BODY.below };
        const hidden = Math.max(0, wings - x, x + wings - view.width);
        let cost = covered(body) * 1.5 + hidden * 14 + Math.min(x, view.width - x) * edge + Math.hypot(x - near.x, y - near.y) * 0.35 + Math.random() * luck;
        if (cloud) cost += covered(cloudBox({ x, y }, size, cloud, view)) * 0.8;
        if (!best || cost < best.cost) best = { x, y, cost };
      }
    }
    return best;
  }
}

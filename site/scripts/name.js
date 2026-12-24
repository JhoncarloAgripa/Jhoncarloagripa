// Carries the name from the water up into the menu. Scrolling moves it: the letters lift off one after the other, swing
// through the air as solid letters, and land in the menu. Scrolling back brings them down again. The heading and the
// link in the menu stay what they are; these letters are only a picture of them on their way. Without this file, and
// for visitors who asked for less motion, the name in the menu fades in instead (styles/page.css).

const SHARE = 0.5; // the share of the way that is over when the last letter leaves
const REST = 10; // pixels one can scroll before anything happens
const QUICKEST = 0.65; // seconds the whole flight takes at least, also after a jump to another part of the page
const LAG = 120; // pixels the flight may trail behind the page before the whole name travels as one
const LAYERS = 13; // sheets that make a letter solid
const THICK = 0.14; // how thick a letter is, as a share of its size
const SHEET_GAP = 1.8; // pixels between two sheets that nobody notices; small letters need fewer sheets for that
const EDGE = { front: [47, 181, 131], back: [12, 77, 55] }; // red, green and blue of the sides, lit from the front
const RING_EVERY = 4; // letters

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mix = (a, b, part) => a + (b - a) * part;
const soft = (t) => t * t * (3 - 2 * t);

/** How far one letter is, from 0 to 1, when the whole flight is at `way`. The first letter leaves first. */
export const turnOf = (index, count, way) =>
  clamp((way - (index / Math.max(1, count - 1)) * SHARE) / (1 - SHARE), 0, 1);

/**
 * How a letter is held at `t`, from 0 (on the water) to 1 (in the menu): how far it has come `along`, `up` and in
 * `size`, how `near` it swings towards the visitor (in letter sizes), its angles in degrees, and how `solid` it is.
 */
export function poseAt(t) {
  const swing = Math.sin(Math.PI * t);
  return {
    along: soft(t),
    up: mix(t, soft(t), 0.5),
    size: soft(t),
    near: swing * (1 - t) * 3,
    turn: -mix(54, 42, t) * Math.sin(2 * Math.PI * t), // one way and then the other, never so far that it can't be read
    tilt: 30 * swing,
    lean: -10 * swing,
    solid: Math.min(1, swing * 3),
  };
}

/** Every letter of an element with its box on the screen and its place in the text. */
function lettersOf(element) {
  const range = document.createRange();
  const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const letters = [];
  while (texts.nextNode()) {
    const node = texts.currentNode;
    for (let i = 0; i < node.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const { left, top, bottom, width } = range.getBoundingClientRect();
      if (width && node.data[i].trim()) letters.push({ letter: node.data[i], left, middle: (top + bottom) / 2, node, i });
    }
  }
  return letters;
}

const styleOf = (element) => {
  const { fontSize, fontWeight, fontFamily } = getComputedStyle(element);
  return { size: parseFloat(fontSize), weight: Number(fontWeight), family: fontFamily };
};

/** One letter as a stack of thin sheets, from back to front. */
function solidLetter(letter) {
  const sheets = Array.from({ length: LAYERS }, (_, i) => {
    const sheet = document.createElement("i");
    const depth = i / (LAYERS - 1);
    sheet.textContent = letter;
    sheet.style.setProperty("--z", `${((depth - 0.5) * THICK).toFixed(4)}em`);
    if (i && i < LAYERS - 1) sheet.style.color = `rgb(${EDGE.back.map((dark, part) => Math.round(mix(dark, EDGE.front[part], depth))).join(" ")})`;
    return sheet;
  });
  const body = document.createElement("span");
  body.append(...sheets);
  return { body, sheets, faces: [sheets[0], sheets.at(-1)] };
}

function start() {
  const root = document.documentElement;
  const heading = document.querySelector("h1");
  const link = document.querySelector(".site-name");
  // Phones and small tablets have no room for the name in the menu (styles/page.css), and high contrast colours would
  // show the name twice.
  const fits = matchMedia("(min-width: 61.01rem) and (min-height: 19.01rem) and (prefers-reduced-motion: no-preference) and (forced-colors: none)");

  const sky = document.createElement("div");
  sky.className = "name-flight";
  sky.setAttribute("aria-hidden", "true");
  sky.hidden = true;
  document.querySelector(".site-header").append(sky); // behind the links, so they stay readable and in reach

  // Letters that have left are hidden in the heading one by one, without cutting it into pieces. Browsers that can't do
  // that hide the whole heading, and the letters that still stand on the water are drawn here as well.
  const gone = window.Highlight && window.CSS?.highlights ? document.createRange() : null;
  if (gone) CSS.highlights.set("name-gone", new Highlight(gone));

  let letters = []; // each with its sheets, its two places `from` and `to`, and how far it is: `t`
  let small = null; // the size and weight of a letter in the menu
  let large = null; // and on the water
  let eye = null; // where the visitor looks from
  let shoreline = 0; // where the letters stand, from the top of the page
  let end = 0; // how far the page has scrolled when the name has arrived; 0 while there is no flight
  let at = 0; // the scroll position that the flight shows, which follows the real one
  let frame = 0;
  let last = 0;

  /** Finds both places of every letter. They change with the window, the font and the visitor's zoom. */
  function measure() {
    const from = fits.matches ? lettersOf(heading) : [];
    const to = fits.matches ? lettersOf(link) : [];
    const box = heading.getBoundingClientRect();
    end = Math.round(box.top + scrollY - link.parentElement.offsetHeight / 2); // the last letter is off before the page reaches the menu
    if (!from.length || from.length !== to.length || end < REST * 8) return giveUp(); // or hardly any sky, as in a very low window

    large = styleOf(heading);
    small = styleOf(link);
    shoreline = box.bottom + scrollY - large.size * 0.1;
    letters = from.map((place) => ({ ...place, ...solidLetter(place.letter), t: -1 }));
    sky.replaceChildren(...letters.map(({ body }) => body));

    // A place is the middle of a letter, and the width of a letter depends on its weight. (The box on the screen would
    // not do here, because the depth of the picture changes it.)
    sky.hidden = false; // hidden letters have no width
    const [wide, narrow] = [large, small].map(({ size, weight, family }) => {
      sky.style.font = `${weight} ${size}px / 1 ${family}`;
      return letters.map(({ faces }) => parseFloat(getComputedStyle(faces[0]).width));
    });
    letters.forEach((letter, i) => {
      letter.from = { x: letter.left + wide[i] / 2, y: letter.middle + scrollY };
      letter.to = { x: to[i].left + narrow[i] / 2, y: to[i].middle };
    });
    const { perspective, perspectiveOrigin } = getComputedStyle(sky);
    const [x, y] = perspectiveOrigin.split(" ").map(parseFloat);
    eye = { x, y, far: parseFloat(perspective) };

    at = clamp(scrollY, 0, end);
    delete root.dataset.name; // these are new letters, so everything is put in its place again
    show();
  }

  /** No flight here: the page shows the name as if this file were not there. */
  function giveUp() {
    end = 0;
    letters = [];
    sky.hidden = true;
    sky.replaceChildren();
    delete root.dataset.name;
    hideFirst(0);
    tellWater(false);
  }

  /** Hides the first letters of the heading, because they are on their way. */
  function hideFirst(count) {
    if (!gone) return root.classList.toggle("name-lifted", count > 0);
    gone.selectNodeContents(heading);
    if (count < letters.length) gone.setEnd(letters[count].node, letters[count].i);
    if (!count) gone.collapse(true);
  }

  /** The reflection leaves with the letters (scripts/water.js): how high each one is above the water. */
  function tellWater(flying) {
    const heights = letters.map(({ t, height }) => (t <= 0 ? 0 : t >= 1 ? Infinity : height));
    dispatchEvent(new CustomEvent("name-lift", { detail: { heights, flying } }));
  }

  const ring = ({ from }) =>
    dispatchEvent(new CustomEvent("ripple", { detail: { clientX: from.x, clientY: shoreline - scrollY, strength: 0.5 } }));

  /** Puts every letter where it belongs at this moment. */
  function show() {
    const way = clamp((at - REST) / (end - REST), 0, 1);
    const state = way === 0 ? "standing" : way === 1 ? "landed" : "flying";
    const isNew = root.dataset.name !== state;
    root.dataset.name = state;
    sky.hidden = state !== "flying";
    if (sky.hidden) {
      if (!isNew) return;
      for (const letter of letters) letter.t = way;
      hideFirst(way * letters.length);
      tellWater(false);
      return;
    }

    const behind = scrollY - at;
    const together = !gone || Math.abs(behind) > LAG; // the page has jumped, so the letters can't stand on it any more
    const page = at + clamp(behind, -LAG, LAG);
    let left = 0;
    letters.forEach((letter, index) => {
      const t = turnOf(index, letters.length, way);
      if (t > 0) left++;
      if (t > 0 !== letter.t > 0 && index % RING_EVERY === 0 && !together) ring(letter);
      letter.t = t;
      letter.body.style.visibility = t > 0 || together ? "visible" : "hidden";
      if (t > 0 || together) hold(letter, page);
    });
    hideFirst(together ? letters.length : left);
    tellWater(true);
  }

  /** Holds one letter in the air. */
  function hold(letter, page) {
    const { t, from, to, body, sheets, faces } = letter;
    const { along, up, size, near, turn, tilt, lean, solid } = poseAt(t);
    const pixels = large.size * (small.size / large.size) ** size;
    const stands = from.y - page;
    const x = mix(from.x, to.x, along);
    const y = mix(stands, to.y, up);
    letter.height = Math.max(0, stands - y) + t * large.size;

    // What is near also seems further from the middle of the screen. Taking that back keeps every letter in sight.
    const z = near * large.size;
    const back = 1 - z / eye.far;
    const place = [eye.x + (x - eye.x) * back, eye.y + (y - eye.y) * back, z].map((value) => `${value.toFixed(2)}px`).join(", ");

    // The text is at most twice as large as it is shown, because letters that are shrunk a lot look jagged.
    let drawn = large.size;
    while (drawn / 2 >= pixels) drawn /= 2;
    if (t === 1) drawn = small.size;
    if (drawn !== letter.drawn) body.style.fontSize = `${letter.drawn = drawn}px`;
    const weight = Math.round(mix(large.weight, small.weight, size) / 10) * 10; // the menu is set a little heavier
    if (weight !== letter.weight) body.style.fontWeight = letter.weight = weight;

    const scale = pixels / drawn;
    const depth = Math.max(0.001, scale * solid); // flat at both ends, like the words on the page
    body.style.transform = `translate3d(${place}) rotateZ(${lean.toFixed(2)}deg) rotateX(${tilt.toFixed(2)}deg) rotateY(${turn.toFixed(2)}deg) scale3d(${scale.toFixed(4)}, ${scale.toFixed(4)}, ${depth.toFixed(4)})`;

    // A face that turns away from the visitor gets darker, so the green of the sides comes through.
    const light = mix(0.3, 1, Math.cos((turn * Math.PI) / 180)).toFixed(2);
    for (const face of faces) face.style.opacity = light;
    const flat = t === 0 || t === 1;
    const every = flat ? LAYERS : [6, 4, 3, 2].find((n) => (n * pixels * THICK) / (LAYERS - 1) <= SHEET_GAP) ?? 1;
    if (every === letter.every) return;
    letter.every = every;
    sheets.forEach((sheet, i) => { sheet.hidden = (LAYERS - 1 - i) % every !== 0; }); // the front always stays
  }

  /** Follows the page. It is never quicker than the eye, so the name is also seen to fly after a jump. */
  function follow(now) {
    frame = 0;
    if (!end) return;
    const goal = clamp(scrollY, 0, end);
    const step = (end / QUICKEST) * (Math.min(now - last, 50) / 1000);
    last = now;
    at = Math.abs(goal - at) <= step ? goal : at + Math.sign(goal - at) * step;
    show();
    if (at !== goal) frame = requestAnimationFrame(follow);
  }

  function wake() {
    if (frame || !end || at === clamp(scrollY, 0, end)) return;
    last = performance.now() - 16;
    frame = requestAnimationFrame(follow);
  }

  addEventListener("scroll", wake, { passive: true });
  addEventListener("pageshow", measure); // the browser may have gone back to where the visitor was reading
  fits.addEventListener("change", measure);
  const sizeWatcher = new ResizeObserver(measure);
  for (const element of [document.body, heading, link]) sizeWatcher.observe(element);
  document.fonts.ready.then(measure);
}

if (globalThis.document) start();

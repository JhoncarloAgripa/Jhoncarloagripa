// The water between the two shores. Past the opening the visitor dives: the water is lightest just under the
// surface, almost black by About, and light again on the way up to Contact. Bubbles and specks drift in it, and rush
// past while the page scrolls. Decoration only: without it the page is the night, as before.

const NIGHT = [2, 8, 6];
const SHALLOW = { top: [12, 64, 46], bottom: [6, 34, 25] }; // the light comes from the surface
const DEEP = [3, 13, 10];
const COMING_IN = 0.12; // the share of the dive it takes for the water to appear
export const RUSH_MOST = 2.5; // screens a second, the fastest the bubbles rush

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const soft = (t) => t * t * (3 - 2 * t);
const mix = (a, b, part) => a.map((value, i) => value + (b[i] - value) * part);

/** How deep the visitor is, from 0 at the surface to 1 at the deepest, for the page position y of the screen's middle. */
export function depthAt(y, { under, deepest, up }) {
  if (!(deepest > under && up > deepest)) return 0; // not measured yet
  if (y <= under || y >= up) return 0;
  return y < deepest ? soft((y - under) / (deepest - under)) : soft((up - y) / (up - deepest));
}

/** The colour of the water at the top and the bottom of the screen, at the given depth. */
export function waterColours(depth) {
  const inWater = soft(clamp(depth / COMING_IN, 0, 1));
  const colour = (shallow) => mix(NIGHT, mix(shallow, DEEP, depth), inWater).map(Math.round);
  return { top: colour(SHALLOW.top), bottom: colour(SHALLOW.bottom) };
}

const LINE = { night: [28, 70, 54], shallow: [47, 110, 87] }; // the dividers, on the night and in the lightest water

/** The colour of the dividers at the given depth: lighter where the water is, so they stay as clear as on the night. */
export function lineColour(depth) {
  const light = clamp((waterColours(depth).top[1] - NIGHT[1]) / (SHALLOW.top[1] - NIGHT[1]), 0, 1);
  return mix(LINE.night, LINE.shallow, light).map(Math.round);
}

/** How much faster the bubbles rise, in screens a second, while the page scrolls at the given speed. */
export function rushFrom(pixelsPerSecond, screenHeight) {
  if (!screenHeight) return 0;
  return clamp((0.9 * pixelsPerSecond) / screenHeight, -RUSH_MOST, RUSH_MOST);
}

/** The share of the bubbles to draw after a device fell behind: half as many, twice, then none. */
export const lessToDraw = (share) => (share > 0.25 ? share / 2 : 0);

const lightness = (rgb) => {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The contrast between two colours, as WCAG counts it. */
export function contrast(a, b) {
  const [light, dark] = [lightness(a), lightness(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

if (globalThis.document) { // on the page; the tests use only the arithmetic
  const { calm } = await import("./motion.js");

  const FRAME = 32; // milliseconds between pictures, at least
  const PACE = { good: 0.033, tooSlow: 0.042 }; // seconds for each picture; slower than this, fewer bubbles
  const root = document.documentElement;
  const canvas = document.querySelector(".sea");
  const opening = document.querySelector(".opening");
  const about = document.querySelector("#about");
  const contact = document.querySelector("#contact");
  const pen = canvas?.getContext("2d");

  // Bubbles are rings that rise; specks are dots that hardly do. Places and speeds are shares of the screen.
  const make = (count, size, rise, isBubble) => Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    size: size[0] + Math.random() ** 2 * (size[1] - size[0]),
    rise: rise[0] + Math.random() * (rise[1] - rise[0]),
    turn: Math.random() * 6.3,
    isBubble,
  }));
  // Shuffled, so a device that draws only some of them still gets both kinds.
  const drifting = [...make(24, [2, 6], [0.04, 0.1], true), ...make(40, [0.6, 1.6], [0.013, 0.033], false)].sort(() => Math.random() - 0.5);

  let marks = { under: 0, deepest: 0, up: 0 };
  let depth = 0;
  let shown = -1; // the depth the colours were last set for
  let asked = 0; // a frame asked for by a scroll
  let frame = 0;
  let lastFrame = 0;
  let lastScroll = scrollY;
  let speed = 0; // how fast the page scrolls, in pixels a second, smoothed
  let pace = PACE.good;
  let share = 1; // the share of the bubbles this device can draw in time; at 0 they stop for the visit
  let detail = 1;

  const pageTop = (element) => element.getBoundingClientRect().top + scrollY;

  function measure() {
    marks = {
      under: pageTop(opening) + opening.offsetHeight,
      deepest: pageTop(about) + about.offsetHeight / 2,
      up: pageTop(contact),
    };
    detail = Math.min(devicePixelRatio, 1.5);
    canvas.width = Math.round(innerWidth * detail);
    canvas.height = Math.round(innerHeight * detail);
    follow();
  }

  /** Sets the water's colours for where the visitor is now. This also happens with reduced motion: it isn't motion. */
  function follow() {
    depth = depthAt(scrollY + innerHeight / 2, marks);
    if (Math.abs(depth - shown) > 0.002 || (depth === 0 && shown !== 0)) {
      const { top, bottom } = waterColours(depth);
      root.style.setProperty("--water-top", `rgb(${top.join(" ")})`);
      root.style.setProperty("--water-bottom", `rgb(${bottom.join(" ")})`);
      root.style.setProperty("--depth", depth.toFixed(3));
      root.style.setProperty("--water-line", `rgb(${lineColour(depth).join(" ")})`);
      shown = depth;
    }
    runOrRest();
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - lastFrame < FRAME) return;
    const seconds = Math.min(now - lastFrame, 100) / 1000;
    lastFrame = now;
    pace += (seconds - pace) * 0.04; // one hiccup hardly counts
    if (pace > PACE.tooSlow) { // like the sea (water.js): half the work, twice, before giving up
      pace = PACE.good;
      share = lessToDraw(share);
      if (!share) {
        runOrRest();
        return;
      }
    }

    speed += ((scrollY - lastScroll) / seconds - speed) * (1 - Math.exp(-seconds * 8));
    lastScroll = scrollY;
    const rush = rushFrom(speed, innerHeight);
    const inWater = soft(clamp(depth / COMING_IN, 0, 1));
    const [width, height] = [innerWidth, innerHeight];

    pen.setTransform(detail, 0, 0, detail, 0, 0);
    pen.clearRect(0, 0, width, height);
    for (const one of drifting.slice(0, Math.ceil(drifting.length * share))) {
      one.y -= (one.rise + rush * (one.isBubble ? 1 : 0.5)) * seconds;
      if (one.y < -0.05 || one.y > 1.05) { // gone off one edge, so it comes back at the other, somewhere else
        one.y += one.y < 0 ? 1.1 : -1.1;
        one.x = Math.random();
      }
      const x = one.x * width + Math.sin(now / 1100 + one.turn) * one.size * (one.isBubble ? 2.2 : 6);
      const y = one.y * height;
      pen.beginPath();
      pen.arc(x, y, one.size, 0, 7);
      if (one.isBubble) {
        pen.strokeStyle = `rgba(206, 255, 233, ${0.34 * inWater * (1 - 0.6 * depth)})`;
        pen.lineWidth = 1;
        pen.stroke();
        pen.fillStyle = `rgba(206, 255, 233, ${0.5 * inWater * (1 - 0.6 * depth)})`;
        pen.fillRect(x - one.size * 0.45, y - one.size * 0.45, 1, 1); // the glint on its top
      } else {
        pen.fillStyle = `rgba(206, 255, 233, ${0.22 * inWater})`;
        pen.fill();
      }
    }
  }

  /** Starts or stops the bubbles, so they never run unseen, out of the water, or with reduced motion. */
  function runOrRest() {
    const run = depth > 0.02 && !document.hidden && !calm.matches && share > 0;
    if (run && !frame) {
      lastFrame = performance.now();
      lastScroll = scrollY;
      speed = 0;
      frame = requestAnimationFrame(draw);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  if (pen && opening && about && contact) {
    addEventListener("scroll", () => {
      if (!asked) asked = requestAnimationFrame(() => { asked = 0; follow(); });
    }, { passive: true });
    addEventListener("resize", measure);
    new ResizeObserver(measure).observe(document.querySelector("main")); // fonts, pictures and Ezeekiel change heights
    document.fonts.ready.then(measure);
    for (const [target, event] of [[document, "visibilitychange"], [calm, "change"]]) target.addEventListener(event, runOrRest);
    measure();
  }
}

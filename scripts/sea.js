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

/** How much faster the bubbles rise, in screens a second, while the page scrolls at the given speed. */
export function rushFrom(pixelsPerSecond, screenHeight) {
  if (!screenHeight) return 0;
  return clamp((0.9 * pixelsPerSecond) / screenHeight, -RUSH_MOST, RUSH_MOST);
}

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
}

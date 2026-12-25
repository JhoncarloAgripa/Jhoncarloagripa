// Motion that starts by itself (the water, the dust in the light, Ezeekiel's flights) stops when the visitor's device
// asks for less motion. Every moving part asks `calm`, and hears when it changes.

// Chromium tells a list of media queries about a change only if nobody has read `matches` since: reading brings it up
// to date quietly. The moving parts read on every frame, so they get the answer this list last reported, and it is read
// nowhere else.
const device = matchMedia("(prefers-reduced-motion: reduce)");
let less = device.matches;
const changes = new EventTarget();
device.addEventListener("change", (event) => {
  less = event.matches;
  changes.dispatchEvent(new Event("change"));
});

/** Works like matchMedia("(prefers-reduced-motion: reduce)"), and always says when it changes. */
export const calm = {
  get matches() {
    return less;
  },
  addEventListener: (type, listener) => changes.addEventListener(type, listener),
  removeEventListener: (type, listener) => changes.removeEventListener(type, listener),
};

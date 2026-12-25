// Motion that starts by itself (the water, the dust in the light, Ezeekiel's flights) stops while the visitor wants it
// to: their device can ask for less motion, and the button at the top of the page pauses it until the tab is closed.
// Every moving part asks `calm` instead of the device alone, and hears when it changes.

const root = document.documentElement;
const KEPT = "motion";

/** The device's own wish for less motion. Then nothing moves by itself, and the button has nothing to pause. */
export const askedForLess = matchMedia("(prefers-reduced-motion: reduce)");

const kept = () => {
  try {
    return sessionStorage.getItem(KEPT) === "paused";
  } catch {
    return false; // storage can be switched off
  }
};
const keep = (on) => {
  try {
    if (on) sessionStorage.setItem(KEPT, "paused");
    else sessionStorage.removeItem(KEPT);
  } catch {
    // the pause still holds until the page is closed
  }
};

let paused = kept();
const changes = new EventTarget();

/** Works like matchMedia("(prefers-reduced-motion: reduce)"), with the visitor's pause added. */
export const calm = {
  get matches() {
    return askedForLess.matches || paused;
  },
  addEventListener: (type, listener) => changes.addEventListener(type, listener),
  removeEventListener: (type, listener) => changes.removeEventListener(type, listener),
};

const PICTURES = { pause: "M8.5 5.5v13 M15.5 5.5v13", play: "M8 5.5v13l10.5-6.5Z" };
const button = document.querySelector(".motion");

function show() {
  root.classList.toggle("still", calm.matches);
  if (!button) return;
  button.hidden = askedForLess.matches;
  button.querySelector("span").textContent = paused ? "Play motion" : "Pause motion";
  button.querySelector("path").setAttribute("d", paused ? PICTURES.play : PICTURES.pause);
}

function changed() {
  show();
  changes.dispatchEvent(new Event("change"));
}

askedForLess.addEventListener("change", changed);
button?.addEventListener("click", () => {
  paused = !paused;
  keep(paused);
  changed();
});
show();

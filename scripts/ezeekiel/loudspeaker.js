// The way out for everything that can be heard: his sounds and his voice. Most browsers keep a page silent until the
// visitor has clicked, tapped or pressed a key, and a phone interrupts it when another app takes over.

const SIGNS = ["pointerdown", "pointerup", "keydown", "click"];

export class Loudspeaker {
  context = "AudioContext" in globalThis ? new AudioContext() : null;
  ready = false; // whether something that plays now can be heard now
  #allowed;

  /** `allowed` hears when the page can be heard from now on, with the click, tap or key press that allowed it. */
  constructor(allowed) {
    this.#allowed = allowed;
    if (!this.context) return;
    this.context.onstatechange = () => (this.context.state === "running" ? this.#open() : this.#close());
    for (const sign of SIGNS) addEventListener(sign, this.#hear, { capture: true, passive: true });
    this.context.resume().catch(() => {}); // some browsers allow it without a click
  }

  #hear = (event) => {
    if (this.ready) return;
    this.context.resume().catch(() => {});
    if (navigator.userActivation?.isActive) this.#open(event); // at once, so this very click can be heard
  };

  #open(event) {
    if (this.ready) return;
    this.ready = true;
    this.#allowed(event);
  }

  #close() {
    this.ready = false;
  }
}

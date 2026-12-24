// The sounds around Ezeekiel: wings, water and bells. They are made here, note by note, so there is nothing to download.
// They are off until the visitor switches them on.

const LOUDNESS = 0.32;

export class Sounds {
  #speaker;
  #context;
  #out = null;
  #volume = null;
  #noise = null;
  #thinking = 0;
  on = false;

  constructor(speaker) {
    this.#speaker = speaker;
    this.#context = speaker.context;
  }

  /** Whether a sound can be heard now. One that can't is left out, so it never comes late. */
  get audible() {
    return this.on && this.#speaker.ready;
  }

  switch(on) {
    this.on = on;
    if (!on) this.think(false);
    if (this.#volume) this.#volume.gain.value = on ? 1 : 0; // also for what is still ringing
    if (on) this.open();
  }

  #build() {
    const context = this.#context;
    const [out, room, wet, limit] = [context.createGain(), context.createConvolver(), context.createGain(), context.createDynamicsCompressor()];
    out.gain.value = LOUDNESS;
    wet.gain.value = 0.34;
    // The room: noise that dies away, like an open shore at night.
    const echo = context.createBuffer(2, context.sampleRate * 1.9, context.sampleRate);
    for (const side of [0, 1]) {
      const data = echo.getChannelData(side);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.2;
    }
    room.buffer = echo;
    out.connect(limit);
    out.connect(room).connect(wet).connect(limit);
    this.#volume = context.createGain();
    this.#volume.gain.value = 1;
    limit.connect(this.#volume).connect(context.destination);
    this.#out = out;
    this.#noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const noise = this.#noise.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
  }

  /** One note, which can slide from one height to another. */
  #note(from, { to = from, after = 0, lasts = 0.5, loud = 0.4, type = "sine", rise = 0.008 } = {}) {
    if (!this.audible) return;
    if (!this.#out) this.#build();
    const start = this.#context.currentTime + after;
    const [note, level] = [this.#context.createOscillator(), this.#context.createGain()];
    note.type = type;
    note.frequency.setValueAtTime(from, start);
    note.frequency.exponentialRampToValueAtTime(to, start + lasts * 0.6);
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(loud, start + rise);
    level.gain.exponentialRampToValueAtTime(0.0001, start + lasts);
    note.connect(level).connect(this.#out);
    note.start(start);
    note.stop(start + lasts);
  }

  /** A bell is a note with two quieter ones above it. */
  #bell(height, after = 0, loud = 0.26, lasts = 1.3) {
    this.#note(height, { after, lasts, loud });
    this.#note(height * 2.01, { after, lasts: lasts * 0.6, loud: loud * 0.32 });
    this.#note(height * 3.98, { after, lasts: lasts * 0.28, loud: loud * 0.16 });
  }

  /** Moving air. */
  #air(from, to, { after = 0, lasts = 0.6, loud = 0.3, narrow = 1.1 } = {}) {
    if (!this.audible) return;
    if (!this.#out) this.#build();
    const start = this.#context.currentTime + after;
    const [air, filter, level] = [this.#context.createBufferSource(), this.#context.createBiquadFilter(), this.#context.createGain()];
    air.buffer = this.#noise;
    air.loop = true;
    filter.type = "bandpass";
    filter.Q.value = narrow;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + lasts * 0.7);
    level.gain.setValueAtTime(0.0001, start);
    level.gain.exponentialRampToValueAtTime(loud, start + lasts * 0.35);
    level.gain.exponentialRampToValueAtTime(0.0001, start + lasts);
    air.connect(filter).connect(level).connect(this.#out);
    air.start(start, Math.random() * 0.4);
    air.stop(start + lasts);
  }

  fly(far = 1) { this.#air(260, 1100, { lasts: 0.45 + 0.35 * far, loud: 0.22 + 0.3 * far }); }
  open() { this.#bell(659, 0, 0.16, 0.7); this.#bell(988, 0.07, 0.14, 0.9); }
  close() { this.#bell(784, 0, 0.1, 0.5); this.#bell(523, 0.07, 0.1, 0.6); }
  drop() { this.#note(620, { to: 1500, lasts: 0.16, loud: 0.22 }); this.#note(420, { to: 980, after: 0.07, lasts: 0.2, loud: 0.12 }); }
  bubbles(count = 9) {
    for (let i = 0; i < count; i++) this.#note(260 + Math.random() * 420, { to: 700 + Math.random() * 900, after: i * 0.1 + Math.random() * 0.06, lasts: 0.09 + Math.random() * 0.08, loud: 0.1 + Math.random() * 0.08 });
    this.#note(70, { to: 150, lasts: 1.2, loud: 0.28, rise: 0.5 });
  }
  breach() {
    this.#air(900, 260, { lasts: 1.3, loud: 0.62, narrow: 0.5 });
    this.#air(4200, 1500, { after: 0.05, lasts: 1.6, loud: 0.22, narrow: 0.7 });
    for (let i = 0; i < 9; i++) this.#note(700 + Math.random() * 900, { to: 1500 + Math.random() * 900, after: 0.7 + Math.random() * 0.9, lasts: 0.09, loud: 0.07 });
    for (const [i, height] of [392, 523, 659, 784, 1047].entries()) this.#bell(height, 0.28 + i * 0.09, 0.13);
  }
  /** He shakes himself dry: wings that beat fast, and drops that fly off. */
  shake() {
    for (let i = 0; i < 11; i++) this.#air(520 + (i % 2) * 380, 1500 + (i % 2) * 500, { after: i * 0.062, lasts: 0.075, loud: 0.34 * Math.sin(((i + 1) / 12) * Math.PI), narrow: 0.8 });
    for (let i = 0; i < 10; i++) this.#note(900 + Math.random() * 1100, { to: 1900 + Math.random() * 1200, after: 0.12 + i * 0.055 + Math.random() * 0.04, lasts: 0.07, loud: 0.07 });
  }
  peek() { this.#note(392, { to: 587, lasts: 0.2, loud: 0.16 }); }
  glance(up = true, after = 0) { this.#note(up ? 523 : 440, { to: up ? 698 : 349, after, lasts: 0.16, loud: 0.13 }); this.#note(up ? 784 : 330, { after: after + 0.1, lasts: 0.14, loud: 0.08 }); }
  duck() { this.#note(440, { to: 165, lasts: 0.26, loud: 0.2, type: "triangle" }); }
  leap() { this.#note(170, { to: 640, lasts: 0.42, loud: 0.26, type: "triangle" }); this.#air(300, 1700, { lasts: 0.5, loud: 0.2 }); }
  land(strength = 1) { this.#note(150, { to: 62, lasts: 0.24, loud: 0.4 * strength }); this.#bell(784, 0.02, 0.09 * strength, 0.5); }
  travel() {
    this.#air(240, 2100, { lasts: 1.8, loud: 0.62 });
    this.#air(1500, 380, { after: 1.3, lasts: 1.9, loud: 0.56 });
    for (const [i, height] of [523, 587, 784, 880, 1047, 1175, 1568].entries()) this.#bell(height, 0.25 + i * 0.3, 0.1, 1);
  }
  trick() { this.#air(420, 2600, { lasts: 0.5, loud: 0.34 }); this.#note(392, { to: 1175, lasts: 0.45, loud: 0.12 }); }
  // His pastimes (ezeekiel/robot/robot.js, ACTS), each as long as the movement.
  spin() { this.#air(380, 2200, { lasts: 0.7, loud: 0.26 }); this.#air(2200, 520, { after: 0.6, lasts: 0.8, loud: 0.2 }); }
  stretch() { this.#note(330, { to: 494, lasts: 0.9, loud: 0.09, type: "triangle", rise: 0.3 }); this.#note(494, { to: 370, after: 2.1, lasts: 0.8, loud: 0.07, type: "triangle", rise: 0.2 }); }
  yawn() { this.#note(392, { to: 196, after: 0.3, lasts: 2, loud: 0.07, type: "triangle", rise: 0.6 }); }
  lookAround() { this.glance(true, 0.45); this.glance(false, 1.75); }
  /** Three bells that say: here I am. */
  here() { for (const [i, height] of [784, 1047, 1319].entries()) this.#bell(height, i * 0.1, 0.13, 1.1); }
  send() {
    this.#air(420, 3600, { lasts: 1.1, loud: 0.24 });
    for (const [i, height] of [523, 659, 784, 1047, 1319].entries()) this.#bell(height, 0.12 + i * 0.075, 0.12, 0.8);
  }
  done() { for (const [height, after] of [[659, 0], [784, 0.12], [1047, 0.26]]) this.#bell(height, after, 0.24, 1.6); }
  no() { this.#note(330, { to: 262, lasts: 0.3, loud: 0.2, type: "triangle" }); this.#note(262, { to: 208, after: 0.2, lasts: 0.45, loud: 0.2, type: "triangle" }); }
  think(on) {
    clearInterval(this.#thinking);
    if (!on || !this.on) return;
    let i = 0;
    const tick = () => this.#bell([523, 659, 587, 784][i++ % 4], 0, 0.055, 0.5);
    tick();
    this.#thinking = setInterval(tick, 340);
  }
}

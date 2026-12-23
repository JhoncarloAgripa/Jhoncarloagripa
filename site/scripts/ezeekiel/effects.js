// The lights around Ezeekiel: sparks behind him while he flies, rings where he lands, a pillar when he rises from the
// water, and a letter of light when he sends a message. One canvas over the page, which rests while there is nothing to see.

const COLOURS = { foam: "226, 255, 242", green: "70, 224, 160", flame: "196, 170, 255", gold: "255, 206, 172" };
const MOST = 260; // sparks at the same time

const glow = (colour) => {
  const picture = document.createElement("canvas");
  picture.width = picture.height = 64;
  const pen = picture.getContext("2d");
  const light = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, strength] of [[0, 1], [0.12, 0.85], [0.3, 0.28], [1, 0]]) light.addColorStop(at, `rgba(${colour}, ${strength})`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, 64, 64);
  return picture;
};
const any = (low, high) => low + Math.random() * (high - low);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class Effects {
  #canvas;
  #pen;
  #allowed;
  #glows = Object.fromEntries(Object.entries(COLOURS).map(([name, colour]) => [name, glow(colour)]));
  #sparks = [];
  #shapes = []; // { age, lasts, draw(progress) }
  #halo = null; // where the lights circle while he thinks
  #haloSeen = 0;
  #frame = 0;
  #last = 0;

  /** `allowed` says whether anything may move at all. */
  constructor(canvas, allowed) {
    this.#canvas = canvas;
    this.#pen = canvas.getContext("2d");
    this.#allowed = allowed;
  }

  // ---------- What there is ----------

  /** Sparks from his flame and his wing tips. `speed` is 1 in a brisk flight. */
  trail({ x, y }, speed, size) {
    const fast = Math.hypot(speed.x, speed.y);
    if (fast < 0.2) return;
    for (let i = 0; i < 1 + fast * 2; i++) {
      const wing = Math.random() < 0.45 ? (Math.random() < 0.5 ? -1 : 1) : 0;
      this.#spark({
        x: x + wing * size * 0.33 + any(-5, 5), y: y + (wing ? -size * 0.06 : size * 0.2) + any(-5, 5),
        vx: -speed.x * any(30, 110) + any(-16, 16), vy: speed.y * any(30, 110) + any(-10, 34),
        size: any(8, 24), lasts: any(0.5, 1.25), glow: pick(["flame", "flame", "foam", "gold", "green"]),
      });
    }
  }

  burst({ x, y }, count = 44, glows = ["green", "foam", "gold", "flame"], strength = 1) {
    for (let i = 0; i < count; i++) {
      const [angle, speed] = [any(0, Math.PI * 2), any(50, 330) * strength];
      this.#spark({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40, size: any(9, 30), lasts: any(0.7, 1.6), drag: 2.4, fall: 90, glow: pick(glows) });
    }
  }

  /** Drops that jump out of the water and fall back. */
  splash({ x, y }, strength = 1) {
    for (let i = 0; i < 26 * strength; i++) {
      this.#spark({ x: x + any(-26, 26), y, vx: any(-120, 120) * strength, vy: any(-330, -90) * strength, size: any(8, 20), lasts: any(0.7, 1.2), fall: 640, glow: pick(["foam", "green"]) });
    }
  }

  /** A ring of light that grows and fades. On the water it is seen from the side. */
  ring({ x, y }, reach = 110, { flat = 1, lasts = 0.9, colour = "foam" } = {}) {
    this.#shape(lasts, (part) => {
      const out = 1 - (1 - part) ** 3;
      this.#pen.lineWidth = 2.6 * (1 - part) + 0.3;
      this.#pen.strokeStyle = `rgba(${COLOURS[colour]}, ${0.75 * (1 - part) ** 1.5})`;
      this.#pen.beginPath();
      this.#pen.ellipse(x, y, reach * out, reach * out * flat, 0, 0, Math.PI * 2);
      this.#pen.stroke();
    });
  }

  /** The pillar he rises in, like the four that stand on the water. */
  pillar({ x, y }, height, lasts = 1.7) {
    this.#shape(lasts, (part) => {
      const on = Math.min(1, part / 0.25) * (1 - Math.max(0, (part - 0.45) / 0.55)) ** 1.6;
      for (const [name, width, strength] of [["green", 230, 0.55], ["green", 90, 0.9], ["foam", 30, 1]]) {
        this.#pen.globalAlpha = on * strength;
        const tall = height * (0.55 + 0.45 * Math.min(1, part / 0.4));
        this.#pen.drawImage(this.#glows[name], x - width / 2, y - tall, width, tall * 1.25);
      }
    });
  }

  /** A folded letter of light that flies off. Answers when it is gone. */
  letter(from, to, lasts = 1.5) {
    const bend = { x: from.x + (to.x - from.x) * 0.25, y: Math.min(from.y, to.y) - 90 };
    const at = (t) => ({ x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * bend.x + t * t * to.x, y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * bend.y + t * t * to.y });
    return new Promise((resolve) => {
      if (!this.#allowed()) return resolve();
      this.#shape(lasts, (part) => {
        const t = part * part * (2.2 - 1.2 * part);
        const [here, next] = [at(t), at(Math.min(1, t + 0.02))];
        const pen = this.#pen;
        const wide = 34 * (1 - 0.45 * t);
        pen.globalAlpha = Math.min(1, part * 8) * 0.55;
        pen.drawImage(this.#glows.green, here.x - wide * 1.6, here.y - wide * 1.6, wide * 3.2, wide * 3.2);
        pen.globalAlpha = Math.min(1, part * 8);
        pen.save();
        pen.translate(here.x, here.y);
        pen.rotate(Math.atan2(next.y - here.y, next.x - here.x) * 0.45);
        pen.globalCompositeOperation = "source-over";
        pen.fillStyle = `rgb(${COLOURS.foam})`;
        pen.strokeStyle = "#0b4a35";
        pen.lineWidth = 1.6;
        pen.beginPath();
        pen.roundRect(-wide / 2, -wide / 3, wide, wide / 1.5, 3);
        pen.fill();
        pen.beginPath();
        pen.moveTo(-wide / 2 + 2, -wide / 3 + 2);
        pen.lineTo(0, wide * 0.06);
        pen.lineTo(wide / 2 - 2, -wide / 3 + 2);
        pen.stroke();
        pen.restore();
        for (let i = 0; i < 3; i++) this.#spark({ x: here.x + any(-8, 8), y: here.y + any(-8, 8), vx: any(-24, 24), vy: any(-10, 40), size: any(4, 13), lasts: any(0.4, 1), glow: pick(["green", "foam", "gold"]) });
      }, () => {
        this.ring(to, 70);
        this.burst(to, 34, ["green", "foam", "gold"], 0.7);
        resolve();
      });
    });
  }

  /** Three small lights that circle above his head while he thinks. `where` answers his place, or null to stop. */
  ponder(where) {
    this.#halo = where;
    if (where) this.#wake();
  }

  // ---------- Drawing ----------

  #spark(spark) {
    if (!this.#allowed() || this.#sparks.length >= MOST) return;
    this.#sparks.push({ age: 0, drag: 1.4, fall: 0, turn: Math.random() * 6, ...spark });
    this.#wake();
  }

  #shape(lasts, draw, ended = () => {}) {
    if (!this.#allowed()) return ended();
    this.#shapes.push({ age: 0, lasts, draw, ended });
    this.#wake();
  }

  #wake() {
    if (this.#frame || !this.#allowed()) return;
    const detail = Math.min(devicePixelRatio, 1.5);
    this.#canvas.width = Math.round(innerWidth * detail);
    this.#canvas.height = Math.round(innerHeight * detail);
    this.#pen.setTransform(detail, 0, 0, detail, 0, 0);
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#step);
  }

  #step = (now) => {
    const seconds = Math.min(Math.max(now - this.#last, 0) / 1000, 0.05);
    this.#last = now;
    const pen = this.#pen;
    pen.globalAlpha = 1;
    pen.clearRect(0, 0, innerWidth, innerHeight);
    pen.globalCompositeOperation = "lighter";

    for (const spark of this.#sparks) {
      spark.age += seconds;
      const slower = Math.exp(-spark.drag * seconds);
      spark.vx *= slower;
      spark.vy = spark.vy * slower + spark.fall * seconds;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      const left = 1 - spark.age / spark.lasts;
      if (left <= 0) continue;
      const size = spark.size * (0.4 + 0.6 * left);
      pen.globalAlpha = left * (0.7 + 0.3 * Math.sin(spark.age * 22 + spark.turn));
      pen.drawImage(this.#glows[spark.glow], spark.x - size / 2, spark.y - size / 2, size, size);
    }
    this.#sparks = this.#sparks.filter(({ age, lasts }) => age < lasts);

    const done = [];
    for (const shape of this.#shapes) {
      shape.age += seconds;
      if (shape.age >= shape.lasts) done.push(shape);
      else shape.draw(shape.age / shape.lasts);
      pen.globalAlpha = 1;
    }
    this.#shapes = this.#shapes.filter((shape) => !done.includes(shape));
    for (const { ended } of done) ended();

    this.#haloSeen += ((this.#halo ? 1 : 0) - this.#haloSeen) * (1 - Math.exp(-seconds * 6));
    if (this.#halo) this.#drawHalo(now / 1000);

    if (this.#sparks.length || this.#shapes.length || this.#halo) this.#frame = requestAnimationFrame(this.#step);
    else {
      this.#frame = 0;
      this.#haloSeen = 0;
      pen.clearRect(0, 0, innerWidth, innerHeight);
    }
  };

  #drawHalo(time) {
    const { x, y, size } = this.#halo();
    for (let i = 0; i < 3; i++) {
      const angle = time * 3.4 + (i * Math.PI * 2) / 3;
      const near = 1 + 0.35 * Math.sin(angle);
      const wide = 20 * near;
      this.#pen.globalAlpha = this.#haloSeen * near * 0.75;
      this.#pen.drawImage(this.#glows[["green", "foam", "flame"][i]], x + Math.cos(angle) * size * 0.36 - wide / 2, y - size * 0.1 + Math.sin(angle) * size * 0.09 - wide / 2, wide, wide);
      if (Math.random() < 0.12) this.#spark({ x: x + Math.cos(angle) * size * 0.36, y: y - size * 0.1 + Math.sin(angle) * size * 0.09, vx: 0, vy: 14, size: 7, lasts: 0.6, glow: "green" });
    }
  }
}

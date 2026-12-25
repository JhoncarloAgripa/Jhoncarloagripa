// The magic around Ezeekiel: stars, two woven ribbons of light behind him in flight, and the water he comes out of.
// Two canvases lie over the page, one behind him and one in front, and both rest while there is nothing to see.

const COLOURS = {
  honey: "255, 204, 112", violet: "164, 112, 255", rose: "255, 148, 206", white: "246, 250, 255", // his own light
  foam: "226, 255, 242", aqua: "104, 218, 255", sea: "36, 132, 226", // water
};
const GLOWS = ["honey", "violet", "rose", "white"];
const MOST = 420; // sparks at the same time
const TRAIL = 12; // sparks for every 100 pixels of flight
const PAUSE = 0.24; // seconds between two sparks while he only hovers
/* wide and weave are shares of his size; lasts is in seconds. */
const RIBBON = { colours: ["violet", "honey"], wide: 0.15, weave: 0.13, lasts: 1.25 };
const TAU = Math.PI * 2;

const any = (low, high) => low + Math.random() * (high - low);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// ---------- What a spark looks like ----------

function paint(draw) {
  const picture = document.createElement("canvas");
  picture.width = picture.height = 96;
  const pen = picture.getContext("2d");
  pen.translate(48, 48);
  draw(pen);
  return picture;
}
function round(pen, radius, stops, colour) {
  const light = pen.createRadialGradient(0, 0, 0, 0, 0, radius);
  for (const [at, strength] of stops) light.addColorStop(at, `rgba(${colour}, ${strength})`);
  pen.fillStyle = light;
  pen.fillRect(-48, -48, 96, 96);
}
const KINDS = {
  glow: (colour) => paint((pen) => round(pen, 48, [[0, 1], [0.12, 0.85], [0.3, 0.28], [1, 0]], colour)),
  bubble: (colour) => paint((pen) => {
    round(pen, 34, [[0, 0], [0.62, 0.05], [0.88, 0.42], [0.95, 0.95], [1, 0]], colour);
    pen.beginPath(); // the window that shines on every bubble
    pen.ellipse(-13, -14, 9, 5, -0.8, 0, TAU);
    pen.fillStyle = "rgba(255, 255, 255, 0.95)";
    pen.fill();
    pen.beginPath();
    pen.arc(13, 14, 3, 0, TAU);
    pen.fillStyle = "rgba(255, 255, 255, 0.5)";
    pen.fill();
  }),
  star: (colour) => paint((pen) => {
    round(pen, 30, [[0, 0.7], [0.3, 0.22], [1, 0]], colour);
    for (const [turn, reach] of [[0, 46], [Math.PI / 2, 46], [Math.PI / 4, 18], [-Math.PI / 4, 18]]) {
      pen.save();
      pen.rotate(turn);
      const ray = pen.createLinearGradient(-reach, 0, reach, 0);
      for (const [at, strength] of [[0, 0], [0.5, 1], [1, 0]]) ray.addColorStop(at, `rgba(${at === 0.5 ? "255, 255, 255" : colour}, ${strength})`);
      pen.fillStyle = ray;
      pen.beginPath();
      pen.moveTo(-reach, 0);
      pen.quadraticCurveTo(0, 0.6, 0, 4);
      pen.quadraticCurveTo(0, 0.6, reach, 0);
      pen.quadraticCurveTo(0, -0.6, 0, -4);
      pen.quadraticCurveTo(0, -0.6, -reach, 0);
      pen.fill();
      pen.restore();
    }
  }),
};
const sprites = {};
const sprite = (kind, colour) => (sprites[`${kind} ${colour}`] ??= KINDS[kind](COLOURS[colour]));

export class Effects {
  #pens; // [behind him, in front of him]
  #allowed;
  #where;
  #sparks = [];
  #shapes = []; // { age, lasts, draw(pen, progress), behind }
  #path = []; // where he has just been, for the ribbon
  #sinceSpark = 0; // pixels
  #sinceIdle = 0; // seconds
  #thinks = false;
  #thinking = 0; // from 0 to 1
  #still = false;
  #frame = 0;
  #last = 0;

  /** `allowed` says whether anything may move at all, `where` answers his place and size. */
  constructor([behind, front], allowed, where) {
    this.#pens = [behind.getContext("2d"), front.getContext("2d")];
    this.#allowed = allowed;
    this.#where = where;
  }

  /** While he is away or asleep there is nothing around him. */
  rest(still) {
    this.#still = still;
    if (!still) this.#wake();
  }

  // ---------- Around him ----------

  /** Hears of every step of his flight. `speed` is 1 in a brisk one. */
  trail({ x, y }, speed, size) {
    const fast = Math.hypot(speed.x, speed.y);
    const before = this.#path.at(-1) ?? { x, y };
    const way = Math.hypot(x - before.x, y - before.y);
    if (way > size * 1.5) this.#path = [];
    if (way > 3 || !this.#path.length) this.#path.push({ x, y: y + size * 0.08, size, strong: clamp((fast - 0.15) * 2, 0, 1), age: 0 });
    if (fast < 0.2) return;
    this.#sinceSpark += (way || 5) * TRAIL / 100;
    for (; this.#sinceSpark > 1; this.#sinceSpark--) {
      const wing = Math.random() < 0.45 ? pick([-1, 1]) : 0;
      this.#mote({
        x: x + wing * size * 0.33 + any(-5, 5), y: y + (wing ? -size * 0.06 : size * 0.2) + any(-5, 5),
        vx: -speed.x * any(20, 90) + any(-16, 16), vy: speed.y * any(20, 90) + any(-14, 14), behind: Math.random() < 0.6,
      });
    }
    this.#wake();
  }

  /** One star or speck of light. */
  #mote(more) {
    this.#spark({ kind: pick(["star", "star", "glow"]), glow: pick(GLOWS), size: any(9, 26), lasts: any(0.8, 1.8), fall: 10, ...more });
  }

  /** Sparks to all sides. `clear` keeps them that far from the middle, so they don't cover his face. */
  burst({ x: midX, y: midY }, count = 44, strength = 1, { clear = 0, behind = false } = {}) {
    for (let i = 0; i < count; i++) {
      const [angle, speed] = [any(0, TAU), any(50, 330) * strength];
      const [x, y] = [midX + Math.cos(angle) * clear, midY + Math.sin(angle) * clear * 0.75];
      this.#mote({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40, drag: 2.4, lasts: any(0.7, 1.6), behind });
    }
  }

  /** What a feeling adds around his head: a few sparks at most, and never over the words in his cloud. */
  accent(feeling) {
    const { x, y, size } = this.#where();
    const head = { x, y: y - size * 0.2 };
    if (feeling === "excited") this.burst(head, 26, 0.75, { clear: size * 0.24, behind: true });
    if (feeling === "happy" || feeling === "playful") this.burst(head, 9, 0.5, { clear: size * 0.24, behind: true });
    if (feeling === "surprised") this.ring(head, size * 0.62, { lasts: 0.6 });
    if (feeling === "confident") this.ring({ x, y }, size * 0.75, { lasts: 1.1 });
  }

  /** A ring of light that grows and fades. On the water it is seen from the side. */
  ring({ x, y }, reach = 110, { flat = 1, lasts = 0.9, colour = "violet", strong = 0.75, after = 0 } = {}) {
    this.#shape(lasts, (pen, part) => {
      const out = 1 - (1 - part) ** 3;
      pen.lineWidth = 2.6 * (1 - part) + 0.3;
      pen.strokeStyle = `rgba(${COLOURS[colour]}, ${strong * (1 - part) ** 1.5})`;
      pen.beginPath();
      pen.ellipse(x, y, reach * out, reach * out * flat, 0, 0, TAU);
      pen.stroke();
    }, { behind: flat < 1, after });
  }

  /** Where he lands: a flat ring, and dust that is blown aside. */
  land({ x, y, size }, strength = 1) {
    this.ring({ x, y: y + size * 0.3 }, size * 0.62 * strength, { flat: 0.2, lasts: 0.8 });
    if (strength > 0.6) this.ring({ x, y: y + size * 0.3 }, size * 0.95 * strength, { flat: 0.2, lasts: 1.1, strong: 0.4, after: 0.08 });
    for (let i = 0; i < 22 * strength; i++) {
      const way = pick([-1, 1]);
      this.#mote({ x: x + way * any(0, size * 0.2), y: y + size * 0.3 + any(-3, 3), vx: way * any(60, 330) * strength, vy: any(-60, 4), drag: 3.4, lasts: any(0.5, 1.2) });
    }
  }

  // ---------- The sea ----------

  /** Something big is coming up: light and bubbles under the surface. */
  stir({ x, y }, size, lasts = 1.1) {
    this.#shape(lasts + 0.5, (pen, part) => {
      const on = Math.min(1, part * 1.6) * Math.min(1, (1 - part) * 4);
      for (const [colour, wide, strong] of [["sea", 3.1, 0.8], ["aqua", 1.9, 0.75], ["foam", 0.8, 0.55]]) {
        pen.globalAlpha = on * strong;
        const [w, h] = [size * wide * (0.45 + 0.55 * part), size * wide * 0.2 * (0.6 + 0.4 * part)];
        pen.drawImage(sprite("glow", colour), x - w / 2, y - h / 2, w, h);
      }
    }, { behind: true });
    for (let i = 0; i < 34; i++) {
      const after = any(0, lasts) ** 0.8;
      const [dx, dy] = [any(-0.42, 0.42) * size * (0.4 + after * 0.6), any(-5, 9)];
      this.#shape(any(0.35, 0.7), (pen, part) => {
        const wide = (5 + 15 * (i % 4 === 0)) * (0.4 + part) * 1.6;
        pen.globalAlpha = Math.min(1, part * 5) * 0.95;
        pen.drawImage(sprite("bubble", "foam"), x + dx - wide / 2, y + dy - wide * 0.55 * (0.6 + part * 0.6), wide, wide);
      }, { after, ended: () => i % 3 || this.ring({ x: x + dx, y: y + dy }, any(8, 20), { flat: 0.26, lasts: 0.5, colour: "foam", strong: 0.6 }) });
    }
  }

  /** He breaks through: a crown of water that bursts into drops, spray, and rings that run over the surface. */
  breach({ x, y }, size) {
    // The crown: a thin sheet with a ragged edge, higher in the back, that opens like a flower and tears.
    const many = 26;
    const jags = Array.from({ length: many + 1 }, (_, i) => (i % 2 ? any(0.72, 1.12) : any(0.3, 0.55)));
    jags[many] = jags[0];
    const lasts = 0.95;
    for (const behind of [true, false]) {
      this.#shape(lasts, (pen, part) => {
        const t = part;
        const high = size * 0.62 * 4 * t * (1 - t) * (behind ? 1 : 0.8);
        const [low, wide] = [size * (0.2 + 0.24 * t), size * (0.24 + 0.52 * t)]; // the ring it stands on, and its open edge
        const from = behind ? Math.PI : 0;
        const edge = [];
        for (let i = 0; i <= many / 2; i++) {
          const n = behind ? i + many / 2 : i;
          const angle = from + (i / (many / 2)) * Math.PI;
          const tall = high * jags[n % many] * (0.75 + 0.25 * Math.abs(Math.sin(angle)));
          const reach = low + (wide - low) * jags[n % many];
          edge.push({ foot: { x: x + Math.cos(angle) * low, y: y + Math.sin(angle) * low * 0.2 }, tip: { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach * 0.2 - tall } });
        }
        const thin = (1 - t) ** 0.8;
        const water = pen.createLinearGradient(0, y + low * 0.2, 0, y - high);
        water.addColorStop(0, `rgba(${COLOURS.aqua}, 0.03)`);
        water.addColorStop(0.45, `rgba(${COLOURS.aqua}, ${0.2 * thin})`);
        water.addColorStop(1, `rgba(${COLOURS.foam}, ${0.5 * thin})`);
        pen.fillStyle = water;
        pen.beginPath();
        edge.forEach(({ tip }, i) => {
          if (!i) return pen.moveTo(tip.x, tip.y);
          const last = edge[i - 1].tip;
          pen.bezierCurveTo((last.x * 2 + tip.x) / 3, last.y, (last.x + tip.x * 2) / 3, tip.y, tip.x, tip.y);
        });
        for (const { foot } of edge.toReversed()) pen.lineTo(foot.x, foot.y);
        pen.fill();
        // foam where the water closes again
        pen.globalAlpha = 0.55 * (1 - part);
        const [w, h] = [size * (0.9 + 1.7 * part), size * (0.2 + 0.26 * part)];
        pen.drawImage(sprite("glow", "foam"), x - w / 2, y - h / 2, w, h);
      }, { behind });
    }
    // The drops: most jump up steeply with him, some fly wide, and the smallest are only spray.
    for (let i = 0; i < 130; i++) {
      const side = any(-1, 1);
      const steep = Math.random();
      this.#drop({
        x: x + side * size * 0.24, y: y - any(0, size * 0.1), vx: side * any(20, 60 + 260 * steep), vy: -size * any(1.2, 5.6 - 2.6 * Math.abs(side)) * (1 - 0.35 * steep),
        floor: y + any(-size * 0.05, size * 0.12), size: Math.random() < 0.2 ? any(2.4, 4) : any(0.8, 2),
      });
    }
    this.#shape(0.8, (pen, part) => { // spray in the air
      pen.globalAlpha = 0.34 * Math.sin(Math.PI * Math.min(1, part * 1.25 + 0.15)) * (1 - part * 0.6);
      const [w, h] = [size * (0.8 + 0.9 * part), size * (0.9 + 0.8 * part)];
      pen.drawImage(sprite("glow", "aqua"), x - w / 2, y - h * 0.82, w, h);
    }, { behind: true });
    for (const [after, reach, strong] of [[0, 0.8, 0.7], [0.14, 1.3, 0.5], [0.34, 1.9, 0.34], [0.62, 2.5, 0.2]]) this.ring({ x, y }, size * reach, { flat: 0.2, lasts: 1.7, colour: "foam", strong, after });
  }

  /** Drops that jump out of the water and fall back. */
  splash({ x, y }, strength = 1, wide = 26) {
    for (let i = 0; i < 26 * strength; i++) {
      const side = any(-1, 1);
      this.#drop({ x: x + side * wide, y, vx: side * any(30, 210) * Math.min(1.4, strength), vy: -any(120, 400) * Math.min(1.35, 0.5 + strength / 3), floor: y + any(-3, 9) });
    }
  }

  /** Water that runs off him, or flies off when he shakes himself. */
  drip({ x, y, size }, floor, { count = 1, thrown = 0 } = {}) {
    for (let i = 0; i < count; i++) {
      const [wing, angle] = [any(-1, 1), any(0, TAU)];
      const from = y + size * (0.02 + 0.16 * (1 - Math.abs(wing))) - (thrown ? size * 0.12 : 0);
      if (from > floor) continue; // that part of him is still under water
      this.#drop({
        x: x + wing * size * 0.32, y: from, vx: thrown * Math.cos(angle) * any(0.4, 1), vy: thrown * Math.sin(angle) * any(0.3, 0.8) - thrown * 0.2,
        floor: floor + any(-4, 12), size: any(1.1, 2.4),
      });
    }
  }

  #drop(drop) {
    this.#spark({ kind: "drop", fall: 900, drag: 0.25, lasts: 2.4, size: any(1.2, 3.4), glow: pick(["foam", "foam", "aqua"]), ...drop });
  }

  // ---------- Big moments ----------

  /** A folded letter of light that flies off. Answers when it is gone. */
  letter(from, to, lasts = 1.5) {
    const bend = { x: from.x + (to.x - from.x) * 0.25, y: Math.min(from.y, to.y) - 90 };
    const at = (t) => ({ x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * bend.x + t * t * to.x, y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * bend.y + t * t * to.y });
    return new Promise((resolve) => {
      if (!this.#allowed()) return resolve();
      this.#shape(lasts, (pen, part) => {
        const t = part * part * (2.2 - 1.2 * part);
        const [here, next] = [at(t), at(Math.min(1, t + 0.02))];
        const wide = 34 * (1 - 0.45 * t);
        pen.globalAlpha = Math.min(1, part * 8) * 0.55;
        pen.drawImage(sprite("glow", "violet"), here.x - wide * 1.6, here.y - wide * 1.6, wide * 3.2, wide * 3.2);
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
        for (let i = 0; i < 3; i++) this.#mote({ x: here.x + any(-8, 8), y: here.y + any(-8, 8), vx: any(-24, 24), vy: any(-10, 40), lasts: any(0.4, 1) });
      }, { ended: () => {
        this.ring(to, 70);
        this.burst(to, 30, 0.7);
        resolve();
      } });
    });
  }

  /** The stars that circle above his head while he thinks. */
  ponder(thinks) {
    this.#thinks = thinks;
    this.#wake();
  }

  // ---------- Drawing ----------

  #spark(spark) {
    if (!this.#allowed() || this.#sparks.length >= MOST) return;
    this.#sparks.push({ age: 0, vx: 0, vy: 0, drag: 1.4, fall: 0, turn: Math.random() * 6, ...spark });
    this.#wake();
  }

  #shape(lasts, draw, { behind = false, after = 0, ended = () => {} } = {}) {
    if (!this.#allowed()) return ended();
    this.#shapes.push({ age: -after, lasts, draw, behind, ended });
    this.#wake();
  }

  #wake() {
    if (this.#frame || !this.#allowed()) return;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#step);
  }

  /** The canvases follow the window, also while something is drawn on them. */
  #fit() {
    const detail = Math.min(devicePixelRatio, 1.5);
    const [width, height] = [Math.round(innerWidth * detail), Math.round(innerHeight * detail)];
    for (const pen of this.#pens) {
      const { canvas } = pen;
      if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
      pen.setTransform(detail, 0, 0, detail, 0, 0);
      pen.globalAlpha = 1;
      pen.clearRect(0, 0, innerWidth, innerHeight);
      pen.globalCompositeOperation = "lighter";
    }
  }

  #step = (now) => {
    if (!this.#allowed()) return this.#stop(); // the device asks for less motion: what is already in the air goes at once
    const seconds = Math.min(Math.max(now - this.#last, 0) / 1000, 0.05);
    this.#last = now;
    this.#fit();
    const [behind, front] = this.#pens;
    const him = this.#where();

    if (!this.#still) this.#ambience(him, seconds);
    this.#ribbon(behind, now / 1000, seconds);
    this.#move(seconds);

    const done = [];
    for (const shape of this.#shapes) {
      shape.age += seconds;
      const pen = shape.behind ? behind : front;
      if (shape.age >= shape.lasts) done.push(shape);
      else if (shape.age > 0) shape.draw(pen, shape.age / shape.lasts);
      pen.globalAlpha = 1;
    }
    this.#shapes = this.#shapes.filter((shape) => !done.includes(shape));
    for (const { ended } of done) ended();

    this.#thinking += ((this.#thinks ? 1 : 0) - this.#thinking) * (1 - Math.exp(-seconds * 6));
    if (this.#thinking > 0.01) this.#think(front, him, now / 1000, seconds);

    const busy = this.#sparks.length || this.#shapes.length || this.#path.length || this.#thinking > 0.01;
    if (busy || !this.#still) this.#frame = requestAnimationFrame(this.#step);
    else {
      this.#frame = 0;
      this.#fit();
    }
  };

  #stop() {
    const shapes = this.#shapes;
    this.#sparks = [];
    this.#shapes = [];
    this.#path = [];
    this.#thinking = 0;
    this.#frame = 0;
    this.#fit();
    for (const { ended } of shapes) ended(); // whoever waits for one goes on
  }

  #move(seconds) {
    const [behind, front] = this.#pens;
    const landed = [];
    for (const spark of this.#sparks) {
      spark.age += seconds;
      const slower = Math.exp(-spark.drag * seconds);
      spark.vx *= slower;
      spark.vy = spark.vy * slower + spark.fall * seconds;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      const left = 1 - spark.age / spark.lasts;
      if (left <= 0) continue;
      const pen = spark.behind ? behind : front;
      if (spark.kind === "drop") {
        if (spark.vy > 0 && spark.y > spark.floor) {
          spark.age = spark.lasts;
          landed.push(spark);
          continue;
        }
        const long = clamp(Math.hypot(spark.vx, spark.vy) * 0.022, 0.5, 15); // a fast drop is a streak
        const turn = Math.atan2(spark.vy, spark.vx);
        pen.globalAlpha = 0.9;
        pen.strokeStyle = `rgb(${COLOURS[spark.glow]})`;
        pen.lineCap = "round";
        pen.lineWidth = spark.size;
        pen.beginPath();
        pen.moveTo(spark.x, spark.y);
        pen.lineTo(spark.x - Math.cos(turn) * long, spark.y - Math.sin(turn) * long);
        pen.stroke();
        continue;
      }
      const size = spark.size * (0.4 + 0.6 * left);
      pen.globalAlpha = left * (0.7 + 0.3 * Math.sin(spark.age * 22 + spark.turn));
      pen.drawImage(sprite(spark.kind, spark.glow), spark.x - size / 2, spark.y - size / 2, size, size);
    }
    this.#sparks = this.#sparks.filter(({ age, lasts }) => age < lasts);
    for (const { x, y, size } of landed) if (Math.random() < 0.5) this.ring({ x, y }, any(5, 9) * size, { flat: 0.24, lasts: 0.55, colour: "foam", strong: 0.55 });
  }

  /** What is around him while he hovers: next to nothing, so nobody is kept from reading. */
  #ambience({ x, y, size }, seconds) {
    this.#sinceIdle += seconds;
    if (this.#sinceIdle < PAUSE) return;
    this.#sinceIdle = 0;
    const angle = any(0, TAU);
    this.#mote({ x: x + Math.cos(angle) * size * any(0.25, 0.5), y: y + Math.sin(angle) * size * any(0.18, 0.4), vx: any(-7, 7), vy: any(-7, 7), behind: true });
  }

  /** The two bands he leaves behind him in the air, woven around each other: soft light with a thin bright line in it. */
  #ribbon(pen, time, seconds) {
    for (const point of this.#path) point.age += seconds;
    this.#path = this.#path.filter(({ age }) => age < RIBBON.lasts);
    const path = this.#path;
    if (path.length < 3) return;
    const sides = path.map((_, i) => { // which way is sideways, at every point
      const [before, after] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
      const long = Math.hypot(after.x - before.x, after.y - before.y) || 1;
      return { x: -(after.y - before.y) / long, y: (after.x - before.x) / long };
    });
    const swings = sides.map((_, i) => { // the same, but calm: in a sharp turn the bands come together instead of bending into corners
      const around = sides.slice(Math.max(0, i - 7), i + 8);
      return { x: around.reduce((sum, { x }) => sum + x, 0) / around.length, y: around.reduce((sum, { y }) => sum + y, 0) / around.length };
    });
    for (const twin of [0, 1]) {
      const line = path.map((point, i) => {
        const [side, swing] = [sides[i], swings[i]];
        const left = 1 - point.age / RIBBON.lasts;
        const weave = RIBBON.weave * point.size * Math.sin(point.age * 7 + i * 0.05 + time * 2 + twin * Math.PI) * (1.4 - left);
        return { x: point.x + swing.x * weave, y: point.y + swing.y * weave, side, left: left * point.strong, wide: point.size * RIBBON.wide };
      });
      line.forEach((point, i) => {
        const wide = point.wide * (0.35 + 0.65 * point.left) * 1.6;
        for (let k = 0; k < 2; k++) { // points lie too far apart for a smooth band in a fast flight
          const next = line[Math.min(line.length - 1, i + 1)];
          const [x, y] = [point.x + ((next.x - point.x) * k) / 2, point.y + ((next.y - point.y) * k) / 2];
          pen.globalAlpha = clamp(point.left * 0.12, 0, 1);
          pen.drawImage(sprite("glow", RIBBON.colours[(twin + (point.left > 0.55 ? 1 : 0)) % 2]), x - wide / 2, y - wide / 2, wide, wide);
        }
      });
      pen.globalAlpha = 0.5;
      pen.fillStyle = `rgb(${COLOURS[RIBBON.colours[twin]]})`;
      pen.beginPath();
      const thin = ({ wide, left }) => Math.max(0, wide * left) * 0.07;
      for (const [side, edge] of [[1, line], [-1, line.toReversed()]]) { // there and back, in curves from middle to middle
        const at = edge.map((point) => ({ x: point.x + side * point.side.x * thin(point), y: point.y + side * point.side.y * thin(point) }));
        pen.lineTo(at[0].x, at[0].y);
        for (let i = 1; i < at.length - 1; i++) pen.quadraticCurveTo(at[i].x, at[i].y, (at[i].x + at[i + 1].x) / 2, (at[i].y + at[i + 1].y) / 2);
        pen.lineTo(at.at(-1).x, at.at(-1).y);
      }
      pen.fill();
      pen.globalAlpha = 1;
    }
  }

  #think(pen, { x, y, size }, time, seconds) {
    const stars = ["honey", "violet", "white", "rose", "violet"];
    for (const [i, colour] of stars.entries()) {
      const angle = time * 2.4 + (i * TAU) / stars.length;
      const near = 1 + 0.35 * Math.sin(angle); // in front of him they are larger
      const wide = 24 * near;
      const [px, py] = [x + Math.cos(angle) * size * 0.36, y - size * 0.34 + Math.sin(angle) * size * 0.09];
      pen.globalAlpha = this.#thinking * Math.min(1, near) * 0.95;
      pen.drawImage(sprite("star", colour), px - wide / 2, py - wide / 2, wide, wide);
      if (Math.random() < seconds * 5) this.#mote({ x: px, y: py, vy: 14, size: any(5, 11), lasts: 0.6 });
    }
  }
}

// Moves Ezeekiel over the page: he speeds up, leans into his flight, and slows down before he arrives.

const PULL = 3.4; // how eagerly he flies to his goal
const FASTEST = 1500; // pixels a second
const BRISK = 700; // the speed at which he leans all the way
const CURVE = 1.5; // how wide the bow is that he flies over a longer way
const STEP = 0.016; // seconds; a slow device shows fewer pictures of the same flight

export class Flight {
  #element;
  #moved;
  #at = { x: 0, y: 0 };
  #speed = { x: 0, y: 0 };
  #goal = { x: 0, y: 0 };
  #pull = PULL;
  #frame = 0;
  #last = 0;
  #planned = false; // whether he follows a path instead of flying to a goal
  #arrived = () => {};

  /** `moved` hears where he is and how fast he goes, from -1 to 1 to the right and up. */
  constructor(element, moved) {
    this.#element = element;
    this.#moved = moved;
  }

  get at() {
    return { ...this.#at };
  }

  get goal() {
    return { ...this.#goal };
  }

  /** Puts him somewhere at once. */
  put({ x, y }) {
    this.#at = { x, y };
    this.#goal = { x, y };
    this.#speed = { x: 0, y: 0 };
    this.#show();
    this.#finish(true);
  }

  /** Flies him somewhere. Answers true on arrival, or false when he got another goal on the way. */
  to({ x, y }, { hurry = 1 } = {}) {
    this.#arrived(false);
    this.#goal = { x, y };
    this.#pull = PULL * hurry;
    if (this.#planned) { // he leaves the path, but keeps his speed
      cancelAnimationFrame(this.#frame);
      this.#planned = false;
      this.#last = performance.now();
      this.#frame = requestAnimationFrame(this.#step);
    } else if (!this.#frame) {
      const way = { x: x - this.#at.x, y: y - this.#at.y };
      const far = Math.hypot(way.x, way.y);
      if (far > 160) { // from a standstill he sets off to the side, upwards when he can, and curves in to his goal
        const side = way.x > 0 ? 1 : -1;
        const push = Math.min(far * CURVE, 820) / far;
        this.#speed = { x: way.y * side * push, y: -way.x * side * push };
      }
      this.#last = performance.now();
      this.#frame = requestAnimationFrame(this.#step);
    }
    return new Promise((resolve) => { this.#arrived = resolve; });
  }

  /** Takes him along a path in so many seconds: `path` answers the place for every part of the way, from 0 to 1. */
  along(path, lasts) {
    this.#arrived(false);
    cancelAnimationFrame(this.#frame);
    this.#planned = true;
    this.#goal = path(1);
    this.#last = performance.now();
    const began = this.#last;
    const next = (now) => {
      const part = Math.min(1, Math.max(0, now - began) / 1000 / lasts);
      const seconds = Math.max(0.004, (now - this.#last) / 1000);
      const { x, y } = path(part);
      if (now > this.#last) this.#speed = { x: (x - this.#at.x) / seconds, y: (y - this.#at.y) / seconds };
      this.#last = now;
      this.#at = { x, y };
      this.#show();
      if (part === 1) return this.#finish(true);
      this.#frame = requestAnimationFrame(next);
      this.#moved(this.at, { x: this.#speed.x / BRISK, y: -this.#speed.y / BRISK });
    };
    this.#frame = requestAnimationFrame(next);
    return new Promise((resolve) => { this.#arrived = resolve; });
  }

  /** A loop in the air that ends where it began. It lies above him, to the right (`way` 1) or to the left (-1). */
  loop(radius, { way = 1, lasts = 1.5 } = {}) {
    const from = this.at;
    return this.along((part) => {
      const angle = Math.PI / 4 + 2 * Math.PI * part * part * (3 - 2 * part);
      return { x: from.x + way * radius * (Math.SQRT1_2 - Math.cos(angle)), y: from.y - radius * (Math.SQRT1_2 - Math.sin(angle)) };
    }, lasts);
  }

  #show() {
    this.#element.style.transform = `translate3d(${this.#at.x.toFixed(1)}px, ${this.#at.y.toFixed(1)}px, 0)`;
  }

  #finish(there) {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#planned = false;
    this.#speed = { x: 0, y: 0 };
    this.#moved(this.at, { x: 0, y: 0 });
    this.#arrived(there);
  }

  #move(seconds) {
    for (const axis of ["x", "y"]) {
      const force = (this.#goal[axis] - this.#at[axis]) * this.#pull ** 2 - this.#speed[axis] * 2 * this.#pull; // a spring that never overshoots
      this.#speed[axis] += force * seconds;
    }
    const brake = Math.min(1, FASTEST / (Math.hypot(this.#speed.x, this.#speed.y) || 1));
    for (const axis of ["x", "y"]) {
      this.#speed[axis] *= brake;
      this.#at[axis] += this.#speed[axis] * seconds;
    }
  }

  #step = (now) => {
    let left = Math.min(Math.max(now - this.#last, 0) / 1000, 0.25);
    this.#last = now;
    for (; left > 0; left -= STEP) this.#move(Math.min(left, STEP));
    this.#show();

    const distance = Math.hypot(this.#goal.x - this.#at.x, this.#goal.y - this.#at.y);
    if (distance < 1 && Math.hypot(this.#speed.x, this.#speed.y) < 12) return this.#finish(true);
    this.#frame = requestAnimationFrame(this.#step);
    this.#moved(this.at, { x: this.#speed.x / BRISK, y: -this.#speed.y / BRISK });
  };
}

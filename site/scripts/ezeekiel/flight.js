// Moves Ezeekiel over the page: he speeds up, leans into his flight, and slows down before he arrives.

const PULL = 3.4; // how eagerly he flies to his goal
const FASTEST = 1500; // pixels a second
const BRISK = 700; // the speed at which he leans all the way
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
    if (!this.#frame) {
      this.#last = performance.now();
      this.#frame = requestAnimationFrame(this.#step);
    }
    return new Promise((resolve) => { this.#arrived = resolve; });
  }

  #show() {
    this.#element.style.transform = `translate3d(${this.#at.x.toFixed(1)}px, ${this.#at.y.toFixed(1)}px, 0)`;
  }

  #finish(there) {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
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

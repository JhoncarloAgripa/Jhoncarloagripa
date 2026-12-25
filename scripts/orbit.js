// Stands the courses in a ring the visitor turns: swipe, drag, the arrows, the arrow keys or a sideways swipe on a
// trackpad brings the next badge to the front, and a click on it or Enter opens its proof. Without this file the
// courses are a row that scrolls sideways
// (styles/page.css), and on paper they stay in their groups by provider (styles/print.css).

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

/** The address after the #, decoded; one that can't be decoded, like #100%, is taken as it is. */
const address = () => {
  try {
    return decodeURIComponent(location.hash);
  } catch {
    return location.hash;
  }
};

/** A position on a ring of n places, counted the short way round from the front: from -n/2 up to n/2. */
export const wrap = (p, n) => p - n * Math.floor((p + n / 2) / n); // whole turns only, so a near position comes back exact

/** How far from the centre the badges stand: just enough that neighbours don't touch, and a little more. */
export const ringRadius = (width, n) => width / 2 / Math.tan(Math.PI / n) + width * 0.14;

/** How wide the badge in front is, for a ring this wide: half of a phone, then 200 pixels, then a fifth of a wide
 *  screen up to 240. On a ring narrower than 350 pixels (a phone narrower than 390) it shrinks only half as fast as the
 *  ring, so the smallest phones still show it larger than a badge in the list was. It grows with the room and never jumps. */
export const badgeWidth = (stage) => Math.min(Math.max(stage * 0.5, stage * 0.25 + 87.5), Math.max(stage * 0.19, 200), 240);

/** The badge a released drag comes to rest on: a flick (badges per millisecond) carries on, at most three badges. */
export const settle = (pos, velocity) => Math.round(pos + clamp(velocity * 240, -3, 3));

const GLIDE = 75; // milliseconds: the ring covers 63% of the way left in this time, so one badge comes to rest in 0.41 s
const REST = 0.004; // of a badge, about a pixel: close enough to stop
const THRESHOLD = 6; // pixels a pointer moves sideways before it turns the ring rather than clicks
const NOTCH = 40; // of a sideways wheel or trackpad swipe, for one badge
const WHEEL_PAUSE = 180; // milliseconds between two badges turned by the wheel

export class Orbit {
  pos = 0; // the place in front, counted in badges; whole numbers are at rest
  target = 0; // the place it is gliding to
  front = -1;
  frame = 0;

  constructor(root, calm) {
    const ledger = root.closest(".orbit-ledger");
    this.root = root;
    this.list = root.querySelector(".orbit-list");
    this.items = [...this.list.children];
    this.n = this.items.length;
    this.caption = ledger.querySelector(".orbit-caption");
    this.controls = ledger.querySelector(".orbit-controls");
    this.less = calm; // the visitor's wish for less motion (scripts/motion.js)

    // The stage holds the perspective and fades the sides, so the ring itself can show the focus (styles/page.css).
    this.stage = document.createElement("div");
    this.stage.className = "orbit-stage";
    this.floors = [0, 1].map(() => Object.assign(document.createElement("div"), { className: "orbit-floor" }));
    this.list.before(this.stage);
    this.stage.append(...this.floors, this.list);
    for (const link of this.list.querySelectorAll("a")) link.tabIndex = -1; // the caption has the one in front
    for (const picture of this.list.querySelectorAll("img")) picture.draggable = false;

    root.tabIndex = 0;
    root.setAttribute("role", "group");
    root.setAttribute("aria-roledescription", "carousel");
    root.classList.add("is-ring");
    this.caption.hidden = this.controls.hidden = false;

    this.listen();
    new ResizeObserver(() => this.measure()).observe(root);
    this.fromAddress();
    addEventListener("hashchange", () => this.fromAddress());
  }

  /** Sizes the ring to the room it has. */
  measure() {
    const width = this.root.clientWidth;
    if (!width) return;
    const cw = badgeWidth(width);
    const ch = (cw * 491) / 720;
    const radius = ringRadius(cw, this.n);
    const height = ch * 1.55 + radius * 0.3 + 40;
    const cy = height * 0.42;
    this.size = { cw, radius };
    for (const [name, value] of [["--cw", cw], ["--ch", ch], ["--cy", cy], ["--persp", radius * 2.5]]) this.root.style.setProperty(name, `${value}px`);
    this.stage.style.height = `${height}px`;
    const scene = `translateZ(${-radius}px) rotateX(-9deg)`;
    this.list.style.transform = scene;
    this.floors.forEach((floor, k) => {
      const r = radius * (k ? 0.82 : 1.06);
      Object.assign(floor.style, { width: `${2 * r}px`, height: `${2 * r}px`, left: `calc(50% - ${r}px)`, top: `${cy - r}px`, transform: `${scene} translateY(${ch * 0.62}px) rotateX(90deg)` });
    });
    this.place();
  }

  /** Stands each badge in its place around the ring: the ones turned away are darker. */
  place() {
    if (!this.size) return;
    this.items.forEach((item, i) => {
      const angle = (wrap(i - this.pos, this.n) * 360) / this.n;
      const facing = Math.cos((angle * Math.PI) / 180);
      item.style.transform = `rotateY(${angle}deg) translateZ(${this.size.radius}px)`;
      item.style.filter = `brightness(${0.2 + 0.8 * Math.max(facing, 0) ** 1.6})`;
      item.style.opacity = facing < -0.15 ? "0.5" : "1";
    });
    this.tell();
  }

  /** The course at a place on the ring. */
  at(p) {
    return ((Math.round(p) % this.n) + this.n) % this.n;
  }

  /** Says which course is in front: in the caption, the count and the line under it. */
  tell() {
    const i = this.at(this.pos);
    if (i === this.front) return;
    this.items[this.front]?.removeAttribute("data-tour-keep");
    this.front = i;
    const item = this.items[i];
    item.setAttribute("data-tour-keep", ""); // Ezeekiel keeps the badge in front in view while he talks about the courses
    const link = item.querySelector("a");
    const title = item.querySelector("h4").textContent;
    const shown = this.caption.querySelector(".link");
    this.caption.querySelector(".when").replaceChildren(...item.querySelector(".when").cloneNode(true).childNodes);
    this.caption.querySelector(".orbit-title").textContent = title;
    shown.href = link.getAttribute("href");
    shown.textContent = link.textContent;
    shown.setAttribute("aria-label", link.getAttribute("aria-label"));
    this.controls.querySelector(".orbit-count").textContent = `${i + 1} of ${this.n}`;
    Object.assign(this.controls.querySelector(".orbit-progress i").style, { left: `${(i / this.n) * 100}%`, width: `${100 / this.n}%` });
    this.root.setAttribute("aria-label", `Courses, ${i + 1} of ${this.n}: ${title}`);
    this.mark();
    // From now on screen readers hear the course that comes to the front; the first one, filled in as the page opens, not.
    this.caption.setAttribute("aria-live", "polite");
    this.caption.setAttribute("aria-atomic", "true");
  }

  /** The course the address names is in Lamp Green while it is in front, as it is in the row without this file. */
  mark() {
    const named = this.front >= 0 && address() === `#${this.items[this.front].id}`;
    this.caption.querySelector(".orbit-title").classList.toggle("is-here", named);
  }

  /** Glides to the target, a frame at a time, unless a finger or the mouse holds the ring. */
  glide(now) {
    this.frame = 0;
    const passed = Math.min(now - (this.then ?? now), 500); // after a hidden tab, no leap
    this.then = now;
    if (!this.press?.dragging) {
      this.pos = this.less.matches ? this.target : this.pos + (this.target - this.pos) * (1 - Math.exp(-passed / GLIDE));
      if (Math.abs(this.target - this.pos) < REST) this.pos = this.target;
    }
    this.place();
    if (this.press?.dragging || this.pos !== this.target) this.wake();
    else this.then = undefined;
  }

  wake() {
    this.frame ||= requestAnimationFrame((now) => this.glide(now));
  }

  /** Turns to a place on the ring; at once means without the glide. */
  go(target, atOnce = false) {
    this.target = target;
    if (atOnce) this.pos = target;
    this.wake();
  }

  turn(by) {
    this.go(Math.round(this.target) + by);
  }

  /** Turns to a course the short way round. */
  show(i, atOnce = false) {
    const from = Math.round(this.target);
    this.go(from + wrap(i - from, this.n), atOnce);
  }

  fromAddress() {
    const i = this.items.findIndex(({ id }) => `#${id}` === address());
    if (i >= 0) this.show(i, true);
    this.mark(); // the course in front may be the one named, or no longer
  }

  listen() {
    const { root, stage } = this;
    this.controls.querySelector(".orbit-prev").addEventListener("click", () => this.turn(-1));
    this.controls.querySelector(".orbit-next").addEventListener("click", () => this.turn(1));

    root.addEventListener("keydown", (event) => {
      if (event.target !== root || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") this.turn(event.key === "ArrowLeft" ? -1 : 1);
      else if (event.key === "Home" || event.key === "End") this.show(event.key === "Home" ? 0 : this.n - 1);
      else if (event.key === "Enter") this.items[this.at(this.target)].querySelector("a").click(); // the proof of the one coming to the front
      else return;
      event.preventDefault();
    });

    // A drag turns the ring with the pointer; up and down is left to the page (touch-action in styles/page.css).
    stage.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      this.dragged = false;
      this.press = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
    });
    stage.addEventListener("pointermove", (event) => {
      const press = this.press;
      if (!press || event.pointerId !== press.id) return;
      const dx = event.clientX - press.x;
      if (!press.dragging) {
        if (!event.buttons) this.press = null; // let go somewhere else: a hover never turns the ring
        if (!event.buttons || Math.abs(dx) < THRESHOLD || Math.abs(dx) <= Math.abs(event.clientY - press.y)) return;
        Object.assign(press, { dragging: true, x: event.clientX, start: this.pos, lastX: event.clientX, at: event.timeStamp, velocity: 0 });
        stage.setPointerCapture(event.pointerId);
        root.classList.add("dragging");
        this.wake();
        return;
      }
      const badge = this.size.cw * 0.9;
      const passed = Math.max(event.timeStamp - press.at, 1);
      press.velocity = press.velocity * 0.75 + (-(event.clientX - press.lastX) / badge / passed) * 0.25;
      Object.assign(press, { lastX: event.clientX, at: event.timeStamp });
      this.pos = press.start - dx / badge;
    });
    const release = (event) => {
      const press = this.press;
      if (!press || event.pointerId !== press.id) return;
      this.press = null;
      if (!press.dragging) return;
      root.classList.remove("dragging");
      this.dragged = true; // so the click that ends a drag opens nothing
      this.go(settle(this.pos, event.timeStamp - press.at > 80 ? 0 : press.velocity)); // a pointer that stopped first doesn't flick
    };
    stage.addEventListener("pointerup", release);
    stage.addEventListener("pointercancel", release);

    // The badge in front opens its proof, like the link under it; any other badge turns to the front.
    stage.addEventListener("click", (event) => {
      if (this.dragged || event.target.closest("a")) return;
      const item = event.target.closest(".orbit-list > li");
      if (!item) return;
      const i = this.items.indexOf(item);
      if (Math.abs(wrap(i - this.pos, this.n)) < 0.5) item.querySelector("a").click();
      else this.show(i);
    });

    // A sideways swipe on a trackpad, or a sideways wheel; an ordinary wheel still scrolls the page.
    let swiped = 0;
    let turnedAt = -Infinity;
    let swipedAt = -Infinity;
    stage.addEventListener("wheel", (event) => {
      const dx = event.deltaX * (event.deltaMode === 1 ? 16 : 1);
      if (Math.abs(dx) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      if (event.timeStamp - swipedAt > 300 || Math.sign(dx) !== Math.sign(swiped)) swiped = 0; // a new swipe
      swipedAt = event.timeStamp;
      swiped += dx;
      if (Math.abs(swiped) >= NOTCH && event.timeStamp - turnedAt > WHEEL_PAUSE) {
        this.turn(Math.sign(swiped));
        swiped = 0;
        turnedAt = event.timeStamp;
      }
    }, { passive: false });
  }
}

if (globalThis.document) { // on the page; the tests use only the arithmetic
  const { calm } = await import("./motion.js");
  for (const root of document.querySelectorAll(".orbit")) new Orbit(root, calm);
}

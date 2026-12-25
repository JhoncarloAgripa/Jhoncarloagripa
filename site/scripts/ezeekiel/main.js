// Ezeekiel, Jhoncarlo's assistant, on the page. He flies in and greets once, follows along while somebody reads,
// passes the time when nothing happens, shows visitors around, and talks with them (talk.js). Everything on the page
// works without him.

import { Cloud } from "./cloud.js";
import { Effects } from "./effects.js";
import { anyEntrance, ENTRANCES } from "./entrances.js";
import { Flight } from "./flight.js";
import { Door, TURNSTILE_API, letTurnstileReload } from "./human.js";
import { stepLine } from "./lines.js";
import { Loudspeaker } from "./loudspeaker.js";
import { Sounds } from "./sounds.js";
import { BODY, clamp, inSight, PUFFS, Spots } from "./spots.js";
import { Talk } from "./talk.js";
import { Voice } from "./voice.js";
import { askedForLess, calm } from "../motion.js";

const GREETING_STAYS = 16_000; // milliseconds, unless somebody is using it
const PAUSE = [8_000, 15_000]; // between two things he does on his own
const SOON = [500, 800]; // before he comes in once more: long enough for a click on a button to do its work first
const TIRED = 45_000; // after so long without a sign of the visitor he gets sleepy,
const BEDTIME = 80_000; // and then he falls asleep
const EDGE = 16; // room around the cloud and the field

const root = document.documentElement;
const layer = document.getElementById("ezeekiel");
const { server, turnstile, contact, lines, recorded } = JSON.parse(layer.dataset.setup); // written by tools/page.mjs
const body = layer.querySelector(".body");
const button = layer.querySelector(".body button");
const form = layer.querySelector("form");
const closer = layer.querySelector(".close");
const wait = (time) => new Promise((resolve) => { setTimeout(resolve, time); });

let mode = "away"; // then "greeting", "free", "tour" or "chat"
let size = 0; // of his picture, in pixels
let view = null; // the part of the page that can be seen, also while a phone's keyboard is open
let pointer = null; // where the visitor's mouse is
let lookingAt = null; // what he looks at instead, for a moment
let lastSign = performance.now(); // of the visitor
let tired = "";  // then "sleepy" or "asleep"
let showing = null; // the part of the page he is telling about
let skimmed = null; // where he last touched the water, while he skims it
let sea = null; // how far down the water begins while he is still half in it
let near = 1; // how close he is: below 1 he is far away, and small
let typing = 0; // runs out when the visitor pauses while typing
let feelings = 0; // how many he has had
let unheard = false; // whether he came in before the browser allowed any sound
let entrances = 0; // how often he has begun to come in
let greetings = 0; // how often he has greeted
let comingIn = false;

// ---------- His body ----------

const detail = () => clamp(devicePixelRatio, 1.5, 2);
const SCRIPT = new URL("robot.js", import.meta.url).href;
const MODEL = new URL("../../assets/ezeekiel/ezeekiel.glb.gz", import.meta.url).href;
// The page names only two scripts: the robot's, and Turnstile's once he first needs his server (human.js), which may load
// its own script again when a browser kept an old copy.
const policy = globalThis.trustedTypes?.createPolicy("ezeekiel", { createScriptURL: (url) => ([SCRIPT, TURNSTILE_API].includes(url) ? url : "") });
if (turnstile) letTurnstileReload(globalThis.trustedTypes);
const door = new Door({ sitekey: turnstile, policy, place: layer.querySelector(".human") });
const send = (url, options) => door.fetch(url, options);

/** The moving Ezeekiel in a worker, where drawing him can't slow the page down. `changed` hears "awake" or "gone". */
function robotInWorker(canvas, changed) {
  const worker = new Worker(policy?.createScriptURL(SCRIPT) ?? SCRIPT, { type: "module" });
  worker.onmessage = ({ data }) => changed(data);
  worker.onerror = () => changed("gone");
  const picture = canvas.transferControlToOffscreen();
  worker.postMessage(["wake", picture, { model: MODEL, size, detail: detail() }], [picture]);
  return (...order) => worker.postMessage(order);
}

/** The same for browsers that can't draw in a worker. */
async function robotOnPage(canvas, changed) {
  const { wake } = await import("./robot.js");
  const robot = await wake(canvas, { model: MODEL, size, detail: detail() });
  canvas.addEventListener("webglcontextlost", () => changed("gone"));
  robot.run(true);
  return (name, ...order) => robot[name](...order);
}

/** Wakes the moving Ezeekiel. Until then, and wherever that is not possible, the still picture shows. */
function wakeRobot() {
  const canvas = body.querySelector("canvas");
  let order = () => {};
  const awake = new Promise((resolve) => {
    const show = (state) => {
      body.classList.toggle("alive", state === "awake");
      order("resize", size, detail()); // a chat may have opened while he woke up, and there he is larger
      if (state === "awake") order("run", !document.hidden && !calm.matches);
      resolve();
    };
    const onPage = () => {
      const fresh = canvas.cloneNode(); // the first one may already belong to the worker
      canvas.replaceWith(fresh);
      robotOnPage(fresh, show).then((tell) => {
        order = tell;
        show("awake");
      }, () => show("gone"));
    };
    if (askedForLess.matches || navigator.connection?.saveData) return resolve(); // a pause only holds him still
    let woken = false;
    try {
      order = robotInWorker(canvas, (state) => {
        if (state === "gone" && !woken) return onPage();
        woken = true;
        show(state);
      });
    } catch {
      onPage();
    }
  });
  return { awake, tell: (...given) => order(...given) };
}

function measureView() {
  const { width, height, offsetTop } = window.visualViewport ?? { width: innerWidth, height: innerHeight, offsetTop: 0 };
  view = { width: Math.min(width, root.clientWidth), height, top: offsetTop };
  const closer = mode === "chat" && view.height > 700 ? 1.38 : 1; // in a chat his face should be easy to read, where his answer has room
  const fitting = Math.round(clamp(84 + view.width * 0.075, 112, 200) * (view.height < 460 ? 0.85 : 1) * closer);
  if (fitting === size) return;
  if (size && !calm.matches) body.animate({ scale: [size / fitting, 1] }, { duration: 700, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  size = fitting;
  layer.style.setProperty("--size", `${size}px`);
  robot?.tell("resize", size, detail());
}

let robot = null;
measureView();
robot = wakeRobot();

const look = () => {
  const { x, y } = flight.at;
  const target = lookingAt ?? pointer;
  robot.tell("look", ...(target ? [(target.x - x) / 320, (y - target.y) / 320] : [0, 0]));
};

const effects = new Effects(document.querySelectorAll(".sparks"), () => !calm.matches, () => ({ ...flight.at, size: size * near }));
const speaker = new Loudspeaker(canBeHeard);
const sounds = new Sounds(speaker);
const voice = new Voice(server, (words) => robot.tell("say", words), speaker, { folder: new URL("../../assets/ezeekiel/voice/", import.meta.url), names: recorded }, send);

const flight = new Flight(layer, ({ x, y }, speed) => {
  robot.tell("fly", speed.x, speed.y);
  if (sea === null) effects.trail({ x, y }, speed, size * near);
  if (sea !== null) body.style.setProperty("--dry", `${Math.round(sea - y + size / 2)}px`);
  look();
  if (skimmed && Math.abs(x - skimmed.x) > 46) ripple({ x, y });
});
const spots = new Spots(document.querySelector("main"), document.querySelector(".site-header"));

const cloud = new Cloud(layer.querySelector(".cloud"), {
  status: layer.querySelector("[role=status]"),
  email: contact.email,
  // The places the page links to: an address of one of them in his words becomes a link too.
  places: new Set([location.hostname, ...Array.from(document.querySelectorAll("a[href^='https://']"), ({ hostname }) => hostname.replace(/^www\./, ""))]),
  calm: () => calm.matches,
  voice,
  spoke: (words) => voice.speaking || robot.tell("say", words), // while his voice speaks, it moves his mouth
});

/** He flies, or is simply there for visitors who asked for less motion. */
const go = (place, options) => {
  if (!calm.matches) {
    const far = Math.hypot(place.x - flight.at.x, place.y - flight.at.y) / view.width;
    if (far > 0.18) sounds.fly(Math.min(1, far * 1.6));
    return flight.to(place, options);
  }
  flight.put(place);
  return Promise.resolve(true);
};

// ---------- Where he goes ----------

const besideTheScreen = () => ({ x: view.width + size, y: view.top + view.height * 0.3 });
const corner = () => ({ x: view.width - size * 0.3, y: view.top + view.height - size * 0.42 });

/** Beside whoever is reading: a free place near the edge. With less motion he stays there until something is in his way. */
const restingPlace = (near = corner()) => spots.find({ view, size, near, luck: calm.matches ? 0 : undefined });

/** What his greeting leaves in view: the name, which is the first thing a visitor should read. Its letters, not its box. */
const nameInSight = () => {
  const letters = document.createRange();
  letters.selectNodeContents(document.querySelector("h1"));
  const { left, right, top, bottom } = letters.getBoundingClientRect(); // a plain box: a DOMRect's sides don't spread
  return { clear: { left, right, top, bottom } };
};

/** Speaking he needs more room: for the cloud above him and, in a chat, for the field below him. */
function speakingPlace() {
  if (mode !== "chat") {
    const near = { x: view.width * 0.8, y: view.top + view.height * 0.6 };
    const keep = { tour: () => sightOf(showing), greeting: nameInSight }[mode]?.() ?? {};
    return spots.find({ view, size, near, cloud: cloud.size, edge: 0, ...keep });
  }
  const width = form.offsetWidth || cloud.size.width;
  const middle = view.width < 700 ? view.width / 2 : view.width - Math.max(EDGE * 2, view.width * 0.03) - width / 2;
  const field = form.hidden ? 0 : form.offsetHeight + 10;
  return { x: middle, y: view.top + view.height - EDGE - field - size * BODY.below };
}

/** What a part keeps in view (data-tour-keep), measured by what is in it, as a caption is narrower than the row it stands in. */
const keptIn = (part) => [...part.querySelectorAll("[data-tour-keep]")]
  .flatMap((kept) => [...kept.children].map((inside) => inside.getBoundingClientRect()))
  .filter(({ width, height }) => width >= 2 && height >= 2);

/**
 * What the cloud must not cover of the part he is telling about: its beginning and the things the part marks to stay
 * in view (data-tour-keep), like the badge in front of the ring of courses, its caption and its arrows.
 */
function sightOf(part) {
  if (!part) return {};
  const { left, right, top, bottom } = markOf(part).getBoundingClientRect();
  const keep = keptIn(part);
  // Where nothing is marked, the beginning is the heading and a little of what follows it.
  return { clear: { left, right, top, bottom: keep.length ? bottom : top + view.height * 0.3 }, keep };
}

/** Moves him to where there is room for what he is saying. */
function arrange(options) {
  const room = mode === "chat" ? speakingPlace().y - view.top - size * BODY.above - PUFFS - EDGE : view.height * 0.6;
  layer.style.setProperty("--room", `${Math.round(room)}px`);
  const place = speakingPlace();
  cloud.hangAbove(place, size, view);
  return go(place, options);
}

function setMode(next) {
  if (next === "chat" || next === "tour") unheard = false; // he is busy with the visitor, and is heard from now on
  mode = next;
  layer.dataset.mode = next;
  measureView();
  button.setAttribute("aria-expanded", String(next === "chat"));
  scheduleNext();
}

// ---------- Greeting ----------

/** Keeps something until the tab is closed. Without a value it answers what was kept. */
const memory = (name) => (value) => {
  try {
    if (value) sessionStorage.setItem(name, value);
    return sessionStorage.getItem(name);
  } catch {
    return null; // storage can be switched off
  }
};
const remember = memory("ezeekiel"); // whether he has greeted
const lastEntrance = memory("entrance");

async function greet() {
  const greeting = ++greetings;
  const goesOn = () => mode === "greeting" && greeting === greetings;
  remember("greeted"); // he asks only once in a visit
  setMode("greeting");
  cloud.say(lines.greeting, {
    buttons: [{ label: "Yes, please", act: startTour }, { label: "No, thank you", act: decline }],
  });
  voice.prepare(lines.tour.start); // recorded, so both are fetched even before any click: the first is often an answer
  voice.prepare(lines.declined);
  await arrange();
  if (!goesOn()) return;
  robot.tell("act", "bow");
  feel("happy", { lasts: 5 });
  cloud.open();
  await wait(1700);
  if (goesOn()) robot.tell("act", "wave");
  await wait(GREETING_STAYS);
  while (goesOn() && cloud.isInUse) await wait(2000);
  await saidAloud(0);
  if (goesOn()) beFree();
}

async function decline() {
  setMode("free");
  feel("happy", { lasts: 3 });
  await Promise.all([cloud.say(lines.declined), saidAloud(3500)]);
  if (mode === "free") beFree();
}

/** Time to read his words (`least`, counted from when he begins them), and for his voice to finish them. */
const saidAloud = (least) => Promise.all([wait(least), Promise.race([voice.done, wait(20_000)])]);

/** Back to hovering along. */
function beFree() {
  setMode("free");
  cloud.close();
  voice.stop();
  voice.prepare(lines.opening); // for when the visitor opens the chat
  feel("idle");
  go(restingPlace());
}

// ---------- Showing around ----------

// The tour (content/portfolio.json, ezeekiel.tour): he asks what brings the visitor here, then explains one stop
// after the other in that order, a few steps each, pointing at what he is talking about.
const stops = Array.from(document.querySelectorAll(".site-header nav a"), (link) => ({ name: link.textContent, id: link.hash.slice(1) }));
const tour = { order: stops.map(({ id }) => id), turn: 0 }; // `turn` tells an old step from the one shown now

function startTour() {
  showing = null;
  setMode("tour");
  feel("happy", { lasts: 3 });
  const turn = ++tour.turn;
  cloud.say(lines.tour.start, {
    buttons: lines.tour.interests.map((interest) => ({ label: interest.label, act: () => begin(interest, turn) })),
  });
  for (const { reply } of lines.tour.interests) voice.prepare(reply); // short, so all of them
  arrange();
}

/** The visitor has said what brings them here: he says how he will go about it, and begins. */
async function begin({ reply, order }, turn) {
  if (turn !== tour.turn) return;
  tour.order = order;
  feel("confident", { lasts: 3 });
  const said = cloud.say(reply);
  voice.prepare(lineOf(order[0], 0));
  await said;
  await saidAloud(1200);
  if (mode === "tour" && turn === tour.turn) present(order[0]);
}

/** From the chat: he explains this part of the page, and goes on with the parts after it. */
function guide(id) {
  tour.order = stops.map((stop) => stop.id).slice(Math.max(0, stops.findIndex((stop) => stop.id === id)));
  present(id);
}

/** What he says at a step of a stop: at the end of the stop, also what he asks. */
const lineOf = (id, index) => stepLine(lines.tour.stops[id], index);

/** What he points at in a part of the page: its heading, its first line, or the part itself. */
const markOf = (part) => part.querySelector("h2:not(.visually-hidden), h3") ?? part.querySelector("p") ?? part;

/** One step of a stop: he goes there, points at it, and explains it. At the end of a stop he asks the visitor. */
async function present(id, index = 0) {
  talk.leave();
  setMode("tour");
  const turn = ++tour.turn;
  const section = document.getElementById(id);
  const { steps, chat } = lines.tour.stops[id];
  const { at } = steps[index];
  const part = (at && section.querySelector(`[data-tour="${at}"]`)) || (index ? showing : section);
  const arrived = part !== showing && !partInSight(part) && bringUp(part);
  showing = part;

  const last = index === steps.length - 1;
  const next = tour.order[tour.order.indexOf(id) + 1];
  const nameOf = (stop) => stops.find(({ id: other }) => other === stop)?.name ?? stop;
  const onwards = !last ? [{ label: "Continue", act: () => present(id, index + 1) }]
    : next ? [{ label: `Next: ${nameOf(next)}`, act: () => present(next) }]
    : [{ label: "Leave a message", act: () => openChat(() => talk.write()) }, { label: "Download CV", href: contact.cv, download: contact.cv }];
  const askAbout = { label: "Ask about this", act: () => openChat(() => talk.open(chat)) };
  cloud.say(lineOf(id, index), {
    buttons: [...onwards, ...(onwards.length === 1 ? [askAbout] : []), { label: "End the tour", act: endTour }],
  });
  if (!last) voice.prepare(lineOf(id, index + 1));
  else if (next) voice.prepare(lineOf(next, 0));

  await arrived;
  if (mode !== "tour" || turn !== tour.turn) return;
  cloud.open();
  arrange(); // where he points is measured from where he is going, so he need not wait until he is there
  if (!at && index) return feel("confident", { lasts: 4 }); // he talks about himself, or goes on about the same part
  const mark = markOf(part);
  const box = mark.getBoundingClientRect();
  glanceAt(mark);
  robot.tell("act", "point", { x: box.left + Math.min(box.width, 200) / 2 - flight.goal.x, y: (flight.goal.y - box.top) / view.height });
}

async function endTour() {
  setMode("free");
  await Promise.all([cloud.say(lines.tour.end), saidAloud(3000)]);
  if (mode === "free") beFree();
}

// ---------- Chatting ----------

/** One of the feelings in ezeekiel/robot/face.js. After `lasts` seconds he is himself again. */
function feel(feeling, { lasts } = {}) {
  clearTimeout(typing); // he has something else on his mind than listening
  feelings++;
  const thinking = feeling === "thinking";
  robot.tell("feel", feeling, { lasts });
  effects.accent(feeling);
  effects.ponder(thinking);
  sounds.think(thinking);
}

const above = (part) => ({ x: flight.at.x, y: flight.at.y - size * part });

/** The moments of a conversation that he acts out. */
const MOMENTS = {
  typing() {
    robot.tell("feel", "listening");
    clearTimeout(typing);
    typing = setTimeout(() => mode === "chat" && robot.tell("feel", "idle"), 1600);
  },
  code() {
    feel("confident", { lasts: 4 });
    robot.tell("act", "send", { x: -1 });
    sounds.send();
    effects.letter(above(0.1), { x: view.width * 0.06, y: view.top + view.height * 0.12 }, 1.2);
  },
  sent() {
    feel("excited", { lasts: 2.6 });
    const now = feelings;
    sounds.send();
    effects.burst(above(0), 40);
    effects.letter(above(0.2), { x: view.width * 0.93, y: view.top + view.height * 0.12 }).then(() => {
      sounds.done();
      if (feelings === now) feel("confident", { lasts: 4 }); // unless there is something new already
    });
  },
  unclear() { // a wrong code, or an address that can't be right
    feel("confused", { lasts: 5 });
    sounds.no();
  },
  sorry() { // his own fault
    feel("embarrassed", { lasts: 6 });
    sounds.no();
  },
  pity() {
    feel("sad", { lasts: 6 });
    sounds.no();
  },
};

const talk = new Talk({
  cloud,
  form,
  lines,
  contact,
  server,
  send,
  move: {
    feel,
    show: (moment) => MOMENTS[moment](),
    guide,
    changed: () => mode === "chat" && arrange({ hurry: 1.6 }),
  },
});

/** `start` begins the conversation: by default with the usual welcome, or where it was left. */
function openChat(start = () => talk.open()) {
  wakeUp();
  appear(); // the link in the opening works before he has arrived
  setMode("chat");
  sounds.open();
  effects.ring(flight.at, size * 0.8);
  feel("happy", { lasts: 2.4 });
  start();
  arrange({ hurry: 1.3 });
  cloud.open();
  // A phone would cover half the screen with its keyboard, so there the visitor opens the field.
  if (matchMedia("(pointer: fine)").matches) talk.focus();
}

function closeChat() {
  const hadFocus = layer.contains(document.activeElement);
  sounds.close();
  beFree();
  if (hadFocus) button.focus({ preventScroll: true });
}

button.addEventListener("click", () => (mode === "chat" ? closeChat() : openChat()));
closer.addEventListener("click", closeChat);

// The two switches on the cloud. Both are off at first, so nobody is startled, and one that was switched on stays on
// until the tab is closed.
for (const [name, sense] of Object.entries({ voice, sounds })) {
  const control = layer.querySelector(`[data-sense="${name}"]`);
  const choice = memory(name);
  const press = (on) => {
    sense.switch(on);
    control.setAttribute("aria-pressed", String(on));
  };
  if (choice() === "on") press(true);
  control.addEventListener("click", () => {
    press(!sense.on);
    choice(sense.on ? "on" : "off");
    if (sense === voice && voice.on) cloud.readAloud(); // for whoever switched it on to hear it
  });
}
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && ["chat", "tour", "greeting"].includes(mode)) closeChat();
});
for (const link of document.querySelectorAll('a[href="#ezeekiel"]')) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    openChat();
  });
}

// ---------- Following along ----------

let scrolling = 0;
let lastScroll = scrollY;
let scrolledSince = 0; // since the greeting

/** How far below the top of the screen the page puts a part it scrolls to: below the menu. */
const roomAbove = (part) => (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + (parseFloat(getComputedStyle(part).scrollMarginTop) || 0);

/**
 * A part that already begins in the upper half of the screen needs no scrolling, so the visitor keeps what is above it:
 * unless what it keeps in view, like the badge in front of the ring of courses, would end below the screen.
 */
const partInSight = (part) => {
  const { top } = part.getBoundingClientRect();
  return inSight({ top, room: roomAbove(part), end: Math.max(top, ...keptIn(part).map(({ bottom }) => bottom)) }, view);
};

/**
 * Scrolls a part of the page to the top of the screen, and answers when it is there (or after 3 seconds, when the
 * visitor scrolled elsewhere). A smooth scroll can take a moment to begin, so waiting for the page to stand still is
 * not enough: he would choose his place and point before the part has arrived.
 */
function bringUp(part) {
  const goal = clamp(scrollY + part.getBoundingClientRect().top - roomAbove(part), 0, document.documentElement.scrollHeight - innerHeight);
  part.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "start" });
  const since = performance.now();
  return new Promise((resolve) => {
    const check = () => (Math.abs(scrollY - goal) < 2 || performance.now() - since > 3000 ? resolve() : requestAnimationFrame(check));
    requestAnimationFrame(check);
  });
}

function settle() {
  scrolling = 0;
  if (mode === "free" && !cloud.isOpen) go(restingPlace(flight.at));
}

function follow() {
  const moved = scrollY - lastScroll;
  lastScroll = scrollY;
  wakeUp();
  clearTimeout(scrolling);
  scrolling = setTimeout(settle, 260);
  if (mode === "greeting") {
    scrolledSince += Math.abs(moved);
    if (scrolledSince > 240 && cloud.isOpen) beFree(); // somebody who reads on has answered the question
  } else if (mode === "free" && !cloud.isOpen && !calm.matches) {
    skimmed = null;
    // He glides to the side he is on, and the page pulls him along a little.
    const { x, y } = flight.goal;
    const inset = size * (view.width < 700 ? 0.04 : 0.16);
    go({ x: x < view.width / 2 ? inset : view.width - inset, y: clamp(y - moved * 0.35, view.top + size * 0.75, view.top + view.height - size * 0.4) });
  }
}

async function glanceAt(element) {
  const box = element?.getBoundingClientRect();
  if (!box) return;
  const target = { x: box.left + Math.min(box.width, 200) / 2, y: box.top + box.height / 2 };
  lookingAt = target;
  look();
  await wait(1700);
  if (lookingAt !== target) return;
  lookingAt = null;
  look();
}

// A new section: he looks where it begins.
new MutationObserver(() => {
  const section = document.getElementById(root.dataset.reading ?? "");
  if (section && mode === "free") glanceAt(markOf(section));
}).observe(root, { attributeFilter: ["data-reading"] });

// ---------- Passing the time ----------

let nextTime = 0;
let lastDone = "";

function ripple({ x, y }) {
  skimmed = { x, y };
  sounds.drop();
  effects.splash({ x, y: y + size * BODY.below }, 0.5);
  dispatchEvent(new CustomEvent("ripple", { detail: { clientX: x, clientY: y + size * BODY.below + 6, strength: 0.7 } }));
}

const PASTIMES = {
  explore: () => go(spots.find({ view, size, edge: 0, near: { x: Math.random() * view.width, y: view.top + Math.random() * view.height } })),
  lookAround: () => {
    robot.tell("act", "lookAround");
    sounds.lookAround();
  },
  wonder: () => robot.tell("feel", "curious", { lasts: 3.4 }),
  hum: () => robot.tell("feel", "playful", { lasts: 3 }),
  stretch: () => {
    robot.tell("act", "stretch");
    sounds.stretch();
  },
  trick: () => {
    const name = Math.random() < 0.5 ? "trick" : "spin";
    robot.tell("act", name);
    sounds[name]();
  },
  loop: () => {
    sounds.fly();
    return flight.loop(Math.min(110, view.height * 0.14), { way: flight.at.x > view.width / 2 ? -1 : 1 });
  },
  async skim(waterline) {
    const water = { top: waterline - size * BODY.below + 2, bottom: waterline + size * 0.3 };
    const place = spots.find({ view, size, edge: 0, near: flight.at, within: water });
    if (!(await go(place)) || mode !== "free") return;
    ripple(place);
    const way = place.x > view.width / 2 ? -1 : 1;
    if (await go({ x: place.x + way * Math.min(260, view.width * 0.3), y: place.y }, { hurry: 0.7 })) go(restingPlace(flight.at));
    skimmed = null;
  },
};

/** How far down the water begins, when enough of it is on the screen. */
function waterlineInView() {
  if (root.classList.contains("still-water")) return null;
  const waterlines = Array.from(document.querySelectorAll(".standing"), (standing) => standing.getBoundingClientRect().bottom);
  return waterlines.find((height) => height > view.height * 0.3 && height < view.height * 0.85) ?? null;
}

/** Whether he came in without a sound and could be heard now. */
const owesSound = () => unheard && sounds.audible;

function scheduleNext() {
  clearTimeout(nextTime);
  const [least, most] = owesSound() ? SOON : PAUSE;
  const hasTime = mode === "free";
  if (hasTime && !calm.matches) nextTime = setTimeout(passTheTime, least + Math.random() * (most - least));
}

async function passTheTime() {
  scheduleNext();
  if (scrolling || tired === "asleep" || document.hidden) return;
  if (mode !== "free" || cloud.isOpen) return;
  if (owesSound()) return comeInAgain();
  const alone = performance.now() - lastSign;
  if (alone > BEDTIME) {
    tired = "asleep";
    robot.tell("act", "yawn");
    sounds.yawn();
    await wait(2900);
    if (!tired) return;
    robot.tell("feel", "asleep");
    return effects.rest(true);
  }
  if (alone > TIRED) {
    tired = "sleepy";
    return robot.tell("feel", "sleepy");
  }
  const waterline = waterlineInView();
  const possible = Object.keys(PASTIMES).filter((name) => name !== lastDone && (name !== "skim" || waterline));
  lastDone = possible[Math.floor(Math.random() * possible.length)];
  PASTIMES[lastDone](waterline);
}

/** The visitor is there. */
function wakeUp() {
  lastSign = performance.now();
  if (!tired) return;
  const startled = tired === "asleep";
  tired = "";
  effects.rest(false);
  if (startled) sounds.peek();
  feel(startled ? "surprised" : "happy", { lasts: startled ? 1 : 2 });
}

// ---------- Starting ----------

addEventListener("scroll", follow, { passive: true });
const moving = () => !document.hidden && !calm.matches;
document.addEventListener("visibilitychange", () => robot.tell("run", moving()));
calm.addEventListener("change", () => { // the visitor paused the page's motion, or let it go on
  robot.tell("run", moving());
  if (!calm.matches) return scheduleNext();
  clearTimeout(nextTime);
  const { x, y } = flight.goal;
  if (Math.hypot(x - flight.at.x, y - flight.at.y) > 1) flight.put({ x, y }); // a flight on its way ends where it was going
});
addEventListener("pointermove", ({ pointerType, clientX, clientY }) => {
  wakeUp();
  if (pointerType !== "mouse") return;
  if (!pointer) pointer = {};
  const waiting = pointer.waiting;
  Object.assign(pointer, { x: clientX, y: clientY, waiting: true });
  if (!waiting) requestAnimationFrame(() => { pointer.waiting = false; look(); });
}, { passive: true });
for (const sign of ["keydown", "pointerdown"]) addEventListener(sign, wakeUp, { passive: true });
button.addEventListener("pointerenter", ({ pointerType }) => { // a mouse on him: what could they want?
  if (pointerType !== "mouse" || mode !== "free") return;
  robot.tell("feel", "curious", { lasts: 2.5 });
  voice.prepare(lines.opening); // a click usually follows
});

function refit() {
  measureView();
  if (mode === "away") return;
  if (mode !== "free" || cloud.isOpen) arrange({ hurry: 1.6 });
  else if (!scrolling) go(restingPlace(flight.at));
}
for (const target of [window, window.visualViewport]) target?.addEventListener("resize", refit);
window.visualViewport?.addEventListener("scroll", () => mode === "chat" && refit());

/** From now on he can be seen. */
function appear() {
  layer.hidden = false;
  layer.classList.remove("away");
  effects.rest(false);
}

/** Answers once somebody looks at the page, which may have been opened in a tab behind this one. */
const someoneLooks = () => new Promise((resolve) => {
  if (document.hidden) document.addEventListener("visibilitychange", resolve, { once: true });
  else resolve();
});

/** Nobody sees him until he comes in. */
function hide() {
  layer.classList.add("away");
  effects.rest(true);
  layer.hidden = false;
}

const gone = () => mode !== "away"; // somebody was quicker and opened the chat

/** He comes in, each time in another way. */
async function comeIn() {
  const stage = {
    near(close) { // below 1 he is far away
      near = close;
      body.style.setProperty("--near", close.toFixed(3));
    },
    wade(height) { // what is below this height is under water
      sea = height;
      body.classList.toggle("wading", height !== null);
    },
    show: appear,
  };
  if (!calm.matches && !gone()) {
    const waterline = scrollY < view.height * 0.5 ? waterlineInView() : null;
    const name = anyEntrance(lastEntrance(), waterline !== null);
    lastEntrance(name);
    comingIn = true;
    for (let complete = false; !complete; ) {
      const entrance = ++entrances;
      const over = () => gone() || entrance !== entrances;
      unheard = !sounds.audible;
      await ENTRANCES[name]({
        ...stage, flight, effects, sounds, robot, size, view, waterline, gone: over,
        home: spots.find({ view, size, near: { x: view.width * 0.82, y: view.top + view.height * 0.6 }, luck: 0 }),
        stirWater: ({ x, y }, strength) => dispatchEvent(new CustomEvent("ripple", { detail: { clientX: x, clientY: y, strength } })),
      });
      complete = gone() || entrance === entrances;
      stage.near(1);
      stage.wade(null);
    }
    comingIn = false;
  } else if (!gone()) { // with less motion he is simply there, and only his bells say so
    unheard = !sounds.audible;
    sounds.here();
  }
  appear();
  stage.near(1);
  stage.wade(null);
}

/** From now on he can be heard: most browsers keep a page silent until the visitor's first click, tap or key press.
 *  Whoever missed the sounds of his entrance gets to hear them. */
function canBeHeard(event) {
  // Whoever answered him with that click, or is reading his greeting, is busy with him: he doesn't leave to come in
  // once more. His bells ring now, and a greeting that is still there he reads aloud.
  const withHim = event?.target instanceof Node && layer.contains(event.target);
  if ((calm.matches || ((withHim || mode === "greeting") && !comingIn)) && owesSound()) {
    unheard = false;
    sounds.here();
    const greeting = greetings;
    if (mode === "greeting") wait(900).then(() => mode === "greeting" && greeting === greetings && cloud.readAloud());
  }
  if (comingIn && owesSound()) { // he starts over, before he has come far
    entrances++;
    if (!layer.classList.contains("away")) effects.burst(flight.at, 22, 0.8);
    layer.classList.add("away");
    flight.put(besideTheScreen());
  }
  scheduleNext();
}

async function arrive() {
  if (gone()) return;
  hide();
  await Promise.race([robot.awake, wait(6000)]);
  await someoneLooks();
  await wait(600);
  await comeIn();
  if (gone()) return;
  if (remember() || scrollY > view.height * 0.5) return beFree();
  greet();
}

/** He flies off and comes in once more, now with sound, for a visitor who missed it. */
async function comeInAgain() {
  cloud.close();
  voice.stop();
  setMode("away");
  await go({ x: flight.at.x < view.width / 2 ? -size : view.width + size, y: flight.at.y - size * 0.4 }, { hurry: 1.3 });
  if (gone()) return;
  hide();
  await wait(400);
  await comeIn();
  if (!gone()) beFree();
}

flight.put(besideTheScreen());
if (document.readyState === "complete") arrive();
else addEventListener("load", arrive);

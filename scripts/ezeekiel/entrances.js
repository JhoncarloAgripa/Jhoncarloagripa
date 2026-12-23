// Three ways for Ezeekiel to arrive. Each one takes the stage (main.js): where he is, what moves him, and `gone`, which
// says that somebody opened the chat in the meantime, so he should stop performing.

const wait = (time) => new Promise((resolve) => { setTimeout(resolve, time); });
const mix = (a, b, part) => a + (b - a) * part;
const soft = (t) => t * t * (3 - 2 * t);
const out = (t) => 1 - (1 - t) ** 3;

/** A smooth way through all points (Catmull-Rom), at an even pace in between. */
function wayThrough(points) {
  const names = Object.keys(points[0]);
  const at = (t) => {
    const whole = Math.min(points.length - 2, Math.floor(t));
    const [a, b, c, d] = [-1, 0, 1, 2].map((step) => points[Math.max(0, Math.min(points.length - 1, whole + step))]);
    const u = t - whole;
    return Object.fromEntries(names.map((name) => [name, 0.5 * (2 * b[name] + (c[name] - a[name]) * u + (2 * a[name] - 5 * b[name] + 4 * c[name] - d[name]) * u * u + (3 * b[name] - a[name] - 3 * c[name] + d[name]) * u ** 3)]));
  };
  const steps = Array.from({ length: 121 }, (_, i) => at((i / 120) * (points.length - 1)));
  const far = [0];
  for (let i = 1; i < steps.length; i++) far.push(far[i - 1] + Math.hypot(steps[i].x - steps[i - 1].x, steps[i].y - steps[i - 1].y));
  return (part) => {
    const goal = part * far.at(-1);
    const next = Math.max(1, far.findIndex((way) => way >= goal));
    const u = (goal - far[next - 1]) / (far[next] - far[next - 1] || 1);
    return Object.fromEntries(names.map((name) => [name, mix(steps[next - 1][name], steps[next][name], u)]));
  };
}

/** He peeks over the lower edge of the screen, ducks, and leaps up to land with a bounce. */
async function popUp({ flight, effects, sounds, robot, size, view, home, gone, show }) {
  const floor = view.top + view.height;
  const x = home.x - Math.min(size * 0.9, view.width * 0.16);
  flight.put({ x, y: floor + size * 0.55 });
  show();
  robot.tell("feel", "curious");
  sounds.peek();
  await flight.along((part) => ({ x, y: mix(floor + size * 0.5, floor + size * 0.08, out(part)) }), 0.42);
  robot.tell("look", -1.1, 0.15);
  sounds.glance(false);
  await wait(520);
  if (gone()) return;
  robot.tell("look", 1.1, 0.3);
  sounds.glance();
  await wait(520);
  if (gone()) return;
  robot.tell("look", 0, 0.2);
  robot.tell("squash", -0.5);
  sounds.duck();
  await flight.along((part) => ({ x, y: mix(floor + size * 0.08, floor + size * 0.38, soft(part)) }), 0.24);
  if (gone()) return;

  robot.tell("feel", "excited");
  robot.tell("squash", 0.75);
  sounds.leap();
  effects.burst({ x, y: floor }, 22, 0.8);
  // A throw: up quickly, slower at the top, and down again. Then two bounces, each a good deal smaller.
  const from = floor + size * 0.38;
  const top = Math.max(view.top + size * 0.35, home.y - size * 0.85);
  const share = Math.sqrt(from - top) / (Math.sqrt(from - top) + Math.sqrt(home.y - top)); // of the time, on the way up
  await flight.along((part) => {
    const t = part < share ? 1 - part / share : (part - share) / (1 - share);
    return { x: mix(x, home.x, part), y: top + ((part < share ? from : home.y) - top) * t * t };
  }, 0.92);
  for (const [high, lasts, strength] of [[0.24, 0.38, 1], [0.07, 0.24, 0.5], [0, 0, 0.22]]) {
    if (gone()) return;
    robot.tell("squash", -0.62 * strength);
    effects.land({ ...home, size }, strength);
    sounds.land(strength);
    if (lasts) await flight.along((part) => ({ x: home.x, y: home.y - size * high * 4 * part * (1 - part) }), lasts);
  }
  robot.tell("feel", "happy", { lasts: 1.6 });
  sounds.here();
  await wait(650);
}

/** The sea stirs, he breaks through the surface in a crown of water, and shakes himself dry. */
async function fromTheSea({ flight, effects, sounds, robot, size, view, waterline, gone, show, wade, stirWater }) {
  const x = view.width * (view.width < 700 ? 0.7 : 0.78);
  const sea = { x, y: waterline + Math.min(70, (view.height - waterline) * 0.3) };
  flight.put({ x, y: sea.y + size * 0.62 });
  wade(sea.y);
  effects.stir(sea, size);
  sounds.bubbles();
  for (const [after, strength] of [[100, 0.35], [450, 0.5], [800, 0.7]]) setTimeout(() => gone() || stirWater(sea, strength), after);
  await wait(1080);
  if (gone()) return wade(null);

  show();
  robot.tell("feel", "excited");
  robot.tell("squash", 0.7);
  sounds.breach();
  const top = Math.max(view.top + size * 0.5, sea.y - size * 1.5);
  const place = sea.y - size * 0.95;
  setTimeout(() => {
    if (gone()) return;
    effects.breach(sea, size);
    stirWater(sea, 1);
    setTimeout(() => stirWater(sea, 0.8), 260);
  }, 90);
  const rising = flight.along((part) => ({ x, y: part < 0.62 ? mix(sea.y + size * 0.62, top, out(part / 0.62)) : mix(top, place, soft((part - 0.62) / 0.38)) }), 1.35);
  const dripping = setInterval(() => effects.drip({ ...flight.at, size }, sea.y, { count: 3 }), 55);
  await rising;
  if (gone()) clearInterval(dripping);
  wade(null);
  if (!gone()) {
    robot.tell("feel", "surprised");
    await wait(420);
  }
  if (!gone()) {
    robot.tell("act", "dry");
    sounds.shake();
    for (const after of [180, 330, 480, 630]) setTimeout(() => gone() || effects.drip({ ...flight.at, size }, sea.y, { count: 16, thrown: size * 2.1 }), after);
    await wait(1050);
    robot.tell("feel", "happy", { lasts: 1.8 });
    if (!gone()) sounds.here();
  }
  setTimeout(() => clearInterval(dripping), 500);
  await wait(gone() ? 0 : 500);
}

/** He comes from far away, crosses the screen in a wide curve, and settles where he always is. */
async function across({ flight, effects, sounds, robot, size, view, home, gone, show, near }) {
  const narrow = view.width < 700;
  const at = (x, y, close) => ({ x: view.width * x, y: view.top + view.height * y, close });
  const way = wayThrough([at(-0.14, 0.62, 0.34), at(0.12, 0.3, 0.42), at(0.4, 0.2, 0.58), at(0.58, 0.46, 0.8), at(0.76, narrow ? 0.55 : 0.66, 1.06), at(0.93, narrow ? 0.47 : 0.44, 1.16), { ...home, y: home.y - size * 0.3, close: 1.06 }, { ...home, close: 1 }]);
  const step = (part) => {
    const { close, ...place } = way(part);
    near(close);
    return place;
  };
  flight.put(step(0));
  show();
  robot.tell("feel", "excited");
  sounds.travel();
  setTimeout(() => {
    if (gone()) return;
    robot.tell("act", "trick");
    sounds.trick();
  }, 1150);
  await flight.along((part) => step(part < 0.7 ? part * 1.06 : mix(0.742, 1, out((part - 0.7) / 0.3))), 3);
  near(1);
  if (gone()) return;
  effects.land({ ...home, size }, 0.55);
  sounds.land(0.4);
  robot.tell("squash", -0.25);
  robot.tell("feel", "confident", { lasts: 1.5 });
  sounds.here();
  await wait(750);
}

export const ENTRANCES = { popUp, ocean: fromTheSea, travel: across };

/** One of them by luck, but never the same twice in a row. He can only come out of the sea where there is one. */
export function anyEntrance(last, hasWater) {
  const possible = Object.keys(ENTRANCES).filter((name) => name !== last && (name !== "ocean" || hasWater));
  return possible[Math.floor(Math.random() * possible.length)];
}

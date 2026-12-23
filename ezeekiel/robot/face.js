// Ezeekiel's face: two eyes, a mouth and two cheeks. The eyes and the mouth are the ones he always had. They are round
// meshes, so a handful of numbers can bend them into any expression, and springs carry him from one to the next.

import { Color, Float32BufferAttribute, MeshBasicMaterial, SkinnedMesh } from "three";

const RINGS = 8; // each eye, and the mouth, is a disc of eight rings
const EYE = { x: 3154, y: 18538, wide: 1042, high: 1552 };
const MOUTH = { x: 0, y: 15697, wide: 872, bow: 510, thick: 182 };
const CHEEK = { x: 4850, y: 16050, wide: 1700, high: 950 };

/* How far out his face lies at x and y. */
const surface = (x, y) => {
  const [a, b] = [(x / 1000) ** 2, (y - 18000) / 1000];
  return 10283 + 7.855 * a - 36.27 * b - 33.23 * b * b + 6.609 * a * b - 1.202 * a * a;
};
/* Further out, where his cheeks are, it turns away faster. */
const cheekSurface = (x, y) => 10220 - 14 * (x / 1000) ** 2 - 0.16 * (x / 1000) ** 4 + (y - 16200) * 0.12;
const mix = (a, b, part) => a + (b - a) * part;

/*
 * wide, high: size. x, y: where the eye sits; x is to his left for both eyes. top, low: how far the lids are open, from 0
 * to 1. slant: the upper lid falls towards the nose (above 0, determined) or away from it (below 0, sad). cheek: the
 * lower lid bows up. star: four points. arc: the smiling eye. shut: closed.
 */
const EYE_AT_REST = { wide: 1, high: 1, x: 0, y: 0, top: 1, low: 1, slant: 0, cheek: 0, star: 0, arc: 0, shut: 0 };
/* wide: size. bow: smile (1) or frown (below 0). up, down: how far the lips stand from the middle line. wave: uncertain. */
const MOUTH_AT_REST = { wide: 1, bow: 1, up: 1, down: 1, x: 0, y: 0, tilt: 0, wave: 0 };

/** What his face does for every feeling. `right` is what his right eye does differently: it is on the left for us. */
export const FACES = {
  idle: {},
  happy: { eye: { arc: 1, y: 0.04 }, mouth: { wide: 1.4, bow: 0.5, down: 4.2, y: 0.25 }, blush: 0.4, light: 0.3 },
  curious: { eye: { wide: 1.12, high: 1.14, y: 0.08 }, right: { wide: 1, high: 0.76, top: 0.82, y: -0.05 }, mouth: { wide: 0.6, bow: 0.3, up: 1.9, down: 2.4, x: 0.15 }, light: 0.2 },
  thinking: { eye: { x: 0.42, y: 0.28, high: 0.88, top: 0.74 }, right: { high: 0.8, top: 0.55 }, mouth: { wide: 0.75, bow: 0.05, tilt: 0.6, x: 0.45, y: 0.5 }, light: 0.25 },
  excited: { eye: { star: 1, wide: 1.6, high: 1.14 }, mouth: { wide: 1.6, bow: 0.32, down: 6, y: 0.7 }, blush: 0.45, light: 0.9 },
  confused: { eye: { wide: 1.1, high: 1.04, y: 0.06 }, right: { wide: 1.05, high: 0.62, top: 0.4, slant: 0.22, y: -0.06 }, mouth: { wide: 1.2, bow: 0, up: 1.05, down: 1.05, wave: 1.25, y: 0.6 } },
  surprised: { eye: { wide: 1.36, high: 1.08, y: 0.06 }, mouth: { wide: 0.6, bow: 0, up: 3.4, down: 4, y: 0.35 }, light: 0.6 },
  sad: { eye: { top: 0.45, slant: -0.62, y: -0.04 }, mouth: { wide: 1.1, bow: -0.72, up: 1.1, down: 1.1, y: 1.5 }, light: -0.35 },
  sleepy: { eye: { top: -0.08, wide: 1.08, y: -0.05 }, mouth: { wide: 0.6, bow: 0.15, up: 1, down: 1.8 }, light: -0.45 },
  playful: { eye: { wide: 1.08, high: 1.05 }, right: { arc: 1 }, mouth: { wide: 1.35, bow: 0.7, down: 3.9, tilt: 0.5, x: 0.2, y: 0.3 }, blush: 0.3, light: 0.3 },
  confident: { eye: { top: 0.56, slant: 0.4, cheek: 0.22, wide: 1.1 }, mouth: { wide: 1.35, bow: 0.55, up: 1.1, down: 1.4, tilt: 0.85, x: 0.25, y: 0.35 }, light: 0.35 },
  listening: { eye: { wide: 1.08, high: 1.07, y: 0.05 }, mouth: { wide: 1, bow: 0.85 }, light: 0.35 },
  embarrassed: { eye: { x: -0.42, y: -0.14, high: 0.8, top: 0.55, slant: -0.3, cheek: 0.25 }, mouth: { wide: 1, bow: -0.05, up: 1.05, down: 1.05, wave: 0.95, x: -0.2, y: 0.55 }, blush: 1, light: -0.1 },
  asleep: { eye: { shut: 1 }, mouth: { wide: 0.55, bow: 0.3 }, light: -0.6 },
};

/* All numbers of a face in one flat list, so one spring can move them all. */
const flat = ({ eye = {}, right = {}, mouth = {}, blush = 0, light = 0 }) => ({
  ...Object.fromEntries(Object.entries({ ...EYE_AT_REST, ...eye }).map(([name, value]) => [`l_${name}`, value])),
  ...Object.fromEntries(Object.entries({ ...EYE_AT_REST, ...eye, ...right }).map(([name, value]) => [`r_${name}`, value])),
  ...Object.fromEntries(Object.entries({ ...MOUTH_AT_REST, ...mouth }).map(([name, value]) => [`m_${name}`, value])),
  blush, light,
});
const GOALS = Object.fromEntries(Object.entries(FACES).map(([name, face]) => [name, flat(face)]));

/* Where every point of a disc lies: its ring from 0 to 1, and its angle. */
function discs(mesh, place) {
  const at = mesh.geometry.attributes.position;
  return Array.from({ length: at.count }, (_, i) => {
    const [a, b, side] = place(at.getX(i), at.getY(i));
    const ring = Math.round(Math.hypot(a, b) * RINGS) / RINGS;
    const angle = Math.atan2(b, a);
    return { a: ring * Math.cos(angle), b: ring * Math.sin(angle), ring, angle, side };
  });
}

export class Face {
  #eyes;
  #mouth;
  #cheeks;
  #eyeLight;
  #eyePoints;
  #mouthPoints;
  #arc; // the smiling and the closed eye, as they were made in Blender
  #shut;
  #now = { ...GOALS.idle };
  #speed = Object.fromEntries(Object.keys(GOALS.idle).map((name) => [name, 0]));

  /** The scale turns the numbers of the 3D file into those above. */
  constructor(eyes, mouth) {
    this.#eyes = eyes;
    this.#mouth = mouth;
    eyes.material = eyes.material.clone(); // his eyes brighten on their own
    this.#eyeLight = eyes.material.emissiveIntensity;

    const scale = this.#toUnits(eyes) && this.#toUnits(mouth);
    this.#eyePoints = discs(eyes, (x, y) => [(Math.abs(x) - EYE.x) / EYE.wide, (y - EYE.y) / EYE.high, Math.sign(x)]);
    this.#mouthPoints = discs(mouth, (x, y) => [x / MOUTH.wide, (y - MOUTH.y - MOUTH.bow * (x / MOUTH.wide) ** 2) / MOUTH.thick, 1]);
    const [left, right, happy] = eyes.geometry.morphAttributes.position;
    const base = eyes.geometry.attributes.position;
    const target = (...moves) => Float32Array.from({ length: base.count * 2 }, (_, n) => {
      const [i, axis] = [n >> 1, n % 2 ? "getY" : "getX"];
      return base[axis](i) + moves.reduce((sum, move) => sum + move[axis](i) * scale, 0);
    });
    this.#arc = target(happy);
    this.#shut = target(left, right);

    this.#cheeks = this.#makeCheeks();
    for (const mesh of [eyes, mouth, this.#cheeks]) {
      mesh.geometry.morphAttributes = {}; // from here on the shapes are worked out below
      mesh.morphTargetInfluences = undefined;
      mesh.geometry.attributes.position.usage = 35048; // drawn anew all the time
      mesh.updateMorphTargets();
    }
  }

  /* The file stores places as shares of 32767. */
  #toUnits(mesh) {
    const old = mesh.geometry.attributes.position;
    const data = new Float32Array(old.count * 3);
    for (let i = 0; i < old.count; i++) data.set([old.getX(i) * 32767, old.getY(i) * 32767, old.getZ(i) * 32767], i * 3);
    mesh.geometry.setAttribute("position", new Float32BufferAttribute(data, 3));
    mesh.bindMatrix.scale({ x: 1 / 32767, y: 1 / 32767, z: 1 / 32767 }); // and back again when it is drawn
    return 32767;
  }

  /* A blush: two soft lights on his face, which nobody sees most of the time. */
  #makeCheeks() {
    const geometry = this.#eyes.geometry.clone();
    const colours = new Float32Array(this.#eyePoints.flatMap(({ ring }) => [1, 1, 1, (0.5 + 0.5 * Math.cos(ring * Math.PI)) ** 1.2]));
    geometry.setAttribute("color", new Float32BufferAttribute(colours, 4));
    const paint = new MeshBasicMaterial({ color: new Color(1.5, 0.28, 0.34), vertexColors: true, transparent: true, depthWrite: false });
    const cheeks = new SkinnedMesh(geometry, paint);
    cheeks.bind(this.#eyes.skeleton, this.#eyes.bindMatrix);
    cheeks.frustumCulled = false;
    const at = geometry.attributes.position;
    this.#eyePoints.forEach(({ a, b, side }, i) => {
      const [x, y] = [side * (CHEEK.x + a * CHEEK.wide), CHEEK.y + b * CHEEK.high];
      at.setXYZ(i, x, y, cheekSurface(x, y));
    });
    this.#eyes.parent.add(cheeks);
    return cheeks;
  }

  /**
   * Moves on by `dt` seconds. `more` is what comes on top of the feeling: gaze (x and y), blink, talk, yawn and light,
   * each around 0 to 1.
   */
  move(dt, feeling, { gaze = { x: 0, y: 0 }, blink = 0, talk = 0, yawn = 0, light = 0 } = {}) {
    const goal = GOALS[feeling] ?? GOALS.idle;
    const [now, speed] = [this.#now, this.#speed];
    for (let left = dt; left > 0; left -= 0.016) {
      const step = Math.min(left, 0.016);
      for (const name in goal) { // a spring that swings over a little, like something alive
        speed[name] += ((goal[name] - now[name]) * 260 - speed[name] * 23) * step;
        now[name] += speed[name] * step;
      }
    }

    const at = this.#eyes.geometry.attributes.position;
    this.#eyePoints.forEach(({ a, b, ring, angle, side }, i) => {
      const eye = (name) => now[(side > 0 ? "l_" : "r_") + name];
      const star = ring * (Math.abs(Math.cos(angle)) ** 0.72 + Math.abs(Math.sin(angle)) ** 0.72) ** (-1 / 0.72);
      let [u, v] = [mix(a, star * Math.cos(angle), eye("star")), mix(b, star * Math.sin(angle), eye("star"))];
      v = Math.min(v, eye("top") + eye("slant") * u * 1 + 0.1 * (1 - u * u)); // u is 1 on the outer side
      v = Math.max(v, -eye("low") + eye("cheek") * (1 - u * u));
      const shift = { x: eye("x") + gaze.x * 0.34, y: eye("y") + gaze.y * 0.2 };
      let x = side * (EYE.x + u * EYE.wide * eye("wide"));
      let y = EYE.y + v * EYE.high * eye("high");
      const [arc, shut] = [Math.min(1.08, Math.max(0, eye("arc"))), Math.min(1, Math.max(eye("shut"), blink * (1 - eye("arc")), yawn))];
      x = mix(mix(x, this.#arc[2 * i], arc), this.#shut[2 * i], shut) + shift.x * EYE.wide;
      y = mix(mix(y, this.#arc[2 * i + 1], arc), this.#shut[2 * i + 1], shut) + shift.y * EYE.high;
      at.setXYZ(i, x, y, surface(x, y) + (ring === 1 ? -70 : 25));
    });
    at.needsUpdate = true;

    const lips = this.#mouth.geometry.attributes.position;
    const mouth = (name) => now[`m_${name}`];
    const open = Math.max(talk, yawn * 1.5);
    this.#mouthPoints.forEach(({ a, b, ring }, i) => {
      const wide = MOUTH.wide * mouth("wide") * (1 + 0.12 * open - 0.25 * yawn);
      const middle = mouth("bow") * (1 - 0.55 * open) * a * a + mouth("tilt") * 0.42 * a + mouth("wave") * 0.36 * Math.sin(a * Math.PI * 1.5);
      const thick = b > 0 ? mouth("up") + open * 0.6 : mouth("down") + open * 3.6;
      const x = wide * a + (mouth("x") + gaze.x * 0.25) * MOUTH.wide;
      const y = MOUTH.y + middle * MOUTH.bow + b * thick * MOUTH.thick + (mouth("y") + gaze.y * 0.3) * MOUTH.bow;
      lips.setXYZ(i, x, y, surface(x, y) + (ring === 1 ? -70 : 25));
    });
    lips.needsUpdate = true;

    this.#eyes.material.emissiveIntensity = this.#eyeLight * Math.max(0.2, 1 + (now.light + light) * 0.9);
    this.#cheeks.material.opacity = Math.max(0, now.blush);
    this.#cheeks.visible = now.blush > 0.01;
  }
}

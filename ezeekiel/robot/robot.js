// Ezeekiel in three dimensions: he hovers, leans into his flight, looks where the visitor points, thinks and talks.
// `npm run robot` packs this file and the parts of three.js it needs into site/scripts/ezeekiel/robot.js.
// The page runs that file in a web worker, so drawing him never makes the page stutter. The page itself moves his
// picture around (site/scripts/ezeekiel/flight.js); this file only knows how he moves in place.

import {
  AnimationMixer, Color, Group, HalfFloatType, LinearMipmapLinearFilter, LoopOnce, Mesh, MeshBasicMaterial, OrthographicCamera,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene, ShaderMaterial, Vector2, WebGLRenderer,
  WebGLRenderTarget, ACESFilmicToneMapping, DoubleSide, Euler,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const FIELD = 24; // the camera's angle of view, in degrees
const SPAN = 2.8; // how much of his world fits in the picture: his wings, with room to turn over
const MIDDLE = 1.05; // the height he turns around, and the middle of the picture
const LOOK = { turn: 0.55, tilt: 0.28 }; // how far his head follows the pointer

const ease = (now, goal, seconds, dt) => goal + (now - goal) * Math.exp(-dt / seconds);
const smooth = (x) => x * x * (3 - 2 * x);
const within = (x, low, high) => Math.max(low, Math.min(high, x));
/** Rises from 0 to 1, stays there, and goes back: the shape of a stretch or a yawn. */
const swell = (p, rise = 0.3, fall = 0.3) => smooth(within(Math.min(p / rise, (1 - p) / fall), 0, 1));

/** What he can do on his own, and how many seconds it takes. */
const ACTS = {
  wave: 0, stretch: 3, trick: 1.25, spin: 1.4, yawn: 2.8, lookAround: 3.6,
  rise: 1.5, bow: 1.7, cheer: 2, point: 2.6, send: 1.1, nod: 1, shake: 1.1,
};
const GLAD = ["trick", "spin", "rise", "bow", "cheer", "send", "nod"]; // he smiles while he does these

/* The page's four green lights, and a softer pale one, are what his paint reflects. */
function nightLights(renderer) {
  const room = new Scene();
  room.background = new Color(0.012, 0.02, 0.022);
  const lamp = (colour, power, [width, height], [x, y, z]) => {
    const panel = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: new Color(...colour).multiplyScalar(power), side: DoubleSide }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  };
  lamp([1, 0.94, 0.9], 15, [5, 2.4], [-2.5, 6, 4.5]); // the main light, high on the left
  lamp([1, 0.84, 0.78], 3.6, [6, 5], [4, 1, 7]); // fills the front
  lamp([1, 0.8, 0.72], 5, [1.2, 6], [-7, 1.5, 3]); // draws a warm edge along the left
  for (const [x, z] of [[-7, -2.5], [-4, -6], [4, -6], [7, -2]]) lamp([0.17, 0.8, 0.55], 9, [0.7, 8], [x, 1, z]);
  lamp([0.3, 0.26, 0.4], 0.8, [12, 12], [0, -6, 0]); // a little light from below
  const maker = new PMREMGenerator(renderer);
  const lights = maker.fromScene(room, 0.03).texture;
  maker.dispose();
  return lights;
}

/* Puts the picture together: Ezeekiel, and the glow around his lights. */
const composite = () =>
  new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { picture: { value: null }, size: { value: new Vector2(1, 1) } },
    vertexShader: `
      varying vec2 at;
      void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      uniform sampler2D picture;
      uniform vec2 size;
      varying vec2 at;

      vec3 soft(float level) {
        vec2 step = exp2(level) * 0.5 / size;
        return 0.25 * (textureLod(picture, at + step, level).rgb + textureLod(picture, at - step, level).rgb
          + textureLod(picture, at + vec2(step.x, -step.y), level).rgb + textureLod(picture, at + vec2(-step.x, step.y), level).rgb);
      }

      void main() {
        vec4 seen = texture(picture, at);
        vec3 glow = soft(2.5) * 0.07 + soft(4.0) * 0.09 + soft(5.5) * 0.08;
        gl_FragColor = vec4(seen.rgb + glow, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float most = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
        gl_FragColor.a = max(seen.a, most);
        // Nothing ends in a hard line: the picture fades out before its edges.
        vec2 edge = smoothstep(vec2(0.0), vec2(0.05), at) * smoothstep(vec2(0.0), vec2(0.05), 1.0 - at);
        gl_FragColor *= edge.x * edge.y;
      }
    `,
  });

async function download(address) {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`Ezeekiel's 3D file did not load (${answer.status})`);
  return new Response(answer.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/**
 * Brings Ezeekiel to life on a canvas of `size` by `size` CSS pixels, with `detail` dots for each of them.
 * Fails when the browser has no WebGL 2, so the still picture can stay.
 */
export async function wake(canvas, { model, size, detail }) {
  const [file, renderer] = await Promise.all([
    download(model).then((data) => new GLTFLoader().parseAsync(data, "")),
    new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "low-power" }),
  ]);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);

  const figure = file.scene;
  const middle = new Group(); // he turns around his middle, not around his feet
  figure.position.y = -MIDDLE;
  middle.position.y = MIDDLE;
  middle.add(figure);
  const world = new Scene();
  world.environment = nightLights(renderer);
  world.add(middle);
  figure.traverse((object) => { object.frustumCulled = false; }); // he is always in view, whatever his bones do

  // The parts have the names they got in Blender, where he was still called Velo.
  const part = (name) => figure.getObjectByName(name);
  const [eyes, mouth] = ["Velo_Eyes", "Velo_Mouth"].map(part);
  const bones = Object.fromEntries(["body", "head", "armL", "armR", "foreL", "foreR", "wingL", "wingR"].map((name) => [name, part(name)]));
  eyes.material = eyes.material.clone(); // his eyes brighten on their own
  const eyeLight = eyes.material.emissiveIntensity;

  const camera = new PerspectiveCamera(FIELD, 1, 1, 30);
  camera.position.set(0, MIDDLE, SPAN / 2 / Math.tan((FIELD * Math.PI) / 360));
  camera.updateMatrixWorld();
  const picture = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
  const sheet = composite();
  sheet.uniforms.picture.value = picture.texture;
  const flat = new Scene().add(new Mesh(new PlaneGeometry(2, 2), sheet));
  const front = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  /* Movement: the clips made in Blender carry the body, and code adds the glance, the face and the acts. */
  const mixer = new AnimationMixer(figure);
  const clip = Object.fromEntries(file.animations.map((animation) => [animation.name, mixer.clipAction(animation)]));
  clip.Wave.setLoop(LoopOnce);
  clip.Wave.clampWhenFinished = true;
  let playing = clip.Hover;
  playing.play();
  const change = (next, seconds) => {
    if (next === playing) return;
    next.reset().play();
    playing.crossFadeTo(next, seconds, false);
    playing = next;
  };
  mixer.addEventListener("finished", () => change(clip.Hover, 0.6));

  let time = 0;
  let mood = "idle"; // or "thinking", "talking", "asleep"
  let syllables = 0; // how much there is left to say
  let nextBlink = 2;
  let smileUntil = 0;
  let act = null; // { name, since, to }
  const pointer = new Vector2(); // where to look, from -1 to 1
  const glance = new Vector2();
  const speed = new Vector2(); // how fast the page moves him: 1 is a brisk flight
  const lean = new Vector2();
  const face = { happy: 0, shut: 0, mouth: 0, light: 0 };
  const pose = { ponder: 0, listen: 0 }; // how far he has taken on a pose that goes with his mood

  const turn = new Quaternion();
  const parent = new Quaternion();
  const angles = new Euler();
  /* The clips write a bone only when it changes, so what the code added is taken off again before every new frame. */
  const unturned = new Map(Object.values(bones).map((bone) => [bone, bone.quaternion.clone()]));
  /* Turns a bone as seen from the front, whatever direction its own axes have. */
  const turnBone = (bone, x, y, z) => {
    bone.parent.getWorldQuaternion(parent);
    turn.setFromEuler(angles.set(x, y, z));
    bone.quaternion.premultiply(turn.premultiply(parent.clone().invert()).multiply(parent));
    bone.updateMatrixWorld(true);
  };

  /** How far the act that is going on has come, from 0 to 1, or null when it is another one. */
  const progress = (name) => (act?.name === name ? (time - act.since) / ACTS[name] : null);
  const shape = (name, ...rest) => (act?.name === name ? swell(progress(name), ...rest) : 0);

  function moveFace(dt) {
    if (time > nextBlink + 0.28) nextBlink = time + 2.2 + Math.random() * 3.6;
    const blink = smooth(Math.max(0, 1 - Math.abs(time - nextBlink - 0.14) / 0.14));
    const [yawn, stretch] = [shape("yawn"), shape("stretch")];
    const smiling = mood === "thinking" || time < smileUntil || playing === clip.Wave || GLAD.includes(act?.name) || progress("lookAround") > 0.72;
    const tired = Math.max(yawn, stretch > 0.5 ? 1 : 0, mood === "asleep" ? 1 : 0);
    face.happy = ease(face.happy, smiling && !tired ? 1 : 0, 0.09, dt);
    face.shut = ease(face.shut, tired, mood === "asleep" ? 0.7 : 0.12, dt);
    const pulse = mood === "thinking" ? 0.8 + 0.35 * Math.sin(time * 5) : mood === "listening" ? 0.45 : mood === "asleep" ? -0.65 : 0;
    face.light = ease(face.light, pulse + 0.8 * shape("rise") + 0.6 * shape("cheer"), 0.18, dt);

    const talking = mood === "talking" && syllables > 0;
    syllables = Math.max(0, syllables - dt * 7);
    const open = talking ? 0.25 + 0.75 * Math.abs(Math.sin(time * 11) * Math.sin(time * 4.3 + 1)) : yawn > 0 ? yawn : smiling ? 0.9 : 0;
    face.mouth = ease(face.mouth, open, yawn ? 0.12 : 0.045, dt);

    eyes.morphTargetInfluences[0] = eyes.morphTargetInfluences[1] = Math.max(face.shut, smiling ? 0 : blink) * (1 - face.happy);
    eyes.morphTargetInfluences[2] = face.happy;
    eyes.material.emissiveIntensity = eyeLight * (1 + face.light * 0.9);
    mouth.morphTargetInfluences[0] = face.mouth;
  }

  function moveBody(dt) {
    for (const [bone, clean] of unturned) bone.quaternion.copy(clean);
    mixer.update(dt);
    for (const [bone, clean] of unturned) clean.copy(bone.quaternion);

    // He leans into his flight, and turns over once for a trick.
    lean.set(ease(lean.x, speed.x, 0.13, dt), ease(lean.y, speed.y, 0.13, dt));
    const [rise, cheer, bow] = ["rise", "cheer", "bow"].map((name) => shape(name, 0.25, 0.35));
    const roll = act?.name === "trick" ? -2 * Math.PI * smooth(progress("trick")) : 0;
    const turns = act?.name === "spin" ? smooth(progress("spin")) : act?.name === "rise" ? 2 * (1 - (1 - progress("rise")) ** 3)
      : act?.name === "cheer" ? smooth(within((progress("cheer") - 0.3) / 0.45, 0, 1)) : 0;
    const still = mood === "asleep" ? 0 : 1 - Math.min(1, lean.length() * 2); // he only sways while he hovers in one place
    middle.rotation.set(lean.y * 0.32 + bow * 0.34, lean.x * 0.7 + 2 * Math.PI * turns, -lean.x * 0.46 + roll + still * 0.045 * Math.sin(time * 0.9));
    const far = Math.min(1, lean.length());
    middle.scale.setScalar(1 - 0.16 * shape("trick") - 0.06 * (rise + cheer)); // his wings stay inside the picture while he turns
    middle.scale.y *= 1 + 0.05 * Math.abs(lean.y) - 0.03 * far; // a fast flight stretches him a little
    middle.position.y = MIDDLE + still * 0.022 * Math.sin(time * 1.7) + 0.12 * cheer * Math.abs(Math.sin(time * 6)) - 0.05 * bow;
    clip.Fly.timeScale = 1 + 0.9 * far; // the faster he flies, the faster his wings beat
    figure.updateWorldMatrix(true, true);

    const thinking = mood === "thinking";
    const asleep = mood === "asleep";
    const around = progress("lookAround");
    const goalX = around !== null && around < 0.72 ? Math.sin(around * 8.7) * 1.2 : asleep ? 0 : pointer.x;
    const goalY = asleep ? -1.35 + 0.12 * Math.sin(time * 1.3) : around !== null ? 0.1 : pointer.y;
    const pace = asleep ? 0.9 : 0.22;
    glance.set(ease(glance.x, goalX, pace, dt), ease(glance.y, goalY, pace, dt));
    const [yawn, stretch] = [shape("yawn"), shape("stretch")];
    pose.ponder = ease(pose.ponder, thinking ? 1 : 0, 0.2, dt);
    pose.listen = ease(pose.listen, mood === "listening" ? 1 : 0, 0.25, dt);
    const nod = shape("nod", 0.2, 0.2) * Math.sin((progress("nod") ?? 0) * 4 * Math.PI) * 0.26;
    const shake = shape("shake", 0.15, 0.2) * Math.sin((progress("shake") ?? 0) * 5 * Math.PI) * 0.5;
    turnBone(bones.body, -glance.y * 0.05 - stretch * 0.12 + pose.listen * 0.1, glance.x * 0.16, 0);
    turnBone(bones.head, -glance.y * LOOK.tilt - yawn * 0.3 - stretch * 0.2 + nod + bow * 0.35 - cheer * 0.2 - pose.ponder * 0.12,
      glance.x * LOOK.turn + shake, pose.ponder * 0.2 - pose.listen * (0.24 + 0.03 * Math.sin(time * 2)));
    // His wings are never quite still, open for a big moment, and fold back a little while he listens.
    const open = 0.05 * Math.sin(time * 2.3) * still + 0.3 * rise + 0.26 * cheer - 0.12 * bow - 0.1 * pose.listen;
    turnBone(bones.wingL, 0, 0, open);
    turnBone(bones.wingR, 0, 0, -open);
    if (rise || cheer) {
      const up = rise * 1.1 + cheer * (2.3 + 0.18 * Math.sin(time * 14));
      turnBone(bones.armL, 0, 0, up);
      turnBone(bones.armR, 0, 0, -up);
    }
    if (bow) turnBone(bones.armR, -0.9 * bow, 0.5 * bow, 0.2 * bow); // one hand to his chest
    if (pose.ponder > 0.01) { // a hand to his chin, and a finger that taps
      turnBone(bones.armR, -0.95 * pose.ponder, 0.35 * pose.ponder, 0);
      turnBone(bones.foreR, (-1.15 + 0.07 * Math.sin(time * 7)) * pose.ponder, 0, 0);
    }
    const [point, send] = [shape("point", 0.16, 0.2), shape("send", 0.2, 0.45)];
    if (point || send) {
      const side = (act.to?.x ?? 1) < 0 ? -1 : 1; // the arm on the side that he shows
      const arm = side > 0 ? bones.armL : bones.armR;
      const height = 1.45 + 0.5 * within(act.to?.y ?? 0.3, -1, 1);
      if (point) turnBone(arm, 0, 0, side * point * (height + 0.05 * Math.sin(time * 6)));
      if (send) turnBone(arm, 0, 0, side * (-0.5 * swell(Math.min(1, progress("send") / 0.35), 0.5, 0.5) + 2.3 * smooth(within((progress("send") - 0.25) / 0.25, 0, 1)) * swell(progress("send"), 0.1, 0.4)));
    }
    if (stretch) {
      for (const [arm, wing, side] of [[bones.armL, bones.wingL, 1], [bones.armR, bones.wingR, -1]]) {
        turnBone(arm, 0, 0, side * stretch * (2.35 + 0.06 * Math.sin(time * 9)));
        turnBone(wing, 0, 0, side * stretch * (0.2 + 0.05 * Math.sin(time * 9 + 1)));
      }
    }
    if (act && act.name !== "wave" && time - act.since >= ACTS[act.name]) act = null;
  }

  function step(dt) {
    time += dt;
    moveFace(dt);
    moveBody(dt);
    renderer.setRenderTarget(picture);
    renderer.clear();
    renderer.render(world, camera);
    renderer.setRenderTarget(null);
    renderer.render(flat, front);
  }

  function resize(newSize, newDetail) {
    renderer.setPixelRatio(newDetail);
    renderer.setSize(newSize, newSize, false);
    picture.setSize(Math.round(newSize * newDetail), Math.round(newSize * newDetail));
    sheet.uniforms.size.value.set(picture.width, picture.height);
    if (!frame) step(0);
  }

  let frame = 0;
  let last = 0;
  // Not every browser gives a worker the rhythm of the screen.
  const [next, stop] = globalThis.requestAnimationFrame
    ? [(draw) => requestAnimationFrame(draw), (id) => cancelAnimationFrame(id)]
    : [(draw) => setTimeout(() => draw(performance.now()), 16), (id) => clearTimeout(id)];
  const loop = (now) => {
    frame = next(loop);
    step(within((now - last) / 1000, 0, 0.05)); // a busy browser can report a time before the last one
    last = now;
  };

  resize(size, detail);

  return {
    resize,
    /** He moves only while somebody can see him. */
    run(on) {
      if (on === frame > 0) return;
      stop(frame);
      last = performance.now();
      frame = on ? next(loop) : 0;
    },
    /** Where the visitor points: x and y from -1 to 1, seen from Ezeekiel. */
    look(x, y) {
      pointer.set(within(x, -1, 1), within(y, -1, 1));
    },
    /** How fast the page moves him to the right and up. He leans that way, and beats his wings when it is far. */
    fly(x, y) {
      speed.set(within(x, -1, 1), within(y, -1, 1));
      const far = Math.hypot(x, y) > 0.45;
      if (far && playing === clip.Hover) change(clip.Fly, 0.25);
      else if (!far && playing === clip.Fly) change(clip.Hover, 0.6);
    },
    /** `to` is the direction he shows or throws in: x and y from -1 to 1, to the right and up. */
    act(name, to) {
      if (mood === "asleep") mood = "idle";
      if (name === "wave") change(clip.Wave, 0.35);
      else act = { name, since: time, to };
    },
    /** "idle", "listening", "thinking" or "asleep". Talking starts by itself with the first words. */
    feel(newMood, { glad = false } = {}) {
      if (mood === newMood && !glad) return;
      mood = newMood;
      if (mood !== "listening") act = null;
      if (glad) smileUntil = time + 2.2;
    },
    say(words) {
      mood = "talking";
      syllables = Math.min(syllables + words.length / 3, 24);
    },
    /** One exact moment instead of the running clock. The still picture is made with it. */
    pose(seconds) {
      for (let t = 0; t < seconds; t += 0.02) step(0.02);
    },
  };
}

/* In a worker the page sends [name, ...what goes with it], and hears "awake", or "gone" when there is no picture. */
if (typeof document === "undefined") {
  let robot = null;
  onmessage = async ({ data: [name, ...given] }) => {
    if (name !== "wake") return robot?.[name](...given);
    try {
      given[0].addEventListener("webglcontextlost", () => postMessage("gone")); // phones take the graphics away when memory runs low
      robot = await wake(...given);
      robot.run(true);
      postMessage("awake");
    } catch {
      postMessage("gone");
    }
  };
}

// The night sea behind the opening and Contact. Each menu link has its own light on the water: it rises when
// the link is pointed at, focused or being read. It is decoration only. Without it, styles/page.css shows a
// still picture of the same scene.
(() => {
  "use strict";

  const RINGS = 6; // rings on the water at the same time
  const BLOCKS = 6; // blocks of text on one shore, at most
  // One light for each link in the menu, in its order. They differ a little, like real ones.
  const LIGHT_AT_REST = [0.8, 0.62, 0.74, 1, 0.9];
  const LIGHT_HEIGHT = [0.83, 0.73, 0.79, 0.86, 0.88]; // as a share of the space above the waterline
  const LIGHTS = LIGHT_AT_REST.length;

  const VERTEX = `
    attribute vec2 corner;
    void main() { gl_Position = vec4(corner, 0.0, 1.0); }
  `;

  // All lengths are in CSS pixels, measured from the top left of the canvas.
  const FRAGMENT = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif

    uniform vec2 uView;          // size of the canvas
    uniform float uDetail;       // canvas pixels for each CSS pixel
    uniform float uWaterline;    // how far down the waterline is
    uniform float uTime;
    uniform float uHaze;         // 0 to 1, the soft light in the air
    uniform float uSpread;       // how wide the lights are
    uniform vec3 uFade;          // the light fades in from the top until x, and out again from y to z
    uniform vec3 uLights[${LIGHTS}];     // x, height, brightness
    uniform vec4 uRings[${RINGS}];  // x, y, age from 0 to 1, strength
    uniform vec4 uBlocks[${BLOCKS}]; // blocks of text: left, top, right, bottom
    uniform sampler2D uWords;    // the words standing on the waterline
    uniform vec4 uWordsBox;      // their left edge, width and height, and how deep their reflection reaches

    const vec3 DEEP = vec3(0.045, 0.385, 0.270);
    const vec3 GREEN = vec3(0.165, 0.780, 0.545);
    const vec3 PALE = vec3(0.760, 1.000, 0.900);
    const float TEXT_SHADE = 1.6; // enough for a contrast of 4.5 to 1 in the brightest spot

    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * 0.1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }

    float noise(vec2 p) {
      vec2 cell = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
                 mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x), f.y);
    }

    float bell(float distance, float width) {
      float d = distance / width;
      return exp(-d * d);
    }

    // A pillar of light: dim at the waterline, brightest a third of the way up or just above the words, gone at
    // its top.
    float pillar(float height, float top) {
      float peak = min(max(0.32 * top, uWordsBox.z + 62.0), 0.7 * top);
      return smoothstep(-0.12 * top, peak, height) * (1.0 - smoothstep(peak * 0.94, top, height));
    }

    // 1 behind a block of text, falling to 0 over the given distance around it.
    float behindText(vec2 p, float reach) {
      float most = 0.0;
      for (int i = 0; i < ${BLOCKS}; i++) {
        vec2 outside = max(max(uBlocks[i].xy - p, p - uBlocks[i].zw), 0.0) / reach;
        most = max(most, exp(-dot(outside, outside)));
      }
      return most;
    }

    // Many faint lights far out at sea, gathered on the right.
    float farLights(float x, float height) {
      float side = smoothstep(0.40, 0.92, x / uView.x);
      float thin = noise(vec2(x * 0.120, 3.0));
      float wide = noise(vec2(x * 0.034, 8.0));
      float top = uWaterline * mix(0.45, 0.95, noise(vec2(x * 0.05, 21.0)));
      float flicker = 0.55 + 0.9 * noise(vec2(x * 0.02, uTime * 0.14));
      return side * flicker * (thin * thin * thin * 0.75 + wide * wide * 0.30) * pillar(height, top);
    }

    // Northern lights: two curtains that sway, bright at their foot and with rays that fade upwards. They fill the dark side.
    float curtains(float x, float height) {
      float up = height / uWaterline;
      float sum = 0.0;
      for (int i = 0; i < 2; i++) {
        float k = float(i);
        float wide = x / uSpread;
        float bend = wide + 90.0 * sin(wide * 0.0052 + uTime * 0.10 + k * 2.4) + 34.0 * sin(wide * 0.0131 - uTime * 0.13 + k);
        float foot = 0.36 + 0.20 * k + 0.115 * sin(wide * (0.0058 - 0.0027 * k) + uTime * (0.085 - 0.03 * k) + k * 3.6) + 0.045 * sin(wide * 0.0149 - uTime * 0.12 + k * 4.0);
        float fold = smoothstep(0.12, 0.78, noise(vec2(bend * 0.0068 + k * 3.7, uTime * 0.07 + k * 5.0)));
        float broad = noise(vec2(bend * 0.021, uTime * 0.16 + k * 11.0));
        float fine = noise(vec2(bend * 0.088, uTime * 0.30 + k * 7.0));
        float above = up - foot;
        float reach = 2.6 + 4.0 * (1.0 - broad); // some rays are taller than others
        sum += fold * (0.25 + 0.75 * broad) * (0.55 + 0.45 * fine) * smoothstep(-0.035, 0.03, above)
          * (0.75 * exp(-max(above, 0.0) * 15.0) + 0.80 * exp(-max(above, 0.0) * reach)) * (1.0 - 0.45 * k);
      }
      return sum * mix(1.0, 0.30, smoothstep(0.42, 0.80, x / uView.x));
    }

    float stars(vec2 p) {
      vec2 cell = floor(p / 46.0);
      float kind = hash(cell + 7.0);
      if (kind < 0.42) return 0.0;
      vec2 at = (cell + 0.15 + 0.7 * vec2(hash(cell + 1.3), hash(cell + 4.1))) * 46.0;
      float large = pow(hash(cell + 2.7), 5.0);
      float twinkle = 0.62 + 0.38 * sin(uTime * (0.7 + 2.2 * hash(cell + 9.0)) + 40.0 * kind);
      return (0.42 + 1.6 * large) * twinkle * (bell(distance(p, at), 1.1 + 0.8 * large) + 0.10 * large * bell(distance(p, at), 7.0));
    }

    // A shooting star crosses the dark side every nine seconds.
    float shootingStar(vec2 p) {
      float turn = floor(uTime / 9.0);
      float t = fract(uTime / 9.0) * 9.0;
      if (t > 1.2) return 0.0;
      vec2 start = vec2((0.02 + 0.34 * hash(vec2(turn, 3.0))) * uView.x, (0.10 + 0.20 * hash(vec2(turn, 8.0))) * uWaterline);
      vec2 way = normalize(vec2(1.0, 0.22 + 0.20 * hash(vec2(turn, 5.0))));
      vec2 d = p - start - way * t * 0.36 * uView.x;
      float behind = -dot(d, way);
      return smoothstep(-2.0, 2.0, behind) * exp(-max(behind, 0.0) / 95.0) * bell(dot(d, vec2(-way.y, way.x)), 1.4) * sin(3.14159 * t / 1.2);
    }

    // Sparks that rise from the water and go out on their way up.
    float sparks(vec2 p) {
      float sum = 0.0;
      for (int i = 0; i < 2; i++) {
        float k = float(i);
        float size = 128.0 - 42.0 * k;
        vec2 q = vec2(p.x + 16.0 * sin(p.y * 0.012 + uTime * 0.5 + k * 2.0), p.y + uTime * (12.0 + 9.0 * k));
        vec2 cell = floor(q / size);
        float kind = hash(cell + k * 17.0 + 3.0);
        vec2 at = (cell + 0.15 + 0.7 * vec2(hash(cell + 1.0), hash(cell + 6.0))) * size;
        float d = distance(q, at);
        sum += step(0.42, kind) * (0.5 + 0.5 * sin(uTime * (0.9 + kind) + kind * 50.0)) * (bell(d, 1.7) + 0.20 * bell(d, 9.0));
      }
      return sum * (1.0 - smoothstep(0.08, 0.95, (uWaterline - p.y) / uWaterline));
    }

    float haze(vec2 p) {
      vec2 low = (p - vec2(0.80 * uView.x, uWaterline)) / vec2(0.40 * uView.x, 0.52 * uWaterline);
      vec2 high = (p - vec2(0.97 * uView.x, 0.14 * uWaterline)) / vec2(0.34 * uView.x, 0.56 * uWaterline);
      return 0.50 * exp(-dot(low, low)) + 0.40 * exp(-dot(high, high));
    }

    vec3 sky(vec2 p, vec3 pale) {
      float height = uWaterline - p.y;
      float clearing = 1.0; // the far lights step back around the menu's lights, which matter
      vec3 sum = DEEP * haze(p) * uHaze;
      for (int i = 0; i < ${LIGHTS}; i++) {
        float away = (p.x - uLights[i].x) / uSpread;
        clearing *= 1.0 - 0.85 * bell(away, 44.0);
        float shine = pillar(height, uLights[i].y);
        float lamp = bell(away, 46.0) * bell(height, 9.0) * 0.55;
        sum += uLights[i].z * (
          DEEP * bell(away, 64.0) * shine * 0.80 +
          GREEN * (bell(away, 15.0) * shine * 0.72 + lamp) +
          pale * (bell(away, 3.2) * shine * 0.62 + bell(away, 4.5) * bell(height, 2.6)));
      }
      sum += GREEN * farLights(p.x, height) * clearing * uHaze;
      sum += mix(GREEN, DEEP * 1.7, 0.35) * curtains(p.x, height) * uHaze * 0.95;
      sum += pale * (stars(p) * smoothstep(0.06, 0.5, height / uWaterline) * (1.0 - haze(p) * 1.2) + shootingStar(p) * 1.1) * uHaze;
      sum += mix(GREEN, pale, 0.45) * sparks(p) * uHaze * 1.25;
      return sum;
    }

    vec3 water(vec2 p, vec3 pale) {
      float depth = p.y - uWaterline;

      // Ripples: long and flat, and larger the nearer they are.
      float row = 3.0 * sqrt(depth + 6.0);
      float slope = (noise(vec2(p.x * 0.015 + uTime * 0.06, row + uTime * 0.40)) - 0.5) * 1.5
                  + (noise(vec2(p.x * 0.039 - uTime * 0.09, row * 2.1 - uTime * 0.28)) - 0.5) * 0.9;
      float facing = noise(vec2(p.x * 0.017 - uTime * 0.05, row * 1.7 + uTime * 0.34)) * 0.68
                   + noise(vec2(p.x * 0.041 + uTime * 0.04, row * 3.1 - uTime * 0.30)) * 0.32;

      for (int i = 0; i < ${RINGS}; i++) {
        float age = uRings[i].z;
        float reach = length((p - uRings[i].xy) * vec2(1.0, 2.9)); // the water is seen from a low angle
        float edge = reach - age * 300.0;
        float ring = sin(edge * 0.15) * bell(edge, 34.0) * (1.0 - age) * smoothstep(0.0, 0.05, age) * uRings[i].w;
        slope += ring * 1.8;
        facing += ring * 0.45;
      }

      float x = p.x + slope * (4.0 + depth * 0.17);
      float glint = mix(0.10, 1.0, smoothstep(0.43, 0.60, facing));

      vec3 sum = GREEN * farLights(x, depth * 1.5 + 40.0) * exp(-depth / 110.0) * uHaze * 0.9;
      for (int i = 0; i < ${LIGHTS}; i++) {
        float away = (x - uLights[i].x) / (uSpread * (1.0 + depth / 260.0));
        sum += uLights[i].z * (
          GREEN * bell(away, 26.0) * exp(-depth / 170.0) * 1.30 +
          pale * bell(away, 13.0) * exp(-depth / 90.0) * 1.05);
      }
      sum += GREEN * curtains(x, depth * 2.6 + 0.24 * uWaterline) * exp(-depth / 150.0) * uHaze * 0.55;
      sum += pale * shootingStar(vec2(x, uWaterline * 0.62 - depth * 2.2)) * exp(-depth / 160.0) * 0.8;
      sum += GREEN * sparks(vec2(x, uWaterline - depth * 1.5)) * exp(-depth / 130.0) * uHaze * 1.1;
      sum *= glint;
      sum += DEEP * haze(vec2(x, uWaterline - depth * 1.3)) * exp(-depth / 230.0) * uHaze * 0.62;

      // The words, upside down, breaking up as the water comes nearer.
      vec2 at = vec2(p.x + slope * (0.8 + depth * 0.085) - uWordsBox.x, uWordsBox.z - depth * 1.04 - slope * depth * 0.09);
      vec2 inside = step(vec2(0.0), at) * step(at, uWordsBox.yz);
      float words = texture2D(uWords, at / uWordsBox.yz).a * inside.x * inside.y;
      sum += PALE * words * exp(-depth / uWordsBox.w) * mix(0.62, 1.0, glint) * 0.42;
      return sum;
    }

    void main() {
      vec2 p = vec2(gl_FragCoord.x, uView.y * uDetail - gl_FragCoord.y) / uDetail;
      bool isSky = p.y < uWaterline;
      float text = behindText(p, isSky ? 66.0 : 36.0);
      vec3 pale = mix(PALE, GREEN * 0.5, text); // behind text the light is green all through, never white
      vec3 light = isSky ? sky(p, pale) : water(p, pale);
      light *= smoothstep(-1.0, uFade.x, p.y) * (1.0 - smoothstep(uFade.y, uFade.z, p.y));
      light /= 1.0 + TEXT_SHADE * text * light.g;               // and it steps back, to keep the text readable
      light = 1.0 - exp(-light * 1.15);                         // bright spots roll off instead of clipping
      light += (hash(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0);   // hides bands in the darkest greens
      light = clamp(light, 0.0, 1.0);
      gl_FragColor = vec4(light, max(light.r, max(light.g, light.b))); // only light is drawn; the night is CSS
    }
  `;

  const FRAME = 26; // milliseconds between pictures, at least: 30 to 37 a second on any screen, enough for slow water
  const PACE = { good: 0.033, tooSlow: 0.042 }; // seconds for each picture; a device slower than this gets less to draw
  const MOST_PIXELS = { small: 600_000, large: 1_500_000 }; // soft light needs few pixels
  const MIRROR_DEPTH = 0.46; // how deep the mirrored words reach, as a share of their size
  const OPENING = { eachAfter: 0.22, lasts: 1.5 }; // seconds; the lights come on in menu order
  const RING_SECONDS = 3;

  const TEXT = ".standing > *, .shallows > *"; // the blocks of text on a shore

  const root = document.documentElement;
  const canvas = document.querySelector(".water");
  const shores = Array.from(document.querySelectorAll(".shore"));
  const links = Array.from(document.querySelectorAll(".site-header nav a"));
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const gl = canvas.getContext("webgl", { antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) {
    root.classList.add("still-water");
    return;
  }

  const lights = links.slice(0, LIGHTS).map((link, i) => ({ link, x: 0, height: 1, glow: 0, rest: LIGHT_AT_REST[i], reach: LIGHT_HEIGHT[i] }));
  const rings = Array.from({ length: RINGS }, () => ({ x: 0, y: 0, age: 1, strength: 0 }));
  const words = document.createElement("canvas"); // a copy of the standing words, for their reflection

  let shore = shores[0];
  let shoreInView = false;
  let waterline = 0;
  let uniforms = null; // null while the graphics card is unavailable
  let frame = 0;
  let lastFrame = 0;
  let time = 30;
  let opened = calm.matches ? Infinity : 0; // seconds since the lights began to come on
  let nextRing = 0;
  let quality = 1; // the share of MOST_PIXELS this device can draw in time
  let tooWeak = false; // true for a device that cannot draw moving water at all
  let pace = PACE.good; // the average time between recent pictures
  let standing = null; // the standing words as they were last measured: { letters, box, detail, font }
  let heights = []; // how high the letters of the name are above the water, while they fly into the menu
  let wordsMoved = false;

  // ---------- Setting up ----------

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  function setUp() {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);

    // One triangle, large enough to cover the whole canvas.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    uniforms = {};
    for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const name = gl.getActiveUniform(program, i).name.replace("[0]", "");
      uniforms[name] = gl.getUniformLocation(program, name);
    }
  }

  // ---------- Measuring the page ----------

  /** Finds every letter of the standing words, with its place and the line it stands on. */
  function findLetters(element, pen) {
    const { fontBoundingBoxAscent: above, fontBoundingBoxDescent: below } = pen.measureText("x");
    const range = document.createRange();
    const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const letters = [];
    while (texts.nextNode()) {
      for (let i = 0; i < texts.currentNode.length; i++) {
        range.setStart(texts.currentNode, i);
        range.setEnd(texts.currentNode, i + 1);
        const box = range.getBoundingClientRect();
        if (box.width && range.toString().trim()) letters.push({ letter: range.toString(), left: box.left, line: box.top + (box.height * above) / (above + below) });
      }
    }
    return letters;
  }

  /** Copies the standing words into a texture, so the reflection matches the page exactly, letter by letter. */
  function copyWords(view, detail) {
    const element = shore.querySelector("[data-on-water]");
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const pen = words.getContext("2d");
    const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    pen.font = font;
    const letters = findLetters(element, pen);
    const line = Math.max(...letters.map((letter) => letter.line));
    const height = line - box.top;

    words.width = Math.ceil(box.width * detail);
    words.height = Math.ceil(height * detail);
    standing = { letters, box, detail, font };
    paintWords();
    gl.uniform4f(uniforms.uWordsBox, box.left - view.left, box.width, height, parseFloat(style.fontSize) * MIRROR_DEPTH);
    return line - view.top;
  }

  /** Paints the words for the reflection. Letters that fly off are higher above the water, until it can't show them. */
  function paintWords() {
    const { letters, box, detail, font } = standing;
    const pen = words.getContext("2d");
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, words.width, words.height);
    pen.scale(detail, detail);
    pen.font = font; // resizing a canvas resets its pen
    letters.forEach(({ letter, left, line }, i) => {
      const height = (shore === shores[0] && heights[i]) || 0;
      if (height * detail < words.height) pen.fillText(letter, left - box.left, line - box.top - height);
    });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, words);
    wordsMoved = false;
  }

  /** Finds where the light has to step back for text: left, top, right and bottom of every block. */
  function findBlocks(view) {
    const blocks = [];
    for (const block of shore.querySelectorAll(TEXT)) {
      const { left, top, right, bottom, width } = block.getBoundingClientRect();
      if (!width) continue; // no text in it yet
      const inTheSky = top - view.top < waterline;
      const end = inTheSky ? Math.min(bottom - view.top, waterline - 24) : bottom - view.top; // keeps the glints under the words
      blocks.push([left - view.left, top - view.top, right - view.left, end]);
    }
    while (blocks.length < BLOCKS) blocks.push([-9999, -9999, -9999, -9999]); // unused places are far away
    return blocks.slice(0, BLOCKS).flat();
  }

  function measure() {
    if (!uniforms) return;
    const view = canvas.getBoundingClientRect();
    if (innerWidth < 50 || !view.height) return; // nothing to see yet, as in a window that is just opening

    const pixels = quality * (view.width < 700 ? MOST_PIXELS.small : MOST_PIXELS.large);
    const detail = Math.min(devicePixelRatio, 1.5, Math.sqrt(pixels / (view.width * view.height)));
    canvas.width = Math.round(view.width * detail);
    canvas.height = Math.round(view.height * detail);
    gl.viewport(0, 0, canvas.width, canvas.height);

    waterline = copyWords(view, detail);
    gl.uniform4fv(uniforms.uBlocks, findBlocks(view));
    for (const light of lights) {
      const box = light.link.getBoundingClientRect();
      light.x = box.left + box.width / 2 - view.left;
      light.height = waterline * light.reach;
    }

    gl.uniform2f(uniforms.uView, view.width, view.height);
    gl.uniform1f(uniforms.uDetail, canvas.width / view.width);
    gl.uniform1f(uniforms.uWaterline, waterline);
    gl.uniform1f(uniforms.uSpread, Math.min(1.25, Math.max(0.55, view.width / 1440)));
    const isFirst = shore === shores[0]; // its sky reaches the top of the page, the other one rises out of the dark
    gl.uniform3f(uniforms.uFade, isFirst ? 0 : waterline * 0.6, waterline + (view.height - waterline) * 0.35, view.height);
    draw();
  }

  // ---------- Drawing ----------

  const isLit = ({ link }) => link.matches(":hover, :focus-visible") || link.hasAttribute("aria-current");

  /** How far a light has come on: 0 before its turn, then easing up to 1. */
  const turnedOn = (i) => {
    const part = Math.min(1, Math.max(0, (opened - i * OPENING.eachAfter) / OPENING.lasts));
    return 1 - Math.pow(1 - part, 4);
  };

  function draw() {
    if (!uniforms) return;
    if (wordsMoved && standing) paintWords();
    gl.uniform1f(uniforms.uTime, time);
    gl.uniform1f(uniforms.uHaze, lights.reduce((sum, _, i) => sum + turnedOn(i) / lights.length, 0));
    gl.uniform3fv(uniforms.uLights, lights.flatMap(({ x, height, glow, rest }, i) => {
      const on = turnedOn(i);
      return [x, height * (0.35 + 0.65 * on) * (1 + glow * 0.09), (rest + glow * 0.75) * on];
    }));
    gl.uniform4fv(uniforms.uRings, rings.flatMap(({ x, y, age, strength }) => [x, y, age, strength]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const moving = rings.some(({ age }) => age < 1) || opened < 3;
    if (!moving && now - lastFrame < FRAME) return;
    const seconds = Math.min(now - lastFrame, 1000) / 1000;
    lastFrame = now;
    pace += (Math.min(seconds, 0.1) - pace) * 0.04; // one hiccup hardly counts
    if (pace > PACE.tooSlow) easeOff();

    time += seconds;
    opened += seconds;
    for (const ring of rings) ring.age = Math.min(1, ring.age + seconds / RING_SECONDS);
    for (const light of lights) light.glow += ((isLit(light) ? 1 : 0) - light.glow) * (1 - Math.exp(-seconds * 5));
    draw();
  }

  /** Halves the work for a device that cannot keep up. If that is not enough, the water holds still, in full detail. */
  function easeOff() {
    pace = PACE.good;
    quality /= 2;
    if (quality < 1 / 4) {
      tooWeak = true;
      quality = 1;
    }
    opened = Infinity;
    measure();
    runOrRest();
  }

  /** Starts or stops the water, so it never runs unseen. */
  function runOrRest() {
    const run = Boolean(uniforms) && shoreInView && !document.hidden && !calm.matches && !tooWeak;
    if (run && !frame) {
      lastFrame = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function start() {
    try {
      setUp();
      measure();
    } catch (error) {
      uniforms = null;
      root.classList.add("still-water");
      console.warn("The moving water is unavailable, so a still picture is shown.", error);
    }
    runOrRest();
  }

  // ---------- Reacting ----------

  /** Drops a ring on the water, unless the place is above the waterline. */
  function dropRing({ clientX, clientY }, strength) {
    const view = canvas.getBoundingClientRect();
    const y = clientY - view.top;
    if (!frame || y < waterline) return;
    Object.assign(rings[nextRing], { x: clientX - view.left, y, age: 0, strength });
    nextRing = (nextRing + 1) % RINGS;
  }

  let wake = { clientX: 0, clientY: 0 };
  function leaveWake(event) {
    if (event.pointerType !== "mouse" || Math.hypot(event.clientX - wake.clientX, event.clientY - wake.clientY) < 90) return;
    wake = { clientX: event.clientX, clientY: event.clientY };
    dropRing(event, 0.4);
  }

  // One canvas serves both shores, because they are never on screen together.
  const shoreWatcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && target !== shore) {
        shore = target;
        shore.prepend(canvas);
        measure();
      }
      if (target === shore) shoreInView = isIntersecting;
    }
    runOrRest();
  });

  for (const element of shores) {
    shoreWatcher.observe(element);
    element.addEventListener("pointermove", leaveWake, { passive: true });
    element.addEventListener("pointerup", (event) => dropRing(event, 1), { passive: true }); // a click or a tap, never a swipe
  }

  // Ezeekiel touches the water when he skims it (scripts/ezeekiel/main.js).
  addEventListener("ripple", ({ detail }) => dropRing(detail, detail.strength));

  // The name lifts off the water on its way into the menu (scripts/name.js). Water that holds still changes only when
  // the name has gone or has come back.
  addEventListener("name-lift", ({ detail }) => {
    heights = detail.heights;
    wordsMoved = true;
    if (!frame && !detail.flying && shoreInView) draw();
  });

  // With reduced motion nothing moves on its own, but a light still answers its link.
  function answerCalmly() {
    if (!calm.matches) return;
    for (const light of lights) light.glow = isLit(light) ? 1 : 0;
    draw();
  }
  for (const { link } of lights) {
    for (const event of ["pointerenter", "pointerleave", "focus", "blur"]) link.addEventListener(event, answerCalmly);
  }

  calm.addEventListener("change", () => {
    opened = Infinity;
    answerCalmly();
    runOrRest();
  });
  document.addEventListener("visibilitychange", runOrRest);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault(); // asks the browser to give the graphics card back later
    uniforms = null;
    root.classList.add("still-water");
    runOrRest();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    root.classList.remove("still-water");
    start();
  });

  start();
  const sizeWatcher = new ResizeObserver(measure);
  for (const element of [canvas, ...document.querySelectorAll(TEXT)]) sizeWatcher.observe(element);
  document.fonts.ready.then(measure);
})();

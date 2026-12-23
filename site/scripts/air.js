// Fine dust in the reading light: it shines while it drifts through the beam that follows the reader. Decoration only.
(() => {
  "use strict";

  const COUNT = 46;
  const FRAME = 32; // milliseconds between pictures
  const root = document.documentElement;
  const canvas = document.querySelector(".air");
  const pen = canvas.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const dust = Array.from({ length: COUNT }, () => ({ x: Math.random() * 2 - 1, y: Math.random(), size: 0.7 + Math.random() ** 3 * 2.2, speed: 0.006 + Math.random() * 0.014, turn: Math.random() * 6 }));

  let frame = 0;
  let last = 0;
  let beam = 0; // where the light is now
  let strength = 0;
  let scrolled = scrollY;

  const lit = () => root.dataset.reading && root.dataset.reading !== "contact";

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < FRAME) return;
    const seconds = Math.min(now - last, 100) / 1000;
    last = now;
    const [width, height] = [canvas.width, canvas.height];
    const goal = parseFloat(root.style.getPropertyValue("--reading-x")) || width / 2;
    beam += (goal - (beam || goal)) * (1 - Math.exp(-seconds * 3)) + (beam ? 0 : goal);
    strength += ((lit() ? 1 : 0) - strength) * (1 - Math.exp(-seconds * 2.5));
    const pulled = (scrollY - scrolled) / height; // the dust moves a little with the page
    scrolled = scrollY;

    pen.clearRect(0, 0, width, height);
    const reach = Math.max(90, width * 0.12);
    for (const grain of dust) {
      grain.y = (grain.y - grain.speed * seconds * 2.2 - pulled * (0.12 + grain.size * 0.08) + 2) % 1;
      const x = beam + (grain.x + 0.12 * Math.sin(now / 2600 + grain.turn)) * reach;
      const inBeam = Math.exp(-(((x - beam) / (reach * 0.55)) ** 2));
      const bright = strength * inBeam * (1 - grain.y) * (0.55 + 0.45 * Math.sin(now / 900 + grain.turn * 3));
      if (bright < 0.03) continue;
      const y = grain.y * height;
      pen.fillStyle = `rgba(130, 242, 197, ${bright * 0.16})`;
      pen.beginPath();
      pen.arc(x, y, grain.size * 3.4, 0, 7);
      pen.fill();
      pen.fillStyle = `rgba(206, 255, 233, ${bright * 0.8})`;
      pen.beginPath();
      pen.arc(x, y, grain.size, 0, 7);
      pen.fill();
    }
    if (!lit() && strength < 0.01) rest();
  }

  function rest() {
    cancelAnimationFrame(frame);
    frame = 0;
    pen.clearRect(0, 0, canvas.width, canvas.height);
  }

  function runOrRest() {
    const run = lit() && !calm.matches && !document.hidden && !root.classList.contains("no-air");
    if (run && !frame) {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    } else if (frame && (calm.matches || document.hidden || root.classList.contains("no-air"))) rest();
  }

  new MutationObserver(runOrRest).observe(root, { attributeFilter: ["data-reading", "class"] });
  for (const [target, event] of [[document, "visibilitychange"], [calm, "change"]]) target.addEventListener(event, runOrRest);
  addEventListener("resize", () => { if (frame) [canvas.width, canvas.height] = [innerWidth, innerHeight]; });
  runOrRest();
})();

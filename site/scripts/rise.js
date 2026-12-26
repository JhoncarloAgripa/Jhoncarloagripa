// Blocks of text rise into focus the first time the visitor reaches them, as if seen through water. Only blocks still
// below the screen wait: nothing on the screen ever disappears. Decoration only: without it every block simply stands.
import { calm } from "./motion.js";

(() => {
  "use strict";

  const BLOCKS = "main > section:not(.shore) > h2:not(.visually-hidden), main > section:not(.shore) .entry, .skills > .ledger, .about > :not(h2)";
  const RISES = 1000; // milliseconds, a little longer than the rise in styles/page.css

  // Fading or blurring what holds the ring of courses would flatten it, so the ring never rises.
  const blocks = Array.from(document.querySelectorAll(BLOCKS)).filter((block) => !block.querySelector(".orbit") && !block.closest(".orbit"));

  const stand = (block) => {
    watcher.unobserve(block);
    block.removeAttribute("data-rise");
  };

  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || target.dataset.rise !== "below") continue;
      target.dataset.rise = "up"; // the rise plays, then the block is left as it always was
      setTimeout(() => stand(target), RISES);
    }
  }, { rootMargin: "0px 0px -8% 0px" });

  if (!calm.matches) {
    for (const block of blocks) {
      if (block.getBoundingClientRect().top <= innerHeight) continue;
      block.dataset.rise = "below";
      watcher.observe(block);
    }
  }

  // With reduced motion every waiting block stands at once.
  calm.addEventListener("change", () => {
    if (calm.matches) for (const block of blocks) stand(block);
  });
})();

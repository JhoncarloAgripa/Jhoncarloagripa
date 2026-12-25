// Small things that make the page easier to use. Everything on it still works without this file.
(() => {
  "use strict";

  const root = document.documentElement;

  /** Calls back whenever the element enters or leaves the given part of the screen. */
  const watch = (element, rootMargin, callback) =>
    new IntersectionObserver((entries) => callback(entries[entries.length - 1].isIntersecting), { rootMargin }).observe(element);

  function followScroll() {
    // The name is already large in the opening, so the menu repeats it only afterwards (or it flies there: name.js).
    watch(document.querySelector("h1"), "-64px 0px 0px", (visible) => root.classList.toggle("name-in-view", visible));

    // The menu needs no shade behind it until something can pass there.
    const checkTop = () => root.classList.toggle("at-top", scrollY < 24);
    addEventListener("scroll", checkTop, { passive: true });
    checkTop();

    // The section that crosses a line 40% down the screen is the one being read. Its link says so, and its
    // light shines down the page from there.
    const menu = document.querySelector(".site-header nav");
    const placeLight = () => {
      // While one section takes over from another, two links can be marked for a moment.
      const link = root.dataset.reading && menu.querySelector(`a[href="#${root.dataset.reading}"]`);
      if (!link) return;
      const { left, width } = link.getBoundingClientRect();
      root.style.setProperty("--reading-x", `${left + width / 2}px`);
    };
    for (const link of menu.querySelectorAll("a")) {
      const section = document.querySelector(link.hash);
      watch(section, "-40% 0px -60%", (reading) => {
        if (reading) {
          root.dataset.reading = section.id;
          link.setAttribute("aria-current", "true");
          placeLight();
        } else {
          if (root.dataset.reading === section.id) delete root.dataset.reading;
          link.removeAttribute("aria-current");
        }
      });
    }
    addEventListener("resize", placeLight);
  }

  function offerToCopyEmail() {
    const email = document.getElementById("email");
    const button = document.getElementById("copy-email");
    const status = document.querySelector(".copy-status");
    let reset = 0;

    button.addEventListener("click", async () => {
      clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(email.textContent);
        button.classList.add("copied");
        status.textContent = "Email copied. Paste it into a new message.";
        reset = setTimeout(() => {
          button.classList.remove("copied");
          status.textContent = "";
        }, 4000);
      } catch {
        // Copying can be refused, and it is missing on pages opened without https.
        getSelection().selectAllChildren(email);
        status.textContent = "Couldn’t copy automatically. The address is selected, so copy it from there.";
      }
    });
    button.hidden = false;
  }

  followScroll();
  offerToCopyEmail();
})();

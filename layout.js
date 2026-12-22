/* Shared header behaviour for every page (US-5): the narrow-screen menu and the header
   background on scroll. The header and footer markup is stamped by tools/sync-layout.mjs.
   Exported for unit tests through module.exports; in the browser it runs on load. */
(function (factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else api.init(document, window);
})(function () {
  "use strict";

  /** Wires the menu button to the navigation panel. Escape closes it and returns focus. */
  function createMenu(burger, panel, doc) {
    const isOpen = () => burger.getAttribute("aria-expanded") === "true";
    function set(open, returnFocus) {
      panel.classList.toggle("open", open);
      burger.setAttribute("aria-expanded", String(open));
      if (!open && returnFocus) burger.focus();
    }
    burger.addEventListener("click", () => set(!isOpen(), false));
    panel.addEventListener("click", (event) => {
      const target = event.target;
      if (target && typeof target.closest === "function" && target.closest("a")) set(false, false);
    });
    doc.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && isOpen()) set(false, true);
    });
    return { isOpen, open: () => set(true, false), close: () => set(false, false) };
  }

  /** Adds the solid header background once the page scrolls. */
  function stickyHeader(nav, win) {
    const update = () => nav.classList.toggle("stuck", win.scrollY > 8);
    win.addEventListener("scroll", update, { passive: true });
    update();
    return update;
  }

  function init(doc, win) {
    const burger = doc.getElementById("burger");
    const panel = doc.getElementById("navlinks");
    const nav = doc.getElementById("nav");
    if (burger && panel) createMenu(burger, panel, doc);
    if (nav) stickyHeader(nav, win);
  }

  return { createMenu, stickyHeader, init };
});

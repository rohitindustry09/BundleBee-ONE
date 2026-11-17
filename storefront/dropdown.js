// Dresses the offers' variant dropdowns in the offers' own look. Loaded by the blocks that have them.
window.bundlebeeSyncDropdown = syncDropdown;

var SELECTS = ".bundlebee-offer__unit-select, .bundlebee-fbt__variant";

function start() {
  enhanceDropdowns(SELECTS);
  // Themes redraw the product section when a variant changes: the new dropdowns need dressing too.
  if (window.MutationObserver) {
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(function () {
        pending = false;
        if (document.querySelector(SELECTS.replace(/, /g, ":not([data-bb-dd]), ") + ":not([data-bb-dd])")) enhanceDropdowns(SELECTS);
      });
    }).observe(document.body, { childList: true, subtree: true });
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

// Dresses the offers' variant dropdowns in the offers' own look. Loaded by the blocks that have them.
window.bundlebeeSyncDropdown = syncDropdown;

function start() {
  enhanceDropdowns(".bundlebee-offer__unit-select, .bundlebee-fbt__variant");
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

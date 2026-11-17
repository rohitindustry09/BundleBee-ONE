// Dresses the offers' variant dropdowns in the offers' own look. Loaded by the blocks that have them.
window.bundlebeeSyncDropdown = syncDropdown;

var SELECTS = ".bundlebee-offer__unit:not(.bb-sw) .bundlebee-offer__unit-select, .bundlebee-fbt__variant";

var each = function (list, fn) {
  Array.prototype.forEach.call(list, fn);
};
var parts = function (option) {
  return option.text.trim().split(" / ");
};

/** Marks the swatch buttons that match the unit's chosen variant. */
function paint(unit) {
  var select = unit.querySelector("select");
  var chosen = select.options[select.selectedIndex];
  var now = chosen ? parts(chosen) : [];
  each(unit.querySelectorAll("[data-bb-group]"), function (group, index) {
    each(group.querySelectorAll("[data-bb-value]"), function (button) {
      button.setAttribute("aria-pressed", String(button.getAttribute("data-bb-value") === now[index]));
    });
  });
}

/** Turns a unit's variant list into buttons (colours as dots when the name is a colour). */
function dressSwatches() {
  each(document.querySelectorAll(".bundlebee-offer__unit[data-swatch-unit]:not(.bb-sw)"), function (unit) {
    var select = unit.querySelector("select");
    unit.classList.add("bb-sw");
    each(unit.querySelectorAll("[data-bb-group]"), function (group, index) {
      var colour = group.classList.contains("is-colour");
      each(group.querySelectorAll("[data-bb-value]"), function (button) {
        var value = button.getAttribute("data-bb-value");
        var stocked = Array.prototype.some.call(select.options, function (option) {
          return !option.disabled && parts(option)[index] === value;
        });
        if (!stocked) button.disabled = true;
        if (colour && window.CSS && window.CSS.supports("color", value)) {
          button.style.background = value;
          button.classList.add("is-dot");
          button.title = value;
          button.setAttribute("aria-label", value);
        }
      });
    });
    paint(unit);
  });
}

document.addEventListener("click", function (event) {
  var button = event.target.closest && event.target.closest("[data-bb-value]");
  if (!button || button.disabled) return;
  var unit = button.closest(".bundlebee-offer__unit");
  var select = unit.querySelector("select");
  var groups = unit.querySelectorAll("[data-bb-group]");
  var at = Array.prototype.indexOf.call(groups, button.closest("[data-bb-group]"));
  var want = Array.prototype.map.call(groups, function (group, index) {
    var on = index === at ? button : group.querySelector('[aria-pressed="true"]');
    return on && on.getAttribute("data-bb-value");
  });
  var best = null;
  each(select.options, function (option) {
    var p = parts(option);
    if (option.disabled || p[at] !== want[at]) return;
    var score = p.reduce(function (n, value, index) {
      return n + (value === want[index] ? 1 : 0);
    }, 0);
    if (!best || score > best.score) best = { option: option, score: score };
  });
  if (!best) return;
  select.value = best.option.value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  paint(unit);
});

function start() {
  dressSwatches();
  enhanceDropdowns(SELECTS);
  // Themes redraw the product section when a variant changes: the new dropdowns need dressing too.
  if (window.MutationObserver) {
    var pending = false;
    new MutationObserver(function () {
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(function () {
        pending = false;
        dressSwatches();
        if (document.querySelector(SELECTS.replace(/, /g, ":not([data-bb-dd]), ") + ":not([data-bb-dd])")) enhanceDropdowns(SELECTS);
      });
    }).observe(document.body, { childList: true, subtree: true });
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

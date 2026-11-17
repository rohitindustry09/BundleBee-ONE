/* BundleBee bundlebee-dropdown.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_dropdown"]) return;
window["__bb_dropdown"] = true;
function closeDropdowns(except) {
var open = document.querySelectorAll(".bundlebee-dd.is-open");
for (var i = 0; i < open.length; i += 1) {
if (open[i] === except) continue;
open[i].classList.remove("is-open");
open[i].querySelector(".bundlebee-dd__btn").setAttribute("aria-expanded", "false");
var held = open[i].closest("li, label");
if (held) held.classList.remove("is-dd-open");
var whole = open[i].closest(".bundlebee-offer, .bundlebee-fbt");
if (whole) whole.classList.remove("is-dd-open");
}
}
function syncDropdown(select) {
var wrap = select.parentNode;
if (!wrap || !wrap.querySelector || !wrap.querySelector(".bundlebee-dd__btn")) return;
var chosen = select.options[select.selectedIndex];
wrap.querySelector(".bundlebee-dd__label").textContent = chosen ? chosen.text : "";
var rows = wrap.querySelectorAll("li");
for (var i = 0; i < rows.length; i += 1) rows[i].setAttribute("aria-selected", i === select.selectedIndex ? "true" : "false");
}
function enhanceDropdowns(selector) {
var selects = document.querySelectorAll(selector);
for (var n = 0; n < selects.length; n += 1) {
(function (select) {
if (select.getAttribute("data-bb-dd")) return;
select.setAttribute("data-bb-dd", "1");
var wrap = document.createElement("span");
wrap.className = "bundlebee-dd";
select.parentNode.insertBefore(wrap, select);
wrap.appendChild(select);
select.className += " bundlebee-dd__native";
select.tabIndex = -1;
select.setAttribute("aria-hidden", "true");
var button = document.createElement("button");
button.type = "button";
button.className = "bundlebee-dd__btn";
button.setAttribute("aria-haspopup", "listbox");
button.setAttribute("aria-expanded", "false");
button.setAttribute("aria-label", select.getAttribute("aria-label") || "");
var label = document.createElement("span");
label.className = "bundlebee-dd__label";
button.appendChild(label);
var list = document.createElement("ul");
list.className = "bundlebee-dd__list";
list.setAttribute("role", "listbox");
for (var i = 0; i < select.options.length; i += 1) {
var row = document.createElement("li");
row.setAttribute("role", "option");
row.setAttribute("data-i", String(i));
row.textContent = select.options[i].text;
if (select.options[i].disabled) row.setAttribute("aria-disabled", "true");
list.appendChild(row);
}
wrap.appendChild(button);
wrap.appendChild(list);
var toggle = function (on) {
closeDropdowns(on ? wrap : null);
wrap.classList.toggle("is-open", on);
button.setAttribute("aria-expanded", on ? "true" : "false");
var row = wrap.closest("li, label");
if (row) row.classList.toggle("is-dd-open", on);
var offer = wrap.closest(".bundlebee-offer, .bundlebee-fbt");
if (offer) offer.classList.toggle("is-dd-open", on);
};
var pick = function (index) {
var option = select.options[index];
if (!option || option.disabled) return;
select.selectedIndex = index;
select.dispatchEvent(new Event("change", { bubbles: true }));
syncDropdown(select);
};
button.addEventListener("click", function (event) {
event.preventDefault();
event.stopPropagation();
toggle(!wrap.classList.contains("is-open"));
});
list.addEventListener("click", function (event) {
event.preventDefault();
event.stopPropagation();
var row = event.target.closest && event.target.closest("li");
if (!row) return;
pick(Number(row.getAttribute("data-i")));
toggle(false);
button.focus();
});
wrap.addEventListener("keydown", function (event) {
if (event.key === "Escape") toggle(false);
if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
event.preventDefault();
var step = event.key === "ArrowDown" ? 1 : -1;
for (var at = select.selectedIndex + step; at >= 0 && at < select.options.length; at += step) {
if (!select.options[at].disabled) {
pick(at);
break;
}
}
});
syncDropdown(select);
})(selects[n]);
}
if (!window.__bbDdClose) {
window.__bbDdClose = true;
document.addEventListener("click", function () {
closeDropdowns(null);
});
}
}
window.bundlebeeSyncDropdown = syncDropdown;
var SELECTS = ".bundlebee-offer__unit:not(.bb-sw) .bundlebee-offer__unit-select, .bundlebee-fbt__variant";
var each = function (list, fn) {
Array.prototype.forEach.call(list, fn);
};
var parts = function (option) {
return option.text.trim().split(" / ");
};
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
})();

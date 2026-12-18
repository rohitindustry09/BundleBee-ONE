/* BundleBee bundlebee-cart.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_cart"]) return;
window["__bb_cart"] = true;
var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
var ADD_TO_CART_FORM = /\/cart\/add(\.js)?(\?|$)/;
var CART_CHANGE = /\/cart\/(add|change|update|clear)(\.js)?(\?|$)/;
var REF = "_bb";
var GROUP = "_bb_group";
function each(list, run) {
for (var i = 0; i < list.length; i += 1) run(list[i], i);
}
function post(url, body) {
var send = nativeFetch || window.fetch;
return send(url, {
method: "POST",
headers: { "Content-Type": "application/json", Accept: "application/json" },
body: JSON.stringify(body),
}).then(function (response) {
if (!response.ok) {
return response.json().then(
function (problem) {
throw new Error(problem.description || problem.message || "Cart request failed");
},
function () {
throw new Error("Cart request failed");
},
);
}
return response.json();
});
}
function getCart() {
var send = nativeFetch || window.fetch;
return send("/cart.js", { headers: { Accept: "application/json" } }).then(function (response) {
if (!response.ok) throw new Error("Cart request failed");
return response.json();
});
}
function announceCartChange() {
return getCart()
.then(function (cart) {
["cart:updated", "cart:refresh", "cart-drawer:refresh", "bundlebee:cart-updated"].forEach(function (name) {
document.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { cart: cart } }));
});
var counters = document.querySelectorAll(".cart-count-bubble span, [data-cart-count], .cart-count, #CartCount");
for (var i = 0; i < counters.length; i += 1) counters[i].textContent = String(cart.item_count);
return cart;
})
.catch(function () {
return null;
});
}
var ROW = '[data-key],[data-line-key],[data-cart-item-key],tr,li,[class*="cart-item"],[class*="line-item"],[class*="cart__item"],[class*="CartItem"]';
var CSS =
".bb-g{background:var(--bb-soft,rgba(0,0,0,.04))!important;box-shadow:inset 3px 0 0 var(--bb-primary,#111);transition:background .3s}" +
".bb-g>td,.bb-g td{border-color:transparent!important}" +
".bb-g-tag{display:flex;width:fit-content;align-items:center;margin:0 0 8px;padding:2px 10px;border-radius:99px;background:var(--bb-primary,#111);color:#fff;font:600 11px/1.6 inherit;letter-spacing:.02em;animation:bb-g-in .35s ease both}" +
"@keyframes bb-g-in{from{opacity:0;transform:translateY(-4px)}}" +
"@media(prefers-reduced-motion:reduce){.bb-g-tag{animation:none}}";
var label = "Bundle";
var lastCart = null;
var busy = false;
var timer = 0;
function groupsOf(cart) {
var groups = {};
(cart.items || []).forEach(function (item, index) {
var tag = item.properties && item.properties[GROUP];
if (!tag) return;
(groups[tag] = groups[tag] || { size: Number(String(tag).split("-")[1]) || 2, lines: [] }).lines.push({ item: item, line: index + 1 });
});
return groups;
}
var CONTROLS = 'input[type="number"], input[name="updates[]"], a[href*="/cart/change"], [data-cart-remove], button[name="remove"], [class*="remove"], [aria-label*="emove"]';
function rowFromLink(link) {
var node = link.parentNode;
while (node && node !== document.body && node.querySelector) {
if (node.querySelector(CONTROLS)) {
var seen = {};
var count = 0;
var links = node.querySelectorAll('a[href*="/products/"]');
for (var i = 0; i < links.length; i += 1) {
var href = links[i].getAttribute("href");
if (!seen[href]) {
seen[href] = true;
count += 1;
}
}
return count > 1 ? null : node;
}
node = node.parentNode;
}
return null;
}
function rowFor(entry, taken) {
var key = entry.item.key;
var tries = [
'[data-key="' + key + '"]',
'[data-line-key="' + key + '"]',
'[data-cart-item-key="' + key + '"]',
"#CartItem-" + entry.line,
"#CartDrawer-Item-" + entry.line,
'[data-line="' + entry.line + '"]',
'[data-index="' + entry.line + '"]',
];
for (var i = 0; i < tries.length; i += 1) {
var found = document.querySelector(tries[i]);
if (found && taken.indexOf(found) < 0) return found;
}
var links = document.querySelectorAll('a[href*="/products/' + entry.item.handle + '"]');
for (var j = 0; j < links.length; j += 1) {
var row = rowFromLink(links[j]);
if (row && taken.indexOf(row) < 0) return row;
}
return null;
}
function decorate(cart) {
if (!document.getElementById("bb-cart-css")) {
var style = document.createElement("style");
style.id = "bb-cart-css";
style.textContent = CSS;
document.head.appendChild(style);
}
var groups = groupsOf(cart);
var marked = [];
Object.keys(groups).forEach(function (tag) {
var rows = [];
groups[tag].lines.forEach(function (entry) {
var row = rowFor(entry, rows);
if (row && rows.indexOf(row) < 0) rows.push(row);
});
rows.forEach(function (row, index) {
marked.push(row);
row.classList.add("bb-g");
row.setAttribute("data-bb-group", tag);
if (index === 0 && !row.querySelector(".bb-g-tag")) {
var tagNode = document.createElement("span");
tagNode.className = "bb-g-tag";
tagNode.textContent = label + " · " + rows.length;
var host = row.tagName === "TR" ? row.querySelector("td") || row : row;
host.insertBefore(tagNode, host.firstChild);
}
});
});
each(document.querySelectorAll(".bb-g"), function (row) {
if (marked.indexOf(row) < 0) {
row.classList.remove("bb-g");
row.removeAttribute("data-bb-group");
each(row.querySelectorAll(".bb-g-tag"), function (node) {
node.remove();
});
}
});
}
function reconcile(cart) {
var groups = groupsOf(cart);
var updates = {};
var broken = [];
Object.keys(groups).forEach(function (tag) {
if (groups[tag].lines.length >= groups[tag].size) return;
broken.push(tag);
groups[tag].lines.forEach(function (entry) {
updates[entry.item.key] = 0;
});
});
if (!broken.length) return Promise.resolve(false);
broken.forEach(function (tag) {
each(document.querySelectorAll('[data-bb-group="' + tag + '"]'), function (row) {
row.style.transition = "opacity .25s, transform .25s";
row.style.opacity = "0";
row.style.transform = "translateX(8px)";
});
});
return post("/cart/update.js", { updates: updates }).then(function () {
return true;
});
}
var before = null;
function remember(cart) {
before = {};
(cart.items || []).forEach(function (item) {
before[item.key] = item.quantity;
});
try {
window.sessionStorage.setItem("bb_q", JSON.stringify(before));
} catch (error) {
}
}
function rescale(cart) {
if (!before) {
try {
before = JSON.parse(window.sessionStorage.getItem("bb_q") || "null");
} catch (error) {
before = null;
}
}
var updates = {};
if (!before) return updates;
var groups = groupsOf(cart);
Object.keys(groups).forEach(function (tag) {
var lines = groups[tag].lines;
if (lines.length < groups[tag].size) return;
var changed = lines.filter(function (entry) {
return before[entry.item.key] !== undefined && before[entry.item.key] !== entry.item.quantity;
});
if (changed.length !== 1) return;
var factor = changed[0].item.quantity / before[changed[0].item.key];
lines.forEach(function (entry) {
var was = before[entry.item.key];
if (entry === changed[0] || was === undefined) return;
var next = Math.max(1, Math.round(was * factor));
if (next !== entry.item.quantity) updates[entry.item.key] = next;
});
});
return updates;
}
function redraw() {
if (/^\/cart\/?$/.test(window.location.pathname)) {
return getCart().then(function (cart) {
remember(cart);
window.location.reload();
});
}
return announceCartChange().then(function (fresh) {
each(document.querySelectorAll(".bb-g"), function (row) {
if (row.style.opacity === "0") row.remove();
});
if (fresh) {
remember(fresh);
decorate(fresh);
}
});
}
var waits = 0;
function refresh() {
if (busy) return;
if ((window.__bbPending > 0 || window.__bbBusy > 0) && waits < 40) {
waits += 1;
later();
return;
}
waits = 0;
busy = true;
getCart()
.then(function (cart) {
lastCart = cart;
return reconcile(cart).then(function (changed) {
if (changed) return redraw();
var updates = rescale(cart);
if (!Object.keys(updates).length) {
remember(cart);
return decorate(cart);
}
return post("/cart/update.js", { updates: updates }).then(redraw);
});
})
.catch(function () {
})
.then(function () {
busy = false;
});
}
function later() {
window.clearTimeout(timer);
timer = window.setTimeout(refresh, 250);
}
function seen() {
try {
return window.localStorage.getItem("bb_g") === "1";
} catch (error) {
return false;
}
}
function start() {
var holder = document.querySelector("script[data-bundlebee-cart]");
if (holder) label = holder.getAttribute("data-label") || label;
if (window.fetch) {
var theirs = window.fetch;
window.fetch = function (input) {
var result = theirs.apply(this, arguments);
var url = typeof input === "string" ? input : (input && input.url) || "";
if (CART_CHANGE.test(url)) result.then(later, function () {});
return result;
};
}
["cart:updated", "cart:refresh", "cart-drawer:refresh", "cart:change"].forEach(function (name) {
document.addEventListener(name, later);
});
if (window.MutationObserver) {
new MutationObserver(function () {
if (!busy && lastCart && document.querySelector('[class*="cart"],[id*="cart" i]')) {
window.clearTimeout(timer);
timer = window.setTimeout(function () {
decorate(lastCart);
}, 120);
}
}).observe(document.body, { childList: true, subtree: true });
}
if (seen() || /^\/cart\/?$/.test(window.location.pathname)) refresh();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
})();

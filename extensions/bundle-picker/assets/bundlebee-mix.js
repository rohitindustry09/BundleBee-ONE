/* BundleBee bundlebee-mix.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_mix"]) return;
window["__bb_mix"] = true;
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
function addToCart(items) {
return post("/cart/add.js", { items: items });
}
function mixCounts(cart, pool) {
var byVariant = {};
var total = 0;
cart.items.forEach(function (item) {
if (item.properties && item.properties[REF]) return;
if (pool.indexOf(String(item.product_id)) === -1) return;
byVariant[item.variant_id] = (byVariant[item.variant_id] || 0) + item.quantity;
total += item.quantity;
});
return { byVariant: byVariant, total: total };
}
function drawMix(root, cart) {
var choose = Number(root.getAttribute("data-choose")) || 0;
var pool = (root.getAttribute("data-pool") || "").split(",").filter(Boolean);
var counts = mixCounts(cart, pool);
each(root.querySelectorAll("li"), function (row) {
var control = row.querySelector("[data-bundlebee-mix-variant]");
var count = control ? counts.byVariant[control.value] || 0 : 0;
var shown = row.querySelector("[data-bundlebee-mix-count]");
if (shown) shown.textContent = String(count);
var less = row.querySelector("[data-bundlebee-mix-less]");
if (less) less.disabled = count === 0;
row.classList.toggle("is-picked", count > 0);
});
var progress = root.querySelector("[data-bundlebee-mix-progress]");
var bar = root.querySelector("[data-bundlebee-mix-bar]");
var card = root.querySelector("[data-bundlebee-mix-card]");
if (!progress || !choose) return;
var rest = counts.total % choose;
var done = counts.total > 0 && rest === 0;
if (bar) bar.style.width = (done ? 100 : Math.round((rest / choose) * 100)) + "%";
if (card) card.classList.toggle("is-done", done);
progress.classList.toggle("is-done", done);
progress.textContent = done
? root.getAttribute("data-message-done") || ""
: (root.getAttribute("data-message-more") || "").replace("[have]", String(rest)).replace("[need]", String(choose)).replace("[more]", String(choose - rest));
}
function updateMix(root) {
return getCart()
.then(function (cart) {
drawMix(root, cart);
return cart;
})
.catch(function () {
return null;
});
}
function initMix(root) {
if (root.getAttribute("data-bb-init")) return;
root.setAttribute("data-bb-init", "1");
updateMix(root);
root.addEventListener("click", function (event) {
var button = event.target.closest && event.target.closest("[data-bundlebee-mix-more], [data-bundlebee-mix-less]");
if (!button || button.disabled) return;
var row = button.closest("li");
var control = row && row.querySelector("[data-bundlebee-mix-variant]");
if (!control) return;
var adding = button.hasAttribute("data-bundlebee-mix-more");
var buttons = root.querySelectorAll("[data-bundlebee-mix-more], [data-bundlebee-mix-less]");
each(buttons, function (item) {
item.disabled = true;
});
var step = adding
? addToCart([{ id: Number(control.value), quantity: 1 }])
: getCart().then(function (cart) {
var line = cart.items.filter(function (item) {
return String(item.variant_id) === String(control.value) && !(item.properties && item.properties[REF]);
})[0];
return line ? post("/cart/change.js", { id: line.key, quantity: line.quantity - 1 }) : null;
});
step
.then(announceCartChange)
.catch(function () {
})
.then(function () {
return updateMix(root);
})
.then(function () {
each(buttons, function (item) {
if (!item.hasAttribute("data-bundlebee-mix-less")) item.disabled = false;
});
updateMix(root);
});
});
root.addEventListener("change", function () {
updateMix(root);
});
document.addEventListener("bundlebee:cart-updated", function () {
updateMix(root);
});
}
function start() {
each(document.querySelectorAll("[data-bundlebee-mix]"), initMix);
if (window.MutationObserver) {
new MutationObserver(function () {
each(document.querySelectorAll("[data-bundlebee-mix]:not([data-bb-init])"), initMix);
}).observe(document.body, { childList: true, subtree: true });
}
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
})();

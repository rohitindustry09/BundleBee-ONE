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
function updateMix(root) {
var choose = Number(root.getAttribute("data-choose")) || 0;
var pool = (root.getAttribute("data-pool") || "").split(",").filter(Boolean);
var progress = root.querySelector("[data-bundlebee-mix-progress]");
if (!progress || !choose) return;
getCart()
.then(function (cart) {
var have = 0;
cart.items.forEach(function (item) {
var own = item.properties && item.properties[REF];
if (!own && pool.indexOf(String(item.product_id)) !== -1) have += item.quantity;
});
var rest = have % choose;
if (have > 0 && rest === 0) {
progress.textContent = root.getAttribute("data-message-done") || "";
progress.classList.add("is-done");
return;
}
progress.classList.remove("is-done");
var template = root.getAttribute("data-message-more") || "";
progress.textContent = template
.replace("[have]", String(rest))
.replace("[need]", String(choose))
.replace("[more]", String(choose - rest));
})
.catch(function () {
progress.textContent = "";
});
}
function initMix(root) {
updateMix(root);
root.addEventListener("click", function (event) {
var button = event.target.closest && event.target.closest("[data-bundlebee-mix-add]");
if (!button) return;
var li = button.closest("li");
var control = li && li.querySelector("[data-bundlebee-mix-variant]");
if (!control) return;
button.disabled = true;
addToCart([{ id: Number(control.value), quantity: 1 }])
.then(announceCartChange)
.then(function () {
updateMix(root);
})
.catch(function () {
})
.then(function () {
button.disabled = false;
});
});
document.addEventListener("bundlebee:cart-updated", function () {
updateMix(root);
});
}
function start() {
each(document.querySelectorAll("[data-bundlebee-mix]"), initMix);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
})();

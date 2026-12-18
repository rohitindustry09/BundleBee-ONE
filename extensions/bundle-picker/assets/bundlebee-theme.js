/* BundleBee bundlebee-theme.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_theme"]) return;
window["__bb_theme"] = true;
var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
var ADD_TO_CART_FORM = /\/cart\/add(\.js)?(\?|$)/;
var CART_CHANGE = /\/cart\/(add|change|update|clear)(\.js)?(\?|$)/;
var REF = "_bb";
var GROUP = "_bb_group";
var DRAWER = "cart-drawer, #CartDrawer, #cart-drawer, .cart-drawer, [data-cart-drawer]";
function refreshTheme(cart) {
try {
if (typeof publish === "function" && typeof PUB_SUB_EVENTS !== "undefined") {
publish(PUB_SUB_EVENTS.cartUpdate, { source: "bundlebee", cartData: cart });
return;
}
} catch (error) {
}
var drawer = document.querySelector(DRAWER);
var section = drawer && drawer.closest(".shopify-section");
if (!section || !section.id || !nativeFetch) return;
var id = section.id.replace("shopify-section-", "");
nativeFetch("/?sections=" + encodeURIComponent(id))
.then(function (response) {
return response.ok ? response.json() : null;
})
.then(function (data) {
if (!data || !data[id]) return;
var fresh = new DOMParser().parseFromString(data[id], "text/html").querySelector(DRAWER);
if (fresh) drawer.innerHTML = fresh.innerHTML;
})
.catch(function () {
});
}
document.addEventListener("bundlebee:cart-updated", function (event) {
refreshTheme(event.detail && event.detail.cart);
});
})();

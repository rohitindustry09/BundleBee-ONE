/* BundleBee bundlebee-theme.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_theme"]) return;
window["__bb_theme"] = true;
var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
var ADD_TO_CART_FORM = /\/cart\/add(\.js)?(\?|$)/;
var CART_CHANGE = /\/cart\/(add|change|update|clear)(\.js)?(\?|$)/;
var REF = "_bb";
var DRAWER = "cart-drawer, #CartDrawer, #cart-drawer, .cart-drawer, [data-cart-drawer]";
function refreshTheme() {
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
if (!fresh) return;
var inner = drawer.querySelector(".drawer__inner");
var freshInner = fresh.querySelector(".drawer__inner");
var dialog = drawer.querySelector("dialog");
var freshDialog = fresh.querySelector("dialog");
if (inner && freshInner) {
inner.innerHTML = freshInner.innerHTML;
drawer.classList.toggle("is-empty", fresh.classList.contains("is-empty"));
} else if (dialog && freshDialog) {
dialog.innerHTML = freshDialog.innerHTML;
} else {
drawer.innerHTML = fresh.innerHTML;
}
})
.catch(function () {
});
}
var busy = 0;
var wanted = false;
var since = 0;
var redrawTimer = 0;
function settle() {
window.clearTimeout(redrawTimer);
if (!wanted) return;
if (!since) since = Date.now();
redrawTimer = window.setTimeout(function () {
if (busy > 0 && Date.now() - since < 8000) {
settle();
return;
}
wanted = false;
since = 0;
refreshTheme();
}, 120);
}
function cartRequestStarted() {
busy += 1;
}
function cartRequestEnded() {
busy = Math.max(0, busy - 1);
settle();
}
if (window.fetch) {
var themeFetch = window.fetch;
window.fetch = function (input) {
var url = typeof input === "string" ? input : input && input.url ? input.url : "";
var call = themeFetch.apply(this, arguments);
if (CART_CHANGE.test(url)) {
cartRequestStarted();
call.then(cartRequestEnded, cartRequestEnded);
}
return call;
};
}
var openRequest = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (method, url) {
if (typeof url === "string" && CART_CHANGE.test(url)) {
this.addEventListener("loadstart", cartRequestStarted);
this.addEventListener("loadend", cartRequestEnded);
}
return openRequest.apply(this, arguments);
};
document.addEventListener("bundlebee:cart-updated", function () {
wanted = true;
settle();
});
})();

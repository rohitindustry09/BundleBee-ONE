/* BundleBee bundlebee-gifts.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_gifts"]) return;
window["__bb_gifts"] = true;
var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
var ADD_TO_CART_FORM = /\/cart\/add(\.js)?(\?|$)/;
var CART_CHANGE = /\/cart\/(add|change|update|clear)(\.js)?(\?|$)/;
var REF = "_bb";
function each(list, run) {
for (var i = 0; i < list.length; i += 1) run(list[i], i);
}
function formatMoney(cents, format) {
var shopify = window.Shopify;
if (shopify && typeof shopify.formatMoney === "function") {
try {
return shopify.formatMoney(cents, format);
} catch (error) {
}
}
var currency = (shopify && shopify.currency && shopify.currency.active) || "USD";
try {
return new Intl.NumberFormat(undefined, { style: "currency", currency: currency }).format(cents / 100);
} catch (error) {
return (cents / 100).toFixed(2);
}
}
function currencyRate() {
var rate = window.Shopify && window.Shopify.currency ? Number(window.Shopify.currency.rate) : 1;
return rate > 0 ? rate : 1;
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
document.dispatchEvent(new CustomEvent("bundlebee:cart-updated", { bubbles: true, detail: {} }));
return getCart()
.then(function (cart) {
["cart:updated", "cart:refresh", "cart-drawer:refresh"].forEach(function (name) {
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
var gifts = null;
var giftBar = null;
var barTimer = 0;
var earnedShown = false;
var syncing = false;
var syncAgain = false;
var syncTimer = 0;
var waiting = [];
function readGifts() {
var node = document.querySelector("script[data-bundlebee-gifts]");
if (!node) return null;
try {
var list = JSON.parse(node.textContent || "[]");
return Array.isArray(list) && list.length ? { list: list, node: node } : null;
} catch (error) {
return null;
}
}
var BAR_COLOUR = /^#[0-9a-f]{6}$/i;
function ensureBar(node) {
if (node.getAttribute("data-bar") !== "true") return null;
var bar = document.createElement("div");
bar.className = "bundlebee-gift-bar bundlebee-gift-bar--" + (node.getAttribute("data-position") === "top" ? "top" : "bottom") + (node.getAttribute("data-shape") === "pill" ? " bundlebee-gift-bar--pill" : "");
[["bg", "--bb-bar-bg"], ["fg", "--bb-bar-fg"], ["done", "--bb-bar-done"]].forEach(function (pair) {
var colour = node.getAttribute("data-bar-" + pair[0]) || "";
if (BAR_COLOUR.test(colour)) bar.style.setProperty(pair[1], colour);
});
bar.setAttribute("role", "status");
bar.hidden = true;
var fill = document.createElement("span");
fill.className = "bundlebee-gift-bar__fill";
var text = document.createElement("span");
text.className = "bundlebee-gift-bar__text";
bar.appendChild(fill);
bar.appendChild(text);
document.body.appendChild(bar);
return bar;
}
function reached(gift, subtotal, quantity) {
if (gift.kind === "quantity") return quantity >= gift.value;
return subtotal >= Math.round(gift.value * 100 * currencyRate());
}
function hasProduct(cart, gift) {
if (!gift.products || !gift.products.length) return true;
return cart.items.some(function (item) {
return !(item.properties && item.properties[REF]) && gift.products.indexOf(Number(item.product_id)) !== -1;
});
}
function onGiftPage(gift) {
var id = Number(gifts.node.getAttribute("data-product"));
return !!id && !!gift.products && gift.products.indexOf(id) !== -1;
}
function syncOnce(cart) {
var paidSubtotal = 0;
var paidQuantity = 0;
cart.items.forEach(function (item) {
if (!(item.properties && item.properties[REF])) {
paidSubtotal += item.original_line_price;
paidQuantity += item.quantity;
}
});
var work = [];
gifts.list.forEach(function (gift) {
var lines = cart.items.filter(function (item) {
return item.properties && item.properties[REF] === gift.id && String(item.variant_id) === String(gift.variant);
});
var qualifies = paidQuantity > 0 && hasProduct(cart, gift) && reached(gift, paidSubtotal, paidQuantity);
if (qualifies && lines.length === 0) {
var properties = {};
properties[REF] = gift.id;
work.push(addToCart([{ id: Number(gift.variant), quantity: gift.quantity, properties: properties }]));
} else if (!qualifies) {
lines.forEach(function (line) {
work.push(post("/cart/change.js", { id: line.key, quantity: 0 }));
});
} else if (lines.length > 0 && lines[0].quantity !== gift.quantity) {
work.push(post("/cart/change.js", { id: lines[0].key, quantity: gift.quantity }));
}
});
drawBar(cart, paidSubtotal, paidQuantity);
return work.length ? Promise.all(work).then(function () { return true; }) : Promise.resolve(false);
}
function drawBar(cart, subtotal, quantity) {
if (!giftBar) return;
var format = gifts.node.getAttribute("data-money-format") || "";
var more = gifts.node.getAttribute("data-more") || "";
var done = gifts.node.getAttribute("data-done") || "";
var next = null;
var nearest = Infinity;
var shown = gifts.list.filter(function (gift) {
return hasProduct(cart, gift) || onGiftPage(gift);
});
if (!shown.length) {
giftBar.hidden = true;
earnedShown = false;
window.clearTimeout(barTimer);
return;
}
shown.forEach(function (gift) {
if (quantity !== 0 && reached(gift, subtotal, quantity)) return;
var need = gift.kind === "quantity" ? gift.value - quantity : Math.round(gift.value * 100 * currencyRate()) - subtotal;
if (need < nearest) {
nearest = need;
next = gift;
}
});
var text = giftBar.querySelector(".bundlebee-gift-bar__text");
var fill = giftBar.querySelector(".bundlebee-gift-bar__fill");
if (!next) {
text.textContent = done.replace("[gift]", shown[0].name);
fill.style.width = "100%";
giftBar.classList.add("is-done");
if (!earnedShown) {
earnedShown = true;
giftBar.classList.remove("is-away");
giftBar.hidden = false;
window.clearTimeout(barTimer);
barTimer = window.setTimeout(function () {
giftBar.classList.add("is-away");
barTimer = window.setTimeout(function () { giftBar.hidden = true; }, 400);
}, 3000);
}
return;
}
earnedShown = false;
window.clearTimeout(barTimer);
giftBar.classList.remove("is-done", "is-away");
var left = next.kind === "quantity"
? String(Math.max(0, next.value - quantity))
: formatMoney(Math.max(0, Math.round(next.value * 100 * currencyRate()) - subtotal), format);
var any = gifts.node.getAttribute("data-any") || "";
text.textContent = (next.kind === "quantity" && next.value <= 1 && any ? any : more.replace("[amount]", left)).replace("[gift]", next.name);
var target = next.kind === "quantity" ? next.value : Math.round(next.value * 100 * currencyRate());
var have = next.kind === "quantity" ? quantity : subtotal;
fill.style.width = Math.max(0, Math.min(100, Math.round((have / target) * 100))) + "%";
giftBar.hidden = false;
}
function syncGifts(depth, known) {
if (!gifts) return;
if (syncing) {
syncAgain = true;
return;
}
syncing = true;
(known ? Promise.resolve(known) : getCart())
.then(syncOnce)
.then(function (changed) {
if (!changed) return null;
if (/^\/cart\/?$/.test(window.location.pathname)) {
window.location.reload();
return null;
}
return announceCartChange().then(function (cart) { return { cart: cart }; });
})
.catch(function (error) {
if (window.console) console.warn("BundleBee: the free gift could not be added: " + (error && error.message));
return null;
})
.then(function (result) {
syncing = false;
var again = syncAgain;
syncAgain = false;
if ((result || again) && (depth || 0) < 3) {
syncGifts((depth || 0) + 1, again || !result ? null : result.cart);
return;
}
var answer = waiting;
waiting = [];
answer.forEach(function (done) {
done();
});
});
}
function scheduleSync() {
window.clearTimeout(syncTimer);
syncTimer = window.setTimeout(function () {
syncGifts(0);
}, 80);
}
function watchCartTraffic() {
if (nativeFetch) {
window.fetch = function (input) {
var url = typeof input === "string" ? input : input && input.url ? input.url : "";
var result = nativeFetch.apply(window, arguments);
if (CART_CHANGE.test(url)) result.then(scheduleSync, function () {});
return result;
};
}
var open = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (method, url) {
if (typeof url === "string" && CART_CHANGE.test(url)) {
this.addEventListener("loadend", scheduleSync);
}
return open.apply(this, arguments);
};
}
function initGifts() {
gifts = readGifts();
if (!gifts) return;
giftBar = ensureBar(gifts.node);
watchCartTraffic();
syncGifts(0);
window.addEventListener("pageshow", scheduleSync);
document.addEventListener("bundlebee:sync-gifts", function (event) {
var done = event.detail && event.detail.done;
if (typeof done === "function") waiting.push(done);
syncGifts(0);
});
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initGifts);
else initGifts();
})();

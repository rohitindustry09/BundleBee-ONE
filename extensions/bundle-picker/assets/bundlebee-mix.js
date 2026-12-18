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
function isCartForm(form) {
return form instanceof HTMLFormElement && ADD_TO_CART_FORM.test(form.getAttribute("action") || "");
}
function themeFields(name) {
var found = [];
var inputs = document.querySelectorAll('[name="' + name + '"]');
for (var i = 0; i < inputs.length; i += 1) {
if (inputs[i].form && isCartForm(inputs[i].form)) found.push(inputs[i]);
}
return found;
}
function setField(field, value) {
field.value = String(value);
field.dispatchEvent(new Event("input", { bubbles: true }));
field.dispatchEvent(new Event("change", { bubbles: true }));
}
function setThemeQuantity(quantity) {
var fields = themeFields("quantity");
if (!fields.length) {
var forms = document.querySelectorAll('form[action*="/cart/add"]');
fields = [];
for (var i = 0; i < forms.length; i += 1) {
if (!isCartForm(forms[i]) || !forms[i].querySelector('[name="id"]')) continue;
var input = document.createElement("input");
input.type = "hidden";
input.name = "quantity";
forms[i].appendChild(input);
fields.push(input);
}
}
fields.forEach(function (field) {
setField(field, quantity);
});
}
function setThemeVariant(variantId) {
themeFields("id").forEach(function (field) {
setField(field, variantId);
});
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
function newGroup(size) {
try { window.localStorage.setItem("bb_g", "1"); } catch (e) {}
return Math.random().toString(36).slice(2, 8) + "-" + size;
}
function withGroup(item, gid) {
(item.properties = item.properties || {})[GROUP] = gid;
return item;
}
function tagThemeForm(gid) {
var field = themeFields("id")[0];
if (!field) return;
var input = document.createElement("input");
input.type = "hidden";
input.name = "properties[" + GROUP + "]";
input.value = gid;
field.form.appendChild(input);
window.setTimeout(function () { input.remove(); }, 1500);
}
function holdPending() {
window.__bbPending = (window.__bbPending || 0) + 1;
var done = false;
return function () {
if (done) return;
done = true;
window.__bbPending = Math.max(0, (window.__bbPending || 1) - 1);
};
}
var MAX_EACH = 20;
function countOf(row) {
return Number(row.getAttribute("data-count")) || 0;
}
function inCartOf(row) {
return Number(row.getAttribute("data-incart")) || 0;
}
function drawMix(root) {
var choose = Number(root.getAttribute("data-choose")) || 0;
var total = 0;
each(root.querySelectorAll("li[data-product]"), function (row) {
var count = countOf(row);
var have = inCartOf(row);
total += count + have;
var shown = row.querySelector("[data-bundlebee-mix-count]");
if (shown) shown.textContent = String(count);
var less = row.querySelector("[data-bundlebee-mix-less]");
if (less) less.disabled = count === 0;
var more = row.querySelector("[data-bundlebee-mix-more]");
if (more) more.disabled = count >= MAX_EACH;
row.classList.toggle("is-picked", count > 0 || have > 0);
});
var progress = root.querySelector("[data-bundlebee-mix-progress]");
var bar = root.querySelector("[data-bundlebee-mix-bar]");
if (!progress || !choose) return;
var rest = total % choose;
var done = total > 0 && rest === 0;
if (bar) bar.style.width = (done ? 100 : Math.round((rest / choose) * 100)) + "%";
progress.classList.toggle("is-done", done);
progress.textContent = done
? root.getAttribute("data-message-done") || ""
: (root.getAttribute("data-message-more") || "").replace("[have]", String(rest)).replace("[need]", String(choose)).replace("[more]", String(choose - rest));
}
function mixStatus(root, message, isError) {
var node = root.querySelector("[data-bundlebee-mix-status]");
if (!node) return;
node.hidden = !message;
node.textContent = message || "";
node.classList.toggle("is-error", Boolean(isError));
}
function readCart(root) {
var pool = (root.getAttribute("data-pool") || "").split(",").filter(Boolean);
return getCart()
.then(function (cart) {
var byProduct = {};
cart.items.forEach(function (item) {
if ((item.properties && item.properties[REF]) || pool.indexOf(String(item.product_id)) === -1) return;
byProduct[item.product_id] = (byProduct[item.product_id] || 0) + item.quantity;
});
each(root.querySelectorAll("li[data-product]"), function (row) {
row.setAttribute("data-incart", String(byProduct[row.getAttribute("data-product")] || 0));
});
drawMix(root);
})
.catch(function () {
});
}
function clearMix(root) {
each(root.querySelectorAll("li[data-product]"), function (row) {
row.setAttribute("data-count", "0");
});
drawMix(root);
}
function initMix(root) {
if (root.getAttribute("data-bb-init")) return;
root.setAttribute("data-bb-init", "1");
drawMix(root);
readCart(root);
document.addEventListener("bundlebee:cart-updated", function () {
readCart(root);
});
document.addEventListener("visibilitychange", function () {
if (document.visibilityState === "visible") readCart(root);
});
root.addEventListener("click", function (event) {
var button = event.target.closest && event.target.closest("[data-bundlebee-mix-more], [data-bundlebee-mix-less]");
if (!button || button.disabled) return;
var row = button.closest("li[data-product]");
if (!row) return;
var next = countOf(row) + (button.hasAttribute("data-bundlebee-mix-more") ? 1 : -1);
row.setAttribute("data-count", String(Math.max(0, Math.min(MAX_EACH, next))));
mixStatus(root, "", false);
drawMix(root);
});
}
var passing = false;
function holdForMix(event, resume) {
if (passing) return;
var root = document.querySelector("[data-bundlebee-mix]");
if (!root) return;
var current = root.getAttribute("data-current");
var mine = null;
var others = [];
each(root.querySelectorAll("li[data-product]"), function (row) {
var count = countOf(row);
var control = row.querySelector("[data-bundlebee-mix-variant]");
if (count <= 0 || !control) return;
if (row.getAttribute("data-product") === current) mine = { id: Number(control.value), quantity: count };
else others.push({ id: Number(control.value), quantity: count });
});
if (mine) {
setThemeVariant(mine.id);
setThemeQuantity(mine.quantity);
}
if (!others.length) return;
event.preventDefault();
event.stopImmediatePropagation();
var gid = newGroup(others.length + (mine ? 1 : 0));
others.forEach(function (item) {
withGroup(item, gid);
});
if (mine) tagThemeForm(gid);
mixStatus(root, "", false);
var release = holdPending();
addToCart(others)
.then(function () {
if (mine) {
passing = true;
try {
resume();
} finally {
passing = false;
}
clearMix(root);
window.setTimeout(function () {
readCart(root);
}, 900);
window.setTimeout(release, 1500);
return null;
}
return announceCartChange()
.then(function () {
mixStatus(root, root.getAttribute("data-added") || "", false);
clearMix(root);
return readCart(root);
})
.then(release);
})
.catch(function () {
release();
mixStatus(root, root.getAttribute("data-failed") || "", true);
});
}
document.addEventListener(
"click",
function (event) {
var button = event.target.closest && event.target.closest('button, input[type="submit"]');
if (!button || !button.form || !isCartForm(button.form) || button.disabled) return;
if (button.type && button.type !== "submit") return;
holdForMix(event, function () {
button.click();
});
},
true,
);
document.addEventListener(
"submit",
function (event) {
var form = event.target;
if (!isCartForm(form)) return;
holdForMix(event, function () {
if (form.requestSubmit) form.requestSubmit(event.submitter || undefined);
else form.submit();
});
},
true,
);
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

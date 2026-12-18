/* BundleBee bundlebee-buy.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_buy"]) return;
window["__bb_buy"] = true;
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
var QO = "[data-bundlebee-quantity-offer]";
function checkedRow(card) {
var radio = card.querySelector("[data-bundlebee-quantity]:checked");
return radio ? radio.closest(".bundlebee-offer__option") : null;
}
function checkedQuantity(card) {
var radio = card.querySelector("[data-bundlebee-quantity]:checked");
var quantity = radio ? Number(radio.getAttribute("data-bundlebee-quantity")) : 0;
return quantity > 0 ? quantity : 0;
}
function unitVariants(row) {
if (!row) return [];
var selects = row.querySelectorAll("[data-bundlebee-unit]");
var ids = [];
each(selects, function (select) {
if (select.value) ids.push(select.value);
});
return ids;
}
function quantityExtras(card) {
var variants = unitVariants(checkedRow(card));
if (variants.length === 0) {
var quantity = checkedQuantity(card);
if (quantity) setThemeQuantity(quantity);
return [];
}
var counts = {};
var order = [];
variants.forEach(function (id) {
if (!counts[id]) order.push(id);
counts[id] = (counts[id] || 0) + 1;
});
setThemeVariant(order[0]);
setThemeQuantity(counts[order[0]]);
return order.slice(1).map(function (id) {
return { id: Number(id), quantity: counts[id] };
});
}
function addItemsExtras(card) {
var extras = [];
each(card.querySelectorAll("[data-bundlebee-add-items]:checked"), function (input) {
try {
var items = JSON.parse(input.getAttribute("data-bundlebee-add-items") || "[]");
if (Array.isArray(items)) extras = extras.concat(items);
} catch (error) {
}
});
return extras;
}
var buying = false;
var handOver = false;
var BUY_NOW = '.shopify-payment-button__button--unbranded, [data-bundlebee-buy-now], button[name="checkout"], input[name="checkout"]';
function buyNowButton(event) {
var path = event.composedPath ? event.composedPath() : [event.target];
for (var i = 0; i < path.length; i += 1) {
var node = path[i];
if (node && node.matches && node.matches(BUY_NOW)) return node;
}
return null;
}
function formItem(form) {
var data = new FormData(form);
var item = { id: Number(data.get("id")), quantity: Number(data.get("quantity")) || 1, properties: {} };
data.forEach(function (value, key) {
var named = /^properties\[(.+)\]$/.exec(key);
if (named && value !== "") item.properties[named[1]] = String(value);
});
var plan = String(data.get("selling_plan") || "");
if (/^\d+$/.test(plan)) item.selling_plan = Number(plan);
return item;
}
function giftsSettled() {
if (!document.querySelector("[data-bundlebee-gifts]")) return Promise.resolve();
return new Promise(function (resolve) {
var timer = window.setTimeout(resolve, 3000);
var done = function () {
window.clearTimeout(timer);
resolve();
};
document.dispatchEvent(new CustomEvent("bundlebee:sync-gifts", { detail: { done: done } }));
});
}
function toCheckout() {
var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || "/";
var url = root + "checkout";
if (document.dispatchEvent(new CustomEvent("bundlebee:checkout", { cancelable: true, detail: { url: url } }))) window.location.href = url;
}
function buyNow(form, button) {
var extras = [];
each(document.querySelectorAll(".bundlebee-offer"), function (card) {
if (card.hasAttribute("data-bundlebee-quantity-offer")) extras = extras.concat(quantityExtras(card));
extras = extras.concat(addItemsExtras(card));
});
var main = formItem(form);
if (extras.length) {
var gid = newGroup(extras.length + 1);
main.properties[GROUP] = gid;
extras.forEach(function (item) {
withGroup(item, gid);
});
}
buying = true;
window.setTimeout(function () {
buying = false;
}, 8000);
post("/cart/add.js", { items: [main].concat(extras) })
.then(giftsSettled)
.then(toCheckout)
.catch(function () {
buying = false;
handOver = true;
button.click();
handOver = false;
});
}
document.addEventListener(
"click",
function (event) {
if (handOver) return;
var button = buyNowButton(event);
if (!button) return;
var form = button.form || button.closest("form");
if (!form || !isCartForm(form)) return;
if (!document.querySelector(".bundlebee-offer, [data-bundlebee-gifts]")) return;
event.preventDefault();
event.stopImmediatePropagation();
if (buying) return;
if (!form.checkValidity()) {
form.reportValidity();
return;
}
buyNow(form, button);
},
true,
);
})();

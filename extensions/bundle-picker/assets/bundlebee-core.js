/* BundleBee bundlebee-core.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_core"]) return;
window["__bb_core"] = true;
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
function applyDefaultQuantities() {
each(document.querySelectorAll(QO), function (card) {
var quantity = checkedQuantity(card);
if (quantity) setThemeQuantity(quantity);
});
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
function startTimers() {
each(document.querySelectorAll("[data-bundlebee-timer]"), function (node) {
var minutes = Number(node.getAttribute("data-bundlebee-timer")) || 0;
if (minutes <= 0) return;
var key = "bundlebee-timer-end";
var end = 0;
try {
end = Number(window.sessionStorage.getItem(key)) || 0;
if (!end) {
end = Date.now() + minutes * 60000;
window.sessionStorage.setItem(key, String(end));
}
} catch (error) {
end = Date.now() + minutes * 60000;
}
var label = node.getAttribute("data-label") || "";
var pad = function (n) {
return (n < 10 ? "0" : "") + n;
};
var timer = 0;
var tick = function () {
var left = Math.max(0, Math.round((end - Date.now()) / 1000));
if (left === 0) {
node.hidden = true;
window.clearInterval(timer);
return;
}
var hours = Math.floor(left / 3600);
var mins = Math.floor((left % 3600) / 60);
node.textContent = label + " " + (hours ? hours + ":" + pad(mins) : pad(mins)) + ":" + pad(left % 60);
node.hidden = false;
};
timer = window.setInterval(tick, 1000);
tick();
});
}
document.addEventListener("change", function (event) {
var target = event.target;
if (!target || !target.closest) return;
var input = target.closest(".bundlebee-offer__radio");
if (!input) return;
var card = input.closest(".bundlebee-offer");
if (!card) return;
var rowQuantity = input.getAttribute("data-bundlebee-quantity");
if (rowQuantity) setThemeQuantity(Number(rowQuantity));
if (input.type === "checkbox") {
var own = input.closest(".bundlebee-offer__option");
if (own) own.classList.toggle("is-selected", input.checked);
return;
}
each(card.querySelectorAll(".bundlebee-offer__option"), function (option) {
option.classList.toggle("is-selected", option.contains(input));
});
});
document.addEventListener(
"click",
function (event) {
var button = event.target.closest && event.target.closest('button, input[type="submit"]');
if (!button || !button.form || !isCartForm(button.form) || button.disabled) return;
if (button.type && button.type !== "submit") return;
var wanted = 0;
each(document.querySelectorAll(QO), function (card) {
var quantity = checkedQuantity(card);
if (quantity && unitVariants(checkedRow(card)).length === 0) {
setThemeQuantity(quantity);
if (!wanted) wanted = quantity;
}
});
if (wanted > 1) makeSureOfQuantity(button.form, wanted);
if (!button.form.checkValidity()) return;
if (addExtras()) {
addedOnClick = true;
window.setTimeout(function () {
addedOnClick = false;
}, 0);
}
},
true,
);
function quantityOf(cart, variant) {
var total = 0;
each(cart.items || [], function (item) {
if (String(item.variant_id) === String(variant)) total += item.quantity;
});
return total;
}
function makeSureOfQuantity(form, wanted) {
var field = form.querySelector('[name="id"]');
var variant = field && field.value;
if (!variant) return;
getCart()
.then(function (cart) {
var before = quantityOf(cart, variant);
var check = function (attempt) {
window.setTimeout(function () {
getCart()
.then(function (now) {
var gained = quantityOf(now, variant) - before;
if (gained >= wanted) return null;
if (gained <= 0) {
if (attempt < 3) check(attempt + 1);
return null;
}
return addToCart([{ id: Number(variant), quantity: wanted - gained }]).then(announceCartChange);
})
.catch(function () {
});
}, 900);
};
check(1);
})
.catch(function () {
});
}
var addedOnClick = false;
function addExtras() {
var extras = [];
each(document.querySelectorAll(".bundlebee-offer"), function (card) {
if (card.hasAttribute("data-bundlebee-quantity-offer")) extras = extras.concat(quantityExtras(card));
extras = extras.concat(addItemsExtras(card));
});
if (!extras.length) return false;
var gid = newGroup(extras.length + 1);
extras.forEach(function (item) {
withGroup(item, gid);
});
tagThemeForm(gid);
var send = nativeFetch || window.fetch;
send("/cart/add.js", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ items: extras }),
keepalive: true,
})
.then(announceCartChange)
.catch(function () {
});
return true;
}
document.addEventListener(
"submit",
function (event) {
if (!isCartForm(event.target)) return;
if (addedOnClick) {
addedOnClick = false;
return;
}
addExtras();
},
true,
);
function start() {
applyDefaultQuantities();
startTimers();
if (window.MutationObserver) {
new MutationObserver(function () {
var fresh = document.querySelectorAll("[data-bundlebee-quantity-offer]:not([data-bb-init])");
if (!fresh.length) return;
each(fresh, function (card) {
card.setAttribute("data-bb-init", "1");
});
applyDefaultQuantities();
}).observe(document.body, { childList: true, subtree: true });
}
each(document.querySelectorAll(QO), function (card) {
card.setAttribute("data-bb-init", "1");
});
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
})();

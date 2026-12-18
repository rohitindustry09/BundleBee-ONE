/* BundleBee bundlebee-fbt.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_fbt"]) return;
window["__bb_fbt"] = true;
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
function setThemeVariant(variantId) {
themeFields("id").forEach(function (field) {
setField(field, variantId);
});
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
function priceOf(control) {
if (!control) return 0;
if (control.tagName === "SELECT") {
var option = control.options[control.selectedIndex];
return Number(option ? option.getAttribute("data-price") : 0) || 0;
}
return Number(control.getAttribute("data-price")) || 0;
}
function fbtDiscount(root, chosen, total) {
var ticked = chosen.length;
var kind = root.getAttribute("data-kind");
var value = Number(root.getAttribute("data-value")) || 0;
var setSize = Number(root.getAttribute("data-set-size")) || 0;
if (ticked < setSize || kind === "none") return 0;
var cents = Math.round(value * 100 * currencyRate());
var off = 0;
if (kind === "percent") off = chosen.reduce(function (sum, entry) {
return sum + entry.price - Math.round((entry.price * (100 - value)) / 100);
}, 0);
else if (kind === "amount") off = cents;
else if (kind === "fixed_price") off = total - cents;
return Math.max(0, Math.min(off, total));
}
function fbtItems(root) {
var picked = [];
each(root.querySelectorAll("[data-bundlebee-fbt-item]"), function (item) {
var toggle = item.querySelector("[data-bundlebee-fbt-toggle]");
var control = item.querySelector("[data-bundlebee-fbt-variant]");
var on = item.hasAttribute("data-main") || (toggle && toggle.checked);
if (!control) return;
picked.push({ item: item, on: Boolean(on), variant: Number(control.value), price: priceOf(control), control: control });
});
return picked;
}
function setText(node, text) {
if (node.textContent === text) return;
var changed = node.textContent !== "";
node.textContent = text;
if (!changed) return;
node.classList.remove("is-bump");
void node.offsetWidth;
node.classList.add("is-bump");
}
function updateFbt(root) {
var format = root.getAttribute("data-money-format") || "";
var picked = fbtItems(root);
var chosen = picked.filter(function (entry) {
return entry.on;
});
var total = chosen.reduce(function (sum, entry) {
return sum + entry.price;
}, 0);
var off = fbtDiscount(root, chosen, total);
picked.forEach(function (entry) {
var price = entry.item.querySelector("[data-bundlebee-fbt-price]");
if (price) setText(price, formatMoney(entry.price, format));
entry.item.classList.toggle("is-off", !entry.on);
});
var totalNode = root.querySelector("[data-bundlebee-fbt-total]");
var was = root.querySelector("[data-bundlebee-fbt-was]");
var save = root.querySelector("[data-bundlebee-fbt-save]");
if (totalNode) setText(totalNode, formatMoney(total - off, format));
if (was) {
was.hidden = off <= 0;
was.textContent = formatMoney(total, format);
}
if (save) {
save.hidden = off <= 0;
setText(save, (root.getAttribute("data-save-label") || "Save") + " " + formatMoney(off, format));
}
}
function fbtStatus(root, message, isError) {
var node = root.querySelector("[data-bundlebee-fbt-status]");
if (!node) return;
node.hidden = !message;
node.textContent = message || "";
node.classList.toggle("is-error", Boolean(isError));
}
var passing = false;
function holdForPartners(event, resume) {
if (passing) return;
var root = document.querySelector("[data-bundlebee-fbt]");
if (!root) return;
var chosen = fbtItems(root).filter(function (entry) {
return entry.on;
});
var main = chosen.filter(function (entry) {
return entry.item.hasAttribute("data-main");
})[0];
var others = chosen
.filter(function (entry) {
return !entry.item.hasAttribute("data-main");
})
.map(function (entry) {
return { id: entry.variant, quantity: 1 };
});
var current = themeFields("id")[0];
if (main && current && String(current.value) !== String(main.variant)) setThemeVariant(main.variant);
if (!others.length) return;
event.preventDefault();
event.stopImmediatePropagation();
var gid = newGroup(others.length + 1);
others.forEach(function (item) {
withGroup(item, gid);
});
tagThemeForm(gid);
fbtStatus(root, "", false);
var release = holdPending();
addToCart(others)
.then(function () {
passing = true;
try {
resume();
} finally {
passing = false;
}
window.setTimeout(release, 1500);
})
.catch(function () {
release();
fbtStatus(root, root.getAttribute("data-failed") || "", true);
});
}
function initFbt(root) {
if (root.getAttribute("data-bb-init")) return;
root.setAttribute("data-bb-init", "1");
updateFbt(root);
root.addEventListener("change", function () {
updateFbt(root);
});
}
document.addEventListener("change", function (event) {
var target = event.target;
if (!target || target.name !== "id" || !target.form || !isCartForm(target.form)) return;
each(document.querySelectorAll("[data-bundlebee-fbt]"), function (root) {
var main = root.querySelector("[data-main] select[data-bundlebee-fbt-variant]");
if (main && main.querySelector('option[value="' + target.value + '"]')) {
main.value = target.value;
if (window.bundlebeeSyncDropdown) window.bundlebeeSyncDropdown(main);
updateFbt(root);
}
});
});
document.addEventListener(
"click",
function (event) {
var button = event.target.closest && event.target.closest('button, input[type="submit"]');
if (!button || !button.form || !isCartForm(button.form) || button.disabled) return;
if (button.type && button.type !== "submit") return;
holdForPartners(event, function () {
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
holdForPartners(event, function () {
if (form.requestSubmit) form.requestSubmit(event.submitter || undefined);
else form.submit();
});
},
true,
);
function start() {
each(document.querySelectorAll("[data-bundlebee-fbt]"), initFbt);
if (window.MutationObserver) {
new MutationObserver(function () {
each(document.querySelectorAll("[data-bundlebee-fbt]:not([data-bb-init])"), initFbt);
}).observe(document.body, { childList: true, subtree: true });
}
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
})();

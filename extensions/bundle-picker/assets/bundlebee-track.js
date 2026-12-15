/* BundleBee bundlebee-track.js: generated from storefront/, do not edit. */
(function () {
"use strict";
if (window["__bb_track"]) return;
window["__bb_track"] = true;
function each(list, run) {
for (var i = 0; i < list.length; i += 1) run(list[i], i);
}
var OFFER = ".bundlebee-offer, .bundlebee-fbt";
var ADD_FORM = /\/cart\/add/;
var tag = document.querySelector("script[data-bundlebee-track]");
var endpoint = (tag && tag.getAttribute("data-url")) || "/apps/bundlebee/track";
var counted = {};
var used = {};
var queue = [];
var timer = 0;
var lastAdd = 0;
function offerIdOf(element) {
var match = /(?:^|\s)bundlebee-look-([a-z0-9]+)(?:\s|$)/.exec(typeof element.className === "string" ? element.className : "");
return match ? match[1] : "";
}
function flush() {
window.clearTimeout(timer);
timer = 0;
if (!queue.length) return;
var body = JSON.stringify({ e: queue.splice(0, 30) });
try {
if (navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([body], { type: "application/json" }))) return;
if (window.fetch) window.fetch(endpoint, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(function () {});
} catch (e) {}
}
function count(id, code) {
var key = id + code;
if (!id || counted[key]) return;
counted[key] = 1;
queue.push([id, code]);
if (queue.length >= 30) flush();
else if (!timer) timer = window.setTimeout(flush, 1500);
}
function seen(id) {
count(id, "v");
}
function watch(element) {
if (element.getAttribute("data-bb-watched")) return;
element.setAttribute("data-bb-watched", "1");
var id = offerIdOf(element);
if (!id) return;
if (!("IntersectionObserver" in window)) {
if (element.offsetParent) seen(id);
return;
}
var observer = new IntersectionObserver(
function (entries) {
for (var i = 0; i < entries.length; i += 1) {
if (!entries[i].isIntersecting) continue;
seen(id);
observer.disconnect();
}
},
{ threshold: 0.5 },
);
observer.observe(element);
}
document.addEventListener("click", markUsed, true);
document.addEventListener("change", markUsed, true);
function markUsed(event) {
var card = event.target && event.target.closest && event.target.closest(OFFER);
var id = card ? offerIdOf(card) : "";
if (!id) return;
used[id] = 1;
seen(id);
count(id, "i");
}
var WAIT_FOR_ADD = 800;
var pending = null;
var pendingTimer = 0;
function confirmAdded(ids) {
for (var i = 0; i < ids.length; i += 1) {
seen(ids[i]);
count(ids[i], "a");
}
}
function added() {
var now = Date.now();
if (now - lastAdd < 1000) return;
lastAdd = now;
var ids = [];
each(document.querySelectorAll(OFFER), function (card) {
var id = offerIdOf(card);
if (!id || card.offsetParent === null) return;
if (!used[id] && !card.querySelector("[data-bundlebee-quantity]:checked")) return;
ids.push(id);
});
if (!ids.length) return;
pending = ids;
window.clearTimeout(pendingTimer);
pendingTimer = window.setTimeout(function () {
var waiting = pending;
pending = null;
if (waiting) confirmAdded(waiting);
}, WAIT_FOR_ADD);
}
function isAddRequest(input) {
var url = typeof input === "string" ? input : input && input.url;
return typeof url === "string" && ADD_FORM.test(url);
}
if (window.fetch) {
var nativeFetch = window.fetch;
window.fetch = function (input) {
var call = nativeFetch.apply(this, arguments);
try {
if (pending && isAddRequest(input)) {
var ids = pending;
pending = null;
window.clearTimeout(pendingTimer);
call.then(
function (response) {
if (response && response.ok) confirmAdded(ids);
},
function () {},
);
}
} catch (e) {
}
return call;
};
}
document.addEventListener(
"submit",
function (event) {
if (event.target instanceof HTMLFormElement && ADD_FORM.test(event.target.getAttribute("action") || "")) added();
},
true,
);
document.addEventListener(
"click",
function (event) {
var button = event.target.closest && event.target.closest('button, input[type="submit"]');
if (!button || (button.type && button.type !== "submit")) return;
var form = button.form || button.closest("form");
if (form && ADD_FORM.test(form.getAttribute("action") || "")) added();
},
true,
);
document.addEventListener("visibilitychange", function () {
if (document.visibilityState === "hidden") flush();
});
window.addEventListener("pagehide", flush);
function start() {
each(document.querySelectorAll(OFFER), watch);
window.setTimeout(function () {
each(document.querySelectorAll(OFFER), watch);
}, 2000);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
})();

// BundleBee changed the cart (a gift, another size of a pack): have the theme's cart drawer show it without a refresh.
// The drawer is redrawn once, and only after the theme's own cart requests are done, so the redraw is the last word and
// shows the cart as it finally is (the theme draws the drawer from the answer to its own add, which can be older).
var busy = 0;
var wanted = false;
var since = 0;
var redrawTimer = 0;

function settle() {
  window.clearTimeout(redrawTimer);
  if (!wanted) return;
  if (!since) since = Date.now();
  redrawTimer = window.setTimeout(function () {
    // never wait for ever on a request that does not come back
    if (busy > 0 && Date.now() - since < 8000) {
      settle();
      return;
    }
    wanted = false;
    since = 0;
    refreshTheme();
  }, 350);
}

// Shared with the add-to-cart script: how many cart requests are on their way. Shopify's cart can lose an item when two
// adds reach it together, so the other sizes of a pack wait until the theme's own add is done.
window.__bbBusy = 0;

function cartRequestStarted() {
  busy += 1;
  window.__bbBusy = busy;
}

function cartRequestEnded() {
  busy = Math.max(0, busy - 1);
  window.__bbBusy = busy;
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

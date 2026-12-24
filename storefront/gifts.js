// ---- free gifts ----------------------------------------------------------------------------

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
  // The look the merchant chose in the app: only plain #rrggbb colours are ever put into the page's style.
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

/** A gift limited to chosen products needs one of them in the cart; with no list it is for everything. */
function hasProduct(cart, gift) {
  if (!gift.products || !gift.products.length) return true;
  return cart.items.some(function (item) {
    return !(item.properties && item.properties[REF]) && gift.products.indexOf(Number(item.product_id)) !== -1;
  });
}

/** True on the product page of one of the gift's chosen products (the tag carries the page's product id). */
function onGiftPage(gift) {
  var id = Number(gifts.node.getAttribute("data-product"));
  return !!id && !!gift.products && gift.products.indexOf(id) !== -1;
}

/** One pass: add or remove gift lines to match the cart. Returns true when the cart was changed. */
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
      // A short confirmation, not a permanent bar: shown for 3 seconds, faded out, then hidden. It comes back only when the gift is earned again.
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
  // After a change the cart is read once, to tell the theme; the check that follows uses that same read.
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
      // A change can unlock something else, so look once more (a few times at most). If the cart changed meanwhile, read it afresh.
      if ((result || again) && (depth || 0) < 3) {
        syncGifts((depth || 0) + 1, again || !result ? null : result.cart);
        return;
      }
      // Whoever asked to be told when the gifts are settled (Buy it now, on its way to the checkout) hears it now.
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
  // Buy it now asks for the gifts to be settled before it leaves for the checkout.
  document.addEventListener("bundlebee:sync-gifts", function (event) {
    var done = event.detail && event.detail.done;
    if (typeof done === "function") waiting.push(done);
    syncGifts(0);
  });
}


if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initGifts);
else initGifts();

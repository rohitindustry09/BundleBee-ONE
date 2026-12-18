// ---- mix and match -------------------------------------------------------------------------
// Each product has a stepper: + and - only change the number on the page. Nothing goes to the cart until the
// shopper presses the theme's own Add to cart: then the chosen products go in, the way the theme adds one.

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

/** What is already in the cart counts toward the mix, so the bar keeps its place after products are added. */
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
      /* the bar shows what is chosen on the page */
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
  // The cart can change without this block: the theme's own add, its drawer, another tab.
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

/**
 * The shopper presses the theme's Add to cart. If products are chosen, the ones other than this page's own go into
 * the cart first (tagged as one block); this page's own product goes through the theme with the chosen quantity
 * and variant, so the theme reacts as it always does. If only other products are chosen, they are added and the
 * theme's own add is skipped, since it would add this page's product too.
 */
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
  // Until the theme's own add has started, the cart holds the block with one line missing.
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
        // the theme's own add takes a moment: then look at the cart again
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
  // A theme that redraws the product section brings a fresh block: set it up too.
  if (window.MutationObserver) {
    new MutationObserver(function () {
      each(document.querySelectorAll("[data-bundlebee-mix]:not([data-bb-init])"), initMix);
    }).observe(document.body, { childList: true, subtree: true });
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

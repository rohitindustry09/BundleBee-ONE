// ---- frequently bought together ------------------------------------------------------------

function priceOf(control) {
  if (!control) return 0;
  if (control.tagName === "SELECT") {
    var option = control.options[control.selectedIndex];
    return Number(option ? option.getAttribute("data-price") : 0) || 0;
  }
  return Number(control.getAttribute("data-price")) || 0;
}

/** The discount on a complete set, in cents (0 unless every suggestion is ticked). */
function fbtDiscount(root, chosen, total) {
  var ticked = chosen.length;
  var kind = root.getAttribute("data-kind");
  var value = Number(root.getAttribute("data-value")) || 0;
  var setSize = Number(root.getAttribute("data-set-size")) || 0;
  if (ticked < setSize || kind === "none") return 0;
  var cents = Math.round(value * 100 * currencyRate());
  var off = 0;
  // Checkout takes the percentage off each line and rounds that line to the cent, so add it up line by line too.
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

/** Sets a number's text; if it changed, it gives a small nudge so the shopper notices. */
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

/**
 * The shopper adds with the theme's own Add to cart button, as always. When they press it and other products
 * are ticked, those go into the cart first, then the press carries on exactly as the theme would have handled
 * it, so its drawer, notice or redirect shows everything already in the cart. Nothing here draws a button.
 */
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
  // Until the theme's own add has started, the cart holds the set with one line missing.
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

// Follow the theme's own variant picker for the product on this page.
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
  // A theme that redraws the product section when a variant changes brings a fresh card: set it up too.
  if (window.MutationObserver) {
    new MutationObserver(function () {
      each(document.querySelectorAll("[data-bundlebee-fbt]:not([data-bb-init])"), initFbt);
    }).observe(document.body, { childList: true, subtree: true });
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

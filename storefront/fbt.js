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
function fbtDiscount(root, total, ticked) {
  var kind = root.getAttribute("data-kind");
  var value = Number(root.getAttribute("data-value")) || 0;
  var setSize = Number(root.getAttribute("data-set-size")) || 0;
  if (ticked < setSize || kind === "none") return 0;
  var cents = Math.round(value * 100 * currencyRate());
  var off = 0;
  if (kind === "percent") off = Math.round((total * value) / 100);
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
  var off = fbtDiscount(root, total, chosen.length);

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
  var add = root.querySelector("[data-bundlebee-fbt-add]");
  if (add) add.disabled = chosen.length === 0;
}

function fbtStatus(root, message, isError) {
  var node = root.querySelector("[data-bundlebee-fbt-status]");
  if (!node) return;
  node.hidden = !message;
  node.textContent = message || "";
  node.classList.toggle("is-error", Boolean(isError));
}

function fbtAdd(root, items, button) {
  if (!items.length) return;
  if (items.length > 1) {
    var gid = newGroup(items.length);
    items.forEach(function (item) {
      withGroup(item, gid);
    });
  }
  if (button) button.disabled = true;
  fbtStatus(root, "", false);
  addToCart(items)
    .then(function () {
      fbtStatus(root, root.getAttribute("data-added") || "", false);
      if (button) {
        button.classList.add("is-added");
        window.setTimeout(function () {
          button.classList.remove("is-added");
        }, 1800);
      }
      return announceCartChange();
    })
    .then(function () {
      if (root.getAttribute("data-redirect") === "true") window.location.href = "/cart";
    })
    .catch(function () {
      fbtStatus(root, root.getAttribute("data-failed") || "", true);
    })
    .then(function () {
      if (button) button.disabled = false;
      updateFbt(root);
    });
}

/** The theme's own Add to cart button on its product form, or null when the page has none. */
function themeSubmit() {
  var forms = document.querySelectorAll('form[action*="/cart/add"]');
  for (var i = 0; i < forms.length; i += 1) {
    var button = forms[i].querySelector('[type="submit"], button[name="add"]');
    if (button) return button;
  }
  return null;
}

/**
 * Add the selected items the way the theme adds a product: the other products go in first, then the
 * theme's own Add to cart button is pressed for this page's product, so the theme does whatever it
 * always does (opens its cart drawer, shows its notice, goes to the cart) with everything already
 * in the cart. Without a theme button on the page, the items are added directly.
 */
function addSelected(root, button) {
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
  var themeButton = themeSubmit();

  if (!main || !themeButton || themeButton.disabled) {
    fbtAdd(
      root,
      chosen.map(function (entry) {
        return { id: entry.variant, quantity: 1 };
      }),
      button,
    );
    return;
  }

  var current = themeFields("id")[0];
  if (current && String(current.value) !== String(main.variant)) setThemeVariant(main.variant);
  button.disabled = true;
  fbtStatus(root, "", false);
  if (others.length) {
    var group = newGroup(others.length + 1);
    others.forEach(function (item) {
      withGroup(item, group);
    });
    tagThemeForm(group);
  }
  (others.length ? addToCart(others) : Promise.resolve())
    .then(function () {
      themeButton.click();
    })
    .catch(function () {
      fbtStatus(root, root.getAttribute("data-failed") || "", true);
    })
    .then(function () {
      button.disabled = false;
    });
}

function initFbt(root) {
  updateFbt(root);
  // Look like the theme's own Add to cart button, so the card belongs on the page.
  var themed = themeSubmit();
  var add = root.querySelector("[data-bundlebee-fbt-add]");
  if (themed && add && themed.className) add.className = themed.className + " bundlebee-fbt__add bundlebee-fbt__add--themed";
  root.addEventListener("change", function () {
    updateFbt(root);
  });
  root.addEventListener("click", function (event) {
    var button = event.target.closest && event.target.closest("button");
    if (!button || !root.contains(button)) return;
    if (button.hasAttribute("data-bundlebee-fbt-add")) {
      addSelected(root, button);
    } else if (button.hasAttribute("data-bundlebee-fbt-add-one")) {
      var li = button.closest("[data-bundlebee-fbt-item]");
      var control = li && li.querySelector("[data-bundlebee-fbt-variant]");
      if (control) fbtAdd(root, [{ id: Number(control.value), quantity: 1 }], button);
    }
  });
  // Follow the theme's own variant picker for the product on this page.
  document.addEventListener("change", function (event) {
    var target = event.target;
    if (!target || target.name !== "id" || !target.form || !isCartForm(target.form)) return;
    var main = root.querySelector("[data-main] select[data-bundlebee-fbt-variant]");
    if (main && main.querySelector('option[value="' + target.value + '"]')) {
      main.value = target.value;
      updateFbt(root);
    }
  });
}


function start() {
  each(document.querySelectorAll("[data-bundlebee-fbt]"), initFbt);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

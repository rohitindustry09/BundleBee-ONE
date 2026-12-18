// ---- quantity rows (quantity breaks and buy-X-get-Y) ------------------------------------------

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

/** The variant ids picked for each unit of the chosen row, in order; empty without pickers. */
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

/** Variants chosen per unit: the first goes through the theme's own form, the rest are extra. */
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

/** Items a ticked card adds alongside the theme's own add (bundle partners, a reward, an upsell). */
function addItemsExtras(card) {
  var extras = [];
  each(card.querySelectorAll("[data-bundlebee-add-items]:checked"), function (input) {
    try {
      var items = JSON.parse(input.getAttribute("data-bundlebee-add-items") || "[]");
      if (Array.isArray(items)) extras = extras.concat(items);
    } catch (error) {
      /* skip a damaged payload */
    }
  });
  return extras;
}

// "Offer expires in 14:59". Display only; it hides itself at zero.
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

// Keep the highlighted border on the checked row, send its quantity to the theme, and keep an
// extras checkbox's highlight in step.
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

// Many themes add to the cart from the button's click and never send a submit, and some redraw their
// form when the variant changes and put the quantity back to 1. So the moment the shopper presses the
// theme's Add to cart, the chosen option's quantity is put on the form again, before the theme reads it.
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
    // A theme that adds from the click never sends a submit, so what the cards add alongside (the other sizes
    // of a pack, bundle partners) goes now, and the submit that follows a press on other themes must not repeat it.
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

/**
 * Some themes read the quantity from somewhere BundleBee cannot reach. So after the theme has added the product,
 * the cart is checked, and if fewer arrived than the shopper chose, the rest is added.
 */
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
              /* the cart stays as the theme made it */
            });
        }, 900);
      };
      check(1);
    })
    .catch(function () {
      /* the cart stays as the theme makes it */
    });
}

/** Set for a moment when a press already added the extras, so the submit that follows it does not add them twice. */
var addedOnClick = false;

/**
 * Adds what the cards need beside the theme's own add: the other sizes of a pack, bundle partners, an upsell.
 * Also sets the first size on the theme's form. Returns true when something was sent.
 */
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
  // keepalive lets this finish even if the theme's own submit navigates away.
  var send = nativeFetch || window.fetch;
  send("/cart/add.js", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: extras }),
    keepalive: true,
  })
    .then(announceCartChange)
    .catch(function () {
      /* The theme's own add already happened; there is no button here to show an error on. */
    });
  return true;
}

// Whenever the theme's own add-to-cart form is submitted, finish what the cards need. Nothing is
// prevented or delayed, so the theme's own behaviour is untouched.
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
  // A theme that redraws the product section when a variant changes brings fresh rows: set their quantity too.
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

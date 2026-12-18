// ---- quantity rows (quantity breaks and buy-X-get-Y) ------------------------------------------

// (the pick-a-size helpers, shared with the Buy it now script, are in helpers/packExtras.js)

function applyDefaultQuantities() {
  each(document.querySelectorAll(QO), function (card) {
    var quantity = checkedQuantity(card);
    if (quantity) setThemeQuantity(quantity);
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
  // The theme's own add starts just after the press. Shopify's cart can lose an item when two adds reach it at the same
  // moment, so if the theme is adding, wait for that to finish (for eight seconds at most) before sending the rest.
  // Until they are in, the cart script is told the pack is still being added, so it does not take it apart.
  window.__bbPending = (window.__bbPending || 0) + 1;
  window.setTimeout(function () {
    sendExtras(extras, 0);
  }, 50);
  return true;
}

function sendExtras(items, waited) {
  if (window.__bbBusy > 0 && waited < 8000) {
    window.setTimeout(function () {
      sendExtras(items, waited + 100);
    }, 100);
    return;
  }
  // keepalive lets this finish even if the theme's own submit navigates away.
  var send = nativeFetch || window.fetch;
  send("/cart/add.js", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: items }),
    keepalive: true,
  })
    .then(announceCartChange)
    .catch(function () {
      /* The theme's own add already happened; there is no button here to show an error on. */
    })
    .then(function () {
      window.__bbPending = Math.max(0, (window.__bbPending || 1) - 1);
    });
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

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
    if (passing) return;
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
    if (!button.form.checkValidity()) return;
    var form = button.form;
    var check = function () {
      if (wanted > 1) makeSureOfQuantity(form, wanted);
    };
    // Whatever the cards add alongside (the other sizes of a pack, bundle partners) goes in first; the press carries on after.
    if (!holdForExtras(event, function () {
      check();
      button.click();
    })) check();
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

/** What the cards add beside the theme's own add. Also sets the first size on the theme's form. */
function collectExtras() {
  var extras = [];
  each(document.querySelectorAll(".bundlebee-offer"), function (card) {
    if (card.hasAttribute("data-bundlebee-quantity-offer")) extras = extras.concat(quantityExtras(card));
    extras = extras.concat(addItemsExtras(card));
  });
  return extras;
}

var passing = false;
var heldAt = 0;

/**
 * The theme draws its cart drawer from the answer to its own add, so what the cards add alongside goes into the cart FIRST,
 * tagged as one block, and then the press carries on exactly as the theme would have handled it. The drawer is drawn once,
 * with everything in it. Until the theme's add has started the cart script is told the block is still being added, so it
 * does not take it apart. If the extras cannot be added the press still goes, untagged, so nothing is lost. Returns true
 * when the press was held.
 */
function holdForExtras(event, resume) {
  if (passing) return false;
  // a press while the first is still being added does nothing (for eight seconds at most, in case that never answers)
  if (heldAt && Date.now() - heldAt < 8000) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return true;
  }
  var extras = collectExtras();
  if (!extras.length) return false;
  event.preventDefault();
  event.stopImmediatePropagation();
  heldAt = Date.now();
  var gid = newGroup(extras.length + 1);
  extras.forEach(function (item) {
    withGroup(item, gid);
  });
  var release = holdPending();
  var carryOn = function (added) {
    if (added) tagThemeForm(gid);
    passing = true;
    try {
      resume();
    } finally {
      passing = false;
      heldAt = 0;
    }
    window.setTimeout(release, 1500);
  };
  addToCart(extras).then(
    function () {
      carryOn(true);
    },
    function () {
      carryOn(false);
    },
  );
  return true;
}

// Many themes submit the form itself (Enter in a field, or a button that is not the one clicked).
document.addEventListener(
  "submit",
  function (event) {
    var form = event.target;
    if (!isCartForm(form)) return;
    holdForExtras(event, function () {
      if (form.requestSubmit) form.requestSubmit(event.submitter || undefined);
      else form.submit();
    });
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

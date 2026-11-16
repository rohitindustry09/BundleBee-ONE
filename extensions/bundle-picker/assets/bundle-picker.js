/* BundleBee's product-page cards have no add-to-cart button of their own. The shopper picks a row
   (a quantity, or the whole bundle), then uses the theme's own "Add to cart" button as normal, so
   the theme's own cart drawer, notifications and analytics keep working. This script only:
   - sets the theme's quantity (and variant) fields to match the chosen row, and
   - on submit, adds anything extra that the theme's own form cannot (bundle partners, other
     variants) with one background request. */
(function () {
  "use strict";

  var ADD_TO_CART_FORM = /\/cart\/add(\.js)?(\?|$)/;

  function isCartForm(form) {
    return form instanceof HTMLFormElement && ADD_TO_CART_FORM.test(form.getAttribute("action") || "");
  }

  /** Each of the theme's own add-to-cart forms, with the fields this script sets. */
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

  function setThemeQuantity(quantity) {
    themeFields("quantity").forEach(function (field) {
      setField(field, quantity);
    });
  }

  function setThemeVariant(variantId) {
    themeFields("id").forEach(function (field) {
      setField(field, variantId);
    });
  }

  /** The row the shopper has chosen in a quantity card, or null. */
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
    for (var i = 0; i < selects.length; i += 1) {
      if (selects[i].value) ids.push(selects[i].value);
    }
    return ids;
  }

  /** A card that is on screen: make the theme's quantity match its chosen row from the start. */
  function applyDefaultQuantities() {
    document.querySelectorAll("[data-bundlebee-quantity-offer]").forEach(function (card) {
      var quantity = checkedQuantity(card);
      if (quantity) setThemeQuantity(quantity);
    });
  }

  // "Offer expires in 14:59". Display only; it hides itself at zero.
  function startTimers() {
    document.querySelectorAll("[data-bundlebee-timer]").forEach(function (node) {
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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      applyDefaultQuantities();
      startTimers();
    });
  } else {
    applyDefaultQuantities();
    startTimers();
  }

  // Keep the highlighted border on the checked row, and send its quantity to the theme.
  document.addEventListener("change", function (event) {
    var input = event.target.closest && event.target.closest(".bundlebee-offer__radio");
    if (!input) return;
    var card = input.closest(".bundlebee-offer");
    if (!card) return;
    var rowQuantity = input.getAttribute("data-bundlebee-quantity");
    if (rowQuantity) setThemeQuantity(Number(rowQuantity));
    var options = card.querySelectorAll(".bundlebee-offer__option");
    for (var i = 0; i < options.length; i += 1) {
      options[i].classList.toggle("is-selected", options[i].contains(input));
    }
  });

  function addToCart(items) {
    if (!items.length) return;
    // keepalive lets this finish even if the theme's own submit navigates away.
    fetch("/cart/add.js", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: items }),
      keepalive: true,
    }).catch(function () {
      /* The theme's own add already happened; there is no button here to show an error on. */
    });
  }

  /** Variants chosen per unit: the first goes through the theme's own form, the rest are extra. */
  function quantityExtras(card) {
    var row = checkedRow(card);
    var variants = unitVariants(row);
    if (variants.length === 0) {
      var quantity = checkedQuantity(card);
      if (quantity) setThemeQuantity(quantity);
      return [];
    }
    var counts = {};
    var order = [];
    variants.forEach(function (id) {
      if (!counts[id]) {
        counts[id] = 0;
        order.push(id);
      }
      counts[id] += 1;
    });
    setThemeVariant(order[0]);
    setThemeQuantity(counts[order[0]]);
    return order.slice(1).map(function (id) {
      return { id: id, quantity: counts[id] };
    });
  }

  /** The bundle card's partners, when its "complete the bundle" row is checked. */
  function bundleExtras(card) {
    var checked = card.querySelector("[data-bundlebee-add-items]:checked");
    if (!checked) return [];
    try {
      var items = JSON.parse(checked.getAttribute("data-bundlebee-add-items") || "[]");
      return Array.isArray(items) ? items : [];
    } catch (error) {
      return [];
    }
  }

  // Whenever the theme's own add-to-cart form is submitted, finish what the cards need. Nothing is
  // prevented or delayed, so the theme's own behaviour is untouched.
  document.addEventListener(
    "submit",
    function (event) {
      if (!isCartForm(event.target)) return;
      var extras = [];
      document.querySelectorAll(".bundlebee-offer").forEach(function (card) {
        extras = extras.concat(
          card.hasAttribute("data-bundlebee-quantity-offer") ? quantityExtras(card) : bundleExtras(card),
        );
      });
      addToCart(extras);
    },
    true,
  );
})();

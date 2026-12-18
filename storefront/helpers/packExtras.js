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

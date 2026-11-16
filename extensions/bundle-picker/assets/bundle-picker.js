/* BundleBee's "Complete the bundle" card: a shopper picks one radio (this product alone, or the
   whole bundle), then one click adds exactly that choice to the cart. */
(function () {
  "use strict";

  function selectedItems(card) {
    var checked = card.querySelector("[data-bundlebee-items]:checked");
    if (!checked) return null;
    try {
      var items = JSON.parse(checked.getAttribute("data-bundlebee-items"));
      return Array.isArray(items) && items.length ? items : null;
    } catch (error) {
      return null;
    }
  }

  // Keep the highlighted border on whichever option is actually checked.
  document.addEventListener("change", function (event) {
    var input = event.target.closest(".bundlebee-offer__radio");
    if (!input) return;
    var card = input.closest(".bundlebee-offer");
    if (!card) return;
    var options = card.querySelectorAll(".bundlebee-offer__option");
    for (var i = 0; i < options.length; i += 1) {
      options[i].classList.toggle("is-selected", options[i].contains(input));
    }
  });

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-bundlebee-add]");
    if (!button) return;
    var card = button.closest(".bundlebee-offer");
    if (!card) return;
    var items = selectedItems(card);
    if (!items) return;

    var error = card.querySelector("[data-bundlebee-error]");
    if (error) error.hidden = true;
    button.disabled = true;

    fetch("/cart/add.js", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: items }),
    })
      .then(function (response) {
        if (!response.ok) throw new Error("add failed");
        window.location.href = window.Shopify && window.Shopify.routes && window.Shopify.routes.root
          ? window.Shopify.routes.root + "cart"
          : "/cart";
      })
      .catch(function () {
        button.disabled = false;
        if (error) error.hidden = false;
      });
  });
})();

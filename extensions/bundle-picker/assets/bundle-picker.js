/* BundleBee's "Complete the bundle" card has no button of its own. A shopper picks a radio (this
   product alone, or the whole bundle), then uses the theme's own "Add to cart" button as normal —
   that still adds the main product with whatever variant the shopper chose. If "Complete the
   bundle" is checked, this also adds the partner products alongside it, in the background. */
(function () {
  "use strict";

  var ADD_TO_CART_FORM = /\/cart\/add(\.js)?(\?|$)/;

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

  // Whenever any "add to cart" form on the page is submitted (the theme's own form, whatever
  // theme it is), add the checked bundle's partner products alongside it. Nothing is prevented or
  // delayed here, so the theme's own add-to-cart behaviour (cart drawer, notifications, analytics)
  // is untouched; this only adds one extra, independent request.
  document.addEventListener(
    "submit",
    function (event) {
      var form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (!ADD_TO_CART_FORM.test(form.getAttribute("action") || "")) return;

      var cards = document.querySelectorAll(".bundlebee-offer");
      cards.forEach(function (card) {
        var checked = card.querySelector("[data-bundlebee-add-items]:checked");
        if (!checked) return;
        var items;
        try {
          items = JSON.parse(checked.getAttribute("data-bundlebee-add-items") || "[]");
        } catch (error) {
          return;
        }
        if (!Array.isArray(items) || !items.length) return;

        // keepalive lets this finish even if the theme's own submit navigates or closes the page.
        fetch("/cart/add.js", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: items }),
          keepalive: true,
        }).catch(function () {
          /* The theme's own add already happened; a merchant can see a missing partner item in the
             cart and knows to try again. There is no button here to show an error on. */
        });
      });
    },
    true,
  );
})();

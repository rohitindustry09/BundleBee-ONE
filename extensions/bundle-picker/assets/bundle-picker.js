/* BundleBee's "Complete the bundle" card: one click adds every product in the bundle to the cart. */
(function () {
  "use strict";

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-bundlebee-add]");
    if (!button) return;
    var card = button.closest(".bundlebee-offer");
    if (!card) return;

    var nodes = card.querySelectorAll("[data-bundlebee-variant]");
    var items = [];
    for (var i = 0; i < nodes.length; i += 1) {
      var id = nodes[i].getAttribute("data-bundlebee-variant");
      var quantity = parseInt(nodes[i].getAttribute("data-bundlebee-quantity"), 10) || 1;
      if (id) items.push({ id: id, quantity: quantity });
    }
    if (!items.length) return;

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

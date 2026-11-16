  /** Tell the theme the cart changed: common events, and the cart count bubbles most themes have. */
  function announceCartChange() {
    return getCart()
      .then(function (cart) {
        ["cart:updated", "cart:refresh", "cart-drawer:refresh", "bundlebee:cart-updated"].forEach(function (name) {
          document.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { cart: cart } }));
        });
        var counters = document.querySelectorAll(".cart-count-bubble span, [data-cart-count], .cart-count, #CartCount");
        for (var i = 0; i < counters.length; i += 1) counters[i].textContent = String(cart.item_count);
        return cart;
      })
      .catch(function () {
        return null;
      });
  }

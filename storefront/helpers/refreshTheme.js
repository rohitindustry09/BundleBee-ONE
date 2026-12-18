  var DRAWER = "cart-drawer, #CartDrawer, #cart-drawer, .cart-drawer, [data-cart-drawer]";
  /** Makes the theme redraw its cart after BundleBee changed it: through its own cart-update message, or by redrawing its drawer. */
  function refreshTheme(cart) {
    try {
      if (typeof publish === "function" && typeof PUB_SUB_EVENTS !== "undefined") {
        publish(PUB_SUB_EVENTS.cartUpdate, { source: "bundlebee", cartData: cart });
        return;
      }
    } catch (error) {
      /* go on to the drawer */
    }
    var drawer = document.querySelector(DRAWER);
    var section = drawer && drawer.closest(".shopify-section");
    if (!section || !section.id || !nativeFetch) return;
    var id = section.id.replace("shopify-section-", "");
    nativeFetch("/?sections=" + encodeURIComponent(id))
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (data) {
        if (!data || !data[id]) return;
        var fresh = new DOMParser().parseFromString(data[id], "text/html").querySelector(DRAWER);
        if (fresh) drawer.innerHTML = fresh.innerHTML;
      })
      .catch(function () {
        /* the drawer stays as the theme drew it */
      });
  }

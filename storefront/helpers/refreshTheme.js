  var DRAWER = "cart-drawer, #CartDrawer, #cart-drawer, .cart-drawer, [data-cart-drawer]";
  /**
   * Makes the theme's cart drawer show the cart as it is now, drawn from the drawer's own section the way the theme draws it.
   * The theme's own cart-update message is not used: in Dawn it pastes the cart PAGE's items into the drawer, which drops the
   * drawer's form and leaves the Check out button with nothing to submit.
   */
  function refreshTheme() {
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
        if (!fresh) return;
        var inner = drawer.querySelector(".drawer__inner");
        var freshInner = fresh.querySelector(".drawer__inner");
        var dialog = drawer.querySelector("dialog");
        var freshDialog = fresh.querySelector("dialog");
        if (inner && freshInner) {
          // A Dawn drawer keeps its overlay, its open state and their listeners: only the panel inside is replaced.
          inner.innerHTML = freshInner.innerHTML;
          drawer.classList.toggle("is-empty", fresh.classList.contains("is-empty"));
        } else if (dialog && freshDialog) {
          // A drawer that is a <dialog> (Horizon) is kept too: replacing it would shut an open drawer on the shopper.
          dialog.innerHTML = freshDialog.innerHTML;
        } else {
          drawer.innerHTML = fresh.innerHTML;
        }
      })
      .catch(function () {
        /* the drawer stays as the theme drew it */
      });
  }

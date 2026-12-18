// BundleBee changed the cart (a gift, another size of a pack): have the theme's cart show it without a refresh.
document.addEventListener("bundlebee:cart-updated", function (event) {
  refreshTheme(event.detail && event.detail.cart);
});

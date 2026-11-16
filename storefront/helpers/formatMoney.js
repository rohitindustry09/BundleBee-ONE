  /** The store's money format applied to an amount in cents. */
  function formatMoney(cents, format) {
    var shopify = window.Shopify;
    if (shopify && typeof shopify.formatMoney === "function") {
      try {
        return shopify.formatMoney(cents, format);
      } catch (error) {
        /* fall through to Intl */
      }
    }
    var currency = (shopify && shopify.currency && shopify.currency.active) || "USD";
    try {
      return new Intl.NumberFormat(undefined, { style: "currency", currency: currency }).format(cents / 100);
    } catch (error) {
      return (cents / 100).toFixed(2);
    }
  }

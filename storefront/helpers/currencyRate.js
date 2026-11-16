  /** Shopify's rate from the store's currency to the shopper's (1 when there is no conversion). */
  function currencyRate() {
    var rate = window.Shopify && window.Shopify.currency ? Number(window.Shopify.currency.rate) : 1;
    return rate > 0 ? rate : 1;
  }

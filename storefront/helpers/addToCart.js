  function addToCart(items) {
    return post("/cart/add.js", { items: items });
  }

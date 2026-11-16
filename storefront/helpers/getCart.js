  function getCart() {
    var send = nativeFetch || window.fetch;
    return send("/cart.js", { headers: { Accept: "application/json" } }).then(function (response) {
      if (!response.ok) throw new Error("Cart request failed");
      return response.json();
    });
  }

  function post(url, body) {
    var send = nativeFetch || window.fetch;
    return send(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    }).then(function (response) {
      if (!response.ok) {
        return response.json().then(
          function (problem) {
            throw new Error(problem.description || problem.message || "Cart request failed");
          },
          function () {
            throw new Error("Cart request failed");
          },
        );
      }
      return response.json();
    });
  }

  function setThemeQuantity(quantity) {
    themeFields("quantity").forEach(function (field) {
      setField(field, quantity);
    });
  }

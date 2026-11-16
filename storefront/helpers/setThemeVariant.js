  function setThemeVariant(variantId) {
    themeFields("id").forEach(function (field) {
      setField(field, variantId);
    });
  }

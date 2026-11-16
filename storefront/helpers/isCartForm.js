  // ---- small helpers -------------------------------------------------------------------------
  function isCartForm(form) {
    return form instanceof HTMLFormElement && ADD_TO_CART_FORM.test(form.getAttribute("action") || "");
  }

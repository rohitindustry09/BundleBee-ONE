  function setThemeQuantity(quantity) {
    var fields = themeFields("quantity");
    if (!fields.length) {
      // Some themes hide the quantity box and send no quantity at all: give the form one to send.
      var forms = document.querySelectorAll('form[action*="/cart/add"]');
      var form = null;
      for (var i = 0; i < forms.length; i += 1) {
        if (isCartForm(forms[i])) {
          form = forms[i];
          break;
        }
      }
      if (!form) return;
      var input = document.createElement("input");
      input.type = "hidden";
      input.name = "quantity";
      form.appendChild(input);
      fields = [input];
    }
    fields.forEach(function (field) {
      setField(field, quantity);
    });
  }

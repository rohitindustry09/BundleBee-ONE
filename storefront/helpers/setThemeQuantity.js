  function setThemeQuantity(quantity) {
    var fields = themeFields("quantity");
    if (!fields.length) {
      // Some themes hide the quantity box and send no quantity at all: give the form one to send.
      var forms = document.querySelectorAll('form[action*="/cart/add"]');
      fields = [];
      for (var i = 0; i < forms.length; i += 1) {
        if (!isCartForm(forms[i]) || !forms[i].querySelector('[name="id"]')) continue;
        var input = document.createElement("input");
        input.type = "hidden";
        input.name = "quantity";
        forms[i].appendChild(input);
        fields.push(input);
      }
    }
    fields.forEach(function (field) {
      setField(field, quantity);
    });
  }

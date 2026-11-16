  function themeFields(name) {
    var found = [];
    var inputs = document.querySelectorAll('[name="' + name + '"]');
    for (var i = 0; i < inputs.length; i += 1) {
      if (inputs[i].form && isCartForm(inputs[i].form)) found.push(inputs[i]);
    }
    return found;
  }

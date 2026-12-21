// Runs the moment the page reaches BundleBee: the offers show at once, but the main script is loaded after the theme's own
// scripts. An Add to cart pressed in between would add a single size on its own, so the press is held here and carried out
// by the main script when it starts. Never held for ever: after four seconds it goes through as the theme would have it.
(function () {
  if (window.__bbEarly) return;
  var CART = /\/cart\/add(\.js)?(\?|$)/;
  var state = (window.__bbEarly = { press: null, done: false, timer: 0 });
  function isCartForm(form) {
    return form instanceof HTMLFormElement && CART.test(form.getAttribute("action") || "");
  }
  function hold(event) {
    var target = event.target;
    var button = target && target.closest ? target.closest('button, input[type="submit"]') : null;
    var form = event.type === "submit" ? target : button && button.form;
    if (!isCartForm(form)) return;
    if (event.type === "click" && (button.disabled || (button.type && button.type !== "submit"))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    state.press = { form: form, button: event.type === "click" ? button : event.submitter || null };
  }
  state.release = function () {
    if (state.done) return;
    state.done = true;
    window.clearTimeout(state.timer);
    document.removeEventListener("click", hold, true);
    document.removeEventListener("submit", hold, true);
    var press = state.press;
    state.press = null;
    if (!press) return;
    if (press.button && press.button.isConnected) press.button.click();
    else if (press.form.requestSubmit) press.form.requestSubmit();
  };
  document.addEventListener("click", hold, true);
  document.addEventListener("submit", hold, true);
  state.timer = window.setTimeout(state.release, 4000);
})();

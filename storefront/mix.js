// ---- mix and match -------------------------------------------------------------------------

function updateMix(root) {
  var choose = Number(root.getAttribute("data-choose")) || 0;
  var pool = (root.getAttribute("data-pool") || "").split(",").filter(Boolean);
  var progress = root.querySelector("[data-bundlebee-mix-progress]");
  if (!progress || !choose) return;
  getCart()
    .then(function (cart) {
      var have = 0;
      cart.items.forEach(function (item) {
        var own = item.properties && item.properties[REF];
        if (!own && pool.indexOf(String(item.product_id)) !== -1) have += item.quantity;
      });
      var rest = have % choose;
      if (have > 0 && rest === 0) {
        progress.textContent = root.getAttribute("data-message-done") || "";
        progress.classList.add("is-done");
        return;
      }
      progress.classList.remove("is-done");
      var template = root.getAttribute("data-message-more") || "";
      progress.textContent = template
        .replace("[have]", String(rest))
        .replace("[need]", String(choose))
        .replace("[more]", String(choose - rest));
    })
    .catch(function () {
      progress.textContent = "";
    });
}

function initMix(root) {
  updateMix(root);
  root.addEventListener("click", function (event) {
    var button = event.target.closest && event.target.closest("[data-bundlebee-mix-add]");
    if (!button) return;
    var li = button.closest("li");
    var control = li && li.querySelector("[data-bundlebee-mix-variant]");
    if (!control) return;
    button.disabled = true;
    addToCart([{ id: Number(control.value), quantity: 1 }])
      .then(announceCartChange)
      .then(function () {
        updateMix(root);
      })
      .catch(function () {
        /* the button comes back below; the shopper can try again */
      })
      .then(function () {
        button.disabled = false;
      });
  });
  document.addEventListener("bundlebee:cart-updated", function () {
    updateMix(root);
  });
}


function start() {
  each(document.querySelectorAll("[data-bundlebee-mix]"), initMix);
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();

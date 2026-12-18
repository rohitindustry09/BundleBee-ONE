// "Buy it now" goes to the checkout without the cart, so the other sizes of a pack and the free gift would be left behind.
// On a page with BundleBee offers or gifts, everything goes into the cart first and the checkout starts from there.
var buying = false;
var handOver = false;

// Shopify's own "Buy it now" (the same on every theme), or a theme's own Buy now button that submits its product form to the
// checkout (a button named "checkout"). The cart's and the drawer's Check out buttons belong to other forms and are left alone.
var BUY_NOW = '.shopify-payment-button__button--unbranded, [data-bundlebee-buy-now], button[name="checkout"], input[name="checkout"]';

function buyNowButton(event) {
  var path = event.composedPath ? event.composedPath() : [event.target];
  for (var i = 0; i < path.length; i += 1) {
    var node = path[i];
    if (node && node.matches && node.matches(BUY_NOW)) return node;
  }
  return null;
}

/** The product the theme's form would add: its variant, quantity and line properties. */
function formItem(form) {
  var data = new FormData(form);
  var item = { id: Number(data.get("id")), quantity: Number(data.get("quantity")) || 1, properties: {} };
  data.forEach(function (value, key) {
    var named = /^properties\[(.+)\]$/.exec(key);
    if (named && value !== "") item.properties[named[1]] = String(value);
  });
  var plan = String(data.get("selling_plan") || "");
  if (/^\d+$/.test(plan)) item.selling_plan = Number(plan);
  return item;
}

/** Asks the gift script to bring the cart up to date and waits for its answer, for three seconds at most. */
function giftsSettled() {
  if (!document.querySelector("[data-bundlebee-gifts]")) return Promise.resolve();
  return new Promise(function (resolve) {
    var timer = window.setTimeout(resolve, 3000);
    var done = function () {
      window.clearTimeout(timer);
      resolve();
    };
    document.dispatchEvent(new CustomEvent("bundlebee:sync-gifts", { detail: { done: done } }));
  });
}

function toCheckout() {
  var root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || "/";
  var url = root + "checkout";
  if (document.dispatchEvent(new CustomEvent("bundlebee:checkout", { cancelable: true, detail: { url: url } }))) window.location.href = url;
}

function buyNow(form, button) {
  var extras = [];
  each(document.querySelectorAll(".bundlebee-offer"), function (card) {
    if (card.hasAttribute("data-bundlebee-quantity-offer")) extras = extras.concat(quantityExtras(card));
    extras = extras.concat(addItemsExtras(card));
  });
  var main = formItem(form);
  if (extras.length) {
    var gid = newGroup(extras.length + 1);
    main.properties[GROUP] = gid;
    extras.forEach(function (item) {
      withGroup(item, gid);
    });
  }
  buying = true;
  window.setTimeout(function () {
    buying = false;
  }, 8000);
  post("/cart/add.js", { items: [main].concat(extras) })
    .then(giftsSettled)
    .then(toCheckout)
    .catch(function () {
      // the cart refused (sold out, a limit): the theme's own Buy it now deals with it, as it would have
      buying = false;
      handOver = true;
      button.click();
      handOver = false;
    });
}

document.addEventListener(
  "click",
  function (event) {
    if (handOver) return;
    var button = buyNowButton(event);
    if (!button) return;
    var form = button.form || button.closest("form");
    if (!form || !isCartForm(form)) return;
    if (!document.querySelector(".bundlebee-offer, [data-bundlebee-gifts]")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (buying) return;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    buyNow(form, button);
  },
  true,
);

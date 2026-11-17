// Developer tool: renders every offer block into one fake product page and cart drawer
// (.preview/index.html) so the storefront look can be checked in a browser without a theme.
// Usage: node scripts/preview-storefront.mjs   then open .preview/index.html through any static server.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Liquid } from "liquidjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ext = resolve(root, "extensions/bundle-picker");
const P = (n) => `gid://shopify/Product/${n}`;
const art = (n, colour) =>
  "data:image/svg+xml," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#f4efe6"/><circle cx="40" cy="40" r="${18 + n * 2}" fill="none" stroke="${colour}" stroke-width="9"/></svg>`);
const colours = ["#c9962b", "#8a6d3b", "#b88a2e", "#a07a2a", "#d6a436"];
const names = ["Gold Solitaire Ring", "Gold Coin Pendant", "Gold Chain", "Gold Stud Earrings", "Gift Box"];
const prices = [30900, 12300, 21500, 9900, 1500];
const product = (n) => ({
  id: n,
  title: names[n - 1],
  url: `/products/p${n}`,
  available: true,
  featured_image: art(n, colours[n - 1]),
  selected_or_first_available_variant: { id: n * 10, price: prices[n - 1] },
  variants:
    n === 2
      ? [{ id: 20, title: "1g", price: prices[1], available: true }, { id: 21, title: "2g", price: prices[1] * 2, available: true }, { id: 22, title: "3g", price: prices[1] * 3, available: false }]
      : [{ id: n * 10, title: "Default", price: prices[n - 1], available: true }],
});
const info = (n) => ({ id: P(n), title: names[n - 1], handle: `p${n}`, image: art(n, colours[n - 1]), variantId: String(n * 10), priceCents: prices[n - 1], available: true });

const offers = [
  {
    id: "q1", appearance: { design: "cards", arrangement: "grid", accent: "#0f9d6b", soft: "#e6f7f0", radius: 16 }, type: "quantity", title: "Buy more, save more", enabled: true, productIds: [P(1)], badge: "Most popular", timerMinutes: 0,
    tiers: [
      { quantity: 1, kind: "percent", value: 0, label: "Single" },
      { quantity: 2, kind: "percent", value: 10, label: "Duo" },
      { quantity: 3, kind: "percent", value: 20, label: "Trio" },
    ],
  },
  { id: "g1", appearance: { design: "minimal", accent: "#111827", soft: "", radius: null }, type: "bogo", title: "Buy 1, get 1 free", enabled: true, buyProductIds: [P(1)], buyQuantity: 1, getProductIds: [], getQuantity: 1, reward: { kind: "free", value: 0 } },
  { id: "b1", type: "bundle", title: "Complete the set", enabled: true, anchorProductId: P(1), kind: "percent", value: 15, items: [{ productId: P(1), quantity: 1 }, { productId: P(2), quantity: 1 }] },
  { id: "up", type: "checkbox_upsell", title: "Gift box", enabled: true, hostProductIds: [P(1)], productId: P(5), reward: { kind: "percent", value: 50 }, label: "Add a gift box" },
  { id: "gf", type: "gift", title: "", enabled: true, giftProductId: P(4), quantity: 1, trigger: { kind: "quantity", value: 1 }, showOn: { kind: "all", collectionIds: [], productIds: [] } },
  { id: "m1", type: "mix_match", title: "Mix and save", enabled: true, productIds: [P(1), P(2), P(3)], choose: 3, kind: "percent", value: 15 },
  { id: "f1", type: "fbt", title: "Frequently bought together", enabled: true, mainProductId: P(1), productIds: [P(2), P(3)], kind: "percent", value: 10 },
];
const products = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [P(n), info(n)]));
const ctx = {
  product: product(1),
  shop: { money_format: "${{amount}}" },
  all_products: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`p${n}`, product(n)])),
  products,
};
const liquid = new Liquid({ root: [resolve(ext, "snippets")], extname: ".liquid", jsTruthy: false, globals: { all_products: ctx.all_products, shop: ctx.shop } });
liquid.registerFilter("t", (key) => ({ "bundlebee.cart_group": "Bundle" })[key] ?? key.split(".").pop().replace(/_/g, " "));
liquid.registerFilter("money", (cents) => `$${(cents / 100).toFixed(2)}`);
liquid.registerFilter("image_url", (image) => String(image));
const html = [];
for (const [index, offer] of offers.entries()) {
  html.push(await liquid.parseAndRender(`{% render 'bb_offers', product: product, offers: offers, products: products, uid: uid %}`, { ...ctx, offers: { v: 2, offers: [offer] }, uid: `u${index}` }));
}

const js = (file) => readFileSync(resolve(ext, "assets", file), "utf8");
const cartCss = new Function(`${/var CSS =[\s\S]*?;\n/.exec(js("bundlebee-cart.js"))[0]} return CSS;`)();
const css = readFileSync(resolve(ext, "assets/bundle-picker.css"), "utf8");
mkdirSync(resolve(root, ".preview"), { recursive: true });
writeFileSync(
  resolve(root, ".preview/index.html"),
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BundleBee preview</title>
<style>
:root{--bb-primary:#111;--bb-soft:#f3efe7;--bb-radius:12px}
body{margin:0;font:16px/1.5 Georgia,serif;background:#faf8f3;color:#1c1b19}
.page{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,440px);gap:40px;max-width:1100px;margin:32px auto;padding:0 20px}
.shot{aspect-ratio:1;background:#efe8d8 url("${art(1, "#c9962b")}") center/40% no-repeat;border-radius:4px}
h1{font-weight:400;margin:0 0 8px}
.button{display:block;width:100%;padding:16px;background:#1c1b19;color:#fff;border:0;font:inherit;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.drawer{margin-top:40px;border:1px solid #ddd;max-width:420px;background:#faf8f3}
.drawer table{width:100%;border-collapse:collapse}.drawer td{padding:16px;border-bottom:1px solid #e5e0d4;vertical-align:top}
@media(max-width:800px){.page{grid-template-columns:1fr}}
</style><style>${css}</style><style>${cartCss}</style></head><body>
<div class="page"><div class="shot"></div><div>
<h1>${names[0]}</h1><p>$309.00</p>
<div class="bundlebee-slot">${html.join("\n")}</div>
<form action="/cart/add" method="post"><input type="hidden" name="id" value="10"><button class="button" type="submit" name="add">Add to cart</button></form>
<div class="drawer"><table>
<tr class="cart-item bb-g" id="CartDrawer-Item-1"><td><span class="bb-g-tag">Bundle · 2</span><a href="/products/p1">Gold Solitaire Ring</a><br>$278.10</td></tr>
<tr class="cart-item bb-g" id="CartDrawer-Item-2"><td><a href="/products/p2">Gold Coin Pendant</a><br>$110.70</td></tr>
<tr class="cart-item" id="CartDrawer-Item-3"><td><a href="/products/p4">Gold Stud Earrings</a><br>$99.00</td></tr>
</table></div>
</div></div><script>${js("bundlebee-core.js")}</script><script>${js("bundlebee-fbt.js")}</script><script>${js("bundlebee-mix.js")}</script><script>${js("bundlebee-dropdown.js")}</script></body></html>`,
);
console.log("wrote .preview/index.html");

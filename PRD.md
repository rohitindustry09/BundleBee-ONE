# BundleBee — Product Requirements Document

Status: living document. Last updated 2026-11-16.

## 1. What this app is

A Shopify app that raises average order value with offers shoppers understand, shown on the product page and applied by Shopify at
checkout: quantity breaks, buy X get Y, fixed bundles, mix and match, frequently bought together, free gifts and checkbox upsells.
The reference competitor is Kaching Bundles & Upsells; the goal is the mechanics that drive most of the value, built cleanly, with a
price on the page that always equals the price at checkout.

## 2. How it works

Three parts:

1. **Admin app** (React Router + Polaris web components, `app/`). One Offers list, a template gallery, one single-page editor for
   all seven offer types (Products, Discount, and a closed Advanced section) with a live desktop/mobile preview, a Dashboard with
   results and a three-step setup, Plans, and Help.
2. **Discount Function** (`extensions/bundle-discount`, API `cart.lines.discounts.generate.run`, API version 2026-10). Reads the
   offers from the discount's own metafields, applies them to the cart.
3. **Theme app extension** (`extensions/bundle-picker`): **one app embed, "BundleBee", is the only thing a merchant must turn
   on.** It shows every offer that applies to a product next to the theme's own Add to cart form, keeps free gifts in the cart, and
   carries the look (accent colour, selected background, corner roundness, above/below placement) as theme-editor settings. One
   optional block, "BundleBee offers", lets a merchant pick an exact spot; when it is on the page the embed steps aside. The offer
   cards themselves are shared snippets (`snippets/bb_*.liquid`) used by both, and ride on the theme's own Add to cart button.

### Where offers live (no database for offers)

- The full offers: app-installation metafield `bundlebee.offers` (admin and theme blocks read it).
- What the blocks need about products: `bundlebee.products` (refreshed when a product changes).
- What the Function reads: a **compact, sharded** copy on each discount (`$app:offers_0..3`). Shopify only passes a metafield to a
  Function if it is 10,000 bytes or less, so offers are packed into short keys, split into shards of at most 9,000 bytes, and a save
  that cannot fit is refused with a clear message (`app/lib/offer-compact.ts`). 50 ordinary offers were 19.6 KB as one setting and
  fit in about a third of that now. The older single `$app:offers` setting is still read until the first save after an upgrade.
- **One discount for every active offer.** Offers are weighed together in one checkout run, so an item gets at most one offer (lowest priority number first, then the bigger set, then list order) and offers never stack on the same item. Separate discounts would each see the whole cart and double-discount the same items, which is what a shopper sees as "everything is free". The discount combines with other discounts / shipping only if every active offer allows it (`combinesWith` is per discount). Saving removes leftover BundleBee discounts, and the Dashboard offers a one-click "Remove the extras".
- **Overlap rule (product requirement).** Two switched-on offers that discount the same product compete. The Offers list and Dashboard say so by name on both offers; the page shows the first matching offer in list order, which is the same one checkout prefers on a tie, so what the shopper picks is what they get.
- The database holds only login sessions (SQLite). A host needs a persistent volume or sessions reset on each deploy.

### One rule for prices

The shared files `app/lib/offers.ts` (what a valid offer is), `offer-math.ts` (the discount engine) and `offer-compact.ts` are used by
the admin, the Function and the tests alike. The storefront blocks compute the same prices in Liquid and JavaScript, and tests
(`tests/price-parity.test.ts`, `tests/blocks.test.ts`, `tests/storefront.test.ts`) check them against the engine to the cent for every
discount kind. Each item gets at most one discount; offers run by priority (lower first), then the bigger saving.

## 3. Offer types and discount kinds

| Type | What it does |
| --- | --- |
| Quantity breaks | Tiers on one or more products counted together; percent, amount off each, fixed group price, or none |
| Buy X get Y | Same-product (cheapest are the reward) or a different reward product; free, percent, amount, fixed price; limit per order |
| Fixed bundle | A main product plus partners, priced as percent, amount, fixed price |
| Mix and match | Any N of a pool, in whole groups |
| Frequently bought together | The main product plus up to five suggestions; five layouts; discount when the whole set is bought |
| Free gift | A free product when the cart reaches an amount or a quantity; added and removed by the app embed |
| Checkbox upsell | One tick adds a product at a set price |

Every offer also has: priority, schedule (store timezone), minimum cart total and quantity, first-order-only, countries, and the
two combining choices. Gift and upsell lines carry a hidden `_bb` line property with the offer's id; checkout only prices a gift or
upsell line that carries its own offer's id and whose trigger holds, so adding the product by hand never gets the price.

## 4. Built and tested

- Engine, compact format, services, Function (also run as real WASM: 2.4M of 11M instructions), webhooks' logic, analytics, plans,
  setup status, block detection, storefront scripts in a DOM, parity tests. 260+ tests.
- Webhooks: uninstalled, scopes update, the three privacy topics, products/update (refresh stored prices), products/delete (trim or
  pause offers that named the product).
- Rate-limit retries on Shopify requests; a health check at `/healthz`; CI; deploy and rollback steps (`docs/DEPLOY.md`).
- App Store pack: `docs/APP_STORE.md`.

## 5. Known limits (honest)

- Dashboard results are worked out live from the 200 newest orders of the last 30 days. Per-offer credit is matched by the
  discount's name on the order. Views and conversion are not tracked (no stored events).
- Fixed amounts are typed in the store's currency and converted by Shopify's rate in the Function; the product page shows the
  converted price for products, but an *amount-off* tier's text on a non-store currency is only as exact as the rate Shopify gives the page.
  Percentages are exact everywhere.
- Schedules use the store's timezone (the only clock a Function has). Usage limits (per customer, total) cannot be enforced by an
  automatic discount and are not offered.
- First-order-only lets guests through (a guest's order count is unknown).
- The countdown timer is display only.
- Free gifts need the BundleBee core app embed; without it a gift is not added.
- A cart-drawer app that does not announce cart changes may not show a gift line until the cart refreshes.

## 6. Not built (each is its own project)

Subscription toggle (existing selling plans), build-a-box, progressive gifts, free-shipping threshold, cart-drawer upsell, sticky
add-to-cart bar, popup upsell, post-purchase / thank-you / checkout upsells (separate extension surfaces; checkout steps other than
the thank-you page are Plus-only), A/B tests, view/conversion analytics, customer tag and segment targeting, margin warning,
excluded-products and other settings pages, translations beyond the English storefront strings (the theme editor's language editor
translates them), a Postgres database.

## 7. Open decisions

1. **Prices** for the paid plan (set in the Partner Dashboard; the app only gates by plan).
2. **Hosting** (Fly, Railway or Render) and whether sessions stay on SQLite with a volume.
3. Whether to keep `read_customers`, `read_inventory`, `read_markets` (unused today; trim before review unless building the features).

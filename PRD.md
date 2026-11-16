# BundleBee — Product Requirements Document

Status: living document. Last updated 2026-11-16 (v2: storefront bundle choice, template galleries, live previews).

## 1. What this app is

BundleBee is a Shopify app for raising average order value with two mechanics:

- **Quantity breaks** — "buy 3, save 15%" on one or more products.
- **Bundle groups** — "buy these products together, save 15%", shown as a "Complete the bundle"
  picker on one product's page (the *main* product), with its *partner* products added alongside
  it in a single click.

It is built against **Kaching Bundles & Upsells** (`apps.shopify.com/bundle-deals`) as the
reference competitor: 6,750 reviews, 5.0 rating, "Built for Shopify", revenue-tiered pricing. The
goal is not to clone every one of Kaching's menu items on day one — it is to ship the mechanics
that drive most of the value (quantity breaks, bundles, the on-page picker) cleanly, then grow
toward feature parity where it earns its complexity.

## 2. Who it's for

A merchant who wants to increase order size without hand-coding theme sections or wiring up
Shopify Functions themselves. They install, pick products, set a discount, and it works — in the
cart and at checkout, with no manual theme edits for quantity breaks and one deep link for
bundles.

## 3. How it works (architecture)

Three parts, same shape as the Pricify/Sizeify apps in this account:

1. **Admin app** (React Router + Polaris web components, this repo's `app/`). Merchants create and
   manage offers here. Offers are stored as JSON on the app's own installation metafield
   (`bundlebee.offers`), so no `write_metaobjects` or database table is needed for them.
2. **Discount Function** (`extensions/bundle-discount`, Shopify Functions, API `cart.lines.discounts.generate.run`).
   One automatic app discount is created once (`discountAutomaticAppCreate`) and kept forever
   after; each save writes the current offers onto *that discount's own* metafield
   (`$app.offers`), which is what the Function actually reads at checkout. This is deliberate: the
   Function cannot read the app installation's metafields, only the discount's.
3. **Theme app extension** (`extensions/bundle-picker`, a theme app block). Reads
   `app.metafields.bundlebee.offers` and `app.metafields.bundlebee.products` (product names,
   images, price, a default variant id — refreshed on every save) to render the "Complete the
   bundle" picker on the correct product's page: a radio choice between buying the anchor alone or
   completing the bundle. It has no "Add to cart" button of its own — it listens for the theme's
   own product-add-to-cart form being submitted (any theme: matched by `action` containing
   `/cart/add`) and, only if "Complete the bundle" is checked, fires one extra background
   `/cart/add.js` call for the partner products alongside it. The anchor itself is added by the
   theme's own form, so the shopper's own variant/quantity choice for it is respected.

The admin app and the Function **must stay in lock-step on the offer shape** (`app/lib/offers.ts`,
`app/lib/offer-math.ts` — imported directly by the Function via a relative path, not duplicated),
so the same cleaning and discount-calculation logic runs in both places.

## 4. Data model (current)

```ts
Tier = { quantity: number; kind: "percent" | "amount"; value: number }
QuantityOffer = { id, type: "quantity", title, enabled, productIds[], tiers[] }
BundleItem = { productId, quantity }
BundleOffer = { id, type: "bundle", title, enabled, items[], anchorProductId, kind, value }
OffersConfig = { v: 1, offers: Offer[] }
```

- `anchorProductId` is one of `items[].productId` — the product whose page shows the bundle.
  Every other item is a "partner" (`bundlePartners()`).
- Limits (`LIMITS` in `offers.ts`): 50 offers, 100 products per quantity offer, 5 tiers, 6 products
  per bundle, quantity 1–10 per bundle item, title 60 chars.
- `ProductInfo` (cached per product on save): title, handle, image, `variantId` (the first
  available variant, numeric id), `priceCents`, `available`.

## 5. What's shipped (v1)

- [x] Quantity breaks: multiple tiers, percent or fixed amount, across one or more products,
      counted together.
- [x] Bundle groups: one main product + 1–5 partners, percent-off-bundle or amount-off-bundle.
- [x] One real Shopify discount, kept across saves; applies at checkout, not just in the cart.
- [x] "Complete the bundle" theme block: shows only on the anchor's page, as a real choice between
      two radio options (the anchor product alone at its own price, or the whole bundle at the
      discounted price — the same pattern Kaching uses), adds exactly what's checked to the cart
      in one click.
- [x] Template galleries (`/app/offers/templates`, `/app/bundles/templates`): starting points
      instead of a blank form — "Buy 1 get 1 free", "Buy 2 get 3 free", plain quantity breaks for
      quantity offers; "Complete the bundle" for bundles, with Build-a-box/Subscription/Progressive
      gifts shown as "Coming soon" so the roadmap is visible rather than hidden.
- [x] A live preview in both editors (`OfferPreview.tsx`) that renders the same radio-row look as
      the real storefront, with a merchant-adjustable preview price (never saved) so they can see
      roughly what shoppers will see before publishing.
- [x] `/app` (Home), `/app/offers` (+ `/templates`, `/new`, `/:id`), `/app/bundles` (+
      `/templates`, `/new`, `/:id`), `/app/guide` (theme setup).
- [x] Live Home page: setup checklist with progress bar, per-theme "block added / off / missing" status
      (read from each theme's `templates/product.json`), live discount status and "times applied to
      orders" (Shopify's own `asyncUsageCount` on the discount — no order access needed), error banner
      when Shopify records the Function failing. Re-checks every 15s while the tab is visible.
- [x] Scopes: `read_products`, `read_themes`, `write_discounts`. No database table beyond the session table.
- [x] Uninstall/compliance webhooks that work for a store that has already left (the bug found and
      fixed in Sizeify and Pricify — see §9).
- [x] Tests: `offers.ts`/`offer-math.ts`/`offer-draft.ts`/`bundle-group-draft.ts`/
      `offer-products.ts` (unit), `offers.server.ts` (mocked Admin API), the Function
      (`extensions/bundle-discount/tests`), the Liquid block rendered with `liquidjs`
      (`tests/bundle-picker.test.ts`). 74 tests passing as of this doc.

## 6. Known limitations in v1 (fix before calling this "done")

- **Bundle partners always add their default (first available) variant.** No size/color picker in
  the bundle card. The *anchor* product no longer has this problem — the picker now rides on the
  theme's own "Add to cart" form (no button of its own), so the anchor is added with whatever
  variant the shopper actually selected on the page; only the partner products still use their
  stored default variant. Fine for single-variant partners; wrong for apparel partners with many
  variants. → Phase 2.
- **No analytics.** No "offers used X times", no revenue number, no funnel. Building this
  correctly needs the `read_orders` scope (a reinstall-triggering change) plus a database table and
  an `orders/paid` (or `orders/create`) webhook to tally savings per offer. Deliberately **not**
  added without asking first, since it changes what the merchant is asked to approve on install. →
  Phase 2, on request.
- **(Resolved in v2 — kept for history.) "Already added" detection for the bundle block.** Sizeify had this exact bug (opening the
  "add to theme" deep link twice added two copies of the block) and fixed it by adding
  `read_themes` and checking the live theme. BundleBee doesn't have that scope yet, so the guide
  instead warns the merchant in words. → add `read_themes` + the same detection, Phase 2.
- **One quantity break or one bundle per product at a time** at the discount-calculation level —
  `offer-math.ts` gives each cart line at most one discount (bundles first, by the one that saves
  the most; then quantity breaks on what's left). This is intentional (stacking is confusing for
  shoppers and for support), but it means a merchant cannot currently make two bundles compete for
  priority beyond "the bigger discount wins".
- **English only.** No locale files with translated strings yet (Kaching ships 10 languages).

## 7. Explicitly out of scope for now, and why

Kaching's listing covers a wide surface. Items below are real, requested-by-no-one-yet, and each
would be its own project:

| Feature | Why not now |
| --- | --- |
| Mix-and-match / "build a box" / infinite-option bundles | Needs a cart transform Function (`cart-transform`, not `discount`) and a much bigger storefront picker (quantity-per-slot, swapping items). Different extension type, different data model. |
| Subscription boxes / wholesale pricing | Needs Selling Plans / B2B catalogs — a different Shopify API surface entirely, with its own review requirements (see Sizeify/Pricify review notes on purchase-option scopes). |
| Free gifts, shipping protection, warranties, post-purchase upsell, checkout UI extensions | Each is its own extension type (checkout UI extension or post-purchase extension) with its own review checklist (no self-promotion, accept/decline buttons required, etc.). |
| AI product recommendations | Needs either a hosted recommendation model or Shopify's own recommendation API, plus a training/data story. |
| A/B testing, conversion analytics, funnel reporting | Needs `read_orders` + a stats pipeline (see §6). Worth doing once there's a stats pipeline at all, not before. |
| Multi-language storefront text | Cheap once the feature set stabilizes — defer the *work*, not the *architecture* (keep merchant-facing strings in translation keys, as the Sizeify/Pricify apps already do, so adding locale files later is additive). |
| Drag-and-drop visual editor / custom CSS / custom HTML | High complexity, niche demand relative to the mechanics above; revisit once the core mechanics have real usage. |

## 8. Phased roadmap

**Phase 2 (next, if the merchant wants more of Kaching's surface):**
1. Variant picker on bundle partners (size/color choice before add-to-cart).
2. `read_themes` + "already added" detection on the guide page (parity with Sizeify's fix).
3. Free gifts as a third offer type (`type: "gift"` — add N of product X free when the cart/bundle
   qualifies). Reuses the discount Function's existing `productDiscountsAdd` 100%-off path.
4. BOGO as a named quantity-break shortcut (percent=100 on every Nth unit) — mostly a UI
   convenience over the existing tier model, not a new mechanic.

**Phase 3 (needs a scope change — ask first, since it changes the install prompt):**
1. `read_orders` + an `orders/paid` webhook + a `OfferStat` table → a real Overview page: orders
   using an offer, revenue added, last 30 days.
2. A/B testing two discount values per offer, using that same stats pipeline.

**Phase 4 (large, separate extension surfaces, only if there's demand):**
1. Mix-and-match "build a box" bundles (cart transform Function).
2. Free shipping / progress bar cart-page app embed.
3. Post-purchase upsell extension.

## 9. Non-functional notes carried over from the other apps in this account

- **Compliance webhooks must not rely on the library's own `authenticate.webhook`**, which
  refreshes the store's offline token before running the handler; for an uninstalled/erased store
  that refresh fails and the library answers 500 before the handler runs, so Shopify retries for
  hours and the handler never fires. Fixed the same way as Sizeify/Pricify:
  `app/services/lifecycle-webhook.server.ts` checks the HMAC signature itself and skips the token
  refresh. Already in place here from the start.
- **Scopes stay minimal on purpose.** `read_products` (pick products, read price/image/variant) and
  `write_discounts` (create/update the one automatic discount). No `read_orders`, no `write_products`; `read_themes` was added in v2 for theme status. Every scope add is a re-consent event for every installed
  store — each one in §6/§8 is flagged for that reason, not added speculatively.
- **The offer JSON is the single source of truth**, read by the admin pages, the Function, and the
  theme block alike, through the shared `app/lib/offers.ts` / `offer-math.ts` / `offer-products.ts`
  — never re-implemented per surface. Keep it that way; a second implementation is how Sizeify's
  "message shown twice" bug happened (two code paths computing almost-the-same string).

## 10. Open questions for the merchant/owner (not yet decided)

1. **Pricing model:** flat fee like Sizeify (Free + one paid tier), or revenue-tiered like Kaching?
   Revenue-tiering needs the Phase 3 stats pipeline to even measure "revenue" — so the pricing
   model and the Phase 3 timing are linked.
2. **Name/app store listing:** confirm "BundleBee" has no App Store conflict before submitting (not
   checked yet — do this before any review submission, the same way Sizeify's name was checked).
3. **Which Phase 2 item first?** Recommend the variant picker (highest real-world blocker: most
   apparel/accessory stores have per-product variants) unless told otherwise.

## 11. Feature map from Kaching's demo store (read 2026-11-16)

Source: Kaching's own demo store product pages. Each is a *block on the product page* using the
theme's own Add to cart button. Status is honest: ✅ built, 🟡 partly, ⬜ planned, ⛔ needs a different
Shopify surface (not feasible as a plain theme block + discount Function).

| Demo page | What it does | Status |
| --- | --- | --- |
| Quantity breaks | "Single / Duo / Trio" rows, SAVE pill, floating "Most popular" tag, countdown bar, variant picker per unit in the chosen row | ✅ `quantity_offer` block (badge, countdown, per-unit variants). Display countdown is cosmetic: the discount does not expire. |
| Volume discount | Same rows, across products/collections; "choose 2nd item" picker | 🟡 tiers across several products work (counted together); collections and the "choose 2nd item" picker are ⬜ |
| Complete the Bundle | Main product + partners, one price, details list, partner variants | 🟡 two-option picker + round images; partner variant choice ⬜ |
| Buy One Get One / BOGO ladders | "Buy 1 Get 1", "Buy 2 Get 3" with product images per row | 🟡 discount tiers ✅ (templates); image-per-row layout ⬜ |
| Mix and Match | Pre-selected set, buyer swaps variants, trending ribbon | ⬜ |
| Free gift / Progressive gifts | Free product (or shipping) unlocked at a tier; gift tiles, locked state | ⬜ gift line needs a 100%-off line added by the block + Function support |
| Upsell checkbox | "Add X free/at a price" tick that adds a second product | ⬜ |
| Personalisation | Engraving/custom text as a line-item property plus an add-on product | ⬜ |
| Subscribe & Save | One-time vs subscription toggle with a % discount | ⛔ needs Selling Plans (a different Shopify surface; not a discount Function) |
| Scratch-off offers | Game-like reveal | ⬜ low priority |
| Analytics, A/B tests | Performance tracking, test variants | ⛔ needs `read_orders` and a stats table (ask first) |

Build order, highest conversion value first: (1) quantity block ✅, (2) BOGO image rows and gifts,
(3) upsell checkbox, (4) partner variant pickers in bundles, (5) personalisation, (6) mix and match.

# App Store readiness

Status of each item is honest: **done** is built and tested in this repository; **you** needs something only the account owner can do.

## What you must do in the Partner Dashboard

1. **Protected customer data access.** BundleBee no longer reads orders, so there is nothing to request for them. The one place a
   customer field is used is the discount Function's first-order check (`buyerIdentity.customer.numberOfOrders`). If Shopify's
   review asks about it, declare it as Level 1 (an order count only, never names, addresses, phones or emails), or remove the
   "first order only" condition.
2. **Plans** (app → Distribution/Pricing → managed pricing). Create the paid plan and its price. The Free and Unlimited plans in the
   app (`app/lib/plans.ts`) only say what each plan allows; the price lives on Shopify. Set `SHOPIFY_APP_HANDLE` to the app's handle.
3. **Scopes.** `shopify.app.toml` asks for `read_orders, read_products, read_themes, write_app_proxy, write_discounts`: read paid orders for billing and analytics,
   pick products and read their prices, check the theme block is on, create the discount that applies the offers, and
   `write_app_proxy`, which Shopify requires of any app with an app proxy (the storefront counts offer views through it). After changing scopes, run `shopify app deploy`.
4. **App listing**: icon, screenshots, the text in the draft below, the privacy policy URL, the support email.
5. **Release the app version** with `shopify app deploy` (see DEPLOY.md), then **submit for review**.

## Requirements checklist

| Requirement | Status |
| --- | --- |
| Embedded app, session-token authentication, App Bridge | done (React Router template, `authenticate.admin`) |
| Polaris web components, no custom-framework UI | done |
| Webhooks verified (HMAC) | done (library check; custom check for stores that have left) |
| Mandatory privacy webhooks (customers/data_request, customers/redact, shop/redact) | done; BundleBee stores no customer data |
| App uninstalled handled | done; sessions removed. Discounts and metafields owned by the app are removed by Shopify |
| Minimum scopes | **you**: trim the three unused scopes (see above) |
| Discounts through Shopify Functions only; no draft orders, fake products or client-side prices | done |
| Storefront UI through theme app extension only; no theme files edited | done |
| Theme scripts under 10,000 bytes each, loaded deferred, one app embed and one optional block | done (checked by a test) |
| Theme check clean | done (`shopify theme check --path extensions/bundle-picker`) |
| Accessibility: keyboard, focus styles, 44px targets, labels | done on storefront blocks; admin uses Polaris |
| Price shown on the product page equals checkout price | done (tests across every discount kind, bundle and FBT) |
| Billing through Shopify | **you**: create the plan (see 2) |
| Works with Markets (currency) | done for amounts in the Function; product-page prices follow the shopper's currency |

## Instructions for the reviewer

Provide these with the submission.

1. Install the app on a development store that has an Online Store 2.0 theme (for example Dawn) and at least three products.
2. Open **Templates** and choose **Volume discount**. Choose a product, then **Save offer**. The Dashboard shows the discount as Live.
3. Open **Help** and press **Turn on BundleBee in my theme**. Your theme editor opens with the BundleBee app embed ready: press Save.
4. Open that product on the storefront: the quantity rows show above the theme's Add to cart button. Choose "2 pack", press the
   theme's own **Add to cart**, and go to checkout. The discount is applied by the app's Shopify Function and matches the price shown.
5. For a free gift: create **Free gift over an amount** (the same BundleBee embed adds the gift), and add
   products to the cart until the amount is reached: the gift line is added free, and removed again if the cart drops below.

No account, payment or customer data is needed to review the app.

## Listing draft

- **Name:** BundleBee
- **Tagline (62):** Bundles, quantity breaks, BOGO and free gifts that raise order value.
- **Introduction:** Raise your average order value with offers shoppers understand: tiered quantity discounts, buy one get one,
  bundles, mix and match, frequently bought together, free gifts and one-click upsells. Offers show on your product pages and are
  applied by Shopify at checkout, so the price shoppers see is the price they pay.
- **Features:**
  - Seven offer types from ready-made templates, with a live preview on desktop and mobile
  - Quantity breaks with per-unit variant choice, badges and countdown
  - Buy X get Y with free, percent, amount or fixed-price rewards
  - Fixed bundles, mix and match and frequently bought together (five layouts)
  - Free gifts added and removed automatically with the cart
  - Schedules, cart conditions, first-order offers and country targeting
  - Priority and combining rules; works with discount codes and shipping discounts
  - Works with your theme's own Add to cart button; no theme code to edit
- **Pricing table:** from the plans created in the Partner Dashboard (Free: 2 offers on at once; Unlimited: no limit).
- **Screenshots to take:** Dashboard, Offers list, Templates gallery, the offer editor with preview, a product page with Quantity
  offer, a product page with Frequently bought together, the Help page.
- **Support:** the support email (`SUPPORT_EMAIL`) and a privacy policy URL that says: BundleBee stores only login sessions;
  it reads products and themes from the merchant's own store to run the offers; it does not read orders and stores no customer data.

## Not built yet (be clear about it in the listing)

- Subscription toggle (needs the merchant's existing selling plans), build-a-box, progressive gifts, free-shipping threshold,
  cart-drawer upsell, sticky add-to-cart bar, post-purchase, thank-you page and checkout upsells.
- A/B tests and views/conversion analytics (need stored events, which the app does not keep).
- Customer-tag and customer-segment targeting.

# App Store listing and review

One place for everything the listing needs. **done** is built and tested in this repository; **you** needs something only the
account owner can do in the Partner Dashboard. Character counts are checked against Shopify's limits.

## The app, as it is today

- **Name:** BundleBee Deals (handle `bundlebee-deals`), live at `https://bundlebee.techmonkies.com`.
- **Scopes:** `read_orders, read_products, read_themes, write_app_proxy, write_discounts`.
  - `read_orders`: paid orders that carried a bundle, for fees and Analytics (no customer name, email or address is stored).
  - `read_products`: pick products and read their prices. `read_themes`: check the theme block is switched on.
  - `write_discounts`: the discount Function that applies the deals. `write_app_proxy`: Shopify requires it of any app with a proxy
    (the storefront counts views through it).
- **Plans (managed pricing, prices in US dollars; Shopify shows an estimate in the merchant's billing currency):**
  - **Free:** the first 10 bundle orders each month cost nothing. At 10, deals pause until the merchant chooses a plan.
  - **Performance:** 1% of bundle sales up to $2,000 a month and 0.5% above, at most $5 on one order and $49 in a 30-day period;
    the first 10 bundle orders each month are free.
  - **Unlimited:** a flat $49 a month, every bundle order included.
- **Privacy policy / terms:** `https://bundlebee.techmonkies.com/privacy` and `/terms` (already match the orders, currency and
  retention facts above).

## Listing text (copy and paste)

Words to use: **deal** or **bundle**, never "offer" in the listing. Do not mention a card.

| Field | Limit | Text |
| --- | --- | --- |
| App name | 30 | BundleBee Deals |
| App introduction | 100 | Show bundles, quantity breaks and free gifts on product pages. Discounts apply at checkout. |
| App subtitle | 62 | Bundles, quantity breaks, BOGO and free gifts that lift orders |
| App details | 500 | BundleBee Deals helps you raise the value of each order with deals on your product pages. Create quantity breaks, fixed bundles, buy one get one, mix and match, frequently bought together, free gifts and one-tick add-ons from ready-made templates, with a live preview on desktop and mobile. Deals show above your theme's own Add to cart button and are applied by Shopify at checkout, so the price shoppers see is the price they pay. Works in any currency your store sells in. |
| Feature 1 | 80 | Seven deal types from ready-made templates, with a live preview |
| Feature 2 | 80 | Quantity breaks, bundles, BOGO, mix and match, and add-on tick boxes |
| Feature 3 | 80 | Free gifts added and removed with the cart, with more gifts at higher totals |
| Feature 4 | 80 | Works with your theme's own Add to cart button, in your store's currency |
| Feature 5 | 80 | Live preview on desktop and mobile before a deal goes live |

**Pricing details:** list Free, Performance and Unlimited exactly as in "Plans" above. Say that prices are in US dollars and that
Shopify converts each charge into the merchant's billing currency. **Prices go only here.** Shopify (4.2.2 and 4.2.3) rejects
pricing in the introduction, details, feature list, icon or any image, so no "free plan" or dollar amount anywhere else.

## Feature media

Shopify's advice: a 2 to 3 minute promotional video is best; without one, a static image that shows the app's benefit.

- **Feature image:** `docs/listing/feature-image.png` (1600 x 900, 16:9; source `docs/listing/feature-image.html`).
  One focal point: the real deal picker as shoppers see it on the demo store (the app's own markup and stylesheet, with the real
  product photo), on a solid dark background. The text on the dark side is 10:1 or better. The prices inside the picker are the demo
  store's own product prices and discounts, not app pricing.
- **Alt text:** "A product page deal picker with 1 pack, 2 pack and 4 pack choices. The 2 pack is open with a colour and size choice for each item, and the 4 pack is marked Most popular."
- **Image rules to keep:** no Shopify logo, no pricing or statistics, do not repeat the subtitle, not only a logo. Every image in the
  listing must be different from the others, and screenshots must show the real app with no desktop or browser window around them.
- **To re-render after an edit:**
  `msedge --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=1600,900 --screenshot=feature-image.png file:///.../feature-image.html`

- **App screenshots (desktop, 1600 x 900):** `docs/listing/screenshots/app-1-home.png`, `app-2-deals-list.png`, `app-3-templates.png`,
  `app-4-editor.png`, `app-5-editor-fbt.png`, `app-6-analytics.png`, `app-7-analytics-deals.png`, `app-8-help.png`. They are the app's own pages (the real React Router routes and `app/styles/ui.css`)
  drawn with sample deals: `docs/listing/app-screens/render.tsx` runs under vite-node with `vite.config.mjs`, which replaces only the
  server-only modules and App Bridge, then `shoot.sh` takes the pictures with Edge. No personal data, and no app pricing: Plans is
  not used and the Overview is left out. The two Analytics pictures (app-6, app-7) show made-up sample orders and shopper counts, not a real
  store's, drawn by `analyticsData()` in `render.tsx` with the fees worked out by the app's own fee rules; the Fees tile (what the app
  charged) is hidden so no pricing shows. Shopify asks for no outcome guarantees, so keep the sample figures plain and never add claims
  about them to the listing. The Help picture (app-8) has no support address. Product names and photos are the demo store's.
- **More feature images from the app:** `feature-app-1.png`, `feature-app-2.png`, `feature-app-3.png` (`app-screens/feature.html`: a short
  headline beside a real app screen, `shoot.sh card` first). Any one of them can be the feature image.
- **Alt text** (64 characters or fewer each): app-1 "BundleBee Deals home page with a list of active deals"; app-2 "List of deals with on and off switches, edit and copy buttons";
  app-3 "Template gallery with ready-made deal cards to start from"; app-4 "Deal editor with a product choice and a live shopper preview";
  app-5 "Frequently bought together editor with a live preview";
  app-6 "Analytics page with sales, views, cart adds and a daily chart"; app-7 "Funnel from deal views to orders, and a results table per deal";
  app-8 "Help page with two theme setup steps marked active, and a FAQ"; feature-app-1 "Every deal in one list, shown in the BundleBee Deals app";
  feature-app-2 "Start from a template: ready-made deals in BundleBee Deals"; feature-app-3 "Preview each deal first in the BundleBee Deals editor".
- **To redraw after the app changes:** `npx vite-node -c docs/listing/app-screens/vite.config.mjs docs/listing/app-screens/render.tsx`, then
  `bash docs/listing/app-screens/shoot.sh` and `bash docs/listing/app-screens/shoot.sh card` (it uses its own Edge profile, so an Edge window that is already open does not get in the way) (and render `feature.html#1`, `#2`, `#3` as in its header), and copy the pictures from `app-screens/out/`.
- Mobile screenshots are optional: the listing form shows the size it wants when you press Add under Mobile screenshots.

**Support:** the support email (`SUPPORT_EMAIL`) and the privacy policy URL above.

## What you still do in the Partner Dashboard

1. **Plans:** create Free, Performance and Unlimited under managed pricing, with the `bundle_fee` meter ("BundleBee fee", 1 unit = 1 cent).
2. **Listing:** icon, screenshots, the text above, the support email, the demo store URL.
3. **Demo store URL:** a dev store with an Online Store 2.0 theme, real products and the BundleBee Deals block on a product page.
   Dev stores are always password protected and the password cannot be removed, but Shopify's demo link from the App Store listing
   skips the password page, so change nothing in the store. Link straight to the product page that shows a deal.
4. **Hosting settings:** `SHOPIFY_PARTNER_ORG_ID`, `SHOPIFY_PARTNER_API_ACCESS_TOKEN`, `SHOPIFY_APP_GID`; remove `BILLING_TEST` for live billing.
5. **Release** with `shopify app deploy` (see DEPLOY.md), then **submit for review**.

Screenshots to take (check the current size and count in the listing form): Dashboard, Offers list, Templates gallery, the offer
editor with its preview, a product page with a quantity deal, a product page with frequently bought together, Analytics, Plans.

## Requirements checklist

| Requirement | Status |
| --- | --- |
| Embedded app, session-token authentication, App Bridge | done |
| Polaris web components | done |
| Webhooks verified (HMAC); privacy webhooks (data request, customer redact, shop redact) | done; no customer data stored |
| App uninstalled handled | done; sessions removed, store data erased after Shopify's request |
| Discounts through Shopify Functions only; no draft orders or fake products | done |
| Storefront UI through the theme app extension only; no theme files edited | done |
| Theme scripts small, deferred; theme check clean | done (checked by tests) |
| No fake urgency or made-up claims on the storefront | done |
| Billing through Shopify, a plan the merchant can change or cancel without support | done in the app; **you** create the plans (above) |
| Works with Markets / other currencies | checkout and billing done; see "To review in code" for the storefront display |
| Minimum scopes | done; every scope is used |

## Instructions for the reviewer (paste with the submission)

1. Install the app on a development store with an Online Store 2.0 theme (for example Dawn) and at least three products.
   You start on the Free plan: no payment is needed, and the first 10 bundle orders each month are free.
2. Open **Templates** and choose **Volume discount**. Choose a product, then **Save offer**. The dashboard shows the deal as Live.
3. Open **Help** and press **Turn on BundleBee in my theme**. The theme editor opens with the app embed ready: press Save.
4. Open that product on the storefront: the quantity rows show above the theme's Add to cart button. Choose "2 pack", press the
   theme's own **Add to cart**, and go to checkout. The discount is applied by the app's Shopify Function and matches the price shown.
5. For a free gift: create **Free gift over an amount**, then add products to the cart until the amount is reached. The gift line is
   added free, and removed again if the cart drops below.
6. Open **Plans** to see the Free, Performance and Unlimited plans and the estimate; **Analytics** shows views, adds to cart and orders.

## Do not claim in the listing

A/B tests, customer-tag or segment targeting, subscriptions, build-a-box, post-purchase or checkout upsells. Re-check the app before
adding any of these.

## To review in code once the listing is done

1. The privacy policy and terms say "BundleBee" (`app/lib/legal.ts`), the listing says "BundleBee Deals": make them match.
2. Storefront picker for Markets shoppers: the seven Liquid snippets turn an amount off or a set price into cents without Shopify's
   rate, so a shopper paying in another currency can see a different "Save" amount than checkout takes (checkout is correct).
3. The Templates gallery sample cards show "$40.00" for every store.
4. The preview's sample price starts at 20.00 in any currency.
5. Analytics refreshes every 30 seconds while the tab is open: raise it if stores get large.

# Pricing: Shopify App Pricing

BundleBee uses Shopify's default billing, **Shopify App Pricing**. Plans are set up in the Partner Dashboard, Shopify hosts the page where a merchant picks, changes or cancels a plan, and the charges land on the merchant's Shopify invoice. The app never creates a subscription itself.

## The three plans

| Plan | Billing | What it does |
|---|---|---|
| **Free** | Free, no usage meter | The first 10 bundle orders each month. After that the offers pause until a paid plan is chosen. |
| **Performance** | Usage only (see the meter below) | Pay only when bundles sell: 1% of bundle sales up to $2,000 a month, 0.5% above, at most $5 per order and $49 per billing cycle. The first 10 bundle orders each month are free. |
| **Unlimited** | Monthly, **$49**, no meter | Every bundle order included, no fee per order. |

Unlimited never costs less than Performance, because Performance already stops at $49. Its value is one fixed, predictable bill.

## How the app works out each plan

The app asks Shopify's Partner API for each store's active subscription (`activeSubscription`) and decides the plan from the subscription's items, by their price type and by their handle:

- a **usage meter** (tiered price) or an item with the handle `performance` or `bundle_fee` means Performance;
- a **flat charge above $0** or an item with the handle `unlimited` means Unlimited;
- anything else, including no subscription, means Free.

Active items are read first. A store that is testing a paid plan gets every item flagged inactive, and Unlimited at a price of 0.0 (seen in the production log), so when no item is active, all of them are read. That is why the handles matter: Unlimited cannot be told apart from Free by its price on such a store. Keep the plan handles in the Partner Dashboard exactly `free`, `performance` and `unlimited`.

The log line `Partner API plan answer for ...` shows what Shopify sent and the plan the app read from it.

If Shopify cannot be asked (an outage, a throttled request), the app keeps the last saved plan. It never drops a paying store to Free.

## The Performance meter

The app works out every fee itself (the free orders, the $5 order cap, the $49 cycle cap) and reports it to Shopify's App Events API. One unit is **one cent of fee**, billed at **$0.01 a unit**, so a $2.37 fee is 237 units. Shopify bills the units, and a refund reports negative units.

| Meter setting | Value |
|---|---|
| Name | BundleBee fee |
| Handle | `bundle_fee` (must match `BUNDLE_FEE_METER` in `app/lib/billing-events.ts` exactly) |
| Pricing structure | Fixed |
| Unit price | $0.01 |
| Included units | 0 |

Each order is reported once under a key made from the shop and order, so a retried webhook is never billed twice. Shopify answers 202 even when it later rejects an event: check **Dev Dashboard > Logs > App Billing Event** after a test order.

## Stores that sell in other currencies

Plan prices are set in US dollars only (a Shopify App Pricing rule). Shopify does the rest for the merchant: where a merchant's billing currency is one of AUD, CAD, CHF, CZK, DKK, EUR, GBP, INR, JPY, NOK, PLN, RON, SEK or SGD, the plan page and the App Store listing show your prices as estimates in that currency, and each charge is converted when it is issued. That needs nothing from the app, and your earnings do not change. Shopify does not convert prices that an app shows on its own pages, so the app does that part itself, and it reads and shows money like this:

- **Every order counts, in every currency.** The free orders and the pause after the 10th work the same for a store selling in rupees, euros or yen as for one selling in dollars.
- **Orders are turned into dollars once.** The bundle amounts come from the order's shop money, and `app/services/exchange-rate.server.ts` converts them at the day's rate. The currency and the rate are saved on the order (`BillingEvent.currency` and `rateToUsd`), so a refund or a cancellation is credited at the same rate the order was billed at, not today's.
- **The limits stay in dollars.** $5 on one order and $49 in one billing period are applied after the conversion, so a store anywhere is capped at the same point.
- **The Plans page and the Billing log also show the store's own currency** ("about ₹4,537" next to "$49.00"), using today's rate, rounded and labelled as a guide. The dollar figure is the one on the Shopify invoice. If today's rate cannot be loaded in three seconds the page simply shows dollars.
- **A missing rate never stops the app.** Offers, the storefront and the discount never use exchange rates. Only recording a paid order does. If no rate can be had, the paid-order webhook fails, Shopify retries it for hours, and nothing is saved or charged in the meantime, so no order is billed at a guessed rate.

Rates come from two free public sources, asked in turn: the European Central Bank's daily rates through `api.frankfurter.dev` (30 currencies), then `open.er-api.com` (about 160). A rate is kept in memory for 6 hours, and the last good one is used for up to 7 days when both sources are down. Only a three-letter currency code is ever sent. The sources are named on the Plans page and in the privacy policy, as ExchangeRate-API asks for attribution.

A host restart empties the in-memory rates, so the first non-dollar order after one asks the sources again.

## Set it up in the Partner Dashboard

1. **App distribution > your app > Manage listing > Pricing details > Manage**. Choose **Shopify App Pricing** if it asks for the pricing method.
2. Add the three public plans above. For every plan set the **Welcome link** to `/app/plans`, so a merchant lands on the Plans page after approving. Tick **Free for partners and developers** so development stores can try every plan at no charge.
3. Under **Pricing details > Event handle display names**, give `bundle_fee` the display name `BundleBee fee`. Shopify will not let you enable App Pricing without it.
4. Under each published language, add the plan **Display name** (keep it under 19 characters: `Free`, `Performance`, `Unlimited`) and the **Top features**.
5. Click **Enable Shopify App Pricing**.

If the plan editor does not allow a usage-only plan with a $0 monthly charge, set up Performance as the form allows and check that `activeSubscription` still reports a tiered price for it.

## Settings the server needs

Set these in the host's environment settings (never in the code or the chat). All three are listed in `.env.example`.

| Setting | Where it comes from |
|---|---|
| `SHOPIFY_PARTNER_ORG_ID` | The number in your Partner Dashboard address. |
| `SHOPIFY_PARTNER_API_ACCESS_TOKEN` | Partner Dashboard > Settings > Partner API clients: create a client with the **Manage apps** permission. |
| `SHOPIFY_APP_GID` | `gid://shopify/App/NUMBER` (`gid://partners/App/NUMBER`, the form the Explorer's app lookup uses, is converted), where NUMBER is in the app's Dev Dashboard address. |

Billing events use the app's own `SHOPIFY_API_KEY` and `SHOPIFY_API_SECRET`, so no extra secret is needed for them.

Without the three Partner API settings the app still runs, but reads every store as being on the Free plan and logs one warning.

## Testing on a development store

On a development store in your own Partner organization, any plan can be picked at no charge. There is no test flag to set. Check:

1. Open **Plan & results** and press **Choose a plan**. Shopify's plan page opens in the top window.
2. Pick Performance. You land back on the Plans page showing the Performance plan.
3. Place bundle orders past the 10th. Each one after that appears in the Billing log with its fee, and as a billing event in the Dev Dashboard.
4. Refund one: a negative event appears.
5. Pick Unlimited, then Free, and check the page and the offers follow.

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

The app asks Shopify's Partner API for each store's active subscription (`activeSubscription`) and decides the plan from the price type, not from plan names:

- a **usage meter** (tiered price) means Performance;
- a **flat charge above $0** means Unlimited;
- anything else, including no subscription, means Free.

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
| `SHOPIFY_APP_GID` | `gid://shopify/App/NUMBER`, where NUMBER is in the app's Partner Dashboard address. |

Billing events use the app's own `SHOPIFY_API_KEY` and `SHOPIFY_API_SECRET`, so no extra secret is needed for them.

Without the three Partner API settings the app still runs, but reads every store as being on the Free plan and logs one warning.

## Testing on a development store

On a development store in your own Partner organization, any plan can be picked at no charge. There is no test flag to set. Check:

1. Open **Plan & results** and press **Choose a plan**. Shopify's plan page opens in the top window.
2. Pick Performance. You land back on the Plans page showing the Performance plan.
3. Place bundle orders past the 10th. Each one after that appears in the Billing log with its fee, and as a billing event in the Dev Dashboard.
4. Refund one: a negative event appears.
5. Pick Unlimited, then Free, and check the page and the offers follow.

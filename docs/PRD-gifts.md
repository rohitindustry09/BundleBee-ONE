# PRD: Free gift, made simple (v2)

## Problem

A merchant who sets up a free gift today must pick a product, then invent a "cart total" number, then learn that
nothing is shown on the product page (only a thin bar at the bottom). Shoppers never see the gift where they decide to
buy. When it did not work (gift product out of stock), nothing said why. Result: "it is not working".

## Goal

A merchant sets up a free gift in **three clicks** and shoppers **see it on the product page** and in the cart.

1. Choose the gift product.
2. Choose where it shows: every product (default), chosen collections, or chosen products.
3. Save. (Everything else has a sensible default.)

## Users and stories

- Merchant: "I want a gift card free with any order" -> pick the product, save. No number to enter.
- Merchant: "Free gift for rings only" -> pick the product, pick the Rings collection, save.
- Merchant: "Free gift over $75" -> same, change the unlock rule to a cart total.
- Shopper: sees "Free gift with your order: Gift Card" on the product page; adds anything; the gift is in the cart, free, and
  leaves if the cart no longer qualifies.

## Requirements

### Unlock rule (when the gift is added)

| Choice | Meaning | Stored as |
|---|---|---|
| Any purchase (default) | The cart holds at least one paid item | `quantity` trigger, value 1 |
| Cart total | The paid items reach an amount | `subtotal` trigger |
| Number of items | The paid items reach a count (2 or more) | `quantity` trigger |

No number is asked for under "Any purchase". The engine and the checkout Function are unchanged: "any purchase" is just
one item.

### Where it shows ("Show on")

- `all`: every product page (default).
- `collections`: product pages of products in the chosen collections.
- `products`: the chosen products' pages.

"Show on" only decides where the gift **card** appears on product pages. The unlock rule decides when the gift is added
to the cart, whatever the shopper is buying. (Collection membership is not available to the cart script, so the rule
stays simple and predictable.)

### Product page

A gift card on the product page: picture, name, **FREE**, and one line saying how to get it ("Added to your cart
automatically" / "Free when your cart reaches $75" / "Free when you buy 3 items"). Shown only when the gift can
actually be bought. It shares the look of the other offers (colours and corners from the app embed).

### Cart and everywhere else

Unchanged from v1: the bottom bar ("Add anything to get a free Gift Card" / "Add $X more ..." / "You got a free ..."),
automatic add and remove, the gift line free at checkout, and shown as a block with the paid items is not needed.
With "Any purchase" the bar says "Add anything to get a free [gift]" until the cart has an item.

### Editor

- Unlock rule select with "Any purchase" first; the number field appears only for "Cart total" and "Number of items".
- "Show on" select with a collection picker or product picker when needed, with cards for what was chosen.
- Warning when the gift product is out of stock (done).
- Live preview shows the product-page card and the bar.

## Out of scope

Several gifts per offer, tiered gifts (spend $50 get A, $100 get B: create two gift offers), gifts chosen by the shopper,
per-collection unlock rules.

## Acceptance

- A new gift offer with only a product chosen saves and shows on every product page, and is added when any item is in the cart.
- A gift limited to a collection does not show on products outside it.
- Out-of-stock gift: warning in the editor, nothing on the storefront.
- Old gift offers (cart total or items) load and behave exactly as before, and show on every product page.
- All tests pass; storefront scripts stay under 10,000 bytes.

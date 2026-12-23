# Demo store: one product per deal

Store: `bundlebee-deals-store.myshopify.com`. Every product is tagged `bundlebee-demo`, so
filtering the product list by that tag finds them all (and deletes them in one go).

Import `products.csv` in Shopify admin under **Products > Import**. It makes 31 products
(80 rows: one per variant, plus one extra row per product for its second photo). Every product has two photos. The first is a coloured placeholder from `placehold.co` that
shows the name of the deal running on the product (not the product name). The second is a white photo with the same
name in a purple-to-orange gradient: 13 of them, one per deal, all the same size and style, kept in `photos/` and
linked from GitHub, so that folder must stay pushed for the import to fetch them. Stock is not tracked, so every
variant can always be bought.

The deal name appears in the product title and on the product photo (not in the description), so a
shopper (or reviewer) sees which deal runs on which product. Products that share a deal share the
same photo wording; their titles tell them apart.

The 13 showcase products (one per deal: the product a visitor goes to see the deal on) carry the tag
`bundlebee-product-offer`. The other 18 products only exist to make a deal work: the free gifts, the add-on and
bundle partners, and the extra candles and snacks that Mix any 3 and Build your box choose from. A collection or a
home page section filtered by that tag therefore shows exactly one product per deal.

Prices are in Rs. (the store's currency). Each is a random amount from Rs. 15,049 to Rs. 29,779
ending in 9, fixed by a seeded generator so a rebuild gives the same numbers. Because prices are
this high, the fixed amounts in four templates no longer fit; use the values in the last column.

| # | Deal (template) | Put the deal on | Also needs | Setting to use |
|---|---|---|---|---|
| 1 | Volume discount | Everyday Tee (Rs. 18,099) | | 2+ saves 10%, 4+ saves 20% (template default) |
| 2 | Buy 1, get 1 free | Cozy Socks (Rs. 27,849) | | Buy 1, get 1 free (default) |
| 3 | Buy 2, get 3 free | Enamel Pin (Rs. 20,799) | | Buy 2, get 3 free (default) |
| 4 | Buy 1, get 1 half off | Canvas Tote (Rs. 29,699) | | Second item 50% off (default) |
| 5 | Multi-buy price | Steel Water Bottle (Rs. 26,279) | | **3 for Rs. 66,999** (usual Rs. 78,837; template default of 50 must be changed) |
| 6 | Complete the bundle | Yoga Mat (Rs. 15,049) | Yoga Block (Rs. 17,899), Yoga Strap (Rs. 17,599) | 15% off the bundle (default) |
| 7 | Mix any 3 | The 5 Soy Candles (Lavender, Vanilla, Cedar, Citrus, Rose) | | Choose 3, 15% off (default) |
| 8 | Frequently bought together | Phone Case (Rs. 23,749) | Screen Protector (Rs. 29,299), Fast Charger (Rs. 22,399) | 10% off when all are bought (default) |
| 9 | Free gift with any order | Hardcover Notebook (Rs. 18,699) | Gift: Free Gift · Sticker Pack | Gift with any order (default) |
| 10 | Free gift over an amount | Leather Wallet (Rs. 24,399) | Gift: Free Gift · Keychain | **Gift when the cart reaches Rs. 15,000** (default of 75 must be changed) |
| 11 | Checkbox upsell | Running Shoes (Rs. 25,299) | Add-on: Shoe Cleaner Kit (Rs. 17,999) | Add-on 20% off (default) |
| 12 | Build a box | The 6 snack products (Almonds, Cashews, Dark Chocolate, Granola Bar, Dried Mango, Trail Mix) | | **Choose 6, 15% off** (one of each usually Rs. 155,274; the template's fixed price of 60 was switched to a percentage, because the app caps a fixed price at Rs. 1,00,000 and the box is worth more than that) |
| 13 | Progressive gifts | Skincare Kit (Rs. 28,349) | Gifts: Free Gift · Lip Balm, Free Gift · Face Mask | **First gift over Rs. 15,000, second over Rs. 30,000** (defaults of 50 and 100 must be changed) |

"Subscription box" is left out on purpose: the template is marked not ready yet.

## All product prices

- Everyday Tee · Volume Discount: Rs. 18,099
- Cozy Socks · Buy 1, Get 1 Free: Rs. 27,849
- Enamel Pin · Buy 2, Get 3 Free: Rs. 20,799
- Canvas Tote · Buy 1, Get 1 Half Off: Rs. 29,699
- Steel Water Bottle · Multi-buy Price: Rs. 26,279
- Yoga Mat · Complete the Bundle: Rs. 15,049
- Yoga Block: Rs. 17,899
- Yoga Strap: Rs. 17,599
- Lavender Soy Candle · Mix Any 3: Rs. 15,299
- Vanilla Soy Candle · Mix Any 3: Rs. 23,079
- Cedar Soy Candle · Mix Any 3: Rs. 25,199
- Citrus Soy Candle · Mix Any 3: Rs. 23,999
- Rose Soy Candle · Mix Any 3: Rs. 24,649
- Phone Case · Frequently Bought Together: Rs. 23,749
- Screen Protector: Rs. 29,299
- Fast Charger: Rs. 22,399
- Hardcover Notebook · Free Gift With Any Order: Rs. 18,699
- Free Gift · Sticker Pack: Rs. 15,699
- Leather Wallet · Free Gift Over Rs. 15,000: Rs. 24,399
- Free Gift · Keychain: Rs. 25,849
- Running Shoes · Checkbox Upsell: Rs. 25,299
- Shoe Cleaner Kit: Rs. 17,999
- Roasted Almonds · Build a Box: Rs. 27,999
- Salted Cashews · Build a Box: Rs. 25,199
- Dark Chocolate Bar · Build a Box: Rs. 25,799
- Granola Bar · Build a Box: Rs. 28,149
- Dried Mango · Build a Box: Rs. 29,779
- Trail Mix · Build a Box: Rs. 18,349
- Skincare Kit · Progressive Gifts: Rs. 28,349
- Free Gift · Lip Balm: Rs. 25,999
- Free Gift · Face Mask: Rs. 18,699

Gift and add-on products have a normal price; the deal is what makes them free or cheaper.

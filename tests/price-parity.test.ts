import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Liquid } from "liquidjs";
import { describe, expect, test } from "vitest";
import { calcDiscounts } from "../app/lib/offer-math";
import type { CartLine } from "../app/lib/offer-math";
import { cleanOffers } from "../app/lib/offers";

/**
 * The price a shopper sees on the product page must be the price the Function charges at checkout.
 * These tests draw the real theme blocks, put the same items in a cart for the real discount math,
 * and compare every price to the cent.
 */
const root = resolve(__dirname, "../extensions/bundle-picker");
const load = (file: string) =>
  readFileSync(resolve(root, "blocks", file), "utf8").replace(/\{% schema %\}[\s\S]*\{% endschema %\}/, "");

const engine = new Liquid({ jsTruthy: false });
engine.registerFilter("t", (key: string) => key);
engine.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";

const dollars = (text: string) => Math.round(Number(text.replace("$", "")) * 100) / 100;

function savedBy(lines: CartLine[], candidates: ReturnType<typeof calcDiscounts>): number {
  return candidates.reduce((sum, candidate) => {
    const found = lines.find((item) => item.id === candidate.lineId)!;
    if (candidate.kind === "percent") return sum + (found.unit * candidate.quantity * candidate.value) / 100;
    return sum + (candidate.each ? candidate.value * candidate.quantity : candidate.value);
  }, 0);
}

/** The price shown on each quantity row: { quantity: price in dollars }. */
async function quantityRows(tiers: Record<string, unknown>[], unitCents: number): Promise<Record<number, number>> {
  const offer = { id: "q", type: "quantity", title: "Buy more", productIds: [P1], tiers };
  const html = await engine.parseAndRender(load("quantity_offer.liquid"), {
    product: { id: 1, selected_or_first_available_variant: { id: 11, price: unitCents }, variants: [{ id: 11, title: "Default", available: true }] },
    request: { design_mode: false },
    app: { metafields: { bundlebee: { offers: { value: { v: 2, offers: [offer] } } } } },
    block: { id: "b", shopify_attributes: "" },
  });
  const rows: Record<number, number> = {};
  for (const label of html.split("<label").slice(1)) {
    const quantity = Number(/data-bundlebee-quantity="(\d+)"/.exec(label)![1]);
    rows[quantity] = dollars(/bundlebee-offer__option-price">\s*(\$[\d.]+)/.exec(label)![1]!);
  }
  return rows;
}

describe("quantity break: widget price equals checkout price", () => {
  const kinds: [string, Record<string, unknown>[]][] = [
    ["percent", [{ quantity: 2, kind: "percent", value: 10 }, { quantity: 3, kind: "percent", value: 15 }]],
    ["amount off each", [{ quantity: 2, kind: "amount", value: 2.5 }, { quantity: 4, kind: "amount", value: 30 }]],
    ["fixed price for the group", [{ quantity: 2, kind: "fixed_price", value: 30 }, { quantity: 3, kind: "fixed_price", value: 999 }]],
    ["none", [{ quantity: 2, kind: "none", value: 0 }]],
  ];

  for (const unitCents of [1999, 750, 100, 3333]) {
    for (const [name, tiers] of kinds) {
      test(`${name}, items at $${(unitCents / 100).toFixed(2)}`, async () => {
        const rows = await quantityRows(tiers, unitCents);
        const config = cleanOffers({ offers: [{ id: "q", type: "quantity", title: "Buy more", productIds: [P1], tiers }] });
        for (const { quantity } of config.offers[0]!.type === "quantity" ? (config.offers[0] as { tiers: { quantity: number }[] }).tiers : []) {
          const unit = unitCents / 100;
          const lines: CartLine[] = [{ id: "a", productId: P1, quantity, unit }];
          const checkout = unit * quantity - savedBy(lines, calcDiscounts(lines, config));
          // Shopify rounds each discount to the cent, so a percentage may differ from the widget by one cent.
          expect(Math.abs(rows[quantity]! - checkout), `${quantity} items`).toBeLessThanOrEqual(0.011);
        }
        expect(rows[1]).toBe(unitCents / 100);
      });
    }
  }
});

describe("bundle: widget price equals checkout price", () => {
  const info = (id: string, priceCents: number) => ({ id, title: id, handle: id, image: "", variantId: "7", priceCents, available: true });

  for (const [kind, value] of [["percent", 15], ["amount", 5], ["fixed_price", 30], ["fixed_price", 5], ["none", 0]] as const) {
    test(`${kind} ${value}`, async () => {
      const offer = {
        id: "b",
        type: "bundle",
        title: "Pair",
        items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 2 }],
        anchorProductId: P1,
        kind,
        value,
      };
      const html = await engine.parseAndRender(load("bundle_offer.liquid"), {
        product: { id: 1 },
        request: { design_mode: false },
        app: { metafields: { bundlebee: { offers: { value: { v: 2, offers: [offer] } }, products: { value: { [P1]: info("one", 2000), [P2]: info("two", 1250) } } } } },
        block: { id: "b", shopify_attributes: "" },
      });
      const prices = [...html.matchAll(/bundlebee-offer__option-price">\s*(\$[\d.]+)/g)].map((match) => dollars(match[1]!));
      const widgetBundle = prices[1]!;

      const lines: CartLine[] = [
        { id: "a", productId: P1, quantity: 1, unit: 20 },
        { id: "b", productId: P2, quantity: 2, unit: 12.5 },
      ];
      const config = cleanOffers({ offers: [offer] });
      const checkout = 45 - savedBy(lines, calcDiscounts(lines, config));
      expect(Math.abs(widgetBundle - checkout)).toBeLessThanOrEqual(0.011);
    });
  }
});

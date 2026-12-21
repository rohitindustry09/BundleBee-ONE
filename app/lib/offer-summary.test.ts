import { describe, expect, test } from "vitest";
import type { Offer } from "./offers";
import { moneyIn, summary } from "./offer-summary";

/** Only the fields a summary reads: the rest of an offer does not matter here. */
const offer = (fields: Record<string, unknown>) => fields as unknown as Offer;

describe("summary", () => {
  const rupees = moneyIn("INR");

  test("a quantity offer names its tiers' amounts in the store's currency", () => {
    const text = summary(offer({ type: "quantity", productIds: ["a"], tiers: [{ quantity: 2, kind: "amount", value: 5, label: "" }, { quantity: 3, kind: "percent", value: 15, label: "" }] }), rupees);
    expect(text).toBe("1 product · Buy 2, save ₹5.00 each, Buy 3, save 15%");
  });

  test("a set price and an amount off carry the currency sign, a percentage does not", () => {
    expect(summary(offer({ type: "bundle", items: [{}, {}], kind: "fixed_price", value: 25 }), rupees)).toBe("Main product + 1 more · for ₹25.00");
    expect(summary(offer({ type: "bundle", items: [{}, {}], kind: "amount", value: 5 }), rupees)).toBe("Main product + 1 more · ₹5.00 off");
    expect(summary(offer({ type: "bundle", items: [{}, {}], kind: "percent", value: 10 }), rupees)).toBe("Main product + 1 more · 10% off");
  });

  test("a gift that unlocks at a cart amount says the amount with its sign", () => {
    expect(summary(offer({ type: "gift", trigger: { kind: "subtotal", value: 500 } }), rupees)).toBe("Free gift over ₹500.00");
  });

  test("a gift by item count and a free reward need no currency", () => {
    expect(summary(offer({ type: "gift", trigger: { kind: "quantity", value: 3 } }), rupees)).toBe("Free gift with 3 items");
    expect(summary(offer({ type: "bogo", buyQuantity: 1, getQuantity: 1, reward: { kind: "free", value: 0 } }), rupees)).toBe("Buy 1, get 1 · free");
  });

  test("dollars read as ever, with their sign", () => {
    expect(summary(offer({ type: "mix_match", choose: 3, productIds: ["a", "b"], kind: "amount", value: 5 }), moneyIn("USD"))).toBe("Any 3 of 2 products · $5.00 off");
  });
});

describe("moneyIn", () => {
  test("writes whole currency units the way the store's country writes them", () => {
    expect(moneyIn("INR")(4537.04)).toBe("₹4,537.04");
    expect(moneyIn("JPY")(1500)).toBe("¥1,500");
  });
});

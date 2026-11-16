import { describe, expect, test } from "vitest";
import { checkDraft, draftFromOffer, emptyDraft, newOfferId } from "./offer-draft";
import { cleanOffer } from "./offers";

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";

describe("checkDraft", () => {
  test("a new quantity offer needs a name and a product, and is fine once it has them", () => {
    const draft = emptyDraft("o1");
    expect(checkDraft(draft).problems).toEqual(["Give the offer a name.", "Choose at least one product."]);
    const filled = { ...draft, title: "Buy more", products: [{ id: P1, title: "Tee" }] };
    const result = checkDraft(filled);
    expect(result.problems).toEqual([]);
    expect(result.offer).toMatchObject({ type: "quantity", productIds: [P1], tiers: [{ quantity: 2, kind: "percent", value: 10 }] });
  });

  test("typed numbers become numbers, and nonsense is refused with words", () => {
    const draft = { ...emptyDraft("o1"), title: "T", products: [{ id: P1, title: "Tee" }], tiers: [{ quantity: "abc", kind: "percent" as const, value: "10" }] };
    expect(checkDraft(draft).problems).toEqual(["Add at least one tier: a quantity of 2 or more, and a discount."]);
  });

  test("a bundle needs two products and a discount", () => {
    const draft = { ...emptyDraft("b1", "bundle"), title: "Pair", items: [{ id: P1, title: "Tee", quantity: "1" }] };
    expect(checkDraft(draft).problems).toEqual(["A bundle needs at least two different products."]);
    const ok = { ...draft, items: [...draft.items, { id: P2, title: "Cap", quantity: "2" }] };
    expect(checkDraft(ok).offer).toMatchObject({ type: "bundle", items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 2 }], value: 15 });
  });
});

describe("draftFromOffer", () => {
  test("turns a saved offer back into what the form shows, with product names", () => {
    const offer = cleanOffer({ id: "q", type: "quantity", title: "Buy more", productIds: [P1], tiers: [{ quantity: 3, kind: "amount", value: 2.5 }] })!;
    const draft = draftFromOffer(offer, { [P1]: "Tee" });
    expect(draft).toMatchObject({ title: "Buy more", products: [{ id: P1, title: "Tee" }], tiers: [{ quantity: "3", kind: "amount", value: "2.5" }] });
    expect(checkDraft(draft).offer).toEqual(offer);
  });

  test("a product whose name is not known still has a name to show", () => {
    const offer = cleanOffer({ id: "q", type: "quantity", title: "T", productIds: [P1], tiers: [{ quantity: 2, kind: "percent", value: 5 }] })!;
    expect(draftFromOffer(offer, {}).products[0]!.title).toBe("A product");
  });
});

describe("newOfferId", () => {
  test("is a valid offer id and differs between calls", () => {
    const a = newOfferId(1700000000000, 0.1);
    const b = newOfferId(1700000000001, 0.9);
    expect(cleanOffer({ id: a, type: "quantity", title: "T", productIds: [P1], tiers: [{ quantity: 2, kind: "percent", value: 5 }] })).not.toBeNull();
    expect(a).not.toBe(b);
  });
});

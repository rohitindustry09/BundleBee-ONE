import { describe, expect, test } from "vitest";
import { blankInput } from "./offer-form";
import { previewProductUrl, storeProductUrl } from "./preview-link";

const P = (n: number) => `gid://shopify/Product/${n}`;
const SHOP = "demo-store.myshopify.com";
const known = (...entries: [number, string][]) => Object.fromEntries(entries.map(([n, handle]) => [P(n), { id: P(n), title: handle, image: "", handle }]));

describe("storeProductUrl", () => {
  test("is the product's page on the store", () => {
    expect(storeProductUrl(SHOP, "everyday-tee")).toBe("https://demo-store.myshopify.com/products/everyday-tee");
  });

  test.each(["", undefined, "evil.com", "demo.myshopify.com/x", "https://demo.myshopify.com", "demo store.myshopify.com", "demo.myshopify.com.evil.com"])(
    "is nothing for a shop address that is not a plain myshopify.com one: %s",
    (shop) => {
      expect(storeProductUrl(shop, "everyday-tee")).toBeNull();
    },
  );

  test("is nothing without a handle", () => {
    expect(storeProductUrl(SHOP, "")).toBeNull();
    expect(storeProductUrl(SHOP, undefined)).toBeNull();
  });

  test("a handle cannot step out of the products path or add a query", () => {
    expect(storeProductUrl(SHOP, "a/../b?x=1")).toBe("https://demo-store.myshopify.com/products/a%2F..%2Fb%3Fx%3D1");
  });
});

describe("previewProductUrl: which product page shows this offer", () => {
  test("a volume offer opens the first product it was given", () => {
    const input = blankInput("quantity", { title: "Volume", productIds: [P(1), P(2)] });
    expect(previewProductUrl(input, known([1, "tee"], [2, "hoodie"]), SHOP)).toBe("https://demo-store.myshopify.com/products/tee");
  });

  test("a bundle opens the product whose page shows it", () => {
    const input = blankInput("bundle", { title: "Set", items: [{ productId: P(1), quantity: 1 }, { productId: P(2), quantity: 1 }], anchorProductId: P(2) });
    expect(previewProductUrl(input, known([1, "tee"], [2, "hoodie"]), SHOP)).toBe("https://demo-store.myshopify.com/products/hoodie");
  });

  test("frequently bought together opens the main product", () => {
    const input = blankInput("fbt", { title: "Pair", mainProductId: P(1), productIds: [P(2)] });
    expect(previewProductUrl(input, known([1, "tee"], [2, "hoodie"]), SHOP)).toBe("https://demo-store.myshopify.com/products/tee");
  });

  test("a gift limited to chosen products opens one of those, not the gift itself", () => {
    const input = blankInput("gift", { title: "Gift", giftProductId: P(9), showOn: { kind: "products", collectionIds: [], productIds: [P(3)] } });
    expect(previewProductUrl(input, known([9, "gift"], [3, "tee"]), SHOP)).toBe("https://demo-store.myshopify.com/products/tee");
  });

  test("a gift shown everywhere opens the gift product's page", () => {
    const input = blankInput("gift", { title: "Gift", giftProductId: P(9) });
    expect(previewProductUrl(input, known([9, "gift"]), SHOP)).toBe("https://demo-store.myshopify.com/products/gift");
  });

  test("is nothing while no product is chosen", () => {
    expect(previewProductUrl(blankInput("quantity"), {}, SHOP)).toBeNull();
  });

  test("skips a product whose page address is not known and uses the next one", () => {
    const input = blankInput("quantity", { title: "Volume", productIds: [P(1), P(2)] });
    expect(previewProductUrl(input, known([2, "hoodie"]), SHOP)).toBe("https://demo-store.myshopify.com/products/hoodie");
  });

  test("is nothing when the shop is not known", () => {
    const input = blankInput("quantity", { title: "Volume", productIds: [P(1)] });
    expect(previewProductUrl(input, known([1, "tee"]), undefined)).toBeNull();
  });
});

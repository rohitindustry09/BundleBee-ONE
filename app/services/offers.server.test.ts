import { beforeEach, describe, expect, test } from "vitest";
import { getOffers, saveOffers } from "./offers.server";
import type { AdminGraphql } from "./admin.server";

const P1 = "gid://shopify/Product/1";
const offer = {
  id: "q1",
  type: "quantity",
  title: "Buy more",
  productIds: [P1],
  tiers: [{ quantity: 2, kind: "percent", value: 10 }],
};

interface Call {
  query: string;
  variables?: Record<string, unknown>;
}

/** A pretend store: remembers what was saved and answers like Shopify would. */
function pretendStore(options: { discountId?: string; setFailsOnDiscount?: boolean } = {}) {
  const calls: Call[] = [];
  const state = { offers: null as string | null, discountId: options.discountId ?? null };
  const admin: AdminGraphql = {
    graphql: async (query, opts) => {
      calls.push({ query, variables: opts?.variables });
      if (query.includes("BundleBeeOffers")) {
        return new Response(
          JSON.stringify({
            data: {
              currentAppInstallation: {
                id: "gid://shopify/AppInstallation/1",
                offers: state.offers === null ? null : { value: state.offers },
                discount: state.discountId === null ? null : { value: state.discountId },
              },
            },
          }),
        );
      }
      if (query.includes("BundleBeeCreateDiscount")) {
        return new Response(
          JSON.stringify({
            data: {
              discountAutomaticAppCreate: {
                automaticAppDiscount: { discountId: "gid://shopify/DiscountAutomaticNode/9" },
                userErrors: [],
              },
            },
          }),
        );
      }
      if (query.includes("BundleBeeProducts")) {
        const ids = (opts?.variables?.ids ?? []) as string[];
        return new Response(
          JSON.stringify({
            data: {
              nodes: ids.map((id) => ({
                id,
                title: `Product ${id.split("/").pop()}`,
                handle: `product-${id.split("/").pop()}`,
                featuredMedia: { preview: { image: { url: "https://cdn.example/p.png" } } },
                variants: { nodes: [{ id: "gid://shopify/ProductVariant/77", availableForSale: true, price: "19.99" }] },
              })),
            },
          }),
        );
      }
      const metafields = (opts?.variables?.metafields ?? []) as { ownerId: string; key: string; value: string }[];
      if (options.setFailsOnDiscount && metafields[0]?.ownerId.includes("DiscountAutomaticNode/5")) {
        return new Response(JSON.stringify({ data: { metafieldsSet: { userErrors: [{ message: "Discount not found" }] } } }));
      }
      for (const item of metafields) {
        if (item.key === "offers" && item.ownerId.includes("AppInstallation")) state.offers = item.value;
        if (item.key === "discount_id") state.discountId = item.value;
      }
      return new Response(JSON.stringify({ data: { metafieldsSet: { userErrors: [] } } }));
    },
  };
  return { admin, calls, state };
}

let store: ReturnType<typeof pretendStore>;
beforeEach(() => {
  store = pretendStore();
});

describe("saveOffers", () => {
  test("makes the discount the first time, with the offers on it for the Function", async () => {
    await saveOffers(store.admin, { v: 1, offers: [offer] });
    const create = store.calls.find((call) => call.query.includes("BundleBeeCreateDiscount"))!;
    const discount = create.variables!.discount as Record<string, unknown>;
    expect(discount.functionHandle).toBe("bundle-discount");
    expect(discount.discountClasses).toEqual(["PRODUCT"]);
    const [meta] = discount.metafields as { namespace: string; key: string; value: string }[];
    expect(meta).toMatchObject({ namespace: "$app", key: "offers" });
    expect(JSON.parse(meta!.value).offers).toHaveLength(1);
  });

  test("keeps the offers for the theme block and remembers the discount's id", async () => {
    await saveOffers(store.admin, { v: 1, offers: [offer] });
    expect(JSON.parse(store.state.offers!).offers[0].id).toBe("q1");
    expect(store.state.discountId).toBe("gid://shopify/DiscountAutomaticNode/9");
  });

  test("the next save updates that discount and does not make another", async () => {
    store = pretendStore({ discountId: "gid://shopify/DiscountAutomaticNode/5" });
    await saveOffers(store.admin, { v: 1, offers: [offer] });
    expect(store.calls.some((call) => call.query.includes("BundleBeeCreateDiscount"))).toBe(false);
    const update = store.calls.find(
      (call) => (call.variables?.metafields as { ownerId: string }[] | undefined)?.[0]?.ownerId === "gid://shopify/DiscountAutomaticNode/5",
    );
    expect(update).toBeDefined();
  });

  test("makes the discount again if it was deleted in the store's admin", async () => {
    store = pretendStore({ discountId: "gid://shopify/DiscountAutomaticNode/5", setFailsOnDiscount: true });
    await saveOffers(store.admin, { v: 1, offers: [offer] });
    expect(store.calls.some((call) => call.query.includes("BundleBeeCreateDiscount"))).toBe(true);
    expect(store.state.discountId).toBe("gid://shopify/DiscountAutomaticNode/9");
  });

  test("keeps what the theme block needs to draw the products, with a variant to add", async () => {
    await saveOffers(store.admin, { v: 1, offers: [offer] });
    const call = store.calls.filter((entry) => entry.query.includes("BundleBeeSetMetafields")).at(-1)!;
    const products = (call.variables!.metafields as { key: string; value: string }[]).find((item) => item.key === "products")!;
    expect(JSON.parse(products.value)["gid://shopify/Product/1"]).toMatchObject({
      title: "Product 1",
      handle: "product-1",
      variantId: "77",
      priceCents: 1999,
      available: true,
    });
  });

  test("saves only what is usable, and returns it", async () => {
    const saved = await saveOffers(store.admin, { v: 1, offers: [offer, { id: "bad" }] });
    expect(saved.offers.map((entry) => entry.id)).toEqual(["q1"]);
  });
});

describe("getOffers", () => {
  test("reads what was saved, and nothing when nothing is saved", async () => {
    expect((await getOffers(store.admin)).offers).toEqual([]);
    await saveOffers(store.admin, { v: 1, offers: [offer] });
    expect((await getOffers(store.admin)).offers).toHaveLength(1);
  });
});

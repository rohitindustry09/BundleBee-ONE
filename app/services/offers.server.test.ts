import { beforeEach, describe, expect, test } from "vitest";
import { parseShards } from "../lib/offer-compact";
import { getDiscountIds, getOffers, handleProductDeleted, presetOf, refreshProductInfo, removeStrayDiscounts, saveOffers, storefrontProductIds, deleteAutomaticDiscount, listActiveDiscounts, getBrand, saveBrand } from "./offers.server";
import type { AdminGraphql } from "./admin.server";
import { cleanOffers } from "../lib/offers";

const P = (n: number) => `gid://shopify/Product/${n}`;
const quantity = {
  id: "q1",
  type: "quantity",
  title: "Buy more",
  productIds: [P(1)],
  tiers: [{ quantity: 2, kind: "percent", value: 10 }],
};
const bundle = {
  id: "b1",
  type: "bundle",
  title: "Pair",
  items: [
    { productId: P(1), quantity: 1 },
    { productId: P(2), quantity: 1 },
  ],
  kind: "percent",
  value: 15,
};

interface Call {
  query: string;
  variables?: Record<string, unknown>;
}

interface PretendOptions {
  discounts?: Record<string, string>;
  legacyDiscount?: string;
  /** Metafield writes to this discount fail, as if it had been deleted in the store's admin. */
  deleted?: string;
}

/** A pretend store: remembers what was saved and answers like Shopify would. */
function pretendStore(options: PretendOptions = {}) {
  const calls: Call[] = [];
  let created = 0;
  const state = {
    offers: null as string | null,
    discounts: options.discounts ? JSON.stringify(options.discounts) : (null as string | null),
    products: null as string | null,
    shardsByOwner: {} as Record<string, string[]>,
    createdWith: [] as Record<string, unknown>[],
  };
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
                products: state.products === null ? null : { value: state.products },
                discounts: state.discounts === null ? null : { value: state.discounts },
                legacyDiscount: options.legacyDiscount ? { value: options.legacyDiscount } : null,
              },
            },
          }),
        );
      }
      if (query.includes("BundleBeeCreateDiscount")) {
        const discount = opts?.variables?.discount as Record<string, unknown>;
        state.createdWith.push(discount);
        created += 1;
        const id = `gid://shopify/DiscountAutomaticNode/${100 + created}`;
        state.shardsByOwner[id] = (discount.metafields as { value: string }[]).map((item) => item.value);
        return new Response(
          JSON.stringify({ data: { discountAutomaticAppCreate: { automaticAppDiscount: { discountId: id }, userErrors: [] } } }),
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
      if (options.deleted && metafields[0]?.ownerId === options.deleted) {
        return new Response(JSON.stringify({ data: { metafieldsSet: { userErrors: [{ message: "Discount not found" }] } } }));
      }
      for (const item of metafields) {
        if (item.ownerId.includes("AppInstallation")) {
          if (item.key === "offers") state.offers = item.value;
          if (item.key === "discounts") state.discounts = item.value;
          if (item.key === "products") state.products = item.value;
        } else {
          const index = Number(item.key.split("_")[1]);
          const list = state.shardsByOwner[item.ownerId] ?? [];
          list[index] = item.value;
          state.shardsByOwner[item.ownerId] = list;
        }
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

const savedDiscounts = () => JSON.parse(store.state.discounts!) as Record<string, string>;

describe("saveOffers", () => {
  test("makes the discount the first time, with the offers in compact shards for the Function", async () => {
    await saveOffers(store.admin, { v: 2, offers: [quantity] });
    expect(store.state.createdWith).toHaveLength(1);
    const discount = store.state.createdWith[0]!;
    expect(discount.functionHandle).toBe("bundle-discount");
    expect(discount.discountClasses).toEqual(["PRODUCT"]);
    const shards = discount.metafields as { namespace: string; key: string; value: string }[];
    expect(shards.map((shard) => shard.key)).toEqual(["offers_0", "offers_1", "offers_2", "offers_3", "variables"]);
    expect(shards.every((shard) => shard.namespace === "$app")).toBe(true);
    expect(parseShards(shards.filter((shard) => shard.key.startsWith("offers_")).map((shard) => shard.value)).offers.map((offer) => offer.id)).toEqual(["q1"]);
    expect(JSON.parse(shards.find((shard) => shard.key === "variables")!.value)).toEqual({ collectionIds: [] });
  });

  test("keeps the full offers for the theme blocks and remembers each discount's id", async () => {
    await saveOffers(store.admin, { v: 2, offers: [quantity] });
    expect(JSON.parse(store.state.offers!).offers[0].id).toBe("q1");
    expect(savedDiscounts()).toEqual({ "11": "gid://shopify/DiscountAutomaticNode/101" });
  });

  test("the next save updates the same discount and does not make another", async () => {
    store = pretendStore({ discounts: { "11": "gid://shopify/DiscountAutomaticNode/5" } });
    await saveOffers(store.admin, { v: 2, offers: [quantity] });
    expect(store.state.createdWith).toHaveLength(0);
    const shards = store.state.shardsByOwner["gid://shopify/DiscountAutomaticNode/5"]!;
    expect(parseShards(shards).offers).toHaveLength(1);
  });

  test("an older single discount id is carried over instead of making a second discount", async () => {
    store = pretendStore({ legacyDiscount: "gid://shopify/DiscountAutomaticNode/5" });
    await saveOffers(store.admin, { v: 1, offers: [quantity] });
    expect(store.state.createdWith).toHaveLength(0);
    expect(savedDiscounts()).toEqual({ "11": "gid://shopify/DiscountAutomaticNode/5" });
  });

  test("makes the discount again if it was deleted in the store's admin", async () => {
    store = pretendStore({
      discounts: { "11": "gid://shopify/DiscountAutomaticNode/5" },
      deleted: "gid://shopify/DiscountAutomaticNode/5",
    });
    await saveOffers(store.admin, { v: 2, offers: [quantity] });
    expect(store.state.createdWith).toHaveLength(1);
    expect(savedDiscounts()["11"]).toBe("gid://shopify/DiscountAutomaticNode/101");
  });

  test("every active offer goes into ONE discount, so the checkout weighs them together", async () => {
    await saveOffers(store.admin, { v: 2, offers: [quantity, bundle] });
    expect(store.state.createdWith).toHaveLength(1);
    const id = Object.values(savedDiscounts())[0]!;
    expect(parseShards(store.state.shardsByOwner[id]!).offers.map((offer) => offer.id).sort()).toEqual(["b1", "q1"]);
  });

  test("one offer that must not combine makes the whole discount not combine", async () => {
    await saveOffers(store.admin, { v: 2, offers: [quantity, { ...bundle, combine: { discounts: false, shipping: true } }] });
    expect(Object.keys(savedDiscounts())).toEqual(["01"]);
    const only = store.state.createdWith[0]!;
    expect(only.title).toContain("no other discounts");
    expect(only.combinesWith).toEqual({ productDiscounts: false, orderDiscounts: false, shippingDiscounts: true });
  });

  test("when the choice changes, the old discount is emptied so its offers cannot stack on the new one", async () => {
    await saveOffers(store.admin, { v: 2, offers: [quantity] });
    const first = savedDiscounts()["11"]!;
    await saveOffers(store.admin, { v: 2, offers: [quantity, { ...bundle, combine: { discounts: false, shipping: true } }] });
    expect(parseShards(store.state.shardsByOwner[first]!).offers).toHaveLength(0);
    expect(Object.keys(savedDiscounts())).toEqual(["01"]);
  });

  test("a preset that is no longer used is emptied, so its old offers stop applying", async () => {
    await saveOffers(store.admin, { v: 2, offers: [{ ...bundle, combine: { discounts: false, shipping: true } }] });
    const id = savedDiscounts()["01"]!;
    expect(parseShards(store.state.shardsByOwner[id]!).offers).toHaveLength(1);
    await saveOffers(store.admin, { v: 2, offers: [{ ...bundle, enabled: false }] });
    expect(parseShards(store.state.shardsByOwner[id]!).offers).toHaveLength(0);
  });

  test("paused offers are saved for the merchant but not sent to the Function", async () => {
    await saveOffers(store.admin, { v: 2, offers: [quantity, { ...bundle, enabled: false }] });
    expect(JSON.parse(store.state.offers!).offers).toHaveLength(2);
    const id = savedDiscounts()["11"]!;
    expect(parseShards(store.state.shardsByOwner[id]!).offers.map((offer) => offer.id)).toEqual(["q1"]);
  });

  test("offers that cannot fit are refused before anything is written", async () => {
    const huge = Array.from({ length: 50 }, (_, i) => ({
      id: `h${i}`,
      type: "quantity",
      title: `Big ${i}`,
      productIds: Array.from({ length: 100 }, (_, k) => P(8000000000000 + i * 1000 + k)),
      tiers: [{ quantity: 2, kind: "percent", value: 10 }],
    }));
    await expect(saveOffers(store.admin, { v: 2, offers: huge })).rejects.toThrow(/too many active offers/);
    expect(store.calls.some((call) => call.query.includes("BundleBeeSetMetafields") || call.query.includes("BundleBeeCreateDiscount"))).toBe(false);
  });

  test("keeps what the theme blocks need to draw the products, with a variant to add", async () => {
    await saveOffers(store.admin, { v: 2, offers: [bundle] });
    expect(JSON.parse(store.state.products!)[P(1)]).toMatchObject({
      title: "Product 1",
      handle: "product-1",
      variantId: "77",
      priceCents: 1999,
      available: true,
    });
  });

  test("a quantity break's products are not copied into the theme setting (the block reads live prices)", async () => {
    await saveOffers(store.admin, { v: 2, offers: [quantity] });
    expect(JSON.parse(store.state.products!)).toEqual({});
  });

  test("saves only what is usable, and returns it", async () => {
    const saved = await saveOffers(store.admin, { v: 2, offers: [quantity, { id: "bad" }] });
    expect(saved.offers.map((entry) => entry.id)).toEqual(["q1"]);
  });
});

describe("getOffers, getDiscountIds, presetOf, storefrontProductIds", () => {
  test("reads what was saved, and nothing when nothing is saved", async () => {
    expect((await getOffers(store.admin)).offers).toEqual([]);
    await saveOffers(store.admin, { v: 2, offers: [quantity] });
    expect((await getOffers(store.admin)).offers).toHaveLength(1);
  });

  test("lists every discount BundleBee made", async () => {
    expect(await getDiscountIds(store.admin)).toEqual([]);
    await saveOffers(store.admin, { v: 2, offers: [quantity, { ...bundle, combine: { discounts: false, shipping: false } }] });
    expect((await getDiscountIds(store.admin)).sort()).toEqual(Object.values(savedDiscounts()).sort());
  });

  test("the preset is the two combining choices", () => {
    const [offer] = cleanOffers({ offers: [{ ...quantity, combine: { discounts: false, shipping: true } }] }).offers;
    expect(presetOf(offer!)).toBe("01");
  });

  test("storefront products leave out quantity breaks and repeat nothing", () => {
    const { offers } = cleanOffers({ offers: [quantity, bundle] });
    expect(storefrontProductIds(offers)).toEqual([P(1), P(2)]);
  });
});

describe("handleProductDeleted", () => {
  test("trims the product out of the offers that name it and saves them everywhere", async () => {
    const wide = { ...quantity, productIds: [P(1), P(2)] };
    await saveOffers(store.admin, { v: 2, offers: [wide] });
    const result = await handleProductDeleted(store.admin, P(1));
    expect(result?.trimmed).toEqual(["Buy more"]);
    expect((await getOffers(store.admin)).offers[0]).toMatchObject({ productIds: [P(2)], enabled: true });
  });

  test("pauses an offer that cannot work without the product, and stops sending it to checkout", async () => {
    await saveOffers(store.admin, { v: 2, offers: [bundle] });
    const result = await handleProductDeleted(store.admin, P(2));
    expect(result?.paused).toEqual(["Pair"]);
    expect((await getOffers(store.admin)).offers[0]!.enabled).toBe(false);
    const id = savedDiscounts()["11"]!;
    expect(parseShards(store.state.shardsByOwner[id]!).offers).toHaveLength(0);
  });

  test("does nothing, and writes nothing, when no offer names the product", async () => {
    await saveOffers(store.admin, { v: 2, offers: [quantity] });
    const before = store.calls.length;
    expect(await handleProductDeleted(store.admin, P(99))).toBeNull();
    expect(store.calls.slice(before).some((call) => call.query.includes("BundleBeeSetMetafields"))).toBe(false);
  });
});

describe("refreshProductInfo", () => {
  test("refreshes the stored price and picture of a product the blocks use", async () => {
    await saveOffers(store.admin, { v: 2, offers: [bundle] });
    const stored = JSON.parse(store.state.products!);
    stored[P(1)].priceCents = 1;
    store.state.products = JSON.stringify(stored);
    expect(await refreshProductInfo(store.admin, P(1))).toBe(true);
    expect(JSON.parse(store.state.products!)[P(1)].priceCents).toBe(1999);
  });

  test("ignores a product the blocks do not use", async () => {
    await saveOffers(store.admin, { v: 2, offers: [bundle] });
    expect(await refreshProductInfo(store.admin, P(77))).toBe(false);
  });

  test("ignores a damaged stored setting instead of throwing", async () => {
    store.state.products = "not json";
    expect(await refreshProductInfo(store.admin, P(1))).toBe(false);
  });
});

describe("removeStrayDiscounts", () => {
  const node = (id: number, functionId: string, type = "DiscountAutomaticApp", title = "Some other discount") => ({ id: `gid://shopify/DiscountNode/${id}`, discount: { __typename: type, title, appDiscountType: { functionId } } });

  function pretendDiscounts(nodes: unknown[]) {
    const deleted: string[] = [];
    const admin: AdminGraphql = {
      graphql: async (query, opts) => {
        if (query.includes("BundleBeeStrayDiscounts")) return new Response(JSON.stringify({ data: { discountNodes: { nodes } } }));
        deleted.push(String(opts?.variables?.id));
        return new Response(JSON.stringify({ data: { discountAutomaticDelete: { userErrors: [] } } }));
      },
    };
    return { admin, deleted };
  }

  test("deletes other discounts that run BundleBee's own Function, and only those", async () => {
    const { admin, deleted } = pretendDiscounts([node(1, "fn-ours"), node(2, "fn-ours"), node(3, "fn-ours"), node(4, "fn-someone-elses"), node(5, "fn-ours", "DiscountCodeApp")]);
    const removed = await removeStrayDiscounts(admin, ["gid://shopify/DiscountAutomaticNode/1"]);
    expect(removed).toBe(2);
    expect(deleted.sort()).toEqual(["gid://shopify/DiscountAutomaticNode/2", "gid://shopify/DiscountAutomaticNode/3"]);
  });

  test("also deletes an older BundleBee discount that runs an older Function, found by its name", async () => {
    const { admin, deleted } = pretendDiscounts([node(1, "fn-ours", "DiscountAutomaticApp", "BundleBee offers"), node(2, "fn-old-version", "DiscountAutomaticApp", "BundleBee discount"), node(3, "fn-other", "DiscountAutomaticApp", "Summer sale")]);
    expect(await removeStrayDiscounts(admin, ["gid://shopify/DiscountAutomaticNode/1"])).toBe(1);
    expect(deleted).toEqual(["gid://shopify/DiscountAutomaticNode/2"]);
  });

  test("leaves everything alone when the app has no discount of its own yet", async () => {
    const { admin, deleted } = pretendDiscounts([node(2, "fn-ours")]);
    expect(await removeStrayDiscounts(admin, [])).toBe(0);
    expect(deleted).toEqual([]);
  });

  test("a failure while looking is not a failure of the save", async () => {
    const admin: AdminGraphql = { graphql: async () => new Response(JSON.stringify({ errors: [{ message: "boom" }] })) };
    expect(await removeStrayDiscounts(admin, ["gid://shopify/DiscountAutomaticNode/1"])).toBe(0);
  });
});

describe("the discounts active in the store", () => {
  const nodes = [
    { id: "gid://shopify/DiscountNode/1", discount: { __typename: "DiscountAutomaticApp", title: "BundleBee offers" } },
    { id: "gid://shopify/DiscountNode/5", discount: { __typename: "DiscountAutomaticApp", title: "Bundle deals", appDiscountType: { app: { title: "Kaching Bundles" } } } },
    { id: "gid://shopify/DiscountNode/2", discount: { __typename: "DiscountAutomaticBxgy", title: "Buy 2 get 3 (by hand)" } },
    { id: "gid://shopify/DiscountNode/3", discount: { __typename: "DiscountCodeBasic", title: "WELCOME10" } },
    { id: "gid://shopify/DiscountNode/4", discount: { __typename: "SomethingNew" } },
  ];

  function pretend() {
    const deleted: string[] = [];
    const admin: AdminGraphql = {
      graphql: async (query, opts) => {
        if (query.includes("BundleBeeActiveDiscounts")) return new Response(JSON.stringify({ data: { discountNodes: { nodes } } }));
        deleted.push(String(opts?.variables?.id));
        return new Response(JSON.stringify({ data: { discountAutomaticDelete: { userErrors: [] } } }));
      },
    };
    return { admin, deleted };
  }
  const ours = ["gid://shopify/DiscountAutomaticNode/1"];

  test("lists each active discount, saying which is BundleBee's and whether it needs a code", async () => {
    const list = await listActiveDiscounts(pretend().admin, ours);
    expect(list.map((item) => [item.title, item.how, item.ours, item.madeBy])).toEqual([
      ["BundleBee offers", "automatic", true, null],
      ["Bundle deals", "automatic", false, "Kaching Bundles"],
      ["Buy 2 get 3 (by hand)", "automatic", false, null],
      ["WELCOME10", "code", false, null],
    ]);
  });

  test("deletes an automatic discount the merchant picked", async () => {
    const { admin, deleted } = pretend();
    expect(await deleteAutomaticDiscount(admin, "gid://shopify/DiscountNode/2", ours)).toEqual({ ok: true, message: "Deleted." });
    expect(deleted).toEqual(["gid://shopify/DiscountAutomaticNode/2"]);
  });

  test("refuses BundleBee's own discount, a discount code, and anything it cannot see in the list", async () => {
    const { admin, deleted } = pretend();
    expect((await deleteAutomaticDiscount(admin, "gid://shopify/DiscountNode/1", ours)).ok).toBe(false);
    expect((await deleteAutomaticDiscount(admin, "gid://shopify/DiscountNode/3", ours)).ok).toBe(false);
    expect((await deleteAutomaticDiscount(admin, "gid://shopify/DiscountNode/99", ours)).ok).toBe(false);
    expect(deleted).toEqual([]);
  });

  test("another app's discount is not deleted: the merchant is told to turn it off in that app", async () => {
    const { admin, deleted } = pretend();
    const result = await deleteAutomaticDiscount(admin, "gid://shopify/DiscountNode/5", ours);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("Kaching Bundles");
    expect(deleted).toEqual([]);
  });
});

describe("the brand colours", () => {
  test("are saved on the app installation, with the highlight worked out, and read back", async () => {
    const saved: Record<string, string> = {};
    const admin: AdminGraphql = {
      graphql: async (query, opts) => {
        if (query.includes("BundleBeeOffers")) {
          return new Response(JSON.stringify({ data: { currentAppInstallation: { id: "gid://shopify/AppInstallation/1", offers: null, products: null, discounts: null, legacyDiscount: null, settings: saved.settings ? { value: saved.settings } : null } } }));
        }
        for (const item of (opts?.variables?.metafields ?? []) as { key: string; value: string }[]) saved[item.key] = item.value;
        return new Response(JSON.stringify({ data: { metafieldsSet: { userErrors: [] } } }));
      },
    };
    const brand = await saveBrand(admin, { accent: "#000000", radius: 10 });
    expect(brand).toEqual({ accent: "#000000", soft: "#e6e6e6", radius: 10 });
    expect(JSON.parse(saved.settings!)).toEqual(brand);
    expect(await getBrand(admin)).toEqual(brand);
  });

  test("an unreadable setting is no setting", async () => {
    const admin: AdminGraphql = { graphql: async () => new Response(JSON.stringify({ data: { currentAppInstallation: { id: "x", offers: null, products: null, discounts: null, legacyDiscount: null, settings: { value: "{{{" } } } })) };
    expect(await getBrand(admin)).toEqual({ accent: "", soft: "", radius: null });
  });
});

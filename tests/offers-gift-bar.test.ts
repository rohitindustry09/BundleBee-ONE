// @vitest-environment node
import { beforeEach, describe, expect, test, vi } from "vitest";
import { cleanGiftBar, DEFAULT_GIFT_BAR } from "../app/lib/gift-bar";

const state = vi.hoisted(() => ({ offers: [] as unknown[], readFails: false, saveFails: false }));
const saveGiftBar = vi.hoisted(() => vi.fn());
const saveOffers = vi.hoisted(() => vi.fn());

vi.mock("../app/shopify.server", () => ({ authenticate: { admin: async () => ({ admin: {}, session: { shop: "a.myshopify.com" } }) } }));
vi.mock("@shopify/shopify-app-react-router/server", () => ({ boundary: { error: () => null, headers: () => ({}) } }));
vi.mock("../app/services/billing-status.server", () => ({ shopCurrency: async () => "INR" }));
vi.mock("../app/services/offers.server", () => ({
  getOffers: async () => ({ v: 2, offers: state.offers }),
  saveOffers,
  fetchProductInfo: async () => ({}),
  storefrontProductIds: () => [],
}));
vi.mock("../app/services/gift-bar.server", () => ({
  getGiftBar: async () => {
    if (state.readFails) throw new Error("Shopify is down");
    return { ...DEFAULT_GIFT_BAR, background: "#7a3dff" };
  },
  saveGiftBar,
}));

import { action, loader } from "../app/routes/app.offers._index";

const gift = { id: "g1", type: "gift", title: "Free tote", enabled: true, giftProductId: "gid://shopify/Product/9", quantity: 1, trigger: { kind: "subtotal", value: 50 } };
const quantity = { id: "q1", type: "quantity", title: "Buy more", enabled: true, productIds: ["gid://shopify/Product/1"], tiers: [{ quantity: 2, kind: "percent", value: 10, label: "" }], badge: "" };

const post = (fields: Record<string, string>) => {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return action({ request: new Request("https://app.test/app/offers", { method: "POST", body }), params: {}, context: {} } as never);
};
const get = (query = "") => loader({ request: new Request(`https://app.test/app/offers${query}`), params: {}, context: {} } as never);

beforeEach(() => {
  state.offers = [gift];
  state.readFails = false;
  saveGiftBar.mockReset();
  saveGiftBar.mockImplementation(async (_admin: unknown, input: unknown) => cleanGiftBar(input));
  saveOffers.mockReset();
});

describe("the Offers page action for the gift bar", () => {
  const look = { intent: "gift-bar", on: "true", position: "top", shape: "pill", background: "#7a3dff", text: "#ffffff", done: "#0b7a52" };

  test("saves the posted look and sends back what was saved", async () => {
    const result = await post(look);
    expect(saveGiftBar).toHaveBeenCalledWith({}, { on: true, position: "top", shape: "pill", background: "#7a3dff", text: "#ffffff", done: "#0b7a52" });
    expect(result).toMatchObject({ ok: true, intent: "gift-bar", giftBar: { on: true, position: "top", shape: "pill", background: "#7a3dff" } });
  });

  test("the bar is off only when posted as off", async () => {
    await post({ ...look, on: "false" });
    expect(saveGiftBar.mock.calls[0]![1]).toMatchObject({ on: false });
    saveGiftBar.mockClear();
    await post({ ...look, on: "anything else" });
    expect(saveGiftBar.mock.calls[0]![1]).toMatchObject({ on: true });
  });

  test("never touches the offers", async () => {
    await post(look);
    expect(saveOffers).not.toHaveBeenCalled();
  });

  test("says so when saving fails, instead of throwing", async () => {
    saveGiftBar.mockRejectedValueOnce(new Error("Value is too long"));
    expect(await post(look)).toEqual({ ok: false, message: "Value is too long" });
  });

  test("the offers' own actions still work", async () => {
    const result = await post({ intent: "pause", id: "g1" });
    expect(result).toMatchObject({ ok: true, intent: "pause" });
    expect(saveOffers).toHaveBeenCalledTimes(1);
  });
});

describe("the Offers page loader and the gift bar", () => {
  test("hands the page the saved look", async () => {
    expect(await get()).toMatchObject({ giftBar: { background: "#7a3dff" }, currency: "INR" });
  });

  test("knows whether any gift offer exists", async () => {
    expect(await get()).toMatchObject({ hasGifts: true });
    state.offers = [quantity];
    expect(await get()).toMatchObject({ hasGifts: false });
  });

  test("opens the panel when sent here from an offer, and not otherwise", async () => {
    expect(await get("?gift-bar=open")).toMatchObject({ giftBarOpen: true });
    expect(await get()).toMatchObject({ giftBarOpen: false });
    expect(await get("?gift-bar=nope")).toMatchObject({ giftBarOpen: false });
  });

  test("a failed read shows the standard look rather than breaking the page", async () => {
    state.readFails = true;
    expect(await get()).toMatchObject({ giftBar: DEFAULT_GIFT_BAR });
  });
});

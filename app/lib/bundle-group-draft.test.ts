import { describe, expect, test } from "vitest";
import { bundleGroupFromOffer, checkBundleGroup, emptyBundleGroup, pickedFromPicker } from "./bundle-group-draft";
import { cleanOffer } from "./offers";
import type { BundleOffer } from "./offers";

const P1 = "gid://shopify/Product/1";
const P2 = "gid://shopify/Product/2";

describe("checkBundleGroup", () => {
  test("needs a main product and at least one partner", () => {
    const draft = { ...emptyBundleGroup("b1"), title: "Shake bundle" };
    expect(checkBundleGroup(draft).problems).toEqual(["Choose the product whose page shows this bundle."]);
    const withMain = { ...draft, main: { id: P1, title: "Shake" } };
    expect(checkBundleGroup(withMain).problems).toEqual(["Add at least one product to the bundle."]);
  });

  test("a complete bundle is usable, with the main product as the anchor", () => {
    const draft = {
      ...emptyBundleGroup("b1"),
      title: "Shake + Bar",
      main: { id: P1, title: "Shake" },
      partners: [{ id: P2, title: "Bar", quantity: "2" }],
    };
    const result = checkBundleGroup(draft);
    expect(result.offer).toMatchObject({
      type: "bundle",
      anchorProductId: P1,
      items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 2 }],
      value: 15,
    });
  });

  test("needs a name and a discount too", () => {
    const draft = {
      ...emptyBundleGroup("b1"),
      main: { id: P1, title: "Shake" },
      partners: [{ id: P2, title: "Bar", quantity: "1" }],
      title: "",
      value: "0",
    };
    expect(checkBundleGroup(draft).problems).toEqual(["Give the offer a name.", "Enter a discount for the bundle."]);
  });
});

describe("pickedFromPicker", () => {
  test("keeps the first picture, or an empty one when the product has none", () => {
    expect(pickedFromPicker({ id: P1, title: "A", images: [{ originalSrc: "https://cdn/a.png" }] })).toEqual({ id: P1, title: "A", image: "https://cdn/a.png" });
    expect(pickedFromPicker({ id: P2, title: "B" })).toEqual({ id: P2, title: "B", image: "" });
  });
});

describe("bundleGroupFromOffer", () => {
  test("splits a saved bundle back into its main product and partners", () => {
    const offer = cleanOffer({
      id: "b1",
      type: "bundle",
      title: "Shake + Bar",
      items: [{ productId: P1, quantity: 1 }, { productId: P2, quantity: 2 }],
      anchorProductId: P1,
      kind: "percent",
      value: 15,
    }) as BundleOffer;
    const draft = bundleGroupFromOffer(offer, { [P1]: { title: "Shake", image: "https://cdn/shake.png" }, [P2]: { title: "Bar" } });
    expect(draft.main).toEqual({ id: P1, title: "Shake", image: "https://cdn/shake.png" });
    expect(draft.partners).toEqual([{ id: P2, title: "Bar", image: "", quantity: "2" }]);
  });
});

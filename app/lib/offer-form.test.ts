import { describe, expect, test } from "vitest";
import { blankInput, checkInput, inputFromOffer, newOfferId, pickedFromInfo, pickedFromPicker, productIdsOfInput } from "./offer-form";
import type { OfferInput } from "./offer-form";
import { findTemplate, TEMPLATES } from "./offer-templates";
import { cleanOffer } from "./offers";
import type { OfferType } from "./offers";

const P = (n: number) => `gid://shopify/Product/${n}`;

/** What a merchant must still choose in the form for each type; everything else has a default. */
const FILL: Record<OfferType, OfferInput> = {
  quantity: { productIds: [P(1)] },
  bundle: { items: [{ productId: P(1), quantity: 1 }, { productId: P(2), quantity: 1 }], anchorProductId: P(1) },
  bogo: { buyProductIds: [P(1)] },
  mix_match: { productIds: [P(1), P(2), P(3)] },
  fbt: { mainProductId: P(1), productIds: [P(2)] },
  gift: { giftProductId: P(9) },
  checkbox_upsell: { hostProductIds: [P(1)], productId: P(2) },
};

const TYPES = Object.keys(FILL) as OfferType[];

describe("blankInput and checkInput", () => {
  test.each(TYPES)("a new %s offer is not valid until it has a name and its products", (type) => {
    const result = checkInput(blankInput(type));
    expect("problems" in result).toBe(true);
    const filled = { ...blankInput(type), title: "My offer", ...FILL[type] };
    const checked = checkInput(filled);
    expect("offer" in checked, JSON.stringify(checked)).toBe(true);
  });

  test("numbers typed as text are read as numbers", () => {
    const input = {
      ...blankInput("quantity"),
      title: "T",
      ...FILL.quantity,
      tiers: [{ quantity: "3", kind: "percent", value: "15", label: "" }],
    };
    const result = checkInput(input);
    expect("offer" in result && result.offer.type === "quantity" && result.offer.tiers[0]).toMatchObject({ quantity: 3, value: 15 });
  });

  test("says what to fix in plain words", () => {
    const result = checkInput({ ...blankInput("bogo"), title: "" });
    expect("problems" in result && result.problems).toEqual(["Give the offer a name.", "Choose the products or collections shoppers buy."]);
  });

  test("a bad schedule is explained", () => {
    const input = { ...blankInput("quantity"), title: "T", ...FILL.quantity, schedule: { start: "2026-12-31", end: "2026-12-01" } };
    const result = checkInput(input);
    expect("problems" in result && result.problems).toContain("The end date can't be before the start date.");
  });

  test("each new offer has its own id", () => {
    expect(blankInput("gift").id).not.toBe(blankInput("gift").id);
    expect(newOfferId(1, 0.5)).toMatch(/^o[a-z0-9]+$/);
  });
});

describe("templates", () => {
  test.each(TEMPLATES.filter((template) => template.available))("%# $name makes a valid offer once its products are chosen", (template) => {
    const input: Record<string, unknown> = { ...blankInput(template.type, template.input), title: "T", ...FILL[template.type] };
    // a template with extra gifts starts with their products empty: the merchant chooses them
    if (Array.isArray(input.tiers)) input.tiers = (input.tiers as Record<string, unknown>[]).map((tier) => ({ ...tier, giftProductId: "gid://shopify/Product/8" }));
    const checked = checkInput(input);
    expect("offer" in checked, `${template.id}: ${JSON.stringify(checked)}`).toBe(true);
  });

  test("only available templates can be started", () => {
    expect(findTemplate("volume")?.type).toBe("quantity");
    expect(findTemplate("build-a-box")?.type).toBe("mix_match");
    expect(findTemplate("progressive-gifts")?.type).toBe("gift");
    expect(findTemplate("subscription")).toBeNull();
    expect(findTemplate("nope")).toBeNull();
    expect(findTemplate(null)).toBeNull();
  });

  test("every template has a distinct id", () => {
    const ids = TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("inputFromOffer and productIdsOfInput", () => {
  test("a saved offer comes back as form input that checks out unchanged", () => {
    const input = { ...blankInput("bogo"), title: "T", ...FILL.bogo };
    const offer = cleanOffer(input)!;
    const back = inputFromOffer(offer);
    const checked = checkInput(back);
    expect("offer" in checked && checked.offer).toEqual(offer);
  });

  test("lists the products an offer names, so their names and pictures can be looked up", () => {
    expect(productIdsOfInput({ ...blankInput("fbt"), ...FILL.fbt })).toEqual([P(1), P(2)]);
    expect(productIdsOfInput(blankInput("fbt"))).toEqual([]);
  });

  test("a picked product keeps its first picture, or an empty one", () => {
    expect(pickedFromPicker({ id: P(1), title: "A", images: [{ originalSrc: "https://cdn/a.png" }] })).toEqual({ id: P(1), title: "A", image: "https://cdn/a.png" });
    expect(pickedFromPicker({ id: P(2), title: "B" })).toEqual({ id: P(2), title: "B", image: "" });
    expect(pickedFromPicker({ id: P(3), title: "C", tracksInventory: true, totalInventory: 0 })).toMatchObject({ soldOut: true });
    expect(pickedFromPicker({ id: P(3), title: "C", tracksInventory: true, totalInventory: 0, variants: [{ inventoryPolicy: "CONTINUE" }] }).soldOut).toBeUndefined();
    expect(pickedFromPicker({ id: P(3), title: "C", tracksInventory: false, totalInventory: 0 }).soldOut).toBeUndefined();
  });
});

describe("a simple first screen", () => {
  test("only a handful of templates are shown first, and all of them can be started", () => {
    const featured = TEMPLATES.filter((template) => template.featured);
    expect(featured.length).toBeLessThanOrEqual(6);
    expect(featured.every((template) => template.available)).toBe(true);
  });
});

describe("the page handle of a chosen product", () => {
  test("the picker's choice keeps it, so the editor can link to the product's page", () => {
    expect(pickedFromPicker({ id: P(1), title: "Tee", handle: "everyday-tee" })).toMatchObject({ handle: "everyday-tee" });
    expect(pickedFromPicker({ id: P(1), title: "Tee" })).not.toHaveProperty("handle");
  });

  test("a product read from the store keeps it, with its picture, and is marked sold out when it cannot be bought", () => {
    const info = { id: P(1), title: "Tee", handle: "everyday-tee", image: "tee.png", variantId: "5", priceCents: 1000, available: true };
    expect(pickedFromInfo(info)).toEqual({ id: P(1), title: "Tee", image: "tee.png", handle: "everyday-tee" });
    expect(pickedFromInfo({ ...info, available: false })).toEqual({ id: P(1), title: "Tee", image: "tee.png", handle: "everyday-tee", soldOut: true });
  });
});

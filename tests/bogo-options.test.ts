import { readFileSync } from "node:fs";
import { Liquid } from "liquidjs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { calcDiscounts } from "../app/lib/offer-math";
import type { CartLine } from "../app/lib/offer-math";
import { compileOffers, parseShards } from "../app/lib/offer-compact";
import { checkInput } from "../app/lib/offer-form";
import { cleanOffers, dealsOf } from "../app/lib/offers";
import type { BogoOffer } from "../app/lib/offers";

const P = (n: number) => `gid://shopify/Product/${n}`;
const bogo = (extra: Record<string, unknown> = {}) => ({
  id: "g1",
  type: "bogo",
  title: "Deals",
  enabled: true,
  buyProductIds: [P(1)],
  buyQuantity: 1,
  getProductIds: [],
  getQuantity: 1,
  reward: { kind: "free", value: 0 },
  deals: [{ buyQuantity: 2, getQuantity: 3, reward: { kind: "free", value: 0 } }],
  ...extra,
});

/** What the checkout takes off a cart of `quantity` of the $20 product, in dollars. */
function saved(quantity: number, offer: Record<string, unknown> = bogo()) {
  const lines: CartLine[] = [{ id: "a", productId: P(1), quantity, unit: 20 }];
  return calcDiscounts(lines, cleanOffers({ offers: [offer] })).reduce((sum, candidate) => sum + (candidate.kind === "percent" ? (20 * candidate.quantity * candidate.value) / 100 : 0), 0);
}

describe("a buy-X-get-Y offer with several options", () => {
  test("a cart holding exactly one option's quantity gets exactly that option", () => {
    expect(saved(1)).toBe(0);
    expect(saved(2)).toBe(20); // buy 1, get 1 free
    expect(saved(5)).toBe(60); // buy 2, get 3 free: three of five are free
  });

  test("the bigger option goes first and the smaller one takes what is left", () => {
    expect(saved(7)).toBe(80); // 5 as buy 2 get 3 (60), then 2 as buy 1 get 1 (20)
    expect(saved(10)).toBe(120); // two sets of the big option
  });

  test("with only the first option it works as it always did", () => {
    const single = bogo({ deals: [] });
    expect(saved(2, single)).toBe(20);
    expect(saved(5, single)).toBe(40);
  });

  test("survives the compact form the checkout Function reads", () => {
    const config = cleanOffers({ offers: [bogo()] });
    const back = parseShards(compileOffers(config)).offers[0] as BogoOffer;
    expect(dealsOf(back)).toEqual(dealsOf(config.offers[0] as BogoOffer));
    expect(dealsOf(back)).toHaveLength(2);
  });
});

describe("saving the options", () => {
  const input = (extra: Record<string, unknown> = {}) => ({ ...bogo(), ...extra });
  const saveOf = (extra: Record<string, unknown>) => {
    const checked = checkInput(input(extra));
    return "offer" in checked && checked.offer.type === "bogo" ? checked.offer : null;
  };

  test("keeps good options (numbers may arrive as text)", () => {
    const offer = saveOf({ deals: [{ buyQuantity: "2", getQuantity: "3", reward: { kind: "free", value: 0 } }] });
    expect(offer?.deals).toEqual([{ buyQuantity: 2, getQuantity: 3, reward: { kind: "free", value: 0 } }]);
  });

  test("when loading, unreadable options and repeats are dropped quietly", () => {
    const [offer] = cleanOffers({ offers: [bogo({ deals: [{ buyQuantity: 2, getQuantity: 3, reward: { kind: "free", value: 0 } }, { buyQuantity: 2, getQuantity: 3, reward: { kind: "free", value: 0 } }, { buyQuantity: 0, getQuantity: 1, reward: { kind: "free", value: 0 } }] })] }).offers;
    expect((offer as BogoOffer).deals).toHaveLength(1);
  });

  test("an unreadable option is called out by number so it can be fixed", () => {
    const checked = checkInput(input({ deals: [{ buyQuantity: "x", getQuantity: 1, reward: { kind: "free", value: 0 } }] }));
    expect("problems" in checked && checked.problems.join(" ")).toContain("Option 2");
  });

  test("an option the same as the first is refused", () => {
    const checked = checkInput(input({ deals: [{ buyQuantity: 1, getQuantity: 1, reward: { kind: "percent", value: 50 } }] }));
    expect("problems" in checked && checked.problems.join(" ")).toContain("already buys");
  });

  test("a reward from a different product has just the one deal", () => {
    expect(saveOf({ getProductIds: [P(2)] })?.deals).toEqual([]);
  });

  test("an older offer has no extra options", () => {
    const older = { ...bogo() } as Record<string, unknown>;
    delete older.deals;
    const [offer] = cleanOffers({ offers: [older] }).offers;
    expect((offer as BogoOffer).deals).toEqual([]);
  });
});

describe("the product page rows", () => {
  const liquid = new Liquid({ root: [`${__dirname}/../extensions/bundle-picker/snippets`], extname: ".liquid", jsTruthy: false });
  liquid.registerFilter("t", (key: string) => key);
  liquid.registerFilter("money", (cents: number) => `$${(cents / 100).toFixed(2)}`);
  liquid.registerFilter("handleize", (value: string) => String(value).toLowerCase());
  const snippet = readFileSync(`${__dirname}/../extensions/bundle-picker/snippets/bb_bogo.liquid`, "utf8");
  const render = (offer: unknown) =>
    liquid.parseAndRender(snippet, { product: { id: 1, selected_or_first_available_variant: { price: 2000 } }, offers: { v: 2, offers: [offer] }, products: {}, uid: "u" });

  test("shows a row for every option, the first one chosen, each setting the theme's quantity", async () => {
    const html = await render(cleanOffers({ offers: [bogo()] }).offers[0]);
    expect([...html.matchAll(/data-bundlebee-quantity="(\d+)"/g)].map((match) => match[1])).toEqual(["1", "2", "5"]);
    expect(html.match(/ checked>/g)).toHaveLength(1);
    // $20 x 5 = $100 gross, three free: $40
    expect(html).toContain("$40.00");
    expect(html).toContain("$100.00");
  });
});

describe("a theme with no quantity box", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  test("the chosen option's quantity still reaches the add to cart, through a quantity field BundleBee adds", () => {
    document.body.innerHTML =
      '<form action="/cart/add" method="post"><input name="id" value="10"><button type="submit">Add</button></form>' +
      '<div class="bundlebee-offer" data-bundlebee-quantity-offer><label class="bundlebee-offer__option"><input type="radio" class="bundlebee-offer__radio" data-bundlebee-quantity="5" checked></label></div>';
    for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
    (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-core.js`, "utf8"));
    const field = document.querySelector<HTMLInputElement>('form [name="quantity"]');
    expect(field?.value).toBe("5");
  });

  test("a theme that redraws its form and puts the quantity back to 1 gets the chosen quantity again when Add to cart is pressed", () => {
    document.body.innerHTML =
      '<form action="/cart/add" method="post"><input name="id" value="10"><input name="quantity" value="1"><button type="submit">Add</button></form>' +
      '<div class="bundlebee-offer" data-bundlebee-quantity-offer><label class="bundlebee-offer__option"><input type="radio" class="bundlebee-offer__radio" data-bundlebee-quantity="2" checked></label></div>';
    for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
    (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-core.js`, "utf8"));
    const quantity = document.querySelector<HTMLInputElement>('form [name="quantity"]')!;
    // the theme redraws the form after a variant change: the quantity is 1 again, with no event
    quantity.value = "1";
    let sentWith = "";
    // the theme's own click handler reads the quantity when the button is pressed (it runs after ours)
    document.querySelector("form button")!.addEventListener("click", (event) => {
      event.preventDefault();
      sentWith = quantity.value;
    });
    document.querySelector<HTMLButtonElement>("form button")!.click();
    expect(sentWith).toBe("2");
  });

  describe("when the theme ignores the quantity BundleBee sets", () => {
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

    function page(variant = 10) {
      document.body.innerHTML =
        `<form action="/cart/add" method="post"><input name="id" value="${variant}"><button type="submit">Add</button></form>` +
        '<div class="bundlebee-offer" data-bundlebee-quantity-offer><label class="bundlebee-offer__option"><input type="radio" class="bundlebee-offer__radio" data-bundlebee-quantity="2" checked></label></div>';
      document.querySelector("form button")!.addEventListener("click", (event) => event.preventDefault());
    }

    function load(carts: unknown[]) {
      const adds: unknown[] = [];
      let call = 0;
      window.fetch = vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).includes("/cart.js")) return json(carts[Math.min(call++, carts.length - 1)]);
        if (String(url).includes("/cart/add.js")) adds.push(JSON.parse(String(init?.body)));
        return json({ items: [] });
      }) as typeof window.fetch;
      for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
      (0, eval)(readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-core.js`, "utf8"));
      return adds;
    }

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    test("the rest of the chosen quantity is added after the theme's own add", async () => {
      page();
      const adds = load([{ items: [] }, { items: [{ variant_id: 10, quantity: 1 }] }]);
      document.querySelector<HTMLButtonElement>("form button")!.click();
      await vi.advanceTimersByTimeAsync(1200);
      expect(adds).toEqual([{ items: [{ id: 10, quantity: 1 }] }]);
    });

    test("nothing is added when the theme already added the whole quantity", async () => {
      page();
      const adds = load([{ items: [] }, { items: [{ variant_id: 10, quantity: 2 }] }]);
      document.querySelector<HTMLButtonElement>("form button")!.click();
      await vi.advanceTimersByTimeAsync(1200);
      expect(adds).toEqual([]);
    });

    test("what was already in the cart before is not counted as the new add", async () => {
      page();
      const adds = load([{ items: [{ variant_id: 10, quantity: 3 }] }, { items: [{ variant_id: 10, quantity: 5 }] }]);
      document.querySelector<HTMLButtonElement>("form button")!.click();
      await vi.advanceTimersByTimeAsync(1200);
      expect(adds).toEqual([]);
    });
  });
});

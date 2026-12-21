import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { CurrencyContext } from "./currency-context";
import { QuantityOfferPreview } from "./OfferPreview";
import { GiftPreview } from "./OfferPreviewMore";
import { DiscountFields } from "./offer-form/fields";

const lookup = (id: string) => ({ id, title: id === "gift" ? "Free mug" : "A product" });

/** The offer editor draws every amount in the currency the store sells in, never a hard-coded dollar sign. */
describe("preview currency", () => {
  test("a store that sells in rupees sees rupee amounts in the quantity preview", () => {
    render(
      <CurrencyContext.Provider value="INR">
        <QuantityOfferPreview tiers={[{ quantity: "2", kind: "percent", value: "10" }]} />
      </CurrencyContext.Provider>,
    );
    // 2 at 10% off a 20.00 unit price: 36.00 against 40.00.
    expect(screen.getByText("₹36.00")).toBeInTheDocument();
    expect(screen.getByText("₹40.00")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("$");
  });

  test("an amount-off tier names its saving in the store's currency", () => {
    render(
      <CurrencyContext.Provider value="INR">
        <QuantityOfferPreview tiers={[{ quantity: "2", kind: "amount", value: "2.5" }]} />
      </CurrencyContext.Provider>,
    );
    expect(screen.getByText("Save ₹5.00")).toBeInTheDocument();
  });

  test("a store that sells in dollars is unchanged, and so is one that names no currency", () => {
    render(<QuantityOfferPreview tiers={[{ quantity: "2", kind: "percent", value: "10" }]} />);
    expect(screen.getByText("$36.00")).toBeInTheDocument();
  });

  test("a currency with no minor unit shows whole amounts", () => {
    render(
      <CurrencyContext.Provider value="JPY">
        <QuantityOfferPreview tiers={[{ quantity: "2", kind: "percent", value: "10" }]} />
      </CurrencyContext.Provider>,
    );
    expect(screen.getByText("¥36")).toBeInTheDocument();
  });

  test("a gift that unlocks at a cart amount says the amount in the store's currency", () => {
    render(
      <CurrencyContext.Provider value="INR">
        <GiftPreview input={{ giftProductId: "gift", trigger: { kind: "subtotal", value: 500 } }} lookup={lookup} device="desktop" />
      </CurrencyContext.Provider>,
    );
    expect(screen.getByText("Free when your cart reaches ₹500.00")).toBeInTheDocument();
    expect(screen.getByText(/Add ₹500\.00 more to get a free Free mug/)).toBeInTheDocument();
  });
});

describe("discount field labels", () => {
  const fieldFor = (currency: string, kind: string) => {
    const { container } = render(
      <CurrencyContext.Provider value={currency}>
        <DiscountFields kind={kind} value="5" kinds={["percent", "amount", "fixed_price"]} unit="bundle" onKind={() => {}} onValue={() => {}} />
      </CurrencyContext.Provider>,
    );
    const field = container.querySelector("s-number-field") as (HTMLElement & { label?: string }) | null;
    return field?.getAttribute("label") ?? field?.label ?? null;
  };

  test("an amount is labelled with the store's currency sign, so nobody types dollars by mistake", () => {
    expect(fieldFor("INR", "amount")).toBe("Amount off (₹)");
    expect(fieldFor("INR", "fixed_price")).toBe("Price (₹)");
  });

  test("a percentage is never given a currency sign", () => {
    expect(fieldFor("INR", "percent")).toBe("Percent");
  });

  test("a dollar store reads the same as ever, with its own sign", () => {
    expect(fieldFor("USD", "amount")).toBe("Amount off ($)");
  });
});

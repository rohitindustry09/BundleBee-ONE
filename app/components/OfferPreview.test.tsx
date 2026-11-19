import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { BundleOfferPreview, QuantityOfferPreview } from "./OfferPreview";

describe("QuantityOfferPreview", () => {
  test("shows the standard-price baseline plus each valid tier, with its savings", () => {
    render(
      <QuantityOfferPreview
        tiers={[
          { quantity: "2", kind: "percent", value: "10" },
          { quantity: "4", kind: "percent", value: "20" },
        ]}
      />,
    );

    expect(screen.getByText("1 pack")).toBeInTheDocument();
    expect(screen.getByText("Standard price")).toBeInTheDocument();
    expect(screen.getByText("2 pack")).toBeInTheDocument();
    expect(screen.getByText("4 pack")).toBeInTheDocument();
    expect(screen.getByText("Save 10%")).toBeInTheDocument();
    expect(screen.getByText("Save 20%")).toBeInTheDocument();
    // At $20.00 each: 4 at 20% off = $64.00, shown against the $80.00 full price.
    expect(screen.getByText("$64.00")).toBeInTheDocument();
    expect(screen.getByText("$80.00")).toBeInTheDocument();
  });

  test("an amount-off tier is never more than the unit price", () => {
    render(<QuantityOfferPreview tiers={[{ quantity: "2", kind: "amount", value: "500" }]} />);
    // $20.00 unit price, an amount of $500 each is capped at $20.00, so the pack is free.
    expect(screen.getByText("$0.00")).toBeInTheDocument();
  });

  test("gives a hint instead of a broken preview when there is no valid tier yet", () => {
    render(<QuantityOfferPreview tiers={[{ quantity: "", kind: "percent", value: "" }]} />);
    expect(screen.getByText(/Add a valid tier/)).toBeInTheDocument();
  });

  test("the preview price field starts at a reasonable default", () => {
    const { container } = render(<QuantityOfferPreview tiers={[{ quantity: "2", kind: "percent", value: "50" }]} />);
    const field = container.querySelector("s-number-field") as (HTMLElement & { value?: string }) | null;
    expect(field).not.toBeNull();
    expect(Number(field!.value ?? field!.getAttribute("value"))).toBe(20);
  });
});

describe("BundleOfferPreview", () => {
  test("shows the main product alone and the bundle, with its savings and partner chips", () => {
    render(
      <BundleOfferPreview
        title="Shake + Bar"
        main={{ id: "gid://shopify/Product/1", title: "Shake" }}
        partners={[{ id: "gid://shopify/Product/2", title: "Nutrition bar", quantity: "1" }]}
        kind="percent"
        value="10"
      />,
    );

    expect(screen.getByText("Shake")).toBeInTheDocument();
    expect(screen.getByText("Shake + Bar")).toBeInTheDocument();
    expect(screen.getByText("Nutrition bar")).toBeInTheDocument();
    // Two products at $20.00 each = $40.00, 10% off = $36.00.
    expect(screen.getByText("$36.00")).toBeInTheDocument();
    expect(screen.getByText("$40.00")).toBeInTheDocument();
    expect(screen.getByText("Save $4.00")).toBeInTheDocument();
  });

  test("asks to finish setting up the bundle before showing a preview", () => {
    render(<BundleOfferPreview title="" main={null} partners={[]} kind="percent" value="10" />);
    expect(screen.getByText(/Choose the main product/)).toBeInTheDocument();
  });
});

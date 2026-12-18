import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { CheckMark } from "./OfferPreview";
import { UpsellPreview } from "./OfferPreviewMore";

const lookup = () => ({ id: "gid://shopify/Product/2", title: "Partner product", image: "", variantId: "", price: 1600 });

describe("the add-on preview's checkbox", () => {
  test("is drawn like the storefront's: the accent colour with a white tick, not the browser's own blue box", () => {
    const { container } = render(<UpsellPreview input={{ productId: "gid://shopify/Product/2", reward: { kind: "none" } }} lookup={lookup as never} device="desktop" />);

    expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    const box = container.querySelector("[data-bx-check]") as HTMLElement;
    expect(box).not.toBeNull();
    expect(box.getAttribute("data-checked")).toBe("true");
    expect(box.querySelector("svg path")).not.toBeNull();
    expect(screen.getByText("Add this to your order")).toBeInTheDocument();
  });

  test("an unticked box is an empty white square with a grey edge", () => {
    const { container } = render(<CheckMark checked={false} />);
    const box = container.querySelector("[data-bx-check]") as HTMLElement;
    expect(box.getAttribute("data-checked")).toBe("false");
    expect(box.querySelector("svg")).toBeNull();
  });
});

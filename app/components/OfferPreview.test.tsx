import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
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

  test("asks to choose the main product before showing a preview", () => {
    render(<BundleOfferPreview title="" main={null} partners={[]} kind="percent" value="10" />);
    expect(screen.getByText(/Choose the main product/)).toBeInTheDocument();
  });

  test("once the main product is chosen, says what is still missing: a product to bundle it with", () => {
    render(<BundleOfferPreview title="" main={{ id: "gid://shopify/Product/1", title: "Shake" }} partners={[]} kind="percent" value="10" />);
    expect(screen.getByText(/Add at least one product under .?Bundled with.? to see a preview/)).toBeInTheDocument();
    expect(screen.queryByText(/Choose the main product/)).not.toBeInTheDocument();
  });
});

describe("the preview's badge", () => {
  const tiers = [
    { quantity: 2, kind: "percent", value: 10 },
    { quantity: 3, kind: "percent", value: 20 },
    { quantity: 4, kind: "percent", value: 30 },
  ] as never;

  /** The preview's rows, one string each, the "1 pack" row first. */
  function rows(props: { badge?: string; badgeQuantity?: number }): string[] {
    const html = renderToStaticMarkup(<QuantityOfferPreview tiers={tiers} compact badge={props.badge ?? "Most popular"} badgeQuantity={props.badgeQuantity} />);
    return html.split('class="bxp-row"').slice(1);
  }
  const row = (all: string[], quantity: number) => all.find((html) => html.includes(`${quantity} pack`))!;

  test("goes on the pack the merchant chose, and that pack is the highlighted one", () => {
    const all = rows({ badgeQuantity: 3 });
    expect(row(all, 3)).toContain("Most popular");
    expect(row(all, 3)).toContain('data-selected="true"');
    for (const other of [1, 2, 4]) {
      expect(row(all, other)).not.toContain("Most popular");
      expect(row(all, other)).toContain('data-selected="false"');
    }
  });

  test("a pack's own badge shows on that pack too, and its row label shows as the row's name", () => {
    const own = [
      { quantity: 2, kind: "percent", value: 10, label: "Duo" },
      { quantity: 3, kind: "percent", value: 20 },
      { quantity: 4, kind: "percent", value: 30, badge: "Best value" },
    ] as never;
    const html = renderToStaticMarkup(<QuantityOfferPreview tiers={own} compact badge="Most popular" badgeQuantity={3} />);
    const all = html.split('class="bxp-row"').slice(1);
    const at = (needle: string) => all.find((part) => part.includes(needle))!;
    expect(at("3 pack")).toContain("Most popular");
    expect(at("4 pack")).toContain("Best value");
    expect(at("4 pack")).not.toContain("Most popular");
    expect(at("Duo")).not.toContain("Best value");
    expect(at("Duo")).not.toContain("Most popular");
  });

  test("stays on the last pack when none is chosen, or the chosen one is not a pack", () => {
    for (const badgeQuantity of [undefined, 0, 9]) {
      const all = rows({ badgeQuantity });
      expect(row(all, 4), String(badgeQuantity)).toContain("Most popular");
      expect(row(all, 3), String(badgeQuantity)).not.toContain("Most popular");
    }
  });

  test("floats on the pack's top edge at the left, as a pill, outside the pack's text", () => {
    const html = row(rows({ badgeQuantity: 2 }), 2);
    const badge = html.indexOf('class="bxp-badge"');
    expect(badge).toBeGreaterThan(html.indexOf("2 pack"));
    const style = html.slice(badge, badge + 260);
    expect(style).toContain("position:absolute");
    expect(style).toMatch(/top:-\d+px/);
    expect(style).toMatch(/left:\d+px/);
    expect(style).toContain("border-radius:999px");
  });

  test("takes the colour chosen for it, with readable text on it, and keeps the dark default without one", () => {
    const own = [
      { quantity: 2, kind: "percent", value: 10 },
      { quantity: 3, kind: "percent", value: 20 },
      { quantity: 4, kind: "percent", value: 30, badge: "Best value", badgeColor: "#fde047" },
    ] as never;
    const html = renderToStaticMarkup(<QuantityOfferPreview tiers={own} compact badge="Most popular" badgeQuantity={3} badgeColor="#2563eb" />);
    const all = html.split('class="bxp-row"').slice(1);
    const pill = (quantity: number) => all.find((part) => part.includes(`${quantity} pack`))!.match(/class="bxp-badge" style="[^"]*"/)![0];
    expect(pill(3)).toContain("background:#2563eb");
    expect(pill(3)).toContain("color:#ffffff");
    expect(pill(4)).toContain("background:#fde047");
    expect(pill(4)).toContain("color:#161616");
    expect(row(rows({ badgeQuantity: 2 }), 2).match(/class="bxp-badge" style="[^"]*"/)![0]).toContain("background:#111827");
  });

  test("is left out when there is no badge text", () => {
    expect(rows({ badge: "" }).join("")).not.toContain("bxp-badge");
  });
});

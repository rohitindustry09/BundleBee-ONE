import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { FbtPreview } from "./OfferPreviewMore";

const P = (n: number) => `gid://shopify/Product/${n}`;
const lookup = (id: string) => ({ id, title: `Product ${id.split("/").pop()}`, image: "" });
const html = (layout?: string) =>
  renderToStaticMarkup(
    <FbtPreview input={{ mainProductId: P(1), productIds: [P(2), P(3)], kind: "percent", value: 10, ...(layout ? { layout } : {}) }} lookup={lookup} device="desktop" />,
  );

describe("the frequently-bought-together preview follows the chosen layout", () => {
  test("each layout draws differently", () => {
    const drawn = ["classic", "stacked", "compact", "grid", "carousel"].map((layout) => html(layout));
    expect(new Set(drawn).size).toBe(5);
    expect(drawn[0]).toContain("+");
    expect(drawn[1]).toContain("This item");
    expect(drawn[2]).toContain("ellipsis");
    expect(drawn[3]).toContain("repeat(auto-fill");
    expect(drawn[4]).toContain("overflow-x:auto");
  });

  test("no layout chosen means the classic row", () => {
    expect(html()).toBe(html("classic"));
  });

  test("every layout shows the same total", () => {
    for (const layout of ["classic", "stacked", "compact", "grid", "carousel"]) expect(html(layout)).toContain("$54.00");
  });
});

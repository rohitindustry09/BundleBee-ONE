import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { PreviewLink } from "./PreviewLink";

afterEach(cleanup);

describe("the Live preview link", () => {
  test("opens the product's page on the store in a new tab", () => {
    render(<PreviewLink href="https://demo.myshopify.com/products/tee" />);
    const link = screen.getByRole("link", { name: /view .* on your store/i });
    expect(link.getAttribute("href")).toBe("https://demo.myshopify.com/products/tee");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  test("its hover text reminds the merchant to save first", () => {
    render(<PreviewLink href="https://demo.myshopify.com/products/tee" />);
    expect(screen.getByRole("link").getAttribute("title")).toMatch(/save the offer first/i);
  });

  test("is a switched-off button, not a link, until a product is chosen", () => {
    render(<PreviewLink href={null} />);
    expect(screen.queryByRole("link")).toBeNull();
    const button = screen.getByRole("button", { name: /choose a product/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});

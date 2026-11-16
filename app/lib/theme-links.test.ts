import { describe, expect, test } from "vitest";
import { BLOCK_HANDLE, blockEditorLink } from "./theme-links";

describe("blockEditorLink", () => {
  test("opens the product page with the block ready to add, in the given theme", () => {
    expect(blockEditorLink("shop.myshopify.com", "key1", "123")).toBe(
      `https://shop.myshopify.com/admin/themes/123/editor?template=product&addAppBlockId=key1/${BLOCK_HANDLE}&target=mainSection`,
    );
  });

  test("uses the live theme when none is given", () => {
    expect(blockEditorLink("shop.myshopify.com", "key1")).toContain("/themes/current/editor");
  });

  test("the block's handle matches its file name", () => {
    expect(BLOCK_HANDLE).toBe("bundle_offer");
  });
});

import { describe, expect, test } from "vitest";
import { BLOCK_FOR_TYPE, BLOCK_HANDLE, blockEditorLink, embedEditorLink, PRODUCT_BLOCKS } from "./theme-links";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("blockEditorLink", () => {
  test("opens the product page with the block ready to add, in the given theme", () => {
    expect(blockEditorLink("shop.myshopify.com", "key1", "123")).toBe(
      `https://shop.myshopify.com/admin/themes/123/editor?template=product&addAppBlockId=key1/${BLOCK_HANDLE}&target=mainSection`,
    );
  });

  test("uses the live theme when none is given, and any block's handle", () => {
    expect(blockEditorLink("shop.myshopify.com", "key1")).toContain("/themes/current/editor");
    expect(blockEditorLink("shop.myshopify.com", "key1", "1", "fbt_offer")).toContain("key1/fbt_offer");
  });
});

describe("embedEditorLink", () => {
  test("opens the App embeds panel with the BundleBee embed ready to switch on", () => {
    expect(embedEditorLink("shop.myshopify.com", "key1", "9")).toBe(
      "https://shop.myshopify.com/admin/themes/9/editor?context=apps&activateAppId=key1/bundlebee_embed",
    );
  });
});

describe("block handles", () => {
  const files = readdirSync(resolve(__dirname, "../../extensions/bundle-picker/blocks")).map((file) => file.replace(".liquid", ""));

  test("every block named here exists as a file, so the deep links never point at nothing", () => {
    for (const block of PRODUCT_BLOCKS) expect(files, block.handle).toContain(block.handle);
    expect(files).toContain("bundlebee_embed");
  });

  test("every block file is listed, so nothing is missing from setup or Help", () => {
    const listed = new Set(PRODUCT_BLOCKS.map((block) => block.handle));
    for (const file of files.filter((name) => name !== "bundlebee_embed")) expect(listed.has(file), file).toBe(true);
  });

  test("free gifts use the app embed, not a product block", () => {
    expect(BLOCK_FOR_TYPE.gift).toBeNull();
  });
});

describe("block names in the theme editor", () => {
  const dir = resolve(__dirname, "../../extensions/bundle-picker/blocks");

  test("each is at most 25 characters, which is the most Shopify accepts when a version is created", () => {
    for (const file of readdirSync(dir)) {
      const text = readFileSync(resolve(dir, file), "utf8");
      const name = /\{% schema %\}[\s\S]*?"name":\s*"([^"]+)"/.exec(text)?.[1];
      expect(name, file).toBeTruthy();
      expect(name!.length, `${file}: "${name}"`).toBeLessThanOrEqual(25);
    }
  });

  test("the names shown in the app match the names in the theme editor", () => {
    for (const block of PRODUCT_BLOCKS) {
      const text = readFileSync(resolve(dir, `${block.handle}.liquid`), "utf8");
      expect(/"name":\s*"([^"]+)"/.exec(text)?.[1], block.handle).toBe(block.name);
    }
  });
});

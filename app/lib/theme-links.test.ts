import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { blockEditorLink, EMBED_HANDLE, EMBED_NAME, embedEditorLink, OFFERS_BLOCK_HANDLE, OFFERS_BLOCK_NAME } from "./theme-links";

const blocksDir = resolve(__dirname, "../../extensions/bundle-picker/blocks");
const schemaOf = (file: string) => {
  const text = readFileSync(resolve(blocksDir, file), "utf8");
  return JSON.parse(/\{% schema %\}([\s\S]*?)\{% endschema %\}/.exec(text)![1]!) as { name: string; target: string };
};

describe("links into the theme editor", () => {
  test("the block link opens the product page with the block ready to add", () => {
    expect(blockEditorLink("shop.myshopify.com", "key1", "123")).toBe(
      `https://shop.myshopify.com/admin/themes/123/editor?template=product&addAppBlockId=key1/${OFFERS_BLOCK_HANDLE}&target=mainSection`,
    );
    expect(blockEditorLink("shop.myshopify.com", "key1")).toContain("/themes/current/editor");
  });

  test("the embed link opens the App embeds panel with BundleBee ready to switch on", () => {
    expect(embedEditorLink("shop.myshopify.com", "key1", "9")).toBe(
      "https://shop.myshopify.com/admin/themes/9/editor?context=apps&activateAppId=key1/bundlebee_embed",
    );
  });
});

describe("what the theme extension ships", () => {
  test("is exactly one app embed and one optional block, so there is nothing else to add", () => {
    expect(readdirSync(blocksDir).sort()).toEqual([`${EMBED_HANDLE}.liquid`, `${OFFERS_BLOCK_HANDLE}.liquid`].sort());
  });

  test("the names in the app match the names in the theme editor, within Shopify's 25-character limit", () => {
    expect(schemaOf(`${EMBED_HANDLE}.liquid`).name).toBe(EMBED_NAME);
    expect(schemaOf(`${OFFERS_BLOCK_HANDLE}.liquid`).name).toBe(OFFERS_BLOCK_NAME);
    for (const name of [EMBED_NAME, OFFERS_BLOCK_NAME]) expect(name.length).toBeLessThanOrEqual(25);
  });

  test("the embed targets the page body and the block targets a section", () => {
    expect(schemaOf(`${EMBED_HANDLE}.liquid`).target).toBe("body");
    expect(schemaOf(`${OFFERS_BLOCK_HANDLE}.liquid`).target).toBe("section");
  });
});

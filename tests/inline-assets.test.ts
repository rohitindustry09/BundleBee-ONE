import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { buildSnippets } from "../scripts/build-storefront.mjs";

const ext = resolve(__dirname, "../extensions/bundle-picker");

describe("the early guard printed inside the page", () => {
  test("is up to date with its source (run `node scripts/build-storefront.mjs`)", () => {
    const built = buildSnippets();
    expect(Object.keys(built)).toEqual(["bb_early.liquid"]);
    expect(readFileSync(resolve(ext, "snippets/bb_early.liquid"), "utf8").replace(/\r\n/g, "\n")).toBe(built["bb_early.liquid"]);
  });

  test("holds no Liquid tags, so Shopify prints it exactly as it is, and is small enough for every product page", () => {
    const text = buildSnippets()["bb_early.liquid"]!;
    expect(text).not.toContain("{{");
    expect(text).not.toContain("{%");
    expect(text.length).toBeLessThan(1500);
  });
});

describe("a theme app extension's Liquid", () => {
  test("stays well under Shopify's 100 KB for all of it, so a deploy is never refused for size", () => {
    let total = 0;
    for (const dir of ["blocks", "snippets"]) {
      for (const file of readdirSync(resolve(ext, dir)).filter((name) => name.endsWith(".liquid"))) total += readFileSync(resolve(ext, dir, file)).length;
    }
    expect(total).toBeLessThan(70 * 1024);
  });
});

import { describe, expect, test } from "vitest";
import { listThemes, toThemeChoices } from "./themes.server";
import type { AdminGraphql } from "./admin.server";

const template = (...handles: string[]) =>
  JSON.stringify({ sections: { main: { type: "main-product", blocks: Object.fromEntries(handles.map((handle, i) => [`b${i}`, { type: `shopify://apps/bundlebee/blocks/${handle}/abc` }])) } } });

const settings = (embedType: string, disabled = false) =>
  JSON.stringify({ current: { blocks: { e1: { type: `shopify://apps/bundlebee/blocks/${embedType}/xyz`, disabled } } } });

const node = (id: number, role: string, files: { filename: string; content?: string }[]) => ({
  id: `gid://shopify/OnlineStoreTheme/${id}`,
  name: `Theme ${id}`,
  role,
  files: { nodes: files.map((file) => ({ filename: file.filename, body: file.content === undefined ? null : { content: file.content } })) },
});

describe("toThemeChoices", () => {
  test("reports the embed as switched on and the optional block as placed", () => {
    const [live] = toThemeChoices([
      node(1, "MAIN", [
        { filename: "templates/product.json", content: template("offers") },
        { filename: "config/settings_data.json", content: settings("bundlebee_embed") },
      ]),
    ]);
    expect(live).toMatchObject({ live: true, supportsBlocks: true, embed: "added", offersBlock: "added" });
  });

  test("the block is optional: missing is a normal state, not a problem", () => {
    const [theme] = toThemeChoices([
      node(1, "MAIN", [
        { filename: "templates/product.json", content: template() },
        { filename: "config/settings_data.json", content: settings("bundlebee_embed") },
      ]),
    ]);
    expect(theme).toMatchObject({ embed: "added", offersBlock: "missing" });
  });

  test("a switched-off embed is not on", () => {
    const [theme] = toThemeChoices([node(1, "MAIN", [{ filename: "config/settings_data.json", content: settings("bundlebee_embed", true) }])]);
    expect(theme!.embed).toBe("disabled");
  });

  test("the live theme comes first, and themes the app cannot use are left out", () => {
    const choices = toThemeChoices([node(1, "UNPUBLISHED", []), node(2, "MAIN", []), node(3, "ARCHIVED", [])]);
    expect(choices.map((choice) => choice.id)).toEqual(["2", "1"]);
  });

  test("a theme without a JSON product template cannot take blocks, and nothing can be told", () => {
    const [theme] = toThemeChoices([node(1, "MAIN", [])]);
    expect(theme).toMatchObject({ supportsBlocks: false, embed: null, offersBlock: null });
  });
});

describe("listThemes", () => {
  test("is null, not an empty list, when Shopify refuses (the permission is not approved yet)", async () => {
    const admin: AdminGraphql = { graphql: async () => new Response(JSON.stringify({ errors: [{ message: "Access denied for themes field." }] })) };
    expect(await listThemes(admin)).toBeNull();
  });

  test("asks for the product template and the theme settings only", async () => {
    let query = "";
    const admin: AdminGraphql = {
      graphql: async (q) => {
        query = q;
        return new Response(JSON.stringify({ data: { themes: { nodes: [] } } }));
      },
    };
    expect(await listThemes(admin)).toEqual([]);
    expect(query).toContain("templates/product.json");
    expect(query).toContain("config/settings_data.json");
  });
});

// Builds the storefront scripts in extensions/bundle-picker/assets from the sources in storefront/.
// Each theme block loads only the script it needs, and each must stay small (Shopify's theme check
// and "Built for Shopify" both limit an app block's script to 10,000 bytes), so the shared helpers
// are copied into each output at build time instead of being loaded as a separate file.
//
// Usage: node scripts/build-storefront.mjs          (writes the files)
//        import { buildAll } from "./build-storefront.mjs"   (returns { file: text } without writing)

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

const BUNDLES = {
  "bundlebee-core.js": {
    helpers: ["constants", "each", "isCartForm", "themeFields", "setField", "setThemeQuantity", "setThemeVariant", "post", "getCart", "announceCartChange", "addToCart", "packExtras"],
    source: "core",
  },
  // "Buy it now" skips the cart: this puts the pack's sizes and the free gift in it first. Loaded ahead of core.
  "bundlebee-buy.js": {
    helpers: ["constants", "each", "isCartForm", "themeFields", "setField", "setThemeQuantity", "setThemeVariant", "post", "packExtras"],
    source: "buy",
  },
  "bundlebee-fbt.js": {
    helpers: ["constants", "each", "isCartForm", "themeFields", "setField", "setThemeVariant", "formatMoney", "currencyRate", "post", "addToCart"],
    source: "fbt",
  },
  "bundlebee-mix.js": {
    helpers: ["constants", "each", "isCartForm", "themeFields", "setField", "setThemeQuantity", "setThemeVariant", "post", "getCart", "announceCartChange", "addToCart"],
    source: "mix",
  },
  "bundlebee-dropdown.js": {
    helpers: ["dropdown"],
    source: "dropdown",
  },
  "bundlebee-theme.js": {
    helpers: ["constants", "refreshTheme"],
    source: "theme",
  },
  "bundlebee-track.js": {
    helpers: ["each"],
    source: "track",
  },
  "bundlebee-gifts.js": {
    helpers: ["constants", "each", "formatMoney", "currencyRate", "post", "getCart", "announceCartChange", "addToCart"],
    source: "gifts",
  },
};

export const MAX_BYTES = 10000;

const read = (path) => readFileSync(resolve(root, "storefront", path), "utf8").replace(/\r\n/g, "\n");

/** Drops comments that fill whole lines and the indentation: a safe, small "minify" that keeps the code readable. */
function tidy(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("//"))
    .join("\n");
}

export function buildAll() {
  const out = {};
  for (const [file, { helpers, source }] of Object.entries(BUNDLES)) {
    const parts = helpers.map((name) => read(`helpers/${name}.js`));
    parts.push(read(`${source}.js`));
    const body = tidy(parts.join("\n"));
    out[file] =
      `/* BundleBee ${file}: generated from storefront/, do not edit. */\n` +
      // The same script can be asked for twice (by the app embed and by a block): run it once.
      `(function () {\n"use strict";\nif (window["__bb_${source}"]) return;\nwindow["__bb_${source}"] = true;\n${body}\n})();\n`;
  }
  return out;
}

/**
 * The pieces printed inside the page by the app embed, so they are there at once and need no request: the early guard. It is
 * generated here so the source stays the one place to edit. (A theme app extension's Liquid may not pass 100 KB in all, so
 * nothing big is printed this way: the stylesheet stays a file.)
 */
export function buildEarly() {
  return `<script data-bundlebee-early>\n${tidy(read("early.js"))}\n</script>\n`;
}

export function buildSnippets() {
  return { "bb_early.liquid": buildEarly() };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outputs = buildAll();
  const snippets = buildSnippets();
  const dir = resolve(root, "extensions/bundle-picker/assets");
  mkdirSync(dir, { recursive: true });
  for (const [file, text] of Object.entries(outputs)) {
    writeFileSync(resolve(dir, file), text);
    const bytes = Buffer.byteLength(text);
    console.log(`${file}: ${bytes} bytes${bytes > MAX_BYTES ? "  (OVER THE LIMIT)" : ""}`);
  }
  const snippetDir = resolve(root, "extensions/bundle-picker/snippets");
  for (const [file, text] of Object.entries(snippets)) {
    writeFileSync(resolve(snippetDir, file), text);
    console.log(`snippets/${file}: ${Buffer.byteLength(text)} bytes`);
  }
}

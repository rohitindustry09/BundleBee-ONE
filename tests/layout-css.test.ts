import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

/**
 * Layout faults found by looking at every offer at 290, 340, 480 and 760px wide. Each rule here stops one of them
 * coming back. A browser is what proves the look; these keep the rules from being deleted or loosened by accident.
 */
const ext = resolve(__dirname, "../extensions/bundle-picker");
const css = readFileSync(resolve(ext, "assets/bundle-picker.css"), "utf8").replace(/\r\n/g, "\n");
const flat = css.replace(/\s+/g, " ");
const mix = readFileSync(resolve(ext, "snippets/bb_mix.liquid"), "utf8");

const ruleBody = (selector: string) => {
  const at = flat.indexOf(`${selector} {`);
  const compact = flat.indexOf(`${selector}{`);
  const start = at >= 0 ? at + selector.length + 2 : compact >= 0 ? compact + selector.length + 1 : -1;
  return start < 0 ? undefined : flat.slice(start, flat.indexOf("}", start));
};

describe("layouts that held up badly", () => {
  test("the carousel scrolls sideways only: no second, vertical scrollbar beside it", () => {
    expect(ruleBody(".bundlebee-fbt--carousel .bundlebee-fbt__items")).toMatch(/overflow-y:\s*hidden/);
  });

  test("the selected pack, with its size rows open, takes the whole row of a grid, so the rows are not squeezed into a narrow card", () => {
    expect(flat).toMatch(/\.bundlebee-layout--grid \.bundlebee-offer__option\.is-selected:has\(\.bundlebee-offer__units\)\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/);
  });

  test("a corner badge in a list leaves its own strip above the content, so it never covers the price", () => {
    expect(flat).toMatch(/\.bundlebee-layout--list\.bundlebee-badge--corner \.bundlebee-offer__option:has\(\.bundlebee-offer__pill\)\s*\{[^}]*padding-top:\s*2\d?px/);
  });

  test("a grid that has collapsed to one column gives its corner badge the same strip, since it is a list again", () => {
    expect(flat).toMatch(/@container \(max-width: 339px\) \{\s*\.bundlebee-layout--grid\.bundlebee-badge--corner \.bundlebee-offer__option:has\(\.bundlebee-offer__pill\)\s*\{[^}]*padding-top:\s*2\d?px/);
  });

  test("a mix-and-match product keeps the price and the stepper together on a line of their own, so a narrow column keeps room for the name", () => {
    expect(mix).toMatch(/<span class="bundlebee-mix__buy">[\s\S]*bundlebee-fbt__price[\s\S]*bundlebee-step[\s\S]*<\/span>\s*<\/li>/);
    expect(flat).toMatch(/@container \(max-width: \d+px\) \{[^@]*\.bundlebee-mix \.bundlebee-fbt__item\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(flat).toMatch(/\.bundlebee-mix__buy\s*\{[^}]*margin-left:\s*auto/);
  });
});

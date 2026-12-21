import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

const css = readFileSync(resolve(__dirname, "../extensions/bundle-picker/assets/bundle-picker.css"), "utf8");
const rule = (selector: string) => {
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? "" : css.slice(at, css.indexOf("}", at));
};

describe("the badge pill on a pack", () => {
  test("floats on the pack's top edge at the left, half outside the border", () => {
    const body = rule(".bundlebee-offer__option > .bundlebee-offer__badge-line");
    expect(body).toContain("position: absolute");
    expect(body).toMatch(/top: -\d+px/);
    expect(body).toMatch(/left: \d+px/);
  });

  test("is no longer placed in the pack's inner grid, which would move it away from the edge", () => {
    expect(css).not.toMatch(/has\(\.bundlebee-offer__units\) \.bundlebee-offer__badge-line/);
  });

  test("a pack with a badge leaves room above it so the pill never touches the pack above", () => {
    expect(css).toMatch(/\.bundlebee-offer__option:has\(> \.bundlebee-offer__badge-line\)/);
  });
});

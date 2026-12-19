import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

const css = readFileSync(resolve(__dirname, "../extensions/bundle-picker/assets/bundle-picker.css"), "utf8");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
  selector: match[1]!.trim().split("\n").pop()!.trim(),
  body: match[2]!,
}));
const textOf = (body: string) => /(?:^|[;\s])color:\s*([^;]+)/.exec(body)?.[1]?.trim();
const backgroundOf = (body: string) => /background(?:-color)?:\s*([^;]+)/.exec(body)?.[1]?.trim();

describe("text on the merchant's accent colour", () => {
  test("is never a fixed white: any rule that fills with the accent takes its text colour from --bb-on-primary", () => {
    const onAccent = rules.filter((rule) => backgroundOf(rule.body) === "var(--bb-primary)" && textOf(rule.body));
    expect(onAccent.length).toBeGreaterThanOrEqual(4);
    for (const rule of onAccent) expect(textOf(rule.body), rule.selector).toMatch(/^var\(--bb-on-primary/);
  });

  test("the four places that fill with the accent are covered: the pill, the add button, its hover and the chosen size", () => {
    for (const selector of [".bundlebee-offer__pill", ".bundlebee-fbt__add:not(.bundlebee-fbt__add--themed)", ".bundlebee-fbt__add-one:hover:not(:disabled)", '.bundlebee-swatch[aria-pressed="true"]']) {
      const rule = rules.find((candidate) => candidate.selector === selector);
      expect(rule, selector).toBeDefined();
      expect(textOf(rule!.body), selector).toMatch(/^var\(--bb-on-primary/);
    }
  });

  test("falls back to white when the variable is missing, as on a hand-placed block without the app embed", () => {
    for (const match of css.matchAll(/var\(--bb-on-primary([^)]*)\)/g)) expect(match[1]).toBe(", #fff");
  });
});

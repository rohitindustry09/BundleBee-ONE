import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const script = readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-dropdown.js`, "utf8");

const unit = `
  <span class="bundlebee-offer__unit" data-swatch-unit>
    <span class="bundlebee-swatches">
      <span class="bundlebee-swatch-group" data-bb-group>
        <button type="button" class="bundlebee-swatch" data-bb-value="S" aria-pressed="false">S</button>
        <button type="button" class="bundlebee-swatch" data-bb-value="M" aria-pressed="false">M</button>
      </span>
      <span class="bundlebee-swatch-group is-colour" data-bb-group>
        <button type="button" class="bundlebee-swatch" data-bb-value="Red" aria-pressed="false">Red</button>
        <button type="button" class="bundlebee-swatch" data-bb-value="Sage" aria-pressed="false">Sage</button>
      </span>
    </span>
    <select class="bundlebee-offer__unit-select" data-bundlebee-unit>
      <option value="1" selected>S / Red</option>
      <option value="2" disabled>S / Sage</option>
      <option value="3">M / Red</option>
      <option value="4">M / Sage</option>
    </select>
  </span>`;

const button = (value: string) => document.querySelector<HTMLButtonElement>(`[data-bb-value="${value}"]`)!;
const pressed = () => [...document.querySelectorAll("[aria-pressed=true]")].map((item) => item.getAttribute("data-bb-value"));

beforeEach(() => {
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  document.body.innerHTML = unit;
  // jsdom has no CSS.supports: a browser knows "Red" as a colour but not "Sage".
  Object.defineProperty(window, "CSS", { configurable: true, value: { supports: (_property: string, value: string) => value === "Red" } });
  (0, eval)(script);
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("variant swatches", () => {
  test("show the chosen variant as pressed buttons and hide the list's own dropdown styling", () => {
    expect(document.querySelector(".bundlebee-offer__unit")!.classList.contains("bb-sw")).toBe(true);
    expect(pressed()).toEqual(["S", "Red"]);
    expect(document.querySelector(".bundlebee-dd")).toBeNull();
  });

  test("clicking a size or colour picks the matching variant and tells the page", () => {
    const select = document.querySelector<HTMLSelectElement>("select")!;
    let changed = "";
    select.addEventListener("change", () => (changed = select.value));
    button("M").click();
    expect(select.value).toBe("3");
    expect(changed).toBe("3");
    button("Sage").click();
    expect(select.value).toBe("4");
    expect(pressed()).toEqual(["M", "Sage"]);
  });

  test("a combination that is sold out falls back to the closest one in stock", () => {
    const select = document.querySelector<HTMLSelectElement>("select")!;
    button("Sage").click();
    expect(select.value).not.toBe("2");
    expect(pressed()).toHaveLength(2);
  });

  test("a colour name the browser knows is drawn as a dot", () => {
    expect(button("Red").classList.contains("is-dot")).toBe(true);
  });
});

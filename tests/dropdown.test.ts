import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const script = readFileSync(`${__dirname}/../extensions/bundle-picker/assets/bundlebee-dropdown.js`, "utf8");
const select = (id: string) =>
  `<select class="bundlebee-fbt__variant" id="${id}" aria-label="Variant"><option value="1">1g / Green</option><option value="2">1g / Purple</option><option value="3" disabled>2g / Green</option></select>`;
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

function load() {
  for (const key of Object.keys(window).filter((name) => name.startsWith("__bb_"))) delete (window as unknown as Record<string, unknown>)[key];
  (0, eval)(script);
}

beforeEach(() => {
  document.body.innerHTML = "";
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("the offers' own dropdown", () => {
  test("replaces the browser's list: a button showing the choice and a list of the options", () => {
    document.body.innerHTML = `<div>${select("a")}</div>`;
    load();
    expect(document.querySelectorAll(".bundlebee-dd")).toHaveLength(1);
    expect(document.querySelector(".bundlebee-dd__label")!.textContent).toBe("1g / Green");
    expect([...document.querySelectorAll(".bundlebee-dd li")].map((item) => item.textContent)).toEqual(["1g / Green", "1g / Purple", "2g / Green"]);
  });

  test("choosing an option sets the real select, tells the page, and closes the list", () => {
    document.body.innerHTML = `<div>${select("a")}</div>`;
    load();
    const real = document.querySelector<HTMLSelectElement>("select")!;
    let changed = "";
    real.addEventListener("change", () => (changed = real.value));
    document.querySelector<HTMLButtonElement>(".bundlebee-dd__btn")!.click();
    expect(document.querySelector(".bundlebee-dd")!.classList.contains("is-open")).toBe(true);
    document.querySelectorAll<HTMLElement>(".bundlebee-dd li")[1]!.click();
    expect(changed).toBe("2");
    expect(document.querySelector(".bundlebee-dd__label")!.textContent).toBe("1g / Purple");
    expect(document.querySelector(".bundlebee-dd")!.classList.contains("is-open")).toBe(false);
  });

  test("an option that is sold out cannot be chosen", () => {
    document.body.innerHTML = `<div>${select("a")}</div>`;
    load();
    document.querySelector<HTMLButtonElement>(".bundlebee-dd__btn")!.click();
    document.querySelectorAll<HTMLElement>(".bundlebee-dd li")[2]!.click();
    expect(document.querySelector("select")!.value).toBe("1");
  });

  test("a dropdown the theme draws later, when it redraws the product section, is dressed too", async () => {
    document.body.innerHTML = `<div id="section">${select("a")}</div>`;
    load();
    expect(document.querySelectorAll(".bundlebee-dd")).toHaveLength(1);
    // the theme swaps the whole section for a fresh copy after a variant change
    document.getElementById("section")!.innerHTML = select("b");
    await settle();
    expect(document.querySelectorAll(".bundlebee-dd")).toHaveLength(1);
    expect(document.querySelector("#b")!.getAttribute("data-bb-dd")).toBe("1");
    expect(document.querySelector(".bundlebee-dd__label")!.textContent).toBe("1g / Green");
  });
});

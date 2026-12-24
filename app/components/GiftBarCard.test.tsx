import { cleanup, fireEvent, render as mount, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_GIFT_BAR } from "../lib/gift-bar";
import type { GiftBarSettings } from "../lib/gift-bar";
import { GiftBarCard } from "./GiftBarCard";

afterEach(cleanup);

/** The card inside a router whose action records what the card submits. */
function show(settings: GiftBarSettings = DEFAULT_GIFT_BAR, currency = "USD") {
  const submitted: Record<string, string>[] = [];
  const action = vi.fn(async ({ request }: { request: Request }) => {
    const form = await request.formData();
    submitted.push(Object.fromEntries([...form.entries()].map(([key, value]) => [key, String(value)])));
    return { ok: true, intent: "gift-bar" };
  });
  const router = createMemoryRouter([{ path: "/", Component: () => <GiftBarCard settings={settings} currency={currency} />, action }], { initialEntries: ["/"] });
  const view = mount(<RouterProvider router={router} />);
  return { submitted, view };
}

const customise = () => fireEvent.click(screen.getByText("Customise"));

describe("the Gift bar card", () => {
  test("says what the bar is and whether it is on", () => {
    show();
    expect(screen.getByText("Gift bar")).toBeTruthy();
    expect(screen.getByText(/how close they are to a free gift/i)).toBeTruthy();
    expect(screen.getByText("On")).toBeTruthy();
  });

  test("the preview tells the merchant the gift-earned message hides itself after 3 seconds", () => {
    show();
    customise();
    expect(screen.getByText(/gift earned.*hides itself after 3 seconds/i)).toBeTruthy();
  });

  test("says Off when the bar is switched off", () => {
    show({ ...DEFAULT_GIFT_BAR, on: false });
    expect(screen.getByText("Off")).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Show the gift bar" }).getAttribute("aria-checked")).toBe("false");
  });

  test("the switch turns the bar off at once, saving only that and keeping the look", async () => {
    const { submitted } = show({ ...DEFAULT_GIFT_BAR, background: "#7a3dff" });
    fireEvent.click(screen.getByRole("switch", { name: "Show the gift bar" }));
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toMatchObject({ intent: "gift-bar", on: "false", background: "#7a3dff", position: "bottom", shape: "bar" });
  });

  test("the panel is closed until Customise is pressed", () => {
    show();
    expect(screen.queryByText("Preview")).toBeNull();
    customise();
    expect(screen.getByText("Preview")).toBeTruthy();
    expect(screen.getByText("Position")).toBeTruthy();
    expect(screen.getByText("Shape")).toBeTruthy();
  });

  test("the preview shows both moments: still short of the gift, and the gift earned", () => {
    show();
    customise();
    expect(screen.getByText(/more to get a free gift/i)).toBeTruthy();
    expect(screen.getByText(/You got a free gift/i)).toBeTruthy();
  });

  test("the preview writes its sample amount the way the store does", () => {
    show(DEFAULT_GIFT_BAR, "INR");
    customise();
    expect(screen.getByText(/₹20\.00 more/)).toBeTruthy();
  });

  test("choosing a colour scheme changes the preview straight away", () => {
    show();
    customise();
    const bar = () => document.querySelector<HTMLElement>(".bx-gbar-sample")!;
    expect(bar().style.getPropertyValue("--gb-bg")).toBe("#111827");
    fireEvent.click(screen.getByRole("button", { name: "Violet" }));
    expect(bar().style.getPropertyValue("--gb-bg")).toBe("#7a3dff");
  });

  test("the shape and position choices show in the preview too", () => {
    show();
    customise();
    const stage = () => document.querySelector<HTMLElement>(".bx-gbar-stage")!;
    expect(stage().dataset.position).toBe("bottom");
    expect(stage().dataset.shape).toBe("bar");
    fireEvent.click(screen.getByRole("tab", { name: "Top of the page" }));
    fireEvent.click(screen.getByRole("tab", { name: "Floating pill" }));
    expect(stage().dataset.position).toBe("top");
    expect(stage().dataset.shape).toBe("pill");
  });

  test("Save sends the whole look and closes the panel", async () => {
    const { submitted } = show();
    customise();
    fireEvent.click(screen.getByRole("button", { name: "Rose" }));
    fireEvent.click(screen.getByRole("tab", { name: "Floating pill" }));
    fireEvent.click(screen.getByText("Save gift bar"));
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toEqual({ intent: "gift-bar", on: "true", position: "bottom", shape: "pill", background: "#be123c", text: "#ffffff", done: "#1a7f37" });
    await waitFor(() => expect(screen.queryByText("Preview")).toBeNull());
  });

  test("Cancel throws the changes away", () => {
    show();
    customise();
    fireEvent.click(screen.getByRole("button", { name: "Rose" }));
    fireEvent.click(screen.getByText("Cancel"));
    expect(screen.queryByText("Preview")).toBeNull();
    customise();
    expect(document.querySelector<HTMLElement>(".bx-gbar-sample")!.style.getPropertyValue("--gb-bg")).toBe("#111827");
  });

  test("Back to the standard look resets the colours, shape and position but keeps the bar on or off", () => {
    show({ ...DEFAULT_GIFT_BAR, on: false, position: "top", shape: "pill", background: "#7a3dff" });
    customise();
    fireEvent.click(screen.getByText("Back to the standard look"));
    const stage = document.querySelector<HTMLElement>(".bx-gbar-stage")!;
    expect(stage.dataset.position).toBe("bottom");
    expect(stage.dataset.shape).toBe("bar");
    expect(document.querySelector<HTMLElement>(".bx-gbar-sample")!.style.getPropertyValue("--gb-bg")).toBe("#111827");
    expect(screen.getByText("Off")).toBeTruthy();
  });

  test("warns when the words would be hard to read on the bar", () => {
    show({ ...DEFAULT_GIFT_BAR, background: "#f3f4f6", text: "#ffffff" });
    customise();
    expect(screen.getByText(/hard to read/i)).toBeTruthy();
  });

  test("does not warn for a readable look", () => {
    show();
    customise();
    expect(screen.queryByText(/hard to read/i)).toBeNull();
  });
});

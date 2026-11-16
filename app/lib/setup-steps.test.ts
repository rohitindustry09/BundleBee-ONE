import { describe, expect, test } from "vitest";
import { setupProgress, setupSteps } from "./setup-steps";
import type { SetupInput } from "./setup-steps";

const base: SetupInput = {
  offerCount: 0,
  enabledCount: 0,
  discountState: "MISSING",
  themeReadable: true,
  neededBlocks: [],
  giftCount: 0,
  embed: "missing",
};

const block = (name: string, status: "added" | "missing" | "disabled" | null) => ({ handle: name.toLowerCase(), name, status });

describe("setupSteps", () => {
  test("a brand-new store has three steps and nothing done", () => {
    const steps = setupSteps(base);
    expect(steps.map((step) => step.id)).toEqual(["offer", "enabled", "discount"]);
    expect(setupProgress(steps)).toEqual({ done: 0, total: 3, percent: 0 });
  });

  test("an offer that needs no block reaches 100% without touching the theme", () => {
    const steps = setupSteps({ ...base, offerCount: 1, enabledCount: 1, discountState: "ACTIVE" });
    expect(setupProgress(steps).percent).toBe(100);
  });

  test("the theme step names exactly the blocks still missing, and is done when none is", () => {
    const input = { ...base, offerCount: 2, enabledCount: 2, discountState: "ACTIVE" as const };
    const todo = setupSteps({ ...input, neededBlocks: [block("Quantity offer", "added"), block("Bundle offer", "missing"), block("Upsell", "disabled")] });
    expect(todo.at(-1)).toMatchObject({ id: "theme", status: "todo" });
    expect(todo.at(-1)!.detail).toBe("Add to your product page: Bundle offer, Upsell (switched off).");
    const done = setupSteps({ ...input, neededBlocks: [block("Quantity offer", "added")] });
    expect(done.at(-1)).toMatchObject({ id: "theme", status: "done" });
  });

  test("when themes cannot be read the theme step is unknown, not falsely todo or done", () => {
    const steps = setupSteps({ ...base, themeReadable: false, neededBlocks: [block("Quantity offer", null)] });
    expect(steps.at(-1)!.status).toBe("unknown");
  });

  test("a free gift adds the app embed step, done once the embed is on", () => {
    const todo = setupSteps({ ...base, giftCount: 1 });
    expect(todo.at(-1)).toMatchObject({ id: "embed", status: "todo" });
    expect(setupSteps({ ...base, giftCount: 1, embed: "added" }).at(-1)).toMatchObject({ id: "embed", status: "done" });
    expect(setupSteps({ ...base, giftCount: 1, embed: null }).at(-1)).toMatchObject({ id: "embed", status: "unknown" });
  });

  test("an expired or scheduled discount is not live", () => {
    const steps = setupSteps({ ...base, offerCount: 1, enabledCount: 1, discountState: "EXPIRED" });
    expect(steps.find((step) => step.id === "discount")!.status).toBe("todo");
  });
});

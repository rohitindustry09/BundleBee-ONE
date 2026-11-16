import { describe, expect, test } from "vitest";
import { setupProgress, setupSteps } from "./setup-steps";
import type { SetupInput } from "./setup-steps";

const base: SetupInput = {
  offerCount: 0,
  enabledCount: 0,
  bundleCount: 0,
  discountState: "MISSING",
  liveBlock: "missing",
};

describe("setupSteps", () => {
  test("a brand-new store has nothing done and no theme step (no bundles yet)", () => {
    const steps = setupSteps(base);
    expect(steps.map((step) => step.id)).toEqual(["offer", "enabled", "discount"]);
    expect(setupProgress(steps)).toEqual({ done: 0, total: 3, percent: 0 });
  });

  test("quantity breaks alone can reach 100% without touching the theme", () => {
    const steps = setupSteps({ ...base, offerCount: 1, enabledCount: 1, discountState: "ACTIVE" });
    expect(setupProgress(steps).percent).toBe(100);
  });

  test("a bundle group adds the theme step, done once the block is on the live theme", () => {
    const input = { ...base, offerCount: 1, enabledCount: 1, bundleCount: 1, discountState: "ACTIVE" as const };
    const todo = setupSteps({ ...input, liveBlock: "missing" });
    expect(todo.at(-1)).toMatchObject({ id: "theme", status: "todo" });
    expect(setupProgress(todo).percent).toBe(75);
    const done = setupSteps({ ...input, liveBlock: "added" });
    expect(done.at(-1)).toMatchObject({ id: "theme", status: "done" });
    expect(setupProgress(done).percent).toBe(100);
  });

  test("a switched-off block is not done and says so", () => {
    const steps = setupSteps({ ...base, bundleCount: 1, liveBlock: "disabled" });
    const theme = steps.at(-1)!;
    expect(theme.status).toBe("todo");
    expect(theme.detail).toMatch(/switched off/);
  });

  test("when themes cannot be read the theme step is unknown, not falsely todo or done", () => {
    const steps = setupSteps({ ...base, bundleCount: 1, liveBlock: null });
    expect(steps.at(-1)!.status).toBe("unknown");
  });

  test("an expired or scheduled discount is not live", () => {
    const steps = setupSteps({ ...base, offerCount: 1, enabledCount: 1, discountState: "EXPIRED" });
    expect(steps.find((step) => step.id === "discount")!.status).toBe("todo");
  });
});

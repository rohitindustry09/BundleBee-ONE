import { describe, expect, test } from "vitest";
import { setupProgress, setupSteps } from "./setup-steps";
import type { SetupInput } from "./setup-steps";

const base: SetupInput = {
  enabledCount: 0,
  discountState: "MISSING",
  themeReadable: true,
  embed: "missing",
  embedLink: "https://shop.myshopify.com/admin/themes/current/editor?context=apps",
};

describe("setupSteps", () => {
  test("there are always exactly three steps, in the order a merchant does them", () => {
    expect(setupSteps(base).map((step) => step.id)).toEqual(["offer", "embed", "discount"]);
    expect(setupProgress(setupSteps(base))).toEqual({ done: 0, total: 3, percent: 0 });
  });

  test("everything done is 100%", () => {
    const steps = setupSteps({ ...base, enabledCount: 2, discountState: "ACTIVE", embed: "added" });
    expect(setupProgress(steps).percent).toBe(100);
  });

  test("the theme step is the one embed switch, and its button goes to the theme editor", () => {
    const step = setupSteps(base)[1]!;
    expect(step).toMatchObject({ status: "todo", external: true, href: base.embedLink });
  });

  test("a switched-off embed is not done", () => {
    expect(setupSteps({ ...base, embed: "disabled" })[1]!.status).toBe("todo");
  });

  test("when themes cannot be read the theme step is unknown, not falsely todo or done", () => {
    expect(setupSteps({ ...base, themeReadable: false, embed: null })[1]!.status).toBe("unknown");
    expect(setupSteps({ ...base, embed: null })[1]!.status).toBe("unknown");
  });

  test("an offer that is switched off does not count as created", () => {
    expect(setupSteps({ ...base, enabledCount: 0 })[0]!.status).toBe("todo");
    expect(setupSteps({ ...base, enabledCount: 1 })[0]!.status).toBe("done");
  });

  test("an expired or scheduled discount is not live", () => {
    expect(setupSteps({ ...base, discountState: "EXPIRED" })[2]!.status).toBe("todo");
    expect(setupSteps({ ...base, discountState: "SCHEDULED" })[2]!.status).toBe("todo");
  });
});

import { describe, expect, test } from "vitest";
import { statusCopy } from "./plan-copy";

describe("statusCopy", () => {
  test("a store on the free plan is told how to choose a paid one", () => {
    const copy = statusCopy("pending", "free");
    expect(copy).toMatchObject({ title: "Free plan", badge: "Free plan", tone: "info" });
    expect(copy.text).toContain("Performance");
    expect(copy.text).toContain("Unlimited");
  });

  test("the Performance plan says you pay only when bundles sell", () => {
    expect(statusCopy("active", "performance")).toMatchObject({ title: "Performance plan", badge: "Active", tone: "ok" });
    expect(statusCopy("active", "performance").text).toContain("only when bundles sell");
  });

  test("the Unlimited plan says it is flat, with the real price", () => {
    const copy = statusCopy("active", "unlimited");
    expect(copy).toMatchObject({ title: "Unlimited plan", badge: "Active", tone: "ok" });
    expect(copy.text).toContain("$49");
    expect(copy.text).toContain("no fee per order");
  });

  test("a development store is free whatever plan it has", () => {
    expect(statusCopy("dev_free", "performance").title).toBe("Development store");
  });

  test("a store that has uninstalled and come back reads as on the free plan again", () => {
    expect(statusCopy("inactive", "free")).toMatchObject({ title: "Plan ended", tone: "plain" });
  });

  test("an active store with an unknown plan is shown as Performance, never as a plan it does not have", () => {
    expect(statusCopy("active", "free").title).toBe("Performance plan");
  });
});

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

  test("Plan ended names the plan that ended and the day, when both are known", () => {
    const copy = statusCopy("inactive", "free", { plan: "performance", at: "2026-12-21T18:40:00.000Z" });
    expect(copy).toMatchObject({ title: "Plan ended", badge: "Ended", tone: "plain" });
    expect(copy.text).toContain("Your Performance plan ended on 21 Dec 2026, when the app was uninstalled.");
    expect(copy.text).toContain("Nothing is charged");
    expect(copy.text).toContain("choose a plan again whenever you like");
    expect(statusCopy("inactive", "free", { plan: "unlimited", at: "2026-12-21T18:40:00.000Z" }).text).toContain("Your Unlimited plan ended on 21 Dec 2026");
  });

  test("Plan ended gives the day in UTC so it never shifts with the viewer's time zone", () => {
    expect(statusCopy("inactive", "free", { plan: "performance", at: "2026-12-31T23:59:00.000Z" }).text).toContain("31 Dec 2026");
    expect(statusCopy("inactive", "free", { plan: "performance", at: "2027-01-01T00:01:00.000Z" }).text).toContain("1 Jan 2027");
  });

  test("a store that was only on the free plan is told the app was uninstalled, not that a plan ended", () => {
    const copy = statusCopy("inactive", "free", { plan: "free", at: "2026-12-21T18:40:00.000Z" });
    expect(copy.title).toBe("Plan ended");
    expect(copy.text).toContain("The app was uninstalled on 21 Dec 2026.");
    expect(copy.text).not.toContain("Your free plan ended");
  });

  test("Plan ended falls back to the plain wording when the day is unknown or not a date", () => {
    for (const ended of [undefined, null, { plan: "performance" as const, at: "not a date" }, { plan: "performance" as const, at: "" }]) {
      const copy = statusCopy("inactive", "free", ended);
      expect(copy.title).toBe("Plan ended");
      expect(copy.text).toBe("Nothing is charged. You're on the free plan; choose a plan again whenever you like.");
    }
  });

  test("the day only shows for an ended plan, never for any other status", () => {
    const ended = { plan: "performance" as const, at: "2026-12-21T18:40:00.000Z" };
    for (const status of ["pending", "active", "dev_free"] as const) {
      expect(statusCopy(status, "free", ended).text).not.toContain("21 Dec 2026");
    }
  });

  test("an active store with an unknown plan is shown as Performance, never as a plan it does not have", () => {
    expect(statusCopy("active", "free").title).toBe("Performance plan");
  });
});

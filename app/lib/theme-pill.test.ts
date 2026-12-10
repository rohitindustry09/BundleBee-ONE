import { describe, expect, test } from "vitest";
import { blockPill, embedPill } from "./theme-pill";

describe("embedPill", () => {
  test("turned on shows the green Active pill", () => {
    expect(embedPill("added")).toEqual({ tone: "active", label: "Active" });
  });
  test("switched off, not on, and unknown are told apart", () => {
    expect(embedPill("disabled").label).toBe("Switched off");
    expect(embedPill("missing").label).toBe("Not turned on");
    expect(embedPill("unreadable").label).toBe("Can't check");
    expect(embedPill(null).label).toBe("Can't check");
  });
});

describe("blockPill", () => {
  test("added shows the green pill", () => {
    expect(blockPill("added")).toEqual({ tone: "active", label: "Added" });
  });
  test("not added and unknown are plain", () => {
    expect(blockPill("missing")).toMatchObject({ tone: "plain", label: "Not added" });
    expect(blockPill(null).label).toBe("Can't check");
  });
});

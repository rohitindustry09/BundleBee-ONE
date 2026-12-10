import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Reconnect } from "./Reconnect";

describe("Reconnect", () => {
  test("shows a short opening message, never the public page or a sign-in form", () => {
    const page = renderToStaticMarkup(<Reconnect />);
    expect(page).toContain("Opening BundleBee");
    expect(page).not.toContain("<input");
    expect(page).not.toContain("<form");
    expect(page).not.toContain("Seven kinds of offer");
    expect(page).not.toContain("[your app]");
  });
});

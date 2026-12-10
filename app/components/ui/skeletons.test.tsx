import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { skeletonFor } from "./skeletons";

const ADDRESSES = ["/app", "/app/offers", "/app/offers/new", "/app/offers/abc123", "/app/templates", "/app/guide", "/app/plans", "/app/plans/billing", "/app/analytics"];

describe("the loading screens", () => {
  test("every address gets one, marked as busy for screen readers", () => {
    for (const address of ADDRESSES) {
      const html = renderToStaticMarkup(skeletonFor(address));
      expect(html).toContain('aria-busy="true"');
      expect(html).toContain("bx-skel");
    }
  });

  test("each page gets its own shape", () => {
    const shape = (address: string) => renderToStaticMarkup(skeletonFor(address));
    expect(shape("/app")).toContain("bx-hero");
    expect(shape("/app/offers")).toContain("bx-toolbar");
    expect(shape("/app/templates")).toContain("bx-tpl");
    expect(shape("/app/offers/new")).toContain("bx-editor");
    expect(shape("/app/offers/")).toContain("bx-toolbar");
  });

  test("writes a preview page when asked", () => {
    if (process.env.PREVIEW !== "1") return;
    const css = readFileSync(resolve(__dirname, "../../styles/ui.css"), "utf8");
    const body = ["/app", "/app/offers", "/app/templates", "/app/offers/new"].map((address) => renderToStaticMarkup(skeletonFor(address))).join("<hr style='margin:40px 0'>");
    mkdirSync(resolve(__dirname, "../../../.preview"), { recursive: true });
    writeFileSync(
      resolve(__dirname, "../../../.preview/skeletons.html"),
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Loading screens</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"><style>${css}</style></head><body><div class="bx">${body}</div></body></html>`,
    );
  });
});

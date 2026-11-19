// Renders the offer editor with sample data into .preview/editor-<type>.html (only when PREVIEW=1), so the layout
// can be checked in a browser without a Shopify store. Otherwise it only checks that the editor renders.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, test, vi } from "vitest";
import { OfferForm } from "./OfferForm";
import { blankInput } from "../lib/offer-form";
import type { FormState } from "../lib/offer-form";
import type { OfferType } from "../lib/offers";

vi.mock("@shopify/app-bridge-react", () => ({
  useAppBridge: () => ({ resourcePicker: async () => undefined, toast: { show: () => undefined }, saveBar: { show: async () => undefined, hide: async () => undefined, leaveConfirmation: async () => undefined } }),
}));
vi.mock("react-router", async (original) => ({ ...(await original<typeof import("react-router")>()), useBlocker: () => ({ state: "unblocked" }) }));

const P = (n: number) => `gid://shopify/Product/${n}`;
const PRODUCTS = {
  [P(1)]: { id: P(1), title: "Everyday Tee", image: "" },
  [P(2)]: { id: P(2), title: "Classic Hoodie", image: "" },
  [P(3)]: { id: P(3), title: "Canvas Tote", image: "" },
  [P(4)]: { id: P(4), title: "Wool Beanie", image: "" },
  [P(5)]: { id: P(5), title: "Leather Belt", image: "" },
};

const STATES: Record<string, { type: OfferType; overrides: Record<string, unknown> }> = {
  quantity: { type: "quantity", overrides: { title: "Buy more, save more", productIds: [P(1), P(2)] } },
  bogo: { type: "bogo", overrides: { title: "Buy 1, get 1 free", buyProductIds: [P(1), P(2), P(3), P(4), P(5)] } },
  gift: { type: "gift", overrides: { title: "Free gift", giftProductId: P(3) } },
};

function page(name: string) {
  const { type, overrides } = STATES[name]!;
  const initial = { input: blankInput(type, overrides), products: PRODUCTS } as unknown as FormState;
  return (
    <div className="bx">
      <OfferForm type={type} initial={initial} isNew saving={false} serverProblems={[]} onSave={() => undefined} />
    </div>
  );
}

describe("the offer editor's layout", () => {
  test("renders for each kind of offer", () => {
    for (const name of Object.keys(STATES)) {
      const html = renderToStaticMarkup(<MemoryRouter>{page(name)}</MemoryRouter>);
      expect(html).toContain("bx-editor");
      if (process.env.PREVIEW === "1") {
        const css = readFileSync(resolve(__dirname, "../styles/ui.css"), "utf8");
        const storefront = readFileSync(resolve(__dirname, "../../extensions/bundle-picker/assets/bundle-picker.css"), "utf8");
        mkdirSync(resolve(__dirname, "../../.preview"), { recursive: true });
        writeFileSync(
          resolve(__dirname, `../../.preview/editor-${name}.html`),
          `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Editor preview</title><script src="https://cdn.shopify.com/shopifycloud/polaris.js"></script><link rel="stylesheet" href="https://cdn.shopify.com/static/fonts/inter/v4/styles.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"><style>${css}</style><style>${storefront}</style></head><body>${html}</body></html>`,
        );
      }
    }
  });
});

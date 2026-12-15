import { renderToStaticMarkup } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router";
import type { StaticHandlerContext } from "react-router";
import { describe, expect, test } from "vitest";
import { CancelPlan } from "./CancelPlan";

async function render() {
  const handler = createStaticHandler([{ path: "/", Component: CancelPlan }]);
  const context = (await handler.query(new Request("http://localhost/"))) as StaticHandlerContext;
  const router = createStaticRouter(handler.dataRoutes, context);
  return renderToStaticMarkup(<StaticRouterProvider router={router} context={context} hydrate={false} />);
}

describe("CancelPlan", () => {
  test("a Cancel plan button opens Shopify's own dialog, which asks before cancelling", async () => {
    const page = await render();
    expect(page).toContain("Cancel plan");
    expect(page).toContain('command="--show"');
    expect(page).toContain("<s-modal");
    expect(page).toContain('heading="Cancel the Performance plan?"');
    expect(page).toContain("Yes, cancel the plan");
    expect(page).toContain("Keep the plan");
    expect(page).toContain('slot="primary-action"');
    expect(page).toContain('slot="secondary-actions"');
    expect(page).toContain('command="--hide"');
  });

  test("shows no error before anything has been tried", async () => {
    expect(await render()).not.toContain("<s-banner");
  });
});

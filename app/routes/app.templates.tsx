import type { HeadersFunction } from "react-router";
import { useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { TemplateGallery } from "../components/TemplateGallery";
import { Button, Page } from "../components/ui/ui";

export default function Templates() {
  return (
    <Page
      title="Honeycomb"
      subtitle="Pick a ready-made offer to start from. Each card shows what shoppers will see, and you can change everything after."
      back={{ to: "/app/offers", label: "Offers" }}
      actions={<Button to="/app/offers">My offers</Button>}
    >
      <TemplateGallery />
    </Page>
  );
}

// Shopify needs React Router to catch some thrown responses, so that their headers are included in the response.
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

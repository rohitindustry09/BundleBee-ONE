import type { LoaderFunctionArgs } from "react-router";
import { redirect } from "react-router";

/** This page moved: every offer is edited at /app/offers/:id. */
export const loader = ({ params }: LoaderFunctionArgs) =>
  redirect(params.id === "new" ? "/app/offers/new?type=bundle" : `/app/offers/${params.id}`);

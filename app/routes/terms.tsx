import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { LegalDocument } from "../components/LegalDocument";
import { legalContext, termsSections } from "../lib/legal";

// A public page: it is outside the part of the app that needs a Shopify login.
export const loader = () => {
  const context = legalContext();
  return { context, sections: termsSections(context) };
};

export const meta: MetaFunction<typeof loader> = ({ data }) => [{ title: `Terms of use - ${data?.context.appName ?? ""}` }];

export default function Terms() {
  const { context, sections } = useLoaderData<typeof loader>();
  return <LegalDocument title="Terms of use" context={context} sections={sections} current="terms" />;
}

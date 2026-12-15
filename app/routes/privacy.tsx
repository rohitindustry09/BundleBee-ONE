import type { MetaFunction } from "react-router";
import { useLoaderData } from "react-router";
import { LegalDocument } from "../components/LegalDocument";
import { legalContext, privacySections } from "../lib/legal";

// A public page: it is outside the part of the app that needs a Shopify login.
export const loader = () => {
  const context = legalContext();
  return { context, sections: privacySections(context) };
};

export const meta: MetaFunction<typeof loader> = ({ data }) => [{ title: `Privacy policy - ${data?.context.appName ?? ""}` }];

export default function Privacy() {
  const { context, sections } = useLoaderData<typeof loader>();
  return <LegalDocument title="Privacy policy" context={context} sections={sections} current="privacy" />;
}

import { Card } from "./ui/ui";

/**
 * The Help page's closing card: how to reach support, and the privacy and terms pages. It is laid out with
 * Shopify's own stack, icon, button and link components, so spacing and alignment follow Shopify's grid. With a
 * support address the main action is one button that opens an email; without one it points to the app's listing.
 */
export function SupportCard({ email }: { email: string }) {
  return (
    <Card index={3}>
      <s-stack gap="base">
        <s-grid gridTemplateColumns={email ? "1fr auto" : "1fr"} gap="base" alignItems="center">
          <s-grid gridTemplateColumns="auto 1fr" gap="base" alignItems="center">
            <s-box padding="small-200" background="strong" borderRadius="base">
              <s-icon type="email" />
            </s-box>
            <s-stack gap="small-500">
              <h2 className="bx-support-title">Still stuck?</h2>
              <s-text color="subdued">
                {email
                  ? "Send us your store address and what you expected to see, and we will take a look."
                  : "Contact the app's support from its page in the Shopify App Store."}
              </s-text>
            </s-stack>
          </s-grid>
          {email && (
            <s-button variant="primary" icon="email" href={`mailto:${email}`}>
              Email support
            </s-button>
          )}
        </s-grid>
        <s-divider />
        <s-stack direction="inline" gap="base" alignItems="center" justifyContent="space-between">
          <s-text color="subdued">{email}</s-text>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-link href="/privacy" target="_blank">
              Privacy policy
            </s-link>
            <s-link href="/terms" target="_blank">
              Terms of use
            </s-link>
          </s-stack>
        </s-stack>
      </s-stack>
    </Card>
  );
}

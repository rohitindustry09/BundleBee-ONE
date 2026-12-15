import { Icon, IconTile } from "./ui/icons";
import { Card } from "./ui/ui";

/**
 * The Help page's closing card: how to reach support, and the privacy and terms pages. With a support address
 * the main action is one button that opens an email; without one it points to the app's Shopify listing.
 */
export function SupportCard({ email }: { email: string }) {
  return (
    <Card index={3}>
      <section className="bx-support" aria-label="Support">
        <div className="bx-support-main">
          <IconTile name="mail" large />
          <div className="bx-support-copy">
            <h2>Still stuck?</h2>
            <p>
              {email
                ? "Send us your store address and what you expected to see, and we will take a look."
                : "Contact the app's support from its page in the Shopify App Store."}
            </p>
          </div>
          {email && (
            <a className="bx-support-cta" href={`mailto:${email}`}>
              Email support
              <Icon name="arrow-right" size={16} />
            </a>
          )}
        </div>
        <div className="bx-support-foot">
          <span className="bx-support-address">{email}</span>
          <nav className="bx-support-legal" aria-label="Legal pages">
            <a href="/privacy" target="_blank" rel="noreferrer">
              Privacy policy
            </a>
            <a href="/terms" target="_blank" rel="noreferrer">
              Terms of use
            </a>
          </nav>
        </div>
      </section>
    </Card>
  );
}

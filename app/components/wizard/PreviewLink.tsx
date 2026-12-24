import { Icon } from "../ui/icons";

const OFF_TEXT = "Choose a product to open its page on your store";

/**
 * An icon beside the Live preview heading that opens the offer's product on the store in a new tab. The page is
 * found from the offer itself. It is switched off until there is a product to open.
 */
export function PreviewLink({ href }: { href: string | null }) {
  if (!href) {
    return (
      <button type="button" className="bx-icon-link" disabled aria-label={OFF_TEXT} title={OFF_TEXT}>
        <Icon name="external" size={16} />
      </button>
    );
  }
  return (
    <a
      className="bx-icon-link"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="View this product on your store (opens in a new tab)"
      title="Open this product on your store. The offer shows there once it is saved and switched on."
    >
      <Icon name="external" size={16} />
    </a>
  );
}

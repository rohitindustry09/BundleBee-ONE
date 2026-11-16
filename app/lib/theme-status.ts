export type BlockStatus =
  /** The block is in the product template. */
  | "added"
  /** It is there but switched off in the theme editor. */
  | "disabled"
  /** The product template does not have it. */
  | "missing"
  /** The template is not a JSON template, so it cannot be checked. */
  | "unreadable";

/** Shopify's JSON templates can start with a block comment, which plain JSON does not allow. */
const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "");

/** The type string of an app block looks like shopify://apps/<app>/blocks/<handle>/<id>. */
const isOurBlock = (type: unknown, handle: string): boolean =>
  typeof type === "string" && type.includes(`/blocks/${handle}/`);

interface Found {
  enabled: boolean;
  disabled: boolean;
}

function walk(node: unknown, handle: string, found: Found): void {
  if (Array.isArray(node)) {
    node.forEach((item) => walk(item, handle, found));
    return;
  }
  if (typeof node !== "object" || node === null) return;
  const record = node as Record<string, unknown>;
  if (isOurBlock(record.type, handle)) {
    if (record.disabled === true) found.disabled = true;
    else found.enabled = true;
  }
  Object.values(record).forEach((value) => walk(value, handle, found));
}

/** Whether the app block is on the product page, read from the theme's product template. */
export function detectBlock(templateText: string, handle: string): BlockStatus {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripComments(templateText));
  } catch {
    return "unreadable";
  }
  const found: Found = { enabled: false, disabled: false };
  walk(parsed, handle, found);
  if (found.enabled) return "added";
  return found.disabled ? "disabled" : "missing";
}

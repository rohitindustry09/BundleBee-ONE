import { EMBED_HANDLE, PRODUCT_BLOCKS, themeNumber } from "../lib/theme-links";
import { detectBlock } from "../lib/theme-status";
import type { BlockStatus } from "../lib/theme-status";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

export interface ThemeChoice {
  /** The number in the theme editor's address. */
  id: string;
  name: string;
  /** True for the theme shoppers see. */
  live: boolean;
  /** Whether the theme uses JSON templates (Online Store 2.0), which app blocks need. */
  supportsBlocks: boolean;
  /** For each block handle: whether it is on the product page already, or null when it cannot be told. */
  blocks: Record<string, BlockStatus | null>;
  /** Whether the BundleBee core app embed is switched on, or null when it cannot be told. */
  embed: BlockStatus | null;
}

interface ThemeNode {
  id: string;
  name: string;
  role: string;
  files: {
    nodes: { filename: string; body?: { content?: string } | null }[];
  };
}

const ROLES = new Set(["MAIN", "UNPUBLISHED", "DEVELOPMENT", "DEMO"]);
const PRODUCT_TEMPLATE = "templates/product.json";
const SETTINGS_DATA = "config/settings_data.json";

/** The themes a merchant can set up: the live one first, then the others, as plain choices. */
export function toThemeChoices(nodes: readonly ThemeNode[]): ThemeChoice[] {
  const choices: ThemeChoice[] = [];
  for (const node of nodes) {
    const id = themeNumber(node.id);
    if (!id || !ROLES.has(node.role)) continue;
    const content = (filename: string) => node.files.nodes.find((file) => file.filename === filename)?.body?.content;
    const template = content(PRODUCT_TEMPLATE);
    const settings = content(SETTINGS_DATA);
    choices.push({
      id,
      name: node.name,
      live: node.role === "MAIN",
      supportsBlocks: node.files.nodes.some((file) => file.filename === PRODUCT_TEMPLATE),
      blocks: Object.fromEntries(PRODUCT_BLOCKS.map((block) => [block.handle, template ? detectBlock(template, block.handle) : null])),
      embed: settings ? detectBlock(settings, EMBED_HANDLE) : null,
    });
  }
  return choices.sort((a, b) => Number(b.live) - Number(a.live));
}

/**
 * The store's themes; null when Shopify cannot be asked (most likely the read_themes permission
 * has not been approved yet), so the page can say so instead of pretending there are no themes.
 */
export async function listThemes(admin: AdminGraphql): Promise<ThemeChoice[] | null> {
  try {
    const data = await gql<{ themes: { nodes: ThemeNode[] } }>(
      admin,
      `#graphql
      query BundleBeeThemes {
        themes(first: 20) {
          nodes {
            id
            name
            role
            files(filenames: ["${PRODUCT_TEMPLATE}", "${SETTINGS_DATA}"], first: 2) {
              nodes {
                filename
                body {
                  ... on OnlineStoreThemeFileBodyText { content }
                }
              }
            }
          }
        }
      }`,
    );
    return toThemeChoices(data.themes.nodes);
  } catch {
    return null;
  }
}

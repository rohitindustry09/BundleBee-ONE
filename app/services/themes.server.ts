import { BLOCK_HANDLE, themeNumber } from "../lib/theme-links";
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
  /** Whether the Bundle offer block is on the product page already, or null when it cannot be told. */
  block: BlockStatus | null;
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

/** The themes a merchant can set up: the live one first, then the others, as plain choices. */
export function toThemeChoices(nodes: readonly ThemeNode[]): ThemeChoice[] {
  const choices: ThemeChoice[] = [];
  for (const node of nodes) {
    const id = themeNumber(node.id);
    if (!id || !ROLES.has(node.role)) continue;
    const template = node.files.nodes.find((file) => file.filename === "templates/product.json");
    const content = template?.body?.content;
    choices.push({
      id,
      name: node.name,
      live: node.role === "MAIN",
      supportsBlocks: template !== undefined,
      block: content ? detectBlock(content, BLOCK_HANDLE) : null,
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
            files(filenames: ["templates/product.json"], first: 1) {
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

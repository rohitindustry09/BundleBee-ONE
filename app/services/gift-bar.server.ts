import { cleanGiftBar } from "../lib/gift-bar";
import type { GiftBarSettings } from "../lib/gift-bar";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

/** The same namespace the offers live in, so the theme reads this as app.metafields.bundlebee.gift_bar. */
const NAMESPACE = "bundlebee";
const KEY = "gift_bar";

interface Installation {
  id: string;
  giftBar: { value: string } | null;
}

async function readInstallation(admin: AdminGraphql): Promise<Installation> {
  const data = await gql<{ currentAppInstallation: Installation }>(
    admin,
    `#graphql
    query BundleBeeGiftBar($namespace: String!, $key: String!) {
      currentAppInstallation {
        id
        giftBar: metafield(namespace: $namespace, key: $key) { value }
      }
    }`,
    { namespace: NAMESPACE, key: KEY },
  );
  return data.currentAppInstallation;
}

/** The saved gift bar settings; the standard look when nothing is saved or what is saved is damaged. */
export async function getGiftBar(admin: AdminGraphql): Promise<GiftBarSettings> {
  return cleanGiftBar((await readInstallation(admin)).giftBar?.value ?? null);
}

/** Saves the gift bar settings for the store's theme to read. Returns them as saved (anything unusable replaced by the standard look). */
export async function saveGiftBar(admin: AdminGraphql, input: unknown): Promise<GiftBarSettings> {
  const settings = cleanGiftBar(input);
  const installation = await readInstallation(admin);
  await gql(
    admin,
    `#graphql
    mutation BundleBeeSetGiftBar($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id }
        userErrors { field message }
      }
    }`,
    { metafields: [{ ownerId: installation.id, namespace: NAMESPACE, key: KEY, type: "json", value: JSON.stringify(settings) }] },
    "metafieldsSet",
  );
  return settings;
}

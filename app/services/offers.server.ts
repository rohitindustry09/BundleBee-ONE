import { compileOffers, MAX_SHARDS } from "../lib/offer-compact";
import { pruneProduct } from "../lib/offer-prune";
import type { PruneResult } from "../lib/offer-prune";
import { productIdsOfOffer } from "../lib/offer-products";
import type { ProductInfo } from "../lib/offer-products";
import { cleanOffers, collectionIdsOf } from "../lib/offers";
import type { Offer, OffersConfig } from "../lib/offers";
import { gql } from "./admin.server";
import type { AdminGraphql } from "./admin.server";

/** Where the offers are kept for the store front's theme blocks (readable as app.metafields.bundlebee.offers). */
const NAMESPACE = "bundlebee";
const OFFERS_KEY = "offers";
/** The ids of BundleBee's discounts in the store, one for each combining preset, so the next save updates them. */
const DISCOUNTS_KEY = "discounts";
/** What the theme blocks need about the products in the offers (names, pictures, a variant to add). */
const PRODUCTS_KEY = "products";
/** "true" while the offers are paused (the free orders ran out and the plan is not approved): the theme blocks read it too. */
const PAUSED_KEY = "paused";
/** The discount's own copy of the offers, in the app's reserved namespace: this is what the Function reads. */
const FUNCTION_NAMESPACE = "$app";
const FUNCTION_HANDLE = "bundle-discount";
/** `nodes(ids:)` takes at most this many ids at once. */
const NODES_LIMIT = 250;

/** "11", "10", "01" or "00": may the offers combine with other discounts, and with shipping discounts. */
export type Preset = string;

export const presetOf = (offer: Offer): Preset => `${offer.combine.discounts ? 1 : 0}${offer.combine.shipping ? 1 : 0}`;

const PRESET_TITLE: Record<string, string> = {
  "11": "BundleBee offers",
  "10": "BundleBee offers (no shipping discounts)",
  "01": "BundleBee offers (no other discounts)",
  "00": "BundleBee offers (no combining)",
};

interface Installation {
  id: string;
  offers: { value: string } | null;
  products: { value: string } | null;
  discounts: { value: string } | null;
  legacyDiscount: { value: string } | null;
  paused: { value: string } | null;
}

async function readInstallation(admin: AdminGraphql): Promise<Installation> {
  const data = await gql<{ currentAppInstallation: Installation }>(
    admin,
    `#graphql
    query BundleBeeOffers($namespace: String!) {
      currentAppInstallation {
        id
        offers: metafield(namespace: $namespace, key: "offers") { value }
        products: metafield(namespace: $namespace, key: "products") { value }
        discounts: metafield(namespace: $namespace, key: "discounts") { value }
        legacyDiscount: metafield(namespace: $namespace, key: "discount_id") { value }
        paused: metafield(namespace: $namespace, key: "paused") { value }
      }
    }`,
    { namespace: NAMESPACE },
  );
  return data.currentAppInstallation;
}

/** The discounts BundleBee made, by preset. An older single discount counts as the "11" preset. */
function discountsOf(installation: Installation): Record<Preset, string> {
  try {
    const parsed: unknown = installation.discounts?.value ? JSON.parse(installation.discounts.value) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const found = Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      );
      if (found.length > 0) return Object.fromEntries(found);
    }
  } catch {
    // Fall through to the older single id.
  }
  return installation.legacyDiscount?.value ? { "11": installation.legacyDiscount.value } : {};
}

/** The saved offers; an empty set when nothing is saved or what is saved is damaged. */
export async function getOffers(admin: AdminGraphql): Promise<OffersConfig> {
  const installation = await readInstallation(admin);
  return cleanOffers(installation.offers?.value ?? null);
}

/** The ids of BundleBee's discounts in this store, for reading their status. */
export async function getDiscountIds(admin: AdminGraphql): Promise<string[]> {
  return Object.values(discountsOf(await readInstallation(admin)));
}

/** Both of the above from one read of the installation: each of them alone costs a request to Shopify. */
export async function getOffersAndDiscountIds(admin: AdminGraphql): Promise<{ config: OffersConfig; discountIds: string[] }> {
  const installation = await readInstallation(admin);
  return { config: cleanOffers(installation.offers?.value ?? null), discountIds: Object.values(discountsOf(installation)) };
}

const SET_METAFIELDS = `#graphql
  mutation BundleBeeSetMetafields($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields { id }
      userErrors { field message }
    }
  }`;

const shardMetafields = (shards: string[], collectionIds: string[] = []) => [
  ...shards.slice(0, MAX_SHARDS).map((value, index) => ({
    namespace: FUNCTION_NAMESPACE,
    key: `${OFFERS_KEY}_${index}`,
    type: "json",
    value,
  })),
  // The Function's input query reads this as its variables: which collections to check each product against.
  { namespace: FUNCTION_NAMESPACE, key: "variables", type: "json", value: JSON.stringify({ collectionIds }) },
];

async function createDiscount(admin: AdminGraphql, preset: Preset, shards: string[], collectionIds: string[]): Promise<string> {
  const data = await gql<{
    discountAutomaticAppCreate: { automaticAppDiscount: { discountId: string } | null };
  }>(
    admin,
    `#graphql
    mutation BundleBeeCreateDiscount($discount: DiscountAutomaticAppInput!) {
      discountAutomaticAppCreate(automaticAppDiscount: $discount) {
        automaticAppDiscount { discountId }
        userErrors { field message }
      }
    }`,
    {
      discount: {
        title: PRESET_TITLE[preset] ?? PRESET_TITLE["11"],
        functionHandle: FUNCTION_HANDLE,
        discountClasses: ["PRODUCT"],
        startsAt: new Date().toISOString(),
        combinesWith: {
          productDiscounts: preset[0] === "1",
          orderDiscounts: preset[0] === "1",
          shippingDiscounts: preset[1] === "1",
        },
        metafields: shardMetafields(shards, collectionIds),
      },
    },
    "discountAutomaticAppCreate",
  );
  const id = data.discountAutomaticAppCreate.automaticAppDiscount?.discountId;
  if (!id) throw new Error("Shopify did not create the discount.");
  return id;
}

interface ProductNode {
  id: string;
  title: string;
  handle: string;
  featuredMedia: { preview: { image: { url: string } | null } | null } | null;
  variants: { nodes: { id: string; availableForSale: boolean; price: string }[] };
}

/** Names, pictures, a price and a variant for the products the offers name, ready for the theme blocks. */
export async function fetchProductInfo(admin: AdminGraphql, ids: string[]): Promise<Record<string, ProductInfo>> {
  const found: Record<string, ProductInfo> = {};
  for (let start = 0; start < ids.length; start += NODES_LIMIT) {
    const data = await gql<{ nodes: (ProductNode | null)[] }>(
      admin,
      `#graphql
      query BundleBeeProducts($ids: [ID!]!) {
        nodes(ids: $ids) {
          ... on Product {
            id
            title
            handle
            featuredMedia { preview { image { url(transform: { maxWidth: 160, maxHeight: 160 }) } } }
            variants(first: 20) { nodes { id availableForSale price } }
          }
        }
      }`,
      { ids: ids.slice(start, start + NODES_LIMIT) },
    );
    for (const node of data.nodes) {
      if (!node?.id) continue;
      const buyable = node.variants.nodes.find((variant) => variant.availableForSale);
      const variant = buyable ?? node.variants.nodes[0];
      found[node.id] = {
        id: node.id,
        title: node.title,
        handle: node.handle,
        image: node.featuredMedia?.preview?.image?.url ?? "",
        variantId: variant ? (variant.id.split("/").pop() ?? "") : "",
        priceCents: variant ? Math.round(Number(variant.price) * 100) : 0,
        available: Boolean(buyable),
      };
    }
  }
  return found;
}

/** Names and pictures of collections, for the cards in the offer form. */
export async function fetchCollectionInfo(admin: AdminGraphql, ids: string[]): Promise<Record<string, { id: string; title: string; image: string }>> {
  if (ids.length === 0) return {};
  const data = await gql<{ nodes: ({ id: string; title: string; image: { url: string } | null } | null)[] }>(
    admin,
    `#graphql
    query BundleBeeCollections($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on Collection { id title image { url(transform: { maxWidth: 160, maxHeight: 160 }) } }
      }
    }`,
    { ids: ids.slice(0, NODES_LIMIT) },
  );
  return Object.fromEntries(data.nodes.filter((node): node is NonNullable<typeof node> => Boolean(node?.id)).map((node) => [node.id, { id: node.id, title: node.title, image: node.image?.url ?? "" }]));
}

/**
 * The products the theme blocks need pictures and names for. Quantity breaks read the live price of
 * the product page they are on, so their (possibly long) product lists are left out of the setting.
 */
export function storefrontProductIds(offers: readonly Offer[]): string[] {
  return [...new Set(offers.filter((offer) => offer.type !== "quantity").flatMap(productIdsOfOffer))];
}

interface AppDiscountNode {
  id: string;
  discount: { __typename: string; title?: string; appDiscountType?: { functionId: string } | null };
}

/** The names BundleBee gives its discounts (and gave them in older versions). */
const OWN_TITLE = /^bundlebee/i;

const tailOf = (id: string) => id.split("/").pop() ?? id;

/**
 * Any other discount that runs BundleBee's own Function, or carries its name, is a leftover (an older single discount, or one made
 * again after a reinstall). It keeps discounting from its stale copy of the offers, even for offers paused here,
 * and it stacks on top of the real one: the shopper gets more free than the offer says. Finds them by the
 * Function they run. Returns their ids, or none if the store cannot be read.
 */
export async function findStrayDiscounts(admin: AdminGraphql, keep: readonly string[]): Promise<string[]> {
  if (keep.length === 0) return [];
  try {
    const data = await gql<{ discountNodes?: { nodes: AppDiscountNode[] } }>(
      admin,
      `#graphql
      query BundleBeeStrayDiscounts {
        discountNodes(first: 100, query: "type:app") {
          nodes {
            id
            discount {
              __typename
              ... on DiscountAutomaticApp { title appDiscountType { functionId } }
            }
          }
        }
      }`,
    );
    const nodes = data.discountNodes?.nodes ?? [];
    const keepTails = new Set(keep.map(tailOf));
    const ours = new Set(
      nodes.filter((node) => keepTails.has(tailOf(node.id))).map((node) => node.discount.appDiscountType?.functionId).filter((id): id is string => Boolean(id)),
    );
    return nodes
      .filter(
        (node) =>
          node.discount.__typename === "DiscountAutomaticApp" &&
          !keepTails.has(tailOf(node.id)) &&
          // It runs our Function, or it carries our name (an older version's discount runs an older Function).
          (ours.has(node.discount.appDiscountType?.functionId ?? "") || OWN_TITLE.test(node.discount.title ?? "")),
      )
      .map((node) => `gid://shopify/DiscountAutomaticNode/${tailOf(node.id)}`);
  } catch {
    return [];
  }
}

export interface StoreDiscount {
  /** The id Shopify's discount list uses. */
  id: string;
  title: string;
  /** "automatic" discounts apply on their own; "code" ones need a code. */
  how: "automatic" | "code";
  /** BundleBee's own discount (the one the app writes its offers to). */
  ours: boolean;
  /** The app that made it, when another app did (Shopify lets only that app change or delete it). */
  madeBy: string | null;
}

const KINDS = ["DiscountAutomaticApp", "DiscountAutomaticBasic", "DiscountAutomaticBxgy", "DiscountAutomaticFreeShipping", "DiscountCodeApp", "DiscountCodeBasic", "DiscountCodeBxgy", "DiscountCodeFreeShipping"];

/**
 * Every discount that is switched on in the store, so a merchant can see what else is discounting their orders
 * (a second BundleBee discount, or one made by hand in Shopify) when a cart comes out cheaper than an offer says.
 */
export async function listActiveDiscounts(admin: AdminGraphql, keep: readonly string[]): Promise<StoreDiscount[]> {
  try {
    const data = await gql<{ discountNodes?: { nodes: { id: string; discount: { __typename: string; title?: string; appDiscountType?: { app?: { title?: string } | null } | null } }[] } }>(
      admin,
      `#graphql
      query BundleBeeActiveDiscounts {
        discountNodes(first: 50, query: "status:active") {
          nodes {
            id
            discount {
              __typename
              ${KINDS.map((kind) => (kind.endsWith("App") ? `... on ${kind} { title appDiscountType { app { title } } }` : `... on ${kind} { title }`)).join("\n              ")}
            }
          }
        }
      }`,
    );
    const keepTails = new Set(keep.map(tailOf));
    return (data.discountNodes?.nodes ?? [])
      .filter((node) => KINDS.includes(node.discount.__typename))
      .map((node) => ({
        id: node.id,
        title: node.discount.title ?? "Untitled discount",
        how: node.discount.__typename.startsWith("DiscountAutomatic") ? ("automatic" as const) : ("code" as const),
        ours: keepTails.has(tailOf(node.id)),
        madeBy: keepTails.has(tailOf(node.id)) ? null : (node.discount.appDiscountType?.app?.title ?? null),
      }));
  } catch {
    return [];
  }
}

/**
 * Deletes one automatic discount the merchant chose. Refuses BundleBee's own, anything that is not automatic, and
 * a discount another app made (Shopify lets only that app change it: the merchant turns it off in that app or
 * in the Discounts page). Returns what happened in words.
 */
export async function deleteAutomaticDiscount(admin: AdminGraphql, id: string, keep: readonly string[]): Promise<{ ok: boolean; message: string }> {
  const listed = (await listActiveDiscounts(admin, keep)).find((discount) => tailOf(discount.id) === tailOf(id));
  if (!listed) return { ok: false, message: "That discount is not active any more." };
  if (listed.ours || listed.how !== "automatic") return { ok: false, message: "That discount cannot be deleted from here." };
  if (listed.madeBy) {
    return { ok: false, message: `${listed.madeBy} made this discount, and Shopify only lets that app delete it. Turn it off in ${listed.madeBy}, or open it in Shopify Discounts and deactivate it.` };
  }
  try {
    await gql(
      admin,
      `#graphql
      mutation BundleBeeDeleteDiscount($id: ID!) {
        discountAutomaticDelete(id: $id) { userErrors { field message } }
      }`,
      { id: `gid://shopify/DiscountAutomaticNode/${tailOf(id)}` },
      "discountAutomaticDelete",
    );
    return { ok: true, message: "Deleted." };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Shopify would not delete it." };
  }
}

/** Deletes the leftovers. Never fails the caller: it only tidies. Returns how many went. */
export async function removeStrayDiscounts(admin: AdminGraphql, keep: readonly string[]): Promise<number> {
  let removed = 0;
  for (const id of await findStrayDiscounts(admin, keep)) {
    try {
      await gql(
        admin,
        `#graphql
        mutation BundleBeeRemoveStray($id: ID!) {
          discountAutomaticDelete(id: $id) { userErrors { field message } }
        }`,
        { id },
        "discountAutomaticDelete",
      );
      removed += 1;
    } catch {
      // One that cannot be deleted is left; the others still go.
    }
  }
  return removed;
}

/** Writes one preset's shards onto its discount, making the discount first if it does not exist. */
async function publishPreset(
  admin: AdminGraphql,
  preset: Preset,
  existingId: string | undefined,
  shards: string[],
  collectionIds: string[],
): Promise<string> {
  if (existingId) {
    try {
      await gql(admin, SET_METAFIELDS, { metafields: shardMetafields(shards, collectionIds).map((metafield) => ({ ownerId: existingId, ...metafield })) }, "metafieldsSet");
      return existingId;
    } catch {
      // The discount was deleted in the store's admin: make it again.
    }
  }
  return createDiscount(admin, preset, shards, collectionIds);
}

/**
 * Saves the offers in every place they are needed: in full for the theme blocks, and in compact
 * pieces on the discounts that the Function reads (one discount for each combining preset in use).
 * Throws a plain Error, with words a merchant can act on, when the offers cannot all fit at
 * checkout. Returns the offers as saved (anything unusable is dropped).
 */
export async function saveOffers(admin: AdminGraphql, input: unknown): Promise<OffersConfig> {
  const config = cleanOffers(input);
  // Every active offer goes into ONE discount, so the checkout weighs them together: an item gets at most one
  // offer, whichever has the priority. Separate discounts would each look at the whole cart and stack on the
  // same items. The discount combines with other discounts only if every offer in it says it may.
  const installation = await readInstallation(admin);
  // While the offers are paused nothing is sent to checkout or the storefront, but the offers themselves are kept in full.
  const paused = installation.paused?.value === "true";
  const active = paused ? [] : config.offers.filter((offer) => offer.enabled);
  const preset: Preset | null = active.length > 0 ? `${active.every((offer) => offer.combine.discounts) ? 1 : 0}${active.every((offer) => offer.combine.shipping) ? 1 : 0}` : null;
  // Compile first: if it will not fit, nothing has been written yet.
  const compiled = preset ? compileOffers({ v: 2, offers: active }) : null;

  const known = discountsOf(installation);
  const empty = compileOffers({ v: 2, offers: [] });
  let ids: Record<Preset, string> = { ...known };

  // The one discount gets the offers; any other discount from before is emptied so its old offers stop applying.
  if (preset && compiled) ids[preset] = await publishPreset(admin, preset, known[preset], compiled, collectionIdsOf(active));
  for (const other of Object.keys(known)) {
    if (other !== preset) ids[other] = await publishPreset(admin, other, known[other], empty, []);
  }

  if (preset) {
    // ...and then removed, along with any leftover copies the store still has.
    await removeStrayDiscounts(admin, [ids[preset]!]);
    ids = { [preset]: ids[preset]! };
  } else {
    await removeStrayDiscounts(admin, Object.values(ids));
  }

  const products = JSON.stringify(await fetchProductInfo(admin, storefrontProductIds(config.offers)));
  await gql(
    admin,
    SET_METAFIELDS,
    {
      metafields: [
        { ownerId: installation.id, namespace: NAMESPACE, key: OFFERS_KEY, type: "json", value: JSON.stringify(config) },
        { ownerId: installation.id, namespace: NAMESPACE, key: PRODUCTS_KEY, type: "json", value: products },
        { ownerId: installation.id, namespace: NAMESPACE, key: DISCOUNTS_KEY, type: "json", value: JSON.stringify(ids) },
      ],
    },
    "metafieldsSet",
  );
  return config;
}

/**
 * A product was deleted in the store: take it out of the offers that name it, pausing (never
 * deleting) the offers that cannot work without it. Returns what changed, or null when no offer
 * named the product.
 */
export async function handleProductDeleted(admin: AdminGraphql, productId: string): Promise<PruneResult | null> {
  const config = await getOffers(admin);
  if (!config.offers.some((offer) => productIdsOfOffer(offer).includes(productId))) return null;
  const pruned = pruneProduct(config, productId);
  await saveOffers(admin, pruned.config);
  return pruned;
}

/**
 * A product changed (price, picture, name, stock): refresh what the theme blocks have stored about
 * it, so the price on the product page keeps matching the price at checkout. Returns whether it
 * was one of the products the blocks use.
 */
export async function refreshProductInfo(admin: AdminGraphql, productId: string): Promise<boolean> {
  const installation = await readInstallation(admin);
  let stored: Record<string, ProductInfo> = {};
  try {
    stored = installation.products?.value ? (JSON.parse(installation.products.value) as Record<string, ProductInfo>) : {};
  } catch {
    return false;
  }
  if (!stored[productId]) return false;
  const fresh = await fetchProductInfo(admin, [productId]);
  if (!fresh[productId]) return false;
  await gql(
    admin,
    SET_METAFIELDS,
    {
      metafields: [
        { ownerId: installation.id, namespace: NAMESPACE, key: PRODUCTS_KEY, type: "json", value: JSON.stringify({ ...stored, [productId]: fresh[productId] }) },
      ],
    },
    "metafieldsSet",
  );
  return true;
}

/**
 * Pauses or resumes the offers: the flag is saved for the theme blocks, and the discount is emptied or
 * filled again from the saved offers, which are never touched. Safe to run twice.
 */
export async function setOffersPaused(admin: AdminGraphql, paused: boolean): Promise<void> {
  const installation = await readInstallation(admin);
  await gql(
    admin,
    SET_METAFIELDS,
    { metafields: [{ ownerId: installation.id, namespace: NAMESPACE, key: PAUSED_KEY, type: "json", value: JSON.stringify(paused) }] },
    "metafieldsSet",
  );
  await saveOffers(admin, await getOffers(admin));
}

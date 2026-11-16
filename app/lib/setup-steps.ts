import type { BlockStatus } from "./theme-status";

export type StepStatus = "done" | "todo" | "unknown";

export interface SetupStep {
  id: "offer" | "enabled" | "discount" | "theme" | "embed";
  title: string;
  detail: string;
  status: StepStatus;
  /** Where the merchant goes to do it (or look at it). */
  href: string;
  action: string;
}

/** A product-page block an offer needs, and whether it is on the live theme's product page. */
export interface NeededBlock {
  handle: string;
  name: string;
  /** null when the theme could not be read. */
  status: BlockStatus | null;
}

export interface SetupInput {
  offerCount: number;
  enabledCount: number;
  discountState: "ACTIVE" | "EXPIRED" | "SCHEDULED" | "MISSING";
  /** Whether the store's themes could be read at all (the read_themes permission). */
  themeReadable: boolean;
  /** The blocks the offer types in use are shown with. Empty when none needs a block. */
  neededBlocks: NeededBlock[];
  /** How many free-gift offers there are; they need the app embed. */
  giftCount: number;
  /** The BundleBee core embed on the live theme; null when it cannot be told. */
  embed: BlockStatus | null;
}

function themeStep(input: SetupInput): SetupStep {
  const base = { id: "theme" as const, title: "Show offers on your product page", href: "/app/guide", action: "Add the blocks" };
  if (!input.themeReadable) {
    return { ...base, status: "unknown", detail: "Approve the theme permission (or reopen the app) so BundleBee can check this for you.", action: "Open Help" };
  }
  const missing = input.neededBlocks.filter((block) => block.status !== "added");
  if (missing.length === 0) {
    return { ...base, status: "done", detail: "Every block your offers need is on your live theme's product page.", action: "View Help" };
  }
  const names = missing.map((block) => (block.status === "disabled" ? `${block.name} (switched off)` : block.name)).join(", ");
  return { ...base, status: "todo", detail: `Add to your product page: ${names}.` };
}

function embedStep(input: SetupInput): SetupStep {
  const base = { id: "embed" as const, title: "Turn on the BundleBee app embed", href: "/app/guide", action: "Turn it on" };
  if (!input.themeReadable || input.embed === null) {
    return { ...base, status: "unknown", detail: "Free gifts need the app embed on. BundleBee cannot check it yet.", action: "Open Help" };
  }
  if (input.embed === "added") {
    return { ...base, status: "done", detail: "Free gifts are added to carts automatically.", action: "View Help" };
  }
  return { ...base, status: "todo", detail: "Free gifts need the app embed switched on in your theme." };
}

/**
 * The setup checklist for the Dashboard. Theme steps appear only for what the offers in use need:
 * a quantity break alone needs a product-page block, and a free gift needs the app embed.
 */
export function setupSteps(input: SetupInput): SetupStep[] {
  const steps: SetupStep[] = [
    {
      id: "offer",
      title: "Create your first offer",
      detail: "Pick a template to start from.",
      status: input.offerCount > 0 ? "done" : "todo",
      href: "/app/templates",
      action: "Choose a template",
    },
    {
      id: "enabled",
      title: "Turn an offer on",
      detail: "Offers are saved switched on; make sure at least one is enabled.",
      status: input.enabledCount > 0 ? "done" : "todo",
      href: "/app/offers",
      action: "Review offers",
    },
    {
      id: "discount",
      title: "Discount is live in your store",
      detail:
        input.discountState === "ACTIVE"
          ? "Shopify is applying your offers in the cart and at checkout."
          : "The discount is created the first time you save an offer.",
      status: input.discountState === "ACTIVE" ? "done" : "todo",
      href: "/app/offers",
      action: "Go to offers",
    },
  ];
  if (input.neededBlocks.length > 0) steps.push(themeStep(input));
  if (input.giftCount > 0) steps.push(embedStep(input));
  return steps;
}

/** How much of the checklist is done, as whole numbers for a progress bar. */
export function setupProgress(steps: readonly SetupStep[]): { done: number; total: number; percent: number } {
  const done = steps.filter((step) => step.status === "done").length;
  const total = steps.length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

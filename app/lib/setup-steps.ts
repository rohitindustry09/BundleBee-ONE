import type { BlockStatus } from "./theme-status";

export type StepStatus = "done" | "todo" | "unknown";

export interface SetupStep {
  id: "offer" | "enabled" | "discount" | "theme";
  title: string;
  detail: string;
  status: StepStatus;
  /** Where the merchant goes to do it (or look at it). */
  href: string;
  action: string;
}

export interface SetupInput {
  offerCount: number;
  enabledCount: number;
  bundleCount: number;
  discountState: "ACTIVE" | "EXPIRED" | "SCHEDULED" | "MISSING";
  /** The Bundle offer block's state on the live theme; null when themes could not be read. */
  liveBlock: BlockStatus | null;
}

const BLOCK_DETAIL: Record<BlockStatus, string> = {
  added: "The Bundle offer block is on your live theme's product page.",
  disabled: "The block is on your product page but switched off in the theme editor. Switch it on.",
  missing: "Add the Bundle offer block to your product page so shoppers can see bundle groups.",
  unreadable: "Your live theme does not use a JSON product template, so the block cannot be added from the editor.",
};

function themeStep(input: SetupInput): SetupStep {
  const base = { id: "theme" as const, title: "Show bundles on your product page", href: "/app/guide" };
  if (input.liveBlock === null) {
    return {
      ...base,
      status: "unknown",
      detail: "Approve the new theme permission (or reopen the app) so BundleBee can check this for you.",
      action: "Open the setup guide",
    };
  }
  const done = input.liveBlock === "added";
  return {
    ...base,
    status: done ? "done" : "todo",
    detail: BLOCK_DETAIL[input.liveBlock],
    action: done ? "View setup guide" : "Add the block",
  };
}

/**
 * The setup checklist for the Home page. The theme step only counts when there is a bundle group,
 * since quantity breaks need nothing in the theme.
 */
export function setupSteps(input: SetupInput): SetupStep[] {
  const steps: SetupStep[] = [
    {
      id: "offer",
      title: "Create your first offer",
      detail: "Pick a template: a quantity break or a bundle group.",
      status: input.offerCount > 0 ? "done" : "todo",
      href: "/app/offers/templates",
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
  if (input.bundleCount > 0) steps.push(themeStep(input));
  return steps;
}

/** How much of the checklist is done, as whole numbers for a progress bar. */
export function setupProgress(steps: readonly SetupStep[]): { done: number; total: number; percent: number } {
  const done = steps.filter((step) => step.status === "done").length;
  const total = steps.length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

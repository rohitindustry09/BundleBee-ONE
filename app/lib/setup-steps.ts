import type { BlockStatus } from "./theme-status";

export type StepStatus = "done" | "todo" | "unknown";

export interface SetupStep {
  id: "offer" | "embed" | "discount";
  title: string;
  detail: string;
  status: StepStatus;
  /** Where the merchant goes to do it. */
  href: string;
  action: string;
  /** True when href is an address outside the app (the theme editor), which opens in a new tab. */
  external?: boolean;
}

export interface SetupInput {
  /** How many offers are switched on. */
  enabledCount: number;
  discountState: "ACTIVE" | "EXPIRED" | "SCHEDULED" | "MISSING";
  /** Whether the store's themes could be read at all (the read_themes permission). */
  themeReadable: boolean;
  /** The BundleBee app embed on the live theme; null when it cannot be told. */
  embed: BlockStatus | null;
  /** The theme editor address that switches the embed on. */
  embedLink: string;
}

/**
 * The setup checklist: three steps in the order a merchant does them. Everything about showing offers
 * on the product page is one switch (the app embed), so there is nothing else to set up.
 */
export function setupSteps(input: SetupInput): SetupStep[] {
  const embedKnown = input.themeReadable && input.embed !== null;
  const embedOn = input.embed === "added";
  return [
    {
      id: "offer",
      title: "Create an offer",
      detail: input.enabledCount > 0 ? "You have an offer switched on." : "Pick a template and choose your products.",
      status: input.enabledCount > 0 ? "done" : "todo",
      href: "/app/templates",
      action: "Choose a template",
    },
    {
      id: "embed",
      title: "Turn on BundleBee in your theme",
      detail: !embedKnown
        ? "One switch in your theme shows offers on your product pages. BundleBee cannot check it yet, so check it in your theme."
        : embedOn
          ? "Offers show on your product pages."
          : "One switch in your theme shows offers on your product pages.",
      status: !embedKnown ? "unknown" : embedOn ? "done" : "todo",
      href: input.embedLink,
      action: "Turn it on",
      external: true,
    },
    {
      id: "discount",
      title: "Discounts are live in your store",
      detail:
        input.discountState === "ACTIVE"
          ? "Shopify applies your offers in the cart and at checkout."
          : "Created for you the first time you save an offer.",
      status: input.discountState === "ACTIVE" ? "done" : "todo",
      href: "/app/offers",
      action: "Go to offers",
    },
  ];
}

/** How much of the checklist is done, as whole numbers for a progress bar. */
export function setupProgress(steps: readonly SetupStep[]): { done: number; total: number; percent: number } {
  const done = steps.filter((step) => step.status === "done").length;
  const total = steps.length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

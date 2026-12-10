import type { BlockStatus } from "./theme-status";

export type PillTone = "active" | "warn" | "plain";

export interface Pill {
  tone: PillTone;
  label: string;
}

/** The pill for the app embed (Help step 1), from what the live theme says. */
export function embedPill(status: BlockStatus | null): Pill {
  switch (status) {
    case "added":
      return { tone: "active", label: "Active" };
    case "disabled":
      return { tone: "warn", label: "Switched off" };
    case "missing":
      return { tone: "plain", label: "Not turned on" };
    default:
      return { tone: "plain", label: "Can't check" };
  }
}

/** The pill for the optional offers block (Help step 2). */
export function blockPill(status: BlockStatus | null): Pill {
  switch (status) {
    case "added":
      return { tone: "active", label: "Added" };
    case "disabled":
      return { tone: "warn", label: "Switched off" };
    case "missing":
      return { tone: "plain", label: "Not added" };
    default:
      return { tone: "plain", label: "Can't check" };
  }
}

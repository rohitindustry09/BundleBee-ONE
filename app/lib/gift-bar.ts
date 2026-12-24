import { contrastRatio } from "./colour";

export { contrastRatio };

/** Where the free-gift progress bar sits on the page, and what shape it has. */
export const GIFT_BAR_POSITIONS = ["bottom", "top"] as const;
export const GIFT_BAR_SHAPES = ["bar", "pill"] as const;

export type GiftBarPosition = (typeof GIFT_BAR_POSITIONS)[number];
export type GiftBarShape = (typeof GIFT_BAR_SHAPES)[number];

/** One setting for every gift offer: whether the bar shows, where, its shape and its three colours. */
export interface GiftBarSettings {
  v: 1;
  on: boolean;
  position: GiftBarPosition;
  shape: GiftBarShape;
  /** The bar while the cart is still short of the gift. */
  background: string;
  /** The words on the bar. */
  text: string;
  /** The bar once the gift is earned. */
  done: string;
}

export const DEFAULT_GIFT_BAR: GiftBarSettings = {
  v: 1,
  on: true,
  position: "bottom",
  shape: "bar",
  background: "#111827",
  text: "#ffffff",
  done: "#1a7f37",
};

export interface GiftBarScheme {
  name: string;
  background: string;
  text: string;
  done: string;
}

/** Ready-made looks: one click sets all three colours. The first is the standard look. */
export const GIFT_BAR_SCHEMES: readonly GiftBarScheme[] = [
  { name: "Midnight", background: "#111827", text: "#ffffff", done: "#1a7f37" },
  { name: "Violet", background: "#7a3dff", text: "#ffffff", done: "#0b7a52" },
  { name: "Honey", background: "#8a5a00", text: "#ffffff", done: "#1a7f37" },
  { name: "Ocean", background: "#1d4ed8", text: "#ffffff", done: "#0b7a52" },
  { name: "Rose", background: "#be123c", text: "#ffffff", done: "#1a7f37" },
  { name: "Light", background: "#f3f4f6", text: "#111827", done: "#bbf7d0" },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A colour as lower-case #rrggbb, or the fallback when the value is anything else. */
function colourOr(value: unknown, fallback: string): string {
  return typeof value === "string" && HEX.test(value.trim()) ? value.trim().toLowerCase() : fallback;
}

/**
 * The settings as the app and the store use them. Accepts what Shopify returns (a JSON string) or an object;
 * anything missing or unusable falls back to the standard look, field by field. Never throws.
 */
export function cleanGiftBar(input: unknown): GiftBarSettings {
  let value = input;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      value = null;
    }
  }
  const source = isRecord(value) ? value : {};
  return {
    v: 1,
    // Off only when it was clearly turned off: a missing or damaged value keeps the bar on, as it always was.
    on: source.on !== false,
    position: GIFT_BAR_POSITIONS.find((position) => position === source.position) ?? DEFAULT_GIFT_BAR.position,
    shape: GIFT_BAR_SHAPES.find((shape) => shape === source.shape) ?? DEFAULT_GIFT_BAR.shape,
    background: colourOr(source.background, DEFAULT_GIFT_BAR.background),
    text: colourOr(source.text, DEFAULT_GIFT_BAR.text),
    done: colourOr(source.done, DEFAULT_GIFT_BAR.done),
  };
}

/** The ready-made scheme these colours are exactly, or null for a custom mix. */
export function schemeOf(settings: Pick<GiftBarSettings, "background" | "text" | "done">): GiftBarScheme | null {
  return GIFT_BAR_SCHEMES.find((scheme) => scheme.background === settings.background && scheme.text === settings.text && scheme.done === settings.done) ?? null;
}

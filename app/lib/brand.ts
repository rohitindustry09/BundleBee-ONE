/**
 * One look for every offer: the colour, the highlighted-row colour and the corner roundness a merchant sets once
 * (Settings). An offer's own Design section can still override them. Empty means "not set": the theme's BundleBee
 * settings and the built-in look decide.
 */
export interface Brand {
  /** #rrggbb, or empty. */
  accent: string;
  /** #rrggbb, or empty to follow the accent. */
  soft: string;
  /** Pixels, or null. */
  radius: number | null;
}

export const DEFAULT_ACCENT = "#7a3dff";
const HEX = /^#[0-9a-fA-F]{6}$/;

/** A tint of a colour (mixed with white), for the highlighted row. */
export function softOf(accent: string, strength = 0.1): string {
  if (!HEX.test(accent)) return "";
  const channel = (index: number) => parseInt(accent.slice(1 + index * 2, 3 + index * 2), 16);
  const mix = (value: number) => Math.round(255 - (255 - value) * strength);
  return `#${[0, 1, 2].map((index) => mix(channel(index)).toString(16).padStart(2, "0")).join("")}`;
}

export function cleanBrand(value: unknown): Brand {
  const input = typeof value === "string" ? safeParse(value) : value;
  const raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const colour = (candidate: unknown) => (typeof candidate === "string" && HEX.test(candidate.trim()) ? candidate.trim().toLowerCase() : "");
  const radius = Number(raw.radius);
  return {
    accent: colour(raw.accent),
    soft: colour(raw.soft),
    radius: raw.radius !== null && raw.radius !== "" && raw.radius !== undefined && Number.isInteger(radius) && radius >= 0 && radius <= 28 ? radius : null,
  };
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The CSS variables for a brand: only what is set. The highlighted row follows the accent unless set. */
export function brandVars(brand: Brand): Record<string, string> {
  const vars: Record<string, string> = {};
  if (brand.accent) vars["--bb-primary"] = brand.accent;
  const soft = brand.soft || softOf(brand.accent);
  if (soft) vars["--bb-soft"] = soft;
  if (brand.radius !== null) vars["--bb-radius"] = `${brand.radius}px`;
  return vars;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** A tint of a colour (mixed with white), for the highlighted row. Empty when the colour is not #rrggbb. */
export function softOf(accent: string, strength = 0.1): string {
  if (!HEX.test(accent)) return "";
  const channel = (index: number) => parseInt(accent.slice(1 + index * 2, 3 + index * 2), 16);
  const mix = (value: number) => Math.round(255 - (255 - value) * strength);
  return `#${[0, 1, 2].map((index) => mix(channel(index)).toString(16).padStart(2, "0")).join("")}`;
}

/** Relative luminance of a #rrggbb colour (WCAG), 0 for black to 1 for white. */
function luminanceOf(colour: string): number {
  const channel = (index: number) => {
    const value = parseInt(colour.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/**
 * The text colour that stays readable on a colour: white, or near-black when the colour is light. The same rule as the
 * storefront's: white unless its contrast with the colour would be under 3. Empty when the colour is not #rrggbb.
 */
export function readableOn(colour: string): string {
  if (!HEX.test(colour)) return "";
  return 1.05 / (luminanceOf(colour) + 0.05) < 3 ? "#161616" : "#ffffff";
}

/** The WCAG contrast ratio between two #rrggbb colours (1 to 21), or 0 when either is not #rrggbb. */
export function contrastRatio(first: string, second: string): number {
  if (!HEX.test(first) || !HEX.test(second)) return 0;
  const [high, low] = [luminanceOf(first), luminanceOf(second)].sort((a, b) => b - a);
  return (high! + 0.05) / (low! + 0.05);
}

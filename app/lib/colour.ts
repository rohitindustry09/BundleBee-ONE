const HEX = /^#[0-9a-fA-F]{6}$/;

/** A tint of a colour (mixed with white), for the highlighted row. Empty when the colour is not #rrggbb. */
export function softOf(accent: string, strength = 0.1): string {
  if (!HEX.test(accent)) return "";
  const channel = (index: number) => parseInt(accent.slice(1 + index * 2, 3 + index * 2), 16);
  const mix = (value: number) => Math.round(255 - (255 - value) * strength);
  return `#${[0, 1, 2].map((index) => mix(channel(index)).toString(16).padStart(2, "0")).join("")}`;
}

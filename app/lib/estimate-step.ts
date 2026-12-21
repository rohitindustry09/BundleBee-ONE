/** How much each press of the up or down button changes the estimate, in dollars (or the store's currency, with its own step). */
export const ESTIMATE_STEP = 500;
/** The most the estimate box accepts, so a typo cannot ask for an absurd number. */
export const ESTIMATE_MAX = 1_000_000;

/**
 * The next amount when the up (+1) or down (-1) button is pressed: the next multiple of the step in
 * that direction, kept between 0 and the maximum. An empty or invalid box counts as 0.
 */
export function stepEstimate(current: string, direction: 1 | -1, step: number = ESTIMATE_STEP, max: number = ESTIMATE_MAX): number {
  const value = Math.max(0, Number.parseFloat(current) || 0);
  const next = direction === 1 ? (Math.floor(value / step) + 1) * step : (Math.ceil(value / step) - 1) * step;
  return Math.min(max, Math.max(0, next));
}

/**
 * The nearest round number (1, 2 or 5 times a power of ten) to an amount. In a store's own currency, $500 is a number like
 * 46,296 rupees, so the buttons step by 50,000 instead. An unusable amount gives the dollar step.
 */
export function niceStep(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return ESTIMATE_STEP;
  const exponent = Math.floor(Math.log10(value));
  const base = value / 10 ** exponent;
  const closest = [1, 2, 5, 10].reduce((best, candidate) => (Math.abs(Math.log(base / candidate)) < Math.abs(Math.log(base / best)) ? candidate : best));
  return closest * 10 ** exponent;
}

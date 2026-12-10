/** How much each press of the up or down button changes the estimate, in dollars. */
export const ESTIMATE_STEP = 500;
/** The most the estimate box accepts, so a typo cannot ask for an absurd number. */
export const ESTIMATE_MAX = 1_000_000;

/**
 * The next amount when the up (+1) or down (-1) button is pressed: the next multiple of the step in
 * that direction, kept between 0 and the maximum. An empty or invalid box counts as 0.
 */
export function stepEstimate(current: string, direction: 1 | -1): number {
  const value = Math.max(0, Number.parseFloat(current) || 0);
  const next = direction === 1 ? (Math.floor(value / ESTIMATE_STEP) + 1) * ESTIMATE_STEP : (Math.ceil(value / ESTIMATE_STEP) - 1) * ESTIMATE_STEP;
  return Math.min(ESTIMATE_MAX, Math.max(0, next));
}

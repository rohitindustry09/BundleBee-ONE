/**
 * For `.catch(...)` on a load that may fail: writes what failed, and why, to the server log, then carries on
 * with a stand-in value so the page still opens. A failure is shown as less, never as a silent blank.
 */
export const logAndUse =
  <T>(what: string, fallback: T) =>
  (error: unknown): T => {
    console.error(what, error);
    return fallback;
  };

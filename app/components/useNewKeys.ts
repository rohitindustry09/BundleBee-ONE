import { useState } from "react";

/**
 * The keys that have turned up since the first look: for a list that fills in by itself, the rows that just arrived. Everything
 * there at the first look is old, so nothing flashes when the page opens. A key that left and came back is not new again.
 */
export function useNewKeys(keys: readonly string[]): ReadonlySet<string> {
  const [state, setState] = useState(() => ({ seen: new Set(keys), fresh: new Set<string>() }));
  const unseen = keys.filter((key) => !state.seen.has(key));
  // Remembering what was seen is part of this render, so it is set here and not in an effect, which would draw the list twice.
  if (unseen.length > 0) setState({ seen: new Set([...state.seen, ...unseen]), fresh: new Set(unseen) });
  return state.fresh;
}

import type { Fragment } from "../core/fragments";
import { findFragment, type Timings } from "../core/timings";

export interface Active {
  fragment: number;
  words: number[] | null;
}

export function createLookup(fragments: Fragment[], timings: Timings) {
  const entries = timings.timeline.flatMap((entry) => {
    const fragment = findFragment(entry, fragments);
    return fragment ? [{ entry, index: fragments.indexOf(fragment) }] : [];
  });

  return (time: number): Active | null => {
    let low = 0;
    let high = entries.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if ((entries[middle]?.entry.start ?? 0) <= time) low = middle + 1;
      else high = middle;
    }
    const found = entries[low - 1];
    if (!found || time >= found.entry.end) return null;
    const words =
      found.entry.words?.flatMap((word, at) =>
        word && word.start <= time && time < word.end ? [at] : [],
      ) ?? null;
    return { fragment: found.index, words };
  };
}

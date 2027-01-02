import { identifyFragments } from "../core/fragments";
import { readBlocks } from "../core/page";

export function mapPage(root: Element) {
  const pieces: { node: Text; start: number }[][] = [];
  const fragments = identifyFragments(readBlocks(root, [], pieces));
  const rangeOf = (block: number, from: number, to: number) => {
    const parts = pieces[block] ?? [];
    const range = new Range();
    const first = parts.findLast((part) => part.start <= from);
    const last = parts.findLast((part) => part.start < to);
    if (first) range.setStart(first.node, from - first.start);
    if (last) range.setEnd(last.node, to - last.start);
    return range;
  };
  const join = (block: number, first: number, last: number) => {
    const from = fragments[block]?.tokens[first]?.startIndex;
    const to = fragments[block]?.tokens[last]?.endIndex;
    if (from === undefined || to === undefined) return;
    return rangeOf(block, from, to);
  };
  return {
    join,
    fragments,
    lines: fragments.map((fragment, block) =>
      rangeOf(block, 0, fragment.text.length),
    ),
  };
}

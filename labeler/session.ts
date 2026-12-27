import type { Clock } from "../core/clock";
import type { Fragment } from "../core/fragments";
import { findFragment } from "../core/timings";
import type { Entry, Timings } from "../core/timings";

interface Options {
  fragments: Fragment[];
  audio: Timings["audio"];
  clock: Clock;
  restore?: Timings;
  skipped?: number[];
}

type Word = NonNullable<NonNullable<Entry["words"]>[number]>;

interface Mark {
  fragment: Fragment;
  start: number;
  end?: number;
  segment?: NonNullable<Entry["segment"]>;
  words?: readonly (Word | null)[];
}

interface State {
  marks: readonly Mark[];
  cursor: number;
  skipped: readonly number[];
}

const STEP = 0.001;

function round(time: number): number {
  return Math.round(time * 1000) / 1000;
}

function clamp(time: number, min: number, max: number): number {
  return round(Math.min(Math.max(time, min), max));
}

function timed(mark: Mark): Word[] {
  return mark.words?.filter((word) => word !== null) ?? [];
}

function startOf(mark: Mark): number {
  return timed(mark)[0]?.start ?? mark.start;
}

function restoreState(
  fragments: Fragment[],
  timings: Timings | undefined,
  skipped: readonly number[],
) {
  const timeline = timings?.timeline ?? [];
  const marks = timeline.flatMap((entry, index): Mark[] => {
    const fragment = findFragment(entry, fragments);
    if (fragment === undefined) return [];
    const { start, end, segment, words } = entry;
    const limit = timeline[index + 1]?.start ?? timings?.audio.durationSec;
    const mark: Mark = { fragment, start };
    if (end !== limit) mark.end = end;
    if (segment !== undefined) mark.segment = segment;
    if (words !== undefined) mark.words = words;
    return [mark];
  });
  const marked = new Set(marks.map((mark) => fragments.indexOf(mark.fragment)));
  const firstUnmarked = fragments.findIndex(
    (_, index) => !marked.has(index) && !skipped.includes(index),
  );
  const lastPossible = fragments.findLastIndex(
    (_, index) => !skipped.includes(index),
  );
  const cursor =
    firstUnmarked >= 0
      ? firstUnmarked
      : lastPossible >= 0
        ? lastPossible
        : fragments.length;
  return { marks, cursor };
}

export function createSession({
  fragments,
  audio,
  clock,
  restore,
  skipped = [],
}: Options) {
  const advance = (from: number, excluded: readonly number[]) => {
    let at = from;
    while (excluded.includes(at)) at += 1;
    return at;
  };
  const restored = restoreState(fragments, restore, skipped);
  let state: State = {
    marks: restored.marks,
    cursor: advance(restored.cursor, skipped),
    skipped,
  };
  const past: State[] = [];
  let future: State[] = [];

  const apply = (next: State) => {
    past.push(state);
    future = [];
    state = next;
  };
  const limitOf = (index: number) => {
    const next = state.marks[index + 1];
    return next === undefined ? audio.durationSec : startOf(next);
  };
  const endOf = (mark: Mark, index: number) =>
    timed(mark).at(-1)?.end ??
    Math.min(mark.end ?? limitOf(index), limitOf(index));
  const floorOf = (index: number) => {
    const previous = state.marks[index - 1];
    if (previous === undefined) return 0;
    return previous.end === undefined && timed(previous).length === 0
      ? previous.start + STEP
      : endOf(previous, index - 1);
  };
  const change = (index: number, patch: Partial<Mark>) => {
    apply({
      ...state,
      marks: state.marks.map((mark, at) =>
        at === index ? { ...mark, ...patch } : mark,
      ),
    });
  };

  const mark = () => {
    const fragment = fragments[state.cursor];
    const start = round(clock.now());
    if (fragment === undefined || start >= audio.durationSec) return;
    const taken = state.marks.some((other, index) => {
      if (timed(other).length === 0) return other.start === start;
      return start >= startOf(other) && start < endOf(other, index);
    });
    if (taken) return;
    apply({
      ...state,
      marks: [...state.marks, { fragment, start }].toSorted(
        (a, b) => startOf(a) - startOf(b),
      ),
      cursor: advance(state.cursor + 1, state.skipped),
    });
  };

  return {
    get cursor() {
      return state.cursor;
    },
    get skipped() {
      return state.skipped;
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    focus(index: number) {
      state = { ...state, cursor: advance(index, state.skipped) };
    },
    setSkipped(indices: number[], skip: boolean) {
      const others = state.skipped.filter((index) => !indices.includes(index));
      const next = skip ? [...others, ...indices] : others;
      const origin =
        !skip && state.cursor >= fragments.length
          ? (indices[0] ?? 0)
          : state.cursor;
      apply({
        marks: state.marks.filter(
          (other) => !next.includes(fragments.indexOf(other.fragment)),
        ),
        cursor: advance(origin, next),
        skipped: next,
      });
    },
    press(key: string) {
      if (key === "Space") mark();
      if (key === "KeyS") {
        apply({
          ...state,
          cursor: advance(state.cursor + 1, state.skipped),
        });
      }
    },
    returnTo(cursor: number) {
      apply({ ...state, cursor: advance(cursor, state.skipped) });
    },
    move(index: number, boundary: "start" | "end", time: number) {
      const current = state.marks[index];
      if (current === undefined || timed(current).length > 0) return;
      if (boundary === "end") {
        change(index, {
          end: clamp(time, current.start + STEP, limitOf(index)),
        });
        return;
      }
      change(index, {
        start: clamp(time, floorOf(index), endOf(current, index) - STEP),
      });
    },
    setWord(index: number, at: number, from: number, to: number) {
      const current = state.marks[index];
      if (current === undefined) return;
      const { length } = current.fragment.tokens;
      if (at < 0 || at >= length) return;
      const words = current.words ?? Array.from({ length }, () => null);
      const before = words.slice(0, at).findLast((word) => word !== null);
      const after = words.slice(at + 1).find((word) => word !== null);
      const min = before?.end ?? floorOf(index);
      const max = after?.start ?? limitOf(index);
      if (round(max - min) < STEP) return;
      const start = clamp(from, min, max - STEP);
      const end = clamp(to, start + STEP, max);
      change(index, {
        words: words.with(at, { ...words[at], start, end }),
      });
    },
    clearWord(index: number, at: number) {
      const words = state.marks[index]?.words;
      if (words?.[at]) change(index, { words: words.with(at, null) });
    },
    toggleDisputed(index: number, at: number) {
      const words = state.marks[index]?.words;
      const word = words?.[at];
      if (!words || !word) return;
      const { start, end, disputed } = word;
      change(index, {
        words: words.with(
          at,
          disputed ? { start, end } : { start, end, disputed: true },
        ),
      });
    },
    remove(index: number) {
      apply({ ...state, marks: state.marks.toSpliced(index, 1) });
    },
    removeFragments(indices: number[]) {
      const selected = new Set(indices);
      const marks = state.marks.filter(
        (mark) => !selected.has(fragments.indexOf(mark.fragment)),
      );
      if (marks.length !== state.marks.length) {
        apply({ ...state, marks });
      }
    },
    setSegment(index: number, segment: NonNullable<Entry["segment"]>) {
      change(index, { segment });
    },
    undo() {
      const previous = past.pop();
      if (previous === undefined) return;
      future.push(state);
      state = previous;
    },
    redo() {
      const next = future.pop();
      if (next === undefined) return;
      past.push(state);
      state = next;
    },
    export(): Timings {
      return {
        version: 0,
        tokenizer: 1,
        normalizer: 1,
        audio,
        timeline: state.marks.map((current, index) => {
          const { fragment, words, segment } = current;
          const entry: Entry = {
            hash: fragment.hash,
            occurrence: fragment.occurrence,
            start: startOf(current),
            end: endOf(current, index),
          };
          if (segment !== undefined) entry.segment = segment;
          if (words !== undefined && timed(current).length > 0) {
            entry.words = [...words];
          }
          return entry;
        }),
      };
    },
  };
}

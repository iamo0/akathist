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
  order?: readonly number[];
  joined?: readonly boolean[];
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

function orderOf(mark: Mark): readonly number[] {
  return mark.order ?? mark.fragment.tokens.map((_, at) => at);
}

function groupOf(mark: Mark, at: number): number[] {
  let first = at;
  while (first > 0 && mark.joined?.[first]) first -= 1;
  const group = [first];
  while (mark.joined?.[first + group.length]) group.push(first + group.length);
  return group;
}

function entriesOf(mark: Mark, start: number, end: number): Entry[] {
  const { fragment, segment } = mark;
  const order = orderOf(mark);
  const passes: { token: number; word: Word | null }[][] = [];
  order.forEach((token, at) => {
    if (at === 0 || token <= (order[at - 1] ?? 0)) passes.push([]);
    const word = mark.words?.[at] ?? null;
    passes.at(-1)?.push({
      token,
      word: word && mark.joined?.[at] ? { ...word, joined: true } : word,
    });
  });
  const base = {
    hash: fragment.hash,
    occurrence: fragment.occurrence,
    ...(segment !== undefined && { segment }),
  };
  const timedPasses = passes.filter((pass) => pass.some((item) => item.word));
  if (timedPasses.length === 0) return [{ ...base, start, end }];
  return timedPasses.map((pass, i) => {
    const words: (Word | null)[] = fragment.tokens.map(() => null);
    for (const item of pass) words[item.token] = item.word;
    const found = words.filter((word) => word !== null);
    return {
      ...base,
      start: i === 0 ? start : (found[0]?.start ?? start),
      end: i === timedPasses.length - 1 ? end : (found.at(-1)?.end ?? end),
      words,
    };
  });
}

function startOf(mark: Mark): number {
  return mark.start;
}

function restoreState(
  fragments: Fragment[],
  timings: Timings | undefined,
  skipped: readonly number[],
) {
  const timeline = timings?.timeline ?? [];
  let previous: Mark | undefined;
  const marks = timeline.flatMap((entry, index): Mark[] => {
    const fragment = findFragment(entry, fragments);
    if (fragment === undefined) return [];
    if (entry.words && previous?.words && previous.fragment === fragment) {
      const added = entry.words.flatMap((word, token) =>
        word ? [{ word, token }] : [],
      );
      const order = [...orderOf(previous)];
      const kept = [...(previous.words ?? [])];
      while (
        kept.at(-1) === null &&
        added.some((item) => item.token === order.at(-1))
      ) {
        kept.pop();
        order.pop();
      }
      const following =
        timeline[index + 1]?.start ?? timings?.audio.durationSec;
      if (entry.end === following) delete previous.end;
      else previous.end = entry.end;
      previous.order = [...order, ...added.map((item) => item.token)];
      previous.joined = [
        ...kept.map((_, at) => previous?.joined?.[at] === true),
        ...added.map((item) => item.word.joined === true),
      ];
      previous.words = [
        ...kept,
        ...added.map(({ word: { joined: _, ...word } }) => word),
      ];
      return [];
    }
    const { start, end, segment, words } = entry;
    const limit = timeline[index + 1]?.start ?? timings?.audio.durationSec;
    const mark: Mark = { fragment, start };
    if (end !== limit) mark.end = end;
    if (segment !== undefined) mark.segment = segment;
    if (words !== undefined) {
      mark.joined = words.map((word) => word?.joined === true);
      mark.words = words.map((word) => {
        if (!word) return null;
        const { joined: _, ...rest } = word;
        return rest;
      });
    }
    previous = mark;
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
    Math.min(mark.end ?? limitOf(index), limitOf(index));
  const floorOf = (index: number) => {
    const previous = state.marks[index - 1];
    if (previous === undefined) return 0;
    return previous.end ?? timed(previous).at(-1)?.end ?? previous.start + STEP;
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
      const last = timed(other).at(-1)?.end;
      if (last === undefined) return other.start === start;
      return (
        start >= other.start && start < Math.min(last, endOf(other, index))
      );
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
    fragments,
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
      if (!current) return;
      const { length } = orderOf(current);
      if (at < 0 || at >= length) return;
      const words = Array.from(
        { length },
        (_, i) => current.words?.[i] ?? null,
      );
      const group = groupOf(current, at);
      const before = words.slice(0, group[0]).findLast((word) => word !== null);
      const after = words
        .slice((group.at(-1) ?? at) + 1)
        .find((word) => word !== null);
      const min = before?.end ?? current.start;
      const max = after?.start ?? endOf(current, index);
      if (round(max - min) < STEP) return;
      const start = clamp(from, min, max - STEP);
      const end = clamp(to, start + STEP, max);
      for (const i of group) words[i] = { ...words[i], start, end };
      change(index, { words });
    },
    clearWord(index: number, at: number) {
      const current = state.marks[index];
      if (!current?.words?.[at]) return;
      const group = groupOf(current, at);
      change(index, {
        words: current.words.map((word, i) =>
          group.includes(i) ? null : word,
        ),
      });
    },
    toggleDisputed(index: number, at: number) {
      const current = state.marks[index];
      const chosen = current?.words?.[at];
      if (!current?.words || !chosen) return;
      const group = groupOf(current, at);
      change(index, {
        words: current.words.map((word, i) => {
          if (!word || !group.includes(i)) return word;
          const { start, end } = word;
          return chosen.disputed
            ? { start, end }
            : { start, end, disputed: true };
        }),
      });
    },
    joinWords(index: number, positions: number[]) {
      const current = state.marks[index];
      if (!current) return;
      const order = orderOf(current);
      const all = [
        ...new Set(positions.flatMap((at) => groupOf(current, at))),
      ].toSorted((a, b) => a - b);
      const [first = 0] = all;
      const adjacent = all.every(
        (at, i) => at === first + i && order[at] === (order[first] ?? 0) + i,
      );
      if (all.length < 2 || !adjacent) return;
      const words = order.map((_, at) => current.words?.[at] ?? null);
      const timed = all.flatMap((at) => words[at] ?? []);
      const [head] = timed;
      if (head) {
        const shared = {
          start: head.start,
          end: timed.at(-1)?.end ?? head.end,
        };
        for (const at of all) words[at] = { ...shared };
      }
      change(index, {
        words,
        joined: order.map((_, at) =>
          all.includes(at) ? at !== first : current.joined?.[at] === true,
        ),
      });
    },
    splitWords(index: number, positions: number[]) {
      const current = state.marks[index];
      if (!current) return;
      const order = orderOf(current);
      const words = order.map((_, at) => current.words?.[at] ?? null);
      const joined = order.map((_, at) => current.joined?.[at] === true);
      for (const at of positions) {
        const group = groupOf({ ...current, joined }, at);
        const shared = words[group[0] ?? at];
        group.forEach((member, i) => {
          joined[member] = false;
          if (!shared) return;
          const part = (shared.end - shared.start) / group.length;
          words[member] = {
            ...shared,
            start: round(shared.start + part * i),
            end: round(shared.start + part * (i + 1)),
          };
        });
      }
      change(index, { words, joined });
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
    block(at: number) {
      const index = state.marks.findIndex(
        (other) => other.fragment === fragments[at],
      );
      const current = state.marks[index];
      if (!current) return undefined;
      const order = orderOf(current);
      return {
        index,
        order,
        words: order.map((_, position) => current.words?.[position] ?? null),
        segment: current.segment,
        joined: order.map((_, i) => current.joined?.[i] === true),
        start: startOf(current),
        end: endOf(current, index),
        next: limitOf(index),
      };
    },
    copyWords(index: number, positions: number[]) {
      const current = state.marks[index];
      if (!current || positions.length === 0) return;
      const order = orderOf(current);
      const sorted = positions.toSorted((a, b) => a - b);
      const last = sorted.at(-1) ?? 0;
      const after = (groupOf(current, last).at(-1) ?? last) + 1;
      const words = order.map((_, at) => current.words?.[at] ?? null);
      change(index, {
        order: order.toSpliced(after, 0, ...sorted.map((at) => order[at] ?? 0)),
        words: words.toSpliced(after, 0, ...sorted.map(() => null)),
        joined: order
          .map((_, at) => current.joined?.[at] === true)
          .toSpliced(after, 0, ...sorted.map(() => false)),
      });
    },
    removeCopies(index: number, positions: number[]) {
      const current = state.marks[index];
      if (!current) return;
      const order = orderOf(current);
      const keep = order.map(
        (token, at) => !positions.includes(at) || order.indexOf(token) === at,
      );
      if (keep.every(Boolean)) return;
      change(index, {
        order: order.filter((_, at) => keep[at]),
        joined: order.flatMap((_, at) =>
          keep[at]
            ? [current.joined?.[at] === true && keep[at - 1] === true]
            : [],
        ),
        words: order
          .map((_, at) => current.words?.[at] ?? null)
          .filter((_, at) => keep[at]),
      });
    },
    export(): Timings {
      return {
        version: 0,
        tokenizer: 1,
        normalizer: 1,
        audio,
        timeline: state.marks.flatMap((current, index) =>
          entriesOf(current, startOf(current), endOf(current, index)),
        ),
      };
    },
  };
}

import { describe, expect, test } from "bun:test";

import { createFakeClock } from "../core/clock";
import { identifyFragments } from "../core/fragments";
import { parseTimings, serializeTimings } from "../core/timings";
import { createSession } from "./session";

const fragments = identifyFragments([
  "Конда́к 1",
  "Ра́дуйся, Неве́сто Неневе́стная!",
  "Аллилу́иа.",
]);
const [heading, refrain, alleluia] = fragments;

function start() {
  const clock = createFakeClock();
  const audio = { src: "kondak.mp3", durationSec: 20 };
  const session = createSession({ fragments, audio, clock });
  const pressAt = (time: number, key = "Space") => {
    clock.set(time);
    session.press(key);
  };
  const spans = () =>
    session.export().timeline.map((entry) => [entry.start, entry.end]);
  return { session, pressAt, spans };
}

describe("labeler session", () => {
  test("exports timings for key presses at given times", () => {
    const { session, pressAt } = start();

    pressAt(0.5, "KeyS");
    pressAt(1);
    pressAt(6.5);

    expect(session.export()).toEqual({
      version: 0,
      tokenizer: 1,
      normalizer: 1,
      audio: { src: "kondak.mp3", durationSec: 20 },
      timeline: [
        { hash: refrain.hash, occurrence: 0, start: 1, end: 6.5 },
        { hash: alleluia.hash, occurrence: 0, start: 6.5, end: 20 },
      ],
    });
  });

  test("marks the start of the next fragment at the current time", () => {
    const { session, pressAt } = start();

    pressAt(0.12345);

    expect(session.export().timeline).toEqual([
      { hash: heading.hash, occurrence: 0, start: 0.123, end: 20 },
    ]);
  });

  test("ends the previous entry where the next one starts", () => {
    const { pressAt, spans } = start();

    pressAt(1);
    pressAt(4);

    expect(spans()).toEqual([
      [1, 4],
      [4, 20],
    ]);
  });

  test("skips a fragment that is not voiced", () => {
    const { session, pressAt } = start();

    pressAt(0, "KeyS");
    pressAt(1);

    expect(session.export().timeline.map((entry) => entry.hash)).toEqual([
      refrain.hash,
    ]);
  });

  test("adds a repeated entry after returning to an earlier fragment", () => {
    const { session, pressAt } = start();
    pressAt(0, "KeyS");
    pressAt(1);

    session.returnTo(1);
    pressAt(5);

    expect(session.export().timeline).toEqual([
      { hash: refrain.hash, occurrence: 0, start: 1, end: 5 },
      { hash: refrain.hash, occurrence: 0, start: 5, end: 20 },
    ]);
  });

  test("moves a boundary without crossing its neighbours", () => {
    const { session, pressAt, spans } = start();
    pressAt(1);
    pressAt(5);
    pressAt(9);

    session.move(0, "end", 4);
    session.move(1, "start", 2);
    expect(spans()).toEqual([
      [1, 4],
      [4, 9],
      [9, 20],
    ]);

    session.move(1, "start", 15);
    session.move(1, "end", 15);
    expect(spans()).toEqual([
      [1, 4],
      [8.999, 9],
      [9, 20],
    ]);
  });

  test("deletes a boundary", () => {
    const { session, pressAt, spans } = start();
    pressAt(1);
    pressAt(5);

    session.remove(1);

    expect(spans()).toEqual([[1, 20]]);
  });

  test("undoes and redoes a command", () => {
    const { session, pressAt, spans } = start();
    pressAt(1);
    pressAt(5);

    session.undo();
    expect(spans()).toEqual([[1, 20]]);

    session.redo();
    expect(spans()).toEqual([
      [1, 5],
      [5, 20],
    ]);

    session.undo();
    pressAt(7);
    expect(spans()).toEqual([
      [1, 7],
      [7, 20],
    ]);
  });

  test("clears redo history after a new command", () => {
    const { session, pressAt, spans } = start();
    pressAt(1);
    session.undo();
    pressAt(2);

    session.redo();

    expect(spans()).toEqual([[2, 20]]);
  });

  test("sets the segment type of an entry", () => {
    const { session, pressAt } = start();
    pressAt(1);

    session.setSegment(0, "chanting-reverb");

    expect(session.export().timeline[0]?.segment).toBe("chanting-reverb");
  });

  test("exports timings that pass validation", () => {
    const { session, pressAt } = start();
    pressAt(8);
    pressAt(2);
    pressAt(2);
    pressAt(20);
    pressAt(12);
    pressAt(13);

    const exported = session.export();

    expect(parseTimings(serializeTimings(exported))).toEqual(exported);
    expect(exported.timeline.map((entry) => entry.start)).toEqual([2, 8, 12]);
  });

  test("sets the boundaries of a word inside its entry", () => {
    const { session, pressAt } = start();
    pressAt(0, "KeyS");
    pressAt(5);
    pressAt(9);

    session.setWord(0, 1, 6, 7);
    expect(session.export().timeline[0]?.words).toEqual([
      null,
      { start: 6, end: 7 },
      null,
    ]);

    session.setWord(0, 2, 8, 12);
    expect(session.export().timeline[0]?.words?.[2]).toEqual({
      start: 8,
      end: 9,
    });
  });

  test("keeps words ordered and non-overlapping", () => {
    const { session, pressAt } = start();
    pressAt(0, "KeyS");
    pressAt(1);
    session.setWord(0, 0, 2, 4);
    session.setWord(0, 2, 6, 8);

    session.setWord(0, 1, 3, 7);

    expect(session.export().timeline[0]?.words).toEqual([
      { start: 2, end: 4 },
      { start: 4, end: 6 },
      { start: 6, end: 8 },
    ]);
  });

  test("keeps the block boundaries when words are timed", () => {
    const { session, pressAt, spans } = start();
    pressAt(2);
    pressAt(10);

    session.setWord(0, 0, 1.5, 3);
    session.setWord(0, 1, 3, 4);

    expect(spans()).toEqual([
      [2, 10],
      [10, 20],
    ]);
  });

  test("marks the next line after the previous words are timed", () => {
    const { session, pressAt, spans } = start();
    pressAt(2);
    session.setWord(0, 0, 3, 4);

    pressAt(9);

    expect(spans()).toEqual([
      [2, 9],
      [9, 20],
    ]);
  });

  test("clears the boundaries of a word", () => {
    const { session, pressAt, spans } = start();
    pressAt(2);
    session.setWord(0, 0, 3, 4);

    session.clearWord(0, 0);

    expect(session.export().timeline[0]).not.toHaveProperty("words");
    expect(spans()).toEqual([[2, 20]]);
  });

  test("marks a word as disputed", () => {
    const { session, pressAt } = start();
    pressAt(1);
    session.setWord(0, 0, 1, 2);
    const word = () => session.export().timeline[0]?.words?.[0];

    session.toggleDisputed(0, 0);
    expect(word()).toEqual({ start: 1, end: 2, disputed: true });
    const exported = session.export();
    expect(parseTimings(serializeTimings(exported))).toEqual(exported);

    session.toggleDisputed(0, 0);
    expect(word()).toEqual({ start: 1, end: 2 });
  });

  test("moves the cursor past skipped fragments", () => {
    const { session, pressAt } = start();

    session.setSkipped([0, 1], true);
    pressAt(1);

    expect(session.export().timeline[0]?.hash).toBe(alleluia?.hash);
  });

  test("removes the entries of skipped fragments", () => {
    const { session, pressAt, spans } = start();
    pressAt(1);
    pressAt(5);

    session.setSkipped([0], true);

    expect(spans()).toEqual([[5, 20]]);
  });

  test("restores skipped fragments with undo", () => {
    const { session, pressAt, spans } = start();
    pressAt(1);
    session.setSkipped([0], true);

    session.undo();

    expect(session.skipped).toEqual([]);
    expect(spans()).toEqual([[1, 20]]);
  });
});

test("exports each repeat as its own entry and restores it", () => {
  const clock = createFakeClock();
  const options = {
    fragments,
    audio: { src: "a.wav", durationSec: 20 },
    clock,
  };
  const session = createSession(options);
  clock.set(1);
  session.press("KeyS");
  session.press("Space");

  session.copyWords(0, [0, 1]);
  for (const [position, from] of [1, 2, 3, 4, 5].entries()) {
    session.setWord(0, position, from, from + 1);
  }
  session.setSegment(0, "chanting");

  const exported = session.export();
  expect(exported.timeline.map((e) => [e.start, e.end, e.segment])).toEqual([
    [1, 3, "chanting"],
    [3, 20, "chanting"],
  ]);
  const restored = createSession({ ...options, restore: exported });
  expect(restored.export()).toEqual(exported);
  expect(restored.block(1)?.order).toEqual([0, 1, 0, 1, 2]);
});

test("merges words into one interval and splits them back", () => {
  const clock = createFakeClock();
  const options = {
    fragments,
    audio: { src: "a.wav", durationSec: 20 },
    clock,
  };
  const session = createSession(options);
  clock.set(1);
  session.press("KeyS");
  session.press("Space");

  session.joinWords(0, [0, 1]);
  session.setWord(0, 1, 2, 4);

  const exported = session.export();
  expect(exported.timeline[0]?.words).toEqual([
    { start: 2, end: 4 },
    { start: 2, end: 4, joined: true },
    null,
  ]);
  const restored = createSession({
    ...options,
    restore: parseTimings(serializeTimings(exported)),
  });
  expect(restored.export()).toEqual(exported);

  restored.splitWords(0, [0]);
  expect(restored.export().timeline[0]?.words).toEqual([
    { start: 2, end: 3 },
    { start: 3, end: 4 },
    null,
  ]);
});

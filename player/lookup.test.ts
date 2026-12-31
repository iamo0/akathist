import { describe, expect, test } from "bun:test";

import { identifyFragments } from "../core/fragments";
import { type Entry, parseTimings } from "../core/timings";
import { createLookup } from "./lookup";

const fragments = identifyFragments([
  "Конда́к 1",
  "Ра́дуйся, Неве́сто Неневе́стная!",
  "Аллилу́иа.",
]);
const [, refrain, alleluia] = fragments;

const word = (start: number, end: number) => ({ start, end });
const ref = { hash: refrain.hash, occurrence: 0 };

function lookup(...timeline: Entry[]) {
  const json = JSON.stringify({
    version: 0,
    tokenizer: 1,
    normalizer: 1,
    audio: { src: "a.mp3", durationSec: 60 },
    timeline,
  });
  return createLookup(fragments, parseTimings(json));
}

describe("player lookup", () => {
  test("finds the active word for a time", () => {
    const at = lookup({
      ...ref,
      start: 10,
      end: 16,
      words: [word(10, 12), word(12, 14), word(14, 16)],
    });

    expect(at(12.3)).toEqual({ fragment: 1, words: [1] });
  });

  test("highlights the whole line when it has no words", () => {
    const at = lookup({ ...ref, start: 1, end: 5 });

    expect(at(3)).toEqual({ fragment: 1, words: null });
  });

  test("returns nothing during a pause", () => {
    const at = lookup(
      { ...ref, start: 1, end: 5, words: [word(1, 2), word(3, 4), null] },
      { hash: alleluia.hash, occurrence: 0, start: 8, end: 9 },
    );

    expect(at(0.5)).toBeNull();
    expect(at(5)).toBeNull();
    expect(at(9)).toBeNull();
    expect(at(2.5)).toEqual({ fragment: 1, words: [] });
    expect(at(8)?.fragment).toBe(2);
  });

  test("highlights joined words together", () => {
    const at = lookup({
      ...ref,
      start: 1,
      end: 5,
      words: [word(1, 3), { ...word(1, 3), joined: true }, word(3, 5)],
    });

    expect(at(2)?.words).toEqual([0, 1]);
  });

  test("finds the word again on each repeat", () => {
    const at = lookup(
      { ...ref, start: 1, end: 3, words: [word(1, 3), null, null] },
      { ...ref, start: 3, end: 5, words: [word(3, 5), null, null] },
    );

    expect(at(2)?.words).toEqual([0]);
    expect(at(4)?.words).toEqual([0]);
  });

  test("skips an entry whose text has changed", () => {
    const at = lookup({
      hash: "0000000000000000",
      occurrence: 0,
      start: 1,
      end: 5,
    });

    expect(at(3)).toBeNull();
  });
});

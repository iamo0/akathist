import { describe, expect, test } from "bun:test";

import { identifyFragments } from "./fragments";
import {
  findFragment,
  parseTimings,
  serializeTimings,
  type Timings,
} from "./timings";

const hash = "e78d2e15f4040e25";
const word = (start: unknown, end: unknown) => ({ start, end });
const entry = (changes: object = {}) => ({
  hash,
  occurrence: 0,
  start: 1,
  end: 4,
  ...changes,
});
const file = (changes: object = {}) => ({
  version: 0,
  tokenizer: 1,
  normalizer: 1,
  blocks: "p, li",
  audio: { src: "kondak.mp3", durationSec: 12.5 },
  timeline: [entry()],
  ...changes,
});
const parse = (value: unknown) => parseTimings(JSON.stringify(value));
const withEntry = (changes: object) =>
  parse(file({ timeline: [entry(changes)] }));

describe("timings", () => {
  test("parses a valid timings file", () => {
    const value = file({
      timeline: [
        entry({
          segment: "chanting",
          words: [word(1, 2), { ...word(2.5, 4), disputed: true }],
        }),
      ],
    });

    expect(parse(value)).toEqual(value as Timings);
  });

  test("serializes and parses back without changes", () => {
    const timings = parse(file());

    expect(parseTimings(serializeTimings(timings))).toEqual(timings);
  });

  test("rejects malformed JSON", () => {
    expect(() => parseTimings("{")).toThrow("JSON");
  });

  test("rejects an unsupported format or tokenizer version", () => {
    expect(() => parse(file({ version: 1 }))).toThrow("version");
    expect(() => parse(file({ tokenizer: 2 }))).toThrow("tokenizer");
  });

  test("rejects an unsupported normalizer version or an empty selector", () => {
    expect(() => parse(file({ normalizer: 2 }))).toThrow("normalizer");
    expect(() => parse(file({ blocks: " " }))).toThrow("blocks");
  });

  test("rejects a missing or mistyped field", () => {
    expect(() => parse(null)).toThrow("timings");
    expect(() => parse(file({ audio: undefined }))).toThrow("audio");
    expect(() => parse(file({ audio: { src: "", durationSec: 1 } }))).toThrow(
      "audio.src",
    );
    expect(() => parse(file({ audio: { src: "a", durationSec: 0 } }))).toThrow(
      "audio.durationSec",
    );
    expect(() => parse(file({ timeline: {} }))).toThrow("timeline");
    expect(() => parse(file({ timeline: [[]] }))).toThrow("timeline[0]");
    expect(() => withEntry({ start: "1" })).toThrow("timeline[0].start");
    expect(() => withEntry({ segment: "song" })).toThrow("segment");
    expect(() => withEntry({ words: {} })).toThrow("words");
    expect(() =>
      withEntry({ words: [{ ...word(1, 2), disputed: false }] }),
    ).toThrow("disputed");
  });

  test("rejects a time outside the audio duration", () => {
    expect(() => withEntry({ start: -1 })).toThrow("start");
    expect(() => withEntry({ end: 13 })).toThrow("end");
  });

  test("rejects an end that is not after its start", () => {
    expect(() => withEntry({ end: 1 })).toThrow("end");
    expect(() => withEntry({ words: [word(2, 2)] })).toThrow("end");
  });

  test("rejects unordered or overlapping entries", () => {
    const timeline = [entry(), entry({ start: 3, end: 5 })];

    expect(() => parse(file({ timeline }))).toThrow("overlaps");
  });

  test("rejects unordered or overlapping words", () => {
    expect(() => withEntry({ words: [word(2, 3), word(1, 2)] })).toThrow(
      "overlaps",
    );
  });

  test("rejects a word outside its entry", () => {
    expect(() => withEntry({ words: [word(0.5, 2)] })).toThrow("outside");
    expect(() => withEntry({ words: [word(2, 4.5)] })).toThrow("outside");
  });

  test("rejects an empty word list", () => {
    expect(() => withEntry({ words: [] })).toThrow("words");
  });

  test("rejects times with more than three decimal places", () => {
    expect(() => withEntry({ start: 1.0001 })).toThrow("decimal");
  });

  test("accepts repeated entries for one fragment occurrence", () => {
    const timeline = [entry(), entry({ start: 4, end: 7.8 })];

    expect(parse(file({ timeline })).timeline).toHaveLength(2);
  });

  test("accepts null words and entries without words", () => {
    expect(withEntry({ words: [null, word(1, 2)] }).timeline[0]?.words).toEqual(
      [null, { start: 1, end: 2 }],
    );
    expect(withEntry({}).timeline[0]?.words).toBeUndefined();
  });

  test("rejects a malformed hash or occurrence", () => {
    expect(() => withEntry({ hash: "E78D" })).toThrow("hash");
    expect(() => withEntry({ occurrence: -1 })).toThrow("occurrence");
    expect(() => withEntry({ occurrence: 0.5 })).toThrow("occurrence");
  });

  test("rejects a word count that differs from the token count", () => {
    const fragments = identifyFragments(["Радуйся, Невесто!"]);
    const find = (changes: object) => {
      const [first] = withEntry(changes).timeline;
      return first && findFragment(first, fragments);
    };

    expect(find({ words: [null, null] })).toBe(fragments[0]);
    expect(find({})).toBe(fragments[0]);
    expect(find({ words: [null] })).toBeUndefined();
    expect(find({ occurrence: 1 })).toBeUndefined();
  });
});

import type { Fragment } from "./fragments";

interface Word {
  start: number;
  end: number;
  disputed?: true;
  joined?: true;
}

const SEGMENTS = ["reading", "chanting", "chanting-reverb"] as const;

export interface Entry {
  hash: string;
  occurrence: number;
  start: number;
  end: number;
  segment?: (typeof SEGMENTS)[number];
  words?: (Word | null)[];
}

export interface Timings {
  version: 0;
  tokenizer: 1;
  normalizer: 1;
  audio: { src: string; durationSec: number };
  timeline: Entry[];
}

interface Span {
  start: number;
  end: number;
}

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function record(value: unknown, path: string): Record<string, unknown> {
  check(isRecord(value), `${path} must be an object`);
  return value;
}

function list(value: unknown, path: string): unknown[] {
  check(Array.isArray(value), `${path} must be an array`);
  return value;
}

function filled(value: unknown, path: string): string {
  check(
    typeof value === "string" && value.trim() !== "",
    `${path} must be a non-empty string`,
  );
  return value;
}

function time(value: unknown, path: string, duration: number): number {
  check(typeof value === "number", `${path} must be a number`);
  check(value >= 0 && value <= duration, `${path} is outside the audio`);
  check(
    Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6,
    `${path} has more than three decimal places`,
  );
  return value;
}

function span(
  value: Record<string, unknown>,
  path: string,
  duration: number,
): Span {
  const start = time(value["start"], `${path}.start`, duration);
  const end = time(value["end"], `${path}.end`, duration);
  check(end > start, `${path}.end must be after its start`);
  return { start, end };
}

function parseWords(
  value: unknown,
  path: string,
  bounds: Span,
  duration: number,
): (Word | null)[] {
  const items = list(value, path);
  check(items.length > 0, `${path} must not be empty`);
  let previousEnd = bounds.start;
  let last: Span | null = null;
  return items.map((item, index) => {
    if (item === null) {
      last = null;
      return null;
    }
    const at = `${path}[${index}]`;
    const source = record(item, at);
    const { start, end } = span(source, at, duration);
    check(
      start >= bounds.start && end <= bounds.end,
      `${at} is outside its entry`,
    );
    const joined = source["joined"];
    check(
      joined === undefined || joined === true,
      `${at}.joined must be true when present`,
    );
    if (joined) {
      check(
        last?.start === start && last.end === end,
        `${at} must share the interval of the previous word`,
      );
    } else {
      check(start >= previousEnd, `${at} overlaps the previous word`);
    }
    last = { start, end };
    previousEnd = end;
    const disputed = source["disputed"];
    check(
      disputed === undefined || disputed === true,
      `${at}.disputed must be true when present`,
    );
    return {
      start,
      end,
      ...(disputed && { disputed }),
      ...(joined && { joined }),
    };
  });
}

function parseEntry(value: unknown, path: string, duration: number): Entry {
  const source = record(value, path);
  const { hash, occurrence, segment, words } = source;
  check(
    typeof hash === "string" && /^[0-9a-f]{16}$/.test(hash),
    `${path}.hash must be 16 lowercase hexadecimal digits`,
  );
  check(
    typeof occurrence === "number" &&
      Number.isInteger(occurrence) &&
      occurrence >= 0,
    `${path}.occurrence must be a non-negative integer`,
  );
  const bounds = span(source, path, duration);
  const entry: Entry = { hash, occurrence, ...bounds };
  if (segment !== undefined) {
    const known = SEGMENTS.find((name) => name === segment);
    check(known !== undefined, `${path}.segment is unknown`);
    entry.segment = known;
  }
  if (words !== undefined) {
    entry.words = parseWords(words, `${path}.words`, bounds, duration);
  }
  return entry;
}

export function parseTimings(json: string): Timings {
  const parsed: unknown = JSON.parse(json);
  const source = record(parsed, "timings");
  const { version, tokenizer, normalizer } = source;
  check(version === 0, "version is not supported");
  check(tokenizer === 1, "tokenizer version is not supported");
  check(normalizer === 1, "normalizer version is not supported");
  const audio = record(source["audio"], "audio");
  const src = filled(audio["src"], "audio.src");
  const durationSec = audio["durationSec"];
  check(
    typeof durationSec === "number" && durationSec > 0,
    "audio.durationSec must be a positive number",
  );
  let previousEnd = 0;
  const timeline = list(source["timeline"], "timeline").map((item, index) => {
    const entry = parseEntry(item, `timeline[${index}]`, durationSec);
    check(
      entry.start >= previousEnd,
      `timeline[${index}] overlaps the previous entry`,
    );
    previousEnd = entry.end;
    return entry;
  });
  return {
    version,
    tokenizer,
    normalizer,
    audio: { src, durationSec },
    timeline,
  };
}

export function serializeTimings(timings: Timings): string {
  return `${JSON.stringify(timings, null, 2)}\n`;
}

export function findFragment(
  entry: Entry,
  fragments: Fragment[],
): Fragment | undefined {
  return fragments.find(
    (fragment) =>
      fragment.hash === entry.hash &&
      fragment.occurrence === entry.occurrence &&
      (entry.words === undefined ||
        entry.words.length === fragment.tokens.length),
  );
}

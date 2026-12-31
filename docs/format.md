# Timings Format Specification (ADR 0004)

This document is the single source of truth for the timings format. Changing the format
requires an ADR, an update of this document, and a test.

Status: version 0, confirmed by the owner.

## 1. Files

One JSON file (UTF-8) describes one audio version of a text. The text itself stays in the page
and is never copied into the timings file.

## 2. Structure

```typescript
interface Timings {
  version: 0;
  tokenizer: 1;
  normalizer: 1;
  audio: { src: string; durationSec: number };
  timeline: Entry[];
}

interface Entry {
  hash: string;
  occurrence: number;
  start: number;
  end: number;
  segment?: "reading" | "chanting" | "chanting-reverb";
  words?: (Word | null)[];
}

interface Word {
  start: number;
  end: number;
  disputed?: true;
  joined?: true;
}
```

- The container of the text is chosen when the player is embedded and is not part of the file.
- A fragment is a block of the container that has at least one token (see section 3).
- `hash` and `occurrence` identify the fragment (see section 3).
- `timeline` is ordered by time. A fragment voiced several times has several entries.
  An unvoiced fragment has none.
- `words[i]` belongs to the i-th token of the fragment, as returned by `core/tokenize.ts`.
  `null` marks a word that is not voiced or cannot be made out in this reading.
- Without `words`, the whole fragment is highlighted.
- `joined` marks a word that cannot be told apart from the previous one: both have the same
  interval ([ADR 0033](adr/0033-joined-words-share-an-interval.md)).

## 3. Fragment text and identity

1. Blocks come from the HTML structure. The inline elements `a`, `b`, `em`, `font`, `i`, `mark`,
   `small`, `span`, `strong`, `sub`, `sup`, `u`, and `wbr` do not break the text. Every other
   element, including `br`, ends the current block and starts a new one. Comments and the
   contents of `script`, `style`, and `template` are ignored. CSS is not consulted.
2. Tokens come from `core/tokenize.ts`.
3. To normalize a token, remove U+0300, U+0301, and soft hyphens, apply NFC, map U+0450 to `е`
   and U+045D to `и`, and lowercase. `й` and `ё` are kept.
4. `hash` is 64-bit FNV-1a over the UTF-8 bytes of the normalized tokens joined by single spaces,
   written as 16 lowercase hexadecimal digits.
5. `occurrence` is the zero-based index of the fragment among the fragments with the same hash,
   in document order.

## 4. Time

Seconds from the beginning of the audio, with at most three decimal places.

## 5. Validation

Rules that need only the file:

1. `version`, `tokenizer`, and `normalizer` have the supported values.
2. `audio.src` is not empty and `audio.durationSec` is positive.
3. `hash` is 16 lowercase hexadecimal digits; `occurrence` is a non-negative integer.
4. For every entry and word: `0 <= start < end <= audio.durationSec`.
5. Entries are ordered and do not overlap: an entry starts no earlier than the previous one ends.
6. Words lie inside their entry, are ordered, and do not overlap, except joined words. Gaps are allowed.
7. `words`, when present, is not empty.

Rules that also need the page. An entry that breaks one is not highlighted:

8. A fragment with this `hash` and `occurrence` exists.
9. The length of `words` equals the number of tokens in the fragment.

## 6. Example

The fragment `Радуйся, Невесто` is read twice. Headings have no entries.

```json
{
  "version": 0,
  "tokenizer": 1,
  "normalizer": 1,
  "audio": { "src": "kondak.mp3", "durationSec": 12.5 },
  "timeline": [
    {
      "hash": "e78d2e15f4040e25",
      "occurrence": 0,
      "start": 0.4,
      "end": 3.1,
      "segment": "reading",
      "words": [
        { "start": 0.4, "end": 1.2 },
        { "start": 1.35, "end": 3.1, "disputed": true }
      ]
    },
    { "hash": "e78d2e15f4040e25", "occurrence": 0, "start": 4, "end": 7.8 }
  ]
}
```

## 7. Out of scope

- Normalization for an aligner, such as mapping pre-reform letters (ADR 0013).
- Re-linking timings after text edits (ADR 0014).
- Neural aligner output formats (ADR 0015).

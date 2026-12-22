# 0003. Word-level granularity with a single shared tokenizer

- Status: Accepted
- Date: 2026-12-19

## Context

The owner wants highlighting per word. Fragments (lines or paragraphs) and words must be
identified identically by the labeler, the player, and any later tooling,
otherwise highlighting drifts by one or more words.

## Decision

- The unit of synchronization is a fragment (a line or paragraph) containing words.
- A word is identified by its index inside its fragment, not by an id in the markup.
- There is exactly one tokenizer, in `core/tokenize.ts`, used everywhere. Timings files record a tokenizer version.
- The tokenizer never changes the displayed text. Stress marks (combining acute/grave) stay inside the word.
  It never decomposes `й` or `ё` (no blind NFD).

## Alternatives considered

- An id per word in the markup: bloats the HTML and breaks on edits.
- Fragment-level highlighting only: does not meet the owner's requirement.

## Consequences

Any change to tokenization changes word indices and is therefore a breaking change of the timings
format, requiring a tokenizer version bump and an ADR.

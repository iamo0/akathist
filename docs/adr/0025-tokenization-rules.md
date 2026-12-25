# 0025. Tokenization rules

- Status: Accepted
- Date: 2026-12-25

## Context

ADR 0003 requires a single tokenizer but does not say where a word begins and ends.
Word indices are part of the timings contract, so the rules must be explicit.

## Decision

- A word starts with a letter or a digit and continues with letters, digits, and combining marks.
- A hyphen (U+002D, U+2010, U+2011) or a soft hyphen (U+00AD) between such characters stays
  inside the word, so a hyphenated word is one token.
- Whitespace, punctuation, and spaced dashes are not part of any token.
- Offsets are UTF-16 code unit offsets with an exclusive end, as used by DOM ranges.

## Alternatives considered

- Splitting on hyphens: the parts of such a word are not voiced separately.

## Consequences

Stress written as a spacing character (for example U+00B4 or an apostrophe) splits a word.
Such text is not supported until it is met in real material.

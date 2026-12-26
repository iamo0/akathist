# 0027. Fragments are identified by a hash of their content

- Status: Accepted
- Date: 2026-12-26

## Context

Real pages (azbyka.ru, pravoslavie.ru, predanie.ru) have no wrappers with ids around the parts
of a text. Position counting breaks when an image, a banner, or a paragraph is added.
Many blocks repeat (refrains) or share their first words.

## Decision

- A text block is an element matching the `blocks` selector of the timings file (usually `p, li`)
  inside the container, containing no other matching element and at least one token.
- A timeline entry names its block by `hash` and `occurrence`, the zero-based index among the
  blocks with the same hash in document order.
- The hash covers the whole block: its tokens without stress marks, lowercased, joined by spaces.
- The hash function is 64-bit FNV-1a over UTF-8, written as 16 hexadecimal digits.
  The file records the normalizer version.
- A block that is not found is not highlighted; the rest keeps working.

This supersedes ADR 0026, settles the open question of ADR 0002, and brings the hashing part of
ADR 0013 and ADR 0014 into the proof of concept. Re-linking after text edits stays out of it.

## Alternatives considered

- Position among elements: shifts when the page changes.
- A hash of the first few tokens: different blocks often start alike.
- SHA-256 through Web Crypto: asynchronous and unavailable on insecure pages.

## Consequences

Editing a word disables highlighting of that block. Adding or removing a block identical to
another shifts only the occurrences of that block. Changing the normalization or the hash
requires a new normalizer version.

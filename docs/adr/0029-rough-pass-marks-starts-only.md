# 0029. The rough pass marks fragment starts only

- Status: Accepted
- Date: 2026-12-26

## Context

In the rough pass the labeler records where fragments begin. Pauses belong to no word
(`docs/boundaries.md`), so the end of a fragment is not the start of the next one.

## Decision

One key press marks a start. Until an end is set explicitly, a fragment provisionally ends where
the next entry starts, and the last one ends with the audio. The precise pass corrects the ends.

## Alternatives considered

- Holding the key while a line sounds: gives both boundaries at once, but is more tiring and error-prone.

## Consequences

An export made after the rough pass alone is valid, but its fragments include trailing pauses.

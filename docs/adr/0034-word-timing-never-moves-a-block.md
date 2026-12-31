# 0034. Timing words never moves a block

- Status: Accepted
- Date: 2026-12-31

## Context

The labeler shrank a block to its first and last timed words. The owner found a block ending at
00:17 while the next one started at 00:28, although the rough pass had them adjacent.

## Decision

A block keeps the boundaries of the rough pass. Words stay inside them. The labeler changes only
what it is asked to change. This replaces the rule in `docs/boundaries.md` that an entry starts
with its first voiced word and ends with its last one.

## Consequences

Pauses at the edges of a block belong to it. Moving a block boundary needs its own control.

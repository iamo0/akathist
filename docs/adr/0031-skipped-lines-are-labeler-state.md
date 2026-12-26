# 0031. Skipped lines are labeler state, not part of the timings

- Status: Accepted
- Date: 2026-12-26

## Context

Pages contain blocks that are never voiced, such as inlined translations. The labeler should
keep them out of the way. The timings format already treats a block without entries as unvoiced.

## Decision

The labeler shows the HTML selector of each block, colors blocks by it, and lets the owner skip
selected blocks. Skips are saved with the labeler's local work only. The timings format does not change.

## Alternatives considered

- A selector of voiced text in the timings file: needs a format change shared with the player.

## Consequences

Importing timings into another browser does not restore the skips.

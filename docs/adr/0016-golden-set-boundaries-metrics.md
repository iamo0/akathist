# 0016. Golden set, boundary conventions, and metrics

- Status: Proposed
- Date: 2026-12-19

## Context

Neural alignment cannot be unit-tested; it needs a hand-labeled reference and agreed metrics.
Without a single boundary convention, labels drift between words and sessions.

## Decision (proposed)

- Golden set: 2-3 minutes of the hardest material, labeled by the owner with the labeler,
  with a segment type per fragment: reading, chanting, chanting with reverb.
- Boundary convention (to be written in `docs/boundaries.md`):
  - a word starts at the onset of its first sound and ends at the end of its last sound, excluding the reverb tail;
  - pauses and breaths belong to no word;
  - in slurred chanting, the boundary is placed at the nearest syllable transition and the word is flagged as disputed;
  - words not sung or not intelligible are flagged as such.
- Metrics, per segment type: share of words with boundary error under 200 ms, 95th percentile error,
  and how well the aligner's low-confidence flags predict real errors.
- Thresholds are fixed before any aligner is run.

## Alternatives considered

- Judging aligners by ear: not repeatable, cannot compare models.

## Consequences

The golden set is also a regression asset for any later aligner or normalization change.

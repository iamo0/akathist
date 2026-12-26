# 0030. The syllable-based draft of word positions is deferred

- Status: Deferred
- Date: 2026-12-26

## Context

ADR 0009 includes draft word positions by syllables in the labeler. The draft only saves manual
work and does not affect the timings format. It is likely to be inaccurate on chanting, which
the proof of concept starts with.

## Decision

The labeler is built without the draft. After the owner labels the real hard fragment, decide
whether to build it, based on how long placing word boundaries by hand took (H1).

## Alternatives considered

- Building it in step 2: effort spent before knowing whether manual labeling is too slow.

## Consequences

This postpones one item of ADR 0009. The decision is tracked as step 3a in `docs/plan.md`.

# 0006. Active state is a pure function of currentTime

- Status: Accepted
- Date: 2026-12-19

## Context

The audio can repeat a fragment, jump back to the beginning, be seeked, or resume after the page was in the background.

## Decision

- The active fragment and word are computed from `currentTime` by a pure function over the timeline
  (binary search), never by stepping forward from the previous state.
- While playing, state is refreshed with `requestAnimationFrame`; it is also refreshed on `seeked`,
  `timeupdate`, and `visibilitychange`.

## Alternatives considered

- Incremental "next cue" stepping: breaks on repeats, seeks and background returns.

## Consequences

Repeats and returns need no special cases. The lookup function is trivially unit-testable with an injected clock.

# 0007. Scroll behavior and the "jump to current passage" button

- Status: Accepted
- Date: 2026-12-19

## Context

Audio keeps playing in the background on mobile and desktop. Returning to the page must not
yank the reader away from where they are.

## Decision

- While the user has not scrolled manually, the player follows the active fragment (proposed default; adjust if needed).
- Any manual scroll turns following off.
- When the active fragment is outside the viewport (IntersectionObserver), a "jump to current passage" button is shown.
  Clicking it scrolls to the fragment and turns following back on.
- Returning from the background never changes the scroll position.

## Alternatives considered

- Always auto-scrolling: disorienting after returning from the background.

## Consequences

The scroll behavior is a small state machine kept free of DOM access so it can be unit-tested.

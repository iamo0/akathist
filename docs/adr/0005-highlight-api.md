# 0005. Highlight with the CSS Custom Highlight API

- Status: Accepted
- Date: 2026-12-19

## Context

Highlighting must not alter the text DOM (SEO, CMS compatibility, inherited styling),
and must be cheap enough to update per word.

## Decision

- Word highlighting uses `CSS.highlights` with `Range` objects and `::highlight()` styles.
- Colors come from CSS variables of the host page.
- If the API is unavailable, the player falls back to highlighting the whole active fragment with a class.

## Alternatives considered

- Wrapping every word in a `<span>`: mutates and bloats the DOM.
- Canvas or overlay positioning: complex and fragile on reflow.

## Consequences

`::highlight()` supports only a limited set of CSS properties (color, background-color, text decoration and a few more).
Browser tests must run in a real browser (Chromium via Playwright); jsdom does not implement the API.

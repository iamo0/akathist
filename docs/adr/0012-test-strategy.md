# 0012. Test strategy

- Status: Accepted
- Date: 2026-12-19

## Context

The main risks are at the seams: labeler-to-player data, tokenization agreement, and browser behavior.
Some behavior (phone background playback, perceived sync accuracy) cannot be automated.

## Decision

Three automated levels plus a manual checklist:

1. Unit tests of pure logic: tokenizer, timeline lookup (repeats, returns, unvoiced parts), labeler commands, undo/redo,
   validation, serialization, scroll state machine, syllable draft.
2. Integration tests without a browser: the labeler's export is parsed and used by the player's lookup (round trip);
   the labeler and the player agree on the number and order of words for the real text.
3. Browser integration tests (Playwright, Chromium): after seeking to time t, `CSS.highlights` holds the expected ranges;
   repeats; headings not highlighted; the button appears when the active fragment is off screen; scroll position is stable
   after hide/show; a labeler keystroke scenario produces the expected export.
4. Manual checklist on a real phone.

Conventions:

- Time and audio are injected, so almost no test waits for real playback.
- Browser tests use short synthetic audio, never the real recordings.
- Each app starts with one failing end-to-end test (walking skeleton), then unit tests are added inside-out.
- Alignment quality is evaluated with metrics on the golden set (ADR 0016), not with pass/fail tests.

## Alternatives considered

- Unit tests only: would not catch tokenizer drift or the Highlight API behavior.

## Consequences

Pure functions are kept free of DOM access; the DOM layer stays thin.

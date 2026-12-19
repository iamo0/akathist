# Plan

A living document: the order of work and its status. Decisions and their reasons live in `docs/adr/`;
this file links to them instead of repeating them. Tick a box when the step's "Done when" is met.

Current phase: proof of concept ([ADR 0009](adr/0009-poc-scope-and-hypotheses.md)).

Hypotheses the PoC must answer:
- H1: a person can label the hard material (Church Slavonic, chanting with reverb mixed with reading) in acceptable time and accuracy.
- H2: word highlighting holds up on that labeling, including repeats and unvoiced parts.
- H3: the mobile scenario works (background playback, return without a scroll jump, the "jump to current passage" button).

## Done so far

- [x] Concept, markup approach, and client behavior discussed and recorded (ADR 0001-0016, `AGENTS.md`).

## PoC steps

Every step starts with failing tests (TDD, [ADR 0012](adr/0012-test-strategy.md)). Before writing code for a step,
the list of test names is agreed with the owner.

### [ ] Step 0. Checks and scaffold

Step 0 has two parts, done in this order.

#### [ ] Step 0a. Linting, formatting, type checks ([ADR 0017](adr/0017-linting-formatting-type-checking.md))
- Minimal `package.json`, `tsconfig.json` (strict), `biome.json`, and the `bun run check` command
  (format check + lint + `tsc --noEmit`).
- Acceptance checks, each shown red before it is green (a deliberately broken sample must fail):
  - `check` passes on a clean tree;
  - `check` fails on a type error;
  - `check` fails on a lint violation;
  - `check` fails on a formatting violation;
  - `check` fails when `labeler/` imports `player/`;
  - `check` fails when `player/` imports `labeler/`.
- Style settings (indentation, line width, quotes, semicolons, trailing commas, import sorting) are confirmed by the owner before `biome.json` is written.
- Done when: the checks above behave as listed and the command is recorded in `AGENTS.md`.

#### [ ] Step 0b. Scaffold
- `bunfig.toml`, `playwright.config.ts`, layout from [ADR 0011](adr/0011-repository-layout.md).
- Synthetic test audio generator (10-20 s with known boundaries) in `core/`.
- One empty test of each kind: unit, contract, browser.
- Done when: one `bun run test` runs `check` and all three kinds of tests green, Playwright under Node works next to bun
  ([ADR 0010](adr/0010-tooling.md)), and the exact commands are written into `AGENTS.md`.

### [ ] Step 1. Format and tokenizer (`core/`)
- Tests: tokenization (words, `й`/`ё` intact, hyphens, punctuation, stress marks inside words, displayed text unchanged);
  timings parse/serialize; schema validation (order, bounds, duration, repeated fragments in the timeline, unvoiced fragments, negative cases inline).
- Write `docs/format.md` (confirms [ADR 0004](adr/0004-timings-format.md)) and `docs/boundaries.md` ([ADR 0016](adr/0016-golden-set-boundaries-metrics.md)).
- No normalization or hashes in the PoC ([ADR 0013](adr/0013-normalization-and-hashes.md)).
- Done when: format v0 is documented, confirmed by the owner, and covered by tests.

### [ ] Step 2. Labeler core (no UI)
- Walking skeleton (red first): key presses at given times produce the expected export, using the injected clock.
- Then: model, commands (set / move / delete a boundary), undo/redo, validation, segment types, "disputed" flag.
  The syllable-based draft of word positions comes last; it is separable.
- Done when: the skeleton and unit tests pass on the fake clock.

### [ ] Step 3. Labeler shell
- One HTML page: load audio and text, keys, rough pass (mark line starts), precise pass (looped line, slowed playback,
  per-word boundaries), simple waveform without zoom, autosave, JSON import/export.
- Browser tests: a keystroke scenario on synthetic audio yields the expected JSON; reload restores the work.
- Needs from the owner: text and audio of the hard fragment (2-3 minutes) and agreement on `docs/boundaries.md`.
  Labeling the golden set then runs in parallel with the next steps.
- Done when: the owner can load the real fragment and work in the tool.

### [ ] Step 4. Player core (no UI)
- Walking skeleton (red first): text + timings + time 12.3 s gives the expected active word.
- Then: timeline lookup (binary search, repeats, return to the beginning, unvoiced fragments skipped, fragment boundaries)
  and the scroll state machine ([ADR 0006](adr/0006-active-state-pure-function-of-time.md), [ADR 0007](adr/0007-scroll-behavior.md)).
- Done when: all of it is covered on the injected clock.

### [ ] Step 5. Player shell
- Highlight API with a fragment-level fallback ([ADR 0005](adr/0005-highlight-api.md)), `requestAnimationFrame` loop,
  auto-follow, "jump to current passage" button, `visibilitychange`, Media Session.
- Browser tests: after seeking to t the expected ranges are in `CSS.highlights`; repeated reading; headings not highlighted;
  the button appears when the active fragment is off screen; scroll position is stable after hide/show.
- Done when: the browser tests pass on synthetic data.

### [ ] Step 6. Round-trip contract
- The labeler's export is loaded by the player and gives the expected words, on an inline sample and on the real text.
- The labeler and the player agree on the number and order of words for the real text.
- Done when: one test walks the whole path "labeling, file, highlight".

### [ ] Step 7. Phone check and verdict
- Manual checklist on a real phone: background playback, lock screen, return without a scroll jump, the button,
  and whether the highlight matches what is heard on the owner's real labeling.
- Done when: the verdict on H1-H3 and the list of changes are written down (as an ADR or a short note in `docs/`).

## After the PoC (not planned in detail)

About 80% of the effort moves to data preparation:
- golden set and metrics ([ADR 0016](adr/0016-golden-set-boundaries-metrics.md));
- normalization and hashes ([ADR 0013](adr/0013-normalization-and-hashes.md));
- comparison of aligners and the choice ([ADR 0015](adr/0015-aligner-selection.md));
- the admin tool (reviewer with confidence flags, boundary editing, export);
- content-based matching and re-linking after text edits ([ADR 0014](adr/0014-content-based-matching.md));
- embedding into a CMS and an SEO check.

## Needed from the owner

| When | What |
|------|------|
| Before step 1 is closed | Confirm `docs/format.md` (ADR 0004) and the PoC rule for matching fragments by position (ADR 0002) |
| Before step 3 is closed | Text and audio of the hard fragment; agreement on `docs/boundaries.md` |
| Before step 7 | A phone for the manual check |

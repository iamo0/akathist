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

### [x] Step 0. Checks and scaffold

Step 0 has three parts, done in this order.

#### [x] Step 0a. Linting, formatting, type checks ([ADR 0018](adr/0018-bun-builtin-lint-format-check.md))

- Minimal `package.json`, strict `tsconfig.json`, `bunfig.toml`, a pinned Bun version, and the `bun run check` command
  (`bun fmt --check`, `bun lint --type-aware --max-warnings 0`, `bun check`).
- Acceptance checks, each shown red before it is green (a deliberately broken sample must fail):
  - `check` passes on a clean tree;
  - `check` fails on a type error;
  - `check` fails on a lint violation;
  - `check` fails on a formatting violation;
  - `check` fails when `labeler/` imports `player/`;
  - `check` fails when `player/` imports `labeler/`;
  - `check` fails on a line comment and on a block comment that is not JSDoc;
  - `check` passes with a JSDoc comment and with the allowed directives (`eslint-disable`, `oxlint-disable`, `@ts-expect-error`);
  - comment-like text inside strings, regular expressions, and template literals is not reported;
  - a shebang line is not reported.
- The `local/no-comments` rule is written test-first; its test names are agreed with the owner before the code.
- Style: `bun fmt` defaults (they match the chosen style) with `printWidth = 80` and `sortImports = true`.
- The checks are automated in `quality/no-comments.test.ts` (the comment rule) and `quality/bunfig.test.ts`
  (the two forbidden imports and an allowed import of `core/`). The clean-tree, type-error, lint-violation,
  and formatting-violation checks exercise Bun itself, so they were shown once by hand and are not kept as tests.
- Done when: the checks above behave as listed and the exact commands are recorded in `AGENTS.md`. Done.

#### [x] Step 0b. Scaffold

- `bunfig.toml`, `playwright.config.ts`, layout from [ADR 0011](adr/0011-repository-layout.md).
- Synthetic test audio generator (10-20 s with known boundaries) in `core/`.
- Real tests of the generator instead of empty ones: unit (`core/synthetic-audio.test.ts`) and browser
  (`core/synthetic-audio.e2e.ts`). A contract test arrives with step 1, when there is a format to contract with.
- Done when: one `bun run test` runs `check`, product tests, quality tests, and browser tests green; Playwright works under Node next to Bun
  ([ADR 0010](adr/0010-tooling.md)); and the exact commands are written into `AGENTS.md`.

#### [x] Step 0c. Additional quality gates ([ADR 0022](adr/0022-quality-gates-and-external-cli-tools.md))

- `bun run check` runs formatting, linting, type checking, import-cycle rules, Betterleaks, Lychee,
  Typos, agnix (`AGENTS.md --strict`), and Knip. `bun run test:unit` verifies the coverage threshold.
- Gate behavior is covered by targeted RED/GREEN quality tests:
  Knip (`quality/knip.test.ts`), import cycles and coverage threshold (`quality/bunfig.test.ts`),
  secrets (`quality/betterleaks.test.ts`), broken links (`quality/lychee.test.ts`),
  spelling (`quality/typos.test.ts`), the pre-commit hook (`quality/git-hook.test.ts`),
  comment-rule behavior (`quality/no-comments.test.ts`),
  and pinned tool versions (`quality/mise.test.ts`).
- Product tests and quality-tool tests are separate suites: `bun run test:unit` measures product coverage;
  `bun run test:quality` verifies tooling and infrastructure without contributing to that coverage
  ([ADR 0024](adr/0024-separate-product-and-quality-tests.md)).
- External CLI versions are pinned in `.mise.toml`; Bun is pinned in `.bun-version`.
- `bun run audit` is a separate manual check after adding or updating dependencies, as specified by
  [ADR 0023](adr/0023-dependency-audit-outside-check.md). It is not part of `bun run check`.
- The local pre-commit hook runs `bun run check`. Enable it with `git config core.hooksPath .githooks`.
  CI enforcement is deferred to the CI design.
- Commands and local setup instructions are recorded in `AGENTS.md`.

### [x] Step 1. Format and tokenizer (`core/`)

- Tests: tokenization (words, `й`/`ё` intact, hyphens, punctuation, stress marks inside words, displayed text unchanged);
  timings parse/serialize; schema validation (order, bounds, duration, repeated fragments in the timeline, unvoiced fragments, negative cases inline).
- Write `docs/format.md` (confirms [ADR 0004](adr/0004-timings-format.md)) and `docs/boundaries.md` ([ADR 0016](adr/0016-golden-set-boundaries-metrics.md)).
- Fragments are matched by a content hash ([ADR 0027](adr/0027-content-hash-anchors.md)); block boundaries follow HTML structure ([ADR 0028](adr/0028-blocks-from-html-structure.md)).
  Tests: normalization, hash, block lookup on a page.
- Done when: format v0 is documented, confirmed by the owner, and covered by tests.

### [x] Step 2. Labeler core (no UI)

- Walking skeleton (red first): key presses at given times produce the expected export, using the injected clock.
- Then: model, commands (set / move / delete a boundary), undo/redo, validation, segment types, "disputed" flag.
  The syllable-based draft of word positions is deferred
  ([ADR 0030](adr/0030-defer-syllable-draft.md), step 3a).
- Done when: the skeleton and unit tests pass on the fake clock.

### [ ] Step 3. Labeler shell

- One HTML page: load audio and text, keys, rough pass (mark line starts), precise pass (looped line, slowed playback,
  per-word boundaries), simple waveform without zoom, JSON import/export
  (no autosave, [ADR 0032](adr/0032-labeler-keeps-no-local-state.md)).
- Browser tests: a keystroke scenario on synthetic audio yields the expected JSON; reload starts a fresh session.
- Needs from the owner: text and audio of the hard fragment (2-3 minutes) and agreement on `docs/boundaries.md`.
  Labeling the golden set then runs in parallel with the next steps.
- Done when: the owner can load the real fragment and work in the tool.

### [ ] Step 3a. Decide on the syllable draft ([ADR 0030](adr/0030-defer-syllable-draft.md))

- The owner labels the real hard fragment and notes how long the word boundaries took.
- Done when: a new ADR accepts or rejects the draft; if accepted, the plan has a step for it.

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

## Backlog (not scheduled)

- Block boundary controls in precise mode: a separate `Block start` / `Block end` group, with the
  neighbouring audio audible past the edges. Needed when a rough mark was placed late or early
  ([ADR 0034](adr/0034-word-timing-never-moves-a-block.md)).

## After the PoC (not planned in detail)

About 80% of the effort moves to data preparation:

- golden set and metrics ([ADR 0016](adr/0016-golden-set-boundaries-metrics.md));
- normalization for the aligner ([ADR 0013](adr/0013-normalization-and-hashes.md));
- comparison of aligners and the choice ([ADR 0015](adr/0015-aligner-selection.md));
- the admin tool (reviewer with confidence flags, boundary editing, export);
- re-linking after text edits ([ADR 0014](adr/0014-content-based-matching.md));
- embedding into a CMS and an SEO check.

## Needed from the owner

| When                    | What                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Before step 1 is closed | Confirm `docs/format.md` (ADR 0004) and the hash rule for matching fragments (ADR 0027)                                          |
| Before step 3 is closed | Text and audio of the hard fragment; agreement on `docs/boundaries.md`                                                           |
| Before step 7           | A phone for the manual check                                                                                                     |
| After step 3            | Decide whether skipped fragments should be persisted in JSON; if so, define how they are identified when the source text changes |

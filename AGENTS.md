# AGENTS.md

## Project

Synchronized text highlighting for audio: an HTML + JS client highlights the words of a text
(for example, an akathist) in step with an audio recording. The text is Church Slavonic
(civil script, with stress marks) or Russian; the audio mixes reading and chanting, sometimes
with heavy reverb. One text can have several audio versions.

Current phase: proof of concept (see ADR 0009). The step-by-step plan and its status are in
`docs/plan.md`; keep it up to date as steps are completed.
A parent step is ticked when all its substeps are done.

## Session startup

The repository, not conversation history, is the source of truth for project state.

Before proposing the next task or changing anything:

1. Run `git status --short --branch` and
   `git log -5 --oneline --decorate`. Report the current branch,
   uncommitted changes, and unexpected repository state.

2. Read `docs/plan.md` from the current checkout.
   Checkboxes live in the step headings. A parent step is only a
   grouping: select the first unchecked leaf step.

3. Read the entire selected step, including prerequisites, tests,
   and "Done when" criteria. Read all ADRs it references.

4. Verify the available project scripts in `package.json`.
   Run `bun run check` and `bun run test:unit` when available.
   Report failures and unavailable commands explicitly.
   A checked box is a claim, not proof. Inspect source files and
   tests where needed to investigate discrepancies.

5. Run `git status --short` again after verification to identify
   changes caused by checks or tests. Report them; do not commit
   or delete them without asking.

6. Report:
   - Current phase and completed steps.
   - Current branch and working tree state.
   - The next incomplete leaf step and its "Done when".
   - Whether the step requires input or approval from the owner.
   - Check/test results.
   - Discrepancies and unverified assumptions.

The owner's current instruction overrides the plan order.
Do not silently resolve discrepancies between the plan and
implementation. Report the evidence and let the owner decide.

At the start of a new task, propose the next step and wait for
confirmation unless the owner has already explicitly instructed
you to proceed.

Never claim to have read a file, run a command, or verified a
condition without actually doing it. If repository access or
execution is unavailable, state the limitation explicitly.

## Language

- Conversation with the owner: Russian.
- Everything in the repository is in English: identifiers, commit messages,
  test names, error messages, docs, ADRs, and this file.
- Content under test (liturgical text, sample data) stays in its original language.

## Workflow

- Strict TDD: a failing test first, then the minimal code that makes it pass.
- Before starting a feature, propose the list of test names for approval. Write code only after approval.
- Start with one end-to-end "walking skeleton" test per app, then go inside-out with unit tests (ADR 0012).
- Minimal is not sloppy: the PoC contains only what ADR 0009 lists, but it is tested and readable.
- Do not override decisions already agreed with the owner (folder names, structure, formats).
  Change them through discussion and a new ADR.
- When something is ambiguous, ask one clarifying question. Propose, do not impose.
- Record every significant decision as an ADR.

## Stack and commands

- bun + TypeScript. Prefer code that also runs under Node.js.
- Bun's built-in tooling (ADR 0018): `bun fmt` for formatting, `bun lint --type-aware` for linting, `bun check` for types.
  Knip (ADR 0022) finds unused files, exports, and dependencies. One command runs all of them:
  `bun run check`. The Bun version is pinned.
- Product tests: `bun run test:unit` runs unit and contract tests for application code and enforces the coverage threshold.
- Quality tests: `bun run test:quality` runs tests for quality tooling, gate configurations, and repository infrastructure. They do not contribute to product coverage.
- Playwright runs browser tests (`*.e2e.ts`) under Node.js (ADR 0010); the `playwright` binary is the project's own. Run them with `bun run test:e2e`.
- `bun run test` runs `check`, product tests, quality tests, and browser tests in that order.
- Run `bun run audit` (needs network) after adding or updating a dependency (ADR 0023).
- Browser tests need Chromium once per machine: `npx playwright install chromium`.

## Repository layout (ADR 0011, ADR 0020)

```text
docs/            documentation; docs/adr/ holds the ADRs
core/            code shared by both apps (tokenizer, timings format, lookup, clock, test audio)
labeler/         labeling tool (admin side)
player/          embeddable client
quality/         local lint plugin, gate configurations (Knip), and their tests
```

- Product tests live next to the code they test: `x.ts` + `x.test.ts`; browser tests are `x.e2e.ts`.
- Quality-tool and infrastructure tests live in `quality/` next to the tooling or gate configuration they verify. They run separately from product tests.
- Test data is inline in the tests. There are no `fixtures/` or `utils/` directories.
  A helper lives next to what it serves; a shared helper is a normal module in `core/` with its own tests.
- `labeler/` and `player/` never import each other. Shared code goes into `core/`.
- Gate configurations are passed to their tools with `--config quality/<file>`. Files that tools read from the root
  (`package.json`, `bunfig.toml`, `tsconfig.json`, `playwright.config.ts`, and so on) stay in the root.

## Testing rules (ADR 0012)

- Prefer targeted product tests that mirror modules: the test for `x.ts` is `x.test.ts` next to it.
- Tests for quality tooling and infrastructure belong in `quality/` and run through `bun run test:quality`, not `bun run test:unit`.
- A test that spans several product modules is an exception and is named after what it integrates.
- A gate's configuration is tested by a test named after it, for example `quality/knip.json` and `quality/knip.test.ts`:
  the test runs the tool on a broken sample (it must fail) and on a clean one (it must pass).
- Never wait for real time in tests. Time is injected through the `Clock` interface in `core/`.
- Browser tests use synthetic audio generated by `core/synthetic-audio.ts`, never the real recordings.
- Phone behavior (background playback, lock screen, scroll) is covered by a manual checklist.

## Quality gates

- Run `bun run check` before reporting a task as done. A failing check means the task is not done.
- Never bypass the gates: no `--no-verify`, no disabled rules, no new ignore directives or baselines of known
  violations, and no lowered thresholds to make a check pass. Fix the cause or ask.
- Do not change gate configuration (lint, format, and coverage settings in `bunfig.toml`, the git hook, CI workflows)
  as part of a feature change. Such changes go through discussion and an ADR.
- The set of gates and their rationale live in ADR 0022, not here.

## Invariants

- `docs/format.md` is the single source of truth for the timings format. Changing the format
  requires an ADR, a doc update, and a test.
- There is exactly one tokenizer (`core/tokenize.ts`); every part of the system uses it (ADR 0003).
- No comments in code. Express intent with names, types, and tests; put reasons in ADRs and `docs/`.
  Only JSDoc comments (`/** ... */`) and the tool directives `eslint-disable`, `oxlint-disable`, and
  `@ts-expect-error` are allowed; every other comment is banned.
  The rule is enforced by the local lint rule `local/no-comments` (ADR 0018).
- Never alter the displayed text. Stress marks stay inside words. Never decompose `й` or `ё`.
- Never mutate the DOM of the text; highlighting uses the CSS Custom Highlight API (ADR 0005).
- The active fragment and word are a pure function of `currentTime` (ADR 0006).

## Out of scope for now

- Text normalization and fragment hashes (ADR 0013), content-based fragment matching (ADR 0014),
  neural aligner selection (ADR 0015), CMS integration, SEO checks.
- Click-to-seek, live switching of audio versions, playback speed control in the player (ADR 0008).
- No new dependencies without discussion.

## ADRs

ADRs live in `docs/adr/`, numbered `NNNN-short-title.md`. Accepted ADRs are never rewritten;
they are replaced by a new ADR that references the old one. See `docs/adr/README.md`.

## Local Setup

To enable the pre-commit hook, run:

```bash
git config core.hooksPath .githooks
```

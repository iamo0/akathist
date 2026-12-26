# Akathist: synchronized text highlighting for audio

**Akathist** is an HTML + JavaScript client that highlights words of a text
(e.g., an akathist) in sync with an audio recording. The project targets
Church Slavonic (civil script, with accents) or Russian texts, and audio where
reading and singing are mixed, sometimes with heavy reverb.

> **Status:** proof of concept (see
> [ADR 0009](docs/adr/0009-poc-scope-and-hypotheses.md)). The project is at an
> early stage of development; the current goal is to validate key hypotheses,
> not to ship a production-ready product.

## Key features (within the PoC)

- **Word-level highlighting:** text and audio are synchronized at the level of
  individual words.
- **Complex content support:** Church Slavonic, singing with reverb, repeated
  and unvoiced fragments.
- **Multiple audio versions:** the same text can be linked to several audio
  recordings.
- **Mobile scenario:** background playback and a "jump to current fragment"
  button.
- **Simple storage format:** page text stays plain HTML, while alignments
  (timings) live in a separate file.

## Tech stack

- **Runtime:** [Bun](https://bun.sh/)
- **Language:** TypeScript
- **Testing:** Playwright (E2E), built-in Bun test runner (unit tests)
- **Linting & formatting:** built-in Bun tools (`bun fmt`, `bun lint`,
  `bun check`)
- **Quality checks:** Betterleaks, Lychee, Typos, agnix, and Knip

## Repository layout

- `core/` — platform-independent application logic.
- `docs/` — project documentation, design decisions, and development guidance.
- `quality/` — configuration and tests for repository quality tooling.
- `AGENTS.md` — guide for AI agents and contributors describing the workflow,
  standards and current state.

## Getting started

### Prerequisites

- [Bun](https://bun.sh/) installed (version pinned in `.bun-version`).
- [mise](https://mise.jdx.dev/) installed (manages cross-platform CLI tools like `lychee`, `typos`, `betterleaks`, and `agnix`).

### Install

```bash
git clone https://github.com/iamo0/akathist.git
cd akathist
bun install
bunx playwright install chromium
```

### Run checks and tests

```bash
# Full suite: checks, unit tests, quality tests, and E2E tests
bun run test

# Formatting, linting, type checks, and repository checks
bun run check

# Unit tests
bun run test:unit

# Quality tooling tests
bun run test:quality

# E2E tests (Playwright)
bun run test:e2e
```

## Roadmap

The project follows a plan described in [`docs/plan.md`](docs/plan.md). Within
the proof of concept the following hypotheses are being validated:

- **H1:** a human can annotate complex material (Church Slavonic, singing with
  reverb) in an acceptable time and with sufficient accuracy.
- **H2:** word-level highlighting works correctly on such annotations,
  including repeats and unvoiced parts.
- **H3:** the mobile scenario works (background playback, return without
  scroll jumps, "jump to current fragment" button).

## Contributing

The project follows a strict methodology:

- **TDD (Test-Driven Development):** write a failing test first, then the
  minimal code to make it pass.
- **ADR:** every significant decision is recorded as an Architecture Decision
  Record in `docs/adr/`.
- **Language:** all documentation, identifiers and commit messages in the
  repository are in English.

Before starting work, please read `AGENTS.md` and `docs/plan.md`.

## License

The source code in this repository is licensed under the
[MIT License](LICENSE).

### External audio resources

This project does not include audio recordings. Audio files are expected to be
provided externally by the user (e.g., from a separate storage or a local
library). Such external audio is **not** covered by the license of this
repository, and users are responsible for ensuring they have the right to use
any audio they link to or load into the application.

The synthetic audio used in tests is generated at runtime from the test code
and is not distributed as part of this repository.

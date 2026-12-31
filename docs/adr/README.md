# Architecture Decision Records

One file per decision: `NNNN-short-title.md`.

## Statuses

- **Proposed**: written down, awaiting the owner's confirmation.
- **Accepted**: agreed. Not rewritten afterwards; replaced by a new ADR if the decision changes.
- **Deferred**: consciously postponed; kept so it is not forgotten.
- **Open**: a question that must be decided later, with the criteria for deciding.
- **Superseded by NNNN**: replaced.

## Template

```
# NNNN. Title

- Status: ...
- Date: YYYY-MM-DD

## Context
## Decision
## Alternatives considered
## Consequences
```

## Index

| ADR  | Title                                                                | Status             |
| ---- | -------------------------------------------------------------------- | ------------------ |
| 0001 | Record decisions as ADRs                                             | Accepted           |
| 0002 | Page text stays plain HTML; anchors live in the timings file         | Accepted           |
| 0003 | Word-level granularity with a single shared tokenizer                | Accepted           |
| 0004 | Timings format: one file per audio version, words per timeline entry | Accepted           |
| 0005 | Highlight with the CSS Custom Highlight API                          | Accepted           |
| 0006 | Active state is a pure function of currentTime                       | Accepted           |
| 0007 | Scroll behavior and the "jump to current passage" button             | Accepted           |
| 0008 | Player scope exclusions                                              | Accepted           |
| 0009 | Proof of concept scope and hypotheses                                | Accepted           |
| 0010 | Tooling: bun, TypeScript, Playwright                                 | Accepted           |
| 0011 | Repository layout                                                    | Accepted           |
| 0012 | Test strategy                                                        | Accepted           |
| 0013 | Text normalization and fragment hashes                               | Deferred           |
| 0014 | Content-based fragment matching and re-linking after edits           | Proposed           |
| 0015 | Choice of the forced-alignment model                                 | Open               |
| 0016 | Golden set, boundary conventions, and metrics                        | Accepted           |
| 0017 | Linting, formatting, and type checking (Biome)                       | Superseded by 0018 |
| 0018 | Bun's built-in linter, formatter, and type checker                   | Accepted           |
| 0019 | Additional quality gates                                             | Superseded by 0022 |
| 0020 | Quality tooling lives in `quality/`                                  | Accepted           |
| 0021 | Unit coverage and browser test separation                            | Accepted           |
| 0022 | Quality gates and external CLI tools                                 | Accepted           |
| 0023 | Dependency audit runs outside check                                  | Accepted           |
| 0024 | Separate product tests from quality-tool tests                       | Accepted           |
| 0025 | Tokenization rules                                                   | Accepted           |
| 0026 | Fragment anchors: optional sections and child position               | Superseded by 0027 |
| 0027 | Fragments are identified by a hash of their content                  | Accepted           |
| 0028 | Text blocks come from the HTML structure                             | Accepted           |
| 0029 | The rough pass marks fragment starts only                            | Accepted           |
| 0030 | Syllable-based draft of word positions is deferred                   | Deferred           |
| 0031 | Skipped lines are labeler state, not part of the timings             | Accepted           |
| 0032 | The labeler keeps no local state between reloads                     | Accepted           |
| 0033 | Joined words share one interval                                      | Accepted           |
| 0034 | Timing words never moves a block                                     | Accepted           |
| 0035 | The labeler gets no syllable-based draft                             | Accepted           |

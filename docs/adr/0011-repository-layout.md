# 0011. Repository layout

- Status: Accepted (file locations amended by 0020)
- Date: 2026-12-19

## Context

The owner wants tests next to the code, no `fixtures/` directory, and a clear separation of the applications
(admin and client) from small shared pieces.

## Decision

```
docs/        documentation, docs/adr/
core/        shared code: tokenize, timings, lookup, clock, synthetic-audio (each with its test)
labeler/     labeling tool (admin side)
player/      embeddable client
```

- Tests live next to the code: `x.ts` + `x.test.ts`; browser tests `x.e2e.ts`.
- Test data is inline. No `fixtures/` or `utils/` directories; helpers live next to what they serve.
- `labeler/` and `player/` do not import each other.

## Alternatives considered

- A flat `src/` with every module on one level: mixes applications with utilities; rejected by the owner.
- A `fixtures/` directory: rejected by the owner in favor of inline data.

## Consequences

The synthetic audio generator is a test utility that sits in `core/` because both apps' browser tests use it.
It can move if it gets in the way.

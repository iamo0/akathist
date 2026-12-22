# 0010. Tooling: bun, TypeScript, Playwright

- Status: Accepted
- Date: 2026-12-19

## Context

The owner prefers bun, with TypeScript and a test runner out of the box; code that also runs under Node.js is fine.

## Decision

- bun + TypeScript; unit and contract tests with `bun test` (`*.test.ts`).
- Browser tests with Playwright (`*.e2e.ts`), launched under Node.js, because Playwright officially targets Node.
- `bun test` must not pick up the browser tests; the suffixes keep them apart.
- Step 0 verifies this setup with one empty test of each kind.

## Alternatives considered

- vitest as the runner: not needed since bun covers it.
- Running Playwright under bun: reported to be unreliable; to be re-checked in step 0.

## Consequences

Two test commands behind one `bun run test`. Exact commands are recorded in `AGENTS.md` after step 0.

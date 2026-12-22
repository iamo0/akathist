# 0017. Linting, formatting, and type checking

- Status: Accepted
- Date: 2026-12-19

## Context

Linting and formatting rules are easier to introduce before the first code than after.
bun runs TypeScript but does not type-check it, so type errors would otherwise go unnoticed.
The owner prefers few dependencies.

## Decision

- Biome is the single tool for linting and formatting (one dependency, one config file).
- Type checking is a separate `tsc --noEmit` with strict TypeScript settings.
- One command, `bun run check`, runs formatting check, lint, and type check; it becomes part of `bun run test` and CI.
- The rule "`labeler/` and `player/` never import each other" (ADR 0011) is enforced automatically:
  with a Biome restricted-imports rule if it can express the needed path restriction (to be verified),
  otherwise with a small architecture test in `bun test` that reads the imports.
- Style settings (indentation, line width, quotes, semicolons, trailing commas, import sorting) are listed in `biome.json`
  and were chosen by the owner.

## Alternatives considered

- oxlint (+ tsgolint) and oxfmt: type-aware linting became stable in July 2026 and `--type-check` could replace `tsc`,
  but the formatter was still in beta (0.x) at the time of this decision, and it means more packages and configs.
- ESLint + typescript-eslint + Prettier: the broadest rule coverage, but several dependencies and configs.

## Consequences

- Biome's type-aware lint coverage is narrower than typescript-eslint's; rules such as "no floating promises" may be
  weaker or missing, so the test suite and review must cover async mistakes.
- Revisit the choice when oxfmt reaches a stable release.

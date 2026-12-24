# 0018. Bun's built-in linter, formatter, and type checker

- Status: Accepted (plugin location amended by 0020)
- Date: 2026-12-19
- Supersedes: 0017

## Context

The owner wants comments banned in code. Biome (ADR 0017) cannot do this: it has no such rule, and its GritQL plugins
cannot see comments (verified with Biome 2.6.11).
Bun 1.5 ships a linter (`bun lint`), a formatter (`bun fmt`), and a type checker (`bun check`), which were tested for this project
on Bun 1.5.0:

- `bun lint` has over a thousand rules, supports ESLint-style local plugins, and has a type-aware mode (`--type-aware`).
- A local rule can report every comment through `sourceCode.getAllComments()`.
- `no-restricted-imports` with `patterns` can be applied per directory through `[[lint.overrides]]`.
- `bun fmt` produces Prettier-compatible output, and its defaults (line width 80, 2-space indent, double quotes,
  semicolons, trailing commas) match the project's chosen style; `sortImports` is a single option.
- `bun check` reports TypeScript errors.
  No extra dependency is needed, and Bun is already the project's runtime (ADR 0010).

## Decision

- Formatting: `bun fmt`, configured in `bunfig.toml` (`printWidth = 80`, `sortImports = true`, other options at their defaults).
- Linting: `bun lint --type-aware --max-warnings 0`, so warnings also fail the check.
- Type checking: `bun check`, with a strict `tsconfig.json`.
- One command, `bun run check`, runs `bun fmt --check`, the lint, and the type check. It becomes part of `bun run test` and CI.
- Comments are banned by a local lint rule `local/no-comments` (a plugin of about twenty lines, loaded from `bunfig.toml`).
  It reports line comments and block comments. JSDoc comments (`/** ... */`) are allowed (owner's decision).
  Comment-like text inside strings, regular expressions, and template literals is not reported.
  Other allowed exceptions are tool directives only: `eslint-disable`, `oxlint-disable`, `@ts-expect-error`.
  A shebang line is not reported. The rule is developed test-first; its test names are agreed before it is written.
- The rule "`labeler/` and `player/` never import each other" (ADR 0011) is enforced with `no-restricted-imports` and the patterns
  `**/player` and `**/player/**` in `labeler/**` (and the reverse in `player/**`) through `[[lint.overrides]]`.
  Verified: static imports, bare directory imports, re-exports, and the reverse direction are reported; imports from `core/`
  and from the same app are not. It matches the text of the import specifier, so path aliases that hide the directory name
  must not be used for the apps.
- The Bun version is pinned exactly, because lint and format behavior can change between versions.
- Location of the plugin: `lint/no-comments.ts` with its test next to it (confirmed by the owner; Bun loads a TypeScript plugin file).

## Alternatives considered

- Biome (ADR 0017): single tool, but cannot ban comments.
- oxlint with oxfmt: the formatter was still in beta (0.x) at the time of this decision, and it means more packages and configs.
- ESLint with typescript-eslint and Prettier: broadest coverage, but several dependencies and configs.
- A separate comment-checking script built on a parser: rejected by the owner.

## Consequences

- The tooling is young. The checks above were verified only for the scenarios this project needs, so the pinned version
  must be upgraded deliberately and `bun run check` re-run.
- Apart from JSDoc, a comment explaining something must be replaced by a better name, a test, or a document.
- Adding another allowed directive requires changing this ADR through a new one.

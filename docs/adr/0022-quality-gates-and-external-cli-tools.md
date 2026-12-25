# 0022. Quality gates and external CLI tools

- Status: Accepted
- Date: 2026-12-25

## Context

This ADR replaces ADR 0019. That ADR rejected mise, but betterleaks and agnix failed to install through npm on
macOS ARM, and lychee and typos have no npm wrappers. The rest of its decisions are carried over.

ADR 0018 fixed the linter, formatter, and type checker.
The catalog `mokevnin/dev-quality-gates` (an opinionated list of one tool per job, where a check must fail the build)
was reviewed, and the entries that fit this project were selected: Bun and TypeScript, a single package,
a browser client and an admin tool, and a lot of Markdown.
Hosting is assumed to be GitHub; the CI design is not decided yet.

## Decision

### Adopted now

- External CLI tools: mise pins and installs betterleaks, lychee, typos, and agnix (`.mise.toml`).
  Bun stays pinned in `.bun-version`; mise does not manage it.
- Unused files, exports, and dependencies: Knip, configured in `quality/knip.json` (ADR 0020).
- Import cycles: the `import/no-cycle` and `import/no-self-import` rules of `bun lint`; no separate tool.
- Dependency vulnerabilities: `bun audit` (with `--audit-level` and `--production`).
- Test coverage: `bun test --coverage` with `coverageThreshold` in `bunfig.toml`.
- Secrets in the repository: Betterleaks.
- Documentation: lychee (broken links) and typos (spelling).
  The liturgical sample texts are excluded from spelling checks in the typos configuration.
- Markdown formatting is done by `bun fmt` (ADR 0018); there is no second Markdown formatter.
- Agent instructions: agnix lints `AGENTS.md`, run with `--strict` so that warnings fail too.
- Git hook: a plain git hook that runs `bun run check`; no hook framework.

### Adopted when the subject appears

- axe-core through `@axe-core/playwright` in the browser tests of the player (step 5).
- size-limit as a size budget for the player script, once the first bundle exists.
- Stylelint, once there is a meaningful amount of CSS.
- jactionlint and Renovate, if GitHub hosting and Actions are confirmed.
- commitlint, only if Conventional Commits is adopted.
- rumdl as a Markdown structure linter (`rumdl check` only, never `rumdl fmt`), if the documentation grows
  or structural mistakes start to appear.

### Not adopted

syncpack (one package), publint and arethetypeswrong (no npm library is published), dependency-cruiser (cycles and
the `labeler`/`player` boundary are covered by lint rules), ast-grep (the local lint plugin is enough),
hk (heavier than a plain hook), diff-cover (needs Python), jsx-a11y (no JSX), and the container, infrastructure,
database, and API tools. Mutation testing of the pure logic is noted as a possible later addition and is not evaluated.

### How the gates are enforced

- Enforcement is mechanical and does not depend on an agent reading `AGENTS.md`: a git hook locally and CI later;
  on GitHub, branch protection can require the CI checks for merging.
- `bun run check` is the single entry point. The hook and, later, CI call the same command, so the CI design does not change what is checked.
- Which gates run in the hook and which only in CI (for example audit, links, secrets, coverage) is decided together with the CI design.
- `AGENTS.md` tells agents to run the check before finishing and forbids bypassing the gates (see "Quality gates" there).

## Alternatives considered

- npm-installable replacements (gitleaks, cspell, linkinator): rejected to keep the tools already chosen.
- hk (Pkl-configured hook runner), OSV-Scanner, dependency-cruiser, diff-cover: replaced by built-in Bun features
  or by a plain hook, to keep dependencies minimal.
- rumdl as a second Markdown formatter: rejected. Tried on the project's 22 Markdown files (rumdl 0.4.3):
  after `rumdl fmt`, `bun fmt --check` still failed on 3 files, so two formatters would conflict, while after `bun fmt`
  rumdl found only line-length notices (configurable) and 3 fenced code blocks without a language, which were fixed by hand.

## Consequences

- Contributors need mise installed and must run `mise install`.
- Tool versions live in `package.json` and `.mise.toml`; progress is tracked in `docs/plan.md`, not in this ADR.
- The CI-dependent parts stay open until the CI design is decided.

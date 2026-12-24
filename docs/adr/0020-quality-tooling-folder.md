# 0020. Quality tooling lives in `quality/`

- Status: Accepted
- Date: 2026-12-24
- Amends: 0011 (repository layout) and 0018 (location of the lint plugin)

## Context

The repository root was growing: ten tracked files, with eight or nine more expected from the remaining gates of step 0c
(a configuration and a test for each). Some files must stay in the root because the tools read them from there,
but the configuration of a gate can be passed to its tool explicitly.

## Decision

- `quality/` holds the local lint plugin (`no-comments.ts`), the configuration of each gate (starting with `knip.json`),
  and the test of each, named after what it tests: `no-comments.ts` and `no-comments.test.ts`, `knip.json` and `knip.test.ts`,
  and `bunfig.test.ts` for the lint section of `bunfig.toml`.
- Gate configurations are passed with `--config quality/<file>` in the `package.json` scripts and in the git hook.
  Verified for Knip; for every other tool it is verified when that gate is added.
- Files that tools read from the root stay there: `package.json`, `bun.lock`, `bunfig.toml`, `tsconfig.json`,
  `playwright.config.ts`, `.bun-version`, `.gitignore`, and `AGENTS.md`.
- The former `lint/` folder is renamed to `quality/`; the plugin itself is unchanged.

## Alternatives considered

- Keeping everything in the root: about nineteen files at the end of step 0c.
- Keeping `lint/` and adding a second `quality/` folder: two folders with overlapping purpose.
- Moving only the tests out of the root: breaks the rule that a test lives next to what it tests.
- The `knip` key in `package.json`: removes one file but only Knip supports it.

## Consequences

- Every gate command needs an explicit `--config` flag, and editor integrations that expect a configuration
  in the root will not find it automatically.
- The paths in `bunfig.toml`, `tsconfig.json`, `quality/knip.json`, and the tests were updated with the move.

# 0023. Dependency audit runs outside check

- Status: Accepted
- Date: 2026-12-25

## Context

ADR 0022 adopts `bun audit` and makes `bun run check` the single entry point. The audit needs the network, and its
result can change without any change in the repository.

## Decision

The audit is a separate script, `bun run audit`, and is not part of `bun run check`. It is run after adding or
updating a dependency. This amends ADR 0022 for the audit only. Its place in CI is decided with the CI design.

## Alternatives considered

- Inside `check`: a newly published advisory would block unrelated work.
- Waiting for CI: no agreed way to run the audit until then.

## Consequences

Nothing runs the audit automatically until CI exists.

# 0021. Unit coverage and browser test separation

- Status: Accepted
- Date: 2026-12-24

## Context

The project has two separate automated test runners:
Bun's test runner for unit and contract tests, and Playwright for browser tests.

Coverage is a quality gate, but combining coverage from these runners would allow
browser scenarios to increase the coverage percentage without improving the
isolation and completeness of unit tests.

## Decision

- The mandatory coverage threshold applies to the Bun unit and contract test suite only.
- Coverage is collected with `bun test --coverage` and enforced through
  `coverageThreshold` in `bunfig.toml`.
- Playwright browser tests do not contribute to this threshold.
- Browser tests remain responsible for verifying browser behavior and complete
  user scenarios, as defined in ADR 0012.
- If browser-test coverage is needed in the future, it must be reported and
  evaluated separately from unit coverage.

## Alternatives considered

- Combining unit and browser coverage into one threshold: rejected because
  browser tests could mask gaps in unit coverage.
- Applying the same coverage threshold independently to browser tests:
  deferred until there is a concrete need and a suitable measurement setup.

## Consequences

Unit coverage remains an independent, meaningful quality gate.
Browser tests retain their focus on integration and user-visible behavior.
The two measurements cannot compensate for each other's shortcomings.

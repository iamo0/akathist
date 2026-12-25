# 0024. Separate product tests from quality-tool tests

- Status: Accepted
- Date: 2026-12-25
- Amends: 0021 (unit coverage and browser test separation)

## Context

The Bun test runner currently discovers both application tests and tests of the repository's
quality tooling and infrastructure. These tests serve different purposes, but running them
together as the unit suite makes the product coverage threshold include code that is not part
of the product.

ADR 0021 separates Bun coverage from Playwright browser tests. A further distinction is needed
inside the Bun test suite: product behavior versus the behavior of development tools and
repository quality gates.

## Decision

Automated tests are divided into three independently runnable suites:

1. **Product tests** (`bun run test:unit`): unit and contract tests for application code.
   These tests alone contribute to the mandatory coverage threshold.
2. **Quality tests** (`bun run test:quality`): tests for quality tooling, gate configurations,
   and repository infrastructure. They do not contribute to product coverage.
3. **Browser tests** (`bun run test:e2e`): Playwright tests of browser behavior and user scenarios.
   They remain separate from Bun coverage, as decided in ADR 0021.

The aggregate command `bun run test` runs `check`, product tests, quality tests, and browser
tests in that order.

Product tests remain next to the application code they verify. Tests of quality tooling and
infrastructure remain in `quality/`, next to the tools or configurations they verify. This
separation changes test selection and execution, not the repository's established file layout.

ADR 0012 continues to define the testing levels and scenarios. ADR 0020 continues to define
the location of quality tooling and its tests. ADR 0021 continues to exclude browser tests
from product coverage and is amended here to exclude quality tests as well.

## Alternatives considered

- Keep all Bun tests in the product suite: rejected because infrastructure tests would affect
  the product coverage threshold.
- Move quality tests out of `quality/`: rejected because tests should remain close to the
  tooling and configurations they verify.
- Combine all test suites under one coverage threshold: rejected because product coverage
  should measure application code, not tooling or browser scenarios.

## Consequences

- Product coverage remains a meaningful measure of application tests.
- Quality tooling and infrastructure retain automated tests without distorting product coverage.
- Contributors can run the relevant test suite independently or run all suites through
  `bun run test`.
- Package scripts and Bun test selection must preserve these boundaries.

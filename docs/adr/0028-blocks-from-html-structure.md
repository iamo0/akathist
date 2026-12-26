# 0028. Text blocks come from the HTML structure

- Status: Accepted
- Date: 2026-12-26

## Context

ADR 0027 found blocks with a `blocks` selector stored in the timings file. Real pages use
different markup, and the player should need no configuration without necessity.

## Decision

- A block is a run of text between boundaries. A fixed list of inline elements does not break
  it; every other element, including `br`, does. The list is in `docs/format.md`.
- The tag name alone decides; CSS is not consulted.
- The `blocks` field is removed from the timings file.

This supersedes the selector in ADR 0027 and in the text of ADR 0004; the rest of both stays.

## Alternatives considered

- A `p, li` selector: misses headings and text in other elements, and needs per-site changes.
- The computed `display` property: a change of site styles would change the blocks.

## Consequences

Headings and translations become blocks too; without timeline entries they have no effect.
Lines separated by `br` are separate fragments. Changing the list of inline elements changes
hashes and requires a new normalizer version.

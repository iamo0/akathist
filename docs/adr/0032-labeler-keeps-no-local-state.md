# 0032. The labeler keeps no local state between reloads

- Status: Accepted
- Date: 2026-12-27

## Context

ADR 0009 lists autosave in the labeler, and ADR 0031 keeps skips with the labeler's local work.
The owner has deliberately removed local persistence.

## Decision

A reload starts a fresh session. Work is kept by exporting JSON and importing it again.
This supersedes autosave in ADR 0009 and saving skips locally in ADR 0031.

## Consequences

A reload or a closed tab loses everything since the last export. Skips are not restored,
because the timings file does not hold them.

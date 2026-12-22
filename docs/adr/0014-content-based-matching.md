# 0014. Content-based fragment matching and re-linking after edits

- Status: Proposed
- Date: 2026-12-19

## Context

The text is edited from time to time. Per ADR 0002 the page carries no sync markup,
so fragments of the page must be matched to timings entries by content.

## Decision (proposed)

- Each timeline fragment stores a hash of its normalized text (ADR 0013) and a short readable head.
- The player matches page fragments to entries by hash, distinguishing equal fragments by occurrence order.
- A fragment that does not match is simply not highlighted; the rest keeps working.
- A separate tool re-links timings after text edits: it diffs the stored text snapshot against the new text,
  keeps timings of unchanged fragments, and flags changed ones for re-alignment.
- Optional explicit ids may be used as a stronger anchor where the CMS allows them.

## Alternatives considered

- Position-based matching only: breaks on any inserted or removed fragment (acceptable for the PoC only).

## Consequences

Requires the normalization from ADR 0013 and a text snapshot stored with the timings.

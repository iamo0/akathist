# 0013. Text normalization and fragment hashes

- Status: Deferred
- Date: 2026-12-19

## Context

Normalization (comparable form of text) serves two purposes: hashing fragments so timings survive cosmetic edits,
and preparing text for a neural aligner. The PoC needs neither.

## Decision

Out of the PoC. Revisit when implementing ADR 0014 or ADR 0015.

## Rules to follow when implemented

- Strip only stress marks (combining acute and grave); never decompose `й` or `ё`.
- The fragment hash must ignore stress marks, letter case, and whitespace differences,
  so a stress-only edit does not invalidate timings.
- Rare pre-reform letters found in the text (such as `i`, `ять`) are mapped to modern letters for the aligner input.
- There are no titlo abbreviations in the texts, so no abbreviation expansion is needed.
- The displayed text is never changed by normalization.

## Consequences

The PoC format has no hashes; ADR 0004 leaves room to add them.

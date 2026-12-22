# 0001. Record decisions as ADRs

- Status: Accepted
- Date: 2026-12-19

## Context

Many design decisions were made in discussion, and some were revised along the way.
Without a written record they get lost or silently reversed.

## Decision

Every significant decision is recorded as an ADR in `docs/adr/`, named `NNNN-short-title.md`,
written in English, using the template in `docs/adr/README.md`.
Accepted ADRs are not rewritten; a changed decision gets a new ADR that supersedes the old one.

## Alternatives considered

- Keeping decisions in chat history or in code comments: not discoverable, not reviewable.

## Consequences

A small amount of writing overhead per decision. In return, the reasoning stays visible
and agents working on the repository can follow it.

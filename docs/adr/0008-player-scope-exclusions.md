# 0008. Player scope exclusions

- Status: Accepted
- Date: 2026-12-19

## Context

The owner explicitly does not need several common player features.

## Decision

The player does not provide: seeking by clicking the text, switching audio versions on the fly,
or playback speed control. Several audio versions are supported by declaring a separate timings file per player instance.
The labeler is not bound by this: it does need slowed-down playback and looping.

## Alternatives considered

- Building these features anyway "for later": adds surface area without a request.

## Consequences

Smaller client and fewer tests. Adding any of them later requires a new ADR.

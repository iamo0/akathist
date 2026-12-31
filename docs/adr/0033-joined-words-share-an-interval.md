# 0033. Joined words share one interval

- Status: Accepted
- Date: 2026-12-31

## Context

In chanting the boundary between neighbouring words cannot always be heard. A better recording
or a more skilled annotator may find it later.

## Decision

A word may carry `joined: true`, meaning it has the same interval as the previous word. The text
and its tokens do not change, so words can be split again.

## Alternatives considered

- Treating joined words as one token: needs exceptions in the tokenizer shared with the player.

## Consequences

The player highlights joined words together. The format version stays 0 during the proof of concept.

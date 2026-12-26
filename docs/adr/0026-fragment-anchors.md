# 0026. Fragment anchors: optional sections and child position

- Status: Accepted
- Date: 2026-12-25

## Context

ADR 0002 left open how the PoC finds a fragment and proposed counting voiced blocks.
The page cannot tell which blocks are voiced, and audio versions may differ in that.
Giving every block an id would put too many ids on the page.

## Decision

- Large parts of a text may have an `id` (a section); the lines inside them need none.
- A fragment is addressed by an optional section id and its zero-based position among the direct
  child elements of that section, or of the container when there is no section.
- Unvoiced blocks are counted and simply have no timeline entries.

This settles the open question of ADR 0002; the rest of ADR 0002 stays in force.

## Alternatives considered

- Counting voiced blocks only: the player cannot know which blocks they are.
- An id on every block: too much markup, and a CMS may strip it.

## Consequences

Inserting or removing a block shifts the positions after it, within one section only.
Content-based matching (ADR 0014) remains the later remedy.

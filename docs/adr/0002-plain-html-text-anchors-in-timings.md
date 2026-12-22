# 0002. Page text stays plain HTML; anchors live in the timings file

- Status: Accepted
- Date: 2026-12-19

## Context

The player must be embeddable into any site, including ones built on an unknown CMS.
A CMS may strip custom attributes, and authors should not have to maintain service markup.
The text must remain ordinary page content for SEO and must inherit the page's styling.

## Decision

- The page contains only ordinary HTML text inside a container identified by a selector.
- The player is attached with a script and an audio element. Without JavaScript the text is
  still readable (and the audio, if a plain `<audio controls>` is present, still plays).
- All synchronization data lives in separate timings files, not in the page markup.
- Optional explicit ids on fragments may later serve as a stronger anchor where a CMS allows them,
  but they are never required.

## Alternatives considered

- `data-sync-id` attributes on every fragment: fragile in CMSs that sanitize attributes; burdens authors.
- Putting the text into Shadow DOM: complicates style inheritance and indexing.
- Embedding through an iframe: loses SEO value for the host page.

## Consequences

- Fragments of the page must be located by a rule rather than by ids (see ADR 0014).
- Open question to confirm: in the PoC, fragments are matched by their position inside the container
  (the n-th voiced block). This is known to be fragile under text edits and is accepted only for the PoC.

# 0009. Proof of concept scope and hypotheses

- Status: Accepted
- Date: 2026-12-19

## Context

The riskiest parts are labeling hard material (Church Slavonic, chanting with reverb mixed with reading)
and the mobile behavior of the client. These should be proven before investing in tooling.

## Decision

Build two minimal prototypes, tested but without extra features:

1. A labeler (a single HTML page): load audio and text, rough pass (mark the start of each line),
   precise pass (looped line, slowed playback, per-word boundaries, draft word positions by syllables),
   segment types (reading, chanting, chanting with reverb), a "disputed" flag, a simple waveform without zoom,
   autosave, JSON import and export.
2. A player (a single HTML page): word highlighting from the timings file, repeats and return to the beginning,
   auto-follow, the "jump to current passage" button, Media Session, a check on a real phone.

The PoC must answer three hypotheses:

- H1: a person can label the hard material in acceptable time and with acceptable accuracy.
- H2: word highlighting holds up on that labeling, including repeats and unvoiced parts.
- H3: the mobile scenario works (background playback, return without a scroll jump, the button).

Out of scope: aligner, admin tooling beyond the labeler, validator, re-linking, CMS embedding, SEO checks.
The lasting outputs of the PoC are the data format and the labeled golden set; the prototype code may be replaced.

## Alternatives considered

- Building the full core and admin first: spends effort before the main risks are known.

## Consequences

A go/no-go verdict on H1-H3 is written after the phone check. After the PoC, about 80% of the effort goes into data preparation (format and admin tooling).

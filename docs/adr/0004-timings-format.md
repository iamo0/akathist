# 0004. Timings format: one file per audio version, words per timeline entry

- Status: Accepted
- Date: 2026-12-19

## Context

One text has several audio versions. Some parts are voiced several times although printed once
(for example, the 13th kontakion is read three times), after which the reading may return to the beginning.
Some parts (such as headings) are not voiced at all.

## Decision

- One JSON timings file per audio version. The text is shared and not duplicated.
- The file describes the audio (`src`, `durationSec`), the tokenizer and normalizer versions,
  and the block selector.
- A `timeline` is an ordered list of entries `{ hash, occurrence, start, end, words }`
  ([ADR 0027](0027-content-hash-anchors.md)).
  A fragment printed once but voiced several times appears several times; returning to the beginning
  is simply further entries. Unvoiced fragments have no entries.
- Each entry carries its own word timings, because repeated readings of the same fragment
  sound different (this corrects an earlier sketch that stored word timings once per fragment).
- An entry may carry its segment type, a word may be marked as disputed, and `null` stands for
  a word that is not voiced ([ADR 0016](0016-golden-set-boundaries-metrics.md)).
- Words may be absent for an entry; the player then highlights the whole fragment.
- If `durationSec` differs noticeably from the loaded audio, highlighting is disabled while playback continues.
- The exact schema is defined in `docs/format.md`, which is the source of truth.

## Alternatives considered

- Word timings stored once per fragment: wrong for repeated readings that differ.
- WebVTT as the primary format: standard, but cannot reference fragments and words cleanly.
  It can be generated from this format later if needed.

## Consequences

The format is the contract between the labeler and the player and is the most durable artifact of the PoC.
The owner confirmed `docs/format.md` on 2026-12-26.

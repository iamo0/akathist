# 0015. Choice of the forced-alignment model

- Status: Open
- Date: 2026-12-19

## Context

Timings should be produced automatically as far as possible and corrected by hand.
The material is Church Slavonic (civil script, stress marks, few archaic letters) and Russian,
reading and chanting mixed, sometimes with heavy reverb. Church reading often has its own pronunciation features
(for example, a distinct treatment of unstressed `о`), which may matter for some models.

## Candidates (none evaluated yet)

- stable-ts alignment of a known text with Whisper.
- WhisperX (Whisper plus a wav2vec2-based alignment model).
- A multilingual CTC forced aligner (for example, MMS via torchaudio or ctc-forced-aligner).
- Montreal Forced Aligner (needs a pronunciation dictionary).

## Decision criteria

Metrics from ADR 0016 on the golden set, reported separately for reading, chanting, and chanting with reverb.
Fallbacks regardless of the winner: per-segment alignment (to avoid drift), draft word positions by syllable interpolation,
and manual correction in the labeler.

## Consequences

No choice is made until the golden set exists.

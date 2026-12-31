# Word boundary conventions (ADR 0016)

These rules apply when the golden set is labeled, so that labels do not drift between words
and sessions. Status: confirmed by the owner.

## 1. Basic rules

- A word starts at the onset of its first sound and ends at the end of its last sound.
- The reverberation tail is excluded: a word ends where the voice stops, not where the echo fades.
- Pauses and breaths between words belong to no word.
- A drawn-out or melismatic vowel belongs to its word for as long as the voice sustains it.
- The rough pass sets where an entry starts and ends. Timing words never moves it
  ([ADR 0034](adr/0034-word-timing-never-moves-a-block.md)).
- Aim for an error of about 50 ms. The metric threshold is 200 ms.

## 2. Hard cases

| Case                                                | Rule                                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------------- |
| No audible boundary between two words               | Place it at the nearest syllable transition and mark both words as disputed |
| A sound shared by two words                         | Same as above                                                               |
| A short word (`и`, `в`, `к`, `с`)                   | It gets its own interval, however short                                     |
| A breath or pause inside a word                     | One interval from the first sound to the last, including the pause          |
| A word sung twice while printed once                | One interval covering both, marked as disputed                              |
| A phrase or a fragment sung again                   | A separate timeline entry for each time                                     |
| Voices of a choir not in unison                     | The first voice starts the word, the last one ends it                       |
| A word not sung or not intelligible                 | `null`                                                                      |
| A rubric that is not read                           | `null`                                                                      |
| Words read instead of a placeholder such as `(имя)` | The placeholder is `null`, the spoken words are a gap                       |
| Audio that has no text on the page                  | A gap in the timeline                                                       |

## 3. Segment types

| Type              | Meaning                                                  |
| ----------------- | -------------------------------------------------------- |
| `reading`         | Spoken or recited, close to the rhythm of speech         |
| `chanting`        | Sung, with vowels held according to a melody             |
| `chanting-reverb` | Sung where the echo makes the ends of words hard to hear |

# Timings Format Specification (ADR 0004)

This document is the single source of truth for the audio-text synchronization timings format.
Any changes to this format require a new ADR and updates to all consumers (parser, player, tests).

## 1. Data Structure

Timings are represented as an ordered array of `Fragment` objects.

```typescript
interface Fragment {
  id: string; // Unique identifier (e.g., "frag-001")
  text: string; // The exact text of the fragment (preserving stress marks, 'ё', 'й')
  startTime: number; // Start time in seconds (float, monotonically increasing)
  endTime: number; // End time in seconds (float, strictly > startTime)
}
```

## 2. Time Representation

- Time is always represented in **seconds** as a floating-point number (e.g., `12.345`).
- Precision: up to 3 decimal places (milliseconds).
- Sequential order: `fragments[i].endTime <= fragments[i+1].startTime`.

## 3. Validation Rules

1. **Monotonicity**: `fragment.startTime <= fragment.endTime`.
2. **Text Integrity**: The `text` field must exactly match the source liturgical text. No normalization, no decomposition of `й` or `ё`.
3. **Bounds**: The first fragment's `startTime` must be `>= 0`.

## 4. Storage Format

For configuration and testing, fragments are stored in **JSON** format.

```json
[
  {
    "id": "f1",
    "text": "Благослови́, душе́ моя́, Го́спода.",
    "startTime": 0.0,
    "endTime": 3.5
  }
]
```

## 5. Out of Scope

- Content-based fragment matching (ADR 0014).
- Neural aligner output formats (ADR 0015).

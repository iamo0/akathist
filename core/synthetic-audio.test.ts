import { describe, expect, test } from "bun:test";

import { defaultSampleRate, generateAudio } from "./synthetic-audio";

const headerSize = 44;

const view = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const ascii = (bytes: Uint8Array, offset: number, length: number) =>
  String.fromCharCode(...bytes.subarray(offset, offset + length));

const samplesOf = (bytes: Uint8Array): number[] => {
  const data = view(bytes);
  const count = (bytes.byteLength - headerSize) / 2;
  return Array.from({ length: count }, (_, index) =>
    data.getInt16(headerSize + index * 2, true),
  );
};

const isSilent = (samples: number[]) => samples.every((value) => value === 0);

const middleSecond = { startSec: 1, endSec: 2, frequencyHz: 1000 };

describe("generateAudio format", () => {
  test("writes a RIFF/WAVE header", () => {
    const bytes = generateAudio({ durationSec: 1, sampleRate: 8000 });
    expect(ascii(bytes, 0, 4)).toBe("RIFF");
    expect(ascii(bytes, 8, 4)).toBe("WAVE");
    expect(ascii(bytes, 12, 4)).toBe("fmt ");
    expect(ascii(bytes, 36, 4)).toBe("data");
  });

  test("declares PCM 16-bit mono in the fmt chunk", () => {
    const data = view(generateAudio({ durationSec: 1, sampleRate: 8000 }));
    expect(data.getUint16(20, true)).toBe(1);
    expect(data.getUint16(22, true)).toBe(1);
    expect(data.getUint16(34, true)).toBe(16);
  });

  test("declares the requested sample rate", () => {
    const data = view(generateAudio({ durationSec: 1, sampleRate: 8000 }));
    expect(data.getUint32(24, true)).toBe(8000);
    expect(data.getUint32(28, true)).toBe(16000);
  });

  test("uses 16000 Hz when the sample rate is not given", () => {
    const data = view(generateAudio({ durationSec: 1 }));
    expect(defaultSampleRate).toBe(16000);
    expect(data.getUint32(24, true)).toBe(16000);
  });

  test("sets the data chunk size to samples times two bytes", () => {
    const data = view(generateAudio({ durationSec: 1, sampleRate: 8000 }));
    expect(data.getUint32(40, true)).toBe(16000);
  });

  test("has a total length of 44 header bytes plus the data", () => {
    const bytes = generateAudio({ durationSec: 1, sampleRate: 8000 });
    expect(bytes.byteLength).toBe(headerSize + 16000);
    expect(view(bytes).getUint32(4, true)).toBe(bytes.byteLength - 8);
  });

  test("produces exactly durationSec times sampleRate samples", () => {
    const bytes = generateAudio({ durationSec: 2.5, sampleRate: 8000 });
    expect(samplesOf(bytes)).toHaveLength(20000);
  });
});

describe("generateAudio content", () => {
  test("is silent where no segment is given", () => {
    const bytes = generateAudio({ durationSec: 3, sampleRate: 8000 });
    expect(isSilent(samplesOf(bytes))).toBe(true);
  });

  test("is silent before the first segment and after the last one", () => {
    const bytes = generateAudio({
      durationSec: 3,
      sampleRate: 8000,
      segments: [middleSecond],
    });
    const samples = samplesOf(bytes);
    expect(isSilent(samples.slice(0, 8000))).toBe(true);
    expect(isSilent(samples.slice(16000))).toBe(true);
  });

  test("starts the tone exactly on the first sample of a segment", () => {
    const bytes = generateAudio({
      durationSec: 3,
      sampleRate: 8000,
      segments: [middleSecond],
    });
    const samples = samplesOf(bytes);
    expect(samples[7999]).toBe(0);
    expect(samples[8000]).not.toBe(0);
  });

  test("ends the tone exactly after the last sample of a segment", () => {
    const bytes = generateAudio({
      durationSec: 3,
      sampleRate: 8000,
      segments: [middleSecond],
    });
    const samples = samplesOf(bytes);
    expect(samples[15999]).not.toBe(0);
    expect(samples[16000]).toBe(0);
  });

  test("renders a tone with the requested frequency", () => {
    const bytes = generateAudio({
      durationSec: 1,
      sampleRate: 16000,
      segments: [{ startSec: 0, endSec: 1, frequencyHz: 440 }],
    });
    const samples = samplesOf(bytes);
    let signChanges = 0;
    let lastSign = 0;
    for (const value of samples) {
      if (value === 0) {
        continue;
      }
      const sign = value > 0 ? 1 : -1;
      if (lastSign !== 0 && sign !== lastSign) {
        signChanges += 1;
      }
      lastSign = sign;
    }
    expect(Math.abs(signChanges - 880)).toBeLessThanOrEqual(2);
  });

  test("keeps every sample within the 16-bit range", () => {
    const bytes = generateAudio({
      durationSec: 3,
      sampleRate: 8000,
      segments: [middleSecond],
    });
    const peak = Math.max(...samplesOf(bytes).map((value) => Math.abs(value)));
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(32767);
  });

  test("renders several segments with silence between them", () => {
    const bytes = generateAudio({
      durationSec: 3,
      sampleRate: 8000,
      segments: [
        { startSec: 0.5, endSec: 1, frequencyHz: 1000 },
        { startSec: 2, endSec: 2.5, frequencyHz: 500 },
      ],
    });
    const samples = samplesOf(bytes);
    expect(isSilent(samples.slice(4000, 8000))).toBe(false);
    expect(isSilent(samples.slice(8000, 16000))).toBe(true);
    expect(isSilent(samples.slice(16000, 20000))).toBe(false);
  });

  test("returns identical bytes for identical input", () => {
    const spec = {
      durationSec: 3,
      sampleRate: 8000,
      segments: [middleSecond],
    };
    expect(generateAudio(spec)).toEqual(generateAudio(spec));
  });
});

describe("generateAudio input validation", () => {
  test("rejects a non-positive duration", () => {
    expect(() => generateAudio({ durationSec: 0 })).toThrow(/durationSec/);
  });

  test("rejects a non-positive sample rate", () => {
    expect(() => generateAudio({ durationSec: 1, sampleRate: 0 })).toThrow(
      /sampleRate/,
    );
  });

  test("rejects a segment that ends before it starts", () => {
    expect(() =>
      generateAudio({
        durationSec: 3,
        segments: [{ startSec: 2, endSec: 1, frequencyHz: 440 }],
      }),
    ).toThrow(/segment/);
  });

  test("rejects a segment that starts before zero", () => {
    expect(() =>
      generateAudio({
        durationSec: 3,
        segments: [{ startSec: -1, endSec: 1, frequencyHz: 440 }],
      }),
    ).toThrow(/segment/);
  });

  test("rejects a segment that ends after the duration", () => {
    expect(() =>
      generateAudio({
        durationSec: 3,
        segments: [{ startSec: 2, endSec: 4, frequencyHz: 440 }],
      }),
    ).toThrow(/segment/);
  });

  test("rejects overlapping segments", () => {
    expect(() =>
      generateAudio({
        durationSec: 3,
        segments: [
          { startSec: 0, endSec: 2, frequencyHz: 440 },
          { startSec: 1, endSec: 3, frequencyHz: 440 },
        ],
      }),
    ).toThrow(/overlap/);
  });

  test("rejects a non-positive frequency", () => {
    expect(() =>
      generateAudio({
        durationSec: 3,
        segments: [{ startSec: 0, endSec: 1, frequencyHz: 0 }],
      }),
    ).toThrow(/frequencyHz/);
  });

  test("rejects a frequency at or above half the sample rate", () => {
    expect(() =>
      generateAudio({
        durationSec: 3,
        sampleRate: 8000,
        segments: [{ startSec: 0, endSec: 1, frequencyHz: 4000 }],
      }),
    ).toThrow(/frequencyHz/);
  });
});

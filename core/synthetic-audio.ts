export type Segment = {
  startSec: number;
  endSec: number;
  frequencyHz: number;
};

export type AudioSpec = {
  durationSec: number;
  sampleRate?: number;
  segments?: Segment[];
};

export const defaultSampleRate = 16000;

const headerSize = 44;
const bytesPerSample = 2;
const amplitude = 16384;

const assertValid = (
  durationSec: number,
  sampleRate: number,
  segments: Segment[],
) => {
  if (!(durationSec > 0)) {
    throw new Error("durationSec must be positive");
  }
  if (!(sampleRate > 0)) {
    throw new Error("sampleRate must be positive");
  }
  for (const { startSec, endSec, frequencyHz } of segments) {
    if (!(startSec >= 0) || !(endSec > startSec) || endSec > durationSec) {
      throw new Error(
        `segment ${startSec}-${endSec} must lie inside 0-${durationSec} and end after it starts`,
      );
    }
    if (!(frequencyHz > 0) || frequencyHz >= sampleRate / 2) {
      throw new Error(
        `frequencyHz ${frequencyHz} must be positive and below half the sample rate`,
      );
    }
  }
  const ordered = [...segments].sort((a, b) => a.startSec - b.startSec);
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    if (previous && current && current.startSec < previous.endSec) {
      throw new Error("segments must not overlap");
    }
  }
};

const writeAscii = (view: DataView, offset: number, text: string) => {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
};

const writeHeader = (view: DataView, sampleRate: number, dataSize: number) => {
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, headerSize - 8 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, bytesPerSample * 8, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);
};

export const generateAudio = ({
  durationSec,
  sampleRate = defaultSampleRate,
  segments = [],
}: AudioSpec): Uint8Array => {
  assertValid(durationSec, sampleRate, segments);
  const totalSamples = Math.round(durationSec * sampleRate);
  const dataSize = totalSamples * bytesPerSample;
  const bytes = new Uint8Array(headerSize + dataSize);
  const view = new DataView(bytes.buffer);
  writeHeader(view, sampleRate, dataSize);
  for (const { startSec, endSec, frequencyHz } of segments) {
    const first = Math.round(startSec * sampleRate);
    const last = Math.min(Math.round(endSec * sampleRate), totalSamples);
    for (let index = first; index < last; index += 1) {
      const phase = (2 * Math.PI * frequencyHz * (index - first)) / sampleRate;
      view.setInt16(
        headerSize + index * bytesPerSample,
        Math.round(amplitude * Math.cos(phase)),
        true,
      );
    }
  }
  return bytes;
};

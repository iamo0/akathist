import { expect, test } from "@playwright/test";

import { generateAudio } from "./synthetic-audio";

const spec = {
  durationSec: 3,
  sampleRate: 8000,
  segments: [{ startSec: 1, endSec: 2, frequencyHz: 1000 }],
};

const encoded = () => Buffer.from(generateAudio(spec)).toString("base64");

test("a browser reports the expected duration of the generated file", async ({
  page,
}) => {
  const duration = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
    const audio = new Audio(url);
    await new Promise((resolve, reject) => {
      audio.onloadedmetadata = resolve;
      audio.onerror = () => reject(new Error("the audio failed to load"));
    });
    return audio.duration;
  }, encoded());
  expect(duration).toBeCloseTo(3, 2);
});

test("a browser decodes tone and silence at the expected positions", async ({
  page,
}) => {
  const levels = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const context = new OfflineAudioContext(1, 1, 8000);
    const buffer = await context.decodeAudioData(bytes.buffer);
    const samples = buffer.getChannelData(0);
    const rms = (fromSec: number, toSec: number) => {
      const from = Math.round(fromSec * buffer.sampleRate);
      const to = Math.round(toSec * buffer.sampleRate);
      const slice = samples.slice(from, to);
      const sum = slice.reduce((total, value) => total + value * value, 0);
      return Math.sqrt(sum / slice.length);
    };
    return {
      before: rms(0.1, 0.9),
      tone: rms(1.1, 1.9),
      after: rms(2.1, 2.9),
    };
  }, encoded());
  expect(levels.before).toBeLessThan(0.001);
  expect(levels.tone).toBeGreaterThan(0.3);
  expect(levels.after).toBeLessThan(0.001);
});

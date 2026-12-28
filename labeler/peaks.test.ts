import { expect, test } from "bun:test";

import { peaks } from "./peaks";

test("computes waveform peaks from samples", () => {
  const samples = new Float32Array([0, 0.5, -0.5, 0.25, -1, 1]);

  expect(peaks(samples, 3)).toEqual([
    { min: 0, max: 0.5 },
    { min: -0.5, max: 0.25 },
    { min: -1, max: 1 },
  ]);
});

import { describe, expect, test } from "bun:test";

import { createFakeClock } from "./clock";

describe("clock", () => {
  test("fake clock returns the time it was set to", () => {
    const clock = createFakeClock();

    expect(clock.now()).toBe(0);
    clock.set(12.3);
    expect(clock.now()).toBe(12.3);
  });
});

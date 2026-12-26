import { expect, test } from "bun:test";

import { createFakeClock } from "../core/clock";
import { identifyFragments } from "../core/fragments";
import { createSession } from "./session";

test("restores a session from parsed timings", () => {
  const fragments = identifyFragments(["Конда́к 1", "Аллилу́иа.", "Ами́нь."]);
  const clock = createFakeClock();
  const options = {
    fragments,
    audio: { src: "a.wav", durationSec: 20 },
    clock,
  };
  const first = createSession(options);
  clock.set(1);
  first.press("Space");
  clock.set(5);
  first.press("Space");

  const second = createSession({ ...options, restore: first.export() });

  expect(second.export()).toEqual(first.export());
  expect(second.cursor).toBe(2);
});

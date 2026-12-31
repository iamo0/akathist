import { describe, expect, test } from "bun:test";

import { follow, showsJump, startFollowing } from "./follow";

const scrolledAway = follow(follow(startFollowing, { type: "scrolled" }), {
  type: "visibility",
  visible: false,
});

describe("scroll following", () => {
  test("follows the text until the reader scrolls away", () => {
    expect(startFollowing.following).toBe(true);
    expect(follow(startFollowing, { type: "scrolled" }).following).toBe(false);
  });

  test("offers a jump button after the reader scrolls away", () => {
    expect(showsJump(startFollowing)).toBe(false);
    expect(showsJump(scrolledAway)).toBe(true);
  });

  test("resumes following after the jump", () => {
    const state = follow(scrolledAway, { type: "jumped" });

    expect(state.following).toBe(true);
    expect(showsJump(state)).toBe(false);
  });

  test("does not move the text on return from the background", () => {
    const away = follow(startFollowing, { type: "returned", visible: false });
    const near = follow(startFollowing, { type: "returned", visible: true });

    expect(away.following).toBe(false);
    expect(showsJump(away)).toBe(true);
    expect(near.following).toBe(true);
  });
});

import { describe, expect, test } from "bun:test";

import { tokenize } from "../core/tokenize";

describe("tokenize", () => {
  test("returns empty array for empty string", () => {
    expect(tokenize("")).toEqual([]);
  });
});

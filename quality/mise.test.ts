import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const repoRoot = join(import.meta.dir, "..");
const miseTomlPath = join(repoRoot, ".mise.toml");

describe("mise configuration", () => {
  test("exists at the repository root as .mise.toml", () => {
    expect(existsSync(miseTomlPath)).toBe(true);
  });

  test("specifies versions for betterleaks, lychee, typos, and agnix", () => {
    const content = readFileSync(miseTomlPath, "utf-8");
    expect(content).toContain("betterleaks");
    expect(content).toContain("lychee");
    expect(content).toContain("typos");
    expect(content).toContain("agnix");
  });

  test("does not manage bun version (bun is managed by .bun-version)", () => {
    const content = readFileSync(miseTomlPath, "utf-8");
    expect(content.toLowerCase()).not.toContain("bun");
  });
});

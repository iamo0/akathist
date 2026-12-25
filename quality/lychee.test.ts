import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const temporaryDirectories: string[] = [];

const createProject = (content: string): string => {
  const directory = mkdtempSync(join(tmpdir(), "lychee-test-"));
  temporaryDirectories.push(directory);
  writeFileSync(join(directory, "README.md"), content);
  return directory;
};

const runLychee = (directory: string) =>
  Bun.spawnSync({
    cmd: ["mise", "exec", "--", "lychee", "--no-progress", directory],
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
  });

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("lychee", () => {
  test("detects broken links in a test repository", () => {
    const directory = createProject(
      "[broken](http://127.0.0.1:1/lychee-test-missing)",
    );

    const result = runLychee(directory);

    expect(result.exitCode).not.toBe(0);
  });

  test("passes on a repository with valid links", () => {
    const directory = createProject("[valid](https://example.com)");

    const result = runLychee(directory);

    expect(result.exitCode).toBe(0);
  });
});

import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const temporaryDirectories: string[] = [];

const createProject = (content: string): string => {
  const directory = mkdtempSync(join(tmpdir(), "typos-test-"));
  temporaryDirectories.push(directory);
  writeFileSync(join(directory, "README.md"), content);
  return directory;
};

const runTypos = (directory: string) =>
  Bun.spawnSync({
    cmd: ["mise", "exec", "--", "typos", directory],
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
  });

const outputOf = (result: ReturnType<typeof runTypos>) =>
  new TextDecoder().decode(result.stdout) +
  new TextDecoder().decode(result.stderr);

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("typos", () => {
  test("detects misspellings in a test repository", () => {
    const misspelling = "te" + "h";
    const directory = createProject(
      `This sentence contains a deliberate ${misspelling}.\n`,
    );

    const result = runTypos(directory);
    const output = outputOf(result);

    expect(result.exitCode).not.toBe(0);
    expect(output).toContain(misspelling);
  });

  test("passes on a repository with correct spelling", () => {
    const directory = createProject(
      "This sentence contains correct spelling.\n",
    );

    const result = runTypos(directory);

    expect(result.exitCode).toBe(0);
  });
});

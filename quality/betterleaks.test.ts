import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const temporaryDirectories: string[] = [];

const createProject = (content: string): string => {
  const directory = mkdtempSync(join(tmpdir(), "betterleaks-test-"));
  temporaryDirectories.push(directory);
  writeFileSync(join(directory, "config.env"), content);
  return directory;
};

const runBetterleaks = (directory: string) =>
  Bun.spawnSync({
    cmd: [
      "mise",
      "exec",
      "--",
      "betterleaks",
      "filesystem",
      directory,
      "--redact",
      "--no-banner",
    ],
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
  });

const outputOf = (result: ReturnType<typeof runBetterleaks>) =>
  new TextDecoder().decode(result.stdout) +
  new TextDecoder().decode(result.stderr);

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("Betterleaks", () => {
  test("detects secrets in a test repository", () => {
    const token = "ghp_" + "012345678901234567890123456789012345";
    const directory = createProject(`github_token = "${token}"\n`);

    const result = runBetterleaks(directory);
    const output = outputOf(result);

    expect(result.exitCode).toBe(1);
    expect(output).toContain("github-pat");
    expect(output).toContain("REDACTED");
    expect(output).not.toContain(token);
  });

  test("passes on a clean repository", () => {
    const directory = createProject("ordinary_configuration = true\n");

    const result = runBetterleaks(directory);

    expect(result.exitCode).toBe(0);
  });
});

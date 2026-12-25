import { afterEach, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const root = join(import.meta.dir, "..");
const hookDirectory = join(root, ".githooks");
const temporaryDirectories: string[] = [];

const createRepository = () => {
  const directory = mkdtempSync(join(tmpdir(), "git-hook-test-"));
  temporaryDirectories.push(directory);

  const run = (args: string[], env: Record<string, string> = {}) =>
    Bun.spawnSync({
      cmd: ["git", ...args],
      cwd: directory,
      env: { ...process.env, ...env },
      stdout: "pipe",
      stderr: "pipe",
    });

  run(["init", "-q"]);
  run(["config", "user.name", "Git Hook Test"]);
  run(["config", "user.email", "git-hook-test@example.invalid"]);

  writeFileSync(join(directory, "README.md"), "test\n");
  run(["add", "README.md"]);

  const bin = join(directory, "bin");
  mkdirSync(bin);

  const log = join(directory, "bun.log");
  const fakeBun = join(bin, "bun");

  writeFileSync(
    fakeBun,
    '#!/bin/sh\nprintf "%s\\n" "$*" > "$BUN_LOG"\nexit "${BUN_EXIT_CODE:-0}"\n',
  );
  chmodSync(fakeBun, 0o755);

  const commit = (exitCode: number) =>
    run(["-c", `core.hooksPath=${hookDirectory}`, "commit", "-m", "test"], {
      PATH: [bin, process.env.PATH ?? ""].join(delimiter),
      BUN_LOG: log,
      BUN_EXIT_CODE: String(exitCode),
    });

  return { commit, log };
};

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("git pre-commit hook", () => {
  test("blocks a commit when the quality check fails", async () => {
    const { commit, log } = createRepository();

    const result = commit(1);
    expect(result.exitCode).not.toBe(0);
    expect(existsSync(log)).toBe(true);
    expect(await Bun.file(log).text()).toContain("run check");
  });

  test("allows a commit when the quality check passes", async () => {
    const { commit, log } = createRepository();

    const result = commit(0);

    expect(result.exitCode).toBe(0);
    expect(existsSync(log)).toBe(true);
    if (existsSync(log)) {
      expect(await Bun.file(log).text()).toContain("run check");
    }
  });
});

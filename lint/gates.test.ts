import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

setDefaultTimeout(60_000);

const repoRoot = join(import.meta.dir, "..");
const workDirs: string[] = [];

afterEach(() => {
  for (const dir of workDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

type CheckRun = { exitCode: number; output: string };

const runCheck = async (files: Record<string, string>): Promise<CheckRun> => {
  const dir = mkdtempSync(join(tmpdir(), "gates-"));
  workDirs.push(dir);
  for (const name of ["bunfig.toml", "tsconfig.json", "package.json"]) {
    cpSync(join(repoRoot, name), join(dir, name));
  }
  mkdirSync(join(dir, "lint"));
  cpSync(
    join(repoRoot, "lint/no-comments.ts"),
    join(dir, "lint/no-comments.ts"),
  );
  symlinkSync(join(repoRoot, "node_modules"), join(dir, "node_modules"));
  for (const [name, content] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  const child = Bun.spawn([process.execPath, "run", "check"], {
    cwd: dir,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  const exitCode = await child.exited;
  return { exitCode, output: stdout + stderr };
};

const shared = "export const shared = 1;\n";

describe("check", () => {
  test("passes on a clean tree", async () => {
    const { exitCode } = await runCheck({
      "core/clean.ts": "export const answer = 42;\n",
    });
    expect(exitCode).toBe(0);
  });

  test("fails on a type error", async () => {
    const { exitCode, output } = await runCheck({
      "core/typed.ts": 'export const count: number = "text";\n',
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("TS2322");
  });

  test("fails on a lint violation", async () => {
    const { exitCode, output } = await runCheck({
      "core/lint.ts": "debugger;\nexport const answer = 42;\n",
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("no-debugger");
  });

  test("fails on a formatting violation", async () => {
    const { exitCode, output } = await runCheck({
      "core/format.ts": "export const answer  =  42\n",
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("needs formatting");
  });

  test("fails when labeler imports player", async () => {
    const { exitCode, output } = await runCheck({
      "player/shared.ts": shared,
      "labeler/uses-player.ts":
        'import { shared } from "../player/shared";\nexport const used = shared;\n',
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("labeler must not import player");
  });

  test("fails when player imports labeler", async () => {
    const { exitCode, output } = await runCheck({
      "labeler/shared.ts": shared,
      "player/uses-labeler.ts":
        'import { shared } from "../labeler/shared";\nexport const used = shared;\n',
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("player must not import labeler");
  });

  test("passes when an app imports core", async () => {
    const { exitCode } = await runCheck({
      "core/shared.ts": shared,
      "labeler/uses-core.ts":
        'import { shared } from "../core/shared";\nexport const used = shared;\n',
      "player/uses-core.ts":
        'import { shared } from "../core/shared";\nexport const used = shared;\n',
    });
    expect(exitCode).toBe(0);
  });
});

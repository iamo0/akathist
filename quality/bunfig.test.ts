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

type LintRun = { exitCode: number; output: string };

const runLint = async (files: Record<string, string>): Promise<LintRun> => {
  const dir = mkdtempSync(join(tmpdir(), "bunfig-"));
  workDirs.push(dir);
  for (const name of ["bunfig.toml", "tsconfig.json", "package.json"]) {
    cpSync(join(repoRoot, name), join(dir, name));
  }
  mkdirSync(join(dir, "quality"));
  cpSync(
    join(repoRoot, "quality/no-comments.ts"),
    join(dir, "quality/no-comments.ts"),
  );
  symlinkSync(join(repoRoot, "node_modules"), join(dir, "node_modules"));
  for (const [name, content] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  const child = Bun.spawn([process.execPath, "lint", "--format", "unix"], {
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

describe("bunfig.toml import restrictions", () => {
  test("reports labeler importing player", async () => {
    const { exitCode, output } = await runLint({
      "player/shared.ts": shared,
      "labeler/uses-player.ts":
        'import { shared } from "../player/shared";\nexport const used = shared;\n',
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("labeler must not import player");
  });

  test("reports player importing labeler", async () => {
    const { exitCode, output } = await runLint({
      "labeler/shared.ts": shared,
      "player/uses-labeler.ts":
        'import { shared } from "../labeler/shared";\nexport const used = shared;\n',
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("player must not import labeler");
  });

  test("reports a direct circular import", async () => {
    const { exitCode, output } = await runLint({
      "a.ts": 'import { b } from "./b";\nexport const a = b;\n',
      "b.ts": 'import { a } from "./a";\nexport const b = a;\n',
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("import/no-cycle");
  });

  test("reports an indirect circular import", async () => {
    const { exitCode, output } = await runLint({
      "a.ts": 'import { b } from "./b";\nexport const a = b;\n',
      "b.ts": 'import { c } from "./c";\nexport const b = c;\n',
      "c.ts": 'import { a } from "./a";\nexport const c = a;\n',
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("import/no-cycle");
  });

  test("reports a direct self-import", async () => {
    const { exitCode, output } = await runLint({
      "module.ts":
        'import * as self from "./module";\nexport const value = self.value;\n',
    });
    expect(exitCode).toBe(1);
    expect(output).toContain("import/no-self-import");
  });

  test("allows labeler and player to import core", async () => {
    const { exitCode, output } = await runLint({
      "core/shared.ts": shared,
      "labeler/uses-core.ts":
        'import { shared } from "../core/shared";\nexport const used = shared;\n',
      "player/uses-core.ts":
        'import { shared } from "../core/shared";\nexport const used = shared;\n',
    });
    expect(output).not.toContain("must not import");
    expect(exitCode).toBe(0);
  });
});

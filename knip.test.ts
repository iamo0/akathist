import { afterEach, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const repoRoot = import.meta.dir;
const knipBin = join(repoRoot, "node_modules/.bin/knip");
const workDirs: string[] = [];

afterEach(() => {
  for (const dir of workDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

type KnipRun = { exitCode: number; output: string };

type Fixture = {
  files: Record<string, string>;
  dependencies?: Record<string, string>;
};

const runKnip = async ({ files, dependencies = {} }: Fixture): Promise<KnipRun> => {
  const dir = mkdtempSync(join(tmpdir(), "knip-"));
  workDirs.push(dir);
  symlinkSync(join(repoRoot, "node_modules"), join(dir, "node_modules"));
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify(
      { name: "knip-fixture", private: true, type: "module", dependencies },
      null,
      2,
    ),
  );
  writeFileSync(
    join(dir, "knip.json"),
    JSON.stringify(
      {
        entry: ["src/index.ts"],
        project: ["src/**/*.ts"],
      },
      null,
      2,
    ),
  );
  for (const [name, content] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  const child = Bun.spawn([knipBin, "--no-progress"], {
    cwd: dir,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { exitCode: await child.exited, output: stdout + stderr };
};

describe("Knip", () => {
  test("detects unused files", async () => {
    const { exitCode, output } = await runKnip({
      files: {
        "src/index.ts": "export const value = 1;\n",
        "src/unused.ts": "export const unused = 2;\n",
      },
    });

    expect(exitCode).toBe(1);
    expect(output).toContain("src/unused.ts");
  });

  test("detects unused exports", async () => {
    const { exitCode, output } = await runKnip({
      files: {
        "src/index.ts":
          'import { used } from "./module";\nexport const result = used;\n',
        "src/module.ts":
          "export const used = 1;\nexport const unused = 2;\n",
      },
    });

    expect(exitCode).toBe(1);
    expect(output).toContain("unused");
  });

  test("detects unused dependencies", async () => {
    const { exitCode, output } = await runKnip({
      dependencies: { "is-number": "7.0.0" },
      files: { "src/index.ts": "export const value = 1;\n" },
    });

    expect(exitCode).toBe(1);
    expect(output).toContain("is-number");
  });

  test("passes on a clean repository", async () => {
    const { exitCode, output } = await runKnip({
      files: {
        "src/index.ts":
          'import { value } from "./module";\nexport const result = value;\n',
        "src/module.ts": "export const value = 1;\n",
      },
    });

    expect(exitCode).toBe(0);
    expect(output).toBe("");
  });

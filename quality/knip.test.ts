import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const knip = join(root, "node_modules", ".bin", "knip");
const temporaryDirectories: string[] = [];

const createProject = (
  files: Record<string, string>,
  config: Record<string, unknown> = {},
): string => {
  const directory = mkdtempSync(join(tmpdir(), "knip-test-"));
  temporaryDirectories.push(directory);

  writeFileSync(
    join(directory, "package.json"),
    JSON.stringify({
      name: "knip-test-fixture",
      private: true,
      type: "module",
    }),
  );

  writeFileSync(
    join(directory, "knip.json"),
    JSON.stringify({
      entry: ["index.ts"],
      project: ["**/*.ts"],
      ...config,
    }),
  );

  for (const [file, content] of Object.entries(files)) {
    writeFileSync(join(directory, file), content);
  }

  return directory;
};

const runKnip = (directory: string) =>
  Bun.spawnSync({
    cmd: [knip],
    cwd: directory,
    stdout: "pipe",
    stderr: "pipe",
  });

const outputOf = (result: ReturnType<typeof runKnip>) =>
  new TextDecoder().decode(result.stdout) +
  new TextDecoder().decode(result.stderr);

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("Knip", () => {
  test("detects unused files", () => {
    const directory = createProject({
      "index.ts": 'import { used } from "./used";\nconsole.log(used);\n',
      "used.ts": "export const used = true;\n",
      "unused.ts": "export const unused = true;\n",
    });

    const result = runKnip(directory);
    const output = outputOf(result);

    expect(result.exitCode).not.toBe(0);
    expect(output).toContain("unused.ts");
  });

  test("detects unused exports", () => {
    const directory = createProject(
      {
        "index.ts": 'import { used } from "./module";\nconsole.log(used);\n',
        "module.ts":
          "export const used = true;\nexport const unused = false;\n",
      },
      {
        include: ["exports"],
      },
    );

    const result = runKnip(directory);
    const output = outputOf(result);

    expect(result.exitCode).not.toBe(0);
    expect(output).toContain("unused");
  });

  test("detects unused dependencies", () => {
    const directory = createProject({
      "index.ts": "export const value = true;\n",
    });

    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({
        name: "knip-test-fixture",
        private: true,
        type: "module",
        dependencies: {
          "left-pad": "1.3.0",
        },
      }),
    );

    const result = runKnip(directory);
    const output = outputOf(result);

    expect(result.exitCode).not.toBe(0);
    expect(output).toContain("left-pad");
  });

  test("passes on a clean repository", () => {
    const directory = createProject({
      "index.ts": 'import { value } from "./module";\nconsole.log(value);\n',
      "module.ts": "export const value = true;\n",
    });

    const result = runKnip(directory);

    expect(result.exitCode).toBe(0);
  });
});

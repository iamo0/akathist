import { afterEach, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import noCommentsPlugin, {
  isAllowedComment,
  type SourceComment,
} from "./no-comments";

const line = (value: string): SourceComment => ({ type: "Line", value });
const block = (value: string): SourceComment => ({ type: "Block", value });

describe("isAllowedComment", () => {
  test("allows a JSDoc comment", () => {
    expect(isAllowedComment(block("*\n * Adds two numbers.\n "))).toBe(true);
  });

  test("reports a line comment", () => {
    expect(isAllowedComment(line(" explains the code"))).toBe(false);
  });

  test("reports a block comment that is not JSDoc", () => {
    expect(isAllowedComment(block(" explains the code "))).toBe(false);
  });

  test("reports a trailing line comment after code", () => {
    expect(isAllowedComment(line(" trailing"))).toBe(false);
  });

  test("reports a multi-line block comment", () => {
    expect(isAllowedComment(block("\n first\n second\n"))).toBe(false);
  });

  test("reports an empty line comment", () => {
    expect(isAllowedComment(line(""))).toBe(false);
  });

  test("reports a commented-out line of code", () => {
    expect(isAllowedComment(line(" const answer = 42;"))).toBe(false);
  });

  test("allows an eslint-disable directive", () => {
    expect(isAllowedComment(block(" eslint-disable no-console "))).toBe(true);
  });

  test("allows an eslint-disable-next-line directive", () => {
    expect(isAllowedComment(line(" eslint-disable-next-line no-console"))).toBe(
      true,
    );
  });

  test("allows an oxlint-disable directive", () => {
    expect(isAllowedComment(line(" oxlint-disable-next-line eqeqeq"))).toBe(
      true,
    );
  });

  test("allows @ts-expect-error in a line comment", () => {
    expect(isAllowedComment(line(" @ts-expect-error"))).toBe(true);
  });

  test("allows @ts-expect-error in a block comment", () => {
    expect(isAllowedComment(block(" @ts-expect-error "))).toBe(true);
  });

  test("allows a directive with extra spaces after the comment marker", () => {
    expect(isAllowedComment(line("     eslint-disable-next-line"))).toBe(true);
  });

  test("reports a comment that mentions a directive name after other text", () => {
    expect(isAllowedComment(line(" see eslint-disable in the docs"))).toBe(
      false,
    );
  });

  test("reports @ts-ignore", () => {
    expect(isAllowedComment(line(" @ts-ignore"))).toBe(false);
  });

  test("reports @ts-nocheck", () => {
    expect(isAllowedComment(line(" @ts-nocheck"))).toBe(false);
  });

  test("reports a prettier-ignore comment", () => {
    expect(isAllowedComment(line(" prettier-ignore"))).toBe(false);
  });

  test("ignores a shebang line", () => {
    expect(
      isAllowedComment({ type: "Shebang", value: "/usr/bin/env bun" }),
    ).toBe(true);
  });
});

describe("the no-comments rule", () => {
  const rule = noCommentsPlugin.rules["no-comments"];

  test("reports disallowed comments through the rule", () => {
    const loc = { start: { line: 1, column: 1 } };
    const reports: { loc: unknown; messageId: string }[] = [];
    const context = {
      sourceCode: {
        getAllComments: () => [{ type: "Line" as const, value: " note", loc }],
      },
      report: (descriptor: { loc: unknown; messageId: string }) => {
        reports.push(descriptor);
      },
    };

    const listeners = rule.create(context);
    listeners.Program();

    expect(reports).toEqual([{ loc, messageId: "comment" }]);
  });

  test("ignores allowed comments through the rule", () => {
    const loc = { start: { line: 1, column: 1 } };
    const reports: { loc: unknown; messageId: string }[] = [];
    const context = {
      sourceCode: {
        getAllComments: () => [
          { type: "Block" as const, value: "* docs", loc },
        ],
      },
      report: (descriptor: { loc: unknown; messageId: string }) => {
        reports.push(descriptor);
      },
    };

    const listeners = rule.create(context);
    listeners.Program();

    expect(reports).toEqual([]);
  });
});

const pluginPath = join(import.meta.dir, "no-comments.ts");
const workDirs: string[] = [];

afterEach(() => {
  for (const dir of workDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

type LintRun = { exitCode: number; problems: string[] };

type LintOptions = {
  files: Record<string, string>;
  enableRule?: boolean;
  args?: string[];
};

const runLint = async ({
  files,
  enableRule = true,
  args = ["."],
}: LintOptions): Promise<LintRun> => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "no-comments-")));
  workDirs.push(dir);
  const rules = enableRule
    ? '\n[lint.rules]\n"local/no-comments" = "error"\n'
    : "";
  const config = `[lint]\nplugins = ["${pluginPath}"]\n${rules}`;
  writeFileSync(join(dir, "bunfig.toml"), config);
  writeFileSync(join(dir, "package.json"), '{"name":"sample","private":true}');
  for (const [name, content] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  const process_ = Bun.spawn(
    [process.execPath, "lint", "--format", "unix", ...args],
    { cwd: dir, stdout: "pipe", stderr: "pipe" },
  );
  const output = await new Response(process_.stdout).text();
  const exitCode = await process_.exited;
  const problems = output
    .split("\n")
    .filter((text) => text.includes("local/no-comments"))
    .map((text) => text.replace(`${dir}/`, ""));
  return { exitCode, problems };
};

const reported = (name: string, position: string) =>
  `${name}:${position}: Comments are not allowed. [Error/local/no-comments]`;

describe("the no-comments rule in bun lint", () => {
  test("reports each comment with its line and column", async () => {
    const source = "// first\nexport const a = 1; // second\n/* third */\n";
    const { problems } = await runLint({ files: { "a.ts": source } });
    expect(problems).toEqual([
      reported("a.ts", "1:1"),
      reported("a.ts", "2:21"),
      reported("a.ts", "3:1"),
    ]);
  });

  test("exits with code 1 when a comment is reported", async () => {
    const { exitCode } = await runLint({ files: { "a.ts": "// note\n" } });
    expect(exitCode).toBe(1);
  });

  test("exits with code 0 for a file without comments", async () => {
    const { exitCode, problems } = await runLint({
      files: { "a.ts": "export const a = 1;\n" },
    });
    expect(problems).toEqual([]);
    expect(exitCode).toBe(0);
  });

  test("does not report // inside a string literal", async () => {
    const source = 'export const text = "// not a comment";\n';
    const { problems } = await runLint({ files: { "a.ts": source } });
    expect(problems).toEqual([]);
  });

  test("does not report a URL inside a string literal", async () => {
    const source = 'export const url = "https://example.org/a//b";\n';
    const { problems } = await runLint({ files: { "a.ts": source } });
    expect(problems).toEqual([]);
  });

  test("does not report /* inside a regular expression literal", async () => {
    const source = "export const pattern = /\\/\\*.*\\*\\//;\n";
    const { problems } = await runLint({ files: { "a.ts": source } });
    expect(problems).toEqual([]);
  });

  test("does not report comment-like text inside a template literal", async () => {
    const source = "export const text = `// not ${1 + 1} // either`;\n";
    const { problems } = await runLint({ files: { "a.ts": source } });
    expect(problems).toEqual([]);
  });

  test("reports comments in .ts and in .js files", async () => {
    const { problems } = await runLint({
      files: { "a.ts": "// note\n", "b.js": "// note\n" },
    });
    expect(problems.sort()).toEqual([
      reported("a.ts", "1:1"),
      reported("b.js", "1:1"),
    ]);
  });

  test("reports a comment next to TypeScript-only syntax", async () => {
    const source = "export interface Box<T> {\n  value: T; // payload\n}\n";
    const { problems } = await runLint({ files: { "a.ts": source } });
    expect(problems).toEqual([reported("a.ts", "2:13")]);
  });

  test("allows a JSDoc comment above an exported function", async () => {
    const source =
      "/** Adds two numbers. */\nexport const add = (a: number, b: number): number => a + b;\n";
    const { exitCode, problems } = await runLint({ files: { "a.ts": source } });
    expect(problems).toEqual([]);
    expect(exitCode).toBe(0);
  });

  test("reports comments when the rule is enabled through bunfig.toml", async () => {
    const files = { "a.ts": "// note\n" };
    const disabled = await runLint({ files, enableRule: false });
    const enabled = await runLint({ files });
    expect(disabled.problems).toEqual([]);
    expect(enabled.problems).toEqual([reported("a.ts", "1:1")]);
  });

  test("does not scan node_modules", async () => {
    const { exitCode, problems } = await runLint({
      files: {
        "a.ts": "export const a = 1;\n",
        "node_modules/pkg/index.js": "// vendor comment\n",
      },
      args: [],
    });
    expect(problems).toEqual([]);
    expect(exitCode).toBe(0);
  });

  test("does not report a shebang line", async () => {
    const source = "#!/usr/bin/env bun\nexport const a = 1;\n";
    const { problems } = await runLint({ files: { "a.ts": source } });
    expect(problems).toEqual([]);
  });
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { buildClaudeArgs } from "./buildArgs";

test("buildClaudeArgs: minimal request → -p <task> --output-format json", () => {
  const args = buildClaudeArgs({ request: { task: "refactor foo", worktreePath: "/wt" } });
  assert.deepEqual(args, ["-p", "refactor foo", "--output-format", "json"]);
});

test("buildClaudeArgs: modelOverride adds --model", () => {
  const args = buildClaudeArgs({
    request: { task: "t", worktreePath: "/wt", modelOverride: "claude-opus-4-7" },
  });
  assert.ok(args.includes("--model"));
  assert.ok(args.includes("claude-opus-4-7"));
});

test("buildClaudeArgs: modelOverride overrides defaultModel", () => {
  const args = buildClaudeArgs({
    request: { task: "t", worktreePath: "/wt", modelOverride: "claude-sonnet-4-6" },
    defaultModel: "claude-haiku-4-5",
  });
  assert.ok(args.includes("claude-sonnet-4-6"));
  assert.ok(!args.includes("claude-haiku-4-5"));
});

test("buildClaudeArgs: defaultModel applies when modelOverride absent", () => {
  const args = buildClaudeArgs({
    request: { task: "t", worktreePath: "/wt" },
    defaultModel: "claude-haiku-4-5",
  });
  assert.ok(args.includes("claude-haiku-4-5"));
});

test("buildClaudeArgs: allowedTools becomes --allowed-tools csv", () => {
  const args = buildClaudeArgs({
    request: { task: "t", worktreePath: "/wt", allowedTools: ["git", "npm", "oxfmt"] },
  });
  const idx = args.indexOf("--allowed-tools");
  assert.ok(idx >= 0);
  assert.equal(args[idx + 1], "git,npm,oxfmt");
});

test("buildClaudeArgs: empty allowedTools omits the flag", () => {
  const args = buildClaudeArgs({
    request: { task: "t", worktreePath: "/wt", allowedTools: [] },
  });
  assert.ok(!args.includes("--allowed-tools"));
});

test("buildClaudeArgs: allowedTools deduped via normalizeAllowlist", () => {
  const args = buildClaudeArgs({
    request: { task: "t", worktreePath: "/wt", allowedTools: ["git", "git", " npm "] },
  });
  const idx = args.indexOf("--allowed-tools");
  assert.equal(args[idx + 1], "git,npm");
});

test("buildClaudeArgs: systemPrompt becomes --append-system-prompt", () => {
  const args = buildClaudeArgs({
    request: { task: "t", worktreePath: "/wt", systemPrompt: "Be concise." },
  });
  const idx = args.indexOf("--append-system-prompt");
  assert.ok(idx >= 0);
  assert.equal(args[idx + 1], "Be concise.");
});

test("buildClaudeArgs: all together (precedence check)", () => {
  const args = buildClaudeArgs({
    request: {
      task: "fix bug",
      worktreePath: "/wt",
      modelOverride: "claude-opus-4-7",
      allowedTools: ["git"],
      systemPrompt: "Be careful.",
    },
    defaultModel: "default-ignored",
  });
  assert.deepEqual(args, [
    "-p", "fix bug",
    "--output-format", "json",
    "--model", "claude-opus-4-7",
    "--allowed-tools", "git",
    "--append-system-prompt", "Be careful.",
  ]);
});

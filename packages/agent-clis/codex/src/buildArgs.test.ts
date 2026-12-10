import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCodexArgs } from "./buildArgs";

test("buildCodexArgs: minimal request → exec <task> --sandbox workspace-write", () => {
  const args = buildCodexArgs({ request: { task: "refactor", worktreePath: "/wt" } });
  assert.deepEqual(args, ["exec", "refactor", "--sandbox", "workspace-write"]);
});

test("buildCodexArgs: modelOverride adds --model", () => {
  const args = buildCodexArgs({
    request: { task: "t", worktreePath: "/wt", modelOverride: "o4" },
  });
  assert.ok(args.includes("--model"));
  assert.ok(args.includes("o4"));
});

test("buildCodexArgs: modelOverride overrides defaultModel", () => {
  const args = buildCodexArgs({
    request: { task: "t", worktreePath: "/wt", modelOverride: "o4" },
    defaultModel: "o3",
  });
  assert.ok(args.includes("o4"));
  assert.ok(!args.includes("o3"));
});

test("buildCodexArgs: defaultSandbox is respected when no allowlist", () => {
  const args = buildCodexArgs({
    request: { task: "t", worktreePath: "/wt" },
    defaultSandbox: "read-only",
  });
  const idx = args.indexOf("--sandbox");
  assert.equal(args[idx + 1], "read-only");
});

test("buildCodexArgs: providing allowedTools routes to workspace-write sandbox", () => {
  const args = buildCodexArgs({
    request: { task: "t", worktreePath: "/wt", allowedTools: ["git"] },
    defaultSandbox: "read-only",
  });
  const idx = args.indexOf("--sandbox");
  assert.equal(args[idx + 1], "workspace-write");
});

test("buildCodexArgs: systemPrompt becomes --config system_prompt=<quoted>", () => {
  const args = buildCodexArgs({
    request: { task: "t", worktreePath: "/wt", systemPrompt: "Be concise." },
  });
  const idx = args.indexOf("--config");
  assert.ok(idx >= 0);
  assert.equal(args[idx + 1], 'system_prompt="Be concise."');
});

test("buildCodexArgs: all together (precedence check)", () => {
  const args = buildCodexArgs({
    request: {
      task: "fix",
      worktreePath: "/wt",
      modelOverride: "o4",
      allowedTools: ["git"],
      systemPrompt: "Be careful.",
    },
  });
  assert.deepEqual(args, [
    "exec", "fix",
    "--model", "o4",
    "--sandbox", "workspace-write",
    "--config", 'system_prompt="Be careful."',
  ]);
});

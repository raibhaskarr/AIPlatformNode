import assert from "node:assert/strict";
import { test } from "node:test";
import { buildGeminiArgs } from "./buildArgs";

test("buildGeminiArgs: minimal request → -p <task> --yolo", () => {
  const args = buildGeminiArgs({ request: { task: "refactor foo", worktreePath: "/wt" } });
  assert.deepEqual(args, ["-p", "refactor foo", "--yolo"]);
});

test("buildGeminiArgs: modelOverride adds --model", () => {
  const args = buildGeminiArgs({
    request: { task: "t", worktreePath: "/wt", modelOverride: "gemini-2.5-pro" },
  });
  assert.ok(args.includes("--model"));
  assert.ok(args.includes("gemini-2.5-pro"));
});

test("buildGeminiArgs: modelOverride wins over defaultModel", () => {
  const args = buildGeminiArgs({
    request: { task: "t", worktreePath: "/wt", modelOverride: "gemini-2.5-flash" },
    defaultModel: "gemini-2.5-pro",
  });
  assert.ok(args.includes("gemini-2.5-flash"));
  assert.ok(!args.includes("gemini-2.5-pro"));
});

test("buildGeminiArgs: defaultModel applies when modelOverride absent", () => {
  const args = buildGeminiArgs({
    request: { task: "t", worktreePath: "/wt" },
    defaultModel: "gemini-2.5-pro",
  });
  assert.ok(args.includes("gemini-2.5-pro"));
});

test("buildGeminiArgs: no allowedTools + defaultApproval auto → --yolo", () => {
  const args = buildGeminiArgs({
    request: { task: "t", worktreePath: "/wt" },
    defaultApproval: "auto",
  });
  assert.ok(args.includes("--yolo"));
  assert.ok(!args.includes("--sandbox"));
});

test("buildGeminiArgs: no allowedTools + defaultApproval sandbox → --sandbox", () => {
  const args = buildGeminiArgs({
    request: { task: "t", worktreePath: "/wt" },
    defaultApproval: "sandbox",
  });
  assert.ok(args.includes("--sandbox"));
  assert.ok(!args.includes("--yolo"));
});

test("buildGeminiArgs: no allowedTools + defaultApproval default → no flag", () => {
  const args = buildGeminiArgs({
    request: { task: "t", worktreePath: "/wt" },
    defaultApproval: "default",
  });
  assert.ok(!args.includes("--yolo"));
  assert.ok(!args.includes("--sandbox"));
});

test("buildGeminiArgs: allowedTools present → --sandbox regardless of defaultApproval", () => {
  const args = buildGeminiArgs({
    request: { task: "t", worktreePath: "/wt", allowedTools: ["git", "grep"] },
    defaultApproval: "auto",
  });
  assert.ok(args.includes("--sandbox"));
  assert.ok(!args.includes("--yolo"));
});

test("buildGeminiArgs: empty allowedTools treated as absent → defaultApproval applies", () => {
  const args = buildGeminiArgs({
    request: { task: "t", worktreePath: "/wt", allowedTools: [] },
    defaultApproval: "auto",
  });
  assert.ok(args.includes("--yolo"));
});

test("buildGeminiArgs: systemPrompt prepended to task", () => {
  const args = buildGeminiArgs({
    request: { task: "implement feature X", worktreePath: "/wt", systemPrompt: "Be concise." },
  });
  const taskArg = args[args.indexOf("-p") + 1];
  assert.ok(taskArg.includes("Be concise."));
  assert.ok(taskArg.includes("implement feature X"));
  assert.ok(taskArg.indexOf("Be concise.") < taskArg.indexOf("implement feature X"));
});

test("buildGeminiArgs: no systemPrompt → task passed as-is", () => {
  const args = buildGeminiArgs({
    request: { task: "implement feature X", worktreePath: "/wt" },
  });
  assert.equal(args[args.indexOf("-p") + 1], "implement feature X");
});

test("buildGeminiArgs: all together", () => {
  const args = buildGeminiArgs({
    request: {
      task: "fix bug",
      worktreePath: "/wt",
      modelOverride: "gemini-2.5-pro",
      systemPrompt: "Be careful.",
    },
    defaultApproval: "auto",
  });
  assert.ok(args[0] === "-p");
  assert.ok((args[1] as string).includes("Be careful."));
  assert.ok((args[1] as string).includes("fix bug"));
  assert.ok(args.includes("--model"));
  assert.ok(args.includes("gemini-2.5-pro"));
  assert.ok(args.includes("--yolo"));
});

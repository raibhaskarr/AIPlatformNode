import assert from "node:assert/strict";
import os from "node:os";
import { test } from "node:test";
import { runCodingAgentCliContractTests } from "@pravnix/ai-provider-support";
import { FakeCli, createFakeCli } from "./fakeCli";

runCodingAgentCliContractTests("FakeCli", () => new FakeCli());

test("FakeCli: default name is 'fake-cli'", () => {
  assert.equal(createFakeCli().name, "fake-cli");
});

test("FakeCli: custom name is honored", () => {
  assert.equal(createFakeCli({ name: "custom" }).name, "custom");
});

test("FakeCli: custom responseSelector overrides defaults", async () => {
  const cli = new FakeCli({
    responseSelector: () => ({ stdout: "custom out", exitCode: 0 }),
  });
  const result = await cli.run({ task: "anything", worktreePath: os.tmpdir() });
  assert.equal(result.stdout, "custom out");
});

test("FakeCli: 'exit-nonzero' magic task yields exit=1 + Unknown error", async () => {
  const cli = new FakeCli();
  const result = await cli.run({ task: "exit-nonzero", worktreePath: os.tmpdir() });
  assert.equal(result.exitCode, 1);
  assert.equal(result.success, false);
  assert.equal(result.error?.code, "Unknown");
});

test("FakeCli: runStream yields stdout chunk + done event", async () => {
  const cli = new FakeCli({ responseSelector: () => ({ stdout: "streamed" }) });
  const events = [];
  for await (const e of cli.runStream({ task: "x", worktreePath: os.tmpdir() })) {
    events.push(e);
  }
  const stdoutEvent = events.find((e) => e.kind === "stdout");
  const doneEvent = events.find((e) => e.kind === "done");
  assert.ok(stdoutEvent);
  assert.ok(doneEvent);
  if (doneEvent.kind === "done") assert.equal(doneEvent.result.success, true);
});

test("FakeCli: changedFiles from responseSelector round-trips through result", async () => {
  const cli = new FakeCli({
    responseSelector: () => ({
      changedFiles: [{ path: "src/foo.ts", status: "modified" }],
    }),
  });
  const result = await cli.run({ task: "x", worktreePath: os.tmpdir() });
  assert.equal(result.changedFiles.length, 1);
  assert.equal(result.changedFiles[0].path, "src/foo.ts");
});

test("FakeCli: aborting during simulated latency returns Cancelled", async () => {
  const cli = new FakeCli({ responseSelector: () => ({ simulatedLatencyMs: 5000 }) });
  const controller = new AbortController();
  const p = cli.run({ task: "x", worktreePath: os.tmpdir() }, controller.signal);
  setTimeout(() => controller.abort(), 20);
  const result = await p;
  assert.equal(result.error?.code, "Cancelled");
});

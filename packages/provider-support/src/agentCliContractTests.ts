import assert from "node:assert/strict";
import os from "node:os";
import { test } from "node:test";
import type { CodingAgentCli } from "@pravnix/ai-agent-abstractions";

/**
 * Behavioral contract every `CodingAgentCli` must satisfy. Mirrors the chat / embedding /
 * vector-store / rag contract suites. Network/subprocess-dependent assertions are gated by
 * `skipNetworkTests` — the fake CLI runs the full suite; real CLIs (claude-code, codex) skip when
 * their binary isn't available.
 */
export function runCodingAgentCliContractTests(
  suiteName: string,
  makeCli: () => CodingAgentCli,
  options: { skipNetworkTests?: boolean; worktreePath?: string } = {}
): void {
  const { skipNetworkTests = false, worktreePath = os.tmpdir() } = options;

  test(`${suiteName}: exposes a non-empty name and capability flags`, () => {
    const cli = makeCli();
    assert.ok(cli.name.length > 0);
    assert.equal(typeof cli.capabilities.supportsStreaming, "boolean");
    assert.equal(typeof cli.capabilities.supportsAllowlist, "boolean");
    assert.equal(typeof cli.capabilities.supportsModelOverride, "boolean");
    assert.equal(typeof cli.capabilities.supportsSystemPrompt, "boolean");
  });

  test(`${suiteName}: run returns a well-formed AgentRunResult`, { skip: skipNetworkTests }, async () => {
    const cli = makeCli();
    const result = await cli.run({ task: "say hello", worktreePath });
    assert.equal(typeof result.success, "boolean");
    assert.equal(typeof result.exitCode, "number");
    assert.equal(typeof result.stdout, "string");
    assert.equal(typeof result.stderr, "string");
    assert.equal(typeof result.durationMs, "number");
    assert.ok(Array.isArray(result.changedFiles));
    assert.ok(result.durationMs >= 0);
  });

  test(`${suiteName}: run on success populates success=true + exitCode=0 + no error`, { skip: skipNetworkTests }, async () => {
    const cli = makeCli();
    const result = await cli.run({ task: "succeed", worktreePath });
    assert.equal(result.success, true);
    assert.equal(result.exitCode, 0);
    assert.equal(result.error, undefined);
  });

  test(`${suiteName}: run with already-aborted signal rejects or returns a Cancelled error`, { skip: skipNetworkTests }, async () => {
    const cli = makeCli();
    const controller = new AbortController();
    controller.abort();
    try {
      const result = await cli.run({ task: "x", worktreePath }, controller.signal);
      // Allowed outcome: the CLI chose to convert the abort into a failed result.
      assert.equal(result.success, false);
      assert.equal(result.error?.code, "Cancelled");
    } catch (err) {
      // Also allowed: the CLI throws AbortError. Either semantics is acceptable; must not succeed.
      assert.match((err as Error).message, /abort/i);
    }
  });

  test(`${suiteName}: run respects timeoutMs and reports Timeout error`, { skip: skipNetworkTests }, async () => {
    const cli = makeCli();
    const result = await cli.run({ task: "sleep-forever", worktreePath, timeoutMs: 100 });
    // A CLI may convert timeout into a failed result or throw; prefer the failed-result path.
    assert.equal(result.success, false);
    assert.equal(result.error?.code, "Timeout");
  });

  test(`${suiteName}: run accepts (and does not reject on) an allowedTools list`, { skip: skipNetworkTests }, async () => {
    const cli = makeCli();
    const result = await cli.run({ task: "succeed", worktreePath, allowedTools: ["git", "npm"] });
    // Behavior is opaque at this layer; contract only requires acceptance without error.
    assert.ok(result);
  });

  test(`${suiteName}: run accepts modelOverride`, { skip: skipNetworkTests }, async () => {
    const cli = makeCli();
    if (!cli.capabilities.supportsModelOverride) return;
    const result = await cli.run({ task: "succeed", worktreePath, modelOverride: "some-model" });
    assert.ok(result);
  });
}

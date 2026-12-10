import assert from "node:assert/strict";
import { test } from "node:test";
import type { CodingAgentCli } from "./cli";
import { DictionaryCodingAgentCliResolver } from "./resolver";

function stubCli(name: string): CodingAgentCli {
  return {
    name,
    capabilities: { supportsStreaming: false, supportsAllowlist: false, supportsModelOverride: false, supportsSystemPrompt: false },
    async run() {
      return { success: true, exitCode: 0, stdout: "", stderr: "", durationMs: 0, changedFiles: [] };
    },
  };
}

test("DictionaryCodingAgentCliResolver: resolves registered CLI by name", () => {
  const a = stubCli("alpha");
  const b = stubCli("beta");
  const r = new DictionaryCodingAgentCliResolver([a, b]);
  assert.equal(r.tryResolve("alpha"), a);
  assert.equal(r.tryResolve("beta"), b);
});

test("DictionaryCodingAgentCliResolver: returns undefined for unknown name", () => {
  const r = new DictionaryCodingAgentCliResolver([stubCli("alpha")]);
  assert.equal(r.tryResolve("gamma"), undefined);
});

test("DictionaryCodingAgentCliResolver: last-registered-wins on duplicate names", () => {
  const a1 = stubCli("alpha");
  const a2 = stubCli("alpha");
  const r = new DictionaryCodingAgentCliResolver([a1, a2]);
  assert.equal(r.tryResolve("alpha"), a2);
});

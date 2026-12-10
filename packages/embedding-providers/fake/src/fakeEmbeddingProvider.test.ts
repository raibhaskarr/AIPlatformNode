import assert from "node:assert/strict";
import { test } from "node:test";
import { runEmbeddingProviderContractTests } from "@pravnix/ai-provider-support";
import { FakeEmbeddingProvider } from "./fakeEmbeddingProvider";

runEmbeddingProviderContractTests("FakeEmbeddingProvider", () => new FakeEmbeddingProvider());

test("FakeEmbeddingProvider: identical inputs produce identical vectors (determinism)", async () => {
  const provider = new FakeEmbeddingProvider();
  const r1 = await provider.generate({ texts: ["hello"] });
  const r2 = await provider.generate({ texts: ["hello"] });
  assert.deepEqual(r1.vectors[0], r2.vectors[0]);
});

test("FakeEmbeddingProvider: different inputs produce different vectors", async () => {
  const provider = new FakeEmbeddingProvider();
  const r = await provider.generate({ texts: ["hello", "goodbye"] });
  assert.notDeepEqual(r.vectors[0], r.vectors[1]);
});

test("FakeEmbeddingProvider: vectors are unit length (L2-normalized)", async () => {
  const provider = new FakeEmbeddingProvider();
  const r = await provider.generate({ texts: ["some text"] });
  const mag = Math.sqrt(r.vectors[0].reduce((s, x) => s + x * x, 0));
  assert.ok(Math.abs(mag - 1) < 1e-9, `expected magnitude ~1, got ${mag}`);
});

test("FakeEmbeddingProvider: configurable dimensions", async () => {
  const provider = new FakeEmbeddingProvider({ dimensions: 384 });
  assert.equal(provider.dimensions, 384);
  const r = await provider.generate({ texts: ["a"] });
  assert.equal(r.vectors[0].length, 384);
  assert.equal(r.dimensions, 384);
});

test("FakeEmbeddingProvider: configurable name", () => {
  const provider = new FakeEmbeddingProvider({ name: "custom-fake" });
  assert.equal(provider.name, "custom-fake");
});

test("FakeEmbeddingProvider: usage.promptTokens scales with input length", async () => {
  const provider = new FakeEmbeddingProvider();
  const shortR = await provider.generate({ texts: ["hi"] });
  const longR = await provider.generate({ texts: ["x".repeat(400)] });
  assert.ok(longR.usage.promptTokens > shortR.usage.promptTokens);
});

test("FakeEmbeddingProvider: respects latency + aborts mid-sleep", async () => {
  const provider = new FakeEmbeddingProvider({ latencyMs: 50 });
  const controller = new AbortController();
  const promise = provider.generate({ texts: ["hi"] }, controller.signal);
  controller.abort();
  await assert.rejects(promise, /AbortError|aborted/i);
});

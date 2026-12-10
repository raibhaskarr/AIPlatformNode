import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveOpenAiEmbeddingOptions } from "./options";

test("resolveOpenAiEmbeddingOptions: requires apiKey", () => {
  assert.throws(() => resolveOpenAiEmbeddingOptions({ apiKey: "" }));
});

test("resolveOpenAiEmbeddingOptions: defaults to text-embedding-3-small with 1536 dimensions", () => {
  const r = resolveOpenAiEmbeddingOptions({ apiKey: "sk-test" });
  assert.equal(r.model, "text-embedding-3-small");
  assert.equal(r.dimensions, 1536);
});

test("resolveOpenAiEmbeddingOptions: knows text-embedding-3-large has 3072 dimensions", () => {
  const r = resolveOpenAiEmbeddingOptions({ apiKey: "sk-test", model: "text-embedding-3-large" });
  assert.equal(r.dimensions, 3072);
});

test("resolveOpenAiEmbeddingOptions: unknown model requires explicit dimensions", () => {
  assert.throws(() =>
    resolveOpenAiEmbeddingOptions({ apiKey: "sk-test", model: "text-embedding-future-9000" })
  );
});

test("resolveOpenAiEmbeddingOptions: unknown model + dimensions override succeeds", () => {
  const r = resolveOpenAiEmbeddingOptions({
    apiKey: "sk-test",
    model: "text-embedding-future-9000",
    dimensions: 2048,
  });
  assert.equal(r.dimensions, 2048);
  assert.equal(r.model, "text-embedding-future-9000");
});

test("resolveOpenAiEmbeddingOptions: default maxBatchSize is 100 (conservative vs OpenAI's 2048)", () => {
  const r = resolveOpenAiEmbeddingOptions({ apiKey: "sk-test" });
  assert.equal(r.maxBatchSize, 100);
});

test("resolveOpenAiEmbeddingOptions: default name is openai-embeddings (distinct from chat 'openai')", () => {
  const r = resolveOpenAiEmbeddingOptions({ apiKey: "sk-test" });
  assert.equal(r.name, "openai-embeddings");
});

// Full contract suite is intentionally not run here: it requires a live API key. A product-side
// integration test with a real key is the right place to exercise it. See
// samples/embeddings-sample for a manual round-trip smoke test.

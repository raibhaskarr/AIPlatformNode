import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveVoyageEmbeddingOptions } from "./options";

test("resolveVoyageEmbeddingOptions: requires apiKey", () => {
  assert.throws(() => resolveVoyageEmbeddingOptions({ apiKey: "" }));
});

test("resolveVoyageEmbeddingOptions: defaults to voyage-3 with 1024 dimensions", () => {
  const r = resolveVoyageEmbeddingOptions({ apiKey: "vk-test" });
  assert.equal(r.model, "voyage-3");
  assert.equal(r.dimensions, 1024);
});

test("resolveVoyageEmbeddingOptions: knows voyage-code-3", () => {
  const r = resolveVoyageEmbeddingOptions({ apiKey: "vk-test", model: "voyage-code-3" });
  assert.equal(r.dimensions, 1024);
});

test("resolveVoyageEmbeddingOptions: knows voyage-3-lite is 512d", () => {
  const r = resolveVoyageEmbeddingOptions({ apiKey: "vk-test", model: "voyage-3-lite" });
  assert.equal(r.dimensions, 512);
});

test("resolveVoyageEmbeddingOptions: unknown model requires explicit dimensions", () => {
  assert.throws(() => resolveVoyageEmbeddingOptions({ apiKey: "vk-test", model: "voyage-future-9000" }));
});

test("resolveVoyageEmbeddingOptions: unknown model + dimensions override succeeds", () => {
  const r = resolveVoyageEmbeddingOptions({
    apiKey: "vk-test",
    model: "voyage-future-9000",
    dimensions: 768,
  });
  assert.equal(r.dimensions, 768);
});

test("resolveVoyageEmbeddingOptions: default maxBatchSize is 128 (Voyage's ceiling)", () => {
  const r = resolveVoyageEmbeddingOptions({ apiKey: "vk-test" });
  assert.equal(r.maxBatchSize, 128);
});

test("resolveVoyageEmbeddingOptions: default baseUrl points to the public Voyage endpoint", () => {
  const r = resolveVoyageEmbeddingOptions({ apiKey: "vk-test" });
  assert.equal(r.baseUrl, "https://api.voyageai.com/v1");
});

test("resolveVoyageEmbeddingOptions: inputType default is undefined (caller must set for retrieval)", () => {
  const r = resolveVoyageEmbeddingOptions({ apiKey: "vk-test" });
  assert.equal(r.inputType, undefined);
});

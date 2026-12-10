import assert from "node:assert/strict";
import { test } from "node:test";
import type { EmbeddingProvider } from "./provider";
import { DictionaryEmbeddingProviderResolver } from "./resolver";

function stubProvider(name: string): EmbeddingProvider {
  return {
    name,
    dimensions: 8,
    model: "stub-model",
    async generate() {
      return { vectors: [[]], model: "stub-model", dimensions: 8, usage: { promptTokens: 0, totalTokens: 0 } };
    },
  };
}

test("DictionaryEmbeddingProviderResolver: resolves registered provider by name", () => {
  const a = stubProvider("alpha");
  const b = stubProvider("beta");
  const resolver = new DictionaryEmbeddingProviderResolver([a, b]);
  assert.equal(resolver.tryResolve("alpha"), a);
  assert.equal(resolver.tryResolve("beta"), b);
});

test("DictionaryEmbeddingProviderResolver: returns undefined for unknown name", () => {
  const resolver = new DictionaryEmbeddingProviderResolver([stubProvider("alpha")]);
  assert.equal(resolver.tryResolve("gamma"), undefined);
});

test("DictionaryEmbeddingProviderResolver: last-registered-wins on duplicate names", () => {
  const a1 = stubProvider("alpha");
  const a2 = stubProvider("alpha");
  const resolver = new DictionaryEmbeddingProviderResolver([a1, a2]);
  assert.equal(resolver.tryResolve("alpha"), a2);
});

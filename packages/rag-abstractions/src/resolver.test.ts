import assert from "node:assert/strict";
import { test } from "node:test";
import type { RagProvider } from "./provider";
import { DictionaryRagProviderResolver } from "./resolver";

function stubProvider(name: string): RagProvider {
  return {
    name,
    async index(docs) {
      return docs.map((d) => ({ documentId: d.id, chunkCount: 1 }));
    },
    async query(q) {
      return { query: q.text, documents: [], metadata: { provider: name, retrievedAt: new Date().toISOString() } };
    },
    async delete() {},
  };
}

test("DictionaryRagProviderResolver: resolves registered provider by name", () => {
  const a = stubProvider("alpha");
  const b = stubProvider("beta");
  const resolver = new DictionaryRagProviderResolver([a, b]);
  assert.equal(resolver.tryResolve("alpha"), a);
  assert.equal(resolver.tryResolve("beta"), b);
});

test("DictionaryRagProviderResolver: returns undefined for unknown name", () => {
  const resolver = new DictionaryRagProviderResolver([stubProvider("alpha")]);
  assert.equal(resolver.tryResolve("gamma"), undefined);
});

test("DictionaryRagProviderResolver: last-registered-wins on duplicate names", () => {
  const a1 = stubProvider("alpha");
  const a2 = stubProvider("alpha");
  const resolver = new DictionaryRagProviderResolver([a1, a2]);
  assert.equal(resolver.tryResolve("alpha"), a2);
});

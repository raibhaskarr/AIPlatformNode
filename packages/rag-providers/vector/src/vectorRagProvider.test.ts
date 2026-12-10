import assert from "node:assert/strict";
import { test } from "node:test";
import { CharacterWindowChunker } from "@pravnix/ai-chunking";
import { FakeEmbeddingProvider } from "@pravnix/ai-provider-fake-embeddings";
import { runRagProviderContractTests } from "@pravnix/ai-provider-support";
import { MemoryVectorStore } from "@pravnix/ai-vector-memory";
import { VectorRagProvider, createVectorRagProvider } from "./vectorRagProvider";

const DIMS = 64;

function makeProvider() {
  return new VectorRagProvider({
    chunker: new CharacterWindowChunker({ targetChars: 200, overlapChars: 50 }),
    embeddings: new FakeEmbeddingProvider({ dimensions: DIMS }),
    store: new MemoryVectorStore({ dimensions: DIMS }),
  });
}

runRagProviderContractTests("VectorRagProvider[memory]", () => makeProvider());

test("VectorRagProvider: default name is 'vector-rag'", () => {
  const p = makeProvider();
  assert.equal(p.name, "vector-rag");
});

test("VectorRagProvider: custom name is honored", () => {
  const p = createVectorRagProvider({
    name: "my-rag",
    chunker: new CharacterWindowChunker({ targetChars: 200, overlapChars: 50 }),
    embeddings: new FakeEmbeddingProvider({ dimensions: DIMS }),
    store: new MemoryVectorStore({ dimensions: DIMS }),
  });
  assert.equal(p.name, "my-rag");
});

test("VectorRagProvider: rejects mismatched embedding/store dimensions at construction", () => {
  assert.throws(() =>
    createVectorRagProvider({
      chunker: new CharacterWindowChunker({ targetChars: 200, overlapChars: 50 }),
      embeddings: new FakeEmbeddingProvider({ dimensions: 128 }),
      store: new MemoryVectorStore({ dimensions: 64 }),
    })
  );
});

test("VectorRagProvider: chunk ids follow {documentId}#{chunkIndex} convention", async () => {
  const p = makeProvider();
  await p.index([{ id: "doc-alpha", text: "a".repeat(500) }]); // > targetChars → multiple chunks
  const r = await p.query({ text: "a".repeat(500), topK: 10 });
  for (const chunk of r.documents) {
    assert.match(chunk.id, /^doc-alpha#\d+$/);
  }
});

test("VectorRagProvider: metadata on returned chunks includes documentId + chunkIndex", async () => {
  const p = makeProvider();
  await p.index([{ id: "doc-beta", text: "hello world content", metadata: { source: "s1" } }]);
  const r = await p.query({ text: "hello world content", topK: 1 });
  assert.equal(r.documents[0].metadata.documentId, "doc-beta");
  assert.equal(r.documents[0].metadata.chunkIndex, 0);
  assert.equal(r.documents[0].metadata.source, "s1");
});

test("VectorRagProvider: index returns correct chunkCount per document", async () => {
  const p = new VectorRagProvider({
    chunker: new CharacterWindowChunker({ targetChars: 100, overlapChars: 10 }),
    embeddings: new FakeEmbeddingProvider({ dimensions: DIMS }),
    store: new MemoryVectorStore({ dimensions: DIMS }),
  });
  const results = await p.index([
    { id: "short", text: "small" },
    { id: "long", text: "x".repeat(400) },
  ]);
  const shortR = results.find((r) => r.documentId === "short");
  const longR = results.find((r) => r.documentId === "long");
  assert.equal(shortR!.chunkCount, 1);
  assert.ok(longR!.chunkCount > 1);
});

test("VectorRagProvider: re-indexing a doc with FEWER chunks clears stale ones", async () => {
  const chunker = new CharacterWindowChunker({ targetChars: 100, overlapChars: 10 });
  const store = new MemoryVectorStore({ dimensions: DIMS });
  const p = new VectorRagProvider({
    chunker,
    embeddings: new FakeEmbeddingProvider({ dimensions: DIMS }),
    store,
  });
  await p.index([{ id: "d1", text: "x".repeat(400) }]); // multiple chunks
  const chunksBefore = store.size();
  assert.ok(chunksBefore > 1);

  await p.index([{ id: "d1", text: "small" }]); // one chunk
  const chunksAfter = store.size();
  assert.equal(chunksAfter, 1);
});

test("VectorRagProvider: result.metadata.embeddingModel is populated", async () => {
  const p = makeProvider();
  await p.index([{ id: "d1", text: "any text" }]);
  const r = await p.query({ text: "any text", topK: 1 });
  assert.ok(r.metadata.embeddingModel);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { RagProvider } from "@pravnix/ai-rag-abstractions";

/**
 * Behavioral contract every `RagProvider` must satisfy. Mirrors the chat/embedding/vector-store
 * contract suites. Tests use short, keyword-distinguishable text so the fake rag provider's
 * substring-match scoring (and the vector provider's cosine scoring of hash-based fake embeddings)
 * both rank them in predictable orders.
 *
 * `makeProvider` must return a *fresh, empty* provider each call.
 */
export function runRagProviderContractTests(
  suiteName: string,
  makeProvider: () => Promise<RagProvider> | RagProvider
): void {
  async function fresh(): Promise<RagProvider> {
    return makeProvider();
  }

  test(`${suiteName}: exposes a non-empty name`, async () => {
    const p = await fresh();
    assert.ok(p.name.length > 0);
  });

  test(`${suiteName}: index then query returns matching documents`, async () => {
    const p = await fresh();
    await p.index([
      { id: "d1", text: "cats are small domestic felines kept as pets" },
      { id: "d2", text: "boats are watercraft propelled across the water" },
    ]);
    const result = await p.query({ text: "cats are small domestic felines kept as pets", topK: 5 });
    assert.equal(result.query, "cats are small domestic felines kept as pets");
    assert.ok(result.documents.length > 0);
    assert.ok(result.documents.some((d) => d.metadata.documentId === "d1"));
  });

  test(`${suiteName}: query returns documents in topK order (descending score)`, async () => {
    const p = await fresh();
    await p.index([
      { id: "d1", text: "the quick brown fox" },
      { id: "d2", text: "a different sentence entirely" },
    ]);
    const result = await p.query({ text: "the quick brown fox", topK: 2 });
    for (let i = 1; i < result.documents.length; i += 1) {
      assert.ok(
        result.documents[i - 1].score >= result.documents[i].score,
        `scores not monotonically non-increasing: ${result.documents[i - 1].score} < ${result.documents[i].score}`
      );
    }
  });

  test(`${suiteName}: query honors topK`, async () => {
    const p = await fresh();
    await p.index([
      { id: "d1", text: "alpha text" },
      { id: "d2", text: "beta text" },
      { id: "d3", text: "gamma text" },
    ]);
    const result = await p.query({ text: "alpha text", topK: 2 });
    assert.ok(result.documents.length <= 2);
  });

  test(`${suiteName}: delete removes a document's chunks from future queries`, async () => {
    const p = await fresh();
    await p.index([
      { id: "d1", text: "cats and dogs and other animals" },
      { id: "d2", text: "cars and trucks and other vehicles" },
    ]);
    await p.delete(["d1"]);
    const result = await p.query({ text: "cats and dogs and other animals", topK: 10 });
    assert.ok(result.documents.every((d) => d.metadata.documentId !== "d1"));
  });

  test(`${suiteName}: re-indexing an id replaces all prior chunks`, async () => {
    const p = await fresh();
    await p.index([{ id: "d1", text: "version one of the document content" }]);
    await p.index([{ id: "d1", text: "VERSION TWO completely different text" }]);
    const result = await p.query({ text: "version one of the document content", topK: 10 });
    // Every returned chunk tagged to d1 must be from the new version.
    const d1Chunks = result.documents.filter((d) => d.metadata.documentId === "d1");
    for (const chunk of d1Chunks) {
      assert.ok(!chunk.text.includes("version one"), `found stale v1 text: ${chunk.text}`);
    }
  });

  test(`${suiteName}: delete of unknown document id is a no-op`, async () => {
    const p = await fresh();
    await p.index([{ id: "d1", text: "hello world" }]);
    await p.delete(["does-not-exist"]);
    const result = await p.query({ text: "hello world", topK: 10 });
    assert.ok(result.documents.length > 0);
  });

  test(`${suiteName}: query returns empty documents list when nothing is indexed`, async () => {
    const p = await fresh();
    const result = await p.query({ text: "anything", topK: 5 });
    assert.deepEqual(result.documents, []);
  });

  test(`${suiteName}: result metadata carries the provider name and retrievedAt timestamp`, async () => {
    const p = await fresh();
    await p.index([{ id: "d1", text: "any text" }]);
    const result = await p.query({ text: "any text", topK: 1 });
    assert.equal(result.metadata.provider, p.name);
    assert.ok(result.metadata.retrievedAt);
    // Loose shape check: ISO-8601-ish
    assert.match(result.metadata.retrievedAt, /^\d{4}-\d{2}-\d{2}T/);
  });

  test(`${suiteName}: index with an already-aborted signal rejects`, async () => {
    const p = await fresh();
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(() => p.index([{ id: "d1", text: "x" }], controller.signal));
  });

  test(`${suiteName}: index returns one RagIndexResult per input document`, async () => {
    const p = await fresh();
    const results = await p.index([
      { id: "d1", text: "first document" },
      { id: "d2", text: "second document" },
    ]);
    assert.equal(results.length, 2);
    assert.deepEqual(
      results.map((r) => r.documentId).sort(),
      ["d1", "d2"]
    );
    for (const r of results) assert.ok(r.chunkCount >= 1);
  });
}

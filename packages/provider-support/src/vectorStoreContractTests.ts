import assert from "node:assert/strict";
import { test } from "node:test";
import type { VectorStore, VectorStoreUpsert } from "@pravnix/ai-vector-abstractions";

/**
 * Behavioral contract every `VectorStore` must satisfy — mirrors the chat/embedding contract
 * suites. Tests use deterministic "unit basis" vectors of the store's declared dimensions so a
 * caller can assert ordering by cosine similarity without needing a real embedding model.
 *
 * `makeStore` must return a *fresh, empty* store each call — tests mutate state.
 *
 * `skipNetworkTests` doesn't apply here (stores aren't network-key-gated the way chat/embedding
 * providers are); the pgvector package instead gates its whole test file on a `PG_URL` env.
 */
export function runVectorStoreContractTests(
  suiteName: string,
  makeStore: () => Promise<VectorStore> | VectorStore
): void {
  async function fresh(): Promise<VectorStore> {
    return makeStore();
  }

  function unitVector(dimensions: number, axis: number): number[] {
    const v = new Array<number>(dimensions).fill(0);
    v[axis % dimensions] = 1;
    return v;
  }

  test(`${suiteName}: exposes a non-empty name and positive dimensions`, async () => {
    const store = await fresh();
    assert.ok(store.name.length > 0);
    assert.ok(store.dimensions > 0);
  });

  test(`${suiteName}: upsert → query roundtrips a single row`, async () => {
    const store = await fresh();
    const row: VectorStoreUpsert = {
      id: "r1",
      text: "hello",
      embedding: unitVector(store.dimensions, 0),
      metadata: { source: "test" },
    };
    await store.upsert([row]);

    const results = await store.query({ vector: unitVector(store.dimensions, 0), topK: 10 });
    assert.equal(results.length, 1);
    assert.equal(results[0].id, "r1");
    assert.equal(results[0].text, "hello");
    assert.equal(results[0].metadata.source, "test");
  });

  test(`${suiteName}: query returns topK results ordered by similarity (descending)`, async () => {
    const store = await fresh();
    // Three rows pointing along three different axes. Querying along axis 0 should rank them
    // 0 (perfect match) > 1 (orthogonal) > 2 (orthogonal), with ties broken deterministically by
    // the store itself — we only assert the top result is the match.
    await store.upsert([
      { id: "r0", text: "axis 0", embedding: unitVector(store.dimensions, 0) },
      { id: "r1", text: "axis 1", embedding: unitVector(store.dimensions, 1) },
      { id: "r2", text: "axis 2", embedding: unitVector(store.dimensions, 2) },
    ]);

    const results = await store.query({ vector: unitVector(store.dimensions, 0), topK: 3 });
    assert.equal(results.length, 3);
    assert.equal(results[0].id, "r0");
    // scores are monotonically non-increasing
    for (let i = 1; i < results.length; i += 1) {
      assert.ok(results[i - 1].score >= results[i].score, `score ${i - 1}=${results[i - 1].score} < score ${i}=${results[i].score}`);
    }
  });

  test(`${suiteName}: query honors topK`, async () => {
    const store = await fresh();
    await store.upsert([
      { id: "r0", text: "t0", embedding: unitVector(store.dimensions, 0) },
      { id: "r1", text: "t1", embedding: unitVector(store.dimensions, 1) },
      { id: "r2", text: "t2", embedding: unitVector(store.dimensions, 2) },
    ]);
    const results = await store.query({ vector: unitVector(store.dimensions, 0), topK: 2 });
    assert.equal(results.length, 2);
  });

  test(`${suiteName}: upsert overwrites an existing id`, async () => {
    const store = await fresh();
    await store.upsert([{ id: "r1", text: "v1", embedding: unitVector(store.dimensions, 0) }]);
    await store.upsert([{ id: "r1", text: "v2", embedding: unitVector(store.dimensions, 0), metadata: { v: 2 } }]);
    const results = await store.query({ vector: unitVector(store.dimensions, 0), topK: 10 });
    const r1 = results.find((r) => r.id === "r1");
    assert.ok(r1);
    assert.equal(r1!.text, "v2");
    assert.equal(r1!.metadata.v, 2);
  });

  test(`${suiteName}: delete removes rows by id`, async () => {
    const store = await fresh();
    await store.upsert([
      { id: "r0", text: "t0", embedding: unitVector(store.dimensions, 0) },
      { id: "r1", text: "t1", embedding: unitVector(store.dimensions, 1) },
    ]);
    await store.delete(["r0"]);
    const results = await store.query({ vector: unitVector(store.dimensions, 0), topK: 10 });
    assert.ok(results.every((r) => r.id !== "r0"));
  });

  test(`${suiteName}: delete of unknown ids is a no-op`, async () => {
    const store = await fresh();
    await store.upsert([{ id: "r0", text: "t0", embedding: unitVector(store.dimensions, 0) }]);
    await store.delete(["does-not-exist"]);
    const results = await store.query({ vector: unitVector(store.dimensions, 0), topK: 10 });
    assert.equal(results.length, 1);
  });

  test(`${suiteName}: query with metadata filter matches only equal keys`, async () => {
    const store = await fresh();
    await store.upsert([
      { id: "r0", text: "t0", embedding: unitVector(store.dimensions, 0), metadata: { source: "a" } },
      { id: "r1", text: "t1", embedding: unitVector(store.dimensions, 0), metadata: { source: "b" } },
    ]);
    const results = await store.query({
      vector: unitVector(store.dimensions, 0),
      topK: 10,
      filters: { source: "a" },
    });
    assert.equal(results.length, 1);
    assert.equal(results[0].id, "r0");
  });

  test(`${suiteName}: upsert rejects a vector of the wrong dimensions`, async () => {
    const store = await fresh();
    const wrongSize = new Array<number>(store.dimensions + 1).fill(0);
    await assert.rejects(() => store.upsert([{ id: "r0", text: "t0", embedding: wrongSize }]));
  });

  test(`${suiteName}: query rejects a vector of the wrong dimensions`, async () => {
    const store = await fresh();
    const wrongSize = new Array<number>(store.dimensions + 1).fill(0);
    await assert.rejects(() => store.query({ vector: wrongSize, topK: 1 }));
  });

  test(`${suiteName}: query returns empty list when the store is empty`, async () => {
    const store = await fresh();
    const results = await store.query({ vector: unitVector(store.dimensions, 0), topK: 10 });
    assert.deepEqual(results, []);
  });

  test(`${suiteName}: upsert with an already-aborted signal rejects`, async () => {
    const store = await fresh();
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(() =>
      store.upsert([{ id: "r0", text: "t0", embedding: unitVector(store.dimensions, 0) }], controller.signal)
    );
  });

  test(`${suiteName}: deleteByFilters removes every matching row`, async () => {
    const store = await fresh();
    await store.upsert([
      { id: "r0", text: "a1", embedding: unitVector(store.dimensions, 0), metadata: { doc: "A" } },
      { id: "r1", text: "a2", embedding: unitVector(store.dimensions, 1), metadata: { doc: "A" } },
      { id: "r2", text: "b1", embedding: unitVector(store.dimensions, 2), metadata: { doc: "B" } },
    ]);
    await store.deleteByFilters({ doc: "A" });
    const remaining = await store.query({ vector: unitVector(store.dimensions, 0), topK: 10 });
    assert.deepEqual(
      remaining.map((r) => r.id).sort(),
      ["r2"]
    );
  });

  test(`${suiteName}: deleteByFilters with empty filters is a no-op (does NOT wipe the store)`, async () => {
    const store = await fresh();
    await store.upsert([
      { id: "r0", text: "t0", embedding: unitVector(store.dimensions, 0), metadata: { doc: "A" } },
      { id: "r1", text: "t1", embedding: unitVector(store.dimensions, 1), metadata: { doc: "B" } },
    ]);
    await store.deleteByFilters({});
    const remaining = await store.query({ vector: unitVector(store.dimensions, 0), topK: 10 });
    assert.equal(remaining.length, 2);
  });

  test(`${suiteName}: deleteByFilters is a no-op when nothing matches`, async () => {
    const store = await fresh();
    await store.upsert([{ id: "r0", text: "t0", embedding: unitVector(store.dimensions, 0), metadata: { doc: "A" } }]);
    await store.deleteByFilters({ doc: "nonexistent" });
    const remaining = await store.query({ vector: unitVector(store.dimensions, 0), topK: 10 });
    assert.equal(remaining.length, 1);
  });
}

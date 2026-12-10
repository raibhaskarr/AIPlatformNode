import assert from "node:assert/strict";
import { test } from "node:test";
import { runVectorStoreContractTests } from "@pravnix/ai-provider-support";
import { MemoryVectorStore, createMemoryVectorStore } from "./memoryVectorStore";

runVectorStoreContractTests("MemoryVectorStore", () => new MemoryVectorStore({ dimensions: 8 }));

test("MemoryVectorStore: default name is 'memory'", () => {
  const store = createMemoryVectorStore({ dimensions: 8 });
  assert.equal(store.name, "memory");
});

test("MemoryVectorStore: custom name is honored", () => {
  const store = createMemoryVectorStore({ dimensions: 8, name: "custom" });
  assert.equal(store.name, "custom");
});

test("MemoryVectorStore: rejects non-positive dimensions", () => {
  assert.throws(() => createMemoryVectorStore({ dimensions: 0 }));
  assert.throws(() => createMemoryVectorStore({ dimensions: -1 }));
});

test("MemoryVectorStore: size() reflects upserts and deletes", async () => {
  const store = new MemoryVectorStore({ dimensions: 4 });
  assert.equal(store.size(), 0);
  await store.upsert([
    { id: "a", text: "A", embedding: [1, 0, 0, 0] },
    { id: "b", text: "B", embedding: [0, 1, 0, 0] },
  ]);
  assert.equal(store.size(), 2);
  await store.delete(["a"]);
  assert.equal(store.size(), 1);
});

test("MemoryVectorStore: metadata filter with nested object matches deep-equal", async () => {
  const store = new MemoryVectorStore({ dimensions: 4 });
  await store.upsert([
    { id: "a", text: "A", embedding: [1, 0, 0, 0], metadata: { tags: ["x", "y"] } },
    { id: "b", text: "B", embedding: [1, 0, 0, 0], metadata: { tags: ["x", "z"] } },
  ]);
  const results = await store.query({ vector: [1, 0, 0, 0], topK: 10, filters: { tags: ["x", "y"] } });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, "a");
});

test("MemoryVectorStore: scores are in [0, 1] after cos→score mapping", async () => {
  const store = new MemoryVectorStore({ dimensions: 4 });
  await store.upsert([
    { id: "same", text: "s", embedding: [1, 0, 0, 0] },
    { id: "ortho", text: "o", embedding: [0, 1, 0, 0] },
    { id: "opposite", text: "op", embedding: [-1, 0, 0, 0] },
  ]);
  const results = await store.query({ vector: [1, 0, 0, 0], topK: 3 });
  for (const r of results) {
    assert.ok(r.score >= 0 && r.score <= 1, `score ${r.score} outside [0,1]`);
  }
  // cos(same)=1 → score=1; cos(ortho)=0 → 0.5; cos(opposite)=-1 → 0
  const by = Object.fromEntries(results.map((r) => [r.id, r.score]));
  assert.ok(Math.abs(by.same - 1) < 1e-9);
  assert.ok(Math.abs(by.ortho - 0.5) < 1e-9);
  assert.ok(Math.abs(by.opposite - 0) < 1e-9);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { runRagProviderContractTests } from "@pravnix/ai-provider-support";
import { FakeRagProvider, createFakeRagProvider } from "./fakeRagProvider";

runRagProviderContractTests("FakeRagProvider", () => new FakeRagProvider());

test("FakeRagProvider: default name is 'fake-rag'", () => {
  const p = createFakeRagProvider();
  assert.equal(p.name, "fake-rag");
});

test("FakeRagProvider: custom name is honored", () => {
  const p = createFakeRagProvider({ name: "test-fake" });
  assert.equal(p.name, "test-fake");
});

test("FakeRagProvider: word-overlap scoring ranks exact match highest", async () => {
  const p = new FakeRagProvider();
  await p.index([
    { id: "d1", text: "the quick brown fox" },
    { id: "d2", text: "the lazy dog" },
    { id: "d3", text: "a completely unrelated paragraph about computers" },
  ]);
  const result = await p.query({ text: "the quick brown fox", topK: 3 });
  assert.equal(result.documents[0].metadata.documentId, "d1");
  assert.equal(result.documents[0].score, 1);
});

test("FakeRagProvider: metadata filters restrict query results", async () => {
  const p = new FakeRagProvider();
  await p.index([
    { id: "d1", text: "cats are small", metadata: { topic: "animal" } },
    { id: "d2", text: "cats are small", metadata: { topic: "code" } },
  ]);
  const result = await p.query({ text: "cats are small", topK: 10, filters: { topic: "animal" } });
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0].metadata.documentId, "d1");
});

import assert from "node:assert/strict";
import os from "node:os";
import { test } from "node:test";
import { textMessage } from "@pravnix/ai-core";
import { cosineSimilarity } from "@pravnix/ai-embeddings-core";
import { createAiPlatform, createFakeCli, createFakeEmbeddingProvider, createFakeProvider, createFakeRagProvider } from "./index";

test("createAiPlatform wires a working orchestrator against the fake provider", async () => {
  const { orchestrator } = createAiPlatform({
    providers: [createFakeProvider({ responseSelector: () => "wired correctly" })],
    defaultProvider: "fake",
  });
  const result = await orchestrator.execute({ name: "smoke", request: { messages: [textMessage("user", "hi")] } });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.response.text, "wired correctly");
});

test("createAiPlatform never falls back silently to an unregistered provider", async () => {
  const { orchestrator } = createAiPlatform({ providers: [createFakeProvider()], defaultProvider: "fake" });
  const result = await orchestrator.execute({
    name: "smoke",
    request: { messages: [textMessage("user", "hi")] },
    provider: "does-not-exist",
  });
  assert.equal(result.success, false);
  if (!result.success) assert.equal(result.error.code, "UnsupportedProvider");
});

test("createAiPlatform.embeddings is undefined when no embedding providers are passed", () => {
  const platform = createAiPlatform({ providers: [createFakeProvider()], defaultProvider: "fake" });
  assert.equal(platform.embeddings, undefined);
});

test("createAiPlatform wires embedding providers and resolves them by name", async () => {
  const platform = createAiPlatform({
    providers: [createFakeProvider()],
    defaultProvider: "fake",
    embeddingProviders: [createFakeEmbeddingProvider({ name: "fake-emb" })],
    defaultEmbeddingProvider: "fake-emb",
  });
  assert.ok(platform.embeddings);
  assert.equal(platform.defaultEmbeddingProvider, "fake-emb");

  const provider = platform.embeddings!.tryResolve("fake-emb");
  assert.ok(provider);
  const response = await provider!.generate({ texts: ["hello", "goodbye"] });
  assert.equal(response.vectors.length, 2);
  // Different inputs should land in different directions in the fake's embedding space.
  assert.ok(cosineSimilarity(response.vectors[0], response.vectors[1]) < 0.99);
});

test("createAiPlatform.rag is undefined when no RAG providers are passed", () => {
  const platform = createAiPlatform({ providers: [createFakeProvider()], defaultProvider: "fake" });
  assert.equal(platform.rag, undefined);
});

test("createAiPlatform wires RAG providers and resolves them by name", async () => {
  const platform = createAiPlatform({
    providers: [createFakeProvider()],
    defaultProvider: "fake",
    ragProviders: [createFakeRagProvider({ name: "fake-rag-1" })],
    defaultRagProvider: "fake-rag-1",
  });
  assert.ok(platform.rag);
  assert.equal(platform.defaultRagProvider, "fake-rag-1");

  const rag = platform.rag!.tryResolve("fake-rag-1");
  assert.ok(rag);
  await rag!.index([{ id: "d1", text: "the quick brown fox" }]);
  const result = await rag!.query({ text: "the quick brown fox", topK: 1 });
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0].metadata.documentId, "d1");
});

test("createAiPlatform.codingAgents is undefined when no CLIs are passed", () => {
  const platform = createAiPlatform({ providers: [createFakeProvider()], defaultProvider: "fake" });
  assert.equal(platform.codingAgents, undefined);
});

test("createAiPlatform wires coding-agent CLIs and resolves them by name", async () => {
  const platform = createAiPlatform({
    providers: [createFakeProvider()],
    defaultProvider: "fake",
    codingAgentClis: [createFakeCli({ name: "fake-cli-1" })],
    defaultCodingAgentCli: "fake-cli-1",
  });
  assert.ok(platform.codingAgents);
  assert.equal(platform.defaultCodingAgentCli, "fake-cli-1");

  const cli = platform.codingAgents!.tryResolve("fake-cli-1");
  assert.ok(cli);
  const result = await cli!.run({ task: "say hello", worktreePath: os.tmpdir() });
  assert.equal(result.success, true);
});

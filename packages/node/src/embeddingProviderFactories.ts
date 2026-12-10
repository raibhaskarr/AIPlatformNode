import type { EmbeddingProvider } from "@pravnix/ai-embeddings-abstractions";
export type { EmbeddingProvider, EmbeddingProviderResolver } from "@pravnix/ai-embeddings-abstractions";
export type {
  EmbeddingRequest,
  EmbeddingRequestOptions,
  EmbeddingResponse,
  EmbeddingUsage,
} from "@pravnix/ai-embeddings-core";
import { FakeEmbeddingProvider, type FakeEmbeddingProviderOptions } from "@pravnix/ai-provider-fake-embeddings";
import {
  OpenAiEmbeddingProvider,
  type OpenAiEmbeddingProviderOptions,
} from "@pravnix/ai-provider-openai-embeddings";
import {
  VoyageEmbeddingProvider,
  type VoyageEmbeddingProviderOptions,
} from "@pravnix/ai-provider-voyage";

/**
 * One factory function per embedding provider, mirroring `providerFactories.ts` on the chat side.
 * There is deliberately no single "add every embedding provider" function — a product imports only
 * what it needs.
 */
export function createFakeEmbeddingProvider(options: FakeEmbeddingProviderOptions = {}): EmbeddingProvider {
  return new FakeEmbeddingProvider(options);
}

export function createOpenAiEmbeddingProvider(options: OpenAiEmbeddingProviderOptions): EmbeddingProvider {
  return new OpenAiEmbeddingProvider(options);
}

export function createVoyageEmbeddingProvider(options: VoyageEmbeddingProviderOptions): EmbeddingProvider {
  return new VoyageEmbeddingProvider(options);
}

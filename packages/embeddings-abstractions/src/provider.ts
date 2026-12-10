import type { EmbeddingRequest, EmbeddingResponse } from "@pravnix/ai-embeddings-core";

/**
 * Minimal generate contract for an embedding model. Mirrors `AiClient`/`AiProvider` on the chat
 * side: a thin contract everything downstream depends on, plus identity + capability fields on the
 * concrete `EmbeddingProvider` so a resolver can pick one by name.
 */
export interface EmbeddingClient {
  generate(request: EmbeddingRequest, signal?: AbortSignal): Promise<EmbeddingResponse>;
}

export interface EmbeddingProvider extends EmbeddingClient {
  readonly name: string;
  /** The embedding dimension this provider's configured model produces. */
  readonly dimensions: number;
  /** The embedding model this provider is configured with (same shape as chat's model id). */
  readonly model: string;
}

export interface EmbeddingProviderResolver {
  tryResolve(name: string): EmbeddingProvider | undefined;
}

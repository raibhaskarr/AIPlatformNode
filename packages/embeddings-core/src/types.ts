import type { AiExecutionContext } from "@pravnix/ai-core";

/**
 * Per-call request options for embeddings — intentionally narrower than `AiRequestOptions`:
 * embeddings don't stream and don't take temperature/maxOutputTokens. Keeping this a separate
 * type (vs reusing `AiRequestOptions`) is the same one-concern-one-type discipline the rest of
 * the platform follows.
 */
export interface EmbeddingRequestOptions {
  /** Raw, provider-specific model name. Tier→model mapping is a product-side concern. */
  modelOverride?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface EmbeddingRequest {
  /**
   * 1..n input texts. Providers batch internally according to their own `maxBatchSize`; callers
   * never need to pre-batch.
   */
  texts: string[];
  options?: EmbeddingRequestOptions;
  executionContext?: AiExecutionContext;
}

export interface EmbeddingUsage {
  promptTokens: number;
  totalTokens: number;
  estimatedCostUsd?: number;
}

export interface EmbeddingResponse {
  /** Same length as `request.texts`, same order. */
  vectors: number[][];
  model: string;
  dimensions: number;
  usage: EmbeddingUsage;
}

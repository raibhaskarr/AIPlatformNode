import OpenAI from "openai";
import { AiProviderError, createAiError, isAbortError } from "@pravnix/ai-core";
import type { EmbeddingProvider } from "@pravnix/ai-embeddings-abstractions";
import type { EmbeddingRequest, EmbeddingResponse } from "@pravnix/ai-embeddings-core";
import {
  isRetryableHttpStatus,
  mapHttpStatusToAiError,
  runBatchedSequential,
  withRetry,
} from "@pravnix/ai-provider-support";
import {
  OPENAI_EMBEDDING_MODEL_DIMENSIONS,
  resolveOpenAiEmbeddingOptions,
  type OpenAiEmbeddingProviderOptions,
  type ResolvedOpenAiEmbeddingProviderOptions,
} from "./options";

export class OpenAiEmbeddingProvider implements EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  readonly dimensions: number;
  private readonly client: OpenAI;
  private readonly options: ResolvedOpenAiEmbeddingProviderOptions;

  constructor(options: OpenAiEmbeddingProviderOptions) {
    this.options = resolveOpenAiEmbeddingOptions(options);
    this.name = this.options.name;
    this.model = this.options.model;
    this.dimensions = this.options.dimensions;
    this.client = new OpenAI({
      apiKey: this.options.apiKey,
      baseURL: this.options.baseUrl,
      organization: this.options.organization,
      timeout: this.options.timeoutMs,
    });
  }

  async generate(request: EmbeddingRequest, signal?: AbortSignal): Promise<EmbeddingResponse> {
    if (!request.texts || request.texts.length === 0) {
      throw new AiProviderError(
        createAiError("InvalidConfiguration", "EmbeddingRequest.texts must contain at least one string.", false)
      );
    }
    if (signal?.aborted) {
      throw new DOMException("The operation was aborted.", "AbortError");
    }

    const model = request.options?.modelOverride ?? this.model;
    const expectedDimensions = OPENAI_EMBEDDING_MODEL_DIMENSIONS[model] ?? this.dimensions;

    let aggregateInputTokens = 0;
    let aggregateTotalTokens = 0;

    const vectors = await runBatchedSequential(request.texts, this.options.maxBatchSize, async (batch) => {
      try {
        const response = await withRetry(
          () => this.client.embeddings.create({ model, input: batch }, { signal }),
          {
            maxRetries: request.options?.maxRetries ?? this.options.maxRetries,
            isRetryable: (err) => this.isRetryable(err),
          }
        );

        aggregateInputTokens += response.usage?.prompt_tokens ?? 0;
        aggregateTotalTokens += response.usage?.total_tokens ?? 0;

        // OpenAI returns data in `index` order, but we sort defensively — the contract
        // requires `vectors[i]` to correspond to `request.texts[i]`.
        const sorted = [...response.data].sort((a, b) => a.index - b.index);
        return sorted.map((d) => d.embedding as number[]);
      } catch (err) {
        if (isAbortError(err)) throw err;
        if (err instanceof AiProviderError) throw err;
        throw this.toAiProviderError(err);
      }
    });

    return {
      vectors,
      model,
      dimensions: expectedDimensions,
      usage: { promptTokens: aggregateInputTokens, totalTokens: aggregateTotalTokens },
    };
  }

  private isRetryable(err: unknown): boolean {
    if (err instanceof OpenAI.APIError && typeof err.status === "number") {
      return isRetryableHttpStatus(err.status);
    }
    return false;
  }

  private toAiProviderError(err: unknown): AiProviderError {
    if (err instanceof OpenAI.APIError && typeof err.status === "number") {
      return new AiProviderError(mapHttpStatusToAiError(err.status, this.name));
    }
    return new AiProviderError({
      code: "Unknown",
      safeMessage: "OpenAI embedding provider encountered an unexpected error.",
      retryable: false,
    });
  }
}

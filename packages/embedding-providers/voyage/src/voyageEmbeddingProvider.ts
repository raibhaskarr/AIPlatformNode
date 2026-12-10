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
  resolveVoyageEmbeddingOptions,
  VOYAGE_EMBEDDING_MODEL_DIMENSIONS,
  type VoyageEmbeddingProviderOptions,
  type ResolvedVoyageEmbeddingProviderOptions,
} from "./options";

interface VoyageEmbeddingResponse {
  data: { object: "embedding"; embedding: number[]; index: number }[];
  model: string;
  usage: { total_tokens: number };
}

/** Thrown internally so the retry layer and `toAiProviderError` can see a status code. */
class VoyageHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "VoyageHttpError";
  }
}

export class VoyageEmbeddingProvider implements EmbeddingProvider {
  readonly name: string;
  readonly model: string;
  readonly dimensions: number;
  private readonly options: ResolvedVoyageEmbeddingProviderOptions;

  constructor(options: VoyageEmbeddingProviderOptions) {
    this.options = resolveVoyageEmbeddingOptions(options);
    this.name = this.options.name;
    this.model = this.options.model;
    this.dimensions = this.options.dimensions;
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
    const expectedDimensions = VOYAGE_EMBEDDING_MODEL_DIMENSIONS[model] ?? this.dimensions;

    let aggregateTotalTokens = 0;

    const vectors = await runBatchedSequential(request.texts, this.options.maxBatchSize, async (batch) => {
      try {
        const response = await withRetry(
          () => this.postEmbeddings(batch, model, signal, request.options?.timeoutMs ?? this.options.timeoutMs),
          {
            maxRetries: request.options?.maxRetries ?? this.options.maxRetries,
            isRetryable: (err) => err instanceof VoyageHttpError && isRetryableHttpStatus(err.status),
          }
        );

        aggregateTotalTokens += response.usage?.total_tokens ?? 0;

        const sorted = [...response.data].sort((a, b) => a.index - b.index);
        return sorted.map((d) => d.embedding);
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
      // Voyage doesn't split prompt vs total tokens; report total for both.
      usage: { promptTokens: aggregateTotalTokens, totalTokens: aggregateTotalTokens },
    };
  }

  private async postEmbeddings(
    texts: string[],
    model: string,
    signal: AbortSignal | undefined,
    timeoutMs: number
  ): Promise<VoyageEmbeddingResponse> {
    const url = `${this.options.baseUrl}/embeddings`;
    const body: Record<string, unknown> = { input: texts, model };
    if (this.options.inputType) body.input_type = this.options.inputType;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const linkedAbort = signal
      ? () => controller.abort()
      : undefined;
    if (signal && linkedAbort) signal.addEventListener("abort", linkedAbort, { once: true });

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.options.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new VoyageHttpError(res.status, `Voyage returned HTTP ${res.status}.`);
      }

      return (await res.json()) as VoyageEmbeddingResponse;
    } finally {
      clearTimeout(timeout);
      if (signal && linkedAbort) signal.removeEventListener("abort", linkedAbort);
    }
  }

  private toAiProviderError(err: unknown): AiProviderError {
    if (err instanceof VoyageHttpError) {
      return new AiProviderError(mapHttpStatusToAiError(err.status, this.name));
    }
    return new AiProviderError({
      code: "Unknown",
      safeMessage: "Voyage embedding provider encountered an unexpected error.",
      retryable: false,
    });
  }
}
